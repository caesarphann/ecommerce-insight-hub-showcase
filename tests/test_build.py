import json

import pandas as pd
import pytest

from etl import config
from etl.__main__ import main
from etl.build import build, month_window, read_zip, transform
from etl.schema import ORDER_LEVEL
from tests.fakedata import make_zip


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    z = make_zip(tmp_path_factory.mktemp("raw") / "fake.zip")
    cfg = {**config.dataset(), "exclude_months": []}  # raw transform; exclusion has its own test below
    out, lookups = transform(read_zip(z, cfg), cfg)
    return z, cfg, out, lookups


def test_grain_and_first_rows(built):
    z, cfg, out, _ = built
    frames = read_zip(z, cfg)
    assert len(out) == len(frames["items"])
    orders_with_items = frames["items"]["order_id"].nunique()
    assert int(out["first"].sum()) == orders_with_items  # Orders = count of first rows


def test_order_level_only_on_first_rows(built):
    out = built[2]
    later = out[out["first"] == 0]
    assert later[ORDER_LEVEL].isna().all().all()
    assert out.loc[out["first"] == 1, "stage"].notna().all()


def test_money_in_cents_and_reconciles(built):
    z, cfg, out, _ = built
    items = read_zip(z, cfg)["items"]
    assert out["price"].sum() == round(items["price"].astype(float).sum() * 100)
    assert out["freight"].sum() == round(items["freight_value"].astype(float).sum() * 100)


def test_late_and_delivery_days(built):
    out = built[2]
    delivered = out[(out["first"] == 1) & out["deliv"].notna()]
    assert (delivered["deliv"] >= 3).all()
    assert set(delivered["late"].dropna().unique()) <= {0, 1}
    assert out.loc[out["deliv"].isna() & (out["first"] == 1), "late"].isna().all()


def test_latest_review_wins(built):
    z, cfg, _, _ = built
    fr = read_zip(z, cfg)
    oid = fr["items"]["order_id"].iloc[0]
    fr["orders"] = fr["orders"][fr["orders"]["order_id"] == oid]
    fr["items"] = fr["items"][fr["items"]["order_id"] == oid]
    fr["reviews"] = pd.DataFrame(
        {
            "order_id": [oid, oid],
            "review_score": ["5", "2"],
            "review_creation_date": ["2018-01-01 00:00:00", "2018-02-01 00:00:00"],
        }
    )
    out, _ = transform(fr, cfg)
    assert out.loc[out["first"] == 1, "review"].iloc[0] == 2


def test_sellers_are_codes_only(built):
    _, cfg, out, lookups = built
    assert len(lookups["seller"]) == cfg["seller_top_n"] + 1
    assert lookups["seller"][-1] == cfg["other_seller_label"]
    assert not any(s.startswith("s0") for s in lookups["seller"])
    assert out["seller"].max() == cfg["seller_top_n"]  # 20 fake sellers -> some are "Other"


def test_categories_translated_with_unknown_last(built):
    lookups = built[3]
    assert "health_beauty" in lookups["cat"]
    assert lookups["cat"][-1] == "Unknown"
    assert "sem_traducao" in lookups["cat"]  # untranslated names are kept, not dropped


def test_month_window_excludes_sparse_edges(built):
    _, cfg, out, _ = built
    mw = month_window(out, cfg)
    assert mw["months"][0] == "2016-09" and mw["partial"][0] is True
    assert mw["months"][-1] == "2018-10" and mw["partial"][-1] is True
    assert mw["window"] == ["2017-01", "2018-06"]


def test_unknown_status_fails(built, tmp_path):
    z, cfg, _, _ = built
    fr = read_zip(z, cfg)
    fr["orders"].loc[0, "order_status"] = "teleported"
    with pytest.raises(ValueError, match="teleported"):
        transform(fr, cfg)


def test_missing_file_fails(tmp_path):
    import zipfile

    bad = tmp_path / "bad.zip"
    with zipfile.ZipFile(bad, "w") as zf:
        zf.writestr("other.csv", "a\n1\n")
    with pytest.raises(FileNotFoundError):
        read_zip(bad, config.dataset())


