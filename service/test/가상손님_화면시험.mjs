// 가상 손님 브라우저 시험: 진행판 「가상 손님 3팀 보내기」를 누르면 진행판에 세 팀이 간 곳과 「빈자리 모자람」(1·2차)이 뜨고,
//   손님 폰 코스에서 자리 찬 가게가 빠지며 「오는 손님으로 자리 찬 곳은 뺐어요」 한 줄(영어도), 사장님 폰 「오는 중 · 가상 N팀 · 빈자리 다 참」,
//   서울시 판 숫자·보고서에 「가상 N팀 포함」, 18시 준비 때는 단추가 잠기는지, 폰·진행판 폭에서 가로로 넘치지 않는지
// 쓰는 법: 내 컴퓨터 서버를 띄운 뒤(wrangler dev) node test/가상손님_화면시험.mjs [그림 폴더]
// 배포한 곳은 부르지 않음(주소는 127.0.0.1만)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:8787", OUT = process.argv[2] || ""; // BASE=주소로 다른 내 서버(예: worktree 8788)
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const errors = [];
const page = async (opt, name) => {
  const p = await (await browser.newContext(opt)).newPage();
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${name}: ${m.text()}`); });
  return p;
};
const shot = async (p, name) => { if (OUT) { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForFunction(() => !document.querySelector(".toast"), null, { timeout: 4000 }).catch(() => {}); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }); } };
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const text = (p, sel) => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, " ").trim()).catch(() => "");
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };

// 진행판에서 방 열기(처음 22시)
const pc = await page({ viewport: { width: 1280, height: 900 }, locale: "ko-KR" }, "진행판");
await pc.goto(BASE + "/demo");
await pc.click('[data-act="open"]');
await pc.waitForURL(/\/demo\?r=\d{4}$/);
// 사장님 QR은 「사장님 폰 연결(발표 전)」 접힌 칸 안(#63 점검 1), 발표 전 준비처럼 펼쳐 둠
await pc.waitForSelector(".shop .qrb svg", { state: "attached" });
await pc.evaluate(() => { document.querySelector("details.own").open = true; });
const ROOM = new URL(pc.url()).searchParams.get("r");
const keys = await pc.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.demo." + r)).keys, ROOM);
// 가상 손님 단추는 장면 2의 「누를 것 ①」(#63 점검 14: 장면마다 그 장면에서 누를 단추만)
ok("장면 1엔 가상 손님 단추 없음", (await pc.$$('[data-act="crowd"]')).length === 0);
await pc.click('[data-act="scene"][data-n="2"]');
const sc2 = await pc.waitForFunction(() => document.querySelector(".say dd")?.innerText.startsWith("내 폰으로 코스 받고"), null, { timeout: 8000 }).then(() => true).catch(() => false);
ok("장면 2 볼 것이 한 줄(내 폰으로 코스 받고 계산대 QR)", sc2, await text(pc, ".say dd"));
await pc.waitForSelector('[data-act="crowd"]');
ok("단추 하나, 22시엔 눌림", (await pc.$$('[data-act="crowd"]')).length === 1 && !(await pc.$eval('[data-act="crowd"]', (b) => b.disabled)));
ok("단추 옆 설명", (await text(pc, ".crowd .ch p")).includes("앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로"), await text(pc, ".crowd .ch p"));
ok("가상 손님은 장면 2 누를 것 ①", (await text(pc, ".acts > li:first-child")).startsWith("① 가상 손님 3팀 보내기"), await text(pc, ".acts > li:first-child"));

// 손님 폰: 보내기 전 코스
const v = await page(PHONE, "손님");
await v.goto(`${BASE}/?r=${ROOM}`);
await v.waitForSelector('[data-act="take"]');
const first = () => v.$eval(".course .stop .nm", (e) => e.innerText);
ok("보내기 전 손님 첫 가게 솥밥 골목집", (await first()) === "솥밥 골목집", await first());
ok("보내기 전 자리 찬 줄 없음", (await v.$$(".mainout.full")).length === 0);

// 가상 손님 3팀 보내기
await pc.click('[data-act="crowd"]');
await pc.waitForSelector(".crowd ol li", { timeout: 8000 });
const li = await pc.$$eval(".crowd ol li", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
ok("진행판: 세 팀", li.length === 3, li);
ok("1팀 4명 → 솥밥 골목집", /^4명 솥밥 골목집 → /.test(li[0] || ""), li[0]);
ok("2팀 3명 → 인쇄골목 국밥 → 골목 카페, 솥밥·2차 떡볶이 빈자리 모자람(#41 2차도 나눔)", /^3명 인쇄골목 국밥 → 골목 카페 ?솥밥 골목집 빈자리 모자람 ?2차 골목 떡볶이 빈자리 모자람$/.test(li[1] || ""), li[1]);
ok("3팀 2명 → 솥밥 골목집 → 골목 떡볶이", /^2명 솥밥 골목집 → 골목 떡볶이$/.test(li[2] || ""), li[2]);
await pc.waitForFunction(() => /가상 3팀 포함/.test(document.querySelector(".nums")?.innerText || ""), null, { timeout: 8000 }).catch(() => {});
ok("진행판 숫자: 티켓 3팀 · 가상 3팀 포함", /티켓\s*3팀 · 가상 3팀 포함/.test(await text(pc, ".nums")), await text(pc, ".nums"));
const cmOf = (name) => pc.$$eval(".shop", (xs, n) => (xs.find((x) => x.querySelector("b")?.innerText === n)?.querySelector(".cm")?.innerText || ""), name);
ok("진행판 가게 줄: 솥밥 오는 중 6명 · 빈자리 6석 참", (await cmOf("솥밥 골목집")) === "오는 중 6명 · 빈자리 6석 참", await cmOf("솥밥 골목집"));
ok("진행판 가게 줄: 인쇄골목 8석 중 5석 남음", (await cmOf("인쇄골목 국밥")) === "오는 중 3명 · 빈자리 8석 중 5석 남음", await cmOf("인쇄골목 국밥"));
ok("진행판 가게 줄: 둘째 가게(떡볶이)는 오는 중 아님, 2차로 올 예정 6명", (await cmOf("골목 떡볶이")) === "2차로 올 예정 6명", await cmOf("골목 떡볶이"));
// #43 오는 손님으로 빈자리가 다 찬 가게는 상태보다 앞에 「오는 손님으로 빈자리 참」, 사장님이 누른 상태는 뒤에
const stOf = (name) => pc.$$eval(".shop", (xs, n) => (xs.find((x) => x.querySelector("b")?.innerText === n)?.querySelector(".st")?.innerText || ""), name);
ok("진행판 상태 줄: 솥밥 「오는 손님으로 빈자리 참 · 사장님이 누른 것 여유」 먼저", (await stOf("솥밥 골목집")).startsWith("오는 손님으로 빈자리 참 · 사장님이 누른 것 여유 · "), await stOf("솥밥 골목집"));
ok("진행판 상태 줄: 인쇄골목은 그대로 상태만", !(await stOf("인쇄골목 국밥")).includes("오는 손님으로"), await stOf("인쇄골목 국밥"));
ok("진행판 가게 줄: 카페 2차로 올 예정 3명", (await cmOf("골목 카페")) === "2차로 올 예정 3명", await cmOf("골목 카페"));
ok("진행판 가로 넘침 없음(1280)", (await wide(pc)) <= 0);
await shot(pc, "1_진행판_가상손님");
await pc.setViewportSize({ width: 820, height: 900 });
ok("진행판 가로 넘침 없음(820)", (await wide(pc)) <= 0);
await pc.setViewportSize({ width: 1280, height: 900 });

// 손님 폰: 솥밥 빠지고 한 줄
await v.waitForSelector(".mainout.full", { timeout: 8000 }).catch(() => {});
ok("손님: 자리 찬 줄", (await text(v, ".mainout.full")) === "오는 손님으로 자리 찬 곳은 뺐어요: 솥밥 골목집", await text(v, ".mainout.full"));
ok("손님: 첫 가게가 솥밥 아님", (await first()) !== "솥밥 골목집", await first());
ok("손님 한 줄 가게 이름 굵게", (await v.$eval(".mainout.full b", (e) => e.innerText).catch(() => "")) === "솥밥 골목집");
ok("손님 폰 가로 넘침 없음(390)", (await wide(v)) <= 0);
await v.evaluate(() => document.querySelector(".mainout.full")?.scrollIntoView({ block: "center" }));
if (OUT) await v.screenshot({ path: `${OUT}/2_손님_자리찬곳.png` });
await v.click('[data-act="menu"][data-m="한식"]');
await v.waitForFunction(() => document.querySelector(".course .stop .nm")?.innerText === "인쇄골목 국밥", null, { timeout: 5000 }).catch(() => {});
ok("손님 한식: 인쇄골목 국밥", (await first()) === "인쇄골목 국밥", await first());
ok("손님 한식: 자리 찬 줄 그대로", (await text(v, ".mainout.full")).endsWith("솥밥 골목집"), await text(v, ".mainout.full"));
ok("손님 한식: 큰길 줄에 메뉴 이름(서울시 판 모두 4곳과 헷갈리지 않게)", /^역 앞 큰길 한식 \d곳은 빈자리를 몰라 뺐어요/.test(await text(v, ".mainout:not(.full)")), await text(v, ".mainout:not(.full)"));
const v360 = await page({ ...PHONE, viewport: { width: 360, height: 780 } }, "손님 360");
await v360.goto(`${BASE}/?r=${ROOM}`);
await v360.waitForSelector(".mainout.full", { timeout: 8000 }).catch(() => {});
ok("360 폰 가로 넘침 없음", (await wide(v360)) <= 0);
// #43 손님 가게 목록: 솥밥은 사장님이 누른 「여유」 대신 「오는 손님으로 빈자리 참」
await v360.click('[data-act="list"]');
await v360.waitForSelector('[data-act="shop"]', { timeout: 8000 }).catch(() => {});
const lsOf = (name) => v360.$$eval('[data-act="shop"]', (xs, n) => (xs.find((x) => x.innerText.includes(n))?.querySelector(".cw .t")?.innerText || ""), name);
ok("손님 가게 목록: 솥밥 「오는 손님으로 빈자리 참」", (await lsOf("솥밥 골목집")) === "오는 손님으로 빈자리 참", await lsOf("솥밥 골목집"));
ok("손님 가게 목록: 인쇄골목은 상태 그대로", ["여유", "보통"].includes(await lsOf("인쇄골목 국밥")), await lsOf("인쇄골목 국밥"));
const lsNames = await v360.$$eval('.sheet [data-act="shop"] .nm', (xs) => xs.map((x) => x.innerText));
ok("손님 가게 목록: 자리 찬 솥밥은 만석처럼 뒤로(빈자리 있는 가게 다음)", lsNames.indexOf("솥밥 골목집") > lsNames.indexOf("인쇄골목 국밥") && lsNames.indexOf("솥밥 골목집") > 0, lsNames);
ok("360 가게 목록 가로 넘침 없음", (await wide(v360)) <= 0);
const en = await page({ ...PHONE, locale: "en-US" }, "손님 영어");
await en.goto(`${BASE}/?r=${ROOM}`);
await en.waitForSelector(".mainout.full", { timeout: 8000 }).catch(() => {});
const enl = await text(en, ".mainout.full");
ok("영어: 자리 찬 줄", /^Skipped places already filled by incoming guests: \S/.test(enl) && !/[가-힣]/.test(enl), enl);

// 사장님 폰
const own = async (id) => { const p = await page(PHONE, "사장님 " + id); await p.goto(`${BASE}/shop?r=${ROOM}&s=${id}&k=${keys[id]}`); await p.waitForSelector(".coming"); return p; };
const na = await own("na");
await na.waitForSelector(".seatl", { timeout: 8000 }).catch(() => {});
ok("솥밥 사장님: 오는 중 2팀 · 6명 가상 2팀", /^오는 중 2팀 · 6명\s*가상 2팀/.test(await text(na, ".coming b")), await text(na, ".coming b"));
ok("솥밥 사장님: 빈자리 다 참(#43 상태 단추보다 먼저, #49 「손님 화면」 이름·누를 것 없음)", (await text(na, ".seatl.full")) === "손님 화면 오는 손님으로 빈자리 참 6석에 6명 오는 중 · 새 손님은 다른 골목 가게로 누를 것 없음", await text(na, ".seatl"));
// #49 4회차 심사 「빈자리 참인데 여유가 눌려 있음」: 단추 묶음은 「가게 안 지금 · 사장님이 누름」 이름으로 손님 화면 줄과 나눔
ok("솥밥 사장님: 단추 이름 「가게 안 지금 · 사장님이 누름」이 빈자리 줄과 단추 사이", (await text(na, ".segl")) === "가게 안 지금 · 사장님이 누름" && await na.evaluate(() => !!(document.querySelector(".seatl").compareDocumentPosition(document.querySelector(".segl")) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(document.querySelector(".segl").compareDocumentPosition(document.querySelector(".seg")) & Node.DOCUMENT_POSITION_FOLLOWING)), await text(na, ".segl"));
ok("솥밥 사장님: 빈자리 줄이 상태 단추 위", await na.evaluate(() => !!(document.querySelector(".seatl")?.compareDocumentPosition(document.querySelector(".seg")) & Node.DOCUMENT_POSITION_FOLLOWING)));
ok("솥밥 사장님: 상태 단추 「여유」는 그대로 눌림", (await text(na, '.seg [aria-pressed="true"]')) === "여유", await text(na, '.seg [aria-pressed="true"]'));
ok("사장님 폰 가로 넘침 없음", (await wide(na)) <= 0);
await na.evaluate(() => document.querySelector(".coming")?.scrollIntoView({ block: "center" }));
if (OUT) await na.screenshot({ path: `${OUT}/3_사장님_자리참.png` });
const da = await own("da");
await da.waitForSelector(".seatl", { timeout: 8000 }).catch(() => {});
ok("인쇄골목 사장님: 손님 화면 여유 · 빈자리 5석 남음(8석 중 오는 3명 몫 뺌)", (await text(da, ".seatl")) === `손님 화면 ${await text(da, '.seg [aria-pressed="true"]')} · 빈자리 5석 남음 8석 중 오는 손님 3명 몫을 뺌` && !(await da.$(".seatl.full")), await text(da, ".seatl"));
if (OUT) { await da.evaluate(() => document.querySelector(".seatl")?.scrollIntoView({ block: "center" })); await da.screenshot({ path: `${OUT}/3b_사장님_자리남음.png` }); }
const ra = await own("ra");
ok("아무도 안 오는 가게는 빈자리 줄·단추 이름 없음", (await ra.$$(".seatl")).length === 0 && (await ra.$$(".segl")).length === 0 && (await text(ra, ".coming b")) === "오는 중 없음", await text(ra, ".coming b"));

// 서울시 판 숫자·보고서
const city = await page({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" }, "서울시 판");
await city.goto(`${BASE}/city?r=${ROOM}#today`);
await city.waitForSelector(".nums");
ok("서울시 판: 코스 받은 3팀(9명) · 가상 3팀 포함", /코스 받은 3팀\(9명\) 중 0팀 계산 · 가상 3팀 포함/.test(await text(city, ".nums")), await text(city, ".nums"));
// 구청 주무관 대역(12/10): 다시 보는 밤인지 분명히, 열쇠 없는 화면에도 구청 할 일, 동마다(중구·종로구) 따로
ok("서울시 판: 탭 「다시 보는 밤」", (await text(city, '[data-act="tab"][data-t="today"]')) === "다시 보는 밤", await text(city, '[data-act="tab"][data-t="today"]'));
ok("서울시 판: 띠 머리에 날짜와 시연 시각", (await text(city, ".band .k")) === "9월 11일(금) 밤 22시로 다시 봄 · 시범 운영 동네", await text(city, ".band .k"));
// 띠 셋째 칸 「무엇을」(#63 점검 6): 다른 PC는 「지금 사람이 할 일 없음」과 규칙대로 자동인 일, 시연 말은 한 마디로
ok("열쇠 없는 서울시 판: 지금 사람이 할 일 없음 · 규칙대로 자동, 단추는 없음", (await text(city, ".band .sent")) === "지금 사람이 할 일 없음 골목 가게 1곳 23시 할인 제안은 규칙대로 자동 시연: 발표 PC에서 보냄" && (await city.$$('[data-act="propose"]')).length === 0, await text(city, ".band .sent"));
ok("동마다 22시 실제(중구·종로구 따로)", (await text(city, ".dong")) === "동마다 22시 실제 종로1·2·3·4가동(종로구) +20% 을지로동(중구) +14% 광희동(중구) +14%", await text(city, ".dong"));
// 자리만큼 나눠 보냄(외부 전문가 12/10 「공고 예시와 같은 앱으로 읽힘」): 가게마다 빈자리 칸에 오는 손님이 차고, 다 차면 다음 가게로
const seatRows = await city.$$eval(".seats li", (xs) => xs.map((x) => ({ c: x.className, t: x.innerText.replace(/\s+/g, " ").trim(), on: x.querySelectorAll(".sq i.on").length, all: x.querySelectorAll(".sq i").length })));
ok("빈자리 칸: 골목 가게 8곳", seatRows.length === 8, seatRows.length);
ok("빈자리 칸: 솥밥 6석이 4+2명으로 다 참 · 다음 팀은 다른 가게로", seatRows[0]?.c === "f" && seatRows[0].t === "솥밥 골목집 6석 다 참 · 다음 팀은 다른 가게로" && seatRows[0].on === 6 && seatRows[0].all === 6, seatRows[0]);
ok("빈자리 칸: 인쇄골목 8석 중 3석 · 1팀 오는 중", seatRows[1]?.t === "인쇄골목 국밥 8석 중 3석 · 1팀 오는 중" && seatRows[1].on === 3 && seatRows[1].all === 8, seatRows[1]);
ok("빈자리 칸: 만석 칼국수는 칸 없이 안 보냄", seatRows.some((r) => r.c === "x" && r.t === "골목 칼국수 만석 · 안 보냄" && r.all === 0), seatRows.find((r) => r.t.startsWith("골목 칼국수")));
ok("빈자리 칸: 큰길 4곳은 코스에 안 넣음", /^역 앞 큰길 4곳은 빈자리를 몰라 코스에 안 넣음 · 23시 \S+ 예상$/.test(await text(city, ".seats > .unit")), await text(city, ".seats > .unit"));
// #45·#63 점검 2: 넓은 화면(1440×900)은 띠 → 오늘 밤 지금까지 숫자 넷·방금 일어난 일 → 지도(왼쪽) | 빈자리 칸(오른쪽), 지도·빈자리 칸 위쪽이 첫 화면 안
const lay = await city.evaluate(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(), b = r(".band"), nw = r(".now"), se = r(".grid > .seats"), mp = r(".grid > .mapc .map svg"); return { b: b && Math.round(b.bottom), nt: nw && Math.round(nw.top), nb: nw && Math.round(nw.bottom), st: se && Math.round(se.top), sl: se && Math.round(se.left), mt: mp && Math.round(mp.top), ml: mp && Math.round(mp.left), h: innerHeight }; });
ok("띠 바로 아래 숫자 칸, 그 아래 지도(왼쪽)·빈자리 칸(오른쪽), 모두 첫 화면 안에서 시작", lay.nt >= lay.b && lay.nt - lay.b < 40 && lay.nb <= lay.h && lay.st > lay.nb && lay.st - lay.nb < 60 && lay.sl > lay.ml && lay.st < lay.h - 200 && lay.mt < lay.h - 200, lay);
const whyAll = await city.$$eval(".why", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ")).join(" | "));
ok("서울시 판: 여유 수에서 오는 손님으로 찬 곳 빼고 따로 셈(#43)", /골목 가게 여유 \d+곳 · 다 참 1곳/.test(whyAll), whyAll);
await city.click('[data-act="tab"][data-t="report"]');
await city.waitForSelector(".rep .sum", { timeout: 8000 }).catch(() => {});
ok("보고서: 진행판 가상 손님 3팀 포함", (await text(city, ".rep .sum")).startsWith("티켓 3팀 9명(진행판 가상 손님 3팀 포함)"), await text(city, ".rep .sum"));
// 성과 지표(기획안 8장 실증 목표와 나란히): 구청이 받는 밤 지표 보고서
const kp = await city.$$eval(".kpi tbody tr", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
ok("성과 지표 다섯 줄", kp.length === 5, kp);
ok("참여 가게 · 쿠폰 사용: 0건, 티켓 3팀 중 0팀(가상 포함) · 기획안 목표 쿠폰 1,000건", /^참여 가게 · 쿠폰 사용 골목 가게 계산에 쓴 쿠폰 0건 티켓 3팀 중 0팀 계산 · 0% · 가상 3팀 포함 가게 100곳 · 쿠폰 사용 1,000건$/.test(kp[0] || ""), kp[0]);
ok("참여 가게 야간 매출: 결제 금액(할인 전) 굵게 · 할인·수수료 둘째 줄 · 기획안 목표", /^참여 가게 야간 매출 쿠폰 손님 결제 금액\(할인 전\) 0원 할인 0원 · 수수료 0원 대조 상권 같은 업종보다 15% 더$/.test(kp[1] || ""), kp[1]);
ok("체류 시간 연장 · 외국인 이용: 기획안 목표 그대로", /귀가 안내 3,000건$/.test(kp[2] || "") && /QR 쿠폰 300건 · AI 대화 1만 건$/.test(kp[3] || ""), kp.slice(2, 4));
// 목표 칸은 기획안 원문 그대로 「붐빈 시간 적중률 80% 이상, 크게 빗나간 시간 1% 이하」, 크게 빗나간 시간도 자료(data.json 0.2%)로
ok("예보 정확도 87% · 크게 빗나간 시간 0.2% · 기획안 목표 원문", /^예보 정확도 .*가을 56밤\) 87% · 0\.2% 붐빈 시간 적중률 80% 이상, 크게 빗나간 시간 1% 이하$/.test(kp[4] || ""), kp[4]);
const repSot = await city.$$eval(".rep .tw tbody tr", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()).find((t) => t.startsWith("솥밥 골목집")) || "");
ok("보고서 가게마다: 솥밥 끝날 때 자리 「오는 손님으로 빈자리 참 · 사장님이 누른 것 여유」", repSot.startsWith("솥밥 골목집 오는 손님으로 빈자리 참 사장님이 누른 것 여유 "), repSot);
ok("걱정 문장이 붐빔과 어긋나지 않음", !(await text(city, "#b3")).includes("걱정할 것 없음"), await text(city, "#b3"));

