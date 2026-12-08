import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function fakeWallet(rand, labelSalt) {
  let out = "SMPL";
  for (let i = 0; i < 40; i += 1) out += B58[Math.floor(rand() * B58.length)];
  return `${out}${labelSalt}`.slice(0, 44);
}

function series({ count, start, step, shape, seed, volumeBase }) {
  const rand = mulberry32(seed);
  const candles = [];
  let close = shape(0);
  let prev = close;
  for (let i = 0; i < count; i += 1) {
    const u = count === 1 ? 0 : i / (count - 1);
    const target = shape(u);
    close = close * 0.62 + target * 0.38;
    close *= 1 + (rand() - 0.5) * 0.045;
    close = Math.max(target * 0.35, close);
    const open = prev;
    const high = Math.max(open, close) * (1 + rand() * 0.035);
    const low = Math.min(open, close) * (1 - rand() * 0.04);
    const heat = 0.45 + Math.abs(close - open) / Math.max(open, 1e-9);
    const volume = volumeBase * (0.35 + rand()) * (0.7 + heat) * (0.55 + u);
    candles.push({
      t: start + i * step,
      o: roundPrice(open),
      h: roundPrice(high),
      l: roundPrice(Math.max(low, Math.min(open, close) * 0.9)),
      c: roundPrice(close),
      v: Math.round(volume),
    });
    prev = close;
  }
  let peak = candles[0].h;
  let peakIndex = 0;
  candles.forEach((candle, index) => {
    if (candle.h > peak) {
      peak = candle.h;
      peakIndex = index;
    }
  });
  return { candles, peakIndex };
}

function roundPrice(value) {
  if (value >= 1) return Number(value.toFixed(4));
  if (value >= 0.01) return Number(value.toFixed(6));
  return Number(value.toFixed(8));
}

function holderCurve(candles, from, to, seed, dip = 0) {
  const rand = mulberry32(seed);
  const points = [];
  const step = Math.max(1, Math.floor(candles.length / 28));
  for (let i = 0; i < candles.length; i += step) {
    const u = i / (candles.length - 1);
    const wave = 1 - dip * Math.exp(-((u - 0.62) ** 2) / 0.02);
    const count = Math.round(lerp(from, to, Math.pow(u, 0.72)) * wave * (1 + (rand() - 0.5) * 0.03));
    points.push({ t: candles[i].t, count: Math.max(1, count) });
  }
  const last = candles[candles.length - 1];
  if (points[points.length - 1].t !== last.t) {
    points.push({ t: last.t, count: Math.round(to * (1 - dip * 0.15)) });
  }
  return points;
}

function holders(rows) {
  return rows.map((row, index) => ({
    rank: index + 1,
    address: row.address,
    label: row.label,
    percentage: row.percentage,
    valueUsd: row.valueUsd,
  }));
}

function wifShape(u) {
  if (u < 0.08) return lerp(0.09, 0.42, u / 0.08);
  if (u < 0.15) return lerp(0.42, 4.85, Math.pow((u - 0.08) / 0.07, 1.05));
  const x = (u - 0.15) / 0.85;
  const base = lerp(4.2, 0.12, Math.pow(x, 0.62));
  const bounce =
    0.42 * Math.exp(-((x - 0.28) ** 2) / 0.004) + 0.22 * Math.exp(-((x - 0.55) ** 2) / 0.006);
  return base * (1 + bounce);
}

function popcatShape(u) {
  if (u < 0.18) return lerp(0.004, 0.03, u / 0.18);
  if (u < 0.34) return lerp(0.03, 1.72, Math.pow((u - 0.18) / 0.16, 0.85));
  const x = (u - 0.34) / 0.66;
  return lerp(1.35, 0.024, Math.pow(x, 0.55)) * (1 + 0.35 * Math.exp(-((x - 0.22) ** 2) / 0.008));
}

