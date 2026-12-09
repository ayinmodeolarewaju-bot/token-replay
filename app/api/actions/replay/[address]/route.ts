import { connection } from "next/server";
import { loadReplay } from "@/lib/replay";
import { buildVerdicts } from "@/lib/verdict";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

export async function GET(request: Request, context: { params: Promise<{ address: string }> }) {
  await connection();
  const { address } = await context.params;
  const origin = new URL(request.url).origin;
  const actionUrl = `${origin}/api/actions/replay/${encodeURIComponent(address)}`;
  let description =
    "Opens the Token Replay film for this mint. Nothing is signed and no funds move.";
  try {
    const model = await loadReplay(address, { sample: false, live: false });
    const lead = buildVerdicts(model)
      .filter((item) => item.tone !== "missing")
      .slice(0, 2)
      .map((item) => item.text)
      .join(" ");
    description = lead
      ? `${model.token.symbol}: ${lead} Opens the replay. Nothing is signed and no funds move.`
      : `${model.token.symbol} replay. Nothing is signed and no funds move.`;
  } catch {
    description = "Opens the Token Replay film for this mint. Nothing is signed and no funds move.";
  }

  return Response.json(
    {
      type: "action",
      icon: `${origin}/favicon.ico`,
      title: "Token Replay",
      description,
      label: "Open replay",
      links: {
        actions: [
          {
            type: "external-link",
            label: "Watch. No signature.",
            href: actionUrl,
          },
        ],
      },
    },
    { headers: cors },
  );
}

export async function POST(request: Request, context: { params: Promise<{ address: string }> }) {
  await connection();
  const { address } = await context.params;
  const origin = new URL(request.url).origin;
  return Response.json(
    {
      type: "external-link",
      externalLink: `${origin}/replay/${encodeURIComponent(address)}`,
    },
    { headers: cors },
  );
}
