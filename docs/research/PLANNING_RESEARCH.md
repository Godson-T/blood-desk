# Research priorities for regional blood supply planning

## First choice: replay past days to evaluate transfer policies

The dashboard shows today's proposed relief. A coordinator also needs to know how often a policy would have protected a receiving bank while leaving sufficient stock at the source. Platelet ordering studies offer two relevant approaches. One evaluates predictions using shortage and wastage costs; another feeds forecasts to an inventory simulation. Both concern platelets. Extending the method to whole blood or to transfers between facilities needs separate validation by component. [Daily platelet ordering study](https://pubmed.ncbi.nlm.nih.gov/36062955/) · [Platelet inventory simulation study](https://pubmed.ncbi.nlm.nih.gov/35103612/)

Implement a read-only **Policy replay** view. Compare local-only allocation, the current courier plan, and a scenario with one courier lane closed. Use the same starting batches, actual demand and departures for all three. For each forecast origin, fit only on earlier dates, advance the simulation by one day, and repeat. Report absolute units short, units expired, courier units used, and shortages at sending facilities. Show changes by facility and component because a regional total can hide a local loss. [Rolling-origin evaluation](https://otexts.com/fpp3/tscv.html)

First record daily batch snapshots, versioned courier schedules, fulfilled and unfilled demand, and transfer outcomes. Usage alone omits requests that could not be served. Historical replay using today's remaining stock would also leak future consumption into the starting state. Until these inputs exist, label runs as synthetic scenarios and avoid claims of real savings.

## Second choice: weekday-aware platelet forecasts

A Stanford study found associations with day of week, abnormal blood counts and hospital census. The date is already present here, so a same-weekday historical baseline is a feasible comparator. Patient-level predictors would require new data. Compare against the current moving-average and ARIMA forecasts using rolling origins; stratify by facility and report the number of test days. Only promote the model if its inventory results also improve. [Stanford platelet forecasting study](https://pubmed.ncbi.nlm.nih.gov/29073058/)

## Interface decisions shipped

The opening summary pairs uncovered units with the proposed share and a direct transfer-plan action. The numerator and denominator use units over the same horizon. Expand a facility to filter incoming proposals and shortages while retaining the network totals. This applies Impeccable's guidance for operational surfaces: prioritize the decision, use consistent controls and reserve visual emphasis for meaningful differences. [Impeccable](https://github.com/pbakaus/impeccable)

The forecast now uses a shared vertical scale, labelled ticks, explicit units, and an exact-value readout. Keyboard users can select a date or inspect the table. The line connects daily point estimates. The calendar and table expose the same values. A future uncertainty band for network totals needs validation of the joint forecast errors across facilities. Summing individual model limits does not establish a calibrated network interval. [UK Analysis Function chart guidance](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/)
