// 收益看板本地服务：node dashboard/server.mjs  → http://127.0.0.1:8789
// 数据源：TronGrid 公共 API（免注册）—— TRON 地址的 USDT(TRC20) 余额 + 转入记录
// 可选：设置环境变量 TRONGRID_API_KEY 提高频率上限
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = path.join(DIR, "cache.json");
const CONFIG_PATH = path.join(DIR, "config.json");
const PORT = Number(process.env.DASH_PORT || 8789);

const USDT_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const TRONGRID = "https://api.trongrid.io";
const DEFAULT_LOOKBACK_DAYS = 1;
const REFRESH_TTL_MS = 20000;

// ---------- 配置读取 ----------
function normAddr(a) {
  const s = String(a || "").trim();
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s)) return "";
  return s;
}

function readWallet() {
  if (process.env.WALLET_ADDRESS) return normAddr(process.env.WALLET_ADDRESS);
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    const a = normAddr(cfg.address);
    if (a) return a;
  } catch {}
  try {
    const toml = fs.readFileSync(path.join(DIR, "..", "wrangler.toml"), "utf8");
    const m = toml.match(/^\s*PAY_TO\s*=\s*"([^"]+)"/m);
    if (m) return normAddr(m[1]);
  } catch {}
  return "";
}

// ---------- TronGrid 请求（带重试，429 时退避） ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tg(pathQuery, { tries = 4 } = {}) {
  let lastErr;
  for (let t = 0; t < tries; t++) {
    try {
      const headers = { "user-agent": "video-parse-dashboard/1.0", accept: "application/json" };
      if (process.env.TRONGRID_API_KEY) headers["TRON-PRO-API-KEY"] = process.env.TRONGRID_API_KEY;
      const res = await fetch(TRONGRID + pathQuery, { headers, signal: AbortSignal.timeout(15000) });
      if (res.status === 429 || res.status >= 500) throw new Error(`TronGrid HTTP ${res.status}`);
      if (!res.ok) throw new Error(`TronGrid HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (t < tries - 1) await sleep(900 * (t + 1));
    }
  }
  throw lastErr || new Error("TronGrid request failed");
}

async function getBalances(wallet) {
  const j = await tg(`/v1/accounts/${wallet}`);
  const acc = (j.data || [])[0];
  let usdt = 0;
  let trx = 0;
  if (acc) {
    trx = Number(acc.balance || 0) / 1e6;
    for (const row of acc.trc20 || []) {
      if (row && Object.prototype.hasOwnProperty.call(row, USDT_CONTRACT)) {
        usdt = Number(row[USDT_CONTRACT] || 0) / 1e6;
      }
    }
  }
  return { usdt, trx };
}

function mapTransfer(tx) {
  return {
    id: tx.transaction_id,
    txHash: tx.transaction_id,
    from: tx.from,
    amount: Number(tx.value || 0) / 1e6,
    ts: Math.floor(Number(tx.block_timestamp || 0) / 1000),
  };
}

async function fetchRecentTransfers(wallet) {
  const out = [];
  let fingerprint = "";
  const maxPages = 5;
  for (let page = 0; page < maxPages; page++) {
    const fp = fingerprint ? `&fingerprint=${encodeURIComponent(fingerprint)}` : "";
    const j = await tg(
      `/v1/accounts/${wallet}/transactions/trc20?limit=200&only_to=true&order_by=block_timestamp,desc&contract_address=${USDT_CONTRACT}${fp}`,
    );
    for (const tx of j.data || []) {
      if (tx.type !== "Transfer") continue;
      if (tx.to !== wallet) continue;
      if (tx.token_info?.address !== USDT_CONTRACT) continue;
      out.push(mapTransfer(tx));
    }
    fingerprint = j.meta?.fingerprint || "";
    if (!fingerprint || (j.data || []).length < 200) break;
  }
  return out;
}

// ---------- 转账缓存 ----------
function loadCache(wallet) {
  try {
    const c = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
    if (c.wallet === wallet && Array.isArray(c.transfers)) return c;
  } catch {}
  return { wallet, transfers: [] };
}

function saveCache(cache) {
  try {
    fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
  } catch {}
}

async function syncTransfers(wallet) {
  const cache = loadCache(wallet);
  let fresh;
  try {
    fresh = await fetchRecentTransfers(wallet);
  } catch (e) {
    if (cache.transfers.length > 0) return cache; // 网络失败时用缓存兜底
    throw e;
  }
  const byId = new Map(cache.transfers.map((t) => [t.id, t]));
  for (const t of fresh) byId.set(t.id, t);
  cache.transfers = [...byId.values()].sort((a, b) => b.ts - a.ts).slice(0, 2000);
  saveCache(cache);
  return cache;
}

// ---------- 汇总 ----------
function localDateKey(ts) {
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

let summaryCache = { at: 0, key: "", data: null };
let refreshing = null;

async function computeSummary() {
  const wallet = readWallet();
  if (!wallet) {
    return {
      ok: true,
      configured: false,
      message: "尚未配置收款地址：把 T 开头的 TRON（TRC20）地址填到 dashboard/config.json 的 address，或 wrangler.toml 的 PAY_TO",
      updated_at: new Date().toISOString(),
    };
  }

  const [balances, cache] = await Promise.all([
    getBalances(wallet).catch(() => null),
    syncTransfers(wallet),
  ]);
  const transfers = cache.transfers || [];

  const todayKey = localDateKey(Date.now() / 1000);
  let todayAmount = 0;
  let todayCount = 0;
  let totalAmount = 0;
  for (const t of transfers) {
    totalAmount += t.amount;
    if (localDateKey(t.ts) === todayKey) {
      todayAmount += t.amount;
      todayCount++;
    }
  }

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const amount = transfers.filter((t) => localDateKey(t.ts) === key).reduce((s, t) => s + t.amount, 0);
    days.push({ date: key, label: `${d.getMonth() + 1}/${d.getDate()}`, amount: Math.round(amount * 1e6) / 1e6 });
  }

  const round6 = (n) => Math.round(n * 1e6) / 1e6;

  return {
    ok: true,
    configured: true,
    address: wallet,
    network: "TRON (TRC20)",
    token: "USDT",
    balance: balances === null ? null : round6(balances.usdt),
    trx_balance: balances === null ? null : round6(balances.trx),
    total_received: round6(totalAmount),
    today_received: round6(todayAmount),
    today_count: todayCount,
    total_count: transfers.length,
    days,
    recent: transfers.slice(0, 20).map((t) => ({ ts: t.ts, amount: round6(t.amount), from: t.from, txHash: t.txHash })),
    updated_at: new Date().toISOString(),
  };
}

async function getSummary(force = false) {
  const wallet = readWallet();
  const now = Date.now();
  if (!force && summaryCache.data && summaryCache.key === wallet && now - summaryCache.at < REFRESH_TTL_MS) {
    return summaryCache.data;
  }
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const data = await computeSummary();
      summaryCache = { at: Date.now(), key: wallet, data };
      return data;
    } catch (e) {
      return {
        ok: false,
        configured: !!wallet,
        address: wallet || undefined,
        error: e?.message || "refresh failed",
        updated_at: new Date().toISOString(),
        stale: summaryCache.data?.configured ? summaryCache.data : undefined,
      };
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

// ---------- 页面 ----------
const PAGE = fs.readFileSync(path.join(DIR, "page.html"), "utf8");

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  try {
    if (url.pathname === "/api/ping") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "video-parse-dashboard-tron" }));
      return;
    }
    if (url.pathname === "/api/summary") {
      const data = await getSummary(url.searchParams.has("force"));
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify(data));
      return;
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(PAGE);
      return;
    }
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  } catch (e) {
    res.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, error: String(e?.message || e) }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`VideoParse 收益看板: http://127.0.0.1:${PORT}`);
});