from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user, role_required
from ..constants import BLOOD_GROUPS, COMPONENTS
from ..database import BloodBank, BloodRequest, Hospital, InventoryUnit, UsageLog, User, get_db, read_only, planning_time
from ..planning.forecasting import HORIZON, forecast_all
from ..planning.redistribution import (
    deadline, expiry_alerts, live_batches, project_inventory, redistribution_recs, scheduled_runs,
)
from ..schemas import (
    BloodBankOut, DashboardResponse, DashboardSummary, ExpiryAlert, InventoryByGroup,
    RedistributionRecommendation, ShortageAlert,
)
from .transfers import available_runs, net_shortages

router = APIRouter()
operations_user = role_required("admin", "bloodbank")


def scope(user, bank_id=None):
    if user.role == "admin":
        return bank_id
    if not user.blood_bank_id or bank_id not in (None, user.blood_bank_id):
        raise HTTPException(403, "A linked blood bank is required")
    return user.blood_bank_id


@router.get("/api/blood-banks", response_model=list[BloodBankOut])
def list_banks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(BloodBank).all()


@router.get("/api/inventory")
def inventory(bank_id: int | None = None, current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    site = scope(current_user, bank_id)
    if records := db.info.get("records"):
        return [dict(row, quantity=row["total_quantity"], acquired_date=None,
                     expiry_date=None, days_until_expiry=None) for row in records.groups(site)]
    q = db.query(InventoryUnit)
    if site is not None:
        q = q.filter_by(blood_bank_id=site)
    return [dict(blood_bank_id=i.blood_bank_id, blood_group=i.blood_group,
                 component=i.component, quantity=i.quantity, reserved_quantity=i.reserved_quantity,
                 acquired_date=i.acquired_date, expiry_date=i.expiry_date,
                 days_until_expiry=(i.expiry_date - planning_time(db).date()).days) for i in q]


def inventory_groups(batches, today, component=None):
    if component is not None and component not in COMPONENTS:
        raise HTTPException(422, "Unknown component")
    groups = {(p, g): dict(component=p, blood_group=g, total_quantity=0, reserved_quantity=0,
                           units_expiring_soon=0, expiry_date_soonest=None)
              for p in ([component] if component else COMPONENTS) for g in BLOOD_GROUPS}
    for batch in batches:
        group = groups.get((batch.component, batch.blood_group))
        if not group:
            continue
        group["total_quantity"] += batch.quantity
        group["reserved_quantity"] += batch.reserved_quantity
        if (batch.expiry_date - today).days <= 7:
            group["units_expiring_soon"] += batch.quantity
        if batch.quantity and group["expiry_date_soonest"] is None:
            group["expiry_date_soonest"] = batch.expiry_date.isoformat()
    return list(groups.values())


@router.get("/api/inventory/regional", response_model=list[InventoryByGroup])
def regional_inventory(component: str = COMPONENTS[0],
                       current_user: User = Depends(role_required("admin", "hospital", "bloodbank")),
                       db: Session = Depends(get_db)):
    if current_user.role == "hospital" and not current_user.hospital_id:
        raise HTTPException(403, "A linked hospital is required")
    if current_user.role == "bloodbank":
        scope(current_user)
    if records := db.info.get("records"):
        if component not in COMPONENTS:
            raise HTTPException(422, "Unknown component")
        return records.groups(component=component)
    today = planning_time(db).date()
    return inventory_groups(live_batches(db, today), today, component)


@router.get("/api/inventory/by-group", response_model=list[InventoryByGroup])
def inv_by_group(bank_id: int, current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    scope(current_user, bank_id)
    if not db.get(BloodBank, bank_id):
        raise HTTPException(404, "Blood bank not found")
    if records := db.info.get("records"):
        return records.groups(bank_id)
    today = planning_time(db).date()
    return inventory_groups(live_batches(db, today, bank_id=bank_id), today)


def history(db, site, group, days):
    today = planning_time(db).date()
    q = db.query(UsageLog).filter(
        UsageLog.date >= today - timedelta(days=days), UsageLog.date < today,
        (UsageLog.report_status == "complete") | ((UsageLog.report_status == "event") &
                                                  (UsageLog.source == "fulfillment")),
        UsageLog.available_at.is_(None) | (UsageLog.available_at <= planning_time(db)),
    )
    if site is not None:
        q = q.filter_by(blood_bank_id=site)
    if group:
        q = q.filter_by(blood_group=group)
    return [dict(blood_bank_id=r.blood_bank_id, blood_group=r.blood_group, component=r.component,
                 date=str(r.date), quantity_used=r.quantity_used) for r in q.order_by(UsageLog.date)]


@router.get("/api/usage-history")
def usage_history(bank_id: int | None = None, group: str | None = None, days: int = Query(30, ge=1, le=365),
                  current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    return history(db, scope(current_user, bank_id), group, days)


@router.get("/api/forecasts")
def forecasts(bank_id: int, current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    scope(current_user, bank_id)
    if not db.get(BloodBank, bank_id):
        raise HTTPException(404, "Blood bank not found")
    if records := db.info.get("records"):
        return {"bank_id": bank_id, "frequency": "month", "horizon_days": None,
                "source": records.sources["issues"], "forecasts": records.forecasts(bank_id)}
    return {"bank_id": bank_id, "horizon_days": HORIZON, "forecasts": forecast_all(db, bank_id, today=planning_time(db).date(), as_of=planning_time(db))}


def planning_state(db):
    if db.info.get("records"):
        # No dated batches, daily reports or trips in the historical publications.
        # Never evaluate the simulation schedule for these sites.
        return db.query(BloodBank).all(), [], [], [], [], []
    now = planning_time(db)
    today = now.date()
    banks = db.query(BloodBank).order_by(BloodBank.id).all()
    names = {b.id: b.name for b in banks}
    batches = [b for b in live_batches(db, today) if b.blood_bank_id in names and b.component in COMPONENTS]
    quality = []
    forecasts = [f for f in forecast_all(db, today=today, quality=quality, as_of=now)
                 if f["blood_bank_id"] in names and f["component"] in COMPONENTS]
    orders = db.query(BloodRequest).filter_by(status="pending").all()
    alerts, supply, deficits = project_inventory(batches, names, forecasts, orders=orders, today=today)
    residual = net_shortages(db, deficits, now=now)
    shortages = []
    for row in alerts:
        product = row["blood_group"], row["component"]
        needs = [(deadline(day), qty) for bank, day, qty in residual.get(product, [])
                 if bank == row["blood_bank_id"] and qty]
        if not needs:
            continue
        qty = sum(q for _, q in needs)
        inbound = row["shortage_amount"] - qty
        shortages.append(dict(row, shortage_amount=qty, committed_inbound=inbound,
                              first_needed_date=min(needs)[0].date(),
                              severity="critical" if 2 * qty >= row["predicted_demand"] else "warning",
                              explanation=f"{qty} units still needed after local stock and {inbound} inbound units."))
    ready = {(f["blood_bank_id"], f["blood_group"], f["component"]) for f in forecasts}
    expected = {(b.blood_bank_id, b.blood_group, b.component) for b in batches}
    expected.update((o.destination_bank_id, o.blood_group, o.component) for o in orders if o.destination_bank_id)
    for bank, group, component in expected - {(r["blood_bank_id"], r["blood_group"], r["component"]) for r in quality}:
        quality.append(dict(blood_bank_id=bank, blood_group=group, component=component,
                            status="absent", last_report=None, days_reported=0, missing_days=None))
    eligible = {product: [entry for entry in rows if (entry[0], *product) in ready]
                for product, rows in residual.items()}
    runs = available_runs(db, scheduled_runs(today, now=now))
    recs = redistribution_recs(names, supply, eligible, today, runs=runs)
    return banks, batches, forecasts, quality, shortages, recs


def current_recommendations(db):
    return planning_state(db)[-1]


def visible_routes(rows, site):
    return [r for r in rows if site is None or site in (r["from_bank_id"], r["to_bank_id"])]


def local(rows, site):
    return [row for row in rows if site is None or row["blood_bank_id"] == site]


@router.get("/api/alerts/expiring", response_model=list[ExpiryAlert])
def expiring(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    today = planning_time(db).date()
    batches = live_batches(db, today, bank_id=scope(current_user))
    return expiry_alerts(batches, dict(db.query(BloodBank.id, BloodBank.name).all()), today)


@router.get("/api/alerts/shortages", response_model=list[ShortageAlert])
def shortages(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    site = scope(current_user)
    return local(planning_state(db)[-2], site)


@router.get("/api/alerts/redistribution", response_model=list[RedistributionRecommendation])
def redist(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    site = scope(current_user)
    return visible_routes(current_recommendations(db), site)


@router.get("/api/dashboard", response_model=DashboardResponse)
def dashboard(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    site = scope(current_user)
    if records := db.info.get("records"):
        return records.dashboard(db, site)
    today = planning_time(db).date()
    banks, batches, forecasts, quality, alerts, recs = planning_state(db)
    requests = db.query(BloodRequest)
    hospitals = db.query(Hospital)
    if site is not None:
        batches = [b for b in batches if b.blood_bank_id == site]
        requests = requests.filter_by(destination_bank_id=site)
        hospitals = hospitals.filter(Hospital.id.in_(requests.with_entities(BloodRequest.hospital_id)))
    grouped = inventory_groups(batches, today)
    routes = visible_routes(recs, site)
    short = local(alerts, site)
    return DashboardResponse(
        summary=DashboardSummary(
            total_blood_banks=len(banks) if site is None else 1, total_blood_groups=len(BLOOD_GROUPS),
            total_inventory_units=sum(b.quantity for b in batches),
            total_expiring_soon=sum(g["units_expiring_soon"] for g in grouped),
            total_potential_shortages=len(short), total_redistribution_recs=len(routes),
            forecast_horizon_days=HORIZON, generated_at=planning_time(db), read_only=read_only(),
        ),
        blood_banks=banks, inventory_by_group=grouped, forecasts=local(forecasts, site),
        forecast_quality=local(quality, site), shortage_alerts=short, redistribution_recs=routes,
        expiry_alerts=expiry_alerts(batches, {b.id: b.name for b in banks}, today),
        usage_history=history(db, site, None, 14), blood_requests=requests.all(), hospitals=hospitals.all(),
    )
