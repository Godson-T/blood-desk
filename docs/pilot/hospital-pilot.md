# The Blood Desk | First partner data request

## Discussion with the transfusion service and hospital IT

Could we evaluate whether your coordinators can identify feasible transfers faster, using a retrospective extract for one component and one existing route? Your team would review every suggestion. The evaluation would run separately from your operational system and would not change orders, allocate inventory, contact donors or book couriers.

Start with a **data dictionary and a few invented example rows** to agree on meanings. Before any real export, obtain hospital approval, agree on permitted uses, retention, deletion, staff access and a hospital-controlled analysis location. Keep file contents out of source control, shared chat and the current demo. If rare groups or small counts may allow identification, let the hospital decide whether to restrict, aggregate or suppress them. Leave suppressed values unknown.

## Proposed scope

A hospital and two nearby blood centres already sharing transport. Select one component after checking actual issue mix. Request 12 consecutive months if available. Extend to 24 months for seasonal comparisons. Dates must reflect the local reporting day and timestamps should include the time-zone offset. Keep both the event time and the first time the record became available to the planner.

Use **coded sites** and hospital-defined component and unit codes. Do not include names, personal phone numbers, medical record numbers, donation IDs, staff identities, patient or donor IDs, diagnoses, notes or addresses. Request only operational information that the partner approves. The templates describe a proposed exchange, not a working connection to any hospital.

## File definitions

- **sites.csv** lists coded sending and receiving facilities and the schedule for reports. Obtain the partner’s official component and unit dictionary before comparing sites.
- **balances.csv** records one row per site, day, component, unit and blood group. All movement fields are nonnegative counts. Opening and closing quantities represent physical holdings, including reserved and held stock. Receipts exclude transfers and returns, issues exclude transfers, and other discards exclude expiry. A return here means stock physically received back, independent of its subsequent disposition. Investigate corrections separately.
- **snapshots.csv** records holdings by site, timestamp, component, unit, group, expiry and status. Partition quantities into mutually exclusive categories such as available, reserved, held and excluded. Let the blood centre map its own statuses. Only the authoritative system may designate stock as available. Never assume the physical balance can all be transferred.
- **orders.csv** records aggregated quantities by site, component, unit, group, priority and deadline window. Retain what was known at each snapshot and when the order cohort was first recorded. Quantities refer to units, not request counts. Requested units equal cancelled + fulfilled + outstanding + closed unfilled. Partial fills split units across these categories. Count late fulfillment separately as a subset of fulfillment. Repeated snapshots are states, not new requests.
- **runs.csv** lists one row per scheduled trip. Use a project-specific trip code, never a patient or staff identifier. Record shared capacity in the locally agreed transport unit, pre-booked capacity, schedule, actual timestamps, cancellation and delay. Define conversion rules for product loads with the partner before modeling capacity.
- **transfers.csv** records quantities by trip, product and group. Link to the trip once. Never sum repeated trip capacity across product lines. Separate approval, dispatch, receipt, rejection and unresolved discrepancies. Use coded reasons, never free text. For a declined proposal with no trip, leave the trip code empty and retain the proposal code.

## Acceptance checks

1. Mark each expected report complete, partial, missing or suppressed. Use explicit zeros only when confirmed. Exclude incomplete site and product windows from actionable recommendations.
2. Reconcile closing stock against opening + receipts + returns + incoming transfers − issues − outgoing transfers − expiry − other discards. Reconcile the next opening balance and the corresponding snapshot totals. Document the reason for each difference before use.
3. Compare committed orders against the forecast for the same window. Avoid subtracting committed stock twice. Capture partner-approved reserves, destination acceptance and lane restrictions separately.
4. At each historical decision time, allow only records available by then. Compare actual deadline fulfillment, expiry, unmet units and review time with current practice. Record what cannot be reconstructed. Simulated alternatives cannot establish actual savings.
5. Run suggestions in parallel for six to eight weeks only after data quality, access and model checks pass. Pause for a cross-site disclosure, duplicate allocation or unexplained stock difference. Review findings with a named clinical sponsor and IT lead before expansion.

## Published evidence and boundaries

[Government Medical College Surat](https://gmcsurat.in/doku.php?id=ihbt%3Astart) publishes annual issue counts by component. The [reference CSV](../../backend/bloodbank/data/gmc-surat-issues.csv) reconciles the 2023–2025 component counts with the separate annual totals. [AIIMS Bhubaneswar](https://aiimsbhubaneswar.nic.in/wp-content/uploads/2025/06/Annual-Report-23-24-1.pdf#page=256) reports requisitions and units issued separately. These figures provide context only. No partnership or data-sharing agreement is implied.

[WHO guidance on good practices for blood establishments](https://www.who.int/publications/m/item/trs-1060---annex-4--good-practices-for-blood-establishments) provides a quality-system reference. The pilot needs its own local review. This checklist is a proposal, not a certification.
