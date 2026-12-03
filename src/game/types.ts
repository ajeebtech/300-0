export type Role = "bat" | "ar" | "bowl";

export interface Player {
  id: string;
  n: string;
  r: [number, number];
  b: number;
  p: number;
  bl: number;
  role: Role;
  wk?: boolean;
  cap?: boolean;
  o?: boolean;
  cup: { m: number; runs: number; balls: number; wkts: number; econ: number | null };
}

export interface Squad {
  id: string;
  team: string;
  code: string;
  year: number;
  champion?: boolean;
  players: Player[];
}

export interface Pick extends Player {
  team: string;
  code: string;
  year: number;
}

export type XI = (Pick | null)[];

export type Difficulty = "classic" | "expert";
