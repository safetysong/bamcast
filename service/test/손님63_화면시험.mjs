// #63 손님 폰 쓰기 좋게 고친 것 화면 시험(12/10~11): 실제 브라우저로 눌러 봄
//   ① 첫 화면에 1차 카드(390×844 전부, 360×640 가게 이름까지) ② 메뉴·1인 예산은 아래 판에서 고름 ③ 가게 판에서 코스 바꾸면 알림·빛남
//   ④ 티켓 「길 보기」(골목 지도 + 카카오맵) ⑤ 폰 뒤로 단추가 앱 안 화면을 되돌림 ⑥ 외국 손님 「직원에게 보여 주기」 한국어 카드
//   ⑦ 귀가 「숙소·다른 동네」: 지하철·심야버스 실제 노선·택시 앱 ⑧ 어느 화면에도 undefined·NaN 글자 없음
//   ⑨ #64 코스에서 받은 티켓에서 폰 뒤로 → 코스
// 쓰는 법: 내 컴퓨터 서버(wrangler dev)를 띄운 뒤 node test/손님63_화면시험.mjs [주소=http://127.0.0.1:8787] [그림 폴더]
// 배포된 주소에는 돌리지 않음(쓰기 요청을 보냄)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
// 12/18 동네 화면 두 단계: 조건 고르기 → 「추천 받기」를 눌러야 코스·쿠폰 단추가 나옴(티켓 화면이면 그대로)
async function toRec(p) { await p.waitForSelector('[data-act="take"], [data-act="rec"], [data-act="scan"]'); if (await p.locator('[data-act="rec"]').count()) { await p.locator('[data-act="rec"]').click(); await p.waitForSelector('[data-act="take"], .empty'); } }

