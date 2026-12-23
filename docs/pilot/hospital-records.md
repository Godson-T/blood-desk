# Hospital records and planning

The sign-in page and roles stay the same. Local startup selects `records`. The historical workspace never seeds a simulation and stores only evaluation accounts, facility names and session audits in a temporary database. Audits disappear at shutdown. Do not host demo credentials or private files online. A failed record validation stops startup.

## What each workflow reads

* Forecasts use [SMIMER's municipal tables](https://www.suratmunicipal.gov.in/smimer/Hospital/SHMiscellaneousStatistics), calendar years 2022–24, **No. of Blood Units Issued**. Each of five products gets 12 predictions for 2024 using the mean of the corresponding months in 2022 and 2023. The first day represents the month. Select all groups. The 2024 issue counts are evaluation targets only. Publication dates and revisions are unavailable, so this is retrospective. Keep the reported April 2022 value of 1,832 red cells. Omit CPP rather than mapping it to a different product.
* Inventory uses the [NMMC General Hospital bulletin](https://uatapp.nmmconline.in/backend/common/api/file/preview?filePath=%2Fvar%2Fnmmc%2Fdocs%2FcontentManagement%2F_01-07-2025-13-14-14_Blood+Stock+30-06-2025.pdf) for noon IST on 30 June 2025. Use A columns for WB, PRBC, FFP and RDP. Preserve numeric zeros. Omit incomplete cryo and SDP rows and the nonstandard Bombay group from the eight-group matrix. R columns, expiry dates, capacity and acquisition dates remain unknown.
* Redistribution checks whether usable dated batches, compatible daily demand and runs can be linked. They cannot. The public review compares the separate SMIMER Other Hospital series with its monthly projection and reports the share of failed shipments attributed to delays in a [Canadian study](https://pubmed.ncbi.nlm.nih.gov/38752381/). Neither is a lane, a dispatch, a local failure probability or an extra component to add to totals. No proposal is emitted.
* These are distinct institutions and reporting periods. The administrator can see all records. Missing order, donation, transfer or alert rows mean no such evidence was supplied. No inference about service performance is possible.

[Source values](../../backend/bloodbank/data/hospital-operations.json) are transcriptions. Review upstream corrections manually before refreshing dates, totals, attribution and tests together. Automated checks detect shape and total errors, not every transcription error.

## Daily planning with authorized, coded exports

For a separate retrospective run, prepare [the six CSV files](pilot-check.md) outside version control. Run the checker first. From `backend`, run the following with your approved folder and offset-aware common closing timestamp.

```sh
python -m tools.replay_hospital ../pilot-input --as-of 2025-01-15T23:00:00+05:30
```

The timestamp above illustrates the input format. The tool prints coded results to standard output. Keep outputs local. No records go into the account database or browser. No bookings are sent.

* Export only stock-holding sites of type `bank` or `bloodbank` sharing one reporting zone and cutoff. Supply complete reconciled snapshots for at least 15 consecutive days including the closing day. Availability timestamps must reflect actual release. Future reports are excluded. Use one row per site, product, unit, group and reporting day in balances.
* Map RBC, FFP, RDP, CRYO, WB and SDP to the six app products in order. Use `bag` only where every unit and courier slot is comparable and clinically approved for transport. Do not convert doses or containers implicitly.
* The daily forecast uses the preceding 14–90 days through yesterday, matching the app. Today's closing snapshot supplies available holdings. Exclude held, excluded and reserved quantities. Use the local expiry date as an exclusive bound. The solver uses actual scheduled trip times and shared capacity less prebooked bags. No supplied trips yields no recommendations.
* Export all outstanding obligations. The replay blocks outstanding orders, in-transit runs and open scheduled proposals because the six-file format cannot assign every commitment to an expiry partition. Never delete obligations to make a run pass. Obtain a linked reservation and receipt ledger before attempting those cases.
* Results describe the supplied export only. Local clocks, validated packaging, eligibility, transport approvals, compatibility and site minimum stock policies require separate review. The program cannot determine whether an export omitted an entire product or a future commitment.
