"""
SQLite database configuration, session management, and ORM models.
"""
from sqlalchemy import create_engine, Column, Integer, String, Float, Date, DateTime, ForeignKey, UniqueConstraint, inspect, text
from sqlalchemy.orm import sessionmaker, declarative_base
from datetime import date, datetime
import os

DB_FILE = os.environ.get("BLOODBANK_DB_PATH") or os.path.join(os.path.dirname(os.path.dirname(__file__)), "blood_bank.db")
DATABASE_URL = f"sqlite:///{DB_FILE}"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, nullable=False)   # admin | donor | hospital | bloodbank
    full_name = Column(String, default="")
    active = Column(Integer, default=1)


class BloodBank(Base):
    __tablename__ = "blood_banks"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    city = Column(String, nullable=False)
    contact = Column(String, default="")
    capacity = Column(Integer, default=500)


class InventoryUnit(Base):
    __tablename__ = "inventory_units"
    id = Column(Integer, primary_key=True, index=True)
    blood_bank_id = Column(Integer, nullable=False)
    blood_group = Column(String, nullable=False)
    component = Column(String, default="Whole Blood")
    quantity = Column(Integer, nullable=False)
    acquired_date = Column(Date, nullable=False)
    expiry_date = Column(Date, nullable=False)


class UsageLog(Base):
    __tablename__ = "usage_logs"
    id = Column(Integer, primary_key=True, index=True)
    blood_bank_id = Column(Integer, nullable=False)
    blood_group = Column(String, nullable=False)
    component = Column(String, default="Whole Blood")
    date = Column(Date, nullable=False, index=True)
    quantity_used = Column(Integer, nullable=False)


class Donor(Base):
    __tablename__ = "donors"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    phone = Column(String, default="")
    blood_group = Column(String, nullable=False)
    city = Column(String, default="")
    last_donation = Column(Date, nullable=True)
    eligible = Column(Integer, default=1)
    user_id = Column(Integer, unique=True, nullable=True)


class Donation(Base):
    __tablename__ = "donations"
    __table_args__ = (UniqueConstraint("donor_id", "donated_on", name="uq_donation_donor_date"),)
    id = Column(Integer, primary_key=True, index=True)
    donor_id = Column(Integer, ForeignKey("donors.id"), nullable=False, index=True)
    donated_on = Column(Date, nullable=False, default=date.today)
    coins_awarded = Column(Integer, nullable=False, default=0)  # Legacy databases require a value.
    recorded_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    recorded_at = Column(DateTime, nullable=False, default=datetime.now)


class Hospital(Base):
    __tablename__ = "hospitals"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    city = Column(String, nullable=False)
    contact = Column(String, default="")


class BloodRequest(Base):
    __tablename__ = "blood_requests"
    id = Column(Integer, primary_key=True, index=True)
    hospital_id = Column(Integer, nullable=False)
    blood_group = Column(String, nullable=False)
    quantity = Column(Integer, nullable=False)
    priority = Column(String, default="normal")
    status = Column(String, default="pending")
    created_at = Column(DateTime, default=datetime.now)
    blood_bank_id = Column(Integer, nullable=True)


def init_db():
    Base.metadata.create_all(engine)
    donor_columns = {column["name"] for column in inspect(engine).get_columns("donors")}
    with engine.begin() as connection:
        if "user_id" not in donor_columns:
            connection.execute(text("ALTER TABLE donors ADD COLUMN user_id INTEGER"))
        connection.execute(text(
            """
            UPDATE donors
            SET user_id = (
                SELECT users.id
                FROM users
                WHERE users.role = 'donor'
                  AND lower(users.full_name) = lower(donors.name)
            )
            WHERE user_id IS NULL
              AND 1 = (
                SELECT COUNT(*)
                FROM users
                WHERE users.role = 'donor'
                  AND lower(users.full_name) = lower(donors.name)
            )
              AND 1 = (
                SELECT COUNT(*)
                FROM donors AS candidate
                WHERE lower(candidate.name) = lower(donors.name)
            )
              AND NOT EXISTS (
                SELECT 1
                FROM donors AS linked JOIN users ON users.id = linked.user_id
                WHERE users.role = 'donor'
                  AND lower(users.full_name) = lower(donors.name)
            )
            """
        ))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_donors_linked_user ON donors (user_id)"))


def get_db():
    """FastAPI dependency that provides a DB session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
