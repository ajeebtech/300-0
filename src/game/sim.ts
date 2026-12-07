import { chaseable } from "./grades";
import { mulberry32 } from "./rng";
import { BOWLERS_NEEDED, teamRatings, type TeamRatings } from "./team";
import type { Pick } from "./types";

export const TARGET = 300;
export const BALLS = 120;

/**
 * Every ball is drawn from the striker's own card. BAT sets how often he gets
 * out, POW sets how often he finds the rope. The bowlers never bowl: the four
 * best set the dressing-room morale that lifts or drags every batter.
 */
export const TUNING = {
  par: 90.7,
  outAtPar: 0.037,
  outPerPoint: 0.075,
  outMin: 0.012,
  outMax: 0.2,
  sixAtPar: 0.132,
  sixPerPoint: 0.128,
  fourAtPar: 0.185,
  fourPerPoint: 0.043,
  belowPar: 0.53,
  single: 0.34,
  two: 0.08,
  three: 0.006,
  wide: 0.028,
  teamPowerShare: 0.3,
  moraleCentre: 87,
  moralePerPoint: 0.665,
  moraleMin: -4,
  moraleMax: 2.5,
  tooFewBowlers: 6,
  noKeeper: 1,
  noCaptain: 1,
};

export type Dismissal = "Caught" | "Bowled" | "LBW" | "Run out" | "Stumped" | "Caught & bowled";
const DISMISSALS: [Dismissal, number][] = [
  ["Caught", 0.58],
  ["Bowled", 0.16],
  ["LBW", 0.09],
  ["Run out", 0.08],
  ["Stumped", 0.05],
  ["Caught & bowled", 0.04],
];

export interface Ball {
  legal: number;
  striker: number;
  runs: number;
  wide: boolean;
  out: Dismissal | null;
  score: number;
  wickets: number;
}

export interface Innings {
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: Dismissal | null;
  batted: boolean;
}

export interface Fall {
  wicket: number;
  score: number;
  batter: number;
  legal: number;
}

export interface Chase {
  seed: number;
  balls: Ball[];
  card: Innings[];
  fall: Fall[];
  score: number;
  wickets: number;
  legal: number;
  extras: number;
  won: boolean;
  ratings: TeamRatings;
}

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

/**
 * The chase follows the grades: a side that is legendary in two departments and world class
 * in the third always gets there, and any other side never does. The innings is played ball
 * by ball from the seed. If it lands on the wrong side of 300, it is replayed from the next
 * seed with the dressing room a little more (or less) sure of itself each time, so even a
 * side only just over the bar finds its way home, and the same seed always tells the same story.
 */
export function simulate(xi: Pick[], seed: number): Chase {
  const wins = chaseable(teamRatings(xi));
  let chase = play(xi, seed, 0);
  for (let attempt = 1; chase.won !== wins; attempt++) chase = play(xi, (seed + attempt * 0x9e3779b9) >>> 0, (wins ? 0.1 : -0.1) * attempt);
  return { ...chase, seed };
}

function play(xi: Pick[], seed: number, lift: number): Chase {
  const rng = mulberry32(seed);
  const ratings = teamRatings(xi);
  const t = TUNING;
  const morale =
    clamp((ratings.bwl - t.moraleCentre) * t.moralePerPoint, t.moraleMin, t.moraleMax) -
    (ratings.bowlers < BOWLERS_NEEDED ? t.tooFewBowlers : 0) +
    lift;
  const leadership = (ratings.keeper ? 0 : t.noKeeper) + (ratings.captain ? 0 : t.noCaptain);
  const card: Innings[] = xi.map(() => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: null, batted: false }));
  const balls: Ball[] = [];
  const fall: Fall[] = [];
  let striker = 0;
  let other = 1;
  let next = 2;
  let score = 0;
  let wickets = 0;
  let legal = 0;
  let extras = 0;
  card[0].batted = card[1].batted = true;

  while (legal < BALLS && wickets < 10 && score < TARGET) {
    if (rng() < t.wide) {
      score += 1;
      extras += 1;
      balls.push({ legal, striker, runs: 1, wide: true, out: null, score, wickets });
      continue;
    }
    const me = card[striker];
    const over = Math.floor(legal / 6);
    const left = BALLS - legal;
    const required = ((TARGET - score) / left) * 6;
    const survival = xi[striker].b + morale - leadership;
    const power = (1 - t.teamPowerShare) * xi[striker].p + t.teamPowerShare * ratings.pow + morale;

    let risk = 1;
    let six = 1;
    let four = 1;
    if (me.balls < 4) {
      risk *= 1.25;
      six *= 0.8;
    } else if (me.balls >= 15) {
      risk *= 0.9;
      six *= 1.1;
    }
    if (over < 6) four *= 1.15;
    if (over >= 15) {
      six *= 1.15;
      risk *= 1.15;
    }
    if (left <= 30 && required > 18) {
      six *= 1.2;
      risk *= 1.3;
    }

    const edge = (rating: number) => (rating >= t.par ? rating - t.par : (rating - t.par) * t.belowPar);
    const pOut = clamp(t.outAtPar * Math.exp(-t.outPerPoint * edge(survival)) * risk, t.outMin, t.outMax);
    const pSix = clamp(t.sixAtPar * Math.exp(t.sixPerPoint * edge(power)) * six, 0.008, 0.36);
    const pFour = clamp(t.fourAtPar * Math.exp(t.fourPerPoint * edge(power)) * four, 0.03, 0.3);
    const roll = rng();
    legal += 1;
    me.balls += 1;

    if (roll < pOut) {
      let pick = rng();
      me.out = DISMISSALS.find(([, share]) => (pick -= share) < 0)?.[0] ?? "Caught";
      wickets += 1;
      fall.push({ wicket: wickets, score, batter: striker, legal });
      balls.push({ legal, striker, runs: 0, wide: false, out: me.out, score, wickets });
      if (next < xi.length) {
        striker = next;
        card[striker].batted = true;
        next += 1;
      }
    } else {
      const shot = rng();
      let runs = 0;
      if (shot < pSix) runs = 6;
      else if (shot < pSix + pFour) runs = 4;
      else if (shot < pSix + pFour + t.three) runs = 3;
      else if (shot < pSix + pFour + t.three + t.two) runs = 2;
      else if (shot < pSix + pFour + t.three + t.two + t.single) runs = 1;
      me.runs += runs;
      if (runs === 4) me.fours += 1;
      if (runs === 6) me.sixes += 1;
      score += runs;
      balls.push({ legal, striker, runs, wide: false, out: null, score, wickets });
      if (runs % 2 === 1) [striker, other] = [other, striker];
    }
    if (legal % 6 === 0) [striker, other] = [other, striker];
  }

  return { seed, balls, card, fall, score, wickets, legal, extras, won: score >= TARGET, ratings };
}

export const overs = (legal: number) => `${Math.floor(legal / 6)}.${legal % 6}`;
