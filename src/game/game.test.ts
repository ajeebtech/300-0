import assert from "node:assert/strict";
import { test } from "node:test";
import bblSquadsJson from "../data/bbl/squads.json";
import cplSquadsJson from "../data/cpl/squads.json";
import iplSquadsJson from "../data/ipl/squads.json";
import squadsJson from "../data/squads.json";
import { buildFeed } from "./feed";
import { chaseable, grade, setLadder } from "./grades";
import { BALLS, simulate, TARGET } from "./sim";
import { openSlots, overseas, teamRatings } from "./team";
import { drawSquad } from "./teams";
import type { Pick, Squad, XI } from "./types";

const squads = squadsJson as unknown as Squad[];
const iplSquads = iplSquadsJson as unknown as Squad[];
const bblSquads = bblSquadsJson as unknown as Squad[];
const cplSquads = cplSquadsJson as unknown as Squad[];

const card = (overrides: Partial<Pick>): Pick => ({
  id: "x", n: "X", r: [1, 11], b: 80, p: 80, bl: 6, role: "bat", team: "T", code: "T", year: 2024,
  cup: { m: 1, runs: 0, balls: 0, wkts: 0, econ: null },
  ...overrides,
});

const squadXi = (id: string): Pick[] => {
  const squad = squads.find((s) => s.id === id)!;
  return squad.players.slice(0, 11).map((p) => ({ ...p, team: squad.team, code: squad.code, year: squad.year }));
};

test("batting counts the top seven as placed and docks a side with no keeper or captain", () => {
  const xi: XI = [...Array(7).fill(card({ b: 90 })), ...Array(4).fill(card({ b: 20, bl: 85 }))];
  assert.equal(teamRatings(xi).bat, 89);
  xi[0] = card({ b: 90, wk: true, cap: true });
  assert.equal(teamRatings(xi).bat, 90);
});

test("power is the best seven and bowling the best four anywhere in the XI", () => {
  const xi: XI = [...Array(4).fill(card({ p: 60 })), ...Array(7).fill(card({ p: 90, bl: 70 }))];
  xi[0] = card({ p: 60, bl: 90 });
  const ratings = teamRatings(xi);
  assert.equal(ratings.pow, 90);
  assert.equal(ratings.bwl, 75);
  assert.equal(ratings.bowlers, 8);
});

test("a player can only take an empty slot inside his range", () => {
  const xi: XI = Array(11).fill(null);
  xi[3] = card({});
  assert.deepEqual(openSlots({ r: [3, 5] }, xi), [3, 5]);
});

test("the same seed replays the same chase", () => {
  const xi = squadXi("ind2024");
  assert.deepEqual(simulate(xi, 42), simulate(xi, 42));
  assert.notDeepEqual(simulate(xi, 42).balls, simulate(xi, 43).balls);
});

test("every chase obeys the laws of the innings", () => {
  for (const squad of squads) {
    if (squad.players.length < 11) continue;
    const xi = squadXi(squad.id);
    const chase = simulate(xi, squad.year * 31 + squad.players.length);
    assert.ok(chase.legal <= BALLS && chase.wickets <= 10);
    assert.equal(chase.won, chase.score >= TARGET);
    assert.ok(chase.won || chase.legal === BALLS || chase.wickets === 10);
    assert.equal(chase.card.reduce((sum, c) => sum + c.runs, 0) + chase.extras, chase.score);
    assert.equal(chase.card.reduce((sum, c) => sum + c.balls, 0), chase.legal);
    assert.equal(buildFeed(chase, xi).filter((item) => item.kind === "wicket").length, chase.wickets);
  }
});

test("two legendary departments and a world-class third always chase 300, and nothing less does", () => {
  const xi = (bat: number, pow: number, bwl: number) =>
    Array.from({ length: 11 }, (_, i) => card({ b: i < 7 ? bat : 45, p: i < 7 ? pow : 62, bl: i < 7 ? 6 : bwl, wk: i === 0, cap: i === 0 }));
  for (const [bat, pow, bwl, wins] of [[89, 91, 89.5, true], [87, 91, 91, true], [93, 93, 93, true], [86, 91, 91, false], [89, 91, 88, false], [90, 90, 90, false]] as const) {
    const side = xi(bat, pow, bwl);
    assert.equal(chaseable(teamRatings(side)), wins, `${bat}/${pow}/${bwl}`);
    for (let seed = 0; seed < 50; seed++) assert.equal(simulate(side, seed).won, wins, `${bat}/${pow}/${bwl} seed ${seed}`);
  }
  setLadder("wc");
  assert.equal(chaseable(teamRatings(xi(87.5, 89.5, 88))), true);
  setLadder("ipl");
  assert.equal(chaseable(teamRatings(xi(87.5, 89.5, 88))), false);
});

test("a stronger XI scores more on average", () => {
  const average = (level: number) => {
    const xi = Array.from({ length: 11 }, (_, i) => card({ b: i < 7 ? level : 45, p: i < 7 ? level : 62, bl: i < 7 ? 6 : level, wk: i === 0, cap: i === 0 }));
    return Array.from({ length: 300 }, (_, seed) => simulate(xi, seed).score).reduce((a, b) => a + b, 0) / 300;
  };
  assert.ok(average(80) < average(86));
  assert.ok(average(86) < average(92));
});

test("every squad card is drawable", () => {
  for (const squad of squads) {
    assert.ok(squad.players.length >= 11, squad.id);
    assert.ok(squad.players.some((p) => p.wk), `${squad.id} has no keeper`);
    assert.ok(squad.players.some((p) => p.cap), `${squad.id} has no captain`);
    for (const p of squad.players) {
      assert.ok(p.r[0] >= 1 && p.r[1] <= 11 && p.r[1] - p.r[0] >= 2, `${p.n} range`);
      for (const rating of [p.b, p.p, p.bl]) assert.ok(rating >= 1 && rating <= 99, `${p.n} rating`);
    }
  }
});

