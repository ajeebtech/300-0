import { useEffect, useRef, useState } from "react";
import { CLUB, NAME, OVERSEAS_MAX, seasonLabel, SQUADS as squads } from "../game/league";
import { openSlots, overseas, teamRatings } from "../game/team";
import { teamArt, teamIcon } from "../game/flags";
import { teamColours } from "../game/teams";
import type { Difficulty, Pick, Player, Squad, XI } from "../game/types";
import { land, tick } from "../game/sound";
import { ratingClass } from "../game/verdict";

const person = (player: Player) => player.id.split("-")[1];
const ROLE_LABEL = { bat: "Batter", ar: "All-rounder", bowl: "Bowler" };
const ROLE_SHORT = { bat: "BAT", ar: "AR", bowl: "BWL" };
const ROLE_EDGE = { bat: "var(--green)", ar: "var(--orange)", bowl: "var(--blue)" };
const REROLLS = { classic: 2, expert: 0 };
const TICKS = 12;
const LAND_HOLD = 400;
const TICK_DELAYS = Array.from({ length: TICKS }, (_, i) => Math.round(35 + 175 * (i / (TICKS - 1)) ** 2.2));

interface Reel {
  now: Squad;
  prev: Squad | null;
  tick: number;
  ms: number;
  landed: boolean;
}

