import "server-only";
import { ReplayError } from "./errors";

const BASE = "https://pro-api.coingecko.com/api/v3";
const TTL_MS = 5 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 1000;
const MAX_CACHE = 200;

type CacheEntry = { exp: number; data: unknown };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export function liveKeyConfigured(): boolean {
  const key = process.env.COINGECKO_PRO_API_KEY;
  if (!key) return false;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed !== "your_key_here";
}

function readKey(): string {
  const key = process.env.COINGECKO_PRO_API_KEY?.trim();
  if (!key || key === "your_key_here") {
    throw new ReplayError("CoinGecko API key is not configured.", 500);
  }
  return key;
}

function remember(cacheKey: string, data: unknown, ttl: number) {
  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(cacheKey, { exp: Date.now() + ttl, data });
}

type CgStatus = { error_code?: number; error_message?: string };

async function readError(response: Response): Promise<CgStatus | null> {
  try {
    const body = (await response.json()) as { status?: CgStatus };
    return body.status ?? null;
  } catch {
    return null;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function cg(
  path: string,
  query: Record<string, string | number | undefined> = {},
  options: { optional?: boolean } = {},
): Promise<unknown | null> {
  const key = readKey();
  const url = new URL(`${BASE}${path}`);
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") url.searchParams.set(name, String(value));
  }
  const cacheKey = `${url.pathname}${url.search}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.exp > Date.now()) return hit.data;

  const pending = inflight.get(cacheKey);
  if (pending) return pending;

  const run = request(url, key, options.optional)
    .then((data) => {
      remember(cacheKey, data, data === null ? NEGATIVE_TTL_MS : TTL_MS);
      return data;
    })
    .finally(() => {
      inflight.delete(cacheKey);
    });

  inflight.set(cacheKey, run);
  return run;
}

async function request(url: URL, key: string, optional: boolean | undefined): Promise<unknown | null> {
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          accept: "application/json",
          "x-cg-pro-api-key": key,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      if (optional) return null;
      throw new ReplayError("CoinGecko could not be reached. Try the replay again.", 502);
    }

    if (response.status === 429 && attempt < 2) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 8) : 1.25 * (attempt + 1);
      await sleep(wait * 1000);
      lastStatus = 429;
      continue;
    }

    if (response.status === 429) {
      if (optional) return null;
      throw new ReplayError("CoinGecko rate limit hit. Wait a moment, then replay this mint.", 429);
    }

    if (response.status === 401) {
      throw new ReplayError("CoinGecko rejected the API key.", 401);
    }

    if (response.status === 404 || response.status === 400 || response.status === 403) {
      const status = await readError(response);
      if (optional || response.status === 404 || status?.error_code === 10005) return null;
      const message = status?.error_message || `CoinGecko rejected the request (${response.status}).`;
      throw new ReplayError(message, response.status);
    }

    if (!response.ok) {
      if (optional) return null;
      throw new ReplayError(`CoinGecko returned ${response.status}.`, response.status);
    }

    return response.json() as Promise<unknown>;
  }

  if (optional) return null;
  throw new ReplayError(
    lastStatus === 429
      ? "CoinGecko rate limit hit. Wait a moment, then replay this mint."
      : "CoinGecko did not return a response.",
    lastStatus || 502,
  );
}
