"""Public, annual hospital activity. Never materialize these records as daily operational events."""
import json
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..auth import role_required
from ..published import reports
from ..database import AuditEntry, get_db

router = APIRouter()


@router.get("/api/evidence")
def evidence(user=Depends(role_required("admin", "hospital", "bloodbank"))):
    return reports()


@router.get("/api/audit")
def audit(before: Optional[int] = Query(None, gt=0, le=2**63 - 1),
          user=Depends(role_required("admin")), db: Session = Depends(get_db)):
    query = db.query(AuditEntry)
    if before is not None:
        query = query.filter(AuditEntry.id < before)
    return [dict(id=r.id, time=r.occurred_at, actor_id=r.actor_id, role=r.actor_role, action=r.action,
                 entity=r.entity_type, entity_id=r.entity_id, details=json.loads(r.details))
            for r in query.order_by(AuditEntry.id.desc()).limit(50)]
