# Review a retrospective blood supply extract

Work in the hospital’s approved environment with coded records. Start with invented data. Follow the [pilot data request](hospital-pilot.md) and copy all six [CSV headers](../templates/) into a separate local directory outside source control. Retain their exact names, column order and UTF-8 encoding. Use one file per template, even when no orders, runs or transfers occurred. A folder of headers alone fails validation.

Run from the backend directory with Python 3.10 or newer. The checker uses the standard library and reads the CSV files directly. It never connects to the application, database or network.

```sh
python -m tools.pilot_check ../pilot-input
python -m tools.pilot_check ../pilot-input --as-of 2026-01-31T23:59:00+05:30 --cost-inr 125.50 --html ../review.html
```

The first command prints JSON. The second limits the review to records available by the given instant and creates an offline HTML report. Choose a new HTML filename on each run. The example price is illustrative. Supply a price only when one INR amount applies to each discarded unit across all included products. Otherwise omit it or check separately prepared extracts. Estimated discard cost equals the supplied price times expired units plus other discarded units, counted together. It measures neither achievable savings nor the effect of redistribution.

Exit code 0 means the supplied records passed these checks. Code 1 means the JSON includes findings by file and physical line where available. Code 2 indicates a command or output error. When validation fails, use the findings to investigate. Totals can include inconsistent records and omit invalid records. Recheck after correcting the source. Do not use failed totals for operational decisions.

## Prepare the records

- Use short dictionary codes starting with a letter and containing letters, digits, underscores or hyphens, up to 24 characters. Site, proposal and trip codes must include a digit, for example S1, P2 and T3. Avoid sequences of seven or more digits. Blood groups use A, B, AB or O followed by + or -. Only product and unit codes appear as labels in output. Exact headers and syntax checks cannot detect identifiers disguised as codes. Review dictionary values and small counts with the partner before sharing.
- Use ISO dates and timestamps with UTC offsets, such as `2026-01-01T18:00:00+05:30`. Set `available_at` to when the full row state first became available. The checker excludes later rows before aggregation. A final run or transfer state cannot reconstruct an earlier approval or dispatch. Prepare a separate extract of the states known at the decision time when needed.
- In sites, use Asia/Kolkata for India and a local cutoff such as 18:00. Other IANA zones require local time-zone data. Supply a positive whole-hour interval dividing 24. A reporting day ends at the cutoff on the stated calendar date. Use the date of the ending midnight for overnight intervals ending at 00:00.
- Supply a complete balance each day for every observed site, component, unit and blood group over the common date range. Report explicit zeros only when confirmed. Partial, missing and suppressed reports produce findings and are excluded. The checker cannot detect a product entirely absent from the extract or days missing from every series at either boundary. Compare the expected reporting calendar and dictionary separately.
- Supply snapshots at the daily cutoff and each preceding interval within that day. Partition by expiry and holding status using available, reserved, held or excluded. Totals across all partitions at the cutoff must equal physical closing stock. The next opening must match it. Report nonnegative integer counts.
- For orders, keep site, product, group, first-recorded timestamp, priority and deadline fixed across a cohort’s snapshots. Requested units stay constant. Cancelled, fulfilled, closed unfilled and fulfilled late are cumulative. Only the latest eligible snapshot contributes to the totals. Late units are part of fulfilled units.
- For runs, use scheduled, in_transit, completed or cancelled with matching actual timestamps. Include a coded delay reason when late. Enter prebooked capacity once per trip. Each dispatched line must match the trip’s route and capacity unit exactly. The checker assumes a one-to-one conversion and flags unmatched units. Capacity checks cover recorded dispatches.
- Transfers require both approvals before dispatch. In this template, dispatched units equal received plus rejected after dispatch plus unresolved. For a declined proposal with no trip, leave the trip code blank, provide a reason code and enter zero movements. Use reasons for rejections and unresolved amounts. Unresolved units trigger review. The checker compares trip movements with the corresponding local balance day using actual departure and arrival. A selected route may explain only part of the reported movements.

## Read the report

`products` groups counts by component and unit across sites. Compare only like units. `wastage` includes expiry and other discards. `closed_unfilled` excludes outstanding and cancelled units. `discrepancies` counts validation findings, while `unresolved` counts transfer units. The HTML report shows aggregate measures only. Keep both outputs in the approved analysis location and review rare counts before any wider use.
