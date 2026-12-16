"""Transform the Olist CSVs into the compact order-item table (decisions #3, #4, #6, #13)."""

from __future__ import annotations

import gzip
import io
import json
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from . import config
from .insights import build_insights
from .schema import ORDER_COLS, ORDER_LEVEL, schema

ORDER_LEVEL_NEW = [
    c for c in ORDER_LEVEL if c not in ("deliv", "late", "review", "stage", "repeat", "appr", "ship")
]

TS_COLS = [
    "order_purchase_timestamp",
    "order_approved_at",
    "order_delivered_carrier_date",
    "order_delivered_customer_date",
    "order_estimated_delivery_date",
]


def read_zip(zip_path: Path, cfg: dict[str, Any]) -> dict[str, pd.DataFrame]:
    """Read only the configured files and columns straight from the zip (nothing is extracted to disk)."""
    frames: dict[str, pd.DataFrame] = {}
    with zipfile.ZipFile(zip_path) as zf:
        names = {Path(n).name: n for n in zf.namelist() if not n.endswith("/")}
        for key, spec in cfg["files"].items():
            if spec["file"] not in names:
                raise FileNotFoundError(f"{spec['file']} not found in {zip_path.name}")
            with zf.open(names[spec["file"]]) as fh:
                frames[key] = pd.read_csv(io.BytesIO(fh.read()), usecols=spec["columns"], dtype=str)
    return frames


def _codes(series: pd.Series, order: list[str]) -> pd.Series:
    idx = {v: i for i, v in enumerate(order)}
    missing = sorted(set(series.dropna().unique()) - set(idx))
    if missing:
        raise ValueError(f"values not in config lookup: {missing}")
    return series.map(idx).astype("int64")


def payments_per_order(pay: pd.DataFrame, types: list[str]) -> pd.DataFrame:
    """One row per order (DECISIONS #38): main type (largest payment), number of types, total paid in
    cents and the highest instalment count. Aggregating here keeps revenue from being counted once per payment
    row."""
    p = pay.copy()
    p["payment_value"] = pd.to_numeric(p["payment_value"], errors="raise")
    p["payment_installments"] = pd.to_numeric(p["payment_installments"], errors="raise")
    p["payment_sequential"] = pd.to_numeric(p["payment_sequential"], errors="raise")
    p["pay"] = _codes(p["payment_type"], types)
    main = (
        p.sort_values(["order_id", "payment_value", "payment_sequential"], ascending=[True, False, True])
        .drop_duplicates("order_id")
        .set_index("order_id")["pay"]
    )
    g = p.groupby("order_id")
    return pd.DataFrame(
        {
            "pay": main,
            "npay": g["pay"].nunique(),
            "paid": (g["payment_value"].sum() * 100).round().astype("int64"),
            "inst": g["payment_installments"].max().astype("int64"),
        }
    ).reset_index()


def zip_distance_km(zip_a: pd.Series, zip_b: pd.Series, geo: pd.DataFrame) -> pd.Series:
    """Straight-line (haversine) distance in whole km between two zip prefixes, from the mean lat/long of each
    prefix. Approximate: a prefix is an area, not an address. Missing when a prefix has no coordinates."""
    g = geo.copy()
    g["lat"] = pd.to_numeric(g["geolocation_lat"], errors="raise")
    g["lng"] = pd.to_numeric(g["geolocation_lng"], errors="raise")
    centre = g.groupby("geolocation_zip_code_prefix")[["lat", "lng"]].mean()
    la1, lo1 = zip_a.map(centre["lat"]), zip_a.map(centre["lng"])
    la2, lo2 = zip_b.map(centre["lat"]), zip_b.map(centre["lng"])
    r1, r2 = np.radians(la1.astype(float)), np.radians(la2.astype(float))
    dphi = r2 - r1
    dlam = np.radians(lo2.astype(float) - lo1.astype(float))
    h = np.sin(dphi / 2) ** 2 + np.cos(r1) * np.cos(r2) * np.sin(dlam / 2) ** 2
    km = 2 * 6371.0 * np.arcsin(np.sqrt(h))
    return km.round().astype("Int64")


