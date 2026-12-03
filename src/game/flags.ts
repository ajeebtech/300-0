import ae from "flag-icons/flags/4x3/ae.svg";
import au from "flag-icons/flags/4x3/au.svg";
import bd from "flag-icons/flags/4x3/bd.svg";
import ca from "flag-icons/flags/4x3/ca.svg";
import eng from "flag-icons/flags/4x3/gb-eng.svg";
import sct from "flag-icons/flags/4x3/gb-sct.svg";
import hk from "flag-icons/flags/4x3/hk.svg";
import ie from "flag-icons/flags/4x3/ie.svg";
import ind from "flag-icons/flags/4x3/in.svg";
import it from "flag-icons/flags/4x3/it.svg";
import ke from "flag-icons/flags/4x3/ke.svg";
import lk from "flag-icons/flags/4x3/lk.svg";
import na from "flag-icons/flags/4x3/na.svg";
import nl from "flag-icons/flags/4x3/nl.svg";
import np from "flag-icons/flags/4x3/np.svg";
import nz from "flag-icons/flags/4x3/nz.svg";
import om from "flag-icons/flags/4x3/om.svg";
import pg from "flag-icons/flags/4x3/pg.svg";
import pk from "flag-icons/flags/4x3/pk.svg";
import ug from "flag-icons/flags/4x3/ug.svg";
import us from "flag-icons/flags/4x3/us.svg";
import za from "flag-icons/flags/4x3/za.svg";
import zw from "flag-icons/flags/4x3/zw.svg";
import wi from "../assets/west-indies.svg";

const LOGOS = Object.fromEntries(
  Object.entries(import.meta.glob<string>(["../assets/ipl/*.svg", "../assets/bbl/*.svg", "../assets/cpl/*.svg"], { eager: true, import: "default" })).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4).toUpperCase(), url]),
);

const ICONS = Object.fromEntries(
  Object.entries(import.meta.glob<string>(["../assets/ipl/icons/*.png", "../assets/bbl/icons/*.png", "../assets/cpl/icons/*.png"], { eager: true, import: "default" })).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4).toUpperCase(), url]),
);

/** A club team's bare logo, for small marks beside a player. */
export const teamIcon = (code: string): string | undefined => ICONS[code];

/** A country's flag, or a club team's logo on its colours. */
export const teamArt = (code: string) => FLAGS[code] ?? LOGOS[code];

/** West Indies has no national flag, so it gets a drawn one in the spirit of the board's sun-and-palm crest. */
export const FLAGS: Record<string, string> = {
  AUS: au, BAN: bd, CAN: ca, ENG: eng, HKG: hk, IND: ind, IRE: ie, ITA: it, KEN: ke, NAM: na, NEP: np, NED: nl, NZ: nz,
  OMA: om, PAK: pk, PNG: pg, SCO: sct, SA: za, SL: lk, UGA: ug, UAE: ae, USA: us, WI: wi, ZIM: zw,
};
