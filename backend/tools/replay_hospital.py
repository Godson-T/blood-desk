"""Offline, non-dispatchable replay for a reconciled, coded hospital export."""
import argparse
from collections import defaultdict
from datetime import timedelta
import json
from pathlib import Path
from types import SimpleNamespace

from bloodbank.constants import COMPONENTS
from bloodbank.planning.forecasting import DailyReport, HISTORY_DAYS, HORIZON, _predict
from bloodbank.planning.redistribution import project_inventory, redistribution_recs
from .pilot_check import Check, Invalid, product, require, timestamp

PRODUCTS = dict(zip(("RBC", "FFP", "RDP", "CRYO", "WB", "SDP"), COMPONENTS))


class Replay(Check):
    """Retain validated snapshot partitions and dated trips only in process memory."""
    def __init__(self, as_of):
        super().__init__(as_of)
        self.stock = []
        self.runs = []
        self.pending = False

    def sites_row(self, row, line):
        super().sites_row(row, line)
        require(row["site_type"] in {"bank", "bloodbank"}, "replay requires stock-holding bank sites")

    def snapshots_row(self, row, line):
        super().snapshots_row(row, line)
        if timestamp(row["snapshot_at"]) == self.as_of and row["holding_status"].lower() == "available":
            self.stock.append((row["site_code"], *product(row), timestamp(row["expiry_at"]), int(row["quantity"])))

    def runs_row(self, row, line):
        super().runs_row(row, line)
        trip = row["trip_code"]
        lane, unit, free, status, *_ = self.trips[trip]
        if status == "in_transit":
            self.pending = True
        departure = timestamp(row["scheduled_departure"])
        if status == "scheduled" and departure > self.as_of and free:
            self.runs.append((trip, *lane, departure, timestamp(row["scheduled_arrival"]), free, unit))

    def transfers_row(self, row, line):
        super().transfers_row(row, line)
        if int(row["proposed_units"]) > int(row["dispatched"]) and row["trip_code"]:
            self.pending |= self.trips[row["trip_code"]][3] == "scheduled"

    def plan(self, folder):
        report = self.run(folder)
        require(report["ok"], f'{report["discrepancies"]} validation errors. Run pilot_check.py for details.')
        require(not self.pending, "open or in-transit shipments need a reconciled commitment ledger")
        # These six files do not associate reserved batches with outstanding orders.
        require(not any(states[max(states)][0][3] for states in self.orders.values()),
                "outstanding orders need reservation linkage before replay")
        zones = {tz for tz, _, _ in self.sites.values()}
        require(len(zones) == 1, "all bank sites must use the same reporting zone")
        tz = next(iter(zones))
        local = self.as_of.astimezone(tz)
        today = local.date()
        require(all(local.time() == cutoff for _, cutoff, _ in self.sites.values()),
                "as-of must equal the common report cutoff")
        require(max(day for _, day in self.balances) == today, "missing cutoff balances")
        names = {i: code for i, code in enumerate(sorted(self.sites), 1)}
        ids = {code: i for i, code in names.items()}
        history = defaultdict(list)
        for (key, day), (values, _) in sorted(self.balances.items()):
            site, component, unit, group = key
            require(component in PRODUCTS and unit == "bag", "use reviewed component codes and bag units only")
            if today - timedelta(days=HISTORY_DAYS) <= day < today:
                history[ids[site], group, PRODUCTS[component]].append(
                    DailyReport(day, values[4], 0, 0, "hospital", "hospital"))
        quality = []
        forecasts = _predict(history, today, HORIZON, quality)
        require(len(quality) == len({k for k, _ in self.balances})
                and all(row["status"] == "ready" for row in quality), "need 14 complete prior issue days")
        batches = []
        for site, component, unit, group, expiry, quantity in self.stock:
            expiry_day = expiry.astimezone(tz).date()
            if expiry_day > today and quantity:
                batches.append(SimpleNamespace(blood_bank_id=ids[site], blood_group=group,
                    component=PRODUCTS[component], expiry_date=expiry_day, quantity=quantity))
        runs = []
        for trip, origin, destination, departure, arrival, free, unit in self.runs:
            require(unit == "bag", "trip capacity must be expressed in bags")
            runs.append((trip, ids[origin], ids[destination], departure.astimezone(tz).replace(tzinfo=None),
                         arrival.astimezone(tz).replace(tzinfo=None), free))
        alerts, surplus, deficits = project_inventory(batches, names, forecasts, today=today)
        recommendations = redistribution_recs(names, surplus, deficits, today, runs=runs)
        return dict(as_of=self.as_of, purpose="Retrospective analysis only", sites=names,
                    available_stock=[vars(row) for row in batches], forecast=forecasts,
                    shortfalls=alerts, eligible_runs=len(runs), recommendations=recommendations,
                    excluded_after_cutoff=dict(self.excluded))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--as-of", required=True, type=timestamp)
    args = parser.parse_args()
    try:
        result = Replay(args.as_of).plan(args.folder)
    except Invalid as exc:
        parser.error(str(exc))
    print(json.dumps(result, default=lambda value: value.isoformat(), indent=2))


if __name__ == "__main__":
    main()
