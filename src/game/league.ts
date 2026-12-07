import type wcModel from "../data/model.json";
import { setLadder } from "./grades";
import type { Squad } from "./types";

export type LeagueKey = "wc" | "ipl" | "bbl" | "cpl";

/** The World Cup game lives at /, the club editions at /ipl, /bbl and /cpl. Each loads only its own data. */
const path = window.location.pathname.replace(/\/+$/, "");
export const LEAGUE: LeagueKey = path === "/ipl" ? "ipl" : path === "/bbl" ? "bbl" : path === "/cpl" ? "cpl" : "wc";
export const CLUB = LEAGUE !== "wc";
setLadder(CLUB ? "club" : "wc");
export const EDITIONS: { key: LeagueKey; path: string; label: string; short?: string }[] = [
  { key: "wc", path: "/", label: "World Cup", short: "WC" },
  { key: "ipl", path: "/ipl", label: "IPL" },
  { key: "bbl", path: "/bbl", label: "BBL" },
  { key: "cpl", path: "/cpl", label: "CPL" },
];
export const NAME = { wc: "World Cup", ipl: "IPL", bbl: "BBL", cpl: "CPL" }[LEAGUE];
export const OVERSEAS_MAX = { wc: 0, ipl: 4, bbl: 3, cpl: 4 }[LEAGUE];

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
        : LEAGUE === "cpl"
          ? await Promise.all([import("../data/cpl/squads.json"), import("../data/cpl/model.json")])
          : await Promise.all([import("../data/squads.json"), import("../data/model.json")]);
  SQUADS = squads.default as unknown as Squad[];
  MODEL = model.default as unknown as typeof wcModel;
}
