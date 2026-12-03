import type wcModel from "../data/model.json";
import type { Squad } from "./types";

/** The World Cup game lives at /, the IPL edition at /ipl. Each loads only its own data. */
export const IPL = window.location.pathname.replace(/\/+$/, "") === "/ipl";
export let SQUADS: Squad[] = [];
export let MODEL: typeof wcModel;

export async function loadLeague() {
  const [squads, model] = IPL
    ? await Promise.all([import("../data/ipl/squads.json"), import("../data/ipl/model.json")])
    : await Promise.all([import("../data/squads.json"), import("../data/model.json")]);
  SQUADS = squads.default as unknown as Squad[];
  MODEL = model.default as unknown as typeof wcModel;
}
