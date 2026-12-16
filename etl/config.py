"""Load dataset and metric config. Everything dataset-specific lives in YAML, not code."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parent.parent


def load_yaml(path: str | Path) -> dict[str, Any]:
    p = Path(path)
    if not p.is_absolute():
        p = ROOT / p
    with p.open(encoding="utf-8") as fh:
        data = yaml.safe_load(fh)
    if not isinstance(data, dict):
        raise ValueError(f"{p} must contain a mapping at the top level")
    return data


def dataset(name: str = "olist") -> dict[str, Any]:
    cfg = load_yaml(f"datasets/{name}.yml")
    for key in ("name", "grain", "publish_dir"):
        if key not in cfg:
            raise ValueError(f"datasets/{name}.yml is missing '{key}'")
    for m in cfg.get("exclude_months", []):
        if not (isinstance(m, str) and len(m) == 7 and m[4] == "-" and m[:4].isdigit() and m[5:].isdigit()):
            raise ValueError(f"datasets/{name}.yml exclude_months must be 'YYYY-MM' strings, got {m!r}")
    return cfg


def metrics() -> dict[str, Any]:
    cfg = load_yaml("config/metrics.yml")
    for key, m in cfg.items():
        missing = [f for f in ("label", "definition", "format", "better") if f not in m]
        if missing:
            raise ValueError(f"metric '{key}' is missing {missing}")
    return cfg


def insights() -> dict[str, Any]:
    cfg = load_yaml("config/insights.yml")
    rules = cfg.get("rules")
    needed = (
        "revenue_move", "late_spike", "review_drop_with_late", "slower_delivery", "category_leader_change",
    )
    if not isinstance(rules, dict) or any(k not in rules for k in needed):
        raise ValueError(f"config/insights.yml needs rules: {', '.join(needed)}")
    return cfg


def attention() -> dict[str, Any]:
    """Thresholds for the Executive summary cards (config/attention.yml); sent to the browser in meta.json."""
    cfg = load_yaml("config/attention.yml")
    needed = {
        "late": ("alert_pp", "ease_pp", "min_orders"),
        "review": ("alert_drop",),
        "revenue": ("watch_pct", "alert_pct"),
        "category": ("min_prev_share_pct", "watch_pct"),
        "seller": ("min_share_pct", "min_rise_pp", "min_late_orders"),
        "good": ("revenue_yoy_pct", "days_yoy", "review_yoy", "late_yoy_pp"),
    }
    for key in ("max_cards", "flat_pct"):
        if not isinstance(cfg.get(key), int | float):
            raise ValueError(f"config/attention.yml needs a number for '{key}'")
    for block, fields in needed.items():
        got = cfg.get(block)
        if not isinstance(got, dict) or any(not isinstance(got.get(f), int | float) for f in fields):
            raise ValueError(f"config/attention.yml block '{block}' needs numbers for: {', '.join(fields)}")
    return cfg
