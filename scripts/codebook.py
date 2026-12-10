# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "pymupdf>=2.2",
# ]
# ///
#
import json
import sys

import pymupdf

def main() -> None:
    doc = pymupdf.open(sys.argv[1])
    toc = doc.get_toc()
    with open(f"{sys.argv[1]}-toc.json", "w") as f:
        json.dump(toc, f)

    with open(f"{sys.argv[1]}-text.txt", "a") as f:
        for i in range(doc.page_count):
            page = doc.load_page(i)
            f.write(page.get_text())



if __name__ == "__main__":
    main()
