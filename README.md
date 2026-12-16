# E-Commerce Insight Hub

Portfolio project: a click-to-cross-filter dashboard on the Olist Brazilian e-commerce dataset (about
100k orders, 2016 to 2018). Astro + ECharts on a Cloudflare Worker (static assets); Python + pandas pipeline.

**Build the data (on your own PC):** `pip install -r requirements.txt`, then either `python -m etl build --zip <path-to-dataset.zip>` or set `KAGGLE_API_TOKEN` in your shell and run `python -m etl build --kaggle`. The zip must include the payments, sellers and geolocation files (the standard download does). Output: `src/data/orders.json` and `meta.json` (committed, derived and aggregated; see licence below). Add `--delete-zip` to remove a local zip afterwards.

**Dataset credit:** Brazilian E-Commerce Public Dataset by Olist (author: Olist), licensed CC BY-NC-SA 4.0.
Source: https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce. `src/data/orders.json` is an adapted, aggregated derivative (identifiers replaced by codes) and stays under CC BY-NC-SA 4.0: non-commercial use, attribution, share-alike.

See `docs/SPEC.md`, `DECISIONS.md`, `CLAUDE.md`.

**Explore in Excel (local, no tokens):** `python -m etl export` writes `exports/orders.csv` (git-ignored) from the built data: one row per order item with readable names. Use `first_item_of_order = 1` to count orders.
