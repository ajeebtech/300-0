import { overs, type Chase } from "./sim";
import type { Pick } from "./types";

export interface FeedItem {
  at: number;
  kind: "wicket" | "fifty" | "hundred" | "team" | "six";
  badge: string;
  title: string;
  detail: string;
  score: string;
  over: string;
}

/** The moments worth a line in the live feed, each tagged with the index of the ball that caused it. */
export function buildFeed(chase: Chase, xi: Pick[]): FeedItem[] {
  const feed: FeedItem[] = [];
  const runs = xi.map(() => 0);
  const faced = xi.map(() => 0);
  let teamMark = 50;
  chase.balls.forEach((ball, at) => {
    const stamp = { at, score: `${ball.score}/${ball.wickets}`, over: `${overs(ball.legal)} ov` };
    if (!ball.wide) {
      const before = runs[ball.striker];
      runs[ball.striker] += ball.runs;
      faced[ball.striker] += 1;
      const name = xi[ball.striker].n;
      if (ball.out)
        feed.push({ ...stamp, kind: "wicket", badge: "W", title: name, detail: `${ball.out} · ${runs[ball.striker]} off ${faced[ball.striker]}` });
      for (const [mark, kind, word] of [[50, "fifty", "Fifty"], [100, "hundred", "Hundred"]] as const)
        if (before < mark && runs[ball.striker] >= mark)
          feed.push({ ...stamp, kind, badge: String(mark), title: name, detail: `${word} off ${faced[ball.striker]} balls` });
    }
    while (ball.score >= teamMark && teamMark < 300) {
      if (teamMark % 100 === 0)
        feed.push({ ...stamp, kind: "team", badge: String(teamMark), title: `${teamMark} up`, detail: `in ${overs(ball.legal)} overs` });
      teamMark += 50;
    }
  });
  return feed;
}
