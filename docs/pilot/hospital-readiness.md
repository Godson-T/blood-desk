# The Blood Desk
## Hospital evaluation brief · 20 December 2026

**Recommendation** — Invite a transfusion service to a retrospective evaluation. Keep routine work in the hospital's existing systems. The Blood Desk is a prototype for supply coordination. It cannot clear a product for use, select compatible substitutes, issue clinical orders or book a real courier.

| Review question | Assessment |
| --- | --- |
| Is the problem worth working on? | **8/10**. Coordinators need to know which shortages remain after transfers that can actually arrive in time. |
| Is it ready for a supervised demonstration? | **7/10**. The team can demonstrate a complete handoff, check a coded extract offline and measure errors. A hospital has yet to verify the workflow. |
| Is it ready for operational deployment? | **3/10**. No live integration, validated site forecasts, validated storage or transport constraints, independent security assessment, availability guarantees or clinical sign-off. |

These are design judgments based on the prototype and tests. They are not ratings from hospital staff.

### Published mode and optional demonstration

The local application opens with role-based sign-in. [Historical records](hospital-records.md) supply a monthly forecast replay, a dated inventory and a check of missing transfer information. The daily allocator can run offline on eligible coded exports. No matched hospital export was available for this evaluation. The Hospital data page uses reviewed annual reports. [The next AIIMS report](https://aiimsbhubaneswar.nic.in/wp-content/uploads/2026/01/Annual-Report-24-25-Englishnew-1.pdf#page=256) repeats the prior totals for components prepared, requisitions and units issued. It reports different donor screening, collection and crossmatching counts. Retain separate reporting periods and confirm repeated totals with the hospital before drawing conclusions.

### What a coordinator can demonstrate in demo mode

1. **Hospital** — Choose a receiving blood bank, product, group, units, priority and local deadline. Track the unfilled balance, holds and late requests. Cancel an outstanding balance with a coded reason.
2. **Blood bank** — Reserve a quantity, release it or fulfill all or part from matching stock. A competing request cannot spend held units. Rejection and unmet balances remain distinct from cancellations.
3. **Sending bank** — Review a proposed departure and its batch expiries. Reserving a proposal checks it again and holds stock and courier space. A proposal alone changes nothing.
4. **Receiving bank** — Approve before the sender records dispatch. On delivery record accepted units by source batch. The destination receives only accepted quantities. Record short, expired, damaged or temperature-affected deliveries for reconciliation. A delay before dispatch releases held stock for replanning. A delay after dispatch keeps the consignment in transit.
5. **Network administrator** — Review residual shortages, open hospital demand, site forecasts and the change log. Compare predictions with a 14-day average. Investigate missing reports before trusting totals.

### Which data are real?

[Government Medical College Surat](https://gmcsurat.in/doku.php?id=ihbt%3Astart) reports 16,536, 18,013 and 16,327 units issued in 2023, 2024 and 2025 respectively. The six [component counts](../../backend/bloodbank/data/gmc-surat-issues.csv) add to each published total. The example uses only their pooled proportions to choose a synthetic product mix. It does not reconstruct Surat’s daily history.

[AIIMS Bhubaneswar annual report, page 256](https://aiimsbhubaneswar.nic.in/wp-content/uploads/2025/06/Annual-Report-23-24-1.pdf#page=256) lists 40,463 components prepared, 31,462 requisitions and 30,872 component units issued for 1 April 2023 through 31 March 2024. Requisitions and units have different denominators. Their difference cannot measure shortage. Neither institution is represented as a deployment partner.

All daily records, accounts, stock, batch lifetimes, bookings and routes in demo mode are examples. The seed uses donor marginals as a group proxy, simulated site loads, weekday adjustments and random variation. Recorded issues cannot tell us what would have been requested if supply were unlimited.

### What the experiment showed

The [fixed replay](../research/desk-scenarios.json) uses four simulated blood banks, six components, eight groups and 180 days, giving 34,560 daily observations including confirmed zeros. At 18:00 on 30 November 2026, the model estimated a 675-unit gap. The timetable permitted proposals for 155 units on 19 departures, leaving 520 uncovered. An unrestricted one-day model assigned 162. With one space per departure the plan covered 68. With no transport it covered zero. These are proposed movements. They cannot establish actual deliveries or avoided wastage.

| Forecast method | Mean absolute error per site, group, component and day | Weighted absolute percentage error |
| --- | ---: | ---: |
| Application | 0.4062 units | 51.91% |
| Previous 14-day mean | **0.4030 units** | **51.49%** |
| Four matching weekdays | 0.4249 units | 54.29% |

Four 14-day windows provided 10,752 predictions. Many observations are zero. The simple mean performed best overall. Keep it as a mandatory comparator in a pilot. The sparse-series rule was refined on this simulation, so the results are exploratory. Evaluate on untouched site data by product and rare group before choosing a forecasting policy.

See [planning methods](../research/REDISTRIBUTION.md) for the algorithm, research references, deadline assumptions and how to reproduce the results.

### Proposed hospital pilot

Start with a single component on an existing lane between two blood centres serving one hospital. Obtain a sponsor, information governance approval, a data dictionary and a retrospective export. [The data request](hospital-pilot.md) defines permitted fields. Run the [offline checks](pilot-check.md) on hospital-controlled infrastructure. The checker reports unexplained totals, late fulfillment, unmet units, wastage and optional discard costs. No app login or network connection is required. Never attach a real export to the demonstration.

Compare usual practice with proposed transfers at the same decision time using only information then available. Measure on-time units, units unfilled at closure, discards, sending-site shortages and review time. Track missing reports separately. Do not claim cost savings from proposed transfers. Resolve stock discrepancies and stop on duplicate allocation or cross-site exposure. Agree on acceptance thresholds with clinical leadership before a supervised shadow trial.

Before any production use, verify component-specific handling, crossmatch and release checks, reserves and emergency escalation, receiving capacity, time-zone conventions and transport eligibility with both sites. Establish hospital-managed authentication, an approved HIS or LIS interface, data retention, protected audit storage, transactional concurrency at expected volume, backup restoration, downtime procedures, monitoring and independent security and clinical review. The current SQLite demo, shared logins and editable local audit table are insufficient for those responsibilities.
