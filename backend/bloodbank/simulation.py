"""Standalone rehearsal only. Never install these routes on the records or standard demo API."""
import calendar
import json
from datetime import datetime, timedelta
from uuid import uuid4

import numpy as np
from fastapi import Depends, HTTPException, Request
from sqlalchemy import Column, DateTime, Integer, JSON, String, inspect, text
from sqlalchemy.orm import Session

from .auth import get_password_hash, role_required
from .constants import BLOOD_GROUPS, COMPONENTS
from .database import (AuditEntry, Base, BloodBank, BloodRequest, Donation, Donor, Hospital,
                       InventoryUnit, RequestAllocation, UsageLog, User, get_db)
from .published import DATA_DIR
from .records import Records
from .planning.forecasting import forecast_all
from .planning.redistribution import deadline, live_batches, project_inventory, scheduled_runs
from .routers.transfers import (BlockedRun, Transfer, TransferBatch, inbound_commitments,
                                net_shortages)
from .seed import BLOOD_BANKS, DEFAULT_USERS, DONOR_NAMES, GROUP_SHARE, HOSPITALS, LIFETIME

VERSION = 1
CLOCK = datetime(2024, 11, 1, 10)
SEED = 20241101


class Run(Base):
    __tablename__ = "transfer_simulation"
    id = Column(Integer, primary_key=True)
    key = Column(String, nullable=False)
    version = Column(Integer, nullable=False)
    planning_time = Column(DateTime, nullable=False)


class Comparison(Base):
    __tablename__ = "simulation_comparisons"
    transfer_id = Column(Integer, primary_key=True)
    before = Column(JSON, nullable=False)
    after = Column(JSON)


def snapshot(db, transfer):
    """Compare physical movement with dated demand, excluding unreceived promises."""
    now = db.info["clock"]
    today = now.date()
    dest = transfer.to_bank_id
    product = transfer.blood_group, transfer.component
    forecasts = forecast_all(db, dest, today=today, as_of=now, group=product[0], component=product[1])
    orders = db.query(BloodRequest).filter_by(destination_bank_id=dest, status="pending",
                                            blood_group=product[0], component=product[1]).all()
    _, _, gaps = project_inventory(live_batches(db, today, bank_id=dest), {dest: "Receiver"},
                                   forecasts, orders=orders, today=today)
    credits = inbound_commitments(db, now, received_only=True)
    remaining = net_shortages(db, gaps, commitments=credits)
    due = sum(q for _, day, q in remaining.get(product, []) if deadline(day) <= transfer.latest_arrival_at)
    capacity = next(run[5] for run in scheduled_runs(today, now=now)
                    if run[0] == transfer.courier_code and run[3] == transfer.departure_at)
    booked = sum(r.quantity for r in db.query(Transfer).filter_by(
        courier_code=transfer.courier_code, departure_at=transfer.departure_at
    ).filter(Transfer.status != "cancelled"))
    result = dict(shortage=due, booked=booked, capacity=capacity)
    for label, bank in (("sender", transfer.from_bank_id), ("receiver", dest)):
        lots = db.query(InventoryUnit).filter_by(blood_bank_id=bank, blood_group=product[0],
                                                component=product[1]).filter(InventoryUnit.expiry_date > today).all()
        result[label] = sum(l.quantity for l in lots)
        result[label + "_expiring"] = sum(l.quantity for l in lots if (l.expiry_date - today).days <= 7)
    return result


def generate_history():
    """Allocate three whole months of published issues, preserving every component total."""
    data = DATA_DIR / "hospital-operations.json"
    Records(data)  # validate source shape, dates, component order and totals
    issues = json.loads(data.read_text(encoding="utf-8"))["issues"]
    rng = np.random.default_rng(SEED)
    shares = np.outer([.35, .27, .22, .16], [GROUP_SHARE[g] for g in BLOOD_GROUPS])
    for month, *counts in issues["rows"]:
        if not "2024-08" <= month <= "2024-10":
            continue
        start = datetime.strptime(month, "%Y-%m").date()
        days = calendar.monthrange(start.year, start.month)[1]
        weights = np.array([.8 if (start + timedelta(days=i)).weekday() >= 5 else 1 for i in range(days)])
        probabilities = np.outer(weights / weights.sum(), shares.ravel()).ravel()
        # The final column is a separate external total, never a product.
        for product, units in zip(COMPONENTS[:5], counts[:-1], strict=True):
            values = rng.multinomial(units, probabilities).reshape(days, 4, len(BLOOD_GROUPS))
            for day, sites in enumerate(values):
                for bank, groups in enumerate(sites, 1):
                    for group, quantity in zip(BLOOD_GROUPS, groups):
                        yield dict(date=start + timedelta(days=day), blood_bank_id=bank,
                                   component=product, blood_group=group, quantity_used=int(quantity),
                                   source="simulation", available_at=datetime.combine(
                                       start + timedelta(days=day), datetime.min.time()).replace(hour=23))


