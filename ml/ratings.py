"""Turn deliveries into BAT, POW and BWL cards for every T20 World Cup squad.

For each World Cup this fits a ridge-regularised adjusted plus-minus model on
the T20Is between World Cup nations around it. Every delivery's result, minus what the context models
expected, is explained by who batted, who bowled, the two teams, the ground and
the batting position. Solving for all of them at once credits a batter for
scoring off good bowling and discounts runs taken off weak attacks, and the
ridge penalty pulls small samples back to their team and position.

The penalty strength is chosen by forward validation: fit on the three years
before a World Cup, score on the World Cup itself.
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import sparse
from scipy.linalg import cho_factor, cho_solve

HERE = Path(__file__).parent
DATA = HERE / "data"
OUT = HERE.parent / "src" / "data"

BAT_TARGETS = ["runs_bat", "out_striker", "six"]
BOWL_TARGETS = ["conceded", "bowler_wicket"]
PENALTIES = [100, 200, 400, 800, 1600, 3200]
TEAM_PENALTY = 500
VENUE_PENALTY = 500
YEARS_BEFORE, YEARS_AFTER = 3, 1
HALF_LIFE_BEFORE, HALF_LIFE_AFTER = 540, 270
TOURNAMENT_WEIGHT = 3.0
BUCKETS = [1, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8]
# Cards for batters who usually bat in the top six share one position effect, so an
# opener or a No. 3 is not credited for the slot over a No. 4 or 5. It predicts the
# next World Cup better than the slot's own effect. No. 7 and below keep theirs.
TOP_ORDER_BUCKETS = [1, 2, 3, 4, 5]

# z-score to rating: 80 is a typical World Cup top-seven batter or frontline bowler.
CURVE_Z = [-9, -4, -3, -2, -1, 0, 1, 2, 3, 4]
CURVE_RATING = [10, 34, 47, 62, 73, 80, 85.5, 91, 96, 99]
BOWLER_MIN = 70
# The side that won the final played its best cricket when it mattered most, so its
# cards get a small lift: BAT and POW for everyone, BWL for anyone who bowled regularly.
CHAMPION_BONUS = 2

TEAM_CODES = {
    "Afghanistan": "AFG", "Australia": "AUS", "Bangladesh": "BAN", "Canada": "CAN", "England": "ENG",
    "Hong Kong": "HKG", "India": "IND", "Ireland": "IRE", "Italy": "ITA", "Kenya": "KEN", "Namibia": "NAM",
    "Nepal": "NEP", "Netherlands": "NED", "New Zealand": "NZ", "Oman": "OMA", "Pakistan": "PAK",
    "Papua New Guinea": "PNG", "Scotland": "SCO", "South Africa": "SA", "Sri Lanka": "SL", "Uganda": "UGA",
    "United Arab Emirates": "UAE", "United States of America": "USA", "West Indies": "WI", "Zimbabwe": "ZIM",
}


def weights(balls, start, end, edition, include_after=True):
    before = (start - balls["date"]).dt.days.clip(lower=0)
    after = (balls["date"] - end).dt.days.clip(lower=0)
    w = 0.5 ** (before / HALF_LIFE_BEFORE) * 0.5 ** (after / HALF_LIFE_AFTER)
    w = np.where(balls["edition"] == edition, TOURNAMENT_WEIGHT, w)
    lo = start - pd.DateOffset(years=YEARS_BEFORE)
    hi = end + pd.DateOffset(years=YEARS_AFTER) if include_after else start - pd.Timedelta(days=1)
    return np.where((balls["date"] >= lo) & (balls["date"] <= hi), w, 0.0)


class Design:
    """One-hot columns for batter, bowler, both teams, venue and batting position."""

    def __init__(self, rows):
        self.index, self.penalty, offset = {}, [], 0
        groups = [
            ("batter", rows["batter"], None),
            ("bowler", rows["bowler"], None),
            ("bat_team", rows["bat_team"], TEAM_PENALTY),
            ("bowl_team", rows["bowl_team"], TEAM_PENALTY),
            ("venue", rows["venue"], VENUE_PENALTY),
            ("bucket", rows["bucket"], 1.0),
        ]
        for name, values, penalty in groups:
            keys = pd.unique(values)
            self.index[name] = (offset, {key: i for i, key in enumerate(keys)})
            self.penalty += [penalty] * len(keys)
            offset += len(keys)
        self.width = offset
        self.player_columns = np.array([p is None for p in self.penalty])

    def matrix(self, rows):
        cols, data, ptr = [], [], []
        n = len(rows)
        for name, (offset, lookup) in self.index.items():
            col = rows[name].map(lookup)
            known = col.notna().to_numpy()
            cols.append(np.where(known, col.fillna(0).to_numpy(int) + offset, 0))
            data.append(known.astype(float))
            ptr.append(np.arange(n))
        return sparse.csr_matrix((np.concatenate(data), (np.concatenate(ptr), np.concatenate(cols))), shape=(n, self.width))

    def solve(self, X, w, Y, penalty):
        Xw = X.multiply(w[:, None]).tocsr()
        gram = (X.T @ Xw).toarray()
        gram[np.diag_indices_from(gram)] += np.where(self.player_columns, penalty, [p or 0 for p in self.penalty])
        return cho_solve(cho_factor(gram, overwrite_a=True), X.T @ (Y * w[:, None]))

    def effect(self, coef, group, key):
        offset, lookup = self.index[group]
        return coef[offset + lookup[key]] if key in lookup else 0.0


def residuals(rows, targets):
    return np.nan_to_num(np.column_stack([rows[t].to_numpy(float) - rows[f"x_{t}"].to_numpy(float) for t in targets]))


def forward_validation(balls, editions):
    """Score each penalty on World Cups the fit never saw."""
    gains = {t: {p: [] for p in PENALTIES} for t in BAT_TARGETS + BOWL_TARGETS}
    for edition, (start, end) in editions.items():
        w = weights(balls, start, end, edition, include_after=False)
        train = balls[w > 0]
        if train["match"].nunique() < 100:
            continue
        test = balls[balls["edition"] == edition]
        design = Design(train)
        X, X_test = design.matrix(train), design.matrix(test)
        for targets, column in ((BAT_TARGETS, "faced"), (BOWL_TARGETS, None)):
            keep = train[column].to_numpy(float) if column else 1.0
            keep_test = test[column].to_numpy(bool) if column else np.ones(len(test), bool)
            Y, Y_test = residuals(train, targets), residuals(test, targets)[keep_test]
            for penalty in PENALTIES:
                coef = design.solve(X, w[w > 0] * keep, Y, penalty)
                predicted = (X_test @ coef)[keep_test]
                for i, target in enumerate(targets):
                    base = np.mean(Y_test[:, i] ** 2)
                    gains[target][penalty].append(100 * (1 - np.mean((Y_test[:, i] - predicted[:, i]) ** 2) / base))
        print("validated", edition, flush=True)
    table = {t: {p: round(float(np.mean(v)), 4) for p, v in by.items()} for t, by in gains.items()}
    best = {t: max(by, key=by.get) for t, by in table.items()}
    return table, best


def weighted_quantile(values, w, q):
    order = np.argsort(values)
    cumulative = np.cumsum(w[order]) / w.sum()
    return values[order][np.searchsorted(cumulative, q)]


def position_range(positions, w):
    lo, hi = int(weighted_quantile(positions, w, 0.2)), int(weighted_quantile(positions, w, 0.8))
    middle = float(np.average(positions, weights=w))
    while hi - lo > 3:
        if middle - lo > hi - middle:
            lo += 1
        else:
            hi -= 1
    while hi - lo < 2:
        if hi == 11 or (lo > 1 and middle - lo < hi - middle):
            lo -= 1
        else:
            hi += 1
    return lo, hi, middle


def fit_edition(balls, appearances, edition, start, end, best):
    w = weights(balls, start, end, edition)
    rows = balls[w > 0]
    w = w[w > 0]
    design = Design(rows)
    X = design.matrix(rows)
    coef = {}
    for targets, column in ((BAT_TARGETS, "faced"), (BOWL_TARGETS, None)):
        keep = rows[column].to_numpy(float) if column else 1.0
        Y = residuals(rows, targets)
        for penalty in sorted({best[t] for t in targets}):
            solved = design.solve(X, w * keep, Y, penalty)
            for i, target in enumerate(targets):
                if best[target] == penalty:
                    coef[target] = solved[:, i]

    aw = weights(appearances, start, end, edition)
    seen = appearances[aw > 0].assign(w=aw[aw > 0])
    rows = rows.assign(w=w)
    bowled = rows[(rows["wides"] == 0) & (rows["noballs"] == 0)].groupby("bowler")["w"].sum()
    faced = rows[rows["faced"]].groupby("batter")["w"].sum()
    cup = balls[balls["edition"] == edition]
    cup_bat = cup[cup["faced"]].groupby("batter").agg(runs=("runs_bat", "sum"), balls=("runs_bat", "size"), outs=("out_striker", "sum"))
    cup_bowl = cup.groupby("bowler").agg(conceded=("conceded", "sum"), wickets=("bowler_wicket", "sum"))
    cup_bowl["balls"] = cup[(cup["wides"] == 0) & (cup["noballs"] == 0)].groupby("bowler").size()

    cards = []
    squad = appearances[appearances["edition"] == edition]
    for (team, player), games in squad.groupby(["team", "player"]):
        history = seen[seen["player"] == player]
        lo, hi, middle = position_range(history["list_pos"].clip(upper=11).to_numpy(), history["w"].to_numpy())
        bucket = BUCKETS[int(round(middle)) - 1]
        slot = TOP_ORDER_BUCKETS if bucket in TOP_ORDER_BUCKETS else [bucket]
        bat = {t: design.effect(coef[t], "batter", player) + design.effect(coef[t], "bat_team", team) + np.mean([design.effect(coef[t], "bucket", b) for b in slot]) for t in BAT_TARGETS}
        bowl = {t: design.effect(coef[t], "bowler", player) + design.effect(coef[t], "bowl_team", team) for t in BOWL_TARGETS}
        cards.append(
            {
                "edition": edition, "team": team, "player": player, "cricsheet": games["name"].iloc[0],
                "games": len(games), "lo": lo, "hi": hi, "position": middle,
                "kept": bool(history["kept"].any()),
                "e_run": bat["runs_bat"], "e_out": bat["out_striker"], "e_six": bat["six"],
                "e_conc": bowl["conceded"], "e_wkt": bowl["bowler_wicket"],
                "balls_faced_w": float(faced.get(player, 0.0)),
                "overs_per_match": float(bowled.get(player, 0.0) / 6 / history["w"].sum()),
                "cup_runs": int(cup_bat["runs"].get(player, 0)), "cup_balls": int(cup_bat["balls"].get(player, 0)),
                "cup_outs": int(cup_bat["outs"].get(player, 0)),
                "cup_wickets": int(cup_bowl["wickets"].get(player, 0)), "cup_conceded": int(cup_bowl["conceded"].get(player, 0)),
                "cup_bowled": int(cup_bowl["balls"].get(player, 0) if player in cup_bowl.index and not np.isnan(cup_bowl["balls"].get(player)) else 0),
            }
        )
    return cards


def zscore(values, reference):
    return (values - values[reference].mean()) / values[reference].std()


def rate(cards, means, runs_weight=0.5, out_floor=0.012, economy_weight=0.5):
    batters = (cards["position"] <= 7.5).to_numpy()
    bowlers = (cards["overs_per_match"] >= 2.5).to_numpy()
    runs = (means["runs_bat"] + cards["e_run"]).clip(lower=0.3)
    outs = (means["out_striker"] + cards["e_out"]).clip(lower=out_floor)
    cards["proj_sr"] = 100 * runs
    cards["proj_avg"] = runs / outs
    survival = runs_weight * np.log(runs) - np.log(outs)
    power = 0.7 * zscore(cards["e_run"], batters) + 0.3 * zscore(cards["e_six"], batters)
    conceded = (means["conceded"] + cards["e_conc"]).clip(lower=0.5)
    wickets = (means["bowler_wicket"] + cards["e_wkt"]).clip(lower=0.01)
    cards["proj_econ"] = 6 * conceded
    cards["proj_bowl_avg"] = conceded / wickets
    attack = economy_weight * zscore(-conceded, bowlers) + (1 - economy_weight) * zscore(-np.log(conceded / wickets), bowlers)
    curve = lambda z: np.interp(z, CURVE_Z, CURVE_RATING)
    cards["bat"] = np.round(curve(zscore(survival, batters))).astype(int)
    cards["pow"] = np.round(curve(zscore(power, batters))).astype(int)
    quality = curve(zscore(attack, bowlers))
    workload = (cards["overs_per_match"] / 2.5).clip(upper=1) ** 0.6
    cards["bwl"] = np.round(6 + (quality - 6) * workload).astype(int)
    return cards


def export(cards, innings, report):
    """Write the squads the game drafts from, plus the numbers its ratings page quotes."""
    meta = json.loads((HERE / "squad_meta.json").read_text())
    cups = innings[innings["edition"] > 0]
    finals = cups[cups["date"] == cups.groupby("edition")["date"].transform("max")]
    champions = finals.groupby("edition")["winner"].first().to_dict()
    squads = []
    for (edition, team), side in cards.groupby(["edition", "team"]):
        listed = meta[str(edition)][team]
        keepers = {p for p in side["player"] if listed[p]["wk"] or (listed[p]["wk"] is None and side.set_index("player").at[p, "kept"])}
        if not keepers:
            keepers = set(side.loc[side["kept"], "player"])
        champion = champions.get(edition) == team
        bonus = CHAMPION_BONUS if champion else 0
        players = []
        for card in side.sort_values("position").itertuples():
            bowler = card.bwl >= BOWLER_MIN
            role = ("ar" if card.lo <= 7 else "bowl") if bowler else ("bowl" if card.lo >= 8 and card.overs_per_match >= 1 else "bat")
            player = {
                "id": f"{edition}-{card.player}", "n": listed[card.player]["name"], "r": [card.lo, card.hi],
                "b": min(99, card.bat + bonus), "p": min(99, card.pow + bonus),
                "bl": min(99, card.bwl + (bonus if card.overs_per_match >= 1 else 0)), "role": role,
                "cup": {
                    "m": card.games, "runs": card.cup_runs, "balls": card.cup_balls, "wkts": card.cup_wickets,
                    "econ": round(6 * card.cup_conceded / card.cup_bowled, 2) if card.cup_bowled else None,
                },
            }
            if card.player in keepers:
                player["wk"] = True
            if listed[card.player]["c"]:
                player["cap"] = True
            players.append(player)
        squad = {"id": f"{TEAM_CODES[team].lower()}{edition}", "team": team, "code": TEAM_CODES[team], "year": int(edition), "players": players}
        if champion:
            squad["champion"] = True
        squads.append(squad)

    cups = innings[(innings["edition"] > 0)]
    totals = cups.sort_values("runs", ascending=False).head(3)
    chases = cups[(cups["innings"] == 2) & (cups["winner"] == cups["bat_team"])].sort_values("runs", ascending=False).head(1)
    record = lambda row: {
        "runs": int(row.runs), "wickets": int(row.wickets), "team": row.bat_team, "against": row.bowl_team,
        "year": int(row.edition), "overs": f"{row.balls // 6}.{row.balls % 6}",
    }
    report["records"] = {"totals": [record(r) for r in totals.itertuples()], "chase": record(next(chases.itertuples()))}
    report["counts"] = {"squads": len(squads), "cards": len(cards), "nations": int(cards["team"].nunique()), "editions": sorted(int(e) for e in cards["edition"].unique())}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "squads.json").write_text(json.dumps(squads, ensure_ascii=False, separators=(",", ":")) + "\n")
    (OUT / "model.json").write_text(json.dumps(report, indent=1) + "\n")


def main():
    balls = pd.read_pickle(DATA / "balls_expected.pkl")
    appearances = pd.read_pickle(DATA / "appearances.pkl")
    innings = pd.read_pickle(DATA / "innings.pkl")
    venues = {}
    for path in (DATA / "raw" / "t20s").glob("*.json"):
        venues[path.stem] = json.loads(path.read_text())["info"].get("venue", "unknown")
    total_matches = balls["match"].nunique()
    nations = set(appearances.loc[appearances["edition"] > 0, "team"])
    balls = balls[balls["bat_team"].isin(nations) & balls["bowl_team"].isin(nations)].copy()
    appearances = appearances[appearances["match"].isin(set(balls["match"]))]
    print(f"{balls['match'].nunique()} matches between the {len(nations)} World Cup nations")
    balls["venue"] = balls["match"].map(venues)
    balls["bucket"] = balls["bat_pos"].clip(upper=11).map(lambda p: BUCKETS[p - 1])
    spans = balls[balls["edition"] > 0].groupby("edition")["date"].agg(["min", "max"])
    editions = {int(e): (row["min"], row["max"]) for e, row in spans.iterrows()}

    table, best = forward_validation(balls, editions)
    print("held-out gain % by penalty:", json.dumps(table, indent=1))
    print("chosen penalties:", best)

    cards = []
    for edition, (start, end) in editions.items():
        cards += fit_edition(balls, appearances, edition, start, end, best)
        print("fitted", edition, flush=True)
    means = {t: float(balls.loc[balls["faced"] if t in BAT_TARGETS else slice(None), t].mean()) for t in BAT_TARGETS + BOWL_TARGETS}
    cards = rate(pd.DataFrame(cards), means)
    cards.to_csv(DATA / "cards.csv", index=False)
    report = {
        "context": json.loads((DATA / "context_report.json").read_text()),
        "validation": table,
        "penalties": best,
        "means": means,
        "matches": {"all": int(total_matches), "fitted": int(balls["match"].nunique()), "deliveries": int(len(balls))},
    }
    export(cards, innings, report)
    print(cards[["bat", "pow", "bwl"]].describe().round(1))


if __name__ == "__main__":
    main()