test("every IPL squad card is drawable and overseas players are marked", () => {
  for (const squad of iplSquads) {
    assert.ok(squad.players.length >= 11, squad.id);
    assert.ok(squad.players.some((p) => p.wk), `${squad.id} has no keeper`);
    assert.ok(squad.players.filter((p) => !p.o).length >= 7, `${squad.id} has too few Indian players`);
    for (const p of squad.players) {
      assert.ok(p.r[0] >= 1 && p.r[1] <= 11 && p.r[1] - p.r[0] >= 2, `${p.n} range`);
      for (const rating of [p.b, p.p, p.bl]) assert.ok(rating >= 1 && rating <= 99, `${p.n} rating`);
    }
  }
  const named = (n: string) => iplSquads.flatMap((s) => s.players).filter((p) => p.n === n);
  assert.ok(named("Rashid Khan").every((p) => p.o));
  assert.ok(named("AB de Villiers").every((p) => p.o));
  assert.ok(named("Virat Kohli").length > 0 && named("Virat Kohli").every((p) => !p.o));
});

test("every BBL squad card is drawable and overseas players are marked", () => {
  for (const squad of bblSquads) {
    assert.ok(squad.players.length >= 11, squad.id);
    assert.ok(squad.players.some((p) => p.wk), `${squad.id} has no keeper`);
    assert.ok(squad.players.some((p) => p.cap), `${squad.id} has no captain`);
    assert.ok(squad.players.filter((p) => !p.o).length >= 8, `${squad.id} has too few Australian players`);
    for (const p of squad.players) {
      assert.ok(p.r[0] >= 1 && p.r[1] <= 11 && p.r[1] - p.r[0] >= 2, `${p.n} range`);
      for (const rating of [p.b, p.p, p.bl]) assert.ok(rating >= 1 && rating <= 99, `${p.n} rating`);
    }
  }
  const named = (n: string) => bblSquads.flatMap((s) => s.players).filter((p) => p.n === n);
  assert.ok(named("Rashid Khan").length > 0 && named("Rashid Khan").every((p) => p.o));
  assert.ok(named("Glenn Maxwell").length > 0 && named("Glenn Maxwell").every((p) => !p.o));
  assert.ok(named("Johan Botha").every((p) => !p.o));
});

test("every CPL squad card is drawable and overseas players are marked", () => {
  for (const squad of cplSquads) {
    assert.ok(squad.players.length >= 11, squad.id);
    assert.ok(squad.players.some((p) => p.wk), `${squad.id} has no keeper`);
    assert.ok(squad.players.some((p) => p.cap), `${squad.id} has no captain`);
    assert.ok(squad.players.filter((p) => !p.o).length >= 7, `${squad.id} has too few West Indian players`);
    for (const p of squad.players) {
      assert.ok(p.r[0] >= 1 && p.r[1] <= 11 && p.r[1] - p.r[0] >= 2, `${p.n} range`);
      for (const rating of [p.b, p.p, p.bl]) assert.ok(rating >= 1 && rating <= 99, `${p.n} rating`);
    }
  }
  const named = (n: string) => cplSquads.flatMap((s) => s.players).filter((p) => p.n === n);
  assert.ok(named("Imran Tahir").length > 0 && named("Imran Tahir").every((p) => p.o));
  assert.ok(named("Kieron Pollard").length > 0 && named("Kieron Pollard").every((p) => !p.o));
});

test("no two editions share a team code", () => {
  const codes = [squads, iplSquads, bblSquads, cplSquads].map((league) => new Set(league.map((s) => s.code)));
  codes.forEach((a, i) => codes.slice(i + 1).forEach((b) => assert.deepEqual([...a].filter((code) => b.has(code)), [])));
});

test("the World Cup wheel lands on associate nations a quarter as often", () => {
  const pool = [{ code: "IND" }, { code: "OMA" }];
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const oman = Array.from({ length: 20000 }, () => drawSquad(pool, random)).filter((s) => s.code === "OMA").length / 20000;
  assert.ok(Math.abs(oman - 0.2) < 0.015, String(oman));
});

test("the overseas count only counts overseas picks", () => {
  const xi: XI = Array(11).fill(null);
  xi[0] = card({ o: true });
  xi[1] = card({});
  xi[5] = card({ o: true });
  assert.equal(overseas(xi), 2);
});

test("a few unbeaten IPL innings are not an elite batting card, and two aces are not a world-class attack", () => {
  const pick = (id: string, n: string): Pick => {
    const squad = iplSquads.find((s) => s.id === id)!;
    return { ...squad.players.find((p) => p.n === n)!, team: squad.team, code: squad.code, year: squad.year };
  };
  const gurkeerat = pick("rcb2020", "Gurkeerat Mann");
  assert.ok(gurkeerat.b < 85, `Gurkeerat Mann 2020 is rated ${gurkeerat.b}`);
  const xi = [
    pick("rcb2011", "Chris Gayle"), pick("kkr2024", "Sunil Narine"), pick("srh2026", "Abhishek Sharma"), pick("mi2013", "Glenn Maxwell"),
    gurkeerat, pick("kkr2015", "Andre Russell"), pick("rcb2022", "Dinesh Karthik"), pick("srh2023", "Vivrant Sharma"),
    pick("pwi2012", "Bhuvneshwar Kumar"), pick("lsg2022", "Mohsin Khan"), pick("csk2010", "Shadab Jakati"),
  ];
  setLadder("ipl");
  assert.equal(grade("bwl", teamRatings(xi).bwl).label, "ELITE");
  assert.equal(chaseable(teamRatings(xi)), false);
});
