"""
Alert & recommendation engine:
  1. Expiry-risk detection      -> expiry_alerts()
  2. Shortage detection         -> shortage_alerts()
  3. Redistribution suggestion  -> redistribution_recs()
"""
from datetime import date, timedelta
from typing import List

from database import BloodBank, InventoryUnit

EXPIRY_CRITICAL_DAYS = 5    # <= 5 days  -> critical
EXPIRY_WARNING_DAYS = 10    # <= 10 days -> warning


# ---------------------------------------------------------------------------
def expiry_alerts(db) -> List[dict]:
    """Return all inventory units expiring within EXPIRY_WARNING_DAYS."""
    today = date.today()
    deadline = today + timedelta(days=EXPIRY_WARNING_DAYS)

    rows = (
        db.query(InventoryUnit, BloodBank.name.label("bank_name"))
        .join(BloodBank, InventoryUnit.blood_bank_id == BloodBank.id)
        .filter(InventoryUnit.expiry_date <= deadline)
        .all()
    )

    alerts = []
    for inv, bank_name in rows:
        days_left = (inv.expiry_date - today).days
        if days_left < 0:
            continue  # already expired

        severity = "critical" if days_left <= EXPIRY_CRITICAL_DAYS else "warning"
        alerts.append({
            "blood_bank_id": inv.blood_bank_id,
            "blood_bank_name": bank_name,
            "blood_group": inv.blood_group,
            "quantity_at_risk": inv.quantity,
            "expiry_date": inv.expiry_date,
            "days_until_expiry": days_left,
            "severity": severity,
            "explanation": (
                f"{inv.quantity} units of {inv.blood_group} at "
                f"{bank_name} will expire in {days_left} day(s). "
                f"Consider redistributing to facilities with lower stock."
            ),
        })

    return alerts


# ---------------------------------------------------------------------------
def shortage_alerts(db, forecasts: List[dict]) -> List[dict]:
    """
    Compare forecasted demand with usable (non-expiring-soon) inventory.
    A "potential shortage" occurs when predicted_demand > available_stock.
    """
    today = date.today()
    cutoff = today + timedelta(days=30)   # usable = not expiring within 30 days

    usable = {}
    inv_rows = (
        db.query(
            InventoryUnit.blood_bank_id,
            InventoryUnit.blood_group,
            InventoryUnit.quantity,
            InventoryUnit.expiry_date,
            BloodBank.name.label("bank_name"),
        )
        .join(BloodBank, InventoryUnit.blood_bank_id == BloodBank.id)
        .filter(InventoryUnit.expiry_date > today)
        .all()
    )
    for row in inv_rows:
        key = (row.blood_bank_id, row.blood_group)
        usable.setdefault(key, {"qty": 0, "name": row.bank_name})
        if row.expiry_date <= cutoff:
            usable[key]["qty"] += row.quantity

    alerts = []
    for fc in forecasts:
        key = (fc["blood_bank_id"], fc["blood_group"])
        available = usable.get(key, {"qty": 0, "name": "Unknown"})
        predicted = fc["predicted_demand"]

        if predicted > available["qty"]:
            shortage = round(predicted - available["qty"], 1)
            pct = round((shortage / max(predicted, 1)) * 100, 1)
            severity = "critical" if pct >= 50 else "warning"

            alerts.append({
                "blood_bank_id": fc["blood_bank_id"],
                "blood_bank_name": available["name"],
                "blood_group": fc["blood_group"],
                "predicted_demand": predicted,
                "available_stock": available["qty"],
                "shortage_amount": shortage,
                "forecast_horizon_days": 14,
                "severity": severity,
                "explanation": (
                    f"ARIMA forecasts ~{predicted:.0f} units of "
                    f"{fc['blood_group']} needed at {available['name']} "
                    f"over the next 14 days, but only {available['qty']} "
                    f"usable units are in stock (shortage \u2248 {shortage:.0f}, "
                    f"{pct}% of demand)."
                ),
            })

    return alerts


# ---------------------------------------------------------------------------
def redistribution_recs(db, exp_alerts: List[dict], short_alerts: List[dict]) -> List[dict]:
    """
    Rule-based redistribution:
      - Find source banks with expiring / excess stock
      - Find target banks with a shortage
      - Match on blood group
      - Recommend quantity = min(expiry_qty, shortage_qty)
    """
    recs = []
    seen = set()

    for short in short_alerts:
        to_group = short["blood_group"]
        to_bank = short["blood_bank_id"]

        for exp in exp_alerts:
            from_group = exp["blood_group"]
            from_bank = exp["blood_bank_id"]

            if from_group != to_group or from_bank == to_bank:
                continue
            key = (from_bank, to_bank, to_group)
            if key in seen:
                continue

            qty = min(exp["quantity_at_risk"], short["shortage_amount"])
            qty = int(round(qty))
            if qty < 1:
                continue

            seen.add(key)
            urgency = "HIGH" if exp["severity"] == "critical" else "MEDIUM"
            recs.append({
                "from_bank_id": from_bank,
                "from_bank_name": exp["blood_bank_name"],
                "to_bank_id": to_bank,
                "to_bank_name": short["blood_bank_name"],
                "blood_group": to_group,
                "recommended_quantity": qty,
                "reason": (
                    f"{exp['quantity_at_risk']} units of {to_group} at "
                    f"{exp['blood_bank_name']} expire in "
                    f"{exp['days_until_expiry']} day(s), while "
                    f"{short['blood_bank_name']} faces a "
                    f"{short['shortage_amount']:.0f}-unit shortfall."
                ),
                "expiry_urgency": urgency,
                "confidence": round(min(0.95, 0.6 + 0.35 * qty / max(exp["quantity_at_risk"], 1)), 2),
            })

    return recs
