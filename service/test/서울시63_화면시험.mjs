// #63 서울시 판·진행판 시험: 진행판 손님 QR 자리와 발표 화면(F 키, 1920×1080), 서울시 판 숫자 ▲와 빛남, 방금 일어난 일 시각,
//   연결 끊김 띠, 받은 시각, 붐빔 단계 글자 색과 범례 한 줄, 오늘 밤과 일·월·년 통계 한 장(통계 숫자 = stats.json, 정책에 쓰는 곳, 건의 세 줄), 서울 야간경제 데이터 날짜 고르기
// 쓰는 법: 내 컴퓨터 서버(wrangler dev, 열쇠 없음)를 띄운 뒤 node test/서울시63_화면시험.mjs [주소=http://127.0.0.1:8787] [그림 폴더]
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
const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
async function page(opts, name) {
  const p = await (await browser.newContext({ locale: "ko-KR", ...opts })).newPage();
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource: net::ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  return p;
}
const shot = async (p, f) => { if (OUT) await p.screenshot({ path: `${OUT}/${f}.png` }); };
const txt = (p, s) => p.$eval(s, (e) => e.innerText.replace(/\s+/g, " ").trim()).catch(() => "");
const until = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
// 15px 아래 글·가로 넘침
async function look(p, name) {
  const r = await p.evaluate(() => {
    const small = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.textContent.trim(), el = n.parentElement;
      if (!t || !el) continue;
      const cs = getComputedStyle(el), bb = el.getBoundingClientRect();
      if (cs.visibility === "hidden" || cs.display === "none" || !bb.width) continue;
      // 그림(svg) 안 글은 보이는 크기로(viewBox·transform 배율을 곱함, 12/16 #101 진행판 골목 지도)
      const k = el instanceof SVGElement && el.getScreenCTM ? Math.abs(el.getScreenCTM()?.a || 1) : 1, px = Math.round(parseFloat(cs.fontSize) * k * 10) / 10;
      if (px < 15) small.add(`${px}px「${t.slice(0, 20)}」`);
    }
    return { small: [...small], over: document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth };
  });
  ok(r.small.length === 0, `${name}: 15px 아래 글 ${r.small.join(", ")}`);
  ok(r.over <= 0, `${name}: 가로 넘침 ${r.over}px`);
}

// 1) 진행판(1440×900): 방 열기 → 손님 QR은 오른쪽 위 300px 이상 늘 보임, 사장님 QR 8개는 접힌 칸 안
const pc = await page({ viewport: { width: 1440, height: 900 } }, "진행판");
await pc.goto(BASE + "/demo");
await pc.waitForSelector('[data-act="open"]');
ok(await pc.$eval(".cta", (e) => getComputedStyle(e).backgroundColor) === "rgb(157, 178, 255)" && await pc.$eval(".cta", (e) => getComputedStyle(e).color) === "rgb(11, 16, 32)", "방 열기 단추 대표 달빛 + 짙은 글(#63 점검 19, 12/16 #101 어두운 판)");
ok(await pc.evaluate(() => !document.querySelector('a[href="/before.html"], a[href="/before"]') && !!document.querySelector(".cta")), "지난 판(/before) 링크는 화면에 없음(12/16 기획자 지시, 주소만 남김)");
await pc.click('[data-act="open"]');
await pc.waitForURL(/\/demo\?r=\d{4}$/);
const ROOM = new URL(pc.url()).searchParams.get("r");
await pc.waitForSelector(".qrp .qrb svg");
const R = await pc.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.demo." + r)), ROOM);
console.log("방", ROOM);
const q0 = await pc.evaluate(() => { const b = document.querySelector(".qrp .qrb").getBoundingClientRect(), u = document.querySelector(".qrp .url"); return { w: Math.round(b.width), bottom: Math.round(b.bottom), right: Math.round(b.right), h: innerHeight, W: innerWidth, title: document.querySelector(".qrp h3").innerText, url: u.innerText, urlF: parseFloat(getComputedStyle(u).fontSize), svg: document.querySelector(".qrp .qrb svg").getAttribute("aria-label") || "" }; });
ok(q0.w >= 300 && q0.bottom <= q0.h && q0.right > q0.W / 2 && q0.title === "직접 써 보기 · 내 폰으로 찍기" && q0.url === `${new URL(BASE).host}/?r=${ROOM}` && q0.urlF >= 24, `손님 QR 300px 이상·첫 화면 오른쪽·짧은 주소 24px ${JSON.stringify(q0)}`);
const NALLEY = (await (await fetch(`${BASE}/shops.json`)).json()).shops.filter((s) => s.street === "골목").length; // #121 골목 가게 47곳
ok(await pc.evaluate((n) => !document.querySelector("details.own").open && document.querySelectorAll("details.own .shop").length === n && [...document.querySelectorAll(".shop .qrb svg")].every((s) => !s.checkVisibility()), NALLEY),"사장님 QR 모두 「사장님 앱 연결(발표 전)」 접힌 칸 안, 처음엔 안 보임");
ok((await txt(pc, "details.own summary")) === `사장님 앱 연결(발표 전) · 골목 가게 ${NALLEY}곳`, `사장님 칸 이름 ${await txt(pc, "details.own summary")}`);
// 시각은 네모 칸 한 줄(장면 알약과 모양이 다름), 처음 상태로·새 방은 맨 아래 오른쪽 따로
ok(await pc.evaluate(() => { const s = document.querySelector(".steps button"), c = document.querySelector(".clk button"); return parseFloat(getComputedStyle(s).borderRadius) >= 20 && parseFloat(getComputedStyle(c).borderRadius) === 0; }), "장면 단추는 알약, 시각 단추는 네모 칸");
ok(await pc.evaluate(() => { const t = document.querySelector(".tail").getBoundingClientRect(), l = document.querySelector('[data-act="lang"]').getBoundingClientRect(); return t.top - l.bottom > 300; }), "처음 상태로·새 방은 언어 단추에서 멀리 맨 아래");
await look(pc, "진행판 1440");
await shot(pc, "d_진행판_1440");

