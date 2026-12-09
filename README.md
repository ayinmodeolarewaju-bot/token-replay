# Token Replay


**Live app: [token-replay.vercel.app](https://token-replay.vercel.app)**

Token Replay turns any Solana token mint into a 26-second replay clip of its big moments (ATH, dumps, LP pulls), using CoinGecko API (onchain/GeckoTerminal) data for price, liquidity and holders.

A short film of any Solana token. Paste a mint, or pick a trending pool, and Token Replay plays the tape: price, liquidity added and pulled, holder count, and the moments that moved it. At the end you export a vertical or square clip for X.

Built for the CoinGecko × Superteam "Long Tail" hackathon, Analytics, Data & Media track.

![Square cut of the replay](docs/screenshots/replay-square.png)

Try it live at [token-replay.vercel.app](https://token-replay.vercel.app). The replay player exports the clip in the browser as 1080×1920 (9:16) or 1080×1080 (1:1), about 26 seconds.

## Why this matters

Long-tail Solana tokens do not live in a dashboard. They live in a group chat and on a timeline, and the thing that travels is a clip. A static chart asks the viewer to do the reading. A replay does the reading for them: where it started, where it peaked, who pulled liquidity, how concentrated the holders got.

CoinGecko's onchain API is what keeps that film honest. The picture is only as good as the tape underneath it: pool price, real add and remove events, holder distribution, and what is trending on Solana right now. Token Replay is the motion-design layer on top of that tape.

## What CoinGecko data powers

| On screen | Data |
| --- | --- |
| Title card, symbol, mint, date range | Token data, plus the first and last candle |
| Price line, volume, high, drawdown, return | Token OHLCV, falling back to the primary pool's OHLCV |
| Liquidity chapter | Pool liquidity events (adds and removes), plus current reserve when events are missing |
| Holders chapter | Token info holder count and top-10 share, top holders, and the holders chart |
| Call-sheet captions | Derived from those series: first print, all-time high on the tape, largest drawdown, largest rally, largest liquidity add and pull, largest trade |
| Trending picker | Trending pools on Solana |

Moments are computed in the app. CoinGecko does not return a "story"; it returns the tape, and the reel picks the beats.

## Endpoints

All requests go to `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header. The browser never sees the key. Network id is `solana`.

| Method and path | Role |
| --- | --- |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools&include_composition=true` | Token price, supply, volume, and the top pool |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Fallback when the token payload has no pool |
| `GET /onchain/networks/solana/tokens/{address}/ohlcv/{day\|hour}` | Price tape. Daily history is paged up to three 6-month windows. Pools younger than 14 days use hourly candles. |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/{day\|hour}` | Fallback chart if token OHLCV is missing or thin. `token` is set to the mint so the price is not inverted. |
| `GET /onchain/networks/solana/pools/{pool}/liquidity_events` | Adds and removes. Analyst plan and above. Solana coverage is PumpSwap and Meteora DAMM v2, from May 2026. |
| `GET /onchain/networks/solana/pools/{pool}/trades` | Notable prints, used for the large buy or sell caption |
| `GET /onchain/networks/solana/tokens/{address}/info` | Metadata, holder count, top-10 distribution |
| `GET /onchain/networks/solana/tokens/{address}/top_holders?holders=10` | Top holder bars. Analyst plan and above. |
| `GET /onchain/networks/solana/tokens/{address}/holders_chart?days=max` | Holder sparkline. Analyst plan and above. |
| `GET /onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h` | The picker on the lobby |

Docs: [docs.coingecko.com](https://docs.coingecko.com). A 429 is retried twice using `Retry-After` when present. A missing holder or liquidity payload drops that chapter and says so, instead of inventing a series. Live responses are cached in memory for five minutes and sent to the browser with a two-minute shared cache.

## Sample mode and live mode

There is no API key in this repo, and the app does not need one to demo.

- If `COINGECKO_PRO_API_KEY` is unset, the three bundled tapes play: PNUT, WIF, and POPCAT. They use real Solana mints so the same address works live later. The prices, liquidity, and holders in those JSON files are **illustrative reconstructions**, marked `SAMPLE` on every frame. They are not CoinGecko prints.
- If the env var is set, the same routes call CoinGecko. `?sample=1` still forces a bundled tape when you want a deterministic demo.
- An unknown mint with no key returns the sample list instead of a blank page.

Sample fixtures live in `fixtures/` and are rebuilt with `npm run fixtures`.

Saved live prints live in `fixtures/live/`. Drop any symbol's ReplayModel JSON in that folder (`claudia.json`, `stonk.json`, `useless.json`, …). The file is matched by mint address and by symbol, so `/replay/CLAUDIA` works as well as the mint. Those tapes keep `source: "live"`: no SAMPLE mark, the badge says "Live CoinGecko tape", and the end card reads "data by CoinGecko, as of …". `?live=1` forces the saved print even when an API key is set. Without a key, a matching file is used automatically.

## Run it locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Leave the key empty for the sample tapes. To go live, put the hackathon Analyst key in `.env.local`:

```bash
COINGECKO_PRO_API_KEY=your_key_here
```

Restart the dev server after changing it. The key is read only on the server. It is not prefixed with `NEXT_PUBLIC_`, not logged, and not sent to the client.

```bash
npm test
npm run lint
npm run build
```

## Deploy to Vercel

The app is a Next.js App Router project and deploys with the default settings.

1. Import the repo at [vercel.com/new](https://vercel.com/new). Framework preset: Next.js. Do not set a custom build command.
2. Add an environment variable named `COINGECKO_PRO_API_KEY` for Production and Preview. Leave it empty if you only want the sample tapes on that deployment.
3. Deploy. Sample mode works with no key. Live mode starts working as soon as the variable is present, without a code change.

From the CLI, in this directory:

```bash
npx vercel link
npx vercel env add COINGECKO_PRO_API_KEY
npx vercel deploy --prod
```

## Export

The reel is drawn on a canvas and recorded in the browser with `MediaRecorder` and `canvas.captureStream`. Chrome records WebM (VP9) and, on current desktop Chrome, MP4 (H.264). The buttons follow `MediaRecorder.isTypeSupported`. Export runs in real time, about 26 seconds, at 1080×1920 or 1080×1080, then downloads.

- 9:16 is the phone cut for X.
- 1:1 is the square cut.
- The end card reads "made with Token Replay" and "data by CoinGecko", plus the verdict lines.
- Clips are silent, so a track can be added on X without fighting an exported bed.

## How Solana is used

Token Replay reads Solana. It does not sign transactions and it cannot move funds.

**Onchain tape.** Every replay is built from CoinGecko's Solana onchain endpoints: token, pool, OHLCV, trades, liquidity events, holders, and trending pools. The mint you paste is a Solana address.

**Read-only wallet.** On the lobby, Phantom or Solflare connect through `@solana/wallet-adapter`. The app then asks the public mainnet RPC (`https://api.mainnet-beta.solana.com`) for fungible SPL token accounts, including Token-2022, and lists the ones with a balance. Each row has a Replay link. Connecting does not request a signature. There is no `signMessage`, no transaction, and no transfer. If the wallet is not installed, the button says so. Judges can ignore this panel and still paste a mint or play a sample tape.

**Blink.** `public/actions.json` maps `/replay/**` to `/api/actions/replay/**`. The action's POST response is an external link back to the replay. The button is labeled "Watch. No signature." A results-page control copies a `dial.to` Blink for that mint. Opening it does not sign and does not move funds.

## Verdict rules

The verdict is computed in `lib/verdict.ts` from the numbers already on the tape. The same sentences appear on the results page and, in a shorter line, on the end card. If a number is missing, the line says it isn't in the print. Nothing is estimated.

`token.top10Pct` is a percent, so 20.6 means 20.6%.

| Check | Rule |
| --- | --- |
| Concentration | Top 10 at or above 50%: high. At or above 25% and below 50%: elevated. Below 25%: relatively spread out. |
| Liquidity | No events: say so, and quote pool reserve when it exists. Otherwise compare added and pulled USD. One side is "more" only when it is at least 1.25× the other. At least 2× pulled is marked stronger. |
| Drawdown | "Under the high" is `(high − last close) / high`. "Deepest drop" is the lowest low after the candle that made the high, divided by that high. Under 5% off the high, and deepest drop under 15%, is "within 5% of the tape high." |
| Holders | Needs two chart points. Growth at or above 25% is growth. A fall of 15% or more is a fall. Anything between is "not a clear trend." If the token's latest holder count differs from the chart's last point by more than 5%, both numbers are printed. |

![Read-only wallet on the lobby](docs/screenshots/wallet-readonly.png)

![Verdict for the CLAUDIA live print](docs/screenshots/verdict-claudia.png)

![End card with the same verdict](docs/screenshots/verdict-end-card.png)

## What is working, and what is not

Working without a key:

- Lobby, mint form, three sample tapes, and saved live prints in `fixtures/live`
- Read-only Phantom/Solflare connect, SPL balance list, and a no-signature Blink
- Plain-English verdict on the page and on the end card
- Full reel: title, price, liquidity, holders, end card
- Scrub, play, pause, keyboard (space, arrows)
- WebM and MP4 export in Chrome, vertical and square
- Graceful errors for a bad mint

Working in code, not exercised here because no key was provided:

- Live token, pool, OHLCV, trades, holders, holder chart, liquidity events, and trending pools
- Rate-limit retry, in-memory cache, and warnings when holder or liquidity data is absent

Limits, on purpose:

- Liquidity event history from CoinGecko is only for PumpSwap and Meteora DAMM v2 on Solana, and only from May 2026. Other pools still show current reserve, with a note. The reel does not invent adds and pulls.
- Holder endpoints are beta and can be missing. That chapter is skipped rather than faked.
- Daily history stops after about 18 months of candles (three pages). A younger pool uses hourly candles.
- Square and vertical share one layout system. Very long symbols shrink to fit. The film does not draw remote token images, so a third-party logo cannot taint the canvas and break export.
- WebM files from `MediaRecorder` sometimes omit a duration header. They still decode. Prefer MP4 when Chrome offers it.
