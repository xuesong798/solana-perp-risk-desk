"use strict";
/* Solana Perp Risk Desk — no framework, no key, no external assets.
   Data flow: on load (and on Refresh) the desk tries the CoinGecko live API
   first, one stage at a time, 1.5s apart. Any stage whose live call fails
   falls back to the timestamped snapshot in data/ — per stage, never
   invented numbers. Four endpoint stages per refresh:
     1. GET /derivatives?per_page=250
     2. GET /simple/price (SOL/BTC/ETH)
     3. GET /coins/{id}/market_chart (once per coin: SOL, BTC, ETH)
     4. GET /onchain/networks/solana/new_pools?page=1
   A stage is LIVE only when its live call succeeded; otherwise SNAPSHOT. */
var API = "https://api.coingecko.com/api/v3";
var COINS = ["solana", "bitcoin", "ethereum"];
var COIN_LABEL = { solana: "SOL", bitcoin: "BTC", ethereum: "ETH" };
var SLEEP_MS = 1500;

var state = {
  deriv: { rows: [], live: false, at: null },
  prices: { data: null, live: false, at: null },
  vol: { data: null, live: false, at: null },
  pools: { rows: [], live: false, at: null },
  refreshing: false
};

/* ---------- helpers ---------- */
function $(id) { return document.getElementById(id); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function num(v) { var n = Number(v); return Number.isFinite(n) ? n : null; }
function median(arr) {
  if (!arr.length) return null;
  var s = arr.slice().sort(function (a, b) { return a - b; });
  var m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function fmtUSD(n, dp) {
  if (n === null || n === undefined) return "—";
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: dp === undefined ? 2 : dp, maximumFractionDigits: dp === undefined ? 2 : dp });
}
function fmtCompact(n) {
  if (n === null || n === undefined) return "—";
  var a = Math.abs(n);
  if (a >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return "$" + (n / 1e3).toFixed(2) + "K";
  return fmtUSD(n, 2);
}
function fmtPct(n, dp) {
  if (n === null || n === undefined) return "—";
  var d = dp === undefined ? 2 : dp;
  return (n >= 0 ? "+" : "") + n.toFixed(d) + "%";
}
function pctClass(n) { return n === null || n === undefined ? "" : (n >= 0 ? "up" : "down"); }
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/* Snapshot fetched_at is shown as recorded. If it parses as a date, show it
   as UTC; if it is malformed (some snapshots carry a garbled string), show
   the raw value rather than inventing a time. */
function fmtTime(raw) {
  if (!raw) return "time not recorded";
  var t = Date.parse(raw);
  if (Number.isNaN(t)) return String(raw);
  var d = new Date(t);
  return d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}
function fmtLocal(d) {
  return d.toLocaleString("en-GB", { hour12: false }).replace(",", "");
}
function setBadge(el, live, at) {
  el.textContent = live ? "LIVE" : "SNAPSHOT";
  el.className = "badge " + (live ? "live" : "snap");
  el.title = (live ? "Live from CoinGecko API" : "Snapshot from data/") + " · " + fmtTime(at);
}
function ageLabel(iso) {
  var t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  var mins = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (mins < 1) return "< 1 min";
  if (mins < 60) return mins + " min";
  var h = Math.floor(mins / 60);
  if (h < 24) return h + "h " + (mins % 60) + "m";
  return Math.floor(h / 24) + "d " + (h % 24) + "h";
}

async function fetchJSON(url, timeoutMs) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000);
  try {
    var res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status + " from " + url);
    return await res.json();
  } finally { clearTimeout(timer); }
}
async function loadSnapshot(path) {
  var res = await fetch(path);
  if (!res.ok) throw new Error("HTTP " + res.status + " loading " + path);
  return await res.json();
}

