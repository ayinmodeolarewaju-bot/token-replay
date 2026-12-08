import type { FontSet } from "./render";

function primaryFamily(value: string, fallback: string): string {
  const name = value.split(",")[0]?.trim().replace(/^["']|["']$/g, "");
  return name || fallback;
}

export function readFonts(): FontSet {
  const style = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) =>
    `"${primaryFamily(style.getPropertyValue(name), fallback)}"`;
  return {
    display: pick("--font-fraunces", "Georgia"),
    sans: pick("--font-outfit", "Outfit"),
    mono: pick("--font-plex", "ui-monospace"),
  };
}

export async function ensureFonts(fonts: FontSet) {
  if (!document.fonts?.load) return;
  await Promise.allSettled([
    document.fonts.load(`600 72px ${fonts.display}`),
    document.fonts.load(`500 32px ${fonts.sans}`),
    document.fonts.load(`400 20px ${fonts.mono}`),
  ]);
  try {
    await document.fonts.ready;
  } catch {
    // A failed fallback face should not block the reel.
  }
}
