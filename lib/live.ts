import "server-only";
import { sortCandles, withMoments } from "./assemble";
import { cg } from "./coingecko";
import { ReplayError } from "./errors";
import type {
  Candle,
  CandleTimeframe,
  Holder,
  HolderPoint,
  LiquidityEvent,
  ReplayModel,
  ReplayPool,
  ReplayToken,
  Trade,
  TrendingToken,
} from "./types";

const LIQUIDITY_WARNING =
  "Historical add and remove events aren't available for this pool. CoinGecko publishes those events for PumpSwap and Meteora DAMM v2 on Solana, from May 2026 onward. The reel still shows current pool reserve.";

const QUOTE_ASSETS = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

const DEX_NAMES: Record<string, string> = {
  raydium: "Raydium",
  "raydium-clmm": "Raydium CLMM",
  orca: "Orca",
  meteora: "Meteora",
  "meteora-damm-v2": "Meteora DAMM v2",
  pumpswap: "PumpSwap",
  "pump-fun": "Pump.fun",
  pumpfun: "Pump.fun",
};

type PoolHit = ReplayPool;

export async function loadLiveReplay(address: string): Promise<ReplayModel> {
  const warnings: string[] = [];
  const tokenPath = `/onchain/networks/solana/tokens/${encodeURIComponent(address)}`;
  const tokenPayload = await cg(tokenPath, {
    include: "top_pools",
    include_composition: "true",
  });
  if (!tokenPayload) {
    throw new ReplayError("CoinGecko has no Solana token for that mint.", 404);
  }

  const token = parseToken(tokenPayload, address);
  let pool = parseIncludedPool(tokenPayload);
  if (!pool) {
    const poolsPayload = await cg(`${tokenPath}/pools`, { page: 1, include: "dex" }, { optional: true });
    pool = parsePoolList(poolsPayload)[0] ?? null;
    if (!pool) warnings.push("No liquidity pool was attached to this token. Price still comes from the token chart when CoinGecko has one.");
  }

  const [infoResult, historyResult, holderResult, liquidityResult, tradeResult, ohlcv] = await Promise.all([
    cg(`${tokenPath}/info`, {}, { optional: true }),
    cg(`${tokenPath}/holders_chart`, { days: "max" }, { optional: true }),
    cg(`${tokenPath}/top_holders`, { holders: "10" }, { optional: true }),
    pool
      ? cg(
          `/onchain/networks/solana/pools/${encodeURIComponent(pool.address)}/liquidity_events`,
          { per_page: 40 },
          { optional: true },
        )
      : Promise.resolve(null),
    pool ? fetchTrades(pool.address, address) : Promise.resolve([] as Trade[]),
    fetchOhlcv(address, pool, warnings),
  ]);

  const info = parseInfo(infoResult);
  if (info?.name) token.name = info.name;
  if (info?.symbol) token.symbol = info.symbol;
  if (info?.imageUrl) token.imageUrl = info.imageUrl;
  if (info?.description && !info.isNsfw) token.description = info.description;
  if (info?.holderCount !== null && info?.holderCount !== undefined) token.holderCount = info.holderCount;
  if (info?.top10Pct !== null && info?.top10Pct !== undefined) token.top10Pct = info.top10Pct;

  const holders = parseHolders(holderResult);
  const holderHistory = parseHolderHistory(historyResult);
  const liquidityEvents = parseLiquidity(liquidityResult);
  const trades = tradeResult ?? [];

  if (!info && holders.length === 0 && holderHistory.length === 0) {
    warnings.push("Holder data isn't available for this token, so that chapter is left out.");
  } else if (holders.length === 0 && holderHistory.length === 0 && token.holderCount === null) {
    warnings.push("Holder data isn't available for this token, so that chapter is left out.");
  }
  if (pool && liquidityResult === null) warnings.push(LIQUIDITY_WARNING);
  if (pool && tradeResult === null) warnings.push("Recent trades weren't available for the primary pool.");

  if (ohlcv.candles.length < 2) {
    throw new ReplayError("CoinGecko returned no usable price history for this mint.", 404);
  }

  const notableTrades = [...trades].sort((a, b) => b.volumeUsd - a.volumeUsd).slice(0, 12);

  return withMoments({
    source: "live",
    network: "solana",
    fetchedAt: new Date().toISOString(),
    sampleNote: null,
    warnings,
    token,
    pool,
    candles: ohlcv.candles,
    candleTimeframe: ohlcv.timeframe,
    liquidityEvents,
    holders,
    holderHistory,
    trades: notableTrades.sort((a, b) => a.t - b.t),
    coverage: {
      price: true,
      liquidityEvents: liquidityEvents.length > 0,
      holders: holders.length > 0 || token.holderCount !== null,
      holderHistory: holderHistory.length > 1,
      trades: notableTrades.length > 0,
    },
  });
}

