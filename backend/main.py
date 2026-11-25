"""
BloodBank Pro — FastAPI Backend (JWT auth + real-time SSE alerts)
===================================================================
Run:       uvicorn main:app --reload --port 8000
API docs:  http://localhost:8000/docs
"""
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date, datetime, timedelta

from database import get_db, init_db, BloodBank, InventoryUnit, UsageLog, Donor, Donation, Hospital, BloodRequest, User
from models import (
    BloodBankOut, InventoryOut, InventoryByGroup, UsageLogOut, ForecastOut,
    ExpiryAlert, ShortageAlert, RedistributionRecommendation,
    BloodRequestOut, DonorOut, HospitalOut,
    DashboardResponse, DashboardSummary, HealthResponse,
    Token, TokenData, LoginInput, UserOut,
)
from auth import create_access_token, get_current_user, role_required, get_password_hash, verify_password
from forecasting import forecast_all, HORIZON
from alerts import expiry_alerts, shortage_alerts, redistribution_recs
from sse import broadcaster

init_db()

app = FastAPI(title="BloodBank Pro", version="2.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]


# ============================================================
#  AUTH
# ============================================================
@app.post("/api/auth/login", response_model=Token)
def login(body: LoginInput, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token({"sub": user.id, "role": user.role})
    return Token(
        access_token=token, token_type="bearer",
        role=user.role, user_id=user.id, full_name=user.full_name,
    )


@app.get("/api/auth/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/api/auth/users", response_model=List[UserOut])
def list_users(current_user: User = Depends(role_required("admin")), db: Session = Depends(get_db)):
    return db.query(User).all()


# ============================================================
#  SSE — REAL-TIME ALERTS
# ============================================================
@app.get("/api/events")
async def sse_events(request: Request):
    async def event_generator():
        async for msg in broadcaster.listen():
            if await request.is_disconnected():
                break
            yield msg
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/alerts/test")
async def test_alert(db: Session = Depends(get_db)):
    """Manually trigger a demo SSE alert to every connected client."""
    exp = expiry_alerts(db)
    bank_ids = [b.id for b in db.query(BloodBank).all()]
    fc = []
    for bid in bank_ids:
        fc.extend(forecast_all(db, bid))
    short = shortage_alerts(db, fc)
    all_alerts = (exp or []) + (short or [])

    if all_alerts:
        a = all_alerts[0]
        await broadcaster.publish({
            "type": "alert",
            "title": "New Alert Detected",
            "message": a.get("explanation", str(a)),
            "severity": a.get("severity", "warning"),
            "time": datetime.now().isoformat(),
        })
    return {"sent": bool(all_alerts), "count": len(all_alerts)}


# ============================================================
#  HEALTH
# ============================================================
@app.get("/api/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)):
    try:
        db.query(BloodBank).first()
        db_status = "connected"
    except Exception:
        db_status = "error"
    return HealthResponse(status="ok", timestamp=datetime.now(), database=db_status)


# ============================================================
#  BLOOD BANKS
# ============================================================
@app.get("/api/blood-banks", response_model=List[BloodBankOut])
def list_banks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(BloodBank).all()


# ============================================================
#  INVENTORY
# ============================================================
@app.get("/api/inventory")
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


@app.get("/api/inventory/by-group")
def inv_by_group(bank_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(InventoryUnit).filter(InventoryUnit.blood_bank_id == bank_id).all()
    today = date.today()
    groups = {}
    for r in rows:
        g = r.blood_group
        groups.setdefault(g, {"total": 0, "expiring": 0, "soonest": None})
        groups[g]["total"] += r.quantity
        if (r.expiry_date - today).days <= 7:
            groups[g]["expiring"] += r.quantity
        if groups[g]["soonest"] is None or r.expiry_date < groups[g]["soonest"]:
            groups[g]["soonest"] = r.expiry_date
    return [
        {
            "blood_group": g, "total_quantity": v["total"],
            "units_expiring_soon": v["expiring"],
            "expiry_date_soonest": str(v["soonest"]) if v["soonest"] else None,
        }
        for g, v in groups.items()
    ]


# ============================================================
#  USAGE HISTORY
# ============================================================
@app.get("/api/usage-history")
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


# ============================================================
#  FORECASTS
# ============================================================
@app.get("/api/forecasts")
def forecasts(bank_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"bank_id": bank_id, "horizon_days": HORIZON, "forecasts": forecast_all(db, bank_id)}


# ============================================================
#  ALERTS
# ============================================================
@app.get("/api/alerts/expiring")
def expiring(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return expiry_alerts(db)


@app.get("/api/alerts/shortages")
def shortages(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bank_ids = [b.id for b in db.query(BloodBank.id).all()]
    fc = []
    for bid in bank_ids:
        fc.extend(forecast_all(db, bid))
    return shortage_alerts(db, fc)


@app.get("/api/alerts/redistribution")
def redist(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    exp = expiry_alerts(db)
    fc = []
    for b in db.query(BloodBank).all():
        fc.extend(forecast_all(db, b.id))
    return redistribution_recs(db, exp, shortage_alerts(db, fc))


# ============================================================
#  DASHBOARD — everything in one call
# ============================================================
@app.get("/api/dashboard", response_model=DashboardResponse)
def dashboard(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    banks = db.query(BloodBank).all()
    today = date.today()

    inv_by_group = []
    for g in BLOOD_GROUPS:
        rows = db.query(InventoryUnit).filter(InventoryUnit.blood_group == g).all()
        total = sum(r.quantity for r in rows)
        exp = sum(r.quantity for r in rows if (r.expiry_date - today).days <= 7)
        soonest = min((r.expiry_date for r in rows if r.expiry_date >= today), default=None)
        inv_by_group.append({
            "blood_group": g, "total_quantity": total, "units_expiring_soon": exp,
            "expiry_date_soonest": str(soonest) if soonest else None,
        })

    all_fc = []
    for b in banks:
        all_fc.extend(forecast_all(db, b.id))

    exp_alerts = expiry_alerts(db)
    short_alerts = shortage_alerts(db, all_fc)
    redist_recs = redistribution_recs(db, exp_alerts, short_alerts)

    usage = (
        db.query(UsageLog)
        .filter(UsageLog.date >= today - timedelta(days=14))
        .order_by(UsageLog.date)
        .all()
    )
    total_inv = sum(r.quantity for r in db.query(InventoryUnit).all())

    requests_ = db.query(BloodRequest).all()
    donors = db.query(Donor).all()
    hospitals = db.query(Hospital).all()

    summary = DashboardSummary(
        total_blood_banks=len(banks), total_blood_groups=len(BLOOD_GROUPS),
        total_inventory_units=total_inv, total_expiring_soon=len(exp_alerts),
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


# ============================================================
#  DONORS
# ============================================================
@app.post("/api/donors", response_model=DonorOut)
def create_donor(name: str, phone: str, blood_group: str, city: str,
                  current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = None
    if current_user.role == "donor":
        d = db.query(Donor).filter(Donor.user_id == current_user.id).first()
        if d is None:
            d = db.query(Donor).filter(func.lower(Donor.name) == current_user.full_name.lower()).first()
        if d is not None:
            d.user_id = current_user.id
            d.name = name
            d.phone = phone
            d.blood_group = blood_group
            d.city = city
            d.eligible = 1

    if d is None:
        d = Donor(
            name=name, phone=phone, blood_group=blood_group, city=city,
            eligible=1, user_id=current_user.id if current_user.role == "donor" else None,
        )
    db.add(d)
    db.commit()
    db.refresh(d)
    return d


@app.get("/api/donors", response_model=List[DonorOut])
def list_donors(blood_group: Optional[str] = None, city: Optional[str] = None,
                 current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Donor)
    if blood_group:
        q = q.filter(Donor.blood_group == blood_group)
    if city:
        q = q.filter(Donor.city == city)
    return q.all()


@app.get("/api/donors/me/rewards")
def donor_rewards(current_user: User = Depends(role_required("donor")), db: Session = Depends(get_db)):
    donor = db.query(Donor).filter(Donor.user_id == current_user.id).first()
    if donor is None:
        donor = db.query(Donor).filter(func.lower(Donor.name) == current_user.full_name.lower()).first()
        if donor is not None:
            donor.user_id = current_user.id
            db.commit()

    if donor is None:
        return {"donor": None, "bb_coins": 0, "donation_count": 0, "donations": []}

    donations = (
        db.query(Donation, User.full_name)
        .join(User, User.id == Donation.recorded_by_user_id)
        .filter(Donation.donor_id == donor.id)
        .order_by(Donation.donated_on.desc(), Donation.id.desc())
        .all()
    )
    return {
        "donor": DonorOut.model_validate(donor).model_dump(mode="json"),
        "bb_coins": sum(donation.coins_awarded for donation, _ in donations),
        "donation_count": len(donations),
        "donations": [
            {
                "id": donation.id,
                "donated_on": donation.donated_on,
                "coins_awarded": donation.coins_awarded,
                "verified_by": recorded_by,
            }
            for donation, recorded_by in donations
        ],
    }


@app.get("/api/admin/donors/rewards")
def admin_donor_rewards(current_user: User = Depends(role_required("admin")), db: Session = Depends(get_db)):
    rows = (
        db.query(
            Donor,
            func.coalesce(func.sum(Donation.coins_awarded), 0).label("bb_coins"),
            func.count(Donation.id).label("donation_count"),
        )
        .outerjoin(Donation, Donation.donor_id == Donor.id)
        .group_by(Donor.id)
        .order_by(Donor.name)
        .all()
    )
    return [
        {
            "id": donor.id,
            "name": donor.name,
            "blood_group": donor.blood_group,
            "city": donor.city,
            "last_donation": donor.last_donation,
            "bb_coins": int(bb_coins),
            "donation_count": donation_count,
            "shirt_notebook_earned": bb_coins >= 1000,
            "amazon_gift_card_earned": bb_coins >= 10000,
        }
        for donor, bb_coins, donation_count in rows
    ]


@app.post("/api/admin/donors/{donor_id}/donations")
def record_donation(
    donor_id: int,
    current_user: User = Depends(role_required("admin")),
    db: Session = Depends(get_db),
):
    donor = db.query(Donor).filter(Donor.id == donor_id).first()
    if donor is None:
        raise HTTPException(status_code=404, detail="Donor not found")

    donated_on = date.today()
    if db.query(Donation).filter_by(donor_id=donor_id, donated_on=donated_on).first():
        raise HTTPException(status_code=409, detail="A donation is already recorded for this donor today")

    donation = Donation(
        donor_id=donor_id,
        donated_on=donated_on,
        coins_awarded=100,
        recorded_by_user_id=current_user.id,
    )
    donor.last_donation = donated_on
    try:
        db.add(donation)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A donation is already recorded for this donor today")

    bb_coins = (
        db.query(func.coalesce(func.sum(Donation.coins_awarded), 0))
        .filter(Donation.donor_id == donor_id)
        .scalar()
    )
    return {
        "donation_id": donation.id,
        "donor_id": donor_id,
        "donated_on": donated_on,
        "coins_awarded": donation.coins_awarded,
        "bb_coins": int(bb_coins),
    }


# ============================================================
#  HOSPITAL REQUESTS
# ============================================================
@app.post("/api/requests", response_model=BloodRequestOut)
def create_request(
    blood_group: str,
    quantity: int,
    priority: str = "normal",
    hospital_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "hospital":
        hospital = db.query(Hospital).filter(func.lower(Hospital.name) == current_user.full_name.lower()).first()
        if hospital is None:
            raise HTTPException(status_code=403, detail="No hospital profile is linked to this account")
        hospital_id = hospital.id
    elif current_user.role != "admin" or hospital_id is None:
        raise HTTPException(status_code=403, detail="Only hospital users can submit blood requests")

    r = BloodRequest(hospital_id=hospital_id, blood_group=blood_group, quantity=quantity, priority=priority)
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


@app.get("/api/requests", response_model=List[BloodRequestOut])
def list_requests(status: Optional[str] = None,
                   current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(BloodRequest)
    if current_user.role == "hospital":
        hospital = db.query(Hospital).filter(func.lower(Hospital.name) == current_user.full_name.lower()).first()
        if hospital is None:
            return []
        q = q.filter(BloodRequest.hospital_id == hospital.id)
    elif current_user.role not in ("admin", "bloodbank"):
        raise HTTPException(status_code=403, detail="Forbidden — insufficient role")
    if status:
        q = q.filter(BloodRequest.status == status)
    return q.all()


@app.put("/api/requests/{req_id}/fulfill", response_model=BloodRequestOut)
def fulfill_request(req_id: int, bank_id: int,
                     current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ("admin", "bloodbank"):
        raise HTTPException(status_code=403, detail="Forbidden — insufficient role")
    if current_user.role == "bloodbank":
        bank = db.query(BloodBank).filter(func.lower(BloodBank.name) == current_user.full_name.lower()).first()
        if bank is None or bank.id != bank_id:
            raise HTTPException(status_code=403, detail="A blood bank can only fulfil requests from its own inventory")
    r = db.get(BloodRequest, req_id)
    if not r:
        raise HTTPException(404, "Request not found")
    r.status = "fulfilled"
    r.blood_bank_id = bank_id
    db.commit()
    db.refresh(r)
    return r


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
