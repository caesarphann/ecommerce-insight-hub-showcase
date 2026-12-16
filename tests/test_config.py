import pytest

from etl import config
from etl.__main__ import main


def test_dataset_and_metrics_load():
    assert config.dataset()["grain"] == "order_item"
    assert {"revenue", "orders"} <= set(config.metrics())


def test_check_command_runs(capsys):
    assert main(["check"]) == 0
    assert "olist" in capsys.readouterr().out


def test_metric_missing_field_is_rejected(tmp_path, monkeypatch):
    bad = tmp_path / "metrics.yml"
    bad.write_text("revenue:\n  label: Revenue\n")
    monkeypatch.setattr(config, "load_yaml", lambda _p: config.yaml.safe_load(bad.read_text()))
    with pytest.raises(ValueError):
        config.metrics()


def test_kpi_list_is_the_six_approved_tiles():
    kpis = list(config.metrics())[:6]
    assert kpis == ["revenue", "orders", "aov", "late_rate", "deliv_days", "review_score"]
    assert config.metrics()["late_rate"]["better"] == "lower"


def test_funnel_steps_lost_and_quality():
    f = config.load_yaml("config/funnel.yml")
    assert [s["name"] for s in f["steps"]] == ["Ordered", "Approved", "Shipped", "Delivered"]
    assert f["lost"] == ["canceled", "unavailable"]
    assert [q["name"] for q in f["quality"]] == ["On time", "Rated 4-5"]


def test_attention_config_loads_and_travels_in_meta(tmp_path):
    from etl.build import build
    from tests.fakedata import make_zip

    a = config.attention()
    assert a["late"]["alert_pp"] > 0 and a["max_cards"] >= 3
    build(make_zip(tmp_path / "f.zip", n_orders=200), tmp_path / "out", "test")
    import json

    meta = json.loads((tmp_path / "out" / "meta.json").read_text())
    assert meta["attention"] == a


def test_attention_config_missing_block_is_rejected(monkeypatch):
    monkeypatch.setattr(config, "load_yaml", lambda _p: {"max_cards": 6, "flat_pct": 0.5})
    with pytest.raises(ValueError):
        config.attention()
