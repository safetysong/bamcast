// 소개 영상(첫 화면 1분 소개)에 넣을 실제 서비스 화면 찍기(#117, 12/17 10시 09분 기획자 지시)
//   장면 1: 실시간 예보 현황(/now)의 「AI가 방금 한 일」 칸이 한 줄씩 차는 모습(배포판에서 GET으로 받아 둔 자료를 끼움)
//   장면 3: 사장님 앱 18:00 준비 「오늘 밤 제안」 → 할인 등록
//   장면 4: 손님 앱 22시 첫 화면(코스), 소개 영상 지도판에 두 집이 함께 보이는 코스(지도도 이 두 집으로 나눠 보냄)
//   장면 5 미리 잡기: 손님 앱 「오늘 밤 자리 미리 잡기」 4명 → 할인 시간 한 줄 → 미리 잡기 → 티켓(12/18 밤, 웨이팅에서 바꿈)
//   장면 6 질문하기: 쿠폰을 받지 않은 영어 손님이 가게에 묻고 사장님이 AI 추천 답변을 누름, 방문 예약
//   장면 7 택시 합승: 밤 12시 손님 첫 화면 막차 띠 → 방향 고르기·본인 인증 → 합승 매칭 완료
//   장면 8: 서울시 화면(오늘 밤 결과 칸) 한 장
// 쓰는 법: 내 컴퓨터 서버(wrangler dev --var LOCAL_SEED:1)를 띄우고
//   배포판 자료를 GET으로 받아 둔 폴더(live.json = GET /api/live, scan.json = GET /api/live/scan)를 줌
//   node tools/영상화면_찍기.mjs <배포 자료 폴더> [주소=http://127.0.0.1:8788]
// 결과: public/img/v/*.jpg 와 public/img/v/v.json(그림 크기·누를 단추 자리·찍은 시각), 소개 영상(app/start.js)이 읽음
// 배포된 주소에는 돌리지 않음(방을 열고 티켓·문의를 보냄)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");

