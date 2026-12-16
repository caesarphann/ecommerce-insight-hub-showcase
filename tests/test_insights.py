"""One test per insight rule (DECISIONS #27): fires on a crafted pair of months, quiet otherwise."""

import json

import pytest

from etl import config
from etl.build import build, funnel_config
from etl.insights import apply_rules
from tests.fakedata import make_zip


def m(month, **kw):
    base = {
        "month": month,
        "revenue": 1000.0,
        "orders": 100,
        "late_rate": 0.05,
        "deliv_days": 10.0,
        "review": 4.2,
        "top_cat": "bed_bath_table",
    }
    return {**base, **kw}


RULES = config.insights()["rules"]


def run(prev, cur):
    out = apply_rules([prev, cur], RULES, [prev["month"], cur["month"]])
    return {i["id"]: i for i in out[cur["month"]]}


def test_quiet_when_nothing_moves():
    assert run(m("2017-03"), m("2017-04")) == {}


def test_revenue_move_up_and_down():
    up = run(m("2017-03"), m("2017-04", revenue=1250.0))["revenue_move"]
    assert up["tone"] == "good" and "rose 25%" in up["text"] and "$1,250" in up["text"]
    down = run(m("2017-03"), m("2017-04", revenue=800.0))["revenue_move"]
    assert down["tone"] == "bad" and "fell 20%" in down["text"]
    assert "revenue_move" not in run(m("2017-03"), m("2017-04", revenue=1050.0))  # 5% is below the 10% bar


def test_late_spike_needs_three_points():
    hit = run(m("2017-03"), m("2017-04", late_rate=0.09))["late_spike"]
    assert hit["tone"] == "bad" and "4.0 points" in hit["text"] and "9.0%" in hit["text"]
    assert "late_spike" not in run(m("2017-03"), m("2017-04", late_rate=0.07))


def test_review_drop_needs_late_rise_too():
    hit = run(m("2017-03"), m("2017-04", review=3.9, late_rate=0.07))
    assert "review_drop_with_late" in hit and "3.90" in hit["review_drop_with_late"]["text"]
    assert "review_drop_with_late" not in run(m("2017-03"), m("2017-04", review=3.9))  # lates did not rise
    assert "review_drop_with_late" not in run(
        m("2017-03"), m("2017-04", review=4.1, late_rate=0.07)
    )  # small drop


def test_slower_delivery():
    hit = run(m("2017-03"), m("2017-04", deliv_days=11.5))["slower_delivery"]
    assert "1.5 days longer" in hit["text"]
    assert "slower_delivery" not in run(m("2017-03"), m("2017-04", deliv_days=10.5))


def test_category_leader_change():
    hit = run(m("2017-03"), m("2017-04", top_cat="health_beauty"))["category_leader_change"]
    assert hit["tone"] == "flat" and "Health beauty" in hit["text"] and "Bed bath table" in hit["text"]


def test_missing_values_do_not_crash():
    out = run(m("2017-03", late_rate=None, review=None), m("2017-04", late_rate=None, deliv_days=None))
    assert out == {}


def test_only_window_months_get_insights():
    stats = [m("2017-01"), m("2017-02", revenue=2000.0), m("2017-03", revenue=4000.0)]
    res = apply_rules(stats, RULES, ["2017-02", "2017-03"])
    assert list(res) == ["2017-03"]  # Feb has no previous month inside the window
    assert apply_rules(stats, RULES, None) == {}


def test_build_writes_insights_and_funnel_totals(tmp_path):
    z = make_zip(tmp_path / "fake.zip")
    r = build(z, tmp_path / "out", "test")
    assert r["rows"] > 0
    meta = json.loads((tmp_path / "out" / "meta.json").read_text())
    ins = json.loads((tmp_path / "out" / "insights.json").read_text())
    t = meta["funnel_totals"]
    assert t["delivered"] + t["lost"] + t["open"] == t["ordered"] == meta["orders"]  # outcomes add up (#24)
    assert t["ordered"] >= t["approved"] >= t["shipped"] >= t["delivered"]
    assert meta["funnel"] == funnel_config()
    assert set(ins) == {"window", "months"}
    window = ins["window"]
    assert window is None or all(k > window[0] and k <= window[1] for k in ins["months"])


def test_missing_rule_fails(monkeypatch):
    monkeypatch.setattr(config, "load_yaml", lambda p: {"rules": {"revenue_move": {}}})
    with pytest.raises(ValueError):
        config.insights()
