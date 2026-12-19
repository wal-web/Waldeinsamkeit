"""Refresh the public reading tables from their two Notion data sources."""
import json
import os
import re
import time
import unicodedata
from html import escape
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import UUID

PUBLIC = "https://chartreuse-bicycle-8ff.notion.site/"
COLS = ["Duration", "Title việt hoá", "Dịch?", "Rate", "Ship", "Author",
        "Gender", "World", "Nguồn", "Notes/My Thoughts", "Title trung"]
FILES = Path("assets/lofter")


def request(path, payload=None):
    headers = {"Authorization": "Bearer " + os.environ["NOTION_TOKEN"],
               "Notion-Version": "2025-09-03", "Content-Type": "application/json"}
    req = Request("https://api.notion.com/v1/" + path, headers=headers,
                  data=None if payload is None else json.dumps(payload).encode())
    for attempt in range(5):
        time.sleep(0.36)
        try:
            with urlopen(req, timeout=60) as response:
                return json.load(response)
        except HTTPError as exc:
            if attempt == 4 or exc.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(max(2 ** attempt, int(exc.headers.get("Retry-After", "1"))))


def items(path, query=False):
    params = {"page_size": 100}
    while True:
        page = request(path, params) if query else request(path + "?" + urlencode(params))
        yield from page["results"]
        if not page["has_more"]:
            return
        params["start_cursor"] = page["next_cursor"]


def link(url, label):
    if url and urlsplit(url).scheme in ("https", "http"):
        return f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">{label}</a>'
    return label


def rich(parts):
    output = []
    for part in parts:
        text = escape(part["plain_text"]).replace("\n", "<br>")
        for key, tag in (("bold", "b"), ("italic", "i"), ("strikethrough", "s"),
                         ("underline", "u"), ("code", "code")):
            if part.get("annotations", {}).get(key):
                text = f"<{tag}>{text}</{tag}>"
        output.append(link(part.get("href"), text))
    return "".join(output)


def cell(prop):
    kind = prop["type"]
    value = prop[kind]
    if kind in ("rich_text", "title"):
        return rich(value)
    if kind in ("select", "multi_select", "status"):
        tags = value if isinstance(value, list) else [value] if value else []
        return " ".join(f'<span class="pill {escape(t["color"])}">{escape(t["name"])}</span>' for t in tags)
    if kind == "url":
        return link(value, escape(value or ""))
    if kind in ("number", "checkbox"):
        return escape(str(value)) if value is not None else ""
    raise ValueError("Unsupported Notion property: " + kind)


def blocks(parent):
    result = []
    for block in items(f"blocks/{parent}/children"):
        kind = block["type"]
        data = block[kind]
        text = rich(data.get("rich_text", []))
        nested = blocks(block["id"]) if block["has_children"] and kind != "child_page" else ""
        tag = {"paragraph": "p", "heading_1": "h2", "heading_2": "h3", "heading_3": "h4",
               "quote": "blockquote", "callout": "aside", "code": "pre",
               "bulleted_list_item": "li", "numbered_list_item": "li"}.get(kind)
        anchor = escape(block["id"])
        if tag:
            result.append(f'<{tag} id="{anchor}">{text}</{tag}>' + nested)
        elif kind == "divider":
            result.append("<hr>")
        elif kind in ("bookmark", "embed", "link_preview"):
            result.append(link(data["url"], rich(data.get("caption", [])) or escape(data["url"])))
        elif kind == "file":
            # Hosted download URLs expire. Link to the attachment on the published page.
            attachment = data.get("external", {}).get("url") or (
                PUBLIC + UUID(parent).hex + "#" + UUID(anchor).hex
            )
            label = rich(data.get("caption", [])) or escape(data.get("name") or "Mở tệp đính kèm")
            result.append(link(attachment, label))
        elif kind == "child_page":
            result.append(link(PUBLIC + UUID(anchor).hex, escape(data["title"])))
        elif kind == "toggle":
            result.append(f"<details><summary>{text}</summary>{nested}</details>")
        elif kind in ("column", "column_list", "synced_block"):
            result.append(nested)
        elif kind == "table_of_contents":
            continue
        else:
            raise ValueError(f"Unsupported reader block {kind} on {parent}")
    return "\n".join(result)


def norm(label):
    return unicodedata.normalize("NFC", label.strip()).casefold()


def render(page, readers):
    uid = UUID(page["id"])
    props = {norm(k): v for k, v in page["properties"].items()}
    values = [cell(props[norm(k)]) for k in COLS]
    content = blocks(str(uid))
    attrs = f'data-page="{PUBLIC}{uid.hex}"'
    caption = "Mở rộng"
    if content.strip():
        name = f"{uid}.html"
        title = escape("".join(p["plain_text"] for p in props[norm(COLS[1])]["title"]))
        readers[name] = ('<!doctype html><html lang="vi"><meta charset="utf-8">'
                         '<meta name="viewport" content="width=device-width, initial-scale=1">'
                         f'<title>{title}</title><link rel="stylesheet" href="../reader.css">'
                         f'<body><article>{content}</article></body></html>')
        attrs += f' data-reader="assets/lofter/{name}"'
        caption = "Mở bản dịch"
    values[1] += f'<button type="button" class="expand" {attrs} aria-haspopup="dialog">{caption} ↗</button>'
    return "<tr>" + "".join(f"<td>{v}</td>" for v in values) + "</tr>"


def main():
    path = Path("lofter.html")
    source = path.read_text()
    tables = list(re.finditer(r'(<tbody(?: data-source-id="[0-9a-f-]+")?>)(.*?)(</tbody>)', source, re.S))
    if len(tables) != 2:
        raise ValueError("Expected the HAIKYUU and JJK tables")
    readers = {}
    for env, match in reversed(list(zip(("HAIKYUU_SOURCE_ID", "JJK_SOURCE_ID"), tables))):
        # Resolve from a known row on first use; explicit source IDs also support empty tables.
        source_id = os.environ.get(env)
        stored = re.search(r'data-source-id="([0-9a-f-]+)"', match[1])
        if not source_id and stored:
            source_id = stored[1]
        if not source_id:
            seed = re.search(r'data-page="[^"]*/([0-9a-f]{32})"', match[2])
            source_id = request(f"pages/{seed[1]}")["parent"]["data_source_id"]
        pages = list(items(f"data_sources/{UUID(source_id)}/query", query=True))
        old_order = re.findall(r'data-page="[^"]*/([0-9a-f]{32})"', match[2])
        order = {value: i for i, value in enumerate(old_order)}
        pages.sort(key=lambda p: (order.get(UUID(p["id"]).hex, len(order)), p["created_time"], p["id"]))
        rows = "\n".join(render(page, readers) for page in pages)
        source = source[:match.start(1)] + f'<tbody data-source-id="{UUID(source_id)}">' + rows + source[match.end(2):]
    for name, content in readers.items():
        (FILES / name).write_text(content)
    path.write_text(source)


if __name__ == "__main__":
    main()
