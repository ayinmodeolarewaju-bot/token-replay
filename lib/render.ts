import { clamp, formatAsOf, formatCount, formatDay, formatPct, formatUsd, shortAddress, smoothstep, timeframeLabel } from "./format";
import { tapeStats } from "./stats";
import { buildVerdicts } from "./verdict";
import { activeMoment, chapterAt, type Timeline } from "./timeline";
import type { Candle, Moment, MomentKind, ReplayModel } from "./types";

const PAPER = "#14110e";
const INK = "#f6f1e8";
const MUTE = "rgba(246,241,232,0.66)";
const FAINT = "rgba(246,241,232,0.16)";
const SIGNAL = "#e8ff6a";
const GOLD = "#f2b45a";
const HEAT = "#ff5d45";

export type FontSet = { display: string; sans: string; mono: string };

type Box = { x: number; y: number; w: number; h: number };

let grain: HTMLCanvasElement | null = null;

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  model: ReplayModel,
  time: number,
  timeline: Timeline,
  fonts: FontSet,
) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const chapter = chapterAt(timeline, time);
  paintStage(ctx, width, height);
  if (chapter.id === "title") drawTitle(ctx, model, time - chapter.start, fonts);
  if (chapter.id === "price") drawPrice(ctx, model, timeline, time, fonts);
  if (chapter.id === "liquidity") drawLiquidity(ctx, model, time - chapter.start, fonts);
  if (chapter.id === "holders") drawHolders(ctx, model, time - chapter.start, fonts);
  if (chapter.id === "end") drawEnd(ctx, model, time - chapter.start, fonts);
  paintMarks(ctx, width, height);
  if (model.source === "sample") paintSample(ctx, width, height, fonts);
  paintProgress(ctx, width, height, timeline.duration > 0 ? time / timeline.duration : 0);
  paintGrain(ctx, width, height);
}

function paintStage(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * 0.5, height * 0.18, 0, width * 0.5, height * 0.28, width * 0.75);
  glow.addColorStop(0, "rgba(232,255,106,0.09)");
  glow.addColorStop(1, "rgba(232,255,106,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  const heat = ctx.createRadialGradient(width * 0.15, height * 0.9, 0, width * 0.2, height * 0.95, width * 0.6);
  heat.addColorStop(0, "rgba(255,93,69,0.08)");
  heat.addColorStop(1, "rgba(255,93,69,0)");
  ctx.fillStyle = heat;
  ctx.fillRect(0, 0, width, height);
}

function paintMarks(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const inset = width * 0.045;
  const size = Math.max(14, width * 0.02);
  ctx.strokeStyle = "rgba(246,241,232,0.55)";
  ctx.lineWidth = Math.max(1.25, width * 0.0016);
  const corners: [number, number, number, number][] = [
    [inset, inset, 1, 1],
    [width - inset, inset, -1, 1],
    [inset, height - inset, 1, -1],
    [width - inset, height - inset, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * size);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * size, y);
    ctx.stroke();
  }
}

function paintSample(ctx: CanvasRenderingContext2D, width: number, height: number, fonts: FontSet) {
  const size = Math.max(12, width * 0.022);
  ctx.font = `500 ${size}px ${fonts.mono}`;
  ctx.fillStyle = SIGNAL;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText("SAMPLE", width - width * 0.07, height * 0.055);
}

function paintProgress(ctx: CanvasRenderingContext2D, width: number, height: number, progress: number) {
  const y = height - Math.max(4, height * 0.004);
  ctx.fillStyle = "rgba(246,241,232,0.12)";
  ctx.fillRect(0, y, width, Math.max(3, height * 0.0035));
  ctx.fillStyle = SIGNAL;
  ctx.fillRect(0, y, width * clamp(progress, 0, 1), Math.max(3, height * 0.0035));
}

