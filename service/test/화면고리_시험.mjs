// 새 앱 화면 끝에서 끝까지 시험(브라우저 여럿): 방 열기 → 손님 티켓 → 사장님 계산대 번호 → 금액 → 양쪽 파랑 화면 → 다시 찍으면 ✕ → 다른 가게면 ! → QR 주소로 바로 금액 칸
//   → 귀가 묶기: 진행판 0시 → 막차 띠 → 티켓 귀가 줄 → 같은 방향·성별 두 사람 묶임(같은 차 번호) → 진행판 가상 손님 → 시험 단추·취소 → 1시 막차 끊김
//   → 서울시 판: 22시로 → 지도·순위·숫자 → 구청 제안 → 사장님 폰 받기 → 서울시 판 받음 수·손님 할인 시각 → 다른 기기엔 단추 없음 → 정확도·아침 보고서
// 쓰는 법: 내 컴퓨터 서버(wrangler dev, 열쇠 없음)를 띄운 뒤 node test/화면고리_시험.mjs [주소=http://127.0.0.1:8787] [그림 폴더]
// 배포된 주소에는 돌리지 않음(쓰기 요청을 보냄)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.argv[2] || "http://127.0.0.1:8787";
const OUT = process.argv[3] || "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error("내 컴퓨터 주소에만 돌려요"); process.exit(2); }
if (OUT) fs.mkdirSync(OUT, { recursive: true });

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  실패:", m); } };
const errors = [];

const args = ["--no-sandbox", "--use-fake-ui-for-media-stream"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };

async function page(ctxOpts, name) {
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${name}: ${m.text()}`); });
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  return p;
}
const shot = async (p, f) => { if (OUT) { await p.evaluate("document.fonts.ready"); await p.screenshot({ path: `${OUT}/${f}.png` }); } };
// 15px 아래 글자, 가로 넘침
async function look(p, name) {
  const r = await p.evaluate(() => {
    const small = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent.trim(), el = n.parentElement;
      if (!t || !el) continue;
      const cs = getComputedStyle(el), bb = el.getBoundingClientRect();
      if (cs.visibility === "hidden" || cs.display === "none" || !bb.width) continue;
      if (parseFloat(cs.fontSize) < 15) small.add(`${parseFloat(cs.fontSize)}px「${t.slice(0, 20)}」`);
    }
    const se = document.scrollingElement;
    return { small: [...small], over: se.scrollWidth - se.clientWidth };
  });
  ok(r.small.length === 0, `${name}: 15px 아래 글 ${r.small.join(", ")}`);
  ok(r.over <= 0, `${name}: 가로 넘침 ${r.over}px`);
}
const tap = async (p, sel) => { await p.locator(sel).first().click(); };
async function typeDigits(p, act, digits) { for (const d of digits) await tap(p, `[data-act="${act}"][data-k="${d}"]`); }
const ownerCode = async (o) => (await o.locator(".code").textContent()).replace(/\D/g, "");

// 1) 시험용 방 열기(PC)
const pc = await page({ viewport: { width: 1280, height: 860 }, locale: "ko-KR" }, "방");
await pc.goto(BASE + "/demo");
await pc.waitForSelector('[data-act="open"]');
await look(pc, "방 열기 전");
await tap(pc, '[data-act="open"]');
await pc.waitForURL(/\/demo\?r=\d{4}$/);
const ROOM = new URL(pc.url()).searchParams.get("r");
await pc.waitForSelector(".shop .qrb svg");
const keys = await pc.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.demo." + r)).keys, ROOM);
ok(Object.keys(keys).length === 8, "사장님 열쇠 8개");
ok((await pc.locator(".shop").count()) === 8, "사장님 주소 8줄");
console.log("방", ROOM);

// 2) 손님: 4명으로 티켓
const v = await page(PHONE, "손님");
await v.goto(`${BASE}/?r=${ROOM}`);
await v.waitForSelector('[data-act="take"]');
for (let i = 0; i < 2; i++) await tap(v, '[data-act="ppl"][data-d="1"]');
await shot(v, "1_손님_첫화면");
await look(v, "손님 첫 화면");
await tap(v, '[data-act="take"]');
await v.waitForSelector('[data-act="scan"]');
const tk = await v.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.t." + r)), ROOM);
const snapT = await (await fetch(`${BASE}/api/live?r=${ROOM}&t=${tk}`)).json();
const stops = snapT.myTicket.stops;
ok(snapT.myTicket.people === 4, "티켓 4명");
const c1 = stops.find((s) => s.coupon), c2 = stops.find((s) => s.coupon && s.id !== c1?.id);
ok(!!c1, "쿠폰 있는 가게가 티켓에 있음");
console.log("티켓", tk, stops.map((s) => `${s.name}${s.coupon ? "(쿠폰 " + s.coupon.per + ")" : ""}`).join(" → "));
await shot(v, "2_손님_티켓");
await look(v, "손님 티켓");

// 3) 사장님(쿠폰 첫 가게)
const o = await page(PHONE, "사장님");
await o.goto(`${BASE}/shop?r=${ROOM}&s=${c1.id}&k=${keys[c1.id]}`);
await o.waitForSelector(".qrbox svg");
await o.waitForFunction(() => /오는 중 1팀/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
ok(/오는 중 1팀 · 4명/.test(await o.innerText("body")), "사장님 화면 오는 중 1팀 · 4명");
await shot(o, "3_사장님_계산대");
await look(o, "사장님 계산대");

// 4) 손님: 번호 6자리 → 4만 원 → 8,000원
await tap(v, '[data-act="scan"]');
await shot(v, "4_손님_찍기");
await look(v, "손님 찍기");
await tap(v, '[data-act="code"]');
await typeDigits(v, "dig", await ownerCode(o));
await v.waitForSelector("#amt");
await typeDigits(v, "amt", "40000");
ok(/할인 8,000원/.test(await v.innerText("#prev")), "미리 보기 8,000원");
await shot(v, "5_손님_금액");
await look(v, "손님 금액");
await tap(v, '[data-act="pay"]');
await v.waitForSelector(".res.ok");
ok(/8,000원 할인/.test(await v.innerText(".res")), "손님 파랑 8,000원");
await shot(v, "6_손님_할인확인");
await look(v, "손님 할인 확인");
await o.waitForSelector(".res.ok", { timeout: 15000 }).catch(() => {});
const oText = await o.innerText("body");
ok(/8,000원\s*빼 주세요/.test(oText), "사장님 파랑 8,000원 빼 주세요");
ok(/4명 × 2,000원/.test(oText), "사장님 셈 4명 × 2,000원");
await shot(o, "7_사장님_할인확인");
await look(o, "사장님 할인 확인");
await tap(o, '[data-act="rclose"]');
ok(/쓴 쿠폰\s*1장/.test(await o.innerText(".stats")), "사장님 쓴 쿠폰 1장");

// 5) 같은 가게 다시 → ✕
await tap(v, '[data-act="done"]');
await v.waitForSelector(".tk");
await shot(v, "8_손님_티켓_도장");
await tap(v, '[data-act="scan"]');
await tap(v, '[data-act="code"]');
await typeDigits(v, "dig", await ownerCode(o));
await v.waitForSelector(".res.used");
ok(true, "손님 ✕");
await shot(v, "9_손님_이미씀");
await look(v, "손님 이미 씀");
await o.waitForSelector(".res.used", { timeout: 15000 }).catch(() => {});
ok(await o.locator(".res.used").count() === 1, "사장님 ✕");
await shot(o, "10_사장님_이미씀");
await look(o, "사장님 이미 씀");
await tap(o, '[data-act="rclose"]');
await tap(v, '[data-act="done"]');

// 6) 티켓에 없는 가게 → !
const otherId = Object.keys(keys).find((id) => !stops.some((s) => s.id === id));
const o2 = await page(PHONE, "다른 사장님");
await o2.goto(`${BASE}/shop?r=${ROOM}&s=${otherId}&k=${keys[otherId]}`);
await o2.waitForSelector(".qrbox svg");
await tap(v, '[data-act="scan"]');
await tap(v, '[data-act="code"]');
await typeDigits(v, "dig", await ownerCode(o2));
await v.waitForSelector(".res.other");
ok(c2 ? (await v.innerText(".res")).includes(c2.name) : true, "손님 ! 에 내 쿠폰 가게 이름");
await shot(v, "11_손님_다른가게");
await o2.waitForSelector(".res.other", { timeout: 15000 }).catch(() => {});
ok(await o2.locator(".res.other").count() === 1, "다른 사장님 !");
await shot(o2, "12_사장님_다른가게");
await look(o2, "사장님 다른 가게");
await tap(v, '[data-act="done"]');

// 7) 계산대 QR 주소(폰 기본 카메라로 찍은 것과 같음) → 바로 금액 칸, 적게 쓰면 결제의 20%
if (c2) {
  const o3 = await page(PHONE, "둘째 사장님");
  await o3.goto(`${BASE}/shop?r=${ROOM}&s=${c2.id}&k=${keys[c2.id]}`);
  await o3.waitForSelector(".qrbox svg");
  // 앱이 열린 같은 탭에 QR 주소가 들어옴(주소 뒤만 바뀜): 이미 쓴 첫 가게 → ✕
  await v.goto(`${BASE}/?r=${ROOM}#pay=${c1.id}.${await ownerCode(o)}`);
  await v.waitForSelector(".res.used", { timeout: 15000 });
  ok(true, "같은 탭 QR 주소도 처리");
  await tap(v, '[data-act="done"]');
  // 새 탭으로 QR 주소를 엶(폰 기본 카메라) → 바로 금액 칸
  const code = await ownerCode(o3);
  const v2 = await v.context().newPage();
  v2.on("pageerror", (e) => errors.push(`손님 새 탭: ${e.message}`));
  await v.close();
  const vv = v2;
  await vv.goto(`${BASE}/?r=${ROOM}#pay=${c2.id}.${code}`);
  await vv.waitForSelector("#amt", { timeout: 15000 });
  ok(true, "QR 주소로 바로 금액 칸");
  await typeDigits(vv, "amt", "12000");
  const want = Math.min(4 * c2.coupon.per, 2400);
  ok((await vv.innerText("#prev")).includes(want.toLocaleString("ko-KR") + "원"), `적게 쓰면 ${want}원`);
  await shot(vv, "13_손님_QR주소_금액");
  await tap(vv, '[data-act="pay"]');
  await vv.waitForSelector(".res.ok");
  await o3.waitForSelector(".res.ok", { timeout: 15000 }).catch(() => {});
  ok(/결제의 20%까지|명 ×/.test(await o3.innerText("body")), "둘째 사장님 셈 줄");
  await shot(o3, "14_사장님_결제20퍼");
  // 사장님 상태 바꾸기·되돌리기
  await tap(o3, '[data-act="rclose"]');
  await tap(o3, '[data-act="status"][data-s="만석"]');
  await o3.waitForSelector('.seg .sel:has-text("만석")');
  ok(await o3.locator('[data-act="undo"]').count() === 1, "되돌리기 단추");
  await tap(o3, '[data-act="undo"]');
  await o3.waitForFunction(() => !document.querySelector('.seg .sel')?.textContent.includes("만석"));
  ok(true, "되돌리기 됨");
}

