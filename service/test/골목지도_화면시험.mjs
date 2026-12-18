// 손님 앱 골목 지도(기획자 12/10 지시): 다섯 언어 × 메뉴 칩마다(코스가 바뀜) 지도 안 글씨가
// 다른 글씨·가게 표시·역·번호·출처 칸과 겹치거나 지도 밖으로 나가는지, 코스 번호·걷는 길이 코스와 맞는지 셈
// 쓰는 법: 내 컴퓨터 서버(wrangler dev)를 띄운 뒤 node test/골목지도_화면시험.mjs [그림 폴더](지도 그림 저장)
// 배포된 주소에는 돌리지 않음
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:8787", OUT = process.argv[2] || ""; // BASE=주소로 다른 내 서버(예: worktree 8788)
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
let bad = 0, total = 0;
const errors = [];
const ok = (c, msg) => { total++; if (!c) { bad++; console.log("✗", msg); } };

// 지도 하나 재기: 글씨 상자끼리, 글씨와 표시, 표시끼리(번호·역), 지도 밖, 출처 칸
const measure = () => {
  const svg = document.querySelector(".amap svg"); if (!svg) return { err: "지도 없음" };
  const sb = svg.getBoundingClientRect(), osm = document.querySelector(".amap .osm").getBoundingClientRect();
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const hit = (a, b, pad = 0) => a.l < b.r - pad && b.l < a.r - pad && a.t < b.b - pad && b.t < a.b - pad;
  const name = (el) => el.textContent || el.getAttribute("class");
  const texts = [...svg.querySelectorAll("text.hl")].map((e) => ({ n: name(e), k: e.getAttribute("class"), ...box(e) }));
  const marks = [...svg.querySelectorAll(".dt,.x,.ring,.sq,.stn,.nb,.tip")].map((e) => ({ n: e.getAttribute("class"), ...box(e) }));
  const big = [...svg.querySelectorAll(".nb,.stn")].map((e) => ({ n: e.getAttribute("class"), ...box(e) }));
  const out = [];
  texts.forEach((a, i) => {
    if (a.l < sb.left - 0.5 || a.r > sb.right + 0.5 || a.t < sb.top - 0.5 || a.b > sb.bottom + 0.5) out.push(`지도 밖: ${a.n}`);
    texts.slice(i + 1).forEach((b) => { if (hit(a, b, 1)) out.push(`글씨끼리: ${a.n} / ${b.n}`); });
    marks.forEach((m) => { if (hit(a, m, 1)) out.push(`글씨와 표시: ${a.n} / ${m.n}`); });
    if (hit(a, osm)) out.push(`출처 칸: ${a.n}`);
  });
  big.forEach((a, i) => big.slice(i + 1).forEach((b) => { if (hit(a, b, 2)) out.push(`번호·역 겹침: ${a.n} / ${b.n}`); }));
  marks.forEach((m) => { if (hit(m, osm)) out.push(`출처 칸이 가림: ${m.n}`); });
  // 글씨가 걷는 길(점선)을 가리는지: 글씨 상자 안 점을 2px마다 찍어 점선 위인지 봄
  const inv = svg.getScreenCTM().inverse(), pt = svg.createSVGPoint(), rts = [...svg.querySelectorAll(".rt")];
  for (const a of texts) {
    let on = false;
    for (let x = a.l + 1; x < a.r - 1 && !on; x += 2) for (let y = a.t + 1; y < a.b - 1 && !on; y += 2) {
      pt.x = x; pt.y = y; const q = pt.matrixTransform(inv);
      on = rts.some((r) => r.isPointInStroke(q));
    }
    if (on) out.push(`글씨가 걷는 길을 가림: ${a.n}`);
  }
  const nums = [...svg.querySelectorAll("text.num")].map((e) => e.textContent);
  const stops = [...document.querySelectorAll(".course .stop .nm")].map((e) => e.textContent);
  const routes = svg.querySelectorAll(".rt").length;
  return { out, nums, stops, routes, w: Math.round(sb.width) };
};

for (const W of [390, 360]) {
  for (const lang of ["ko", "en", "th", "ja", "zh"]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    p.on("console", (m) => { if (m.type() === "error") errors.push(`${lang}: ${m.text()}`); });
    p.on("pageerror", (e) => errors.push(`${lang}: ${e.message}`));
    // 12/16 22시 23분 기획자 지시로 손님 앱 첫 화면이 서울 전체 동네 예보 → 시범 동네(종로·을지로)를 눌러 골목 코스로 들어감
    await p.goto(`${BASE}/?lang=${lang}`);
    await p.waitForSelector('.arow[data-a="종로·을지로"]', { timeout: 15000 });
    await p.click('.arow[data-a="종로·을지로"]');
    await p.waitForSelector(".amap svg", { timeout: 15000 });
    await p.evaluate("document.fonts.ready");
    // #145(12/18): 들어가면 조건 고르는 칸(음식 종류는 필터 줄 판에서), 「추천 받기」를 눌러야 코스·지도 번호가 나옴
    await p.waitForSelector('.fbar [data-act="menus"][data-slot="1"]', { timeout: 5000 });
    await p.click('.fbar [data-act="menus"][data-slot="1"]');
    await p.waitForSelector('.sheet [data-act="menu"]', { timeout: 5000 });
    const chips = await p.$$eval('.sheet [data-act="menu"]', (bs) => bs.map((b) => b.dataset.m));
    await p.click('.sheet [data-act="close"]');
    await p.waitForTimeout(300);
    ok(chips.length >= 5, `${W} ${lang}: 메뉴 칩 ${chips.length}개`);
    for (const m of chips) {
      if (await p.$('[data-act="redo"]')) await p.click('[data-act="redo"]');
      await p.click('.fbar [data-act="menus"][data-slot="1"]');
      await p.click(`.sheet [data-act="menu"][data-m="${m}"]`);
      await p.waitForTimeout(250);
      await p.click('.dock [data-act="rec"]');
      await p.waitForSelector('[data-act="take"], .empty', { timeout: 5000 });
      await p.waitForTimeout(150);
      const has = await p.$(".amap svg");
      if (!has) { ok(await p.$(".empty"), `${W} ${lang} ${m || "아무거나"}: 코스도 빈 칸도 없음`); continue; }
      const r = await p.evaluate(measure);
      ok(!r.err, `${W} ${lang} ${m}: ${r.err}`);
      if (r.err) continue;
      ok(r.out.length === 0, `${W} ${lang} ${m || "아무거나"}: ${r.out.join(" | ")}`);
      ok(r.nums.join() === r.stops.map((_, i) => i + 1).join(), `${W} ${lang} ${m}: 지도 번호 ${r.nums} / 코스 ${r.stops.length}곳`);
      ok(r.routes === r.stops.length, `${W} ${lang} ${m}: 걷는 길 ${r.routes}줄 / 코스 ${r.stops.length}곳`);
      if (OUT && W === 390) await p.locator(".amap").screenshot({ path: `${OUT}/${lang}_${m || "아무거나"}.png` });
    }
    await ctx.close();
  }
}
ok(errors.length === 0, "콘솔 오류: " + errors.join(" | "));
console.log(`골목 지도: ${total - bad}/${total} 통과`);
await browser.close();
process.exit(bad ? 1 : 0);
