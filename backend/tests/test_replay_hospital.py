import csv
from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from tools.pilot_check import FILES, Invalid, TEMPLATES, timestamp
from tools.replay_hospital import Replay


class ReplayTests(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.now = timestamp("2025-01-15T23:00:00+05:30")
        self.rows = {key: [] for key in FILES}
        for site, qty, issues in [("B1", 22, 0), ("B2", 0, 1)]:
            self.rows["sites"].append([site, "bank", "Asia/Kolkata", "23:00", 24])
            for back in reversed(range(15)):
                end = self.now - timedelta(days=back)
                common = [site, "RBC", "bag", "A+"]
                self.rows["balances"].append([*common, end.date(), end, "complete",
                                              qty, issues, 0, 0, issues, 0, 0, 0, qty])
                self.rows["snapshots"].append([*common, end, end, "complete",
                                               end + timedelta(days=24), "available", qty])
        self.rows["runs"].append(["TR1", "B1", "B2", self.now, self.now + timedelta(hours=1),
                                  self.now + timedelta(hours=2), "bag", 8, 3, "scheduled", "", "", ""])

    def plan(self):
        for name, values in self.rows.items():
            file = name + ".csv"
            with (self.folder / file).open("w", newline="", encoding="utf-8") as stream:
                stream.write((TEMPLATES / file).read_text(encoding="utf-8-sig").strip() + "\n")
                csv.writer(stream).writerows(values)
        return Replay(self.now).plan(self.folder)

    def test_reconciled_issue_stock_capacity(self):
        result = self.plan()
        self.assertEqual(len(result["forecast"]), 28)
        self.assertEqual(result["shortfalls"][0]["shortage_amount"], 14)
        item, = result["recommendations"]
        self.assertEqual((item["courier_code"], item["recommended_quantity"]), ("TR1", 5))
        self.rows["runs"].clear()
        self.assertEqual(self.plan()["recommendations"], [])

    def test_held_and_missing_stock(self):
        self.rows["snapshots"][14][-2] = "held"
        self.assertEqual(self.plan()["recommendations"], [])
        self.rows["snapshots"].pop()
        with self.assertRaises(Invalid):
            self.plan()

    def test_late_trip_and_unsupported_unit(self):
        self.rows["runs"][0][3] = self.now + timedelta(minutes=1)
        self.assertEqual(self.plan()["eligible_runs"], 0)
        self.rows["runs"][0][3] = self.now
        self.rows["runs"][0][6] = "box"
        with self.assertRaises(Invalid):
            self.plan()
