/**
 * Tuning aid for the chase engine: npm run calibrate
 *
 * Prints how flat XIs of a given rating score, then lets two bots draft
 * thousands of sides from the real squads so the win rate a careful player
 * can expect is measured rather than guessed. npm run calibrate -- ipl (or bbl, cpl)
 * drafts from that league's squads under its overseas cap.
 */
import bblSquadsJson from "../src/data/bbl/squads.json";
import cplSquadsJson from "../src/data/cpl/squads.json";
import iplSquadsJson from "../src/data/ipl/squads.json";
import squadsJson from "../src/data/squads.json";
import { mulberry32 } from "../src/game/rng";
import { setLadder } from "../src/game/grades";
import { simulate } from "../src/game/sim";
import { openSlots, overseas, teamRatings } from "../src/game/team";
import { drawSquad } from "../src/game/teams";
import type { Pick, Player, Squad, XI } from "../src/game/types";

const league = (["ipl", "bbl", "cpl"] as const).find((key) => process.argv.includes(key)) ?? "wc";
const squads = { wc: squadsJson, ipl: iplSquadsJson, bbl: bblSquadsJson, cpl: cplSquadsJson }[league] as unknown as Squad[];
const OVERSEAS_MAX = { wc: 11, ipl: 4, bbl: 3, cpl: 4 }[league];
setLadder(league);
const rng = mulberry32(20260300);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.floor(q * (xs.length - 1))];

function flat(level: number): Pick[] {
  return Array.from({ length: 11 }, (_, i) => ({
    id: String(i), n: String(i), r: [1, 11], team: "", code: "", year: 0, role: "bat",
    b: i < 7 ? level : 45, p: i < 7 ? level : 62, bl: i >= 7 ? level : 6, wk: i === 0, cap: i === 1,
    cup: { m: 0, runs: 0, balls: 0, wkts: 0, econ: null },
  }));
}

function report(label: string, xis: Pick[][], runs = 1) {
  const scores: number[] = [];
  let wins = 0;
  for (const xi of xis)
    for (let i = 0; i < runs; i++) {
      const chase = simulate(xi, (rng() * 2 ** 32) >>> 0);
      scores.push(chase.score);
      wins += chase.won ? 1 : 0;
    }
  const ratings = xis.map(teamRatings);
  console.log(
    label.padEnd(26),
    `win ${((100 * wins) / scores.length).toFixed(1).padStart(5)}%`,
    `mean ${mean(scores).toFixed(0)}`,
    `p10 ${quantile(scores, 0.1)} p50 ${quantile(scores, 0.5)} p90 ${quantile(scores, 0.9)}`,
    `| bat ${mean(ratings.map((r) => r.bat)).toFixed(1)} pow ${mean(ratings.map((r) => r.pow)).toFixed(1)} bwl ${mean(ratings.map((r) => r.bwl)).toFixed(1)}`,
  );
}

function value(player: Player, slot: number, xi: XI) {
  const team = teamRatings(xi);
  const need = (player.wk && !team.keeper ? 1.5 : 0) + (player.cap && !team.captain ? 1 : 0);
  return (slot <= 7 ? (player.b + player.p) / 2 + Math.max(0, player.bl - 75) * 0.15 : 0.8 * player.bl + 0.2 * player.p) + need;
}

function draft(smart: boolean, rerolls: number): Pick[] {
  const xi: XI = Array(11).fill(null);
  const used = new Set<string>();
  for (let pick = 0; pick < 11; pick++) {
    for (;;) {
      const squad = drawSquad(squads, rng);
      const options = squad.players
        .filter((p) => !used.has(p.id.split("-")[1]) && !(p.o && overseas(xi) >= OVERSEAS_MAX))
        .flatMap((p) => openSlots(p, xi).map((slot) => ({ p, slot, v: smart ? value(p, slot, xi) : rng() })));
      if (!options.length) continue;
      const best = options.reduce((a, b) => (b.v > a.v ? b : a));
      if (smart && rerolls > 0 && best.v < 84) {
        rerolls -= 1;
        continue;
      }
      xi[best.slot - 1] = { ...best.p, team: squad.team, code: squad.code, year: squad.year };
      used.add(best.p.id.split("-")[1]);
      break;
    }
  }
  return xi as Pick[];
}

console.log("Flat XIs (top seven and four bowlers all at one rating)");
for (const level of [76, 80, 83, 85, 86, 87, 88, 89, 90, 91, 92, 94]) report(`rating ${level}`, [flat(level)], 4000);

console.log("\nDrafted XIs from the real squads");
report("random picks", Array.from({ length: 3000 }, () => draft(false, 0)));
report("greedy, no re-rolls", Array.from({ length: 6000 }, () => draft(true, 0)));
report("greedy, two re-rolls", Array.from({ length: 6000 }, () => draft(true, 2)));

const sample = Array.from({ length: 6000 }, () => draft(true, 2)).map(teamRatings);
for (const key of ["bat", "pow", "bwl"] as const)
  console.log(key, "greedy quantiles", [0.1, 0.5, 0.9, 0.99].map((q) => quantile(sample.map((r) => r[key]), q).toFixed(1)).join("  "));
