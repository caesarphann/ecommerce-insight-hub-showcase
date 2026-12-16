"""CLI entry point: `python -m etl <command>`.

  check    validate the YAML config
  profile  print aggregate-only stats from orders.json + meta.json (Milestone 3)
  export   write the built data as one CSV for Excel (exports/orders.csv)
  build    turn the Olist zip into src/data/orders.json + meta.json + insights.json (--zip <path> or --kaggle)
"""
from __future__ import annotations

import argparse
from pathlib import Path

from . import config


def cmd_check(_: argparse.Namespace) -> int:
    ds = config.dataset()
    print(f"dataset {ds['name']}: grain {ds['grain']}; metrics: {len(config.metrics())}")
    return 0


def cmd_build(a: argparse.Namespace) -> int:
    from .acquire import kaggle_zip
    from .build import build

    ds = config.dataset()
    out_dir = Path(a.out) if a.out else config.ROOT / ds["publish_dir"]
    if a.zip:
        r = build(Path(a.zip), out_dir, "local zip")
        if a.delete_zip:
            Path(a.zip).unlink()
    else:
        with kaggle_zip(ds["kaggle_slug"]) as z:
            r = build(z, out_dir, "kaggle api")
    print(f"rows {r['rows']:,} · orders {r['orders']:,} · orders.json {r['bytes']/1e6:.2f} MB "
          f"({r['gzip_bytes']/1e6:.2f} MB gzipped)")
    print(f"full-month window {r['window']} · partial months {r['partial_months']}")
    zipped = " · zip deleted" if a.delete_zip else ""
    print(f"wrote {out_dir}/orders.json, meta.json and insights.json{zipped}")
    return 0


def cmd_profile(a: argparse.Namespace) -> int:
    from .profile import run

    run(Path(a.src) if a.src else config.ROOT / config.dataset()["publish_dir"])
    return 0


def cmd_export(a: argparse.Namespace) -> int:
    from .export import export_csv

    src = Path(a.src) if a.src else config.ROOT / config.dataset()["publish_dir"]
    dest = Path(a.out) if a.out else config.ROOT / "exports" / "orders.csv"
    n = export_csv(src, dest)
    print(f"wrote {n:,} rows to {dest}")
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m etl", description="Insight Hub pipeline")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="validate the YAML config").set_defaults(fn=cmd_check)
    b = sub.add_parser("build", help="build orders.json and meta.json")
    src = b.add_mutually_exclusive_group(required=True)
    src.add_argument("--zip", help="path to the downloaded dataset zip")
    src.add_argument("--kaggle", action="store_true", help="download via the Kaggle API (token from env)")
    b.add_argument("--out", help="output folder (default: publish_dir from datasets/olist.yml)")
    b.add_argument("--delete-zip", action="store_true", help="delete the local --zip after a good build")
    b.set_defaults(fn=cmd_build)
    pr = sub.add_parser("profile", help="print aggregate-only stats (safe to paste)")
    pr.add_argument("--src", help="folder holding orders.json and meta.json (default: publish_dir)")
    pr.set_defaults(fn=cmd_profile)
    ex = sub.add_parser("export", help="write the built data as one CSV for Excel")
    ex.add_argument("--src", help="folder holding orders.json and meta.json (default: publish_dir)")
    ex.add_argument("--out", help="CSV path (default: exports/orders.csv, git-ignored)")
    ex.set_defaults(fn=cmd_export)
    args = p.parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":
    raise SystemExit(main())
