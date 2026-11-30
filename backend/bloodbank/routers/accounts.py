from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import create_access_token, get_current_user, role_required, verify_password
from ..database import User, get_db
from ..schemas import LoginInput, Token, UserOut

router = APIRouter()


@router.post("/api/auth/login", response_model=Token)
def login(body: LoginInput, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username).first()
    if not user or not user.active or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token({"sub": user.id, "role": user.role})
    return Token(
        access_token=token, token_type="bearer",
        role=user.role, user_id=user.id, full_name=user.full_name,
    )


@router.get("/api/auth/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/api/auth/users", response_model=List[UserOut])
def list_users(current_user: User = Depends(role_required("admin")), db: Session = Depends(get_db)):
    return db.query(User).all()
