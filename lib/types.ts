export type DataSource = "sample" | "live";

export type CandleTimeframe = "hour" | "day" | "week";

export type Candle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type LiquidityEvent = {
  t: number;
  kind: "add" | "remove";
  volumeUsd: number;
  wallet: string;
};

export type Holder = {
  rank: number;
  address: string;
  label: string | null;
  percentage: number;
  valueUsd: number | null;
};

export type HolderPoint = {
  t: number;
  count: number;
};

export type Trade = {
  t: number;
  kind: "buy" | "sell";
  volumeUsd: number;
  priceUsd: number;
  wallet: string;
};

export type MomentKind =
  | "launch"
  | "ath"
  | "dump"
  | "rally"
  | "liquidity_add"
  | "liquidity_pull"
  | "whale";

export type Moment = {
  t: number;
  kind: MomentKind;
  title: string;
  caption: string;
  detail: string;
};

export type ReplayToken = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  totalReserveUsd: number | null;
  holderCount: number | null;
  top10Pct: number | null;
  description: string | null;
};

export type ReplayPool = {
  address: string;
  name: string;
  dex: string | null;
  reserveUsd: number | null;
  createdAt: string | null;
  priceChange24h: number | null;
};

export type ReplayCoverage = {
  price: boolean;
  liquidityEvents: boolean;
  holders: boolean;
  holderHistory: boolean;
  trades: boolean;
};

export type ReplayModel = {
  source: DataSource;
  network: "solana";
  fetchedAt: string;
  sampleNote: string | null;
  warnings: string[];
  token: ReplayToken;
  pool: ReplayPool | null;
  candles: Candle[];
  candleTimeframe: CandleTimeframe;
  liquidityEvents: LiquidityEvent[];
  holders: Holder[];
  holderHistory: HolderPoint[];
  trades: Trade[];
  moments: Moment[];
  coverage: ReplayCoverage;
};

export type SampleFixture = {
  sampleNote: string;
  blurb: string;
  token: ReplayToken;
  pool: ReplayPool;
  candles: Candle[];
  candleTimeframe: CandleTimeframe;
  liquidityEvents: LiquidityEvent[];
  holders: Holder[];
  holderHistory: HolderPoint[];
  trades: Trade[];
};

export type TrendingToken = {
  address: string;
  name: string;
  symbol: string;
  poolName: string;
  dex: string | null;
  priceUsd: number | null;
  change24h: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  imageUrl: string | null;
  source: DataSource;
  blurb: string | null;
};

export type TrendingResponse = {
  source: DataSource;
  notice: string | null;
  tokens: TrendingToken[];
  samples: TrendingToken[];
  live: TrendingToken[];
};

export type Aspect = "9:16" | "1:1";