// 2) 서울시 판(1440×900, 방 연 PC): 받은 시각·연결 상태, 단계 글자 색·범례 한 줄
const city = await pc.context().newPage();
city.on("pageerror", (e) => errors.push(`서울시 판: ${e.message}`));
await city.setViewportSize({ width: 1440, height: 900 });
await city.goto(`${BASE}/city?r=${ROOM}#today`);
await city.waitForSelector(".band h2");
ok(await until(city, () => /받은 (?:실제 )?시각 \d\d:\d\d:\d\d · (실시간 연결|10초마다 읽는 중)/.test((document.querySelector(".navr")?.innerText || "").replace(/\s+/g, " "))),`머리줄 받은 시각·연결 상태 ${await txt(city, ".navr")}`);
ok(/^지난 9월 11일\(금\) 밤 자료 · 시연 시각 22시/.test(await txt(city, ".navr")), `머리줄 어느 밤 자료인지 ${await txt(city, ".navr")}`);
const lvc = await city.evaluate(() => [...document.querySelectorAll(".leg .cw .t, .rank .cw .t")].map((e) => getComputedStyle(e).color));
ok(lvc.length >= 14 && lvc.every((c) => c === "rgb(242, 243, 247)") /* 12/16 #101 어두운 판: 글 1 색 --t1 */, `단계 이름 글자는 글 1 색(상태 색은 막대·점에만) ${[...new Set(lvc)].join(",")}`);
ok((await txt(city, ".lnote")) === "단계는 평소 대비 기준, 서울시 실시간 혼잡도(여유·보통·약간 붐빔·붐빔, 사람 수 기준)와 다름", `범례 끝 한 줄 ${await txt(city, ".lnote")}`);
// 예보와 실제 그림(#63 점검 17): 제목이 해석 문장, 눈금 0·5·10·15·20, 세로축 위 「만 명」, 1시간 전 예보 범위 띠
ok(/^종로·을지로 22시 실제 [\d.]+만 명, 평소 금요일보다 \+\d+%$/.test(await txt(city, ".sh.ch h3")) && /1시간 전 예보\(\+\d+%\)(와 거의 같음|보다 실제가 \d+%p (많음|적음))$/.test(await txt(city, ".sh.ch .sub")), `그림 제목 해석 문장 ${await txt(city, ".sh.ch")}`);
const ax = await city.$$eval("#chart svg text", (xs) => xs.map((x) => x.textContent));
ok(["0", "5", "10", "15", "20"].every((v) => ax.includes(v)) && ax.includes("만 명") && await city.locator("#chart .eband").count() === 1 && /옅은 띠: 1시간 전 예보 평균 오차 ±[\d.]+%/.test(await txt(city, ".chleg")), `눈금 0~20·만 명·범위 띠 ${ax.join(",")}`);