def populate(db):
    today = CLOCK.date()
    history = list(generate_history())
    db.bulk_insert_mappings(UsageLog, history)
    totals = {}
    for row in history:
        if row["date"].month == 10:
            key = row["blood_bank_id"], row["blood_group"], row["component"]
            totals[key] = totals.get(key, 0) + row["quantity_used"]
    for (bank, group, product), units in totals.items():
        lifetime = LIFETIME[product]
        cover = (19, 10, 15, 12)[bank - 1]
        quantity = round(units * min(cover, lifetime - 1) / 31)
        if (product, group) == (COMPONENTS[2], "O+"):
            # An explicit scenario assumption, independent of the reported demand.
            quantity = 22 if bank == 1 else 0
        if quantity:
            expiry = today + timedelta(days=min(lifetime, 22))
            db.add(InventoryUnit(blood_bank_id=bank, blood_group=group, component=product,
                                 quantity=quantity, acquired_date=expiry - timedelta(days=lifetime),
                                 expiry_date=expiry))
    db.add(BloodRequest(hospital_id=2, destination_bank_id=2, blood_group="O+",
                        component=COMPONENTS[2], quantity=10, priority="urgent", created_at=CLOCK,
                        needed_by=CLOCK + timedelta(days=1, hours=2)))
    donor = db.query(User).filter_by(username="donor1").one()
    for i, (name, phone, city) in enumerate(DONOR_NAMES, 1):
        db.add(Donor(id=i, name=name, phone=phone, city=city, blood_group=BLOOD_GROUPS[i % 8],
                     user_id=donor.id if i == 1 else None))
    db.flush()


def initialize(engine, *, fresh):
    if fresh:
        Base.metadata.create_all(engine)
    elif not set(Base.metadata.tables).issubset(inspect(engine).get_table_names()):
        raise RuntimeError("Unrecognized simulator file. Saved data was left untouched.")
    with Session(engine) as db, db.begin():
        if not fresh:
            run = db.get(Run, 1)
            if not run or run.version != VERSION or run.planning_time != CLOCK:
                raise RuntimeError("Incompatible simulation. Preserve the file for migration.")
            return
        db.add(Run(id=1, key=uuid4().hex, version=VERSION, planning_time=CLOCK))
        db.add_all(BloodBank(id=i, **row) for i, row in enumerate(BLOOD_BANKS, 1))
        db.add_all(Hospital(id=i, **row) for i, row in enumerate(HOSPITALS, 1))
        db.flush()
        for row in DEFAULT_USERS:
            name = row["username"]
            db.add(User(username=name, hashed_password=get_password_hash(row["password"]),
                        full_name=row["full_name"], role=row["role"],
                        blood_bank_id=int(name[4:]) if row["role"] == "bloodbank" else None,
                        hospital_id=int(name[8:]) if row["role"] == "hospital" else None))
        db.flush()
        populate(db)


def install(app, sessions):
    def simulation_db(request: Request):
        with sessions() as db:
            writing = request.method not in ("GET", "HEAD", "OPTIONS")
            # Take the lock before authenticating and checking the run. Never release it
            # between that check and a reservation, receipt or reset.
            db.execute(text("BEGIN IMMEDIATE" if writing else "BEGIN"))
            run = db.get(Run, 1)
            key = request.headers.get("X-Simulation-Run")
            if (writing or key) and key != run.key:
                raise HTTPException(409, "Simulation changed. Reload the page.", headers={"X-Run-Stale": "1"})
            db.info.update(clock=run.planning_time, run=run)
            yield db

    app.dependency_overrides[get_db] = simulation_db

    @app.get("/api/simulation")
    def status(db: Session = Depends(get_db)):
        run = db.info["run"]
        return {"id": run.key, "time": run.planning_time, "version": run.version}

    @app.post("/api/simulation/reset")
    def reset(confirmed: bool = False, user=Depends(role_required("admin")), db: Session = Depends(get_db)):
        if not confirmed:
            raise HTTPException(422, "Confirm the shared simulation reset.")
        for model in (Comparison, TransferBatch, Transfer, BlockedRun, RequestAllocation,
                      BloodRequest, InventoryUnit, UsageLog, Donation, Donor, AuditEntry):
            db.query(model).delete(synchronize_session=False)
        run = db.info["run"]
        run.key = uuid4().hex
        populate(db)
        result = {"id": run.key, "time": run.planning_time}
        db.commit()
        return result