/* ---------- vol stats from daily closes ---------- */
function volStatsFromCloses(closes) {
  if (!closes || closes.length < 2) return null;
  var first = closes[0], last = closes[closes.length - 1];
  var high = Math.max.apply(null, closes);
  var rets = [];
  for (var i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
  }
  if (rets.length < 2) return null;
  var mean = rets.reduce(function (a, b) { return a + b; }, 0) / rets.length;
  var variance = rets.reduce(function (a, r) { return a + (r - mean) * (r - mean); }, 0) / (rets.length - 1);
  var daily = Math.sqrt(variance);
  return {
    first: first, last: last,
    change_30d_pct: (last / first - 1) * 100,
    drawdown_from_high_pct: (last / high - 1) * 100,
    daily_vol_pct: daily * 100,
    annualized_vol_pct: daily * Math.sqrt(365) * 100
  };
}

/* ---------- refresh: live first, snapshot per stage ---------- */
async function refresh() {
  if (state.refreshing) return;
  state.refreshing = true;
  var btn = $("refresh-btn");
  btn.disabled = true;
  btn.textContent = "Refreshing…";
  try {
    /* Stage 1 — derivatives (250 rows). */
    try {
      var d = await fetchJSON(API + "/derivatives?per_page=250");
      state.deriv = { rows: normalizeDeriv(d), live: true, at: new Date().toISOString() };
    } catch (e) {
      var sd = await loadSnapshot("data/snapshot-derivatives.json");
      state.deriv = { rows: normalizeDeriv(sd.tickers || sd), live: false, at: sd.fetched_at || null };
    }
    await sleep(SLEEP_MS);
    /* Stage 2 — spot prices. */
    try {
      var p = await fetchJSON(API + "/simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true");
      state.prices = { data: p, live: true, at: new Date().toISOString() };
    } catch (e) {
      var sp = await loadSnapshot("data/snapshot-prices.json");
      state.prices = { data: sp.prices, live: false, at: sp.fetched_at || null };
    }
    await sleep(SLEEP_MS);
    /* Stage 3 — 30-day daily closes, one call per coin. */
    var volLive = {}, volOk = true;
    for (var i = 0; i < COINS.length; i++) {
      try {
        var mc = await fetchJSON(API + "/coins/" + COINS[i] + "/market_chart?vs_currency=usd&days=30&interval=daily");
        var closes = (mc.prices || []).map(function (pt) { return pt[1]; });
        var stats = volStatsFromCloses(closes);
        if (!stats) throw new Error("too few closes for " + COINS[i]);
        volLive[COIN_LABEL[COINS[i]]] = stats;
      } catch (e) { volOk = false; break; }
      if (i < COINS.length - 1) await sleep(SLEEP_MS);
    }
    if (volOk) {
      state.vol = { data: volLive, live: true, at: new Date().toISOString() };
    } else {
      var sv = await loadSnapshot("data/snapshot-vol.json");
      var clean = {};
      Object.keys(sv.coins || {}).forEach(function (k) {
        var c = sv.coins[k];
        clean[k] = {
          first: c.first, last: c.last,
          change_30d_pct: c.change_30d_pct,
          drawdown_from_high_pct: c.drawdown_from_high_pct,
          daily_vol_pct: c.daily_vol_pct,
          annualized_vol_pct: c.annualized_vol_pct
        };
      });
      state.vol = { data: clean, live: false, at: sv.fetched_at || null };
    }
    await sleep(SLEEP_MS);
    /* Stage 4 — newest Solana pools. */
    try {
      var pl = await fetchJSON(API + "/onchain/networks/solana/new_pools?page=1");
      state.pools = { rows: normalizePools(pl.data || pl), live: true, at: new Date().toISOString() };
    } catch (e) {
      var spl = await loadSnapshot("data/snapshot-pools.json");
      state.pools = { rows: normalizePools(spl.pools || []), live: false, at: spl.fetched_at || null };
    }
  } finally {
    renderAll();
    $("updated").textContent = "Last refresh: " + fmtLocal(new Date());
    btn.disabled = false;
    btn.textContent = "Refresh live data";
    state.refreshing = false;
  }
}

