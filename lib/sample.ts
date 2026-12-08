import popcat from "@/fixtures/popcat.json";
import pnut from "@/fixtures/pnut.json";
import wif from "@/fixtures/wif.json";
import { sortCandles, withMoments } from "./assemble";
import type { ReplayModel, SampleFixture, TrendingToken } from "./types";

const fixtures = [pnut, wif, popcat] as SampleFixture[];

export function sampleFixtures(): SampleFixture[] {
  return fixtures;
}

export function findFixture(address: string): SampleFixture | undefined {
  return fixtures.find((fixture) => fixture.token.address === address);
}

export function sampleCatalog(): { address: string; symbol: string; name: string }[] {
  return fixtures.map((fixture) => ({
    address: fixture.token.address,
    symbol: fixture.token.symbol,
    name: fixture.token.name,
  }));
}

export function modelFromFixture(fixture: SampleFixture): ReplayModel {
  const candles = sortCandles(fixture.candles);
  const end = candles[candles.length - 1]?.t ?? 0;
  return withMoments({
    source: "sample",
    network: "solana",
    fetchedAt: new Date(end * 1000).toISOString(),
    sampleNote: fixture.sampleNote,
    warnings: [fixture.sampleNote],
    token: fixture.token,
    pool: fixture.pool,
    candles,
    candleTimeframe: fixture.candleTimeframe,
    liquidityEvents: [...fixture.liquidityEvents].sort((a, b) => a.t - b.t),
    holders: [...fixture.holders].sort((a, b) => a.rank - b.rank),
    holderHistory: [...fixture.holderHistory].sort((a, b) => a.t - b.t),
    trades: [...fixture.trades].sort((a, b) => a.t - b.t),
    coverage: {
      price: candles.length > 1,
      liquidityEvents: fixture.liquidityEvents.length > 0,
      holders: fixture.holders.length > 0 || fixture.token.holderCount !== null,
      holderHistory: fixture.holderHistory.length > 1,
      trades: fixture.trades.length > 0,
    },
  });
}

export function sampleTrending(): TrendingToken[] {
  return fixtures.map((fixture) => ({
    address: fixture.token.address,
    name: fixture.token.name,
    symbol: fixture.token.symbol,
    poolName: fixture.pool.name,
    dex: fixture.pool.dex,
    priceUsd: fixture.token.priceUsd,
    change24h: fixture.pool.priceChange24h,
    reserveUsd: fixture.pool.reserveUsd,
    volume24hUsd: fixture.token.volume24hUsd,
    imageUrl: fixture.token.imageUrl,
    source: "sample",
    blurb: fixture.blurb,
  }));
}

export function featuredModel(): ReplayModel {
  return modelFromFixture(fixtures[0]);
}