export async function loadTrending(): Promise<TrendingToken[]> {
  const payload = await cg("/onchain/networks/solana/trending_pools", {
    include: "base_token,quote_token,dex",
    duration: "24h",
    page: 1,
  });
  return parseTrending(payload).slice(0, 8);
}

async function fetchOhlcv(
  address: string,
  pool: PoolHit | null,
  warnings: string[],
): Promise<{ candles: Candle[]; timeframe: CandleTimeframe }> {
  const created = pool?.createdAt ? Date.parse(pool.createdAt) : NaN;
  const ageDays = Number.isFinite(created) ? (Date.now() - created) / 86_400_000 : 400;

  if (ageDays < 14) {
    const hourly = await tokenCandles(address, "hour", 240);
    if (hourly.length >= 2) return { candles: hourly, timeframe: "hour" };
  }

  try {
    const daily = await pageTokenCandles(address, "day", 180, 3);
    if (daily.length >= 8) return { candles: daily, timeframe: "day" };
    const hourly = await tokenCandles(address, "hour", 168);
    if (hourly.length >= 2) return { candles: hourly, timeframe: "hour" };
  } catch (error) {
    if (!pool) throw error;
    warnings.push("Token OHLCV wasn't available, so the tape uses the primary pool chart.");
    const fallback = await poolCandles(pool.address, address, ageDays < 14 ? "hour" : "day");
    if (fallback.length >= 2) return { candles: fallback, timeframe: ageDays < 14 ? "hour" : "day" };
    throw error;
  }

  if (pool) {
    warnings.push("The token chart was thin, so the tape uses the primary pool chart.");
    const fallback = await poolCandles(pool.address, address, "hour");
    if (fallback.length >= 2) return { candles: fallback, timeframe: "hour" };
  }
  throw new ReplayError("CoinGecko returned no price history for this mint.", 404);
}

async function tokenCandles(
  address: string,
  timeframe: "hour" | "day",
  limit: number,
  before?: number,
): Promise<Candle[]> {
  const payload = await cg(
    `/onchain/networks/solana/tokens/${encodeURIComponent(address)}/ohlcv/${timeframe}`,
    {
      aggregate: 1,
      limit,
      currency: "usd",
      before_timestamp: before,
    },
  );
  return parseOhlcv(payload);
}

async function pageTokenCandles(
  address: string,
  timeframe: "hour" | "day",
  limit: number,
  pages: number,
): Promise<Candle[]> {
  const all: Candle[] = [];
  let before: number | undefined;
  for (let page = 0; page < pages; page += 1) {
    let batch: Candle[];
    try {
      batch = await tokenCandles(address, timeframe, limit, before);
    } catch (error) {
      if (all.length >= 2) return sortCandles(all);
      throw error;
    }
    if (batch.length === 0) break;
    all.push(...batch);
    if (batch.length < limit - 10) break;
    const oldest = batch.reduce((min, candle) => Math.min(min, candle.t), Infinity);
    const next = oldest - 1;
    if (before !== undefined && next >= before) break;
    before = next;
  }
  return sortCandles(all);
}

