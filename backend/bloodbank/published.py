"""Read only the two reviewed, aggregate hospital publications. No operational database."""
import csv
import json
from datetime import date
from pathlib import Path

from .constants import COMPONENTS

DATA_DIR = Path(__file__).resolve().parent / "data"
SURAT_SOURCE = "https://gmcsurat.in/doku.php?id=ihbt%3Astart"
AIIMS_SOURCES = {
    2023: "https://aiimsbhubaneswar.nic.in/wp-content/uploads/2025/06/Annual-Report-23-24-1.pdf#page=256",
    2024: "https://aiimsbhubaneswar.nic.in/wp-content/uploads/2026/01/Annual-Report-24-25-Englishnew-1.pdf#page=256",
}
ACTIVITY = {"donors_screened", "whole_blood_collected", "single_donor_platelets_collected",
            "red_cells_crossmatched", "components_prepared", "requisitions_received", "component_units_issued"}


def issues(path=DATA_DIR / "gmc-surat-issues.csv"):
    years = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            year = int(row["year"])
            counts = {name: int(row[name.lower().replace(" ", "_")]) for name in COMPONENTS}
            total = int(row["reported_total_issued"])
            if (year in years or min(counts.values()) < 0 or sum(counts.values()) != total
                    or total <= 0 or row["source_url"] != SURAT_SOURCE):
                raise ValueError("Annual component counts or attribution need review")
            years[year] = dict(year=year, components=counts, total=total, source=SURAT_SOURCE)
    if set(years) != {2023, 2024, 2025}:
        raise ValueError("Expected three reviewed Surat calendar years")
    return [years[y] for y in sorted(years, reverse=True)]


def activity(path=DATA_DIR / "aiims-bhubaneswar.json"):
    years = {}
    for row in json.loads(path.read_text(encoding="utf-8")):
        year = date.fromisoformat(row["start"]).year
        if (year in years or year not in AIIMS_SOURCES or row["source"] != AIIMS_SOURCES[year]
                or set(row) != ACTIVITY | {"start", "end", "source"}
                or row["start"] != f"{year}-04-01" or row["end"] != f"{year + 1}-03-31"
                or any(type(row[name]) is not int or row[name] < 0 for name in ACTIVITY)):
            raise ValueError("Invalid AIIMS report")
        years[year] = dict(row, institution="AIIMS Bhubaneswar")
    if set(years) != set(AIIMS_SOURCES):
        raise ValueError("Expected both reviewed AIIMS annual reports")
    return [years[y] for y in sorted(years, reverse=True)]


def reports():
    return {"surat": issues(), "bhubaneswar": activity()}
