"""Rule-based insights (DECISIONS #21, #27): deterministic checks over per-month figures, no LLM.

Rules and thresholds live in config/insights.yml. Each month in the full-month window is compared with
the month before it. The output is plain text per month, so the page needs no logic, and retuning or rewording
a rule needs no code change (only a new kind of check does).
"""

from __future__ import annotations

from typing import Any

import pandas as pd

from . import config


def month_stats(
    out: pd.DataFrame, lookups: dict[str, list[str]], epoch: str, months: list[str]
) -> list[dict[str, Any]]:
    """One dict per month: revenue ($), orders, late rate, delivery days, review score, top category."""
    day = pd.to_timedelta(out["day"], unit="D") + pd.Timestamp(epoch)
    m = day.dt.to_period("M").astype(str)
    first = out["first"] == 1
    stats = []
    for ym in months:
        rows, orders = out[m == ym], out[first & (m == ym)]
        cat_rev = rows.groupby("cat")["price"].sum()
        top = lookups["cat"][int(cat_rev.idxmax())] if len(cat_rev) else None
        stats.append(
            {
                "month": ym,
                "revenue": rows["price"].sum() / 100,
                "orders": len(orders),
                "late_rate": float(orders["late"].dropna().mean()) if orders["late"].notna().any() else None,
                "deliv_days": float(orders["deliv"].dropna().mean())
                if orders["deliv"].notna().any()
                else None,
                "review": float(orders["review"].dropna().mean()) if orders["review"].notna().any() else None,
                "top_cat": top,
            }
        )
    return stats


def _label(ym: str) -> str:
    return pd.Timestamp(f"{ym}-01").strftime("%b %Y")


def _cat(c: str) -> str:
    s = c.replace("_", " ")
    return s[:1].upper() + s[1:]


def apply_rules(
    stats: list[dict[str, Any]], rules: dict[str, Any], window: list[str] | None
) -> dict[str, list[dict[str, str]]]:
    """Insights per month for every month of the window that has a previous full month. Order = rule order."""
    result: dict[str, list[dict[str, str]]] = {}
    if not window:
        return result
    names = [s["month"] for s in stats]
    lo, hi = names.index(window[0]), names.index(window[1])
    for i in range(lo + 1, hi + 1):
        cur, prev = stats[i], stats[i - 1]
        found: list[dict[str, str]] = []
        ctx = {"month": _label(cur["month"]), "prev": _label(prev["month"])}

        r = rules["revenue_move"]
        if prev["revenue"] > 0:
            pct = (cur["revenue"] - prev["revenue"]) / prev["revenue"] * 100
            if abs(pct) >= r["min_pct"]:
                up = pct > 0
                found.append(
                    {
                        "id": "revenue_move",
                        "tone": "good" if up else "bad",
                        "text": r["up" if up else "down"].format(
                            **ctx, pct=f"{abs(pct):.0f}%", value=f"${cur['revenue']:,.0f}"
                        ),
                    }
                )

        late_pp = None
        if cur["late_rate"] is not None and prev["late_rate"] is not None:
            late_pp = (cur["late_rate"] - prev["late_rate"]) * 100
        r = rules["late_spike"]
        if late_pp is not None and late_pp >= r["min_pp"]:
            found.append(
                {
                    "id": "late_spike",
                    "tone": "bad",
                    "text": r["text"].format(
                        **ctx, pp=f"{late_pp:.1f}", value=f"{cur['late_rate'] * 100:.1f}%"
                    ),
                }
            )

        r = rules["review_drop_with_late"]
        if (
            late_pp is not None
            and cur["review"] is not None
            and prev["review"] is not None
            and prev["review"] - cur["review"] >= r["min_score_drop"]
            and late_pp >= r["min_late_pp"]
        ):
            found.append(
                {
                    "id": "review_drop_with_late",
                    "tone": "bad",
                    "text": r["text"].format(
                        **ctx,
                        score=f"{cur['review']:.2f}",
                        prev_score=f"{prev['review']:.2f}",
                        pp=f"{late_pp:.1f}",
                    ),
                }
            )

        r = rules["slower_delivery"]
        if cur["deliv_days"] is not None and prev["deliv_days"] is not None:
            d = cur["deliv_days"] - prev["deliv_days"]
            if d >= r["min_days"]:
                found.append(
                    {
                        "id": "slower_delivery",
                        "tone": "bad",
                        "text": r["text"].format(
                            **ctx, days=f"{d:.1f} days", value=f"{cur['deliv_days']:.1f} days"
                        ),
                    }
                )

        r = rules["category_leader_change"]
        if cur["top_cat"] and prev["top_cat"] and cur["top_cat"] != prev["top_cat"]:
            found.append(
                {
                    "id": "category_leader_change",
                    "tone": "flat",
                    "text": r["text"].format(**ctx, cat=_cat(cur["top_cat"]), prev_cat=_cat(prev["top_cat"])),
                }
            )
        result[cur["month"]] = found
    return result


def build_insights(
    out: pd.DataFrame, lookups: dict[str, list[str]], epoch: str, mw: dict[str, Any]
) -> dict[str, Any]:
    cfg = config.insights()
    stats = month_stats(out, lookups, epoch, mw["months"])
    return {"window": mw["window"], "months": apply_rules(stats, cfg["rules"], mw["window"])}
