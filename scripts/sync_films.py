"""Append clearly numbered public episodes from the creators linked on the AI BL page."""
import argparse
import html
import json
import re
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from html.parser import HTMLParser
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

CARD = re.compile(r'<article class="entry-card" data-film="([^"]+)"[^>]*>.*?</article>', re.S)
NAMES = {
    "mark": r"\bmark\b|표적",
    "offrame": r"\boff\s*frame\b",
    "brake-one": r"\bbrake\s*one\b",
    "the-return": r"\bthe return\b",
    "friends-with-benefits": r"\bfriends with benefits\b",
    "morak": r"큰놈을\s*들였다",
    "close-quarters": r"\bclose quarters\b",
    "motorbike": r"\bmotorbike\b",
}
EXTRA = re.compile(r'trailer|teaser|behind.the.scenes|\bost\b|soundtrack|clip|compilation|recap|preview|bonus|special|interview|highlight|มิวสิค|예고|몰아보기|통합본|비하인드|외전|ngoại truyện|bản gộp|untold stories|prologue', re.I)
NUMBER = re.compile(r'(?:\b(?:episode|ep|tập)\s*[.#:-]?\s*0*(\d{1,3})\b|(?<!\d)(\d{1,3})\s*화)', re.I)
SEASON = re.compile(r'\b(?:season|s)\s*(\d+)\b', re.I)


def youtube_api(resource, params):
    key = os.environ.get("YOUTUBE_API_KEY")
    if not key:
        raise ValueError("Missing YOUTUBE_API_KEY")
    request = Request("https://www.googleapis.com/youtube/v3/" + resource + "?" + urlencode(params),
                      headers={"X-Goog-Api-Key": key})
    try:
        with urlopen(request, timeout=18) as response:
            return json.load(response)
    except HTTPError as error:
        raise RuntimeError(f"YouTube {resource}: HTTP {error.code}") from error


def fetch(url):
    path = urlsplit(url).path.strip("/")
    if path.startswith("@"):
        lookup = {"forHandle": path}
    elif path.startswith("channel/"):
        lookup = {"id": path.split("/", 1)[1]}
    else:
        raise ValueError(f"Unsupported YouTube channel path: {path}")
    channels = youtube_api("channels", {"part": "contentDetails", **lookup})
    if not channels.get("items"):
        raise ValueError(f"YouTube channel not found: {path}")
    uploads = channels["items"][0]["contentDetails"]["relatedPlaylists"]["uploads"]
    params = {"part": "snippet", "playlistId": uploads, "maxResults": 50}
    entries = []
    for _ in range(2):  # Match the catalogue's existing 100-upload window.
        page = youtube_api("playlistItems", params)
        for item in page.get("items", []):
            snippet = item["snippet"]
            entries.append({"id": snippet["resourceId"]["videoId"], "title": snippet["title"]})
        if not page.get("nextPageToken"):
            break
        params["pageToken"] = page["nextPageToken"]
    if not entries:
        raise ValueError(f"Empty uploads playlist: {path}")
    return entries


class ReturnIndex(HTMLParser):
    def __init__(self):
        super().__init__()
        self.episodes = {}

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        href = dict(attrs).get("href") or ""
        match = re.fullmatch(r"/episodes/(\d+)-[a-z0-9-]+/?", href)
        if match:
            self.episodes[int(match[1])] = "https://thelastcamelot.com" + href


def fetch_return_index():
    with urlopen("https://thelastcamelot.com/episodes", timeout=25) as response:
        parser = ReturnIndex()
        parser.feed(response.read().decode("utf-8"))
    if not parser.episodes:
        raise ValueError("No episode links in The Last Camelot index")
    return parser.episodes


def update(card, key, videos, website=None):
    count = int(re.search(r'data-count="(\d+)"', card)[1])
    added = datetime.now(timezone.utc).isoformat(timespec="seconds")
    episodes = {}
    # Count numbers already in the catalogue, including the existing partial MARK episode.
    known = {int(n) for n in re.findall(r'>Tập (\d+)(?:<| ·)', card)}
    for n, url in (website or {}).items():
        if n not in known:
            episodes[n] = (url, f"THE RETURN | EPISODE {n}")
    for video in videos:
        if not video:
            continue
        title = video.get("title") or ""
        vid = str(video.get("id") or "")
        if not re.fullmatch(r'[\w-]{11}', vid, flags=re.ASCII):
            continue
        if vid in card or not re.search(NAMES[key], title, re.I) or EXTRA.search(title):
            continue
        numbers = NUMBER.findall(title)
        if len(numbers) != 1 or re.search(r'\d\s*[-–~/]\s*\d', title):
            continue
        n = int(next(v for v in numbers[0] if v))
        season_match = SEASON.search(title)
        season = int(season_match[1]) if season_match else 1
        if season != 1:
            continue
        url = "https://www.youtube.com/watch?v=" + vid
        if n in known:
            if key == "the-return":
                # Change only the destination, preserving the original discovery time.
                pattern = rf'href="https://thelastcamelot\.com/episodes/[^"]+"(?=[^>]*>Tập {n}</a>)'
                card = re.sub(pattern, f'href="{url}"', card, count=1)
            continue
        episodes[n] = (url, title)
    if not episodes:
        return card
    links = []
    for n, (url, title) in sorted(episodes.items()):
        links.append(f'<a data-added="{added}" href="{url}" title="{html.escape(title)}" target="_blank" rel="noopener">Tập {n}</a>')
    addition = '\n'.join(links)
    marker = '<div class="dou-parts synced-episodes">'
    if marker in card:
        at = card.index("</div>", card.index(marker))
        card = card[:at] + "\n" + addition + card[at:]
    else:
        at = card.rindex("</details>")
        card = card[:at] + '<p>Tập phim</p>\n' + marker + addition + '</div>\n' + card[at:]
    count += len(episodes)
    card = re.sub(r'data-count="\d+"', f'data-count="{count}"', card, count=1)
    return re.sub(r'(<span class="tag">AI BL · ).*?(</span>)',
                  lambda m: m[1] + f"{count} TẬP" + m[2], card, count=1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="report changes without writing")
    args = parser.parse_args()
    path = Path("ai-bl.html")
    original = path.read_text()
    failures = []
    def sync(match):
        card, key = match[0], match[1]
        if key not in NAMES:
            return card
        url = html.unescape(re.search(r'class="dou-author"[^>]*>\s*<a[^>]+href="([^"]+)"', card)[1])
        website = {}
        if key == "the-return":
            try:
                website = fetch_return_index()
            except (OSError, ValueError) as error:
                failures.append("The Last Camelot website")
                print(f"The Last Camelot website: {error}", flush=True)
        try:
            videos = fetch(url)
        except (RuntimeError, ValueError, OSError, KeyError) as error:
            print(f"{key}: {error}", flush=True)
            failures.append(key)
            videos = []
        result = update(card, key, videos, website)
        print(f"{key}: {'episode updates' if result != card else 'no new matches'}", flush=True)
        return result
    result = CARD.sub(sync, original)
    if not args.check and result != original:
        path.write_text(result)
    if failures:
        sys.exit("Could not read: " + ", ".join(failures))


if __name__ == "__main__":
    main()
