// TRON x402 自动付款调用示例（付款方 / Agent 用）
// 依赖：npm i @x402/core @x402/fetch @bankofai/x402-tron @bankofai/agent-wallet
// 环境变量：
//   VIDEO_PARSE_API     服务地址（默认 http://localhost:8787）
//   AGENT_WALLET_PRIVATE_KEY  TRON 钱包私钥（只有付款方需要；部署收款服务不需要）
//   TRON_GRID_API_KEY   可选，提高 TronGrid 频率上限
// 用法：node examples/client.mjs "/parse?url=https://www.bilibili.com/video/BV1oxmZz4EPL"
import { x402Client } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createClientTronSigner } from "@bankofai/x402-tron";
import { ExactTronScheme } from "@bankofai/x402-tron/exact/client";
import { resolveWallet } from "@bankofai/agent-wallet";

const API_BASE = (process.env.VIDEO_PARSE_API || "http://localhost:8787").replace(/\/+$/, "");
const pathWithQuery = process.argv[2] || "/healthz";
const network = "tron:728126428";

let doFetch = fetch;
if (process.env.AGENT_WALLET_PRIVATE_KEY) {
  const wallet = await resolveWallet({ network, walletId: "tron_client" });
  const signer = await createClientTronSigner(wallet, {
    network,
    apiKey: process.env.TRON_GRID_API_KEY,
  });
  const client = new x402Client((_version, accepts) => accepts[0]);
  client.register("tron:*", new ExactTronScheme(signer));
  doFetch = wrapFetchWithPayment(fetch, client);
} else {
  console.warn("未设置 AGENT_WALLET_PRIVATE_KEY：只请求一次，付费接口会返回 402 报价");
}

const res = await doFetch(API_BASE + pathWithQuery, { headers: { accept: "application/json" } });
console.log("HTTP", res.status);
const payResponse = res.headers.get("PAYMENT-RESPONSE");
if (payResponse) console.log("PAYMENT-RESPONSE:", payResponse.slice(0, 120) + "...");
console.log((await res.text()).slice(0, 1500));