"""Build the IPL edition: every franchise in every season as a draftable squad.

The same models as the World Cup cards, fitted on IPL deliveries only: context
models for what an average IPL player does in a match state, then the ridge
plus-minus fit per season (the three seasons before, the season itself at
ten times their weight, and the one after). Writes src/data/ipl/squads.json.

Run after fetch.py and dataset.py (it borrows their T20I appearances to tell
overseas players apart) with the season pages already in ml/data/ipl/raw.
"""
import csv
import json
import re
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

import context
import dataset
import ratings

HERE = Path(__file__).parent
DATA = HERE / "data" / "ipl"
RAW = DATA / "raw"
OUT = HERE.parent / "src" / "data" / "ipl"

TEAM_CODES = {
    "Chennai Super Kings": "CSK", "Deccan Chargers": "DEC", "Delhi Capitals": "DC", "Delhi Daredevils": "DC",
    "Gujarat Lions": "GL", "Gujarat Titans": "GT", "Kings XI Punjab": "PBKS", "Kochi Tuskers Kerala": "KTK",
    "Kolkata Knight Riders": "KKR", "Lucknow Super Giants": "LSG", "Mumbai Indians": "MI", "Pune Warriors": "PWI",
    "Punjab Kings": "PBKS", "Rajasthan Royals": "RR", "Rising Pune Supergiant": "RPS", "Rising Pune Supergiants": "RPS",
    "Royal Challengers Bangalore": "RCB", "Royal Challengers Bengaluru": "RCB", "Sunrisers Hyderabad": "SRH",
}
# Renamed franchises play under their current name in every season.
CURRENT_NAME = {"Delhi Daredevils": "Delhi Capitals", "Kings XI Punjab": "Punjab Kings"}
# Overseas players Cricsheet's T20I data cannot place: Afghanistan's internationals are withheld,
# and a few played no T20I at all. Keyed by Cricsheet name.
OVERSEAS_EXTRA = {
    "SK Warne", "Azhar Mahmood", "Noor Ahmad", "Mohammad Nabi", "Azmatullah Omarzai", "Mujeeb Ur Rahman",
    "Naveen-ul-Haq", "Rahmanullah Gurbaz", "Fazalhaq Farooqi", "AM Ghazanfar", "Gulbadin Naib", "Sediqullah Atal",
    "Karim Janat", "RJ Quiney", "AC Blizzard", "LA Carseldine", "DJ Thornely", "DJ Harris", "JPR Scantlebury-Searles",
    "T Kohler-Cadmore", "DNT Zoysa", "D du Preez", "DA Payne", "DS Lehmann", "MG Neser", "GR Napier", "NJ Rimmington",
    "GC Viljoen", "AB McDonald", "KK Cooper", "DJ Jacobs",
}
# Indian domestic players who later played T20Is for another country.
INDIAN = {"S Sohal", "AD Nath", "S Rana", "Harpreet Singh", "Jaskaran Singh", "Harmeet Singh"}
# Keepers for the few franchise seasons where nobody made a stumping.
KEEPERS = {"Rahmanullah Gurbaz", "Abishek Porel"}
OVERSEAS_MAX = 4
# An IPL season is fourteen or more games, so the season itself carries most of each
# card rather than being blended back towards a player's usual level, which held
# peak seasons down and Indian regulars, who play every year, most of all.
SEASON_WEIGHT = 10.0
# BAT is log(average) + 0.5 log(strike rate): runs per dismissal, with credit for how
# fast they come, so a big hitter is no longer rated as a poor batter.
RUNS_WEIGHT = 1.5
# IPL batting runs higher than the shared rating curve puts it: every BAT rating gets
# up to four points, tapering to nothing at 99 so the very best do not all pile up there.
BAT_LIFT = 4
# A bowler needs a season's worth of overs (six full games) to carry a high BWL on his
# own numbers; below that, anything above the 80 a typical frontline bowler gets is
# scaled back in proportion, so a few good overs in a strong attack are not a 90.
FULL_SEASON_OVERS = 24

