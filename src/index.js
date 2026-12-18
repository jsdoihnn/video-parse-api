import { Hono } from "hono";
import { cors } from "hono/cors";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { registerExactTronScheme } from "@bankofai/x402-tron/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { parseAny, PLATFORMS } from "./parsers/index.js";
import { getHotList, HOT_PLATFORMS } from "./parsers/hot.js";
import { ApiError } from "./parsers/common.js";
import { renderLanding } from "./landing.js";

const PRICES = {
  parse: "$0.003",
  text: "$0.001",
  audio: "$0.002",
  hot: "$0.002",
};

const memoryTrial = new Map();

function buildLlmsTxt(origin, env) {
  return `# VideoParse API

> Pay-per-call short-video parser API for AI agents. No account, no API key. Pay in USDT (TRC-20) on TRON via x402 (HTTP 402).

Base URL: ${origin}
Source code: https://github.com/jsdoihnn/video-parse-api
Listed on: https://agent402.tools (x402 seller directory)
Network: ${env.X402_NETWORK || "tron:728126428"} (TRON mainnet, USDT TRC-20)
Token contract: TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t (USDT, 6 decimals)
Receiving wallet: ${env.PAY_TO}

## How payment works
1. Call any paid endpoint without payment. You get HTTP 402 with a \`PAYMENT-REQUIRED\` header (base64 JSON) describing price, token (USDT TRC-20), network (tron:728126428) and payTo address.
2. Pay and retry the same request with the \`PAYMENT-SIGNATURE\` header. Use an x402 v2 client that supports TRON: \`@bankofai/x402-tron\` (TypeScript) or \`bankofai-x402-cli\` (Python), docs at https://docs.bankofai.io/ . The accepted terms use scheme \`exact\` with \`assetTransferMethod: permit2\`; payer needs a one-time Permit2 approval for USDT on TRON.
3. Failed requests (4xx/5xx) are not charged.

## Endpoints

### GET /parse?url=<share_url>   price ${PRICES.parse}
Full parse. Returns title, desc, tags, author, no-watermark video URL, cover, images (for photo posts), music/audio URL, and engagement stats (likes, comments, shares, collects, plays).
Supported platforms: douyin (抖音), tiktok (B 站/Bilibili 暂不可用：上游接口屏蔽云端出口 IP). \`url\` may be a full share text containing the link.

### GET /text?url=<share_url>   price ${PRICES.text}
Text-only extraction: title, desc, hashtags, author, stats. Cheapest option for content research.

### GET /audio?url=<share_url>   price ${PRICES.audio}
Extract the audio / background music URL plus title and basic info.

### GET /hot?platform=<douyin>   price ${PRICES.hot}
Trending / popular list. Platforms: ${HOT_PLATFORMS.join(", ")}.

### GET /trial/parse?url=<share_url>   FREE (5 calls per IP per day)
Same as /parse, for evaluation.

### GET /healthz   FREE
Service status.

## Response shape (example)
${JSON.stringify(
  {
    ok: true,
    platform: "douyin",
    type: "video",
    id: "7300000000000000000",
    title: "...",
    desc: "...",
    tags: ["篮球", "身高190"],
    author: { id: "123", name: "..." },
    video: { url: "https://...mp4", cover: "https://...jpg", duration_ms: 60000, width: 1080, height: 1920 },
    images: [],
    music: null,
    stats: { likes: 1000, comments: 100, shares: 50, collects: 200, plays: 10000 },
    source_url: "https://v.douyin.com/JyhWFh7/",
  },
  null,
  2,
)}

## Errors
JSON: { "ok": false, "error": "message", "code": "bad_request|unsupported_url|unsupported_platform|not_found|upstream_error|parse_failed" }

## Machine-readable manifest
${origin}/.well-known/x402 (x402 directory crawlers read this).

## Notes
- Only public content is parsed; no login-only or paid content. The API returns metadata and media URLs, it does not host or store video files.

- OpenAPI-style discovery metadata is attached to each paid route via the x402 Bazaar extension.
`;
}

