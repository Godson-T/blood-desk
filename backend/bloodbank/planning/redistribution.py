"""Expiry alerts and inventory projections for redistribution planning."""
from collections import defaultdict
from datetime import datetime, time, timedelta
from pathlib import Path
from pydantic import BaseModel, Field, PositiveInt, TypeAdapter, model_validator
from decimal import Decimal, ROUND_CEILING
import os

import numpy as np
from scipy.optimize import LinearConstraint, milp
from scipy.sparse import coo_matrix

from ..database import InventoryUnit
from .forecasting import HORIZON

EXPIRY_CRITICAL_DAYS = 5
EXPIRY_WARNING_DAYS = 10
TRANSFER_LEAD_DAYS = int(os.environ.get("BLOODBANK_TRANSFER_LEAD_DAYS", "1"))
if TRANSFER_LEAD_DAYS < 1:
    raise ValueError("BLOODBANK_TRANSFER_LEAD_DAYS must be at least 1")


def live_batches(db, today, *, bank_id=None):
    query = db.query(InventoryUnit).filter(
        InventoryUnit.expiry_date > today,
        InventoryUnit.acquired_date <= today,
        InventoryUnit.quantity > 0,
    )
    if bank_id is not None:
        query = query.filter(InventoryUnit.blood_bank_id == bank_id)
    return query.order_by(InventoryUnit.expiry_date, InventoryUnit.id).all()


def expiry_alerts(batches, names, today):
    alerts = []
    for batch in batches:
        days_left = (batch.expiry_date - today).days
        if days_left > EXPIRY_WARNING_DAYS or batch.blood_bank_id not in names:
            continue
        bank_name = names[batch.blood_bank_id]
        alerts.append({
            "blood_bank_id": batch.blood_bank_id,
            "blood_bank_name": bank_name,
            "blood_group": batch.blood_group,
            "component": batch.component or "Whole Blood",
            "quantity_at_risk": batch.quantity,
            "expiry_date": batch.expiry_date,
            "days_until_expiry": days_left,
            "severity": "critical" if days_left <= EXPIRY_CRITICAL_DAYS else "warning",
            "explanation": f"{batch.quantity} units of {batch.blood_group} at {bank_name} expire in {days_left} day(s).",
        })
    return alerts


def project_inventory(batches, names, forecasts):
    """Simulate local FEFO use and retain dated shortfalls and unallocated stock."""
    local_batches = defaultdict(list)
    demand = defaultdict(dict)
    for batch in batches:
        key = (batch.blood_bank_id, batch.blood_group, batch.component or "Whole Blood")
        local_batches[key].append(batch)
    for forecast in forecasts:
        bank_id = forecast["blood_bank_id"]
        if bank_id in names:
            key = (bank_id, forecast["blood_group"], forecast["component"])
            demand[key][forecast["forecast_date"]] = forecast["predicted_demand"]

    alerts = []
    supplies = defaultdict(list)
    shortages = defaultdict(list)
    for (bank_id, group, component), daily in demand.items():
        product = (group, component)
        stock = local_batches[bank_id, group, component]
        remaining = [batch.quantity for batch in stock]
        cumulative = Decimal(0)
        rounded = 0
        unfilled = 0
        index = 0
        for day, predicted in sorted(daily.items()):
            cumulative += Decimal(str(predicted))
            next_rounded = int(cumulative.to_integral_value(rounding=ROUND_CEILING))
            needed = next_rounded - rounded
            rounded = next_rounded
            while needed and index < len(stock):
                if stock[index].expiry_date <= day or remaining[index] == 0:
                    index += 1
                    continue
                used = min(remaining[index], needed)
                remaining[index] -= used
                needed -= used
            if needed:
                shortages[product].append((bank_id, day, needed))
                unfilled += needed

        for batch, quantity in zip(stock, remaining):
            if quantity:
                supplies[product].append((batch, quantity))

        if unfilled:
            name = names[bank_id]
            alerts.append({
                "blood_bank_id": bank_id,
                "blood_bank_name": name,
                "blood_group": group,
                "component": component,
                "predicted_demand": float(cumulative),
                "available_stock": rounded - unfilled,
                "shortage_amount": unfilled,
                "first_needed_date": next(day for bank, day, _ in shortages[product] if bank == bank_id),
                "forecast_horizon_days": HORIZON,
                "severity": "critical" if 2 * unfilled >= rounded else "warning",
                "explanation": (
                    f"{name} is projected to be short {unfilled} units of {group} {component} "
                    f"over {HORIZON} days after accounting for batch expiry."
                ),
            })
    return alerts, supplies, shortages


