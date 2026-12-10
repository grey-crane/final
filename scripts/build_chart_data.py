#!/usr/bin/env python3
# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "polars>=2.2.0",
# ]
# ///
"""Build a data file with only the columns one chart needs.

Usage:
    ./build_chart_data.py COLUMNS DATA_FILE JSON_NAME [labels.json]
    uv run build_chart_data.py IRALCFM,IRMJFM nsduh_2024.tsv alcohol-marijuana

  COLUMNS     comma-separated NSDUH columns the chart needs, e.g. IRALCFM,IRMJFM
              (may be empty, "", for a file with only the filter variables)
  DATA_FILE   the NSDUH tab-separated file
  JSON_NAME   output name; the file is written to data/JSON_NAME.json
  labels.json defaults to data/labels.json

The output is a JSON array with one object per respondent. Each object has:

  - the filter variables, one per entry in labels.json, under that entry's key
    ("age", "education", "income", "employment"), as integer codes. These are
    the variables the sidebar filters on, so every chart file has them.
  - each column from COLUMNS, under its own NSDUH name. Whole numbers come out
    as integers, decimals (such as weights) as floats, anything else as text,
    and a blank or "." as null.

A respondent is kept only when every filter variable has a code listed in
labels.json, the same rule build_demographics.py uses. The number left out is
printed.

Rows are unweighted, one per person in the sample. The file grows with every
column you add, so list only what the chart uses.
"""
import json
import sys
from pathlib import Path

import polars as pl

DATA_DIR = Path("data")
DEFAULT_LABELS = DATA_DIR / "labels.json"
# Files other code reads; a chart file must never overwrite them
RESERVED = {"labels.json", "demographics.json", "counts.json"}


def parse_columns(arg: str) -> list[str]:
    """'A, B,,A' -> ['A', 'B'] (trimmed, no blanks, no repeats, order kept)."""
    return list(dict.fromkeys(c.strip() for c in arg.split(",") if c.strip()))


def output_path(name: str) -> Path:
    if not name or Path(name).name != name:
        sys.exit(f"JSON_NAME must be a plain file name, not a path: {name!r}")
    file = name if name.endswith(".json") else name + ".json"
    if file in RESERVED:
        sys.exit(f"{file} is used by the site; choose another JSON_NAME")
    return DATA_DIR / file


def split_extra(requested: list[str], filters: dict[str, str]) -> list[str]:
    """Drop requested columns that are already in the file as filter variables."""
    key_of = {raw: key for key, raw in filters.items()}
    extra = []
    for col in requested:
        if col in key_of:
            print(f'note: {col} is already in the file as "{key_of[col]}"', file=sys.stderr)
        elif col in filters:
            sys.exit(f'column "{col}" has the same name as the filter variable "{col}"; '
                     f"rename that key in the labels file")
        else:
            extra.append(col)
    return extra


def read_columns(src: Path, columns: list[str]) -> pl.DataFrame:
    """Only the wanted columns, all as text (typed afterwards, per column)."""
    # Read only the header first, so a wrong column name fails with a clear message
    header = pl.read_csv(src, separator="\t", n_rows=0).columns
    missing = [c for c in columns if c not in header]
    if missing:
        sys.exit(f"{src} has no column named: {', '.join(missing)}")
    return pl.read_csv(
        src,
        separator="\t",
        columns=columns,
        infer_schema_length=0,   # read everything as strings, cast per column
        null_values=["", "."],
    )


def infer_type(s: pl.Series) -> pl.Series:
    """Integers if every value is a whole number, else floats if numeric, else text."""
    for dtype in (pl.Int64, pl.Float64):
        cast = s.cast(dtype, strict=False)
        if cast.null_count() == s.null_count():   # nothing failed to convert
            return cast
    return s


def write_rows(path: Path, rows: list[dict]) -> None:
    # One respondent per line, so a rebuilt file gives a readable git diff
    body = ",\n".join("  " + json.dumps(r, allow_nan=False) for r in rows)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"[\n{body}\n]\n" if rows else "[]\n")


def main() -> None:
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    requested = parse_columns(sys.argv[1])
    src = Path(sys.argv[2])
    out = output_path(sys.argv[3])
    labels_path = Path(sys.argv[4]) if len(sys.argv) > 4 else DEFAULT_LABELS

    labels = json.loads(labels_path.read_text())
    filters = {key: spec["variable"] for key, spec in labels.items()}     # key -> NSDUH column
    codes = {key: [c["code"] for c in spec["categories"]] for key, spec in labels.items()}
    extra = split_extra(requested, filters)

    raw = read_columns(src, list(dict.fromkeys([*filters.values(), *extra])))
    typed = raw.select(
        pl.col(column).cast(pl.Int64, strict=False).alias(key) for key, column in filters.items()
    )
    if extra:
        typed = typed.with_columns([infer_type(raw[c]) for c in extra])

    listed = pl.all_horizontal(
        pl.col(key).is_in(codes[key]).fill_null(False) for key in filters
    )
    kept = typed.filter(listed)
    write_rows(out, kept.to_dicts())

    print(f"{typed.height} respondents read, {kept.height} written "
          f"({typed.height - kept.height} left out for a missing or unlisted filter code)")
    print(f"Wrote {out} ({out.stat().st_size / 1024:.0f} KB) with: "
          f"{', '.join([*filters, *extra])}")


if __name__ == "__main__":
    main()
