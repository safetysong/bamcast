// 화면 모두 찍기(#63, 12/10): 손님·사장님·진행판·서울시 판의 모든 화면을 같은 순서·같은 크기로 찍음
//   고치기 전과 뒤를 나란히 견주려고 만듦, 화면마다 파일 이름이 같음(v01_첫화면.png 등)
// 쓰는 법: 내 컴퓨터 서버(wrangler dev --var LOCAL_SEED:1)를 띄운 뒤 node tools/화면모두_찍기.mjs <그림 폴더> [주소=http://127.0.0.1:8787]
// 배포된 주소에는 돌리지 않음(방을 열고 티켓·결제를 보냄)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const OUT = process.argv[2];
const BASE = process.argv[3] || "http://127.0.0.1:8787";
if (!OUT) { console.error("그림 폴더를 주세요"); process.exit(2); }
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error("내 컴퓨터 주소에만 돌려요"); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const args = ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const DSF = Number(process.env.DSF || 2);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, locale: "ko-KR" };
const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "ko-KR" };
const errors = [], done = [], missed = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(o, name) {
  const ctx = await browser.newContext(o);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return p;
}
// #64: 그림마다 잘린 글 찾기, 「밖」= 화면 오른쪽·왼쪽 밖으로 나간 글(옆으로 미는 줄은 뺌), 「말줄임」= …으로 줄인 글(가린 말이 중요한지 사람이 봄)
const CLIP = () => {
  const out = [], W = innerWidth;
  const scroller = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === "auto" || ox === "scroll") return true; } return false; };
  for (const el of document.querySelectorAll("body *")) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (r.width <= 1 || r.height <= 1 || cs.visibility === "hidden" || +cs.opacity === 0) continue;
    const t = el.textContent.trim().replace(/\s+/g, " ").slice(0, 40);
    if ((r.right > W + 1 || r.left < -1) && !scroller(el)) out.push(`밖 ${Math.round(r.left)}~${Math.round(r.right)}/${W}「${t}」`);
    else if ((cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) || (cs.webkitLineClamp && cs.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 1)) out.push(`말줄임「${t}」`);
  }
  return out;
};
const clips = [];
async function shot(p, f, full = false) {
  try { await p.evaluate("document.fonts.ready"); await sleep(250); await p.screenshot({ path: `${OUT}/${f}.png`, fullPage: full }); done.push(f); for (const c of await p.evaluate(CLIP).catch(() => [])) clips.push(`${f}: ${c}`); }
  catch (e) { missed.push(`${f}: ${e.message.split("\n")[0]}`); }
}
// 누르기 전에 화면 가운데로 옮김(아래 고정 단추에 가려 못 누르는 일 막음), 보이는 것만
// #145(12/18): 손님 앱은 들어가면 조건 고르는 칸, 「추천 받기」를 눌러야 추천 코스·쿠폰 단추
async function toRec(p) { await p.waitForSelector('[data-act="take"], [data-act="rec"], [data-act="scan"]'); if (await p.locator('.dock [data-act="rec"]').count()) { await p.locator('.dock [data-act="rec"]').click(); await p.waitForSelector('[data-act="take"], .empty'); await sleep(500); } }
async function tap(loc, i = 0) { const el = loc.locator("visible=true").nth(i); await el.evaluate((e) => e.scrollIntoView({ block: "center" })); await sleep(150); await el.click(); }
async function step(name, fn) { try { await fn(); } catch (e) { missed.push(`${name}: ${e.message.split("\n")[0]}`); } }
const post = async (name, room, body) => (await fetch(`${BASE}/api/live/${name}?r=${room}`, { method: "POST", body: JSON.stringify(body) })).json();
const snap = async (room, q = "") => (await fetch(`${BASE}/api/live?r=${room}${q}`)).json();

// ---------- 진행판(PC): 방 열기 전·뒤
const demo = await page(PC, "진행판");
await demo.goto(`${BASE}/demo`);
await shot(demo, "d01_진행판_처음");
await demo.getByText("방 열기").click();
await demo.waitForURL(/\?r=\d+/);
const ROOM = new URL(demo.url()).searchParams.get("r");
await demo.waitForSelector('[data-act="scene"]');
const R = await demo.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.demo." + r)), ROOM);
await shot(demo, "d02_진행판_방열림");
await shot(demo, "d02b_진행판_방열림_전체", true);
console.log("방", ROOM);
// 사장님 폰 QR 8개는 접힌 칸 안(#63 서울시 판 1): 발표 전에 펼친 모양, 다시 접음
await step("진행판 사장님 QR", async () => {
  await demo.locator("details.own summary").click();
  await sleep(400);
  await demo.evaluate(() => document.querySelector("details.own").scrollIntoView({ block: "start" }));
  await shot(demo, "d02c_진행판_사장님QR_펼침");
  await demo.evaluate(() => { document.querySelector("details.own").open = false; window.scrollTo(0, 0); });
});

