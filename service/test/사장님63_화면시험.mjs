// #63 사장님 폰 고침 화면 시험(12/10): 실제 브라우저로 눌러 봄
//   ① 「화면·소리 켜기」를 누르면 소리 켜짐, 계산은 「띵」 한 번, 이미 쓴 쿠폰은 「띵띵」 두 번(점검 7)
//   ② 파랑 결제 화면: 큰 숫자는 받을 돈 하나, 할인 줄, 인원, 20%에 걸리면 셈 한 줄(점검 1·2), 「다음 손님」(점검 6)
//   ③ 오늘 계산 목록: 세 칸·쿠폰 10장 줄·펼치면 계산마다 한 줄(점검 4)
//   ④ 「금액이 달라요」로 계산 취소: 묻고 → 취소 → 쿠폰은 안 쓴 것·수수료 빠짐 → 손님이 같은 표로 다시 넣으면 다시 파랑(점검 5)
//   ⑤ 만석 다시 묻기: 방 시계 30분 뒤 아래 판 「아직 만석인가요?」, 「아직 만석」·「자리 생김 → 빈자리 조금」(점검 12)
//   ⑥ 할인 멈추기도 3초 되돌리기(점검 16), 누르는 곳 56px, 15px 아래 글 없음, 가로 넘침 없음, 색 채운 단추 하나
// 쓰는 법: 내 컴퓨터 서버(wrangler dev)를 띄운 뒤 node test/사장님63_화면시험.mjs [주소=http://127.0.0.1:8787] [그림 폴더]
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
const ok = (c, m, got) => { if (c) pass++; else { fail++; console.log("  실패:", m, got === undefined ? "" : JSON.stringify(got)); } };
const errors = [];
const args = ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "ko-KR" };
const shot = async (p, f) => { if (OUT) { await p.evaluate("document.fonts.ready"); await p.screenshot({ path: `${OUT}/${f}.png` }); } };
const post = async (name, room, body) => (await fetch(`${BASE}/api/live/${name}?r=${room}`, { method: "POST", body: JSON.stringify(body) })).json();
const snap = async (room, q = "") => (await fetch(`${BASE}/api/live?r=${room}${q}`)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const txt = (p, sel) => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, " ").trim()).catch(() => "");
const until = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
// 글씨 15px 아래·가로 넘침·누르는 곳 56px 아래·색 채운 단추 수(밝은 칠·흰 칠은 셈에서 뺌)
async function look(p, name) {
  const r = await p.evaluate(() => {
    const small = new Set(), low = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent.trim(), el = n.parentElement;
      if (!t || !el) continue;
      const cs = getComputedStyle(el), bb = el.getBoundingClientRect();
      if (cs.visibility === "hidden" || cs.display === "none" || !bb.width) continue;
      if (parseFloat(cs.fontSize) < 15) small.add(`${parseFloat(cs.fontSize)}px「${t.slice(0, 20)}」`);
    }
    let filled = 0;
    for (const b of document.querySelectorAll("button")) {
      const bb = b.getBoundingClientRect(), cs = getComputedStyle(b);
      if (!bb.width || cs.visibility === "hidden") continue;
      if (bb.height < 56) low.push(`${Math.round(bb.height)}px「${b.textContent.trim().slice(0, 12)}」`);
      const m = cs.backgroundColor.match(/\d+(\.\d+)?/g)?.map(Number) || [255, 255, 255];
      if ((m[3] ?? 1) > 0.5 && Math.max(m[0], m[1], m[2]) - Math.min(m[0], m[1], m[2]) > 60) filled++;
    }
    const se = document.scrollingElement;
    return { small: [...small], low, filled, over: se.scrollWidth - se.clientWidth };
  });
  ok(!r.small.length, `${name}: 15px 아래 글 없음`, r.small);
  ok(!r.low.length, `${name}: 누르는 곳 56px 이상`, r.low);
  ok(r.filled <= 1, `${name}: 색 채운 단추 하나 이하`, r.filled);
  ok(r.over <= 0, `${name}: 가로 넘침 없음`, r.over);
}

