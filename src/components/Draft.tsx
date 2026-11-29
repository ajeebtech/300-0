import { useEffect, useRef, useState } from "react";
import squadsJson from "../data/squads.json";
import { openSlots, teamRatings } from "../game/team";
import { FLAGS } from "../game/flags";
import { teamColours } from "../game/teams";
import type { Difficulty, Pick, Player, Squad, XI } from "../game/types";
import { ratingClass } from "../game/verdict";

const squads = squadsJson as unknown as Squad[];
const person = (player: Player) => player.id.split("-")[1];
const ROLE_LABEL = { bat: "Batter", ar: "All-rounder", bowl: "Bowler" };
const ROLE_SHORT = { bat: "BAT", ar: "AR", bowl: "BWL" };
const ROLE_EDGE = { bat: "var(--green)", ar: "var(--orange)", bowl: "var(--blue)" };
const REROLLS = { classic: 2, expert: 0 };

export function Draft({ difficulty, onSimulate, onHome, onRestart }: { difficulty: Difficulty; onSimulate: (xi: Pick[]) => void; onHome: () => void; onRestart: () => void }) {
  const [xi, setXi] = useState<XI>(() => Array(11).fill(null));
  const [squad, setSquad] = useState<Squad | null>(null);
  const [landing, setLanding] = useState<Squad | null>(null);
  const [pending, setPending] = useState<Player | null>(null);
  const [rerolls, setRerolls] = useState(REROLLS[difficulty]);
  const timer = useRef<number>();
  const expert = difficulty === "expert";
  const picked = xi.filter(Boolean).length;
  const gone = new Set(xi.filter((p): p is Pick => p !== null).map(person));
  const available = (player: Player) => !gone.has(person(player)) && openSlots(player, xi).length > 0;
  const ratings = teamRatings(xi);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const spin = () => {
    const pool = squads.filter((s) => s !== squad && s.players.some(available));
    const target = pool[Math.floor(Math.random() * pool.length)];
    setSquad(null);
    setPending(null);
    let ticks = 0;
    setLanding(squads[Math.floor(Math.random() * squads.length)]);
    timer.current = window.setInterval(() => {
      ticks += 1;
      if (ticks < 16) return setLanding(squads[Math.floor(Math.random() * squads.length)]);
      setLanding(target);
      if (ticks < 22) return;
      window.clearInterval(timer.current);
      setLanding(null);
      setSquad(target);
    }, 75);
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
        <div className="slots">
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
                {player && <span className="wash" style={{ backgroundImage: `url(${FLAGS[player.code]})` }} />}
                <span className="no">{i + 1}</span>
                {player && (
                  <>
                    <span className="name">{player.n}</span>
                    <span className="origin">
                      {player.code} <i>{player.year}</i>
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
        {landing && (
          <div className="landing" aria-live="polite">
            <div>
              <small>LANDING ON…</small>
              <div className="mark">{landing.team}</div>
              <span className="year-pill">{landing.year}</span>
            </div>
          </div>
        )}
        {!landing && !squad && picked < 11 && (
          <>
            <button className="cta spin" onClick={spin}>
              Spin
            </button>
            <p className="hint">{picked === 0 ? "Spin for a World Cup squad, then take one player from it." : `${11 - picked} to go. Each spin is one pick.`}</p>
          </>
        )}
        {!landing && !squad && picked === 11 && <p className="hint">Your XI is set. No undos from here.</p>}
        {squad && (
          <div className="squad" style={{ "--team": primary, "--team-ink": primary === "#101418" ? secondary : primary } as React.CSSProperties}>
            <div className="glow" />
            {!expert && (
              <button className="reroll" disabled={rerolls === 0} onClick={() => (setRerolls(rerolls - 1), spin())}>
                RE-ROLL · {rerolls}
              </button>
            )}
            <header>
              <div className="mark">{squad.team}</div>
              <span className="year-pill">{squad.year}</span>
              {expert && (
                <p>
                  {squad.players.length} players · pick on instinct
                </p>
              )}
            </header>
            <div className="players">
              {squad.players.map((player) => {
                const open = available(player);
                const isPending = pending?.id === player.id;
                return (
                  <button
                    key={player.id}
                    className={`player${isPending ? " pending" : ""}${pending && !isPending ? " dim" : ""}${open ? "" : " taken"}`}
                    style={{ "--edge": player.wk ? "var(--pink)" : ROLE_EDGE[player.role] } as React.CSSProperties}
                    disabled={!open}
                    onClick={() => setPending(player)}
                  >
                    <span className="who">
                      <b>{player.n}</b>
                      <div>
                        <span className={`tag ${player.wk ? "wk" : player.role}`}>{player.wk ? "WK" : ROLE_LABEL[player.role]}</span>
                        {player.cap && <span className="tag cap">Captain</span>}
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
