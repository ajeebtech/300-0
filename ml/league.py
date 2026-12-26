"""Club-league editions: every team in every season of a T20 league as a draftable squad.

The same models as the World Cup cards, fitted on the league's deliveries only:
context models for what an average player does in a match state, then the ridge
plus-minus fit per season (the three seasons before, the season itself at ten
times their weight, and the one after). Each league is a `League` in ipl.py or
bbl.py; run one as `python3 ipl.py dataset context fit export`.

Overseas players are told apart with the T20I appearances that dataset.py builds
for the World Cup game.
"""
import csv
import json
import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd

import context
import dataset
import ratings

HERE = Path(__file__).parent


@dataclass
class League:
    key: str
    name: str
    home: str
    team_codes: dict
    edition: Callable[[dict], int]
    captains: Callable[["League"], dict]
    current_name: dict = field(default_factory=dict)
    # Overseas players the T20I data cannot place, and home players it places abroad. Keyed by Cricsheet name.
    overseas_extra: set = field(default_factory=set)
    local: set = field(default_factory=set)
    # Keepers for the few team seasons where nobody made a stumping.
    keepers: set = field(default_factory=set)
    # A season is a full league table, so the season itself carries most of each card
    # rather than being blended back towards a player's usual level.
    season_weight: float = 10.0
    # BAT is log(average) + 2 log(strike rate): runs per dismissal, with more credit for how
    # fast they come, so a batter who is hard to get out but slow is not rated an elite one.
    runs_weight: float = 3.0
    # Nobody is projected to be out less than once in 50 balls, so a run of not outs is not
    # read as a batter who cannot be dismissed.
    out_floor: float = 0.02
    # A batter needs 150 balls in the season to carry a high BAT on his own numbers; below
    # that, anything above 80 is scaled back in proportion, as it is for bowlers.
    full_season_balls: float = 150
    # Every BAT rating gets up to this many points, tapering to nothing at 99.
    bat_lift: float = 4
    # BWL is a quarter economy and the rest runs per wicket, so tidy overs without wickets
    # are not a high rating.
    economy_weight: float = 0.25
    # A bowler needs a season's worth of overs (six full games) to carry a high BWL on his
    # own numbers; below that, anything above the 80 a typical frontline bowler gets is
    # scaled back in proportion, so a few good overs in a strong attack are not a 90.
    full_season_overs: float = 24

    @property
    def data(self):
        return HERE / "data" / self.key

    @property
    def raw(self):
        return self.data / "raw"

    @property
    def out(self):
        return HERE.parent / "src" / "data" / self.key


def build_dataset(lg):
    dataset.edition = lg.edition
    balls, appearances, innings = [], [], []
    for path in sorted((lg.raw / "matches").glob("*.json")):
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
    # League team sheets are not in batting order (and can carry substitutes), so a
    # player's position is where he actually came in, and those who did not bat follow
    # in team-sheet order.
    came_in = balls.groupby(["match", "bat_team", "batter"])["bat_pos"].min().rename("came_in")
    appearances = appearances.join(came_in, on=["match", "team", "player"])
    appearances["sheet"] = appearances["list_pos"]
    appearances["list_pos"] = (
        appearances.sort_values(["came_in", "sheet"], na_position="last").groupby(["match", "team"]).cumcount() + 1
    )
    appearances = appearances.drop(columns=["came_in", "sheet"])
    innings = pd.DataFrame(innings, columns=["match", "date", "edition", "innings", "bat_team", "bowl_team", "runs", "wickets", "balls", "winner"])
    lg.data.mkdir(parents=True, exist_ok=True)
    balls.to_pickle(lg.data / "balls.pkl")
    appearances.to_pickle(lg.data / "appearances.pkl")
    innings.to_pickle(lg.data / "innings.pkl")
    print(f"{balls['match'].nunique()} {lg.name} matches, {len(balls)} deliveries, {appearances['player'].nunique()} players")


