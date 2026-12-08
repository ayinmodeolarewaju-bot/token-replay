import { clamp } from "./format";
import { momentRank } from "./moments";
import type { Moment, ReplayModel } from "./types";

export type ChapterId = "title" | "price" | "liquidity" | "holders" | "end";

export type Chapter = {
  id: ChapterId;
  start: number;
  end: number;
};

export type Timeline = {
  duration: number;
  chapters: Chapter[];
};

export function hasLiquidityScene(model: ReplayModel): boolean {
  return (
    model.liquidityEvents.length > 0 ||
    (model.pool?.reserveUsd ?? 0) > 0 ||
    (model.token.totalReserveUsd ?? 0) > 0
  );
}

export function hasHolderScene(model: ReplayModel): boolean {
  return (
    model.holders.length > 0 ||
    model.holderHistory.length > 1 ||
    (model.token.holderCount ?? 0) > 0
  );
}

export function buildTimeline(model: ReplayModel): Timeline {
  const chapters: Chapter[] = [];
  let cursor = 0;
  const push = (id: ChapterId, duration: number) => {
    chapters.push({ id, start: cursor, end: cursor + duration });
    cursor += duration;
  };
  push("title", 2.8);
  push("price", 10.6);
  if (hasLiquidityScene(model)) push("liquidity", 4.5);
  if (hasHolderScene(model)) push("holders", 4.8);
  push("end", 3.6);
  return { duration: cursor, chapters };
}

export function chapterAt(timeline: Timeline, time: number): Chapter {
  return (
    timeline.chapters.find((chapter) => time >= chapter.start && time < chapter.end) ??
    timeline.chapters[timeline.chapters.length - 1]
  );
}

export function priceReveal(timeline: Timeline, time: number): number {
  const chapter = timeline.chapters.find((item) => item.id === "price");
  if (!chapter) return 0;
  return clamp((time - chapter.start) / (chapter.end - chapter.start), 0, 1);
}

export function activeMoment(model: ReplayModel, timeline: Timeline, time: number): Moment | null {
  const chapter = timeline.chapters.find((item) => item.id === "price");
  if (!chapter || model.candles.length < 2 || time < chapter.start || time > chapter.end) return null;
  const reveal = (time - chapter.start) / (chapter.end - chapter.start);
  const lead = 0.35 / (chapter.end - chapter.start);
  const hold = 1.45 / (chapter.end - chapter.start);
  const start = model.candles[0].t;
  const span = Math.max(1, model.candles[model.candles.length - 1].t - start);
  let best: Moment | null = null;
  for (const moment of model.moments) {
    const fraction = clamp((moment.t - start) / span, 0, 1);
    const visible = reveal + lead >= fraction && reveal < fraction + hold;
    if (!visible) continue;
    if (!best || momentRank(moment.kind) > momentRank(best.kind)) best = moment;
  }
  return best;
}
