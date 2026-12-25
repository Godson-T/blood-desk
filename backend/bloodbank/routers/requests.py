"""Hospital orders and stock commitments, serialized with the inventory change."""
from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from ..audit import record
from ..auth import get_current_user
from ..constants import BLOOD_GROUPS, COMPONENTS
from ..database import (
    BloodBank, BloodRequest, Hospital, InventoryUnit, RequestAllocation,
    UsageLog, User, get_db,
)
from ..schemas import BloodRequestOut

router = APIRouter()
PositiveInt = Annotated[int, Query(gt=0, le=2**31 - 1)]
Action = Literal["reserve", "release", "fulfill", "cancel", "reject", "unmet"]
REASONS = {
    "reject": {"Wrong blood bank", "Duplicate request", "Incorrect request details", "Component not supplied"},
    "unmet": {"Insufficient stock", "No stock valid through deadline", "Transport unavailable", "Deadline passed"},
    "cancel": {"No longer required", "Supplied elsewhere", "Duplicate request", "Incorrect request details"},
}
CLOSED = {"cancel": "cancelled", "reject": "rejected", "unmet": "unmet"}


def _hospital(user):
    if not user.hospital_id:
        raise HTTPException(403, "No hospital is linked to this account")
    return user.hospital_id


def _bank(user):
    if not user.blood_bank_id:
        raise HTTPException(403, "No blood bank is linked to this account")
    return user.blood_bank_id


def _audit(db, user, action, order, changes=None):
    record(db, user, f"request.{action}", "blood_request", order.id, {
        "hospital_id": order.hospital_id,
        "destination_bank_id": order.destination_bank_id,
        "component": order.component,
        "blood_group": order.blood_group,
        "priority": order.priority,
        "needed_by": order.needed_by.isoformat() if order.needed_by else None,
        "requested": order.quantity,
        "reserved": order.reserved_quantity,
        "fulfilled": order.fulfilled_quantity,
        "status": order.status,
        "reason": order.closed_reason,
        "batches": changes or [],
    })


