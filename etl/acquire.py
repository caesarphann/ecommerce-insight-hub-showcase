"""Get the dataset zip: local file (`--zip`) or the Kaggle API (`--kaggle`). Token only from the env."""

from __future__ import annotations

import os
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def kaggle_zip(slug: str) -> Iterator[Path]:
    """Download the dataset zip into a temp folder and delete it on exit (raw data is never kept, #4)."""
    cfg_dir = Path(os.environ.get("KAGGLE_CONFIG_DIR") or Path.home() / ".kaggle")
    has_env = os.environ.get("KAGGLE_API_TOKEN") or (
        os.environ.get("KAGGLE_USERNAME") and os.environ.get("KAGGLE_KEY")
    )
    has_file = any((cfg_dir / n).exists() for n in ("access_token", "kaggle.json"))  # outside the repo
    if not (has_env or has_file):
        raise SystemExit(
            "Set KAGGLE_API_TOKEN in your shell (never in a file in the repo), or use --zip <path>."
        )
    from kaggle.api.kaggle_api_extended import KaggleApi  # imported late: only needed for --kaggle

    api = KaggleApi()
    api.authenticate()
    with tempfile.TemporaryDirectory(prefix="olist-") as tmp:
        api.dataset_download_files(slug, path=tmp, unzip=False, quiet=True)
        zips = list(Path(tmp).glob("*.zip"))
        if len(zips) != 1:
            raise SystemExit("Kaggle download did not produce exactly one zip.")
        yield zips[0]