const R = await post("room", "", {});
const ROOM = R.room, SHOP = "na";
console.log("방", ROOM);
const own = (q = "") => snap(ROOM, `&s=${SHOP}&k=${R.keys[SHOP]}${q}`);
const s0 = (await own()).myShop;
ok(s0 && s0.offer > 0 && s0.status !== "만석", "을지정육 할인 있음", s0 && { offer: s0.offer, status: s0.status });
const per = s0.offer, rate = s0.rate;

const ctx = await browser.newContext(PHONE);
const o = await ctx.newPage();
o.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`사장님: ${m.text()}`); });
o.on("pageerror", (e) => errors.push(`사장님: ${e.message}`));
await o.goto(`${BASE}/shop?r=${ROOM}&s=${SHOP}&k=${R.keys[SHOP]}`);
await o.waitForSelector(".code");

// ① 소리 켜기: 누르기 전엔 꺼짐, 누르면 켜짐, 머리줄 단추 글이 켜 둠으로
ok(/화면·소리 켜기/.test(await txt(o, '[data-act="wake"]')), "머리줄 단추 「화면·소리 켜기」", await txt(o, '[data-act="wake"]'));
ok((await o.evaluate(() => document.body.dataset.snd || "")) !== "on", "누르기 전 소리 꺼짐");
await o.locator('[data-act="wake"]').click();
ok(await until(o, () => document.body.dataset.snd === "on"), "누르면 소리 켜짐", await o.evaluate(() => document.body.dataset.snd));
ok(/소리 켜 둠/.test(await txt(o, '[data-act="wake"]')), "단추 글 「…소리 켜 둠」", await txt(o, '[data-act="wake"]'));
// 화면 켜 두기가 안 되는 브라우저(머리 없는 크롬)면 다음 길을 한 줄로(점검 16)
const lockOk = await o.evaluate(async () => { try { const s = await navigator.wakeLock?.request("screen"); s?.release(); return !!s; } catch { return false; } });
ok(lockOk || /폰 설정에서 자동 잠금을 꺼 주세요/.test(await txt(o, ".lockno")), "화면 켜 두기 안 되면 「폰 설정에서 자동 잠금 끄기」", await txt(o, ".lockno"));
// QR 아래 번호 36px(점검 11), 세 단추가 QR 칸 바로 아래(점검 3)
ok(await o.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".code")).fontSize) >= 36 && document.querySelector(".code").getBoundingClientRect().top > document.querySelector(".qrbox svg").getBoundingClientRect().bottom - 1), "번호 36px, QR 아래");
const segTop = await o.evaluate(() => Math.round(document.querySelector(".seg").getBoundingClientRect().top + scrollY));
ok(segTop < 480, `세 단추 윗변 ${segTop}px(화면 위쪽)`);
await look(o, "사장님 첫 화면");
await shot(o, "1_사장님_첫화면");

