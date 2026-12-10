#!/usr/bin/env python3
# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "polars>=2.2.0",
# ]
# ///
"""Build the data files for the NSDUH 2024 demographics charts.

Usage:
     python3 build_demographics.py nsduh_2024.tsv [labels.json] [demographics.json] [counts.json]

Defaults: data/labels.json, data/demographics.json, data/counts.json

data/labels.json says which variables to use and what each code means.
Two files are written, both with numbers only (no label text):

  demographics.json  The cross-tab behind the icicle chart, as a plain array:
                     one row per combination of codes that occurs, with how
                     many respondents fall in it. It has the same shape as the
                     files from build_chart_data.py (a row without a "count"
                     is one respondent; a row with one stands for that many).
                         [ { "age": 2, "income": 4, ..., "count": 41 }, ... ]
                     A respondent is counted when every variable has a code
                     listed in the labels file. The rest (refused, blank, ...)
                     are left out; the script prints how many.

  counts.json        Respondents per code for each variable on its own, for
                     bar charts. The percentage is out of ALL respondents.
                         { "total": N,
                           "counts": { "age": [ { "code": 1, "count": 11334, "pct": 19.33 } ] } }

Counts are UNWEIGHTED respondent counts (people in the sample), not
population estimates.
"""
import json
import sys
from pathlib import Path

import polars as pl


def load_typed(src: Path, labels: dict) -> pl.DataFrame:
    """One Int64 column per entry in the labels file, named by its key ("age", ...)."""
    columns = list(dict.fromkeys(spec["variable"] for spec in labels.values()))

    # Read only the header first, so a wrong variable name fails with a clear message
    header = pl.read_csv(src, separator="\t", n_rows=0).columns
    missing = [c for c in columns if c not in header]
    if missing:
        sys.exit(f"{src} has no column named: {', '.join(missing)}")

    df = pl.read_csv(
        src,
        separator="\t",
        columns=columns,
        infer_schema_length=0,   # read everything as strings, cast per column
        null_values=["", "."],
    )
    return df.select(
        pl.col(spec["variable"]).cast(pl.Int64, strict=False).alias(key)
        for key, spec in labels.items()
    )


def count_codes(typed: pl.DataFrame, key: str, codes: list[int]) -> list[dict]:
    """Respondents per code, for exactly the codes listed in the labels file."""
    total = typed.height
    counts = (
        typed.select(pl.col(key).alias("code"))
        .drop_nulls()
        .group_by("code")
        .agg(pl.len().alias("count"))
    )
    # Left-join onto the wanted codes so empty categories still show up as 0
    # and unexpected codes (refused, blank, ...) are dropped.
    table = (
        pl.DataFrame({"code": codes}, schema={"code": pl.Int64})
        .join(counts, on="code", how="left")
        .with_columns(pl.col("count").fill_null(0))
        .with_columns((pl.col("count") / total * 100).round(2).alias("pct"))
        .sort("code")
    )
    return table.to_dicts()


def crosstab(typed: pl.DataFrame, labels: dict) -> pl.DataFrame:
    """Respondents per combination of codes, keeping only fully labeled respondents."""
    keys = list(labels)
    listed = pl.all_horizontal(
        pl.col(key).is_in([c["code"] for c in spec["categories"]]).fill_null(False)
        for key, spec in labels.items()
    )
    return typed.filter(listed).group_by(keys).agg(pl.len().alias("count")).sort(keys)


def write_crosstab(path: Path, rows: list[dict]) -> None:
    # One row per line, so a rebuilt file gives a readable git diff
    body = ",\n".join("  " + json.dumps(r) for r in rows)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"[\n{body}\n]\n" if rows else "[]\n")


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    labels_path = Path(sys.argv[2] if len(sys.argv) > 2 else "data/labels.json")
    cross_out = Path(sys.argv[3] if len(sys.argv) > 3 else "data/demographics.json")
    counts_out = Path(sys.argv[4] if len(sys.argv) > 4 else "data/counts.json")

    labels = json.loads(labels_path.read_text())
    typed = load_typed(src, labels)
    total = typed.height

    cross = crosstab(typed, labels)
    included = int(cross["count"].sum() or 0)
    write_crosstab(cross_out, cross.to_dicts())

    counts = {
        "total": total,
        "counts": {
            key: count_codes(typed, key, [c["code"] for c in spec["categories"]])
            for key, spec in labels.items()
        },
    }
    counts_out.parent.mkdir(parents=True, exist_ok=True)
    counts_out.write_text(json.dumps(counts, indent=2) + "\n")

    print(f"{total} respondents read, {included} included in the cross-tab "
          f"({total - included} left out for a missing or unlisted code)")
    print(f"Wrote {cross_out} ({cross.height} rows) and {counts_out}")


if __name__ == "__main__":
    main()
