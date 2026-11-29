"""Print the cards for a quick face-validity check: python ml/inspect_cards.py [year team]..."""
import sys
from pathlib import Path

import pandas as pd

pd.set_option("display.width", 250)
pd.set_option("display.max_rows", 200)
cards = pd.read_csv(Path(__file__).parent / "data" / "cards.csv")
cols = ["edition", "team", "cricsheet", "lo", "hi", "bat", "pow", "bwl", "proj_sr", "proj_avg", "proj_econ", "proj_bowl_avg", "overs_per_match", "balls_faced_w"]
if len(sys.argv) > 2:
    for year, team in zip(sys.argv[1::2], sys.argv[2::2]):
        print(cards[(cards.edition == int(year)) & (cards.team == team)].sort_values("position")[cols].round(1).to_string())
    sys.exit()
for key in ("bat", "pow", "bwl"):
    print(cards.sort_values(key, ascending=False)[cols].head(22).round(1).to_string())
top = cards[cards.position <= 7.5]
for key in ("bat", "pow"):
    print(key, {t: int((top[key] >= t).sum()) for t in (80, 85, 88, 90, 93, 95)}, len(top))
bowlers = cards[cards.overs_per_match >= 2.5]
print("bwl", {t: int((bowlers.bwl >= t).sum()) for t in (80, 85, 88, 90, 93, 95)}, len(bowlers))
print(cards.groupby("team")[["bat", "pow"]].mean().join(bowlers.groupby("team")["bwl"].mean()).round(1).sort_values("bat").T.to_string())
