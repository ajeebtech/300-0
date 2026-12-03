import { LEAGUE } from "./league";
import type { Chase } from "./sim";
import type { Difficulty, Pick } from "./types";

const KEY = LEAGUE === "wc" ? "chase300.career.v1" : `chase300.${LEAGUE}.career.v1`;

export interface Entry {
  when: number;
  score: number;
  wickets: number;
  legal: number;
  won: boolean;
  difficulty: Difficulty;
  xi: string[];
}

export function loadCareer(): Entry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function recordChase(chase: Chase, xi: Pick[], difficulty: Difficulty) {
  const entry: Entry = {
    when: Date.now(),
    score: chase.score,
    wickets: chase.wickets,
    legal: chase.legal,
    won: chase.won,
    difficulty,
    xi: xi.map((p) => `${p.n} ${p.code} ${p.year}`),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify([entry, ...loadCareer()].slice(0, 200)));
  } catch {
    return;
  }
}