/* ---------- normalizers ---------- */
function normalizeDeriv(tickers) {
  return (tickers || [])
    .filter(function (t) {
      return (t.contract_type === "perpetual" || !t.contract_type) &&
        (t.coin_id === "solana" || t.coin_id === "bitcoin" || t.coin_id === "ethereum");
    })
    .map(function (t) {
      var price = num(t.price);
      var basis = num(t.basis);
      var funding = num(t.funding_rate);
      return {
        market: t.market || "—", symbol: t.symbol || "—", coin: t.coin_id,
        price: price, chg24: num(t.price_percentage_change_24h),
        basis: basis,
        basisPct: (basis !== null && price) ? (basis / price) * 100 : null,
        funding: funding,
        fundingAnn: funding !== null ? funding * 3 * 365 * 100 : null, /* % p.a., 8h periods */
        oi: num(t.open_interest), vol: num(t.volume_24h)
      };
    });
}
function normalizePools(pools) {
  return (pools || []).map(function (p) {
    var a = p.attributes || p;
    var rel = p.relationships || {};
    var volUsd = a.volume_usd || {};
    var chg = a.price_change_percentage || {};
    var dexRel = rel.dex && rel.dex.data ? rel.dex.data.id : null;
    return {
      name: a.name || "—",
      dex: a.dex || p.dex || dexRel || "—",
      address: p.address || a.address || "",
      created_at: a.created_at || p.created_at || a.pool_created_at || null,
      reserve: num(a.reserve_in_usd !== undefined ? a.reserve_in_usd : (a.reserve_usd !== undefined ? a.reserve_usd : p.reserve_usd)),
      fdv: num(a.fdv_usd !== undefined ? a.fdv_usd : p.fdv_usd),
      vol24: num(volUsd.h24 !== undefined ? volUsd.h24 : (a.volume_usd_h24 !== undefined ? a.volume_usd_h24 : (p.vol_h24_usd !== undefined ? p.vol_h24_usd : a.vol_h24_usd))),
      chg24: num(chg.h24 !== undefined ? chg.h24 : (a.price_change_percentage_h24 !== undefined ? a.price_change_percentage_h24 : p.chg_h24))
    };
  });
}

/* ---------- signals ---------- */
function signalsFor(r) {
  var s = [];
  if (r.fundingAnn !== null && r.fundingAnn < -20) s.push({ cls: "short", text: "Crowded short — shorts pay longs" });
  if (r.fundingAnn !== null && r.fundingAnn > 20) s.push({ cls: "long", text: "Crowded long — longs pay shorts" });
  if (r.basisPct !== null && Math.abs(r.basisPct) > 0.5) s.push({ cls: "basis", text: "Basis dislocation" });
  if (r.oi !== null && r.oi < 1e6) s.push({ cls: "thin", text: "Thin venue" });
  return s;
}

/* ---------- render: market backdrop ---------- */
function renderMarket() {
  var live = state.prices.live && state.vol.live;
  setBadge($("market-badge"), live, live ? state.prices.at : (state.prices.live ? state.vol.at : state.prices.at));
  var asof = [];
  asof.push("Spot: " + (state.prices.live ? "LIVE" : "SNAPSHOT") + " " + fmtTime(state.prices.at));
  asof.push("30d history: " + (state.vol.live ? "LIVE" : "SNAPSHOT") + " " + fmtTime(state.vol.at));
  $("market-asof").textContent = "· " + asof.join(" · ");
  COINS.forEach(function (coin) {
    var L = COIN_LABEL[coin].toLowerCase();
    var pr = state.prices.data ? state.prices.data[coin] : null;
    var v = state.vol.data ? state.vol.data[COIN_LABEL[coin]] : null;
    $("m-" + L + "-price").textContent = pr ? fmtUSD(pr.usd) : "—";
    var sub = [];
    if (pr && pr.usd_24h_change !== undefined && pr.usd_24h_change !== null)
      sub.push('<span class="' + pctClass(pr.usd_24h_change) + '">' + fmtPct(pr.usd_24h_change) + " 24h</span>");
    if (v) {
      sub.push('<span class="' + pctClass(v.change_30d_pct) + '">' + fmtPct(v.change_30d_pct, 1) + " · 30d</span>");
      sub.push("Ann. vol " + v.annualized_vol_pct.toFixed(1) + "%");
      sub.push("Drawdown from 30d high " + fmtPct(v.drawdown_from_high_pct, 1));
    }
    $("m-" + L + "-sub").innerHTML = sub.length ? sub.join(" · ") : "—";
  });
}

