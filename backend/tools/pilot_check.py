"""Validate a local, coded retrospective pilot extract without loading the app."""
import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

TEMPLATES = Path(__file__).resolve().parents[2] / "docs" / "templates"
FILES = ("sites", "balances", "snapshots", "orders", "runs", "transfers")
MOVEMENTS = ("opening", "receipts", "returns", "transfer_in", "issues", "transfer_out",
             "expired", "other_discards", "closing")
ORDERS = ("requested", "cancelled", "fulfilled", "outstanding", "closed_unfilled", "fulfilled_late")
TRANSFERS = ("proposed_units", "dispatched", "received", "rejected", "unresolved")
DAY = timedelta(days=1)


class Invalid(ValueError):
    pass


def require(condition, reason):
    if not condition:
        raise Invalid(reason)


def timestamp(value):
    result = datetime.fromisoformat(value)
    require(result.utcoffset() is not None, "timestamp needs a UTC offset")
    return result


def code(value, identifier=False):
    require(re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,23}", value)
            and not re.search(r"[0-9]{7}", value), "invalid code")
    if identifier:
        require(re.search("[0-9]", value), "site, trip and proposal codes need a digit")
    return value


def numbers(row, fields):
    values = []
    for field in fields:
        require(re.fullmatch(r"[0-9]{1,12}", row[field]), "expected nonnegative counts")
        values.append(int(row[field]))
    return values


def product(row):
    group = row["blood_group"]
    require(re.fullmatch(r"(A|B|AB|O)[+-]", group), "invalid blood group")
    return code(row["component_code"]), code(row["unit_code"]), group


def zone(name):
    if name in ("Asia/Kolkata", "Asia/Calcutta", "IST"):
        return timezone(timedelta(hours=5, minutes=30))
    if name == "UTC":
        return timezone.utc
    try:
        return ZoneInfo(name)
    except ZoneInfoNotFoundError:
        raise Invalid("unknown time zone")


