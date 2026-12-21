# The Chase 300

Spin a real T20 World Cup squad, take one player, place him where he actually batted, and repeat until you have an XI. Then chase 300 in twenty overs, ball by ball. A T20 take on [500-0.com](https://500-0.com), with every rating modelled from [Cricsheet](https://cricsheet.org) ball-by-ball data instead of set by hand.

## Run it

```
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`. `npm test` runs the game-engine tests and `npm run calibrate` prints how often flat and bot-drafted XIs win.

## Deploy

The game is a static Vite build served by a Cloudflare Worker with static assets (`wrangler.jsonc`, worker `the-chase-300`). Unknown paths such as `/cpl` fall back to `index.html`.

```
npm run preview   # build, then serve dist/ on workerd at http://localhost:8787
npm run deploy    # build, then wrangler deploy
```

With Workers Builds, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. No bindings, secrets or environment variables are needed.

## How a chase is decided

Each player carries three ratings on a 1 to 99 scale.

- **BAT** is survival: how rarely he gets out. The seven players you place at one to seven make up the side's Batting.
- **POW** is scoring: strike rate and six-hitting. The seven biggest hitters count, wherever they bat.
- **BWL** is the bowlers' morale. They never bowl in a chase, but the four best lift or drag every batter, and an XI with fewer than three bowlers rated 70+ takes a heavy penalty. No keeper or no captain costs a little more.

The engine in `src/game/sim.ts` draws every ball from the striker's own card, so a tailender exposed in the eighth over really does bat like one. Its constants were tuned with `scripts/calibrate.ts` so that an XI averaging 91 across the three departments wins about half the time, a bot that always takes the best card on offer wins about 2% of drafts, and sides with two LEGENDARY grades and one WORLD CLASS win roughly a third of the time.

## The rating models

The pipeline lives in `ml/` and needs Python 3.11+ with `pip install -r ml/requirements.txt`.

```
python ml/fetch.py      # Cricsheet T20Is and register, Wikipedia squad pages -> ml/data/raw
python ml/dataset.py    # one row per delivery with the match state before it
python ml/context.py    # what an average player does in each situation
python ml/squads.py     # display names, captains and keepers -> ml/squad_meta.json
python ml/ratings.py    # player effects and cards -> src/data/squads.json, src/data/model.json
```

1. **Context models.** Five gradient-boosted models predict runs off the bat, the chance of a six, the chance the striker is out, runs conceded and the chance of a bowler's wicket from the match situation: innings, over, run rate, required rate and era. Predictions are made out of fold, grouped by match. Wickets in hand are deliberately left out, and survival is adjusted for era only, so that the gap between a tailender and a top-order batter stays in the player effects rather than being explained away by the situation.
2. **Player effects.** For each World Cup, a ridge-regularised adjusted plus-minus model explains every delivery's result against that expectation by batter, bowler, both teams, the ground and the batting position, all at once. It is fitted on T20Is between World Cup nations from three years before the tournament to one year after, with a time decay, and deliveries at the tournament itself weighted three times. Runs off a strong attack count for more, and small samples are pulled back to their team and position.
3. **Validation.** The ridge penalty is chosen by forward validation: fit on the three years before a World Cup, score on that World Cup. The chosen penalties and held-out gains are written to `src/data/model.json` and shown on the home page.
4. **Cards.** Effects become projected averages, strike rates and economies, then z-scores against World Cup top-seven batters and frontline bowlers, then ratings on a fixed curve where 80 is typical. Part-time bowlers are scaled down by overs bowled per match. The batting range comes from where a player was listed on the team sheet.

`python ml/inspect_cards.py` prints the top cards, and `python ml/inspect_cards.py 2024 India` prints one squad.

## Data notes

- A squad is everyone who took the field for that side at that World Cup: 144 squads and 1,903 cards from the ten tournaments between 2007 and 2026.
- Cricsheet has withheld every Afghanistan men's match since November 2024, so Afghanistan has no squads here and matches against them are missing from everyone else's numbers.
- Cricsheet does not record captains or designated keepers. Those, and full display names, come from Wikipedia's squad pages and are checked in as `ml/squad_meta.json`.
- The stadium backdrop is drawn in SVG in `src/components/Stadium.tsx`. The game ships no image files.

A fan-made game, not affiliated with 500-0.com or any cricket board.
