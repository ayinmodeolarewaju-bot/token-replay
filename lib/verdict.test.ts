import assert from "node:assert/strict";
import test from "node:test";
import { findLiveFixture } from "./live-fixtures";
import type { ReplayModel } from "./types";
import { buildVerdicts } from "./verdict";

function model(partial: Partial<ReplayModel> & Pick<ReplayModel, "token">): ReplayModel {
  return {
    source: "live",
    network: "solana",
    fetchedAt: "2026-12-06T00:00:00.000Z",
    sampleNote: null,
    warnings: [],
    pool: null,
    candles: [],
    candleTimeframe: "day",
    liquidityEvents: [],
    holders: [],
    holderHistory: [],
    trades: [],
    moments: [],
    coverage: {
      price: false,
      liquidityEvents: false,
      holders: false,
      holderHistory: false,
      trades: false,
    },
    ...partial,
  };
}

test("missing fields are named instead of invented", () => {
  const lines = buildVerdicts(
    model({
      token: {
        address: "x",
        name: "X",
        symbol: "X",
        decimals: 6,
        imageUrl: null,
        priceUsd: null,
        marketCapUsd: null,
        fdvUsd: null,
        volume24hUsd: null,
        totalReserveUsd: null,
        holderCount: null,
        top10Pct: null,
        description: null,
      },
    }),
  );
  assert.match(lines.find((line) => line.id === "concentration")!.text, /isn't in this print/);
  assert.match(lines.find((line) => line.id === "liquidity")!.text, /isn't in this print/);
  assert.match(lines.find((line) => line.id === "holders")!.text, /isn't in this print/);
  assert.match(lines.find((line) => line.id === "drawdown")!.text, /isn't in this print/);
});

test("concentration thresholds and a real pull ratio", () => {
  const spread = buildVerdicts(
    model({
      token: baseToken({ top10Pct: 20.6 }),
    }),
  ).find((line) => line.id === "concentration")!;
  assert.equal(spread.text, "Top 10 hold 20.6%. Supply is relatively spread out.");
  assert.equal(spread.tone, "calm");

  const elevated = buildVerdicts(model({ token: baseToken({ top10Pct: 39.4 }) })).find(
    (line) => line.id === "concentration",
  )!;
  assert.equal(elevated.text, "Top 10 hold 39.4%. That is elevated concentration.");
  assert.equal(elevated.tone, "warn");

  const pulled = buildVerdicts(
    model({
      token: baseToken({ top10Pct: 10 }),
      liquidityEvents: [
        { t: 1, kind: "add", volumeUsd: 100, wallet: "a" },
        { t: 2, kind: "remove", volumeUsd: 400, wallet: "b" },
      ],
    }),
  ).find((line) => line.id === "liquidity")!;
  assert.match(pulled.text, /More was pulled than added/);
  assert.match(pulled.text, /\$400/);
  assert.equal(pulled.tone, "hot");
});

test("empty liquidity events quote the reserve and do not invent a pull", () => {
  const line = buildVerdicts(
    model({
      token: baseToken({ totalReserveUsd: 824_420 }),
      pool: {
        address: "pool",
        name: "STONK / SOL",
        dex: "Orca",
        reserveUsd: 824_420,
        createdAt: null,
        priceChange24h: 0.187,
      },
    }),
  ).find((item) => item.id === "liquidity")!;
  assert.match(line.text, /No add or remove events/);
  assert.match(line.text, /\$824K/);
  assert.doesNotMatch(line.text, /pulled/);
});

test("CLAUDIA live print matches the published rules", async () => {
  const claudia = await findLiveFixture("CLAUDIA");
  assert.ok(claudia);
  const lines = buildVerdicts(claudia);
  const concentration = lines.find((line) => line.id === "concentration")!;
  assert.equal(concentration.text, "Top 10 hold 20.6%. Supply is relatively spread out.");
  const holders = lines.find((line) => line.id === "holders")!;
  assert.match(holders.text, /18,508/);
  assert.match(holders.text, /15,346/);
  const drawdown = lines.find((line) => line.id === "drawdown")!;
  assert.match(drawdown.text, /\$0\.02393/);
});

function baseToken(overrides: Partial<ReplayModel["token"]>): ReplayModel["token"] {
  return {
    address: "mint",
    name: "Token",
    symbol: "TOK",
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
    ...overrides,
  };
}
