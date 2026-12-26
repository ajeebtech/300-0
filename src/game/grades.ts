import { BOWLERS_NEEDED, type TeamRatings } from "./team";

export type Department = "bat" | "pow" | "bwl";

const LADDER: Record<Department, number[]> = {
  bat: [88.5, 86.5, 84.5, 83.5, 82],
  pow: [90.5, 89, 86.5, 85.5, 83.5],
  bwl: [90.5, 89, 86, 85, 82.5],
};

/**
 * How far each edition's grades sit below the ladder above. The pools differ in depth, so
 * each is lowered until a careful drafter clears the bar for 300 about one draft in fifteen.
 * The IPL keeps the full bowling ladder, so two aces cannot carry two ordinary bowlers to
 * World Class, which makes its bar about one draft in thirty.
 */
const DROP: Record<"wc" | "ipl" | "bbl" | "cpl", Record<Department, number>> = {
  wc: { bat: 1.5, pow: 1.5, bwl: 1.5 },
  ipl: { bat: 0.75, pow: 1.75, bwl: 0 },
  bbl: { bat: 1.25, pow: 1.25, bwl: 1 },
  cpl: { bat: 0.75, pow: 0.75, bwl: 0.5 },
};

/** The cutoffs for each grade in the edition being played, from Legendary down. */
const STEPS = { ...LADDER };
export const setLadder = (edition: keyof typeof DROP) =>
  (["bat", "pow", "bwl"] as const).forEach((d) => (STEPS[d] = LADDER[d].map((mark) => mark - DROP[edition][d])));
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
  return { label, colour, pass: value >= STEPS[department][1] };
}

/** The bar for 300: two departments legendary, the third at least world class, and a real attack. */
export function chaseable(ratings: TeamRatings) {
  const departments = (["bat", "pow", "bwl"] as const).map((d) => grade(d, ratings[d]));
  return ratings.bowlers >= BOWLERS_NEEDED && departments.every((g) => g.pass) && departments.filter((g) => g.label === "LEGENDARY").length >= 2;
}
