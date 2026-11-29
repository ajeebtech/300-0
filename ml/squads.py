"""Match each World Cup side's Cricsheet players to Wikipedia's squad lists.

Cricsheet names players by initials ("MDKJ Perera") and records neither
captains nor designated keepers. Wikipedia's squad pages have all three, so
this writes ml/squad_meta.json: display name, captain and keeper flags for
every player who took the field at a T20 World Cup.
"""
import csv
import difflib
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

import pandas as pd

HERE = Path(__file__).parent
RAW = HERE / "data" / "raw"

TEAM_ALIASES = {
    "United States": "United States of America",
    "USA": "United States of America",
    "UAE": "United Arab Emirates",
}
# Cricsheet names the matcher cannot line up with Wikipedia's spelling.
NAME_ALIASES = {
    "Agha Salman": "Salman Ali Agha",
    "Waseem Muhammad": "Muhammad Waseem",
    "CV Varun": "Varun Chakravarthy",
    "PM Liyanagamage": "Pramod Madushan",
    "HR Walsh": "Hayden Walsh Jr.",
    "JDF Vandersay": "Jeffrey Vandersay",
    "V Sehwag": "Virender Sehwag",
    "T Thushara": "Thilan Thushara",
}
# Wikipedia titles that read badly on a card.
DISPLAY = {"Mahendra Singh Dhoni": "MS Dhoni", "R. P. Singh": "RP Singh", "S. Sreesanth": "Sreesanth", "Mohammad Mahmudullah": "Mahmudullah"}
# Captains on pages that do not mark one, by Cricsheet name.
CAPTAINS = {("2007", "West Indies"): "RR Sarwan", ("2009", "Scotland"): "GM Hamilton"}
PARTICLES = {"de", "van", "der", "du", "le", "ul", "von", "da", "ten", "el", "al", "bin"}


def norm(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z ]", "", text.lower().replace("-", " ")).strip()


def clean_cell(cell):
    cell = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", cell, flags=re.S)
    cell = re.sub(r"scope\s*=\s*\"?row\"?\s*\|", "", cell)
    return cell.strip().lstrip("|").strip()


def player_name(cell):
    sort = re.search(r"\{\{sortname\|([^|}]+)\|([^|}]*)", cell)
    if sort:
        return f"{sort.group(1)} {sort.group(2)}".strip()
    for target, label in re.findall(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", cell):
        if re.match(r"(captain|wicket|vice)", target.lower()):
            continue
        return re.sub(r"\s*\(.*?\)", "", label or target).strip()
    plain = re.sub(r"\(.*?\)|\{\{.*?\}\}|'''?", "", cell).strip()
    return plain if re.fullmatch(r"[A-Za-z .'\-]{3,40}", plain) else ""


def parse_page(text):
    squads = defaultdict(dict)
    sections = re.split(r"^={2,4}\s*(.+?)\s*={2,4}\s*$", text, flags=re.M)
    for heading, body in zip(sections[1::2], sections[2::2]):
        template = re.search(r"\{\{\s*(?:cr|flag|flagicon|cricon)[a-z]*\s*\|\s*([^|}]+)", heading)
        team = template.group(1) if template else re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]+)\]\]", r"\1", heading)
        team = TEAM_ALIASES.get(team.strip(), team.strip())
        for row in re.split(r"\n\|-", body)[1:]:
            cells = [clean_cell(c) for c in re.split(r"\|\||\n[|!]", row)]
            cells = [c for c in cells if c and not re.fullmatch(r"[\d\s—–-]*", c) and not c.startswith("style=")]
            if not cells:
                continue
            name = player_name(cells[0])
            if not name or name.lower() == "player":
                continue
            marks = cells[0].lower()
            captain = bool(re.search(r"\|c\]\]|\(c\)|\(c[ ,&/]|[&/] ?c\)|captain\]\]\)", marks))
            keeper = bool(re.search(r"\|wk\]\]|wk\)|\(wk", marks)) or bool(re.search(r"wicket-?\s?keeper", " ".join(cells[1:]).lower()))
            squads[team][name] = {"c": captain, "wk": keeper}
    return squads


def score(cricsheet, alternates, wiki):
    target = norm(wiki)
    if norm(NAME_ALIASES.get(cricsheet, "")) == target:
        return 100
    if any(norm(alt) == target for alt in [cricsheet, *alternates]):
        return 100
    tokens = cricsheet.split()
    initials = tokens[0] if tokens[0].isupper() and len(tokens[0]) <= 5 and len(tokens) > 1 else ""
    surname = norm(" ".join(tokens[1:] if initials else tokens))
    given = [t for t in target.split()]
    if initials and (target.endswith(" " + surname) or target == surname):
        first = target[: -len(surname)].split()
        first = [t for t in first if t not in PARTICLES]
        if not first:
            return 62
        if first[0][0] == initials[0].lower():
            return 92
        if any(t[0] in initials.lower() for t in first):
            return 80
        return 55
    ratio = difflib.SequenceMatcher(None, norm(cricsheet), target).ratio()
    if not initials and given and surname.split()[-1] == given[-1]:
        ratio = max(ratio, 0.75)
    return ratio * 70


def main():
    appearances = pd.read_pickle(HERE / "data" / "appearances.pkl")
    cups = appearances[appearances["edition"] > 0]
    alternates = defaultdict(list)
    with open(RAW / "names.csv") as handle:
        for row in csv.DictReader(handle):
            alternates[row["identifier"]].append(row["name"])

    meta, unmatched, missing_captain = {}, [], []
    for year, group in cups.groupby("edition"):
        wiki = parse_page((RAW / "wiki" / f"{year}.wiki").read_text())
        meta[str(year)] = {}
        for team, side in group.groupby("team"):
            listed = wiki.get(team, {})
            players = side.drop_duplicates("player")[["player", "name"]].values.tolist()
            pairs = sorted(
                ((score(name, alternates[pid], w), pid, name, w) for pid, name in players for w in listed),
                reverse=True,
            )
            taken_players, taken_wiki, out = set(), set(), {}
            for value, pid, name, w in pairs:
                if value < 60 or pid in taken_players or w in taken_wiki:
                    continue
                taken_players.add(pid)
                taken_wiki.add(w)
                out[pid] = {"cricsheet": name, "name": w, **listed[w]}
            for pid, name in players:
                if pid not in out:
                    out[pid] = {"cricsheet": name, "name": "", "c": False, "wk": None}
                    unmatched.append((year, team, name))
            for player in out.values():
                if CAPTAINS.get((str(year), team)) == player["cricsheet"]:
                    player["c"] = True
                player["name"] = DISPLAY.get(player["name"], player["name"])
                if not player["name"]:
                    full = [alt for alt in alternates[next(k for k, v in out.items() if v is player)] if not alt.split()[0].isupper() and len(alt.split()) > 1]
                    player["name"] = NAME_ALIASES.get(player["cricsheet"]) or (max(full, key=len) if full else player["cricsheet"])
            if not any(p["c"] for p in out.values()):
                missing_captain.append((year, team, [w for w, flags in listed.items() if flags["c"]]))
            meta[str(year)][team] = out
    (HERE / "squad_meta.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False) + "\n")
    total = sum(len(team) for year in meta.values() for team in year.values())
    print(f"{total} player cards, {len(unmatched)} unmatched, {len(missing_captain)} sides without a captain")
    for item in unmatched:
        print("  unmatched", item)
    for item in missing_captain:
        print("  no captain", item)


if __name__ == "__main__":
    main()
