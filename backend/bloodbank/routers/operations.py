from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import get_current_user, role_required
from ..database import BloodBank, BloodRequest, Donor, Hospital, InventoryUnit, UsageLog, User, get_db
from ..planning.forecasting import HORIZON, forecast_all
from ..planning.redistribution import expiry_alerts, live_batches, project_inventory, redistribution_recs, scheduled_runs
from ..schemas import (
    BloodBankOut, DashboardResponse, DashboardSummary, ExpiryAlert, InventoryByGroup,
    RedistributionRecommendation, ShortageAlert,
)
from ..constants import BLOOD_GROUPS

router = APIRouter()
operations_user = role_required("admin", "bloodbank")


@router.get("/api/blood-banks", response_model=List[BloodBankOut])
def list_banks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(BloodBank).all()


@router.get("/api/inventory")
def inventory(bank_id: Optional[int] = None, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(InventoryUnit)
    if bank_id:
        q = q.filter(InventoryUnit.blood_bank_id == bank_id)
    today = date.today()
    return [
        {
            "blood_bank_id": i.blood_bank_id, "blood_group": i.blood_group,
            "component": i.component, "quantity": i.quantity,
            "acquired_date": str(i.acquired_date), "expiry_date": str(i.expiry_date),
            "days_until_expiry": (i.expiry_date - today).days,
        }
        for i in q.all()
    ]


def inventory_groups(batches, today):
    groups = {group: {"total_quantity": 0, "units_expiring_soon": 0, "expiry_date_soonest": None}
              for group in BLOOD_GROUPS}
    for batch in batches:
        if batch.blood_group not in groups:
            continue
        group = groups[batch.blood_group]
        group["total_quantity"] += batch.quantity
        if (batch.expiry_date - today).days <= 7:
            group["units_expiring_soon"] += batch.quantity
        if group["expiry_date_soonest"] is None:
            group["expiry_date_soonest"] = batch.expiry_date.isoformat()
    return [{"blood_group": group, **totals} for group, totals in groups.items()]


@router.get("/api/inventory/regional", response_model=List[InventoryByGroup])
def regional_inventory(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    batches = (batch for batch in live_batches(db, today) if (batch.component or "Whole Blood") == "Whole Blood")
    return inventory_groups(batches, today)


@router.get("/api/inventory/by-group", response_model=List[InventoryByGroup])
def inv_by_group(bank_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.get(BloodBank, bank_id) is None:
        raise HTTPException(404, "Blood bank not found")
    today = date.today()
    return inventory_groups(live_batches(db, today, bank_id=bank_id), today)


@router.get("/api/usage-history")
def usage_history(
    bank_id: Optional[int] = None, group: Optional[str] = None, days: int = 30,
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    q = db.query(UsageLog).filter(UsageLog.date >= date.today() - timedelta(days=days))
    if bank_id:
        q = q.filter(UsageLog.blood_bank_id == bank_id)
    if group:
        q = q.filter(UsageLog.blood_group == group)
    return [
        {"blood_bank_id": r.blood_bank_id, "blood_group": r.blood_group, "date": str(r.date), "quantity_used": r.quantity_used}
        for r in q.order_by(UsageLog.date).all()
    ]


@router.get("/api/forecasts")
def forecasts(bank_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.get(BloodBank, bank_id) is None:
        raise HTTPException(404, "Blood bank not found")
    return {"bank_id": bank_id, "horizon_days": HORIZON, "forecasts": forecast_all(db, bank_id)}


def bank_names(db):
    return dict(db.query(BloodBank.id, BloodBank.name).all())


@router.get("/api/alerts/expiring", response_model=List[ExpiryAlert])
def expiring(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    today = date.today()
    return expiry_alerts(live_batches(db, today), bank_names(db), today)


@router.get("/api/alerts/shortages", response_model=List[ShortageAlert])
def shortages(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    today = date.today()
    alerts, _, _ = project_inventory(live_batches(db, today), bank_names(db), forecast_all(db, today=today))
    return alerts


@router.get("/api/alerts/redistribution", response_model=List[RedistributionRecommendation])
def redist(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    today = date.today()
    names = bank_names(db)
    _, supply, demand = project_inventory(live_batches(db, today), names, forecast_all(db, today=today))
    return redistribution_recs(names, supply, demand, today, runs=scheduled_runs(today))


@router.get("/api/dashboard", response_model=DashboardResponse)
def dashboard(current_user: User = Depends(operations_user), db: Session = Depends(get_db)):
    banks = db.query(BloodBank).order_by(BloodBank.id).all()
    names = {bank.id: bank.name for bank in banks}
    today = date.today()
    batches = [batch for batch in live_batches(db, today) if batch.blood_bank_id in names]
    inv_by_group = inventory_groups(batches, today)
    all_fc = [forecast for forecast in forecast_all(db, today=today) if forecast["blood_bank_id"] in names]
    exp_alerts = expiry_alerts(batches, names, today)
    short_alerts, supply, demand = project_inventory(batches, names, all_fc)
    redist_recs = redistribution_recs(names, supply, demand, today, runs=scheduled_runs(today))

    usage = (
        db.query(UsageLog)
        .filter(UsageLog.date >= today - timedelta(days=14))
        .order_by(UsageLog.date)
        .all()
    )
    total_inv = sum(batch.quantity for batch in batches)
    requests_ = db.query(BloodRequest).all()
    donors = db.query(Donor).all() if current_user.role == "admin" else []
    hospitals = db.query(Hospital).all()

    summary = DashboardSummary(
        total_blood_banks=len(banks), total_blood_groups=len(BLOOD_GROUPS),
        total_inventory_units=total_inv,
        total_expiring_soon=sum(group["units_expiring_soon"] for group in inv_by_group),
        total_potential_shortages=len(short_alerts), total_redistribution_recs=len(redist_recs),
        forecast_horizon_days=HORIZON, generated_at=datetime.now(),
    )

    return DashboardResponse(
        summary=summary,
        blood_banks=banks,
        inventory_by_group=inv_by_group,
        forecasts=all_fc,
        expiry_alerts=exp_alerts,
        shortage_alerts=short_alerts,
        redistribution_recs=redist_recs,
        usage_history=[
            {"blood_bank_id": r.blood_bank_id, "blood_group": r.blood_group, "date": str(r.date), "quantity_used": r.quantity_used}
            for r in usage
        ],
        blood_requests=requests_,
        donors=donors,
        hospitals=hospitals,
    )
