import { buildMoments } from "./moments";
import type { Candle, Moment, ReplayModel } from "./types";

const MAX_CANDLES = 240;

export function downsampleCandles(candles: Candle[], max = MAX_CANDLES): Candle[] {
  if (candles.length <= max) return candles;
  const bucket = candles.length / max;
  const out: Candle[] = [];
  for (let i = 0; i < max; i += 1) {
    const start = Math.floor(i * bucket);
    const end = Math.max(start + 1, Math.min(candles.length, Math.floor((i + 1) * bucket)));
    const slice = candles.slice(start, end);
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (const candle of slice) {
      high = Math.max(high, candle.h);
      low = Math.min(low, candle.l);
      volume += candle.v;
    }
    out.push({
      t: slice[0].t,
      o: slice[0].o,
      h: high,
      l: low,
      c: slice[slice.length - 1].c,
      v: volume,
    });
  }
  return out;
}

export function snapMoments(moments: Moment[], candles: Candle[]): Moment[] {
  if (candles.length === 0) return moments;
  const snapped = moments.map((moment) => {
    let best = candles[0];
    let dist = Infinity;
    for (const candle of candles) {
      const gap = Math.abs(candle.t - moment.t);
      if (gap < dist) {
        dist = gap;
        best = candle;
      }
    }
    return { ...moment, t: best.t };
  });

  const unique: Moment[] = [];
  for (const moment of snapped) {
    const clash = unique.find((existing) => existing.t === moment.t);
    if (!clash) unique.push(moment);
  }
  unique.sort((a, b) => a.t - b.t);
  return unique;
}

export function withMoments(model: Omit<ReplayModel, "moments">): ReplayModel {
  const moments = buildMoments({
    symbol: model.token.symbol,
    candles: model.candles,
    liquidityEvents: model.liquidityEvents,
    trades: model.trades,
  });
  const candles = downsampleCandles(model.candles);
  return {
    ...model,
    candles,
    moments: snapMoments(moments, candles),
  };
}

export function sortCandles(candles: Candle[]): Candle[] {
  return [...candles]
    .filter(
      (candle) =>
        Number.isFinite(candle.t) &&
        Number.isFinite(candle.o) &&
        Number.isFinite(candle.h) &&
        Number.isFinite(candle.l) &&
        Number.isFinite(candle.c) &&
        candle.h > 0 &&
        candle.l > 0,
    )
    .sort((a, b) => a.t - b.t);
}
