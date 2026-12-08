import { connection } from "next/server";
import { loadReplay, publicError } from "@/lib/replay";

export async function GET(request: Request, context: { params: Promise<{ address: string }> }) {
  await connection();
  const { address } = await context.params;
  const params = new URL(request.url).searchParams;
  const live = params.get("live") === "1";
  const sample = params.get("sample") === "1" && !live;
  try {
    const model = await loadReplay(address, { sample, live });
    return Response.json(model, {
      headers: {
        "Cache-Control":
          model.source === "live"
            ? "public, s-maxage=120, stale-while-revalidate=600"
            : "public, s-maxage=86400",
      },
    });
  } catch (error) {
    const body = publicError(error);
    return Response.json({ error: body.message, samples: body.samples }, { status: body.status });
  }
}
