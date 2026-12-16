"""Print aggregate-only profile stats from the built orders.json + meta.json (Milestone 3, decision #20).

Nothing row-level is printed: only totals, shares, means and distributions. Safe to paste into chat.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd


def load(src: Path) -> tuple[pd.DataFrame, dict]:
    meta = json.loads((src / "meta.json").read_text(encoding="utf-8"))
    body = json.loads((src / "orders.json").read_text(encoding="utf-8"))
    df = pd.DataFrame(body["cols"]).astype({c: "Int64" for c in ("deliv", "late", "review", "stage")})
    epoch = pd.Timestamp(meta["epoch"])
    df["month"] = (epoch + pd.to_timedelta(df["day"], unit="D")).dt.strftime("%Y-%m")
    df["dow"] = (epoch + pd.to_timedelta(df["day"], unit="D")).dt.dayofweek
    return df, meta


def _t(title: str, frame: pd.DataFrame | pd.Series) -> None:
    print(f"\n== {title} ==")
    print(frame.to_string() if len(frame) else "(empty)")


def _mean(s: pd.Series) -> float:
    return float(s.astype("float").mean())


def _order_stats(first) -> pd.DataFrame:
    """Order-level measures for a groupby of `first` rows."""
    return pd.DataFrame(
        {
            "orders": first.size(),
            "late_pct": first["late"].agg(_mean) * 100,
            "deliv_avg": first["deliv"].agg(_mean),
            "review_avg": first["review"].agg(_mean),
        }
    ).round(2)


def group_table(
    df: pd.DataFrame, key: str, names: list[str] | None = None, top: int | None = None
) -> pd.DataFrame:
    first = df[df["first"] == 1].groupby(key)
    t = _order_stats(first)
    t.insert(0, "revenue", (df.groupby(key)["price"].sum() / 100).round(0))
    t["rev_share_pct"] = (t["revenue"] / t["revenue"].sum() * 100).round(1)
    t["aov"] = (t["revenue"] / t["orders"]).round(1)
    t = t.sort_values("revenue", ascending=False)
    if names is not None:
        t.index = [names[int(i)] for i in t.index]
    return t.head(top) if top else t


def run(src: Path) -> None:
    df, meta = load(src)
    lk = meta["lookups"]
    mw = meta["months"]
    lo, hi = mw["window"] or (mw["months"][0], mw["months"][-1])
    first = df[df["first"] == 1]
    win = df[(df["month"] >= lo) & (df["month"] <= hi)]
    wfirst = win[win["first"] == 1]

    print(f"rows {len(df):,} · orders {len(first):,} · window {lo} to {hi} · built {meta['built']}")
    print(
        f"revenue total {meta['revenue_cents'] / 100:,.0f} · freight total {df['freight'].sum() / 100:,.0f}"
    )

    # Months (all, with partial flag)
    m = group_table(df, "month").sort_index()
    m["partial"] = [mw["partial"][mw["months"].index(i)] if i in mw["months"] else None for i in m.index]
    m["in_window"] = [(lo <= i <= hi) for i in m.index]
    _t("Months (revenue, orders, order-level means; all months)", m.drop(columns="rev_share_pct"))

    # Window headline KPIs
    ws = wfirst
    rev = win["price"].sum() / 100
    n = len(ws)
    f = lambda s: s.astype("float")  # noqa: E731
    delivered = ws[ws["deliv"].notna()]
    head = {
        "revenue": round(rev),
        "orders": n,
        "aov": round(rev / n, 1),
        "items_per_order": round(len(win) / n, 3),
        "freight_pct_of_revenue": round(win["freight"].sum() / 100 / rev * 100, 1),
        "late_pct_of_delivered": round(f(ws["late"]).mean() * 100, 2),
        "deliv_days_mean": round(f(delivered["deliv"]).mean(), 2),
        "deliv_days_median": float(f(delivered["deliv"]).median()),
        "deliv_days_p90": float(f(delivered["deliv"]).quantile(0.9)),
        "review_mean": round(f(ws["review"]).mean(), 3),
        "review_1_2_pct": round(ws["review"].isin([1, 2]).sum() / ws["review"].notna().sum() * 100, 1),
        "review_5_pct": round((ws["review"] == 5).sum() / ws["review"].notna().sum() * 100, 1),
        "review_missing_pct": round(ws["review"].isna().mean() * 100, 2),
        "canceled_or_unavailable_pct": round(
            ws["status"].isin([lk["status"].index("canceled"), lk["status"].index("unavailable")]).mean()
            * 100,
            2,
        ),
    }
    _t("Window headline numbers", pd.Series(head))

    # Month-over-month swing: last full month vs previous
    mm = m[m["in_window"]]
    if len(mm) >= 2:
        _t(
            "Last two full months, change",
            pd.DataFrame({"prev": mm.iloc[-2], "last": mm.iloc[-1]}).drop(["partial", "in_window"]),
        )

    # Status and funnel (all orders, not only window)
    st = first["status"].map(lambda i: lk["status"][int(i)]).value_counts()
    _t("Order status (all orders)", pd.DataFrame({"orders": st, "pct": (st / st.sum() * 100).round(2)}))
    sg = (
        first["stage"]
        .map(lambda i: lk["stage"][int(i)])
        .value_counts()
        .reindex(lk["stage"])
        .fillna(0)
        .astype(int)
    )
    reached = sg[::-1].cumsum()[::-1]
    _t(
        "Funnel: orders reaching each stage",
        pd.DataFrame({"reached": reached, "pct_of_created": (reached / reached.iloc[0] * 100).round(2)}),
    )

    xt = pd.crosstab(
        first["status"].map(lambda i: lk["status"][int(i)]),
        first["stage"].map(lambda i: lk["stage"][int(i)]),
    ).reindex(columns=lk["stage"], fill_value=0)
    _t("Check: order_status (rows) vs furthest timestamp stage (columns), all orders", xt)

    # Delivery and reviews
    d = delivered["deliv"].astype(int)
    buckets = pd.cut(d, [-1, 7, 14, 21, 30, 10_000], labels=["0-7", "8-14", "15-21", "22-30", "31+"])
    bt = pd.DataFrame({"orders": buckets.value_counts().sort_index()})
    bt["pct"] = (bt["orders"] / bt["orders"].sum() * 100).round(1)
    bt["review_avg"] = [
        round(f(delivered.loc[buckets[buckets == b].index, "review"]).mean(), 2) for b in bt.index
    ]
    _t("Delivery days buckets (window, delivered): share and avg review", bt)
    lt = ws.groupby("late")["review"].agg(lambda s: round(f(s).mean(), 2)).rename("review_avg")
    lt.index = ["on time" if i == 0 else "late" for i in lt.index]
    _t("Review score: late vs on time", lt)
    rv = ws["review"].value_counts().sort_index()
    _t(
        "Review score distribution (window)",
        pd.DataFrame({"orders": rv, "pct": (rv / rv.sum() * 100).round(1)}),
    )

    # Dimensions (window)
    _t("Top 12 categories (window)", group_table(win, "cat", lk["cat"], 12))
    cat_share = group_table(win, "cat", lk["cat"])["rev_share_pct"]
    top5, top10 = cat_share.head(5).sum(), cat_share.head(10).sum()
    print(f"categories: {len(cat_share)} total · top 5 share {top5:.1f}% · top 10 {top10:.1f}%")
    _t("States (window)", group_table(win, "state", lk["state"]))
    sellers = group_table(win, "seller", lk["seller"])
    _t("Sellers (window; top-15 codes plus Other)", sellers)
    day = group_table(win, "dow").sort_index()
    day.index = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][: len(day)]
    _t("Weekday of purchase (window)", day[["orders", "revenue", "aov"]])

    # Multi-item orders: AOV under a category filter divides all item revenue in the category by orders whose
    # FIRST item is in it, so categories that are often a later item look inflated (spec risk, #3).
    cat_rev = win.groupby("cat")["price"].sum() / 100
    cat_first_rev = wfirst.groupby("cat")["price"].sum() / 100
    cat_orders = wfirst.groupby("cat").size()
    cat_rows = win.groupby("cat").size()
    gap = pd.DataFrame(
        {
            "items_per_first": (cat_rows / cat_orders).round(2),
            "aov_all_items": (cat_rev / cat_orders).round(1),
            "aov_first_item_only": (cat_first_rev / cat_orders).round(1),
        }
    )
    gap["inflation_pct"] = ((gap["aov_all_items"] / gap["aov_first_item_only"] - 1) * 100).round(1)
    top_cats = group_table(win, "cat", lk["cat"], 6).index
    gap.index = [lk["cat"][int(i)] for i in gap.index]
    _t(f"AOV under a category filter (top 6); unfiltered AOV is {head['aov']}", gap.loc[top_cats])
    multi = 1 - len(wfirst) / len(win)
    print(f"item rows that are not an order's first item: {multi * 100:.1f}% of rows (window)")
    print("\n(end of profile: aggregates only)")