@router.post("/api/requests", response_model=BloodRequestOut)
def create_request(
    blood_group: str,
    quantity: PositiveInt,
    destination_bank_id: PositiveInt,
    needed_by: datetime,
    component: str,
    priority: str = "normal",
    hospital_id: PositiveInt | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "hospital":
        linked = _hospital(current_user)
        if hospital_id is not None and hospital_id != linked:
            raise HTTPException(403, "You can only submit requests for your hospital")
        hospital_id = linked
    elif current_user.role != "admin" or hospital_id is None:
        raise HTTPException(403, "A linked hospital or an administrator is required")

    if blood_group not in BLOOD_GROUPS or component not in COMPONENTS or priority not in ("normal", "urgent"):
        raise HTTPException(422, "Invalid blood group, component or priority")
    if needed_by.tzinfo is not None or needed_by <= (db.info.get("clock") or datetime.now()):
        raise HTTPException(422, "Enter a future date and time in local facility time")
    if not db.get(Hospital, hospital_id):
        raise HTTPException(404, "Hospital not found")
    if not db.get(BloodBank, destination_bank_id):
        raise HTTPException(404, "Destination blood bank not found")

    order = BloodRequest(hospital_id=hospital_id, destination_bank_id=destination_bank_id,
                         needed_by=needed_by, blood_group=blood_group, component=component,
                         quantity=quantity, priority=priority, created_at=db.info.get("clock") or datetime.now())
    db.add(order)
    db.flush()
    _audit(db, current_user, "create", order)
    db.commit()
    db.refresh(order)
    return order


@router.get("/api/requests", response_model=list[BloodRequestOut])
def list_requests(status: str | None = None, current_user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    query = db.query(BloodRequest)
    if current_user.role == "hospital":
        query = query.filter(BloodRequest.hospital_id == _hospital(current_user))
    elif current_user.role == "bloodbank":
        bank = _bank(current_user)
        query = query.filter(BloodRequest.destination_bank_id == bank)
    elif current_user.role != "admin":
        raise HTTPException(403, "Hospital or blood bank access required")
    if status:
        query = query.filter(BloodRequest.status == status)
    return query.order_by(BloodRequest.id.desc()).all()


def _locked_order(db, req_id):
    # The stock check and the audit record belong to one transaction.
    if db.get_bind().dialect.name == "sqlite" and "run" not in db.info:
        db.rollback()
        db.execute(text("BEGIN IMMEDIATE"))
    order = db.query(BloodRequest).filter_by(id=req_id).with_for_update().one_or_none()
    if order is None:
        raise HTTPException(404, "Request not found")
    return order


def _check_access(db, user, order, action, bank_id):
    if action == "cancel":
        if user.role == "hospital" and order.hospital_id == _hospital(user):
            return
        if user.role == "admin":
            return
        raise HTTPException(403, "Only the requesting hospital or an administrator can cancel")
    if user.role == "bloodbank":
        linked = _bank(user)
        if bank_id is not None and bank_id != linked:
            raise HTTPException(403, "You can only use your own blood bank")
        bank_id = linked
    elif user.role != "admin":
        raise HTTPException(403, "Bank staff or administrator access required")

    assigned = order.destination_bank_id
    if not assigned:
        raise HTTPException(409, "A legacy request must be cancelled and re-entered with a destination")
    bank_id = bank_id or assigned
    if assigned and assigned != bank_id:
        raise HTTPException(403, "This request is assigned to another bank")
    if not bank_id or not db.get(BloodBank, bank_id):
        raise HTTPException(422, "Choose a valid blood bank")


def _change_stock(db, order, action, quantity):
    """Allocate by earliest expiry, consuming the order's own holds before free stock."""
    available = order.quantity - order.fulfilled_quantity
    if action == "reserve":
        available -= order.reserved_quantity
    elif action == "release":
        available = order.reserved_quantity
    amount = available if quantity is None else quantity
    if not 0 < amount <= available:
        raise HTTPException(409, "Quantity exceeds the remaining amount for this action")

    today = db.info["clock"].date() if "clock" in db.info else date.today()
    deadline = max(today, order.needed_by.date()) if order.needed_by else today
    held = {a.inventory_id: a for a in db.query(RequestAllocation).filter_by(request_id=order.id)}
    if sum(a.reserved_quantity for a in held.values()) != order.reserved_quantity:
        raise HTTPException(409, "Reservation totals need reconciliation")
    bank = order.destination_bank_id
    query = db.query(InventoryUnit).filter(
        InventoryUnit.blood_bank_id == bank,
        InventoryUnit.blood_group == order.blood_group,
        func.coalesce(InventoryUnit.component, "Whole Blood") == order.component,
    )
    # Expired reservations can still be released, but must never be issued.
    if action == "release":
        query = query.filter(InventoryUnit.id.in_(held))
    else:
        query = query.filter(InventoryUnit.acquired_date <= today, InventoryUnit.expiry_date > deadline,
                             InventoryUnit.quantity > 0)
    batches = query.order_by(InventoryUnit.expiry_date, InventoryUnit.id).with_for_update().all()
    for batch in batches:
        own = held[batch.id].reserved_quantity if batch.id in held else 0
        if not 0 <= own <= batch.reserved_quantity <= batch.quantity:
            raise HTTPException(409, "Batch reservations need reconciliation")

    remaining = amount
    changes = []
    if action in ("release", "fulfill"):
        for batch in batches:
            allocation = held.get(batch.id)
            if not allocation or not allocation.reserved_quantity:
                continue
            taken = min(remaining, allocation.reserved_quantity)
            allocation.reserved_quantity -= taken
            batch.reserved_quantity -= taken
            order.reserved_quantity -= taken
            if action == "fulfill":
                batch.quantity -= taken
                allocation.fulfilled_quantity += taken
            changes.append({"inventory_id": batch.id, "quantity": taken, "from": "reserved"})
            remaining -= taken
            if not remaining:
                break
        if remaining and (action == "release" or order.reserved_quantity):
            raise HTTPException(409, "Check or release unavailable reservations first")

    for batch in batches:
        if not remaining:
            break
        taken = min(remaining, batch.quantity - batch.reserved_quantity)
        if not taken:
            continue
        allocation = held.get(batch.id)
        if allocation is None:
            allocation = RequestAllocation(request_id=order.id, inventory_id=batch.id,
                                           reserved_quantity=0, fulfilled_quantity=0)
            db.add(allocation)
        if action == "reserve":
            batch.reserved_quantity += taken
            allocation.reserved_quantity += taken
            order.reserved_quantity += taken
        else:
            batch.quantity -= taken
            allocation.fulfilled_quantity += taken
        changes.append({"inventory_id": batch.id, "quantity": taken, "from": "free"})
        remaining -= taken
    if remaining:
        raise HTTPException(409, "Insufficient free stock valid through the needed date. Try a smaller quantity.")

    if action == "fulfill":
        db.add(UsageLog(blood_bank_id=bank, blood_group=order.blood_group, component=order.component,
                        date=today, quantity_used=amount, source="fulfillment",
                        available_at=db.info.get("clock") or datetime.now(), report_status="event"))
        order.fulfilled_quantity += amount
        order.blood_bank_id = bank
        if order.fulfilled_quantity == order.quantity:
            order.status = "fulfilled"
    return changes


@router.put("/api/requests/{req_id}/{action}", response_model=BloodRequestOut)
def update_request(
    req_id: Annotated[int, Path(gt=0, le=2**63 - 1)],
    action: Action,
    bank_id: PositiveInt | None = None,
    quantity: PositiveInt | None = None,
    reason: str | None = None,
    expected_fulfilled: int | None = None,
    expected_reserved: int | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        order = _locked_order(db, req_id)
        _check_access(db, current_user, order, action, bank_id)
        if action == "fulfill" and order.status == "fulfilled" and quantity is None:
            db.commit()  # Release the SQLite write lock before serializing the response.
            return order  # Idempotent legacy full-fulfillment retry.
        if order.status != "pending":
            raise HTTPException(409, "This request is already closed")
        if ((expected_fulfilled is not None and order.fulfilled_quantity != expected_fulfilled)
                or (expected_reserved is not None and order.reserved_quantity != expected_reserved)):
            raise HTTPException(409, "Quantities changed. Refresh the request before continuing.")
        if action in CLOSED:
            if reason not in REASONS[action]:
                raise HTTPException(422, "Choose a reason for closing the request")
            if action == "reject" and order.fulfilled_quantity:
                raise HTTPException(409, "Record the unfilled balance as unmet instead")
            changes = _change_stock(db, order, "release", None) if order.reserved_quantity else []
            order.status = CLOSED[action]
            order.closed_reason = reason.strip()
        else:
            if order.component not in COMPONENTS or order.blood_group not in BLOOD_GROUPS:
                raise HTTPException(409, "Check the requested product before allocating stock")
            changes = _change_stock(db, order, action, quantity)
        _audit(db, current_user, action, order, changes)
        db.commit()
        db.refresh(order)
        return order
    except Exception:
        db.rollback()
        raise
