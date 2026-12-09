import type { Metadata } from "next";
import { Fraunces, IBM_Plex_Mono, Outfit } from "next/font/google";
import Link from "next/link";
import { SolanaProviders } from "@/components/SolanaProviders";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex",
});

export const metadata: Metadata = {
  title: "Token Replay",
  description:
    "A short film of any Solana token: price, liquidity, holders, and the moments that moved it. Data by CoinGecko.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable} ${plex.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper text-ink">
        <SolanaProviders>
          <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
            <Link href="/" className="font-display text-xl tracking-tight">
              Token Replay
            </Link>
            <p className="font-mono text-[0.68rem] tracking-[0.16em] text-mute uppercase">Data by CoinGecko</p>
          </header>
          {children}
          <footer className="mx-auto w-full max-w-6xl px-5 py-10 text-sm text-mute">
            made with Token Replay · data by CoinGecko. Sample tapes are illustrative reconstructions, not live
            market prints. Wallet connect is read-only and never moves funds.
          </footer>
        </SolanaProviders>
      </body>
    </html>
  );
}