const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.argv[2] || "http://127.0.0.1:8787";
const OUT = process.argv[3] || "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error("내 컴퓨터 주소에만 돌려요"); process.exit(2); }
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log("  실패:", m, got === undefined ? "" : JSON.stringify(got)); } };
const errors = [];
const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "ko-KR" };
async function page(o, name) {
  const ctx = await browser.newContext(o);
  const p = await ctx.newPage();
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  return p;
}
const shot = async (p, f) => { if (OUT) { await p.evaluate("document.fonts.ready"); await p.screenshot({ path: `${OUT}/${f}.png` }); } };
const post = async (name, room, body) => (await fetch(`${BASE}/api/live/${name}?r=${room}`, { method: "POST", body: JSON.stringify(body) })).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const box = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; }, sel);
const clean = async (p, where) => { const tx = await p.evaluate(() => document.body.innerText); ok(!/undefined|NaN|\[object /.test(tx), `${where}: undefined·NaN 글자 없음`, (tx.match(/.{0,30}(undefined|NaN|\[object ).{0,20}/) || [])[0]); };

const R = await post("room", "", {});
const ROOM = R.room;
console.log("방", ROOM);

// ① 첫 화면(12/18 두 단계): 들어가면 코스를 바로 들이밀지 않고 조건 고르기 칸 + 「추천 받기」, 누르면 추천 칸 머리로 옮겨 1차 카드
const v = await page(PHONE, "손님");
await v.goto(`${BASE}/?r=${ROOM}`);
await v.waitForSelector('[data-act="rec"]');
await sleep(300);
ok((await v.locator(".course .stop").count()) === 0 && (await v.locator('[data-act="take"]').count()) === 0, "들어가면 코스·쿠폰 단추 없이 조건 고르기부터");
const q1 = await box(v, ".qsect .secth"), p1 = await box(v, '.qform .qrow'), dk0 = await box(v, ".dock");
ok(q1 && p1 && dk0 && p1.bottom <= dk0.top, "390×844: 「오늘 밤 코스 고르기」·인원 줄이 첫 화면에 보임", { q1, p1, dk0 });
ok(/^조건에 맞는 골목 가게 \d+곳$/.test(await v.innerText(".dock .fine")) && /^AI 추천 받기$/.test(await v.innerText('.dock [data-act="rec"]')), "고정 단추 「AI 추천 받기」(12/18) + 「조건에 맞는 골목 가게 N곳」");
await clean(v, "조건 고르기");
await shot(v, "1_조건고르기_390");
await v.locator('[data-act="rec"]').click();
await v.waitForSelector('[data-act="take"]');
await sleep(700);
// #70·#118 기준 그대로: 추천 칸으로 옮긴 뒤 1차 사진·이름·사장님 한마디 첫 줄이 보임
const c1 = await box(v, ".course .stop .one"), n1 = await box(v, ".course .stop .nm"), d1 = await box(v, ".dock");
ok(c1 && n1 && d1 && n1.top >= 0 && n1.bottom <= d1.top && c1.top + 24 <= d1.top, "390×844: 「추천 받기」 뒤 1차 사진·이름·사장님 한마디 첫 줄이 보임", { n1, c1, d1 });
ok(/^오늘 밤 추천 코스$/.test(await v.innerText(".rsect .secth b")) && (await v.locator(".course .stop").count()) === 2, "2차까지(기본)면 「오늘 밤 추천 코스」 두 곳");
await clean(v, "추천 코스");
await shot(v, "1_추천코스_390");
for (const [w, h] of [[360, 640], [375, 667]]) {
  const s = await page({ ...PHONE, viewport: { width: w, height: h } }, `${w}`);
  await s.goto(`${BASE}/?r=${ROOM}`);
  await s.waitForSelector('[data-act="rec"]');
  const qh = await box(s, ".qsect .secth"), dk = await box(s, ".dock");
  ok(qh && dk && qh.bottom <= dk.top, `${w}×${h}: 「오늘 밤 코스 고르기」 제목이 첫 화면에 보임`, { qh, dk });
  await s.locator('[data-act="rec"]').click();
  await s.waitForSelector('[data-act="take"]');
  await sleep(700);
  // #70: 작은 폰은 1차 음식 사진과 순서 띠(「1차 · 역에서 걸어서 n분」)가 보이면 됨(이름은 한 번 밀면 보임)
  const nm = await box(s, ".course .stop .ord"), dk2 = await box(s, ".dock");
  ok(nm && dk2 && nm.top >= 0 && nm.bottom <= dk2.top + 2, `${w}×${h}: 「추천 받기」 뒤 1차 음식 사진·순서 띠가 보임`, { nm, dk2 });
  ok(await s.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${w}: 가로 넘침 없음`);
  await shot(s, `1_추천_${w}`);
  await s.context().close();
}
ok((await v.locator(".strip .now").count()) === 1 && (await v.locator(".strip .old, .strip .nx, .stripw .sleg").count()) === 0, "시간 띠: 「지금」 칸 하나만 칠함, 점선·테두리·범례 없음(12/17)");

// ② 다른 코스 추천 → 조건 바꾸기 → 메뉴·예산·1차만을 그 자리에서 고름 → 추천 가게 한 곳
const ids0 = await v.evaluate(() => [...document.querySelectorAll(".course .stop")].map((x) => x.dataset.id).join());
const an0 = await v.innerText(".altb .altn");
await v.locator('[data-act="alt"]').click();
await sleep(300);
const ids1 = await v.evaluate(() => [...document.querySelectorAll(".course .stop")].map((x) => x.dataset.id).join());
ok(/^1\/\d+$/.test(an0) && /^2\/\d+$/.test(await v.innerText(".altb .altn")) && ids1 !== ids0, "「다른 코스 추천」: 1/N → 2/N, 다른 가게 묶음", { an0, ids0, ids1 });
await v.locator('[data-act="redo"]').click();
await v.waitForSelector(".qform");
ok((await v.locator('.qform .fbar .chip').count()) === 6 && (await v.locator('.fbar [data-act="menus"]').count()) === 2 && /^1차\s*AI\s*추천/.test(await v.innerText('.fbar [data-act="menus"][data-slot="1"]')) && /^2차\s*AI\s*추천/.test(await v.innerText('.fbar [data-act="menus"][data-slot="2"]')) && /^가격대/.test(await v.innerText('.fbar [data-act="buds"]')), "필터 줄: 2차 코스면 1차·2차 「AI 추천 ▾」 둘(처음엔 차마다 AI 추천, 12/18) · 가격대 ▾ + 켜고 끄는 칩 셋(12/18 차마다 음식 종류)");
await v.locator('.fbar [data-act="menus"][data-slot="1"]').click();
await v.waitForSelector('.sheet [data-act="menu"]');
ok((await v.locator('.sheet [data-act="menu"]').count()) === 21 && (await v.locator('.sheet [data-act="menu"][data-m="국밥·탕"]').count()) === 1, "음식 종류 판: AI 추천 + 업종·세부 종류 20개(국밥·탕 등, 12/18 넓힘)");
await v.locator('.sheet [data-act="menu"][data-m="한식"]').click();
await sleep(300);
await v.locator('.fbar [data-act="buds"]').click();
await v.waitForSelector('.sheet [data-act="bud"]');
await v.locator('.sheet [data-act="bud"][data-b="20000"]').click();
await sleep(300);
ok((await v.getAttribute('.fbar [data-act="menus"][data-slot="1"]', "aria-pressed")) === "true" && (await v.getAttribute('.fbar [data-act="menus"][data-slot="1"]', "data-m")) === "한식" && (await v.getAttribute('.fbar [data-act="buds"]', "data-b")) === "20000" && !(await v.$(".sheet")), "한식·2만 원 고르면 판이 닫히고 필터 칩에 고른 값이 켜짐");
await v.locator('.fbar [data-act="flag"][data-k="quiet"]').click();
await sleep(200);
ok((await v.getAttribute('.fbar [data-act="flag"][data-k="quiet"]', "aria-pressed")) === "true", "「안 붐비는 곳」 칩 눌러 켜짐");
await v.locator('.fbar [data-act="flag"][data-k="quiet"]').click();
await sleep(200);
await shot(v, "2_조건_한식");
await v.locator('.fbar [data-act="buds"]').click();
await v.locator('.sheet [data-act="nobudget"]').click();
await sleep(300);
await v.locator('.qform [data-act="stops"][data-n="1"]').click();
await v.locator('[data-act="rec"]').click();
await v.waitForSelector('[data-act="take"]');
ok(/^오늘 밤 추천 가게$/.test(await v.innerText(".rsect .secth b")) && (await v.locator(".course .stop").count()) === 1 && /^이 가게로 할인 쿠폰 받기$/.test(await v.innerText('[data-act="take"]')) && /^2명 · 1차만 · 한식$/.test((await v.innerText(".csum .cs")).replace(/\s+/g, " ")), "1차만 · 한식 → 「오늘 밤 추천 가게」 한 곳, 「이 가게로 할인 쿠폰 받기」, 조건 한 줄");
await shot(v, "2_추천가게");
await v.locator('[data-act="redo"]').click();
await v.locator('.fbar [data-act="menus"][data-slot="1"]').click();
await v.locator('.sheet [data-act="menu"][data-m="AI"]').click();
await sleep(300);
await v.locator('.qform [data-act="stops"][data-n="2"]').click();
await v.locator('[data-act="rec"]').click();
await v.waitForSelector('[data-act="take"]');
ok((await v.locator(".course .stop").count()) === 2, "다시 2차까지 · AI 추천 → 두 곳");
// 12/18 넓힘: 3차까지, 세부 종류(국밥·탕), 가격대 5만 원까지·5만 원 이상
await v.locator('[data-act="redo"]').click();
await v.locator('.fbar [data-act="menus"][data-slot="1"]').click();
await v.locator('.sheet [data-act="menu"][data-m="국밥·탕"]').click();
await sleep(300);
await v.locator('.qform [data-act="stops"][data-n="3"]').click();
await v.locator('[data-act="rec"]').click();
await v.waitForSelector('[data-act="take"]');
const ord3 = await v.$$eval(".course .stop .ord", (a) => a.map((x) => x.innerText));
const gaps3 = await v.$$eval(".course .gap .wk", (a) => a.map((x) => x.innerText.trim()));
ok(ord3.length === 3 && ord3[2] === "3차" && gaps3.length === 2 && gaps3.every((g) => /^걸어서 \d+분$/.test(g)) && /^2명 · 3차까지 · 1차 국밥·탕$/.test((await v.innerText(".csum .cs")).trim()), "3차까지 · 1차 국밥·탕 → 세 곳, 차 사이 「걸어서 n분」 줄(「그다음」 대신, 12/18), 요약에 차 이름", { ord3, gaps3 });
await v.locator(".course .stop").first().click();
await v.waitForSelector(".sheet .two.stk");
ok((await v.$$eval(".sheet .two.stk button", (a) => a.map((x) => x.innerText).join("|"))) === "지금 1차|2차로|3차로", "3차 코스 가게 판: 단추 셋(지금 1차 · 2차로 · 3차로)");
await v.locator('.sheet [data-act="close"]').click();
await sleep(200);
await v.locator('[data-act="redo"]').click();
await v.locator('.fbar [data-act="buds"]').click();
ok((await v.$$eval('.sheet [data-act="bud"]', (a) => a.map((x) => x.dataset.b).join())) === "10000,15000,20000,30000,40000,50000,-50000" && (await v.innerText('.sheet [data-act="bud"][data-b="-50000"]')) === "1인 50,000원 이상", "가격대 판: 1만~5만 원까지 + 5만 원 이상");
await v.locator('.sheet [data-act="bud"][data-b="-50000"]').click();
await sleep(300);
ok(/^1인 50,000원 이상/.test(await v.innerText('.fbar [data-act="buds"]')), "5만 원 이상 고르면 필터 칩에 「1인 50,000원 이상」");
await v.locator('.fbar [data-act="buds"]').click();
await v.locator('.sheet [data-act="nobudget"]').click();
await v.locator('.fbar [data-act="menus"][data-slot="1"]').click();
await v.locator('.sheet [data-act="menu"][data-m="AI"]').click();
await sleep(300);
await v.locator('.qform [data-act="stops"][data-n="2"]').click();
await v.locator('[data-act="rec"]').click();
await v.waitForSelector('[data-act="take"]');

// ③ 가게 판에서 2차 바꾸기 → 알림·빛남
await v.locator('[data-act="list"]').click();
await v.waitForSelector(".sheet .list");
const cur = await v.evaluate(() => [...document.querySelectorAll(".course .stop")].map((x) => x.dataset.id));
const other = await v.evaluate((cur) => [...document.querySelectorAll('.sheet [data-act="shop"]')].map((x) => x.dataset.id).find((id) => !cur.includes(id)), cur);
await v.locator(`.sheet [data-act="shop"][data-id="${other}"]`).click();
await v.waitForSelector('.sheet [data-act="pick"]');
ok((await v.locator('.sheet [data-act="route"]').count()) === 1, "가게 판에 「길 보기」");
await shot(v, "3_가게판");
await v.locator('.sheet [data-act="pick"][data-slot="1"]').click();
const toast = await v.waitForSelector(".toast", { timeout: 3000 }).then((e) => e.innerText()).catch(() => "");
ok(/2차/.test(toast) && (await v.locator(`.course .stop.flash[data-id="${other}"]`).count()) === 1, "코스 바꾸면 알림 + 바뀐 카드 빛남", toast);
await clean(v, "코스 바꾼 뒤");

// ④ 티켓 길 보기 ⑤ 뒤로 단추
await v.locator('[data-act="take"]').click();
await v.waitForSelector('[data-act="scan"]');
await v.locator('.st.now [data-act="route"]').click();
await v.waitForSelector(".sheet .amap");
const href = await v.getAttribute(".sheet a.cta", "href").catch(() => "");
const nvd = await v.evaluate(() => { const a = document.querySelector(".sheet a.cta"); return a ? { app: a.dataset.nvapp || "", int: a.dataset.nvint || "" } : null; });
ok(/^https:\/\/map\.naver\.com\/p\/directions\/126\.\d+,37\.\d+,[^/]+,,\/126\.\d+,37\.\d+,[^/]+,,\/[^/]+\/walk$/.test(href || "") && /^nmap:\/\/route\/walk\?slat=/.test(nvd?.app || "") && /appname=/.test(nvd?.app || "") && /browser_fallback_url=/.test(nvd?.int || ""), "길 보기: 네이버 지도 길찾기(PC는 웹 길찾기, 폰은 앱 먼저·없으면 웹)", { href, nvd });
const rh = await v.evaluate(() => ({ mh: document.querySelector(".sheet .amap .mh")?.innerText.replace(/\s+/g, " ").trim(), nt: document.querySelector(".sheet .amap + .note")?.innerText }));
ok(/^역 앞 큰길 · \d+시 .+ 예상$/.test(rh.mh || "") && /^길과 가게 자리는 실제 을지로 지도\(오픈스트리트맵\)예요$/.test(rh.nt || ""), "#64 길 보기: 분홍 띠 줄은 큰길 붐빔, 실제 을지로 지도(길·가게 자리) 줄은 지도 아래", rh);
ok(await v.evaluate(() => { const e = document.querySelector(".st .s.capl"); return !!e && /^1인 최대 [\d,]+원 · \d+명이면 최대 [\d,]+원$/.test(e.textContent); }), "#64 티켓 할인 줄: 「1인 최대 2,000원」 따로 한 줄");
await shot(v, "4_길보기");
await v.goBack();
await sleep(400);
ok(!(await v.$(".sheet")) && (await v.locator('[data-act="scan"]').count()) === 1, "뒤로 단추: 아래 판만 닫힘(티켓 그대로)");
await v.locator('[data-act="scan"]').click();
await v.waitForSelector('[data-act="cam"]');
await v.goBack();
await v.waitForSelector('[data-act="scan"]', { timeout: 4000 }).catch(() => {});
ok((await v.locator('[data-act="scan"]').count()) === 1 && v.url().startsWith(`${BASE}/?r=${ROOM}`), "뒤로 단추: 찍기 화면 → 티켓(앱 밖으로 안 나감)", v.url());
await v.locator('.st .tsn').first().click();
await v.waitForSelector(".sheet");
ok((await v.locator('.sheet [data-act="pick"]').count()) === 0 && (await v.locator('.sheet [data-act="route"]').count()) === 1, "티켓 가게 이름 → 가게 판(코스 바꾸기 없이 길 보기만)");
await v.goBack();
await sleep(300);
await clean(v, "티켓");
// 검토(#63): 티켓이 있어도 「새 코스」 집 화면에서 다른 가게 길 보기는 옛 티켓 코스를 그리지 않음
const tkIds = await v.evaluate(() => [...document.querySelectorAll(".st[data-id], .st .tsn[data-id]")].map((x) => x.dataset.id));
await v.locator('[data-act="home"]').first().click();
await v.waitForSelector('[data-act="list"]');
await v.locator('[data-act="list"]').click();
await v.waitForSelector(".sheet .list");
const homeIds = await v.evaluate(() => [...document.querySelectorAll(".course .stop")].map((x) => x.dataset.id));
const lone = await v.evaluate((ex) => [...document.querySelectorAll('.sheet [data-act="shop"]')].map((x) => x.dataset.id).find((id) => !ex.includes(id)), [...tkIds, ...homeIds]);
await v.locator(`.sheet [data-act="shop"][data-id="${lone}"]`).click();
await v.waitForSelector('.sheet [data-act="route"]');
await v.locator('.sheet [data-act="route"]').click();
await v.waitForSelector(".sheet .amap");
ok((await v.locator(".sheet .amap .num").count()) === 1, `새 코스 화면 길 보기: 누른 가게 하나만(옛 티켓 번호 없음) ${lone} · 티켓 ${tkIds} · 집 ${homeIds} · 번호 ${await v.locator(".sheet .amap .num").count()}`);
await v.goBack();
await sleep(300);
await v.locator('[data-act="ticket"]').first().click();
await v.waitForSelector('[data-act="scan"]');

// ⑦ 귀가 다른 동네(22시: 출발편이 열려 있음)
await v.locator('[data-act="ride"]').first().click();
await v.waitForSelector('[data-act="rdir"]');
const dirs = await v.$$eval('[data-act="rdir"]', (a) => a.map((x) => x.dataset.v));
ok(dirs[dirs.length - 1] === "@other" && dirs.length === 5, "한국어: 집 방향 넷 다음 맨 끝에 「숙소·다른 동네」", dirs);
await v.locator('[data-act="rdir"][data-v="@other"]').click();
await sleep(300);
const ot = await v.innerText(".pane");
ok(/올빼미버스\s*N15 N26 N30 N31 N37 N62 N73 · 을지로3가역 앞 정류소 73m/.test(ot) && /택시 앱으로 불러요/.test(ot) && !(await v.$('[data-act="rgo"]')), "다른 동네: 실제 올빼미버스 노선·택시 앱, 택시 합승 단추 없음", ot.slice(0, 300));
await shot(v, "5_다른동네");
await clean(v, "다른 동네");
await v.goBack();
await v.waitForSelector('[data-act="scan"]', { timeout: 4000 }).catch(() => {});
ok((await v.locator('[data-act="scan"]').count()) === 1, "뒤로 단추: 귀가 화면 → 티켓");

// ⑧ 계산 → 사장님 「금액이 달라요」(계산 취소) → 손님 결과 화면이 티켓으로 돌아가 취소 줄·알림, 다시 찍어 맞는 금액(#63)
const snapQ = async (q) => (await fetch(`${BASE}/api/live?r=${ROOM}${q}`)).json();
const tk = await v.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.t." + r)), ROOM);
const SID = (await snapQ(`&t=${tk}`)).myTicket.stops[0].id, KEY = R.keys[SID];
const payTo = async (won) => {
  const code = (await snapQ(`&s=${SID}&k=${KEY}`)).myShop.code;
  await v.evaluate((h) => { location.hash = h; }, `pay=${SID}.${code}`);
  await v.waitForSelector('[data-act="amt"]', { timeout: 8000 });
  for (const k of String(won).split("")) await v.locator(`.pad [data-act="amt"][data-k="${k}"]`).click();
  await v.locator('[data-act="pay"]').click();
  return v.waitForSelector(".res.ok", { timeout: 8000 }).then(() => true).catch(() => false);
};
ok(await v.locator(".st.now .mine").count() === 1, "손님: 계산 전 지금 갈 가게에 「간다고 알렸어요」", await v.locator(".st.now .s").first().innerText().catch(() => ""));
ok(await payTo(38000), "손님 계산(38,000원) → 결과 화면");
const paid = (await snapQ(`&s=${SID}&k=${KEY}`)).myShop.paid[0];
const un = await post("unpay", ROOM, { shop: SID, key: KEY, code: paid?.code });
ok(un && !un.error && un.voided, "사장님 계산 취소", un);
const backT = await v.waitForSelector('.st .s.vd', { timeout: 12000 }).then(() => true).catch(() => false);
const vt = backT ? await v.innerText(".st .s.vd") : "";
const toastV = await v.locator(".toast").innerText().catch(() => "");
ok(backT && (await v.locator(".res.ok").count()) === 0 && /38,000원 계산을 취소했어요/.test(vt) && /다시 찍어/.test(vt), "손님: 결과 화면 → 티켓, 취소 줄", vt);
ok(/계산을 취소했어요/.test(toastV), "손님: 취소 알림", toastV);
ok(await v.locator(".st.now .mine").count() === 0, "손님: 취소한 가게에는 「간다고 알렸어요」 안 보임(#64)", await v.locator(".st.now .s").first().innerText().catch(() => ""));
await v.waitForTimeout(300); // 알림이 다 나타난 뒤 찍음
await shot(v, "8_계산취소_티켓");
await clean(v, "계산 취소 뒤 티켓");
ok(await payTo(30000), "다시 찍어 맞는 금액(30,000원) → 결과 화면");
const t2 = (await snapQ(`&t=${tk}`)).myTicket.stops[0].coupon;
ok(t2 && t2.used && t2.amount === 30000 && !t2.voided, "다시 계산 뒤 쿠폰 씀·취소 표시 사라짐", t2);

// ⑥ 외국 손님 직원 카드
const e = await page({ ...PHONE, locale: "en-US" }, "영어");
await e.goto(`${BASE}/?r=${ROOM}`);
await toRec(e); await e.waitForSelector('[data-act="take"]');
await e.locator('[data-act="take"]').click();
await e.waitForSelector('[data-act="scan"]');
ok((await e.locator('.dock [data-act="staff"]').count()) === 0 && (await e.locator('.st.now [data-act="staff"]').count()) === 1, "영어: 「Show to staff」는 지금 갈 가게 줄에(아래 칸 낮게)");
await e.locator('.st.now [data-act="staff"]').click();
await e.waitForSelector(".sheet .staff");
const sc = await e.innerText(".sheet .staff");
ok(/밤예보 할인 쿠폰을 쓸게요/.test(sc) && /계산대 QR을 보여 주세요/.test(sc) && /2명/.test(sc), "직원 카드: 큰 한국어 문장 + 인원", sc);
await shot(e, "6_직원카드_en");
await e.locator('.sheet [data-act="close"]').click();
await sleep(300);
await e.locator('[data-act="ride"]').first().click();
await e.waitForSelector('[data-act="rdir"]');
ok((await e.$eval('[data-act="rdir"]', (x) => x.dataset.v)) === "@other", "외국어: 「Hotel / other area」가 맨 앞");
await clean(e, "영어 귀가");

console.log(errors.length ? "브라우저 오류:\n  " + errors.join("\n  ") : "브라우저 오류 없음");
// ⑨ #64 처음 보는 사람 시험: 코스에서 받은 티켓에서 폰 뒤로 → 코스(앱 밖 빈 화면으로 나가지 않음), 쌓인 기록은 걷어 냄
{
  const b = await page(PHONE, "뒤로64");
  await b.goto("about:blank");
  await b.goto(`${BASE}/?r=${ROOM}`);
  await toRec(b); await b.waitForSelector('[data-act="take"]');
  const at = () => b.evaluate(() => (document.querySelector(".st") ? "티켓" : document.querySelector('[data-act="take"]') ? "코스" : "다른"));
  await b.locator('[data-act="take"]').click();
  await b.waitForSelector(".st");
  await b.goBack(); await sleep(400);
  ok(await at() === "코스" && b.url().startsWith(`${BASE}/?r=${ROOM}`), "#64 티켓에서 뒤로 → 코스", [await at(), b.url()]);
  await b.locator('[data-act="ticket"]').first().click(); await sleep(300);
  await b.locator('[data-act="scan"]').first().click(); await sleep(300);
  await b.goBack(); await sleep(400);
  ok(await at() === "티켓", "#64 코스 → 티켓 → 찍기에서 뒤로 → 티켓", await at());
  await b.goBack(); await sleep(400);
  ok(await at() === "코스", "#64 또 뒤로 → 코스", await at());
  await b.locator('[data-act="ticket"]').first().click(); await sleep(300);
  await b.locator('[data-act="home"]').first().click(); await sleep(400);
  await b.goBack(); await sleep(500);
  ok(b.url() === "about:blank", "#64 「코스·지도」 단추로 나온 뒤 뒤로 한 번 → 앱 밖(남은 기록 없음)", b.url());
}

ok(!errors.length, "브라우저 오류 없음");
console.log(`#63 손님 화면 시험: 통과 ${pass}, 실패 ${fail}`);
await browser.close();
process.exit(fail ? 1 : 0);
