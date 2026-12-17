// 밤 시계 셋 브라우저 시험: 진행판 「보여 줄 밤」(9월 11일 다시 보기 · 어젯밤 · 지금 실제)을 누르면
//   서울시 판·손님·사장님 화면이 그 밤 서울 실시간 인구로 바뀌는지, 숫자가 넣은 자료로 손으로 셈한 값과 같은지,
//   자료가 모자라면 9월 11일로 보이고 진행판에 까닭이 뜨는지, 실시간 밤 그림 이름표가 선·다른 이름표·그림 밖에 닿지 않는지
// 쓰는 법: 내 컴퓨터 서버를 가짜 자료 넣기를 켜고 띄운 뒤(wrangler dev --var LOCAL_SEED:1)
//   node test/밤시계_화면시험.mjs [주소] [그림 폴더]  (또는 BASE=주소 node test/밤시계_화면시험.mjs [그림 폴더])
// 실제 서울 API·배포한 곳은 부르지 않음(자료는 지어낸 숫자, 주소는 127.0.0.1만)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
// 주소는 다른 화면 시험처럼 첫 인자로도 받음(node test/이 파일 http://127.0.0.1:8788 [그림 폴더]), 예전처럼 BASE=주소 + 첫 인자 그림 폴더도 됨
//   (주소를 첫 인자로 주면 그 주소를 그림 폴더로 여겨 「http:」 빈 폴더를 만들고 8787에 붙다 멈추던 것)
const URLARG = /^https?:\/\//.test(process.argv[2] || "");
const BASE = process.env.BASE || (URLARG ? process.argv[2] : "http://127.0.0.1:8787"), OUT = (URLARG ? process.argv[3] : process.argv[2]) || ""; // BASE=주소로 다른 내 서버(예: worktree 8788)
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const SHAPE = JSON.parse(fs.readFileSync(new URL("../src/shape.json", import.meta.url), "utf8"));
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

// ---------- 가짜 실시간 인구 넣기 ----------
const PL = { "홍대·합정": [["홍대 관광특구", 45000], ["홍대입구역(2호선)", 18000], ["합정역", 10000]], 강남역: [["강남역", 65000]], 잠실: [["잠실 관광특구", 41000]],
  신림: [["신림역", 7000]], "종로·을지로": [["종로·청계 관광특구", 35000]], 사당: [["사당역", 13000]], 이태원: [["이태원 관광특구", 8000]],
  성수: [["성수카페거리", 29000]], 신촌: [["신촌·이대역", 27000]], 건대입구: [["건대입구역", 23000]] };
