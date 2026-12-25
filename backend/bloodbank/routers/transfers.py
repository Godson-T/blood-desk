"""Facility-to-facility transfers. A hold is part of the same stock balance as hospital orders."""
from collections import defaultdict
from contextlib import contextmanager
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Path
from pydantic import BaseModel, Field, StrictInt
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, func, or_, text
from sqlalchemy.orm import Session, relationship, selectinload

from ..audit import record
from ..auth import role_required
from ..database import Base, InventoryUnit, User, get_db
from ..planning.redistribution import deadline, scheduled_runs
from ..schemas import RedistributionRecommendation

router = APIRouter(prefix="/api/transfers")
reader = role_required("admin", "bloodbank")
staff = role_required("bloodbank")
HELD = ("reserved", "approved")
ACTIVE = (*HELD, "dispatched")


class Transfer(Base):
    __tablename__ = "transfers"
    id = Column(Integer, primary_key=True)
    from_bank_id = Column(Integer, ForeignKey("blood_banks.id"), nullable=False)
    to_bank_id = Column(Integer, ForeignKey("blood_banks.id"), nullable=False)
    blood_group = Column(String, nullable=False)
    component = Column(String, nullable=False)
    quantity = Column(Integer, nullable=False)
    courier_code = Column(String, nullable=False)
    departure_at = Column(DateTime, nullable=False, index=True)
    arrival_at = Column(DateTime, nullable=False)
    latest_arrival_at = Column(DateTime, nullable=False)
    status = Column(String, nullable=False, default="reserved", index=True)
    version = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime, nullable=False, default=datetime.now)
    approved_at = Column(DateTime)
    dispatched_at = Column(DateTime)
    received_at = Column(DateTime)
    closed_at = Column(DateTime)
    reason = Column(String)
    resolution = Column(String)
    batches = relationship("TransferBatch", order_by="TransferBatch.inventory_id")


class TransferBatch(Base):
    __tablename__ = "transfer_batches"
    transfer_id = Column(Integer, ForeignKey("transfers.id"), primary_key=True)
    inventory_id = Column(Integer, ForeignKey("inventory_units.id"), primary_key=True)
    acquired_date = Column(Date, nullable=False)
    expiry_date = Column(Date, nullable=False)
    quantity = Column(Integer, nullable=False)
    accepted = Column(Integer)
    destination_inventory_id = Column(Integer, ForeignKey("inventory_units.id"))


class BlockedRun(Base):
    __tablename__ = "blocked_runs"
    courier_code = Column(String, primary_key=True)
    departure_at = Column(DateTime, primary_key=True)
    reason = Column(String, nullable=False)


def available_runs(db, runs):
    """One capacity budget per dated departure, shared by every product."""
    if not runs:
        return []
    times = {r[3] for r in runs}
    blocked = set(db.query(BlockedRun.courier_code, BlockedRun.departure_at)
                  .filter(BlockedRun.departure_at.in_(times)).all())
    booked = {(code, departure): amount for code, departure, amount in
              db.query(Transfer.courier_code, Transfer.departure_at, func.sum(Transfer.quantity))
              .filter(Transfer.departure_at.in_(times), Transfer.status != "cancelled")
              .group_by(Transfer.courier_code, Transfer.departure_at)}
    free = []
    for run in runs:
        key = run[0], run[3]
        remaining = run[5] - booked.get(key, 0)
        if key not in blocked and remaining > 0:
            free.append((*run[:5], remaining))
    return free


def inbound_commitments(db, now=None, *, received_only=False):
    now = now or datetime.now()
    incoming = defaultdict(list)
    statuses = () if received_only else ACTIVE
    if "run" in db.info:
        # Simulated receipts arrive after the fixed planning time. They are not yet
        # on hand at that instant, but can satisfy demand on or after arrival.
        statuses += ("received", "discrepancy", "reconciled")
    rows = db.query(Transfer).options(selectinload(Transfer.batches)).filter(Transfer.status.in_(statuses)).all()
    capacity = {}
    if any(row.status in HELD for row in rows):
        capacity = {run[:5]: run[5] for run in scheduled_runs(now.date(), now=now)}
    loads = defaultdict(int)
    for row in rows:
        loads[row.courier_code, row.departure_at] += row.quantity
    for row in rows:
        if row.status in HELD:
            run = (row.courier_code, row.from_bank_id, row.to_bank_id, row.departure_at, row.arrival_at)
            if row.departure_at <= now or capacity.get(run, 0) < loads[row.courier_code, row.departure_at]:
                continue
        if not now <= row.arrival_at <= row.latest_arrival_at:
            continue
        for batch in row.batches:
            quantity = batch.quantity if row.status in ACTIVE else batch.accepted
            if quantity and batch.expiry_date > row.arrival_at.date():
                incoming[row.to_bank_id, row.blood_group, row.component].append(
                    (row.arrival_at, batch.expiry_date, quantity))
    return incoming


