# Redistribution research and implementation

The planner draws on Maryam Dehghani, Babak Abbasi, and Fabricio Oliveira’s
*Proactive transshipment in the blood supply chain: A stochastic programming
approach* (Omega, 2021). The paper considers moving stock before a shortage
occurs and tracks shelf life for each shipment. [Published paper](https://doi.org/10.1016/j.omega.2019.102112)

## Paper assumption addressed

The paper treats lateral shipments as arriving immediately because measured
transport times in its setting were short relative to a day. This application
includes a transit delay. It defaults to one calendar day and can be set with
`BLOODBANK_TRANSFER_LEAD_DAYS`. A batch can cover a forecast shortage only if it
arrives by the demand date and expires after that date. The dashboard shows
the estimated arrival and units by expiry date. [Accepted manuscript, §4.1](https://aaltodoc.aalto.fi/server/api/core/bitstreams/26ffc542-0b36-439b-94be-87a1ab54794b/content)

The paper also identifies larger-network solution efficiency as future work.
This application solves a sparse flow problem separately for each exact
blood-group and component pair. The API reads daily usage totals in one grouped
query and reuses forecasts while that series’ history is unchanged.
[Accepted manuscript, conclusion](https://aaltodoc.aalto.fi/server/api/core/bitstreams/26ffc542-0b36-439b-94be-87a1ab54794b/content)

## How the plan works

1. Forecast demand for the next 14 days. Forecasts use up to 90 days of usage
   and require observations on at least ten distinct dates, including one in
   the last 14 days. A moving average handles short, constant, or non-converging
   series.
2. Simulate local use in earliest-expiry-first order. Stock counts as surplus
   only after it has been reserved for the source’s forecast demand.
3. Match surplus batches to dated deficits of the same blood group and
   component. The solver first maximizes units of projected demand covered
   and then favors earlier expiry and earlier demand. Each batch and each
   dated deficit has its own quantity cap shared across all routes.

## Limits of this build

- The application uses point forecasts and one network-wide lead time. It
  assumes stock is unusable on its recorded expiry date and plans from
  tomorrow using the backend’s calendar date.
- The model covers forecast demand from historical usage. It does not model
  same-day demand, pending hospital orders, central replenishment, emergency
  orders, or stochastic demand scenarios from the paper. Historical issues
  can understate demand when past shortages prevented fulfillment.
- Recommendations require staff to confirm route availability, receiving
  capacity, cold-chain arrangements, and clinical suitability. The app
  matches exact group and component and leaves substitute selection to
  qualified staff. Recommendations are advisory and do not reserve stock,
  authorize transfers, or dispatch shipments.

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
expiry and demand. Demand is dated by day, so arrival on the demand date is
eligible. Plans are advisory and capacity is not booked. The lead-time-only
model remains available as a comparison in tests. Destination storage occupancy
and physical dispatch are outside this model.

## Verification

Run the backend regression suite from the `backend` directory with
`python -m unittest discover -s tests -v`. The tests cover shared batch and
shortage caps, local-first use, transit and expiry boundaries, component
matching, and duplicate or missing usage dates.

The production React build passed with CI checks enabled. Authenticated API
smoke tests exercised all four roles and confirmed that concurrent hospital
requests cannot spend the same units. A retry of a fulfilled request left
stock and usage unchanged.

In one local run against fresh synthetic data, the four-bank dashboard
generated 448 daily forecasts and proposed 111 units across 14 routes.
The initial dashboard calculation took about 3.4 seconds and a repeat call
with the same usage history took about 0.08 seconds. This measures reuse on
the demo dataset. It provides no estimate of real-world savings.
