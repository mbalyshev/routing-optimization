# Vetsource Pharmacy Analytics

A Superblocks app with live pharmacy operations and shipping dashboards, built on Snowflake (`snowflake-basic` integration). It replaces the Google Sheets pharmacy volume tracker and adds renewal, shipping and routing analysis.

## Pages

| Page | Route | What it shows |
|------|-------|---------------|
| **Pharmacy Volumes** | `/` | Live hourly volumes, filler volumes, pipeline status, QA metrics (precheck / manual QA / ship-pack), cycle times and weekly trend |
| **Autoship Renewals** | `/renewals` | Autoship prescription renewal requests and outcomes — KPIs, outcome breakdown, monthly trend, breakdowns and a filterable detail table |
| **Shipping Analytics** | `/nlk-shipping` | Orders shipped from Northlake (NLK) to AL, AR, IL, KY, LA, MA, MS, OK, TN, VA and WV by ship-to state, with AR + OK grouped as travel states, daily/monthly pivots and CSV export |
| **Routing Optimization** | `/routing-optimization` | Where each order *should* have shipped under ZIP3 routing priorities vs. where it *actually* shipped, across PDX, HBG, NLK and ATL — with inventory-aware validation, site matrix, state and product breakdowns |

## Shipping sites

| Code | Site | Time zone | ePost ID |
|------|------|-----------|----------|
| PDX | Portland | Pacific | tp604 |
| HBG | Harrisburg | Eastern | tp506 |
| NLK | Northlake | Central | tp507 |
| ATL | Atlanta (live from 2026-09-29) | Eastern | tp508 |

All reporting days are **Pacific time**.

## Data sources

- `vetsource_fivetran.epostrx_dbo.*` — ePost orders, order lines, bill/ship addresses, ZIP/state lookup, products, e-script attributes, system users, fax queue
- `vetsource_fivetran.replicated_cloud_vs.*` — VSO sites, ecorder/ecorderitem, autorefill, denied order items
- `analytics_production.core.inventory_picking_overstock` — daily on-hand inventory by site and product (used for routing validation)

## Routing Optimization notes

- **ZIP3 priorities** come from the routing workbook and live in `client/lib/data/zip3-routing-priority.csv` (896 ZIP3s). They're sent to the queries as a JSON parameter.
  - When `OPS.ROUTING_PRIORITY_ZIP3` exists in Snowflake, replace the JSON parameter with a join on that table.
- **Inventory checks** start 2026-05-20 (2026-07-28 for ATL). Orders before those dates are classified as *Unknown* rather than true misses.
- The summary query takes ~60s and the validation query ~75s for a full year-to-date range.

## Project structure

```
client/
  pages/                 Page1 (Pharmacy Volumes), Renewals, NlkShipping, RoutingOptimization
  components/            pharmacy/, renewals/, nlk-shipping/, routing/, ui/ (design system)
  components/AppNav.tsx  Top navigation
  lib/                   Shared utilities and the ZIP3 priority data
  router.tsx             Routes
server/
  apis/
    pharmacy-volumes/      GetPharmacyVolumes, GetFillerVolumes, GetPipelineStatus,
                           GetCycleTimes, GetWeeklyTrend, GetQAMetrics
    autoship-renewals/     GetRenewalSummary, GetRenewalDetails
    nlk-shipping/          GetNlkStateShipments
    routing-optimization/  GetRoutingSummary, GetRoutingValidation
    index.ts               API registry
```

## Development

This app is built and run in Superblocks. Edits made in the Superblocks editor are committed to the `superblocks/live` branch; changes reach `main` through a pull request, and deployments are made from `main`.

Owner: Mark Balyshev (mbalyshev@vetsource.com)