const SEQ = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3];
const add = (d, k) => new Date(Date.parse(d + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);
const k0 = new Date(Date.now() + 9 * 3600e3), hNow = k0.getUTCHours();
const tonight = (hNow < 6 ? new Date(k0 - 864e5) : k0).toISOString().slice(0, 10), yday = add(tonight, -1);
const dowOf = (n) => new Date(n + "T00:00:00Z").getUTCDay(), wkOf = (n) => (dowOf(n) === 5 || dowOf(n) === 6 ? 1 : 0);
const noise = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return 0.94 + ((h % 1000) / 1000) * 0.12; }; // FNV 해시: 시각마다 ±6% 고르게 흔들림
// 같은 밤·장소·시면 언제 넣어도 같은 값(다시 돌려도 쌓인 자료와 어긋나지 않게)
const val = (area, place, base, night, h) => { let v = base * 0.8; for (const k of SEQ.slice(0, SEQ.indexOf(h))) v *= SHAPE.r[area][dowOf(night)][k]; return Math.round((v * noise(night + place + h)) / 10) * 10; };
const two = (n) => String(n).padStart(2, "0");
const rowsOf = (night, hours) => Object.entries(PL).flatMap(([area, ps]) => ps.flatMap(([place, base]) => hours.flatMap((h) => [0, 30].map((mi) => {
  const m = val(area, place, base, night, h);
  return { place, t: `${h < 6 ? add(night, 1) : night} ${two(h)}:${two(mi)}`, mn: m, mx: m, lvl: "보통", fc: [] };
}))));
async function seed(rows) {
  let n = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const r = await fetch(BASE + "/api/live/dev-rt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rows: rows.slice(i, i + 2000) }) });
    if (!r.ok) throw new Error("가짜 자료 넣기 안 됨(wrangler dev --var LOCAL_SEED:1로 띄웠는지 확인): " + r.status);
    n += (await r.json()).n;
  }
  return n;
}
// 평소 창(그 밤 앞 28밤)이 모두 차게 어젯밤 앞 28밤 + 어젯밤
let all = [];
for (let k = -28; k <= 0; k++) all = all.concat(rowsOf(add(yday, k), SEQ));
const got = await seed(all);
console.log(`가짜 자료 ${all.length}줄 중 새로 들어감 ${got}줄 · 어젯밤 ${yday} · 오늘 밤 ${tonight}`);
// 손으로 셈: 어젯밤 종로·을지로 시각별 실제와 평소(같은 요일 묶음 2밤 넘으면 그것만)
const exp = (area, h) => {
  const [[place, base]] = PL[area];
  const past = []; for (let k = -28; k <= -1; k++) past.push(add(yday, k));
  const same = past.filter((n) => wkOf(n) === wkOf(yday)), use = same.length >= 2 ? same : past;
  return { a: val(area, place, base, yday, h), b: use.reduce((t, n) => t + val(area, place, base, n, h), 0) / use.length, days: use.length };
};

// ---------- 브라우저 ----------
const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const shot = async (page, name) => { if (OUT) { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForFunction(() => !document.querySelector(".toast"), null, { timeout: 4000 }).catch(() => {}); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }); } };
const pc = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await pc.goto(BASE + "/demo");
await pc.waitForSelector('[data-act="open"]');
await pc.click('[data-act="open"]');
await pc.waitForURL(/\/demo\?r=\d{4}$/);
await pc.waitForSelector(".shop .qrb svg", { state: "attached" }); // #63 사장님 QR은 접힌 칸 안
// #63 보여 줄 밤 단추는 접힌 「설정」 칸 안: 발표자가 펼쳐서 고름
await pc.click("details.set summary");
await pc.waitForSelector('[data-act="mode"]');
const ROOM = new URL(pc.url()).searchParams.get("r");
const snap = async () => (await fetch(`${BASE}/api/live?r=${ROOM}`)).json();
const say = () => pc.$eval(".msay", (e) => e.innerText);
const pick = async (m, wait) => { await pc.click(`[data-act="mode"][data-m="${m}"]`); await pc.waitForFunction(([mm, w]) => document.querySelector(`[data-act="mode"][data-m="${mm}"]`)?.getAttribute("aria-pressed") === "true" && document.querySelector(".msay")?.innerText.includes(w), [m, wait], { timeout: 10000 }).catch(() => {}); };

// 1 처음: 9월 11일 다시 보기
ok("진행판: 보여 줄 밤 단추 셋", (await pc.$$('[data-act="mode"]')).length === 3);
ok("처음은 9월 11일(금) 다시 보기", (await pc.$eval('[data-act="mode"][aria-pressed="true"]', (b) => b.innerText)) === "9월 11일(금) 다시 보기");
ok("처음 줄: 생활인구", (await say()).includes("서울 생활인구로 지난 밤을 다시 봄"), await say());