def fit(lg):
    ratings.TOURNAMENT_WEIGHT = lg.season_weight
    balls = pd.read_pickle(lg.data / "balls_expected.pkl")
    appearances = pd.read_pickle(lg.data / "appearances.pkl")
    venues = {path.stem: json.loads(path.read_text())["info"].get("venue", "unknown") for path in (lg.raw / "matches").glob("*.json")}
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
    cards = ratings.rate(pd.DataFrame(cards), means, lg.runs_weight, lg.out_floor, lg.economy_weight)
    cards["bat"] = np.minimum(99, np.round(cards["bat"] + lg.bat_lift * ((99 - cards["bat"]) / 19).clip(0, 1))).astype(int)
    reliability = (cards["cup_balls"] / lg.full_season_balls).clip(upper=1)
    cards["bat"] = np.where(cards["bat"] > 80, np.round(80 + (cards["bat"] - 80) * reliability), cards["bat"]).astype(int)
    reliability = (cards["cup_bowled"] / 6 / lg.full_season_overs).clip(upper=1)
    cards["bwl"] = np.where(cards["bwl"] > 80, np.round(80 + (cards["bwl"] - 80) * reliability), cards["bwl"]).astype(int)
    cards.to_csv(lg.data / "cards.csv", index=False)
    report = {"context": json.loads((lg.data / "context_report.json").read_text()), "validation": table, "penalties": best, "means": means}
    (lg.data / "fit_report.json").write_text(json.dumps(report, indent=1) + "\n")
    print(cards[["bat", "pow", "bwl"]].describe().round(1))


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


def export(lg):
    import squads as wc_squads

    cards = pd.read_csv(lg.data / "cards.csv")
    innings = pd.read_pickle(lg.data / "innings.pkl")
    appearances = pd.read_pickle(lg.data / "appearances.pkl")
    report = json.loads((lg.data / "fit_report.json").read_text())
    t20 = pd.read_pickle(HERE / "data" / "appearances.pkl")
    country = t20.groupby("player")["team"].agg(lambda s: s.value_counts().index[0])
    names, alternates = display_names()
    leaders = lg.captains(lg)
    finals = innings[innings["date"] == innings.groupby("edition")["date"].transform("max")]
    champions = finals.groupby("edition")["winner"].first().to_dict()
    kept = appearances.groupby(["edition", "team", "player"])["kept"].any()
    # Cricsheet only shows a keeper through his stumpings, so anyone with one in the league
    # or in a T20I counts as a keeper in every season.
    kept_ever = appearances.groupby("player")["kept"].sum().add(t20.groupby("player")["kept"].sum(), fill_value=0)
    current = lambda team: lg.current_name.get(team, team)

    def overseas(pid, cricsheet):
        if cricsheet in lg.local:
            return False
        if cricsheet in lg.overseas_extra:
            return True
        return pid in country.index and country[pid] != lg.home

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
            keepers = set(side.loc[side["cricsheet"].isin(lg.keepers), "player"])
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
        squad = {"id": f"{lg.team_codes[team].lower()}{season}", "team": current(team), "code": lg.team_codes[team], "year": int(season), "players": players}
        if champion:
            squad["champion"] = True
        squads.append(squad)

    totals = innings.sort_values("runs", ascending=False).head(3)
    chases = innings[(innings["innings"] == 2) & (innings["winner"] == innings["bat_team"])].sort_values("runs", ascending=False).head(1)
    record = lambda row: {
        "runs": int(row.runs), "wickets": int(row.wickets), "team": current(row.bat_team), "against": current(row.bowl_team),
        "year": int(row.edition), "overs": f"{row.balls // 6}.{row.balls % 6}",
    }
    balls = pd.read_pickle(lg.data / "balls.pkl")
    model = {
        **report,
        "records": {"totals": [record(r) for r in totals.itertuples()], "chase": record(next(chases.itertuples()))},
        "counts": {"squads": len(squads), "cards": len(cards), "teams": int(cards["team"].map(lg.team_codes).nunique()), "editions": sorted(int(e) for e in cards["edition"].unique())},
        "matches": {"all": int(balls["match"].nunique()), "fitted": int(balls["match"].nunique()), "deliveries": int(len(balls))},
    }
    lg.out.mkdir(parents=True, exist_ok=True)
    (lg.out / "squads.json").write_text(json.dumps(squads, ensure_ascii=False, separators=(",", ":")) + "\n")
    (lg.out / "model.json").write_text(json.dumps(model, indent=1) + "\n")
    print(f"{len(squads)} squads, {len(cards)} cards, {sum(p.get('o', False) for s in squads for p in s['players'])} overseas cards")
    print("champions:", {s["id"] for s in squads if s.get("champion")})
    print("no captain:", no_captain)
    print("no keeper:", no_keeper)


def main(lg, steps):
    steps = steps or ["dataset", "context"]
    if "dataset" in steps:
        build_dataset(lg)
    if "context" in steps:
        context.main(lg.data)
    if "fit" in steps:
        fit(lg)
    if "export" in steps:
        export(lg)