function paintGrain(ctx: CanvasRenderingContext2D, width: number, height: number) {
  if (typeof document === "undefined") return;
  if (!grain) {
    grain = document.createElement("canvas");
    grain.width = 160;
    grain.height = 160;
    const g = grain.getContext("2d");
    if (!g) return;
    const image = g.createImageData(160, 160);
    for (let i = 0; i < image.data.length; i += 4) {
      const n = (Math.random() * 255) | 0;
      image.data[i] = n;
      image.data[i + 1] = n;
      image.data[i + 2] = n;
      image.data[i + 3] = n > 150 ? 70 : 0;
    }
    g.putImageData(image, 0, 0);
  }
  const pattern = ctx.createPattern(grain, "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawTitle(ctx: CanvasRenderingContext2D, model: ReplayModel, local: number, fonts: FontSet) {
  const { width, height } = ctx.canvas;
  const portrait = height > width * 1.15;
  const fade = smoothstep(local / 0.45);
  ctx.save();
  ctx.globalAlpha = fade;
  const pad = width * (portrait ? 0.1 : 0.09);
  const kicker = Math.max(13, width * 0.028);
  ctx.font = `500 ${kicker}px ${fonts.mono}`;
  ctx.fillStyle = SIGNAL;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("SOLANA  ·  ONCHAIN REEL", pad, height * (portrait ? 0.22 : 0.2));

  const symbolSize = fitFont(ctx, model.token.symbol, fonts.display, 600, width - pad * 2, width * (portrait ? 0.2 : 0.16), width * 0.08);
  ctx.font = `600 ${symbolSize}px ${fonts.display}`;
  ctx.fillStyle = INK;
  const symbolY = height * (portrait ? 0.3 : 0.3) + (1 - smoothstep(local / 0.7)) * height * 0.015;
  ctx.fillText(model.token.symbol, pad, symbolY);

  const nameSize = Math.max(18, width * 0.04);
  ctx.font = `500 ${nameSize}px ${fonts.sans}`;
  ctx.fillStyle = MUTE;
  ctx.fillText(model.token.name, pad, symbolY + symbolSize * 1.02);

  const ruleY = symbolY + symbolSize * 1.02 + nameSize * 1.5;
  const ruleW = (width - pad * 2) * smoothstep(local / 0.9) * 0.46;
  ctx.fillStyle = SIGNAL;
  ctx.fillRect(pad, ruleY, ruleW, Math.max(2, width * 0.003));

  const meta = Math.max(14, width * 0.028);
  ctx.font = `400 ${meta}px ${fonts.mono}`;
  ctx.fillStyle = INK;
  const range = model.candles.length
    ? `${formatDay(model.candles[0].t)}  —  ${formatDay(model.candles[model.candles.length - 1].t)}`
    : "No price tape";
  ctx.fillText(range, pad, ruleY + meta * 1.6);
  ctx.fillStyle = MUTE;
  ctx.fillText(shortAddress(model.token.address), pad, ruleY + meta * 3.1);

  ctx.font = `500 ${Math.max(16, width * 0.032)}px ${fonts.sans}`;
  ctx.fillStyle = INK;
  ctx.fillText("A short film of the onchain tape.", pad, height * (portrait ? 0.78 : 0.74));
  ctx.restore();
}

function drawPrice(
  ctx: CanvasRenderingContext2D,
  model: ReplayModel,
  timeline: Timeline,
  time: number,
  fonts: FontSet,
) {
  const { width, height } = ctx.canvas;
  const portrait = height > width * 1.15;
  const pad = width * (portrait ? 0.09 : 0.08);
  const chart: Box = {
    x: pad,
    y: height * (portrait ? 0.24 : 0.22),
    w: width - pad * 2,
    h: height * (portrait ? 0.4 : 0.42),
  };
  drawKicker(ctx, model.token.symbol, "PRICE", pad, height * 0.075, width, fonts);
  const sub = Math.max(13, width * 0.026);
  ctx.font = `400 ${sub}px ${fonts.mono}`;
  ctx.fillStyle = MUTE;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const pool = model.pool ? `${model.pool.name}  ·  ` : "";
  ctx.fillText(`${pool}${timeframeLabel(model.candleTimeframe)}`, pad, height * 0.075 + sub * 2.3);

  const priceChapter = timeline.chapters.find((item) => item.id === "price");
  const reveal = priceChapter
    ? clamp((time - priceChapter.start) / (priceChapter.end - priceChapter.start), 0, 1)
    : 0;
  const head = drawChart(ctx, chart, model.candles, reveal, fonts);
  const moment = activeMoment(model, timeline, time);
  if (moment && head) {
    const alpha = captionAlpha(model, timeline, time, moment);
    drawLowerThird(ctx, moment, pad, chart.y + chart.h + height * 0.035, width - pad * 2, fonts, alpha);
  }
  if (head) {
    const label = formatUsd(head.price);
    const size = Math.max(14, width * 0.03);
    ctx.font = `500 ${size}px ${fonts.mono}`;
    const labelW = ctx.measureText(label).width + size;
    const x = clamp(head.x - labelW / 2, chart.x, chart.x + chart.w - labelW);
    const y = clamp(head.y - size * 2.1, chart.y, chart.y + chart.h - size * 2);
    ctx.fillStyle = PAPER;
    ctx.fillRect(x, y, labelW, size * 1.45);
    ctx.fillStyle = SIGNAL;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + size * 0.4, y + size * 0.72);
  }
}

