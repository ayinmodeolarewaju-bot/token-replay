"use client";

import { useEffect, useRef, type RefObject } from "react";
import { ensureFonts, readFonts } from "@/lib/fonts";
import { renderFrame, type FontSet } from "@/lib/render";
import { buildTimeline } from "@/lib/timeline";
import type { Aspect, ReplayModel } from "@/lib/types";

export type FilmHandle = {
  draw: (time: number) => void;
};

export function FilmCanvas({
  model,
  aspect,
  filmRef,
  label,
}: {
  model: ReplayModel;
  aspect: Aspect;
  filmRef: RefObject<FilmHandle | null>;
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fontsRef = useRef<FontSet | null>(null);
  const timeRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(2, Math.round(rect.width * dpr));
      const height = Math.max(2, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const paint = (time: number) => {
      timeRef.current = time;
      const fonts = fontsRef.current;
      const context = canvas.getContext("2d", { alpha: false });
      if (!fonts || !context) return;
      fit();
      renderFrame(context, model, time, buildTimeline(model), fonts);
    };

    filmRef.current = { draw: paint };

    const observer = new ResizeObserver(() => paint(timeRef.current));
    observer.observe(canvas);

    void (async () => {
      const fonts = readFonts();
      fontsRef.current = fonts;
      paint(timeRef.current);
      await ensureFonts(fonts);
      if (cancelled) return;
      paint(timeRef.current);
    })();

    return () => {
      cancelled = true;
      observer.disconnect();
      if (filmRef.current?.draw === paint) filmRef.current = null;
    };
  }, [aspect, filmRef, model]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={label}
      role="img"
      className="block h-auto w-full bg-[#14110e]"
      style={{ aspectRatio: aspect === "9:16" ? "9 / 16" : "1 / 1" }}
    />
  );
}
