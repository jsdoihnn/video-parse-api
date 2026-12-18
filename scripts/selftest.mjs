// 解析器自测：node scripts/selftest.mjs
import { parseAny } from "../src/parsers/index.js";
import { getHotList } from "../src/parsers/hot.js";

const cases = [
  ["douyin", "3.51 复制打开抖音看看 https://v.douyin.com/JyhWFh7/ 复制此链接"],
  ["tiktok", "https://www.tiktok.com/@tiktok/video/7106594312292453675"],
];

let failed = 0;

for (const [name, input] of cases) {
  const t = Date.now();
  try {
    const r = await parseAny(input);
    const ok = r.ok && r.id && (r.video?.url || (r.images && r.images.length));
    console.log(`[${ok ? "PASS" : "FAIL"}] ${name} ${Date.now() - t}ms | ${r.title?.slice(0, 30)} | video=${r.video?.url ? "yes" : "no"} | stats=${JSON.stringify(r.stats)}`);
    if (!ok) failed++;
  } catch (e) {
    failed++;
    console.log(`[FAIL] ${name} ${Date.now() - t}ms | ${e.code || ""} ${e.message}`);
  }
}

for (const p of ["douyin"]) {
  try {
    const r = await getHotList(p);
    console.log(`[${r.items.length ? "PASS" : "FAIL"}] hot:${p} | ${r.items.length} items | top: ${r.items[0]?.title}`);
    if (!r.items.length) failed++;
  } catch (e) {
    failed++;
    console.log(`[FAIL] hot:${p} | ${e.message}`);
  }
}

process.exit(failed ? 1 : 0);