"""The BBL edition at /bbl: every Big Bash League team in every season. See league.py for the pipeline.

Run as `cd ml && python3 bbl.py dataset context fit export` with Cricsheet's BBL matches in
ml/data/bbl/raw/matches and the season Wikipedia pages in ml/data/bbl/raw/wiki.
"""
import re
import sys

from ipl import AFGHANS
from league import League, main

TEAM_CODES = {
    "Adelaide Strikers": "STR", "Brisbane Heat": "HEA", "Hobart Hurricanes": "HUR", "Melbourne Renegades": "REN",
    "Melbourne Stars": "STA", "Perth Scorchers": "PS", "Sydney Sixers": "SIX", "Sydney Thunder": "THU",
}

# Seasons whose page marks no captain, or a captain who missed the season, from the
# captaincy records on each team's page.
CAPTAINS = {
    (2011, "Hobart Hurricanes"): "Xavier Doherty", (2014, "Sydney Sixers"): "Moises Henriques", (2022, "Melbourne Stars"): "Adam Zampa",
    (2012, "Adelaide Strikers"): "Johan Botha", (2012, "Brisbane Heat"): "James Hopes", (2012, "Hobart Hurricanes"): "George Bailey",
    (2012, "Melbourne Renegades"): "Aaron Finch", (2012, "Melbourne Stars"): "Cameron White", (2012, "Perth Scorchers"): "Simon Katich",
    (2012, "Sydney Sixers"): "Brad Haddin", (2012, "Sydney Thunder"): "Chris Rogers",
    (2013, "Adelaide Strikers"): "Johan Botha", (2013, "Brisbane Heat"): "James Hopes", (2013, "Hobart Hurricanes"): "George Bailey",
    (2013, "Melbourne Renegades"): "Aaron Finch", (2013, "Melbourne Stars"): "Cameron White", (2013, "Perth Scorchers"): "Simon Katich",
    (2013, "Sydney Sixers"): "Moises Henriques", (2013, "Sydney Thunder"): "Michael Hussey",
    (2015, "Adelaide Strikers"): "Brad Hodge", (2015, "Brisbane Heat"): "Chris Lynn", (2015, "Hobart Hurricanes"): "George Bailey",
    (2015, "Melbourne Renegades"): "Aaron Finch", (2015, "Melbourne Stars"): "David Hussey", (2015, "Perth Scorchers"): "Adam Voges",
    (2015, "Sydney Sixers"): "Moises Henriques", (2015, "Sydney Thunder"): "Michael Hussey",
    (2016, "Adelaide Strikers"): "Brad Hodge", (2016, "Brisbane Heat"): "Brendon McCullum", (2016, "Hobart Hurricanes"): "George Bailey",
    (2016, "Melbourne Renegades"): "Aaron Finch", (2016, "Melbourne Stars"): "David Hussey", (2016, "Perth Scorchers"): "Adam Voges",
    (2016, "Sydney Sixers"): "Moises Henriques", (2016, "Sydney Thunder"): "Shane Watson",
    (2017, "Adelaide Strikers"): "Travis Head", (2017, "Brisbane Heat"): "Brendon McCullum", (2017, "Hobart Hurricanes"): "George Bailey",
    (2017, "Melbourne Renegades"): "Aaron Finch", (2017, "Melbourne Stars"): "John Hastings", (2017, "Perth Scorchers"): "Adam Voges",
    (2017, "Sydney Sixers"): "Moises Henriques", (2017, "Sydney Thunder"): "Shane Watson",
    (2024, "Adelaide Strikers"): "Matt Short", (2024, "Brisbane Heat"): "Nathan McSweeney", (2024, "Hobart Hurricanes"): "Nathan Ellis",
    (2024, "Melbourne Renegades"): "Will Sutherland", (2024, "Melbourne Stars"): "Marcus Stoinis", (2024, "Perth Scorchers"): "Ashton Turner",
    (2024, "Sydney Sixers"): "Moises Henriques", (2024, "Sydney Thunder"): "David Warner",
}


LINK = re.compile(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]")


def plain(link):
    return re.sub(r"\s*\(.*?\)", "", link.group(2) or link.group(1)).strip()


def captains(lg):
    """Each season page lists the squads in alphabetical order with the captain marked (c),
    or, in the early seasons, has a teams table with a Captain column."""
    teams = sorted(lg.team_codes)
    found = {}
    for path in sorted((lg.raw / "wiki").glob("*.wiki")):
        season, text = int(path.stem), path.read_text()
        marked = [line for line in text.splitlines() if line.lstrip().startswith("*") and re.search(r"\((?:\[\[captain[^\]]*\|)?c(?:\]\])?\)", line, flags=re.I)]
        if len(marked) >= len(teams):
            for team, line in zip(teams, marked):
                found[(season, team)] = plain(LINK.search(line))
            continue
        for table in re.findall(r"\{\|.*?\n\|\}", text, flags=re.S):
            rows = re.split(r"\n\|-[^\n]*", table)
            head = next((i for i, row in enumerate(rows) if re.search(r"(?:^|\n)!", row)), None)
            if head is None:
                continue
            columns = [re.sub(r"<ref.*", "", c).strip().lower() for c in re.split(r"!!|\n!", rows[head])[1:]]
            if not any(c.startswith("captain") for c in columns):
                continue
            column = next(i for i, c in enumerate(columns) if c.startswith("captain"))
            for row in rows[head + 1 :]:
                cells = [c for c in re.split(r"\|\||!!|\n[|!]", row)[1:]]
                team = next((t for t in teams if t in row), None)
                if team and column < len(cells) and LINK.search(cells[column]):
                    found.setdefault((season, team), plain(LINK.search(cells[column])))
    return {**found, **CAPTAINS}


BBL = League(
    key="bbl",
    name="BBL",
    home="Australia",
    team_codes=TEAM_CODES,
    # A season runs December to February and Cricsheet labels it "2018/19"; it is keyed by the year it starts.
    edition=lambda info: int(str(info["season"])[:4]),
    captains=captains,
    # Afghanistan's internationals are withheld from Cricsheet, and a few English and New
    # Zealand players never played a T20I.
    overseas_extra=AFGHANS | {"Zahir Khan", "Qais Ahmad", "Izharulhaq Naveed", "Z Crawley", "OJ Pope", "A Lyth", "WER Somerville", "DW Lawrence"},
    # Australians who played their T20Is for another country, and Johan Botha, who played
    # as a local after moving to Adelaide.
    local={"BAD Manenti", "HJ Manenti", "JA Burns", "CAH Stevenson", "CJ Gannon", "DP Michael", "TLW Cooper", "SP Terry", "T van der Gugten", "M Spoors", "J Botha"},
)

if __name__ == "__main__":
    main(BBL, sys.argv[1:])
