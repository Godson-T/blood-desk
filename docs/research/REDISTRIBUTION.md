# Redistribution research and implementation

The planner draws on Maryam Dehghani, Babak Abbasi, and Fabricio Oliveira’s
*Proactive transshipment in the blood supply chain: A stochastic programming
approach* (Omega, 2021). The paper considers moving stock before a shortage
occurs and tracks shelf life for each shipment. [Published paper](https://doi.org/10.1016/j.omega.2019.102112)

## Paper assumption addressed

The paper treats lateral shipments as arriving immediately because measured
transport times in its setting were short relative to a day. This application
checks scheduled departures and arrivals. A run must leave in the future,
reach the destination by the need date and carry a batch that expires strictly
after that date. All dates share one local time zone.
[Accepted manuscript, §4.1](https://aaltodoc.aalto.fi/server/api/core/bitstreams/26ffc542-0b36-439b-94be-87a1ab54794b/content)

The planner solves all eligible products together because they compete for
space on the same run. It groups historical usage in one query and caches
forecasts by series history.

## How the plan works

1. Use 14 to 90 consecutive, complete reporting days through yesterday. A late, incomplete, stale or mixed series cannot authorize a proposed transfer. Predict tomorrow through day 14, skipping the ARIMA step for today. Use ARIMA(2,1,2) with the Hannan–Rissanen estimator, a 14-day moving average for short, constant or failed fits, and the observed daily rate for series with at least 30 days and fewer than 14 active days. That threshold is a simulation heuristic. No joint regional uncertainty interval has been validated.
2. Exclude reserved units, future batches and expired lots. Simulate local use in earliest-expiry-first order. Round cumulative demand upward before differencing into daily unit requirements. This can assign a full unit even to a small positive forecast. Explicit open orders replace the corresponding predicted demand for that day. Deduct their held units once. Protect stock from export when a known request extends beyond the horizon. Subtract timely active inbound commitments once from remaining gaps.
3. Match surplus batches to dated deficits of the same blood group and
   component. Create a nonnegative integer variable for each eligible batch,
   dated deficit and departure. Cap total allocations by batch, deficit
   and departure. A ten-unit departure can carry eight units of one product
   and two of another, even if the receiving bank needs eight of each.
4. Use [SciPy MILP with HiGHS](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.milp.html)
   to maximize the number of units covered. Fix that volume and minimize
   the sum of units multiplied by (days to expiry + days to need + days to
   arrival / 15). All offsets start on the planning date.

## Limits of this build

- The planner includes same-day orders with a deadline, but the daily usage forecast begins tomorrow. Forecast-only demand has an end-of-day deadline. Expiry dates have no time of day, so stock must still be usable after the day of need. The application assumes one facility time zone.
- The optimization maximizes covered units. Urgency affects the queue, without guaranteeing an urgent order priority in the solver. Staff must check local reserves, receiving capacity, release eligibility and cold-chain arrangements. No substitution, central replenishment or external dispatch integration is modeled.
- Unfilled requests can be missing from historical usage. Quantities reflect forecast coverage, not clinical benefit.

## Scheduled courier capacity

Liu et al. model supplier deliveries with a single capacity-limited vehicle.
The dashboard extends this idea to direct, recurring interbank courier runs.
[Original paper](https://doi.org/10.1007/s40747-020-00264-y)

Edit `backend/bloodbank/planning/courier_schedule.json` or set
`BLOODBANK_COURIER_SCHEDULE` to another JSON file. The included schedule is
synthetic. Each entry describes one daily departure in local facility time;
all facilities share one time zone. Remove a lane to suspend it, or use an
empty list to close all lanes. Changes apply on the next dashboard request.

The planner uses integer allocations with shared batch, daily deficit and
run capacity limits. It maximizes units covered first, then favors earlier
expiry and demand. A proposed run must arrive by the actual time of a known request. The sender can reserve a proposal after server-side recalculation. Holds consume shared capacity. Receiving approval, dispatch and batch-level receipt are separate staff actions. Internal reservations do not contact a courier.

## Verification and replay

From the project root, install `backend/requirements-test.txt` and run the backend regression suite from `backend` with `python -m unittest discover -s tests -v`. The suite includes competing hospital reservations, role isolation, deadline and expiry boundaries, component matching, missing usage reports, courier disruptions and reconciliation.

From the backend directory, run `python -m tools.report_scenarios` and `python -m tools.review_forecast_dates`. Each creates an isolated synthetic database. Compare [capacity and forecast results](desk-scenarios.json) and [date alignment results](desk-date-check.json). See the [hospital evaluation brief](../pilot/hospital-readiness.md) for interpretation. The optional reports-only deployment never runs these simulations.
