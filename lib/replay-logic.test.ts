import assert from "node:assert/strict";
import test from "node:test";
import { withMoments } from "./assemble";
import { formatAsOf, formatPct, formatUsd, isMint } from "./format";
import { buildMoments } from "./moments";
import { findLiveFixture } from "./live-fixtures";
import { modelFromFixture, sampleFixtures } from "./sample";
import { buildTimeline, hasHolderScene, hasLiquidityScene } from "./timeline";
import type { Candle, ReplayModel } from "./types";

function candles(closes: number[], start = 1_700_000_000): Candle[] {
  return closes.map((close, index) => ({
    t: start + index * 86_400,
    o: index === 0 ? close : closes[index - 1],
    h: close * 1.02,
    l: close * 0.98,
    c: close,
    v: 1000 + index,
  }));
}

test("mint check accepts Solana base58 and rejects junk", () => {
  assert.equal(isMint("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"), true);
  assert.equal(isMint("not a mint"), false);
  assert.equal(isMint("0xabc"), false);
});

test("moments mark the launch, the high, and a real drawdown", () => {
  const series = candles([1, 1.2, 1.4, 3, 2.6, 1.1, 1.3]);
  const moments = buildMoments({
    symbol: "PNUT",
    candles: series,
    liquidityEvents: [
      { t: series[1].t, kind: "add", volumeUsd: 50_000, wallet: "a" },
      { t: series[5].t, kind: "remove", volumeUsd: 400_000, wallet: "b" },
    ],
    trades: [{ t: series[5].t, kind: "sell", volumeUsd: 250_000, priceUsd: 1.1, wallet: "c" }],
  });
  assert.equal(moments[0]?.kind, "launch");
  assert.ok(moments.some((moment) => moment.kind === "ath"));
  assert.ok(moments.some((moment) => moment.kind === "dump"));
  const ath = moments.find((moment) => moment.kind === "ath");
  assert.equal(ath?.t, series[3].t);
});

test("sample tapes become a full reel with every chapter", () => {
  const model = modelFromFixture(sampleFixtures()[0]);
  assert.equal(model.source, "sample");
  assert.ok(model.candles.length > 20);
  assert.ok(model.moments.some((moment) => moment.kind === "launch"));
  assert.ok(model.moments.some((moment) => moment.kind === "ath"));
  assert.equal(hasLiquidityScene(model), true);
  assert.equal(hasHolderScene(model), true);
  const timeline = buildTimeline(model);
  assert.ok(timeline.duration > 20 && timeline.duration < 40);
  const ids = timeline.chapters.map((chapter) => chapter.id);
  assert.deepEqual(ids, ["title", "price", "liquidity", "holders", "end"]);
  for (let i = 1; i < timeline.chapters.length; i += 1) {
    assert.equal(timeline.chapters[i].start, timeline.chapters[i - 1].end);
  }
});

test("formats stay readable for meme prices", () => {
  assert.equal(formatUsd(1.45), "$1.45");
  assert.equal(formatUsd(0.000021), "$0.000021");
  assert.equal(formatUsd(0.02393355788), "$0.02393");
  assert.equal(formatUsd(0.01088308787), "$0.01088");
  assert.equal(formatPct(12.4), "+1,240%");
  assert.equal(formatPct(-0.94), "-94.0%");
  assert.equal(formatAsOf("2026-12-06T14:47:32.471Z"), "Dec 6, 2026");
});

test("saved live fixtures stay live and match by mint or symbol", async () => {
  const byMint = await findLiveFixture("2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM");
  const bySymbol = await findLiveFixture("claudia");
  assert.ok(byMint);
  assert.equal(bySymbol?.token.address, byMint?.token.address);
  assert.equal(byMint?.source, "live");
  assert.equal(byMint?.sampleNote, null);
  assert.equal(byMint?.token.symbol, "CLAUDIA");
  assert.ok(byMint?.moments.some((moment) => moment.kind === "ath" && moment.detail.includes("0.0239")));
  assert.equal(await findLiveFixture("NOTATOKEN"), undefined);
});

test("downsampling keeps a price path", () => {
  const long = candles(Array.from({ length: 400 }, (_, index) => 1 + Math.sin(index / 12)));
  const model = {
    source: "sample",
    network: "solana",
    fetchedAt: "2026-11-01T00:00:00.000Z",
    sampleNote: "test",
    warnings: [],
    token: {
      address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
      name: "Test",
      symbol: "TEST",
      decimals: 6,
      imageUrl: null,
      priceUsd: 1,
      marketCapUsd: null,
      fdvUsd: null,
      volume24hUsd: null,
      totalReserveUsd: null,
      holderCount: null,
      top10Pct: null,
      description: null,
    },
    pool: null,
    candles: long,
    candleTimeframe: "day",
    liquidityEvents: [],
    holders: [],
    holderHistory: [],
    trades: [],
    coverage: {
      price: true,
      liquidityEvents: false,
      holders: false,
      holderHistory: false,
      trades: false,
    },
  } satisfies Omit<ReplayModel, "moments">;
  const replay = withMoments(model);
  assert.ok(replay.candles.length <= 240);
  assert.ok(replay.candles.length > 50);
  assert.ok(replay.moments.length >= 2);
});
