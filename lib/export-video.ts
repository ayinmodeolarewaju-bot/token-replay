import { ensureFonts, readFonts } from "./fonts";
import { renderFrame } from "./render";
import { buildTimeline } from "./timeline";
import type { Aspect, ReplayModel } from "./types";

export const EXPORT_SIZE: Record<Aspect, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
};

const FPS = 30;

export function pickRecorderType(format: "webm" | "mp4"): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates =
    format === "mp4"
      ? ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4"]
      : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export async function exportReel(
  model: ReplayModel,
  aspect: Aspect,
  mimeType: string,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  const { width, height } = EXPORT_SIZE[aspect];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx || typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
    throw new Error("This browser can't record a canvas. Chrome can export the reel.");
  }

  const fonts = readFonts();
  await ensureFonts(fonts);
  const timeline = buildTimeline(model);
  const frames = Math.max(1, Math.round(timeline.duration * FPS));
  renderFrame(ctx, model, 0, timeline, fonts);

  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 5_000_000,
  });
  const chunks: Blob[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.addEventListener("stop", () => resolve(), { once: true });
    recorder.addEventListener("error", () => reject(new Error("Recording stopped before the file was finished.")), {
      once: true,
    });
  });

  await wait(80);
  recorder.start(200);
  let next = performance.now();
  for (let frame = 0; frame < frames; frame += 1) {
    renderFrame(ctx, model, frame / FPS, timeline, fonts);
    onProgress((frame + 1) / frames);
    next += 1000 / FPS;
    const delay = next - performance.now();
    if (delay > 0) await wait(delay);
  }
  await wait(200);
  if (recorder.state !== "inactive") recorder.stop();
  await stopped;
  stream.getTracks().forEach((track) => track.stop());

  const blob = new Blob(chunks, { type: mimeType });
  if (blob.size < 1000) {
    throw new Error("The export came out empty. Try WebM in Chrome.");
  }
  return blob;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