const LIVE = process.argv[2];
const B = process.argv[3] || "http://127.0.0.1:8788";
if (!LIVE || !fs.existsSync(path.join(LIVE, "live.json"))) { console.error("배포 자료 폴더(live.json·scan.json)를 주세요"); process.exit(2); }
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(B)) { console.error("내 컴퓨터 주소에만 돌려요"); process.exit(2); }
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "img", "v");
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (name, room, body) => (await fetch(`${B}/api/live/${name}?r=${room}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const errors = [];
// 네이버 지도는 배포 주소에서만 열리므로(인증), 페이지는 배포 주소 이름으로 열되 그 주소로 가는 요청은 모두 내 컴퓨터 서버(B)가 답함(배포 사이트로는 요청이 가지 않음, 12/17 기획자 지시)
const SHOW = "https://bamcast.safetysong91.workers.dev";
const args = []; const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const br = await chromium.launch({ args });
// 폰은 키 620(아이폰 SE쯤): 영상 무대(720) 안에 폰 화면 한 장이 다 들어가게
const PW = 390, PH = 620, PD = 1.6, Q = 78;
const ctxOf = async (o) => {
  const ctx = await br.newContext({ locale: "ko-KR", ...o });
  await ctx.route(SHOW + "/**", async (r) => {
    const q = r.request(), u = new URL(q.url());
    const res = await fetch(B + u.pathname + u.search, { method: q.method(), headers: { "content-type": q.headers()["content-type"] || "" }, body: ["GET", "HEAD"].includes(q.method()) ? undefined : q.postDataBuffer() });
    const hd = Object.fromEntries(res.headers); delete hd["content-encoding"]; delete hd["content-length"];
    await r.fulfill({ status: res.status, headers: hd, body: Buffer.from(await res.arrayBuffer()) });
  });
  // 웹소켓은 가로채기가 안 되어 페이지 안에서 주소를 내 컴퓨터로 바꾸고, 그래도 배포 주소로 가는 것은 끊음
  await ctx.addInitScript((b) => { const WS = window.WebSocket; window.WebSocket = function (u, pr) { return new WS(String(u).replace(/^wss:\/\/bamcast\.safetysong91\.workers\.dev/, b), pr); }; window.WebSocket.prototype = WS.prototype; Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); }, B.replace(/^http/, "ws"));
  await ctx.routeWebSocket(/bamcast\.safetysong91/, (ws) => ws.close());
  return ctx;
};
// 사장님 화면 「연결이 느려요」 알림(내 컴퓨터 서버에 폰 여럿을 한꺼번에 붙여서 뜨는 것)은 영상 그림에서 뺌, 오류 알림(.err)은 그대로
const QUIET = ".toast:not(.err){display:none!important}";
const pageOf = async (ctx, name) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`)); p.on("load", () => p.addStyleTag({ content: QUIET }).catch(() => {})); return p; };
const phone = (lang) => ctxOf({ viewport: { width: PW, height: PH }, deviceScaleFactor: PD, isMobile: true, hasTouch: true, locale: lang === "en" ? "en-US" : "ko-KR" });
const jpg = (p, name, o = {}) => p.screenshot({ path: path.join(OUT, name + ".jpg"), type: "jpeg", quality: Q, ...o });
const box = async (loc) => { const b = await loc.first().boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
const M = { phone: { w: PW, h: PH } };

const R = await post("room", "", {});
const room = R.room, admin = R.admin, keys = R.keys;

// 장면 1: 실시간 예보 현황(배포판 자료), 「AI가 방금 한 일」 칸을 시각마다 찍음
{
  const ctx = await ctxOf({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.25 });
  // 화면 위 시계를 받아 둔 자료의 시각(live.json now)에 맞춤: 찍는 시각이 자료보다 늦으면 머리 시각과 칸 안 시각이 어긋나 보임
  const liveNow = +JSON.parse(fs.readFileSync(path.join(LIVE, "live.json"), "utf8")).now || Date.now(), OFF = liveNow - Date.now();
  await ctx.addInitScript((off) => { const D = Date, now = D.now.bind(D); class FD extends D { constructor(...a) { if (a.length) super(...a); else super(now() + off); } static now() { return now() + off; } } window.Date = FD; }, OFF);
  await ctx.route(/\/api\/live(\?.*)?$/, (r) => r.fulfill({ path: path.join(LIVE, "live.json"), contentType: "application/json" }));
  await ctx.route(/\/api\/live\/scan/, (r) => (fs.existsSync(path.join(LIVE, "scan.json")) ? r.fulfill({ path: path.join(LIVE, "scan.json"), contentType: "application/json" }) : r.fulfill({ status: 404, body: "" })));
  const p = await pageOf(ctx, "now");
  await p.goto(`${SHOW}/now?pin=성수`);
  await p.waitForSelector("section.logc");
  const b = await box(p.locator("section.logc"));
  const clip = { x: b.x, y: b.y, width: b.w, height: Math.min(b.h, 720 - b.y) };
  const T = [250, 700, 1200, 1800, 2500, 3300, 4200, 5300, 7000], t0 = Date.now();
  for (let i = 0; i < T.length; i++) { const w = T[i] - (Date.now() - t0); if (w > 0) await sleep(w); await jpg(p, "n" + i, { clip }); }
  M.now = { n: T.length, w: clip.width, h: clip.height, at: await p.evaluate(() => { const e = document.getElementById("clk"); return e ? e.textContent.trim() : ""; }) };
  M.now.kst = new Date(Date.now() + OFF + 9 * 3600e3).toISOString().slice(11, 16);
  await ctx.close();
}

// 장면 3: 사장님 앱 18:00 준비, 「오늘 밤 제안」 카드와 할인 등록 단추가 보이게 내린 뒤 누름
{
  await post("clock", room, { h: 18, admin });
  const ctx = await phone("ko"), p = await pageOf(ctx, "owner18");
  await p.goto(`${SHOW}/shop?r=${room}&s=na&k=${keys.na}`);
  await p.waitForSelector('[data-act="up"]'); await sleep(1500);
  const btn = await box(p.locator('[data-act="up"]'));
  const scroll = Math.max(0, btn.y + btn.h + 36 - PH);
  const full = await p.evaluate(() => document.documentElement.scrollHeight);
  const H = Math.min(full, scroll + PH);
  await jpg(p, "o1", { fullPage: true, clip: { x: 0, y: 0, width: PW, height: H } });
  await p.evaluate((y) => scrollTo(0, y), scroll); await sleep(400);
  const sy = await p.evaluate(() => scrollY);
  await p.locator('[data-act="up"]').first().click();
  await p.waitForSelector(".plandone", { timeout: 9000 }); await sleep(2800);   // 「손님 앱 미리 보기」가 다 나타난 뒤
  // 등록 뒤: 그 자리(sy)에서 맨 위 「오늘 할인 등록함」까지 영상이 올려 보이게 맨 위부터 찍음
  const sy2 = await p.evaluate(() => scrollY);
  await jpg(p, "o2", { fullPage: true, clip: { x: 0, y: 0, width: PW, height: sy2 + PH } });
  M.o = { shop: "na", h: H, scroll: sy, btn, h2: sy2 + PH, scroll2: sy2 };
  await ctx.close();
}

// 장면 4: 손님 앱 22시 첫 화면(한국어), 고정 단추 줄(.dock)은 따로 찍어 폰 아래에 붙임
{
  await post("clock", room, { h: 22, admin }); await sleep(500);
  const ctx = await phone("ko"), p = await pageOf(ctx, "guest22");
  await p.goto(`${SHOW}/?r=${room}`);
  await p.waitForSelector('[data-act="rec"]'); // #145(12/18): 조건 고르는 칸 → 「추천 받기」
  await p.locator('.dock [data-act="rec"]').click();
  await p.waitForSelector('[data-act="take"]');
  // 소개 영상 장면 4 지도판에 두 집이 함께 보이는 코스가 나올 때까지 「다른 코스 추천」(지도판 안쪽·서로 100m 넘게, app/start.js 장면 4와 같은 기준)
  const inMap = () => p.evaluate(async () => {
    const { xyOf } = await import("/app/nvbase.js");
    const ids = [...document.querySelectorAll(".course .stop[data-id]")].map((e) => e.dataset.id);
    const d = await (await fetch(`/api/live${location.search}`)).json();
    const xy = ids.map((id) => { const s = d.shops.find((x) => x.id === id); return s && Array.isArray(s.ll) ? xyOf(s.ll) : null; });
    const ok = ids.length === 2 && xy.every((q) => q && q[0] > 150 && q[0] < 350 && q[1] > 34 && q[1] < 226) && Math.hypot(xy[0][0] - xy[1][0], xy[0][1] - xy[1][1]) >= 56;
    return { ids, ok };
  });
  let crs = await inMap();
  for (let i = 0; i < 6 && !crs.ok; i++) { await p.locator('[data-act="alt"]').first().click(); await sleep(500); crs = await inMap(); }
  if (!crs.ok) errors.push("guest22: 지도판에 두 집이 보이는 코스가 없음");
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.mouse.move(1, 300);   // 「다른 코스 추천」을 누른 마우스가 맨 위로 올린 지도 위에 남아 가게 말풍선이 뜨지 않게
  await p.waitForSelector(".amap.nv", { timeout: 12000 }).catch(() => errors.push("guest22: 네이버 지도가 안 뜸")); await sleep(3500); // 지도 조각이 다 그려질 때까지
  const dock = p.locator(".dock").first();
  const db = await box(dock);
  await jpg(p, "gd", { clip: { x: 0, y: db.y, width: PW, height: PH - db.y } });
  // 「오늘 밤 자리 미리 잡기」 칸(장면 5에서 따로 보임)은 숨겨 지도 바로 아래 코스 카드가 오게
  await p.addStyleTag({ content: ".dock{visibility:hidden!important} #book{display:none!important}" }); await sleep(300);
  const full = await p.evaluate(() => document.documentElement.scrollHeight);
  // y1: 코스 카드(1차) 위, y2: 2차 위, 문서 맨 위 기준 CSS px(영상이 이 자리로 내려 봄)
  const at = await p.evaluate(() => { const c = document.querySelector(".course"), st = document.querySelectorAll(".course > li:not(.gap)"), y = (e) => (e ? Math.round(e.getBoundingClientRect().top + scrollY) : null); return { c: y(c), s2: y(st[1]), end: c ? Math.round(c.getBoundingClientRect().bottom + scrollY) : 0 }; });
  const H = Math.min(full, Math.max(1150, at.end + 40));
  await jpg(p, "g1", { fullPage: true, clip: { x: 0, y: 0, width: PW, height: H } });
  M.g = { h: H, dock: PH - db.y, course: crs.ids, y1: at.c, y2: at.s2 };
  await ctx.close();
}

// 장면 5 미리 잡기(12/18 밤): 22시 손님 앱(한국어) 「오늘 밤 자리 미리 잡기」 칸에서 4명을 고르고 → 사장님이 연 할인 시간 한 줄을 누름 → 「미리 잡기」 → 티켓에 「n명 자리 잡음 · 확정」
//   (전에는 웨이팅 장면이었으나 「기다리는 동안 골목에서 1차」는 집에서 기다리면 된다는 반론에 약해 바꿈)
{
  const ctx = await phone("ko"), p = await pageOf(ctx, "guestBook");
  await p.goto(`${SHOW}/?r=${room}`);
  await p.waitForSelector("#book", { timeout: 15000 }); await sleep(1200);
  await p.locator('#book [data-act="bkp"][data-n="4"]').first().click(); await sleep(500);
  await p.evaluate(() => scrollBy(0, document.querySelector("#book").getBoundingClientRect().top - 10)); await sleep(600);   // 칸 제목·인원 칩이 맨 위에
  await jpg(p, "wa1");
  const r1 = p.locator("#book .bkr").first();
  const j = await box(r1);
  const wid = await r1.getAttribute("data-id");
  const line = ((await r1.locator(".bkl").textContent().catch(() => "")) || "").trim();
  const wname = ((await r1.locator(".b").first().evaluate((e) => (e.firstChild && e.firstChild.textContent) || "").catch(() => "")) || "").trim();
  const hr = ((await r1.locator(".bkt").textContent().catch(() => "")) || "").trim();
  await r1.click(); await p.waitForSelector('.sheet [data-act="bkgo"]'); await sleep(700);
  await jpg(p, "wa2");
  const g = await box(p.locator('.sheet [data-act="bkgo"]'));
  await p.locator('.sheet [data-act="bkgo"]').first().click(); await p.waitForSelector(".st .bkd", { timeout: 9000 }); await sleep(1200);
  await p.evaluate(() => scrollTo(0, 0)); await sleep(300);
  await jpg(p, "wa3");
  const card = await box(p.locator(".tk"));
  M.wa = { shop: wid, name: wname, line, hr, j, g, card };
  await ctx.close();
}

// 장면 6 질문하기: 쿠폰을 받지 않은 영어 손님 4명이 가게 목록에서 가게를 골라 묻고(쿠폰 없는 문의), 사장님이 AI 추천 답변을 누름 → 10분 안에 도착 예약 → 확정
{
  const ec = await phone("en"), ge = await pageOf(ec, "guestEN");
  await ge.goto(`${SHOW}/?r=${room}&lang=en`);
  await ge.waitForSelector('[data-act="list"]'); await sleep(800);
  for (let i = 0; i < 2; i++) { await ge.locator('[data-act="ppl"][data-d="1"]').first().click(); await sleep(250); }
  const snap = await (await fetch(`${B}/api/live?r=${room}`)).json();
  // #118: 말풍선 시각은 시연 시계 22시 + 실제 분이라 일찍 닫는 가게면 닫은 뒤 시각에 예약하는 그림이 될 수 있어, 빈자리 있는 가게 중 가장 늦게 닫는 곳에 물음
  const late = (x) => { const c = x.close; if (!c) return 9999; const [a, b] = c.split(":").map(Number); return (a < 6 ? a + 24 : a) * 60 + (b || 0); };
  const c1 = [...(snap.shops || [])].filter((x) => x.status !== "만석").sort((a, b) => late(b) - late(a))[0];
  if (!c1) throw new Error("물을 가게를 못 찾음");
  await ge.locator('[data-act="list"]').first().click(); await ge.waitForSelector(`.sheet [data-act="shop"][data-id="${c1.id}"]`); await sleep(500);
  await ge.locator(`.sheet [data-act="shop"][data-id="${c1.id}"]`).first().click(); await ge.waitForSelector(`.sheet [data-act="dm"][data-id="${c1.id}"]`); await sleep(500);
  const oc = await phone("ko"), ow = await pageOf(oc, "ownerDM");
  await ow.goto(`${SHOW}/shop?r=${room}&s=${c1.id}&k=${keys[c1.id]}`); await sleep(1500);
  await jpg(ow, "w0");
  await ge.locator(`.sheet [data-act="dm"][data-id="${c1.id}"]`).first().click(); await ge.waitForSelector('[data-act="dmq"]'); await sleep(800);
  await jpg(ge, "e1");
  const q = await box(ge.locator('[data-act="dmq"]'));
  await ge.locator('[data-act="dmq"]').first().click(); await sleep(900);
  await jpg(ge, "e2");
  const qb = await box(ge.locator(".dmr.me .dmb").last());
  await ow.waitForSelector('.dmo [data-act="dmr"]', { timeout: 15000 }); await sleep(900);
  await jpg(ow, "w1");
  const oq = await box(ow.locator(".dmo .kr:not(.me) .kb").last());
  const r1 = await box(ow.locator('.dmo [data-act="dmr"][data-i="0"]'));
  await ow.locator('.dmo [data-act="dmr"][data-i="0"]').click();
  await ge.waitForSelector(".dmr.op .dmb:not(.typing)", { timeout: 15000 }); await sleep(1000);
  await jpg(ge, "e3"); await jpg(ow, "w2");
  const ab = await box(ge.locator(".dmr.op .dmb:not(.typing)").last());
  const hb = await box(ge.locator('[data-act="dmh"][data-m="10"]'));
  await ge.locator('[data-act="dmh"][data-m="10"]').first().click(); await sleep(700);
  await jpg(ge, "e4");
  await ow.waitForSelector('.dmo [data-act="dmr"]', { timeout: 15000 }); await sleep(900);
  await jpg(ow, "w3");
  const rq = await box(ow.locator(".dmo .kr:not(.me) .kb").last());
  const r2 = await box(ow.locator('.dmo [data-act="dmr"][data-i="0"]'));
  await ow.locator('.dmo [data-act="dmr"][data-i="0"]').click();
  await ge.waitForSelector(".dmb.ok", { timeout: 15000 }); await sleep(1000);
  await jpg(ge, "e5"); await jpg(ow, "w4");
  const okb = await box(ge.locator(".dmb.ok").last());
  // 말풍선 아래 시각(시연 시계 22시 + 실제 분), 영상 폰 상태 줄과 시계를 이것에 맞춤
  const at = ((await ge.locator(".dmr .dmt").last().textContent().catch(() => "")) || "").trim();
  M.dm = { shop: c1.id, at: /^\d{1,2}:\d\d$/.test(at) ? at : null, q, qb, oq, r1, ab, hb, rq, r2, okb };
  await ec.close(); await oc.close();
}

// 장면 7 택시 합승: 밤 12시(막차까지 40분) 손님 첫 화면 띠 → 집 방향 고르기·휴대폰 본인 인증 → 합승 잡기 → 같은 방향 한 명 더(시연 단추) → 매칭 완료
{
  await post("clock", room, { h: 0, admin }); await sleep(500);
  const ctx = await phone("ko"), p = await pageOf(ctx, "guestRide");
  await p.goto(`${SHOW}/?r=${room}`);
  await p.waitForSelector("button.band"); await sleep(2500);
  await p.evaluate(() => { const b = document.querySelector("button.band"); if (b.getBoundingClientRect().bottom > innerHeight - 90) b.scrollIntoView({ block: "center" }); }); await sleep(400);
  await jpg(p, "r1");
  const band = await box(p.locator("button.band"));
  const bandT = ((await p.locator("button.band").first().innerText()) || "").replace(/\s+/g, " ").trim();
  await p.locator("button.band").first().click(); await p.waitForSelector('[data-act="rdir"]'); await sleep(500);
  await p.locator('[data-act="rdir"]:not([data-v="@other"])').first().click(); await sleep(400);
  await p.locator('[data-act="rverify"]').first().click(); await p.waitForSelector(".idok", { timeout: 9000 }); await sleep(500);
  await jpg(p, "r2");
  const go = await box(p.locator('[data-act="rgo"]'));
  const dir = await box(p.locator('[data-act="rdir"][aria-pressed="true"]'));
  await p.locator('[data-act="rgo"]').first().click(); await p.waitForSelector('[data-act="rfake"]', { timeout: 9000 }); await sleep(600);
  await p.locator('[data-act="rfake"]').first().click(); await p.waitForSelector(".ride2", { timeout: 9000 }); await sleep(1200);
  await p.evaluate(() => scrollTo(0, 0)); await sleep(300);
  await jpg(p, "r3");
  const mh = await box(p.locator(".ride2 .mh"));
  M.ride = { band, bandT, dir, go, mh };
  await post("clock", room, { h: 22, admin }); await sleep(500);
  await ctx.close();
}

// 장면 8: 서울시 화면, 가상 손님을 먼저 보내 기록을 채움(0%·0장이 안 나오게), 영상은 오늘 밤 결과 칸부터 한 장만 보임
{
  for (const n of ["crowd", "crowd", "crowdPay"]) { await post(n, room, { admin }); await sleep(300); }
  const ctx = await ctxOf({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), p = await pageOf(ctx, "city");
  await p.goto(`${SHOW}/city?r=${room}`); await sleep(3500);
  const full = await p.evaluate(() => document.documentElement.scrollHeight);
  const H = Math.min(full, 2400);
  await jpg(p, "c1", { fullPage: true, clip: { x: 0, y: 0, width: 1280, height: H }, quality: 70 });
  // 영상이 내려 보는 자리: 예보와 실제 그래프 칸 위(y1)와 일·월·년 통계 칸 위(y2), 문서 맨 위 기준 CSS px
  // y0: 「오늘 밤 지금까지」 결과 칸 위(골목 가게로 간 비율·쿠폰·할인·택시 합승), 장면 8은 여기부터 보임
  const at = await p.evaluate(() => { const y = (q) => { const e = document.querySelector(q); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }; return { now: y('section[aria-label="오늘 밤 지금까지"]'), chart: y("#chart"), rep: y("#stats") }; });
  // rec: 「방금 일어난 일」에 이름이 나오는 가게(소개 영상 장면 4 지도에서 「만석」 가게로 고르지 않음)
  const rec = await p.evaluate(async () => { const tx = document.querySelector(".evw")?.textContent || ""; const d = await (await fetch(`/api/live${location.search}`)).json(); return (d.shops || []).filter((s) => tx.includes(s.name)).map((s) => s.id); });
  M.c = { w: 1280, h: H, y0: at.now != null ? Math.max(0, at.now - 16) : null, y1: at.chart != null ? Math.max(0, at.chart - 60) : null, y2: at.rep != null ? Math.max(0, at.rep - 16) : null, rec };
  await ctx.close();
}

M.room = room;
fs.writeFileSync(path.join(OUT, "v.json"), JSON.stringify(M, null, 1));
await br.close();
const kb = fs.readdirSync(OUT).filter((f) => f.endsWith(".jpg")).map((f) => [f, Math.round(fs.statSync(path.join(OUT, f)).size / 1024)]);
console.log(kb.map(([f, k]) => `${f} ${k}KB`).join(" · "), "· 합", kb.reduce((t, [, k]) => t + k, 0), "KB");
console.log(errors.length ? "화면 오류:\n" + errors.join("\n") : "화면 오류 없음");
