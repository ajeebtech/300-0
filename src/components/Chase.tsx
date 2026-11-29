import { useEffect, useMemo, useState } from "react";
import { buildFeed } from "../game/feed";
import { BALLS, overs, TARGET, type Chase } from "../game/sim";
import type { Pick } from "../game/types";

const EDGE = { wicket: "#e0453c", fifty: "#1f9b55", hundred: "#c9972a", team: "#e8e2d4", six: "#c9972a" };

export function ChaseScreen({ xi, chase, onDone }: { xi: Pick[]; chase: Chase; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const [fast, setFast] = useState(false);
  const feed = useMemo(() => buildFeed(chase, xi), [chase, xi]);
  const last = shown > 0 ? chase.balls[shown - 1] : null;

  useEffect(() => {
    if (shown >= chase.balls.length) {
      const id = window.setTimeout(onDone, 1400);
      return () => window.clearTimeout(id);
    }
    const pause = fast ? 28 : last?.out ? 650 : 150;
    const id = window.setTimeout(() => setShown(shown + 1), pause);
    return () => window.clearTimeout(id);
  }, [shown, fast, chase, last, onDone]);

  const score = last?.score ?? 0;
  const wickets = last?.wickets ?? 0;
  const legal = last?.legal ?? 0;
  const left = BALLS - legal;
  const recent = chase.balls.slice(Math.max(0, shown - 6), shown);
  const visible = feed.filter((item) => item.at < shown).reverse().slice(0, 5);

  return (
    <div className="chase">
      <p className="kicker">Target · {TARGET}</p>
      <div className="scorebox" aria-live="off">
        <div className="score">
          {score}
          <i>/</i>
          {wickets}
        </div>
        <div className="line">
          {overs(legal)} OV<span>·</span>RR {legal ? ((score / legal) * 6).toFixed(1) : "0.0"}
        </div>
        <div className="needline">
          {score >= TARGET ? "Chased down" : left ? `Need ${TARGET - score} from ${left} balls · required ${(((TARGET - score) / left) * 6).toFixed(1)}` : `${TARGET - score} short`}
        </div>
        <div className="over">
          {recent.map((ball, i) => (
            <span key={shown - recent.length + i} className={`ball${ball.out ? " out" : ball.wide ? " wide" : ball.runs === 4 ? " four" : ball.runs === 6 ? " six" : ""}`}>
              {ball.out ? "W" : ball.wide ? "wd" : ball.runs}
            </span>
          ))}
        </div>
        <div className="progress">
          <span style={{ width: `${Math.min(100, (score / TARGET) * 100)}%` }} />
        </div>
      </div>

      <div className="feed">
        {visible.map((item) => (
          <div key={`${item.at}-${item.kind}`} className={`event ${item.kind}`} style={{ "--edge": EDGE[item.kind] } as React.CSSProperties}>
            <span className="badge">{item.badge}</span>
            <span className="what">
              <b>{item.title}</b>
              <span>{item.detail}</span>
            </span>
            <span className="when">
              {item.score}
              <small>{item.over}</small>
            </span>
          </div>
        ))}
      </div>

      <div className="controls">
        <button className={fast ? "on" : ""} onClick={() => setFast(!fast)}>
          FAST
        </button>
        <button onClick={onDone}>SKIP TO END</button>
      </div>
    </div>
  );
}
