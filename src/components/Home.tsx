import { useState } from "react";
import { CLUB, LEAGUE, MODEL as model, NAME, seasonLabel } from "../game/league";
import { loadCareer, type Entry } from "../game/storage";
import type { Difficulty } from "../game/types";


const COPY = {
  wc: null,
  ipl: {
    spin: "The wheel lands on one real IPL squad: Rajasthan Royals 2008, Deccan Chargers 2009, Gujarat Titans 2022. Every franchise, every season. ",
    card: "Every card is that player in that IPL season, so Kohli 2016 and Kohli 2024 are different cards.",
    home: "Indian",
    cap: "four",
    odds: "about twice in a hundred drafts",
    tail: "Bumrah",
  },
  bbl: {
    spin: "The wheel lands on one real BBL squad: Sydney Sixers 2011/12, Perth Scorchers 2013/14, Hobart Hurricanes 2024/25. Every team, every season. ",
    card: "Every card is that player in that BBL season, so Maxwell 2015/16 and Maxwell 2022/23 are different cards.",
    home: "Australian",
    cap: "three",
    odds: "about once in a hundred drafts",
    tail: "Cummins",
  },
  cpl: {
    spin: "The wheel lands on one real CPL squad: Jamaica Tallawahs 2013, Trinbago Knight Riders 2017, Saint Lucia Kings 2024. Every team, every season. ",
    card: "Every card is that player in that CPL season, so Pollard 2015 and Pollard 2025 are different cards.",
    home: "West Indian",
    cap: "four",
    odds: "about four times in a hundred drafts",
    tail: "Tahir",
  },
}[LEAGUE];

