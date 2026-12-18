# VideoParse API

给 AI Agent 用的**短视频解析 API**：贴一个抖音 / TikTok 分享链接，返回标题、文案、标签、作者、无水印视频地址、封面、音乐和互动数据。

**线上地址（已部署）**：https://video-parse-api.videoparseapi.workers.dev （`/healthz` 健康检查、`/llms.txt` 给 Agent 的说明书、`/.well-known/x402` 机器可读清单）

**源码仓库**：https://github.com/jsdoihnn/video-parse-api · **已上架目录**：https://agent402.tools

**收费方式**：x402 协议按次收 **USDT（TRON / TRC20 主网）**。不需要注册、不需要 API Key、不需要接支付通道——**只需要一个 TRON 收款地址（`T` 开头）**。Agent 请求 → 返回 HTTP 402 带价格和你的地址 → Agent 自动付 USDT（TRC20）→ 重试拿到数据。钱直接进你的 TRON 钱包，不用换链、不用提现到别的网络。

---

## 一、实测状态（2026-12-18 验证）

| 平台 | 链接格式 | 状态 | 说明 |
|---|---|---|---|
| 抖音 | `v.douyin.com` 短链、`douyin.com/video/…`、整段分享文案 | ✅ 本机 + 线上 Worker 均通过 | 无水印地址 = 分享页 `playwm` 换成 `play`；支持图文 |
| TikTok | `tiktok.com/@user/video/…`、`vm.tiktok.com` | ⚠️ 本机通过，线上依赖 tikwm 公共额度 | 走 tikwm 免费接口（每天 10000 次共享额度，被用完时会返回 502 `upstream_limit`，稍后恢复） |
| 哔哩哔哩 | `bilibili.com/video/BV…`、`b23.tv` 短链 | ❌ 线上不可用 | B 站接口对 Cloudflare Worker 出口 IP 一律返回 412 风控，已从支持列表移除（代码里会返回明确提示） |
| 抖音热榜 | — | ✅ | `/hot?platform=douyin` |
| 小红书 | — | ❌ 未做 | 页面需登录态+签名，免费方案不稳定，预留了扩展位（`src/parsers/` 加文件即可） |
| 快手 | — | ❌ 未做 | 页面数据走 GraphQL 签名，同上 |

已跑通的自动化结果：本机 `npm run check` 抖音/TikTok/热榜 PASS；`/parse` `/text` `/audio` `/hot` 返回 402（含 Bazaar 发现元数据、价格 3000 原子单位 = 0.003 USDT、USDT 合约 `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`、网络 `tron:728126428`、payTo 你的 T 地址、通过 Bank of AI 托管 facilitator `https://facilitator.bankofai.io` 结算）。线上 Worker 经海外节点实测：`/healthz` 200、`/parse` `/hot` 402、`/trial/parse`（抖音链接）200 返回解析结果。

> 线上踩坑记录：`facilitator.bankofai.io` 会拦截不带 User-Agent 的请求（Cloudflare Workers 出网默认不带 UA，会返回 403 导致付费接口 500）。已在 `src/index.js` 里通过 `HTTPFacilitatorClient` 的 `createAuthHeaders` 给 `supported / verify / settle` 统一注入浏览器 UA，问题已修复。

## 二、定价

| 接口 | 价格 | 返回内容 |
|---|---|---|
| `GET /parse?url=` | $0.003 / 次 | 完整数据：标题、文案、标签、作者、无水印视频地址、封面、图片集（图文）、音乐/音频、点赞评论分享收藏播放 |
| `GET /text?url=` | $0.001 / 次 | 只要文案、标签、作者、互动数据（做内容拆解最省） |
| `GET /audio?url=` | $0.002 / 次 | 音频 / 背景音乐地址 |
| `GET /hot?platform=douyin` | $0.002 / 次 | 抖音热榜列表 |
| `GET /trial/parse?url=` | 免费 | 每 IP 每天 5 次试用 |
| `GET /` `/llms.txt` `/healthz` | 免费 | 介绍页、给 Agent 看的说明书、健康检查 |

解析失败（4xx/5xx）不会结算扣费。

## 三、目录结构