// ---------- 서울시 판(PC): 탭 셋
const city = await page(PC, "서울시");
await step("서울시", async () => {
  await city.goto(`${BASE}/city?r=${ROOM}#today`); // 한 장: 위 오늘 밤, 아래 일·월·년 통계(둘째 줄 자리 단추)
  await city.waitForSelector('[data-act="jump"]');
  await sleep(800);
  await shot(city, "c01_서울시_오늘밤");
  await shot(city, "c01b_서울시_오늘밤_전체", true);
  for (const [k, n] of [["stats", "c03_서울시_통계"]]) {
    await city.locator(`[data-act="jump"][data-t="${k}"]`).click();
    await sleep(800);
    await shot(city, n);
    await shot(city, n + "_전체", true);
  }
});

// ---------- 손님 폰(한국어 390): 첫 화면 → 고르기 → 가게 목록 → 가게 → 말로 찾기
const v = await page(PHONE, "손님");
await v.goto(`${BASE}/?r=${ROOM}`);
await v.waitForSelector('[data-act="rec"]');
await shot(v, "v01_첫화면"); // #145: 들어가면 조건 고르는 칸
await shot(v, "v01b_첫화면_전체", true);
await step("고르기", async () => {
  await tap(v.locator('[data-act="ppl"][data-d="1"]')); await sleep(200); await tap(v.locator('[data-act="ppl"][data-d="1"]'));
  await sleep(300);
  await tap(v.locator('.fbar [data-act="menus"][data-slot="1"]'));
  await sleep(300);
  await tap(v.locator('.sheet [data-act="menu"]'), 1);
  await sleep(300);
  await tap(v.locator('.fbar [data-act="buds"]'));
  await sleep(300);
  await tap(v.locator('.sheet [data-act="bud"]'), 0);
  await sleep(400);
  await shot(v, "v02_인원메뉴_고름");
  await tap(v.locator('.dock [data-act="rec"]'));
  await v.waitForSelector('[data-act="take"], .empty');
  await sleep(700);
  await shot(v, "v02b_추천코스");
  await tap(v.locator('[data-act="redo"]'));
  await v.waitForSelector(".qform");
  await tap(v.locator('.fbar [data-act="buds"]'));
  await sleep(300);
  await tap(v.locator('.sheet [data-act="nobudget"]'));
  await tap(v.locator('.dock [data-act="rec"]'));
  await v.waitForSelector('[data-act="take"], .empty');
  await sleep(300);
});
await step("말로찾기", async () => {
  await v.locator('form.ask input').fill("4명이서 국물 있는 안 매운 곳, 1인 2만원");
  await v.locator('form.ask').evaluate((f) => f.requestSubmit());
  await sleep(2500);
  await shot(v, "v03_말로찾기_결과");
  await shot(v, "v03b_말로찾기_결과_전체", true);
});
await step("가게목록", async () => {
  const how = v.locator(".how summary");
  if (await how.count()) { await how.click(); await sleep(300); await shot(v, "v04a_예보보는법_펼침"); }
  await tap(v.locator('[data-act="list"]'));
  await v.waitForSelector(".sheet");
  await sleep(400);
  await shot(v, "v04_가게목록");
  await v.locator('[data-act="close"]').first().click({ force: true });
  await sleep(300);
});
await step("가게자세히", async () => {
  await v.goto(`${BASE}/?r=${ROOM}`); await toRec(v);
  const sh = v.locator('[data-act="shop"]');
  if (await sh.count()) { await tap(sh); await sleep(500); await shot(v, "v05_가게자세히"); await v.locator('[data-act="close"], [data-act="back"]').first().click({ force: true }).catch(() => {}); await sleep(300); }
  else missed.push("가게자세히: 단추 없음");
});
await step("언어판", async () => {
  await v.goto(`${BASE}/?r=${ROOM}`); await toRec(v);
  await tap(v.locator('[data-act="lang"]'));
  await sleep(300);
  await shot(v, "v06_언어고르기");
  await v.keyboard.press("Escape");
  await v.locator('[data-act="close"]').first().click({ force: true }).catch(() => {});
  await sleep(300);
});