def net_shortages(db, shortages, now=None, commitments=None):
    """Consume each commitment only once against chronological demand, earliest expiry first."""
    if commitments is None:
        commitments = inbound_commitments(db, now)
    pool = {key: sorted(map(list, batches), key=lambda item: item[1]) for key, batches in commitments.items()}
    remaining = defaultdict(list)
    for product, deficits in shortages.items():
        for bank, day, needed in sorted(deficits, key=lambda item: deadline(item[1])):
            due = deadline(day)
            for lot in pool.get((bank, *product), ()):
                if lot[0] <= due and due.date() < lot[1]:
                    used = min(lot[2], needed)
                    lot[2] -= used
                    needed -= used
                    if not needed:
                        break
            if needed:
                remaining[product].append((bank, day, needed))
    return remaining


def _bank(user):
    if user.role != "bloodbank" or not user.active or not user.blood_bank_id:
        raise HTTPException(403, "A linked blood bank account is required")
    return user.blood_bank_id


@contextmanager
def _write(db):
    # Acquire the SQLite writer lock before re-reading the plan or any inventory.
    try:
        if "run" not in db.info:
            db.rollback()
            db.execute(text("BEGIN IMMEDIATE"))
        yield
        db.commit()
    except Exception:
        db.rollback()
        raise


def _details(row):
    return {
        **{field.name: getattr(row, field.name) for field in Transfer.__table__.columns},
        "batches": [{field.name: getattr(batch, field.name) for field in TransferBatch.__table__.columns}
                    for batch in row.batches],
    }


def _audit(db, user, action, row):
    db.flush()
    details = _details(row)
    record(db, user, f"transfer.{action}", "transfer", row.id, details)
    return details


@router.get("")
def list_transfers(user: User = Depends(reader), db: Session = Depends(get_db)):
    query = db.query(Transfer).options(selectinload(Transfer.batches))
    if user.role != "admin":
        bank = _bank(user)
        query = query.filter(or_(Transfer.from_bank_id == bank, Transfer.to_bank_id == bank))
    results = [_details(row) for row in query.order_by(Transfer.id.desc())]
    if "run" in db.info:
        from ..simulation import Comparison
        snapshots = {item.transfer_id: item for item in db.query(Comparison)}
        for item in results:
            comparison = snapshots[item["id"]]
            item["comparison"] = dict(before=comparison.before, after=comparison.after)
    return results