// ② 손님 4명이 38,000원 → 파랑, 띵 한 번
const T = (await post("ticket", ROOM, { people: 4, stops: [SHOP], lang: "ko" })).ticket.id;
await until(o, () => /방문 예정 1팀 · 4명/.test(document.body.innerText));
ok(/방문 예정 1팀 · 4명/.test(await txt(o, ".coming")), "방문 예정 1팀 · 4명", await txt(o, ".coming"));
ok(segTop === await o.evaluate(() => Math.round(document.querySelector(".seg").getBoundingClientRect().top + scrollY)), "손님이 와도 세 단추 자리 그대로");
const code = async () => (await own()).myShop.code;
const ck = await post("check", ROOM, { ticket: T, code: await code() });
ok(ck.ok && ck.kind === "ready" && ck.hold, "손님 찍기 → 금액 칸", ck);
const ding0 = +(await o.evaluate(() => document.body.dataset.ding || 0));
const AMT = 38000, off = Math.min(4 * per, Math.floor(AMT * rate / 100));
const py = await post("pay", ROOM, { ticket: T, hold: ck.hold, amount: AMT });
ok(py.ok !== false && !py.error, "손님 계산", py);
ok(await o.waitForSelector(".res.ok", { timeout: 15000 }).then(() => true).catch(() => false), "사장님 파랑");
const blue = await txt(o, ".res.ok");
const won = (n) => n.toLocaleString("ko-KR") + "원";
ok(new RegExp(`${won(AMT - off)} 받으세요`).test(blue) && new RegExp(`결제 금액\\s*${won(AMT)}`).test(blue) && blue.includes(`−${won(off)}`) && /4명 팀/.test(blue), "영수증: 받을 돈 하나 크게, 결제 금액·할인 줄, 4명 팀", blue);
const capped = off < 4 * per;
ok(capped ? blue.includes(`결제 금액의 ${rate}%`) : blue.includes(`1인 최대 ${won(per)} × 4명`), "파랑: 셈 한 줄", blue);
ok(await o.evaluate(() => { const b = document.querySelector(".respay b"); return parseFloat(getComputedStyle(b).fontSize) >= 48 && [...document.querySelectorAll(".res.ok *")].every((e) => e === b || e.contains(b) || parseFloat(getComputedStyle(e).fontSize) < parseFloat(getComputedStyle(b).fontSize)); }), "큰 숫자는 받을 돈 하나");
ok(/^다음 손님 \d+초 뒤 자동으로$/.test(await txt(o, "#rclose")), "단추 「다음 손님 N초 뒤 자동으로」", await txt(o, "#rclose"));
ok(/\d\d:\d\d 계산$/.test(await txt(o, ".res.ok .rhd")) && /남은 쿠폰 \d+장/.test(await txt(o, ".res.ok .rchips")) && /수수료 1,000원\(가게 부담\)/.test(await txt(o, ".res.ok .rchips")), "#69 영수증 머리 「HH:MM 계산」, 칩 「남은 쿠폰 N장」「수수료 1,000원(가게 부담)」", await txt(o, ".res.ok .rhd") + " / " + await txt(o, ".res.ok .rchips"));
ok(await o.locator(".res.ok .resfix").count() === 1, "파랑에 「금액이 달라요」");
ok(await o.evaluate(() => getComputedStyle(document.querySelector(".res.ok")).animationName === "none"), "사장님 파랑 뒤 무늬는 멈춤(점검 6)", await o.evaluate(() => getComputedStyle(document.querySelector(".res.ok")).animationName));
ok(await until(o, (d) => +(document.body.dataset.ding || 0) > d, ding0, 3000) && (await o.evaluate(() => document.body.dataset.dingN)) === "1", "계산 → 띵 한 번", await o.evaluate(() => [document.body.dataset.ding, document.body.dataset.dingN]));
await shot(o, "2_사장님_파랑");
// 파랑의 「금액이 달라요」 → 묻는 판 → 닫기(아무것도 안 바뀜)
await o.locator(".res.ok .resfix").click();
ok(await o.waitForSelector(".cx", { timeout: 3000 }).then(() => true).catch(() => false) && (await txt(o, ".cx")).includes(`${won(AMT)} 계산을 취소할까요?`), "파랑 「금액이 달라요」 → 묻는 판", await txt(o, ".cx"));
await o.locator('.cx [data-act="cxno"]').click();
ok(await o.locator(".cx").count() === 0 && (await own()).myShop.today.used === 1, "닫기 → 그대로 계산 1");

// ① 이미 쓴 쿠폰을 또 찍음 → 띵띵(취소 묻는 판이 떠 있어도 새로 찍히면 그 판은 닫고 ✕를 보임)
await o.locator(".res.ok .resfix").click();
await o.waitForSelector(".cx");
const ding1 = +(await o.evaluate(() => document.body.dataset.ding || 0));
const ck2 = await post("check", ROOM, { ticket: T, code: await code() });
ok(ck2.kind === "used", "같은 쿠폰 다시 → 이미 씀", ck2);
ok(await o.waitForSelector(".res.used", { timeout: 15000 }).then(() => true).catch(() => false), "사장님 ✕");
ok(await o.locator(".cx").count() === 0 && (await own()).myShop.today.used === 1, "새로 찍히면 취소 묻는 판은 닫힘(계산은 그대로)");
ok(await until(o, (d) => +(document.body.dataset.ding || 0) > d, ding1, 3000) && (await o.evaluate(() => document.body.dataset.dingN)) === "2", "이미 쓴 쿠폰 → 띵띵 두 번", await o.evaluate(() => [document.body.dataset.ding, document.body.dataset.dingN]));
ok(/^\d\d:\d\d 찍음$/.test(await txt(o, ".res.used .resline")), "✕ 아랫줄 「HH:MM 찍음」", await txt(o, ".res.used .resline"));
await o.locator("#rclose").click();
await until(o, () => !document.querySelector(".res"));