def transform(frames: dict[str, pd.DataFrame], cfg: dict[str, Any]) -> tuple[pd.DataFrame, dict[str, Any]]:
    orders, items = frames["orders"].copy(), frames["items"].copy()
    if orders["order_id"].duplicated().any():
        raise ValueError("duplicate order_id in orders")
    for c in TS_COLS:
        orders[c] = pd.to_datetime(orders[c], format="%Y-%m-%d %H:%M:%S", errors="raise")
    if orders["order_purchase_timestamp"].isna().any():
        raise ValueError("orders without a purchase timestamp")

    items["price"] = pd.to_numeric(items["price"], errors="raise")
    items["freight_value"] = pd.to_numeric(items["freight_value"], errors="raise")
    items["order_item_id"] = pd.to_numeric(items["order_item_id"], errors="raise").astype(int)
    if items.duplicated(["order_id", "order_item_id"]).any():
        raise ValueError("duplicate (order_id, order_item_id) in items")

    # Order-level fields (one row per order), computed before joining to items.
    o = orders.merge(frames["customers"], on="customer_id", how="left", validate="m:1")
    if o["customer_state"].isna().any():
        raise ValueError("orders with an unknown customer")
    epoch = pd.Timestamp(cfg["epoch"])
    purchase = o["order_purchase_timestamp"]
    o["day"] = (purchase.dt.normalize() - epoch).dt.days
    delivered = o["order_delivered_customer_date"]
    o["deliv"] = (delivered - purchase).dt.days.astype("Int64")
    # Whole days from purchase to approval and to the carrier pick-up (the 30-day funnel, DECISIONS #31).
    o["appr"] = (o["order_approved_at"] - purchase).dt.days.astype("Int64")
    o["ship"] = (o["order_delivered_carrier_date"] - purchase).dt.days.astype("Int64")
    est = o["order_estimated_delivery_date"].dt.normalize()
    o["late"] = pd.Series(pd.NA, index=o.index, dtype="Int64")
    has = delivered.notna() & est.notna()
    o.loc[has, "late"] = (delivered[has].dt.normalize() > est[has]).astype("int64")
    o["hour"] = purchase.dt.hour.astype("Int64")
    # Whole days from purchase to the promised delivery date (the promise shown at checkout).
    o["est"] = (est - purchase.dt.normalize()).dt.days.astype("Int64")
    stage = pd.Series(0, index=o.index, dtype="int64")
    for i, s in enumerate(cfg["stages"]):
        stage = stage.where(o[s["column"]].isna(), i)
    o["stage"] = stage.astype("Int64")
    # Repeat flag (DECISIONS #22): 1 when the same customer placed an earlier order. The customer id is used
    # here only and never published.
    o = o.sort_values(["order_purchase_timestamp", "order_id"], kind="stable")
    o["repeat"] = (o.groupby("customer_unique_id").cumcount() > 0).astype("Int64")
    # Customer code (DECISIONS #38): the person's id becomes a number in order of first purchase, so repeat
    # analysis can group orders without publishing the id. Same person, same code.
    o["cust"] = pd.Series(pd.factorize(o["customer_unique_id"])[0], index=o.index).astype("Int64")
    o = o.sort_index()
    o = o.merge(
        payments_per_order(frames["payments"], cfg["payment_types"]),
        on="order_id",
        how="left",
        validate="1:1",
    )
    for c in ("pay", "npay", "paid", "inst"):
        o[c] = o[c].astype("Int64")
    # One review per order: the most recent (the raw data has a few orders with several).
    rv = frames["reviews"].copy()
    rv["review_score"] = pd.to_numeric(rv["review_score"], errors="raise")
    rv = rv.sort_values(["order_id", "review_creation_date"]).drop_duplicates("order_id", keep="last")
    o = o.merge(rv[["order_id", "review_score"]], on="order_id", how="left", validate="1:1")
    o["review"] = o["review_score"].astype("Int64")

    # Item grain. Orders without items (some canceled or unavailable) have no revenue row and drop out.
    df = items.merge(o, on="order_id", how="left", validate="m:1")
    if df["day"].isna().any():
        raise ValueError("order items whose order is missing")
    prod = frames["products"].merge(frames["translation"], on="product_category_name", how="left")
    prod["cat_name"] = prod["product_category_name_english"].fillna(prod["product_category_name"])
    for c in ("product_weight_g", "product_length_cm", "product_height_cm", "product_width_cm"):
        prod[c] = pd.to_numeric(prod[c], errors="coerce")
    prod["wt"] = prod["product_weight_g"].round().astype("Int64")
    prod["vol"] = (
        (prod["product_length_cm"] * prod["product_height_cm"] * prod["product_width_cm"])
        .round()
        .astype("Int64")
    )  # cm3
    df = df.merge(prod[["product_id", "cat_name", "wt", "vol"]], on="product_id", how="left", validate="m:1")
    # Seller to customer distance per item (an order can have several sellers).
    sel = frames["sellers"].drop_duplicates("seller_id").set_index("seller_id")["seller_zip_code_prefix"]
    df["dist"] = zip_distance_km(
        df["seller_id"].map(sel), df["customer_zip_code_prefix"], frames["geolocation"]
    )
    df["cat_name"] = df["cat_name"].fillna(cfg["unknown_category"])
    df["first"] = (df["order_item_id"] == df.groupby("order_id")["order_item_id"].transform("min")).astype(
        "int64"
    )
    for c in ("deliv", "late", "review", "stage", "repeat", "appr", "ship", *ORDER_LEVEL_NEW):
        df[c] = df[c].where(df["first"] == 1, pd.NA).astype("Int64")

    # Drop the excluded months (DECISIONS #32); later steps (lookups, seller ranks, totals) see the rest.
    month = (pd.Timestamp(cfg["epoch"]) + pd.to_timedelta(df["day"], unit="D")).dt.strftime("%Y-%m")
    df = df[~month.isin(cfg.get("exclude_months", []))].reset_index(drop=True)

    # Lookups. Seller ids become rank codes by revenue; the id itself is never written.
    cats = df["cat_name"].value_counts().index.tolist()
    if cfg["unknown_category"] in cats:
        cats = [c for c in cats if c != cfg["unknown_category"]] + [cfg["unknown_category"]]
    states = sorted(df["customer_state"].unique())
    statuses = list(cfg["statuses"])
    top = (
        df.groupby("seller_id")["price"]
        .sum()
        .sort_values(ascending=False, kind="stable")
        .head(cfg["seller_top_n"])
    )
    sellers = [cfg["seller_label"].format(n=i + 1) for i in range(len(top))] + [cfg["other_seller_label"]]
    seller_code = {sid: i for i, sid in enumerate(top.index)}
    out = pd.DataFrame(
        {
            "day": df["day"].astype("int64"),
            "cat": _codes(df["cat_name"], cats),
            "state": _codes(df["customer_state"], states),
            "seller": df["seller_id"].map(seller_code).fillna(len(top)).astype("int64"),
            "status": _codes(df["order_status"], statuses),
            "price": (df["price"] * 100).round().astype("int64"),
            "freight": (df["freight_value"] * 100).round().astype("int64"),
            "first": df["first"],
            "deliv": df["deliv"],
            "late": df["late"],
            "review": df["review"],
            "stage": df["stage"],
            "repeat": df["repeat"],
            "appr": df["appr"],
            "ship": df["ship"],
            **{c: df[c] for c in ORDER_COLS[15:]},
        }
    )
    out = out.sort_values(["day", "first"], ascending=[True, False], kind="stable").reset_index(drop=True)[
        ORDER_COLS
    ]
    stage_names = [s["name"] for s in cfg["stages"]]
    schema(
        len(cats), len(states), len(sellers), len(statuses), len(stage_names), len(cfg["payment_types"])
    ).validate(out)
    lookups = {
        "cat": cats,
        "state": states,
        "seller": sellers,
        "status": statuses,
        "stage": stage_names,
        "pay": list(cfg["payment_types"]),
    }
    return out, lookups


