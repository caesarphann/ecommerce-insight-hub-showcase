# CLAUDE.md: how to work on this repo (Project 2: ecommerce-insight-hub)
Click-to-cross-filter dashboard on the Olist Brazilian e-commerce dataset. Same stack and hosting pattern as Project 1; the hub's CLAUDE.md and DECISIONS.md apply unless this repo's DECISIONS.md says otherwise. Spec: `docs/SPEC.md`.

## Session protocol (mandatory)
1. Start of every session, before code or proposals: read `STATE.md`, `DECISIONS.md`, this file. Recap with line references (`grep -n "^## \|^### " DECISIONS.md`). Restate the open action items in STATE.md section 5.
2. Name the session "YYYY-MM-DD HH:MM PT · Session N: <purpose>" (numbered across the portfolio).
3. One milestone per session. Say when done or when context is full.
4. STATE.md is overwritten at each milestone or handoff (five sections). DECISIONS.md is append-only.
5. Check DECISIONS.md here, in Project 1 and in the hub before proposing anything.

## Rules
- Data source: the Olist dataset is pulled with the Kaggle API (`python -m etl build --kaggle`, token from the `KAGGLE_API_TOKEN` environment variable; `--zip <path>` is only the fallback). CP's standing instruction (DECISIONS #43).
- No raw data in git. The only data file is the compact `src/data/orders.json` (decision #2). Ids, geolocation and payments are allowed from 2026-12-15 (DECISIONS #36); still never commit raw files.
- Config, not code: columns, status groups, metric definitions and insight rules live in `config/*.yml`.
- Insights are deterministic rules with tests. No runtime LLM.
- Grain: one row per order item; order-level measures only on `first` rows (decision #3).
- Naming: "Revenue" (never "net revenue"); `$` sign, no currency statement in the page. "Kaggle" only in README. Footer credits Olist and CC BY-NC-SA 4.0.
- KPI chips: green ↑ improved / red ↓ declined (rates: lower is better; change in percentage points). No triangles.
- Privacy: keep `public/robots.txt`, `public/_headers`, robots meta tag. No analytics.
- Every list/chart/table has an empty state: "No orders match these filters."
- Never print or commit the Kaggle token; read it from an environment variable.
- Approved dependencies. Site: astro, echarts, typescript, @astrojs/check, @types/node, wrangler (+ crossfilter2, approved #12). Pipeline: pandas, pandera, pyarrow, PyYAML, pytest, ruff (+ kaggle, approved #12). Ask before adding anything.
- Worker name stays `ecommerce-insight-hub`; `previews: {}`; `workers_dev: false`.
- Every change ends with a short "what to test or verify" list for CP. Use Sonnet 5.5; say when a task truly needs Opus.

## Commands (once built)
`python -m etl check` · `python -m etl build --zip <path>` · `pytest -q` · `ruff check .` · `npm run dev` · `npm run verify`
