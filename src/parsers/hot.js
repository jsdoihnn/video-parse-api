import { ApiError, UA_MOBILE, fetchJson, toInt } from "./common.js";

export const HOT_PLATFORMS = ["douyin"];

async function douyinHot() {
  const { res, json } = await fetchJson(
    "https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/",
    { headers: { "user-agent": UA_MOBILE, referer: "https://www.douyin.com/" } },
  );
  if (!res.ok || json?.status_code !== 0) {
    throw new ApiError("抖音热榜接口暂不可用", 502, "upstream_error");
  }
  const list = (json.word_list || []).map((w, i) => ({
    rank: i + 1,
    title: w.word,
    hot_value: toInt(w.hot_value),
    label: w.label || null,
  }));
  return { platform: "douyin", updated_at: json.active_time || null, items: list };
}

export async function getHotList(platform) {
  const p = String(platform || "").toLowerCase();
  if (p === "douyin") return douyinHot();
  if (p === "bilibili" || p === "b站" || p === "bili") {
    throw new ApiError("B 站热榜暂不可用（云端出口被 B 站风控拦截）；可选：" + HOT_PLATFORMS.join(", "), 400, "unsupported_platform");
  }
  throw new ApiError(`不支持的平台：${platform || "(空)"}；可选：${HOT_PLATFORMS.join(", ")}`, 400, "unsupported_platform");
}