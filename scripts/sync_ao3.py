"""Read visible catalogue tabs and their hyperlinks through Google Sheets API v4."""
import json
import os
import re
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SPREADSHEET_ID = "1TF7dHTtNd4UN5vrILKiSeXvwHSebYfoJHTmxOkzxwlU"
FIELDS = ("sheets(properties(title,hidden),data(rowData(values(formattedValue,hyperlink,"
          "textFormatRuns(startIndex,format/link/uri),userEnteredValue/formulaValue))))")


def cell_value(cell):
    text = cell.get("formattedValue", "")
    url = cell.get("hyperlink", "")
    if not url:
        formula = cell.get("userEnteredValue", {}).get("formulaValue", "")
        match = re.match(r'^=HYPERLINK\(\s*"([^"]+)"', formula, re.I)
        url = match[1] if match else ""
    if url.startswith(("https://", "http://")):
        return {"text": text or url, "url": url}
    runs = cell.get("textFormatRuns", [])
    links = []
    encoded = text.encode("utf-16-le")  # Sheets indexes rich text in UTF-16 units.
    for i, run in enumerate(runs):
        target = run.get("format", {}).get("link", {}).get("uri", "")
        if target.startswith(("https://", "http://")):
            start = run.get("startIndex", 0) * 2
            end = runs[i + 1]["startIndex"] * 2 if i + 1 < len(runs) else len(encoded)
            links.append({"text": encoded[start:end].decode("utf-16-le") or target, "url": target})
    return {"text": text, "links": links} if links else text.strip()


def column_name(index):
    name = ""
    while index:
        index, digit = divmod(index - 1, 26)
        name = chr(65 + digit) + name
    return name


def export(document):
    tabs = []
    for sheet in document["sheets"]:
        props = sheet["properties"]
        if props.get("hidden"):
            continue
        rows = []
        for block in sheet.get("data", []):
            for row in block.get("rowData", []):
                cells = [cell_value(cell) for cell in row.get("values", [])]
                if any(cells):
                    rows.append(cells)
        header = rows.pop(0) if rows else []
        width = max([len(header)] + [i + 1 for row in rows for i, cell in enumerate(row) if cell])
        while width and width <= len(header) and not header[width-1] and not any(
                len(row) >= width and row[width-1] for row in rows):
            width -= 1
        columns = []
        for i in range(width):
            name = header[i] if i < len(header) else ""
            if isinstance(name, dict):
                name = name["text"]
            name = name or "Cột " + column_name(i + 1)
            while name in columns:
                name += " (" + column_name(i + 1) + ")"
            columns.append(name)
        records = [{key: cell for key, cell in zip(columns, row) if cell} for row in rows]
        tabs.append({"name": props["title"], "columns": columns, "rows": records})
    if not any(tab["rows"] for tab in tabs):
        raise ValueError("Sheet returned no visible catalogue entries")
    return tabs


def main():
    key = os.environ.get("EXCEL_API_KEY")
    if not key:
        raise SystemExit("Missing GitHub Actions secret EXCEL_API_KEY")
    url = f"https://sheets.googleapis.com/v4/spreadsheets/{SPREADSHEET_ID}?" + urlencode({"fields": FIELDS})
    try:
        with urlopen(Request(url, headers={"X-Goog-Api-Key": key}), timeout=90) as response:
            tabs = export(json.load(response))
    except HTTPError as error:
        raise SystemExit(f"Sheets API HTTP {error.code}: check Sheet sharing, spreadsheet ID, "
                         "and whether EXCEL_API_KEY is enabled for Google Sheets API.") from None
    output = Path("assets/ao3.json")
    temp = output.with_suffix(".tmp")
    temp.write_text(json.dumps(tabs, ensure_ascii=False, separators=(",", ":")) + "\n")
    temp.replace(output)
    print(f"Read {len(tabs)} tabs and {sum(len(tab['rows']) for tab in tabs)} entries")


if __name__ == "__main__":
    main()