def month_window(out: pd.DataFrame, cfg: dict[str, Any]) -> dict[str, Any]:
    """Orders per month, partial-month flags, and the longest run of full months (decision #6)."""
    epoch = pd.Timestamp(cfg["epoch"])
    first = out[out["first"] == 1]
    month = (epoch + pd.to_timedelta(first["day"], unit="D")).dt.to_period("M")
    counts = month.value_counts().sort_index()
    counts = counts.reindex(pd.period_range(counts.index.min(), counts.index.max(), freq="M"), fill_value=0)
    cutoff = counts.median() * cfg["partial_month_ratio"]
    partial = counts < cutoff
    best: tuple[int, int] = (0, -1)
    start = None
    for i, p in enumerate([*partial.tolist(), True]):
        if not p and start is None:
            start = i
        elif p and start is not None:
            if i - start > best[1] - best[0] + 1:
                best = (start, i - 1)
            start = None
    months = [str(m) for m in counts.index]
    return {
        "months": months,
        "orders": [int(v) for v in counts.tolist()],
        "partial": [bool(v) for v in partial.tolist()],
        "window": [months[best[0]], months[best[1]]] if best[1] >= best[0] else None,
    }


def funnel_config() -> dict[str, Any]:
    """Step names and outcome lists from config/funnel.yml, copied into meta.json for the page."""
    f = config.load_yaml("config/funnel.yml")
    return {k: f[k] for k in ("steps", "won", "lost", "open", "quality", "window_days")}


