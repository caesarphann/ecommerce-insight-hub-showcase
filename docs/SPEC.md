# SPEC: E-Commerce Insight Hub (Project 2, v3: KPIs and pages proposed after data profiling, Milestone 3)

Status: draft. Items marked **[PENDING]** need CP's answer (see DECISIONS.md "Pending").
Sessions are numbered across the portfolio (Project 1 ended at Session 7).

## Part 1: Product
**Who (DECISIONS #7):** both audiences. Executive summary serves the recruiter or hiring manager (2 to 3 minute visit); the Analyst Explorer serves the analyst doing ad-hoc deep dives. CP is the only maintainer.
**Business angle (#8):** balanced: revenue and growth plus delivery and customer experience (late orders, delivery days, review scores). The final KPI list is chosen after data profiling (#9).
**Problem:** show that CP can turn a messy public dataset into a fast, explorable, honest dashboard. Project 1 shows a monthly refresh pipeline; this one shows interactive cross-filtering.
**Dataset:** Olist Brazilian e-commerce, about 100k orders, 2016 to 2018, CC BY-NC-SA 4.0. Source named in the README and a credit line in the footer only.

**User flows**
1. Land on **Executive summary**: 6 KPI tiles with change vs previous month, plus 3 or 4 rule-based insights.
2. Click any bar, slice or map cell on any chart: every other chart and tile re-filters. A filter bar shows the active chips; **Reset** clears all (also Esc).
3. Switch tabs. **Five pages (DECISIONS #21, #22):** Executive summary, Delivery & experience, Order funnel, Products & regions, Analyst Explorer. Filters persist across tabs and live in the URL, so a filtered view can be shared as a link. No MoM-variance page (the change chips cover it).
4. **Analyst Explorer** (replaces Drill-down): sortable table of orders or sellers under the current filters, with CSV-free "copy link" to the filtered view.
5. Empty filter result shows "No orders match these filters." on every chart, table and tile.

**MVP scope (in):** the five pages above, the filter bar, light/dark theme pill (colours consistent with the existing hub thumbnail), footer credits, about 5 rule-based insights (#21). **Desktop-first; mobile is not a goal (#11).** **Optional extra:** new vs returning customers (needs a `repeat` flag, #22).
**Out (#10):** geographic map (geography stays customer state as a bar or tile grid), live or scheduled refresh (static project), runtime LLM, user accounts, analytics. **Assumed out, unconfirmed:** payments analysis. **Assumed in only if small, unconfirmed:** rule-based insight text.

## Part 2: Technical
**Stack:** reuse Project 1: Astro + TypeScript + ECharts, Cloudflare Worker static assets, served under the hub by service binding. Worker name `ecommerce-insight-hub`, `workers_dev: false`, `preview_urls: false`, `"previews": {}`. Filtering: **crossfilter2** [PENDING approval]. Pipeline: Python 3.13 (`.python-version`), pandas, pandera, PyYAML, pytest, ruff, plus **kaggle** [PENDING] or `--zip` manual download. No R2 or boto3 here: raw data is deleted after the build.

**Architecture / data flow**
`etl build` (CP's PC, once) -> download zip (token in env var, never in git) -> read 6 CSVs (orders, items, products, customers, sellers, reviews, category translation; geolocation and payments ignored) -> join at order-item grain -> validate (pandera) -> write `src/data/orders.json` + `meta.json` + `insights.json` -> **delete raw files** -> `npm run build` -> deploy.
Browser: load `orders.json` once -> crossfilter2 dimensions per field -> each chart reads its group on every filter change.

**Data model (one row per order item, columnar, dictionary-encoded)**
| Column | Meaning |
| --- | --- |
| `day` | purchase date, integer days since 2016-01-01 (month derived) |
| `cat`, `state`, `seller`, `status` | integer codes into lookup lists in `meta.json` (seller: top 15 + "Other") |
| `price`, `freight` | integer cents, item level (revenue = price; no payments join, so no fan-out) |
| `first` | 1 on the order's first item, else 0 |
| `deliv`, `late`, `review`, `stage` | order-level: delivery days, late flag, review score 1 to 5, furthest funnel stage reached; **set only on `first` rows**, else null |

Rules that follow: Revenue sums `price` over all rows. Orders = count of `first` rows. Order-level measures use `first` rows only, so a filtered view never double-counts an order. Cost: filtering by category or seller attributes an order to its first item; documented on the page. **Avg order value** is exact unfiltered and approximate under category or seller filters (verify the size of the gap on real data).
Funnel (`config/funnel.yml`, #23): Ordered, Approved, Shipped, Delivered. An order is the opportunity and Delivered is "closed won", judged by `order_status` (96,478 orders); canceled and unavailable are "lost" (467); the rest are still open (1,721). Approved and Shipped use the timestamps (#24). On-time and 4-5 star rates of the won orders sit in a separate quality strip, not in the funnel. Every funnel chart cross-filters like the rest.
MoM window: **Feb 2017 to Aug 2018** (measured, #19; Jan 2017 has 789 orders, about 18% of the median month, so it counts as partial). Partial months stay in the trend charts with a "partial" mark.
Insights: rules in `config/insights.yml`, run in the pipeline for every month pair (reuse Project 1 `etl/insights.py` pattern), tests per rule. They describe the unfiltered data. [OPEN: should they react to filters? Default no.]

**Success criteria (#11):** first view under 3 s; click-to-redraw under 100 ms; totals reconcile with source and metric definitions shown on the page; light and dark themes consistent with the hub thumbnail; live on the hub with a working card and real screenshot thumbnail.
**Budgets:** `orders.json` under 3 MB gzipped (estimate about 1 to 1.5 MB, **measure**); click-to-redraw under 100 ms on a mid laptop; no change to Project 1.

## Milestones (one per session; done = all checks true). Reordered 2026-12-15: ETL and data profiling before page design.
| # | Milestone | Done when |
| --- | --- | --- |
| 1 | Foundation: repo, Astro shell, theme pill, Worker config, CI (`pytest`, `ruff`, `npm run verify`) | CP created repo and Worker; empty shell builds; privacy files present; CI green |
| 2 | ETL: `python -m etl build` (`--zip` and optional `--kaggle`) | tests pass on a synthetic fixture; CP ran it once on the real data; output size, row count and sparse months reported; raw files deleted |
| 3 | **Data profiling and page design:** profile real data, propose KPIs and extra pages | CP approves the KPI list and page list; SPEC and `config/metrics.yml` updated |
| 4 | Dashboard core: crossfilter store, filter bar, reset, URL state, Executive summary | clicking filters every chart; totals match unfiltered KPIs; empty states shown; redraw time measured |
| 5 (built, Session 15) | Analyst Explorer plus any approved extra pages (and small insight rules if kept) | pages reconcile with order count; rules tested |
| 6 | Publish: hub binding and card, real thumbnail, footer credits, README (source, licence, ShareAlike), `DATA_LICENSE.md` | live at the hub address; privacy headers present; CP signs off |

## Plan critique (risks, assumptions)
- **Data in git** breaks Project 1's rule: allowed here only for `orders.json` (decision #2, pending).
- **Licence:** NonCommercial + ShareAlike. Portfolio use is probably fine; CP to confirm. The data file carries a licence notice. I am not a lawyer.
- **Kaggle token env var name** has changed over time: check current docs before coding.
- **Hub repo not readable from these sessions:** hub rules come from Project 1 citations; hub docs get updated in a hub session.
- **Over-complication to avoid:** no map, no payments, no runtime insights, no scheduled refresh (static dataset).
- Assumptions: month edges, file size, AOV gap, 15 sellers enough. All verified on real data in Milestone 2.

## Pages and KPIs (Milestone 3, approved by CP 2026-12-15; see DECISIONS #21, #22)
Real-data facts behind them: late rate 6.8% overall but 12.4% in Nov 2017 and 14 to 19% in Feb to Mar 2018; late orders average 2.27 stars vs 4.29 on time; SP is 38% of revenue and the north and northeast are slower; top 15 sellers hold only 17.5% of revenue; cancellations 0.46%.
**KPI tiles (Executive summary):** Revenue, Orders, Avg order value, Late delivery rate, Avg delivery days, Avg review score. Each shows the change vs the previous full month (rates in percentage points).
| Page | Content |
| --- | --- |
| Executive summary | 6 tiles, monthly revenue and orders trend, top categories, revenue by state, insights |
| Delivery & experience | Late rate by month, delivery-day buckets vs review score, late vs on-time reviews, states by late rate and days |
| Order funnel | (Reworked, DECISIONS #30: trapezoid funnel with lost and still-open orders at each step on the side, plus a by-month table and trend of step shares.) Four-step funnel (Ordered to Delivered = closed won) with step-to-step conversion, lost and still-open shares, and a quality strip (on time, rated 4-5) for the won orders; conversion by month, state and category; click any bar and the whole funnel re-filters |
| Products & regions | Category ranking (74 categories), states, weekday pattern, freight share; optional new vs returning customers |
| Analyst Explorer | (Reworked, DECISIONS #30) grouped filters, a measure switch and linked breakout charts by month, category, state, seller, delivery time and weekday; sellers appear only here |
Notes: the dataset has no sales pipeline, so the funnel is the order lifecycle plus delivery and satisfaction. The funnel is close to flat overall (99.0% shipped, 97.8% delivered), so its value is in the filters: conversion by month, state, category and seller, and the lost and still-open shares. Orders from the last weeks of the window can still be open.
