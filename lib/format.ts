const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function normalizeMint(value: string): string {
  return value.trim();
}

export function isMint(value: string): boolean {
  return MINT.test(value);
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  const n = Math.abs(value);
  if (n >= 1_000_000_000) return `${sign}$${trimNumber(n / 1_000_000_000)}B`;
  if (n >= 1_000_000) return `${sign}$${trimNumber(n / 1_000_000)}M`;
  if (n >= 10_000) return `${sign}$${trimNumber(n / 1_000)}K`;
  if (n >= 1_000) return `${sign}$${(n / 1_000).toFixed(2)}K`;
  if (n >= 1) return `${sign}$${n.toFixed(2)}`;
  if (n >= 0.01) {
    const digits = n >= 0.1 ? 4 : 5;
    const text = n.toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
    return `${sign}$${text}`;
  }
  if (n === 0) return "$0";
  const digits = Math.min(8, Math.max(2, -Math.floor(Math.log10(n)) + 2));
  const text = n.toFixed(digits).replace(/0+$/, "");
  return `${sign}$${text}`;
}

function trimNumber(value: number): string {
  const fixed = value >= 100 ? value.toFixed(0) : value.toFixed(2);
  return fixed.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

export function formatPct(ratio: number): string {
  if (!Number.isFinite(ratio)) return "—";
  const pct = ratio * 100;
  const abs = Math.abs(pct);
  const digits = abs >= 100 ? 0 : 1;
  const body = abs.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  if (pct >= 0.05) return `+${body}%`;
  if (pct <= -0.05) return `-${body}%`;
  return "0%";
}

export function formatDay(unixSeconds: number): string {
  return formatUtcDate(new Date(unixSeconds * 1000));
}

export function formatAsOf(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return formatUtcDate(date);
}

function formatUtcDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function timeframeLabel(timeframe: "hour" | "day" | "week"): string {
  if (timeframe === "hour") return "HOURLY";
  if (timeframe === "week") return "WEEKLY";
  return "DAILY";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
