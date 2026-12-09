"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FilmCanvas, type FilmHandle } from "@/components/FilmCanvas";
import { downloadBlob, exportReel, pickRecorderType } from "@/lib/export-video";
import { formatAsOf, formatClock, formatDay, formatPct, formatUsd, shortAddress } from "@/lib/format";
import { tapeStats } from "@/lib/stats";
import { buildVerdicts } from "@/lib/verdict";
import { activeMoment, buildTimeline, chapterAt } from "@/lib/timeline";
import type { Aspect, ReplayModel } from "@/lib/types";

type LoadError = { message: string; samples?: { address: string; symbol: string; name: string }[] };

export function ReplayPlayer({
  address,
  forceSample,
  forceLive,
}: {
  address: string;
  forceSample: boolean;
  forceLive: boolean;
}) {
  const [model, setModel] = useState<ReplayModel | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [playing, setPlaying] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const filmRef = useRef<FilmHandle | null>(null);
  const playingRef = useRef(true);
  const timeRef = useRef(0);
  const clockRef = useRef<HTMLSpanElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (forceLive) params.set("live", "1");
    else if (forceSample) params.set("sample", "1");
    const query = params.size ? `?${params.toString()}` : "";
    void fetch(`/api/replay/${encodeURIComponent(address)}${query}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as ReplayModel & LoadError & { error?: string };
        if (!response.ok) {
          setError({ message: payload.error ?? "The reel couldn't be built.", samples: payload.samples });
          return;
        }
        setModel(payload);
        timeRef.current = 0;
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError({ message: "The reel couldn't be loaded." });
      });
    return () => controller.abort();
  }, [address, forceSample, forceLive]);

  useEffect(() => {
    if (!model) return;
    const timeline = buildTimeline(model);
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      if (playingRef.current && !document.hidden) {
        timeRef.current += (now - last) / 1000;
        if (timeRef.current >= timeline.duration) timeRef.current = 0;
      }
      last = now;
      filmRef.current?.draw(timeRef.current);
      if (clockRef.current) {
        clockRef.current.textContent = `${formatClock(timeRef.current)} / ${formatClock(timeline.duration)}`;
      }
      if (rangeRef.current && document.activeElement !== rangeRef.current) {
        rangeRef.current.value = String(timeRef.current);
      }
      const moment = activeMoment(model, timeline, timeRef.current);
      const chapter = chapterAt(timeline, timeRef.current).id;
      const caption = moment ? `${moment.title}. ${moment.caption}. ${moment.detail}` : chapter;
      if (liveRef.current && liveRef.current.textContent !== caption) liveRef.current.textContent = caption;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [model]);

  useEffect(() => {
    if (!model) return;
    const timeline = buildTimeline(model);
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === " ") {
        event.preventDefault();
        setPlay(!playingRef.current);
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const delta = event.key === "ArrowLeft" ? -2 : 2;
        timeRef.current = Math.min(timeline.duration, Math.max(0, timeRef.current + delta));
        setPlay(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [model]);

  function setPlay(next: boolean) {
    playingRef.current = next;
    setPlaying(next);
  }

  async function save(format: "webm" | "mp4") {
    if (!model || exporting) return;
    const mime = pickRecorderType(format);
    if (!mime) {
      setExportError(
        format === "mp4"
          ? "This Chrome build can't record MP4. Export WebM instead."
          : "This browser can't record WebM.",
      );
      return;
    }
    setExportError(null);
    setExporting(format === "mp4" ? "Rendering MP4…" : "Rendering WebM…");
    setPlay(false);
    try {
      const blob = await exportReel(model, aspect, mime, (progress) => {
        setExporting(`${format === "mp4" ? "MP4" : "WebM"} ${Math.round(progress * 100)}%`);
      });
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const shape = aspect === "9:16" ? "9x16" : "1x1";
      downloadBlob(blob, `token-replay-${model.token.symbol.toLowerCase()}-${shape}.${ext}`);
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16">
        <p className="font-mono text-[0.72rem] tracking-[0.18em] text-heat uppercase">Couldn&apos;t cut this tape</p>
        <h1 className="font-display mt-3 text-5xl">No reel</h1>
        <p className="mt-4 text-mute">{error.message}</p>
        {error.samples?.length ? (
          <ul className="mt-6 grid gap-2">
            {error.samples.map((sample) => (
              <li key={sample.address}>
                <Link className="underline decoration-signal/60 underline-offset-4" href={`/replay/${sample.address}?sample=1`}>
                  {sample.symbol} sample
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <Link href="/" className="mt-8 inline-block text-sm text-signal">
          Back to the lobby
        </Link>
      </div>
    );
  }

  if (!model) {
    return (
      <div className="mx-auto max-w-sm px-5 py-16">
        <div className="reel-shell">
          <div className="grid aspect-[9/16] place-items-center bg-[#14110e] text-mute">Developing the tape…</div>
        </div>
      </div>
    );
  }

  const timeline = buildTimeline(model);
  const stats = tapeStats(model);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-8 lg:grid-cols-[minmax(0,420px)_1fr]">
      <div className="mx-auto w-full max-w-[420px]">
        <div className="reel-shell">
          <FilmCanvas
            model={model}
            aspect={aspect}
            filmRef={filmRef}
            label={`${model.token.name} token replay`}
          />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            aria-pressed={playing}
            onClick={() => setPlay(!playing)}
            className="rounded-full bg-signal px-4 py-2 text-sm font-medium text-[#14110e]"
          >
            {playing ? "Pause" : "Play"}
          </button>
          <span ref={clockRef} className="font-mono text-sm text-mute">
            0:00 / {formatClock(timeline.duration)}
          </span>
          <div className="ml-auto flex rounded-full border border-line p-1 text-xs">
            {(["9:16", "1:1"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={aspect === option}
                onClick={() => setAspect(option)}
                className={aspect === option ? "rounded-full bg-ink px-3 py-1 text-[#14110e]" : "rounded-full px-3 py-1 text-mute"}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <input
          ref={rangeRef}
          type="range"
          min={0}
          max={timeline.duration}
          step={0.01}
          defaultValue={0}
          aria-label="Scrub the reel"
          className="mt-4 w-full"
          onPointerDown={() => setPlay(false)}
          onInput={(event) => {
            timeRef.current = Number(event.currentTarget.value);
            filmRef.current?.draw(timeRef.current);
          }}
        />
        <div className="sr-only" aria-live="polite" ref={liveRef} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => void save("webm")}
            className="rounded-full border border-line px-3 py-3 text-sm disabled:opacity-40"
          >
            {exporting && exporting.startsWith("WebM") ? exporting : "Export WebM"}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => void save("mp4")}
            className="rounded-full border border-line px-3 py-3 text-sm disabled:opacity-40"
          >
            {exporting && exporting.startsWith("MP4") ? exporting : "Export MP4"}
          </button>
        </div>
        {exportError ? <p className="mt-3 text-sm text-heat">{exportError}</p> : null}
        <p className="mt-3 text-xs leading-relaxed text-mute">
          Export plays the reel in real time, then downloads a file. MP4 appears when this browser can
          record H.264. WebM works in Chrome. Space plays and pauses. Arrow keys nudge the playhead.
        </p>
      </div>

      <section>
        <p className="font-mono text-[0.72rem] tracking-[0.18em] text-signal uppercase">
          {model.source === "sample" ? "Sample tape" : "Live CoinGecko tape"} · Solana
        </p>
        <h1 className="font-display mt-2 text-5xl sm:text-6xl">{model.token.name}</h1>
        <p className="mt-2 font-mono text-sm text-mute">{shortAddress(model.token.address)}</p>
        <p className="mt-1 text-sm text-mute">
          {model.candles.length
            ? `${formatDay(model.candles[0].t)} — ${formatDay(model.candles[model.candles.length - 1].t)}`
            : null}
          {model.pool ? ` · ${model.pool.name}${model.pool.dex ? ` · ${model.pool.dex}` : ""}` : null}
        </p>
        {model.source === "live" && formatAsOf(model.fetchedAt) ? (
          <p className="mt-2 text-sm text-mute">data by CoinGecko, as of {formatAsOf(model.fetchedAt)}</p>
        ) : null}
        {stats ? (
          <dl className="mt-6 grid grid-cols-3 gap-3">
            <Stat label="Last" value={formatUsd(stats.last)} />
            <Stat label="High" value={formatUsd(stats.ath)} />
            <Stat label="Return" value={formatPct(stats.change)} />
          </dl>
        ) : null}
        <h2 className="font-display mt-8 text-3xl">Verdict</h2>
        {model.source === "sample" ? (
          <p className="mt-2 text-sm text-mute">These lines describe the sample tape, not a live CoinGecko print.</p>
        ) : null}
        <ul className="mt-4 grid gap-3">
          {buildVerdicts(model).map((verdict) => (
            <li key={verdict.id} className="rounded-2xl border border-line px-4 py-3">
              <p className="font-mono text-[0.68rem] tracking-[0.16em] text-mute uppercase">{verdict.title}</p>
              <p className="mt-1 text-ink">{verdict.text}</p>
            </li>
          ))}
        </ul>
        <BlinkShare address={model.token.address} symbol={model.token.symbol} />
        {model.warnings.length ? (
          <ul className="mt-6 grid gap-2">
            {model.warnings.map((warning) => (
              <li key={warning} className="rounded-2xl border border-line px-4 py-3 text-sm text-mute">
                {warning}
              </li>
            ))}
          </ul>
        ) : null}
        <h2 className="font-display mt-8 text-3xl">Call sheet</h2>
        <ol className="mt-4 grid gap-4">
          {model.moments.map((moment) => (
            <li key={`${moment.kind}-${moment.t}`} className="grid grid-cols-[7rem_1fr] gap-3">
              <span className="font-mono text-xs tracking-wide text-signal uppercase">{moment.title}</span>
              <span>
                <span className="block text-ink">{moment.caption}</span>
                <span className="font-mono text-sm text-mute">
                  {formatDay(moment.t)} · {moment.detail}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <Link href="/" className="mt-10 inline-block text-sm text-signal">
          Back to the lobby
        </Link>
      </section>
    </div>
  );
}

function BlinkShare({ address, symbol }: { address: string; symbol: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const replayPath = `/replay/${address}`;
  const actionUrl = typeof window === "undefined" ? replayPath : `${window.location.origin}${replayPath}`;
  const blink = `https://dial.to/?action=solana-action:${actionUrl}`;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied("Copy failed. The address is in the bar.");
    }
  }

  return (
    <div className="mt-6 rounded-2xl border border-line px-4 py-3">
      <p className="font-mono text-[0.68rem] tracking-[0.16em] text-mute uppercase">Solana Blink</p>
      <p className="mt-2 text-sm text-mute">
        Share {symbol} as a Blink. Opening it does not sign a transaction and does not move funds.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy(blink, "Blink copied")} className="rounded-full border border-line px-3 py-2 text-sm">
          Copy Blink
        </button>
        <button type="button" onClick={() => void copy(actionUrl, "Link copied")} className="rounded-full border border-line px-3 py-2 text-sm">
          Copy link
        </button>
      </div>
      {copied ? <p className="mt-2 text-sm text-signal">{copied}</p> : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line px-3 py-3">
      <dt className="font-mono text-[0.68rem] tracking-[0.16em] text-mute uppercase">{label}</dt>
      <dd className="font-display mt-1 text-2xl">{value}</dd>
    </div>
  );
}
