"""Flatten Cricsheet's men's T20I JSON into one row per delivery.

Writes ml/data/balls.pkl (deliveries with the match state before each ball)
and ml/data/appearances.pkl (one row per player per match, with the position
he was listed at on the team sheet).
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd

DATA = Path(__file__).parent / "data"
RAW = DATA / "raw"

WORLD_CUP_EVENTS = {"ICC World Twenty20", "World T20", "ICC Men's T20 World Cup"}
BOWLER_WICKETS = {"bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket"}
NOT_DISMISSALS = {"retired hurt", "retired not out"}


def edition(info):
    if info.get("event", {}).get("name") not in WORLD_CUP_EVENTS:
        return 0
    return int(str(info["dates"][0])[:4])


def parse_match(path):
    match = json.loads(path.read_text())
    info = match["info"]
    people = info.get("registry", {}).get("people", {})
    pid = lambda name: people.get(name, name)
    date = str(info["dates"][0])
    ed = edition(info)
    teams = info["teams"]
    balls, innings_rows = [], []
    keepers = set()
    target = np.nan
    regular = [inn for inn in match.get("innings", []) if not inn.get("super_over")]
    for number, inn in enumerate(regular[:2], start=1):
        bat_team = inn["team"]
        bowl_team = teams[1] if teams[0] == bat_team else teams[0]
        score = wickets = legal = 0
        order = {}
        for over in inn.get("overs", []):
            for ball in over["deliveries"]:
                for name in (ball["batter"], ball["non_striker"]):
                    order.setdefault(name, len(order) + 1)
                extras = ball.get("extras", {})
                wides = extras.get("wides", 0)
                noballs = extras.get("noballs", 0)
                out_striker = bowler_wicket = False
                kind = ""
                for wicket in ball.get("wickets", []):
                    if wicket["kind"] in NOT_DISMISSALS:
                        continue
                    kind = wicket["kind"]
                    if wicket["player_out"] == ball["batter"]:
                        out_striker = True
                    if kind in BOWLER_WICKETS:
                        bowler_wicket = True
                    if kind == "stumped":
                        keepers.update(pid(f["name"]) for f in wicket.get("fielders", []) if "name" in f)
                balls.append(
                    (
                        path.stem, date, ed, number, bat_team, bowl_team, over["over"],
                        pid(ball["batter"]), pid(ball["bowler"]), order[ball["batter"]],
                        ball["runs"]["batter"], wides, noballs, ball["runs"]["total"],
                        out_striker, bowler_wicket, kind, score, wickets, legal, target,
                    )
                )
                score += ball["runs"]["total"]
                wickets += sum(1 for w in ball.get("wickets", []) if w["kind"] not in NOT_DISMISSALS)
                legal += 0 if (wides or noballs) else 1
        innings_rows.append((path.stem, date, ed, number, bat_team, bowl_team, score, wickets, legal))
        if number == 1:
            target = score + 1
    winner = info.get("outcome", {}).get("winner", "")
    appearances = [
        (path.stem, date, ed, team, pid(name), name, position, pid(name) in keepers)
        for team, names in info.get("players", {}).items()
        for position, name in enumerate(names, start=1)
    ]
    return balls, appearances, [row + (winner,) for row in innings_rows]


def main():
    balls, appearances, innings = [], [], []
    for path in sorted((RAW / "t20s").glob("*.json")):
        b, a, i = parse_match(path)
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
    appearances = pd.DataFrame(
        appearances, columns=["match", "date", "edition", "team", "player", "name", "list_pos", "kept"]
    )
    appearances["date"] = pd.to_datetime(appearances["date"])
    innings = pd.DataFrame(
        innings,
        columns=["match", "date", "edition", "innings", "bat_team", "bowl_team", "runs", "wickets", "balls", "winner"],
    )
    balls.to_pickle(DATA / "balls.pkl")
    appearances.to_pickle(DATA / "appearances.pkl")
    innings.to_pickle(DATA / "innings.pkl")
    print(f"{balls['match'].nunique()} matches, {len(balls)} deliveries, {appearances['player'].nunique()} players")
    cups = balls[balls["edition"] > 0].groupby("edition")["match"].nunique()
    print("World Cup matches by edition:", cups.to_dict())


if __name__ == "__main__":
    main()
