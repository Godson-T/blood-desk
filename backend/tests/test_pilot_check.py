import csv
import json
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from tools.pilot_check import Check, TEMPLATES, dashboard, timestamp


def at(hour, day=1):
    return f"2026-01-{day:02d}T{hour:02d}:00:00+05:30"


class PilotCheckTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.rows = {
            "sites": [], "balances": [], "snapshots": [], "orders": [], "runs": [], "transfers": [],
        }
        for site in ("SITE1", "SITE2"):
            self.rows["sites"].append([site, "bank", "Asia/Kolkata", "18:00", 24])
            first = site == "SITE1"
            closing = 5 if first else 9
            self.rows["balances"].append([
                site, "RBC", "bag", "A+", "2026-01-01", at(18), "complete",
                10, 0, 0, 0 if first else 2, 1, 2 if first else 0, 1, 1, closing,
            ])
            self.rows["snapshots"].append([
                site, "RBC", "bag", "A+", at(18), at(18), "complete", at(10, 5), "available", closing,
            ])
        for hour, quantities in [(15, [6, 1, 1, 4, 0, 0]), (17, [6, 1, 2, 2, 1, 1])]:
            self.rows["orders"].append([
                "SITE1", "RBC", "bag", "A+", at(9), "urgent", at(16), at(hour), at(hour), *quantities,
            ])
        self.rows["runs"].append([
            "TRIP1", "SITE1", "SITE2", at(13), at(11), at(13), "bag", 3, 1,
            "completed", at(11), at(13), "",
        ])
        self.rows["transfers"].append([
            "PROP1", "TRIP1", "SITE1", "SITE2", "RBC", "bag", "A+", at(8), at(14), 2,
            at(9), at(10), 2, 2, 0, 0, "",
        ])

    def run_check(self, cutoff=None):
        for name, rows in self.rows.items():
            path = name + ".csv"
            header = (TEMPLATES / path).read_text(encoding="utf-8-sig").strip()
            with (self.folder / path).open("w", newline="", encoding="utf-8") as f:
                f.write(header + "\n")
                csv.writer(f).writerows(rows)
        return Check(cutoff, Decimal("12.50")).run(self.folder)

    def test_anonymous_totals_and_latest_cohort_only(self):
        report = self.run_check()
        self.assertTrue(report["ok"], report)
        product, = report["products"]
        self.assertEqual([6, 2, 1, 1, 4, "50.00"], [product[k] for k in (
            "requested", "outstanding", "closed_unfilled", "fulfilled_late", "wastage", "discard_cost_inr")])
        for code in ("SITE1", "TRIP1", "PROP1"):
            self.assertNotIn(code, json.dumps(report))

    def test_as_of_excludes_late_reports(self):
        self.rows["orders"][-1][8] = at(19)
        report = self.run_check(timestamp(at(18)))
        self.assertTrue(report["ok"], report)
        self.assertEqual(4, report["products"][0]["outstanding"])
        self.assertEqual(1, report["excluded_after_cutoff"]["orders"])

    def test_html_is_aggregate_only_and_escapes_text(self):
        report = self.run_check()
        page = dashboard(report)
        self.assertIn("Validation passed", page)
        self.assertIn("50.00", page)
        self.assertIn('scope="row"', page)
        report["products"][0]["unit_code"] = "<script>alert(1)</script>"
        report["ok"] = False
        report["findings"].append({"issue": "Sensitive text"})
        page = dashboard(report)
        self.assertIn("Validation failed", page)
        self.assertIn("&lt;script&gt;", page)
        for private in ("<script", "SITE1", "TRIP1", "PROP1", "Sensitive text"):
            self.assertNotIn(private, page)

    def test_transfer_volume_reconciles_with_route_and_balance(self):
        self.rows["balances"][0][12] = 1
        self.rows["balances"][0][-1] = 6
        self.assertIn("linked trip quantities", json.dumps(self.run_check()))

    def test_no_extra_headers_or_uncoded_identifiers(self):
        self.rows["sites"][0][0] = "Sensitive Name"
        self.run_check()
        path = self.folder / "orders.csv"
        path.write_text("site_code,private_column\nSITE1,Sensitive Name\n")
        report = Check().run(self.folder)
        self.assertFalse(report["ok"])
        self.assertIn("template header", json.dumps(report))
        self.assertNotIn("Sensitive", json.dumps(report))
        self.assertNotIn("private_column", json.dumps(report))

    def test_stock_gaps_incomplete_reports_and_bad_snapshots(self):
        self.rows["balances"][0][6] = "suppressed"
        self.rows["snapshots"][1][-1] = 18
        extra = self.rows["balances"][1].copy()
        extra[4:6] = ["2026-01-03", at(18, 3)]
        self.rows["balances"].append(extra)
        result = json.dumps(self.run_check())
        self.assertIn("incomplete report", result)
        self.assertIn("stock differs", result)
        self.assertIn("day coverage", result)

    def test_trip_capacity_shared_across_product_lines(self):
        extra = self.rows["transfers"][0].copy()
        extra[4] = "PLASMA"
        self.rows["transfers"].append(extra)
        report = self.run_check()
        self.assertIn("combined dispatch", json.dumps(report))
        self.assertEqual(2, len(report["products"]))

    def test_invalid_reconciliation_and_order_time(self):
        self.rows["orders"][0][8] = at(10)
        self.rows["orders"][1][-1] = 9
        self.rows["balances"][0][8] = 2
        self.rows["transfers"][0][13] = 1
        result = json.dumps(self.run_check())
        for reason in ("order reporting sequence", "late fulfillment", "closing balance", "transfer quantities"):
            self.assertIn(reason, result)
