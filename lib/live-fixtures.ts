import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { isMint } from "./format";
import type { CandleTimeframe, ReplayCoverage, ReplayModel, TrendingToken } from "./types";

const LIVE_DIR = path.join(process.cwd(), "fixtures", "live");

export async function loadLiveFixtures(): Promise<ReplayModel[]> {
  let names: string[] = [];
  try {
    names = await readdir(LIVE_DIR);
  } catch {
    return [];
  }

  const models: ReplayModel[] = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try {
      const raw: unknown = JSON.parse(await readFile(path.join(LIVE_DIR, name), "utf8"));
      const model = normalizeLiveFixture(raw);
      if (model) models.push(model);
    } catch {
      continue;
    }
  }

  models.sort((a, b) => a.token.symbol.localeCompare(b.token.symbol));
  return models;
}

export async function findLiveFixture(query: string): Promise<ReplayModel | undefined> {
  const needle = query.trim();
  const fixtures = await loadLiveFixtures();
  if (isMint(needle)) {
    return fixtures.find((model) => model.token.address === needle);
  }
  const symbol = needle.toUpperCase();
  return fixtures.find((model) => model.token.symbol.toUpperCase() === symbol);
}

export function liveFixtureCards(models: ReplayModel[]): TrendingToken[] {
  return models.map((model) => ({
    address: model.token.address,
    name: model.token.name,
    symbol: model.token.symbol,
    poolName: model.pool?.name ?? "Pool",
    dex: model.pool?.dex ?? null,
    priceUsd: model.token.priceUsd,
    change24h: model.pool?.priceChange24h ?? null,
    reserveUsd: model.pool?.reserveUsd ?? model.token.totalReserveUsd,
    volume24hUsd: model.token.volume24hUsd,
    imageUrl: model.token.imageUrl,
    source: "live",
    blurb: "Saved CoinGecko print",
  }));
}

function normalizeLiveFixture(raw: unknown): ReplayModel | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<ReplayModel>;
  const token = record.token;
  if (!token?.address || !token.symbol || !Array.isArray(record.candles) || record.candles.length < 2) {
    return null;
  }

  const timeframe: CandleTimeframe =
    record.candleTimeframe === "hour" || record.candleTimeframe === "week" ? record.candleTimeframe : "day";
  const coverage: ReplayCoverage = record.coverage ?? {
    price: true,
    liquidityEvents: (record.liquidityEvents?.length ?? 0) > 0,
    holders: (record.holders?.length ?? 0) > 0 || token.holderCount !== null,
    holderHistory: (record.holderHistory?.length ?? 0) > 1,
    trades: (record.trades?.length ?? 0) > 0,
  };

  return {
    source: "live",
    network: "solana",
    fetchedAt: typeof record.fetchedAt === "string" ? record.fetchedAt : new Date(0).toISOString(),
    sampleNote: null,
    warnings: Array.isArray(record.warnings) ? record.warnings.filter((item) => typeof item === "string") : [],
    token,
    pool: record.pool ?? null,
    candles: record.candles,
    candleTimeframe: timeframe,
    liquidityEvents: record.liquidityEvents ?? [],
    holders: record.holders ?? [],
    holderHistory: record.holderHistory ?? [],
    trades: record.trades ?? [],
    moments: record.moments ?? [],
    coverage,
  };
}
