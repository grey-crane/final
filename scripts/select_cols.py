#!/usr/bin/env python3
# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "polars>=2.2.0",
# ]
# ///
"""Build an aggregated data file for one chart.

Usage:
    ./build_chart_data.py COLUMNS DATA_FILE JSON_NAME [labels.json]
    uv run build_chart_data.py IRALCFM,IRMJFM nsduh_2024.tsv alcohol-marijuana

  COLUMNS     comma-separated NSDUH columns the chart needs, e.g. IRALCFM,IRMJFM
              (may be empty, "", for just the filter variables)
  DATA_FILE   the NSDUH tab-separated file
  JSON_NAME   output name; the file is written to data/JSON_NAME.json
  labels.json defaults to data/labels.json

Respondents are grouped by the filter variables plus COLUMNS, and each group
becomes one row with how many respondents fall in it. The output has the same
shape as data/demographics.json:

    { "total": N, "included": N,
      "rows": [ { "age": 2, "education": 3, "income": 2, "employment": 1,
                  "IRALCFM": 5, "count": 41 }, ... ] }

  total     respondents in the file
  included  respondents counted: every filter variable has a code listed in
            labels.json (the rest, refused or blank, are left out)
  rows      the filter variables under their labels.json keys (integer codes),
            then each COLUMNS column under its own NSDUH name, then count.
            In COLUMNS, whole numbers come out as integers, decimals as floats,
            anything else as text, and a blank or "." as null.

Aggregating only shrinks the file for columns with few distinct values
(categories, small counts). A column with many values, such as a weight or an
exact amount, leaves nearly one row per respondent; the script warns when that
happens.

Counts are UNWEIGHTED respondent counts (people in the sample), not
population estimates.
"""
import json
import sys
from pathlib import Path

import polars as pl

DATA_DIR = Path("data")
DEFAULT_LABELS = DATA_DIR / "labels.json"
# Files other code reads; a chart file must never overwrite them
RESERVED = {"labels.json", "demographics.json", "counts.json"}
# Warn when grouping leaves more than this share of the respondents as rows
TOO_MANY_ROWS = 0.5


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
    """Drop requested columns already in the file as filter variables; reject name clashes."""
    key_of = {raw: key for key, raw in filters.items()}
    extra = []
    for col in requested:
        if col in key_of:
            print(f'note: {col} is already in the file as "{key_of[col]}"', file=sys.stderr)
        elif col in filters or col == "count":
            sys.exit(f'column "{col}" has the same name as a key in the output '
                     f"(the filter keys and \"count\" are reserved)")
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


def aggregate(typed: pl.DataFrame, labels: dict, group_keys: list[str]) -> pl.DataFrame:
    """Respondents per combination of codes, keeping only fully labeled respondents."""
    listed = pl.all_horizontal(
        pl.col(key).is_in([c["code"] for c in spec["categories"]]).fill_null(False)
        for key, spec in labels.items()
    )
    return typed.filter(listed).group_by(group_keys).agg(pl.len().alias("count")).sort(group_keys)


def write_crosstab(path: Path, total: int, included: int, rows: list[dict]) -> None:
    # One row per line, so a rebuilt file gives a readable git diff
    body = ",\n".join("    " + json.dumps(r, allow_nan=False) for r in rows)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        f'{{\n  "total": {total},\n  "included": {included},\n  "rows": [\n{body}\n  ]\n}}\n'
        if rows else
        f'{{\n  "total": {total},\n  "included": {included},\n  "rows": []\n}}\n'
    )


def main() -> None:
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    requested = parse_columns(sys.argv[1])
    src = Path(sys.argv[2])
    out = output_path(sys.argv[3])
    labels_path = Path(sys.argv[4]) if len(sys.argv) > 4 else DEFAULT_LABELS

    labels = json.loads(labels_path.read_text())
    filters = {key: spec["variable"] for key, spec in labels.items()}     # key -> NSDUH column
    extra = split_extra(requested, filters)

    raw = read_columns(src, list(dict.fromkeys([*filters.values(), *extra])))
    typed = raw.select(
        pl.col(column).cast(pl.Int64, strict=False).alias(key) for key, column in filters.items()
    )
    if extra:
        typed = typed.with_columns([infer_type(raw[c]) for c in extra])

    cross = aggregate(typed, labels, [*filters, *extra])
    total = typed.height
    included = int(cross["count"].sum() or 0)
    write_crosstab(out, total, included, cross.to_dicts())

    print(f"{total} respondents read, {included} included "
          f"({total - included} left out for a missing or unlisted filter code)")
    print(f"Wrote {out} ({cross.height} rows, {out.stat().st_size / 1024:.0f} KB) grouped by: "
          f"{', '.join([*filters, *extra])}")
    if included and cross.height > TOO_MANY_ROWS * included:
        print(f"warning: {cross.height} rows for {included} respondents. "
              f"{', '.join(extra) or 'These columns'} has too many distinct values to aggregate; "
              f"the file will be nearly as large as one row per respondent.", file=sys.stderr)


if __name__ == "__main__":
    main()
