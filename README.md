# Solana Perp Risk Desk

## New for the Perps and Prediction Markets hackathon (8 Dec 2026)

Built during the Solana Foundation **Perps and Prediction Markets** hackathon window (1–8 Dec 2026), on top of the desk below:

**Liquidation & funding-cost simulator** — pick direction, entry, leverage, margin and maintenance margin rate, and see the estimated liquidation price, how far it is from entry, what funding costs per 8 hours / day / 30 days, and how many normal days of SOL movement (30-day daily volatility) stand between you and liquidation, with a plain-language risk grade.

- Entry price auto-fills from the desk's SOL spot and the funding rate from the **median SOL funding across venues with open interest ≥ $10M** — the same data the table above shows, LIVE or timestamped SNAPSHOT, with the source printed under the inputs. Both stay editable; once you type your own number the desk stops overwriting it and labels it as your input.
- Isolated-margin approximation, formula printed on the page: long liquidation ≈ entry × (1 − 1/leverage) ÷ (1 − maintenance rate); short ≈ entry × (1 + 1/leverage) ÷ (1 + maintenance rate). Real venues use mark price, tiered maintenance margin and fees, so this is a planning estimate, not a venue quote — the page says so.
- Funding sign is handled honestly: longs pay when funding is positive, shorts pay when it is negative, and the simulator says "pay" or "receive" accordingly. In the 6 Dec snapshot the median SOL funding was deeply negative, so a long was being paid to hold — the simulator makes that carry visible in dollars per day and as a % of margin.
- Pure local maths, no backend, no key, no wallet. Verified 8 Dec 2026: syntax check plus unit tests of the simulator maths (long/short liquidation, funding pay/receive signs, volatility grading, auto-fill from spot + median funding, invalid-input handling).

The rest of the desk (market backdrop, funding & basis table, risk by coin, position-size calculator, Solana onchain pulse) was built 6 Dec 2026, also inside the 1–8 Dec window, for the Superteam × CoinGecko Long Tail hackathon Trading track.

**Track:** Trading & Financial Markets — Long Tail hackathon (Superteam × CoinGecko API), 1–15 Dec 2026
**What it is:** a risk desk for SOL, BTC and ETH perpetuals — funding rates, basis and open interest venue by venue, plus 30-day volatility and a position-size calculator — built on CoinGecko API data, with no backend, no build step and no API key required.

Perpetuals are where leverage lives, and where it blows up. When funding goes deeply negative on SOL while deeply positive on BTC, that is not a trade idea — it is a fact about positioning. This desk makes that fact visible before it unwinds.

> This is market data, not investment advice.

## Run it

```bash
# any static server works; e.g.
python3 -m http.server 8000
# open http://localhost:8000/
```

No install, no build, no environment variables. Open `index.html` and it works — live data when the CoinGecko API answers, the timestamped snapshot in `data/` when it doesn't (each section says LIVE or SNAPSHOT, with a timestamp).

## What judges see

1. **Market backdrop** — SOL/BTC/ETH price and 24h change, 30-day change, 30-day realized volatility (annualized) and drawdown from the 30-day high.
2. **Funding & basis table** — every SOL/BTC/ETH perpetual (112 venues in the 2026-12-06 snapshot), each with exchange, price, 24h change, basis $ and %, funding 8h and annualized, open interest and 24h volume, plus a signal flag. Filter by coin, search, sort any column, "only extreme funding" toggle, export CSV.
3. **Risk by coin** — per-coin cards: median funding (venues with OI ≥ $10M only), total open interest, total 24h volume, 30-day volatility and change, and a plain-language risk read computed from those numbers.
4. **Position-size calculator** — account size, risk per trade, entry and stop → dollars at risk, notional and size in SOL; suggested stop distance is 1× the SOL 30-day daily volatility. Pure local maths.
5. **Liquidation & funding-cost simulator** *(new 8 Dec 2026)* — direction, entry, leverage, margin, maintenance rate → estimated liquidation price, distance to liquidation in % and in daily-volatility units, funding cost per 8h/day/30d with pay/receive sign, and a risk grade. Entry and funding auto-fill from the desk data with sources labelled.
6. **Solana onchain pulse** — the 20 newest Solana pools, each linking to its pool account on Solscan. Context only, not a trading signal.

## How CoinGecko API is used

| Feature | Endpoint | Key needed? |
|---|---|---|
| Perpetual tickers (funding, basis, OI) | `GET /derivatives?per_page=250` | No — verified 2026-12-06 |
| SOL / BTC / ETH price | `GET /simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true` | No |
| 30-day daily closes | `GET /coins/{solana,bitcoin,ethereum}/market_chart?vs_currency=usd&days=30&interval=daily` | No |
| Newest Solana pools | `GET /onchain/networks/solana/new_pools?page=1` | No — verified 2026-12-06 |
| Pool detail / OHLCV / megafilter | `GET /onchain/networks/solana/pools/{address}[/ohlcv/day]`, `…/pools/megafilter` | **Yes** — 401 without a key |

Funding is shown as the raw 8h rate and annualized (×3 periods/day ×365, labelled as an assumption). Basis % is basis ÷ price. Volatility is computed from daily log returns (sample standard deviation × √365). Rate-limit behaviour: the app makes at most 6 calls per refresh, pauses 1.5 s between stages, and falls back per-section to the snapshot in `data/` on any 429/401/error. A snapshot is labelled with its fetch time; it is never presented as live.

**No key input exists in the app.** `.env.example` documents this; there is no `.env` in the repo and no key anywhere in it.

## How Solana is used