# Seasons whose Wikipedia franchise page is missing or names no usable captain.
CAPTAINS = {
    (2008, "Deccan Chargers"): "VVS Laxman",
    (2011, "Kochi Tuskers Kerala"): "Mahela Jayawardene",
    (2011, "Pune Warriors"): "Yuvraj Singh",
    (2012, "Pune Warriors"): "Sourav Ganguly",
    (2013, "Pune Warriors"): "Angelo Mathews",
    (2016, "Rising Pune Supergiants"): "MS Dhoni",
    (2023, "Rajasthan Royals"): "Sanju Samson",
    (2024, "Punjab Kings"): "Shikhar Dhawan",
}


def build_dataset():
    dataset.edition = lambda info: int(str(info["dates"][0])[:4])
    balls, appearances, innings = [], [], []
    for path in sorted((RAW / "matches").glob("*.json")):
        b, a, i = dataset.parse_match(path)
        balls += b
        appearances += a
        innings += i
    balls = pd.DataFrame(
        balls,
        columns=[
            "match", "date", "edition", "innings", "bat_team", "bowl_team", "over",
            "batter", "bowler", "bat_pos", "runs_bat", "wides", "noballs", "runs_total",
            "out_striker", "bowler_wicket", "kind", "score", "wickets", "legal_balls", "target",
        ],
    )
    balls["date"] = pd.to_datetime(balls["date"])
    balls["faced"] = balls["wides"] == 0
    balls["conceded"] = balls["runs_bat"] + balls["wides"] + balls["noballs"]
    balls["six"] = balls["runs_bat"] == 6
    appearances = pd.DataFrame(appearances, columns=["match", "date", "edition", "team", "player", "name", "list_pos", "kept"])
    appearances["date"] = pd.to_datetime(appearances["date"])
    # IPL team sheets are not in batting order (and carry an impact substitute since 2023),
    # so a player's position is where he actually came in, and those who did not bat
    # follow in team-sheet order.
    came_in = balls.groupby(["match", "bat_team", "batter"])["bat_pos"].min().rename("came_in")
    appearances = appearances.join(came_in, on=["match", "team", "player"])
    appearances["sheet"] = appearances["list_pos"]
    appearances["list_pos"] = (
        appearances.sort_values(["came_in", "sheet"], na_position="last").groupby(["match", "team"]).cumcount() + 1
    )
    appearances = appearances.drop(columns=["came_in", "sheet"])
    innings = pd.DataFrame(innings, columns=["match", "date", "edition", "innings", "bat_team", "bowl_team", "runs", "wickets", "balls", "winner"])
    DATA.mkdir(parents=True, exist_ok=True)
    balls.to_pickle(DATA / "balls.pkl")
    appearances.to_pickle(DATA / "appearances.pkl")
    innings.to_pickle(DATA / "innings.pkl")
    print(f"{balls['match'].nunique()} IPL matches, {len(balls)} deliveries, {appearances['player'].nunique()} players")


