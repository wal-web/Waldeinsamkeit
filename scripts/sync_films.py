"""Append clearly numbered public episodes from the creators linked on the AI BL page."""
import argparse
import html
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

CARD = re.compile(r'<article class="entry-card" data-film="([^"]+)"[^>]*>.*?</article>', re.S)
NAMES = {
    "rbmk": r"royal blood (?:and|&) mafia knight|\brbmk\b",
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


def fetch(url):
    cmd = [sys.executable, "-m", "yt_dlp", "--flat-playlist", "--dump-single-json",
           "--playlist-end", "100", "--socket-timeout", "18", "--retries", "1", url]
    run = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if run.returncode:
        raise RuntimeError(run.stderr.strip().splitlines()[-1][:320] if run.stderr.strip() else "no response")
    entries = json.loads(run.stdout).get("entries")
    if not entries:
        raise ValueError("empty source")
    return entries


def update(card, key, videos):
    count = int(re.search(r'data-count="(\d+)"', card)[1])
    added = datetime.now(timezone.utc).isoformat(timespec="seconds")
    episodes = {}
    tiktok = key == "rbmk"
    # Count numbers already in the catalogue, including the existing partial MARK episode.
    known = {int(n) for n in re.findall(r'>Tập (\d+)(?:<| ·)', card)}
    known_keys = {(int(s), int(n)) for s,n in re.findall(r'>Mùa (\d+) · Tập (\d+)<', card)}
    for video in videos:
        if not video:
            continue
        title = video.get("title") or ""
        vid = str(video.get("id") or "")
        if not re.fullmatch(r'\d{10,24}' if tiktok else r'[\w-]{11}', vid, flags=re.ASCII):
            continue
        if vid in card or not re.search(NAMES[key], title, re.I) or EXTRA.search(title):
            continue
        numbers = NUMBER.findall(title)
        if len(numbers) != 1 or re.search(r'\d\s*[-–~/]\s*\d', title):
            continue
        n = int(next(v for v in numbers[0] if v))
        season_match = SEASON.search(title)
        season = int(season_match[1]) if season_match else 1
        if tiktok:
            if not season_match or (season <= 2 and n <= 52) or (season,n) in known_keys:
                continue
        elif season != 1 or n in known or (key == "the-return" and n <= 34):
            continue
        url = ("https://www.tiktok.com/@emouniverse.us.a/video/" if tiktok
               else "https://www.youtube.com/watch?v=") + vid
        label = (f"Mùa {season} · " if tiktok else "") + f"Tập {n}"
        episodes.setdefault((season,n), f'<a data-added="{added}" href="{url}" title="{html.escape(title)}" target="_blank" rel="noopener">{label}</a>')
    if not episodes:
        return card
    addition = '\n'.join(episodes[k] for k in sorted(episodes))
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
        url = html.unescape(re.search(r'class="dou-author"[^>]*>\s*<a[^>]+href="([^"]+)"', card)[1])
        if not key in NAMES:
            return card
        if key != "rbmk":
            url = url.rstrip("/") + "/videos"
        try:
            result = update(card, key, fetch(url))
        except (RuntimeError, ValueError, subprocess.TimeoutExpired) as error:
            print(f"{key}: {error}", flush=True)
            failures.append(key)
            return card
        print(f"{key}: {'new episodes' if result != card else 'no new matches'}", flush=True)
        return result
    result = CARD.sub(sync, original)
    if not args.check and result != original:
        path.write_text(result)
    if failures:
        sys.exit("Could not read: " + ", ".join(failures))


if __name__ == "__main__":
    main()
