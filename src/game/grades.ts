import { BOWLERS_NEEDED, type TeamRatings } from "./team";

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

/** The bar for 300: two departments legendary, the third at least world class, and a real attack. */
export function chaseable(ratings: TeamRatings) {
  const departments = (["bat", "pow", "bwl"] as const).map((d) => grade(d, ratings[d]));
  return ratings.bowlers >= BOWLERS_NEEDED && departments.every((g) => g.pass) && departments.filter((g) => g.label === "LEGENDARY").length >= 2;
}
