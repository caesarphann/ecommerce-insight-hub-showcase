"""Synthetic Olist-shaped zip for tests. Fake values only; no real data."""

from __future__ import annotations

import io
import random
import zipfile
from pathlib import Path

import pandas as pd


def make_zip(path: Path, n_orders: int = 600, seed: int = 7) -> Path:
    rnd = random.Random(seed)
    states = ["SP", "RJ", "MG", "RS", "BA"]
    cats = {
        "beleza_saude": "health_beauty",
        "cama_mesa_banho": "bed_bath_table",
        "esporte_lazer": "sports_leisure",
    }
    sellers = [f"s{i:03d}" for i in range(20)]
    products = [(f"p{i}", rnd.choice([*cats, None, "sem_traducao"])) for i in range(30)]
    dims = {p[0]: [rnd.choice([100, 500, 2500, None]), 20, 10, 15] for p in products}  # weight g, L, H, W cm
    orders, items, reviews, customers, payments = [], [], [], [], []
    zips = ["01000", "20000", "30000", "90000", "40000"]  # 5-digit prefixes; one fake lat/long each
    base = pd.Timestamp("2017-01-01")
    for i in range(n_orders):
        oid, cid = f"o{i}", f"c{i}"
        # Dense Jan 2017 to Jun 2018; a trickle in Sep 2016 and Oct 2018 (partial months).
        if i < 5:
            buy = pd.Timestamp("2016-09-10") + pd.Timedelta(days=i)
        elif i < 10:
            buy = pd.Timestamp("2018-10-02") + pd.Timedelta(days=i)
        else:
            buy = base + pd.Timedelta(days=rnd.randrange(0, 545), hours=rnd.randrange(24))
        status = rnd.choices(
            ["delivered", "shipped", "canceled", "unavailable", "approved"], [80, 6, 6, 3, 5]
        )[0]
        appr = buy + pd.Timedelta(hours=2) if status != "canceled" or rnd.random() < 0.5 else None
        carr = buy + pd.Timedelta(days=2) if status in ("delivered", "shipped") else None
        dele = buy + pd.Timedelta(days=rnd.randrange(3, 30)) if status == "delivered" else None
        est = buy + pd.Timedelta(days=rnd.randrange(10, 25))
        fmt = lambda t: None if t is None else t.strftime("%Y-%m-%d %H:%M:%S")  # noqa: E731
        orders.append([oid, cid, status, fmt(buy), fmt(appr), fmt(carr), fmt(dele), fmt(est)])
        customers.append([cid, f"u{i // 2}", rnd.choice(states), rnd.choice(zips)])  # pairs share a person
        if i % 40 != 39:  # a few orders have no items at all
            for k in range(1, rnd.choice([1, 1, 1, 2, 3]) + 1):
                items.append(
                    [
                        oid,
                        k,
                        rnd.choice(products)[0],
                        rnd.choice(sellers),
                        round(rnd.uniform(5, 300), 2),
                        round(rnd.uniform(2, 40), 2),
                    ]
                )
        if i % 40 != 39 and i % 50 != 7:  # a few orders have no payment rows
            kinds = rnd.choice(
                [["credit_card"], ["boleto"], ["credit_card", "voucher"], ["voucher", "credit_card"]]
            )
            for j, kind in enumerate(kinds, start=1):
                payments.append(
                    [
                        oid,
                        j,
                        kind,
                        rnd.choice([1, 1, 3, 10]) if kind == "credit_card" else 1,
                        round(rnd.uniform(10, 200), 2),
                    ]
                )
        if status == "delivered":
            reviews.append([oid, rnd.randrange(1, 6), "2018-01-01 00:00:00"])
            if i % 25 == 0:  # duplicate review: the later one must win
                reviews.append([oid, 1, "2018-02-01 00:00:00"])
    frames = {
        "olist_orders_dataset.csv": pd.DataFrame(
            orders,
            columns=[
                "order_id",
                "customer_id",
                "order_status",
                "order_purchase_timestamp",
                "order_approved_at",
                "order_delivered_carrier_date",
                "order_delivered_customer_date",
                "order_estimated_delivery_date",
            ],
        ),
        "olist_order_items_dataset.csv": pd.DataFrame(
            items, columns=["order_id", "order_item_id", "product_id", "seller_id", "price", "freight_value"]
        ).assign(shipping_limit_date="2018-01-01 00:00:00"),
        "olist_products_dataset.csv": pd.DataFrame(
            products, columns=["product_id", "product_category_name"]
        ).assign(
            product_weight_g=lambda d: d["product_id"].map(lambda k: dims[k][0]),
            product_length_cm=lambda d: d["product_id"].map(lambda k: dims[k][1]),
            product_height_cm=lambda d: d["product_id"].map(lambda k: dims[k][2]),
            product_width_cm=lambda d: d["product_id"].map(lambda k: dims[k][3]),
        ),
        "olist_customers_dataset.csv": pd.DataFrame(
            customers,
            columns=["customer_id", "customer_unique_id", "customer_state", "customer_zip_code_prefix"],
        ).assign(customer_city="x"),
        "olist_order_reviews_dataset.csv": pd.DataFrame(
            reviews, columns=["order_id", "review_score", "review_creation_date"]
        ).assign(review_id="r", review_comment_message="não"),
        "product_category_name_translation.csv": pd.DataFrame(
            list(cats.items()), columns=["product_category_name", "product_category_name_english"]
        ),
        "olist_order_payments_dataset.csv": pd.DataFrame(
            payments,
            columns=[
                "order_id",
                "payment_sequential",
                "payment_type",
                "payment_installments",
                "payment_value",
            ],
        ),
        "olist_sellers_dataset.csv": pd.DataFrame(
            [[sid, zips[k % len(zips)]] for k, sid in enumerate(sellers)],
            columns=["seller_id", "seller_zip_code_prefix"],
        ).assign(seller_city="x"),
        # Two coordinate rows per prefix (the real table has many); the prefix mean is used. The last prefix
        # is left out on purpose so some distances are missing.
        "olist_geolocation_dataset.csv": pd.DataFrame(
            [
                [z, lat + d, lng + d]
                for z, lat, lng in zip(
                    zips[:-1], [-23.5, -22.9, -19.9, -30.0], [-46.6, -43.2, -43.9, -51.2], strict=True
                )
                for d in (0.0, 0.02)
            ],
            columns=["geolocation_zip_code_prefix", "geolocation_lat", "geolocation_lng"],
        ).assign(geolocation_city="x"),
    }
    with zipfile.ZipFile(path, "w") as zf:
        for name, df in frames.items():
            buf = io.StringIO()
            df.to_csv(buf, index=False)
            zf.writestr(name, buf.getvalue())
    return path
