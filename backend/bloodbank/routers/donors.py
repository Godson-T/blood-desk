from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..audit import record
from ..auth import get_current_user, role_required
from ..constants import BLOOD_GROUPS
from ..database import Donation, Donor, User, get_db
from ..schemas import DonorOut

router = APIRouter()


@router.post("/api/donors", response_model=DonorOut)
def create_donor(name: str, phone: str, blood_group: str, city: str,
                  current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ("donor", "admin"):
        raise HTTPException(403, "Only donors and administrators can register donors")
    name, phone, city = name.strip(), phone.strip(), city.strip()
    if not name or not phone or not city or blood_group not in BLOOD_GROUPS:
        raise HTTPException(422, "Name, phone, city and a valid blood group are required")
    d = None
    if current_user.role == "donor":
        d = db.query(Donor).filter(Donor.user_id == current_user.id).first()
        if d is not None:
            d.user_id = current_user.id
            d.name = name
            d.phone = phone
            d.blood_group = blood_group
            d.city = city

    if d is None:
        d = Donor(
            name=name, phone=phone, blood_group=blood_group, city=city,
            eligible=1, user_id=current_user.id if current_user.role == "donor" else None,
        )
    db.add(d)
    try:
        db.flush()
        record(db, current_user, "donor.save", "donor", d.id, {})
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A donor profile already exists for this account")
    db.refresh(d)
    return d


@router.get("/api/donors", response_model=List[DonorOut])
def list_donors(blood_group: Optional[str] = None, city: Optional[str] = None,
                 current_user: User = Depends(role_required("admin")), db: Session = Depends(get_db)):
    q = db.query(Donor)
    if blood_group:
        q = q.filter(Donor.blood_group == blood_group)
    if city:
        q = q.filter(Donor.city == city)
    return q.all()


@router.get("/api/donors/me")
def donor_profile(current_user: User = Depends(role_required("donor")), db: Session = Depends(get_db)):
    donor = db.query(Donor).filter(Donor.user_id == current_user.id).first()
    if donor is None:
        return {"donor": None, "donation_count": 0, "donations": []}

    donations = (
        db.query(Donation, User.full_name)
        .join(User, User.id == Donation.recorded_by_user_id)
        .filter(Donation.donor_id == donor.id)
        .order_by(Donation.donated_on.desc(), Donation.id.desc())
        .all()
    )
    return {
        "donor": DonorOut.model_validate(donor).model_dump(mode="json"),
        "donation_count": len(donations),
        "donations": [
            {
                "id": donation.id,
                "donated_on": donation.donated_on,
                "verified_by": recorded_by,
            }
            for donation, recorded_by in donations
        ],
    }


@router.get("/api/admin/donors")
def admin_donors(current_user: User = Depends(role_required("admin")), db: Session = Depends(get_db)):
    rows = (
        db.query(
            Donor,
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
            "donation_count": donation_count,
        }
        for donor, donation_count in rows
    ]


@router.post("/api/admin/donors/{donor_id}/donations")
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
        recorded_by_user_id=current_user.id,
    )
    donor.last_donation = donated_on
    try:
        db.add(donation)
        db.flush()
        record(db, current_user, "donation.record", "donation", donation.id, {})
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A donation is already recorded for this donor today")

    return {
        "donation_id": donation.id,
        "donor_id": donor_id,
        "donated_on": donated_on,
    }
