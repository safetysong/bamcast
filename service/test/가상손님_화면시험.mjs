// 가상 손님 브라우저 시험: 진행판 「가상 손님 3팀 보내기」를 누르면 진행판에 세 팀이 간 곳과 「빈자리 모자람」(1·2차)이 뜨고,
//   손님 폰 코스에서 자리 찬 가게가 빠지며 「오는 손님으로 자리 찬 곳은 뺐어요」 한 줄(영어도), 사장님 폰 「오는 중 · 가상 N팀 · 빈자리 다 참」,
//   서울시 판 숫자·보고서에 「가상 N팀 포함」, 18시 준비 때는 단추가 잠기는지, 폰·진행판 폭에서 가로로 넘치지 않는지
// 쓰는 법: 내 컴퓨터 서버를 띄운 뒤(wrangler dev) node test/가상손님_화면시험.mjs [주소] [그림 폴더] (또는 BASE=주소 node test/가상손님_화면시험.mjs [그림 폴더])
// 배포한 곳은 부르지 않음(주소는 127.0.0.1만)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
// 주소는 다른 화면 시험처럼 첫 인자로도 받음(node test/이 파일 http://127.0.0.1:8788 [그림 폴더]), 예전처럼 BASE=주소 + 첫 인자 그림 폴더도 됨
//   (주소를 첫 인자로 주면 그 주소를 그림 폴더로 여겨 「http:」 빈 폴더를 만들고 8787에 붙다 멈추던 것)
const URLARG = /^https?:\/\//.test(process.argv[2] || "");
const BASE = process.env.BASE || (URLARG ? process.argv[2] : "http://127.0.0.1:8787"), OUT = (URLARG ? process.argv[3] : process.argv[2]) || ""; // BASE=주소로 다른 내 서버(예: worktree 8788)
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
ok("보내기 전 손님 첫 가게 을지정육", (await first()) === "을지정육", await first());
ok("보내기 전 자리 찬 줄 없음", (await v.$$(".mainout.full")).length === 0);