// ③ 오늘 계산
ok(/쿠폰 쓴 손님 1 ?팀/.test(await txt(o, ".stats")) && (await txt(o, ".stats")).includes(won(off).replace("원", "")) && /수수료 1,000 ?원/.test(await txt(o, ".stats")), "세 칸 쿠폰 손님·할인·수수료", await txt(o, ".stats"));
ok(/^쿠폰 10장 중 사용 1 · 방문 예정 0 · 남음 9$/.test(await txt(o, ".cpl")), "쿠폰 10장 줄", await txt(o, ".cpl"));
ok((await txt(o, '[data-act="list"]')) === "오늘 계산 보기 · 1건" && await o.locator(".paid").count() === 0, "목록은 접혀 있음 「오늘 계산 보기 · 1건」", await txt(o, '[data-act="list"]'));
await o.locator('[data-act="list"]').click();
ok(await o.locator(".paid li").count() === 1, "펼치면 계산 한 줄");
const row = await txt(o, ".paid li");
ok(/^\d\d:\d\d 4명 /.test(row) && row.includes(`${won(AMT)}에서 ${won(off)} 할인`) && row.includes("금액이 달라요"), "줄: 시각·인원·금액에서 할인·금액이 달라요", row);
ok((await txt(o, ".psum")) === `합계 결제 ${won(AMT)}, 할인 ${won(off)}, 받은 금액 ${won(AMT - off)}`, "합계 한 줄", await txt(o, ".psum"));
ok((await txt(o, '[data-act="list"]')) === "오늘 계산 접기", "단추 「오늘 계산 접기」");
await look(o, "오늘 계산 목록");
await o.evaluate(() => document.querySelector(".today").scrollIntoView({ block: "start" }));
await shot(o, "3_사장님_오늘계산");

// ④ 목록의 「금액이 달라요」 → 계산 취소
await o.locator('.paid [data-act="void"]').click();
await o.waitForSelector(".cx");
ok((await txt(o, ".cx")).includes("취소하면 손님이 폰에서 금액을 다시 넣어요, 쿠폰은 안 쓴 것으로·중개 수수료 1,000원 빠짐"), "묻는 판: 손님이 다시 넣음·쿠폰·중개 수수료가 어떻게 되는지(#64)", await txt(o, ".cx"));
await look(o, "계산 취소 묻기");
await shot(o, "4_사장님_취소묻기");
ok(await o.evaluate(() => { const b = document.querySelector('.cx [data-act="cxok"]'), cs = b && getComputedStyle(b); return !!b && b.classList.contains("del") && cs.color === "rgb(179, 18, 63)" && cs.backgroundColor === "rgb(255, 255, 255)" && b.textContent === "계산 취소"; }), "#64 계산 취소 단추: 흰 바탕 빨간 테두리(주 단추 파랑 아님)");
ok(await o.evaluate(() => { const c = document.querySelector(".cx"), ps = [...c.querySelectorAll(".cxw")]; return ps.length === 2 && ps.every((p) => p.scrollWidth <= p.clientWidth + 1 && p.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1 && getComputedStyle(p).whiteSpace !== "nowrap"); }), "묻는 판: 설명 두 줄이 판 밖으로 안 나감(공용 .cw 한 줄 고정과 이름 겹침, #64)");
await o.locator('.cx [data-act="cxok"]').click();
ok(await o.waitForSelector(".res.void", { timeout: 8000 }).then(() => true).catch(() => false) && /계산 취소함/.test(await txt(o, ".res.void")), "계산 취소함 화면", await txt(o, ".res.void"));
const m1 = (await own()).myShop;
ok(m1.today.used === 0 && m1.today.fee === 0 && m1.paid.length === 0 && m1.voided.length === 1 && m1.voided[0].amount === AMT, "서버: 계산 0·수수료 0, 취소 1건", { t: m1.today, v: m1.voided });
const cp1 = (await snap(ROOM, `&t=${T}`)).myTicket.stops[0].coupon;
ok(cp1.used === null && cp1.voided && cp1.voided.amount === AMT, "손님 티켓: 쿠폰 안 쓴 것·취소 표시", cp1);
await shot(o, "5_사장님_취소함");
await o.locator("#rclose").click();
await until(o, () => !document.querySelector(".res"));
ok(/^\d\d:\d\d 4명 /.test(await txt(o, ".paid li.vo")) && (await txt(o, ".paid li.vo")).includes(`${won(AMT)} 계산 취소함`) && await o.locator(".paid .fix").count() === 0, "목록 줄이 「계산 취소함」으로, 고치기 단추 없음", await txt(o, ".paid"));
ok(await until(o, () => { const t = (sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " ").trim(); return /쿠폰 쓴 손님 0 ?팀/.test(t(".stats")) && /^쿠폰 10장 중 사용 0 · 방문 예정 1 · 남음 9$/.test(t(".cpl")); }), // 다시 그리는 중에 읽으면 빈 글이 와서 가끔 걸리던 것, 기다려서 읽음
   "세 칸·쿠폰 줄 되돌아감", [await txt(o, ".stats"), await txt(o, ".cpl")]);
