import { BOWLERS_NEEDED, type TeamRatings } from "./team";

export type Department = "bat" | "pow" | "bwl";

const LADDERS: Record<"club" | "wc", Record<Department, number[]>> = {
  club: {
    bat: [88.5, 86.5, 84.5, 83.5, 82],
    pow: [90.5, 89, 86.5, 85.5, 83.5],
    bwl: [90.5, 89, 86, 85, 82.5],
  },
  wc: {
    bat: [87, 85, 83, 82, 80.5],
    pow: [89, 87.5, 85, 84, 82],
    bwl: [89, 87.5, 84.5, 83.5, 81],
  },
};

/**
 * The cutoffs for each grade, from Legendary down. World Cup squads are thinner than a
 * league's, so its ladder sits a point and a half lower and a careful drafter clears the
 * bar for 300 about as often in either.
 */
const STEPS = { ...LADDERS.club };
export const setLadder = (edition: keyof typeof LADDERS) => Object.assign(STEPS, LADDERS[edition]);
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