// ---------- 티켓 받기 → 티켓 → 친구에게 → 찍기 → 번호 넣기 → 금액 → 결과(사장님 폰 파랑과 함께)
let TK = null, myShop = null;
await step("티켓", async () => {
  await v.goto(`${BASE}/?r=${ROOM}`);
  await toRec(v);
  await v.locator('[data-act="take"]').click();
  await v.waitForSelector('[data-act="scan"]');
  await sleep(600);
  await shot(v, "v07_티켓");
  await shot(v, "v07b_티켓_전체", true);
  TK = await v.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.t." + r)), ROOM);
  const rt = v.locator('[data-act="route"]'); // 지금 갈 가게 「길 보기」(#63)
  if (await rt.count()) { await tap(rt); await v.waitForSelector(".sheet"); await sleep(600); await shot(v, "v07c_길보기"); await v.locator('.sheet [data-act="close"]').first().click({ force: true }); await sleep(300); }
  myShop = (await snap(ROOM, "&t=" + TK)).myTicket.stops[0].id;
});
await step("친구에게", async () => {
  const s = v.locator('[data-act="share"]');
  if (await s.count()) { await s.first().click(); await sleep(500); await shot(v, "v08_친구에게"); await v.locator('[data-act="close"]').first().click({ force: true }).catch(() => {}); await sleep(300); }
});
await step("찍기", async () => {
  await tap(v.locator('[data-act="scan"]'));
  await sleep(500);
  await shot(v, "v09_찍기");
  const c = v.locator('[data-act="code"]');
  if (await c.count()) { await c.first().click(); await sleep(400); await shot(v, "v10_번호넣기"); }
});
const o = await page(PHONE, "사장님");
await step("사장님", async () => {
  await o.goto(`${BASE}/shop?r=${ROOM}&s=${myShop}&k=${R.keys[myShop]}`);
  await o.waitForSelector(".code");
  await sleep(600);
  await shot(o, "o01_사장님_영업중");
  await shot(o, "o01b_사장님_영업중_전체", true);
  // 머리줄 「화면·소리 켜기」(#63): 누른 뒤 모양
  const w = o.locator('[data-act="wake"]');
  if (await w.count()) { await w.click(); await sleep(500); await shot(o, "o01c_사장님_화면소리_켬"); }
});
await step("금액·결과", async () => {
  const code = (await o.locator(".code").textContent()).replace(/\D/g, "");
  await v.goto(`${BASE}/?r=${ROOM}#pay=${myShop}.${code}`);
  await v.waitForSelector('[data-act="amt"]');
  await sleep(400);
  await shot(v, "v11_금액_빈칸");
  // #64: 4명이 국밥집에서 2인분 값은 믿기 어려움(심사 셋) → 메뉴 값대로 4명 52,000원(#70 국밥 1인 13,000원, 사장님 준비 화면 예와 같음)
  for (const k of "52000") await v.locator(`[data-act="amt"][data-k="${k}"]`).click();
  await sleep(300);
  await shot(v, "v12_금액_넣음");
  await v.locator('[data-act="pay"]').click();
  await sleep(1500);
  await shot(v, "v13_결과");
  await o.waitForSelector(".res.ok", { timeout: 10000 });
  await sleep(300);
  await shot(o, "o02_사장님_결제됨_파랑");
  // 「금액이 달라요」를 누르면 뜨는 물음만 찍고 닫음(여기서 취소하면 뒤 손님·서울시 그림이 바뀜, 취소는 맨 끝에)
  const fx = o.locator('.res [data-act="void"]');
  if (await fx.count()) { await fx.click(); await sleep(500); await shot(o, "o02b_사장님_금액이달라요_물음"); await o.locator('.cx [data-act="cxno"]').click(); await sleep(300); }
  await o.locator('[data-act="rclose"]').click();
  await sleep(500);
  await shot(o, "o03_사장님_결제뒤");
});
await step("사장님상태", async () => {
  const b = o.locator('[data-act="status"]');
  if (await b.count() > 2) { await b.nth(2).click(); await sleep(800); await shot(o, "o04_사장님_상태바꿈"); }
});
await step("티켓_쓴뒤", async () => {
  await v.goto(`${BASE}/?r=${ROOM}${TK ? "#t=" + (TK.id || TK) : ""}`); // 다시 들어오면 처음부터(12/18) → 티켓 링크로 엶
  await v.waitForSelector('[data-act="scan"], [data-act="take"], [data-act="rec"]');
  await sleep(600);
  await shot(v, "v14_티켓_한곳쓴뒤");
});

