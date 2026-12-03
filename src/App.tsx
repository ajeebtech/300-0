import { useEffect, useState } from "react";
import { ChaseScreen } from "./components/Chase";
import { Draft } from "./components/Draft";
import { Home } from "./components/Home";
import { Result } from "./components/Result";
import { Stadium } from "./components/Stadium";
import { newSeed } from "./game/rng";
import { simulate, type Chase } from "./game/sim";
import { setSound, soundOn } from "./game/sound";
import { CLUB, EDITIONS, LEAGUE, NAME } from "./game/league";
import { recordChase } from "./game/storage";
import type { Difficulty, Pick } from "./game/types";

type Screen =
  | { name: "home" }
  | { name: "draft"; key: number }
  | { name: "chase" | "result"; xi: Pick[]; chase: Chase };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [difficulty, setDifficulty] = useState<Difficulty>("classic");
  const [night, setNight] = useState(() => localStorage.getItem("chase300.night") === "1");
  const [sound, setSoundState] = useState(soundOn);

  useEffect(() => {
    localStorage.setItem("chase300.night", night ? "1" : "0");
  }, [night]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen.name]);

  const startDraft = () => setScreen({ name: "draft", key: Date.now() });
  const startChase = (xi: Pick[]) => {
    const chase = simulate(xi, newSeed());
    recordChase(chase, xi, difficulty);
    setScreen({ name: "chase", xi, chase });
  };

  return (
    <div className={night ? "app night" : "app"}>
      <Stadium />
      <header className="topbar">
        <button className="wordmark" onClick={() => setScreen({ name: "home" })} aria-label="The Chase 300, home">
          THECHASE<span>300</span>
          {CLUB && <em className="edition-mark">{NAME}</em>}
        </button>
        <div className="topbar-actions">
          {screen.name === "home" && (
            <nav className="editions">
              {EDITIONS.filter((e) => e.key !== LEAGUE).map((e) => (
                <a key={e.key} className="chip edition" href={e.path}>
                  {e.short ? (
                    <>
                      <span className="long">{e.label}</span>
                      <span className="short">{e.short}</span>
                    </>
                  ) : (
                    e.label
                  )}
                </a>
              ))}
            </nav>
          )}
          {screen.name !== "home" && <span className="chip">{difficulty}</span>}
          <button
            className="icon-button"
            onClick={() => {
              setSound(!sound);
              setSoundState(!sound);
            }}
            aria-label={sound ? "Mute sound" : "Turn sound on"}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" />
              {sound ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 6 6M22 9l-6 6" />}
            </svg>
          </button>
          <button className="icon-button" onClick={() => setNight(!night)} aria-label={night ? "Switch to daylight" : "Switch to floodlights"}>
            {night ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="12" r="4.2" fill="currentColor" />
                <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a.6.6 0 0 0-.8-.7 9.8 9.8 0 1 0 12.6 12.6.6.6 0 0 0-.7-.8Z" />
              </svg>
            )}
          </button>
        </div>
      </header>
      <main className="screen">
        {screen.name === "home" && <Home difficulty={difficulty} onDifficulty={setDifficulty} onDraft={startDraft} />}
        {screen.name === "draft" && <Draft key={screen.key} difficulty={difficulty} onSimulate={startChase} onHome={() => setScreen({ name: "home" })} onRestart={startDraft} />}
        {screen.name === "chase" && <ChaseScreen xi={screen.xi} chase={screen.chase} onDone={() => setScreen({ ...screen, name: "result" })} />}
        {screen.name === "result" && <Result xi={screen.xi} chase={screen.chase} onAgain={startDraft} onHome={() => setScreen({ name: "home" })} />}
      </main>
    </div>
  );
}