// 3) 손님 계산 하나 → 서울시 판 숫자 ▲와 빛남, 방금 일어난 일에 시각
const post = async (name, body) => (await fetch(`${BASE}/api/live/${name}?r=${ROOM}`, { method: "POST", body: JSON.stringify(body) })).json();
const own = await page({ viewport: { width: 390, height: 844 } }, "사장님");
// 손님 2명 티켓 → 그 가게 계산대 번호 → 38,000원 계산(사장님 화면의 계산대 번호를 읽어 씀)
async function payOne() {
  const snap = await (await fetch(`${BASE}/api/live?r=${ROOM}`)).json();
  const free = snap.shops.find((s) => s.status === "여유" && s.offer > 0 && snap.cp.per[s.id].left > 0);
  const t = await post("ticket", { people: 2, stops: [free.id], lang: "ko" });
  await own.goto(`${BASE}/shop?r=${ROOM}&s=${free.id}&k=${R.keys[free.id]}`);
  await own.waitForSelector(".code");
  const code = (await own.locator(".code").textContent()).replace(/\D/g, "");
  const ck = await post("check", { ticket: t.ticket.id, code: `${free.id}.${code}` });
  const pay = await post("pay", { ticket: t.ticket.id, hold: ck.hold, amount: 38000 });
  return ck.ok !== false && pay.ok !== false;
}
const before = await txt(city, ".nums");
ok(await payOne(), "계산 하나");
ok(await until(city, () => document.querySelectorAll(".nums .up").length >= 2), `계산 뒤 서울시 판 숫자에 ▲ ${before} → ${await txt(city, ".nums")}`);
const up = await city.evaluate(() => [...document.querySelectorAll(".nums > div")].map((d) => ({ l: d.querySelector(".l")?.textContent, up: d.querySelector(".up")?.textContent || "", hot: d.classList.contains("hot"), anim: getComputedStyle(d).animationName })));
ok(up.find((x) => x.l === "골목 가게로 간 비율")?.up === "▲1팀" && up.find((x) => x.l === "골목 쿠폰 사용")?.up === "▲1장" && up.find((x) => x.l === "할인 금액")?.up.startsWith("▲"), `▲1팀 · ▲1장 · 할인 ▲ ${JSON.stringify(up)}`);
ok(await city.evaluate(() => [...document.querySelectorAll(".nums > div")].every((d) => { const c = d.getBoundingClientRect(), u = d.querySelector(".up")?.getBoundingClientRect(); return !u || u.right <= c.right + 0.5; })), "▲가 옆 칸으로 넘치지 않음(1440)");
ok(up.filter((x) => x.hot).every((x) => x.anim === "hot") && up.some((x) => x.hot) && !up.find((x) => x.l === "택시 합승")?.hot, `오른 칸만 0.3초 빛남 ${JSON.stringify(up)}`);
ok(/골목 가게로 간 비율 100 ?% ?▲1팀 코스 받은 1팀\(2명\) 중 1팀 계산/.test(await txt(city, ".nums")), `골목으로 간 비율 100% · 코스 받은 1팀 중 1팀 ${await txt(city, ".nums")}`);
const ev = await city.$$eval(".evs li", (xs) => xs.map((x) => ({ t: x.querySelector("b")?.textContent, ag: x.querySelector(".ag")?.textContent })));
ok(ev.length >= 1 && ev.length <= 3 && ev.every((e) => /^22:\d\d$/.test(e.t) && /전$|방금/.test(e.ag)), `방금 일어난 일: 시연 시계 시각 22:MM + 「N분 전」, 3줄 안 ${JSON.stringify(ev)}`);
ok(await city.evaluate(() => { const m = document.querySelector(".mapc .map").getBoundingClientRect(), c = document.getElementById("chart").getBoundingClientRect(), n = document.querySelector(".now").getBoundingClientRect(); return m.top < innerHeight && c.top < innerHeight && n.top > m.top; }), "10곳 예보 지도·그래프가 1440×900 첫 화면에 보이고, 숫자 칸은 그 아래");
await look(city, "서울시 판 계산 뒤");
await shot(city, "c_서울시판_오름");
// 움직임 줄이기 설정이면 빛남 없이 ▲만
const calm = await page({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, "서울시 판 움직임 줄임");
await calm.goto(`${BASE}/city?r=${ROOM}#today`);
await calm.waitForSelector(".nums");
await calm.waitForTimeout(500);
ok(await payOne(), "계산 둘째");
ok(await until(calm, () => document.querySelectorAll(".nums .hot").length > 0 && document.querySelectorAll(".nums .up").length > 0), "움직임 줄임 화면도 오른 칸에 ▲");
ok(await calm.evaluate(() => [...document.querySelectorAll(".nums .hot")].every((d) => getComputedStyle(d).animationName === "none")), "움직임 줄이기 설정이면 빛남 없음");
await calm.context().close();
await post("crowd", { admin: R.admin }); // 가상 손님 3팀까지 넣은 방

// 4) 연결 끊김 → 맨 위 회색 띠 「연결 끊김, HH:MM 기준 숫자, 다시 잇는 중」 → 다시 이어지면 사라짐
const other = await page({ viewport: { width: 1440, height: 900 } }, "서울시 판 다른 기기");
await other.goto(`${BASE}/city?r=${ROOM}#today`);
await other.waitForSelector(".band h2");
await other.context().setOffline(true);
ok(await until(other, () => !!document.querySelector(".down"), null, 20000), "오프라인 → 연결 끊김 띠");
ok(/^연결 끊김, \d\d:\d\d 기준 숫자, 다시 잇는 중$/.test(await txt(other, ".down")) && /연결 끊김$/.test(await txt(other, ".navr")), `끊김 띠 글·머리줄 ${await txt(other, ".down")} | ${await txt(other, ".navr")}`);
ok(await other.evaluate(() => document.querySelector(".down").getBoundingClientRect().top < 160), "끊김 띠는 맨 위");
await shot(other, "c_서울시판_연결끊김");
await other.context().setOffline(false);
ok(await until(other, () => !document.querySelector(".down"), null, 25000), "다시 이어지면 끊김 띠 사라짐");
await other.context().close();

// 5) 한 장: 위 오늘 밤, 바로 아래 일·월·년 통계(발달상권 10곳 밤 인구), 탭 없음
ok(await city.evaluate(() => !document.querySelector('[role="tab"]') && !!document.querySelector("#top1 .band") && !!document.querySelector("#top1 + #stats.sts") && !document.querySelector("#rep")), "한 장: 위 오늘 밤, 바로 아래 일·월·년 통계, 탭·보고서 없음");
ok(await city.evaluate(() => [...document.querySelectorAll(".tabs2 [data-act=jump]")].map((b) => b.dataset.t).join() === "today,stats" && !document.querySelector('.tabs2 a[href="/ai#seoul"]')), `둘째 줄: 자리 단추 둘(오늘 밤·통계), 예보 정확도 링크 없음 ${await txt(city, ".tabs2")}`);
await city.click('[data-act="jump"][data-t="stats"]');
await city.waitForSelector("#stats .stiles");
ok(await until(city, () => { const r = document.getElementById("stats").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }), "「일·월·년 통계」 단추 → 통계 자리가 화면 위쪽으로");
// 통계 숫자 = /stats.json을 같은 셈으로(밤 평균 = 그 달 밤마다 값의 평균, 10명 단위)
const SJ = await (await fetch(`${BASE}/stats.json`)).json();
const [ty, tm] = SJ.to.split("-").map(Number), t0 = Date.parse(SJ.from + "T00:00:00Z"), ix = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - t0) / 864e5);
const avgOf = (a, f, e) => { const xs = SJ.areas[a].n.slice(f, e + 1).filter((v) => v != null); return xs.reduce((t, v) => t + v, 0) / xs.length * SJ.unit; };
const manOf = (x) => (x >= 1e4 ? (x / 1e4).toFixed(1) + "만" : Math.round(x / 100) * 100 + "");
const last = Math.min(ix(ty, tm + 1, 1) - 1, SJ.areas["종로·을지로"].n.length - 1);
ok(Object.keys(SJ.areas).length === 10 && SJ.from === "2017-01-01", `통계 자료: 10곳, 2017-01-01부터 ${SJ.from}~${SJ.to}`);
ok(await city.locator('select[data-ch="sta"] option').count() === 11 && await city.$eval('select[data-ch="sta"] option', (e) => e.value) === "발달상권 10곳 합" && await city.$eval('select[data-ch="sta"]', (e) => e.value) === "종로·을지로", "동네 고르기 10곳 합 + 10곳, 처음은 시범 동네");
ok(await city.locator('select[data-ch="stym"] option').count() === (ty - 2017) * 12 + tm, `달 고르기: 2017년 1월부터 ${ty}년 ${tm}월까지`);
// 첫 화면 달(stats.js firstYm): 마지막 달(자료 덜 참)이 아니라 시범 동네 자료가 다 찼고 붐빈 밤이 있는 가장 최근 달
const [dy, dm] = (await city.$eval('select[data-ch="stym"]', (e) => e.value)).split("-").map(Number), dLast = ix(dy, dm + 1, 1) - 1;
ok(SJ.areas["종로·을지로"].n.slice(ix(dy, dm, 1), dLast + 1).every((v) => v != null) && !/^0/.test(await txt(city, "#stats .stiles > div:nth-child(3) .v")), `첫 화면 달 ${dy}년 ${dm}월: 자료 다 참·붐빈 밤 있음 ${await txt(city, "#stats .stiles > div:nth-child(3)")}`);
const t1 = await txt(city, "#stats .stiles > div:first-child .v");
ok(t1 === manOf(avgOf("종로·을지로", ix(dy, dm, 1), dLast)) + "명", `일별 첫 칸 밤 평균 인구 = stats.json 셈 ${t1} / ${manOf(avgOf("종로·을지로", ix(dy, dm, 1), dLast))}명`);
ok(await city.locator("#stats .cols .cl").count() === dLast - ix(dy, dm, 1) + 1, `일별 막대 = 그 달 밤 수 ${await city.locator("#stats .cols .cl").count()}`);
ok(await city.locator("#stats .stiles > div").count() === 4 && /전년 같은 기간 대비/.test(await txt(city, "#stats .stiles")) && /붐빈 밤/.test(await txt(city, "#stats .stiles")), "숫자 칸 넷(밤 평균·전년 대비·붐빈 밤·가장 붐빈 밤)");
ok(await city.locator("#stats .s10 tbody tr").count() === 11 && (await txt(city, "#stats .s10 tr.me td:first-child")) === "종로·을지로" && (await txt(city, "#stats .s10 tr.tot td:first-child")) === "발달상권 10곳 합", "10곳 표 + 맨 아래 합계 줄, 고른 동네 줄 강조");
const pol = await city.$$eval("#stats .pol li", (xs) => xs.map((x) => x.querySelector("b").textContent));
ok(pol.join() === "붐빈 밤 · 가장 붐빈 밤,늦은 밤(0~3시) 인구,전년 같은 기간 대비", `정책에 쓰는 곳 세 줄 ${pol.join()}`);
// 월별: 다 찬 마지막 해 12달, 2017~2022년 고르면 옅은 막대
await city.click('[data-act="stm"][data-m="month"]');
// 월별 첫 해 = 일별 첫 화면 달의 해(마지막 해면 자료 있는 달까지)
const y0 = dy, nM = y0 === ty ? tm : 12;
ok(await until(city, (n) => document.querySelectorAll("#stats .cols .cl").length === n, nM), `월별: ${nM}달 막대`);
const m1 = await txt(city, "#stats .stiles > div:first-child .v");
ok(m1 === manOf(avgOf("종로·을지로", ix(y0, 1, 1), Math.min(ix(y0 + 1, 1, 1) - 1, SJ.areas["종로·을지로"].n.length - 1))) + "명", `월별 첫 칸 = ${y0}년 밤 평균 ${m1}`);
await city.selectOption('select[data-ch="sty"]', "2019");
ok(await until(city, () => document.querySelectorAll("#stats .cols .b.old").length === 12), "2019년 월별 막대는 옛 자료라 옅게");
// 연도별: 2017~마지막 해, 막대를 누르면 그해 표
await city.click('[data-act="stm"][data-m="year"]');
ok(await until(city, (n) => document.querySelectorAll("#stats .cols .cl").length === n, ty - 2017 + 1), `연도별: ${ty - 2017 + 1}해 막대`);
await city.click('#stats button[data-act="sty"][data-y="2024"]');
ok(await until(city, () => /발달상권 10곳 · 2024년/.test(document.querySelector("#stats").innerText)), "연도 막대 누르면 그해 10곳 표");
await city.selectOption('select[data-ch="sta"]', "성수");
ok(await until(city, () => document.querySelector("#stats .s10 tr.me td")?.innerText.trim() === "성수" && /^성수 · /.test(document.querySelector("#stats .stt").innerText)), "동네 바꾸면 제목·표 강조가 그 동네");
await look(city, "서울시 판 통계");
await shot(city, "c_서울시판_통계");
// 건의 세 줄(시연 밤 자료, /api/advice)
const adv = await city.$$eval("#stats .adv li", (xs) => xs.map((x) => ({ tg: x.querySelector(".tg")?.textContent, src: x.querySelector("small")?.textContent || "", t: x.querySelector("p")?.firstChild?.textContent || "" })));
ok(adv.length === 3 && adv.map((x) => x.tg).join() === "올빼미버스(심야버스),행사 분산,소음", `건의 세 줄 ${JSON.stringify(adv.map((x) => x.tg))}`);
ok(/^새벽 1시대 종로·을지로에서 은평구 약 130명, 동대문구 약 120명 귀가 예보 → /.test(adv[0]?.t) && /^택시 합승 신청 \d+명\(시연용\) · 수도권 생활이동\(OA-22300\)/.test(adv[0]?.src), `건의 ① 심야버스 ${JSON.stringify(adv[0])}`);
ok(/^다음 금요일 .+ 대비: 지난밤 이 시각 평소보다 최대 \+\d+%, 가장 붐빈 .+ \d+시 \+\d+%일 때 같은 시각 .+은 [+-]\d+% → 그 시각 골목 가게 \d+곳에 미리 할인 제안$/.test(adv[1]?.t) && /OA-23016/.test(adv[1]?.src), `건의 ② 행사 분산 ${JSON.stringify(adv[1])}`);
ok(/^0~2시 평소보다 10% 넘게 붐빈 (「동 하나 × 1시간」 \d+칸\(.+\) → 그 동 골목상권에는 늦은 밤 보내는 인원 줄임|동 없음 → 늦은 밤 보내는 인원 그대로)$/.test(adv[2]?.t) && /OA-23016/.test(adv[2]?.src), `건의 ③ 소음 ${JSON.stringify(adv[2])}`);
const api = await (await fetch(`${BASE}/api/advice?night=2026-09-11`)).json();
ok(adv[0]?.t.includes(`${api.bus.list[0].도착} 약 ${Math.round(api.bus.list[0].예보 / 10) * 10}명`), "건의 ① 숫자 = 서버 /api/advice 귀가 예보");
ok(!/심사위원|기획안|이 시연|배점|이 방 지금까지/.test(await txt(city, "#stats")), "통계에 대회 말 없음");
// 서울 야간경제 데이터: 일별 막대의 점 있는 밤을 누르면 그 밤 시각마다 예보와 실제, 「시연 밤으로」 단추로 돌아감
await city.click('[data-act="stm"][data-m="day"]');
await city.selectOption('select[data-ch="stym"]', "2026-10");
await city.selectOption('select[data-ch="sta"]', "종로·을지로");
const pk = city.locator('#stats button[data-act="pick"]');
ok(await pk.count() >= 4, `10월 일별: 점 있는 밤(예보·실제 있는 밤) ${await pk.count()}개`);
const pn = await pk.first().getAttribute("data-n");
await pk.first().click();
ok(await until(city, () => !!document.querySelector(".band.past") && scrollY < 200), `점 있는 밤 누름 → 맨 위 지난 밤 데이터(${pn})`);
ok(/^서울 야간경제 데이터 · \d+월 \d+일\(.\) 밤/.test(await txt(city, ".band.past .k")) && (await txt(city, ".npb")).includes(`${+pn.slice(5, 7)}월 ${+pn.slice(8)}일`), `지난 밤 띠 ${await txt(city, ".band.past .k")} / 날짜 단추 ${await txt(city, ".npb")}`);
ok(await city.locator(".hrs button").count() === 9 && await city.locator('.hrs button[aria-pressed="true"]').count() === 1 && await city.locator("#chart svg").count() === 1, "시각 칩 9개(하나 눌림), 그 밤 그래프");
await city.click('.hrs button[data-i="0"]');
ok(await until(city, () => /^19시 실제 붐빔/.test(document.querySelector(".mapc .sh h3")?.innerText || "")), "시각 칩 19시 → 지도 19시 실제");
ok(/쿠폰·택시 합승·구청 할인 제안 기록은 시연 밤/.test(await txt(city, ".pnote")), "지난 밤엔 쿠폰 기록이 시연 밤 화면에 있다는 줄");
await shot(city, "c_서울시판_지난밤");
await city.click('[data-act="unpick"]');
ok(await until(city, () => !document.querySelector(".band.past") && !!document.querySelector("#top1 .band")), "「시연 밤으로」 → 시연 밤 화면");
await city.click('[data-act="cal"]');
await city.click('[data-act="calm"][data-m="2026-08"]');
await city.click('.cal [data-n="2026-08-14"]');
ok(await until(city, () => /8월 14일/.test(document.querySelector(".band.past .k")?.innerText || "") && !document.querySelector(".cal")), "날짜 고르기 달력에서 8월 14일(달력 닫힘)");
await city.click('[data-act="cal"]');
await city.click('.cal .qk[data-act="unpick"]');
ok(await until(city, () => !document.querySelector(".band.past")), "달력의 「시연 밤」 단추로 시연 밤 화면");

