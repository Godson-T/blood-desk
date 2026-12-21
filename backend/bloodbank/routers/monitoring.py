"""Retrospective forecast checks for the selected component and facility scope."""
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import role_required
from ..constants import BLOOD_GROUPS, COMPONENTS
from ..database import BloodBank, User, get_db
from ..planning.forecasting import forecast_monitoring

router = APIRouter()


@router.get("/api/forecasts/monitoring")
def monitoring(
    component: str,
    bank_id: Annotated[int | None, Query(gt=0, le=2**31 - 1)] = None,
    group: str | None = None,
    current_user: User = Depends(role_required("admin", "bloodbank")),
    db: Session = Depends(get_db),
):
    if current_user.role == "bloodbank":
        if not current_user.blood_bank_id or bank_id not in (None, current_user.blood_bank_id):
            raise HTTPException(403, "Only your linked facility can be monitored")
        bank_id = current_user.blood_bank_id
    if component not in COMPONENTS or (group is not None and group not in BLOOD_GROUPS):
        raise HTTPException(422, "Choose a valid component and blood group")
    if bank_id is not None and db.get(BloodBank, bank_id) is None:
        raise HTTPException(404, "Blood bank not found")
    if records := db.info.get("records"):
        return records.monitoring(bank_id, component, group)
    return forecast_monitoring(db, component=component, blood_bank_id=bank_id, group=group)
