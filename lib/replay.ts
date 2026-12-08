import "server-only";
import { unstable_rethrow } from "next/navigation";
import { liveKeyConfigured } from "./coingecko";
import { ReplayError } from "./errors";
import { isMint, normalizeMint } from "./format";
import { findLiveFixture, liveFixtureCards, loadLiveFixtures } from "./live-fixtures";
import { loadLiveReplay, loadTrending } from "./live";
import { findFixture, modelFromFixture, sampleCatalog, sampleTrending } from "./sample";
import type { ReplayModel, TrendingResponse } from "./types";

export async function loadReplay(
  rawAddress: string,
  options: { sample: boolean; live: boolean },
): Promise<ReplayModel> {
  const query = normalizeMint(decodeURIComponent(rawAddress));
  const savedLive = await findLiveFixture(query);
  if (options.live) {
    if (!savedLive) {
      throw new ReplayError(
        "No saved live tape matches that mint or symbol. Add a ReplayModel JSON file under fixtures/live.",
        404,
        sampleCatalog(),
      );
    }
    return savedLive;
  }

  if (!isMint(query)) {
    if (savedLive) return savedLive;
    throw new ReplayError("That doesn't look like a Solana mint address.", 400, sampleCatalog());
  }

  const fixture = findFixture(query);
  if (options.sample) {
    if (!fixture) throw new ReplayError("There isn't a sample tape for that mint.", 404, sampleCatalog());
    return modelFromFixture(fixture);
  }

  if (!liveKeyConfigured()) {
    if (savedLive) return savedLive;
    if (fixture) return modelFromFixture(fixture);
    throw new ReplayError(
      "No CoinGecko API key is set, and this mint isn't a bundled sample or a saved live print in fixtures/live.",
      404,
      sampleCatalog(),
    );
  }

  return loadLiveReplay(query);
}

export async function loadTrendingResponse(): Promise<TrendingResponse> {
  const samples = sampleTrending();
  const live = liveFixtureCards(await loadLiveFixtures());
  if (!liveKeyConfigured()) {
    return {
      source: "sample",
      notice: "Sample mode. Saved prints in fixtures/live play as live tapes. Set COINGECKO_PRO_API_KEY for any other mint.",
      tokens: samples,
      samples,
      live,
    };
  }

  try {
    const tokens = await loadTrending();
    return {
      source: "live",
      notice: tokens.length ? null : "CoinGecko returned no Solana trending pools just now.",
      tokens,
      samples,
      live,
    };
  } catch (error) {
    unstable_rethrow(error);
    const message = error instanceof ReplayError ? error.message : "Trending pools couldn't be loaded.";
    return { source: "live", notice: message, tokens: [], samples, live };
  }
}

export function publicError(error: unknown): { message: string; status: number; samples: ReturnType<typeof sampleCatalog> } {
  unstable_rethrow(error);
  if (error instanceof ReplayError) {
    return { message: error.message, status: error.status, samples: error.samples ?? sampleCatalog() };
  }
  return { message: "The replay couldn't be built.", status: 500, samples: sampleCatalog() };
}