// 6) 주소 #stats(옛 #report)면 처음부터 통계 자리, # 없으면 맨 위(오늘 밤), 옛 주소 #acc(예보 정확도 탭)는 AI 검증 결과로
for (const [hash, want] of [["#stats", "stats"], ["#report", "stats"], ["", "top"]]) {
  const p = await page({ viewport: { width: 1440, height: 900 } }, "서울시 판 " + want);
  await p.goto(`${BASE}/city?r=${ROOM}${hash}`);
  await p.waitForSelector("#stats .stiles");
  const at = await until(p, (w) => { const r = document.getElementById("stats").getBoundingClientRect(); return w === "stats" ? r.top >= 0 && r.top < innerHeight / 2 : scrollY === 0 && !!document.querySelector("#top1 .band"); }, want);
  ok(at, `주소 ${hash || "(# 없음)"} → ${want === "stats" ? "통계 자리" : "맨 위 오늘 밤"}`);
  await p.context().close();
}
{
  const p = await page({ viewport: { width: 1440, height: 900 } }, "서울시 판 옛 주소");
  await p.goto(`${BASE}/city?r=${ROOM}#acc`);
  ok(await p.waitForURL(/\/ai#seoul$/, { timeout: 10000 }).then(() => true).catch(() => false), `옛 주소 #acc → AI 검증 결과(/ai#seoul) ${p.url()}`);
  await p.context().close();
}

// 6b) 18시 사장님 준비: 제안할 가게가 0곳이어도 「할인 모두 열림」이 아니라 사장님이 고르는 중(#63 검토)
await post("clock", { h: 18, admin: R.admin });
await city.goto(`${BASE}/city?r=${ROOM}#today`);
ok(await until(city, () => /사장님들이 오늘 할인을 고르는 중/.test(document.querySelector(".band")?.innerText || "")), `준비 때 할 일 칸 ${await txt(city, ".band .sent")}`);
ok(!/모두 열림/.test(await txt(city, ".band")), `준비 때 「모두 열림」 없음 ${await txt(city, ".band")}`);
await post("clock", { h: 22, admin: R.admin });
ok(await until(city, () => !/고르는 중/.test(document.querySelector(".band")?.innerText || "")), "22시로 넘기면 고르는 중 사라짐");

// 7) 발표 화면 1920×1080(프로젝터): 내리지 않고 한 화면, 장면 제목·세 줄·숫자·손님 QR만
await pc.bringToFront();
await pc.setViewportSize({ width: 1920, height: 1080 });
await pc.keyboard.press("f");
ok(await until(pc, () => document.body.classList.contains("pres")), "F 키 → 발표 화면");
const pz = await pc.evaluate(() => { const q = document.querySelector(".qrp .qrb").getBoundingClientRect(); return { qw: Math.round(q.width), fit: document.scrollingElement.scrollHeight <= innerHeight, big: document.querySelector(".say .big").innerText, bigF: parseFloat(getComputedStyle(document.querySelector(".say .big")).fontSize), btn: [...document.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().height && !b.classList.contains("pexit")).length }; });
ok(pz.qw >= 400 && pz.fit && pz.bigF >= 72 && /^경보 정확도 \d+%$/.test(pz.big) && pz.btn === 0, `1920 발표 화면: QR 400px 이상·한 화면·「경보 정확도 89%」 72px(12/16 20:36)·조작 단추 없음 ${JSON.stringify(pz)}`);
await look(pc, "발표 화면 1920");
await shot(pc, "d_발표화면_1920");
await pc.keyboard.press("2");
ok(await until(pc, () => /직접 써 보기/.test(document.querySelector(".sct")?.textContent || "")), "발표 화면 2 키 → 장면 2");
ok(/^76,000원$/.test(await txt(pc, ".say .big")) && /쿠폰 사용 2건/.test(await txt(pc, ".say .gt")), `장면 2 좋은 점 숫자 = 방 기록 매출(38,000원 두 번) ${await txt(pc, ".say .good")}`);
// 입력 칸·단축키 조합에서는 안 바뀜
await pc.keyboard.press("Control+f").catch(() => {});
ok(await pc.evaluate(() => document.body.classList.contains("pres")), "Ctrl+F는 발표 화면을 끄지 않음");
await pc.keyboard.press("Escape");
ok(await until(pc, () => !document.body.classList.contains("pres")), "Esc → 발표자 판");
await pc.keyboard.press("3");
ok(await pc.getAttribute('[data-act="scene"][data-n="2"]', "aria-pressed") === "true", "발표 화면이 아닐 땐 숫자 키로 장면이 안 바뀜");
await look(pc, "진행판 1920");
await shot(pc, "d_진행판_1920");

// #64: 같은 시각·같은 인원·같은 코스 티켓 두 팀은 방금 일어난 일 한 줄 「· 2팀」(두 줄이 똑같이 겹쳐 보이지 않게)
{
  const R2 = await (await fetch(`${BASE}/api/live/room`, { method: "POST", body: "{}" })).json();
  const p2 = async (name, body) => (await fetch(`${BASE}/api/live/${name}?r=${R2.room}`, { method: "POST", body: JSON.stringify(body) })).json();
  const s2 = await (await fetch(`${BASE}/api/live?r=${R2.room}`)).json();
  const two = s2.shops.filter((s) => s.status !== "만석").slice(0, 2).map((s) => s.id);
  const a = await p2("ticket", { people: 2, stops: two, lang: "ko" }), b = await p2("ticket", { people: 2, stops: two, lang: "ko" });
  const c2 = await page({ viewport: { width: 1440, height: 900 } }, "서울시 판 같은 일");
  await c2.goto(`${BASE}/city?r=${R2.room}#today`);
  await c2.waitForSelector(".evs li");
  const li = await c2.$$eval(".evs li", (xs) => xs.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  ok(!!a.ticket && !!b.ticket && li.length === 1 && /· 2팀/.test(li[0]), `같은 티켓 두 팀 → 한 줄 「· 2팀」 ${JSON.stringify(li)}`);
  const vis = await c2.$eval(".evs li", (x) => { const n = x.querySelector(".n"), tx = x.querySelector(".tx"); if (!n) return "없음"; const r = n.getBoundingClientRect(), t = tx.getBoundingClientRect(); return r.width > 10 && r.right <= t.right + 1 && n.innerText.trim() === "· 2팀" ? "보임" : `가림 ${r.right}/${t.right}`; });
  ok(vis === "보임", `「· 2팀」이 말줄임에 가리지 않고 보임 ${vis}`);
  for (const w of [1024, 768]) { await c2.setViewportSize({ width: w, height: 900 }); await c2.waitForTimeout(150); const v = await c2.$eval(".evs li .n", (n) => { const r = n.getBoundingClientRect(), t = n.closest(".tx").getBoundingClientRect(); return r.width > 10 && r.right <= t.right + 1; }); ok(v, `${w}px 폭에서도 「· 2팀」 보임`); }
}
ok(errors.length === 0, `브라우저 오류 ${errors.join(" | ")}`);
console.log(errors.length ? errors.join("\n") : "브라우저 오류 없음");
await browser.close();
console.log(`서울시 판·진행판 #63 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
