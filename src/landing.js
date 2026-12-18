export function renderLanding(env, origin) {
  const payTo = env.PAY_TO || "";
  const network = env.X402_NETWORK || "tron:728126428";
  const base = origin || "https://video-parse-api.videoparseapi.workers.dev";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>VideoParse API — 短视频解析 API，按次付费，AI Agent 友好</title>
<meta name="description" content="抖音 / TikTok 短视频解析 API。x402 按次付费 USDT（TRON / TRC20），无需注册、无需 API Key，专为 AI Agent 设计。" />
<style>
  :root { --bg:#070b12; --card:#0e1624; --line:#1d2b42; --txt:#e8eef7; --muted:#8fa3bf; --acc:#3ee6a8; --acc2:#5aa9ff; }
  * { box-sizing: border-box; }
  body { margin:0; background:radial-gradient(1200px 600px at 80% -10%, #12305a55, transparent), var(--bg); color:var(--txt); font-family: -apple-system, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; line-height:1.6; }
  .wrap { max-width: 1040px; margin: 0 auto; padding: 56px 20px 80px; }
  .pill { display:inline-block; font-size:12px; letter-spacing:.08em; color:var(--acc); border:1px solid #1f5f4a; background:#0c2a22; padding:4px 12px; border-radius:999px; }
  h1 { font-size: clamp(30px, 5vw, 52px); margin:18px 0 12px; line-height:1.15; letter-spacing:-.02em; }
  h1 em { font-style:normal; background:linear-gradient(90deg,var(--acc),var(--acc2)); -webkit-background-clip:text; background-clip:text; color:transparent; }
  p.sub { color:var(--muted); max-width:640px; font-size:17px; margin:0 0 28px; }
  .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:14px; margin:28px 0; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px 18px 16px; }
  .card .name { font-family: ui-monospace, Menlo, Consolas, monospace; color:var(--acc2); font-size:14px; }
  .card .price { font-size:26px; font-weight:700; margin:6px 0 2px; }
  .card .price small { font-size:13px; color:var(--muted); font-weight:400; }
  .card .desc { color:var(--muted); font-size:13.5px; }
  h2 { font-size:20px; margin:42px 0 12px; }
  pre { background:#0a1220; border:1px solid var(--line); border-radius:12px; padding:16px; overflow:auto; font-size:13px; color:#cfe3ff; }
  code { font-family: ui-monospace, Menlo, Consolas, monospace; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th, td { text-align:left; padding:10px 8px; border-bottom:1px solid var(--line); }
  th { color:var(--muted); font-weight:500; }
  .foot { margin-top:46px; color:var(--muted); font-size:13px; word-break:break-all; }
  a { color: var(--acc2); text-decoration: none; }
</style>
</head>
<body>
<div class="wrap">
  <span class="pill">x402 · USDT on TRON (TRC20) · NO API KEY</span>
  <h1>短视频解析 API<br/><em>给 AI Agent 用的，按次付费</em></h1>
  <p class="sub">贴一个抖音 / TikTok 分享链接，返回标题、文案、标签、作者、无水印视频地址、封面、音乐和互动数据。无需注册、无需 API Key，调用时用 USDT（TRC20）按次结算，钱直接进 TRON 钱包。</p>

  <div class="grid">
    <div class="card"><div class="name">GET /parse</div><div class="price">$0.003 <small>/ 次</small></div><div class="desc">完整解析：视频/图文、文案、标签、作者、无水印地址、音乐、互动数据</div></div>
    <div class="card"><div class="name">GET /text</div><div class="price">$0.001 <small>/ 次</small></div><div class="desc">只取文案、标签、作者和互动数据，做内容拆解最省钱</div></div>
    <div class="card"><div class="name">GET /audio</div><div class="price">$0.002 <small>/ 次</small></div><div class="desc">提取音频 / 背景音乐地址</div></div>
    <div class="card"><div class="name">GET /hot</div><div class="price">$0.002 <small>/ 次</small></div><div class="desc">抖音热榜</div></div>
  </div>

  <h2>支持平台</h2>
  <table>
    <tr><th>平台</th><th>链接格式</th><th>状态</th></tr>
    <tr><td>抖音</td><td>v.douyin.com 短链 / douyin.com/video/… / 整段分享文案</td><td>可用</td></tr>
    <tr><td>TikTok</td><td>tiktok.com/@user/video/… / vm.tiktok.com 短链</td><td>可用</td></tr>
    <tr><td>哔哩哔哩</td><td>bilibili.com / b23.tv</td><td>暂不可用（B站接口屏蔽云端 IP）</td></tr>
  </table>

  <h2>怎么调用</h2>
  <pre><code># 1. 直接请求，会返回 HTTP 402 和付款说明（PAYMENT-REQUIRED 头，base64 JSON）
curl -i "${base}/parse?url=https://v.douyin.com/JyhWFh7/"

# 2. 用支持 TRON 的 x402 客户端自动付款并重试（会自动签名 USDT 授权、带上 PAYMENT-SIGNATURE）
#    TypeScript: npm i @bankofai/x402-tron @x402/core @x402/fetch @bankofai/agent-wallet
#    Python:     pip install bankofai-x402-cli
#    客户端里把 network 设为 "tron:728126428"，示例见 https://docs.bankofai.io/
#    402 响应 accepts 里的字段：scheme=exact, network=tron:728126428,
#    asset=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t (USDT), amount=3000 (0.003 USDT), payTo=下方收款地址

# 3. 免费试用（每 IP 每天 5 次）
curl "${base}/trial/parse?url=https://v.douyin.com/JyhWFh7/"

# 4. 给 Agent 看的说明书
curl "${base}/llms.txt"</code></pre>

  <h2>收款</h2>
  <table>
    <tr><th>网络</th><td><code>${network}</code>（TRON 主网）</td></tr>
    <tr><th>币种</th><td>USDT（TRC20，合约 <code>TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t</code>）</td></tr>
    <tr><th>收款地址</th><td><code>${payTo}</code></td></tr>
  </table>

  <div class="foot">GitHub: <a href="https://github.com/jsdoihnn/video-parse-api">jsdoihnn/video-parse-api</a> · Listed on <a href="https://agent402.tools">agent402.tools</a><br/>
    VideoParse API · 只解析公开内容，不存储视频文件 · <a href="/llms.txt">llms.txt</a> · <a href="/healthz">healthz</a>
  </div>
</div>
</body>
</html>`;
}