def test_build_outputs_and_no_ids(built, tmp_path):
    z = built[0]
    rep = build(z, tmp_path, "test")
    data = json.loads((tmp_path / "orders.json").read_text())
    meta = json.loads((tmp_path / "meta.json").read_text())
    assert data["n"] == rep["rows"] == meta["rows"]
    assert "CC BY-NC-SA 4.0" in data["license"]
    assert set(data["cols"]) == {
        "day",
        "cat",
        "state",
        "seller",
        "status",
        "price",
        "freight",
        "first",
        "deliv",
        "late",
        "review",
        "stage",
        "repeat",
        "appr",
        "ship",
        "hour",
        "cust",
        "pay",
        "npay",
        "paid",
        "inst",
        "est",
        "wt",
        "vol",
        "dist",
    }
    blob = (tmp_path / "orders.json").read_text() + (tmp_path / "meta.json").read_text()
    for needle in ("o1", '"c1"', '"u1"', "s001", "p1", "geolocation", "01000"):
        assert f'"{needle}"' not in blob
    assert meta["revenue_cents"] == sum(data["cols"]["price"])
    assert meta["metrics"]["revenue"]["label"] == "Revenue"


def test_cli_build_zip_and_delete(built, tmp_path, capsys):
    z = tmp_path / "copy.zip"
    z.write_bytes(built[0].read_bytes())
    out = tmp_path / "out"
    assert main(["build", "--zip", str(z), "--out", str(out), "--delete-zip"]) == 0
    assert not z.exists() and (out / "orders.json").exists()
    assert "zip deleted" in capsys.readouterr().out