ok(await o.evaluate(() => !document.querySelector(".paid li.vo").matches(".vd") && getComputedStyle(document.querySelector(".paid li.vo")).backgroundColor === "rgba(0, 0, 0, 0)"), "취소 줄에 다른 칸 색이 안 묻음");
// 손님이 같은 표로 맞는 금액을 다시 넣음 → 다시 파랑
const AMT2 = 30000, off2 = Math.min(4 * per, Math.floor(AMT2 * rate / 100));
const py2 = await post("pay", ROOM, { ticket: T, hold: ck.hold, amount: AMT2 });
ok(!py2.error, "같은 표로 다시 계산", py2);
ok(await o.waitForSelector(".res.ok", { timeout: 15000 }).then(() => true).catch(() => false) && (await txt(o, ".res.ok")).includes(`${won(AMT2 - off2)} 받으세요`), "다시 파랑", await txt(o, ".res.ok"));
await o.locator("#rclose").click();
await until(o, () => !document.querySelector(".res"));
ok((await own()).myShop.today.used === 1 && /^쿠폰 10장 중 사용 1 · 방문 예정 0 · 남음 9$/.test(await txt(o, ".cpl")), "다시 계산 1", await txt(o, ".cpl"));
// 남의 가게 열쇠로는 취소 못 함
const bad = await post("unpay", ROOM, { shop: SHOP, key: R.keys.cha, code: (await own()).myShop.paid[0]?.code });
ok(!!bad.error, "다른 가게 열쇠로 취소 막음", bad);