```
video-parse-api/
├─ wrangler.toml            # 部署配置（改这里的 PAY_TO 就行）
├─ dev.mjs                  # 本地 Node 调试入口
├─ src/
│  ├─ index.js              # Hono 路由 + x402 付费中间件 + 试用额度
│  ├─ landing.js            # 首页（介绍页，给人和爬虫看）
│  └─ parsers/
│     ├─ common.js          # 公共请求/解析工具
│     ├─ douyin.js          # 抖音
│     ├─ tiktok.js          # TikTok
│     ├─ hot.js             # 热榜
│     └─ index.js           # 平台识别与分发
├─ examples/client.mjs      # 付款方示例（@bankofai/x402-tron 自动付 USDT-TRC20）
└─ scripts/selftest.mjs     # 解析器自测
```

## 四、部署（全免费）

前提：本机 Node 20+，有一个 Cloudflare 账号（免费注册）。收款地址已填好：`wrangler.toml` 里 `PAY_TO = "TC42qSoDnNPRLtovTyWAB5k5a2X8WmRwMF"`（TRON TRC20 地址，不改也能用）。

```powershell
cd D:\新开发\video-parse-api

# 1. 登录 Cloudflare（浏览器弹窗点授权）
npx wrangler login

# 2. 部署
npx wrangler deploy

# 3. 验证（当前已部署的线上地址）
curl https://video-parse-api.videoparseapi.workers.dev/healthz
curl "https://video-parse-api.videoparseapi.workers.dev/trial/parse?url=https://v.douyin.com/JyhWFh7/"
```

> 注：`*.workers.dev` 在中国大陆无法直连（TLS 被阻断），海外可正常访问；如需国内可访问的域名，需要在 Cloudflare 绑定一个已托管在该账号下的自有域名（当前账号下的 `cc97.cc` 等 zone 的 DNS 记录没有编辑权限，需用户自行在 Cloudflare 面板添加一条 Worker 路由或 CNAME 记录）。

看到 `"ok": true` 和解析结果就上线了。

可选（推荐）：绑定 KV 让免费试用额度按 IP 精确计数（不绑也能用，走内存计数）。

```powershell
npx wrangler kv namespace create TRIAL
# 把输出的 id 填进 wrangler.toml 的 [[kv_namespaces]] 段并取消注释，再 npx wrangler deploy
```

### 收款与网络配置说明

- 默认 `X402_NETWORK = "tron:728126428"`（TRON 主网）、`FACILITATOR_URL = "https://facilitator.bankofai.io"`（Bank of AI 公共 facilitator，免注册、免费）。它负责验签和上链结算，**gas/能量由 facilitator 出，收款方不需要 TRX，也不需要私钥**；付款方首次使用需做一次 Permit2 授权（约 6 TRX，一次性）。
- 协议实现：`@bankofai/x402-tron`（适配官方 `@x402/core 2.32.0`），结算币种为 TRC20 USDT（合约 `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`）。
- 付款方（Agent / 开发者）要接支持 TRON 的 x402 客户端：`@bankofai/x402-tron`（TypeScript）或 `bankofai-x402-cli`（Python），文档 https://docs.bankofai.io/ 。
- 想先零风险测试：把 `wrangler.toml` 改成 `X402_NETWORK = "tron:3448148188"`（TRON Nile 测试网，水龙头领测试 USDT）即可，facilitator 同样支持；测完切回 `tron:728126428`。
- 钱直接进你的 TRON 钱包地址，不经过任何中间账户；**服务端任何地方都不需要私钥**。

### 本地调试（不花钱、不部署也能改）

```powershell
npm run dev        # http://localhost:8787
npm run check      # 跑解析器自测（真实请求三个平台）
```

## 五、上线后的"自动推广"清单（一次性做完，长期有效）

- ✅ **已提交 agent402.tools 卖家目录**（2026-12-18）：`POST https://agent402.tools/api/index/register` 提交 origin `https://video-parse-api.videoparseapi.workers.dev`，返回 `listed: true, toolCount: 4, networks: ["tron:728126428"], routable: true, health: 1`。该目录爬虫每 30 分钟重新读 `/.well-known/x402` 探活。
- ✅ **已提供 `/.well-known/x402` 清单**：列出 `/parse /text /audio /hot` 四个路由的 x402 accepts（TRON USDT-TRC20、价格、收款地址），任何 x402 目录爬虫可直接读取收录。
- ⬜ **GitHub 开源仓库**：本地已 `git init` 并提交（main 分支），等 GitHub 登录后创建仓库并 push。
- ⬜ **其余目录**：payapi.market 目录当前只支持 Base / Solana / Algorand / Polygon 结算，不支持 TRON，暂无法上架。

