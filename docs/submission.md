# Submission draft — Long Tail, Trading & Financial Markets track

**Status 2026-12-06: product build in progress. Do not submit yet until the links below are real.** Fill in the three links first (GitHub repo, live demo, video), then paste the blocks below into the Superteam Earn form. Check the live listing once more before submitting — fields and wording can change.

## Form fields (draft)

- **Project name:** Solana Perp Risk Desk
- **Track:** Trading & Financial Markets
- **Live app / demo link:** TODO — GitHub Pages URL (or other static host).
- **Public GitHub repo:** TODO — https://github.com/xuesong798/solana-perp-risk-desk (repo does not exist yet — create it under the verified GitHub account xuesong798, enable Pages, then fill in).
- **Demo video (≤ 3 min):** TODO — script in `docs/demo-script.md`; re-upload to YouTube / Loom / X before submitting and use a permanent public link.
- **Screenshots:** `docs/screenshots/` — real browser captures against the local build.
- **Team:** Xuesong Xue (@Xuesongpvgb on X) — solo

## Analyst key — access form (NOT submitted; content ready only)

Form: https://tally.so/r/4arjxO — deadline **2026-12-12 23:59 UTC**. Filling it needs a browser. Content ready to paste:
- Email: xuesong072@gmail.com
- Name: Xuesong Xue
- X: @Xuesongpvgb
- Location: Hong Kong (per Superteam Earn profile)
- Superteam Earn profile: https://superteam.fun/earn/t/Xuesongpvgb
- GitHub profile: https://github.com/xuesong798 (repo link once created)
- Project: Solana Perp Risk Desk — Trading & Financial Markets track, Long Tail hackathon
- Why the key helps: the product ships working without a key; an Analyst key would unlock trending pools (`/onchain/networks/solana/trending_pools`) and pool OHLCV (`/onchain/networks/solana/pools/{address}/ohlcv/day`, both 401 without a key) for a pool-level backtest extension.
The key is emailed after submitting the form. It is optional for submission.

## How CoinGecko API is used (paste)

The product is driven by the CoinGecko API. It fetches perpetual tickers across
venues (`GET /derivatives?per_page=250` — funding rate, basis, open interest,
24h volume, all without an API key), SOL/BTC/ETH prices (`GET /simple/price`),
30-day daily closes (`GET /coins/{id}/market_chart?days=30&interval=daily`,
from which 30-day change, drawdown and realized volatility are computed) and
the newest Solana pools (`GET /onchain/networks/solana/new_pools`) — all without
a key. Funding rates are shown as the raw 8h rate and annualized (×3 per day
×365, labelled as an assumption); basis % is computed as basis ÷ price. A
snapshot taken 2026-12-06 ships in `data/` with its fetch timestamp; any section
that cannot reach the live API says SNAPSHOT instead of showing invented
numbers. An optional user-supplied key unlocks nothing in the current build —
pool detail and OHLCV return 401 without one, so the product does not pretend
to backtest at pool level.

## How Solana is used (paste)

The desk is built around SOL: every SOL perpetual across 20 venues is listed
with its funding rate, basis and open interest, SOL price and 30-day realized
volatility (84.8% annualized in the snapshot) anchor the risk cards, and the
onchain pulse panel shows the 20 newest real Solana pools from the CoinGecko
onchain API (network `solana`, with pool and token addresses), each linking to
its pool account on Solscan for onchain verification. The position-size
calculator prices positions in SOL. The product reads public onchain and market
data; it does not connect a wallet, sign a transaction or move money.

## Pre-submit checks

- [ ] Repo is public and contains no API key (`git log --all -p | grep -i "cg-"` empty; no `.env` file).
- [ ] Live demo link opens and shows data (LIVE or SNAPSHOT badge, not an error page).
- [ ] Video is ≤ 3 minutes and viewable by anyone with the link.
- [ ] README has setup steps, `.env.example`, "How CoinGecko API is used",
      "How Solana is used", and 2–4 screenshots.
- [ ] "Data by CoinGecko API" appears wherever data is shown.
- [ ] Deadline: 2026-12-15 23:59 UTC. Results: 2026-12-22.
