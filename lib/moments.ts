import { formatPct, formatUsd } from "./format";
import type { Candle, LiquidityEvent, Moment, MomentKind, Trade } from "./types";

const RANK: Record<MomentKind, number> = {
  ath: 6,
  dump: 5,
  liquidity_pull: 4,
  whale: 3,
  rally: 3,
  liquidity_add: 2,
  launch: 2,
};

export function momentRank(kind: MomentKind): number {
  return RANK[kind];
}

export function buildMoments(input: {
  symbol: string;
  candles: Candle[];
  liquidityEvents: LiquidityEvent[];
  trades: Trade[];
}): Moment[] {
  const { candles, liquidityEvents, trades, symbol } = input;
  if (candles.length === 0) return [];

  const found: Moment[] = [];
  const first = candles[0];
  found.push({
    t: first.t,
    kind: "launch",
    title: "First print",
    caption: `${symbol} starts on this tape`,
    detail: formatUsd(first.o),
  });

  let ath = candles[0];
  for (const candle of candles) {
    if (candle.h > ath.h) ath = candle;
  }
  found.push({
    t: ath.t,
    kind: "ath",
    title: "All-time high",
    caption: "The high of this tape",
    detail: formatUsd(ath.h),
  });

  let peak = candles[0].h;
  let bestDrop = 0;
  let dropAt = candles[0];
  let dropFrom = peak;
  for (const candle of candles) {
    if (candle.h >= peak) peak = candle.h;
    const drop = peak > 0 ? (peak - candle.l) / peak : 0;
    if (drop > bestDrop) {
      bestDrop = drop;
      dropAt = candle;
      dropFrom = peak;
    }
  }
  if (bestDrop >= 0.25) {
    found.push({
      t: dropAt.t,
      kind: "dump",
      title: "Drawdown",
      caption: `Down ${Math.round(bestDrop * 100)}% from the running high`,
      detail: `${formatUsd(dropFrom)} → ${formatUsd(dropAt.l)}`,
    });
  }

  const window = Math.max(3, Math.round(candles.length * 0.08));
  let bestRally = 0;
  let rallyAt = candles[0];
  let rallyFrom = candles[0].l;
  for (let i = window; i < candles.length; i += 1) {
    let low = Infinity;
    for (let j = i - window; j < i; j += 1) low = Math.min(low, candles[j].l);
    const gain = low > 0 ? (candles[i].h - low) / low : 0;
    if (gain > bestRally) {
      bestRally = gain;
      rallyAt = candles[i];
      rallyFrom = low;
    }
  }
  if (bestRally >= 0.45) {
    found.push({
      t: rallyAt.t,
      kind: "rally",
      title: "Rally",
      caption: `Up ${formatPct(bestRally)} from the recent low`,
      detail: `${formatUsd(rallyFrom)} → ${formatUsd(rallyAt.h)}`,
    });
  }

  const adds = liquidityEvents.filter((event) => event.kind === "add");
  const pulls = liquidityEvents.filter((event) => event.kind === "remove");
  const largest = (events: LiquidityEvent[]) =>
    events.reduce((best, event) => (event.volumeUsd > best.volumeUsd ? event : best));

  if (adds.length > 0) {
    const event = largest(adds);
    found.push({
      t: event.t,
      kind: "liquidity_add",
      title: "Liquidity in",
      caption: "A large add hit the pool",
      detail: formatUsd(event.volumeUsd),
    });
  }
  if (pulls.length > 0) {
    const event = largest(pulls);
    found.push({
      t: event.t,
      kind: "liquidity_pull",
      title: "Liquidity out",
      caption: "A large pull left the pool",
      detail: formatUsd(event.volumeUsd),
    });
  }

  if (trades.length > 0) {
    const whale = trades.reduce((best, trade) =>
      trade.volumeUsd > best.volumeUsd ? trade : best,
    );
    if (whale.volumeUsd >= 1_000) {
      found.push({
        t: whale.t,
        kind: "whale",
        title: whale.kind === "buy" ? "Large buy" : "Large sell",
        caption: whale.kind === "buy" ? "A heavy buy printed" : "A heavy sell printed",
        detail: formatUsd(whale.volumeUsd),
      });
    }
  }

  return selectMoments(found, candles);
}

function selectMoments(found: Moment[], candles: Candle[]): Moment[] {
  const span = Math.max(1, candles[candles.length - 1].t - candles[0].t);
  const minGap = span * 0.045;
  const launch = found.find((moment) => moment.kind === "launch");
  const ath = found.find((moment) => moment.kind === "ath");
  const kept: Moment[] = [launch, ath].filter((moment): moment is Moment => Boolean(moment));
  const ranked = found
    .filter((moment) => moment.kind !== "launch" && moment.kind !== "ath")
    .sort((a, b) => momentRank(b.kind) - momentRank(a.kind) || a.t - b.t);

  for (const moment of ranked) {
    if (kept.length >= 5) break;
    const clashes = kept.some((existing) => Math.abs(existing.t - moment.t) < minGap);
    if (!clashes) kept.push(moment);
  }

  kept.sort((a, b) => a.t - b.t);
  return kept;
}