async function poolCandles(
  poolAddress: string,
  tokenAddress: string,
  timeframe: "hour" | "day",
): Promise<Candle[]> {
  const payload = await cg(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}`,
    {
      aggregate: 1,
      limit: timeframe === "hour" ? 168 : 180,
      currency: "usd",
      token: tokenAddress,
    },
  );
  return parseOhlcv(payload);
}

async function fetchTrades(poolAddress: string, tokenAddress: string): Promise<Trade[] | null> {
  const path = `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/trades`;
  const analyst = await cg(
    path,
    {
      token: tokenAddress,
      trading_period: "30d",
      per_page: 50,
      trade_volume_in_usd_greater_than: 500,
    },
    { optional: true },
  );
  if (analyst) return parseTrades(analyst, tokenAddress);
  const basic = await cg(path, { token: tokenAddress }, { optional: true });
  if (!basic) return null;
  return parseTrades(basic, tokenAddress);
}

function parseToken(payload: unknown, address: string): ReplayToken {
  const attributes = asRecord(asRecord(payload)?.data)?.attributes;
  const record = asRecord(attributes);
  return {
    address,
    name: str(record?.name) ?? "Unknown token",
    symbol: str(record?.symbol) ?? "TOKEN",
    decimals: num(record?.decimals) ?? 0,
    imageUrl: str(record?.image_url),
    priceUsd: num(record?.price_usd),
    marketCapUsd: num(record?.market_cap_usd),
    fdvUsd: num(record?.fdv_usd),
    volume24hUsd: num(asRecord(record?.volume_usd)?.h24),
    totalReserveUsd: num(record?.total_reserve_in_usd),
    holderCount: null,
    top10Pct: null,
    description: null,
  };
}

function parseIncludedPool(payload: unknown): PoolHit | null {
  const included = asArray(asRecord(payload)?.included);
  const pool = included.find((item) => asRecord(item)?.type === "pool");
  return pool ? parsePool(pool) : null;
}

function parsePoolList(payload: unknown): PoolHit[] {
  return asArray(asRecord(payload)?.data)
    .map((pool) => parsePool(pool))
    .filter((pool): pool is PoolHit => Boolean(pool));
}

function parsePool(value: unknown): PoolHit | null {
  const record = asRecord(value);
  const attributes = asRecord(record?.attributes);
  const address = str(attributes?.address);
  if (!address) return null;
  const relationships = asRecord(record?.relationships);
  const dexId = str(asRecord(asRecord(relationships?.dex)?.data)?.id);
  const change = num(asRecord(attributes?.price_change_percentage)?.h24);
  return {
    address,
    name: str(attributes?.name) ?? "Pool",
    dex: dexLabel(dexId),
    reserveUsd: num(attributes?.reserve_in_usd),
    createdAt: str(attributes?.pool_created_at),
    priceChange24h: change === null ? null : change / 100,
  };
}

function parseInfo(payload: unknown): {
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  description: string | null;
  holderCount: number | null;
  top10Pct: number | null;
  isNsfw: boolean;
} | null {
  const attributes = asRecord(asRecord(asRecord(payload)?.data)?.attributes);
  if (!attributes) return null;
  const holders = asRecord(attributes.holders);
  const distribution = asRecord(holders?.distribution_percentage);
  return {
    name: str(attributes.name),
    symbol: str(attributes.symbol),
    imageUrl: str(attributes.image_url),
    description: str(attributes.description),
    holderCount: num(holders?.count),
    top10Pct: num(distribution?.top_10),
    isNsfw: attributes.is_nsfw === true,
  };
}

function parseOhlcv(payload: unknown): Candle[] {
  const list = asArray(asRecord(asRecord(asRecord(payload)?.data)?.attributes)?.ohlcv_list);
  const candles: Candle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const t = unix(num(row[0]));
    const o = num(row[1]);
    const h = num(row[2]);
    const l = num(row[3]);
    const c = num(row[4]);
    const v = num(row[5]) ?? 0;
    if (t === null || o === null || h === null || l === null || c === null) continue;
    if (h <= 0 || l <= 0) continue;
    candles.push({ t, o, h, l, c, v });
  }
  return sortCandles(candles);
}

function parseLiquidity(payload: unknown): LiquidityEvent[] {
  return asArray(asRecord(payload)?.data)
    .map((item) => {
      const attributes = asRecord(asRecord(item)?.attributes);
      const kind = str(attributes?.kind);
      const t = iso(str(attributes?.block_timestamp));
      const volumeUsd = num(attributes?.volume_in_usd);
      if ((kind !== "add" && kind !== "remove") || t === null || volumeUsd === null) return null;
      return {
        t,
        kind,
        volumeUsd,
        wallet: str(attributes?.tx_from_address) ?? "",
      } satisfies LiquidityEvent;
    })
    .filter((event): event is LiquidityEvent => Boolean(event))
    .sort((a, b) => a.t - b.t);
}

function parseHolders(payload: unknown): Holder[] {
  const list = asArray(asRecord(asRecord(asRecord(payload)?.data)?.attributes)?.holders);
  return list
    .map((item) => {
      const record = asRecord(item);
      const address = str(record?.address);
      const percentage = num(record?.percentage);
      if (!address || percentage === null) return null;
      return {
        rank: num(record?.rank) ?? 0,
        address,
        label: str(record?.label),
        percentage,
        valueUsd: num(record?.value),
      } satisfies Holder;
    })
    .filter((holder): holder is Holder => Boolean(holder))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8);
}

function parseHolderHistory(payload: unknown): HolderPoint[] {
  const list = asArray(asRecord(asRecord(asRecord(payload)?.data)?.attributes)?.token_holders_list);
  const points: HolderPoint[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const t = typeof row[0] === "string" ? iso(row[0]) : unix(num(row[0]));
    const count = num(row[1]);
    if (t === null || count === null) continue;
    points.push({ t, count });
  }
  return points.sort((a, b) => a.t - b.t);
}

function parseTrades(payload: unknown, tokenAddress: string): Trade[] {
  return asArray(asRecord(payload)?.data)
    .map((item) => {
      const attributes = asRecord(asRecord(item)?.attributes);
      if (!attributes || attributes.is_anomalous === true) return null;
      const kind = str(attributes.kind);
      const t = iso(str(attributes.block_timestamp));
      const volumeUsd = num(attributes.volume_in_usd);
      if ((kind !== "buy" && kind !== "sell") || t === null || volumeUsd === null) return null;
      const toAddress = str(attributes.to_token_address);
      const priceUsd =
        toAddress === tokenAddress ? num(attributes.price_to_in_usd) : num(attributes.price_from_in_usd);
      return {
        t,
        kind,
        volumeUsd,
        priceUsd: priceUsd ?? 0,
        wallet: str(attributes.tx_from_address) ?? "",
      } satisfies Trade;
    })
    .filter((trade): trade is Trade => Boolean(trade));
}

function parseTrending(payload: unknown): TrendingToken[] {
  const included = asArray(asRecord(payload)?.included);
  const tokens = new Map<string, { name: string; symbol: string; imageUrl: string | null }>();
  const dexes = new Map<string, string>();
  for (const item of included) {
    const record = asRecord(item);
    const id = str(record?.id);
    const attributes = asRecord(record?.attributes);
    if (!id || !attributes) continue;
    if (record?.type === "token") {
      const address = str(attributes.address);
      if (!address) continue;
      tokens.set(id, {
        name: str(attributes.name) ?? "Token",
        symbol: str(attributes.symbol) ?? "TOKEN",
        imageUrl: str(attributes.image_url),
      });
      tokens.set(address, tokens.get(id)!);
    }
    if (record?.type === "dex") {
      dexes.set(id, str(attributes.name) ?? dexLabel(id) ?? id);
    }
  }

  const seen = new Set<string>();
  const trending: TrendingToken[] = [];
  for (const item of asArray(asRecord(payload)?.data)) {
    const record = asRecord(item);
    const attributes = asRecord(record?.attributes);
    const relationships = asRecord(record?.relationships);
    const baseId = str(asRecord(asRecord(relationships?.base_token)?.data)?.id);
    const baseAddress = baseId?.includes("_") ? baseId.slice(baseId.indexOf("_") + 1) : baseId;
    if (!baseAddress || QUOTE_ASSETS.has(baseAddress) || seen.has(baseAddress)) continue;
    seen.add(baseAddress);
    const meta = (baseId ? tokens.get(baseId) : undefined) ?? tokens.get(baseAddress);
    const dexId = str(asRecord(asRecord(relationships?.dex)?.data)?.id);
    const change = num(asRecord(attributes?.price_change_percentage)?.h24);
    trending.push({
      address: baseAddress,
      name: meta?.name ?? str(attributes?.name)?.split(" / ")[0] ?? "Token",
      symbol: meta?.symbol ?? "TOKEN",
      poolName: str(attributes?.name) ?? "Pool",
      dex: (dexId && dexes.get(dexId)) || dexLabel(dexId),
      priceUsd: num(attributes?.base_token_price_usd),
      change24h: change === null ? null : change / 100,
      reserveUsd: num(attributes?.reserve_in_usd),
      volume24hUsd: num(asRecord(attributes?.volume_usd)?.h24),
      imageUrl: meta?.imageUrl ?? null,
      source: "live",
      blurb: null,
    });
  }
  return trending;
}

function dexLabel(id: string | null): string | null {
  if (!id) return null;
  if (DEX_NAMES[id]) return DEX_NAMES[id];
  return id
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function unix(value: number | null): number | null {
  if (value === null) return null;
  return value > 10_000_000_000 ? Math.floor(value / 1000) : Math.floor(value);
}

function iso(value: string | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : null;
}