def fit():
    ratings.TOURNAMENT_WEIGHT = SEASON_WEIGHT
    balls = pd.read_pickle(DATA / "balls_expected.pkl")
    appearances = pd.read_pickle(DATA / "appearances.pkl")
    venues = {path.stem: json.loads(path.read_text())["info"].get("venue", "unknown") for path in (RAW / "matches").glob("*.json")}
    balls["venue"] = balls["match"].map(venues)
    balls["bucket"] = balls["bat_pos"].clip(upper=11).map(lambda p: ratings.BUCKETS[p - 1])
    spans = balls.groupby("edition")["date"].agg(["min", "max"])
    seasons = {int(e): (row["min"], row["max"]) for e, row in spans.iterrows()}
    table, best = ratings.forward_validation(balls, seasons)
    print("held-out gain % by penalty:", json.dumps(table, indent=1))
    print("chosen penalties:", best)
    cards = []
    for season, (start, end) in seasons.items():
        cards += ratings.fit_edition(balls, appearances, season, start, end, best)
        print("fitted", season, flush=True)
    means = {t: float(balls.loc[balls["faced"] if t in ratings.BAT_TARGETS else slice(None), t].mean()) for t in ratings.BAT_TARGETS + ratings.BOWL_TARGETS}
    cards = ratings.rate(pd.DataFrame(cards), means, RUNS_WEIGHT)
    cards["bat"] = np.minimum(99, np.round(cards["bat"] + BAT_LIFT * ((99 - cards["bat"]) / 19).clip(0, 1))).astype(int)
    reliability = (cards["cup_bowled"] / 6 / FULL_SEASON_OVERS).clip(upper=1)
    cards["bwl"] = np.where(cards["bwl"] > 80, np.round(80 + (cards["bwl"] - 80) * reliability), cards["bwl"]).astype(int)
    cards.to_csv(DATA / "cards.csv", index=False)
    report = {"context": json.loads((DATA / "context_report.json").read_text()), "validation": table, "penalties": best, "means": means}
    (DATA / "fit_report.json").write_text(json.dumps(report, indent=1) + "\n")
    print(cards[["bat", "pow", "bwl"]].describe().round(1))


