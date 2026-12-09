"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FilmCanvas, type FilmHandle } from "@/components/FilmCanvas";
import { WalletPanel } from "@/components/WalletPanel";
import { isMint, normalizeMint } from "@/lib/format";
import { featuredModel, sampleTrending } from "@/lib/sample";
import { buildTimeline } from "@/lib/timeline";
import type { TrendingResponse, TrendingToken } from "@/lib/types";

const featured = featuredModel();

export function HomeScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [trending, setTrending] = useState<TrendingResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/trending", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Trending tapes didn't load.");
        return (await response.json()) as TrendingResponse;
      })
      .then((payload) => setTrending(payload))
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setTrending({
          source: "sample",
          notice: "Showing the bundled sample tapes.",
          tokens: sampleTrending(),
          samples: sampleTrending(),
          live: [],
        });
      });
    return () => controller.abort();
  }, []);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mint = normalizeMint(query);
    if (!isMint(mint)) {
      setError("Paste a Solana mint address. It should be 32 to 44 base58 characters.");
      return;
    }
    setError(null);
    router.push(`/replay/${mint}`);
  }

  const tapes = trending?.tokens.length ? trending.tokens : sampleTrending();
  const showSamples = trending?.source === "live";

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-14">
      <section className="order-2 lg:order-1">
        <p className="font-mono text-[0.72rem] tracking-[0.22em] text-signal uppercase">
          CoinGecko × Superteam · Long Tail
        </p>
        <h1 className="font-display mt-4 max-w-xl text-5xl leading-[0.92] text-balance sm:text-7xl">
          The life of a token, as a short film.
        </h1>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-mute">
          Paste a Solana mint, or pick a tape. Token Replay cuts price, liquidity, and holders into a
          vertical clip you can post.
        </p>
        <form onSubmit={submit} className="mt-8 flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="mint">
            Solana mint address
          </label>
          <input
            id="mint"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Solana mint address"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="min-w-0 flex-1 rounded-full border border-line bg-paper-2 px-5 py-3 font-mono text-sm text-ink outline-none placeholder:text-mute/70"
          />
          <button
            type="submit"
            className="rounded-full bg-signal px-5 py-3 text-sm font-medium text-[#14110e]"
          >
            Play the reel
          </button>
        </form>
        {error ? <p className="mt-3 text-sm text-heat">{error}</p> : null}
        <WalletPanel />
        {trending?.notice ? <p className="mt-4 text-sm text-mute">{trending.notice}</p> : null}

        <div className="mt-8">
          <h2 className="font-mono text-[0.72rem] tracking-[0.18em] text-mute uppercase">
            {trending?.source === "live" ? "Trending on Solana" : "Sample tapes"}
          </h2>
          <ul className="mt-3 grid gap-2">
            {tapes.map((token) => (
              <li key={token.address}>
                <TapeLink token={token} />
              </li>
            ))}
          </ul>
        </div>

        {trending?.live.length ? (
          <div className="mt-8">
            <h2 className="font-mono text-[0.72rem] tracking-[0.18em] text-mute uppercase">Saved live tapes</h2>
            <ul className="mt-3 grid gap-2">
              {trending.live.map((token) => (
                <li key={`live-${token.address}`}>
                  <TapeLink token={token} forceLive />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {showSamples ? (
          <div className="mt-6">
            <h2 className="font-mono text-[0.72rem] tracking-[0.18em] text-mute uppercase">Sample tapes</h2>
            <ul className="mt-3 grid gap-2">
              {trending.samples.map((token) => (
                <li key={`sample-${token.address}`}>
                  <TapeLink token={token} forceSample />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      <aside className="order-1 lg:order-2">
        <FeaturedReel />
      </aside>
    </div>
  );
}

function TapeLink({
  token,
  forceSample = false,
  forceLive = false,
}: {
  token: TrendingToken;
  forceSample?: boolean;
  forceLive?: boolean;
}) {
  const href = forceLive
    ? `/replay/${token.address}?live=1`
    : forceSample || token.source === "sample"
      ? `/replay/${token.address}?sample=1`
      : `/replay/${token.address}`;
  const change = token.change24h;
  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-2xl border border-line bg-paper-2/80 px-4 py-3 transition-colors hover:border-signal/50"
    >
      <Monogram symbol={token.symbol} imageUrl={token.imageUrl} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="font-display text-2xl leading-none">{token.symbol}</span>
          <span className="truncate text-sm text-mute">{token.name}</span>
        </span>
        <span className="mt-1 block truncate font-mono text-xs text-mute">
          {token.blurb ?? [token.poolName, token.dex].filter(Boolean).join(" · ")}
        </span>
      </span>
      {change !== null ? (
        <span className={change >= 0 ? "font-mono text-sm text-signal" : "font-mono text-sm text-heat"}>
          {change >= 0 ? "+" : ""}
          {(change * 100).toFixed(1)}%
        </span>
      ) : null}
    </Link>
  );
}

function Monogram({ symbol, imageUrl }: { symbol: string; imageUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    return (
      // Token logos come from arbitrary CoinGecko image hosts and fall back to a monogram.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt=""
        width={44}
        height={44}
        className="h-11 w-11 rounded-full border border-line object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid h-11 w-11 place-items-center rounded-full border border-line font-display text-lg"
    >
      {symbol.slice(0, 1)}
    </span>
  );
}

function FeaturedReel() {
  const filmRef = useRef<FilmHandle | null>(null);
  useEffect(() => {
    const timeline = buildTimeline(featured);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      filmRef.current?.draw(timeline.duration * 0.42);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const loop = (now: number) => {
      const elapsed = ((now - start) / 1000) % timeline.duration;
      filmRef.current?.draw(elapsed);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="reel-shell">
        <FilmCanvas
          model={featured}
          aspect="9:16"
          filmRef={filmRef}
          label={`${featured.token.name} sample reel`}
        />
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.72rem] tracking-[0.18em] text-signal uppercase">Sample tape</p>
          <p className="font-display mt-1 text-3xl">{featured.token.name}</p>
          <p className="text-sm text-mute">Launch chapter. Illustrative, not a live print.</p>
        </div>
        <Link
          href={`/replay/${featured.token.address}?sample=1`}
          className="shrink-0 rounded-full border border-line px-4 py-2 text-sm"
        >
          Open
        </Link>
      </div>
    </div>
  );
}
