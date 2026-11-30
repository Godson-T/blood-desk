"""
Pydantic schemas for API request / response validation.
"""
from pydantic import BaseModel
from typing import List, Optional
from datetime import date, datetime


# ---------- Auth ----------
class Token(BaseModel):
    access_token: str
    token_type: str
    role: str
    user_id: int
    full_name: str


class TokenData(BaseModel):
    username: Optional[str] = None


class UserOut(BaseModel):
    id: int
    username: str
    role: str
    full_name: str
    model_config = {"from_attributes": True}


class LoginInput(BaseModel):
    username: str
    password: str


# ---------- Blood Bank ----------
class BloodBankBase(BaseModel):
    name: str
    city: str
    contact: str = ""
    capacity: int = 500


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
    blood_group: str
    total_quantity: int
    units_expiring_soon: int
    expiry_date_soonest: Optional[str] = None


# ---------- Usage ----------
class UsageLogOut(BaseModel):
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
    priority: str
    status: str
    blood_bank_id: Optional[int] = None
    model_config = {"from_attributes": True}


# ---------- Dashboard ----------
class DashboardSummary(BaseModel):
    total_blood_banks: int
    total_blood_groups: int
    total_inventory_units: int
    total_expiring_soon: int
    total_potential_shortages: int
    total_redistribution_recs: int
    forecast_horizon_days: int
    generated_at: datetime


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
    donors: List[DonorOut] = []
    hospitals: List[HospitalOut] = []


class HealthResponse(BaseModel):
    status: str
    timestamp: datetime
    database: str