// 2 어젯밤 다시 보기
await pick("yday", "서울 실시간 인구");
const s1 = await snap(), f1 = s1.fc, e22 = exp("종로·을지로", 22);
ok("어젯밤: 실시간 인구로 셈(방 → 기본 판에서 받음)", f1.src === "rt" && f1.mode === "yday" && f1.night === yday, { src: f1.src, night: f1.night, short: f1.short });
ok("어젯밤: 받은 마지막 시각 03:30", f1.got === "03:30", f1.got);
ok("어젯밤 22시 실제 = 넣은 값", f1.abs["종로·을지로"].a[3] === e22.a, [f1.abs["종로·을지로"].a[3], e22.a]);
ok("어젯밤 22시 평소 = 같은 요일 묶음 평균(손으로 셈)", Math.abs(f1.abs["종로·을지로"].b[3] - e22.b) <= 1 && f1.days === e22.days, [f1.abs["종로·을지로"].b[3], e22.b, f1.days, e22.days]);
ok("어젯밤 22시 % = 실제 ÷ 평소", f1.a[3] === Math.round((e22.a / Math.round(e22.b) - 1) * 100), [f1.a[3], e22.a / e22.b]);
const q = SHAPE.r["종로·을지로"][dowOf(yday)], e21 = exp("종로·을지로", 21);
ok("어젯밤 22시 1시간 전 = 21시 실제 × 비율", f1.abs["종로·을지로"].r[3] === Math.round(e21.a * q["21"]), [f1.abs["종로·을지로"].r[3], e21.a * q["21"]]);
ok("진행판 줄: 받은 시각·평소 몇 밤", (await say()).includes("마지막으로 받은 시각 03:30") && (await say()).includes(`평소 = 지난 ${e22.days}밤`), await say());
await shot(pc, "1_진행판_어젯밤");

const city = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await city.goto(`${BASE}/city?r=${ROOM}#today`);
await city.waitForSelector(".band h2");
const [, ym, yd] = yday.split("-").map(Number), yw = "일월화수목금토"[dowOf(yday)];
const nav = await city.$eval(".navr", (e) => e.innerText);
ok("서울시 판 머리: 어젯밤 다시 보기", nav.includes(`어젯밤 ${ym}월 ${yd}일(${yw}) 다시 보기 · 실시간 인구`) && nav.includes("시연 시각 22시"), nav);
const band = await city.$eval(".band h2", (e) => e.innerText), us = wkOf(yday) ? "평소 금·토 밤" : "평소 일~목 밤";
ok("서울시 판 띠: 23시 1시간 전 %와 평소 묶음", band.includes(`23시`) && band.includes(`${us}보다 ${f1.r[4] > 0 ? "+" : ""}${f1.r[4]}%`), band);
ok("순위 10곳 모두 %", (await city.$$eval(".rank .p", (xs) => xs.map((x) => x.innerText))).filter((t) => /%$/.test(t)).length === 10);
ok("출처: 실시간 도시데이터", (await city.$eval(".col .src", (e) => e.innerText)).includes("실시간 도시데이터"));
ok("그림 아래: 이 밤 예보 오차", (await city.$eval(".acc", (e) => e.innerText)).startsWith("이 밤 예보 오차("), await city.$eval(".acc", (e) => e.innerText));
// #38 실시간 밤 예보는 AI 모델이 아니라 지난 4주 같은 요일 변화로 셈: 범례·확인 창·진행판에 「AI」를 붙이지 않음
const leg = await city.$eval(".chleg", (e) => e.innerText);
ok("실시간 밤: 그림 범례에 AI 없음(AI 모델 예보 아님)", !/AI/.test(leg) && /1시간 전 예보/.test(leg) && /낮 12시 예보/.test(leg), leg);
ok("실시간 밤: 시연 관리자 화면 장면 1 「AI가 한 일」에 AI 모델 아님을 밝힘", (await pc.$eval(".say", (e) => e.innerText)).includes("1시간 뒤 예보는 서울시 실시간 인구 예측을 받아 씀"), await pc.$eval(".say", (e) => e.innerText));
// #63 이름표에 시각을 붙임(「22시 실제 7.4만」 「23시 예보 7.5만」), 그림 위 한 줄(.ann)은 따로
const labs = (await city.$$eval("svg[aria-label*='사람 수'] text:not(.ann)", (ts) => ts.map((t) => t.textContent))).filter((t) => /^(\d+시 실제|\d+시 예보|평소)/.test(t));
ok("그림: 실제·예보·평소 이름표", labs.length === 3 && labs.some((t) => /^\d+시 실제 /.test(t)) && labs.some((t) => /^\d+시 예보 /.test(t)) && labs.includes("평소"), labs);
await shot(city, "2_서울시판_어젯밤_1440");
// 작은 번화가(이태원 8천 명대) 눈금
await city.click('.rank [data-act="area"][data-a="이태원"]');
await city.waitForTimeout(200);
const ticks = await city.$$eval("svg[aria-label*='사람 수'] text[text-anchor='end']", (ts) => ts.map((t) => t.textContent));
ok("이태원: 눈금이 1만 아래로 잘게", ticks.some((t) => /^0\.\d$/.test(t)), ticks);
if (OUT) await (await city.$("#chart")).screenshot({ path: `${OUT}/3_그림_이태원.png` }); // 그림 폴더 없이 돌리면 안 찍음("/dev/null"은 그림 종류를 몰라 멈췄음)
await city.click('.rank [data-act="area"][data-a="종로·을지로"]');
// 보고서
await city.click('[data-act="jump"][data-t="report"]'); // 12/17 703231fe 서울시 화면 한 장(탭 대신 자리 단추)
await city.waitForSelector(".rep h2");
ok("보고서 머리: 어젯밤 날짜", (await city.$eval(".rep h2", (e) => e.innerText)).includes(`${ym}월 ${yd}일(${yw}) 밤 19시~22시`));
ok("보고서 첫 줄: 평소 묶음 말", (await city.$eval("#b3 .lead", (e) => e.innerText)).includes(`실제 인구 ${us}보다 `), await city.$eval("#b3 .lead", (e) => e.innerText)); // #63 두괄식 첫 줄
ok("보고서 출처: 실시간 도시데이터", (await city.$$eval(".rep .src", (es) => es.map((e) => e.innerText).join(" "))).includes("서울 실시간 도시데이터 인구")); // 성과 지표 표 아래 출처 줄이 먼저 나오므로 모두 봄
await city.click('[data-act="jump"][data-t="today"]');

