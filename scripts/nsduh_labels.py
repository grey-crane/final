#!/usr/bin/env python3
"""Build a labels.json from an NSDUH codebook text file (the *-text.txt extracted from the PDF).

Output format (one entry per variable, same shape as the labels.json you supplied):

    {
      "catag6": {
        "title": "RC-AGE CATEGORY RECODE (6 LEVELS)",
        "variable": "CATAG6",
        "categories": [ {"code": 1, "label": "12-17 Years Old"}, ... ]
      },
      ...
    }

Usage:
    python3 nsduh_labels.py NSDUH-2025-...-text.txt                 # writes <input stem>-labels.json next to the input
    python3 nsduh_labels.py a-text.txt b-text.txt -o outdir/        # several files, output into outdir/
    python3 nsduh_labels.py a-text.txt --only CATAG6 INCOME         # restrict to some variables

Notes on the output
  * "title" is the variable description printed on the codebook's "Len : N  <description>" line.
  * "label" is the codebook's category text, exactly as printed (trailing dot leaders removed).
  * "code" is an int when the codebook code is an integer (1, 2, 99 ...). Anything else is kept as a
    string: "." (missing/unknown), "RANGE" (continuous range, label is e.g. "1 - 30"), "C"/"O" (letter
    codes), decimals such as "99.9", and "" (a blank code, e.g. GQTYPE2 "Not a Group Quarter").
  * Variables with no value labels in the codebook (IDs, weights ...) get "categories": [].
"""
import argparse
import json
import re
import sys
from pathlib import Path

LEN_RE = re.compile(r"^Len\s*:\s*\d+\s*(.*)$")
NAME_RE = re.compile(r"[A-Z][A-Z0-9_]*")
# "<code> = <label> ......"  (code may be empty, e.g. "= Not a Group Quarter ....")
CAT_RE = re.compile(r"^\s*(\S*?)\s*=\s*(.*?)\s*\.{2,}\s*$")
CAT_START_RE = re.compile(r"^\s*(?:\S{1,10})?\s*=\s")
NUM_RE = re.compile(r"^[\d,\.]+$")          # Freq / Pct lines
DEP_RE = re.compile(r"^\([A-Z0-9_, ]+\)$")  # "(AGE3, IRWRKSTAT)" source-variable lines
SKIP_RE = re.compile(r"^(Freq|Pct)$")


def parse_code(raw):
    return int(raw) if re.fullmatch(r"\d+", raw) else raw


def parse_codebook(path):
    lines = Path(path).read_text(encoding="utf-8", errors="replace").splitlines()

    heads = []  # (line index of "Len :", variable name, title)
    for i, line in enumerate(lines):
        m = LEN_RE.match(line)
        if not m:
            continue
        j = i - 1
        while j >= 0 and not lines[j].strip():
            j -= 1
        name = lines[j].strip()
        if NAME_RE.fullmatch(name):
            heads.append((i, name, " ".join(m.group(1).split())))

    result = {}
    for k, (i, name, title) in enumerate(heads):
        end = heads[k + 1][0] - 1 if k + 1 < len(heads) else len(lines)
        cats = []
        for line in lines[i + 1:end]:
            # last variable: stop where the index starts
            if k + 1 == len(heads) and line.strip() == "INDEX":
                break
            m = CAT_RE.match(line)
            if m and CAT_START_RE.match(line):
                cats.append({"code": parse_code(m.group(1)), "label": " ".join(m.group(2).split())})
        result[name.lower()] = {"title": title, "variable": name, "categories": cats}
    return result


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="+", help="codebook *-text.txt file(s)")
    ap.add_argument("-o", "--outdir", help="output directory (default: next to each input)")
    ap.add_argument("--only", nargs="+", metavar="VAR", help="only include these variable names")
    args = ap.parse_args()

    for inp in args.inputs:
        p = Path(inp)
        labels = parse_codebook(p)
        if args.only:
            want = {v.lower() for v in args.only}
            missing = want - labels.keys()
            if missing:
                print(f"warning: not found in {p.name}: {sorted(missing)}", file=sys.stderr)
            labels = {k: v for k, v in labels.items() if k in want}
        stem = re.sub(r"(\.pdf)?-text$", "", p.stem, flags=re.I)
        out = Path(args.outdir or p.parent) / f"{stem}-labels.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(labels, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        n_cat = sum(len(v["categories"]) for v in labels.values())
        print(f"{p.name}: {len(labels)} variables, {n_cat} category labels -> {out}")


if __name__ == "__main__":
    main()