class CourierLane(BaseModel):
    code: str = Field(min_length=1)
    origin: PositiveInt
    destination: PositiveInt
    departure: time
    arrival: time
    transit_days: int = Field(ge=0)
    capacity: PositiveInt

    @model_validator(mode="after")
    def valid_lane(self):
        if self.origin == self.destination or (self.transit_days == 0 and self.arrival <= self.departure):
            raise ValueError("A run must reach another facility after departure")
        return self


def scheduled_runs(today, *, path=None, now=None):
    path = Path(path or os.environ.get("BLOODBANK_COURIER_SCHEDULE") or
                Path(__file__).with_name("courier_schedule.json"))
    lanes = TypeAdapter(list[CourierLane]).validate_json(path.read_bytes())
    if len({lane.code for lane in lanes}) != len(lanes):
        raise ValueError("Courier codes must be unique")
    now = now or datetime.now()
    runs = []
    for offset in range(HORIZON + 1):
        day = today + timedelta(days=offset)
        for lane in lanes:
            departure = datetime.combine(day, lane.departure)
            arrival = datetime.combine(day + timedelta(days=lane.transit_days), lane.arrival)
            if departure > now and arrival.date() <= today + timedelta(days=HORIZON):
                runs.append((lane.code, lane.origin, lane.destination, departure, arrival, lane.capacity))
    return runs


def redistribution_recs(names, supplies, shortages, today, *, runs=None, lead_days=TRANSFER_LEAD_DAYS):
    # Direct callers can still evaluate the original unlimited-transport baseline.
    if runs is None:
        departure = datetime.combine(today, time.min)
        runs = [("Baseline", origin, dest, departure, departure + timedelta(days=lead_days),
                 sum(quantity for entries in supplies.values() for _, quantity in entries))
                for origin in names for dest in names if origin != dest]
    limits = [run[5] for run in runs]
    edges, rows, costs = [], [], []
    for product, deficits in shortages.items():
        target_start = len(limits)
        limits.extend(quantity for _, _, quantity in deficits)
        for batch, available in supplies.get(product, []):
            source = len(limits)
            limits.append(available)
            for run_id, (_, origin, dest, _, arrival, _) in enumerate(runs):
                if origin != batch.blood_bank_id:
                    continue
                for i, (bank, day, _) in enumerate(deficits):
                    if bank == dest and arrival.date() <= day < batch.expiry_date:
                        edges.append((run_id, product, batch.expiry_date))
                        rows.extend((run_id, source, target_start + i))
                        costs.append((batch.expiry_date - today).days + (day - today).days
                                     + (arrival.date() - today).days / (HORIZON + 1))
    if not edges:
        return []
    ones = np.ones(len(edges))
    matrix = coo_matrix((np.ones(len(rows)), (rows, np.repeat(np.arange(len(edges)), 3))),
                        shape=(len(limits), len(edges))).tocsc()
    constraints = [LinearConstraint(matrix, 0, limits)]
    maximum = milp(-ones, integrality=ones, constraints=constraints)
    if not maximum.success:
        raise RuntimeError(maximum.message)
    covered = round(-maximum.fun)
    constraints.append(LinearConstraint(ones, covered, covered))
    plan = milp(costs, integrality=ones, constraints=constraints)
    if not plan.success:
        raise RuntimeError(plan.message)
    routes = defaultdict(lambda: defaultdict(int))
    for (run_id, product, expiry), quantity in zip(edges, plan.x):
        if round(quantity):
            routes[(run_id,) + product][expiry] += round(quantity)

    recs = []
    for (run_id, group, component), expiry_quantities in routes.items():
        code, source, destination, departure, arrival, capacity = runs[run_id]
        quantity = sum(expiry_quantities.values())
        expiry = min(expiry_quantities)
        recs.append({
            "from_bank_id": source,
            "from_bank_name": names[source],
            "to_bank_id": destination,
            "to_bank_name": names[destination],
            "blood_group": group,
            "component": component,
            "recommended_quantity": quantity,
            "estimated_arrival_date": arrival.date(),
            "courier_code": code, "departure_at": departure, "arrival_at": arrival,
            "run_capacity": capacity,
            "earliest_expiry_date": expiry,
            "quantity_by_expiry": [
                {"expiry_date": expiry_date, "quantity": amount}
                for expiry_date, amount in sorted(expiry_quantities.items())
            ],
            "expiry_urgency": (
                "HIGH" if expiry <= today + timedelta(days=EXPIRY_CRITICAL_DAYS)
                else "MEDIUM" if expiry <= today + timedelta(days=EXPIRY_WARNING_DAYS)
                else "LOW"
            ),
            "reason": f"{quantity} surplus units cover projected demand before their expiry.",
        })
    return sorted(recs, key=lambda rec: (
        rec["earliest_expiry_date"], rec["from_bank_id"], rec["to_bank_id"],
        rec["blood_group"], rec["component"],
    ))