class Check:
    def __init__(self, as_of=None, cost=None):
        self.as_of = as_of
        self.cost = cost
        self.sites = {}
        self.balances = {}
        self.snapshots = Counter()
        self.parts = set()
        self.orders = defaultdict(dict)
        self.trips = {}
        self.loads = Counter()
        self.shipped = Counter()
        self.received = Counter()
        self.proposals = set()
        self.totals = defaultdict(Counter)
        self.errors = []
        self.excluded = Counter()
        self.accepted = Counter()

    def issue(self, file, line, message):
        self.errors.append(dict(file=file + ".csv", line=line, issue=message))

    def read(self, folder, file):
        line = 1
        try:
            with (TEMPLATES / (file + ".csv")).open(encoding="utf-8-sig", newline="") as f:
                fields = next(csv.reader(f))
            with (folder / (file + ".csv")).open(encoding="utf-8-sig", newline="") as f:
                rows = csv.reader(f, strict=True)
                require(next(rows, []) == fields, "use the exact template header without added columns")
                for data in rows:
                    line = rows.line_num
                    if not data:
                        continue
                    try:
                        require(len(data) == len(fields), "wrong number of fields")
                        row = dict(zip(fields, data))
                        if file != "sites":
                            available = timestamp(row["available_at"])
                            if self.as_of and available > self.as_of:
                                self.excluded[file] += 1
                                continue
                            row["available_at"] = available
                        if "site_code" in row and file != "sites":
                            require(row["site_code"] in self.sites, "unknown site")
                        if "report_status" in row:
                            status = row["report_status"].lower()
                            require(status in ("complete", "partial", "missing", "suppressed"), "unknown status")
                            require(status == "complete", "incomplete report excluded")
                        getattr(self, file + "_row")(row, line)
                        self.accepted[file] += 1
                    except Invalid as error:
                        self.issue(file, line, str(error))
                    except (ValueError, OverflowError):
                        self.issue(file, line, "invalid date, time or number")
        except Invalid as error:
            self.issue(file, line, str(error))
        except (OSError, UnicodeError, csv.Error):
            self.issue(file, line, "file unavailable or malformed CSV")

    def sites_row(self, row, line):
        site = code(row["site_code"], True)
        require(site not in self.sites, "duplicate site")
        code(row["site_type"])
        interval, = numbers(row, ["expected_report_interval_hours"])
        require(interval and 24 % interval == 0, "report interval must divide 24 hours")
        cutoff = time.fromisoformat(row["reporting_cutoff_local"])
        require(cutoff.tzinfo is None, "cutoff must be local")
        self.sites[site] = zone(row["time_zone"]), cutoff, interval

    def balances_row(self, row, line):
        site = row["site_code"]
        key = (site, *product(row))
        day = date.fromisoformat(row["report_day"])
        tz, cutoff, _ = self.sites[site]
        require(row["available_at"] >= datetime.combine(day, cutoff, tz), "balance available before cutoff")
        require((key, day) not in self.balances, "duplicate daily balance")
        values = numbers(row, MOVEMENTS)
        require(sum(values[:4]) - sum(values[4:8]) == values[8], "closing balance does not reconcile")
        self.balances[key, day] = values, line
        self.totals[key[1:3]].update(dict(zip(MOVEMENTS[1:-1], values[1:-1])))

    def snapshots_row(self, row, line):
        key = (row["site_code"], *product(row))
        when = timestamp(row["snapshot_at"])
        expiry = timestamp(row["expiry_at"])
        status = row["holding_status"].lower()
        require(when <= row["available_at"], "snapshot available before observation")
        require(status in ("available", "reserved", "held", "excluded"), "unmapped holding status")
        qty, = numbers(row, ["quantity"])
        require(not qty or status not in ("reserved", "available") or expiry > when, "expired usable holding")
        part = key, when, expiry, status
        require(part not in self.parts, "duplicate snapshot partition")
        self.parts.add(part)
        self.snapshots[key, when] += qty

    def orders_row(self, row, line):
        site = row["site_code"]
        first, needed, when = map(timestamp, (row["cohort_first_recorded_at"], row["needed_by"], row["snapshot_at"]))
        require(first <= when <= row["available_at"], "invalid order reporting sequence")
        key = (site, *product(row), first, code(row["priority"]), needed)
        values = numbers(row, ORDERS)
        require(values[0] == sum(values[1:5]), "order quantities do not reconcile")
        require(values[5] <= values[2] and (not values[5] or when > needed), "invalid late fulfillment")
        require(when not in self.orders[key], "duplicate cohort snapshot")
        self.orders[key][when] = values, line

    def lane(self, row):
        origin, dest = row["origin_code"], row["destination_code"]
        require(origin in self.sites and dest in self.sites and origin != dest, "invalid route")
        return origin, dest

    def balance_day(self, site, when):
        tz, cutoff, _ = self.sites[site]
        local = when.astimezone(tz)
        return local.date() + (DAY if local.time() > cutoff else timedelta())

    def runs_row(self, row, line):
        trip = code(row["trip_code"], True)
        require(trip not in self.trips, "duplicate trip")
        scheduled, due = map(timestamp, (row["scheduled_departure"], row["scheduled_arrival"]))
        require(scheduled < due, "invalid schedule")
        capacity, booked = numbers(row, ("shared_capacity", "prebooked_capacity"))
        require(booked <= capacity, "prebooked exceeds capacity")
        status = row["status"].lower()
        departed = timestamp(row["actual_departure"]) if row["actual_departure"] else None
        arrived = timestamp(row["actual_arrival"]) if row["actual_arrival"] else None
        state = {"scheduled": (False, False), "cancelled": (False, False),
                 "in_transit": (True, False), "completed": (True, True)}
        require(state.get(status) == (bool(departed), bool(arrived)), "trip status and actual times disagree")
        require(not arrived or departed <= arrived, "arrival before departure")
        require(not departed or (arrived or departed) <= row["available_at"], "run available before actual event")
        if row["delay_reason_code"] or (departed and departed > scheduled) or (arrived and arrived > due):
            code(row["delay_reason_code"])
        self.trips[trip] = (self.lane(row), code(row["capacity_unit"]), capacity - booked,
                            status, departed, arrived, line)

    def transfers_row(self, row, line):
        item = product(row)
        key = code(row["proposal_code"], True), item
        require(key not in self.proposals, "duplicate proposal product")
        lane = self.lane(row)
        proposed = timestamp(row["proposed_at"])
        available = row["available_at"]
        require(proposed <= available, "proposal available before creation")
        values = numbers(row, TRANSFERS)
        requested, sent, received, rejected, unresolved = values
        require(sent <= requested and sent == received + rejected + unresolved, "transfer quantities disagree")
        if row["reason_code"] or rejected or unresolved or not row["trip_code"]:
            code(row["reason_code"])
        approvals = [timestamp(row[field]) for field in ("sender_approved_at", "receiver_approved_at") if row[field]]
        require(all(proposed <= t <= available for t in approvals), "invalid approval time")
        trip = row["trip_code"]
        if trip:
            require(trip in self.trips, "unknown or excluded trip")
            route, unit, _, status, departure, arrival, _ = self.trips[trip]
            require(route == lane, "trip route mismatch")
            if sent:
                require(status != "cancelled" and departure and departure <= available, "invalid dispatch")
                require(len(approvals) == 2 and max(approvals) <= departure, "missing or late approval")
                require(not received or (arrival and arrival <= available), "invalid receipt")
                require(unit == item[1], "capacity conversion required")
                outgoing = (lane[0], *item), self.balance_day(lane[0], departure)
                if received:
                    incoming = (lane[1], *item), self.balance_day(lane[1], arrival)
                    self.received[incoming] += received
                self.shipped[outgoing] += sent
                self.loads[trip] += sent
        else:
            require(sent == 0, "dispatch without trip")
        self.proposals.add(key)
        self.totals[item[:2]].update(dict(zip(TRANSFERS, values)))
        if unresolved:
            self.issue("transfers", line, "unresolved transfer discrepancy")

    def reconcile(self):
        if not self.sites:
            self.issue("sites", None, "no valid sites")
        if not self.balances:
            self.issue("balances", None, "no complete balances")
        days = [day for _, day in self.balances]
        span = (max(days) - min(days)).days + 1 if days else 0
        series = Counter(key for key, _ in self.balances)
        reported = {key[0] for key in series}
        for site in self.sites:
            if site not in reported:
                self.issue("balances", None, "site without complete balances")
        for key, size in series.items():
            if size != span:
                self.issue("balances", None, "incomplete site and product day coverage")
        for (key, day), (values, line) in self.balances.items():
            tz, cutoff, interval = self.sites[key[0]]
            end = datetime.combine(day, cutoff, tz)
            # A pilot can include just one route. Its units cannot exceed all-route movements.
            if self.shipped[key, day] > values[5] or self.received[key, day] > values[3]:
                self.issue("balances", line, "linked trip quantities exceed reported transfers")
            if day > date.min and (key, day - DAY) in self.balances:
                if self.balances[key, day - DAY][0][-1] != values[0]:
                    self.issue("balances", line, "opening differs from previous closing")
            if self.snapshots.get((key, end)) != values[-1]:
                self.issue("balances", line, "cutoff snapshot missing or stock differs")
            if any((key, end - timedelta(hours=h)) not in self.snapshots for h in range(interval, 24, interval)):
                self.issue("balances", line, "missing intermediate snapshot")
        for key, when in self.snapshots:
            day = self.balance_day(key[0], when)
            if (key, day) not in self.balances:
                self.issue("snapshots", None, "snapshot without complete daily balance")
        for key, states in self.orders.items():
            previous = None
            for when in sorted(states):
                values, line = states[when]
                if previous and (previous[0] != values[0] or any(previous[i] > values[i] for i in (1, 2, 4, 5))):
                    self.issue("orders", line, "changed cohort size or decreasing cumulative counts")
                previous = values
            if key[:4] not in series:
                self.issue("orders", line, "no matching balance series")
            self.totals[key[1:3]].update(dict(zip(ORDERS, previous)))
        for key in self.shipped.keys() | self.received.keys():
            if key not in self.balances:
                self.issue("transfers", None, "movement without complete balance")
        for trip, (_, _, capacity, _, _, _, line) in self.trips.items():
            if self.loads[trip] > capacity:
                self.issue("runs", line, "combined dispatch exceeds remaining trip capacity")

    def run(self, folder):
        for file in FILES:
            self.read(Path(folder), file)
        try:
            self.reconcile()
        except (OverflowError, ValueError):
            self.issue("balances", None, "date outside supported range")
        products = []
        balance_products = {key[1:3] for key, _ in self.balances}
        for (component, unit), counts in sorted(self.totals.items()):
            result = dict(component_code=component, unit_code=unit)
            for field in ORDERS + TRANSFERS:
                result[field] = counts[field]
            if (component, unit) in balance_products:
                for field in MOVEMENTS[1:-1]:
                    result[field] = counts[field]
                result["wastage"] = counts["expired"] + counts["other_discards"]
                if self.cost is not None:
                    result["discard_cost_inr"] = format(self.cost * result["wastage"], ".2f")
            products.append(result)
        return dict(ok=not self.errors, discrepancies=len(self.errors), findings=self.errors,
                    as_of=self.as_of.isoformat() if self.as_of else None,
                    accepted_rows=self.accepted, excluded_after_cutoff=self.excluded, products=products)


