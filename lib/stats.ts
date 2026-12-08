import type { ReplayModel } from "./types";

export type TapeStats = {
  first: number;
  last: number;
  ath: number;
  drawdown: number;
  change: number;
  liquidityIn: number;
  liquidityOut: number;
  holderCount: number | null;
};

export function tapeStats(model: ReplayModel): TapeStats | null {
  if (model.candles.length === 0) return null;
  const first = model.candles[0].o;
  const last = model.candles[model.candles.length - 1].c;
  let ath = 0;
  let athIndex = 0;
  model.candles.forEach((candle, index) => {
    if (candle.h >= ath) {
      ath = candle.h;
      athIndex = index;
    }
  });
  let trough = ath;
  for (let index = athIndex; index < model.candles.length; index += 1) {
    trough = Math.min(trough, model.candles[index].l);
  }
  const drawdown = ath > 0 ? (ath - trough) / ath : 0;
  let liquidityIn = 0;
  let liquidityOut = 0;
  for (const event of model.liquidityEvents) {
    if (event.kind === "add") liquidityIn += event.volumeUsd;
    else liquidityOut += event.volumeUsd;
  }
  const holderCount =
    model.holderHistory.length > 0
      ? model.holderHistory[model.holderHistory.length - 1].count
      : model.token.holderCount;
  return {
    first,
    last,
    ath,
    drawdown,
    change: first > 0 ? (last - first) / first : 0,
    liquidityIn,
    liquidityOut,
    holderCount,
  };
}
