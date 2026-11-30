from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..constants import BLOOD_GROUPS
from ..database import BloodBank, BloodRequest, Hospital, InventoryUnit, UsageLog, User, get_db
from ..schemas import BloodRequestOut

router = APIRouter()


@router.post("/api/requests", response_model=BloodRequestOut)
def create_request(
    blood_group: str,
    quantity: int = Query(gt=0),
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

    if blood_group not in BLOOD_GROUPS or priority not in ("normal", "urgent"):
        raise HTTPException(422, "Invalid blood group or request priority")
    if db.get(Hospital, hospital_id) is None:
        raise HTTPException(404, "Hospital not found")

    r = BloodRequest(hospital_id=hospital_id, blood_group=blood_group, quantity=quantity, priority=priority)
    db.add(r)
    db.commit()
    db.refresh(r)
    return r


@router.get("/api/requests", response_model=List[BloodRequestOut])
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


@router.put("/api/requests/{req_id}/fulfill", response_model=BloodRequestOut)
def fulfill_request(req_id: int, bank_id: int,
                     current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    actor_role, actor_name = current_user.role, current_user.full_name
    if actor_role not in ("admin", "bloodbank"):
        raise HTTPException(403, "Only blood banks and administrators can fulfill requests")

    # Serialize stock checks and writes across concurrent SQLite requests.
    db.rollback()
    db.execute(text("BEGIN IMMEDIATE"))
    bank = db.get(BloodBank, bank_id)
    if bank is None:
        raise HTTPException(404, "Blood bank not found")
    if actor_role == "bloodbank" and bank.name.casefold() != actor_name.casefold():
        raise HTTPException(403, "A blood bank can only fulfill requests from its own inventory")

    r = db.get(BloodRequest, req_id)
    if r is None:
        raise HTTPException(404, "Request not found")
    if r.status == "fulfilled" and r.blood_bank_id == bank_id:
        return r
    if r.status != "pending":
        raise HTTPException(409, "This request is no longer pending")
    if r.quantity <= 0 or r.blood_group not in BLOOD_GROUPS:
        raise HTTPException(409, "This request has invalid stock requirements")

    today = date.today()
    batches = (db.query(InventoryUnit)
               .filter(InventoryUnit.blood_bank_id == bank_id,
                       InventoryUnit.blood_group == r.blood_group,
                       func.coalesce(InventoryUnit.component, "Whole Blood") == "Whole Blood",
                       InventoryUnit.acquired_date <= today,
                       InventoryUnit.expiry_date > today, InventoryUnit.quantity > 0)
               .order_by(InventoryUnit.expiry_date, InventoryUnit.id).all())
    if sum(batch.quantity for batch in batches) < r.quantity:
        raise HTTPException(409, "Insufficient unexpired stock for this request")

    remaining = r.quantity
    for batch in batches:
        issued = min(remaining, batch.quantity)
        batch.quantity -= issued
        remaining -= issued
        if remaining == 0:
            break
    db.add(UsageLog(
        blood_bank_id=bank_id, blood_group=r.blood_group, component="Whole Blood",
        date=today, quantity_used=r.quantity,
    ))
    r.status = "fulfilled"
    r.blood_bank_id = bank_id
    db.commit()
    db.refresh(r)
    return r
