import type { Pick, XI } from "./types";

export const BOWLER_MIN = 70;
export const BOWLERS_NEEDED = 3;

export interface TeamRatings {
  bat: number;
  pow: number;
  bwl: number;
  keeper: boolean;
  captain: boolean;
  bowlers: number;
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const best = (values: number[], count: number) => mean([...values].sort((a, b) => b - a).slice(0, count));

/** Batting is the top seven as placed; power and bowling are the best seven and best four anywhere in the XI. */
export function teamRatings(xi: XI): TeamRatings {
  const picked = xi.filter((p): p is Pick => p !== null);
  const keeper = picked.some((p) => p.wk);
  const captain = picked.some((p) => p.cap);
  const topSeven = xi.slice(0, 7).filter((p): p is Pick => p !== null);
  return {
    bat: mean(topSeven.map((p) => p.b)) - (keeper ? 0 : 0.5) - (captain ? 0 : 0.5),
    pow: best(picked.map((p) => p.p), 7),
    bwl: best(picked.map((p) => p.bl), 4),
    keeper,
    captain,
    bowlers: picked.filter((p) => p.bl >= BOWLER_MIN).length,
  };
}

export const OVERSEAS_MAX = 4;
export const overseas = (xi: XI) => xi.filter((p) => p?.o).length;

export const openSlots = (player: { r: [number, number] }, xi: XI) =>
  xi.map((taken, i) => (taken === null && i + 1 >= player.r[0] && i + 1 <= player.r[1] ? i + 1 : 0)).filter(Boolean);