export function Draft({ difficulty, onSimulate, onHome, onRestart }: { difficulty: Difficulty; onSimulate: (xi: Pick[]) => void; onHome: () => void; onRestart: () => void }) {
  const [xi, setXi] = useState<XI>(() => Array(11).fill(null));
  const [squad, setSquad] = useState<Squad | null>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  const [pending, setPending] = useState<Player | null>(null);
  const [rerolls, setRerolls] = useState(REROLLS[difficulty]);
  const timer = useRef<number>();
  const expert = difficulty === "expert";
  const picked = xi.filter(Boolean).length;
  const gone = new Set(xi.filter((p): p is Pick => p !== null).map(person));
  const abroad = overseas(xi);
  const quotaFull = (player: Player) => CLUB && player.o && abroad >= OVERSEAS_MAX;
  const available = (player: Player) => !gone.has(person(player)) && !quotaFull(player) && openSlots(player, xi).length > 0;
  const ratings = teamRatings(xi);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const spin = () => {
    const pool = squads.filter((s) => s !== squad && s.players.some(available));
    const target = pool[Math.floor(Math.random() * pool.length)];
    const other = (not: Squad) => {
      const rest = squads.filter((s) => s.team !== not.team && s.team !== target.team);
      return rest[Math.floor(Math.random() * rest.length)];
    };
    window.clearTimeout(timer.current);
    setSquad(null);
    setPending(null);
    let current = other(target);
    setReel({ now: current, prev: null, tick: 0, ms: TICK_DELAYS[0], landed: false });
    tick(0);
    const step = (i: number) => {
      timer.current = window.setTimeout(
        () => {
          if (i === TICKS) {
            setReel(null);
            setSquad(target);
            return;
          }
          const next = i === TICKS - 1 ? target : other(current);
          setReel({ now: next, prev: current, tick: i + 1, ms: Math.min(TICK_DELAYS[i], 200), landed: i === TICKS - 1 });
          current = next;
          if (i === TICKS - 1) land();
          else tick(i + 1);
          step(i + 1);
        },
        i === TICKS ? LAND_HOLD : TICK_DELAYS[i],
      );
    };
    step(0);
  };

  const place = (player: Player, slot: number) => {
    if (!squad) return;
    setXi(xi.map((current, i) => (i === slot - 1 ? { ...player, team: squad.team, code: squad.code, year: squad.year } : current)));
    setSquad(null);
    setPending(null);
  };

  const targets = pending ? openSlots(pending, xi) : [];
  const [primary, secondary] = squad ? teamColours(squad.code) : ["", ""];

  return (
    <div className="draft">
      <section>
        <div className="draft-head">
          <h1>The Draft</h1>
          <span className="count">
            <b className={picked === 11 ? "full" : ""}>{picked}</b>/11
          </span>
        </div>
        <div className={`slots${pending ? " placing" : ""}`}>
          {xi.map((player, i) => {
            const target = targets.includes(i + 1);
            return (
              <button
                key={i}
                className={`slot${player ? " filled" : ""}${target ? " target" : ""}`}
                disabled={!target}
                onClick={() => pending && place(pending, i + 1)}
                aria-label={player ? `Number ${i + 1}: ${player.n}` : `Number ${i + 1}, empty`}
              >
                {player && <span className="wash" style={{ backgroundImage: `url("${teamArt(player.code)}")` }} />}
                <span className="no">{i + 1}</span>
                {target && pending && (
                  <>
                    <span className="ghost-name">{pending.n}</span>
                    <span className="ghost-cta">Place here →</span>
                  </>
                )}
                {player && (
                  <>
                    <span className="name">{player.n}</span>
                    {player.cap && (
                      <span className="cap-badge" title="Captain">
                        C
                      </span>
                    )}
                    {teamIcon(player.code) && <img className="crest" src={teamIcon(player.code)} alt="" />}
                    <span className="origin">
                      {player.code} <i>{seasonLabel(player.year)}</i>
                      {player.o && (
                        <em className="os" title="Overseas" aria-label="Overseas">
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />
                          </svg>
                        </em>
                      )}
                    </span>
                    <span className={`tag ${player.wk ? "wk" : player.role}`}>{player.wk ? "WK" : ROLE_SHORT[player.role]}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <div className="needs">
          <span className={`need wk${ratings.keeper ? " met" : ""}`}>
            WICKETKEEPER <i />
          </span>
          <span className={`need cap${ratings.captain ? " met" : ""}`}>
            CAPTAIN <i />
          </span>
          {CLUB && (
            <span className={`need os${abroad === OVERSEAS_MAX ? " full" : ""}`} title={`At most ${OVERSEAS_MAX} overseas players`}>
              OVERSEAS <b>{abroad}/{OVERSEAS_MAX}</b>
            </span>
          )}
        </div>
        {picked === 11 && (
          <button className="cta simulate" onClick={() => onSimulate(xi as Pick[])}>
            Simulate
          </button>
        )}
        <div className="link-row">
          <button className="link" onClick={onRestart}>
            Start again
          </button>
          <button className="link" onClick={onHome}>
            Back to home
          </button>
        </div>
      </section>

      <section className="pool">
        {reel && (
          <div
            className={`landing${reel.landed ? " landed" : ""}`}
            aria-live="polite"
            style={{ "--team": teamColours(reel.now.code)[0], "--tick": `${reel.ms}ms` } as React.CSSProperties}
          >
            <div className="flags">
              {reel.prev && <div className="flag" style={{ backgroundImage: `url("${teamArt(reel.prev.code)}")` }} />}
              <div key={`flag-${reel.tick}`} className="flag in" style={{ backgroundImage: `url("${teamArt(reel.now.code)}")` }} />
            </div>
            <div className="glow" />
            <small>{reel.landed ? "LANDED ON" : "LANDING ON…"}</small>
            <div className="reel">
              {reel.prev && (
                <div key={`out-${reel.tick}`} className="reel-item out" aria-hidden="true">
                  <div className="mark">{reel.prev.team}</div>
                  <span className="year-pill">{seasonLabel(reel.prev.year)}</span>
                </div>
              )}
              <div key={`in-${reel.tick}`} className="reel-item in">
                <div className="mark">{reel.now.team}</div>
                <span className="year-pill">{seasonLabel(reel.now.year)}</span>
              </div>
            </div>
          </div>
        )}
        {!reel && !squad && picked < 11 && (
          <>
            <button className="cta spin" onClick={spin}>
              Spin
            </button>
            <p className="hint">{picked === 0 ? `Spin for ${CLUB ? `a ${NAME}` : "a World Cup"} squad, then take one player from it.` : `${11 - picked} to go. Each spin is one pick.`}</p>
          </>
        )}
        {!reel && !squad && picked === 11 && <p className="hint">Your XI is set. No undos from here.</p>}
        {squad && (
          <div className="squad" style={{ "--team": primary, "--team-ink": primary === "#101418" ? secondary : primary } as React.CSSProperties}>
            <div className="flagback" style={{ backgroundImage: `url("${teamArt(squad.code)}")` }} />
            <div className="glow" />
            {!expert && (
              <button className="reroll" disabled={rerolls === 0} onClick={() => (setRerolls(rerolls - 1), spin())}>
                RE-ROLL · {rerolls}
              </button>
            )}
            <header>
              <div className="mark">{squad.team}</div>
              <span className="year-pill">{seasonLabel(squad.year)}</span>
              {squad.champion && (
                <span className="champ">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M6 3h12v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 15.9V18h3v3H8v-3h3v-2.1A5 5 0 0 1 7.3 12H7a4 4 0 0 1-4-4V5h3V3Zm12 4v3a2 2 0 0 0 1-1.7V7h-1ZM5 7v1.3A2 2 0 0 0 6 10V7H5Z" />
                  </svg>
                  {CLUB ? `${NAME} champions` : "World champions"}
                </span>
              )}
              {expert && (
                <p>
                  {squad.players.length} players · pick on instinct
                </p>
              )}
            </header>
            <div className="players">
              {squad.players.map((player, i) => {
                const open = available(player);
                const isPending = pending?.id === player.id;
                return (
                  <button
                    key={player.id}
                    className={`player${isPending ? " pending" : ""}${pending && !isPending ? " dim" : ""}${open ? "" : " taken"}`}
                    style={{ "--edge": player.wk ? "var(--pink)" : ROLE_EDGE[player.role], "--i": i } as React.CSSProperties}
                    disabled={!open}
                    title={quotaFull(player) && !gone.has(person(player)) ? `All ${OVERSEAS_MAX} overseas places are taken` : undefined}
                    onClick={() => {
                      const slots = openSlots(player, xi);
                      if (slots.length === 1) place(player, slots[0]);
                      else setPending(player);
                    }}
                  >
                    <span className="who">
                      <b>{player.n}</b>
                      <div>
                        <span className={`tag ${player.wk ? "wk" : player.role}`}>{player.wk ? "WK" : ROLE_LABEL[player.role]}</span>
                        {player.cap && <span className="tag cap">Captain</span>}
                        {player.o && <span className="tag os">Overseas</span>}
                        <span className="range">
                          {player.r[0]}–{player.r[1]}
                        </span>
                      </div>
                    </span>
                    {isPending ? (
                      <span className="place">
                        {openSlots(player, xi).map((slot) => (
                          <span key={slot} role="button" tabIndex={0} onClick={(e) => (e.stopPropagation(), place(player, slot))} onKeyDown={(e) => e.key === "Enter" && place(player, slot)}>
                            {slot}
                          </span>
                        ))}
                        <span className="cancel" role="button" tabIndex={0} aria-label="Cancel" onClick={(e) => (e.stopPropagation(), setPending(null))}>
                          ×
                        </span>
                      </span>
                    ) : (
                      !expert && (
                        <span className="stats">
                          {(
                            [
                              ["BAT", player.b],
                              ["POW", player.p],
                              ["BWL", player.bl],
                            ] as const
                          ).map(([label, value]) => (
                            <span className="stat" key={label}>
                              <b className={ratingClass(value)}>{value}</b>
                              <small>{label}</small>
                            </span>
                          ))}
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
