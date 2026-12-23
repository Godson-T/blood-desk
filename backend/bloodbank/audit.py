"""Log stock and workflow changes in the same transaction as the change."""
import json

from .database import AuditEntry


def record(db, current_user, action, entity_type, entity_id, details):
    db.add(AuditEntry(
        actor_id=current_user.id, actor_role=current_user.role,
        blood_bank_id=current_user.blood_bank_id, hospital_id=current_user.hospital_id,
        action=action, entity_type=entity_type, entity_id=str(entity_id),
        details=json.dumps(details, default=str, sort_keys=True, allow_nan=False),
    ))
