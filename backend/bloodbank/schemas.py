"""
Pydantic schemas for API request / response validation.
"""
from pydantic import BaseModel, Field
from .database import read_only as is_read_only
from typing import List, Optional
from datetime import date, datetime


# ---------- Auth ----------
class Token(BaseModel):
    read_only: bool = Field(default_factory=is_read_only)
    access_token: str
    token_type: str
    role: str
    user_id: int
    full_name: str
    blood_bank_id: Optional[int] = None
    hospital_id: Optional[int] = None


class TokenData(BaseModel):
    username: Optional[str] = None


class UserOut(BaseModel):
    read_only: bool = Field(default_factory=is_read_only)
    id: int
    username: str
    role: str
    full_name: str
    blood_bank_id: Optional[int] = None
    hospital_id: Optional[int] = None
    model_config = {"from_attributes": True}


class LoginInput(BaseModel):
    username: str
    password: str


# ---------- Blood Bank ----------
class BloodBankBase(BaseModel):
    name: str
    city: str
    contact: str = ""
    capacity: int | None = 500


class BloodBankOut(BloodBankBase):
    id: int
    model_config = {"from_attributes": True}


# ---------- Inventory ----------
class InventoryOut(BaseModel):
    blood_bank_id: int
    blood_group: str
    component: str
    quantity: int
    acquired_date: str
    expiry_date: str
    days_until_expiry: int


class InventoryByGroup(BaseModel):
    blood_bank_id: int | None = None
    snapshot_at: datetime | None = None
    component: str = "Whole Blood"
    reserved_quantity: int | None = 0
    blood_group: str
    total_quantity: int
    units_expiring_soon: int | None
    expiry_date_soonest: Optional[str] = None


# ---------- Usage ----------
class UsageLogOut(BaseModel):
    component: str
    blood_bank_id: int
    blood_group: str
    date: str
    quantity_used: int


# ---------- Forecast ----------
class ForecastOut(BaseModel):
    model_config = {"protected_namespaces": ()}

    blood_bank_id: int
    blood_group: str
    component: str
    forecast_date: date
    predicted_demand: float
    confidence_low: Optional[float]
    confidence_high: Optional[float]
    model_used: str
    frequency: str = "day"
    observed_units: int | None = None


# ---------- Alerts ----------
class ExpiryAlert(BaseModel):
    blood_bank_id: int
    blood_bank_name: str
    blood_group: str
    component: str
    quantity_at_risk: int
    expiry_date: date
    days_until_expiry: int
    severity: str  # "critical" | "warning"
    explanation: str


class ShortageAlert(BaseModel):
    blood_bank_id: int
    blood_bank_name: str
    blood_group: str
    component: str
    predicted_demand: float
    available_stock: int
    first_needed_date: date
    committed_inbound: int = 0
    shortage_amount: float
    forecast_horizon_days: int
    severity: str
    explanation: str


class TransferExpiryQuantity(BaseModel):
    expiry_date: date
    quantity: int


class RedistributionRecommendation(BaseModel):
    from_bank_id: int
    from_bank_name: str
    to_bank_id: int
    to_bank_name: str
    blood_group: str
    component: str
    recommended_quantity: int
    courier_code: str
    departure_at: datetime
    arrival_at: datetime
    run_capacity: int
    latest_arrival_at: datetime
    estimated_arrival_date: date
    earliest_expiry_date: date
    quantity_by_expiry: List[TransferExpiryQuantity]
    reason: str
    expiry_urgency: str


# Alias — the JWT/SSE update refers to this schema as RedistRec.
RedistRec = RedistributionRecommendation


# ---------- Donors / Hospitals / Requests ----------
class DonorOut(BaseModel):
    id: int
    name: str
    phone: str
    blood_group: str
    city: str
    last_donation: Optional[date] = None
    eligible: int
    model_config = {"from_attributes": True}


class HospitalOut(BaseModel):
    id: int
    name: str
    city: str
    contact: str
    model_config = {"from_attributes": True}


class BloodRequestOut(BaseModel):
    id: int
    hospital_id: int
    blood_group: str
    quantity: int
    component: str = "Whole Blood"
    needed_by: Optional[datetime] = None
    created_at: Optional[datetime] = None
    destination_bank_id: Optional[int] = None
    fulfilled_quantity: int = 0
    reserved_quantity: int = 0
    closed_reason: Optional[str] = None
    priority: str
    status: str
    blood_bank_id: Optional[int] = None
    model_config = {"from_attributes": True}


# ---------- Dashboard ----------
class DashboardSummary(BaseModel):
    total_blood_banks: int
    total_blood_groups: int
    total_inventory_units: int | None
    total_expiring_soon: int | None
    total_potential_shortages: int | None
    total_redistribution_recs: int
    forecast_horizon_days: int | None
    snapshot_at: datetime | None = None
    sources: dict[str, str] | None = None
    redistribution_review: dict | None = None
    generated_at: datetime
    read_only: bool = False
    source: str = 'demo'


class DashboardResponse(BaseModel):
    summary: DashboardSummary
    blood_banks: List[BloodBankOut]
    inventory_by_group: List[InventoryByGroup]
    forecasts: List[ForecastOut]
    expiry_alerts: List[ExpiryAlert]
    shortage_alerts: List[ShortageAlert]
    redistribution_recs: List[RedistributionRecommendation]
    usage_history: List[UsageLogOut]
    blood_requests: List[BloodRequestOut] = []
    forecast_quality: List[dict] = []
    hospitals: List[HospitalOut] = []


class HealthResponse(BaseModel):
    status: str
    timestamp: datetime
    database: str