function Emblem() {
  return (
    <div className="emblem">
      <svg viewBox="0 0 320 250" role="img" aria-label="300 for 0">
        <defs>
          <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff1b8" />
            <stop offset="0.45" stopColor="#f2c24a" />
            <stop offset="1" stopColor="#a8741a" />
          </linearGradient>
          <linearGradient id="shield" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d6a3e" />
            <stop offset="1" stopColor="#0b2f1c" />
          </linearGradient>
        </defs>
        <path d="M160 34 L262 58 V140 Q262 204 160 240 Q58 204 58 140 V58 Z" fill="url(#shield)" stroke="url(#gold)" strokeWidth="7" strokeLinejoin="round" />
        <path d="M118 30 l12 -22 14 16 16 -22 16 22 14 -16 12 22 Z" fill="url(#gold)" stroke="#7a5310" strokeWidth="2" strokeLinejoin="round" />
        <g transform="rotate(-6 160 196)">
          <rect x="78" y="186" width="34" height="9" rx="4" fill="#7a5310" />
          <rect x="108" y="180" width="142" height="21" rx="6" fill="url(#gold)" stroke="#7a5310" strokeWidth="2" />
        </g>
        <text x="160" y="160" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="104" fill="url(#gold)" stroke="#2a1a04" strokeWidth="5" paintOrder="stroke" transform="rotate(-4 160 130)">
          300/0
        </text>
      </svg>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="veil" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function Log({ entries }: { entries: Entry[] }) {
  return (
    <div className="log">
      <ul>
        {entries.map((entry) => (
          <li key={entry.when} className={entry.won ? "won" : ""}>
            <div>
              {entry.xi.slice(0, 4).map((name) => name.replace(/ [A-Z]+ \d{4}$/, "")).join(", ")} and seven more
              <small>
                {new Date(entry.when).toLocaleDateString()} · {entry.difficulty} · {Math.floor(entry.legal / 6)}.{entry.legal % 6} overs
              </small>
            </div>
            <b>
              {entry.score}/{entry.wickets}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Home({ difficulty, onDifficulty, onDraft }: { difficulty: Difficulty; onDifficulty: (d: Difficulty) => void; onDraft: () => void }) {
  const [open, setOpen] = useState<"honours" | "career" | null>(null);
  const { records, counts, matches, validation, penalties } = model;
  const [highest, second] = records.totals;
  const career = open ? loadCareer() : [];
  const wins = career.filter((e) => e.won);

  return (
    <>
      <div className="home">
        <Emblem />
        <div className="card">
          <p className="kicker">Spin · Draft · Chase</p>
          <p className="pitch-line">A mysterious opposition has set you 300 in twenty overs. Fifteen an over, never done {CLUB ? `in the ${NAME}` : "at a World Cup"}.</p>
          <p className="pitch-line strong">Now draft your XI to chase it and make history</p>
          <p className="kicker" style={{ marginTop: 18 }}>
            Choose difficulty
          </p>
          <div className="segmented">
            <button className={difficulty === "classic" ? "on" : ""} onClick={() => onDifficulty("classic")}>
              CLASSIC<small>Ratings shown · two re-rolls</small>
            </button>
            <button className={difficulty === "expert" ? "on" : ""} onClick={() => onDifficulty("expert")}>
              EXPERT<small>Ratings hidden · no re-rolls</small>
            </button>
          </div>
          <div className="stack" style={{ marginTop: 12 }}>
            <button className="cta" onClick={onDraft}>
              Draft
            </button>
            <button className="ghost" onClick={() => setOpen("honours")}>
              Honours board
            </button>
            <button className="ghost" onClick={() => setOpen("career")}>
              My career
            </button>
          </div>
        </div>
      </div>

      <div className="longread">
        <section>
          <h2>
            Nobody has ever made <em>300</em> {CLUB ? `in the ${NAME}` : "at a World Cup"}.
          </h2>
          <div className="records">
            <div className="record">
              <b>{highest.runs}</b>
              <strong>
                {highest.team} v {highest.against}, {seasonLabel(highest.year)}
              </strong>
              <span>
                The highest total in {counts.editions.length} {CLUB ? `${NAME} seasons` : "men's T20 World Cups"}. {300 - highest.runs} short of what this game asks.
              </span>
            </div>
            <div className="record">
              <b>{records.chase.runs}</b>
              <strong>
                {records.chase.team} v {records.chase.against}, {seasonLabel(records.chase.year)}
              </strong>
              <span>
                {second.team === records.chase.team && second.runs === records.chase.runs && second.year === records.chase.year
                  ? "The biggest successful chase the tournament has seen, and the second-highest total in its history."
                  : `The biggest successful chase the tournament has seen, with ${second.runs} by ${second.team} in ${seasonLabel(second.year)} the next best total.`}
              </span>
            </div>
            <div className="record">
              <b>300</b>
              <strong>What you are chasing</strong>
              <span>Fifteen an over for twenty overs. No passengers, no quiet overs, and a tail that can still clear the rope.</span>
            </div>
          </div>
        </section>

        <section>
          <h2>Eleven picks. No undos.</h2>
          <div className="steps">
            <div>
              <h3>Spin</h3>
              <p>
                {COPY ? COPY.spin : "The wheel lands on one real T20 World Cup squad: India 2007, West Indies 2016, Uganda 2024. "}
                There are {counts.squads} of them.
              </p>
            </div>
            <div>
              <h3>Draft</h3>
              <p>Take one player and place him where he actually batted. {COPY ? COPY.tail : "Bumrah"} will not open. Once a player is taken, every version of him is gone.{COPY && ` ${COPY.cap[0].toUpperCase()}${COPY.cap.slice(1)} overseas players at most, as in the real thing.`}</p>
            </div>
            <div>
              <h3>Chase</h3>
              <p>Twenty overs, ball by ball, with a live score. At the end, a full scorecard and an honest verdict from the dressing room.</p>
            </div>
          </div>
        </section>

        <section>
          <h2>Every player carries three ratings.</h2>
          <div className="trio">
            <div>
              <small>BAT</small>
              <h3>{CLUB ? "Batting" : "Survival"}</h3>
              <p>
                {CLUB ? "Runs per dismissal, with credit for how fast they come." : "How long he stays in."} Only the seven you place at one to seven count towards
                your Batting.
              </p>
            </div>
            <div>
              <small>POW</small>
              <h3>Scoring</h3>
              <p>How fast he scores and how often he clears the rope. Your seven biggest hitters count, wherever they bat.</p>
            </div>
            <div>
              <small>BWL</small>
              <h3>Morale</h3>
              <p>The bowlers have already conceded 300. Your four best set the mood in the dugout, and a side with fewer than three real bowlers has none.</p>
            </div>
          </div>
          <div className="legend">
            <span className="r-solid">80+ Solid</span>
            <span className="r-strong">85+ Strong</span>
            <span className="r-elite">90+ Elite</span>
            <span className="r-legend">95+ Legendary</span>
          </div>
        </section>

        <section>
          <h2>Where the ratings come from.</h2>
          {COPY ? (
            <p>
              {COPY.card} Nothing is hand-set. The numbers are modelled from {matches.deliveries.toLocaleString()} deliveries in all{" "}
              {matches.fitted.toLocaleString()} {NAME} matches on Cricsheet.
            </p>
          ) : (
            <p>
              Every card is that player at that World Cup, so Kohli 2014 and Kohli 2022 are different cards. Nothing is hand-set. The numbers are modelled from{" "}
              {matches.deliveries.toLocaleString()} deliveries in {matches.fitted.toLocaleString()} Cricsheet T20 internationals between the {counts.nations} nations that have played
              a World Cup.
            </p>
          )}
          <p>
            First, gradient-boosted models learn what an average player does in a given match situation. Then, for each {CLUB ? "season" : "World Cup"}, a ridge regression explains
            every ball's result against that expectation by who batted, who bowled, the teams, the ground and the batting position, all at once. Runs off a strong attack count for
            more, and a player with a handful of balls is pulled back towards his team and position.{" "}
            {CLUB
              ? "Balls in the season itself count ten times as much as the three seasons before it and the one after, so a card is mostly that season."
              : "Balls at the World Cup itself count three times as much as the matches around it."}
          </p>
          <table className="model-table">
            <thead>
              <tr>
                <th>Player effect</th>
                <th>Feeds</th>
                <th className="r">Shrinkage (balls)</th>
                <th className="r">Held-out gain</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["runs_bat", "Runs per ball", "POW, BAT"],
                  ["six", "Six rate", "POW"],
                  ["out_striker", "Dismissal rate", "BAT"],
                  ["conceded", "Runs conceded", "BWL"],
                  ["bowler_wicket", "Wicket rate", "BWL"],
                ] as const
              ).map(([key, label, feeds]) => (
                <tr key={key}>
                  <td>{label}</td>
                  <td>{feeds}</td>
                  <td className="r">{penalties[key]}</td>
                  <td className="r">{validation[key][String(penalties[key]) as keyof (typeof validation)[typeof key]].toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: 12, marginTop: 10 }}>
            Held-out gain is the drop in squared error on {CLUB ? "a season" : "a World Cup"} the model never saw, fitted only on the three years before it. One ball is mostly luck, so these are small
            numbers, but they are the difference between knowing the player and knowing only the situation.
          </p>
        </section>

        <section className="faq">
          <h2>FAQs</h2>
          <details>
            <summary>Can you actually chase 300?</summary>
            <p>
              Yes, and the bar is fixed. Get two departments to Legendary and the third to World Class, with at least three real bowlers, and the chase is yours. Anything less falls
              short. A bot that always takes the best card on offer clears that bar {COPY ? COPY.odds : "about three times in a hundred drafts"}.
            </p>
          </details>
          <details>
            <summary>Why did my brilliant top order lose?</summary>
            <p>
              Usually the bowling or the hitting. Power is your seven biggest hitters and Bowling is your four best bowlers, counted across the whole XI. Seven anchors and four
              part-timers will bat out twenty overs for 220.
            </p>
          </details>
          <details>
            <summary>What are the wicketkeeper and captain for?</summary>
            <p>An XI without either pays a small penalty on every ball. It will not sink a great side, but in a chase decided in the last over it can.</p>
          </details>
          <details>
            <summary>Why can't I put a player wherever I want?</summary>
            <p>Each player can only bat in the positions he usually held on the team sheet {CLUB ? "that season" : "around that World Cup"}. It keeps every side you build a believable cricket team.</p>
          </details>
          {COPY ? (
            <details>
              <summary>Who counts as overseas?</summary>
              <p>
                Anyone who is not {COPY.home}, judged by the country he played his international cricket for. Uncapped domestic players count as {COPY.home}. Your XI can hold{" "}
                {COPY.cap} overseas players, the same cap every {NAME} side lives with.
              </p>
            </details>
          ) : (
            <details>
              <summary>Where is Afghanistan?</summary>
              <p>Cricsheet has withheld every Afghanistan men's match since November 2024, so there is no ball-by-ball data to build their cards from. No Rashid Khan, and no matches against them in anyone else's numbers.</p>
            </details>
          )}
          <details>
            <summary>Why is a squad missing someone?</summary>
            <p>A squad here is everyone who took the field for that side {CLUB ? "in that season" : "at that World Cup"}. Players who travelled but never got a game have no card.</p>
          </details>
        </section>
      </div>
      <p className="footnote">
        A fan-made game inspired by <a href="https://500-0.com">500-0.com</a>, not affiliated with it or with any cricket board. Ball-by-ball data from{" "}
        <a href="https://cricsheet.org">Cricsheet</a>; captains {CLUB ? "from Wikipedia" : "and keepers from Wikipedia's squad lists"}.
      </p>

      {open === "honours" && (
        <Modal title="Honours board" onClose={() => setOpen(null)}>
          {wins.length ? <Log entries={wins} /> : <p className="empty">Nobody on this device has chased 300 yet. The board is waiting for its first name.</p>}
        </Modal>
      )}
      {open === "career" && (
        <Modal title="My career" onClose={() => setOpen(null)}>
          {career.length ? (
            <>
              <div className="career">
                <div>
                  <b>{career.length}</b>
                  <small>CHASES</small>
                </div>
                <div>
                  <b>{wins.length}</b>
                  <small>300s</small>
                </div>
                <div>
                  <b>{Math.max(...career.map((e) => e.score))}</b>
                  <small>BEST</small>
                </div>
                <div>
                  <b>{Math.round(career.reduce((sum, e) => sum + e.score, 0) / career.length)}</b>
                  <small>AVERAGE</small>
                </div>
              </div>
              <Log entries={career.slice(0, 20)} />
            </>
          ) : (
            <p className="empty">No chases yet. Draft an XI and your record starts here. It is kept on this device only.</p>
          )}
        </Modal>
      )}
    </>
  );
}