def test_kaggle_needs_a_token(monkeypatch, tmp_path):
    from etl.acquire import kaggle_zip

    monkeypatch.setenv("KAGGLE_CONFIG_DIR", str(tmp_path))  # empty folder: no saved token
    for k in ("KAGGLE_API_TOKEN", "KAGGLE_USERNAME", "KAGGLE_KEY"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(SystemExit, match="KAGGLE_API_TOKEN"), kaggle_zip("x/y"):
        pass


def test_date_math_sanity():
    assert (pd.Timestamp("2017-01-01") - pd.Timestamp(config.dataset()["epoch"])).days == 366


def test_profile_prints_aggregates_only(built, tmp_path, capsys):
    from etl.profile import run

    build(built[0], tmp_path, "test")
    run(tmp_path)
    out = capsys.readouterr().out
    assert "Window headline numbers" in out and "aggregates only" in out
    assert "seller_id" not in out and "order_id" not in out


def test_repeat_flag_marks_later_order_of_same_customer(built):
    out = built[2] if len(built) > 2 else None
    assert out is not None
    first = out[out["first"] == 1]
    assert first["repeat"].isin([0, 1]).all()
    assert 0 < first["repeat"].mean() < 1  # some repeat, some not
    # In the fixture customers pair up (u{i//2}), so repeat orders can be at most half of all orders.
    assert first["repeat"].sum() <= len(first) / 2 + 10  # a pair whose first order has no items counts too


def test_approval_and_ship_days_and_data_end(built):
    from etl.build import data_end_day

    out = built[2]
    first = out[out["first"] == 1]
    assert (first["appr"].dropna() >= 0).all()
    assert (first["ship"].dropna() >= first["appr"].dropna().min()).all()
    delivered = first[first["deliv"].notna()]
    assert (delivered["ship"] <= delivered["deliv"]).all()  # fake data: pick-up before delivery
    assert data_end_day(out) >= int((first["day"] + first["deliv"].fillna(0)).max())


def test_excluded_months_are_gone_but_repeat_flag_still_sees_them(built):
    import pandas as pd

    z = built[0]
    cfg = config.dataset()
    assert "2016-09" in cfg["exclude_months"]
    kept, _ = transform(read_zip(z, cfg), cfg)
    all_out = built[2]
    month = (pd.Timestamp(cfg["epoch"]) + pd.to_timedelta(kept["day"], unit="D")).dt.strftime("%Y-%m")
    assert not month.isin(cfg["exclude_months"]).any()
    assert len(kept) < len(all_out) and int(kept["first"].sum()) < int(all_out["first"].sum())
    assert kept["price"].sum() < all_out["price"].sum()


def test_bad_exclude_month_fails(monkeypatch):
    real = config.load_yaml
    monkeypatch.setattr(config, "load_yaml", lambda p: {**real(p), "exclude_months": ["2016-9"]})
    with pytest.raises(ValueError, match="exclude_months"):
        config.dataset()


def test_export_csv_decodes_codes_and_keeps_every_row(built, tmp_path):
    from etl.export import COLUMNS, export_csv

    rep = build(built[0], tmp_path / "data", "test")
    dest = tmp_path / "x" / "orders.csv"
    n = export_csv(tmp_path / "data", dest)
    df = pd.read_csv(dest, encoding="utf-8-sig")
    assert n == rep["rows"] == len(df)
    assert list(df.columns) == COLUMNS
    assert df["first_item_of_order"].sum() == rep["orders"]
    raw = json.loads((tmp_path / "data" / "orders.json").read_text())["cols"]
    assert abs(df["price"].sum() - sum(raw["price"]) / 100) < 0.01
    assert set(df["order_status"]) <= set(config.dataset()["statuses"])
    assert df["seller"].str.startswith(("Seller", "Other")).all()  # codes only, no real seller ids


def test_hour_and_estimate(built):
    out = built[2]
    first = out[out["first"] == 1]
    assert first["hour"].between(0, 23).all() and first["hour"].nunique() > 10
    assert first["est"].between(10, 25).all()  # fake promise is 10 to 24 days after the purchase day, +-1


def test_customer_code_matches_repeat_flag(built):
    first = built[2][built[2]["first"] == 1]
    per_person = first.groupby("cust")["repeat"].agg(["count", "sum"])
    # Each person has one non-repeat order, unless that first order has no items and so is not in the table.
    assert per_person["sum"].between(per_person["count"] - 1, per_person["count"]).all()
    assert first["cust"].max() < first["cust"].nunique() + 1


def test_payments_one_row_per_order_and_total_reconciles(built):
    from etl.build import payments_per_order

    z, cfg, out, lookups = built
    raw = read_zip(z, cfg)["payments"]
    agg = payments_per_order(raw, cfg["payment_types"])
    assert agg["order_id"].is_unique  # no fan-out
    assert int(agg["paid"].sum()) == round(raw["payment_value"].astype(float).sum() * 100) or abs(
        int(agg["paid"].sum()) - raw["payment_value"].astype(float).sum() * 100
    ) < len(agg)  # rounding per order only
    first = out[out["first"] == 1]
    assert first["paid"].notna().sum() < len(first)  # some orders have no payment rows
    assert first["npay"].dropna().isin([1, 2]).all() and (first["inst"].dropna() >= 1).all()
    assert set(first["pay"].dropna().unique()) <= set(range(len(lookups["pay"])))
    assert lookups["pay"][int(first["pay"].dropna().iloc[0])] in cfg["payment_types"]


def test_main_payment_is_largest(built):
    from etl.build import payments_per_order

    raw = pd.DataFrame(
        {
            "order_id": ["a", "a", "b"],
            "payment_sequential": ["1", "2", "1"],
            "payment_type": ["voucher", "credit_card", "boleto"],
            "payment_installments": ["1", "6", "1"],
            "payment_value": ["20.00", "80.00", "50.00"],
        }
    )
    types = ["credit_card", "boleto", "voucher", "debit_card", "not_defined"]
    agg = payments_per_order(raw, types).set_index("order_id")
    assert agg.loc["a", "pay"] == 0 and agg.loc["a", "npay"] == 2
    assert agg.loc["a", "paid"] == 10000 and agg.loc["a", "inst"] == 6
    assert agg.loc["b", "pay"] == 1


def test_unknown_payment_type_fails():
    from etl.build import payments_per_order

    raw = pd.DataFrame(
        {
            "order_id": ["a"],
            "payment_sequential": ["1"],
            "payment_type": ["cheque"],
            "payment_installments": ["1"],
            "payment_value": ["5"],
        }
    )
    with pytest.raises(ValueError, match="cheque"):
        payments_per_order(raw, ["credit_card"])


def test_product_size_and_distance(built):
    out = built[2]
    assert out["wt"].notna().any() and out["wt"].isna().any()  # some products have no weight
    assert (out["vol"].dropna() == 3000).all()  # 20 x 10 x 15 cm in the fixture
    assert out["dist"].notna().any() and out["dist"].isna().any()  # one zip has no coordinates
    assert (out["dist"].dropna() >= 0).all() and out["dist"].max() < 4500  # inside Brazil
    assert (out["dist"].dropna() == 0).any()  # same prefix -> 0 km


def test_distance_known_pair():
    from etl.build import zip_distance_km

    geo = pd.DataFrame(
        {
            "geolocation_zip_code_prefix": ["1", "2"],
            "geolocation_lat": ["-23.55", "-22.91"],
            "geolocation_lng": ["-46.63", "-43.17"],
        }
    )
    d = zip_distance_km(pd.Series(["1", "2", "9"]), pd.Series(["2", "2", "1"]), geo)
    assert 355 <= d.iloc[0] <= 365  # Sao Paulo to Rio de Janeiro
    assert d.iloc[1] == 0 and pd.isna(d.iloc[2])


def test_size_budget(built, tmp_path):
    rep = build(built[0], tmp_path, "test")
    assert rep["gzip_bytes"] / rep["rows"] < 40  # bytes gzipped per row; 100k real rows must stay near 4 MB
