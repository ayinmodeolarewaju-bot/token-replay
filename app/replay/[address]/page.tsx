import { Suspense } from "react";
import { ReplayPlayer } from "@/components/ReplayPlayer";

function flagOn(value: string | string[] | undefined): boolean {
  return value === "1" || (Array.isArray(value) && value.includes("1"));
}

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ address: string }>;
  searchParams: Promise<{ sample?: string | string[]; live?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-sm px-5 py-16 text-mute">
          <div className="reel-shell">
            <div className="grid aspect-[9/16] place-items-center bg-[#14110e]">Developing the tape…</div>
          </div>
        </div>
      }
    >
      <ReplayGate params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReplayGate({
  params,
  searchParams,
}: {
  params: Promise<{ address: string }>;
  searchParams: Promise<{ sample?: string | string[]; live?: string | string[] }>;
}) {
  const { address } = await params;
  const query = await searchParams;
  const forceSample = flagOn(query.sample);
  const forceLive = flagOn(query.live);
  return <ReplayPlayer address={address} forceSample={forceSample} forceLive={forceLive} />;
}
