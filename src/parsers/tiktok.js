import { ApiError, extractUrl, fetchJson, toInt } from "./common.js";

const TIKWM_API = "https://www.tikwm.com/api/";

export async function parseTiktok(input) {
  const url = extractUrl(input);
  if (!url) throw new ApiError("请传入包含 TikTok 链接的文字或链接本身", 400, "missing_url");
  if (!/tiktok\.com|vm\.tiktok|vt\.tiktok/i.test(url)) {
    throw new ApiError("这不是 TikTok 链接", 400, "unsupported_url");
  }

  const apiUrl = `${TIKWM_API}?url=${encodeURIComponent(url)}&hd=1`;
  const { res, json } = await fetchJson(apiUrl, {}, 25000);
  if (!res.ok) throw new ApiError(`TikTok 解析上游请求失败（HTTP ${res.status}）`, 502, "upstream_error");
  if (json?.code !== 0 || !json?.data) {
    if (json?.code === -1 && /limit/i.test(String(json?.msg || ""))) {
      throw new ApiError("TikTok 解析上游今日额度已用完，请稍后再试", 502, "upstream_limit");
    }
    throw new ApiError(json?.msg || "TikTok 视频不存在或解析失败", 404, "not_found");
  }

  const d = json.data;
  const images = Array.isArray(d.images) ? d.images.filter(Boolean) : [];
  const isImages = images.length > 0 && !d.play;
  const title = d.title || (typeof d.content_desc === "string" ? d.content_desc : "") || "";
  const desc = typeof d.content_desc === "string" && d.content_desc ? d.content_desc : title;

  return {
    ok: true,
    platform: "tiktok",
    type: isImages ? "images" : "video",
    id: d.id ? String(d.id) : null,
    title,
    desc,
    tags: [...new Set((title.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.slice(1)))],
    author: {
      id: d.author?.id ? String(d.author.id) : null,
      name: d.author?.nickname || null,
      unique_id: d.author?.unique_id || null,
    },
    video: isImages
      ? null
      : {
          url: d.hdplay || d.play || null,
          cover: d.origin_cover || d.cover || null,
          duration_ms: d.duration ? toInt(d.duration) * 1000 : null,
          width: null,
          height: null,
        },
    images,
    music: d.music
      ? {
          title: d.music_info?.title || null,
          url: d.music || null,
        }
      : null,
    stats: {
      likes: toInt(d.digg_count),
      comments: toInt(d.comment_count),
      shares: toInt(d.share_count),
      collects: toInt(d.collect_count),
      plays: toInt(d.play_count),
    },
    source_url: d.author?.unique_id && d.id
      ? `https://www.tiktok.com/@${d.author.unique_id}/video/${d.id}`
      : url,
    parsed_at: new Date().toISOString(),
  };
}