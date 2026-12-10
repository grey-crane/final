#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "polars>=2.2.0",
# ]
# ///
"""Wrap each respondent-level q*.json in the cross-tab format the app reads.

Usage:
    ./build_questions.py [data/q1.json data/q2.json ...] [--out data/crosstab]
    uv run build_questions.py

With no files it reads data/q*.json. Each file is the data for one chart, and it
keeps its columns and its rows. Only these things change:

  * QUESTID2 (the response id), ANALWT2_C (the survey weight) and VESTR_C / VEREP (the
    survey design columns) are dropped. --drop replaces this list.
  * Rows that are now identical become one row with a larger "count", so no respondent
    is lost: the counts add up to the number of respondents.
  * Columns that were text are numbers when every value is a whole number (q4 has
    "0" and "1" as strings). The app compares codes as numbers.
  * Each row gets a "count".

Input:  [ { "QUESTID2": 10000616, "ANALWT2_C": 1922.38, "age": 3, ... }, ... ]
Output: { "total": N, "included": N,
          "rows": [ { "age": 3, ..., "count": 41 }, ... ] }

Every column except "count" is a variable. "count" is a number of respondents in the
sample, NOT a population estimate: with the weight gone, a share computed from these
files describes the people surveyed, and no standard errors can be calculated.
Column order and row order stay as they were in the input. null stays null.
"""
import argparse
import glob
import json
import sys
from pathlib import Path

import polars as pl

DROP = ["QUESTID2", "ANALWT2_C", "VESTR_C", "VEREP"]   # response id, weight, design columns


def column_order(path: Path) -> list[str]:
    """The keys of the first record, in file order. polars returns JSON columns in any order."""
    with open(path, encoding="utf-8") as f:
        head = f.read(1_000_000).lstrip()
    first, _ = json.JSONDecoder().raw_decode(head[1:].lstrip())   # skip the opening [
    return list(first)


def read_respondents(path: Path) -> tuple[pl.DataFrame, list[str]]:
    """The records as a table, text columns of whole numbers converted to numbers."""
    # Look at every row to choose column types: q4 has columns that are null for
    # thousands of rows and then hold the strings "0" / "1".
    df = pl.read_json(path, infer_schema_length=None)
    order = [c for c in column_order(path) if c in df.columns]
    order += [c for c in df.columns if c not in order]
    df = df.select(order)

    converted = []
    for c in df.columns:
        if df[c].dtype != pl.String:
            continue
        as_number = df[c].cast(pl.Int64, strict=False)
        if as_number.null_count() > df[c].null_count():
            print(f"   {c}: has text that is not a whole number, kept as text")
        else:
            df = df.with_columns(as_number.alias(c))
            converted.append(c)
    if converted:
        print(f"   {len(converted)} text columns are numbers now: {', '.join(converted)}")
    return df, order


def write_crosstab(path: Path, total: int, rows: list[dict]) -> None:
    # One row per line, so a rebuilt file gives a readable git diff. Compact
    # separators keep these large files about as small as the input.
    body = ",\n".join("    " + json.dumps(r, separators=(",", ":")) for r in rows)
    path.write_text(
        f'{{\n  "total": {total},\n  "included": {total},\n  "rows": [\n{body}\n  ]\n}}\n',
        encoding="utf-8",
    )


def main() -> None:
    ap = argparse.ArgumentParser(description="Wrap respondent-level q*.json files in the cross-tab format.")
    ap.add_argument("files", nargs="*", help="respondent files (default: data/q*.json)")
    ap.add_argument("--out", default="data/crosstab",
                    help="output folder, same file names as the inputs (default: %(default)s)")
    ap.add_argument("--drop", default=",".join(DROP),
                    help="columns to leave out, comma separated (default: %(default)s)")
    ap.add_argument("--labels", default="data/labels.json",
                    help="if this file exists, warn about codes it does not list (default: %(default)s)")
    args = ap.parse_args()

    files = [Path(f) for f in (args.files or sorted(glob.glob("data/q*.json")))]
    if not files:
        sys.exit("No input files. Pass them as arguments, or put q*.json in data/")
    drop = [c for c in args.drop.split(",") if c]
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    labels = {}
    if Path(args.labels).exists():
        labels = json.loads(Path(args.labels).read_text(encoding="utf-8"))

    for path in files:
        if not path.exists():
            sys.exit(f"{path} not found")
        target = out_dir / path.name
        if target.resolve() == path.resolve():
            sys.exit(f"{target} is the input file. Give --out a different folder so the originals are kept.")

        print(f"{path.name}:")
        df, order = read_respondents(path)
        variables = [c for c in order if c not in drop]
        if "count" in variables:
            sys.exit(f'{path} already has a column named "count"')

        # The sidebar filters on the variables in labels.json, so check their codes are listed
        for key, spec in labels.items():
            if key not in df.columns:
                print(f"   no column named {key}: the sidebar cannot filter on it for this file")
                continue
            listed = [c["code"] for c in spec["categories"]]
            unlisted = df.filter(~pl.col(key).is_in(listed).fill_null(False)).height
            if unlisted:
                print(f"   {unlisted:,} respondents have a {key} code that {args.labels} does not list")

        rows = df.select(variables).group_by(variables, maintain_order=True).agg(pl.len().cast(pl.Int64).alias("count"))
        write_crosstab(target, df.height, rows.to_dicts())
        size = target.stat().st_size / 1e6
        print(f"   {df.height:,} respondents -> {rows.height:,} rows, {len(variables)} variables -> {target} ({size:.1f} MB)")


if __name__ == "__main__":
    main()