function pnutShape(u) {
  if (u < 0.12) return lerp(0.0015, 0.02, u / 0.12);
  if (u < 0.32) return lerp(0.02, 1.45, Math.pow((u - 0.12) / 0.2, 0.75));
  if (u < 0.48) return lerp(1.2, 0.09, (u - 0.32) / 0.16);
  return lerp(0.09, 0.028, (u - 0.48) / 0.52);
}

const DAY = 86400;
const WEEK = DAY * 7;

const wifRand = mulberry32(11);
const popRand = mulberry32(22);
const pnutRand = mulberry32(33);

const wifStart = Date.UTC(2024, 0, 8) / 1000;
const wif = series({
  count: 148,
  start: wifStart,
  step: WEEK,
  shape: wifShape,
  seed: 101,
  volumeBase: 28_000_000,
});

const popStart = Date.UTC(2023, 11, 18) / 1000;
const pop = series({
  count: 140,
  start: popStart,
  step: WEEK,
  shape: popcatShape,
  seed: 202,
  volumeBase: 9_000_000,
});

const pnutStart = Date.UTC(2024, 9, 31) / 1000;
const pnut = series({
  count: 80,
  start: pnutStart,
  step: DAY,
  shape: pnutShape,
  seed: 303,
  volumeBase: 6_500_000,
});

function at(candles, index, offset = 0) {
  const i = Math.max(0, Math.min(candles.length - 1, index + offset));
  return candles[i].t;
}

