"""Context models: what an average T20I player does in a given match state.

Five gradient-boosted models predict, from the match situation alone, the runs
off the bat, the chance the striker is out, the chance of a six, the runs the
bowler concedes and the chance the bowler takes a wicket. Predictions are made
out of fold (grouped by match), so every delivery gets an expectation from a
model that never saw its match. Player ratings are built on the gap between
what happened and these expectations.
"""
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.metrics import log_loss, mean_squared_error
from sklearn.model_selection import GroupKFold

DATA = Path(__file__).parent / "data"

# Wickets in hand are left out on purpose: a side seven down is mostly a sign that
# tailenders are batting, and that has to stay in the player effects.
FEATURES = ["innings", "over", "legal_balls", "run_rate", "required_rate", "year"]
# Survival is only adjusted for era and innings. Adjusting it for the over as well
# would compare tailenders with the slog overs they bat in and hide how much
# sooner they get out than a top-order batter.
SURVIVAL_FEATURES = ["innings", "year"]
TARGETS = {
    "runs_bat": ("faced", "regression", FEATURES),
    "out_striker": ("faced", "classification", SURVIVAL_FEATURES),
    "six": ("faced", "classification", FEATURES),
    "conceded": ("all", "regression", FEATURES),
    "bowler_wicket": ("all", "classification", FEATURES),
}


def features(balls):
    left = (120 - balls["legal_balls"]).clip(lower=1)
    frame = pd.DataFrame(
        {
            "innings": balls["innings"],
            "over": balls["over"],
            "legal_balls": balls["legal_balls"],
            "run_rate": np.where(balls["legal_balls"] > 0, balls["score"] / balls["legal_balls"].clip(lower=1) * 6, np.nan),
            "required_rate": ((balls["target"] - balls["score"]) / left * 6).clip(upper=36),
            "year": balls["date"].dt.year + balls["date"].dt.day_of_year / 366,
        }
    )
    return frame[FEATURES]


def main(data=DATA):
    balls = pd.read_pickle(data / "balls.pkl")
    everything = features(balls)
    folds = list(GroupKFold(n_splits=5).split(everything, groups=balls["match"]))
    report = []
    for target, (rows, kind, columns) in TARGETS.items():
        X = everything[columns]
        mask = balls["faced"].to_numpy() if rows == "faced" else np.ones(len(balls), bool)
        y = balls[target].to_numpy(float)
        expected = np.full(len(balls), np.nan)
        for train, test in folds:
            train, test = train[mask[train]], test[mask[test]]
            if kind == "regression":
                model = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.06, max_leaf_nodes=31, min_samples_leaf=200)
                expected[test] = model.fit(X.iloc[train], y[train]).predict(X.iloc[test])
            else:
                model = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.06, max_leaf_nodes=31, min_samples_leaf=200)
                expected[test] = model.fit(X.iloc[train], y[train]).predict_proba(X.iloc[test])[:, 1]
        balls[f"x_{target}"] = expected
        base = np.full(mask.sum(), y[mask].mean())
        if kind == "regression":
            score, baseline, metric = mean_squared_error(y[mask], expected[mask]), mean_squared_error(y[mask], base), "mse"
        else:
            score, baseline, metric = log_loss(y[mask], expected[mask]), log_loss(y[mask], base), "logloss"
        report.append({"target": target, "metric": metric, "model": round(score, 5), "mean_only": round(baseline, 5), "gain_pct": round(100 * (1 - score / baseline), 2)})
        print(report[-1])
    balls.to_pickle(data / "balls_expected.pkl")
    pd.DataFrame(report).to_json(data / "context_report.json", orient="records", indent=2)


if __name__ == "__main__":
    main()