// 손님이 직접 티켓 → 가상 수는 그대로
await v.click('[data-act="take"]');
await v.waitForSelector(".tk", { timeout: 8000 });
await pc.waitForFunction(() => /티켓\s*4팀 · 가상 3팀 포함/.test(document.querySelector(".nums")?.innerText.replace(/\s+/g, " ") || ""), null, { timeout: 8000 }).catch(() => {});
// #43 티켓: 받을 때 찍어 둔 상태(여유 등)는 빼고 지금 갈 가게에만 「빈자리에서 2시간 동안 우리 팀 N명 몫을 빼 둠」
const tkN = ((await text(v, ".tkd")).match(/(\d+)명/) || [])[1];
ok("티켓: 지금 갈 가게에 「빈자리에서 2시간 동안 우리 팀 N명 몫을 빼 둠」 하나(N은 티켓 인원, 서버는 받고 2시간 안 쓴 쿠폰만 오는 중으로 셈)", !!tkN && (await v.$$eval(".st .mine", (xs) => xs.map((x) => x.innerText))).join("|") === `빈자리에서 2시간 동안 우리 팀 ${tkN}명 몫을 빼 둠` && !!(await v.$(".st.now .mine")), await v.$$eval(".st .mine", (xs) => xs.map((x) => x.innerText)));
ok("티켓: 지난 상태 이름표 없음", (await v.$$(".st .cw")).length === 0);
ok("손님 티켓 뒤 진행판 4팀 · 가상 3팀", /티켓\s*4팀 · 가상 3팀 포함/.test(await text(pc, ".nums")), await text(pc, ".nums"));