@router.post("", status_code=201)
def reserve(proposal: RedistributionRecommendation, user: User = Depends(staff), db: Session = Depends(get_db)):
    from .operations import current_recommendations

    with _write(db):
        if _bank(user) != proposal.from_bank_id:
            raise HTTPException(403, "Only the sending bank can reserve stock")
        if not any(RedistributionRecommendation.model_validate(rec) == proposal
                   for rec in current_recommendations(db)):
            raise HTTPException(409, "The proposal changed. Refresh and review the latest plan.")
        now = db.info.get("clock") or datetime.now()
        if not now < proposal.departure_at < proposal.arrival_at <= proposal.latest_arrival_at:
            raise HTTPException(409, "The scheduled run is no longer feasible")
        # The plan includes remaining run capacity. Replaying a booked proposal cannot
        # match it, but a later increase in demand may justify an additional booking.
        row = Transfer(quantity=proposal.recommended_quantity, **proposal.model_dump(include={
            "from_bank_id", "to_bank_id", "blood_group", "component", "courier_code", "departure_at",
            "arrival_at", "latest_arrival_at",
        }))
        if "run" in db.info:
            from ..simulation import Comparison, snapshot
            row.created_at = now
            before = snapshot(db, row)
        stock = db.query(InventoryUnit).filter(
            InventoryUnit.blood_bank_id == row.from_bank_id, InventoryUnit.blood_group == row.blood_group,
            func.coalesce(InventoryUnit.component, "Whole Blood") == row.component,
            InventoryUnit.acquired_date <= now.date(), InventoryUnit.expiry_date > row.arrival_at.date(),
            InventoryUnit.quantity > InventoryUnit.reserved_quantity, InventoryUnit.reserved_quantity >= 0,
        ).order_by(InventoryUnit.id).all()
        for part in proposal.quantity_by_expiry:
            needed = part.quantity
            for lot in stock:
                if lot.expiry_date != part.expiry_date:
                    continue
                take = min(needed, lot.quantity - lot.reserved_quantity)
                lot.reserved_quantity += take
                row.batches.append(TransferBatch(inventory_id=lot.id, acquired_date=lot.acquired_date,
                                                 expiry_date=lot.expiry_date, quantity=take))
                needed -= take
                if not needed:
                    break
            if needed:
                raise HTTPException(409, "Insufficient unreserved stock for the proposed expiry dates")
        if not 0 < sum(b.quantity for b in row.batches) == row.quantity <= proposal.run_capacity:
            raise HTTPException(409, "The proposed quantity is unavailable")
        db.add(row)
        if "run" in db.info:
            db.flush()
            db.add(Comparison(transfer_id=row.id, before=before))
        return _audit(db, user, "reserve", row)


class Update(BaseModel):
    model_config = {"extra": "forbid"}
    version: int = Field(gt=0, strict=True)
    reason: Literal["declined", "stock_issue", "no_longer_needed", "courier_unavailable", "delay",
                    "short_delivery", "damaged", "expired", "temperature", "other_discrepancy",
                    "loss_confirmed", "rejection_confirmed"] | None = None
    arrival_at: datetime | None = None
    accepted: dict[int, StrictInt] | None = None


def _check_run(db, row, now):
    key = row.courier_code, row.departure_at
    runs = scheduled_runs(now.date(), now=now)
    booked = db.query(func.sum(Transfer.quantity)).filter_by(
        courier_code=row.courier_code, departure_at=row.departure_at).filter(Transfer.status != "cancelled").scalar()
    if db.get(BlockedRun, key) or not any(
        run[:5] == (row.courier_code, row.from_bank_id, row.to_bank_id, row.departure_at, row.arrival_at)
        and run[5] >= booked for run in runs
    ):
        raise HTTPException(409, "The departure passed or the schedule changed. Cancel and replan.")


def _held_stock(db, row, action, now):
    if sum(b.quantity for b in row.batches) != row.quantity:
        raise HTTPException(409, "Transfer total needs review")
    for batch in row.batches:
        lot = db.get(InventoryUnit, batch.inventory_id)
        if (not lot or lot.blood_bank_id != row.from_bank_id or lot.blood_group != row.blood_group
                or (lot.component or "Whole Blood") != row.component or lot.expiry_date != batch.expiry_date
                or lot.acquired_date != batch.acquired_date or not 0 < batch.quantity <= lot.reserved_quantity <= lot.quantity):
            raise HTTPException(409, "Source batch or reservation changed. Check inventory.")
        if action != "cancel" and (lot.acquired_date > now.date() or lot.expiry_date <= row.arrival_at.date()):
            raise HTTPException(409, "Batch is unavailable for the planned arrival")
        if action in ("cancel", "dispatch"):
            lot.reserved_quantity -= batch.quantity
        if action == "dispatch":
            lot.quantity -= batch.quantity