function captionAlpha(model: ReplayModel, timeline: Timeline, time: number, moment: Moment): number {
  const chapter = timeline.chapters.find((item) => item.id === "price");
  if (!chapter || model.candles.length < 2) return 1;
  const reveal = (time - chapter.start) / (chapter.end - chapter.start);
  const lead = 0.35 / (chapter.end - chapter.start);
  const hold = 1.45 / (chapter.end - chapter.start);
  const start = model.candles[0].t;
  const span = Math.max(1, model.candles[model.candles.length - 1].t - start);
  const fraction = clamp((moment.t - start) / span, 0, 1);
  const into = reveal - (fraction - lead);
  return Math.min(smoothstep(into / 0.03), smoothstep((lead + hold - into) / 0.04));
}

function drawChart(
  ctx: CanvasRenderingContext2D,
  box: Box,
  candles: Candle[],
  reveal: number,
  fonts: FontSet,
): { x: number; y: number; price: number } | null {
  if (candles.length < 2) return null;
  const domain = domainOf(candles);
  const maxVolume = candles.reduce((max, candle) => Math.max(max, candle.v), 0);
  const last = (candles.length - 1) * reveal;
  const index = Math.floor(last);
  const frac = last - index;

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  ctx.strokeStyle = FAINT;
  ctx.lineWidth = 1;
  ctx.font = `400 ${Math.max(11, box.w * 0.028)}px ${fonts.mono}`;
  ctx.fillStyle = "rgba(246,241,232,0.45)";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  for (let i = 0; i < 4; i += 1) {
    const n = i / 3;
    const y = box.y + box.h - n * box.h;
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + box.w, y);
    ctx.stroke();
    const price = domain.log
      ? Math.exp(Math.log(domain.min) + n * (Math.log(domain.max) - Math.log(domain.min)))
      : domain.min + n * (domain.max - domain.min);
    if (i > 0) ctx.fillText(formatUsd(price), box.x + 6, y - 4);
  }

  const volTop = box.y + box.h * 0.82;
  const volH = box.h * 0.16;
  for (let i = 0; i <= index; i += 1) {
    const candle = candles[i];
    const x = xAt(i, box, candles.length);
    const barW = Math.max(1.5, box.w / candles.length - 1);
    const h = maxVolume > 0 ? (candle.v / maxVolume) * volH : 0;
    ctx.fillStyle = candle.c >= candle.o ? "rgba(232,255,106,0.28)" : "rgba(255,93,69,0.28)";
    ctx.fillRect(x, volTop + volH - h, barW, h);
  }

  const path = new Path2D();
  const area = new Path2D();
  const originY = yAt(domain.log ? domain.min : domain.min, box, domain);
  for (let i = 0; i <= index; i += 1) {
    const x = xAt(i, box, candles.length);
    const y = yAt(candles[i].c, box, domain);
    if (i === 0) {
      path.moveTo(x, y);
      area.moveTo(x, originY);
      area.lineTo(x, y);
    } else {
      path.lineTo(x, y);
      area.lineTo(x, y);
    }
  }
  const headIndex = Math.min(candles.length - 1, index + 1);
  const headPrice = candles[index].c + (candles[headIndex].c - candles[index].c) * frac;
  const headX = xAt(last, box, candles.length);
  const headY = yAt(headPrice, box, domain);
  path.lineTo(headX, headY);
  area.lineTo(headX, headY);
  area.lineTo(headX, originY);
  area.closePath();

  const fill = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  fill.addColorStop(0, "rgba(232,255,106,0.28)");
  fill.addColorStop(1, "rgba(232,255,106,0)");
  ctx.fillStyle = fill;
  ctx.fill(area);

  const stroke = ctx.createLinearGradient(box.x, 0, box.x + box.w, 0);
  stroke.addColorStop(0, SIGNAL);
  stroke.addColorStop(1, GOLD);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2.4, box.w * 0.006);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(232,255,106,0.55)";
  ctx.shadowBlur = 18;
  ctx.stroke(path);
  ctx.shadowBlur = 0;

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(headX, headY, Math.max(4, box.w * 0.012), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.font = `400 ${Math.max(12, box.w * 0.03)}px ${fonts.mono}`;
  ctx.fillStyle = MUTE;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(formatDay(candles[0].t), box.x, box.y + box.h + 8);
  ctx.textAlign = "right";
  ctx.fillText(formatDay(candles[candles.length - 1].t), box.x + box.w, box.y + box.h + 8);
  return { x: headX, y: headY, price: headPrice };
}

