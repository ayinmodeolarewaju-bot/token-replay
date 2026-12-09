"use client";

import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatCount, shortAddress } from "@/lib/format";
import { loadWalletHoldings, type WalletHolding } from "@/lib/wallet-holdings";

export function WalletPanel() {
  const { connection } = useConnection();
  const { wallets, select, connect, disconnect, connected, connecting, publicKey, wallet } = useWallet();
  const [holdings, setHoldings] = useState<WalletHolding[]>([]);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<WalletName | null>(null);

  useEffect(() => {
    if (!pending.current || !wallet || wallet.adapter.name !== pending.current || connected || connecting) return;
    const name = pending.current;
    pending.current = null;
    void connect().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : `${name} did not connect.`);
    });
  }, [wallet, connected, connecting, connect]);

  useEffect(() => {
    if (!publicKey) return;
    let cancelled = false;
    const key = publicKey.toBase58();
    void loadWalletHoldings(connection, publicKey)
      .then((rows) => {
        if (cancelled) return;
        setHoldings(rows);
        setEmpty(rows.length === 0);
        setSettledKey(key);
        setError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setHoldings([]);
        setEmpty(false);
        setSettledKey(key);
        setError("The public Solana RPC didn't return token accounts. Nothing was signed.");
      });
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey]);

  function choose(name: WalletName) {
    setError(null);
    const installed = wallets.find((entry) => entry.adapter.name === name);
    if (installed && installed.readyState === WalletReadyState.NotDetected) {
      setError(`${name} isn't in this browser. Install it, then try again. No signature is required.`);
      return;
    }
    pending.current = name;
    select(name);
  }

  return (
    <section className="mt-8 rounded-3xl border border-line bg-paper-2/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-mono text-[0.72rem] tracking-[0.18em] text-signal uppercase">Your SPL tokens</h2>
          <p className="mt-2 max-w-md text-sm text-mute">
            Read-only. Connecting Phantom or Solflare does not sign a transaction, and Token Replay cannot move
            funds.
          </p>
        </div>
        {connected && publicKey ? (
          <button type="button" onClick={() => void disconnect()} className="rounded-full border border-line px-3 py-2 text-sm">
            Disconnect {shortAddress(publicKey.toBase58())}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={connecting}
              onClick={() => choose("Phantom" as WalletName)}
              className="rounded-full bg-signal px-3 py-2 text-sm font-medium text-[#14110e] disabled:opacity-50"
            >
              {connecting ? "Connecting…" : "Phantom"}
            </button>
            <button
              type="button"
              disabled={connecting}
              onClick={() => choose("Solflare" as WalletName)}
              className="rounded-full border border-line px-3 py-2 text-sm disabled:opacity-50"
            >
              Solflare
            </button>
          </div>
        )}
      </div>
      {error ? <p className="mt-3 text-sm text-heat">{error}</p> : null}
      {publicKey && settledKey !== publicKey.toBase58() && !error ? (
        <p className="mt-3 text-sm text-mute">Reading token accounts…</p>
      ) : null}
      {publicKey && empty ? <p className="mt-3 text-sm text-mute">No fungible SPL balance on this read.</p> : null}
      {publicKey && holdings.length ? (
        <ul className="mt-4 grid gap-2">
          {holdings.map((holding) => (
            <li key={holding.mint} className="flex items-center justify-between gap-3 rounded-2xl border border-line px-3 py-2">
              <span>
                <span className="block font-mono text-sm">{shortAddress(holding.mint)}</span>
                <span className="text-xs text-mute">{formatCount(holding.amount)} tokens</span>
              </span>
              <Link href={`/replay/${holding.mint}`} className="rounded-full border border-line px-3 py-1.5 text-sm">
                Replay
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