def _receive(db, row, update, now):
    if not update.accepted or set(update.accepted) != {b.inventory_id for b in row.batches}:
        raise HTTPException(422, "Enter the accepted quantity for each source batch")
    complete = True
    for batch in row.batches:
        count = update.accepted[batch.inventory_id]
        if not 0 <= count <= batch.quantity or (count and batch.expiry_date <= now.date()):
            raise HTTPException(409, "Check the accepted quantity. Expired units cannot enter stock.")
        complete &= count == batch.quantity
        batch.accepted = count
        if count:
            acquired = row.arrival_at.date() if "run" in db.info else batch.acquired_date
            lot = InventoryUnit(blood_bank_id=row.to_bank_id, blood_group=row.blood_group, component=row.component,
                                quantity=count, acquired_date=acquired, expiry_date=batch.expiry_date)
            db.add(lot)
            db.flush()
            batch.destination_inventory_id = lot.id
    if not complete and update.reason not in ("short_delivery", "damaged", "expired", "temperature", "other_discrepancy"):
        raise HTTPException(422, "Choose the reason for the discrepancy")
    row.received_at = now
    row.status = "received" if complete else "discrepancy"
    if complete:
        row.closed_at = now
    else:
        row.reason = update.reason


def _disrupt(db, user, row, action, update, now):
    """Stop new bookings, release undispatched siblings and retain in-transit custody."""
    reason = "delay" if action == "delay" else "courier_unavailable"
    trip = dict(courier_code=row.courier_code, departure_at=row.departure_at)
    affected = db.query(Transfer).filter_by(**trip).filter(Transfer.status.in_(ACTIVE)).all()
    db.merge(BlockedRun(**trip, reason=reason))
    if action == "delay":
        eta = update.arrival_at
        if not eta or eta.tzinfo or eta <= max(now, row.arrival_at):
            raise HTTPException(422, "Enter a later arrival in local facility time")
    elif any(t.status == "dispatched" for t in affected):
        raise HTTPException(409, "Stock has left the bank. Record a delay or reconcile delivery.")
    for affected_row in affected:
        if affected_row.status in HELD:
            _held_stock(db, affected_row, "cancel", now)
            affected_row.status = "cancelled"
            affected_row.closed_at = now
        if action == "delay":
            affected_row.arrival_at = eta
        affected_row.reason = reason
        affected_row.version += 1
        _audit(db, user, action, affected_row)


Action = Literal["approve", "dispatch", "receive", "reconcile", "cancel", "delay", "block"]


@router.put("/{transfer_id}/{action}")
def change(action: Action, update: Update, transfer_id: int = Path(gt=0, le=2**63 - 1),
           user: User = Depends(staff), db: Session = Depends(get_db)):
    with _write(db):
        bank = _bank(user)
        row = db.get(Transfer, transfer_id)
        if not row or bank not in (row.from_bank_id, row.to_bank_id):
            raise HTTPException(404, "Transfer not found")
        destination = action in ("approve", "receive")
        if action != "cancel" and bank != (row.to_bank_id if destination else row.from_bank_id):
            raise HTTPException(403, "The other facility must perform this action")
        valid = {"approve": ("reserved",), "dispatch": ("approved",), "receive": ("dispatched",),
                 "cancel": HELD, "reconcile": ("discrepancy",), "delay": ACTIVE, "block": HELD}
        if row.version != update.version or row.status not in valid[action]:
            raise HTTPException(409, "Transfer state changed. Refresh and review it before continuing.")
        now = db.info.get("clock") or datetime.now()
        if action in ("block", "delay"):
            _disrupt(db, user, row, action, update, now)
            return _details(row)
        if action in ("approve", "dispatch"):
            _check_run(db, row, now)
            _held_stock(db, row, action, now)
            if action == "approve":
                row.status, row.approved_at = "approved", now
            else:
                row.status = "dispatched"
                row.dispatched_at = row.departure_at if "run" in db.info else now
        elif action == "cancel":
            if update.reason not in ("declined", "stock_issue", "no_longer_needed", "courier_unavailable"):
                raise HTTPException(422, "Choose a cancellation reason")
            _held_stock(db, row, action, now)
            row.status, row.closed_at, row.reason = "cancelled", now, update.reason
        elif action == "receive":
            _receive(db, row, update, row.arrival_at if "run" in db.info else now)
            if "run" in db.info:
                from ..simulation import Comparison, snapshot
                db.flush()
                db.get(Comparison, row.id).after = snapshot(db, row)
        elif action == "reconcile":
            if update.reason not in ("loss_confirmed", "rejection_confirmed"):
                raise HTTPException(422, "Confirm disposition of all unaccepted units")
            row.status, row.closed_at, row.resolution = "reconciled", max(now, row.received_at or now), update.reason
        row.version += 1
        return _audit(db, user, action, row)
