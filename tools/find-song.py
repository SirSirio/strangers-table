#!/usr/bin/env python3
"""Everything needed to add a song to Rewind: python3 tools/find-song.py "Title" "Artist"

Shows Apple's versions (pick the original recording), what Wikipedia says about the release,
and a row for games/rewind/songs.js with a code that isn't used yet. See docs/rewind.md."""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def get(url, **q):
    req = urllib.request.Request(url + "?" + urllib.parse.urlencode(q), headers={"User-Agent": "song-year-check/1.0"})
    for _ in range(4):
        try:
            return json.load(urllib.request.urlopen(req, timeout=25))
        except urllib.error.HTTPError as e:  # too many requests: wait as long as they ask
            if e.code != 429:
                raise
            time.sleep(min(int(e.headers.get("Retry-After") or 5), 20) + 1)
    return {}


def new_code(title, artist):
    used = set(re.findall(r'^  \["(\w{3})"', open(ROOT + "/games/rewind/songs.js", encoding="utf8").read(), re.M))
    k = 2166136261
    for b in f"{title}|{artist}".encode():
        k = ((k ^ b) * 16777619) & 0xFFFFFFFF
    while True:
        code = ALPHA[k % 32] + ALPHA[(k >> 7) % 32] + ALPHA[(k >> 14) % 32]
        if code not in used and re.search(r"\d", code):  # always a digit, so no code spells a word
            return code
        k = (k * 1103515245 + 12345) & 0xFFFFFFFF


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    title, artist = sys.argv[1:]
    code = new_code(title, artist)
    found = []
    for country in ("IT", "US"):
        found += get("https://itunes.apple.com/search", term=f"{title} {artist}", media="music", entity="song", country=country, limit=25).get("results", [])
    seen = set()
    print("Apple versions:")
    for x in found:
        if x["trackId"] in seen or not x.get("previewUrl") or title.lower()[:8] not in x["trackName"].lower():
            continue
        seen.add(x["trackId"])
        clip = x["previewUrl"].split("/itunes-assets/")[1]
        print(f"\n  {x['trackName']} | {x['artistName']} | {x.get('collectionName')} | {x['releaseDate'][:10]} | {x['trackTimeMillis'] // 1000}s")
        print("  " + json.dumps([code, title, artist, int(x["releaseDate"][:4]), 0, 0, x["trackId"], clip], ensure_ascii=False) + ",")
    for lang in ("en", "it"):
        r = get(f"https://{lang}.wikipedia.org/w/api.php", action="query", generator="search", gsrsearch=f"{title} {artist}", gsrlimit=2,
                prop="extracts", exintro=1, explaintext=1, exlimit=2, format="json", formatversion=2)
        if not r:
            print(f"\nWikipedia {lang} is busy, try again in a minute.")
        for p in r.get("query", {}).get("pages", []):
            print(f"\nWikipedia {lang}, {p['title']}: {p.get('extract', '')[:500]}")
    print("\nCheck the year yourself: Apple often gives the album's date or a later edition's.")


main()