// ⑤ 만석 → 방 시계 23시(30분 넘음) → 「아직 만석인가요?」 → 아직 만석 → 0시 → 자리 생김 → 빈자리 조금
await o.locator('.seg [data-s="만석"]').click();
await o.waitForSelector('.seg .sel:has-text("만석")');
ok(segTop === await o.evaluate(() => Math.round(document.querySelector(".seg").getBoundingClientRect().top + scrollY)), "만석을 눌러도 세 단추 자리 그대로");
ok(/^되돌리기 → (빈자리 많음|빈자리 조금)$/.test(await txt(o, '.sech [data-act="undo"]')), "되돌리기는 제목 줄 오른쪽", await txt(o, '.sech [data-act="undo"]'));
ok(/^만석이라 추천에서 빠져 있어요, \d\d:\d\d에 다시 문의해요$/.test(await txt(o, ".seatl")), "만석 줄: 다시 물을 시각", await txt(o, ".seatl"));
ok(await o.locator(".ask").count() === 0, "바로는 안 물음");
await look(o, "만석 누름");
await post("clock", ROOM, { admin: R.admin, h: 23 });
ok(await o.waitForSelector("#dock .ask", { timeout: 10000 }).then(() => true).catch(() => false), "23시 → 아래 판 「아직 만석인가요?」");
ok(/^아직 만석인가요\? \d\d:\d\d에 만석으로 바꾼 뒤 추천에서 빠져 있어요/.test(await txt(o, ".ask")), "판 글", await txt(o, ".ask"));
ok(segTop === await o.evaluate(() => Math.round(document.querySelector(".seg").getBoundingClientRect().top + scrollY)), "판이 떠도 세 단추 자리 그대로");
await o.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), null, { timeout: 3000 }).catch(() => {}); // #64: 판이 올라오는 중에 재면 단추 높이가 55.x로 잡힘
await look(o, "아직 만석 묻기");
await shot(o, "6_사장님_아직만석");
const at0 = (await own()).myShop.full;
await o.locator('.ask [data-act="still"]').click();
ok(await until(o, () => !document.querySelector(".ask")), "「아직 만석」 → 판 닫힘");
const f1 = (await own()).myShop;
ok(f1.status === "만석" && f1.full && !f1.full.due && f1.full.ask !== at0.ask, "서버: 만석 그대로, 다시 물을 시각이 뒤로", { before: at0, after: f1.full });
await post("clock", ROOM, { admin: R.admin, h: 0 });
ok(await o.waitForSelector("#dock .ask", { timeout: 10000 }).then(() => true).catch(() => false), "다시 30분 넘음 → 또 물음");
await o.locator('.ask [data-act="free"]').click();
ok(await until(o, () => !document.querySelector(".ask") && document.querySelector(".seg .sel")?.textContent.includes("빈자리 조금")), "「자리 생김 → 빈자리 조금」 → 빈자리 조금(보통), 판 닫힘");
ok((await own()).myShop.status === "보통" && (await own()).myShop.full === null, "서버: 보통, 다시 물을 것 없음", (await own()).myShop.full);
await post("clock", ROOM, { admin: R.admin, h: 22 });
await until(o, () => /할인 결제 금액의/.test(document.body.innerText));

// ⑥ 할인 멈추기: 3초 되돌리기(그사이 누르면 안 보냄) → 다시 멈추기 → 3초 뒤 멈춤
await o.locator('[data-act="pause"][data-on="1"]').click();
ok(/할인 중지하는 중/.test(await txt(o, ".offnow")) && await o.locator('.offnow [data-act="unhold"]').count() === 1, "멈추기 → 「할인 멈추는 중」·되돌리기", await txt(o, ".offnow"));
await look(o, "할인 멈추는 중");
await o.locator('.offnow [data-act="unhold"]').click();
await sleep(3500);
ok((await own()).myShop.paused === false || !(await own()).myShop.paused, "되돌리기 → 안 멈춤");
await o.locator('[data-act="pause"][data-on="1"]').click();
ok(await until(o, () => /할인 잠시 중지 · 이미 받은/.test(document.querySelector(".offnow")?.innerText || ""), null, 8000) && (await own()).myShop.paused, "3초 뒤 멈춤");
await o.locator('[data-act="pause"][data-on="0"]').click();
ok(await until(o, () => /할인 결제 금액의/.test(document.querySelector(".offnow")?.innerText || "")), "다시 열기는 바로");

// ⑦ #64 처음 보는 사람 시험: 「할인 멈추기」를 누르고 3초 안에 화면을 닫거나 다른 앱으로 가도 누른 대로 감(조용히 취소되지 않음)
await o.locator('[data-act="pause"][data-on="1"]').click();
await sleep(500);
await o.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
await sleep(800);
ok((await own()).myShop.paused, "멈추기 누르고 바로 다른 앱 → 서버 멈춤");
await post("pause", ROOM, { shop: SHOP, key: R.keys[SHOP], on: false });
const o2 = await ctx.newPage();
await o2.goto(`${BASE}/shop?r=${ROOM}&s=${SHOP}&k=${R.keys[SHOP]}`);
await o2.locator('[data-act="pause"][data-on="1"]').click();
await sleep(500);
await o2.close({ runBeforeUnload: true });
await sleep(800);
ok((await own()).myShop.paused, "멈추기 누르고 바로 탭 닫기 → 서버 멈춤");

ok(!errors.length, "브라우저 오류 없음", errors);
await browser.close();
console.log(`#63 사장님 화면 시험: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