// 8) 진짜 카메라 길: 다른 가게 사장님 화면의 QR을 가짜 카메라 영상으로 넣어 손님 앱이 읽는지(qr-scanner) → !
{
  const dir = fs.mkdtempSync("/tmp/qrcam-");
  if (await o2.locator('[data-act="rclose"]').count()) await tap(o2, '[data-act="rclose"]');
  await o2.locator(".qrbox").screenshot({ path: `${dir}/qr.png` });
  execSync(`ffmpeg -loglevel error -y -loop 1 -i ${dir}/qr.png -vf "scale=360:360,pad=640:480:140:60:white" -t 4 -r 10 -pix_fmt yuv420p ${dir}/qr.y4m`);
  const b2 = await chromium.launch({ args: [...args, "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${dir}/qr.y4m`] });
  const cx = await b2.newContext(PHONE);
  await cx.addInitScript(([r, t]) => localStorage.setItem("bamcast.t." + r, JSON.stringify(t)), [ROOM, tk]);
  const vc = await cx.newPage();
  vc.on("pageerror", (e) => errors.push(`카메라 손님: ${e.message}`));
  await vc.goto(`${BASE}/?r=${ROOM}`);
  await vc.waitForSelector(".tk");
  // 쿠폰을 다 써서 찍기 단추가 없으면 바로 찍기 화면으로
  await vc.evaluate(() => { const b = document.querySelector('[data-act="scan"]'); if (b) b.click(); else { const x = document.createElement("button"); x.dataset.act = "scan"; document.body.append(x); x.click(); } });
  await tap(vc, '[data-act="cam"]');
  const got = await vc.waitForSelector(".res.other", { timeout: 20000 }).then(() => true).catch(() => false);
  ok(got, "카메라로 계산대 QR 읽음");
  if (!got) console.log("  카메라 화면 글:", (await vc.innerText("body")).slice(0, 200));
  await b2.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

// 9) 진행판 숫자
await pc.waitForTimeout(1500);
const nums = await pc.innerText(".nums");
ok(/티켓\s*1장/.test(nums), "진행판 티켓 1장");
ok(/쓴 쿠폰\s*2\//.test(nums) || !c2, "진행판 쓴 쿠폰 2");
await shot(pc, "15_진행판");
await look(pc, "진행판");

// 10) 귀가 묶기: 진행판이 시각을 0시로 → 손님 둘이 같은 방향·출발편·성별로 묶임
const textOf = async (p) => (await p.innerText("body")).replace(/\s+/g, " ");
const waitText = (p, re, ms = 15000) => p.waitForFunction((src) => new RegExp(src).test(document.body.innerText.replace(/\s+/g, " ")), re.source, { timeout: ms }).then(() => true).catch(() => false);
await tap(pc, '[data-act="clock"][data-h="0"]');
ok(await waitText(pc, /시연 시각 0시/), "진행판 시각 0시");
const r1 = await page(PHONE, "귀가 손님1");
await r1.goto(`${BASE}/?r=${ROOM}`);
await r1.waitForSelector(".band");
ok(/막차까지 43분/.test(await r1.innerText(".band")), "첫 화면 띠: 막차까지 43분(0시, 홍대입구 0:43)");
ok(/같이 타기 1인 [\d,]+원부터/.test(await r1.innerText(".band")), "첫 화면 띠: 같이 타기 1인 얼마부터");
await shot(r1, "16_손님_첫화면_막차띠");
await look(r1, "손님 첫 화면 막차 띠");
await tap(r1, '[data-act="take"]');
await r1.waitForSelector(".st.rd");
ok(/같이 타기/.test(await r1.innerText(".st.rd")), "티켓에 귀가 줄");
await shot(r1, "17_손님_티켓_귀가줄");
await tap(r1, ".st.rd");
await r1.waitForSelector('[data-act="rgo"]');
ok(await r1.locator('[data-act="rgo"]').isDisabled(), "성별 고르기 전에는 잡기 단추 꺼짐");
ok(/0:28까지 묶임을 정해요/.test(await textOf(r1)), "막차 15분 전(0:28)까지 묶임");
ok((await r1.locator('[data-act="rslot"]').count()) === 3, "0시엔 출발편 셋");
await tap(r1, '[data-act="rgen"][data-v="여"]');
await shot(r1, "18_손님_같이타기_고르기");
await look(r1, "같이 타기 고르기");
await tap(r1, '[data-act="rgo"]');
ok(await waitText(r1, /같은 방향 찾는 중/), "첫 신청: 찾는 중");
await shot(r1, "19_손님_찾는중");
await look(r1, "찾는 중");
const r2 = await page(PHONE, "귀가 손님2");
await r2.goto(`${BASE}/?r=${ROOM}`);
await r2.waitForSelector(".band");
await tap(r2, ".band");
await tap(r2, '[data-act="rgen"][data-v="여"]');
await tap(r2, '[data-act="rgo"]');
ok(await waitText(r2, /묶였어요 · 2명/), "둘째 신청: 바로 묶였어요 2명");
ok(await waitText(r1, /묶였어요 · 2명/), "첫 손님 화면도 묶였어요 2명(새로 고침 없이)");
const plate1 = await r1.innerText(".plate b"), plate2 = await r2.innerText(".plate b");
ok(plate1 === plate2 && /^서울 \d{2}바 \d{4}$/.test(plate1), `두 사람 같은 차 번호 ${plate1}`);
await shot(r2, "20_손님_묶였어요");
await look(r2, "묶였어요");
await tap(r1, '[data-act="back"]');
await r1.waitForSelector(".tk");
ok(/묶였어요 2명/.test(await r1.innerText(".st.rd")), "닫으면 티켓으로, 귀가 줄 묶였어요 2명");
// 진행판: 묶음 목록, 가상 손님 한 명 → 두 손님 화면 3명
ok(await waitText(pc, /같이 타기 신청 2명 · 묶임 1 · 기다림 0/), "진행판 같이 타기 2명 묶임 1");
await shot(pc, "21_진행판_귀가");
await look(pc, "진행판 귀가");
await tap(pc, '.rides [data-act="fake"]');
ok(await waitText(r2, /묶였어요 · 3명/), "진행판 가상 손님 → 손님 화면 3명");
ok(!(await r2.locator('.note:has-text("한 명 더 묶이면")').count()), "3명이면 「한 명 더」 줄 없음");
ok(await waitText(pc, /3명\(가상 1\)/), "진행판 3명(가상 1)");
ok(!(await pc.locator('.rides [data-act="fake"]').count()), "다 찬 묶음엔 가상 손님 단추 없음");
// 다른 성별은 따로, 손님 화면 시험 단추, 취소
const r3 = await page(PHONE, "귀가 손님3");
await r3.goto(`${BASE}/?r=${ROOM}`);
await r3.waitForSelector(".band");
await tap(r3, ".band");
await tap(r3, '[data-act="rgen"][data-v="남"]');
await tap(r3, '[data-act="rgo"]');
ok(await waitText(r3, /같은 방향 찾는 중/), "다른 성별은 따로 찾는 중");
await tap(r3, '[data-act="rfake"]');
ok(await waitText(r3, /묶였어요 · 2명/), "시험 단추로 2명");
ok(/남성끼리/.test(await textOf(r3)), "남성끼리 표시");
await tap(r3, '[data-act="rcancel"]');
await r3.waitForSelector(".band");
ok(/막차까지 43분/.test(await r3.innerText(".band")), "기록 지우면 첫 화면 띠로");
ok(await r3.evaluate((r) => localStorage.getItem("bamcast.r." + r), ROOM) === "null" || await r3.evaluate((r) => localStorage.getItem("bamcast.r." + r), ROOM) === null, "폰에 남은 신청 번호 없음");
ok(await waitText(pc, /같이 타기 신청 3명/), "진행판: 취소한 묶음(가상만 남음)은 사라짐");
// 1시: 막차 끊김
await tap(pc, '[data-act="clock"][data-h="1"]');
ok(await waitText(r3, /막차가 끊겼어요/), "1시 첫 화면 띠: 막차가 끊겼어요");
await shot(r3, "22_손님_1시_막차끊김");
await look(r3, "1시 첫 화면");

// 11) 서울시 판(PC 1440): 구청 제안 → 사장님 받기 → 서울시 판·손님에 바로 이어짐
await tap(pc, '[data-act="clock"][data-h="22"]');
ok(await waitText(pc, /시연 시각 22시/), "진행판 시각 22시로");
const city = await pc.context().newPage();
city.on("console", (m) => { if (m.type() === "error") errors.push(`서울시 판: ${m.text()}`); });
city.on("pageerror", (e) => errors.push(`서울시 판: ${e.message}`));
await city.setViewportSize({ width: 1440, height: 900 });
await city.goto(`${BASE}/city?r=${ROOM}`);
await city.waitForSelector(".band h2");
ok(/홍대·합정, 23시 평소 수준\s*평소 금요일보다 \+6%/.test(await city.innerText(".band h2")), "띠: 홍대·합정 23시 평소 수준 +6%(10/23 1시간 뒤 예보)");
ok(await city.locator(".rank li").count() === 10, "번화가 10곳 순위");
ok(await city.locator(".map svg path").count() > 400, "지도 동 모양");
ok(await city.locator("#chart svg path").count() === 3, "사람 수 그림 줄 셋(실제·예보·평소)");
const cNums = (await city.innerText(".nums")).replace(/\s+/g, " ");
ok(/티켓 [1-9]\d*\s*팀/.test(cNums) && /골목 가게 계산 [1-9]\d*\s*건/.test(cNums), `서울시 판 숫자 = 방 기록(${cNums})`);
await look(city, "서울시 판 오늘 밤");
await shot(city, "23_서울시판_오늘밤");
const want = +(await city.innerText('[data-act="propose"]')).match(/(\d+)곳/)[1];
await tap(city, '[data-act="propose"]');
ok(await waitText(city, new RegExp(`${want}곳 중 0곳 받음`)), `제안 보냄 ${want}곳 중 0곳 받음`);
ok(/구청 제안 보냄: 23:00 골목 할인 열기/.test(await city.innerText(".evs")), "방금 일어난 일에 제안 보냄");
// 제안 받은 가게(사장님 열쇠로 찾음) → 사장님 폰 받기
let target = null;
for (const [id, k] of Object.entries(keys)) {
  const j = await city.evaluate(async ([r, id, k]) => (await fetch(`/api/live?r=${r}&s=${id}&k=${k}`)).json(), [ROOM, id, k]);
  if (j.myShop && j.myShop.prop && !j.myShop.prop.ans) { target = { id, k, name: j.myShop.name }; break; }
}
ok(!!target, "제안 받은 가게 있음");
const ow = await page(PHONE, "제안 사장님");
await ow.goto(`${BASE}/shop?r=${ROOM}&s=${target.id}&k=${target.k}`);
await ow.waitForSelector(".prop");
ok(/23시도 골목 할인 열기/.test(await ow.innerText(".prop")), "사장님 폰: 23시도 골목 할인 열기");
ok(/평소보다 \+6%/.test(await ow.innerText(".prop")), "사장님 폰: 이 동네 23시 평소보다 +6%");
await shot(ow, "24_사장님_구청제안");
await look(ow, "사장님 구청 제안");
await tap(ow, '[data-act="ans"][data-y="1"]');
ok(await waitText(ow, /구청 제안 받음 · 23시 할인 열림/), "사장님 받음 → 23시 할인 열림");
ok(await waitText(city, new RegExp(`${want}곳 중 1곳 받음`)), "서울시 판 새로 고침 없이 1곳 받음");
ok(new RegExp(`${target.name} 구청 제안 받음`).test(await city.innerText(".evs")), "방금 일어난 일에 사장님 받음");
const vShop = await city.evaluate(async ([r, id]) => (await (await fetch(`/api/live?r=${r}`)).json()).shops.find((x) => x.id === id), [ROOM, target.id]);
ok(vShop.hours.includes(23), "손님 쪽 가게 할인 시각에 23시 더해짐");
await shot(city, "25_서울시판_받음");
// 다른 기기(방 열쇠 없음)는 보기만
const other = await page({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" }, "서울시 판 다른 기기");
await other.goto(`${BASE}/city?r=${ROOM}`);
await other.waitForSelector(".band h2");
ok(await other.locator('[data-act="propose"]').count() === 0, "다른 기기엔 제안 단추 없음");
// 예보 정확도·아침 보고서
await tap(city, '[data-act="tab"][data-t="acc"]');
await city.waitForSelector(".accp");
ok(/87%/.test(await city.innerText(".accp")) && /20%/.test(await city.innerText(".accp")), "정확도: 1시간 앞 87% · 지난주 그대로 20%");
await look(city, "서울시 판 정확도");
await shot(city, "26_서울시판_정확도");
await tap(city, '[data-act="tab"][data-t="report"]');
await city.waitForSelector(".rep");
const rep = (await city.innerText(".rep")).replace(/\s+/g, " ");
ok(await city.locator(".rep tbody tr").count() === 8, "보고서 가게 8줄");
ok(new RegExp(`구청 제안\\(23시 할인\\) ${want}곳 중 1곳 받음`).test(rep), "보고서에 구청 제안 받음 수");
ok(await city.evaluate(() => getComputedStyle(document.querySelector(".rep")).position) === "static", "보고서는 페이지 안(폰 서랍처럼 뜨지 않음)");
const gw0 = await city.evaluate(() => ({ g: document.querySelector(".gw")?.innerText.replace(/\s+/g, " "), aim: document.querySelectorAll(".rep .aim").length, wait: !!document.querySelector(".aist") }));
ok(/잘된 곳 \S/.test(gw0.g || "") && /걱정되는 곳 \S/.test(gw0.g || "") && gw0.aim === 0 && !gw0.wait, `AI 꺼짐: 잘된 곳·걱정되는 곳 정해진 문장, AI 표시·기다림 없음 ${JSON.stringify(gw0)}`);
await look(city, "서울시 판 보고서");
await shot(city, "27_서울시판_보고서");
// 서울시 아침 보고서 AI 판단 세 문장(방에 계산 기록이 있을 때): AI가 켜졌을 때 모양을 브라우저 안 가짜 답으로(실제 AI·배포한 곳 안 부름)
//     기다리는 동안 「AI가 판단 문장을 쓰는 중」 → 세 문장, AI가 쓴 문장 옆에만 작은 AI 표시 → 넓은 화면 두 칸·좁은 화면 한 칸
const rp = await page({ viewport: { width: 1280, height: 860 }, locale: "ko-KR" }, "서울시 판 AI 보고서");
// 가짜 AI 문장도 이 방의 정해진 문장(로컬 서버, AI 꺼짐)에 있는 숫자로만 만듦(그림에 지어낸 숫자가 찍히지 않게), 걱정되는 곳은 AI가 못 쓴 경우(정해진 문장)
let BR = null, briefN = 0;
await rp.route("**/api/status", (rt) => rt.fulfill({ json: { ai: true } }));
await rp.route("**/api/brief*", async (rt) => {
  briefN++;
  const j = await (await rt.fetch()).json();
  const [, pk, hh, lvl, gn, gr] = j.lead.match(/최대 ([+-]?\d+%)\((\d+)시\)로 (.+?), .*낮 12시 예보 평균 ([\d.]+)%p · 1시간 앞 예보 ([\d.]+)%p/);
  const near = +gr <= +gn ? `1시간 앞 예보(평균 ${gr}%p 차이)가 낮 12시 예보(${gn}%p)보다 실제에 가까웠음` : `낮 12시 예보(평균 ${gn}%p 차이)가 1시간 앞 예보(${gr}%p)보다 실제에 가까웠음`;
  BR = { lead: `지난밤 홍대·합정은 ${hh}시에 평소보다 ${pk}로 가장 많았지만 ${lvl}이었고, ${near}`, good: `${j.good}, 골목 쿠폰이 실제 계산까지 이어짐`, worry: j.worry, ai: ["lead", "good"] };
  await new Promise((r) => setTimeout(r, 1500));
  await rt.fulfill({ json: BR });
});
await rp.goto(`${BASE}/city?r=${ROOM}`);
await rp.waitForSelector(".band h2");
await tap(rp, '[data-act="tab"][data-t="report"]');
await rp.waitForSelector(".rep .gw");
ok(await rp.waitForSelector(".aist", { timeout: 4000 }).then(() => true).catch(() => false), "AI 켬: 기다리는 동안 「AI가 판단 문장을 쓰는 중」");
ok(/AI가 판단 문장을 쓰는 중/.test(await rp.innerText(".aist").catch(() => "")), "기다림 문구");
await rp.evaluate(() => document.querySelector(".rep .lead").scrollIntoView({ block: "center" }));
await shot(rp, "49_서울시판_AI문장_기다림");
ok(await rp.waitForSelector(".aist", { state: "detached", timeout: 6000 }).then(() => true).catch(() => false), "답이 오면 기다림 문구 사라짐");
const br = await rp.evaluate(() => {
  const q = (s) => document.querySelector(s), gw = q(".rep .gw"), ps = [...gw.querySelectorAll("p")];
  return { lead: q(".rep .lead").innerText.replace(/\s+/g, " "), leadAim: !!q(".rep .lead .aim"), good: ps[0].innerText.replace(/\s+/g, " "), goodAim: !!ps[0].querySelector(".aim"), worry: ps[1].innerText.replace(/\s+/g, " "), worryAim: !!ps[1].querySelector(".aim"),
    cols: getComputedStyle(gw).gridTemplateColumns.split(" ").length, tops: ps.map((p) => Math.round(p.getBoundingClientRect().top)) };
});
ok(br.lead.startsWith(BR.lead) && br.leadAim, `AI 첫 줄 + AI 표시 ${br.lead}`);
ok(br.good.includes(BR.good) && br.goodAim, `AI 잘된 곳 + AI 표시 ${br.good}`);
ok(br.worry.includes(BR.worry) && !br.worryAim, `AI가 안 쓴 걱정되는 곳은 AI 표시 없음 ${br.worry}`);
ok(br.cols === 2 && br.tops[0] === br.tops[1], `1280 폭: 잘된 곳·걱정되는 곳 나란히 두 칸 ${JSON.stringify(br)}`);
ok(briefN === 1, `같은 기록이면 한 번만 부름(${briefN}번)`);
await rp.evaluate(() => document.querySelector(".rep .lead").scrollIntoView({ block: "center" }));
await shot(rp, "50_서울시판_AI문장");
await look(rp, "서울시 판 AI 보고서 1280");
await rp.setViewportSize({ width: 390, height: 844 });
await rp.waitForTimeout(300);
const brm = await rp.evaluate(() => { const gw = document.querySelector(".rep .gw"), ps = [...gw.querySelectorAll("p")]; return { cols: getComputedStyle(gw).gridTemplateColumns.split(" ").length, tops: ps.map((p) => Math.round(p.getBoundingClientRect().top)) }; });
ok(brm.cols === 1 && brm.tops[1] > brm.tops[0], `390 폭: 한 칸으로 위아래 ${JSON.stringify(brm)}`);
await look(rp, "서울시 판 AI 보고서 390");
await rp.evaluate(() => window.scrollTo(0, document.querySelector(".rep .lead").getBoundingClientRect().top + scrollY - 80));
await shot(rp, "51_서울시판_AI문장_폰");
// 서버가 안 되면(오류) 정해진 문장 그대로, AI 표시 없음
await rp.unroute("**/api/brief*");
await rp.route("**/api/brief*", (rt) => rt.fulfill({ status: 500, json: { error: "x" } }));
await rp.setViewportSize({ width: 1280, height: 860 });
const r500 = rp.waitForResponse((x) => x.url().includes("/api/brief"), { timeout: 15000 });
await rp.reload(); // 주소 #report가 남아 보고서 탭이 바로 열림
await rp.waitForSelector(".rep .gw");
ok(await r500.then((x) => x.status() === 500).catch(() => false), "AI 오류 답(500)을 받음");
await rp.waitForSelector(".aist", { state: "detached", timeout: 5000 }).catch(() => {});
ok(await rp.evaluate(() => document.querySelectorAll(".rep .aim").length === 0 && !document.querySelector(".aist") && /^홍대·합정은 평소/.test(document.querySelector(".rep .lead").innerText)), "AI 오류: 정해진 문장 셋, AI 표시·기다림 없음");
// 일부러 낸 500은 브라우저가 오류 줄로 남기므로 그 줄만 뺌(다른 오류는 그대로 셈)
for (let i = errors.length - 1; i >= 0; i--) if (/^서울시 판 AI 보고서: Failed to load resource: .*status of 500/.test(errors[i])) errors.splice(i, 1);
await rp.context().close();

// 12) 손님 화면 다섯 언어: 폰 언어로 자동 → 언어 단추로 바꿈 → 티켓에 언어 저장 → 외국어로 금액·할인 → 귀가(태국어) → 360px 넘침
// 번역 안 된 한국어: 보이는 글과 aria-label에서 한글을 찾음(가게 간판 이름·차 번호처럼 lang="ko"로 밝힌 곳은 뺌)
async function hangul(p, name) {
  const left = await p.evaluate(() => {
    const out = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement, s = n.textContent.trim();
      if (!s || !el || el.closest('[lang="ko"],script,style')) continue;
      if (!el.getBoundingClientRect().width) continue;
      if (/[가-힣]/.test(s)) out.add(s.slice(0, 24));
    }
    for (const el of document.querySelectorAll("[aria-label]")) {
      const a = el.getAttribute("aria-label");
      if (/[가-힣]/.test(a) && !el.closest('[lang="ko"],.plate')) out.add("aria " + a.slice(0, 24));
    }
    if (/[가-힣]/.test(document.title)) out.add("title " + document.title);
    return [...out];
  });
  ok(left.length === 0, `${name}: 번역 안 된 한국어 ${left.join(" / ")}`);
}
await tap(pc, '[data-act="clock"][data-h="22"]');
await waitText(pc, /시연 시각 22시/);
const en = await page({ ...PHONE, locale: "en-US" }, "손님 영어");
await en.goto(`${BASE}/?r=${ROOM}`);
await en.waitForSelector('[data-act="take"]');
ok(await en.evaluate(() => document.documentElement.lang) === "en", "폰 언어 영어 → 영어 화면");
ok(/₩2,000 off per person/.test(await textOf(en)), "영어: ₩2,000 off per person");
ok(await en.locator(".note.ai").count() === 1, "외국어엔 AI 번역 알림 한 줄");
await hangul(en, "영어 첫 화면");
await look(en, "영어 첫 화면");
await shot(en, "30_영어_첫화면");
// 언어 단추 → 다섯 줄 → 태국어
await tap(en, '[data-act="lang"]');
await en.waitForSelector(".lg");
ok(await en.locator(".lg").count() === 5, "언어 고르기 다섯 줄");
ok(await en.locator('.lg[aria-pressed="true"]').getAttribute("data-l") === "en", "지금 언어(영어)에 표시");
await look(en, "언어 고르기");
await hangul(en, "언어 고르기");
await shot(en, "31_언어고르기");
await tap(en, '.lg[data-l="th"]');
await en.waitForFunction(() => document.documentElement.lang === "th");
ok(/ลดคนละ 2,000 วอน/.test(await textOf(en)), "태국어로 바뀜");
await hangul(en, "태국어 첫 화면");
await look(en, "태국어 첫 화면");
await shot(en, "32_태국어_첫화면");
await en.reload();
await en.waitForSelector('[data-act="take"]');
ok(await en.evaluate(() => document.documentElement.lang) === "th", "고른 언어는 다시 열어도 그대로");
// 일·중은 주소 ?lang=
for (const [l, re, f] of [["ja", /1人2,000ウォン引き/, "33_일본어_첫화면"], ["zh", /每人减2,000韩元/, "34_중국어_첫화면"]]) {
  const p = await page(PHONE, "손님 " + l);
  await p.goto(`${BASE}/?r=${ROOM}&lang=${l}`);
  await p.waitForSelector('[data-act="take"]');
  ok(re.test(await textOf(p)), `${l}: 할인 문구`);
  await hangul(p, l + " 첫 화면");
  await look(p, l + " 첫 화면");
  await shot(p, f);
  await p.context().close();
}
// 영어로 되돌려 티켓 → 서버에 en → 계산대 번호 → ₩30,000 → 2명이라 ₩4,000
await tap(en, '[data-act="lang"]');
await tap(en, '.lg[data-l="en"]');
await en.waitForFunction(() => document.documentElement.lang === "en");
await tap(en, '[data-act="take"]');
await en.waitForSelector('[data-act="scan"]');
const tkEn = await en.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.t." + r)), ROOM);
const snapEn = await (await fetch(`${BASE}/api/live?r=${ROOM}&t=${tkEn}`)).json();
ok(snapEn.myTicket.lang === "en", "티켓에 언어 en 저장");
ok(snapEn.myTicket.people === 2, "영어 티켓 2명");
ok(await en.locator(".st .ko").count() > 0, "티켓 가게 이름 밑에 한국어 간판 이름");
await hangul(en, "영어 티켓");
await look(en, "영어 티켓");
await shot(en, "35_영어_티켓");
const cEn = snapEn.myTicket.stops.find((s) => s.coupon);
if (cEn) {
  const oe = await page(PHONE, "사장님(영어 손님)");
  await oe.goto(`${BASE}/shop?r=${ROOM}&s=${cEn.id}&k=${keys[cEn.id]}`);
  await oe.waitForSelector(".qrbox svg");
  await tap(en, '[data-act="scan"]');
  await hangul(en, "영어 찍기");
  await tap(en, '[data-act="code"]');
  await hangul(en, "영어 번호");
  await typeDigits(en, "dig", await ownerCode(oe));
  await en.waitForSelector("#amt");
  await typeDigits(en, "amt", "30000");
  ok(/₩4,000/.test(await en.innerText("#prev")), "영어 미리 보기 ₩4,000(2명 × 2,000, 20%보다 작음)");
  await hangul(en, "영어 금액");
  await look(en, "영어 금액");
  await shot(en, "36_영어_금액");
  await tap(en, '[data-act="pay"]');
  await en.waitForSelector(".res.ok");
  ok(/₩4,000/.test(await en.innerText(".res")), "영어 할인 확인 ₩4,000");
  await hangul(en, "영어 할인 확인");
  await look(en, "영어 할인 확인");
  await shot(en, "37_영어_할인확인");
  await oe.waitForSelector(".res.ok", { timeout: 15000 }).catch(() => {});
  ok(/4,000원\s*빼 주세요/.test(await oe.innerText("body")), "사장님 화면은 한국어 그대로 4,000원 빼 주세요");
  await tap(en, '[data-act="done"]');
  await en.waitForSelector(".tk");
  await hangul(en, "영어 티켓 도장");
  await look(en, "영어 티켓 도장");
  await shot(en, "38_영어_티켓_도장");
  await oe.context().close();
} else ok(false, "영어 티켓에 쿠폰 가게 없음");
// 귀가(태국어, 0시): 띠 → 고르기 → 찾는 중 → 취소
await tap(pc, '[data-act="clock"][data-h="0"]');
await waitText(pc, /시연 시각 0시/);
const th = await page(PHONE, "손님 태국어 귀가");
await th.goto(`${BASE}/?r=${ROOM}&lang=th`);
await th.waitForSelector(".band");
await hangul(th, "태국어 막차 띠");
await tap(th, ".band");
await th.waitForSelector('[data-act="rgo"]');
await tap(th, '[data-act="rgen"][data-v="남"]');
await hangul(th, "태국어 같이 타기 고르기");
await look(th, "태국어 같이 타기 고르기");
await shot(th, "39_태국어_같이타기");
await tap(th, '[data-act="rgo"]');
await th.waitForSelector('[data-act="rfake"]');
await hangul(th, "태국어 찾는 중");
await tap(th, '[data-act="rfake"]');
await th.waitForSelector(".plate");
await hangul(th, "태국어 묶였어요");
await look(th, "태국어 묶였어요");
await shot(th, "40_태국어_묶였어요");
await tap(th, '[data-act="rcancel"]');
await th.waitForSelector(".band");
await th.context().close();
await tap(pc, '[data-act="clock"][data-h="22"]');
await waitText(pc, /시연 시각 22시/);
// 좁은 폰(360px): 다섯 언어 첫 화면·티켓 넘침과 작은 글
const narrow = await page({ ...PHONE, viewport: { width: 360, height: 780 } }, "좁은 폰");
for (const l of ["ko", "en", "th", "ja", "zh"]) {
  await narrow.goto(`${BASE}/?r=${ROOM}&lang=${l}`);
  await narrow.waitForSelector('[data-act="take"]');
  await look(narrow, `360 ${l} 첫 화면`);
}
await narrow.evaluate(([r, id]) => localStorage.setItem("bamcast.t." + r, JSON.stringify(id)), [ROOM, tkEn]);
for (const l of ["ko", "en", "th", "ja", "zh"]) {
  await narrow.goto(`${BASE}/?r=${ROOM}&lang=${l}`);
  await narrow.waitForSelector(".tk");
  await look(narrow, `360 ${l} 티켓`);
  if (l !== "ko") await hangul(narrow, `360 ${l} 티켓`);
  if (l === "th" || l === "zh") await shot(narrow, `41_360_${l}_티켓`);
}

// 13) 진행판 장면 셋: 장면마다 볼 것·AI가 한 일·좋은 점 → 장면 3 누르면 서울시 판이 아침 보고서로 → 태국어로 바꾸기 → 손님 폰 태국어·다시 누르면 원래 언어 → 처음 상태로
await pc.bringToFront();
await pc.waitForSelector(".steps");
ok(await pc.locator('.steps [data-act="scene"]').count() === 3, "진행판 장면 단추 셋");
ok(await pc.getAttribute('[data-act="scene"][data-n="1"]', "aria-pressed") === "true", "처음엔 장면 1");
const say1 = (await pc.innerText(".say")).replace(/\s+/g, " ");
ok(/볼 것/.test(say1) && /AI가 한 일/.test(say1) && /좋은 점/.test(say1), "장면 설명 세 칸");
ok(/87%/.test(say1) && /46%/.test(say1) && /20%/.test(say1), `장면 1 좋은 점에 정확도 87·46·20(${say1.slice(-80)})`);
ok(await pc.locator('[data-act="rec"]').isDisabled() && /녹화본 없음/.test(await pc.innerText('[data-act="rec"]')), "녹화본 파일 없으면 단추 막힘");
// 서울시 판은 처음엔 지금 탭 그대로(첫 연결은 따라가지 않음)
await tap(city, '[data-act="tab"][data-t="today"]');
await city.waitForSelector(".band h2");
await tap(pc, '[data-act="scene"][data-n="2"]');
ok(await pc.waitForFunction(() => document.querySelector('[data-act="scene"][data-n="2"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 8000 }).then(() => true).catch(() => false), "장면 2 눌림");
ok(/계산대 QR/.test(await pc.innerText(".say")) && /4,000원/.test(await pc.innerText(".say")), "장면 2: 계산대 QR · 2명 3만 원 4,000원");
await look(pc, "진행판 장면 2");
await shot(pc, "42_진행판_장면2");
await tap(pc, '[data-act="scene"][data-n="3"]');
ok(await city.waitForSelector(".rep .lead", { timeout: 8000 }).then(() => true).catch(() => false), "장면 3 → 서울시 판이 아침 보고서로");
const lead = await city.innerText(".rep .lead").catch(() => "");
ok(/홍대·합정은 평소 금요일보다 최대 \+\d+%\(\d+시\)/.test(lead) && /낮 12시 예보 평균 [\d.]+%p/.test(lead) && /1시간 앞 예보 [\d.]+%p/.test(lead), `보고서 첫 줄 = 예보와 실제(${lead})`);
ok(await pc.waitForFunction(() => /아침 보고서/.test(document.querySelector(".say")?.textContent || ""), null, { timeout: 8000 }).then(() => true).catch(() => false), "장면 3 설명");
await look(city, "서울시 판 보고서 첫 줄");
await shot(city, "43_서울시판_보고서_첫줄");
// 같은 장면을 다시 눌러도 서울시 판이 따라감(다른 탭 보다가)
await tap(city, '[data-act="tab"][data-t="acc"]');
await city.waitForSelector(".accp");
await tap(pc, '[data-act="scene"][data-n="3"]');
ok(await city.waitForSelector(".rep .lead", { timeout: 8000 }).then(() => true).catch(() => false), "같은 장면 3 다시 → 서울시 판 다시 보고서로");
// 다른 기기 진행판(방 열쇠 없음)은 장면 단추 없이 지금 장면만
const viewer = await page({ viewport: { width: 1280, height: 860 }, locale: "ko-KR" }, "진행판 다른 기기");
await viewer.goto(`${BASE}/demo?r=${ROOM}`);
await viewer.waitForSelector(".steps");
ok(await viewer.locator('[data-act="scene"]').count() === 0 && await viewer.locator('[data-act="lang"]').count() === 0, "다른 기기 진행판엔 장면·언어 단추 없음");
ok(/아침 보고서/.test(await viewer.innerText('.steps [aria-current="step"]').catch(() => "")), "다른 기기도 지금 장면 3 보임");
await viewer.context().close();
// 손님 폰 둘(한국어 폰·영어 폰) → 태국어로 바꾸기 → 둘 다 태국어 → 다시 누르면 각자 원래 언어
const kv = await page(PHONE, "손님 한국어 폰");
await kv.goto(`${BASE}/?r=${ROOM}`);
await kv.waitForSelector('[data-act="take"]');
const ev = await page({ ...PHONE, locale: "en-US" }, "손님 영어 폰");
await ev.goto(`${BASE}/?r=${ROOM}`);
await ev.waitForSelector('[data-act="take"]');
const langOf = (p) => p.evaluate(() => document.documentElement.lang);
ok(await langOf(kv) === "ko" && await langOf(ev) === "en", "처음엔 폰 언어(한국어·영어)");
ok(/태국어로 바꾸기/.test(await pc.innerText('[data-act="lang"]')), "단추 「태국어로 바꾸기」");
await tap(pc, '[data-act="lang"]');
const toLang = (p, l) => p.waitForFunction((l) => document.documentElement.lang === l, l, { timeout: 8000 }).then(() => true).catch(() => false);
ok(await toLang(kv, "th") && await toLang(ev, "th"), "손님 폰 둘 다 태국어로");
await hangul(kv, "진행판이 바꾼 태국어 첫 화면");
ok(await pc.waitForFunction(() => /원래 언어로/.test(document.querySelector('[data-act="lang"]')?.textContent || ""), null, { timeout: 8000 }).then(() => true).catch(() => false), "단추가 「원래 언어로」로");
ok(await pc.getAttribute('[data-act="lang"]', "aria-pressed") === "true", "언어 단추 눌린 모양");
await shot(pc, "44_진행판_태국어");
await shot(kv, "45_손님_진행판태국어");
// 새로 연 손님 폰도 태국어로(방이 태국어인 동안)
const late = await page(PHONE, "늦게 온 손님");
await late.goto(`${BASE}/?r=${ROOM}`);
ok(await toLang(late, "th"), "늦게 연 손님 폰도 태국어");
await late.context().close();
await tap(pc, '[data-act="lang"]');
ok(await toLang(kv, "ko") && await toLang(ev, "en"), "다시 누르면 각자 원래 언어(한국어·영어)");
ok(await kv.evaluate((r) => localStorage.getItem("bamcast.lang"), ROOM) !== '"th"', "진행판이 바꾼 언어는 폰에 저장 안 함");
await kv.context().close(); await ev.context().close();
// 처음 상태로 → 장면 1
pc.once("dialog", (dlg) => dlg.accept());
await tap(pc, '[data-act="reset"]');
ok(await pc.waitForFunction(() => document.querySelector('[data-act="scene"][data-n="1"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 8000 }).then(() => true).catch(() => false), "처음 상태로 → 장면 1");
ok(/태국어로 바꾸기/.test(await pc.innerText('[data-act="lang"]')), "처음 상태로 → 언어 단추 되돌림");

// 13) 말로 찾기(AI 꺼짐 → 서버 규칙으로 뽑기): 태국어로 쓰면 인원·메뉴 칩이 바뀜 → 1인 예산 칩·✕ → 빈 코스면 「예산 올리면 N곳」 단추 → 판이 바뀌어도 쓰던 글·커서 그대로
const ask = async (p, q) => {
  await p.fill('.ask input[name="q"]', q);
  await p.press('.ask input[name="q"]', "Enter");
  return p.waitForFunction(() => !document.querySelector(".ask input")?.disabled && !document.querySelector(".askst"), null, { timeout: 10000 }).then(() => true).catch(() => false);
};
const condsOf = (p) => p.evaluate(() => ({
  ppl: document.querySelector(".conds .step span")?.textContent.trim(),
  menu: document.querySelector('.conds [data-act="menu"][aria-pressed="true"]')?.dataset.m,
  bud: document.querySelector('.conds [data-act="nobudget"]')?.textContent.replace(/\s+/g, " ").trim() || "",
  stops: document.querySelectorAll(".course .stop").length,
  empty: document.querySelector(".empty")?.innerText.replace(/\s+/g, " ") || "",
}));
const tha = await page({ ...PHONE, locale: "th-TH" }, "손님 태국어 말로 찾기");
await tha.goto(`${BASE}/?r=${ROOM}`);
await tha.waitForSelector(".ask input", { timeout: 10000 });
ok(await toLang(tha, "th"), "말로 찾기: 태국어 폰");
ok(!/[가-힣]/.test(await tha.getAttribute(".ask input", "placeholder")), "말로 찾기 칸 안내 글에 한국어 없음");
ok(await ask(tha, "2 คน อาหารเกาหลี"), "태국어로 찾기 끝남");
let cs = await condsOf(tha);
ok(cs.ppl === "2 คน" && cs.menu === "한식" && !cs.bud && cs.stops >= 1, `「2 คน อาหารเกาหลี」 → 2명·한식·코스 ${JSON.stringify(cs)}`);
await hangul(tha, "말로 찾기 태국어");
// 맨 끝 메뉴(카페)를 말로 고르면 메뉴 칩 줄이 밀려 고른 칩이 보임, 판이 바뀌어 다시 그려도 그 자리
ok(await ask(tha, "coffee for two"), "카페 찾기 끝남");
const seen = () => tha.evaluate(() => { const r = document.querySelector('[data-row="menu"]'), c = r?.querySelector('[aria-pressed="true"]'); if (!c) return "칩 없음"; const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(); return { m: c.dataset.m, in: b.left >= a.left - 1 && b.right <= a.right + 1, sl: Math.round(r.scrollLeft) }; });
let sn = await seen();
ok(sn.m === "카페" && sn.in && sn.sl > 0, `말로 고른 맨 끝 메뉴 칩이 보임 ${JSON.stringify(sn)}`);
await tap(pc, '[data-act="clock"][data-h="1"]');
await waitText(pc, /시연 시각 1시/);
await tha.waitForTimeout(2500);
sn = await seen();
ok(sn.m === "카페" && sn.in, `판이 바뀌어 다시 그려도 메뉴 칩 줄 자리 그대로 ${JSON.stringify(sn)}`);
await tap(pc, '[data-act="clock"][data-h="22"]');
await waitText(pc, /시연 시각 22시/);
ok(await ask(tha, "4 คน คนละ 10000 วอน"), "태국어 예산 찾기 끝남");
cs = await condsOf(tha);
ok(cs.ppl === "4 คน" && cs.menu === "" && /10,000/.test(cs.bud) && cs.stops >= 1, `「4 คน คนละ 10000 วอน」 → 4명·아무거나·1인 1만 원 칩 ${JSON.stringify(cs)}`);
ok(await ask(tha, "อาหารเกาหลี คนละ 10000 วอน"), "한식 1만 원 찾기 끝남");
cs = await condsOf(tha);
ok(cs.ppl === "4 คน" && cs.menu === "한식" && cs.stops === 0 && /20,000/.test(cs.empty) && /\b3\b/.test(cs.empty), `한식 1인 1만 원 → 빈 코스, 「2만 원이면 3곳」 ${JSON.stringify(cs)}`);
await shot(tha, "46_손님_말로찾기_예산힌트");
await look(tha, "말로 찾기 빈 코스");
await tap(tha, '[data-act="braise"]');
cs = await condsOf(tha);
ok(cs.stops >= 1 && /20,000/.test(cs.bud), `예산 올리기 단추 → 1인 2만 원 칩·코스 ${JSON.stringify(cs)}`);
await tap(tha, '[data-act="nobudget"]');
cs = await condsOf(tha);
ok(!cs.bud && cs.menu === "한식", `예산 칩 ✕ → 예산 빠짐 ${JSON.stringify(cs)}`);
// 쓰는 중에 판이 바뀜(시연 시각 0시): 칸을 다시 그리지 않음 → 칸을 떠나면 그때 다시 그림, 쓰던 글은 남음
await tha.click('.ask input[name="q"]');
await tha.keyboard.type("ทดสอบ");
await tha.evaluate(() => { document.querySelector(".ask").dataset.mark = "1"; });
await tap(pc, '[data-act="clock"][data-h="0"]');
await waitText(pc, /시연 시각 0시/);
await tha.waitForTimeout(3000);
const held = await tha.evaluate(() => ({ mark: document.querySelector(".ask")?.dataset.mark, focus: document.activeElement?.name, val: document.querySelector('.ask input[name="q"]')?.value }));
ok(held.mark === "1" && held.focus === "q" && held.val === "ทดสอบ", `쓰는 중엔 다시 그리지 않음 ${JSON.stringify(held)}`);
await tha.click(".secth b");
const after = await tha.waitForFunction(() => !document.querySelector(".ask")?.dataset.mark, null, { timeout: 5000 }).then(() => true).catch(() => false);
ok(after, "칸을 떠나면 미뤄 둔 판으로 다시 그림");
ok(await tha.inputValue('.ask input[name="q"]') === "ทดสอบ", "다시 그려도 쓰던 글 남음");
await tap(pc, '[data-act="clock"][data-h="22"]');
await waitText(pc, /시연 시각 22시/);
await tha.context().close();
// 한국어: 칸 안내 글 예시 그대로 → 4명·한식·1인 2만 원
const kask = await page(PHONE, "손님 한국어 말로 찾기");
await kask.goto(`${BASE}/?r=${ROOM}`);
await kask.waitForSelector(".ask input", { timeout: 10000 });
ok(await ask(kask, "넷이서 한식, 1인 2만 원"), "한국어 찾기 끝남");
cs = await condsOf(kask);
ok(cs.ppl === "4명" && cs.menu === "한식" && /1인 20,000원까지/.test(cs.bud) && cs.stops >= 1, `「넷이서 한식, 1인 2만 원」 → 4명·한식·1인 2만 원 ${JSON.stringify(cs)}`);
ok(/<b>고른 까닭<\/b>/.test(await kask.innerHTML(".why")) && !(await kask.$(".aim")), "AI 꺼짐: 정해진 까닭 문장, AI 표시 없음");
await shot(kask, "47_손님_말로찾기_한국어");
// AI가 켜졌을 때 모양: 서버 답을 브라우저 안에서 가짜로 바꿔 끼움(실제 AI·배포한 곳 안 부름) → 「고른 까닭」 옆 AI 표시 + 광고 아님 한 줄, 조건을 바꾸면 정해진 문장으로
const AIWHY = "자리가 넉넉하고 지금 1인 2,000원 할인되는 한식집을 먼저, 걸어서 4분인 분식집을 2차로 넣었어요.";
await kask.route("**/api/ask*", (rt) => rt.fulfill({ json: { people: 2, menu: "한식", budget: 0, pick: ["na", "cha"], why: AIWHY, ai: true } }));
ok(await ask(kask, "둘이 한식"), "가짜 AI 답 받음");
const aiw = await kask.evaluate(() => ({ why: document.querySelector(".why")?.innerText.replace(/\s+/g, " "), aim: document.querySelector(".why .aim")?.textContent, note: document.querySelector(".why + .note")?.innerText }));
ok(aiw.aim === "AI" && aiw.why.includes(AIWHY) && /광고비/.test(aiw.note || ""), `AI 까닭 줄·AI 표시·광고 아님 ${JSON.stringify(aiw)}`);
await kask.evaluate(() => document.querySelector(".secth").scrollIntoView({ block: "start" }));
await shot(kask, "48_손님_AI까닭");
await look(kask, "AI 까닭");
await tap(kask, '[data-act="ppl"][data-d="1"]');
ok(!(await kask.$(".why .aim")) && /광고비로 순서를 바꾸지 않아요/.test(await kask.innerText(".why")), "인원을 바꾸면 AI 까닭 대신 정해진 문장");
await kask.unroute("**/api/ask*");
await look(kask, "말로 찾기 한국어");
await kask.context().close();

console.log("브라우저 오류", errors.length ? errors : "없음");
ok(errors.length === 0, "브라우저 오류 0");
console.log(`통과 ${pass} · 실패 ${fail}`);
await browser.close();
process.exit(fail ? 1 : 0);
