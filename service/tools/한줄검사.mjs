// 한 줄 검사(#126, 12/17): 모든 화면을 노트북(1440·1280)과 폰(390) 폭으로 열고,
//   짧은 글(16자 안의 제목·단추·범례·칩)이 두 줄로 꺾인 곳을 찾음(화면 안 iframe 포함, 둘러보기는 단계마다)
// 쓰는 법: 내 컴퓨터 서버(wrangler dev)를 띄운 뒤 node tools/한줄검사.mjs [주소=http://127.0.0.1:8787] [그림 폴더]
//   찾은 곳이 하나라도 있으면 끝 코드 1, 그림 폴더를 주면 찾은 화면을 찍어 둠
// 배포된 주소에는 돌리지 않음(방을 열어 둘러봄)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.argv[2] || "http://127.0.0.1:8787";
const OUT = process.argv[3] || "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error("내 컴퓨터 주소에만 돌려요"); process.exit(2); }
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAXLEN = 16;

// 한 문서 안에서 짧은 글이 두 줄 넘게 그려진 요소(가장 안쪽 것만)
const FIND = (max) => {
  const out = [];
  const lines = (el) => {
    const rects = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim()) continue;
      const pe = n.parentElement;
      if (pe.closest("svg") || !pe.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true })) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width > 0.5 && r.height > 0.5) rects.push(r);
    }
    rects.sort((a, b) => a.top - b.top);
    let n = 0, bottom = -1e9;
    for (const r of rects) { if (r.top >= bottom - Math.min(r.height, 8) * 0.5) { n++; bottom = r.bottom; } else bottom = Math.max(bottom, r.bottom); }
    return n;
  };
  const hit = new Set();
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("svg, script, style, noscript, textarea, input, select, option")) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
    const b = el.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    const raw = el.innerText || "";
    if (raw.includes("\n")) continue; // <br>·블록으로 일부러 나눈 줄은 뺌
    const t = raw.replace(/\s+/g, " ").trim();
    if (t.length < 2 || t.length > max) continue;
    // 긴 문장 안에 든 굵은 글씨처럼 글 흐름 속 짧은 조각은 문장과 함께 꺾이는 게 맞아 뺌
    if (cs.display.startsWith("inline") && cs.display !== "inline-block" && cs.display !== "inline-flex" && (el.parentElement?.innerText || "").replace(/\s+/g, " ").trim().length > max) continue;
    if (!el.checkVisibility({ contentVisibilityAuto: true })) continue;
    if (lines(el) > 1) hit.add(el);
  }
  for (const el of hit) {
    if ([...hit].some((o) => o !== el && el.contains(o))) continue; // 안쪽 요소가 걸렸으면 바깥은 뺌
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const path = [el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "")];
    for (let a = el.parentElement, i = 0; a && i < 2; a = a.parentElement, i++) path.unshift(a.tagName.toLowerCase() + (a.className && typeof a.className === "string" ? "." + a.className.trim().split(/\s+/)[0] : ""));
    out.push({ t: el.innerText.replace(/\s+/g, " ").trim(), w: Math.round(b.width), fs: cs.fontSize, where: path.join(" > ") });
  }
  return out;
};

const found = [];
let shots = 0;
async function scan(p, label) {
  await p.evaluate("document.fonts.ready").catch(() => {});
  await sleep(300);
  const before = found.length;
  for (const f of p.frames()) {
    let r = [];
    try { r = await f.evaluate(FIND, MAXLEN); } catch { continue; }
    const fname = f === p.mainFrame() ? "" : ` [안 화면 ${new URL(f.url()).pathname}]`;
    for (const x of r) {
      const key = `${label}${fname}|${x.t}`;
      if (!found.some((y) => y.key === key)) found.push({ key, label: label + fname, ...x });
    }
  }
  if (OUT && found.length > before) await p.screenshot({ path: `${OUT}/${String(++shots).padStart(2, "0")}_${label.replace(/[^\w가-힣]+/g, "_")}.png` }).catch(() => {});
}
async function open(vp, mobile) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, locale: "ko-KR" });
  return ctx.newPage();
}
async function tryClick(p, sel) { const el = p.locator(sel).first(); if (!(await el.count())) return false; await el.click({ timeout: 3000 }).catch(() => {}); await sleep(900); return true; }

const PCS = [{ width: 1440, height: 900 }, { width: 1280, height: 720 }];
const PHONE = { width: 390, height: 844 };
const PAGES = ["/", "/guest", "/owner", "/city", "/now", "/ai", "/demo", "/tour"];

for (const vp of [...PCS, PHONE]) {
  const mobile = vp.width < 500;
  const tag = `${vp.width}`;
  for (const path of PAGES) {
    const p = await open(vp, mobile);
    try {
      await p.goto(BASE + path, { waitUntil: "load", timeout: 30000 });
      await sleep(2500);
      await scan(p, `${tag} ${path}`);
      if (path === "/city") {
        for (const b of await p.locator(".tabs2 button").all()) { await b.click().catch(() => {}); await sleep(800); await scan(p, `${tag} /city 탭`); }
      }
      if (path === "/owner") {
        // 가게 종류마다, 웨이팅 가게 하나
        const cards = await p.locator("button[data-s]").all();
        for (const c of cards.slice(0, 3)) { await c.click().catch(() => {}); await sleep(1800); await scan(p, `${tag} /owner 가게`); }
        const w = p.locator("button[data-s]").last(); await w.click().catch(() => {}); await sleep(1800); await scan(p, `${tag} /owner 끝 가게`);
      }
      if (path === "/tour") {
        for (let i = 0; i < 12; i++) {
          const next = p.locator('button[data-act="next"], button[data-act="do"]').first();
          if (!(await next.count()) || await next.isDisabled().catch(() => true)) { await sleep(1500); if (!(await next.count()) || await next.isDisabled().catch(() => true)) break; }
          await next.click().catch(() => {}); await sleep(2500);
          await scan(p, `${tag} /tour ${i + 2}단계`);
        }
      }
    } catch (e) { console.log(`  열기 실패 ${tag} ${path}: ${e.message.split("\n")[0]}`); }
    await p.context().close();
  }
  // 손님 앱을 폰 폭 그대로 다섯 언어로
  if (mobile) {
    for (const lang of ["ko", "en", "th", "ja", "zh"]) {
      const p = await open(vp, true);
      await p.goto(`${BASE}/?app=1&lang=${lang}`, { waitUntil: "load" }).catch(() => {});
      await sleep(2500);
      await scan(p, `${tag} 손님앱 ${lang}`);
      await p.context().close();
    }
  }
}
await browser.close();
for (const x of found) console.log(`꺾임 ${x.label}: 「${x.t}」 폭 ${x.w}px 글씨 ${x.fs} (${x.where})`);
console.log(`찾은 곳 ${found.length}`);
process.exit(found.length ? 1 : 0);
