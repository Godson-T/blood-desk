"""
SQLite database configuration, session management, and ORM models.
"""
from sqlalchemy import create_engine, Column, Integer, String, Float, Date, DateTime, ForeignKey, UniqueConstraint, inspect, text
from sqlalchemy.orm import sessionmaker, declarative_base
from datetime import date, datetime
import os

DB_FILE = os.environ.get("BLOODBANK_DB_PATH") or os.path.join(os.path.dirname(os.path.dirname(__file__)), "demo.db")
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
    blood_bank_id = Column(Integer, ForeignKey("blood_banks.id"))
    hospital_id = Column(Integer, ForeignKey("hospitals.id"))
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
    reserved_quantity = Column(Integer, nullable=False, default=0, server_default="0")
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
    source = Column(String, nullable=False, default="demo", server_default="demo")
    available_at = Column(DateTime)
    report_status = Column(String, nullable=False, default="complete", server_default="complete")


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
    component = Column(String, default="Whole Blood", nullable=False, server_default="Whole Blood")
    needed_by = Column(DateTime)
    destination_bank_id = Column(Integer, ForeignKey("blood_banks.id"))
    fulfilled_quantity = Column(Integer, nullable=False, default=0, server_default="0")
    reserved_quantity = Column(Integer, nullable=False, default=0, server_default="0")
    closed_reason = Column(String)
    priority = Column(String, default="normal")
    status = Column(String, default="pending")
    created_at = Column(DateTime, default=datetime.now)
    blood_bank_id = Column(Integer, nullable=True)


class RequestAllocation(Base):
    __tablename__ = "request_allocations"
    __table_args__ = (UniqueConstraint("request_id", "inventory_id"),)
    id = Column(Integer, primary_key=True)
    request_id = Column(Integer, ForeignKey("blood_requests.id"), nullable=False)
    inventory_id = Column(Integer, ForeignKey("inventory_units.id"), nullable=False)
    reserved_quantity = Column(Integer, nullable=False, default=0)
    fulfilled_quantity = Column(Integer, nullable=False, default=0)


class AuditEntry(Base):
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True)
    occurred_at = Column(DateTime, nullable=False, default=datetime.now, index=True)
    actor_id = Column(Integer, nullable=False)
    actor_role = Column(String, nullable=False)
    blood_bank_id = Column(Integer)
    hospital_id = Column(Integer)
    action = Column(String, nullable=False)
    entity_type = Column(String, nullable=False)
    entity_id = Column(String, nullable=False)
    details = Column(String, nullable=False)


def read_only():
    return os.getenv("BLOODBANK_READ_ONLY", "").lower() in ("1", "true", "yes")


def init_db():
    Base.metadata.create_all(engine)
    donor_columns = {column["name"] for column in inspect(engine).get_columns("donors")}
    with engine.begin() as connection:
        additions = {
            "users": {"blood_bank_id": "INTEGER", "hospital_id": "INTEGER"},
            "inventory_units": {"reserved_quantity": "INTEGER NOT NULL DEFAULT 0"},
            "blood_requests": {
                "component": "TEXT NOT NULL DEFAULT 'Whole Blood'", "needed_by": "DATETIME",
                "destination_bank_id": "INTEGER", "fulfilled_quantity": "INTEGER NOT NULL DEFAULT 0",
                "reserved_quantity": "INTEGER NOT NULL DEFAULT 0", "closed_reason": "TEXT",
            },
            "usage_logs": {"source": "TEXT NOT NULL DEFAULT 'demo'", "available_at": "DATETIME",
                           "report_status": "TEXT NOT NULL DEFAULT 'complete'"},
        }
        for table, fields in additions.items():
            existing = {column["name"] for column in inspect(connection).get_columns(table)}
            for name, definition in fields.items():
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))
                    if name == "fulfilled_quantity":
                        connection.execute(text("UPDATE blood_requests SET fulfilled_quantity=quantity, "
                                                "destination_bank_id=blood_bank_id WHERE status='fulfilled'"))
        if "user_id" not in donor_columns:
            connection.execute(text("ALTER TABLE donors ADD COLUMN user_id INTEGER"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_donors_linked_user ON donors (user_id)"))


def planning_time(db):
    return db.info.get("clock") or datetime.now()


def get_db():
    """FastAPI dependency that provides a DB session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