const fixtures = [
  {
    sampleNote:
      "Illustrative sample reconstruction so the reel can play without an API key. Not a CoinGecko market print.",
    blurb: "A long weekly arc. The run, the high, then the fade.",
    token: {
      address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
      name: "dogwifhat",
      symbol: "WIF",
      decimals: 6,
      imageUrl: null,
      priceUsd: wif.candles.at(-1).c,
      marketCapUsd: Math.round(wif.candles.at(-1).c * 998_926_392),
      fdvUsd: Math.round(wif.candles.at(-1).c * 998_926_392),
      volume24hUsd: 4_800_000,
      totalReserveUsd: 6_200_000,
      holderCount: 186000,
      top10Pct: 18.4,
      description: "Sample tape of a widely traded Solana meme, shaped as a multi-year arc.",
    },
    pool: {
      address: fakeWallet(wifRand, "W"),
      name: "WIF / SOL",
      dex: "Raydium",
      reserveUsd: 6_200_000,
      createdAt: new Date(wif.candles[0].t * 1000).toISOString(),
      priceChange24h: -0.024,
    },
    candles: wif.candles,
    candleTimeframe: "week",
    liquidityEvents: [
      { t: at(wif.candles, 2), kind: "add", volumeUsd: 420_000, wallet: fakeWallet(wifRand, "a") },
      { t: at(wif.candles, 14), kind: "add", volumeUsd: 1_800_000, wallet: fakeWallet(wifRand, "b") },
      { t: at(wif.candles, wif.peakIndex, 3), kind: "remove", volumeUsd: 2_450_000, wallet: fakeWallet(wifRand, "c") },
      { t: at(wif.candles, 90), kind: "add", volumeUsd: 640_000, wallet: fakeWallet(wifRand, "d") },
    ],
    holders: holders([
      { label: "Early LP", address: fakeWallet(wifRand, "1"), percentage: 4.8, valueUsd: 5_200_000 },
      { label: "Market maker", address: fakeWallet(wifRand, "2"), percentage: 3.1, valueUsd: 3_400_000 },
      { label: null, address: fakeWallet(wifRand, "3"), percentage: 2.4, valueUsd: 2_600_000 },
      { label: null, address: fakeWallet(wifRand, "4"), percentage: 1.9, valueUsd: 2_100_000 },
      { label: "CEX wallet", address: fakeWallet(wifRand, "5"), percentage: 1.6, valueUsd: 1_700_000 },
      { label: null, address: fakeWallet(wifRand, "6"), percentage: 1.2, valueUsd: 1_300_000 },
    ]),
    holderHistory: holderCurve(wif.candles, 42000, 186000, 404, 0.08),
    trades: [
      { t: at(wif.candles, wif.peakIndex), kind: "buy", volumeUsd: 1_250_000, priceUsd: wif.candles[wif.peakIndex].h, wallet: fakeWallet(wifRand, "t") },
      { t: at(wif.candles, wif.peakIndex, 4), kind: "sell", volumeUsd: 980_000, priceUsd: wif.candles[Math.min(wif.candles.length - 1, wif.peakIndex + 4)].c, wallet: fakeWallet(wifRand, "u") },
    ],
  },
  {
    sampleNote:
      "Illustrative sample reconstruction of a launch chapter. Not a CoinGecko market print.",
    blurb: "Long-tail launch. A fast rip, then the air comes out.",
    token: {
      address: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump",
      name: "Peanut the Squirrel",
      symbol: "PNUT",
      decimals: 6,
      imageUrl: null,
      priceUsd: pnut.candles.at(-1).c,
      marketCapUsd: Math.round(pnut.candles.at(-1).c * 999_000_000),
      fdvUsd: Math.round(pnut.candles.at(-1).c * 999_000_000),
      volume24hUsd: 1_100_000,
      totalReserveUsd: 890_000,
      holderCount: 64000,
      top10Pct: 41.2,
      description: "Sample tape of the launch chapter for a long-tail Solana meme.",
    },
    pool: {
      address: fakeWallet(pnutRand, "P"),
      name: "PNUT / SOL",
      dex: "PumpSwap",
      reserveUsd: 890_000,
      createdAt: new Date(pnut.candles[0].t * 1000).toISOString(),
      priceChange24h: -0.061,
    },
    candles: pnut.candles,
    candleTimeframe: "day",
    liquidityEvents: [
      { t: at(pnut.candles, 1), kind: "add", volumeUsd: 85_000, wallet: fakeWallet(pnutRand, "a") },
      { t: at(pnut.candles, 6), kind: "add", volumeUsd: 240_000, wallet: fakeWallet(pnutRand, "b") },
      { t: at(pnut.candles, 18), kind: "add", volumeUsd: 510_000, wallet: fakeWallet(pnutRand, "c") },
      { t: at(pnut.candles, pnut.peakIndex, 2), kind: "remove", volumeUsd: 760_000, wallet: fakeWallet(pnutRand, "d") },
      { t: at(pnut.candles, pnut.peakIndex, 8), kind: "remove", volumeUsd: 310_000, wallet: fakeWallet(pnutRand, "e") },
    ],
    holders: holders([
      { label: "Deployer", address: fakeWallet(pnutRand, "1"), percentage: 12.4, valueUsd: 420_000 },
      { label: "Early LP", address: fakeWallet(pnutRand, "2"), percentage: 8.1, valueUsd: 270_000 },
      { label: null, address: fakeWallet(pnutRand, "3"), percentage: 5.6, valueUsd: 190_000 },
      { label: null, address: fakeWallet(pnutRand, "4"), percentage: 4.2, valueUsd: 140_000 },
      { label: "Market maker", address: fakeWallet(pnutRand, "5"), percentage: 3.4, valueUsd: 110_000 },
      { label: null, address: fakeWallet(pnutRand, "6"), percentage: 2.8, valueUsd: 90_000 },
    ]),
    holderHistory: holderCurve(pnut.candles, 1800, 82000, 505, 0.22),
    trades: [
      { t: at(pnut.candles, pnut.peakIndex, -1), kind: "buy", volumeUsd: 640_000, priceUsd: pnut.candles[Math.max(0, pnut.peakIndex - 1)].c, wallet: fakeWallet(pnutRand, "t") },
      { t: at(pnut.candles, pnut.peakIndex, 2), kind: "sell", volumeUsd: 880_000, priceUsd: pnut.candles[Math.min(pnut.candles.length - 1, pnut.peakIndex + 2)].c, wallet: fakeWallet(pnutRand, "u") },
    ],
  },
  {
    sampleNote:
      "Illustrative sample reconstruction so the reel can play without an API key. Not a CoinGecko market print.",
    blurb: "Quiet, then a vertical week, then a long giveback.",
    token: {
      address: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
      name: "POPCAT",
      symbol: "POPCAT",
      decimals: 9,
      imageUrl: null,
      priceUsd: pop.candles.at(-1).c,
      marketCapUsd: Math.round(pop.candles.at(-1).c * 980_000_000),
      fdvUsd: Math.round(pop.candles.at(-1).c * 980_000_000),
      volume24hUsd: 2_200_000,
      totalReserveUsd: 1_450_000,
      holderCount: 121000,
      top10Pct: 26.7,
      description: "Sample tape of a Solana meme that repriced hard and then bled out.",
    },
    pool: {
      address: fakeWallet(popRand, "C"),
      name: "POPCAT / SOL",
      dex: "Orca",
      reserveUsd: 1_450_000,
      createdAt: new Date(pop.candles[0].t * 1000).toISOString(),
      priceChange24h: 0.018,
    },
    candles: pop.candles,
    candleTimeframe: "week",
    liquidityEvents: [
      { t: at(pop.candles, 8), kind: "add", volumeUsd: 190_000, wallet: fakeWallet(popRand, "a") },
      { t: at(pop.candles, pop.peakIndex, -2), kind: "add", volumeUsd: 1_100_000, wallet: fakeWallet(popRand, "b") },
      { t: at(pop.candles, pop.peakIndex, 3), kind: "remove", volumeUsd: 1_640_000, wallet: fakeWallet(popRand, "c") },
    ],
    holders: holders([
      { label: "CEX wallet", address: fakeWallet(popRand, "1"), percentage: 7.2, valueUsd: 1_600_000 },
      { label: null, address: fakeWallet(popRand, "2"), percentage: 4.4, valueUsd: 980_000 },
      { label: "Market maker", address: fakeWallet(popRand, "3"), percentage: 3.6, valueUsd: 800_000 },
      { label: null, address: fakeWallet(popRand, "4"), percentage: 2.9, valueUsd: 640_000 },
      { label: null, address: fakeWallet(popRand, "5"), percentage: 2.2, valueUsd: 490_000 },
      { label: "Early LP", address: fakeWallet(popRand, "6"), percentage: 1.8, valueUsd: 400_000 },
    ]),
    holderHistory: holderCurve(pop.candles, 9000, 121000, 606, 0.12),
    trades: [
      { t: at(pop.candles, pop.peakIndex), kind: "buy", volumeUsd: 720_000, priceUsd: pop.candles[pop.peakIndex].h, wallet: fakeWallet(popRand, "t") },
      { t: at(pop.candles, pop.peakIndex, 5), kind: "sell", volumeUsd: 1_050_000, priceUsd: pop.candles[Math.min(pop.candles.length - 1, pop.peakIndex + 5)].c, wallet: fakeWallet(popRand, "u") },
    ],
  },
];

await mkdir(path.join(root, "fixtures"), { recursive: true });
const names = ["wif.json", "pnut.json", "popcat.json"];
for (let i = 0; i < fixtures.length; i += 1) {
  const fixture = fixtures[i];
  const times = fixture.candles.map((candle) => candle.t);
  if (times.some((t, index) => index > 0 && t <= times[index - 1])) {
    throw new Error(`${names[i]} candles are not strictly increasing`);
  }
  if (fixture.candles.some((candle) => candle.l <= 0 || candle.h < candle.l)) {
    throw new Error(`${names[i]} has an invalid candle`);
  }
  await writeFile(path.join(root, "fixtures", names[i]), `${JSON.stringify(fixture, null, 2)}\n`);
  console.log(`${names[i]} ${fixture.candles.length} candles ${fixture.token.symbol}`);
}
