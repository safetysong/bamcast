// 새 앱 화면 끝에서 끝까지 시험(브라우저 여럿): 방 열기 → 손님 티켓 → 사장님 계산대 번호 → 금액 → 양쪽 파랑 화면 → 다시 찍으면 ✕ → 다른 가게면 ! → QR 주소로 바로 금액 칸
//   → 귀가 묶기: 진행판 0시 → 막차 띠 → 티켓 귀가 줄 → 같은 방향·성별 두 사람 묶임(같은 차 번호) → 진행판 가상 손님 → 시험 단추·취소 → 1시 막차 끊김
//   → 서울시 판: 22시로 → 지도·순위·숫자 → 구청 제안 → 사장님 폰 받기(3초 되돌리기) → 서울시 판 받음 수·손님 할인 시각 → 다른 기기엔 단추 없음 → 정확도·아침 보고서
//   → 18시 사장님 준비: 예보 띠·18시 제안·번역 보기·고치기·올리기(3초 되돌리기)·오늘은 안 함 → 22시 손님 화면이 고른 값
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
      // 그림(svg) 안 글은 보이는 크기로(viewBox·transform 배율을 곱함, 12/16 #101 진행판 골목 지도)
      const k = el instanceof SVGElement && el.getScreenCTM ? Math.abs(el.getScreenCTM()?.a || 1) : 1, px = Math.round(parseFloat(cs.fontSize) * k * 10) / 10;
      if (px < 15) small.add(`${px}px「${t.slice(0, 20)}」`);
    }
    const se = document.scrollingElement;
    return { small: [...small], over: se.scrollWidth - se.clientWidth };
  });
  ok(r.small.length === 0, `${name}: 15px 아래 글 ${r.small.join(", ")}`);
  ok(r.over <= 0, `${name}: 가로 넘침 ${r.over}px`);
}
const tap = async (p, sel) => { await p.locator(sel).first().click(); };
const textOf = async (p) => (await p.innerText("body")).replace(/\s+/g, " ");
// 12/17 서울시 판 한 장: 보고서 자리(#rep)가 화면 위쪽에 왔는지
const repAtTop = (p, ms = 8000) => p.waitForFunction(() => { const r = document.getElementById("rep")?.getBoundingClientRect(); return !!r && r.top >= 0 && r.top < innerHeight / 2 && !!document.querySelector(".rep .b3"); }, null, { timeout: ms }).then(() => true).catch(() => false);
const waitText = (p, re, ms = 15000) => p.waitForFunction((src) => new RegExp(src).test(document.body.innerText.replace(/\s+/g, " ")), re.source, { timeout: ms }).then(() => true).catch(() => false);
async function typeDigits(p, act, digits) { for (const d of digits) await tap(p, `[data-act="${act}"][data-k="${d}"]`); }
const ownerCode = async (o) => (await o.locator(".code").textContent()).replace(/\D/g, "");

// 1) 시연 진행판에서 방 열기(PC)
const pc = await page({ viewport: { width: 1280, height: 860 }, locale: "ko-KR" }, "방");
await pc.goto(BASE + "/demo");
await pc.waitForSelector('[data-act="open"]');
await look(pc, "방 열기 전");
// 진행판은 발표자 화면이라 「시험용 방」 대신 「시연 진행판」(2회차 심사 「개발 도구 같음」, #39)
ok((await pc.innerText(".dh h1")) === "밤예보 AI · 시연 관리자 화면" && (await pc.innerText(".open h2")) === "새 시연 방", "시연 관리자 화면 제목·첫 화면 「시연 관리자 화면」「새 시연 방」");
await tap(pc, '[data-act="open"]');
await pc.waitForURL(/\/demo\?r=\d{4}$/);
const ROOM = new URL(pc.url()).searchParams.get("r");
// 사장님 QR 8개는 「사장님 폰 연결(발표 전)」 접힌 칸 안(#63 점검 1), 처음엔 접혀 있고 손님 QR 하나만 보임
await pc.waitForSelector(".shop .qrb svg", { state: "attached" });
ok(await pc.evaluate(() => { const d = document.querySelector("details.own"); return !!d && !d.open && !!document.querySelector(".qrp .qrb svg"); }), "사장님 QR은 접힌 칸 안(처음 닫힘), 손님 QR은 오른쪽에 늘");
ok(await pc.evaluate(() => { const b = document.querySelector(".qrp .qrb").getBoundingClientRect(); return b.width >= 300 && b.bottom <= innerHeight; }), "손님 QR 300px 이상, 첫 화면 안");
const keys = await pc.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.demo." + r)).keys, ROOM);
// 골목 가게 수는 shops.json에서 셈(#121 가게 넓히기로 8곳 → 47곳)
// 12/17 웨이팅: 큰길 참여 가게(join)도 사장님 웨이팅 관리판 열쇠를 받음
const SH = (await (await fetch(`${BASE}/shops.json`)).json()).shops, NALLEY = SH.filter((s) => s.street === "골목").length, NJOIN = SH.filter((s) => s.street === "큰길" && s.join).length;
ok(Object.keys(keys).length === NALLEY + NJOIN, `사장님 열쇠 ${NALLEY + NJOIN}개(골목 ${NALLEY} + 큰길 웨이팅 ${NJOIN})`);
ok((await pc.locator(".shop").count()) === NALLEY, `사장님 주소 ${NALLEY}줄`);
console.log("방", ROOM);

// 2) 손님: 4명으로 티켓
const v = await page(PHONE, "손님");
await v.goto(`${BASE}/?r=${ROOM}`);
await v.waitForSelector('[data-act="take"]');
for (let i = 0; i < 2; i++) await tap(v, '[data-act="ppl"][data-d="1"]');
await shot(v, "1_손님_첫화면");
await look(v, "손님 첫 화면");
ok(/자료: 서울 열린데이터광장 생활인구/.test(await v.innerText(".fcinfo .src").catch(() => "")), "손님 첫 화면 출처 한 줄");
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

// 4) 손님: 번호 6자리 → 68,000원(4명 팀 계산 예) → 8,000원
await tap(v, '[data-act="scan"]');
await shot(v, "4_손님_찍기");
await look(v, "손님 찍기");
await tap(v, '[data-act="code"]');
await typeDigits(v, "dig", await ownerCode(o));
await v.waitForSelector("#amt");
await typeDigits(v, "amt", "680");
// 금액 넣다 앱을 닫았다 다시 열어도(5분 표가 살아 있으면) 그 금액 칸으로
await v.reload();
ok(await v.waitForSelector("#amt", { timeout: 10000 }).then(() => true).catch(() => false), "다시 열어도 금액 칸으로");
ok((await v.innerText("#amt").catch(() => "")).trim() === "680원", "다시 열어도 넣던 금액 680원 그대로");
await typeDigits(v, "amt", "00");
ok(/할인 8,000원/.test(await v.innerText("#prev")), "미리 보기 8,000원");
await shot(v, "5_손님_금액");
await look(v, "손님 금액");
await tap(v, '[data-act="pay"]');
await v.waitForSelector(".res.ok");
const vRes = (await v.innerText(".res")).replace(/\s+/g, " ");
ok(/8,000원 할인 받았어요/.test(vRes) && /결제 금액\s*68,000원/.test(vRes) && /−8,000원/.test(vRes) && /−8,000원\s*최종 결제 금액\s*60,000원/.test(vRes), `#69 손님 영수증: 8,000원 할인 받았어요·결제 금액 68,000원 − 8,000원 = 결제 금액 60,000원 ${vRes}`);
await shot(v, "6_손님_할인확인");
await look(v, "손님 할인 확인");
await o.waitForSelector(".res.ok", { timeout: 15000 }).catch(() => {});
const oText = await o.innerText("body");
// #63 점검 1·2: 큰 숫자는 받을 돈 하나(손님 「낼 돈」과 같은 숫자), 그 아래 할인 줄·인원·셈
ok(/60,000원\s*받으세요/.test(oText) && /결제 금액\s*68,000원/.test(oText) && /−8,000원/.test(oText), "#69 사장님 영수증: 60,000원 받으세요, 결제 금액 68,000원, −8,000원");
ok(/4명 팀/.test(oText) && /쿠폰 할인\s*\(2,000원 × 4명\)/.test(oText), "#69 사장님 영수증: 4명 팀, 할인 줄 셈 (2,000원 × 4명)");
const clk2 = [await v.innerText("#clk").catch(() => ""), await o.innerText("#clk").catch(() => "")];
// 손님 폰은 초까지 가는 시계(캡처 막기), 사장님 폰은 계산한 시각(#63 점검 12, 시는 시연 시계)
ok(/^22:\d\d:\d\d$/.test(clk2[0].trim()) && /^22:\d\d$/.test(clk2[1].trim()) && clk2[0].slice(0, 5) === clk2[1].trim(), `두 폰 확인 시각: 시는 시연 시계 22시·분까지 같음 ${JSON.stringify(clk2)}`);
await shot(o, "7_사장님_할인확인");
await look(o, "사장님 할인 확인");
await tap(o, '[data-act="rclose"]');
ok(/쿠폰 손님\s*1\s*팀/.test(await o.innerText(".stats")), "사장님 쿠폰 손님 1팀");
ok(/쿠폰 10장 중 사용 1 · 오는 중 0 · 남음 \d/.test(await o.innerText(".cpl")), "사장님 쿠폰 10장 줄");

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
  ok(/결제 금액의 20%|× \d명/.test(await o3.innerText("body")), "둘째 사장님 셈 줄");
  await shot(o3, "14_사장님_결제20퍼");
  // 사장님 상태 바꾸기·되돌리기
  await tap(o3, '[data-act="rclose"]');
  await tap(o3, '[data-act="status"][data-s="만석"]');
  await o3.waitForSelector('.seg .sel:has-text("만석")');
  ok(await o3.locator('[data-act="undo"]').count() === 1, "되돌리기 단추");
  // #63 점검 3·13: 되돌리기는 제목 줄 오른쪽(세 단추 자리 그대로), 만석 뜻은 오는 중 칸 아래 줄
  ok(/되돌리기 → (빈자리 많음|빈자리 조금)/.test(await o3.innerText('[data-act="undo"]')), "되돌리기 단추에 돌아갈 상태");
  ok(/만석이라 추천에서 빠져 있어요, \d\d:\d\d에 다시 문의해요/.test(await o3.innerText(".seatl")), "만석 줄 「만석이라 추천에서 빠져 있어요, HH:MM에 다시 문의해요」");
  await tap(o3, '[data-act="undo"]');
  await o3.waitForFunction(() => !document.querySelector('.seg .sel')?.textContent.includes("만석"));
  ok(true, "되돌리기 됨");
  ok(/^(방금|\d+분 전) 바꿈$|^$/.test((await o3.innerText("#stt").catch(() => "x")).trim()), "되돌린 뒤 제목 줄 「방금 바꿈」(시연 시계와 안 엇갈리게 실제 시각 안 씀)");
  // 할인 멈추기 → 손님 쪽 그 가게 할인 없음(티켓에 담긴 쿠폰은 그대로) → 다시 열기 → 전과 같은 할인
  const pubOf = () => o3.evaluate(async ([r, id]) => (await (await fetch(`/api/live?r=${r}`)).json()).shops.find((x) => x.id === id), [ROOM, c2.id]);
  const before = await pubOf();
  await tap(o3, '[data-act="pause"][data-on="1"]');
  ok(await waitText(o3, /할인 잠시 중지 · 이미 받은 쿠폰은 그대로 쓸 수 있어요/) && /할인 다시 시작/.test(await o3.innerText('[data-act="pause"]')), "할인 멈추기 → 「할인 멈춤」·다시 열기 단추");
  ok((await pubOf()).offer === 0, "멈춘 동안 손님 쪽 그 가게 할인 없음");
  await tap(o3, '[data-act="pause"][data-on="0"]');
  ok(await waitText(o3, /할인 결제 금액의 /), "다시 열기 → 할인 줄 돌아옴");
  const back = await pubOf();
  ok(back.offer === before.offer && JSON.stringify(back.hours) === JSON.stringify(before.hours), `다시 열면 전과 같은 할인 ${before.offer}원 ${JSON.stringify(back.hours)}`);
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
ok(/쿠폰 받은 팀\s*1\s*팀/.test(nums) && /오늘 밤 지금까지/.test(await pc.innerText(".numh").catch(() => "")), "시연 관리자 화면 오늘 밤 지금까지 쿠폰 받은 팀 1팀");
ok(/계산에 쓴 쿠폰\s*2장 · 받아 간 \d+장/.test(nums) || !c2, "진행판 계산에 쓴 쿠폰 2");
await shot(pc, "15_진행판");
await look(pc, "진행판");