// 손님 폰
const vis = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ko-KR" })).newPage();
await vis.goto(`${BASE}/?r=${ROOM}`);
await vis.waitForSelector(".hero h2");
const eb = await vis.$eval(".eyebrow", (e) => e.innerText);
// #118: 「실제 가게, 빈자리·할인은 시범 운영 가정」은 맨 위 줄에서 코스 칸 아래 작은 글로 옮김(손님 첫 카드 가림 줄임)
ok("손님: 어젯밤 다시 보기 한 줄", eb === `어젯밤 ${ym}월 ${yd}일(${yw}) 실제 자료로 다시 보기`, eb);
ok("손님: 시범 운영 가정 한 줄은 코스 칸 아래에", (await vis.$$eval(".sect .note", (xs) => xs.map((x) => x.innerText))).includes("실제 가게, 빈자리·할인은 시범 운영 가정"), await vis.$$eval(".sect .note", (xs) => xs.map((x) => x.innerText)));
const fr = await vis.$eval(".hero .fcrow", (e) => e.innerText); // 시안 A(12/14): % 숫자는 제목이 아니라 예보 줄 「평소보다 +n%」
ok("손님: 23시 예보 % = 서울시 판과 같음", fr.includes(`${Math.abs(f1.r[4])}%`), fr);
ok("손님: 실시간 밤 예보 이름에 AI 없음", /예보/.test(fr) && !/AI/.test(fr), fr);
ok("손님: 출처 실시간", (await vis.$eval(".fcinfo .src", (e) => e.innerText)).includes("실시간 도시데이터"));
await vis.click(".how summary");
ok("손님: 예보 설명에 평소 몇 밤", (await vis.$eval(".how", (e) => e.innerText)).includes(`지난 ${f1.days}밤`), await vis.$eval(".how", (e) => e.innerText));
await shot(vis, "4_손님_어젯밤_390");