// ---------- 같이 타기(0시)
await step("같이타기", async () => {
  await post("clock", ROOM, { admin: R.admin, h: 0 });
  await sleep(1500);
  await v.goto(`${BASE}/?r=${ROOM}`);
  await v.waitForSelector('[data-act="ride"]', { timeout: 8000 });
  await shot(v, "v15_0시_첫화면");
  await tap(v.locator('[data-act="ride"]'));
  await v.waitForSelector('[data-act="rdir"]');
  await sleep(400);
  await shot(v, "v16_같이타기_고르기");
  await shot(v, "v16b_같이타기_고르기_전체", true);
  await tap(v.locator('[data-act="rdir"][data-v="@other"]')); // 숙소·다른 동네(#63)
  await sleep(300);
  await shot(v, "v16d_같이타기_다른동네");
  await tap(v.locator('[data-act="rdir"]:not([data-v="@other"])'));
  await sleep(300);
  await shot(v, "v16c_같이타기_방향고름");
  await tap(v.locator('[data-act="rverify"]'));
  await v.waitForSelector(".idok");
  await sleep(300);
  await tap(v.locator('[data-act="rgo"]'));
  await sleep(1500);
  await shot(v, "v17_같이타기_기다림");
  const f = v.locator('[data-act="rfake"]');
  if (await f.count()) { await f.first().click(); await sleep(1500); }
  else { await demo.bringToFront(); }
  await shot(v, "v18_같이타기_묶임");
  await v.locator('[data-act="rcancel"]').first().click().catch(() => {});
});

// ---------- 사장님 준비 때(18시)
await step("사장님준비", async () => {
  await post("clock", ROOM, { admin: R.admin, h: 18 });
  await sleep(1500);
  await o.reload();
  await sleep(1200);
  await shot(o, "o05_사장님_18시준비");
  await shot(o, "o05b_사장님_18시준비_전체", true);
  await post("clock", ROOM, { admin: R.admin, h: 22 });
});

// ---------- 다른 언어·작은 폰
for (const [lang, loc] of [["en", "en-US"], ["th", "th-TH"], ["ja", "ja-JP"], ["zh", "zh-CN"]]) {
  await step("언어 " + lang, async () => {
    const p = await page({ ...PHONE, locale: loc }, lang);
    await p.goto(`${BASE}/?r=${ROOM}`);
    await p.evaluate((l) => localStorage.setItem("bamcast.lang", JSON.stringify(l)), lang);
    await p.reload();
    await toRec(p);
    await sleep(500);
    await shot(p, `v20_첫화면_${lang}`);
    if (lang === "th" || lang === "en") {
      await p.locator('[data-act="take"]').click();
      await p.waitForSelector('[data-act="scan"]');
      await sleep(500);
      await shot(p, `v21_티켓_${lang}`);
      const st = p.locator('[data-act="staff"]'); // 외국 손님 「직원에게 보여 주기」(#63)
      if (await st.count()) { await tap(st); await p.waitForSelector(".sheet"); await sleep(400); await shot(p, `v21b_직원카드_${lang}`); await p.locator('.sheet [data-act="close"]').first().click({ force: true }); }
    }
  });
}
await step("작은폰", async () => {
  const p = await page({ ...PHONE, viewport: { width: 360, height: 640 } }, "360");
  await p.goto(`${BASE}/?r=${ROOM}`);
  await p.waitForSelector('[data-act="rec"]');
  await sleep(500);
  await shot(p, "v22_첫화면_360x640");
  await toRec(p);
  await shot(p, "v22b_추천_360x640");
});
// 진행판: 장면 2·3, 서울시 판 쿠폰 쓰인 뒤
await step("진행판 장면", async () => {
  await demo.bringToFront();
  for (const n of [2, 3]) { await demo.locator(`[data-act="scene"][data-n="${n}"]`).click(); await sleep(1200); await shot(demo, `d0${n + 1}_진행판_장면${n}`); }
  // 장면 3은 서울시 판을 일·월·년 통계 자리로 넘김, 쿠폰 쓴 뒤 오늘 밤 판은 주소로 다시 엶
  await sleep(800); await shot(city, "c04a_서울시_장면3_통계");
  await city.goto(`${BASE}/city?r=${ROOM}#today`); await city.waitForSelector("#chart svg"); await sleep(1200); await shot(city, "c04_서울시_쿠폰쓴뒤");
});

