import type wcModel from "../data/model.json";
import type { Squad } from "./types";

export type LeagueKey = "wc" | "ipl" | "bbl";

/** The World Cup game lives at /, the club editions at /ipl and /bbl. Each loads only its own data. */
const path = window.location.pathname.replace(/\/+$/, "");
export const LEAGUE: LeagueKey = path === "/ipl" ? "ipl" : path === "/bbl" ? "bbl" : "wc";
export const CLUB = LEAGUE !== "wc";
export const EDITIONS: { key: LeagueKey; path: string; label: string }[] = [
  { key: "wc", path: "/", label: "World Cup" },
  { key: "ipl", path: "/ipl", label: "IPL" },
  { key: "bbl", path: "/bbl", label: "BBL" },
];
export const NAME = { wc: "World Cup", ipl: "IPL", bbl: "BBL" }[LEAGUE];
export const OVERSEAS_MAX = { wc: 0, ipl: 4, bbl: 3 }[LEAGUE];

/** A BBL season runs over New Year, so 2018 is shown as 2018/19. */
export const seasonLabel = (year: number) => (LEAGUE === "bbl" ? `${year}/${String(year + 1).slice(2)}` : String(year));

export let SQUADS: Squad[] = [];
export let MODEL: typeof wcModel;

export async function loadLeague() {
  const [squads, model] =
    LEAGUE === "ipl"
      ? await Promise.all([import("../data/ipl/squads.json"), import("../data/ipl/model.json")])
      : LEAGUE === "bbl"
        ? await Promise.all([import("../data/bbl/squads.json"), import("../data/bbl/model.json")])
        : await Promise.all([import("../data/squads.json"), import("../data/model.json")]);
  SQUADS = squads.default as unknown as Squad[];
  MODEL = model.default as unknown as typeof wcModel;
}
