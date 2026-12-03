import { BALLS, TARGET, type Chase } from "./sim";
import { BOWLERS_NEEDED } from "./team";

export type Department = "bat" | "pow" | "bwl";

export const PASS: Record<Department, number> = { bat: 86.5, pow: 89, bwl: 89 };
const STEPS: Record<Department, number[]> = {
  bat: [88.5, 86.5, 84.5, 83.5, 82],
  pow: [90.5, 89, 86.5, 85.5, 83.5],
  bwl: [90.5, 89, 86, 85, 82.5],
};
const GRADES = [
  ["LEGENDARY", "#FFD23F"],
  ["WORLD CLASS", "#B57BFF"],
  ["ELITE", "#4ADE80"],
  ["DECENT", "#F4F1E8"],
  ["AVERAGE", "#FF9A3D"],
  ["POOR", "#FF5B52"],
] as const;

export function grade(department: Department, value: number) {
  const step = STEPS[department].findIndex((mark) => value >= mark);
  const [label, colour] = GRADES[step < 0 ? 5 : step];
  return { label, colour, pass: value >= PASS[department] };
}

export function ratingClass(value: number) {
  if (value >= 95) return "r-legend";
  if (value >= 90) return "r-elite";
  if (value >= 85) return "r-strong";
  if (value >= 80) return "r-solid";
  return "r-low";
}

export function headline(chase: Chase) {
  if (chase.won) return { title: "HISTORY REWRITTEN", tone: "won" };
  if (chase.score >= 290) return { title: "HEARTBREAK", tone: "near" };
  if (chase.score >= 265) return { title: "SO CLOSE, YET SO FAR", tone: "near" };
  if (chase.score >= 235) return { title: "A BRAVE CHASE", tone: "lost" };
  if (chase.score >= 200) return { title: "NEVER IN IT", tone: "lost" };
  if (chase.score >= 150) return { title: "OUTCLASSED", tone: "lost" };
  return { title: "HUMILIATION", tone: "lost" };
}

export function margin(chase: Chase) {
  if (chase.won) {
    const left = BALLS - chase.legal;
    return `Won by ${10 - chase.wickets} wicket${chase.wickets === 9 ? "" : "s"} · ${left} ball${left === 1 ? "" : "s"} to spare`;
  }
  return `Lost by ${TARGET - chase.score} run${TARGET - chase.score === 1 ? "" : "s"}`;
}

/** One honest paragraph on why the chase went the way it did. */
export function dressingRoom(chase: Chase) {
  const { ratings } = chase;
  if (chase.won) {
    if (chase.legal <= 96) return "Done with overs in hand. The top order never let the required rate breathe, and the dugout never stopped believing.";
    if (chase.wickets >= 8) return "Scraped home with the tail at the crease. Three hundred, chased, and nobody will ask how many wickets were left.";
    return "Class through the top seven, hitters all the way down and a bowling group that kept the dressing room loud. That is what a 300 side looks like.";
  }
  if (ratings.bowlers < BOWLERS_NEEDED)
    return `Only ${ratings.bowlers} genuine bowler${ratings.bowlers === 1 ? "" : "s"} in the XI. A side that cannot field an attack has no belief in the dugout, and the chase sank with it.`;
  const short = (["bat", "pow", "bwl"] as const).filter((d) => ratings[d] < PASS[d]);
  const leaders = !ratings.keeper && !ratings.captain ? " Going in without a keeper or a captain cost a little more." : !ratings.keeper ? " Going in without a keeper cost a little more." : !ratings.captain ? " Going in without a captain cost a little more." : "";
  if (!short.length) {
    const legendary = (["bat", "pow", "bwl"] as const).filter((d) => grade(d, ratings[d]).label === "LEGENDARY").length;
    if (legendary === 3) return "Legendary in every department and still short. A side like this wins most of the time, but one quiet over can cost a chase of 300. Run it back." + leaders;
    if (legendary === 2) return "Two legendary departments, and the third was world class. That wins more often than not, but not tonight." + leaders;
    return "No department let this side down, and it still fell short. Three hundred wants at least two of them legendary." + leaders;
  }
  const line = {
    bat: "The top seven did not stay in long enough. A chase this size needs batters who are still there in the fifteenth over.",
    pow: "Not enough hitting. Fifteen an over needs the rope cleared every few balls, and too many of this XI deal in ones and twos.",
    bwl: "The batting had it covered, but the four best bowlers were not the icons a dugout rallies around, and the morale never arrived.",
  };
  if (short.length === 3) return "Short in every department: the batting, the hitting and the bowlers in the dugout. Three hundred asks for a complete side." + leaders;
  if (short.length === 2) return `Two gaps, and a chase like this forgives none. ${line[short[0]]} ${line[short[1]]}` + leaders;
  return line[short[0]] + leaders;
}

export function shareText(chase: Chase, names: string[]) {
  const best = chase.card.map((c, i) => ({ ...c, n: names[i] })).sort((a, b) => b.runs - a.runs)[0];
  return [
    `THE CHASE 300 · ${headline(chase).title}`,
    `${chase.score}/${chase.wickets} chasing 300 · ${margin(chase)}`,
    `Top scorer: ${best.n} ${best.runs} (${best.balls})`,
    `BAT ${grade("bat", chase.ratings.bat).label} · POW ${grade("pow", chase.ratings.pow).label} · BWL ${grade("bwl", chase.ratings.bwl).label}`,
  ].join("\n");
}
