# Demo video script — 3 minutes max (target 2:45)

**Status: FINAL — numbers verified against the screenshots, recorded 2026-12-06.**
Narration files in `docs/video/` (seg1–seg6.mp3), assembled video `demo-video.mp4`.
Record in a real browser against the local build (`python3 -m http.server`) or
the live demo. No facecam needed; voiceover + screen capture is enough.

## Narration (English, ~430 words, ~2:45 at normal pace)

### 0:00–0:20 — Hook
> "Perpetual futures are where Solana traders actually live — and the funding
> rate is the price of staying there. This desk watches funding, basis and open
> interest across every venue that lists SOL, with real data from the CoinGecko
> API, and tells you plainly when the crowd is leaning too far one way."

*Shot: full desk, scroll slowly from the header to the funding table.*

### 0:20–0:50 — Market context
> "First, context. Solana is at $59, up about 7% in 24 hours — but down 34% over
> the last 30 days, with annualized volatility near 85%. Bitcoin and Ethereum
> are down 42 and 39% over the same stretch. This is the market the funding
> rates below are being paid in."

*Shot: market-context cards; point at SOL's 30-day change and volatility.*

### 0:50–1:40 — The funding table
> "Here are the SOL perpetuals — 20 venues. Binance: funding minus 0.89% per
> eight hours. OKX: minus 1.6%. Annualized, shorts are paying longs hundreds of
> percent a year to stay short. That is not a trade idea — it is a fact about
> positioning, and the desk flags it as crowded short. Sort by funding, filter
> to extremes only, or search any venue. Every row also shows basis, open
> interest and 24-hour volume, and the whole table exports as CSV."

*Shot: funding table sorted by funding rate; toggle "extreme funding only";
click into the SOL filter; click Export CSV.*

### 1:40–2:10 — Risk cards and the calculator
> "Per coin, the desk totals it up: median funding across the big venues, total
> open interest, total volume — and the risk read in plain words. And before
> you put on a position, the calculator sizes it from your account, your risk
> per trade and your stop. The suggested stop comes from the real 30-day daily
> volatility, not a guess."

*Shot: SOL risk card; the position-size calculator with example inputs filled.*

### 2:10–2:40 — Onchain pulse and the honest limit
> "Finally, the Solana onchain pulse: the 20 newest Solana pools, each linked to
> Solscan — context for what fresh onchain activity looks like right now. And
> one honest limit: pool detail and OHLCV need an API key, so this desk does
> not pretend to backtest at pool level. The numbers it shows are the numbers
> CoinGecko returns, live or from a timestamped snapshot — never invented."

*Shot: onchain pulse panel; click a Solscan link; the "Honest scope" note.*

### 2:40–2:55 — Close
> "Solana Perp Risk Desk. Static site, no backend, no key required. Links are in
> the description — repo, live demo, and the snapshot data behind every number."

*Shot: footer / README on screen. End.*

## Shot checklist (for the README screenshots too)

1. `01-desk.png` — full desk, funding table visible.
2. `02-extreme.png` — "extreme funding only" filter on, SOL rows.
3. `03-calculator.png` — risk cards + position-size calculator.
4. `04-pulse.png` — Solana onchain pulse panel.
5. `05-full.png` — full-page capture.

Save under `docs/screenshots/` and link them in README.md before submitting.
