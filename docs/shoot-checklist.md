# Screenshot + video shoot checklist — Solana Perp Risk Desk

**Status 2026-12-06: screenshots NOT taken yet, video NOT recorded.**
Local headless Chrome is blocked in this sandbox ("Hatch WebGL domain policy"),
so both steps need a real browser. This file is the runbook for that session.

## 1. Serve the app locally

```bash
cd ~/workspace/superteam/long-tail-trading
python3 -m http.server 8000
# open http://localhost:8000/
```

Verified 2026-12-06: `index.html`, `app.js` and `data/snapshot-derivatives.json`
all serve HTTP 200; the page's only external URL is the CoinGecko attribution
link (no external asset is fetched). Sections show LIVE when the CoinGecko API
answers, SNAPSHOT (timestamped 2026-12-06 02:38 UTC) when it doesn't.

## 2. Screenshots (save to `docs/screenshots/`, then link in README.md)

Browser window 1440×900 or wider. Numbers to check against the snapshot
before each capture (README "Verification" section has the reference values):

| File | What to capture | Check before shooting |
|---|---|---|
| `01-desk.png` | Full desk, funding table visible | 112 funding rows, SOL $59.09, Binance SOL funding −0.89%/8h |
| `02-extreme.png` | "Extreme funding only" filter ON, SOL rows | Toggle on, coin filter = SOL; OKX SOL funding −1.57%/8h visible |
| `03-calculator.png` | Risk cards + position-size calculator | Calculator filled: $10,000 account, 1% risk, entry $59.09, stop $56.47 → $100 at risk, 38.1679 SOL |
| `04-pulse.png` | Solana onchain pulse panel | 20 newest pools, Solscan links visible |
| `05-full.png` | Full-page capture | Whole page top to bottom, footer + "Data by CoinGecko API" visible |

Take 5 shots (4 minimum). After shooting, verify each number in the image
against `data/` snapshot values; re-shoot any shot whose numbers don't match.

## 3. Demo video (≤ 3 min, target 2:45)

- **Narration:** full script in `docs/demo-script.md` (~430 words, 6 sections
  with timestamps 0:00–0:20 / 0:20–0:50 / 0:50–1:40 / 1:40–2:10 / 2:10–2:40 /
  2:40–2:55). Record voiceover first, cut screen capture to it.
- **Footage order:** full desk slow scroll → market-context cards → funding
  table sorted by funding + extreme toggle + SOL filter + Export CSV click →
  SOL risk card + calculator with example inputs → onchain pulse + a Solscan
  link click + "Honest scope" note → footer/README close.
- **Before recording:** finalize every number in the script against the
  screenshots just taken (script is marked DRAFT for this reason).
- **Edit checklist:** no facecam needed; captions optional; end card shows
  repo link, live demo link, snapshot-data note; export ≤ 3:00.
- **Upload:** YouTube / Loom / X — public link, anyone with the link can view.
  Put the permanent link in `docs/submission.md` and the Superteam form.

## 4. Still blocked (needs a browser session — not this sandbox)

- [ ] GitHub repo `xuesong798/solana-perp-risk-desk` does not exist yet:
  connector `create_repository` fails with 403 "Resource not accessible by
  integration" (GitHub App token cannot create repos under a personal
  account); `gh` CLI is not logged in and starting `gh auth login` is not
  allowed. Create the repo in the browser, then the connector's `push-files`
  snapshot can upload the 17 UTF-8 files (334 KB total, no binaries).
- [ ] After repo creation, the Muse GitHub App must be installed on the new
  repo before the connector can push to it.
- [ ] Enable GitHub Pages (no Pages tool in the connector's MCP catalog) and
  verify `https://xuesong798.github.io/solana-perp-risk-desk/` opens with
  data (LIVE or SNAPSHOT badge, not an error page).
- [ ] Screenshots (section 2 above).
- [ ] Video (section 3 above).
- [ ] Superteam Earn submission (form text ready in `docs/submission.md`).
- [ ] Analyst key form https://tally.so/r/4arjxO by 2026-12-12 23:59 UTC —
  content ready in `docs/submission.md`, product does not depend on the key.
