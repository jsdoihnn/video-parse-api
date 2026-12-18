import {
  ApiError,
  UA_MOBILE,
  extractUrl,
  fetchText,
  sliceBalancedJson,
  toInt,
} from "./common.js";

function pickIdFromText(text = "") {
  const m =
    text.match(/(?:douyin\.com|iesdouyin\.com)\/(?:share\/)?(?:video|note)\/(\d+)/) ||
    text.match(/[?&](?:modal_id|aweme_id|item_id|vid)=(\d+)/);
  return m ? m[1] : null;
}

async function resolveId(input) {
  const url = extractUrl(input);
  if (!url) throw new ApiError("请传入包含抖音链接的文字或链接本身", 400, "missing_url");

  const direct = pickIdFromText(url);
  if (direct) return { id: direct, shareUrl: url };

  if (!/douyin\.com|iesdouyin\.com/i.test(url)) {
    throw new ApiError("这不是抖音链接", 400, "unsupported_url");
  }

  // 短链：手动跟随重定向，从 Location 里拿 ID（最多跟 5 跳）
  let current = url;
  for (let i = 0; i < 5; i++) {
    const { res } = await fetchText(current, {
      redirect: "manual",
      headers: { "user-agent": UA_MOBILE },
    });
    const loc = res.headers.get("location");
    if (!loc) break;
    const next = new URL(loc, current).toString();
    const id = pickIdFromText(next);
    if (id) return { id, shareUrl: next };
    current = next;
  }
  throw new ApiError("无法从短链中识别抖音视频 ID，链接可能已失效", 400, "cannot_resolve");
}

export async function parseDouyin(input) {
  const { id } = await resolveId(input);
  const pageUrl = `https://www.iesdouyin.com/share/video/${id}/`;
  const { res, text } = await fetchText(pageUrl, {
    headers: { "user-agent": UA_MOBILE, referer: "https://www.douyin.com/" },
  });
  if (!res.ok) throw new ApiError(`抖音页面请求失败（HTTP ${res.status}）`, 502, "upstream_error");

  const anchor = text.indexOf("window._ROUTER_DATA");
  if (anchor < 0) throw new ApiError("抖音页面结构变化，解析规则需要更新", 502, "parse_failed");

  const brace = text.indexOf("{", anchor);
  const raw = brace >= 0 ? sliceBalancedJson(text, brace) : null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ApiError("抖音页面数据解析失败", 502, "parse_failed");
  }

  const loader = data?.loaderData || {};
  const pageKey =
    Object.keys(loader).find((k) => k.includes("(id)")) ||
    Object.keys(loader).find((k) => loader[k]?.videoInfoRes);
  const infoRes = loader?.[pageKey]?.videoInfoRes || {};
  let item = infoRes.item_list?.[0];
  if (!item && infoRes.filter_list?.length) {
    item = infoRes.filter_list.find((x) => x?.aweme_id) || null;
  }
  if (!item) throw new ApiError("视频不存在、已删除或需要登录才能查看", 404, "not_found");

  const isImages = Array.isArray(item.images) && item.images.length > 0 && !item.video?.play_addr;
  const images = isImages
    ? item.images.map((img) => img?.url_list?.[0]).filter(Boolean)
    : [];

  // 分享页给的是带水印地址（playwm），把 playwm 换成 play 即为无水印直链
  let videoUrl = item.video?.play_addr?.url_list?.[0] || null;
  if (videoUrl) {
    videoUrl = videoUrl
      .replace("/playwm/", "/play/")
      .replace(/playwm\?/g, "play?")
      .replace(/ratio=\d+p/, "ratio=1080p");
  }

  const desc = item.desc || "";
  const tags = (item.text_extra || [])
    .map((t) => t?.hashtag_name)
    .filter(Boolean);

  const durationMs = item.video?.duration || item.duration || null;

  return {
    ok: true,
    platform: "douyin",
    type: isImages ? "images" : "video",
    id,
    title: desc,
    desc,
    tags,
    author: {
      id: item.author?.sec_uid || item.author?.uid || null,
      name: item.author?.nickname || null,
      unique_id: item.author?.unique_id || item.author?.short_id || null,
    },
    video: isImages
      ? null
      : {
          url: videoUrl,
          cover: item.video?.cover?.url_list?.[0] || item.video?.origin_cover?.url_list?.[0] || null,
          duration_ms: durationMs ? toInt(durationMs) : null,
          width: item.video?.width || null,
          height: item.video?.height || null,
        },
    images,
    music: item.music
      ? {
          title: item.music.title || null,
          url: item.music.play_url?.url_list?.[0] || null,
        }
      : null,
    stats: {
      likes: toInt(item.statistics?.digg_count),
      comments: toInt(item.statistics?.comment_count),
      shares: toInt(item.statistics?.share_count),
      collects: toInt(item.statistics?.collect_count),
      plays: toInt(item.statistics?.play_count),
    },
    source_url: `https://www.douyin.com/video/${id}`,
    parsed_at: new Date().toISOString(),
  };
}