def captains():
    """First captain named in each franchise season's Wikipedia infobox."""
    found = {}
    for path in (RAW / "wiki" / "teams").glob("*.wiki"):
        year, team = path.stem.split(" ", 1)
        line = re.search(r"^\s*\|\s*captain\s*=\s*(.*?)(?=\n\s*\|\s*\w[\w ]*=|\n\s*}})", path.read_text(), flags=re.M | re.I | re.S)
        link = re.search(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", line.group(1)) if line else None
        if link:
            found[(int(year), team)] = re.sub(r"\s*\(.*?\)", "", link.group(2) or link.group(1)).strip()
    return {**found, **CAPTAINS}


def display_names():
    """World Cup display names where we have them, otherwise Cricsheet's fullest plain name."""
    names = {}
    for year in json.loads((HERE / "squad_meta.json").read_text()).values():
        for team in year.values():
            for pid, player in team.items():
                if player["name"]:
                    names[pid] = player["name"]
    alternates = defaultdict(list)
    with open(HERE / "data" / "raw" / "names.csv") as handle:
        for row in csv.DictReader(handle):
            alternates[row["identifier"]].append(row["name"])
    return names, alternates


def export():
    import squads as wc_squads

    cards = pd.read_csv(DATA / "cards.csv")
    innings = pd.read_pickle(DATA / "innings.pkl")
    appearances = pd.read_pickle(DATA / "appearances.pkl")
    report = json.loads((DATA / "fit_report.json").read_text())
    t20 = pd.read_pickle(HERE / "data" / "appearances.pkl")
    country = t20.groupby("player")["team"].agg(lambda s: s.value_counts().index[0])
    names, alternates = display_names()
    leaders = captains()
    finals = innings[innings["date"] == innings.groupby("edition")["date"].transform("max")]
    champions = finals.groupby("edition")["winner"].first().to_dict()
    kept = appearances.groupby(["edition", "team", "player"])["kept"].any()
    # Cricsheet only shows a keeper through his stumpings, so anyone with one in the IPL
    # or in a T20I counts as a keeper in every season.
    kept_ever = appearances.groupby("player")["kept"].sum().add(t20.groupby("player")["kept"].sum(), fill_value=0)

    def overseas(pid, cricsheet):
        if cricsheet in INDIAN:
            return False
        if cricsheet in OVERSEAS_EXTRA:
            return True
        return pid in country.index and country[pid] != "India"

    def name_of(pid, cricsheet):
        if pid in names:
            return names[pid]
        plain = [n for n in alternates[pid] if len(n.split()) > 1 and not n.split()[0].isupper()]
        return min(plain, key=len) if plain else cricsheet

    squads, no_captain, no_keeper = [], [], []
    for (season, team), side in cards.groupby(["edition", "team"]):
        champion = champions.get(season) == team
        bonus = ratings.CHAMPION_BONUS if champion else 0
        captain = leaders.get((season, team), "")
        scored = {pid: wc_squads.score(cricsheet, alternates[pid], captain) for pid, cricsheet in side[["player", "cricsheet"]].values} if captain else {}
        skipper = max(scored, key=scored.get) if scored and max(scored.values()) >= 60 else None
        keepers = {pid for pid in side["player"] if kept.get((season, team, pid), False) or kept_ever.get(pid, 0) > 0}
        if not keepers:
            keepers = set(side.loc[side["cricsheet"].isin(KEEPERS), "player"])
        players = []
        for card in side.sort_values("position").itertuples():
            bowler = card.bwl >= ratings.BOWLER_MIN
            role = ("ar" if card.lo <= 7 else "bowl") if bowler else ("bowl" if card.lo >= 8 and card.overs_per_match >= 1 else "bat")
            player = {
                "id": f"{season}-{card.player}", "n": name_of(card.player, card.cricsheet), "r": [int(card.lo), int(card.hi)],
                "b": min(99, int(card.bat) + bonus), "p": min(99, int(card.pow) + bonus),
                "bl": min(99, int(card.bwl) + (bonus if card.overs_per_match >= 1 else 0)), "role": role,
                "cup": {
                    "m": int(card.games), "runs": int(card.cup_runs), "balls": int(card.cup_balls), "wkts": int(card.cup_wickets),
                    "econ": round(6 * card.cup_conceded / card.cup_bowled, 2) if card.cup_bowled else None,
                },
            }
            if card.player in keepers:
                player["wk"] = True
            if card.player == skipper:
                player["cap"] = True
            if overseas(card.player, card.cricsheet):
                player["o"] = True
            players.append(player)
        if not skipper:
            no_captain.append((season, team, captain))
        if not keepers:
            no_keeper.append((season, team))
        squad = {"id": f"{TEAM_CODES[team].lower()}{season}", "team": CURRENT_NAME.get(team, team), "code": TEAM_CODES[team], "year": int(season), "players": players}
        if champion:
            squad["champion"] = True
        squads.append(squad)

    totals = innings.sort_values("runs", ascending=False).head(3)
    chases = innings[(innings["innings"] == 2) & (innings["winner"] == innings["bat_team"])].sort_values("runs", ascending=False).head(1)
    record = lambda row: {
        "runs": int(row.runs), "wickets": int(row.wickets), "team": CURRENT_NAME.get(row.bat_team, row.bat_team), "against": CURRENT_NAME.get(row.bowl_team, row.bowl_team),
        "year": int(row.edition), "overs": f"{row.balls // 6}.{row.balls % 6}",
    }
    balls = pd.read_pickle(DATA / "balls.pkl")
    model = {
        **report,
        "records": {"totals": [record(r) for r in totals.itertuples()], "chase": record(next(chases.itertuples()))},
        "counts": {"squads": len(squads), "cards": len(cards), "teams": int(cards["team"].map(TEAM_CODES).nunique()), "editions": sorted(int(e) for e in cards["edition"].unique())},
        "matches": {"all": int(balls["match"].nunique()), "fitted": int(balls["match"].nunique()), "deliveries": int(len(balls))},
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "squads.json").write_text(json.dumps(squads, ensure_ascii=False, separators=(",", ":")) + "\n")
    (OUT / "model.json").write_text(json.dumps(model, indent=1) + "\n")
    print(f"{len(squads)} squads, {len(cards)} cards, {sum(p.get('o', False) for s in squads for p in s['players'])} overseas cards")
    print("champions:", {s["id"] for s in squads if s.get("champion")})
    print("no captain:", no_captain)
    print("no keeper:", no_keeper)


if __name__ == "__main__":
    import sys
    steps = sys.argv[1:] or ["dataset", "context"]
    if "dataset" in steps:
        build_dataset()
    if "context" in steps:
        context.main(DATA)
    if "fit" in steps:
        fit()
    if "export" in steps:
        export()
