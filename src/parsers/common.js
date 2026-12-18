export const UA_MOBILE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

export const UA_DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class ApiError extends Error {
  constructor(message, status = 400, code = "bad_request") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** 从一段分享文案里挑出第一个 http(s) 链接 */
export function extractUrl(input) {
  if (!input) return null;
  const m = String(input).match(/https?:\/\/[^\s"'<>，。！？、；：）)】\]]+/i);
  return m ? m[0] : null;
}

export async function fetchWithTimeout(url, options = {}, ms = 15000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
}

export async function fetchText(url, options = {}, ms = 15000) {
  const res = await fetchWithTimeout(url, options, ms);
  const text = await res.text();
  return { res, text };
}

export async function fetchJson(url, options = {}, ms = 15000) {
  const { res, text } = await fetchText(url, options, ms);
  try {
    return { res, json: JSON.parse(text) };
  } catch {
    throw new ApiError("上游返回了非 JSON 内容", 502, "upstream_bad_response");
  }
}

/** 把 JSON 字符串按括号配对截出来（页面里内嵌的 window.__XXX__ = {...}） */
export function sliceBalancedJson(source, startCharIndex) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = startCharIndex; i < source.length; i++) {
    const c = source[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) return source.slice(startCharIndex, i + 1);
    }
  }
  return null;
}

export function decodeHtmlEntities(str = "") {
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

export function toInt(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}