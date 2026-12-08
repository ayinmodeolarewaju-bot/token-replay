import { connection } from "next/server";
import { loadTrendingResponse } from "@/lib/replay";

export async function GET() {
  await connection();
  const payload = await loadTrendingResponse();
  return Response.json(payload, {
    headers: {
      "Cache-Control":
        payload.source === "live"
          ? "public, s-maxage=120, stale-while-revalidate=600"
          : "public, s-maxage=86400",
    },
  });
}
