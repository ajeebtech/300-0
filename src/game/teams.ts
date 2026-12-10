/** Primary and secondary kit colours, used for the squad card and the wash behind a drafted player. */
export const TEAM_COLOURS: Record<string, [string, string]> = {
  AFG: ["#1f6fd0", "#d32011"],
  AUS: ["#f4c430", "#0b6b3a"],
  BAN: ["#0d8a55", "#e4002b"],
  CAN: ["#e4002b", "#f4f1e8"],
  ENG: ["#3f7fe0", "#cf142b"],
  HKG: ["#de2910", "#f4f1e8"],
  IND: ["#3b8bff", "#ff9933"],
  IRE: ["#2fb36a", "#f4f1e8"],
  ITA: ["#2f7fdc", "#f4f1e8"],
  KEN: ["#2aa567", "#bb0000"],
  NAM: ["#2f6fdc", "#d21034"],
  NEP: ["#dc143c", "#2f5fd0"],
  NED: ["#ff7a1a", "#1f4fa8"],
  NZ: ["#c9d1d9", "#101418"],
  OMA: ["#db161b", "#1f8a4c"],
  PAK: ["#2aa567", "#f4f1e8"],
  PNG: ["#f2c230", "#ce1126"],
  SCO: ["#4f6fe0", "#f4f1e8"],
  SA: ["#2fa86a", "#ffb81c"],
  SL: ["#3f6fe0", "#f4c430"],
  UGA: ["#fcdc04", "#d90000"],
  UAE: ["#b0b7c3", "#c8102e"],
  USA: ["#4a6fe0", "#b22234"],
  WI: ["#a8324e", "#f4c430"],
  ZIM: ["#e03c31", "#ffd200"],
  CSK: ["#f9cd05", "#1c4d9c"],
  DEC: ["#4f7fc2", "#c7ccd3"],
  DC: ["#2f6fd0", "#ef1b23"],
  GL: ["#ef6a2c", "#f6c33a"],
  GT: ["#4a69b0", "#d6b25e"],
  PBKS: ["#e0262f", "#c7ccd3"],
  KKR: ["#7a3fb0", "#f0c330"],
  KTK: ["#8a4bb0", "#f37021"],
  LSG: ["#36a3e0", "#f28b00"],
  MI: ["#2f7fe0", "#d6b04a"],
  PWI: ["#3fb4dc", "#2a2a2a"],
  RR: ["#ea1a85", "#2a5bc0"],
  RPS: ["#8a4fc0", "#e9b949"],
  RCB: ["#d5142a", "#d6b04a"],
  SRH: ["#f26522", "#1a1a1a"],
  STR: ["#009fdf", "#13235b"],
  HEA: ["#00a7b5", "#f26a21"],
  HUR: ["#69359c", "#e7c24a"],
  REN: ["#e31b23", "#1a1a1a"],
  STA: ["#00b13f", "#0d2a19"],
  PS: ["#ff7a00", "#1a1a1a"],
  SIX: ["#ff0090", "#1a1a1a"],
  THU: ["#8cc63f", "#1a1a1a"],
  AH: ["#1d9fb3", "#f28c28"],
  ABF: ["#d71f36", "#1ec8d8"],
  BT: ["#1e4fa3", "#f3c316"],
  GAW: ["#11924a", "#f5d300"],
  JK: ["#3a3a3a", "#d4a73a"],
  JT: ["#1f9a3a", "#f6d21b"],
  SKN: ["#d5202e", "#1d8b3a"],
  SLK: ["#3aa7e6", "#d6b04a"],
  TKR: ["#4b2a87", "#e5b53a"],
};

export const teamColours = (code: string) => TEAM_COLOURS[code] ?? ["#2aa567", "#f4f1e8"];

/** Associate nations at the World Cup. The wheel lands on them a quarter as often as on a Full Member. */
const ASSOCIATES = new Set(["CAN", "HKG", "ITA", "KEN", "NAM", "NED", "NEP", "OMA", "PNG", "SCO", "UAE", "UGA", "USA"]);
const ASSOCIATE_WEIGHT = 0.25;

export function drawSquad<T extends { code: string }>(pool: T[], random: () => number): T {
  const weight = (squad: T) => (ASSOCIATES.has(squad.code) ? ASSOCIATE_WEIGHT : 1);
  let roll = random() * pool.reduce((sum, squad) => sum + weight(squad), 0);
  return pool.find((squad) => (roll -= weight(squad)) < 0) ?? pool[pool.length - 1];
}
