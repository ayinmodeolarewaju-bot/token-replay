import { formatCount, formatPct, formatUsd } from "./format";
import { tapeStats } from "./stats";
import type { ReplayModel } from "./types";

/** Top-10 share is already a percent (20.6 means 20.6%). */
export const CONCENTRATION_HIGH = 50;
export const CONCENTRATION_ELEVATED = 25;
/** Pulled or added must be at least this multiple of the other side. */
export const LIQUIDITY_IMBALANCE = 1.25;
/** Share of the tape high given back at the post-high low. */
export const DRAWDOWN_SHARP = 0.7;
export const DRAWDOWN_DEEP = 0.4;
/** Holder-chart change from the first point to the last. */
export const HOLDER_GROWTH = 0.25;
export const HOLDER_DECLINE = -0.15;
/** Relative gap between the chart's last point and token.holderCount. */
export const HOLDER_COUNT_GAP = 0.05;

export type VerdictTone = "calm" | "warn" | "hot" | "missing";

export type Verdict = {
  id: "concentration" | "liquidity" | "drawdown" | "holders";
  title: string;
  text: string;
  film: string;
  tone: VerdictTone;
};

export function buildVerdicts(model: ReplayModel): Verdict[] {
  return [concentration(model), liquidity(model), drawdown(model), holders(model)];
}

function concentration(model: ReplayModel): Verdict {
  const share = model.token.top10Pct;
  if (share === null || !Number.isFinite(share)) {
    return line("concentration", "Concentration", "Top-10 share isn't in this print.", "missing");
  }
  const shown = `${share.toFixed(1)}%`;
  if (share >= CONCENTRATION_HIGH) {
    return line(
      "concentration",
      "Concentration",
      `Top 10 hold ${shown}. That is a high concentration.`,
      "hot",
      `Top 10 hold ${shown}. High concentration.`,
    );
  }
  if (share >= CONCENTRATION_ELEVATED) {
    return line(
      "concentration",
      "Concentration",
      `Top 10 hold ${shown}. That is elevated concentration.`,
      "warn",
      `Top 10 hold ${shown}. Elevated.`,
    );
  }
  return line(
    "concentration",
    "Concentration",
    `Top 10 hold ${shown}. Supply is relatively spread out.`,
    "calm",
    `Top 10 hold ${shown}. Spread out.`,
  );
}

function liquidity(model: ReplayModel): Verdict {
  const added = sum(model.liquidityEvents, "add");
  const pulled = sum(model.liquidityEvents, "remove");
  const reserve = model.pool?.reserveUsd ?? model.token.totalReserveUsd;
  if (model.liquidityEvents.length === 0) {
    if (reserve !== null && Number.isFinite(reserve)) {
      return line(
        "liquidity",
        "Liquidity",
        `No add or remove events in this print. Pool reserve is ${formatUsd(reserve)}.`,
        "missing",
        `No add/remove history. Reserve ${formatUsd(reserve)}.`,
      );
    }
    return line("liquidity", "Liquidity", "Liquidity history isn't in this print.", "missing");
  }
  if (pulled > added && pulled >= added * LIQUIDITY_IMBALANCE) {
    const text = `More was pulled than added: ${formatUsd(pulled)} out, ${formatUsd(added)} in.`;
    return line(
      "liquidity",
      "Liquidity",
      text,
      pulled >= added * 2 ? "hot" : "warn",
      `Pulled ${formatUsd(pulled)}. Added ${formatUsd(added)}.`,
    );
  }
  if (added > pulled && added >= pulled * LIQUIDITY_IMBALANCE) {
    const text = `More was added than pulled: ${formatUsd(added)} in, ${formatUsd(pulled)} out.`;
    return line("liquidity", "Liquidity", text, "calm", `Added ${formatUsd(added)}. Pulled ${formatUsd(pulled)}.`);
  }
  const text = `Adds and pulls are close: ${formatUsd(added)} in, ${formatUsd(pulled)} out.`;
  return line("liquidity", "Liquidity", text, "calm", `Adds ${formatUsd(added)}. Pulls ${formatUsd(pulled)}.`);
}

function drawdown(model: ReplayModel): Verdict {
  const stats = tapeStats(model);
  if (!stats || stats.ath <= 0) {
    return line("drawdown", "Drawdown", "Price history isn't in this print.", "missing");
  }
  const offHigh = (stats.ath - stats.last) / stats.ath;
  const deepest = stats.drawdown;
  if (offHigh < 0.05 && deepest < 0.15) {
    const text = `Price is within 5% of the tape high (${formatUsd(stats.ath)}).`;
    return line("drawdown", "Drawdown", text, "calm", text);
  }
  const tone: VerdictTone = deepest >= DRAWDOWN_SHARP ? "hot" : deepest >= DRAWDOWN_DEEP ? "warn" : "calm";
  return line(
    "drawdown",
    "Drawdown",
    `Price is ${points(offHigh)} under the tape high of ${formatUsd(stats.ath)}. The deepest drop after that high was ${points(deepest)}.`,
    tone,
    `${points(offHigh)} under the high. Deepest drop ${points(deepest)}.`,
  );
}

function holders(model: ReplayModel): Verdict {
  const history = model.holderHistory.filter((point) => Number.isFinite(point.count));
  const listed = model.token.holderCount;
  if (history.length >= 2) {
    const first = history[0].count;
    const last = history[history.length - 1].count;
    const change = first > 0 ? (last - first) / first : 0;
    let text: string;
    let tone: VerdictTone;
    if (change >= HOLDER_GROWTH) {
      text = `Holders grew ${formatPct(change)}, from ${formatCount(first)} to ${formatCount(last)}.`;
      tone = "calm";
    } else if (change <= HOLDER_DECLINE) {
      text = `Holders fell ${points(Math.abs(change))}, from ${formatCount(first)} to ${formatCount(last)}.`;
      tone = "warn";
    } else {
      text = `Holder count moved from ${formatCount(first)} to ${formatCount(last)}, not a clear trend.`;
      tone = "calm";
    }
    let film = `Holders ${formatCount(first)} to ${formatCount(last)}.`;
    if (
      listed !== null &&
      Number.isFinite(listed) &&
      last > 0 &&
      Math.abs(listed - last) / last > HOLDER_COUNT_GAP
    ) {
      text += ` The latest holder count on the token is ${formatCount(listed)}; the chart ends at ${formatCount(last)}.`;
      film += ` Latest count ${formatCount(listed)}.`;
    }
    return line("holders", "Holders", text, tone, film);
  }
  if (listed !== null && Number.isFinite(listed)) {
    const text = `Holder count is ${formatCount(listed)}. This print has no holder history, so there is no trend.`;
    return line("holders", "Holders", text, "missing", `Holder count ${formatCount(listed)}. No history, so no trend.`);
  }
  return line("holders", "Holders", "Holder trend isn't in this print.", "missing");
}

function line(
  id: Verdict["id"],
  title: string,
  text: string,
  tone: VerdictTone,
  film = text,
): Verdict {
  return { id, title, text, film, tone };
}

function sum(events: ReplayModel["liquidityEvents"], kind: "add" | "remove"): number {
  let total = 0;
  for (const event of events) {
    if (event.kind === kind && Number.isFinite(event.volumeUsd)) total += event.volumeUsd;
  }
  return total;
}

function points(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}
