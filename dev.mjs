// 本地调试入口：node dev.mjs  （默认 http://localhost:8787）
import { serve } from "@hono/node-server";
import { getApp } from "./src/index.js";

const env = {
  PAY_TO: process.env.PAY_TO || "TC42qSoDnNPRLtovTyWAB5k5a2X8WmRwMF",
  X402_NETWORK: process.env.X402_NETWORK || "tron:728126428",
  FACILITATOR_URL: process.env.FACILITATOR_URL || "https://facilitator.bankofai.io",
};
const port = Number(process.env.PORT || 8787);
const app = getApp(env);
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`VideoParse API dev server: http://localhost:${info.port}`);
  console.log(`PAY_TO=${env.PAY_TO} network=${env.X402_NETWORK} facilitator=${env.FACILITATOR_URL}`);
});