代码里已经带好了 x402 Bazaar 发现扩展（每个付费路由的 402 响应里都有输入输出 schema，TRON 案列同样附带）。注意：Base 生态的 Bazaar 目录主要收录 Base 网络资产，本服务当前只收 TRON USDT，能不能被它们收录不确定，所以推广以以下渠道为主：

1. **Bank of AI / TRON x402 生态**：文档站 https://docs.bankofai.io/ 及其 GitHub（BofAI/x402），把本服务作为 TRON 收款示例提交 issue / PR；同时向你用的 facilitator 询问是否有服务目录。
2. **agent402.tools**、**payapi.market**：这两个 x402 服务目录可免费提交，填 `/parse` 等接口地址和 `/llms.txt`（能否上架取决于对方是否支持 TRON 网络）。
3. **GitHub 开源**：新建仓库推送本目录（`git init && git add . && git commit -m init`），README 写明付费方式，代码本身就是持续的搜索入口。
4. **给 AI Agent 的入口**：部署后把 `/llms.txt` 地址挂到上面所有地方，Agent 读到就会自己发请求、按 402 说明付款。付款方参考 `examples/client.mjs`（需装 `@bankofai/x402-tron` + `@bankofai/agent-wallet`，文档 https://docs.bankofai.io/ ）。

上架文案直接抄 `/llms.txt` 的内容（已自动带上价格、平台、返回字段、TRON 收款说明）。

## 六、维护指南

- 平台改版导致解析失败时：只改 `src/parsers/对应平台.js`，然后 `npm run check` 验证，再 `npx wrangler deploy`。
- `Douyin` 解析失败常见原因：分享页限频（换 UA / 稍后重试），代码已返回明确错误码 `parse_failed` / `not_found`。
- `TikTok` 依赖第三方免费接口 tikwm；若它挂了，`src/parsers/tiktok.js` 换 oEmbed 兜底或换其他解析源。
- B 站解析已下线：Cloudflare Worker 出口 IP 请求 `api.bilibili.com` 全部返回 HTTP 412 风控；如以后要恢复，需要自建代理或换非 Cloudflare 的运行时。
- 本服务只解析公开内容、只返回地址不存文件；免费额度：Workers 每天 10 万次请求、D1/KV 免费层足够早期使用。

## 七、收入怎么看

上线后不会有"推广动作"，只有被动被 Agent 发现并调用。判断标准：你的 TRON 钱包有没有陌生地址转入 USDT（看桌面收益看板，或 TronScan 搜你的地址），或 Workers 日志里有没有 `402` 之后的 `200`。前 1 个月大概率 $0～几十，属于正常；有真实调用后再加接口（批量解析、评论、博主作品列表）即可，架构已经留好扩展位。另外 TRON x402 生态比 Base 小，付款方需要装支持 TRON 的 x402 客户端，起步量会更慢，这是事实。

## 八、桌面收益看板

`dashboard/` 是一个贴在桌面右上角、始终置顶的小窗口，每 30 秒自动刷新，数据直接读 TRON 链上记录（TronGrid 公共 API，免注册、不依赖任何平台）：

- 累计收入（USDT）+ 收款笔数
- 今日收入 + 今日笔数
- 钱包 USDT 余额 + TRX 余额（手续费用）
- 近 7 天收入柱状图
- 最近 20 笔入账明细（时间、付款方、金额）

用法：

- 桌面快捷方式 **「收益看板」** 双击即可（后台起 `dashboard/server.mjs`，用 Edge 应用模式打开 `http://127.0.0.1:8789` 并置顶）。
- 收款地址配置在 `dashboard/config.json` 的 `address`（与 `wrangler.toml` 的 `PAY_TO` 一致；只改 `config.json` 也会 30 秒内自动生效）。
- 数据来源：`https://api.trongrid.io` 的 `/v1/accounts/{地址}/transactions/trc20`（只取转入、USDT 合约）+ `/v1/accounts/{地址}`（余额）。缓存写在 `dashboard/cache.json`（已 gitignore）；公共 API 有频率限制，看板已带 429 重试与缓存兜底，若长期高频使用可设环境变量 `TRONGRID_API_KEY`。