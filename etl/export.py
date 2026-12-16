"""Write the built dataset as one readable CSV for Excel (DECISIONS #35). Runs locally, costs no tokens.

Reads orders.json + meta.json, turns the integer codes back into names and the cents into dollars, and writes
one row per order item. The file holds the same data as the dashboard (sellers and customers are numbered
codes, not ids) and is git-ignored.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

COLUMNS = [
    "order_date",
    "month",
    "category",
    "state",
    "seller",
    "order_status",
    "price",
    "freight",
    "first_item_of_order",
    "delivery_days",
    "late_delivery",
    "review_score",
    "furthest_stage",
    "returning_customer",
    "days_to_approval",
    "days_to_carrier",
    "order_hour",
    "customer_code",
    "payment_type",
    "payment_types_count",
    "total_paid",
    "max_instalments",
    "promised_delivery_days",
    "product_weight_g",
    "product_volume_cm3",
    "seller_distance_km",
]


def to_frame(src: Path) -> pd.DataFrame:
    meta = json.loads((src / "meta.json").read_text(encoding="utf-8"))
    cols = json.loads((src / "orders.json").read_text(encoding="utf-8"))["cols"]
    df = pd.DataFrame(cols)
    lk = meta["lookups"]
    date = pd.Timestamp(meta["epoch"]) + pd.to_timedelta(df["day"], unit="D")
    out = pd.DataFrame(
        {
            "order_date": date.dt.strftime("%Y-%m-%d"),
            "month": date.dt.strftime("%Y-%m"),
            "category": df["cat"].map(lambda i: lk["cat"][i]),
            "state": df["state"].map(lambda i: lk["state"][i]),
            "seller": df["seller"].map(lambda i: lk["seller"][i]),
            "order_status": df["status"].map(lambda i: lk["status"][i]),
            "price": df["price"] / 100,
            "freight": df["freight"] / 100,
            "first_item_of_order": df["first"],
        }
    )
    for name, col in [("delivery_days", "deliv"), ("late_delivery", "late"), ("review_score", "review")]:
        out[name] = df[col].astype("Int64")
    out["furthest_stage"] = df["stage"].map(lambda i: None if pd.isna(i) else lk["stage"][int(i)])
    out["returning_customer"] = df["repeat"].astype("Int64") if "repeat" in df else pd.NA
    out["days_to_approval"] = df["appr"].astype("Int64") if "appr" in df else pd.NA
    out["days_to_carrier"] = df["ship"].astype("Int64") if "ship" in df else pd.NA
    # Added in DECISIONS #38; an orders.json built before that simply leaves them empty.
    for name, col in [
        ("order_hour", "hour"),
        ("customer_code", "cust"),
        ("payment_types_count", "npay"),
        ("max_instalments", "inst"),
        ("promised_delivery_days", "est"),
        ("product_weight_g", "wt"),
        ("product_volume_cm3", "vol"),
        ("seller_distance_km", "dist"),
    ]:
        out[name] = df[col].astype("Int64") if col in df else pd.NA
    out["payment_type"] = (
        df["pay"].map(lambda i: None if pd.isna(i) else lk["pay"][int(i)]) if "pay" in df else None
    )
    out["total_paid"] = df["paid"] / 100 if "paid" in df else pd.NA
    return out[COLUMNS]


def export_csv(src: Path, dest: Path) -> int:
    df = to_frame(src)
    dest.parent.mkdir(parents=True, exist_ok=True)
    # utf-8-sig: Excel opens it with the right characters on a double click.
    df.to_csv(dest, index=False, encoding="utf-8-sig")
    return len(df)