def dashboard(report):
    """A fixed set of aggregate columns prevents row-level data from reaching the page."""
    def show(value):
        return escape(str(value)) if value is not None else "—"

    rows = []
    metrics = ("wastage", "discard_cost_inr", "closed_unfilled", "fulfilled_late", "outstanding", "unresolved")
    for product_row in report["products"]:
        cells = "".join(f"<td>{show(product_row.get(k))}</td>" for k in metrics)
        label = f'{show(product_row["component_code"])} / {show(product_row["unit_code"])}'
        rows.append(f'<tr><th scope="row">{label}</th>{cells}</tr>')
    if not rows:
        rows.append('<tr><td colspan="7">No product totals available.</td></tr>')
    state = "pass" if report["ok"] else "fail"
    status = ("Validation passed for the supplied records." if report["ok"] else
              f'Validation failed with {report["discrepancies"]} findings. '
              'Totals are incomplete or inconsistent. Resolve findings before use.')
    cutoff = show(report["as_of"]) if report["as_of"] else "All supplied records"
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>The Blood Desk · Pilot review</title>
<style>
body {{ margin:0; font:1rem/1.55 system-ui,sans-serif; background:#f5f8f9; color:#203a49 }}
main {{ max-width:74rem; margin:auto; padding:clamp(1rem,4vw,4rem) }}
h1 {{ line-height:1.16; margin-bottom:.5rem }}
p {{ max-width:78ch }}
.pass,.fail {{ border-left:.32rem solid; padding:1rem; margin-block:2rem; font-weight:600 }}
.pass {{ background:#e4f4eb; color:#155342 }} .fail {{ background:#fdf0e9; color:#822d17 }}
section {{ overflow:auto; background:white; border:1px solid #cfdddd; border-radius:.5rem }}
table {{ width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums }}
caption {{ font-weight:650; text-align:left; padding:1rem; font-size:1.15rem }}
td,th {{ padding:1rem; border-top:1px solid #cfdddd; text-align:right }}
th:first-child {{ text-align:left }} thead {{ background:#e5f1ef }}
@media print {{ main,td,th {{padding:.3rem}} table {{font-size:9pt}} }}
</style></head><body><main>
<p>The Blood Desk</p><h1>Blood supply pilot review</h1>
<p>{cutoff} · {sum(report["excluded_after_cutoff"].values())} records excluded by the reporting cutoff</p>
<div class="{state}">{status}</div>
<section tabindex="0" aria-label="Product totals">
<table><caption>Recorded outcomes by component and unit</caption>
<thead><tr><th scope="col">Component / unit</th><th scope="col">Discarded units</th>
<th scope="col">Estimated discard cost (INR)</th><th scope="col">Closed unfilled</th>
<th scope="col">Fulfilled late</th><th scope="col">Outstanding</th><th scope="col">Unresolved transfers (units)</th>
</tr></thead><tbody>{''.join(rows)}</tbody></table></section>
<p>Discarded units include expired stock and other discards. The cost estimate uses the supplied price per unit.
A dash means the measure or cost input was unavailable.</p>
<p>Order figures count units in the latest reported state of each cohort. Late units are part of fulfillment.
These retrospective counts cannot establish savings or the effect of a transfer.</p>
</main></body></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--as-of", type=timestamp)
    parser.add_argument("--html", type=Path, help="Write an offline aggregate review to a new HTML file")
    parser.add_argument("--cost-inr", help="Estimated INR per discarded unit for every included product")
    args = parser.parse_args()
    cost = None
    if args.cost_inr is not None:
        if not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?", args.cost_inr):
            parser.error("cost must be a nonnegative amount with at most two decimal places")
        cost = Decimal(args.cost_inr)
    report = Check(args.as_of, cost).run(args.directory)
    print(json.dumps(report, indent=2))
    if args.html:
        if args.html.suffix.lower() != ".html":
            parser.error("use a new .html file for the review")
        try:
            with args.html.open("x", encoding="utf-8") as f:
                f.write(dashboard(report))
        except OSError:
            parser.error("could not write the review, choose an unused path in a writable folder")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