- **SOL is the desk's subject:** all 20 SOL perpetual venues are listed with funding, basis and open interest; SOL price and 30-day realized volatility (84.8% annualized in the snapshot) anchor the risk cards; the calculator prices positions in SOL.
- **Onchain data is real:** the pulse panel shows the 20 newest Solana pools from the CoinGecko onchain API (network `solana`, pool and token addresses), each linking to Solscan for onchain verification.
- No wallet connection, no transaction, no payment. The product reads public onchain and market data; it does not move money.

## Signal rules (transparent, on the page)

| Signal | Rule |
|---|---|
| Crowded short — shorts pay longs | Annualized funding < −20% |
| Crowded long — longs pay shorts | Annualized funding > +20% |
| Basis dislocation | \|Basis %\| > 0.5% |
| Thin venue | Open interest < $1M |

Snapshot calibration (2026-12-06 02:38 UTC, 112 venues): SOL median funding −960.6% annualized across 20 venues (total OI $3.18B, 24h volume $16.91B); BTC median +563.7% across 51 venues (OI $31.25B, volume $242.59B); ETH median −109.5% across 41 venues (OI $17.45B, volume $113.31B). The three majors were leaning in different directions on the same day — that divergence is the product's point. Median funding counts only venues with OI ≥ $10M so a tiny venue cannot skew the read.

## Honest scope — read this before judging

- Funding rates are **point-in-time snapshot values**; they reset every 8 hours and can flip sign between prints. The desk shows the fetch time on every section.
- Basis is measured against **CoinGecko's index price**, not a venue's own mark price.
- Pool-detail and OHLCV endpoints return **401 without an API key**, so this desk does **no pool-level backtesting**. A backtester that pretended otherwise would be fabricating results; the desk says so on the page instead.
- History covers only the **30-day daily closes of listed coins** (SOL, BTC, ETH). Dead tokens and dead pools are not in this history — the desk does not claim survivorship-bias-free backtests.
- The onchain pulse is **context, not a signal**: newborn pools are mostly noise.

## Screenshots

Real browser screenshots, taken 6 Dec 2026 in a real browser against the live
demo (snapshot data 2026-12-06 02:38 UTC — the live API was rate-limited during
the shoot, so the page shows its timestamped SNAPSHOT badge; numbers below are
the snapshot values). Shot list in `docs/demo-script.md`:

![01 — full desk, funding table visible](docs/screenshots/01-desk.png)
*01-desk.png — full desk. SOL $59.09, BTC $43,686, ETH $1,362.81; 112 of 112 venues.*

![02 — extreme funding only, SOL rows](docs/screenshots/02-extreme.png)
*02-extreme.png — SOL filter + "extreme funding only": 18 of 112 venues. OKX SOL-USDT-SWAP −1.5748%/8h, −1724.4% annualized.*

![03 — risk cards + position-size calculator](docs/screenshots/03-calculator.png)
*03-calculator.png — risk by coin (SOL median funding −960.6%/yr) and the calculator: $10,000 / 1% / $59.09 / $56.47 → $100.00 risk, $2,255.34 notional, 38.1679 SOL.*

![04 — Solana onchain pulse](docs/screenshots/04-pulse.png)
*04-pulse.png — 20 newest Solana pools, median liquidity $1,329.43, pool names linked to Solscan.*

![05 — full-page capture](docs/screenshots/05-full.png)
*05-full.png — full-page capture, header to footer.*

## Submission checklist

- [x] Real browser screenshots in `docs/screenshots/` (4–7, numbers verified against the snapshot).
- [ ] Demo video ≤ 3 min (YouTube / Loom / X, public link) — script in `docs/demo-script.md`.
- [ ] Public GitHub repo with this content (no keys — check `git log` and `.env`).
- [ ] Live demo link (GitHub Pages from this repo, or any static host).
- [ ] Fill in the Superteam Earn form: live link, repo link, video link, "How CoinGecko API is used", "How Solana is used" (both sections above, copy-ready in `docs/submission.md`).
- [ ] Attribution: "Data by CoinGecko API" is shown on the page.

## Files

```
index.html                  the app (no framework)
app.js                      fetch, normalize, render, calculator, CSV export
styles.css                  dark theme, no external assets
data/snapshot-derivatives.json   trimmed 2026-12-06 snapshot: 250 tickers (timestamped)
data/snapshot-prices.json        trimmed 2026-12-06 snapshot: SOL/BTC/ETH prices
data/snapshot-vol.json           trimmed 2026-12-06 snapshot: 30d closes + computed vol
data/snapshot-pools.json         trimmed 2026-12-06 snapshot: 20 newest pools
data/raw/                   full untrimmed API responses (audit trail)
.env.example                no-key documentation (no real key)
docs/demo-script.md         3-minute demo video script + shot list
docs/submission.md          copy-ready submission form text + Analyst key form content
```

## Verification (local, 2026-12-06)

- `node --check app.js` passes.
- Rendered in jsdom in two modes: live API failing (all sections SNAPSHOT) and live API answering (all sections LIVE). Both render 112 funding rows, 20 pool rows, 3 risk cards, 0 window errors.
- Numbers spot-checked against the snapshot: SOL $59.09 (+6.55% 24h, −34.5% 30d, 84.8% ann. vol); Binance SOL funding −0.89%/8h; OKX SOL funding −1.57%/8h; calculator $10,000 × 1% risk, entry $59.09, stop $56.47 → $100 at risk, 38.1679 SOL, $2,255.34 notional.
- Real-browser screenshots were taken in a real (cloud) browser against the live demo and saved as print-to-PDF, then converted to PNG: the local headless Chrome (`/opt/meta-chromium/chrome`) refuses to start in this sandbox ("Hatch WebGL domain policy is required for browser startup"), and the browser's screenshot tool cannot save files directly. See `docs/screenshots/`.

## Attribution

Data by [CoinGecko API](https://www.coingecko.com/en/api). Built 6 Dec 2026 for the Long Tail hackathon.
