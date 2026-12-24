"""Build the site's notification feed from published changes to catalogue content."""
import hashlib
import html
import json
import re
import subprocess
from functools import lru_cache
from pathlib import Path


def git(*args):
    return subprocess.check_output(["git", *args], text=True)


def plain(markup):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", markup)).split())


@lru_cache(maxsize=256)
def source(revision, path):
    result = subprocess.run(["git", "show", f"{revision}:{path}"], capture_output=True, text=True)
    return result.stdout if result.returncode == 0 else ""


def entries(markup, destinations=None):
    items = {}
    for card in re.findall(r"<article\b[^>]*>.*?</article>", markup, re.S):
        title = re.search(r"<h3\b[^>]*>(.*?)</h3>", card, re.S)
        if not title:
            continue
        name = plain(title[1])
        items[name] = name
        film = re.search(r'data-film="([a-z0-9-]+)"', card)
        if film:
            target = "ai-bl.html?film=" + film[1]
            if destinations is not None:
                destinations[name] = target
            for label in re.findall(r'>(\s*(?:Mùa \d+ · |How We Got Here · )?Tập \d+(?: · [^<]*)?)</a>', card):
                text = f"{name} · {label.strip()}"
                items[name, label.strip()] = text
                if destinations is not None:
                    destinations[text] = target
    for row in re.findall(r"<tr>(.*?)</tr>", markup, re.S):
        cells = re.findall(r"<td>(.*?)</td>", row, re.S)
        if len(cells) > 1 and (page := re.search(r'data-page="([^"]+)"', cells[1])):
            title = plain(cells[1].split("<button")[0]) or plain(cells[-1])
            if title:
                items[page[1].rstrip("/").split("/")[-1][-32:]] = title
    return items


def main():
    feed = []
    paths = ["*.html", "assets/replay-data.js", "assets/music.js", "assets/ao3.json"]
    history = git("log", "--first-parent", "-60", "--format=%H %ct", "--", *paths)
    for line in history.splitlines():
        commit, timestamp = line.split()
        changes = git("diff-tree", "--no-commit-id", "--name-only", "-r", commit).splitlines()
        pages = {p for p in changes if "/" not in p and p.endswith(".html")}
        related = {}
        for path in changes:
            if path == "assets/ao3.json":
                related["ao3.html"] = True
                pages.add("ao3.html")
            elif path.startswith("assets/lofter/") or path in paths[1:]:
                page = "lofter.html" if path.startswith("assets/lofter/") else "music.html"
                related[page] = True
                pages.add(page)
        for page in sorted(pages):
            new = source(commit, page)
            title = re.search(r"<title>(.*?)</title>", new, re.S)
            if not title:
                continue
            section = plain(title[1]).split(" — ")[0]
            def content(markup):
                match = re.search(r"<main\b[^>]*>(.*?)</main>", markup, re.S)
                return match[1] if match else ""
            before = content(source(commit + "^", page))
            after = content(new)
            destinations = {}
            old_items, new_items = entries(before), entries(after, destinations)
            additions = new_items.keys() - old_items.keys()
            labels = [label for key, label in new_items.items() if key in additions
                      and not (isinstance(key, tuple) and key[0] in additions)]
            if not labels and (page in related or plain(before) != plain(after) or
                               re.findall(r'href="([^"]+)"', before) != re.findall(r'href="([^"]+)"', after)):
                labels = ["Đã cập nhật nội dung"]
            for label in dict.fromkeys(labels):
                uid = hashlib.sha256(f"{commit}/{page}/{label}".encode()).hexdigest()[:24]
                feed.append(dict(id=uid, time=int(timestamp), page=destinations.get(label, page), section=section, text=label))
        if len(feed) >= 50:
            break
    Path("assets/updates.json").write_text(json.dumps(feed[:50], ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
