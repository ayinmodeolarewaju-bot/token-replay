import { Connection, PublicKey } from "@solana/web3.js";

const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

export const SOLANA_RPC = "https://api.mainnet-beta.solana.com";
export const HOLDING_LIMIT = 16;

export type WalletHolding = {
  mint: string;
  amount: number;
  decimals: number;
};

export async function loadWalletHoldings(connection: Connection, owner: PublicKey): Promise<WalletHolding[]> {
  const [classic, next] = await Promise.all([
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }),
  ]);
  const rows: WalletHolding[] = [];
  for (const account of [...classic.value, ...next.value]) {
    const parsed = account.account.data.parsed;
    if (!parsed || parsed.type !== "account") continue;
    const info = parsed.info as {
      mint?: string;
      tokenAmount?: { uiAmount?: number | null; decimals?: number };
    };
    const amount = info.tokenAmount?.uiAmount ?? 0;
    const decimals = info.tokenAmount?.decimals ?? 0;
    if (!info.mint || !Number.isFinite(amount) || amount <= 0 || decimals === 0) continue;
    rows.push({ mint: info.mint, amount, decimals });
  }
  rows.sort((a, b) => b.amount - a.amount);
  return rows.slice(0, HOLDING_LIMIT);
}