// ---------- 발표 화면(#63 서울시 판 3): 진행판 「발표 화면」 단추·F 키, 장면 제목·세 줄·숫자·손님 QR만 크게
await step("발표 화면", async () => {
  await demo.bringToFront();
  await demo.keyboard.press("f");
  await demo.waitForSelector("body.pres");
  await sleep(600);
  await shot(demo, "d06_발표화면_장면3");
  for (const n of [1, 2]) { await demo.keyboard.press(String(n)); await sleep(1500); await shot(demo, `d06${n === 1 ? "a" : "b"}_발표화면_장면${n}`); }
  await demo.setViewportSize({ width: 1920, height: 1080 });
  await sleep(600);
  await shot(demo, "d07_발표화면_장면2_1920");
  await demo.keyboard.press("Escape");
  await demo.waitForFunction(() => !document.body.classList.contains("pres"));
  await sleep(500);
  await shot(demo, "d08_진행판_1920");
  await demo.setViewportSize(PC.viewport);
});
// ---------- 1920 큰 화면: 서울시 판 세 탭(#63 서울시 판 2, 1700px 넘으면 세 칸)
await step("서울시 1920", async () => {
  await city.setViewportSize({ width: 1920, height: 1080 });
  for (const [k, n] of [["today", "c05_서울시_오늘밤_1920"], ["stats", "c07_서울시_통계_1920"]]) {
    await city.locator(`[data-act="jump"][data-t="${k}"]`).click();
    await sleep(900);
    await shot(city, n);
  }
  await city.setViewportSize(PC.viewport);
});

// ---------- 사장님: 오늘 계산 목록 → 금액이 달라요(계산 취소) → 구청 제안 판 → 만석 다시 묻기(#63)
//   계산을 취소하고 시각을 넘기므로 다른 화면 그림에 안 끼게 맨 끝에 찍음
await step("사장님 오늘계산", async () => {
  await post("clock", ROOM, { admin: R.admin, h: 22 });
  await o.bringToFront();
  await o.reload();
  await o.waitForSelector(".code");
  await sleep(600);
  await tap(o.locator('[data-act="list"]'));
  await sleep(400);
  await o.evaluate(() => document.querySelector(".today")?.scrollIntoView({ block: "start" }));
  await shot(o, "o06_사장님_오늘계산_목록");
  await tap(o.locator('.paid [data-act="void"]'));
  await sleep(500);
  await shot(o, "o07_사장님_계산취소_물음");
  await o.locator('.cx [data-act="cxok"]').click();
  await o.waitForSelector(".res.void", { timeout: 8000 });
  await sleep(300);
  await shot(o, "o08_사장님_계산취소함");
  await o.locator('[data-act="rclose"]').click();
  await sleep(500);
  await o.evaluate(() => document.querySelector(".today")?.scrollIntoView({ block: "start" }));
  await shot(o, "o09_사장님_취소뒤_목록");
});
await step("사장님 구청제안", async () => {
  await post("propose", ROOM, { admin: R.admin });
  let id = null;
  for (const [k, key] of Object.entries(R.keys)) { const m = (await snap(ROOM, `&s=${k}&k=${key}`)).myShop; if (m && m.prop && !m.prop.ans) { id = k; break; } }
  if (!id) throw new Error("구청 제안 받은 가게 없음");
  const p2 = await page(PHONE, "사장님 구청 제안");
  await p2.goto(`${BASE}/shop?r=${ROOM}&s=${id}&k=${R.keys[id]}`);
  await p2.waitForSelector("#dock .prop");
  await sleep(500);
  await shot(p2, "o10_사장님_구청제안_판");
});
await step("사장님 아직만석", async () => {
  // o04에서 만석을 누른 가게: 방 시계를 23시로 넘기면 30분이 지난 것으로 셈(서버 fullView)
  await post("clock", ROOM, { admin: R.admin, h: 23 });
  await o.reload();
  await o.waitForSelector(".ask", { timeout: 8000 });
  await sleep(500);
  await shot(o, "o11_사장님_아직만석_물음");
});

await browser.close();
fs.writeFileSync(`${OUT}/_목록.json`, JSON.stringify({ room: ROOM, done, missed, errors, clips }, null, 1));
console.log(`찍음 ${done.length}장, 못 찍음 ${missed.length}`);
for (const m of missed) console.log("  못 찍음:", m);
for (const e of errors.slice(0, 8)) console.log("  오류:", e);
console.log(`잘린 글 ${clips.length}곳(밖 ${clips.filter((c) => c.includes(": 밖 ")).length})`);
for (const c of clips) console.log("  잘림:", c);