/* ---------- render: funding table ---------- */
var derivUI = { coin: "all", q: "", extreme: false, sortKey: "oi", sortDir: -1 };
function filteredDeriv() {
  var rows = state.deriv.rows.filter(function (r) {
    if (derivUI.coin !== "all" && r.coin !== derivUI.coin) return false;
    if (derivUI.extreme && !(r.fundingAnn !== null && Math.abs(r.fundingAnn) > 20)) return false;
    if (derivUI.q) {
      var q = derivUI.q.toLowerCase();
      if (r.market.toLowerCase().indexOf(q) < 0 && r.symbol.toLowerCase().indexOf(q) < 0) return false;
    }
    return true;
  });
  var k = derivUI.sortKey, dir = derivUI.sortDir;
  rows.sort(function (a, b) {
    var va, vb;
    if (k === "signals") {
      va = signalsFor(a).map(function (s) { return s.text; }).join(", ");
      vb = signalsFor(b).map(function (s) { return s.text; }).join(", ");
      return va.localeCompare(vb) * dir;
    }
    va = a[k]; vb = b[k];
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    if (typeof va === "string") return va.localeCompare(vb) * dir;
    return (va - vb) * dir;
  });
  return rows;
}
function renderDeriv() {
  setBadge($("deriv-badge"), state.deriv.live, state.deriv.at);
  $("deriv-asof").textContent = "· " + state.deriv.rows.length + " SOL/BTC/ETH perpetual venues · as of " + fmtTime(state.deriv.at);
  var rows = filteredDeriv();
  $("deriv-count").textContent = "Showing " + rows.length + " of " + state.deriv.rows.length + " venues";
  var html = rows.map(function (r) {
    var sigs = signalsFor(r);
    var sigHtml = sigs.length
      ? sigs.map(function (s) { return '<span class="sig ' + s.cls + '">' + esc(s.text) + "</span>"; }).join("")
      : '<span class="faint">—</span>';
    return "<tr><td>" + esc(r.market) + "</td><td>" + esc(r.symbol) +
      ' <span class="faint">' + COIN_LABEL[r.coin] + "</span></td>" +
      '<td class="num">' + fmtUSD(r.price) + "</td>" +
      '<td class="num ' + pctClass(r.chg24) + '">' + fmtPct(r.chg24) + "</td>" +
      '<td class="num">' + (r.basis === null ? "—" : (r.basis >= 0 ? "+" : "") + "$" + Math.abs(r.basis).toFixed(4)) + "</td>" +
      '<td class="num ' + pctClass(r.basisPct) + '">' + fmtPct(r.basisPct, 3) + "</td>" +
      '<td class="num ' + pctClass(r.funding !== null ? r.funding * 100 : null) + '">' + (r.funding === null ? "—" : fmtPct(r.funding * 100, 4)) + "</td>" +
      '<td class="num ' + pctClass(r.fundingAnn) + '">' + fmtPct(r.fundingAnn, 1) + "</td>" +
      '<td class="num">' + fmtCompact(r.oi) + "</td>" +
      '<td class="num">' + fmtCompact(r.vol) + "</td>" +
      "<td>" + sigHtml + "</td></tr>";
  }).join("");
  $("deriv-body").innerHTML = html || '<tr><td colspan="11" class="muted">No venues match the current filters.</td></tr>';
  document.querySelectorAll("#deriv-head th").forEach(function (th) {
    var k = th.getAttribute("data-key");
    th.classList.toggle("sorted", k === derivUI.sortKey);
    th.textContent = th.textContent.replace(/ [▲▼]$/, "") + (k === derivUI.sortKey ? (derivUI.sortDir === 1 ? " ▲" : " ▼") : "");
  });
}
function exportCSV() {
  var rows = filteredDeriv();
  var head = ["exchange", "coin", "contract", "price_usd", "chg_24h_pct", "basis_usd", "basis_pct", "funding_8h_pct", "funding_annualised_pct", "open_interest_usd", "volume_24h_usd", "signals"];
  function cell(v) {
    if (v === null || v === undefined) return "";
    var s = String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  var lines = [head.join(",")];
  rows.forEach(function (r) {
    lines.push([
      r.market, COIN_LABEL[r.coin], r.symbol, r.price, r.chg24, r.basis, r.basisPct,
      r.funding !== null ? r.funding * 100 : null,
      r.fundingAnn, r.oi, r.vol,
      signalsFor(r).map(function (s) { return s.text; }).join("; ")
    ].map(cell).join(","));
  });
  var blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "solana-perp-risk-desk.csv";
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- render: risk by coin ---------- */
function riskReading(coin, medAnn, annVol, chg30) {
  var parts = [];
  if (medAnn === null) {
    parts.push("No venue with open interest ≥ $10M reported a funding rate.");
  } else if (medAnn < -20) {
    parts.push("Funding deeply negative — shorts are paying longs.");
  } else if (medAnn > 20) {
    parts.push("Funding deeply positive — longs are paying shorts.");
  } else {
    parts.push("Funding near neutral — no strong crowd lean.");
  }
  if (annVol !== null && annVol > 80) parts.push("Annualised 30-day volatility above 80% — swings are large in both directions.");
  else if (annVol !== null && annVol < 40) parts.push("Annualised 30-day volatility below 40% — relatively calm for crypto.");
  if (chg30 !== null && chg30 <= -30) parts.push("Down more than 30% over 30 days — the trend is firmly down.");
  else if (chg30 !== null && chg30 >= 20) parts.push("Up more than 20% over 30 days — momentum is with the longs.");
  return parts.join(" ");
}
function renderRisk() {
  var live = state.deriv.live && state.vol.live;
  setBadge($("risk-badge"), live, live ? state.deriv.at : state.vol.at);
  $("risk-asof").textContent = "· funding/OI as of " + fmtTime(state.deriv.at) + " · 30d stats as of " + fmtTime(state.vol.at);
  $("risk-cards").innerHTML = COINS.map(function (coin) {
    var L = COIN_LABEL[coin];
    var rows = state.deriv.rows.filter(function (r) { return r.coin === coin; });
    var big = rows.filter(function (r) { return r.oi !== null && r.oi >= 1e7 && r.fundingAnn !== null; });
    var medAnn = median(big.map(function (r) { return r.fundingAnn; }));
    var totOI = rows.reduce(function (a, r) { return a + (r.oi || 0); }, 0);
    var totVol = rows.reduce(function (a, r) { return a + (r.vol || 0); }, 0);
    var v = state.vol.data ? state.vol.data[L] : null;
    var annVol = v ? v.annualized_vol_pct : null;
    var chg30 = v ? v.change_30d_pct : null;
    return '<div class="risk-card"><h3>' + L + ' <span class="faint">· ' + rows.length + ' venues</span></h3>' +
      '<div class="row"><span>Median funding (ann., OI ≥ $10M)</span><span class="' + pctClass(medAnn) + '">' + fmtPct(medAnn, 1) + "</span></div>" +
      '<div class="row"><span>Total open interest</span><span>' + fmtCompact(totOI) + "</span></div>" +
      '<div class="row"><span>Total volume 24h</span><span>' + fmtCompact(totVol) + "</span></div>" +
      '<div class="row"><span>30d volatility (ann.)</span><span>' + (annVol === null ? "—" : annVol.toFixed(1) + "%") + "</span></div>" +
      '<div class="row"><span>30d change</span><span class="' + pctClass(chg30) + '">' + fmtPct(chg30, 1) + "</span></div>" +
      '<p class="read">' + esc(riskReading(coin, medAnn, annVol, chg30)) + "</p></div>";
  }).join("");
}

/* ---------- calculator ---------- */
function renderCalc() {
  var account = num($("calc-account").value);
  var riskPct = num($("calc-risk").value);
  var entry = num($("calc-entry").value);
  var stop = num($("calc-stop").value);
  var ok = account !== null && account > 0 && riskPct !== null && riskPct > 0 &&
    entry !== null && entry > 0 && stop !== null && stop > 0 && stop !== entry;
  if (!ok) {
    $("calc-risk-usd").textContent = "—";
    $("calc-notional").textContent = "—";
    $("calc-qty").textContent = "—";
  } else {
    var riskUsd = account * riskPct / 100;
    var qty = riskUsd / Math.abs(entry - stop);
    $("calc-risk-usd").textContent = fmtUSD(riskUsd);
    $("calc-notional").textContent = fmtUSD(qty * entry);
    $("calc-qty").textContent = qty.toLocaleString("en-US", { maximumFractionDigits: 4 }) + " SOL";
  }
  var v = state.vol.data ? state.vol.data.SOL : null;
  if (v && entry !== null && entry > 0) {
    var dist = entry * v.daily_vol_pct / 100;
    $("calc-stopdist").textContent = fmtUSD(dist);
    $("calc-stopdist-d").textContent = "1× SOL 30-day daily volatility (" + v.daily_vol_pct.toFixed(2) + "% of entry)";
  } else if (v) {
    $("calc-stopdist").textContent = "—";
    $("calc-stopdist-d").textContent = "1× SOL 30-day daily volatility (" + v.daily_vol_pct.toFixed(2) + "%) — enter a price";
  } else {
    $("calc-stopdist").textContent = "—";
    $("calc-stopdist-d").textContent = "1× SOL 30-day daily volatility — no vol data";
  }
}


/* ---------- liquidation & funding-cost simulator (added 8 Dec 2026) ---------- */
/* Isolated-margin approximation. Long: entry*(1-1/lev)/(1-mmr);
   short: entry*(1+1/lev)/(1+mmr). Funding cost assumes a constant rate. */
var liqTouched = { entry: false, funding: false };
function medianSolFunding8hPct() {
  var big = state.deriv.rows.filter(function (r) {
    return r.coin === "solana" && r.oi !== null && r.oi >= 1e7 && r.funding !== null;
  });
  var m = median(big.map(function (r) { return r.funding; }));
  return m === null ? null : m * 100; /* fraction -> % per 8h */
}
function liqAutoFill() {
  var notes = [];
  var spot = state.prices.data && state.prices.data.solana ? num(state.prices.data.solana.usd) : null;
  if (!liqTouched.entry && spot !== null && spot > 0) {
    $("liq-entry").value = spot;
    notes.push("entry = SOL spot " + fmtUSD(spot) + " (" + (state.prices.live ? "LIVE" : "SNAPSHOT") + " " + fmtTime(state.prices.at) + ")");
  } else if (liqTouched.entry) {
    notes.push("entry = your input");
  }
  var med = medianSolFunding8hPct();
  if (!liqTouched.funding && med !== null) {
    $("liq-funding").value = med.toFixed(4);
    notes.push("funding = median SOL funding, venues with OI ≥ $10M (" + (state.deriv.live ? "LIVE" : "SNAPSHOT") + " " + fmtTime(state.deriv.at) + ")");
  } else if (liqTouched.funding) {
    notes.push("funding = your input");
  }
  if (notes.length) $("liq-source").textContent = "Sources: " + notes.join(" · ") + ". Both stay editable.";
}
function renderLiq() {
  liqAutoFill();
  var dir = $("liq-dir").value;
  var entry = num($("liq-entry").value);
  var lev = num($("liq-lev").value);
  var margin = num($("liq-margin").value);
  var mmr = num($("liq-mmr").value);
  var fundingPct = num($("liq-funding").value);
  var ok = entry !== null && entry > 0 && lev !== null && lev >= 1 &&
    margin !== null && margin > 0 && mmr !== null && mmr >= 0 && mmr < 100 &&
    fundingPct !== null;
  var ids = ["liq-price", "liq-notional", "liq-fund-day", "liq-grade"];
  if (!ok) {
    ids.forEach(function (id) { $(id).textContent = "—"; });
    $("liq-dist").textContent = "check inputs (leverage ≥ 1, margin > 0)";
    $("liq-qty").textContent = "—";
    $("liq-fund-detail").textContent = "—";
    $("liq-grade-d").textContent = "—";
    $("liq-read").textContent = "";
    return;
  }
  var mmrFrac = mmr / 100;
  var liq = dir === "long"
    ? entry * (1 - 1 / lev) / (1 - mmrFrac)
    : entry * (1 + 1 / lev) / (1 + mmrFrac);
  var distPct = Math.abs(liq - entry) / entry * 100;
  var notional = margin * lev;
  var qty = notional / entry;
  /* Positive cost = you pay. Longs pay when funding > 0; shorts pay when < 0. */
  var cost8h = notional * (fundingPct / 100) * (dir === "long" ? 1 : -1);
  var costDay = cost8h * 3;
  var cost30 = costDay * 30;
  function costLabel(c) {
    if (Math.abs(c) < 0.005) return "$0.00";
    return (c > 0 ? "pay " : "receive ") + fmtUSD(Math.abs(c));
  }
  $("liq-price").textContent = fmtUSD(liq);
  $("liq-dist").textContent = distPct.toFixed(2) + "% " + (dir === "long" ? "below" : "above") + " entry";
  $("liq-notional").textContent = fmtUSD(notional);
  $("liq-qty").textContent = qty.toLocaleString("en-US", { maximumFractionDigits: 4 }) + " SOL · max loss ≈ margin " + fmtUSD(margin);
  $("liq-fund-day").textContent = costLabel(costDay);
  $("liq-fund-detail").textContent = costLabel(cost8h) + " / 8h · " + costLabel(cost30) + " / 30 days at this rate";
  var v = state.vol.data ? state.vol.data.SOL : null;
  var grade, gradeD, read;
  if (v && v.daily_vol_pct > 0) {
    var sigmas = distPct / v.daily_vol_pct;
    if (sigmas < 1) { grade = "Extreme"; }
    else if (sigmas < 2) { grade = "High"; }
    else if (sigmas < 3.5) { grade = "Medium"; }
    else { grade = "Lower"; }
    gradeD = sigmas.toFixed(2) + "× SOL daily volatility (" + v.daily_vol_pct.toFixed(2) + "%, 30d)";
    read = "A " + distPct.toFixed(1) + "% move " + (dir === "long" ? "down" : "up") +
      " liquidates this position — about " + sigmas.toFixed(1) +
      " normal days of SOL movement. Funding at this rate " +
      (costDay > 0 ? "costs " + fmtUSD(costDay) + " a day (" + (costDay / margin * 100).toFixed(2) + "% of margin daily)"
        : costDay < 0 ? "pays you " + fmtUSD(-costDay) + " a day while it lasts"
        : "is flat") + ".";
  } else {
    grade = "—";
    gradeD = "no SOL volatility data yet";
    read = "A " + distPct.toFixed(1) + "% move " + (dir === "long" ? "down" : "up") + " liquidates this position.";
  }
  $("liq-grade").textContent = grade;
  $("liq-grade").className = "n grade-" + grade.toLowerCase();
  $("liq-grade-d").textContent = gradeD;
  $("liq-read").textContent = read;
}

/* ---------- render: pools ---------- */
function renderPools() {
  setBadge($("pools-badge"), state.pools.live, state.pools.at);
  $("pools-asof").textContent = "· as of " + fmtTime(state.pools.at);
  var rows = state.pools.rows;
  var reserves = rows.map(function (r) { return r.reserve; }).filter(function (n) { return n !== null; });
  var med = median(reserves);
  $("pools-summary").innerHTML = "<b>" + rows.length + "</b> newest pools · median liquidity <b>" + fmtUSD(med) + "</b> · " +
    "total liquidity <b>" + fmtCompact(reserves.reduce(function (a, b) { return a + b; }, 0)) + "</b>";
  $("pools-body").innerHTML = rows.map(function (r) {
    var name = r.address
      ? '<a href="https://solscan.io/account/' + encodeURIComponent(r.address) + '" target="_blank" rel="noopener">' + esc(r.name) + "</a>"
      : esc(r.name);
    return "<tr><td>" + name + "</td><td>" + esc(r.dex) + "</td>" +
      '<td class="num">' + esc(ageLabel(r.created_at)) + "</td>" +
      '<td class="num">' + fmtUSD(r.reserve) + "</td>" +
      '<td class="num">' + fmtCompact(r.fdv) + "</td>" +
      '<td class="num">' + fmtUSD(r.vol24) + "</td>" +
      '<td class="num ' + pctClass(r.chg24) + '">' + fmtPct(r.chg24) + "</td></tr>";
  }).join("") || '<tr><td colspan="7" class="muted">No pools in this batch.</td></tr>';
}

/* ---------- render all ---------- */
function renderAll() {
  var allLive = state.deriv.live && state.prices.live && state.vol.live && state.pools.live;
  var badge = $("overall-badge");
  badge.textContent = allLive ? "LIVE" : "SNAPSHOT";
  badge.className = "badge " + (allLive ? "live" : "snap");
  badge.title = allLive ? "All sections live from CoinGecko API" : "One or more sections are showing timestamped snapshots — see each section badge";
  renderMarket();
  renderDeriv();
  renderRisk();
  renderCalc();
  renderLiq();
  renderPools();
}

/* ---------- wiring ---------- */
document.querySelectorAll("#coin-filter .filter-btn").forEach(function (b) {
  b.addEventListener("click", function () {
    document.querySelectorAll("#coin-filter .filter-btn").forEach(function (x) { x.classList.remove("active"); });
    b.classList.add("active");
    derivUI.coin = b.getAttribute("data-coin");
    renderDeriv();
  });
});
$("q").addEventListener("input", function (e) { derivUI.q = e.target.value.trim(); renderDeriv(); });
$("extreme-only").addEventListener("change", function (e) { derivUI.extreme = e.target.checked; renderDeriv(); });
$("csv-btn").addEventListener("click", exportCSV);
document.querySelectorAll("#deriv-head th").forEach(function (th) {
  th.addEventListener("click", function () {
    var k = th.getAttribute("data-key");
    if (derivUI.sortKey === k) derivUI.sortDir = -derivUI.sortDir;
    else { derivUI.sortKey = k; derivUI.sortDir = (k === "market" || k === "symbol" || k === "signals") ? 1 : -1; }
    renderDeriv();
  });
});
["calc-account", "calc-risk", "calc-entry", "calc-stop"].forEach(function (id) {
  $(id).addEventListener("input", renderCalc);
});
["liq-dir", "liq-lev", "liq-margin", "liq-mmr"].forEach(function (id) {
  $(id).addEventListener("input", renderLiq);
  $(id).addEventListener("change", renderLiq);
});
$("liq-entry").addEventListener("input", function () { liqTouched.entry = true; renderLiq(); });
$("liq-funding").addEventListener("input", function () { liqTouched.funding = true; renderLiq(); });
$("refresh-btn").addEventListener("click", refresh);

refresh();
