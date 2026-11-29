"""Download the raw inputs into ml/data/raw.

Cricsheet supplies every ball of every men's T20 international plus its
people register. Wikipedia's squad pages supply the two things Cricsheet does
not record: who captained each World Cup side, and who was picked as keeper.
"""
import io
import json
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

RAW = Path(__file__).parent / "data" / "raw"
UA = {"User-Agent": "300-0/0.1 (fan-made cricket game; github.com/ajeebtech/300-0)"}

CRICSHEET = {
    "t20s_male_json.zip": "https://cricsheet.org/downloads/t20s_male_json.zip",
    "people.csv": "https://cricsheet.org/register/people.csv",
    "names.csv": "https://cricsheet.org/register/names.csv",
}

SQUAD_PAGES = {
    2007: "2007 World Twenty20 squads",
    2009: "2009 World Twenty20 squads",
    2010: "2010 World Twenty20 squads",
    2012: "2012 World Twenty20 squads",
    2014: "2014 World Twenty20 squads",
    2016: "2016 World Twenty20 squads",
    2021: "2021 Men's T20 World Cup squads",
    2022: "2022 Men's T20 World Cup squads",
    2024: "2024 Men's T20 World Cup squads",
    2026: "2026 Men's T20 World Cup squads",
}


def get(url):
    for attempt in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        except urllib.error.HTTPError as err:
            if err.code != 429:
                raise
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"rate limited: {url}")


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in CRICSHEET.items():
        dest = RAW / name
        if dest.exists():
            continue
        print("fetching", url)
        dest.write_bytes(get(url))
    matches = RAW / "t20s"
    if not matches.exists():
        zipfile.ZipFile(io.BytesIO((RAW / "t20s_male_json.zip").read_bytes())).extractall(matches)

    wiki = RAW / "wiki"
    wiki.mkdir(exist_ok=True)
    for year, title in SQUAD_PAGES.items():
        dest = wiki / f"{year}.wiki"
        if dest.exists():
            continue
        print("fetching", title)
        query = urllib.parse.urlencode(
            {"action": "parse", "page": title, "prop": "wikitext", "format": "json", "redirects": 1}
        )
        page = json.loads(get("https://en.wikipedia.org/w/api.php?" + query))
        dest.write_text(page["parse"]["wikitext"]["*"])
        time.sleep(2)


if __name__ == "__main__":
    main()