// 사장님 18시 준비
await pc.click('[data-act="clock"][data-h="18"]');
await pc.waitForTimeout(600);
const ownUrl = await pc.$eval(".shop a", (a) => a.href);
const own = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ko-KR" })).newPage();
await own.goto(ownUrl);
await own.waitForSelector(".fc .fck", { timeout: 10000 }).catch(() => {});
const fck = await own.$eval(".fc .fck", (e) => e.innerText).catch(() => "");
const fch = await own.$eval(".fc .fch", (e) => e.innerText).catch(() => "");
ok("사장님: 어젯밤 낮 12시 예보", fck === `낮 12시 예보 · ${ym}월 ${yd}일(${yw})`, fck);
ok("사장님: 평소 묶음 말", fch.includes(us), fch);
ok("사장님: 출처 실시간", (await own.$$eval(".fc .fcl", (xs) => xs.map((x) => x.innerText).join(" "))).includes("실시간 도시데이터"));
await shot(own, "5_사장님_준비_어젯밤_390");
await pc.click('[data-act="clock"][data-h="22"]');
await pc.waitForTimeout(400);

// 3 실시간 밤 그림 이름표(10곳 × 22·0·1시 × 1440·390)
let bad = 0, total = 0;
for (const W of [1440, 390]) {
  const c = await (await browser.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 1 })).newPage();
  await c.goto(`${BASE}/city?r=${ROOM}#today`);
  await c.waitForSelector(".band h2");
  for (const h of [22, 0, 1]) {
    await pc.click(`[data-act="clock"][data-h="${h}"]`);
    await c.waitForFunction((hh) => document.querySelector(".navr")?.innerText.includes(`${hh}시`), h, { timeout: 8000 }).catch(() => {});
    await c.waitForTimeout(300);
    for (const a of Object.keys(PL)) {
      await c.click(`.rank [data-act="area"][data-a="${a}"]`);
      await c.waitForTimeout(50);
      const res = await c.evaluate(() => {
        const svg = [...document.querySelectorAll("svg")].find((s) => /사람 수/.test(s.getAttribute("aria-label") || ""));
        if (!svg) return { out: ["그림 없음"] };
        const texts = [...svg.querySelectorAll("text")].filter((t) => /^(\d+시 실제|\d+시 예보|낮 12시 예보|평소)/.test(t.textContent)); // #63 시각 붙은 이름표 + 그림 위 한 줄(.ann)도 겹침을 봄
        const paths = [...svg.querySelectorAll("path, line")].filter((p) => p.getAttribute("stroke") && !["#E3E5EA", "var(--lln)"].includes(p.getAttribute("stroke"))); // 눈금선은 뺌(12/16 #101)
        const out = [];
        for (const t of texts) {
          const b = t.getBBox();
          for (const p of paths) {
            const L = p.getTotalLength ? p.getTotalLength() : 0;
            for (let d = 0; d <= L; d += 2) { const q = p.getPointAtLength(d); if (q.x > b.x + 1 && q.x < b.x + b.width - 1 && q.y > b.y + 2 && q.y < b.y + b.height - 2) { out.push(t.textContent); break; } }
          }
          for (const u of texts) if (u !== t) { const k = u.getBBox(); if (k.x < b.x + b.width && b.x < k.x + k.width && k.y < b.y + b.height && b.y < k.y + k.height) out.push(t.textContent + "↔" + u.textContent); }
          const vb = svg.viewBox.baseVal; if (b.x < 0 || b.x + b.width > vb.width) out.push(t.textContent + " 그림 밖");
        }
        return { out: [...new Set(out)] };
      });
      total++;
      if (res.out.length) { bad++; console.log("  겹침", W, h + "시", a, res.out.join(", ")); if (OUT && bad < 6) await (await c.$("#chart")).screenshot({ path: `${OUT}/bad_${W}_${h}_${a}.png` }); }
    }
  }
}
ok(`실시간 밤 그림 ${total}장 이름표 겹침 0`, bad === 0, bad);
await pc.click('[data-act="clock"][data-h="22"]');

