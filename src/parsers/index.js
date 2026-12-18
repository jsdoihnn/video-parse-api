import { parseDouyin } from "./douyin.js";
import { parseTiktok } from "./tiktok.js";
import { ApiError, extractUrl } from "./common.js";

export const PLATFORMS = ["douyin", "tiktok"];

export function detectPlatform(input) {
  const url = extractUrl(input) || String(input || "");
  if (/douyin\.com|iesdouyin\.com/i.test(url)) return "douyin";
  if (/tiktok\.com|vm\.tiktok|vt\.tiktok/i.test(url)) return "tiktok";
  if (/bilibili\.com|b23\.tv|bili2233\.cn/i.test(url)) return "bilibili";
  return null;
}

export async function parseAny(input, platform) {
  const p = platform ? String(platform).toLowerCase() : detectPlatform(input);
  if (p === "douyin") return parseDouyin(input);
  if (p === "tiktok") return parseTiktok(input);
  if (p === "bilibili" || p === "bili" || p === "b站") {
    throw new ApiError(
      "B 站解析暂不可用（云端出口被 B 站风控拦截），目前支持：" + PLATFORMS.join(", "),
      400,
      "unsupported_platform",
    );
  }
  throw new ApiError(
    `无法识别平台，目前支持：${PLATFORMS.join(", ")}（链接需包含平台域名）`,
    400,
    "unsupported_platform",
  );
}