# DECISIONS.md: append-only log (Project 2: ecommerce-insight-hub)
Rules: same as Project 1 and the hub. Each entry is **date · decision · why · rule**. Never rewrite; overturn with `OVERTURNS #n`. Hub decisions cited as "hub #n"; Project 1 as "P1 #n".

## 2026-12-12 13:20 PT · Session 9: Kickoff and spec

### #1 Inherits Project 1's stack and hosting pattern
- 2026-12-12 · Astro + TypeScript + ECharts, Python + pandas + pandera, Workers static assets, hub service binding, theme pill header, `previews: {}` (P1 #1, #20, #21, #26, #27).
- Why: proven and already approved. Rule: copy the pattern; don't re-open the stack. Worker name must stay `ecommerce-insight-hub`.

### #2 Row-level data file is allowed for this repo only [PENDING CP]
- 2026-12-12 · Proposed: commit one compact `src/data/orders.json` (about 100k order-item rows, dictionary-encoded, under 3 MB gzipped, size to be measured). Amends P1's "no data in git" for this repo.
- Why: the browser must filter rows, so aggregates cannot do click-to-cross-filter. Raw CSVs never enter git.
- Rule: no raw files, no geolocation, no personal ids (customer and seller ids are replaced by codes).

### #3 Grain and metric definitions
- 2026-12-12 · One row per order item; Revenue = item price (no payments join); freight separate; order-level measures (delivery days, late, review, funnel stage) only on the order's first item; Orders = count of first rows.
- Why: avoids fan-out and order double-counting (P1 #10). Rule: definitions live in `config/metrics.yml` and are shown on the page.

### #4 Data acquisition: one-off script, raw deleted
- 2026-12-12 · `python -m etl build` runs on CP's PC once; token from an environment variable only; raw files are deleted after the build. Geography = customer state; geolocation file dropped.
- Why: dataset is static, so no R2 workspace or scheduled refresh (differs from P1 #2). Rule: never commit or print the token.

### #5 Naming and credits
- 2026-12-12 · "Kaggle" appears only in the README. Footer credits Olist and CC BY-NC-SA 4.0. Data file carries a licence notice (ShareAlike).
- Why: hub rule on names, URLs and titles; licence terms. Rule: CP confirms the licence suits the site before publishing.

### #6 Month window for MoM
- 2026-12-12 · MoM and change chips use full months only (expected Jan 2017 to Aug 2018, to verify); edge months stay in Trends marked partial.
- Why: partial months fake big swings. Rule: window computed from data and stored in `meta.json`.

### Pending
- #2 row-level file in git · approve `crossfilter2` · approve `kaggle` (or manual `--zip` only) · licence check · repo and Worker creation by CP.

## 2026-12-15 11:06 PT · Session 10: Kickoff interview (alpha1a) completed

### #7 Audience: both
- 2026-12-15 · Executive summary for the recruiter or hiring manager; Analyst Explorer for ad-hoc deep dives.
- Why: CP answered "both". Rule: landing page must work in 2 to 3 minutes; Explorer carries depth.

### #8 Business angle: balanced revenue plus delivery and experience
- 2026-12-15 · KPIs mix revenue and growth with late delivery, delivery days and review score. Final KPI list set after data profiling (#9).
- Why: CP chose a balanced mix.

### #9 Pages: two fixed, rest decided after seeing the data
- 2026-12-15 · Fixed: Executive summary, Analyst Explorer (replaces "Drill-down"). Other pages (Trends, Funnel, MoM variance, KPIs) undecided; CP leans toward about 4 pages in total. Milestones reordered: ETL, then a data-profiling and page-design milestone, then the build.
- Why: avoid designing charts the data cannot support. Rule: no page beyond the two fixed ones is built without CP's approval of the profiled KPI list. Partly OVERTURNS the six-tab list in SPEC draft v1.

### #10 Scope cuts
- 2026-12-15 · OUT: geographic map; live or scheduled refresh (project is static). Assumed OUT, unconfirmed: payments analysis. Assumed IN only if small, unconfirmed: rule-based insight text.
- Why: CP cut map and refresh explicitly; the other two were not answered. Rule: ask CP again before building either.

### #11 Success criteria
- 2026-12-15 · (A) first view under 3 s and click-to-redraw under 100 ms; (B) numbers reconcile with source and definitions shown on the page; (C) desktop-first, no mobile goal, light and dark themes consistent with the hub's existing thumbnail; (D) live on the hub with working card and real screenshot thumbnail.
- Why: CP picked A, B, D and a desktop-only version of C. Rule: OVERTURNS the draft spec's "mobile-readable layout".

### Pending (as of 2026-12-15)
- CP approval of SPEC draft v2 · #2 row-level file in git · approve `crossfilter2` · approve `kaggle` (or manual `--zip` only) · licence check · repo and Worker creation by CP · confirm payments out and insight rules in-if-small.

## 2026-12-15 11:10 PT · Session 10 (cont.)

### #12 SPEC v2 approved; `crossfilter2` and `kaggle` approved
- 2026-12-15 · CP approved SPEC draft v2, added `crossfilter2` (site) and `kaggle` (pipeline, token from env var only; `--zip` stays as fallback).
- Why: CP's answer. Rule: no other new dependency without asking. `orders.json` location (#2) still open: CP asked for alternatives to git.

### #13 `orders.json` goes in git (resolves #2)
- 2026-12-15 11:12 PT · CP chose option A: one compact `src/data/orders.json` committed to git; no R2 at runtime. Compared with R2 fetch, git-ignored upload and aggregates-only.
- Why: fewest moving parts, versioned, ships with the Worker, static data so no repo growth. Rule: file is derived (`python -m etl build` regenerates it); `meta.json` records dataset version and build date; no raw CSVs, geolocation or personal ids in git; licence notice travels with the file. Revisit (move to R2) only if the file passes a few MB or the data starts refreshing.

## 2026-12-15 11:25 PT · Session 10 wrap-up

### #14 Repo, Worker and visibility
- 2026-12-15 · CP created `caesarphann/ecommerce-insight-hub` (created PUBLIC) and the Cloudflare Worker `ecommerce-insight-hub` via Git import. `workers.dev` production and preview URLs are off (CP confirmed). No custom domain; the hub will reach it by service binding (Milestone 6).
- Why: SPEC milestone 1 prerequisites. First build failed at "Cloning repository" because the repo is empty (probable cause, unverified). Rule: ignore until Milestone 1 pushes a `main` branch; then set build command `npm run build` (currently None) and keep `workers_dev: false`, `previews: {}` in wrangler config. Do not rename the Worker.
- Licence caution: repo is public and the data is CC BY-NC-SA 4.0. Do NOT commit `orders.json` until CP has read the dataset licence and confirmed (or switched the repo to private until launch). Overrides nothing; narrows #13 timing.

## 2026-12-15 PT · Session 11: Milestone 1 (foundation)

### #15 Foundation scope and guards
- 2026-12-15 · Built the empty shell: Astro pages (Executive summary, Analyst Explorer, 404), theme pill, privacy files, `wrangler.jsonc` (`workers_dev: false`, `preview_urls: false`, `previews: {}`, Worker `ecommerce-insight-hub`), CI (ruff, `etl check`, pytest, astro check, build, privacy grep), and an `etl check` command with config validation. Base path `/dashboards/ecommerce-insight-hub/live/` (assumed to mirror Project 1; hub binding is Milestone 6).
- Why: SPEC milestone 1. Rule: only astro, typescript, @astrojs/check, @types/node, wrangler and PyYAML, pytest, ruff are installed now; `echarts` and `crossfilter2` (approved #12) are added when first used, pandas stack in Milestone 2.
- Guard: `.gitignore` blocks `/src/data/orders.json`, `*.csv`, `*.zip`, `*.parquet`, `kaggle.json` and `.env*` (licence caution #14). Remove the `orders.json` line only after CP confirms the licence. Kaggle token is only an env var (`.env.example` names a placeholder; confirm the variable name against current Kaggle docs in Milestone 2).

## 2026-12-15 PT · Session 12: Milestone 2 (ETL)

### #16 ETL design and outputs
- 2026-12-15 · `python -m etl build (--zip <path> | --kaggle) [--out DIR] [--delete-zip]`. Reads only the configured CSV columns straight from the zip (nothing is extracted to disk); the Kaggle path downloads into a temp folder that is deleted on exit. Writes `orders.json` (columnar, with licence notice) and `meta.json` (lookups, month window, row and order counts, build date). pandera validates ranges and that order-level measures sit only on `first` rows.
- Why: SPEC milestone 2 and #3, #4, #13. Rules: all file names, columns, status list, stages, seller top-N and the partial-month ratio live in `datasets/olist.yml`; an unlisted status or category-less file fails the build. Sellers become rank codes ("Seller 1..15", "Other sellers"); customer ids, zip codes, geolocation and payments are never read.
- Definitions chosen (shown on the page later): `late` = delivered date later than the estimated date (by calendar day); `deliv` = whole days from purchase to delivery; `review` = latest review per order; `stage` = furthest funnel stage with a timestamp (created, approved, shipped, delivered); orders with no items drop out (no revenue row).
- Month window (#6): a month is partial when its orders are under 20% of the median month; the window is the longest run of full months. Fake data only so far; real window to be reported.

### #17 Kaggle token variable and `.gitignore` guard
- 2026-12-15 · The installed `kaggle` 2.x package reads `KAGGLE_API_TOKEN` (also legacy `KAGGLE_USERNAME` + `KAGGLE_KEY`); `.env.example` now says so. The `--kaggle` path is untested against the real service: only the missing-token error is tested. `kagglehub` (CP's snippet) is NOT used; only the approved `kaggle` package is.
- `orders.json` and `meta.json` stay git-ignored (licence caution #14). Added pinned deps `pandas`, `pandera`, `pyarrow`, `kaggle` (all approved in #12).
- Insight rules (`insights.json`) not built: still unconfirmed (#10).

### #18 `six` added to requirements (kaggle 2.2.5 omits it)
- 2026-12-15 · `import kaggle` fails with "No module named 'six'" on a clean install of kaggle 2.2.5 (found when CP ran `--kaggle` on Windows). Pinned `six` in `requirements.txt` as a runtime dependency of the approved `kaggle` package, not a new feature dependency. `acquire.py` also accepts a saved token file in `~/.kaggle` (outside the repo).
- Why: unblock the token route. Rule: tell CP; remove the pin if a later `kaggle` release declares it.

### #19 Milestone 2 real-data result
- 2026-12-15 · CP ran `python -m etl build --kaggle` (Windows, Python 3.13 venv): 112,650 order-item rows, 98,666 orders, `orders.json` 4.10 MB raw / 0.70 MB gzipped (under the 3 MB budget; #13 stays: file in git later, not R2). Full-month window 2017-02 to 2018-08; 2017-01 is flagged partial by the 20%-of-median rule, which differs from the spec's expected Jan 2017 start.
- Why: first real numbers. Rule: window rule and threshold stay in config; revisit in Milestone 3 with CP. The Kaggle token route works end to end with `KAGGLE_API_TOKEN` stored as a Windows user variable (outside any repo).

## 2026-12-15 PT · Session 13: Milestone 3 (data profiling and page design)

### #20 Profiling is a local command that prints aggregates only
- 2026-12-15 · Added `python -m etl profile [--src DIR]`. It reads the git-ignored `orders.json` + `meta.json` on CP's PC and prints totals, shares, means, distributions, month table, funnel, category, state and seller tables, and an AOV-under-filter check. No row-level values, ids or raw files are printed, so the output is safe to paste into chat. Nothing is added to git beyond the script and its test.
- Why: the real data cannot leave CP's PC (public repo, licence unconfirmed, #14), but KPIs and pages should be chosen from real numbers (#9). Rule: KPI list and extra pages are proposed from CP's pasted output; none is built before CP approves them. Payments analysis and insight rules still need CP's answer (#10).
- Known limit: `orders.json` has no order id, so exact order totals under a category or seller filter cannot be recomputed in the browser; the profile reports how large the approximation is.

### #21 KPIs, pages and scope after profiling (Milestone 3)
- 2026-12-15 · CP approved all five recommendations: (1) six KPIs: Revenue, Orders, Avg order value, Late delivery rate, Avg delivery days, Avg review score; (2) AOV shows "≈" with a note under a category or seller filter, exact when unfiltered (items of one order can sit in another category; measured inflation 3 to 21%); (3) payments analysis OUT; (4) about 5 small rule-based insights IN (late-rate spike, MoM revenue move, review drop alongside late deliveries, and similar), tested, deterministic; (5) month window stays Feb 2017 to Aug 2018, Jan 2017 shown as partial. Seller breakdown lives only in the Explorer (top 15 sellers hold 17.5% of revenue). Resolves the #10 questions. Interpretation note: CP replied "Yes" to the proposal and added the funnel and repeat-customer asks in the same thread.
- Why: real numbers (late rate 6.8% but 12 to 19% in Nov 2017 and Feb to Mar 2018, late orders 2.27 stars vs 4.29, SP 38% of revenue, cancellations 0.46%). Rule: metric definitions in `config/metrics.yml`; insight rules go in `config/insights.yml` in Milestone 5.

### #22 Order funnel page and optional repeat-customer analysis
- 2026-12-15 · CP asked for a funnel with cross-filtering charts showing conversion down the funnel to "close won". The dataset has no sales opportunities, so an order is the opportunity and "closed won" = delivered on time with a 4 or 5 star review. Steps (`config/funnel.yml`): Ordered, Approved, Shipped, Delivered, On time, Happy; canceled and unavailable are exits. Shows step-to-step conversion, filterable by month, state, category and seller; filters shared across pages and the URL. Total pages become five (SPEC v3), above CP's earlier lean of about four (#9), at CP's request. Partly OVERTURNS my proposal to drop the funnel (the early steps are flat at 99.0% and 97.8%; the last two steps carry the drop-off). No ETL change needed: stage, late and review already exist.
- Repeat customers: CP wants the analysis as an optional extra. Plan: add a `repeat` flag on each order's first row in the ETL (1 if the customer ordered before), computed from `customer_unique_id`, which stays inside the pipeline and is never written. Needs a re-run on CP's PC at the start of Milestone 4. CP said privacy is not a concern for this public demo (#7-style rule relaxed), but the flag keeps the file lean anyway. Unverified: my recollection that about 97% of customers order once; measure it before building the chart.
- Rule: optional extras are built only after the core pages work.

### #23 Funnel ends at Delivered (closed won); quality moves out of the funnel
- 2026-12-15 · CP questioned "On time" and "Happy" as funnel steps. Agreed: conversion should end where the sale is won. Funnel is now Ordered, Approved, Shipped, Delivered (= closed won); canceled and unavailable are "lost"; the remaining orders are "still open". On-time and rated 4-5 rates of the delivered orders are shown as a separate quality strip. Partly OVERTURNS #22 (steps and the "closed won" definition); the funnel page, cross-filtering and the five pages stay.
- Why: on-time and review score describe how well a won order went, not whether it converted; mixing them made the conversion rates mean two things. Rule: funnel steps, lost and quality lists live in `config/funnel.yml`.

### #24 Won, lost and open come from `order_status`; intermediate steps from timestamps
- 2026-12-15 · CP ran the status-vs-timestamp check on the real data. Agreement is near total: invoiced (312), processing (301), approved (2) and unavailable (6) all stop at the approval timestamp; shipped (1,106) sit at the carrier date; 96,470 of 96,478 delivered orders have a delivery date. Exceptions: 8 "delivered" orders lack a delivery date (1 at approved, 7 at shipped); 461 canceled orders hold timestamps up to delivered (386 approved, 69 shipped, 6 delivered). No order stops at "created" (every order has an approval date).
- Decision: Delivered (closed won) = `order_status` delivered (96,478); lost = canceled or unavailable (467); open = the rest (1,721); the three add up to 98,666. Approved and Shipped steps use the timestamps; Shipped also includes any delivered-status order, so the funnel never grows going down. The on-time rate and delivery days use delivery dates (the 8 undated orders drop out of them). Refines #23; no ETL change.
- Why: status gives exclusive, exhaustive outcomes and the gap is 14 orders (0.014%). Rule: `config/funnel.yml` holds the rules; show won, lost and open counts on the page so the totals reconcile.

## 2026-12-15 PT · Session 14: Milestone 4 (dashboard core)

### #25 `repeat` flag shipped; customer id read only inside the pipeline
- 2026-12-15 · `repeat` (nullable, first rows only) is 1 when the same `customer_unique_id` placed an earlier order (purchase time, then order id). `customer_unique_id` is read for this and never written; a test checks no id appears in the output. `meta.json` now also carries `config/metrics.yml` so page labels and definitions come from config.
- Why: needed for the optional returning-customer view (#22). Rule: CP must re-run `python -m etl build` once on their PC; until then the site works but `repeat` is absent from their local file (the store ignores it for now).

### #26 Client architecture for the cross-filter pages
- 2026-12-15 · One crossfilter2 instance over a row-index array; dimensions month, category, state (more arrive with later pages). Click toggles a value; chips and Reset (also Esc) clear; filters live in the URL (`?month=2017-03&cat=health_beauty&state=SP`) and are carried across pages. KPIs come from one accumulator per group (same reducer everywhere). Change chips compare the selected month (or the last full month) with the month before, under the other filters; month, category and state groups ignore their own dimension's filter, so clicked charts keep showing their alternatives. Data files are loaded through Vite `?url` globs: if `orders.json` is absent (git-ignored) the build still passes and the page says the data is not built. ECharts modular imports (about 190 KB gzipped script).
- Not in this milestone: insight rules (they need `insights.json` from the pipeline), Delivery, Funnel, Products pages and the Explorer table (Milestone 5). Redraw time is shown on the page (sync compute plus chart update; measured 10 to 20 ms per click on 93k synthetic rows, about 70 ms for the first draw).

## 2026-12-15 PT · Session 15: Milestone 5 (remaining pages, Explorer, insight rules)

### #27 Insight rules run in the pipeline, per month, from `config/insights.yml`
- 2026-12-15 · Five rules (revenue move of 10% or more, late-rate rise of 3 points or more, review drop of 0.15 with late rate up 1 point, delivery 1 day slower, top category changed). Thresholds and wording are in `config/insights.yml`; the checks are in `etl/insights.py` with one pytest per rule. `python -m etl build` writes `insights.json`: plain text per full month versus the month before, over all orders. The Executive summary shows the selected month's insights (else the last full month) and ignores the other filters (SPEC default). Page hides the panel when `insights.json` is absent. Resolves the #21 "about 5 rules" item and the SPEC open question (insights do not react to filters).
- Why: deterministic, testable, zero runtime cost (CLAUDE.md). Needs a re-run of the build on CP's PC, which is also required for the new `meta.json` fields. Rule: a new kind of check needs code; retuning or rewording does not.

### #28 Funnel config and totals travel in `meta.json`; new funnel measures in `config/metrics.yml`
- 2026-12-15 · `meta.json` now carries `funnel` (from `config/funnel.yml`) and `funnel_totals` (orders per step and outcome, tested to add up to the order count). The site reads won, lost and open status lists from it. Added five metrics (closed won, lost, still open, on time of delivered, rated 4-5 of delivered). The page shows "delivered + lost + still open = orders" so CP can reconcile it against #24 (96,478 + 467 + 1,721 = 98,666 on the full data). Stale `meta.json` still works (defaults match the config) but tile labels fall back to the key names until rebuilt.

### #29 Delivery and Weekday filters; approximation under order-level filters
- 2026-12-15 · New filter dimensions: Seller (Explorer rows only), Delivery time bucket, On time/Late, Weekday. Bucket and On time/Late exist only on an order's first item row, so while one is on, revenue and Avg order value count first items only; the page shows a note and AOV keeps "≈". Orders, rates and review scores stay exact (checked: 0 to 7 day bucket gave 5,805 orders in the browser and in a direct count of the file). Weekday is exact (row-level). Bucket edges (7, 14, 21, 28 days) are a constant in `src/lib/store.ts`.
- Funnel steps are not filters (no extra dimension); the month, state and category charts filter. Tests: Python rules and funnel totals by pytest; page numbers checked in a browser on synthetic data (40k orders), not on real data yet.

### #30 Funnel and Explorer reworked after CP's first look (partly OVERTURNS #22, #23 layout and SPEC "Analyst Explorer")
- 2026-12-15 · CP wants both tabs to answer business questions, not show a plain table. **Order funnel:** a trapezoid funnel (Ordered, Approved, Shipped, Delivered = closed won) as a share of orders placed, with the step-to-step rate, and on the right the orders that stopped at each step split into Lost (canceled or unavailable) and Still open, plus totals. Below it, the same funnel broken up by month of order (table with the share reaching each step, lost and open counts, click a row to filter) and a line chart of the three shares by month. A month cohort = orders placed in that month. **Analyst Explorer:** grouped filter dropdowns (month, category, state, seller, delivery time, on time/late, weekday), a measure switch (revenue, orders, late rate, avg review, avg delivery days, closed won) and six linked breakout charts; the sortable table is gone. Definitions of won, lost and open are unchanged (#24).
- Where an order stopped: by its timestamps (before approval, approved but not shipped, shipped but not delivered), split by status. The three stops add up to lost plus open. Stop counts are accumulated in the store (`stopLost`, `stopOpen`). Rates under 20 orders are hidden from ranked charts. No ETL change.

### #31 Funnel uses a 30-day window per order (refines #23, #24, #30)
- 2026-12-15 · CP found the all-time funnel numbers uninformative. Each order is now followed for 30 days from purchase (`window_days` in `config/funnel.yml`). Approved, Shipped and Delivered count only if they happened within 30 days (approval and carrier dates, delivery days); Lost = canceled or unavailable (no date exists, so any time); Still open at day 30 = everything else, including orders delivered after day 30 (shown as "delivered after day 30"). Steps nest: shipped requires approved, delivered requires shipped. Step rates are of the step before; lost and open are shares of orders placed. The month view is the cohort of orders placed in that month (CP's example: January 2018 orders).
- Orders placed less than 30 days before the last event in the data have no full window: left out of the funnel and counted in a note. ETL change: `appr` and `ship` (whole days from purchase, first rows only) and `data_end` (meta). CP must rebuild once; without them the page falls back to "ever reached the step" and says so. Delivered-status orders without a delivery date count as delivered in the window. Checked: January 2018 counts on synthetic data match an independent Python count exactly (2,281 placed, 2,208 approved, 1,967 shipped, 1,815 delivered, 212 lost, 254 open).
- Not yet checked on real data. The funnel page no longer shows the five KPI tiles (they mixed all-time and window definitions); the status-based measures remain in the Explorer ("Closed won").

### #32 First and last months dropped from the whole dashboard
- 2026-12-15 · CP asked to remove Sep to Dec 2016 and Sep 2018 "from the entire dashboard" because the tiny months make charts and rates look odd (for example a funnel line jumping from 0% to 100%). Done in the pipeline: `exclude_months` in `datasets/olist.yml` (2016-09 to 2016-12, 2018-09). Orders placed in those months are removed from `orders.json` after the `repeat` flag is computed, so later orders still count as returning. Every page, tile, insight and total then covers Jan 2017 to Aug 2018 only. Jan 2017 (about 19% of a normal month) stays and keeps its "(partial)" tag.
- Effect: roughly a few hundred orders out of 98,666 leave the dashboard, so its order total no longer equals the raw dataset's 98,666 (the profile command still reads whatever is in the file). Add or remove months in the YAML and rebuild. CP must rebuild once for this to show. Overrides the "months stay in the trend charts with a partial mark" part of #6 for these five months.

### #33 Funnel numbers: big share of ordered, small count (CP picked "version B", after first choosing C)
- 2026-12-15 · In the funnel graphic, Ordered shows the count; Approved, Shipped and Delivered show a large % of orders placed (running share), with the order count in small text below. Step-to-step rates remain in the by-month table and trend chart. The Lost and Still open columns on the right are kept. The by-month trend chart's y-axis starts at 80% (drops lower only if a month does). Mockup: `mockup/funnel-number-options.png` in the project files.

### #34 By-month funnel table: each rate shown against its own average (CP picked "option 2")
- 2026-12-15 · The blue shading on Approved, Shipped and Delivered said little (all 90% to 100%). Every rate column (Approved, Shipped, Delivered, Lost, Still open at day 30) now shows the share of orders placed and the gap in percentage points from the average of the months in view (order-weighted; the footer row is that average). Cell colour: green = better than usual, red = worse (higher is better for the first three, lower for Lost and Still open), scaled by the column's own spread so differences show. The trend chart shows the share of orders placed for the three steps (y-axis from 80%). Mockup: `mockup/funnel-heatmap-options.png`. Heat map options 1 and 3 not built.

### #35 CSV export command; by-month table scrolls (about 12 months, newest first)
- 2026-12-15 · CP wants the joined data in Excel without spending tokens. `python -m etl export` reads the local `orders.json` + `meta.json` and writes `exports/orders.csv` (git-ignored): one row per order item, codes turned back into names, cents into dollars, no ids, sellers as codes; `first_item_of_order` = 1 marks one row per order, so count orders by summing it. Runs on CP's PC, zero tokens. A test checks row count, order count, price total and that no real seller id appears. The same file carries nothing the dashboard data lacks, so the public-repo rule (#13, #14) is unaffected as long as it stays out of git. Rejected for now: monthly summary CSVs (can be derived in Excel with a pivot) and a download button on the site (would publish the row-level data).
- The Order funnel by-month table now lists the latest month first inside a scrolling box that shows about 12 months, with the header and the average row kept in view.

### #36 CP lifts the "no personal ids, no geolocation, no payments" limits for this project
- 2026-12-15 · CP set those rules for future sensitive projects; this dataset is public, so they do not apply here. Ids (order, product, customer, seller), geolocation, payment fields and review text may be used. Overrides CLAUDE.md "No geolocation, no personal ids", the privacy test that checks no ids are written (#25), the seller-code rule (#16) and "payments analysis OUT" (#21), for whatever CP approves next. Still true: raw data is not committed to git, the licence (CC BY-NC-SA 4.0) is unconfirmed (#14), and the public site only gets what CP approves. First use planned: a richer local CSV export (CP to pick the columns), then any new dashboard charts CP picks.

### #37 Dashboard rethink: four tabs, new data, build plan (CP approved 2026-12-15)
- Tabs (CP's word; "tab" or "view", not "page"): Executive summary (layout B + extra charts, map of revenue by state, no YoY by state), Analyst Explorer (layout C: scorecards, top filters, compare toggle MoM / YoY / YTD vs last year / comparable period), Finance, Operations. All tabs: cross-filtering, ☀/☾ theme toggle, light by default.
- Funnel: window toggle 1, 2, 3, 7, 14, 30, 60, 90 days (the funnel is computed in the browser from the day columns), a month picker (one month or all) and segment filters (payment type, category, state, seller, product size, instalments).
- Explorer extras chosen: weekday × hour heat map, repeat-customer grid by first-order month, bubbles (top 10 categories plus one "All others" bubble, size = % of total revenue; states; sellers), instalments, review by lateness.
- Finance extras: revenue bridge, revenue with 3-month rolling average, state revenue vs average, average order value by category vs prior month, payment-type share over time, price band mix. Operations extras: MoM revenue lost to cancelled and late orders, repeat chart, late-rate trend with a target line, delivery days by distance, approval-to-ship distribution, late rate by seller, cancel rate by category, review by lateness, late rate by weekday, same-state vs cross-state, wait vs product weight or size.
- Late-rate target: starts at 5%, and is a control: a fixed value CP types, or the average of the last 7, 30 or 90 days.
- New data needed (under #36): order hour, customer id (repeat), payments per order (type, instalments; aggregated per order to avoid row fan-out), product weight and size, seller-to-customer distance from zip lat/long (approximate), optional estimated delivery date. Check `orders.json` size stays fast to load.
- Milestones (one per session, CP checks each): 1 data, 2 shell + theme + compare toggle, 3 Executive summary, 4 Analyst Explorer, 5 Funnel, 6 Finance and Operations tabs. PR 6 is merged first. Mockups in project files `ecommerce-insight-hub/mockup/` (sample numbers).

## 2026-12-16 PT · Session 16: Milestone 1 of the rebuild (data)

### #38 New ETL fields for the rebuild (Milestone 1, under #36 and #37)
- 10 new columns in `orders.json`, all integers: order-level (first rows only, like #3): `hour` (0 to 23), `cust`, `pay`, `npay`, `paid` (cents), `inst`, `est`; item-level (every row): `wt` (grams), `vol` (cm3 = length x height x width), `dist` (km).
- `cust`: the customer's id is **not** published; it becomes a number in order of first purchase (same person, same code). Enough for repeat analysis and smaller than an id string. `repeat` stays.
- Payments are aggregated **per order before joining** to items, so revenue is never multiplied: `pay` = type of the largest payment (ties: first), `npay` = number of different types, `paid` = total in cents, `inst` = highest instalment count. Order payment totals include freight and vouchers, so `paid` is not Revenue; the dashboard's Revenue stays item price. Orders with no payment rows get empty values. `meta.json` lookups gain `pay` (list in `datasets/olist.yml` `payment_types`; an unlisted type fails the build).
- `dist`: straight-line (haversine) km between the seller's and the customer's zip prefix, using the mean lat/long of each prefix from the geolocation file. **Approximate** (a prefix is an area). Per item, since one order can have several sellers; order-level charts use the first row. Empty when a prefix has no coordinates. Coordinates and zips are never published.
- `est`: whole days from purchase date to the promised delivery date. `wt`/`vol`: empty when the product has no value (a few products have no size; some weights are 0).
- Config, not code: new files and columns are listed in `datasets/olist.yml`. The CSV export gains 10 readable columns.
- Size: a 100k-order synthetic build (worst case, random values) is about 14 MB raw and 2.1 MB gzipped for 156k rows (was 7.6 MB / 1.2 MB). The real data has about 113k rows, so expect roughly 10 MB raw and 1.5 MB gzipped; Cloudflare compresses it. Test `test_size_budget` guards bytes per row. CP: confirm the real number after rebuilding.
- Nothing in the site reads the new columns yet; the existing pages are unchanged. Later milestones (2 to 6, #37) use them.


### #39 Milestone 1 real-data result (2026-12-16)
- CP rebuilt on real data: 112,279 rows, 98,353 orders, `orders.json` 14.7 MB raw (was 4.90 MB), distance and payment columns spot-checked in the CSV and look right. Kept as is: served compressed (expected 2 to 3 MB). If the dashboard is slow to open, shrink later (volume to litres, distance in 5 km steps, load `cust` only where needed).

## 2026-12-16 PT · Session 17: Milestone 2 of the rebuild (shell, theme, compare)

### #40 Four-tab shell, light default, compare toggle (Milestone 2, under #37)
- Tab bar is now Executive summary, Analyst Explorer, Finance, Operations. Finance and Operations are shells: tiles, filters and toggles work, charts come in Milestone 6 (a card lists the planned ones). The old Delivery & experience, Order funnel and Products & regions views stay reachable by URL and a footer line so nothing is lost before their replacements (Finance/Operations milestone 6); they leave the footer as each is replaced.
- Theme: a ☀ / ☾ segmented toggle on every tab, **light by default**. The saved choice wins; the system colour setting is no longer used. Stored locally only (no analytics), under the key `theme-v2` so an older saved "dark" from the previous design does not override the new light default.
- Compare toggle (MoM, YoY, YTD vs LY, Comparable period) sits left of the filter bar on every tab with tiles (hidden on the funnel view, which has none). It is not a filter: it only changes the change chips, is kept in the URL as `cmp` (omitted for the default MoM) and survives tab switches. Chips show the mode ("↑ 2.1% YoY"); hovering shows the two periods; a note under the tiles names them. Default MoM (the previous behaviour).
- Definitions (**CP to confirm**): the anchor month is the selected month, else the last full month. MoM = anchor vs the month before. YoY = anchor vs the same month a year earlier. YTD vs LY = January to anchor vs the same months a year earlier. Comparable period = the selected months vs the same number of months right before them (one month selected or none: same as MoM). A period with no orders under the filters shows no chip and the note says so.
- Code: `src/lib/compare.ts` (pure month maths), `Store.compare`/`setCompare`, `tiles.ts` reads it. Finance tiles: revenue, orders, avg order value, freight share. Operations tiles: late rate, delivery days, review score, lost rate.
- Verified on a synthetic build only (real `orders.json` is not in this environment): chips, notes, URL state, tab switch, theme and funnel hiding checked in a browser; `npm run verify` passes.

### #41 Order funnel moves into the Operations tab (CP, 2026-12-15)
- CP likes the existing funnel charts and asked for them in Operations. The funnel, the by-month table and the step-rate trend now render on the Operations tab, under its tiles, with the same behaviour as before (30-day window, click a month, shared cross-filters). Code moved to `src/lib/funnelview.ts`; the separate `/funnel/` view is removed and leaves the footer.
- Milestone 5 still adds the window toggle (1 to 90 days), month picker and segment filters; where they live is for that session, Operations by default. Milestone 6 adds the other Operations charts around it.

### #42 The compare period also scopes the tiles and charts (CP, 2026-12-15)
- CP: "I want the comparable periods to also filter the charts below it. Right now it's only modifying the scorecard." The compare mode's **current period** is now an implicit month filter on everything: MoM = the month, YoY = the month, YTD vs LY = January to the month, Comparable period = the months clicked. With nothing clicked, the month is the last full month. Tile values, category, state, seller, funnel and all other charts follow it, and so does the previous-period maths for the chips.
- Charts that draw one bar per month still draw every month (a one-month trend is useless) and shade the months in scope; the funnel by-month table highlights them. Click bars to pick the month yourself (one month re-anchors the period; two or more months are used as the scope as they are; Comparable period compares them with the same number of months before). The filter bar shows no chip for the implicit period; the note under the tiles names it.
- **Changes the default view**: on load every tab now shows the last full month, not all months. If CP prefers all months by default, add an "All months" mode (not built).
- Theme storage key is now `theme-v2` so an old saved "dark" does not override the light default (CP saw dark first on the old key).

### #43 The dataset is pulled with the Kaggle API (CP, 2026-12-15)
- CP's standing instruction for this and future sessions: the Olist data comes from the Kaggle API (`python -m etl build --kaggle`, token in `KAGGLE_API_TOKEN`, never printed or committed; #17). `--zip` stays as a fallback only. Also in CLAUDE.md and STATE.md because project memory is off.
- CP reported the Milestone 2 checks passed on real data (shell, theme, compare). CP asked for 4 to 5 alternative layouts and themes to choose from before more styling; shown as a mockup, nothing built yet.

### #44 Visual style: Bento tiles, palette B "Ocean teal" (CP picked, 2026-12-15)
- CP compared five layouts and six Bento palettes (mockups in the project's design page) and chose **Bento layout, palette B**. Applied as CSS tokens in `src/styles/dashboard.css`, no markup change: rounded cards (20 px), pill tabs (active = dark ink), pill toggles, pastel KPI tiles cycling mint, coral, sand and sky, teal accent for bars and active controls.
- Light palette: ground `#e4eff1`, ink `#0e2e38`, accent `#0b7285`. A matching dark palette (deep teal ground, `#4cc2d6` accent, tinted dark tiles) sits behind the ☾ toggle. Light stays the default (#40). Green and red chips are kept in both modes (darker green and red in light for contrast on pastel tiles).
- Not done: a per-tab restyle of charts beyond the colour tokens, accent-filled "Needs attention" panel (belongs to Milestone 3, Executive summary). Other layouts and palettes are not built.

### #45 Dark mode palette: Graphite emerald (CP picked, 2026-12-15; refines #44)
- Light stays Bento B (Ocean teal). The ☾ toggle now switches to **Graphite emerald**: green-tinted graphite ground `#0e1411`, cards `#18231d`, accent `#34d399`, tinted dark KPI tiles. The funnel's "delivered" colour (`--s3`) is a blue in dark mode so it stays distinct from the emerald accent. Replaces the dark teal built in #44.

## 2026-12-16 PT · Session 18: Milestone 3 of the rebuild (Executive summary)

### #46 Executive summary tab (Milestone 3, under #37, #44, #45)
- Built to mockup exec-summary-v2: an auto-written headline, a "Needs attention" panel (Alert, Watch, Good news), six KPI tiles each with a MoM chip, a YoY chip and a sparkline (last 12 full months), a revenue line (this year January to the month in view vs last year, dashed), and the five extra charts CP picked: revenue change by category (YoY), revenue by state, on-time rate vs review score by month, payment mix shift, top-10 seller share by month. Every chart, tile, tile-map state and card follows the cross-filters; clicking a point, bar or state filters the page. Redraw about 30 to 60 ms on a 6k-order synthetic build (not yet measured on real data).
- Period: the month in view (clicked month, else the last full month). The compare toggle is hidden on this tab and the mode is forced to MoM (#42 scoping still applies); tiles show both MoM and YoY. YoY needs a complete month a year earlier, so it is shown only where that exists (on the real data Jan to Aug 2018); otherwise the chip says "YoY n/a" and the category and line charts say why.
- Cards and headline are deterministic rules in `src/lib/attention.ts`, thresholds in `config/attention.yml` (carried in `meta.json` as `attention`, defaults in code for older builds). They run in the browser so they follow the filters (the pipeline insights in `insights.json` ignore filters, and the old insights panel is replaced; the file is still built). Rules: ALERT late rate up 1 pp or more (names the state with the largest rise, needs 30 orders in both months; adds the review drop and "months running"), ALERT review down 0.10, revenue down 5% (WATCH) or 15% (ALERT), WATCH a category (at least 3% of last month's revenue) down 8% with "fewer orders, not smaller ones", WATCH a named seller with at least 10% of late orders and up 3 pp, GOOD NEWS revenue up 10% YoY (names the two biggest category gains), delivery 0.5 days faster, late rate 1 pp lower, review up 0.05 YoY. 13 tests: `npm test` (Node built-in runner, no new dependency; run in CI).
- No carrier-handoff card (the mockup had one): the data has no carrier hand-off measure beyond the approval and ship days; not built.
- State map is a **tile grid** (each state a tile placed roughly where it sits), as in the mockup. A true geographic map would need a Brazil GeoJSON file or a map library (a new dependency: ask CP). No YoY by state, as CP said.
- Payment mix is the share of **orders** by main payment type (`pay` = type of the order's largest payment, #38), not of revenue: revenue is per item and payment type is per order. New filter dimension "Payment type" (order-level, so revenue then counts first items only, noted on the page; URL key `pay`). Compared with the same period a year earlier, else the prior period.
- Top-10 seller share uses Seller 1 to 10 (ranked by all-time revenue); only the top 15 sellers have their own code (#16 still holds in the data), so this is "the 10 biggest named sellers". Showing a true top 10 per month needs all seller ids in the data: CP's call.
- Code: `store.slices()` (one pass, per-value per-month totals under all other filters), `src/scripts/summary.ts`, `src/lib/attention.ts`. Verified on a synthetic build only (real data not available here): desktop light and dark, all clicks, URL state, `npm run verify`, pytest, ruff.

### #47 State map moves to Operations; month charts show 12 months (CP, 2026-12-15; refines #46)
- CP: move "Where revenue comes from (by state)" to the Operations tab. Done: `src/lib/statemap.ts`, drawn on Operations above the funnel and scoped by the compare toggle's period (#42); removed from the Executive summary, which now has two rows of two charts under the line chart.
- CP: the month axis of the on-time vs review chart was cluttered; show only the latest 12 months. Done for that chart and the top-10 seller share chart (latest 12 full months, labels like "Aug 18", no rotation). Layout options for the on-time vs review chart were offered (A stacked panels, B bars plus line, C small multiples with the latest value): mockup `mockup/ontime/ontime-options.png`. CP picked **A, two stacked charts** (on-time rate above, average review below, shared months). Built. On the two line charts a click anywhere in a month's column picks that month, not only on the dot.
- Month labels on the on-time vs review and top-10 seller charts are tilted 45 degrees (CP, 2026-12-15).
- The state tile map sits at the bottom of the Operations tab (CP, 2026-12-15).

## 2026-12-16 PT · Session 19: Operations layout tweak and publish planning

### #48 State map sits above the "More Operations charts" placeholder (CP, 2026-12-16; refines #47)
- CP (screenshot): on Operations, swap the two cards so "Where revenue comes from (by state)" comes before the "More Operations charts arrive in Milestone 6" card. Done in `src/pages/operations.astro` (move only, no logic change). The placeholder is now the last card, which is where new Milestone 6 charts will land.
- Publish plan: proposed to CP, not yet approved (see the thread). No data committed, hub untouched.

### #49 Publish plan approved (CP, 2026-12-15 PT)
- CP said yes to: commit `orders.json`, `meta.json`, `insights.json` (public project, #36; licence line in README, credit to Olist with the dataset URL); keep noindex and robots.txt; hide the Finance tab until built; point the hub card at the dashboard (hub repo, separate PR).
- Done here: `.gitignore` no longer ignores `src/data/orders.json`; Finance removed from the tab bar. Still needed: CP runs `python -m etl build --kaggle` and commits the three files (this session has no Kaggle token and no data); hub card PR in the hub repo.

### #50 Tab order (CP, 2026-12-15 PT; refines #49)
- Executive summary, Operations, Finance (hidden until built), Analyst Explorer. Changed in `src/components/Shell.astro` only.