function drawLowerThird(
  ctx: CanvasRenderingContext2D,
  moment: Moment,
  x: number,
  y: number,
  width: number,
  fonts: FontSet,
  alpha: number,
) {
  if (alpha <= 0.02) return;
  const h = Math.max(78, width * 0.16);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(20,17,14,0.82)";
  ctx.beginPath();
  ctx.roundRect(x, y, width, h, 10);
  ctx.fill();
  ctx.fillStyle = accent(moment);
  ctx.fillRect(x, y, Math.max(4, width * 0.008), h);
  const title = Math.max(12, width * 0.028);
  ctx.font = `500 ${title}px ${fonts.mono}`;
  ctx.fillStyle = accent(moment);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(moment.title.toUpperCase(), x + title, y + title * 0.7);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.fillText(moment.detail, x + width - title, y + title * 0.7);
  ctx.textAlign = "left";
  ctx.font = `560 ${Math.max(20, width * 0.048)}px ${fonts.display}`;
  ctx.fillStyle = INK;
  ctx.fillText(moment.caption, x + title, y + title * 2.3);
  ctx.restore();
}

function drawLiquidity(ctx: CanvasRenderingContext2D, model: ReplayModel, local: number, fonts: FontSet) {
  const { width, height } = ctx.canvas;
  const portrait = height > width * 1.15;
  const pad = width * (portrait ? 0.09 : 0.08);
  drawKicker(ctx, "POOL", "LIQUIDITY", pad, height * 0.1, width, fonts);
  const progress = smoothstep(local / 1.15);
  const adds = model.liquidityEvents.filter((event) => event.kind === "add");
  const pulls = model.liquidityEvents.filter((event) => event.kind === "remove");
  const added = adds.reduce((sum, event) => sum + event.volumeUsd, 0);
  const removed = pulls.reduce((sum, event) => sum + event.volumeUsd, 0);

  if (model.liquidityEvents.length > 0) {
    const colW = (width - pad * 2) / 2;
    drawStat(ctx, "ADDED", formatUsd(added * progress), pad, height * 0.24, fonts, SIGNAL, width * 0.07);
    drawStat(ctx, "PULLED", formatUsd(removed * progress), pad + colW, height * 0.24, fonts, HEAT, width * 0.07);
    drawEventTrack(ctx, model, pad, height * (portrait ? 0.5 : 0.52), width - pad * 2, height * 0.12);
    const biggest = [...model.liquidityEvents].sort((a, b) => b.volumeUsd - a.volumeUsd)[0];
    const note = biggest.kind === "add" ? "Largest add" : "Largest pull";
    ctx.font = `500 ${Math.max(16, width * 0.034)}px ${fonts.sans}`;
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${note}  ${formatUsd(biggest.volumeUsd)}`, pad, height * (portrait ? 0.7 : 0.72));
    ctx.font = `400 ${Math.max(13, width * 0.026)}px ${fonts.mono}`;
    ctx.fillStyle = MUTE;
    ctx.fillText(formatDay(biggest.t), pad, height * (portrait ? 0.7 : 0.72) + width * 0.05);
    return;
  }

  const reserve = model.pool?.reserveUsd ?? model.token.totalReserveUsd ?? 0;
  drawStat(ctx, "POOL RESERVE", formatUsd(reserve * progress), pad, height * 0.28, fonts, SIGNAL, width * 0.09);
  ctx.font = `500 ${Math.max(16, width * 0.034)}px ${fonts.sans}`;
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const where = [model.pool?.name, model.pool?.dex].filter(Boolean).join("  ·  ");
  ctx.fillText(where || "Primary pool", pad, height * 0.5);
  wrapText(
    ctx,
    "Add and remove events aren't published for this pool.",
    pad,
    height * 0.58,
    width - pad * 2,
    Math.max(16, width * 0.034),
    fonts.sans,
    MUTE,
  );
}

function drawEventTrack(
  ctx: CanvasRenderingContext2D,
  model: ReplayModel,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const candles = model.candles;
  if (candles.length < 2) return;
  const start = candles[0].t;
  const span = Math.max(1, candles[candles.length - 1].t - start);
  ctx.strokeStyle = FAINT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + height * 0.55);
  ctx.lineTo(x + width, y + height * 0.55);
  ctx.stroke();
  const max = model.liquidityEvents.reduce((best, event) => Math.max(best, event.volumeUsd), 1);
  for (const event of model.liquidityEvents) {
    const px = x + ((event.t - start) / span) * width;
    const radius = 5 + (event.volumeUsd / max) * Math.min(22, height * 0.28);
    ctx.fillStyle = event.kind === "add" ? SIGNAL : HEAT;
    ctx.beginPath();
    ctx.arc(px, y + height * 0.55, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHolders(ctx: CanvasRenderingContext2D, model: ReplayModel, local: number, fonts: FontSet) {
  const { width, height } = ctx.canvas;
  const portrait = height > width * 1.15;
  const pad = width * (portrait ? 0.09 : 0.08);
  drawKicker(ctx, "WALLETS", "HOLDERS", pad, height * 0.09, width, fonts);
  const progress = smoothstep(Math.max(0, local / 1.2));
  const history = model.holderHistory;
  const historyEnd = history.length > 0 ? history[history.length - 1].count : 0;
  const endCount = model.token.holderCount ?? historyEnd;
  const startCount = history.length > 0 ? history[0].count : 0;
  const shown = Math.round(startCount + (endCount - startCount) * progress);
  drawStat(ctx, "HOLDERS", formatCount(shown || endCount * progress), pad, height * 0.18, fonts, INK, width * (portrait ? 0.1 : 0.08));

  if (history.length > 1) {
    const box: Box = {
      x: pad,
      y: height * (portrait ? 0.36 : 0.34),
      w: width - pad * 2,
      h: height * 0.12,
    };
    drawSpark(ctx, history.map((point) => point.count), box, SIGNAL);
  }

  const rows = model.holders.slice(0, 5);
  const maxPct = rows.reduce((max, holder) => Math.max(max, holder.percentage), 1);
  const top = height * (portrait ? 0.52 : 0.5);
  const rowH = Math.min(height * 0.055, 54);
  rows.forEach((holder, index) => {
    const y = top + index * rowH * 1.35;
    const label = holder.label || shortAddress(holder.address);
    ctx.font = `400 ${Math.max(13, width * 0.028)}px ${fonts.mono}`;
    ctx.fillStyle = MUTE;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(label, pad, y);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    ctx.fillText(`${holder.percentage.toFixed(1)}%`, pad + (width - pad * 2), y);
    const trackY = y + rowH * 0.72;
    ctx.fillStyle = "rgba(246,241,232,0.1)";
    ctx.fillRect(pad, trackY, width - pad * 2, 4);
    const grow = smoothstep(clamp((local - index * 0.08) / 0.8, 0, 1));
    ctx.fillStyle = index === 0 ? GOLD : SIGNAL;
    ctx.fillRect(pad, trackY, (width - pad * 2) * (holder.percentage / maxPct) * grow, 4);
  });

  if (model.token.top10Pct !== null) {
    ctx.font = `500 ${Math.max(14, width * 0.03)}px ${fonts.sans}`;
    ctx.fillStyle = MUTE;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`Top 10 hold ${model.token.top10Pct.toFixed(1)}%`, pad, height * 0.9);
  }
}

function drawSpark(ctx: CanvasRenderingContext2D, values: number[], box: Box, color: string) {
  if (values.length < 2) return;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = box.x + (index / (values.length - 1)) * box.w;
    const y = box.y + box.h - ((value - min) / span) * box.h;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawEnd(ctx: CanvasRenderingContext2D, model: ReplayModel, local: number, fonts: FontSet) {
  const { width, height } = ctx.canvas;
  const portrait = height > width * 1.15;
  const fade = smoothstep(local / 0.4);
  const pad = width * (portrait ? 0.1 : 0.09);
  const stats = tapeStats(model);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `500 ${Math.max(13, width * 0.026)}px ${fonts.mono}`;
  ctx.fillStyle = SIGNAL;
  ctx.fillText(model.token.symbol, pad, height * (portrait ? 0.16 : 0.14));
  const titleSize = fitFont(ctx, "That's the tape.", fonts.display, 600, width - pad * 2, width * (portrait ? 0.11 : 0.09), width * 0.06);
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  ctx.fillStyle = INK;
  ctx.fillText("That's the tape.", pad, height * (portrait ? 0.22 : 0.2));

  if (stats) {
    const y = height * (portrait ? 0.4 : 0.4);
    const col = (width - pad * 2) / 3;
    drawStat(ctx, "RETURN", formatPct(stats.change), pad, y, fonts, stats.change >= 0 ? SIGNAL : HEAT, width * 0.045);
    drawStat(ctx, "HIGH", formatUsd(stats.ath), pad + col, y, fonts, GOLD, width * 0.045);
    drawStat(ctx, "DRAWDOWN", formatPct(-stats.drawdown), pad + col * 2, y, fonts, HEAT, width * 0.045);
    const facts = liveFacts(model);
    if (facts) {
      ctx.font = `400 ${Math.max(14, width * 0.028)}px ${fonts.mono}`;
      ctx.fillStyle = MUTE;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(facts, pad, y + width * 0.1);
    }
  }

  const verdictTop = height * (portrait ? 0.5 : 0.54);
  const verdictSize = Math.max(13, width * 0.028);
  ctx.font = `500 ${verdictSize}px ${fonts.sans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let cursor = verdictTop;
  const ruleLimit = height * (portrait ? 0.64 : 0.66);
  for (const verdict of buildVerdicts(model)) {
    if (cursor + verdictSize > ruleLimit) break;
    ctx.fillStyle = verdict.tone === "hot" ? HEAT : verdict.tone === "warn" ? GOLD : MUTE;
    const shown = fitLine(ctx, verdict.film, width - pad * 2, verdictSize, 12, fonts.sans);
    ctx.fillText(shown, pad, cursor);
    cursor += verdictSize * 1.35;
  }

  const ruleY = height * (portrait ? 0.66 : 0.68);
  ctx.fillStyle = FAINT;
  ctx.fillRect(pad, ruleY, width - pad * 2, 1);
  ctx.font = `500 ${Math.max(16, width * 0.034)}px ${fonts.sans}`;
  ctx.fillStyle = INK;
  ctx.fillText("made with Token Replay", pad, ruleY + width * 0.04);
  ctx.font = `400 ${Math.max(14, width * 0.03)}px ${fonts.mono}`;
  ctx.fillStyle = MUTE;
  const asOf = model.source === "live" ? formatAsOf(model.fetchedAt) : "";
  const credit = asOf ? `data by CoinGecko, as of ${asOf}` : "data by CoinGecko";
  const creditSize = fitFont(ctx, credit, fonts.mono, 400, width - pad * 2, Math.max(14, width * 0.03), 12);
  ctx.font = `400 ${creditSize}px ${fonts.mono}`;
  ctx.fillText(credit, pad, ruleY + width * 0.09);
  if (model.source === "sample") {
    wrapText(
      ctx,
      "Sample reconstruction. Not a live market print.",
      pad,
      ruleY + width * 0.145,
      width - pad * 2,
      Math.max(14, width * 0.028),
      fonts.sans,
      SIGNAL,
    );
  }
  ctx.restore();
}

function drawKicker(
  ctx: CanvasRenderingContext2D,
  left: string,
  right: string,
  x: number,
  y: number,
  width: number,
  fonts: FontSet,
) {
  const size = Math.max(13, width * 0.026);
  ctx.font = `500 ${size}px ${fonts.mono}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = MUTE;
  ctx.fillText(left, x, y);
  ctx.textAlign = "right";
  ctx.fillStyle = SIGNAL;
  ctx.fillText(right, width - x, y);
}

function drawStat(
  ctx: CanvasRenderingContext2D,
  label: string,
  value: string,
  x: number,
  y: number,
  fonts: FontSet,
  color: string,
  size: number,
) {
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `500 ${Math.max(12, size * 0.34)}px ${fonts.mono}`;
  ctx.fillStyle = MUTE;
  ctx.fillText(label, x, y);
  const fitted = fitFont(ctx, value, fonts.display, 600, size * 6.2, size, size * 0.55);
  ctx.font = `600 ${fitted}px ${fonts.display}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y + size * 0.45);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  size: number,
  family: string,
  color: string,
) {
  ctx.font = `400 ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const words = text.split(" ");
  let line = "";
  let cursor = y;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      line = word;
      cursor += size * 1.35;
    } else {
      line = next;
    }
  }
  if (line) ctx.fillText(line, x, cursor);
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: number,
  maxWidth: number,
  start: number,
  min: number,
) {
  let size = start;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > min && ctx.measureText(text).width > maxWidth) {
    size *= 0.92;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function domainOf(candles: Candle[]) {
  let min = Infinity;
  let max = -Infinity;
  for (const candle of candles) {
    min = Math.min(min, candle.l);
    max = Math.max(max, candle.h);
  }
  const log = max / Math.max(min, 1e-12) > 25;
  if (log) return { min: min * 0.9, max: max * 1.08, log };
  const pad = (max - min) * 0.14 || max * 0.08;
  return { min: Math.max(0, min - pad), max: max + pad, log };
}

function yAt(price: number, box: Box, domain: { min: number; max: number; log: boolean }) {
  const safe = Math.max(price, domain.min);
  const n = domain.log
    ? (Math.log(safe) - Math.log(domain.min)) / Math.max(1e-9, Math.log(domain.max) - Math.log(domain.min))
    : (safe - domain.min) / Math.max(1e-9, domain.max - domain.min);
  return box.y + box.h - clamp(n, 0, 1) * box.h;
}

function xAt(index: number, box: Box, count: number) {
  return box.x + (index / Math.max(1, count - 1)) * box.w;
}

function fitLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
  family: string,
): string {
  let size = start;
  while (size >= min) {
    ctx.font = `500 ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return text;
    size -= 1;
  }
  ctx.font = `500 ${min}px ${family}`;
  let clipped = text;
  while (clipped.length > 8 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped.length < text.length ? `${clipped.trim()}…` : text;
}

function liveFacts(model: ReplayModel): string {
  const bits: string[] = [];
  if (model.token.marketCapUsd) bits.push(`Market cap ${formatUsd(model.token.marketCapUsd)}`);
  if (model.token.holderCount) bits.push(`${formatCount(model.token.holderCount)} holders`);
  return bits.join("   ·   ");
}

function accent(moment: Moment): string {
  const kind: MomentKind = moment.kind;
  if (kind === "ath" || kind === "rally") return GOLD;
  if (kind === "dump" || kind === "liquidity_pull") return HEAT;
  if (kind === "whale" && moment.title.toLowerCase().includes("sell")) return HEAT;
  return SIGNAL;
}