// 4 지금 실제: 오늘 밤 자료가 아직 없으면 9월 11일 + 까닭
await pick("live", "실시간 자료 모자람");
const s2 = await snap();
if (hNow >= 6 && hNow < 19) {
  // 오늘 낮 12시 자료가 아직 없을 때만(같은 서버로 두 번째 돌리면 앞서 넣은 자료가 남아 있음)
  if (s2.fc.src === "replay") {
  ok("지금 실제(낮 12시 전): 9월 11일 + 까닭", s2.fc.src === "replay" && s2.fc.mode === "live" && s2.fc.short === `${tonight.slice(5).replace("-", "/")} 밤 실시간 인구를 아직 못 받음`, s2.fc);
  ok("진행판: 까닭 줄(경고)", (await pc.$eval(".msay", (e) => e.className)).includes("warn") && (await say()).includes("9월 11일(금) 밤으로 보임"), await say());
  await city.waitForFunction(() => document.querySelector(".navr")?.innerText.includes("실시간 자료 모자람"), null, { timeout: 8000 }).catch(() => {});
  ok("서울시 판: 9월 11일 자료(실시간 자료 모자람)", (await city.$eval(".navr", (e) => e.innerText)).includes("9월 11일(금) 밤 자료(실시간 자료 모자람)"), await city.$eval(".navr", (e) => e.innerText));
  await shot(pc, "6_진행판_지금실제_모자람");
  // 오늘 낮 12시 자료가 들어오면(1분 안에 방이 새로 받음) 오늘 밤 미리 보기
  await seed(rowsOf(tonight, [12]));
  console.log("  오늘 낮 12시 자료 넣음, 방이 새로 받을 때까지 1분 기다림");
  await pc.waitForTimeout(61000);
  } else console.log("  (오늘 낮 12시 자료가 이미 있어 모자람 시험은 건너뜀, 새 서버로 돌리면 함)");
  await pc.click('[data-act="clock"][data-h="22"]'); // 아무 쓰기나 하면 방이 기본 판에서 새로 받음
  await pc.waitForFunction(() => document.querySelector(".msay")?.innerText.includes("19시 전이라"), null, { timeout: 10000 }).catch(() => {});
  const s3 = await snap();
  ok("지금 실제(낮): 오늘 밤 낮 12시 예보로 미리 봄", s3.fc.src === "rt" && s3.fc.night === tonight && s3.fc.a.every((x) => x === null) && s3.fc.n.every((x) => x !== null), { src: s3.fc.src, short: s3.fc.short, n: s3.fc.n });
  ok("진행판: 19시 전이라 시각 단추로 미리 봄, 단추 됨", (await say()).includes("19시 전이라 시각 단추로 오늘 밤을 미리 봄") && !(await pc.$eval('[data-act="clock"][data-h="0"]', (b) => b.disabled)), await say());
  await vis.waitForFunction(() => document.querySelector(".eyebrow")?.innerText.startsWith("지금 ·"), null, { timeout: 10000 }).catch(() => {});
  const [, tm, td] = tonight.split("-").map(Number), tw = "일월화수목금토"[dowOf(tonight)];
  ok("손님: 지금 한 줄", (await vis.$eval(".eyebrow", (e) => e.innerText)) === `지금 · ${tm}월 ${td}일(${tw}) 밤 서울 실시간 인구`, await vis.$eval(".eyebrow", (e) => e.innerText));
  ok("손님: 띠 숫자 모두 %(낮 12시 예보)", (await vis.$$eval(".strip .v", (xs) => xs.map((x) => x.innerText))).every((t) => /%$/.test(t)));
  await city.waitForFunction(() => document.querySelector(".navr")?.innerText.includes("지금 실제"), null, { timeout: 8000 }).catch(() => {});
  ok("서울시 판: 지금 실제 머리", (await city.$eval(".navr", (e) => e.innerText)).includes(`지금 실제 · ${tm}월 ${td}일(${tw}) 밤 실시간 인구 12:30 받음`), await city.$eval(".navr", (e) => e.innerText));
  ok("서울시 판: 실제 없으면 그림 아래 안내", (await city.$eval(".acc", (e) => e.innerText)).includes("19시부터"), await city.$eval(".acc", (e) => e.innerText));
  ok("서울시 판: 지금 실제면 자리 단추 「오늘 밤」·띠 「지금 할 일」", (await city.$eval('[data-act="jump"][data-t="today"]', (e) => e.innerText)) === "오늘 밤" && (await city.$eval(".band .k", (e) => e.innerText)).startsWith("지금 할 일"), await city.$eval(".band .k", (e) => e.innerText));
  ok("서울시 판: 실시간 밤은 동마다 못 나눔을 밝힘", (await city.$eval(".dong", (e) => e.innerText).catch(() => "")).includes("장소 하나"), await city.$eval(".dong", (e) => e.innerText).catch(() => "없음"));
  ok("서울시 판: 지금 실제면 범례 끝에 서울시 단계 참고(12/11)", (await city.$eval(".lnote", (e) => e.innerText)).includes("참고 서울시 지금 종로·을지로 보통("), await city.$eval(".lnote", (e) => e.innerText));
  const lb = await city.$$eval("svg[aria-label*='사람 수'] text", (ts) => ts.map((t) => t.textContent));
  ok("서울시 판: 낮에는 그림에 낮 12시 예보 선·이름표", lb.some((t) => /^낮 12시 예보 ([\d.]+만|[\d,]+명)$/.test(t)) && (await city.$eval(".chleg", (e) => e.innerText)).startsWith("낮 12시 예보"), lb.filter((t) => /예보|실제/.test(t)));
  await shot(city, "7_서울시판_지금실제_낮");
  await shot(vis, "8_손님_지금실제_낮_390");
} else console.log("  (낮 6~19시가 아니라 지금 실제 낮 시험은 건너뜀)");