// 18시 준비 때는 잠김
await pc.waitForFunction(() => !document.querySelector('[data-act="clock"]')?.disabled, null, { timeout: 8000 }).catch(() => {});
await pc.click('[data-act="clock"][data-h="18"]');
await pc.waitForFunction(() => document.querySelector('[data-act="clock"][data-h="18"]')?.getAttribute("aria-pressed") === "true" && document.querySelector('[data-act="crowd"]')?.disabled, null, { timeout: 10000 }).catch(() => {});
ok("18시: 단추 잠김과 까닭", (await pc.$eval('[data-act="crowd"]', (b) => b.disabled)) && (await text(pc, ".crowd .ch p")).includes("22시로 넘긴 뒤"), { p: await text(pc, ".crowd .ch p"), err: await text(pc, ".err"), meta: await text(pc, ".rmeta") });
await pc.click('[data-act="clock"][data-h="22"]');
await pc.waitForFunction(() => !document.querySelector('[data-act="crowd"]')?.disabled, null, { timeout: 8000 }).catch(() => {});

// 처음 상태로 → 목록·가상 수 지움
pc.once("dialog", (d) => d.accept());
await pc.click('[data-act="reset"]');
await pc.waitForFunction(() => !document.querySelector(".crowd ol") && /티켓\s*0팀/.test(document.querySelector(".nums")?.innerText.replace(/\s+/g, " ") || ""), null, { timeout: 8000 }).catch(() => {});
ok("처음 상태로: 목록 없음, 티켓 0팀", !(await pc.$(".crowd ol")) && !/가상/.test(await text(pc, ".nums")), await text(pc, ".nums"));
await v.goto(`${BASE}/?r=${ROOM}`);
await v.waitForSelector('[data-act="take"]');
ok("처음 상태로 뒤 손님 첫 가게 다시 솥밥", (await first()) === "솥밥 골목집" && (await v.$$(".mainout.full")).length === 0, await first());

ok("브라우저 오류 없음", errors.length === 0, errors);
await browser.close();
console.log(fail ? `가상 손님 화면 시험: ${pass}개 통과, ${fail}개 실패` : `가상 손님 화면 시험: ${pass}개 모두 통과`);
process.exit(fail ? 1 : 0);