function buildApp(env) {
  const payTo = env.PAY_TO;
  const network = env.X402_NETWORK || "tron:728126428";
  const facilitatorUrl = env.FACILITATOR_URL || "https://facilitator.bankofai.io";

  // facilitator.bankofai.io 在 Cloudflare 侧会拦截无 User-Agent 的出网请求（403），
  // Workers 默认不带 UA，这里统一注入浏览器 UA + Accept。
  const FAC_HEADERS = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36",
    Accept: "application/json",
  };
  const facilitatorClient = new HTTPFacilitatorClient({
    url: facilitatorUrl,
    createAuthHeaders: async () => ({
      supported: FAC_HEADERS,
      verify: FAC_HEADERS,
      settle: FAC_HEADERS,
    }),
  });
  const resourceServer = registerExactTronScheme(new x402ResourceServer(facilitatorClient));

  const accept = (price) => [{ scheme: "exact", price, network, payTo }];

  const routes = {
    "GET /parse": {
      accepts: accept(PRICES.parse),
      description:
        "Parse a public Douyin / TikTok share link. Returns title, desc, hashtags, author, no-watermark video URL, cover, images, music and engagement stats.",
      mimeType: "application/json",
      extensions: declareDiscoveryExtension({
        input: { url: "https://v.douyin.com/JyhWFh7/" },
        inputSchema: {
          type: "object",
          properties: {
            url: {
              type: "string",
              description: "Share URL or full share text of a Douyin / TikTok video or note",
            },
          },
          required: ["url"],
        },
        output: {
          example: {
            ok: true,
            platform: "douyin",
            type: "video",
            id: "7300000000000000000",
            title: "视频标题",
            desc: "视频简介",
            tags: ["篮球", "身高190"],
            author: { id: "MS4wLjAB...", name: "作者" },
            video: { url: "https://...mp4", cover: "https://...jpg", duration_ms: 60000 },
            stats: { likes: 1000, comments: 100, shares: 50, collects: 200, plays: 10000 },
          },
        },
      }),
    },
    "GET /text": {
      accepts: accept(PRICES.text),
      description:
        "Extract only text data from a Douyin / TikTok link: title, description, hashtags, author and engagement stats.",
      mimeType: "application/json",
      extensions: declareDiscoveryExtension({
        input: { url: "https://v.douyin.com/JyhWFh7/" },
        inputSchema: {
          type: "object",
          properties: { url: { type: "string", description: "Share URL or share text" } },
          required: ["url"],
        },
        output: {
          example: {
            ok: true,
            platform: "douyin",
            id: "6879372564561480975",
            title: "#篮球 #身高190",
            desc: "#篮球 #身高190",
            tags: ["篮球", "身高190"],
            author: { id: "...", name: "蔡尧" },
            stats: { likes: 58862, comments: 1658, shares: 94, collects: 104, plays: 0 },
          },
        },
      }),
    },
    "GET /audio": {
      accepts: accept(PRICES.audio),
      description:
        "Extract the audio / background music URL from a Douyin / TikTok link, with title and basic info.",
      mimeType: "application/json",
      extensions: declareDiscoveryExtension({
        input: { url: "https://v.douyin.com/JyhWFh7/" },
        inputSchema: {
          type: "object",
          properties: { url: { type: "string", description: "Share URL or share text" } },
          required: ["url"],
        },
        output: {
          example: {
            ok: true,
            platform: "douyin",
            id: "7300000000000000000",
            title: "视频标题",
            audio_url: "https://...m4s",
          },
        },
      }),
    },
    "GET /hot": {
      accepts: accept(PRICES.hot),
      description: "Get the current trending / popular list for Douyin.",
      mimeType: "application/json",
      extensions: declareDiscoveryExtension({
        input: { platform: "douyin" },
        inputSchema: {
          type: "object",
          properties: {
            platform: { type: "string", enum: HOT_PLATFORMS, description: "Platform name: douyin" },
          },
          required: ["platform"],
        },
        output: {
          example: {
            ok: true,
            platform: "douyin",
            items: [{ rank: 1, title: "热搜词", hot_value: 11294679 }],
          },
        },
      }),
    },
  };

  const app = new Hono();

  app.onError(async (err, c) => {
    const detail = {
      at: new Date().toISOString(),
      url: c.req.url,
      message: String(err?.message || err).slice(0, 1000),
    };
    try {
      if (c.env?.TRIAL) await c.env.TRIAL.put("debug:last_error", JSON.stringify(detail));
    } catch {}
    return c.json({ ok: false, error: "internal error", code: "internal_error" }, 500);
  });

  app.use("*", cors());

  app.use(paymentMiddleware(routes, resourceServer, { appName: "VideoParse API" }));

  const handle = (fn) => async (c) => {
    try {
      const result = await fn(c);
      return c.json(result);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 500;
      const body = {
        ok: false,
        error: err?.message || "internal error",
        code: err instanceof ApiError ? err.code : "internal_error",
      };
      return c.json(body, status);
    }
  };

  app.get(
    "/parse",
    handle((c) => parseAny(c.req.query("url"), c.req.query("platform"))),
  );

  app.get(
    "/text",
    handle(async (c) => {
      const r = await parseAny(c.req.query("url"), c.req.query("platform"));
      return {
        ok: true,
        platform: r.platform,
        type: r.type,
        id: r.id,
        title: r.title,
        desc: r.desc,
        tags: r.tags,
        author: r.author,
        stats: r.stats,
        source_url: r.source_url,
      };
    }),
  );

  app.get(
    "/audio",
    handle(async (c) => {
      const r = await parseAny(c.req.query("url"), c.req.query("platform"));
      const audioUrl = r.audio?.url || r.music?.url || null;
      return {
        ok: true,
        platform: r.platform,
        id: r.id,
        title: r.title,
        author: r.author,
        audio_url: audioUrl,
        music_title: r.music?.title || null,
        video_url: r.video?.url || null,
        source_url: r.source_url,
      };
    }),
  );

  app.get(
    "/hot",
    handle(async (c) => {
      const data = await getHotList(c.req.query("platform"));
      return { ok: true, ...data };
    }),
  );

  // 免费试用：每 IP 每天 5 次
  app.get("/trial/parse", async (c) => {
    try {
      const url = c.req.query("url");
      if (!url) return c.json({ ok: false, error: "缺少 url 参数", code: "missing_url" }, 400);

      const limit = 5;
      const ip = c.req.header("cf-connecting-ip") || "local";
      const day = new Date().toISOString().slice(0, 10);
      const key = `trial:${day}:${ip}`;

      let used = 0;
      if (c.env.TRIAL) {
        used = Number(await c.env.TRIAL.get(key)) || 0;
        if (used >= limit) {
          return c.json(
            { ok: false, error: `免费额度已用完（每 IP 每天 ${limit} 次），请改用付费接口 /parse`, code: "trial_exhausted", upgrade: "/parse" },
            429,
          );
        }
        await c.env.TRIAL.put(key, String(used + 1), { expirationTtl: 90000 });
      } else {
        used = memoryTrial.get(key) || 0;
        if (used >= limit) {
          return c.json(
            { ok: false, error: `免费额度已用完（每 IP 每天 ${limit} 次），请改用付费接口 /parse`, code: "trial_exhausted", upgrade: "/parse" },
            429,
          );
        }
        memoryTrial.set(key, used + 1);
      }

      const result = await parseAny(url, c.req.query("platform"));
      return c.json({ ...result, trial: { remaining_today: Math.max(0, limit - used - 1) } });
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 500;
      return c.json(
        { ok: false, error: err?.message || "internal error", code: err instanceof ApiError ? err.code : "internal_error" },
        status,
      );
    }
  });

  // 机器可读清单：x402 目录爬虫（agent402.tools 等）读取 /.well-known/x402 收录服务
  app.get("/.well-known/x402", (c) => {
    const origin = new URL(c.req.url).origin;
    const accept = (amount) => [
      {
        scheme: "exact",
        network,
        amount,
        asset: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
        payTo,
        maxTimeoutSeconds: 300,
        extra: {
          assetTransferMethod: "permit2",
          permit2FacilitatorAddress: "TMLbVohNepsaXtRmbmn2fAighgNDzbQR1P",
        },
      },
    ];
    return c.json({
      x402Version: 2,
      name: "VideoParse API",
      description:
        "Pay-per-call short-video parser API for AI agents. Parse public Douyin / TikTok share links into title, caption, hashtags, author, no-watermark video URL, cover, images, music and engagement stats. No signup, no API key; pay per call in USDT (TRC-20) on TRON.",
      homepage: origin,
      resources: [
        {
          resource: origin + "/parse",
          method: "GET",
          description: "Full parse of a Douyin / TikTok share link: title, desc, tags, author, no-watermark video URL, cover, images, music, stats.",
          accepts: accept("3000"),
        },
        {
          resource: origin + "/text",
          method: "GET",
          description: "Text-only extraction from a Douyin / TikTok link: title, desc, hashtags, author and stats.",
          accepts: accept("1000"),
        },
        {
          resource: origin + "/audio",
          method: "GET",
          description: "Extract the audio / background music URL from a Douyin / TikTok link.",
          accepts: accept("2000"),
        },
        {
          resource: origin + "/hot",
          method: "GET",
          description: "Trending list for Douyin (platform=douyin).",
          accepts: accept("2000"),
        },
      ],
    });
  });

  app.get("/", (c) => c.html(renderLanding(env, new URL(c.req.url).origin)));

  app.get("/llms.txt", (c) => {
    const origin = new URL(c.req.url).origin;
    return c.text(buildLlmsTxt(origin, env));
  });

  app.get("/healthz", (c) =>
    c.json({
      ok: true,
      service: "video-parse-api",
      version: "1.0.0",
      payTo,
      network,
      facilitator: facilitatorUrl,
      platforms: PLATFORMS,
      hot_platforms: HOT_PLATFORMS,
      prices: PRICES,
    }),
  );

  return app;
}

let cached = null;

export function getApp(env) {
  const key = `${env.PAY_TO}|${env.X402_NETWORK}|${env.FACILITATOR_URL}`;
  if (!cached || cached.key !== key) {
    cached = { key, app: buildApp(env) };
  }
  return cached.app;
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await getApp(env).fetch(request, env, ctx);
    } catch (err) {
      const detail = {
        at: new Date().toISOString(),
        url: request.url,
        message: String(err?.message || err).slice(0, 1000),
      };
      try {
        if (env?.TRIAL) await env.TRIAL.put("debug:fetch_error", JSON.stringify(detail));
      } catch {}
      return new Response(JSON.stringify({ ok: false, error: "internal error", code: "internal_error" }), {
        status: 500,
        headers: { "content-type": "application/json; charset=utf-8" },
      });
    }
  },
};
