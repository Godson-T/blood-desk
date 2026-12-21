from datetime import datetime

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..auth import role_required
from ..database import BloodBank, User, get_db
from ..events import broadcaster
from ..schemas import HealthResponse

router = APIRouter()


@router.get("/api/events")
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


@router.post("/api/alerts/test")
async def test_alert(current_user: User = Depends(role_required("admin"))):
    """Send a demonstration event without exposing facility data on the public stream."""
    await broadcaster.publish({
        "type": "alert",
        "title": "Test Alert",
        "message": "The alert feed is connected.",
        "severity": "warning",
        "time": datetime.now().isoformat(),
    })
    return {"sent": True, "count": 1}


@router.get("/api/health", response_model=HealthResponse)
def health(response: Response, db: Session = Depends(get_db)):
    try:
        db.query(BloodBank).first()
        db_status = "connected"
    except Exception:
        db_status = "error"
    if db_status == "error":
        response.status_code = 503
    return HealthResponse(status="ok" if db_status == "connected" else "error",
                          timestamp=datetime.now(), database=db_status)