// 가상 손님 3팀 보내기
await pc.click('[data-act="crowd"]');
await pc.waitForSelector(".crowd ol li", { timeout: 8000 });
const li = await pc.$$eval(".crowd ol li", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
ok("진행판: 세 팀", li.length === 3, li);
// #118 22시엔 닫는 시각을 봄: 한식집은 우기식당만 열려 있고(명품 을지순대국·충무로뚝배기 22:00 닫음), 2차는 90분 넘게 여는 곳만(을지정육 22:30 닫음 → 만선호프)
ok("1팀 4명 → 우기식당 을지로점 → 만선호프", /^4명 우기식당 을지로점 → 만선호프$/.test(li[0] || ""), li[0]);
ok("2팀 3명 → 을지정육 → 만선호프, 우기식당 빈자리 모자람·한식 자리가 없어 다른 메뉴로", /^3명 을지정육 → 만선호프 ?우기식당 을지로점 빈자리 모자람, 한식 자리가 없어 다른 메뉴로$/.test(li[1] || ""), li[1]);
ok("3팀 2명 → 우기식당 을지로점 → 만선호프", /^2명 우기식당 을지로점 → 만선호프$/.test(li[2] || ""), li[2]);
await pc.waitForFunction(() => /가상 3팀 포함/.test(document.querySelector(".nums")?.innerText || ""), null, { timeout: 8000 }).catch(() => {});
ok("진행판 숫자: 티켓 3팀 · 가상 3팀 포함", /쿠폰 받은 팀\s*3팀 · 가상 3팀 포함/.test(await text(pc, ".nums")), await text(pc, ".nums"));
const cmOf = (name) => pc.$$eval(".shop", (xs, n) => (xs.find((x) => x.querySelector("b")?.innerText === n)?.querySelector(".cm")?.innerText || ""), name);
ok("진행판 가게 줄: 우기식당 오는 중 6명 · 빈자리 6석 참", (await cmOf("우기식당 을지로점")) === "오는 중 6명 · 빈자리 6석 참", await cmOf("우기식당 을지로점"));
ok("진행판 가게 줄: 을지정육 6석 중 3석 남음", (await cmOf("을지정육")) === "오는 중 3명 · 빈자리 6석 중 3석 남음", await cmOf("을지정육"));
ok("진행판 가게 줄: 둘째 가게(만선호프)는 오는 중 아님, 2차로 올 예정 9명(세 팀 모두)", (await cmOf("만선호프")) === "2차로 올 예정 9명", await cmOf("만선호프"));
// #43 오는 손님으로 빈자리가 다 찬 가게는 상태보다 앞에 「오는 손님으로 빈자리 참」, 사장님이 누른 상태는 뒤에
const stOf = (name) => pc.$$eval(".shop", (xs, n) => (xs.find((x) => x.querySelector("b")?.innerText === n)?.querySelector(".st")?.innerText || ""), name);
ok("진행판 상태 줄: 우기식당 「오는 손님으로 빈자리 참 · 사장님이 누른 것 여유」 먼저", (await stOf("우기식당 을지로점")).startsWith("오는 손님으로 곧 만석 · 사장님이 누른 것 빈자리 많음 · "), await stOf("우기식당 을지로점"));
ok("진행판 상태 줄: 을지정육(자리 남음)은 그대로 상태만", !(await stOf("을지정육")).includes("오는 손님으로"), await stOf("을지정육"));
ok("진행판 가게 줄: 22:00에 닫는 명품 을지순대국엔 가상 손님이 안 감", (await cmOf("명품 을지순대국")) === "", await cmOf("명품 을지순대국"));
ok("진행판 가로 넘침 없음(1280)", (await wide(pc)) <= 0);
await shot(pc, "1_진행판_가상손님");
await pc.setViewportSize({ width: 820, height: 900 });
ok("진행판 가로 넘침 없음(820)", (await wide(pc)) <= 0);
await pc.setViewportSize({ width: 1280, height: 900 });

// 손님 폰: 우기식당 빠지고 한 줄
await v.waitForSelector(".mainout.full", { timeout: 8000 }).catch(() => {});
ok("손님: 자리 찬 줄", (await text(v, ".mainout.full")) === "오는 손님으로 자리 찬 곳은 뺐어요: 우기식당 을지로점", await text(v, ".mainout.full"));
ok("손님: 코스에 자리 찬 우기식당 없음", !(await v.$$eval(".course .stop .nm", (xs) => xs.map((x) => x.innerText))).includes("우기식당 을지로점"), await v.$$eval(".course .stop .nm", (xs) => xs.map((x) => x.innerText)));
ok("손님 한 줄 가게 이름 굵게", (await v.$eval(".mainout.full b", (e) => e.innerText).catch(() => "")) === "우기식당 을지로점");
// #41 2차도 자리만큼 나눔: 만선호프 2차로 9명이 올 예정(10석 중 1석 남음)이라 손님 2명 코스 2차는 토리카미
ok("손님: 2차도 자리만큼 나눔(만선호프 2차 1석 남아 2차는 토리카미)", (await v.$$eval(".course .stop .nm", (xs) => xs.map((x) => x.innerText))).join() === "을지정육,토리카미", await v.$$eval(".course .stop .nm", (xs) => xs.map((x) => x.innerText)));
ok("손님 폰 가로 넘침 없음(390)", (await wide(v)) <= 0);
await v.evaluate(() => document.querySelector(".mainout.full")?.scrollIntoView({ block: "center" }));
if (OUT) await v.screenshot({ path: `${OUT}/2_손님_자리찬곳.png` });
await v.click('[data-act="menus"]'); // #63: 메뉴는 「메뉴 ▾」 아래 판에서 고름
await v.click('[data-act="menu"][data-m="한식"]');
// #118 22시엔 한식 빈자리가 없음(우기식당 자리 참, 명품 을지순대국·충무로뚝배기 22:00 닫음) → 코스 없음·받기 단추 없음
await v.waitForSelector(".empty", { timeout: 5000 }).catch(() => {});
ok("손님 한식: 22시엔 한식 빈자리가 없어 코스 없음", !(await v.$(".course .stop")) && !(await v.$('[data-act="take"]')) && (await text(v, ".empty p")).startsWith("2명이 함께 앉을 빈자리가 있는 골목 가게가 지금 없어요"), await text(v, ".empty p"));
ok("손님 한식: 자리 찬 줄 그대로", (await text(v, ".mainout.full")).endsWith("우기식당 을지로점"), await text(v, ".mainout.full"));
ok("손님 한식: 큰길 줄에 메뉴 이름(서울시 판 모두 4곳과 헷갈리지 않게)", /^역 앞 큰길 한식 \d곳은 웨이팅이 예상돼요/.test(await text(v, ".mainout:not(.full)")), await text(v, ".mainout:not(.full)"));
const v360 = await page({ ...PHONE, viewport: { width: 360, height: 780 } }, "손님 360");
await v360.goto(`${BASE}/?r=${ROOM}`);
await v360.waitForSelector(".mainout.full", { timeout: 8000 }).catch(() => {});
ok("360 폰 가로 넘침 없음", (await wide(v360)) <= 0);
// #43 손님 가게 목록: 우기식당은 사장님이 누른 「여유」 대신 「오는 손님으로 빈자리 참」
await v360.click('[data-act="list"]');
await v360.waitForSelector('[data-act="shop"]', { timeout: 8000 }).catch(() => {});
const lsOf = (name) => v360.$$eval('[data-act="shop"]', (xs, n) => (xs.find((x) => x.innerText.includes(n))?.querySelector(".cw .t")?.innerText || ""), name);
ok("손님 가게 목록: 우기식당 「오는 손님으로 빈자리 참」", (await lsOf("우기식당 을지로점")) === "오는 손님으로 곧 만석", await lsOf("우기식당 을지로점"));
ok("손님 가게 목록: 을지정육(오는 손님 있어도 자리 남음)은 상태 그대로", ["빈자리 많음", "빈자리 조금"].includes(await lsOf("을지정육")), await lsOf("을지정육"));
ok("손님 가게 목록: 22:00에 닫은 명품 을지순대국은 「영업 종료」(#118)", (await lsOf("명품 을지순대국")) === "영업 종료", await lsOf("명품 을지순대국"));
const lsNames = await v360.$$eval('.sheet [data-act="shop"] .nm', (xs) => xs.map((x) => x.innerText));
ok("손님 가게 목록: 자리 찬 우기식당은 만석처럼 뒤로(빈자리 있는 가게 다음), 영업 종료 가게는 그보다 뒤", lsNames.indexOf("우기식당 을지로점") > lsNames.indexOf("만선호프") && lsNames.indexOf("우기식당 을지로점") > lsNames.indexOf("을지정육") && lsNames.indexOf("명품 을지순대국") > lsNames.indexOf("우기식당 을지로점"), lsNames);
ok("360 가게 목록 가로 넘침 없음", (await wide(v360)) <= 0);
const en = await page({ ...PHONE, locale: "en-US" }, "손님 영어");
await en.goto(`${BASE}/?r=${ROOM}`);
await en.waitForSelector(".mainout.full", { timeout: 8000 }).catch(() => {});
const enl = await text(en, ".mainout.full");
ok("영어: 자리 찬 줄", /^Skipped places already filled by incoming guests: \S/.test(enl) && !/[가-힣]/.test(enl), enl);

// 사장님 폰
const own = async (id) => { const p = await page(PHONE, "사장님 " + id); await p.goto(`${BASE}/shop?r=${ROOM}&s=${id}&k=${keys[id]}`); await p.waitForSelector(".coming"); return p; };
const na = await own("ba"); // 오는 손님으로 자리 찬 가게(우기식당 을지로점, 6석에 4+2명)
await na.waitForSelector(".seatl", { timeout: 8000 }).catch(() => {});
ok("우기식당 사장님: 오는 중 2팀 · 6명 가상 2팀", /^오는 중 2팀 · 6명\s*가상 2팀/.test(await text(na, ".coming b")), await text(na, ".coming b"));
// #63 점검 13: 빈자리 줄은 「오는 중」 칸 둘째 줄로(세 단추 위에 아무것도 생기거나 없어지지 않게, 점검 3), 「가게 안 지금 · 사장님이 누름」 이름표는 뺌
ok("우기식당 사장님: 오는 손님으로 자리 참(#43)", (await text(na, ".coming .seatl.full")) === "오는 손님으로 곧 만석, 새 손님은 다른 가게로 안내해요", await text(na, ".seatl"));
ok("우기식당 사장님: 이름표 「가게 안 지금」 없음, 세 단추는 오는 중 칸보다 위", (await na.$$(".segl")).length === 0 && await na.evaluate(() => !!(document.querySelector(".seg").compareDocumentPosition(document.querySelector(".coming")) & Node.DOCUMENT_POSITION_FOLLOWING)));
ok("우기식당 사장님: 상태 단추 「여유」는 그대로 눌림", (await text(na, '.seg [aria-pressed="true"]')) === "빈자리 많음", await text(na, '.seg [aria-pressed="true"]'));
ok("사장님 폰 가로 넘침 없음", (await wide(na)) <= 0);
await na.evaluate(() => document.querySelector(".coming")?.scrollIntoView({ block: "center" }));
if (OUT) await na.screenshot({ path: `${OUT}/3_사장님_자리참.png` });
const jy = await own("na");
await jy.waitForSelector(".seatl", { timeout: 8000 }).catch(() => {});
ok("을지정육 사장님: 새 손님 받을 빈자리 3석(6석 중, 오는 3명 몫 뺌)", (await text(jy, ".seatl")) === "새 손님 받을 빈자리 3석(6석 중)" && !(await jy.$(".seatl.full")), await text(jy, ".seatl"));
if (OUT) { await jy.evaluate(() => document.querySelector(".seatl")?.scrollIntoView({ block: "center" })); await jy.screenshot({ path: `${OUT}/3b_사장님_자리남음.png` }); }
const ra = await own("ra");
// 오는 중 칸은 늘 두 줄(높이 고정, 점검 3), 아무도 안 오면 위 줄 「오는 중 없음」·아래 줄 빈자리 전부
ok("아무도 안 오는 가게: 오는 중 없음 · 빈자리 전부", (await text(ra, ".coming b")) === "오는 중 없음" && /^새 손님 받을 빈자리 (\d+)석\(\1석 중\)$/.test(await text(ra, ".seatl")) && (await ra.$$(".segl")).length === 0, `${await text(ra, ".coming b")} / ${await text(ra, ".seatl")}`);

// 서울시 판 숫자·보고서
const city = await page({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" }, "서울시 판");
await city.goto(`${BASE}/city?r=${ROOM}#today`);
await city.waitForSelector(".nums");
ok("서울시 판: 코스 받은 3팀(9명) · 가상 3팀 포함", /코스 받은 3팀\(9명\) 중 0팀 계산 · 가상 3팀 포함/.test(await text(city, ".nums")), await text(city, ".nums"));
// 구청 주무관 대역(12/10): 다시 보는 밤인지 분명히, 열쇠 없는 화면에도 구청 할 일, 동마다(중구·종로구) 따로
// 12/17 한 장으로 합침: 탭 대신 같은 장 안 자리 단추(둘째 줄)
ok("서울시 판: 자리 단추 「다시 보는 밤」", (await text(city, '[data-act="jump"][data-t="today"]')) === "다시 보는 밤", await text(city, '[data-act="jump"][data-t="today"]'));
ok("서울시 판: 띠 머리에 날짜와 시연 시각", (await text(city, ".band .k")) === "9월 11일(금) 밤 22시로 다시 봄 · 시범 운영 동네", await text(city, ".band .k"));
// 띠 셋째 칸 「무엇을」(#63 점검 6): 다른 PC는 「지금 사람이 할 일 없음」과 규칙대로 자동인 일, 시연 말은 한 마디로
// 23시 제안 대상은 23시에 문 연 골목 가게만(#118): 우기식당(02:00)·만선호프(24:00) 2곳
ok("열쇠 없는 서울시 판: 지금 직접 할 일은 없어요 · 규칙대로 자동, 단추는 없음", (await text(city, ".band .sent")) === "지금 직접 할 일은 없어요 골목 가게 2곳 23시 할인 제안은 규칙대로 자동 시연: 발표 PC에서 보냄" && (await city.$$('[data-act="propose"]')).length === 0, await text(city, ".band .sent"));
ok("동마다 22시 실제(중구·종로구 따로)", (await text(city, ".dong")) === "동마다 22시 실제 종로1·2·3·4가동(종로구) +20% 을지로동(중구) +14% 광희동(중구) +14%", await text(city, ".dong"));
// 자리만큼 나눠 보냄(외부 전문가 12/10 「공고 예시와 같은 앱으로 읽힘」): 가게마다 빈자리 칸에 오는 손님이 차고, 다 차면 다음 가게로
const seatRows = await city.$$eval(".seats li", (xs) => xs.map((x) => ({ c: x.className, t: x.innerText.replace(/\s+/g, " ").trim(), on: x.querySelectorAll(".sq i.on").length, all: x.querySelectorAll(".sq i").length })));
ok("빈자리 칸: 골목 가게 8곳", seatRows.length === 8, seatRows.length);
const seatOf = (n) => seatRows.find((r) => r.t.startsWith(n + " ")) || null;
ok("빈자리 칸: 우기식당 6석이 4+2명으로 다 참 · 다음 팀은 다른 가게로", seatOf("우기식당 을지로점")?.c === "f" && seatOf("우기식당 을지로점").t === "우기식당 을지로점 6석 다 참 · 다음 팀은 다른 가게로" && seatOf("우기식당 을지로점").on === 6 && seatOf("우기식당 을지로점").all === 6, seatOf("우기식당 을지로점"));
ok("빈자리 칸: 을지정육 6석 중 3석 · 1팀 오는 중", seatOf("을지정육")?.t === "을지정육 6석 중 3석 · 1팀 오는 중" && seatOf("을지정육").on === 3 && seatOf("을지정육").all === 6, seatOf("을지정육"));
// #118 닫는 시각이 지난 가게(칼국수 21:40 닫음·만석, 명품 을지순대국 22:00)는 칸 없이 「영업 종료」(#119 문구 검증: 「안 보냄」은 쓰는 곳 못 찾음)
ok("빈자리 칸: 닫은 칼국수·명품 을지순대국은 칸 없이 영업 종료", ["사랑방칼국수", "명품 을지순대국"].every((n) => seatRows.some((r) => r.c === "x" && r.t === n + " 영업 종료" && r.all === 0)), seatRows.filter((r) => r.c === "x"));
ok("빈자리 칸: 큰길 4곳은 코스에 안 넣음", /^역 앞 큰길 4곳은 웨이팅이 예상돼 코스에 안 넣음 · 23시 .+ 예상$/.test(await text(city, ".seats > .unit")), await text(city, ".seats > .unit"));
// #45·#63 점검 2: 넓은 화면(1440×900)은 띠 → 오늘 밤 지금까지 숫자 넷·방금 일어난 일 → 지도(왼쪽) | 빈자리 칸(오른쪽), 지도·빈자리 칸 위쪽이 첫 화면 안
const lay = await city.evaluate(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(), b = r(".band"), nw = r(".now"), se = r(".grid > .seats"), mp = r(".grid > .mapc .map svg"); return { b: b && Math.round(b.bottom), nt: nw && Math.round(nw.top), nb: nw && Math.round(nw.bottom), st: se && Math.round(se.top), sl: se && Math.round(se.left), mt: mp && Math.round(mp.top), ml: mp && Math.round(mp.left), h: innerHeight }; });
ok("띠 바로 아래 숫자 칸, 그 아래 지도(왼쪽)·빈자리 칸(오른쪽), 모두 첫 화면 안에서 시작", lay.nt >= lay.b && lay.nt - lay.b < 40 && lay.nb <= lay.h && lay.st > lay.nb && lay.st - lay.nb < 60 && lay.sl > lay.ml && lay.st < lay.h - 200 && lay.mt < lay.h - 200, lay);
const whyAll = await city.$$eval(".why", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ")).join(" | "));
ok("서울시 판: 여유 수에서 오는 손님으로 찬 곳 빼고 따로 셈(#43)", /빈자리 많은 골목 가게 \d+곳 · 다 참 1곳/.test(whyAll), whyAll);
await city.click('[data-act="jump"][data-t="report"]');
await city.waitForSelector(".rep .sum", { timeout: 8000 }).catch(() => {});
ok("보고서: 진행판 가상 손님 3팀 포함", (await text(city, ".rep .sum")).startsWith("쿠폰 받은 팀 3팀 9명(시연 관리자 화면 가상 손님 3팀 포함)"), await text(city, ".rep .sum"));
// 성과 지표(기획안 8장 실증 목표와 나란히): 구청이 받는 밤 지표 보고서
const kp = await city.$$eval(".kpi tbody tr", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
ok("성과 지표 다섯 줄", kp.length === 5, kp);
ok("참여 가게 · 쿠폰 사용: 0건, 티켓 3팀 중 0팀(가상 포함) · 기획안 목표 쿠폰 1,000건", /^참여 가게 · 쿠폰 사용 골목상권 가게 계산에 쓴 쿠폰 0건 쿠폰 받은 3팀 중 0팀 계산 · 0% · 가상 3팀 포함 가게 100곳 · 쿠폰 사용 1,000건$/.test(kp[0] || ""), kp[0]);
ok("참여 가게 야간 매출: 결제 금액(할인 전) 굵게 · 할인·수수료 둘째 줄 · 기획안 목표", /^참여 가게 야간 매출 쿠폰 손님 결제 금액\(할인 전\) 0원 할인 0원 · 중개 수수료 0원 대조 상권 같은 업종보다 15% 더$/.test(kp[1] || ""), kp[1]);
ok("체류 시간 연장 · 외국인 이용: 기획안 목표 그대로", /귀가 안내 3,000건$/.test(kp[2] || "") && /QR 쿠폰 300건 · AI 대화 1만 건$/.test(kp[3] || ""), kp.slice(2, 4));
// 목표 칸은 기획안 원문 그대로 「붐빈 시간 적중률 80% 이상, 크게 빗나간 시간 1% 이하」, 크게 빗나간 시간도 자료(data.json 0.2%)로
ok("예보 정확도 88% · 크게 빗나간 시간 0.1% · 기획안 목표 원문(12/15 새 방법)", /^예보 정확도 1시간 전 붐빔 예보 적중률\(AI가 학습하지 않은 48주로 검증\) 88\.8% 붐빈 시간 적중률 80% 이상, 오차가 큰 시간 1% 이하$/.test(kp[4] || ""), kp[4]);
const repSot = await city.$$eval(".rep .tw tbody tr", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()).find((t) => t.startsWith("우기식당 을지로점")) || "");
ok("보고서 가게마다: 우기식당 끝날 때 자리 「오는 손님으로 빈자리 참 · 사장님이 누른 것 여유」", repSot.startsWith("우기식당 을지로점 오는 손님으로 곧 만석 사장님이 누른 것 여유 "), repSot);
ok("걱정 문장이 붐빔과 어긋나지 않음", !(await text(city, "#b3")).includes("걱정할 것 없음"), await text(city, "#b3"));

// 손님이 직접 티켓 → 가상 수는 그대로(22시엔 한식 코스가 비어 받기 단추가 없으니 메뉴를 아무거나로 돌림: 을지정육 → 토리카미)
await v.click('[data-act="menus"]');
await v.click('[data-act="menu"][data-m=""]');
await v.waitForSelector('[data-act="take"]', { timeout: 8000 });
await v.click('[data-act="take"]');
await v.waitForSelector(".tk", { timeout: 8000 });
await pc.waitForFunction(() => /쿠폰 받은 팀\s*4팀 · 가상 3팀 포함/.test(document.querySelector(".nums")?.innerText.replace(/\s+/g, " ") || ""), null, { timeout: 8000 }).catch(() => {});
// #43 티켓: 받을 때 찍어 둔 상태(여유 등)는 빼고 지금 갈 가게에만 「빈자리에서 2시간 동안 우리 팀 N명 몫을 빼 둠」
const tkN = ((await text(v, ".tkd")).match(/(\d+)명/) || [])[1];
ok("티켓: 지금 갈 가게에 「가게에 N명이 간다고 알렸어요 · 2시간 동안」 하나(N은 티켓 인원, 서버는 받고 2시간 안 쓴 쿠폰만 오는 중으로 셈, #63 쉬운 말로, #64 「동안」)", !!tkN && (await v.$$eval(".st .mine", (xs) => xs.map((x) => x.innerText.replace(/\u00a0/g, " ")))).join("|") === `가게에 ${tkN}명이 간다고 알렸어요 · 2시간 동안 (예약 아님)` && !!(await v.$(".st.now .mine")), await v.$$eval(".st .mine", (xs) => xs.map((x) => x.innerText)));
ok("티켓: 지난 상태 이름표 없음", (await v.$$(".st .cw")).length === 0);
ok("손님 티켓 뒤 진행판 4팀 · 가상 3팀", /쿠폰 받은 팀\s*4팀 · 가상 3팀 포함/.test(await text(pc, ".nums")), await text(pc, ".nums"));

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
// 한식으로 다시 고름 → 한식 1차였던 우기식당(가상 손님으로 자리 참)이 처음 상태로 뒤 다시 1차
await v.click('[data-act="menus"]');
await v.click('[data-act="menu"][data-m="한식"]');
await v.waitForFunction(() => document.querySelector(".course .stop .nm")?.innerText === "우기식당 을지로점", null, { timeout: 5000 }).catch(() => {});
ok("처음 상태로 뒤 손님(한식) 첫 가게 다시 우기식당 을지로점·자리 찬 줄 없음", (await first().catch(() => "")) === "우기식당 을지로점" && (await v.$$(".mainout.full")).length === 0, await first().catch(() => ""));

ok("브라우저 오류 없음", errors.length === 0, errors);
await browser.close();
console.log(fail ? `가상 손님 화면 시험: ${pass}개 통과, ${fail}개 실패` : `가상 손님 화면 시험: ${pass}개 모두 통과`);
process.exit(fail ? 1 : 0);