def funnel_totals(out: pd.DataFrame, lookups: dict[str, list[str]]) -> dict[str, int]:
    """Order counts per funnel step and outcome (DECISIONS #23, #24), used to reconcile the page."""
    f = config.load_yaml("config/funnel.yml")
    first = out[out["first"] == 1]
    status = first["status"].map(lambda i: lookups["status"][int(i)])
    stage = first["stage"].astype(int)
    won = status.isin(f["won"])
    names = lookups["stage"]
    return {
        "ordered": len(first),
        "approved": int((stage >= names.index("approved")).sum()),
        "shipped": int(((stage >= names.index("shipped")) | won).sum()),
        "delivered": int(won.sum()),
        "lost": int(status.isin(f["lost"]).sum()),
        "open": int(status.isin(f["open"]).sum()),
    }


def data_end_day(out: pd.DataFrame) -> int:
    """Last day (days since epoch) on which anything happened to an order. Orders placed less than the funnel
    window before it have not had the full window yet (DECISIONS #31)."""
    first = out[out["first"] == 1]
    latest = first["day"] + first[["deliv", "appr", "ship"]].max(axis=1, skipna=True).fillna(0).clip(lower=0)
    return int(latest.max())


def to_columnar(out: pd.DataFrame) -> dict[str, list]:
    cols: dict[str, list] = {}
    for c in out.columns:
        cols[c] = [None if pd.isna(v) else int(v) for v in out[c].tolist()]
    return cols


def build(zip_path: Path, out_dir: Path, source: str) -> dict[str, Any]:
    """Run the whole transform and write orders.json + meta.json to out_dir. Returns a report."""
    cfg = config.dataset()
    out, lookups = transform(read_zip(zip_path, cfg), cfg)
    mw = month_window(out, cfg)
    notice = " ".join(cfg["license_notice"].split())
    out_dir.mkdir(parents=True, exist_ok=True)
    body = json.dumps({"license": notice, "n": len(out), "cols": to_columnar(out)}, separators=(",", ":"))
    (out_dir / "orders.json").write_text(body, encoding="utf-8")
    meta = {
        "dataset": cfg["name"],
        "built": datetime.now(UTC).strftime("%Y-%m-%d"),
        "source": source,
        "license": notice,
        "rows": len(out),
        "orders": int(out["first"].sum()),
        "epoch": cfg["epoch"],
        "lookups": lookups,
        "months": mw,
        "revenue_cents": int(out["price"].sum()),
        "metrics": config.metrics(),  # labels and definitions shown on the page come from config/metrics.yml
        "funnel": funnel_config(),
        "attention": config.attention(),  # Executive summary thresholds (config/attention.yml)
        "data_end": data_end_day(out),
        "funnel_totals": funnel_totals(out, lookups),
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    ins = build_insights(out, lookups, cfg["epoch"], mw)
    (out_dir / "insights.json").write_text(json.dumps(ins, indent=1), encoding="utf-8")
    return {
        "rows": meta["rows"],
        "orders": meta["orders"],
        "bytes": len(body.encode()),
        "gzip_bytes": len(gzip.compress(body.encode(), 9)),
        "window": mw["window"],
        "partial_months": [m for m, p in zip(mw["months"], mw["partial"], strict=True) if p],
    }
