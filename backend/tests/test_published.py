"""Public mode must never depend on a demo or partner database."""
import json
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from bloodbank.published import DATA_DIR, activity, reports


class PublishedTests(TestCase):
    def test_reports_only_startup_is_database_free(self):
        with TemporaryDirectory() as folder:
            db = Path(folder) / "forbidden.db"
            env = dict(os.environ, BLOODBANK_DB_PATH=str(db))
            env["BLOODBANK_MODE"] = "published"
            program = """
import sys
from bloodbank.api import app
assert 'bloodbank.database' not in sys.modules
routes = {r.path: r for r in app.routes if r.path.startswith('/api')}
assert set(routes) == {'/api/workspace', '/api/health', '/api/public/reports'}
assert all(r.methods == {'GET'} for r in routes.values())
assert routes['/api/workspace'].endpoint() == {'mode': 'published'}
assert routes['/api/health'].endpoint()['database'] == 'disabled'
assert routes['/api/public/reports'].endpoint()['surat'][0]['total'] == 16327
"""
            subprocess.run([sys.executable, "-B", "-c", program], env=env,
                           cwd=Path(__file__).resolve().parents[1], check=True)
            self.assertFalse(db.exists())

    def test_reports_keep_periods_and_counts_separate(self):
        data = reports()
        self.assertEqual([16327, 18013, 16536], [row["total"] for row in data["surat"]])
        for row in data["surat"]:
            self.assertEqual(row["total"], sum(row["components"].values()))
        latest, earlier = data["bhubaneswar"]
        self.assertEqual(("2024-04-01", "2025-03-31"), (latest["start"], latest["end"]))
        self.assertEqual((18797, 20593), (latest["donors_screened"], earlier["donors_screened"]))
        self.assertEqual((24788, 24891), (latest["red_cells_crossmatched"], earlier["red_cells_crossmatched"]))
        self.assertNotEqual(latest["source"], earlier["source"])

    def test_unknown_fields_negative_counts_and_unreviewed_urls_rejected(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "activity.json"
            for change in ({"name": "unexpected"}, {"source": "file:///local"}, {"donors_screened": -1}):
                rows = json.loads((DATA_DIR / "aiims-bhubaneswar.json").read_text())
                rows[0].update(change)
                path.write_text(json.dumps(rows))
                with self.assertRaises(ValueError):
                    activity(path)
