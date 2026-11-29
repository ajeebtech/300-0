import { useState } from "react";
import { BALLS, overs, TARGET, type Chase } from "../game/sim";
import type { Pick } from "../game/types";
import { dressingRoom, grade, headline, margin, PASS, shareText } from "../game/verdict";

export function Result({ xi, chase, onAgain, onHome }: { xi: Pick[]; chase: Chase; onAgain: () => void; onHome: () => void }) {
  const [copied, setCopied] = useState(false);
  const { title, tone } = headline(chase);
  const best = chase.card.reduce((top, innings, i) => (innings.runs > chase.card[top].runs ? i : top), 0);
  const hero = chase.card[best];
  const fours = chase.card.reduce((sum, c) => sum + c.fours, 0);
  const sixes = chase.card.reduce((sum, c) => sum + c.sixes, 0);
  const surname = (name: string) => name.split(" ").slice(-1)[0];

  const share = async () => {
    const text = shareText(chase, xi.map((p) => p.n));
    if (navigator.share) await navigator.share({ text }).catch(() => undefined);
    else await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="result">
      <div className="board">
        <div className="board-top">
          <span className="wordmark">
            THECHASE<span>300</span>
          </span>
          <span className="final">FINAL</span>
        </div>
        <div className="board-body">
          <div>
            <table className="sheet">
              <thead>
                <tr>
                  <th>#</th>
                  <th>BATTER</th>
                  <th className="how" />
                  <th className="r">R</th>
                  <th className="r">B</th>
                </tr>
              </thead>
              <tbody>
                {xi.map((player, i) => {
                  const innings = chase.card[i];
                  return (
                    <tr key={player.id} className={`${i === best ? "best" : ""}${innings.batted ? "" : " dnb"}`}>
                      <td className="no">{i + 1}</td>
                      <td className="who">
                        {player.n}
                        <small>
                          {player.code} {player.year}
                        </small>
                      </td>
                      <td className="how">{innings.batted ? (innings.out ?? "not out") : ""}</td>
                      <td className="r">{innings.batted ? `${innings.runs}${innings.out ? "" : "*"}` : "–"}</td>
                      <td className="r b">{innings.batted ? innings.balls : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="fow">
              <b>EXTRAS</b> {chase.extras}
              {chase.fall.length > 0 && (
                <>
                  {" · "}
                  <b>FOW</b> {chase.fall.map((f) => `${f.wicket}-${f.score} (${surname(xi[f.batter].n)}, ${overs(f.legal)})`).join(" · ")}
                </>
              )}
            </p>
          </div>

          <div className="summary">
            <div className={`verdict ${tone}`}>{title}</div>
            <div className="totals">
              <div>
                <small>YOUR XI</small>
                <div className="big">
                  {chase.score}/{chase.wickets}
                </div>
              </div>
              <div className="ov">
                {overs(chase.legal)}
                <small>OVERS</small>
              </div>
            </div>
            <div className="hero">
              <small>{chase.won ? "PLAYER OF THE MATCH" : "TOP SCORER"}</small>
              <div className="row">
                <span>{xi[best].n}</span>
                <b>
                  {hero.runs} <small>({hero.balls})</small>
                </b>
              </div>
              <p>
                {hero.fours}
                <small>FOURS</small>
                {hero.sixes}
                <small>SIXES</small>
                {hero.balls ? ((hero.runs / hero.balls) * 100).toFixed(1) : "0.0"}
                <small>SR</small>
              </p>
            </div>
            <div className="tiles">
              <div className="tile">
                <small>RUN RATE</small>
                <b>{chase.legal ? ((chase.score / chase.legal) * 6).toFixed(2) : "0.00"}</b>
              </div>
              <div className="tile">
                <small>{chase.won ? "BALLS LEFT" : "SHORT BY"}</small>
                <b>{chase.won ? BALLS - chase.legal : TARGET - chase.score}</b>
              </div>
              <div className="tile">
                <small>FOURS</small>
                <b>{fours}</b>
              </div>
              <div className="tile">
                <small>SIXES</small>
                <b>{sixes}</b>
              </div>
            </div>
          </div>
        </div>
        <div className={`margin${chase.won ? " won" : ""}`}>{margin(chase)}</div>
      </div>

      <div className="dressing">
        <h2>Dressing room</h2>
        <p>{dressingRoom(chase)}</p>
        <div className="grades">
          {(
            [
              ["bat", "BATTING", "Top seven as placed"],
              ["pow", "POWER", "Seven biggest hitters"],
              ["bwl", "BOWLERS", "Four best bowlers"],
            ] as const
          ).map(([key, label, note]) => {
            const result = grade(key, chase.ratings[key]);
            return (
              <div className="grade" key={key}>
                <small>{label}</small>
                <b style={{ color: result.colour }}>{chase.ratings[key].toFixed(1)}</b>
                <span style={{ color: result.colour }}>{result.label}</span>
                <p>
                  {note} · a 300 side has {PASS[key]}+
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="after">
        <button className="ghost" onClick={share}>
          {copied ? "Copied" : "Share result"}
        </button>
        <button className="cta" onClick={onAgain}>
          Draft again →
        </button>
        <button className="ghost" onClick={onHome}>
          Back to home
        </button>
      </div>
    </div>
  );
}
