#!/usr/bin/env python3
"""Write one labels file per q file from the NSDUH codebook label files.

    ./build_labels.py --codebook-2024 A.json --codebook-2025 B.json \
        [--data data/crosstab] [--filters data/labels.json] [--out data/labels] [--no-skips]

q1, q2 use the 2024 codebook; q3, q4 use the 2025 codebook.
Each output file holds one entry per column of that q file (in column order):
    { "ALCYR": { "title": ..., "variable": "ALCYR", "categories": [{code, label}] }, ... }
plus the sidebar variables (age, education, income, employment) copied from --filters.

Codebook quirks handled:
  * codebook keys are lowercase; the entries are looked up by their "variable" field
  * the codebook's "." category (skipped / not applicable) becomes code null,
    which is how the data files store those answers
  * if the data column is X and the codebook only has X+"1" (the q4 SUTUN* columns),
    that entry is used, and the output key is still X
With --no-skips the null category and skip codes (91, 94, 97, 98, 99) are left out,
so charts show only real answers (partitionTree will then refuse a variable that has them).
A code in the data with no codebook label gets a placeholder label and a warning.
"""
import argparse, json, sys
from pathlib import Path

SKIPS = {91, 94, 97, 98, 99}
YEAR = {"q1": "2024", "q2": "2024", "q3": "2025", "q4": "2025"}
FILTERS = ["age", "education", "income", "employment"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--codebook-2024", required=True)
    ap.add_argument("--codebook-2025", required=True)
    ap.add_argument("--data", default="data/crosstab")
    ap.add_argument("--filters", default="data/labels.json")
    ap.add_argument("--out", default="data/labels")
    ap.add_argument("--no-skips", action="store_true")
    a = ap.parse_args()

    books = {}
    for year, path in (("2024", a.codebook_2024), ("2025", a.codebook_2025)):
        raw = json.loads(Path(path).read_text())
        books[year] = {e["variable"]: e for e in raw.values()}
    filters = json.loads(Path(a.filters).read_text())
    out_dir = Path(a.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    problems = 0
    for q, year in YEAR.items():
        data = json.loads((Path(a.data) / f"{q}.json").read_text())
        cols = [c for c in data["rows"][0] if c != "count" and c not in FILTERS]
        used = {c: {} for c in cols}
        for r in data["rows"]:
            for c in cols:
                used[c][r[c]] = used[c].get(r[c], 0) + r["count"]

        labels = {}
        for c in cols:
            entry = books[year].get(c) or books[year].get(c + "1")
            if entry is None:
                print(f"{q}: {c} is not in the {year} codebook", file=sys.stderr); problems += 1
                continue
            cats = [{"code": None if k["code"] == "." else k["code"], "label": k["label"]}
                    for k in entry["categories"]]
            if a.no_skips:
                cats = [k for k in cats if k["code"] is not None and k["code"] not in SKIPS]
            missing = [v for v in used[c] if v not in {k["code"] for k in cats}]
            if missing and not a.no_skips:
                # the data has answers the codebook never lists: keep them, labeled as such
                for v in missing:
                    cats.append({"code": v, "label": f"(code {v} is not in the codebook)"})
                    print(f"warning: {q}: {c} has code {v} with no codebook label; added a placeholder", file=sys.stderr)
            labels[c] = {"title": entry["title"], "variable": c, "categories": cats}
        for f in FILTERS:
            labels[f] = filters[f]

        path = out_dir / f"{q}.json"
        path.write_text(json.dumps(labels, indent=2, ensure_ascii=False) + "\n")
        print(f"{path}: {len(labels)} variables from the {year} codebook")
    sys.exit(1 if problems else 0)


main()
