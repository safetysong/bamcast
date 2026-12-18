// #62 폰 검토에서 고친 것 화면 시험(12/10): 실제 브라우저로 눌러 봄
//   ① 새 티켓을 다시 받아도 쿠폰이 두 장 잡히지 않음, 같이 가는 친구 폰은 새 티켓으로 따라감 ② 「처음 상태로」 뒤에도 사장님 폰에 파랑 화면 ③ 티켓 없는 브라우저로 계산대 QR → 맨 위 안내
//   ④ 키 작은 폰(375×553·360×640)에서 금액 키 맨 아랫줄이 고정 단추에 안 가림 ⑤ 360px 영어·태국어 머리줄이 세로로 부서지지 않음
//   ⑥ 귀가 신청 뒤 성별·다시 누름 번호가 폰에 안 남음 ⑦ 다른 폰이 눌러도 열어 둔 가게 목록이 맨 위로 안 튐, 접는 칸 열린 채 ⑧ 찍기 화면에서 언어를 바꾸면 카메라 끔
// 쓰는 법: 내 컴퓨터 서버(wrangler dev)를 띄운 뒤 node test/폰고침62_화면시험.mjs [주소=http://127.0.0.1:8787] [그림 폴더]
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
const args = ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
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
const snap = async (room, q = "") => (await fetch(`${BASE}/api/live?r=${room}${q}`)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ls = (p, k) => p.evaluate((k) => localStorage.getItem("bamcast." + k), k);
// 첫 화면(코스·티켓 받기)으로: 티켓이 있으면 앱이 티켓 화면으로 열려 「갈 곳」을 누름
async function home(p) {
  await p.goto(`${BASE}/?r=${ROOM}`);
  await p.waitForSelector('[data-act="take"], [data-act="rec"], [data-act="scan"]');
  if (await p.locator('[data-act="scan"]').count()) await p.locator('[data-act="home"]').first().click();
  await toRec(p); await p.waitForSelector('[data-act="take"]');
}

const R = await post("room", "", {});
const ROOM = R.room;
console.log("방", ROOM);

// ① 손님 폰: 티켓 받기 → 다시 받기(같은 폰) → 서버에 쿠폰이 한 번만 잡힘
const v = await page(PHONE, "손님");
await v.goto(`${BASE}/?r=${ROOM}`);
await toRec(v);
await v.locator('[data-act="take"]').click();
await v.waitForFunction((r) => localStorage.getItem("bamcast.t." + r), ROOM);
const tk1 = JSON.parse(await ls(v, "t." + ROOM));
const st1 = (await snap(ROOM, "&t=" + tk1)).myTicket.stops.map((s) => s.id);
await home(v);
await v.locator('[data-act="take"]').click();
await v.waitForFunction(([r, a]) => { const t = localStorage.getItem("bamcast.t." + r); return t && JSON.parse(t) !== a; }, [ROOM, tk1]);
const tk2 = JSON.parse(await ls(v, "t." + ROOM));
const s2 = await snap(ROOM);
ok(st1.every((id) => s2.cp.per[id].issued === 1), "같은 폰이 티켓을 두 번 받아도 가게마다 쿠폰 1장", st1.map((id) => s2.cp.per[id].issued));
ok((await snap(ROOM, "&t=" + tk1)).myTicket.gone === true, "옛 티켓은 지워짐");
// ①-2 같이 가는 친구 폰(보낸 링크로 연 티켓)은 티켓 받은 폰이 새 코스로 바꾸면 새 티켓으로 따라감
const fr = await page(PHONE, "친구");
await fr.goto(`${BASE}/?r=${ROOM}#t=${tk2}`);
await fr.waitForSelector('[data-act="scan"]');
await home(v);
await v.locator('[data-act="take"]').click();
await v.waitForFunction(([r, a]) => { const t = localStorage.getItem("bamcast.t." + r); return t && JSON.parse(t) !== a; }, [ROOM, tk2]);
const tk3 = JSON.parse(await ls(v, "t." + ROOM));
ok(await fr.waitForFunction(([r, x]) => JSON.parse(localStorage.getItem("bamcast.t." + r)) === x, [ROOM, tk3], { timeout: 15000 }).then(() => true).catch(() => false), "친구 폰이 새 티켓으로 따라감(사라지지 않음)");
ok(await fr.locator('[data-act="scan"]').count() > 0, "친구 폰은 그대로 티켓 화면");
const myShop = (await snap(ROOM, "&t=" + tk3)).myTicket.stops[0].id;

// ② 사장님 폰을 연 채로 찍기 → 파랑, 진행판 「처음 상태로」 → 다시 티켓·찍기 → 또 파랑
const o = await page({ ...PHONE, viewport: { width: 390, height: 844 } }, "사장님");
await o.goto(`${BASE}/shop?r=${ROOM}&s=${myShop}&k=${R.keys[myShop]}`);
await o.waitForSelector(".code");
const scanPay = async () => {
  const code = (await o.locator(".code").textContent()).replace(/\D/g, "");
  await v.goto(`${BASE}/?r=${ROOM}#pay=${myShop}.${code}`);
  await v.waitForSelector('[data-act="amt"]');
  for (const k of "30000") await v.locator(`[data-act="amt"][data-k="${k}"]`).click();
  await v.locator('[data-act="pay"]').click();
};
await scanPay();
ok(await o.waitForSelector(".res.ok", { timeout: 10000 }).then(() => true).catch(() => false), "처음: 손님이 찍으면 사장님 폰 파랑");
await o.locator('[data-act="rclose"]').click();
await post("reset", ROOM, { admin: R.admin });
await sleep(1500);
await home(v);
await v.locator('[data-act="take"]').click();
await v.waitForSelector('[data-act="scan"]');
const after = (await snap(ROOM, "&t=" + JSON.parse(await ls(v, "t." + ROOM)))).myTicket.stops.map((s) => s.id);
ok(after.includes(myShop), "처음 상태로 뒤 새 티켓에도 같은 가게", after);
await scanPay();
ok(await o.waitForSelector(".res.ok", { timeout: 10000 }).then(() => true).catch(() => false), "처음 상태로 뒤에도(사장님 화면을 다시 안 열어도) 찍으면 파랑");
await shot(o, "2_사장님_처음상태로뒤_파랑");

// ③ 티켓 없는 브라우저(다른 앱 안 브라우저 등)로 계산대 QR → 맨 위 안내, 화면 안에 보임
const n = await page(PHONE, "티켓 없음");
await n.goto(`${BASE}/?r=${ROOM}#pay=${myShop}.123456`);
await n.waitForSelector(".alert");
const al = await n.locator(".alert").boundingBox();
ok(al && al.y >= 0 && al.y + al.height < 844 - 120 && (await n.locator(".alert").getAttribute("role")) === "alert", "티켓 없음 안내가 맨 위 화면 안(고정 단추 위)", al);
ok(/쿠폰을 받은 브라우저/.test(await n.locator(".alert").innerText()), "안내에 「쿠폰을 받은 브라우저에서」");
await shot(n, "3_티켓없음_안내");

// ④ 키 작은 폰: 금액 키 맨 아랫줄(00·0·지우기)이 고정 단추 위에 다 보임
for (const [w, h] of [[375, 553], [360, 640]]) {
  const p = await page({ ...PHONE, viewport: { width: w, height: h } }, `작은폰${w}`);
  await p.goto(`${BASE}/?r=${ROOM}`);
  await toRec(p); await p.waitForSelector('[data-act="take"]');
  await p.locator('[data-act="take"]').click();
  await p.waitForSelector('[data-act="scan"]');
  const sid = (await snap(ROOM, "&t=" + JSON.parse(await ls(p, "t." + ROOM)))).myTicket.stops[0].id;
  const code = (await post("status", ROOM, { shop: sid, key: R.keys[sid], status: "여유" })).myShop?.code;
  await p.goto(`${BASE}/?r=${ROOM}#pay=${sid}.${code}`);
  await p.waitForSelector('[data-act="amt"][data-k="0"]');
  const zero = await p.locator('[data-act="amt"][data-k="0"]').boundingBox(), dock = await p.locator(".dock").boundingBox();
  ok(zero.y + zero.height <= dock.y + 1 && zero.y >= 0, `${w}×${h}: 「0」 키가 고정 단추에 안 가림(키 아래 ${Math.round(zero.y + zero.height)}, 단추 위 ${Math.round(dock.y)})`);
  ok(zero.height >= 44, `${w}×${h}: 키 높이 44px 이상`, zero.height);
  await shot(p, `4_금액_${w}x${h}`);
}

// ⑤ 360px 영어·태국어, 티켓 있음: 머리줄 제목이 세로로 부서지지 않음(두 줄 안)
for (const lang of ["en", "th"]) {
  const p = await page({ ...PHONE, viewport: { width: 360, height: 740 }, locale: lang === "en" ? "en-US" : "th-TH" }, `머리줄${lang}`);
  await p.goto(`${BASE}/?r=${ROOM}`);
  await p.evaluate((l) => localStorage.setItem("bamcast.lang", JSON.stringify(l)), lang);
  await p.reload();
  await toRec(p); await p.waitForSelector('[data-act="take"]');
  await p.locator('[data-act="take"]').click();
  await p.waitForSelector('[data-act="scan"]');
  await home(p);
  const hh = await p.locator(".top h1").boundingBox(), top = await p.locator(".top").boundingBox();
  const sw = await p.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
  ok(hh.height <= 60 && top.height <= 120 && sw <= 0, `360px ${lang}: 머리줄 제목 두 줄 안·가로 넘침 없음(제목 ${Math.round(hh.height)}px, 머리줄 ${Math.round(top.height)}px, 넘침 ${sw})`);
  await shot(p, `5_머리줄_${lang}_360`);
}

// 한국어 390px(티켓 있음)은 전처럼 머리줄 한 줄(단추가 둘째 줄로 내려가지 않음)
await home(v);
const kt = await v.locator(".top").boundingBox();
ok(kt.height <= 80, `한국어 390px 머리줄 한 줄(${Math.round(kt.height)}px)`);

// ⑥ 귀가 신청: 성별·다시 누름 번호가 폰에 안 남음
await post("clock", ROOM, { admin: R.admin, h: 0 });
await v.goto(`${BASE}/?r=${ROOM}`);
await v.evaluate(() => localStorage.setItem("bamcast.rideGender", JSON.stringify("여")));
await v.reload();
await v.waitForSelector('[data-act="ride"]');
ok((await ls(v, "rideGender")) === null, "전에 남은 성별 값은 열자마자 지움");
await v.locator('[data-act="ride"]').first().click();
await v.waitForSelector('[data-act="rdir"]');
await v.locator('[data-act="rdir"]').first().click();
await v.locator('[data-act="rverify"]').click(); await v.waitForSelector(".idok");
await v.locator('[data-act="rgo"]').click();
await v.waitForFunction((r) => localStorage.getItem("bamcast.r." + r), ROOM, { timeout: 10000 });
ok((await ls(v, "rideGender")) === null && (await ls(v, "q." + ROOM)) === null, "신청 뒤 성별·다시 누름 번호가 폰에 없음");
await v.locator('[data-act="rcancel"]').click();
await post("clock", ROOM, { admin: R.admin, h: 22 });

// ⑦ 가게 목록 판을 열고 내린 채로 다른 폰이 티켓을 받아도 그대로, 접는 칸 열린 채
const w = await page({ ...PHONE, viewport: { width: 390, height: 700 } }, "목록");
await w.goto(`${BASE}/?r=${ROOM}`);
await w.waitForSelector(".how summary");
await w.locator(".how summary").click();
await w.locator('[data-act="list"]').click();
await w.waitForSelector(".sheet .list");
await w.evaluate(() => { const s = document.querySelector(".sheet"); s.scrollTop = 200; s.dataset.mark = "1"; });
await post("ticket", ROOM, { people: 2, stops: ["ka"] });
await sleep(2500);
const st = await w.evaluate(() => { const s = document.querySelector(".sheet"); return { top: s && s.scrollTop, same: s && s.dataset.mark === "1", how: document.querySelector(".how")?.open }; });
ok(st.same && st.top >= 150, "다른 폰이 눌러도 가게 목록 판이 맨 위로 안 튐", st);
await w.locator('[data-act="close"]').first().click({ force: true });
await post("ticket", ROOM, { people: 3, stops: ["ta"] });
await sleep(2500);
ok(await w.evaluate(() => document.querySelector(".how")?.open === true), "다른 폰이 눌러 다시 그려도 「예보 보는 법」 열린 채");

// ⑧ 찍기 화면에서 카메라 켠 뒤 언어를 바꾸면 카메라를 끄고 「카메라 켜기」 단추가 다시 나옴
// 다시 들어오면 처음부터(12/18)라 받은 티켓은 링크로 엶
await v.goto(`${BASE}/?r=${ROOM}#t=${JSON.parse(await ls(v, "m." + ROOM))}`);
await v.waitForSelector('[data-act="scan"]');
await v.locator('[data-act="scan"]').first().click();
await v.locator('[data-act="cam"]').click();
await v.waitForSelector("video#v", { timeout: 5000 }).catch(() => {});
await sleep(1500);
await v.locator('[data-act="lang"]').click();
await v.locator('[data-act="setlang"][data-l="en"]').click();
await sleep(500);
const cam = await v.evaluate(() => ({ btn: !!document.querySelector('[data-act="cam"]'), vid: !!document.querySelector("video#v"), live: [...document.querySelectorAll("video")].some((x) => x.srcObject && x.srcObject.getTracks().some((t) => t.readyState === "live")) }));
ok(cam.btn && !cam.vid && !cam.live, "찍기 화면에서 언어를 바꾸면 카메라 꺼짐, 「카메라 켜기」 다시", cam);
await v.evaluate(() => localStorage.setItem("bamcast.lang", JSON.stringify("ko")));

ok(errors.length === 0, "브라우저 오류 없음", errors.slice(0, 5));
await browser.close();
console.log(`#62 폰 고침 화면 시험: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
