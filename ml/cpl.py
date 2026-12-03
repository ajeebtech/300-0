"""The CPL edition at /cpl: every Caribbean Premier League team in every season. See league.py for the pipeline.

Run as `cd ml && python3 cpl.py dataset context fit export` with Cricsheet's CPL matches in
ml/data/cpl/raw/matches, the season Wikipedia pages in ml/data/cpl/raw/wiki, and the
separate squad pages for 2013 to 2017 beside them as <year>-squads.wiki.
"""
import re
import sys

from ipl import AFGHANS
from league import League, main

TEAM_CODES = {
    "Antigua Hawksbills": "AH", "Antigua and Barbuda Falcons": "ABF", "Barbados Tridents": "BT", "Barbados Royals": "BT",
    "Guyana Amazon Warriors": "GAW", "Jamaica Kingsmen": "JK", "Jamaica Tallawahs": "JT", "St Kitts and Nevis Patriots": "SKN",
    "St Lucia Zouks": "SLK", "St Lucia Stars": "SLK", "St Lucia Kings": "SLK", "Trinidad & Tobago Red Steel": "TKR",
    "Trinbago Knight Riders": "TKR",
}

# Seasons whose squad lists mark no captain.
CAPTAINS = {
    (2016, "St Kitts and Nevis Patriots"): "Faf du Plessis",
    (2017, "Barbados Tridents"): "Kieron Pollard", (2017, "Guyana Amazon Warriors"): "Martin Guptill",
    (2017, "Jamaica Tallawahs"): "Kumar Sangakkara", (2017, "St Kitts and Nevis Patriots"): "Chris Gayle",
    (2017, "St Lucia Stars"): "Darren Sammy", (2017, "Trinbago Knight Riders"): "Dwayne Bravo",
    (2024, "Barbados Royals"): "Rovman Powell",
}

LINK = re.compile(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]")
MARK = re.compile(r"\((?:\[\[captain[^\]]*\|)?c(?:\]\])?\)", flags=re.I)


def plain(link):
    return re.sub(r"\s*\(.*?\)", "", link.group(2) or link.group(1)).strip()


def captains(lg):
    """Captains marked (c) on each season's squad lists. Up to 2017 the squads have a page
    of their own with a section per team; later season pages put every squad in one table,
    team headers first and then the players column by column, so the marks follow the
    header order. A teams table with a Captain column fills any gaps. Wikipedia names a
    franchise by its current title, so a captain is filed under every name it has played as."""
    words = lambda name: " ".join(re.sub(r"[^a-z ]", "", name.lower().replace("&", "and").replace("saint ", "st ")).split())
    teams = {words(team): team for team in lg.team_codes}
    team_in = lambda text: next((teams[words(link.group(1))] for link in LINK.finditer(text) if words(link.group(1)) in teams), None)
    found = {}
    for season in sorted({int(path.stem[:4]) for path in (lg.raw / "wiki").glob("*.wiki")}):
        for path in [lg.raw / "wiki" / f"{season}-squads.wiki", lg.raw / "wiki" / f"{season}.wiki"]:
            if not path.exists():
                continue
            text = path.read_text()
            start = text.find("==Squads==")
            section = re.split(r"\n==[^=]", text[start + 10 :])[0] if start >= 0 else text
            heads, marks, current = [], [], None
            for line in section.splitlines():
                stripped = line.lstrip()
                if stripped.startswith(("=", "!")) and team_in(line):
                    current = team_in(line)
                    if current not in heads:
                        heads.append(current)
                elif MARK.search(line) and LINK.search(line):
                    marks.append((current, plain(LINK.search(line))))
            if len(marks) == len(heads) and all(team == heads[-1] for team, _ in marks):
                marks = list(zip(heads, [name for _, name in marks]))
            for team, name in marks:
                if team:
                    found.setdefault((season, team), name)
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
                    cells = re.split(r"\|\||!!|\n[|!]", row)[1:]
                    team = team_in(row)
                    if team and column < len(cells) and LINK.search(cells[column]):
                        found.setdefault((season, team), plain(LINK.search(cells[column])))
    aliases = lambda team: [name for name, code in lg.team_codes.items() if code == lg.team_codes[team]]
    return {**{(season, name): captain for (season, team), captain in found.items() for name in aliases(team)}, **CAPTAINS}


CPL = League(
    key="cpl",
    name="CPL",
    home="West Indies",
    team_codes=TEAM_CODES,
    edition=lambda info: int(str(info["season"])[:4]),
    captains=captains,
    # Renamed franchises play under their current name in every season.
    current_name={
        "Barbados Royals": "Barbados Tridents", "St Lucia Zouks": "Saint Lucia Kings", "St Lucia Stars": "Saint Lucia Kings",
        "St Lucia Kings": "Saint Lucia Kings", "Trinidad & Tobago Red Steel": "Trinbago Knight Riders",
        "Antigua and Barbuda Falcons": "Antigua & Barbuda Falcons", "St Kitts and Nevis Patriots": "St Kitts & Nevis Patriots",
    },
    # Afghanistan's internationals are withheld from Cricsheet, and these overseas players
    # never played a T20I.
    overseas_extra=AFGHANS | {
        "Qais Ahmad", "Zahir Khan", "Izharulhaq Naveed", "Waqar Salamkheil", "Najibullah Zadran", "Hazratullah",
        "Azhar Mahmood", "CS Delport", "AI Ross", "JK Lalor", "LJ Evans", "GC Viljoen", "PV Tambe", "AJ Hose", "BAC Howell",
        "P Hatzoglou", "Hassan Khan", "M Pretorius", "Hunain Shah", "Salman Irshad", "DM Dupavillon", "D Potgieter",
        "JB Lintott", "WCF Smeed", "Tajinder Singh", "NA Sowter",
    },
    # Gajanand Singh played for Guyana; Cricsheet's T20Is place him with Suriname.
    local={"G Singh"},
)

if __name__ == "__main__":
    main(CPL, sys.argv[1:])