// 10) 귀가 묶기: 진행판이 시각을 0시로 → 손님 둘이 같은 방향·출발 시각·성별로 묶임
await tap(pc, '[data-act="clock"][data-h="0"]');
ok(await waitText(pc, /시연 시각 0시/), "진행판 시각 0시");
const r1 = await page(PHONE, "귀가 손님1");
await r1.goto(`${BASE}/?r=${ROOM}`);
// 시안 A(12/14): 골목 지도가 맨 위로 와 지도 그림 안 큰길 띠(path.band)가 막차 띠보다 앞에 있어 div.band로 찾음
await r1.waitForSelector("button.band");
ok(/막차까지 40분/.test(await r1.innerText("button.band")), "첫 화면 띠: 막차까지 40분(0시, 종로3가 0:40)");
ok(/택시 합승 1인 [\d,]+원~[\d,]+원/.test(await r1.innerText("button.band")), "첫 화면 띠: 같이 타기 1인 얼마~얼마");
const band0 = (await r1.innerText("button.band")).match(/1인 ([\d,]+)원~/)?.[1], band1 = (await r1.innerText("button.band")).match(/원~([\d,]+)원/)?.[1];
await shot(r1, "16_손님_첫화면_막차띠");
await look(r1, "손님 첫 화면 막차 띠");
await tap(r1, '[data-act="take"]');
await r1.waitForSelector(".st.rd");
ok(/택시 합승/.test(await r1.innerText(".st.rd")), "티켓에 귀가 줄");
await shot(r1, "17_손님_티켓_귀가줄");
await tap(r1, ".st.rd");
await r1.waitForSelector('[data-act="rgo"]');
ok(await r1.locator('[data-act="rgo"]').isDisabled() && /집 방향을 골라 주세요/.test(await r1.innerText('[data-act="rgo"]')), "집 방향 고르기 전에는 잡기 단추 꺼짐·「집 방향을 골라 주세요」");
ok(await r1.locator('[data-act="rdir"][aria-pressed="true"]').count() === 0 && await r1.locator(".rows.cmp").count() === 0, "집 방향을 미리 골라 두지 않음·고르기 전엔 요금 비교 없음");
ok(/0:25까지 합승할 사람을 찾고/.test(await textOf(r1)), "막차 15분 전(0:25, 종로3가 0:40)까지 같이 탈 사람을 찾음");
ok((await r1.locator('[data-act="rslot"]').count()) === 3, "0시엔 출발 시각 셋");
const dirW = await r1.$$eval('[data-act="rdir"] small', (a) => a.map((x) => x.textContent));
ok(dirW.length >= 2 && dirW.some((x) => x.endsWith(`${band0}원`)) && dirW.every((x) => x.startsWith("3명이면 1인 ")) && Math.min(...dirW.map((x) => +x.replace(/^3명이면 1인 /, "").replace(/\D/g, ""))) === +String(band0).replace(/\D/g, ""), `첫 화면 「1인 ${band0}원부터」 = 방향 단추 중 가장 싼 값 ${JSON.stringify(dirW)}`);
ok(+String(band1).replace(/\D/g, "") === Math.max(...(await r1.evaluate(async (r) => (await (await fetch(`/api/live?r=${r}`)).json()).dirs.map((x) => x.two), ROOM))), `첫 화면 「~${band1}원」 = 방향 중 가장 비싼 2명 값`);
await tap(r1, '[data-act="rdir"]');
ok(await r1.locator(".rows.cmp").count() === 1, "방향 고르면 요금 비교 나옴");
ok(await r1.evaluate(() => { const g = document.querySelector('[data-act="rgen"]'), c = document.querySelector(".rows.cmp"); return !!(g.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) && g.getBoundingClientRect().bottom <= innerHeight - 120; }), "#64: 방향을 골라도 성별 칸은 요금 표 위, 아래 단추에 안 가림");
ok(await r1.locator('[data-act="rgo"]').isDisabled(), "성별 고르기 전에는 잡기 단추 꺼짐");
await tap(r1, '[data-act="rgen"][data-v="여"]');
await shot(r1, "18_손님_같이타기_고르기");
ok(/자료: 서울 열린데이터광장 생활이동/.test(await r1.innerText(".pane .src").catch(() => "")), "귀가 화면 출처 한 줄");
await r1.evaluate(() => document.querySelectorAll(".pane details.how").forEach((x) => { x.open = true; })); // #63: 정확도 근거는 「예보 근거」 접힘 안
ok(/갈 사람 AI 예보 [\d,]+명\s*휴대폰 신호로 센 모든 귀가자 수\(택시 합승 신청자 수가 아님\)\s*(예보 근거\s*)?AI가 연 출발편의 81%는 실제로 3명 이상 모임\(서울 생활이동 1,398밤으로 배우고 처음 보는 56밤으로 확인, 귀가자 10명 중 1명이 신청한다고 보고 계산\)/.test(await r1.innerText(".pane").catch(() => "")), "택시 합승: 갈 사람 예보 아래 무엇을 센 숫자인지·근거");
await look(r1, "같이 타기 고르기");
await tap(r1, '[data-act="rgo"]');
ok(await waitText(r1, /합승할 사람 찾는 중/), "첫 신청: 찾는 중");
await shot(r1, "19_손님_찾는중");
await look(r1, "찾는 중");
const r2 = await page(PHONE, "귀가 손님2");
await r2.goto(`${BASE}/?r=${ROOM}`);
await r2.waitForSelector("button.band");
await tap(r2, "button.band");
await tap(r2, '[data-act="rdir"]');
await tap(r2, '[data-act="rgen"][data-v="여"]');
await tap(r2, '[data-act="rgo"]');
ok(await waitText(r2, /합승 매칭 완료 · \S+ 2명/), "둘째 신청: 바로 묶였어요 2명");
ok(await waitText(r1, /합승 매칭 완료 · \S+ 2명/), "첫 손님 화면도 묶였어요 2명(새로 고침 없이)");
const plate1 = await r1.innerText(".plate b"), plate2 = await r2.innerText(".plate b");
ok(plate1 === plate2 && /^서울 \d{2}바 \d{4}$/.test(plate1), `두 사람 같은 차 번호 ${plate1}`);
ok(/시연용 예시 차량, 실제는 택시 앱과 연결 예정/.test(await r2.innerText(".pnote").catch(() => "")), "#69 묶였어요: 시연용 예시 차량, 택시 앱과 연결 예정");
ok(/요금 [\d,]+원\([\d.]+km\)을 2명이 나눠요/.test(await textOf(r2)) && /1인 3,000원\(호출비·이용료\) 더함/.test(await textOf(r2)), "#64: 묶였어요 화면에도 1인 요금 셈 근거(#69 아이콘 줄)");
await shot(r2, "20_손님_묶였어요");
await look(r2, "묶였어요");
await tap(r1, '[data-act="back"]');
await r1.waitForSelector(".tk");
ok(/합승 매칭 완료 2명/.test(await r1.innerText(".st.rd")), "닫으면 티켓으로, 귀가 줄 묶였어요 2명");
// 진행판: 묶음 목록, 가상 손님 한 명 → 두 손님 화면 3명
ok(await waitText(pc, /신청 2명 · 매칭 1건 · 매칭 기다림 0명/), "진행판 같이 타기 2명 묶임 1");
await shot(pc, "21_진행판_귀가");
await look(pc, "진행판 귀가");
await tap(pc, '.rides [data-act="fake"]');
ok(await waitText(r2, /합승 매칭 완료 · \S+ 3명/), "진행판 가상 손님 → 손님 화면 3명");
ok(!(await r2.locator('.note:has-text("한 명 더 묶이면")').count()), "3명이면 「한 명 더」 줄 없음");
ok(await waitText(pc, /3명\(가상 손님 1명 포함\)/), "진행판 3명(가상 1)");
ok(!(await pc.locator('.rides [data-act="fake"]').count()), "다 찬 묶음엔 가상 손님 단추 없음");
// 다른 성별은 따로, 손님 화면 시험 단추, 취소
const r3 = await page(PHONE, "귀가 손님3");
await r3.goto(`${BASE}/?r=${ROOM}`);
await r3.waitForSelector("button.band");
await tap(r3, "button.band");
await tap(r3, '[data-act="rdir"]');
await tap(r3, '[data-act="rgen"][data-v="남"]');
await tap(r3, '[data-act="rgo"]');
ok(await waitText(r3, /합승할 사람 찾는 중/), "다른 성별은 따로 찾는 중");
await tap(r3, '[data-act="rfake"]');
ok(await waitText(r3, /합승 매칭 완료 · \S+ 2명/), "시험 단추로 2명");
ok(/합승 매칭 완료 · 남성 2명/.test(await textOf(r3)), "남성끼리 표시(#69 「남성 2명」)");
await tap(r3, '[data-act="rcancel"]');
await r3.waitForSelector("button.band");
ok(/막차까지 40분/.test(await r3.innerText("button.band")), "기록 지우면 첫 화면 띠로");
ok(await r3.evaluate((r) => localStorage.getItem("bamcast.r." + r), ROOM) === "null" || await r3.evaluate((r) => localStorage.getItem("bamcast.r." + r), ROOM) === null, "폰에 남은 신청 번호 없음");
ok(await waitText(pc, /신청 3명 · 매칭/), "진행판: 취소한 묶음(가상만 남음)은 사라짐");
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
await city.goto(`${BASE}/city?r=${ROOM}#today`);
await city.waitForSelector(".band h2");
// 띠 제목 = 판단, 사람 수를 같이 적어 「줄어드는데 왜 붐빔?」을 막음(#63 점검 6)
ok(/종로·을지로, 23시 약간 붐빔 예상\s*[\d.]+만 명 · 평소 금요일보다 \+17%/.test(await city.innerText(".band h2")), `띠: 종로·을지로 23시 약간 붐빔 예상 n만 명 +17%(9/11 1시간 뒤 예보) ${await city.innerText(".band h2")}`);
// 띠 둘째 줄 「왜」: 흰 알약 대신 얇은 선으로 나눈 근거 한 줄(#63 점검 20), 띠 안에서 단추처럼 보이는 것은 제안 단추 하나
ok(/AI\s*밤에 다시 예보 · 낮 12시 \+\d+% → \+17%/.test(await city.innerText(".band .why")) && /22시 실제 \+\d+%/.test(await city.innerText(".band .why")), `띠 왜: 낮 12시 → 1시간 전 +17% · 22시 실제 ${await city.innerText(".band .why")}`);
ok(await city.evaluate(() => [...document.querySelectorAll(".band .why span")].every((e) => getComputedStyle(e).backgroundColor === "rgba(0, 0, 0, 0)")), "띠 근거 칩은 바탕 없음(단추처럼 안 보임)");
{ // 손님 폰도 같은 시각: 낮 12시 예보에서 올림 + 1시간 뒤 칸 테두리
  const vv = await page(PHONE, "22시 손님");
  await vv.goto(`${BASE}/?r=${ROOM}`);
  await vv.waitForSelector(".fcrow");
  ok(/낮 12시 AI 예보 \+\d+%에서 올림/.test(await vv.innerText(".fcrow").catch(() => "")) && await vv.locator(".strip .nx").count() === 1, `손님 폰: 예보 올림 줄(시안 A)·1시간 뒤 칸 ${await vv.innerText(".fcrow").catch(() => "")}`);
  // 22시: 22·23시는 1시간 전 예보, 0~3시는 낮 12시 예보라 점선 막대 넷 + 띠 머리줄 오른쪽 범례(3회차 심사 「23시 +17% → 0시 +6% 뚝」, #63: 흐린 칸 → 점선 막대, 띠 아래 줄 → 범례)
  ok(await vv.locator(".strip .old").count() === 4 && (await vv.innerText(".stripw .sleg").catch(() => "")).trim() === "점선은 낮 12시 예보", `손님 폰: 낮 12시 예보 칸 점선 ${await vv.locator(".strip .old").count()} · ${await vv.innerText(".stripw .sleg").catch(() => "")}`);
  await vv.context().close();
}
ok(await city.locator(".rank li").count() === 10, "번화가 10곳 순위");
ok(await city.locator(".map svg path").count() > 400, "지도 동 모양");
ok(await city.locator("#chart svg path").count() === 4, "사람 수 그림 줄 넷(실제·1시간 전 예보·낮 12시 예보·평소)");
const cNums = (await city.innerText(".nums")).replace(/\s+/g, " ");
ok(/코스 받은 [1-9]\d*팀/.test(cNums) && /골목상권 가게 쿠폰 계산 [1-9]\d*\s*장/.test(cNums) && /골목상권 가게로 간 비율 \d+\s*%/.test(cNums), `서울시 화면 숫자 = 방 기록(${cNums})`);
// 1440×900 첫 화면 안에 띠·숫자 넷·방금 일어난 일(#63 점검 2)
ok(await city.evaluate(() => document.querySelector(".now").getBoundingClientRect().bottom <= innerHeight && document.querySelectorAll(".nums > div").length === 4 && !!document.querySelector(".evw")), "1440 첫 화면 안에 오늘 밤 지금까지 숫자 넷·방금 일어난 일");
await look(city, "서울시 판 오늘 밤");
ok(/자료: 서울 열린데이터광장 서울 생활인구\(OA-23016\)/.test(await city.innerText(".col .src").catch(() => "")), "서울시 판 오늘 밤 출처 한 줄");
await shot(city, "23_서울시판_오늘밤");
const want = +(await city.innerText('[data-act="propose"]')).match(/(\d+)곳/)[1];
ok(await city.$eval(".pgo", (e) => { const sp = e.querySelector("span"), b = e.querySelector("button").getBoundingClientRect(), t = sp.getBoundingClientRect(); return t.top >= b.bottom - 1 && /운영 땐 낮에 정한 규칙대로 자동 · 구청 밤 근무 없음/.test(sp.textContent) && getComputedStyle(e).borderTopStyle === "none"; }).catch(() => false), "제안 단추 바로 아래 「운영 땐 낮에 정한 규칙대로 자동 · 구청 밤 근무 없음」(보고서 칸 모양 안 섞임)");
// 제안 단추 → 확인 창(까닭·가게 표·누가 무엇을 내는지) → 취소하면 아무것도 안 보냄 → 다시 열어 보내기
await tap(city, '[data-act="propose"]');
await city.waitForSelector(".dlg");
const dlg = (await city.innerText(".dlg")).replace(/\s+/g, " ");
ok(/이유/.test(dlg) && /23시 AI 예보 평소/.test(dlg) && await city.locator(".dlg tbody tr").count() === want, `확인 창: 이유·가게 ${want}곳 표 ${dlg.slice(0, 120)}`);
ok(/중개 수수료 쿠폰 1장\(손님 한 팀\)이 쓰일 때마다 1,000원, 가게가 냄/.test(dlg) && /구청 부담 금액 0원/.test(dlg), "확인 창: 중개 수수료는 가게가·구청 부담 금액 0원");
ok(/보내는 때 운영 땐 구청·상인회가 낮에 정한 규칙/.test(dlg) && /구청 담당자는 밤에 일하지 않음/.test(dlg) && /안 받아도 불이익 없음/.test(dlg) && /구청이 가게를 골라 넣거나 빼지 않음/.test(dlg), "확인 창: 낮에 정한 규칙대로 자동·밤 근무 없음·불이익 없음·가게 안 고름");
await look(city, "서울시 판 제안 확인 창");
await shot(city, "23b_서울시판_제안확인");
await tap(city, '.dlg [data-act="nocfm"]');
await city.waitForSelector(".dlg", { state: "detached" });
ok(await city.locator('[data-act="propose"]').count() === 1 && !/구청 제안 보냄/.test(await city.innerText(".evs").catch(() => "")), "취소 → 안 보냄·제안 단추 그대로");
ok(await city.evaluate(() => document.activeElement?.dataset.act) === "propose", "취소하면 제안 단추로 돌아옴");
await tap(city, '[data-act="propose"]');
await city.keyboard.press("Escape");
await city.waitForSelector(".dlg", { state: "detached" });
ok(true, "Esc로 닫힘");
await tap(city, '[data-act="propose"]');
await tap(city, '.dlg [data-act="send"]');
ok(await waitText(city, new RegExp(`${want}곳 중 0곳 받음`)), `제안 보냄 ${want}곳 중 0곳 받음`);
ok(/구청 제안 보냄: 23:00 골목 할인 열기/.test(await city.innerText(".evs")), "방금 일어난 일에 제안 보냄");
ok(await city.waitForFunction(() => document.activeElement?.matches(".sent[tabindex]"), null, { timeout: 3000 }).then(() => true, () => false), "보낸 뒤 초점은 「N곳 중 N곳 받음」 줄로(창 닫혀도 자리 안 잃음)");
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
ok(/23시도 골목 할인 열까요\?/.test(await ow.innerText(".prop")), "사장님 폰: 23시도 골목 할인 열까요?");
ok(await ow.locator("#dock .prop").count() === 1, "구청 제안은 아래에서 올라오는 판(세 단추 자리를 안 밀음, #63 점검 3)");
ok(/평소보다 \+17%/.test(await ow.innerText(".prop")), "사장님 폰: 이 동네 23시 평소보다 +17%");
ok(/1시간 뒤 23시 이 동네 생활인구 평소보다 \+17%/.test(await ow.innerText(".fcnow").catch(() => "")) && /낮 12시 AI 예보\(\+\d+%\)보다 늘었어요/.test(await ow.innerText(".fcnow").catch(() => "")), "사장님 앱: 1시간 뒤 예보 줄·낮 12시 예보보다 늘어남");
ok(await ow.evaluate(() => { const f = document.querySelector(".fcnow"), t = document.querySelector(".today"); return !!(f && t && (t.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING)); }), "예보 줄은 오늘 합계 아래(#63 점검 10)");
ok(/구청 제안 · 낮에 정한 규칙대로\s+방금/.test(await ow.innerText(".prop .pk")), "사장님 폰: 구청 제안 · 낮에 정한 규칙대로 방금(실제 시각 안 씀)");
await shot(ow, "24_사장님_구청제안");
await look(ow, "사장님 구청 제안");
// 받기 → 3초 「되돌리기」(그사이 누르면 아무것도 안 보냄) → 다시 받기
await tap(ow, '[data-act="ans"][data-y="1"]');
ok(await ow.waitForSelector('[data-act="unhold"]', { timeout: 2000 }).then(() => true).catch(() => false) && /받는 중 · [1-3]초/.test(await ow.innerText(".prop")), "받기 → 「받는 중 · 3초」·되돌리기 단추");
await tap(ow, '[data-act="unhold"]');
await ow.waitForTimeout(3500);
const pj0 = await ow.evaluate(async ([r, id, k]) => (await (await fetch(`/api/live?r=${r}&s=${id}&k=${k}`)).json()).myShop.prop, [ROOM, target.id, target.k]);
ok(pj0 && !pj0.ans && await ow.locator('[data-act="ans"][data-y="1"]').count() === 1, `되돌리기 → 3초 지나도 안 보냄·받기 단추 다시 ${JSON.stringify(pj0)}`);
await tap(ow, '[data-act="ans"][data-y="1"]');
ok(await waitText(ow, /구청 제안 받음 · 23시 할인 시작/), "사장님 받음 → 23시 할인 열림");
ok(await waitText(city, new RegExp(`${want}곳 중 1곳 받음`)), "서울시 판 새로 고침 없이 1곳 받음");
ok(new RegExp(`${target.name} 구청 제안 받음`).test(await city.innerText(".evs")), "방금 일어난 일에 사장님 받음");
const vShop = await city.evaluate(async ([r, id]) => (await (await fetch(`/api/live?r=${r}`)).json()).shops.find((x) => x.id === id), [ROOM, target.id]);
ok(vShop.hours.includes(23), "손님 쪽 가게 할인 시각에 23시 더해짐");
await shot(city, "25_서울시판_받음");
// 다른 기기(방 열쇠 없음)는 보기만
const other = await page({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" }, "서울시 판 다른 기기");
await other.goto(`${BASE}/city?r=${ROOM}#today`);
await other.waitForSelector(".band h2");
ok(await other.locator('[data-act="propose"]').count() === 0, "다른 기기엔 제안 단추 없음");
// 예보 정확도·아침 보고서
// 12/17 기획자 지시: 서울시 판 「예보 정확도」 탭은 빼고 둘째 줄 링크로 AI 검증 결과(/ai)에 보냄(같은 verify.json 숫자)
//   그래서 정확도 숫자·말 검사는 /ai 화면에서 함, 서울시 탭에만 있던 「자세히: 처음 만든 AI 71% → 88%」·「행사 밤 핼러윈 28/33」 칸은 화면에서 없어져 그 두 줄은 지움
ok(await city.locator('.tabs2 a[href="/ai#seoul"]').count() === 1 && await city.locator('[data-act="tab"][data-t="acc"]').count() === 0, "서울시 판: 예보 정확도 탭 대신 「예보 정확도는 AI 검증 결과에서」 링크");
// 12/15 기획자(13:09 서울시 데이터만 볼 때와 견주기, 13:36 「잘못된 경보」·모르는 사람도 아는 말과 숫자로): 맨 위 한 줄 + 큰 숫자 셋(경보 맞음 N번 중 M번·잘못된 경보 몇 분의 1·인원 정확도) + 표 둘(예보한 때마다, 철마다), 숫자는 /verify.json 「한눈」
const VJ = await (await fetch(`${BASE}/verify.json`)).json(), HN = VJ.한눈.때.find((x) => /저녁 6시/.test(x.이름));
const cut6 = Math.round((1 - HN.ai.틀린예보 / HN.지속성.틀린예보) * 100);
const acc = await page({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" }, "AI 검증 결과(정확도)");
await acc.goto(`${BASE}${await city.getAttribute('.tabs2 a[href="/ai#seoul"]', "href")}`);
await acc.waitForSelector("#seoul");
// 12/17 승인 표 B20: 맨 위는 첫 화면과 같은 1시간 뒤 예보 숫자, 서울시 생활인구와 견준 줄은 그 아래 제목(h1)
const accTk = (await acc.innerText(".topk")).replace(/\s+/g, " ");
ok(/^1시간 뒤 붐빔 예보 · /.test(accTk) && /경보 정확도 \d+% 기존 방식 \d+%/.test(accTk) && /잘못된 경보 비율 약 \d+배 ?낮음/.test(accTk) && (await acc.innerText("h1")) === `밤 붐빔 예보, 서울시 생활인구만 볼 때보다 틀린 예보 ${cut6}% 적음`, `정확도 결론: 1시간 뒤 경보 정확도·잘못된 경보 배수, 서울시 생활인구와 견준 제목 ${accTk} | ${await acc.innerText("h1")}`);
const b3 = (await acc.locator(".big3").nth(1).innerText()).replace(/\s+/g, " ");
ok(/\d+% 붐빔 예보 적중률\(「붐빔」 경보가 실제로 맞은 비율\)/.test(b3) && /\d+분의 1 잘못된 경보\(붐빈다 했는데 붐비지 않음\)/.test(b3) && b3.includes(`${Math.round(HN.ai.인원정확도)}% 밤 인원 예보 정확도`) && b3.includes(`서울시 생활인구만 볼 때 ${HN.지속성.오보.toLocaleString("en-US")}번`), `정확도 큰 숫자 셋(붐빔 예보 적중률·잘못된 경보·인원 정확도) ${b3}`);
const accSt = acc.locator("table.st");
ok(await accSt.count() >= 2 && await accSt.first().locator("tbody tr").count() === 4 && await accSt.nth(1).locator("tbody tr").count() === VJ.한눈.철때.length && await accSt.first().locator("td.win").count() === await accSt.first().locator("td").count() && await accSt.nth(1).locator("td.win").count() === await accSt.nth(1).locator("td").count(), "정확도 표 둘: 예보한 때마다 지표 넷, 철마다 경보 맞은 비율, 모든 칸 AI 앞섬");
ok(!/헛경보|오보|임계성공지수|지속성|기상청|흐름 따라가기|지금 그대로/.test(await acc.innerText("body")), "정확도 화면에 어려운 이름(오보·임계성공지수·지속성·헛경보·흐름 따라가기) 없음");
ok(!/뒤진|뒤짐|AI 몫이 작|더 많이 잡지만|지난주 그대로/.test(await acc.innerText("body")) && await acc.locator("table.st td.lose").count() === 0, "정확도 화면은 대표 비교만(옛 비교 말 없음)");
await look(acc, "AI 검증 결과 정확도");
await shot(acc, "26_AI검증_정확도");
await acc.context().close();
await tap(city, '[data-act="jump"][data-t="report"]');
await city.waitForSelector(".rep");
const rep = (await city.innerText(".rep")).replace(/\s+/g, " ");
ok(await city.locator(".rep table:not(.kpi) tbody tr").count() === NALLEY && await city.locator(".rep .kpi tbody tr").count() === 5, `보고서 가게 ${NALLEY}줄(쿠폰 받은 곳 위, 나머지 접힘) · 성과 지표 5줄`);
ok(new RegExp(`구청 제안\\(23시 할인\\) ${want}곳 중 1곳 받음`).test(rep), "보고서에 구청 제안 받음 수");
ok(await city.evaluate(() => getComputedStyle(document.querySelector(".rep")).position) === "static", "보고서는 페이지 안(폰 서랍처럼 뜨지 않음)");
// 보고서 맨 위(#63 점검 4): 판단 한 줄(붐빔 → 골목으로 간 팀 → 예보가 맞았는지) → 숫자 3칸 → 잘된 곳 | 걱정되는 곳
const gw0 = await city.evaluate(() => ({ li: [...document.querySelectorAll("#b3 [data-t]")].map((x) => x.innerText.replace(/\s+/g, " ")), aim: document.querySelectorAll(".rep .aim").length, wait: !!document.querySelector(".aist") }));
ok(gw0.li.length === 3 && /^종로·을지로 \d+시 실제 인구 평소 금요일보다 [+-]\d+%\(.+, 이 밤 가장 높음\), 코스를 받은 \d+팀 중 \d+팀\(\d+%\)이 골목 가게에서 계산, \d+시 (1시간 전|낮 12시) 예보는 실제와 \d+%p 차이/.test(gw0.li[0]) && /^잘된 곳 ?\S/.test(gw0.li[1]) && /^걱정되는 곳 ?\S/.test(gw0.li[2]) && gw0.aim === 0 && !gw0.wait, `AI 꺼짐: 보고용 3줄 정해진 문장, AI 표시·기다림 없음 ${JSON.stringify(gw0)}`);
// 12/17 한 장: 보고서 숫자 3칸은 위 「오늘 밤 지금까지」와 같아 화면에선 숨기고 인쇄에만 보임 → 인쇄 모양에서 읽음
ok(await city.evaluate(() => getComputedStyle(document.querySelector("#b3 .k3")).display === "none"), "화면에선 보고서 숫자 3칸 숨김(위 오늘 밤 숫자와 같음)");
await city.emulateMedia({ media: "print" });
const k3 = (await city.innerText("#b3 .k3")).replace(/\s+/g, " ");
await city.emulateMedia({ media: "screen" });
ok(/골목상권 가게로 간 비율 \d+ ?% 코스 받은 \d+팀 중 \d+팀 계산/.test(k3) && /골목상권 쿠폰 결제 [\d,]+ ?원 계산 \d+건 · 할인 [\d,]+원 · 중개 수수료 [\d,]+원/.test(k3) && /1시간 전 예보와 실제 차이 · 19~\d+시 평균 [\d.]+ ?%p 낮 12시 예보는 [\d.]+%p · 평소 대비 %의 차이/.test(k3), `보고서 숫자 3칸 ${k3}`);
// 서울시 건의 세 줄(#63 점검 5): 줄마다 출처, 시연용 값은 「시연용」
await city.waitForSelector(".rep .adv li");
const adv = await city.evaluate(() => [...document.querySelectorAll(".rep .adv li")].map((x) => ({ tg: x.querySelector(".tg")?.textContent, src: x.querySelector("small")?.textContent || "", t: x.innerText.replace(/\s+/g, " ") })));
ok(adv.length === 3 && adv.map((x) => x.tg).join() === "올빼미버스(심야버스),행사 분산,소음" && adv.every((x) => x.src.length > 8), `건의 셋·줄마다 출처 ${JSON.stringify(adv)}`);
ok(/은평구 약 130명/.test(adv[0]?.t) && /시연용/.test(adv[0]?.src) && /OA-22300/.test(adv[0]?.src) && /OA-23016/.test(adv[2]?.src), "건의: 심야버스 은평구 약 130명(서울 생활이동)·같이 타기 시연용·소음 출처");
ok(await city.locator(".rep .ten li").count() === 10, "번화가 10곳 표");
ok(await city.evaluate(() => [...document.querySelectorAll(".rep .tips li")].every((x) => /^(구청|상인회|자동)$/.test(x.querySelector(".who")?.textContent || ""))), "할 일 줄마다 누가(구청·상인회·자동)");
ok(/^작성 .+ · 자료 기준 .+ · 밤예보 AI 자동 작성/.test(await city.innerText(".rep .meta")), "보고서 작성·자료 기준 시각");
// 3줄 복사: 번호 붙은 세 줄이 클립보드에
await city.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
await tap(city, '[data-act="copy"]');
ok(await waitText(city, /복사함/, 3000), "3줄 복사 → 「복사함」");
const clip = await city.evaluate(() => navigator.clipboard.readText());
ok(/^1\. 종로·을지로 \d+시 실제 인구 평소/.test(clip) && /\n2\. 잘된 곳: \S/.test(clip) && /\n3\. 걱정되는 곳: \S/.test(clip), `복사한 글 세 줄 ${JSON.stringify(clip.slice(0, 80))}`);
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
  const [, hh, pk, lvl, kind, gp] = j.lead.match(/(\d+)시 실제 인구 .+?보다 ([+-]?\d+%)\((.+?), 이 밤 가장 높음\).*?(1시간 전 예보|낮 12시 예보)는 실제와 (\d+)%p 차이/);
  BR = { lead: `지난밤 종로·을지로는 ${hh}시에 평소보다 ${pk}로 가장 높았고 ${lvl}이었으며, ${kind}는 실제와 ${gp}%p 차이였음`, good: `${j.good}, 골목 쿠폰이 실제 계산까지 이어짐`, worry: j.worry, ai: ["lead", "good"] };
  await new Promise((r) => setTimeout(r, 1500));
  await rt.fulfill({ json: BR });
});
await rp.goto(`${BASE}/city?r=${ROOM}#today`);
await rp.waitForSelector(".band h2");
await tap(rp, '[data-act="jump"][data-t="report"]');
await rp.waitForSelector(".rep .b3");
ok(await rp.waitForSelector(".aist", { timeout: 4000 }).then(() => true).catch(() => false), "AI 켬: 기다리는 동안 「AI가 판단 문장을 쓰는 중」");
ok(/AI가 판단 문장을 쓰는 중/.test(await rp.innerText(".aist").catch(() => "")), "기다림 문구");
await rp.evaluate(() => document.querySelector(".rep .b3").scrollIntoView({ block: "center" }));
await shot(rp, "49_서울시판_AI문장_기다림");
ok(await rp.waitForSelector(".aist", { state: "detached", timeout: 6000 }).then(() => true).catch(() => false), "답이 오면 기다림 문구 사라짐");
const br = await rp.evaluate(() => {
  const ls = [...document.querySelectorAll("#b3 [data-t]")], tx = (x) => x.innerText.replace(/\s+/g, " ");
  return { lead: tx(ls[0]), leadAim: !!ls[0].querySelector(".aim"), good: tx(ls[1]), goodAim: !!ls[1].querySelector(".aim"), worry: tx(ls[2]), worryAim: !!ls[2].querySelector(".aim"),
    tops: ls.map((p) => Math.round(p.getBoundingClientRect().top)), lefts: ls.map((p) => Math.round(p.getBoundingClientRect().left)) };
});
ok(br.lead.startsWith(BR.lead) && br.leadAim, `AI 첫 줄 + AI 표시 ${br.lead}`);
ok(br.good.includes(BR.good) && br.goodAim, `AI 잘된 곳 + AI 표시 ${br.good}`);
ok(br.worry.includes(BR.worry) && !br.worryAim, `AI가 안 쓴 걱정되는 곳은 AI 표시 없음 ${br.worry}`);
// 1280 폭: 첫 줄 아래 잘된 곳 | 걱정되는 곳 두 칸(#63 점검 4 ③)
ok(br.tops[0] < br.tops[1] && br.tops[1] === br.tops[2] && br.lefts[1] < br.lefts[2], `1280 폭: 첫 줄 아래 잘된 곳 | 걱정되는 곳 나란히 ${JSON.stringify(br)}`);
ok(briefN === 1, `같은 기록이면 한 번만 부름(${briefN}번)`);
await rp.evaluate(() => document.querySelector(".rep .b3").scrollIntoView({ block: "center" }));
await shot(rp, "50_서울시판_AI문장");
await look(rp, "서울시 판 AI 보고서 1280");
await rp.setViewportSize({ width: 390, height: 844 });
await rp.waitForTimeout(300);
const brm = await rp.evaluate(() => [...document.querySelectorAll("#b3 [data-t]")].map((p) => Math.round(p.getBoundingClientRect().top)));
ok(brm[0] < brm[1] && brm[1] < brm[2], `390 폭: 세 줄 위아래 차례 ${JSON.stringify(brm)}`);
await look(rp, "서울시 판 AI 보고서 390");
await rp.evaluate(() => window.scrollTo(0, document.querySelector(".rep .b3").getBoundingClientRect().top + scrollY - 80));
await shot(rp, "51_서울시판_AI문장_폰");
// 서버가 안 되면(오류) 정해진 문장 그대로, AI 표시 없음
await rp.unroute("**/api/brief*");
await rp.route("**/api/brief*", (rt) => rt.fulfill({ status: 500, json: { error: "x" } }));
await rp.setViewportSize({ width: 1280, height: 860 });
const r500 = rp.waitForResponse((x) => x.url().includes("/api/brief"), { timeout: 15000 });
await rp.reload(); // 한 장이라 보고서는 늘 같은 장 안(12/17)
await rp.waitForSelector(".rep .b3");
ok(await r500.then((x) => x.status() === 500).catch(() => false), "AI 오류 답(500)을 받음");
await rp.waitForSelector(".aist", { state: "detached", timeout: 5000 }).catch(() => {});
ok(await rp.evaluate(() => document.querySelectorAll(".rep .aim").length === 0 && !document.querySelector(".aist") && /^종로·을지로 \d+시 실제 인구 평소/.test(document.querySelector("#b3 .lead").innerText)), "AI 오류: 정해진 문장 셋, AI 표시·기다림 없음");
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
ok(/20% off the bill/.test(await textOf(en)) && /up to ₩2,000 per person/.test(await textOf(en)), "영어: 20% off the bill · up to ₩2,000 per person");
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
ok(/ลด 20% ของยอดชำระ/.test(await textOf(en)) && /สูงสุดคนละ 2,000 วอน/.test(await textOf(en)), "태국어로 바뀜");
await hangul(en, "태국어 첫 화면");
await look(en, "태국어 첫 화면");
await shot(en, "32_태국어_첫화면");
await en.reload();
await en.waitForSelector('[data-act="take"]');
ok(await en.evaluate(() => document.documentElement.lang) === "th", "고른 언어는 다시 열어도 그대로");
// 일·중은 주소 ?lang=
for (const [l, re, f] of [["ja", /お会計の20%引き[\s\S]*1人最大2,000ウォン/, "33_일본어_첫화면"], ["zh", /消费金额减20%[\s\S]*每人最多2,000\u2060?韩\u2060?元/, "34_중국어_첫화면"]]) {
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
  ok(/26,000원\s*받으세요/.test(await oe.innerText("body")) && /결제 금액\s*30,000원/.test(await oe.innerText("body")) && /−4,000원/.test(await oe.innerText("body")), "사장님 화면은 한국어 그대로 26,000원 받으세요, 30,000원에서 4,000원 할인");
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
await th.waitForSelector("button.band");
await hangul(th, "태국어 막차 띠");
await tap(th, "button.band");
await th.waitForSelector('[data-act="rgo"]');
await tap(th, '[data-act="rdir"]:not([data-v="@other"])'); // #63: 외국어는 「숙소·다른 동네」가 맨 앞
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
await th.waitForSelector("button.band");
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
const sc1 = await pc.innerText('[data-act="scene"][data-n="1"]');
ok(/\d+월 \d+일 밤, (큰길은 붐비고 골목엔 빈자리|붐빔 예보와 골목 빈자리)/.test(sc1) && !/어젯밤/.test(sc1), `장면 1 제목 = 시연 밤 날짜(${sc1.replace(/\s+/g, " ")})`);
const say1 = (await pc.innerText(".say")).replace(/\s+/g, " ");
ok(/볼 것/.test(say1) && /AI가 한 일/.test(say1) && /좋은 점/.test(say1), "장면 설명 세 칸");
ok(/경보 정확도 \d+%/.test(say1) && /잘못된 경보 비율 약 \d+배 낮음 · 기존 방식 대비/.test(say1) && /밤예보 AI \d+%/.test(say1) && /기존 방식 \d+%/.test(say1) && !/지난주|오보|임계성공지수/.test(say1), `장면 1 좋은 점: 경보 정확도·잘못된 경보 비율 배수, 기존 방식 뜻은 안 씀(12/16 기획자 20:31·20:36) ${say1.slice(-160)}`);
ok(await pc.locator('[data-act="rec"]').count() === 0, "녹화본 파일 없으면 단추 안 보임");
// 영상이 빠졌는지 발표 전에 알게 회색 「녹화본 없음」(#63 점검 22)
ok((await pc.innerText(".norec").catch(() => "")) === "녹화본 없음", "녹화본 파일 없으면 회색 「녹화본 없음」");
// 진행판 판 안에서 색 면 단추는 지금 장면 하나(#63 점검 14·19)
const fills = await pc.evaluate(() => [...document.querySelectorAll("button, a")].filter((e) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!b.width || cs.display === "none" || cs.visibility === "hidden") return false; const m = cs.backgroundColor.match(/[\d.]+/g); if (!m || (m[3] != null && +m[3] < 0.5)) return false; /* 옅은 칠(14% 등)은 색 면 아님 */ return document.body.classList.contains("dark") ? (+m[0] + +m[1] + +m[2]) / 3 > 120 : (+m[0] + +m[1] + +m[2]) / 3 < 200; }) /* 12/16 #101 어두운 판은 밝은 면이 색 면 */.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
ok(fills.length === 1 && /(큰길은 붐비고 골목엔 빈자리|붐빔 예보와 골목 빈자리)/.test(fills[0]), `진행판 색 면 단추는 지금 장면 하나 ${JSON.stringify(fills)}`);
ok(!/심사위원|기획안|이 시연|배점/.test(await pc.innerText("body")), "진행판에 대회 말 없음");
ok(await pc.evaluate(() => !document.querySelector("details.set").open && !document.querySelector("details.own").open), "보여 줄 밤·사장님 폰은 접힌 칸(처음 닫힘)");
// 서울시 판은 처음엔 지금 자리 그대로(첫 연결은 따라가지 않음), 12/17부터 탭 대신 한 장이라 맨 위로 올려 둠
await tap(city, '[data-act="jump"][data-t="today"]');
await city.waitForSelector(".band h2");
await city.waitForFunction(() => scrollY < 5, null, { timeout: 5000 }).catch(() => {});
await tap(pc, '[data-act="scene"][data-n="2"]');
ok(await pc.waitForFunction(() => document.querySelector('[data-act="scene"][data-n="2"]')?.getAttribute("aria-pressed") === "true", null, { timeout: 8000 }).then(() => true).catch(() => false), "장면 2 눌림");
// 장면 2(#63 점검 13·14): 볼 것 한 줄, 좋은 점 = 자리만큼 나눔 + 방 기록 매출, 누를 것 ①②③
const say2 = (await pc.innerText(".say")).replace(/\s+/g, " ");
ok(/내 폰으로 코스 받고 계산대 QR 찍기 → 사장님 앱·서울시 화면이 바로 바뀜/.test(say2) && /앞 팀이 자리를 채운 가게는 빠지고 다음 팀은 빈 골목 가게로/.test(say2) && /골목 가게 매출 · 쿠폰 계산 \d+건/.test(say2) && /빈 골목 가게로, 중개 수수료 [\d,]+원/.test(say2), `장면 2: 계산대 QR · 자리만큼 나눔 · 골목 가게 매출 ${say2}`);
const acts2 = await pc.evaluate(() => [...document.querySelectorAll(".acts > li")].map((x) => x.innerText.replace(/\s+/g, " ")));
ok(acts2.length === 3 && /가상 손님 3팀/.test(acts2[0]) && /QR을 내 폰으로 찍기/.test(acts2[1]) && /0시로/.test(acts2[2]), `장면 2 누를 것 ①②③ ${JSON.stringify(acts2)}`);
await look(pc, "진행판 장면 2");
await shot(pc, "42_진행판_장면2");
await tap(pc, '[data-act="scene"][data-n="3"]');
ok(await repAtTop(city), "장면 3 → 서울시 판이 아침 보고서 자리로 내려감(12/17 한 장)");
const lead = await city.innerText("#b3 .lead").catch(() => "");
ok(/^종로·을지로 \d+시 실제 인구 평소 금요일보다 \+\d+%\(.+, 이 밤 가장 높음\)/.test(lead) && /코스를 받은 \d+팀 중 \d+팀\(\d+%\)이 골목 가게에서 계산/.test(lead) && /\d+시 (1시간 전|낮 12시) 예보는 실제와 \d+%p 차이\(예보 [+-]\d+%, 실제 [+-]\d+%\)/.test(lead), `보고서 첫 줄 = 붐빔 → 골목으로 간 팀 → 예보 차이(${lead})`);
ok(await pc.waitForFunction(() => /일일 보고서/.test(document.querySelector(".say")?.textContent || ""), null, { timeout: 8000 }).then(() => true).catch(() => false), "장면 3 설명");
await look(city, "서울시 판 보고서 첫 줄");
await shot(city, "43_서울시판_보고서_첫줄");
// 같은 장면을 다시 눌러도 서울시 판이 따라감(다른 자리 보다가, 12/17 탭 대신 한 장이라 맨 위로 올려 둔 뒤)
await tap(city, '[data-act="jump"][data-t="today"]');
await city.waitForFunction(() => scrollY < 5, null, { timeout: 5000 }).catch(() => {});
await tap(pc, '[data-act="scene"][data-n="3"]');
ok(await repAtTop(city), "같은 장면 3 다시 → 서울시 판 다시 보고서 자리로");
// 장면 1은 서울시 판 「오늘 밤」 예보와 실제 그림으로(#63 점검 8, 예전엔 「예보 정확도」 탭)
await tap(pc, '[data-act="scene"][data-n="1"]');
ok(await city.waitForFunction(() => { const c = document.querySelector("#chart svg")?.getBoundingClientRect(); return !!c && c.top < innerHeight && c.bottom > 0; }, null, { timeout: 8000 }).then(() => true).catch(() => false), "장면 1 → 서울시 판 오늘 밤 예보와 실제 그림이 화면 안으로");
// 발표 화면(#63 점검 3): F 키 → 장면 제목 40px · 세 줄 · 좋은 점 숫자 72px · 손님 QR 크게, 발표자 조작 칸은 숨김 → 1~3 키로 장면 → 새로 고쳐도 그대로 → Esc로 끔
await pc.keyboard.press("f");
ok(await pc.waitForFunction(() => document.body.classList.contains("pres"), null, { timeout: 3000 }).then(() => true).catch(() => false), "F 키 → 발표 화면");
const pz = await pc.evaluate(() => {
  const vis = (s) => [...document.querySelectorAll(s)].some((e) => getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0);
  const q = document.querySelector(".qrp .qrb").getBoundingClientRect();
  return { qr: vis(".qrp .qrb svg"), qrw: Math.round(q.width), inView: q.bottom <= innerHeight, sct: parseFloat(getComputedStyle(document.querySelector(".sct")).fontSize), sctT: document.querySelector(".sct").innerText.replace(/\s+/g, " "),
    big: parseFloat(getComputedStyle(document.querySelector(".say .big")).fontSize), dd: Math.min(...[...document.querySelectorAll(".say dd")].map((e) => parseFloat(getComputedStyle(e).fontSize))),
    shown: [".dh", ".rhead", ".steps", ".acts", ".numh", ".nums", ".clkw", "details", ".rides", ".tail"].filter(vis), body: document.body.innerText };
});
ok(pz.qr && pz.qrw >= 360 && pz.inView && pz.sct >= 40 && /(큰길은 붐비고 골목엔 빈자리|붐빔 예보와 골목 빈자리)/.test(pz.sctT) && pz.big >= 72 && pz.dd >= 28 && pz.shown.length === 0, `발표 화면: 제목 40px·세 줄 28px 이상·숫자 72px·손님 QR 크게, 조작 칸 숨김 ${JSON.stringify({ ...pz, body: undefined })}`);
ok(!/심사위원|기획안|이 시연|배점|방마다 따로 판/.test(pz.body), "발표 화면에 대회 말·발표자 안내 없음");
await look(pc, "진행판 발표 화면");
await shot(pc, "42b_진행판_발표화면");
await pc.keyboard.press("3");
ok(await pc.waitForFunction(() => /일일 보고서/.test(document.querySelector(".sct")?.textContent || ""), null, { timeout: 8000 }).then(() => true).catch(() => false) && await city.waitForSelector(".rep .b3", { timeout: 8000 }).then(() => true).catch(() => false), "발표 화면에서 3 키 → 장면 3 · 서울시 판 보고서");
await pc.reload();
await pc.waitForSelector(".sct");
ok(await pc.evaluate(() => document.body.classList.contains("pres")), "새로 고쳐도 발표 화면 그대로");
await pc.keyboard.press("Escape");
ok(await pc.waitForFunction(() => !document.body.classList.contains("pres"), null, { timeout: 3000 }).then(() => true).catch(() => false) && await pc.locator(".steps").isVisible(), "Esc → 발표자 판으로");
await tap(pc, '[data-act="pres"]');
ok(await pc.waitForFunction(() => document.body.classList.contains("pres"), null, { timeout: 3000 }).then(() => true).catch(() => false), "「발표 화면」 단추로도 켬");
await tap(pc, ".pexit");
ok(await pc.waitForFunction(() => !document.body.classList.contains("pres"), null, { timeout: 3000 }).then(() => true).catch(() => false), "「발표 화면 끄기」 단추로 끔");
// 다른 기기 진행판(방 열쇠 없음)은 장면 단추 없이 지금 장면만
const viewer = await page({ viewport: { width: 1280, height: 860 }, locale: "ko-KR" }, "진행판 다른 기기");
await viewer.goto(`${BASE}/demo?r=${ROOM}`);
await viewer.waitForSelector(".steps");
ok(await viewer.locator('[data-act="scene"]').count() === 0 && await viewer.locator('[data-act="lang"]').count() === 0, "다른 기기 진행판엔 장면·언어 단추 없음");
ok(/일일 보고서/.test(await viewer.innerText('.steps [aria-current="step"]').catch(() => "")), "다른 기기도 지금 장면 3 보임");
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
// 시안 A(12/14): 말로 찾기 칸은 코스 머리 「말로 찾기」 단추를 눌러야 펼쳐짐(쓴 글이 있으면 펼친 채)
const openAsk = async (p) => {
  await p.waitForSelector('[data-act="askopen"]', { timeout: 10000 });
  if (!(await p.$(".ask input"))) await tap(p, '[data-act="askopen"]');
  await p.waitForSelector(".ask input", { timeout: 10000 });
};
const ask = async (p, q) => {
  await openAsk(p);
  await p.fill('.ask input[name="q"]', q);
  await p.press('.ask input[name="q"]', "Enter");
  return p.waitForFunction(() => !document.querySelector(".ask input")?.disabled && !document.querySelector(".askst:not(.heard)"), null, { timeout: 10000 }).then(() => true).catch(() => false);
};
const condsOf = (p) => p.evaluate(() => ({
  ppl: document.querySelector(".conds .step span")?.textContent.trim(),
  // #63: 메뉴·예산은 조건 줄의 「메뉴 ▾」「1인 예산 ▾」 칩(누르면 아래 판에서 고름)
  menu: document.querySelector('.conds [data-act="menus"]')?.dataset.m,
  bud: (() => { const b = document.querySelector('.conds [data-act="buds"]'); return b?.getAttribute("aria-pressed") === "true" ? b.textContent.replace(/[▾\s]+/g, " ").trim() : ""; })(),
  stops: document.querySelectorAll(".course .stop").length,
  empty: document.querySelector(".empty")?.innerText.replace(/\s+/g, " ") || "",
}));
const tha = await page({ ...PHONE, locale: "th-TH" }, "손님 태국어 말로 찾기");
await tha.goto(`${BASE}/?r=${ROOM}`);
await openAsk(tha);
ok(await toLang(tha, "th"), "말로 찾기: 태국어 폰");
ok(!/[가-힣]/.test(await tha.getAttribute(".ask input", "placeholder")), "말로 찾기 칸 안내 글에 한국어 없음");
ok(await ask(tha, "2 คน อาหารเกาหลี"), "태국어로 찾기 끝남");
let cs = await condsOf(tha);
ok(cs.ppl === "2 คน" && cs.menu === "한식" && !cs.bud && cs.stops >= 1, `「2 คน อาหารเกาหลี」 → 2명·한식·코스 ${JSON.stringify(cs)}`);
await hangul(tha, "말로 찾기 태국어");
// 메뉴 칩 줄은 여러 줄로 감쌈: 맨 끝 메뉴(카페)를 말로 골라도, 판이 바뀌어 다시 그려도 모든 칩이 화면 안(옆으로 밀면 끝 칩이 숨었음)
ok(await ask(tha, "coffee for two"), "카페 찾기 끝남");
const seen = () => tha.evaluate(() => { const vw = document.documentElement.clientWidth, r = document.querySelector('[data-row="menu"]'), c = r?.querySelector('[aria-pressed="true"]'); if (!c) return "칩 없음"; const all = [...r.querySelectorAll(".chip")], inV = (x) => { const b = x.getBoundingClientRect(); return b.left >= 0 && b.right <= vw + 0.5; }; return { m: c.dataset.m, in: inV(c), n: all.length, out: all.filter((x) => !inV(x)).length, sl: Math.round(r.scrollLeft) }; });
await tap(tha, '[data-act="menus"]'); // #63: 메뉴 칩은 아래 판 안
let sn = await seen();
await tap(tha, '.sheet [data-act="close"]');
ok(sn.m === "카페" && sn.in && sn.n === 8 && sn.out === 0 && sn.sl === 0, `말로 고른 맨 끝 메뉴 칩과 칩 8개(아무거나 + 메뉴 7) 모두 화면 안 ${JSON.stringify(sn)}`);
await tap(pc, '[data-act="clock"][data-h="1"]');
await waitText(pc, /시연 시각 1시/);
await tha.waitForTimeout(2500);
await tap(tha, '[data-act="menus"]');
sn = await seen();
await tap(tha, '.sheet [data-act="close"]');
ok(sn.m === "카페" && sn.in && sn.out === 0, `판이 바뀌어 다시 그려도 메뉴 칩 모두 화면 안 ${JSON.stringify(sn)}`);
await tap(pc, '[data-act="clock"][data-h="22"]');
await waitText(pc, /시연 시각 22시/);
ok(await ask(tha, "4 คน คนละ 10000 วอน"), "태국어 예산 찾기 끝남");
cs = await condsOf(tha);
ok(cs.ppl === "4 คน" && cs.menu === "" && /10,000/.test(cs.bud) && cs.stops >= 1, `「4 คน คนละ 10000 วอน」 → 4명·아무거나·1인 1만 원 칩 ${JSON.stringify(cs)}`);
ok(await ask(tha, "อาหารเกาหลี คนละ 10000 วอน"), "한식 1만 원 찾기 끝남");
cs = await condsOf(tha);
ok(cs.ppl === "4 คน" && cs.menu === "한식" && cs.stops === 0 && /20,000/.test(cs.empty) && /\b1\b/.test(cs.empty), `한식 1인 1만 원 → 빈 코스, 「2만 원이면 1곳」(#121 가게 넓히기 뒤 22시 1인 2만 원 안 골목 한식집이 생김) ${JSON.stringify(cs)}`);
await shot(tha, "46_손님_말로찾기_예산힌트");
await look(tha, "말로 찾기 빈 코스");
await tap(tha, '[data-act="braise"]');
cs = await condsOf(tha);
ok(cs.stops >= 1 && /20,000/.test(cs.bud), `예산 올리기 단추 → 1인 2만 원 칩·코스 ${JSON.stringify(cs)}`);
await tap(tha, '[data-act="buds"]'); // #63: 「상관없음」은 예산 아래 판 안
await tap(tha, '[data-act="nobudget"]');
cs = await condsOf(tha);
ok(!cs.bud && cs.menu === "한식", `예산 칩 ✕ → 예산 빠짐 ${JSON.stringify(cs)}`);
// 쓰는 중에 판이 바뀜(시연 시각 0시): 칸을 다시 그리지 않음 → 칸을 떠나면 그때 다시 그림, 쓰던 글은 남음
await tha.fill('.ask input[name="q"]', "");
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
await openAsk(kask);
ok(await ask(kask, "넷이서 한식, 1인 2만 원"), "한국어 찾기 끝남");
cs = await condsOf(kask);
// #121 가게 넓히기 뒤 22시에도 1인 2만 원 안 골목 한식집이 있어 코스가 나옴(그 전 #118엔 빈 코스·「3만 원이면 1곳」)
ok(cs.ppl === "4명" && cs.menu === "한식" && /1인 20,000원까지/.test(cs.bud) && cs.stops >= 1 && !cs.empty, `「넷이서 한식, 1인 2만 원」 → 4명·한식·1인 2만 원 코스 ${JSON.stringify(cs)}`);
const hd = await kask.innerText(".askst.heard").catch(() => "");
ok(/^알아들은 것: 4명 · 한식 · /.test(hd) && await kask.inputValue('.ask input[name="q"]') === "넷이서 한식, 1인 2만 원", `「알아들은 것」 한 줄·쓴 글 남음 ${hd}`);
// 앱을 닫았다 다시 열어도 고른 조건·쓴 글·알아들은 것 그대로
const stops0 = await kask.evaluate(() => [...document.querySelectorAll(".course .stop")].map((x) => x.dataset.id).join()), empty0 = cs.empty;
await kask.reload();
await openAsk(kask);
const csR = await condsOf(kask);
ok(csR.ppl === "4명" && csR.menu === "한식" && /1인 20,000원까지/.test(csR.bud) && await kask.inputValue('.ask input[name="q"]') === "넷이서 한식, 1인 2만 원" && /^알아들은 것: 4명 · 한식 · /.test(await kask.innerText(".askst.heard").catch(() => "")), `다시 열어도 조건·쓴 글 그대로 ${JSON.stringify(csR)}`);
ok(await kask.evaluate(() => [...document.querySelectorAll(".course .stop")].map((x) => x.dataset.id).join()) === stops0 && csR.empty === empty0 && (stops0.length > 0 || empty0.length > 0), `다시 열어도 같은 코스(22시엔 빈 코스·같은 예산 힌트) ${stops0} / ${empty0}`);
// 못 알아들으면 조건·코스 그대로, 「조건은 그대로예요」만
ok(await ask(kask, "ㅎㅎ"), "못 알아듣는 글 찾기 끝남");
const cs0 = await condsOf(kask);
ok(cs0.ppl === "4명" && cs0.menu === "한식" && /20,000/.test(cs0.bud) && /조건은 그대로예요/.test(await kask.innerText(".askst.heard.none").catch(() => "")), `못 알아들으면 조건 그대로 ${JSON.stringify(cs0)}`);
// 코스가 있으니 바로 이유 문장을 봄(빈 코스일 때만 예산 올리기 단추를 누름)
if (await kask.$('[data-act="braise"]')) await tap(kask, '[data-act="braise"]');
await kask.waitForSelector(".why", { timeout: 5000 }).catch(() => {});
ok(/<b>고른 이유<\/b>/.test(await kask.innerHTML(".why")) && !(await kask.$(".aim")), "AI 꺼짐: 정해진 이유 문장, AI 표시 없음");
await shot(kask, "47_손님_말로찾기_한국어");
// AI가 켜졌을 때 모양: 서버 답을 브라우저 안에서 가짜로 바꿔 끼움(실제 AI·배포한 곳 안 부름) → 「고른 까닭」 옆 AI 표시 + 광고 아님 한 줄, 조건을 바꾸면 정해진 문장으로
const AIWHY = "자리가 넉넉하고 지금 1인 2,000원 할인되는 한식집을 먼저, 역에서 걸어서 3분인 치킨·호프집을 2차로 넣었어요.";
await kask.route("**/api/ask*", (rt) => rt.fulfill({ json: { people: 4, menu: "한식", budget: 0, heard: ["people", "menu"], pick: ["ba", "cha"], why: AIWHY, ai: true } }));
ok(await ask(kask, "넷이 한식"), "가짜 AI 답 받음"); // 4명: 심사 그림에서 바로 다음 티켓(4명)과 맞게(4회차 심사 「2명인데 티켓 4명」)
const aiw = await kask.evaluate(() => ({ why: document.querySelector(".why")?.innerText.replace(/\s+/g, " "), aim: document.querySelector(".why .aim")?.textContent, note: document.querySelector(".course + .note")?.innerText, above: !!document.querySelector(".why + .course") }));
ok(aiw.aim === "AI" && aiw.why.includes(AIWHY) && /광고비/.test(aiw.note || "") && aiw.above, `AI 까닭 줄(코스 위)·AI 표시·광고 아님 ${JSON.stringify(aiw)}`);
// 「알아들은 것」도 AI가 알아들었을 때만 AI 표시(꺼져 있을 때 규칙이 읽은 줄에는 없음, 위 「AI 꺼짐」 확인)
const aih = await kask.evaluate(() => ({ aim: document.querySelector(".askst.heard .aim")?.textContent, txt: document.querySelector(".askst.heard")?.textContent.replace(/\s+/g, " ").trim() }));
ok(aih.aim === "AI" && /^AI 알아들은 것: 4명 · 한식$/.test(aih.txt || ""), `AI가 알아들은 줄에 AI 표시 ${JSON.stringify(aih)}`);
const dockH = await kask.evaluate(() => { const d = document.querySelector(".dock"); return { h: Math.round(d.getBoundingClientRect().height), band: !!d.querySelector(".band"), infoBand: !!document.querySelector(".fcinfo .band, .urg .band") }; });
ok(dockH.h <= 140 && !dockH.band && dockH.infoBand, `아래 고정 칸 낮게(막차 띠는 코스 아래 예보 칸에, 급하면 맨 위) ${JSON.stringify(dockH)}`);
await kask.evaluate(() => document.querySelector(".secth").scrollIntoView({ block: "start" }));
await shot(kask, "48_손님_AI까닭");
await look(kask, "AI 까닭");
await tap(kask, '[data-act="ppl"][data-d="1"]');
ok(!(await kask.$(".why .aim")) && /광고비로 순서를 바꾸지 않아요/.test(await kask.innerText(".why")), "인원을 바꾸면 AI 까닭 대신 정해진 문장");
await kask.unroute("**/api/ask*");
await look(kask, "말로 찾기 한국어");
await kask.context().close();

// 12) 18시 사장님 준비(설계서 8-1·8-2): 진행판 18시 → 사장님 폰 낮 12시 예보 띠·18시 제안 → 번역 보기 → 고치기 → 올리기(3초 되돌리기) → 오늘은 안 함 → 22시에 손님 화면이 고른 값
await tap(pc, '[data-act="clock"][data-h="18"]');
ok(await waitText(pc, /시연 시각 18시 사장님 준비/), "진행판 18시 사장님 준비");
// 가게 줄은 「사장님 폰 연결(발표 전)」 접힌 칸 안(#63 점검 1): 발표 전 준비처럼 펼쳐서 봄, 펼친 채로 판이 바뀌어도 그대로
await pc.evaluate(() => { document.querySelector("details.own").open = true; });
await tap(pc, '[data-act="clock"][data-h="18"]');
ok(await pc.evaluate(() => document.querySelector("details.own").open), "사장님 폰 칸은 판이 다시 그려져도 펼친 그대로");
ok(await waitText(pc, /아직 안 고름/), "진행판 가게 줄: 아직 안 고름");
const shopSt = (name) => pc.evaluate((n) => [...document.querySelectorAll(".shop")].find((x) => x.querySelector("b")?.textContent === n)?.querySelector(".st")?.textContent || "", name);
const pw = await page(PHONE, "사장님 준비");
// AI가 켜졌을 때 모양: /api/offer 답만 브라우저 안 가짜로(실제 AI·배포한 곳 안 부름), 문구에 숫자 없음
const PITCH = { ko: "골목 안쪽 자리에서 바로 구워 먹는 깍둑삼겹", en: "Cubed pork belly grilled right at your alley table", th: "หมูสามชั้นหั่นเต๋าย่างสด ๆ ที่โต๊ะในซอย", ja: "路地の席でその場で焼く角切りサムギョプサル", zh: "在小巷座位现烤方块五花肉" };
let offerN = 0;
await pw.route("**/api/offer*", async (rt) => { offerN++; await new Promise((r) => setTimeout(r, 1500)); await rt.fulfill({ json: { pitch: PITCH, ai: Object.keys(PITCH) } }); });
await pw.goto(`${BASE}/shop?r=${ROOM}&s=na&k=${keys.na}`);
await pw.waitForSelector(".fc");
ok(/18:00 준비/.test(await pw.innerText("header")) && await pw.locator('[data-act="wake"]').count() === 0, "머리: 18:00 준비");
ok(await pw.locator(".qr").count() === 0 && await pw.locator(".stats").count() === 0, "준비 때는 계산대 QR·쿠폰 숫자 없음");
const fcT = (await pw.innerText(".fc")).replace(/\s+/g, " ");
// #63 점검 15: 판단 먼저(재료·일손), 그 아래 최대 숫자 하나와 시각
ok(/낮 12시 AI 예보/.test(fcT) && /오늘 밤은 평소 금요일 수준이에요, 재료·일손은 평소대로/.test(fcT) && /종로·을지로 가장 많을 때 \+8% \(20·21·23시\)/.test(fcT), `예보 칸 ${fcT}`);
ok(/자료: 서울 열린데이터광장 서울 생활인구/.test(fcT), "사장님 예보 칸 출처 한 줄");
// 오늘 밤 시간표(12/15 그래프 대신): 같은 붐빔·이어진 시각은 한 줄, 줄마다 시각·쉬운 말·할 일, 빈 시각은 진한 한 줄
const tt = await pw.$$eval(".fct li", (xs) => xs.map((x) => ({ on: x.classList.contains("on"), t: x.querySelector(".tt").innerText, w: x.querySelector(".tw").innerText, s: x.querySelector(".tp")?.innerText || "", d: x.querySelector(".td").innerText.replace(/\s+/g, " ") })));
ok(tt.length >= 2 && tt.length <= 6 && tt.filter((r) => r.on).length === 1 && tt.find((r) => r.on).t === "21시~23시" && /^우리 가게는 보통 한가한 때 · 할인으로 손님 모으기$/.test(tt.find((r) => r.on).d), `시간표 줄·우리 가게 빈 시각 한 줄 ${JSON.stringify(tt)}`);
ok(tt.every((r) => /^[^~]+시~[^~]+시$/.test(r.t) && /^(여유 있어요|보통이에요|약간 붐벼요|붐벼요)$/.test(r.w) && r.d.length > 0) && /^평소 금요일과 비슷\(\+7/.test(tt[0].s), "줄마다 시각·쉬운 말·할 일, % 숫자는 작게 「평소 금요일보다」");
ok(await pw.locator(".band").count() === 0 && await pw.locator(".lgd").count() === 0, "막대 그래프·범례 없음");
// 띠 색이 모두 「평소」라 왜 비는지 안 보임(사장님 대역 12/10): 빈 시각 까닭은 18시 카드 첫 줄로, 범위 대신 숫자 하나(#63 점검 8)
const vacT = (await pw.evaluate(() => [...document.querySelectorAll(".prop.offer .ir")].map((d) => d.innerText).find((x) => x.startsWith("동네는")) || "")).replace(/\s+/g, " ").trim();
ok(/^동네는 평소 금요일보다 최대 \d+% 붐비는데, 우리 가게는 보통 비어요 낮 12시 AI 예보, 아래 시간표에서 시각별로 봐요$/.test(vacT), `빈 시각 까닭 한 줄(#69 아이콘 줄): ${vacT}`);
await pw.setViewportSize({ width: 360, height: 780 });
await pw.waitForTimeout(200);
ok(await pw.evaluate(() => [...document.querySelectorAll(".fct li")].every((li) => li.scrollWidth <= li.clientWidth + 1 && [...li.children].every((c) => c.getBoundingClientRect().right <= li.getBoundingClientRect().right + 1))), "360px에서도 시간표 줄이 안 넘침");
await shot(pw, "52b_사장님_360_띠");
await pw.setViewportSize({ width: PHONE.viewport.width, height: PHONE.viewport.height });
ok(await pw.waitForSelector(".spin", { timeout: 1500 }).then(() => true).catch(() => false), "문구 기다리는 동안 「AI가 문구를 쓰는 중」");
await shot(pw, "52_사장님_18시_문구기다림");
ok(await pw.waitForSelector(".pt .aim", { timeout: 6000 }).then(() => true).catch(() => false), "문구 옴 → AI 표시");
const ph = (await pw.innerText(".prop.offer")).replace(/\s+/g, " ");
// #63 점검 8·9: 카드는 까닭 · 질문(단추와 같은 말 「올리기」) · 돈 · 단추 네 줄, 규칙은 「고치기」 안으로, 「가게가 받는 돈」 뺌
ok(/4명 72,000원이면 8,000원 할인 쓰인 쿠폰 1장에 중개 수수료 1,000원\(가게 부담\)/.test(ph) && /21시~23시, 결제 금액의 20% 할인할까요\? 1인 최대 2,000원/.test(ph) && /쿠폰 10장 23시에 저절로 끝나요/.test(ph) && !/가게가 받는 돈/.test(ph), `18시 제안 ${ph}`);
ok((await pw.innerText(".vc")).includes(PITCH.ko) && /결제 금액의 20% 할인/.test(await pw.innerText(".vc")) && /1인 최대 2,000원/.test(await pw.innerText(".vc")), "미리 보기: 손님 카드 할인 줄 + AI 문구");
ok(await pw.locator(".prop.offer").count() === 1 && await pw.locator(".prop").count() === 1, "색 칸은 18시 제안 하나");
const tapH = await pw.evaluate(() => [...document.querySelectorAll(".prop.offer button, .pv button")].map((b) => Math.round(b.getBoundingClientRect().height)));
ok(tapH.every((h) => h >= 56 || h >= 44), `누르는 곳 높이 ${tapH.join(",")}`);
ok(await pw.evaluate(() => [...document.querySelectorAll(".prop.offer [data-act]")].every((b) => b.getBoundingClientRect().height >= 56)), "제안 칸 단추 56px 이상");
await look(pw, "사장님 18시 준비");
await shot(pw, "53_사장님_18시_제안");
// 손님 말 칩 다섯이 늘 보임(#63 점검 9): 영어 → 태국어 → 한국어
ok(await pw.locator('.lc[data-act="pl"]').count() === 5 && await pw.locator('.lc[data-l="ko"][aria-pressed="true"]').count() === 1, "미리 보기 말 칩 다섯, 한국어 눌림");
await tap(pw, '[data-act="pl"][data-l="en"]');
const vcEn = (await pw.innerText(".vc")).replace(/\s+/g, " ");
ok(await pw.locator(".vr").count() === 1 && /20% off the bill/.test(vcEn) && /up to ₩2,000 per person/.test(vcEn) && vcEn.includes(PITCH.en) && vcEn.includes("을지정육"), `영어 칩: ${vcEn}`);
await look(pw, "사장님 영어 미리 보기");
await pw.evaluate(() => document.querySelector(".pv").scrollIntoView({ block: "start" }));
await shot(pw, "54_사장님_번역보기");
await tap(pw, '[data-act="pl"][data-l="th"]');
const vcTh = (await pw.innerText(".vc")).replace(/\s+/g, " ");
ok(/ลด 20% ของยอดชำระ/.test(vcTh) && /สูงสุดคนละ 2,000 วอน/.test(vcTh) && vcTh.includes(PITCH.th), `태국어 칩: ${vcTh}`);
await tap(pw, '[data-act="pl"][data-l="ko"]');
// 고치기: 1인 금액·결제 % 칩
await tap(pw, '[data-act="edit"]');
ok(await pw.locator('[data-act="pick"]').count() === 6 && await pw.locator('[data-act="pick"][data-k="per"][data-x="2000"][aria-pressed="true"]').count() === 1 && await pw.locator('[data-act="pick"][data-k="rate"][data-x="20"][aria-pressed="true"]').count() === 1, "고치기: 칩 6개, 2,000원·20% 눌림");
await tap(pw, '[data-act="pick"][data-k="per"][data-x="3000"]');
await tap(pw, '[data-act="pick"][data-k="rate"][data-x="30"]');
const ph2 = (await pw.innerText(".prop.offer")).replace(/\s+/g, " ");
ok(/결제 금액의 30% 할인할까요\? 1인 최대 3,000원/.test(ph2) && /결제 금액의 30%를 할인하되 1인 3,000원까지 · 쿠폰 10장/.test(ph2) && /1인 최대 3,000원/.test(await pw.innerText(".vc")), `고친 값이 제안·미리 보기에 ${ph2}`);
await look(pw, "사장님 고치기");
await pw.evaluate(() => document.querySelector(".prop.offer").scrollIntoView({ block: "start" }));
await shot(pw, "55_사장님_고치기");
// 이대로 올리기 → 3초 되돌리기 → 안 보냄 → 다시 올리기
const myNa = () => pw.evaluate(async ([r, k]) => (await (await fetch(`/api/live?r=${r}&s=na&k=${k}`)).json()).myShop, [ROOM, keys.na]);
await tap(pw, '[data-act="up"]');
ok(/등록하는 중 · [1-3]초/.test(await pw.innerText(".prop.offer")) && await pw.locator('[data-act="unhold"]').count() === 1, "할인 등록 → 「등록하는 중 · 3초」·되돌리기");
await shot(pw, "56_사장님_되돌리기");
await tap(pw, '[data-act="unhold"]');
await pw.waitForTimeout(3500);
ok((await myNa()).prep.plan === null && await pw.locator('[data-act="pick"][data-k="per"][data-x="3000"][aria-pressed="true"]').count() === 1, "되돌리기 → 안 보냄, 고치던 값 그대로");
await tap(pw, '[data-act="up"]');
ok(await pw.waitForSelector(".plandone", { timeout: 6000 }).then(() => true).catch(() => false), "3초 뒤 올림");
const done = (await pw.innerText(".plandone")).replace(/\s+/g, " ");
ok(/오늘 할인 등록함/.test(done) && /21시~23시 · 결제 금액의 30% 할인 \(1인 최대 3,000원\) · 쿠폰 10장/.test(done), `올린 뒤 한 줄 ${done}`);
const mn = await myNa();
ok(mn.prep.plan === "y" && mn.prep.now.per === 3000 && mn.prep.now.rate === 30 && mn.offer === 3000 && mn.rate === 30, "서버: 올림 1인 3,000원·결제 30%");
ok(mn.prep.pitch === null && await pw.locator(".pt").count() === 0, "서버가 만든 문구가 없으면(브라우저 가짜 답) 손님에게 문구 없이 올림, 미리 보기도 문구 없음");
ok(offerN === 1, `문구는 준비 한 번에 한 번만 부탁(${offerN}번)`);
ok(await pc.waitForFunction(() => [...document.querySelectorAll(".shop")].some((x) => x.querySelector("b")?.textContent === "을지정육" && /할인 올림/.test(x.querySelector(".st")?.textContent || "")), null, { timeout: 8000 }).then(() => true).catch(() => false), "진행판: 을지정육 할인 올림");
await look(pw, "사장님 올린 뒤");
await pw.evaluate(() => window.scrollTo(0, 0));
await shot(pw, "57_사장님_올림");
// 만선호프(치킨·호프): AI 꺼진 로컬 서버 그대로(문구 없음) → 오늘은 안 함 → 바꾸기
const pt2 = await page(PHONE, "사장님 준비 만선호프");
await pt2.goto(`${BASE}/shop?r=${ROOM}&s=cha&k=${keys.cha}`);
await pt2.waitForSelector(".prop.offer");
ok(/1인 최대 1,000원/.test(await pt2.innerText(".prop.offer")), "만선호프(1인 9,500원): 1인 1,000원 제안");
ok(await pt2.waitForFunction(() => !document.querySelector(".spin"), null, { timeout: 6000 }).then(() => true).catch(() => false) && await pt2.locator(".pt").count() === 0, "AI 꺼짐: 문구 줄 없이 할인 줄만");
await tap(pt2, '[data-act="skip"]');
ok(/오늘은 안 함 · [1-3]초/.test(await pt2.innerText(".prop.offer")), "오늘은 안 함 → 3초 되돌리기");
ok(await pt2.waitForSelector(".plandone", { timeout: 6000 }).then(() => true).catch(() => false) && /오늘은 할인 안 함/.test(await pt2.innerText(".plandone")), "3초 뒤 오늘은 할인 안 함");
ok(await pc.waitForFunction(() => [...document.querySelectorAll(".shop")].some((x) => x.querySelector("b")?.textContent === "만선호프" && /오늘 안 함/.test(x.querySelector(".st")?.textContent || "")), null, { timeout: 8000 }).then(() => true).catch(() => false), "진행판: 만선호프 오늘 안 함");
await tap(pt2, '[data-act="redo"]');
ok(await pt2.locator(".prop.offer").count() === 1 && await pt2.locator('[data-act="up"]').count() === 1, "바꾸기 → 제안 다시");
await look(pt2, "사장님 오늘은 안 함");
await pt2.context().close();
// 올리기 누른 뒤 3초 안에 화면을 떠나면(다른 앱·닫기) 누른 대로 바로 보냄
{
  let fid = null;
  for (const id of Object.keys(keys)) {
    if (["na", "cha", "ka", "da", "ba"].includes(id)) continue; // ba는 아래 「안 고른 가게」 시험에 남겨 둠
    const m = await pc.evaluate(async ([r, id, k]) => (await (await fetch(`/api/live?r=${r}&s=${id}&k=${k}`)).json()).myShop, [ROOM, id, keys[id]]);
    if (m.prep && m.prep.offer && !m.prep.plan) { fid = id; break; }
  }
  ok(!!fid, "떠나기 시험할 가게 있음");
  if (fid) {
    const pf = await page(PHONE, "사장님 준비 떠나기");
    await pf.goto(`${BASE}/shop?r=${ROOM}&s=${fid}&k=${keys[fid]}`);
    await pf.waitForSelector('.prop.offer [data-act="up"]');
    await tap(pf, '[data-act="up"]');
    await pf.goto("about:blank");
    await pc.waitForTimeout(800);
    const mf = await pc.evaluate(async ([r, id, k]) => (await (await fetch(`/api/live?r=${r}&s=${id}&k=${k}`)).json()).myShop, [ROOM, fid, keys[fid]]);
    ok(mf.prep.plan === "y", `3초 안에 떠나도 올림(${fid} ${mf.prep.plan})`);
    await pf.context().close();
  }
}
// 칼국수(늘 만석, 평소 할인 없음): 제안 없음
const pk2 = await page(PHONE, "사장님 준비 칼국수");
await pk2.goto(`${BASE}/shop?r=${ROOM}&s=ka&k=${keys.ka}`);
await pk2.waitForSelector(".fc");
ok(/오늘 할인 제안 없음/.test(await pk2.innerText("main, body")) && await pk2.locator(".fct li").count() > 0 && await pk2.locator(".fct li.on").count() === 0 && await pk2.locator(".fct .vac").count() === 0, "칼국수: 오늘 할인 제안 없음·빈 시각 없음");
await pk2.context().close();
// 22시: 준비 끝 → 사장님 폰은 계산대 QR, 손님 화면은 고른 값(안 고른 가게는 기본값, 안 함은 할인 없음)
await tap(pc, '[data-act="clock"][data-h="22"]');
ok(await waitText(pc, /시연 시각 22시/), "진행판 22시");
ok(await pw.waitForSelector(".qr", { timeout: 8000 }).then(() => true).catch(() => false) && /결제 금액의 30% \(1인 최대 3,000원\), 21시~23시/.test((await pw.innerText(".offnow")).replace(/\s+/g, " ")), "22시: 사장님 폰 계산대 QR·고른 할인");
ok(!/할인 올림|아직 안 고름/.test(await shopSt("을지정육")), "진행판 가게 줄: 준비 표시 사라짐");
await pw.context().close();
// 손님: 서버에 AI 문구가 있을 때 모양은 판 답에 문구만 끼움(로컬 서버는 AI 꺼짐)
const vp = await page(PHONE, "손님 22시 고른 할인");
await vp.route("**/api/live?*", async (rt) => {
  const res = await rt.fetch(), j = await res.json();
  for (const x of j.shops || []) if (x.id === "na") x.pitch = PITCH;
  await rt.fulfill({ response: res, json: j });
});
await vp.goto(`${BASE}/?r=${ROOM}`);
await vp.waitForSelector('[data-act="list"]');
const sheetOf = async (id) => {
  await tap(vp, '[data-act="list"]');
  await vp.waitForSelector(`.sheet [data-act="shop"][data-id="${id}"]`);
  await tap(vp, `.sheet [data-act="shop"][data-id="${id}"]`);
  await vp.waitForSelector(".sheet .sd");
  const r = (await vp.innerText(".sheet .sd")).replace(/\s+/g, " ");
  return r;
};
const sNa = await sheetOf("na");
ok(/1인 최대 3,000원/.test(sNa) && /결제 금액의 30%/.test(sNa) && /\d+명이면 최대 [\d,]+원 할인/.test(sNa) && sNa.includes(PITCH.ko) && await vp.locator(".sheet .sd .aim").count() === 1, `손님 을지정육: 1인 3,000원·결제의 30%까지·AI 문구 ${sNa}`);
await look(vp, "손님 고른 할인");
await vp.waitForTimeout(400); // 서랍이 올라오는 움직임(0.22초)이 끝난 뒤 찍음
await shot(vp, "58_손님_고른할인");
await vp.locator(".sheet-bg").click({ position: { x: 20, y: 20 } }); await vp.waitForSelector(".sheet", { state: "detached" });
const sCha = await sheetOf("cha");
ok(!/결제의/.test(sCha), `손님 만선호프(오늘 안 함): 할인 없음 ${sCha}`);
await vp.locator(".sheet-bg").click({ position: { x: 20, y: 20 } }); await vp.waitForSelector(".sheet", { state: "detached" });
// 안 고른 가게: 22시에 문 연 우기식당(명품 을지순대국은 22:00에 닫아 가게 판에 「영업 종료」, 할인 표시 없음 #118)
const sBa = await sheetOf("ba");
ok(/1인 최대 2,000원/.test(sBa) && /결제 금액의 20%/.test(sBa), `손님 우기식당(안 고름): 기본값 2,000원·20% ${sBa}`);
await vp.locator(".sheet-bg").click({ position: { x: 20, y: 20 } }); await vp.waitForSelector(".sheet", { state: "detached" });
const fullId = await vp.evaluate(async (r) => (await (await fetch(`/api/live?r=${r}`)).json()).shops.find((x) => x.status === "만석")?.id, ROOM);
ok(!!fullId, "만석 가게 있음");
if (fullId) {
  await sheetOf(fullId);
  ok(await vp.locator('.sheet [data-act="pick"]').count() === 0 && /지금 만석이라 코스에 넣을 수 없어요/.test(await vp.innerText(".sheet")), "만석 가게는 코스에 넣기 단추 없음");
  ok(!/남은 쿠폰|쿠폰 \d+\/\d+/.test(await vp.innerText(".sheet .sd")), "만석이면 남은 쿠폰 장수 안 보임");
  await vp.locator(".sheet-bg").click({ position: { x: 20, y: 20 } }); await vp.waitForSelector(".sheet", { state: "detached" });
}
// 코스 카드: 을지정육이 코스에 있으면 할인 줄 아래 AI 문구 한 줄
const cardPitch = await vp.evaluate(() => [...document.querySelectorAll(".stop")].filter((b) => b.dataset.id === "na").map((b) => b.querySelector(".pitch")?.innerText || ""));
ok(cardPitch.every((x) => x.includes("AI")), `코스 카드 을지정육 AI 문구 ${JSON.stringify(cardPitch)}`);
await vp.context().close();

console.log("브라우저 오류", errors.length ? errors : "없음");
ok(errors.length === 0, "브라우저 오류 0");
console.log(`통과 ${pass} · 실패 ${fail}`);
await browser.close();
process.exit(fail ? 1 : 0);