// 5 9월 11일로 되돌림
await pick("replay", "서울 생활인구");
await city.waitForFunction(() => document.querySelector(".navr")?.innerText.includes("지난 9월 11일"), null, { timeout: 8000 }).catch(() => {});
ok("되돌림: 서울시 판 지난 9월 11일(금)", (await city.$eval(".navr", (e) => e.innerText)).includes("지난 9월 11일(금) 밤 자료"));
ok("되돌림: 9월 11일 밤엔 서울시 지금 단계 안 붙임", !(await city.$eval(".lnote", (e) => e.innerText)).includes("참고 서울시"));
ok("되돌림: 서울시 판 자리 단추 「다시 보는 밤」", (await city.$eval('[data-act="jump"][data-t="today"]', (e) => e.innerText)) === "다시 보는 밤");
ok("되돌림: 손님 시연 한 줄", (await vis.$eval(".eyebrow", (e) => e.innerText)).startsWith("시연 · 지난 9월 11일"));
ok("되돌림: 9월 11일은 저장된 AI 모델 예보라 손님 「AI 예보」", (await vis.$eval(".hero .fcrow", (e) => e.innerText)).includes("AI 예보"), await vis.$eval(".hero .fcrow", (e) => e.innerText));
ok("되돌림: 서울시 판 범례 「AI 1시간 전 예보」", (await city.$eval(".chleg", (e) => e.innerText).catch(() => "")).includes("AI 1시간 전 예보"), await city.$eval(".chleg", (e) => e.innerText).catch(() => "없음"));
ok("되돌림: 진행판 장면 1 「AI가 한 일」 예보", (await pc.$eval(".say", (e) => e.innerText)).includes("낮 12시·저녁 6시에 오늘 밤 붐빌 시간을 미리 예보"), await pc.$eval(".say", (e) => e.innerText));

await browser.close();
console.log(fail ? `밤 시계 화면 시험: ${pass}개 통과, ${fail}개 실패` : `밤 시계 화면 시험: ${pass}개 모두 통과`);
process.exit(fail ? 1 : 0);
