// 녹화본 만들기(앱설계 13절 「녹화본 3분·60초」, 시연이 30초 넘게 멈추면 말없이 트는 보험)
// 로컬 시험 서버(wrangler dev, LOCAL_SEED)에서 새 방을 열고 장면 셋을 차례로 누르며
// 심사위원 폰·사장님 폰·서울시 판을 따로 찍은 뒤 ffmpeg로 1920×1080 한 화면에 합침
// 장면 글은 진행판의 「볼 것 · AI가 한 일 · 좋은 점」을 그대로 읽어 씀(두 곳 말이 어긋나지 않게)
// 쓰는 법: node tools/녹화본_만들기.mjs <내보낼 폴더> [3분|60초] [주소, 기본 http://127.0.0.1:8787]
// 배포된 곳에는 쓰지 않음(방을 새로 열고 쿠폰을 쓰는 POST가 생김), 마지막 깨끗한 판은 AI를 켠 뒤 다시 찍음
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)("playwright");

const [OUT, PACE = "3분", BASE = "http://127.0.0.1:8787"] = process.argv.slice(2);
if (!OUT) { console.error("쓰는 법: node tools/녹화본_만들기.mjs <폴더> [3분|60초] [주소]"); process.exit(2); }
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(BASE)) { console.error("로컬 시험 서버에서만 찍어요(배포된 곳에 POST 안 함)"); process.exit(2); }
const SHORT = PACE === "60초";
const RAW = path.join(OUT, `raw_${SHORT ? "60" : "180"}`);
fs.rmSync(RAW, { recursive: true, force: true });
fs.mkdirSync(RAW, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" };
const errors = [];
const watch = (p, name) => { p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`)); return p; };

// 0) 진행판(찍지 않음): 새 방
const demo = watch(await (await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "ko-KR" })).newPage(), "진행판");
await demo.goto(`${BASE}/demo`);
await demo.getByText("방 열기").click();
await demo.waitForURL(/\?r=\d+/);
const ROOM = new URL(demo.url()).searchParams.get("r");
await demo.waitForSelector('[data-act="scene"]');
const keys = await demo.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.demo." + r)).keys, ROOM);
// 진행판 .say(dl)는 dt·dd 짝으로 읽음(좋은 점 칸이 큰 숫자·설명 여러 줄이라 innerText 줄 나눔으로는 어긋남, #63)
const say = async () => (await demo.$eval(".say", (dl) => [...dl.querySelectorAll(":scope > dt, :scope > dd")].map((x) => x.innerText.replace(/\s+/g, " ").trim()).join("\n"))).replace(/\u00a0/g, " ");
console.log("방", ROOM, PACE);

// 1) 찍는 세 화면: 영상 녹화(recordVideo)는 폰을 CSS 크기(390)로만 담아 글씨가 뭉개져서,
//    0.15초마다 화면 사진(폰 2배, PC 1.5배)을 찍어 이어 붙임, 사진마다 찍은 시각을 적어 길이를 맞춤
const T0 = Date.now();
const rec = async (opts, name) => {
  const ctx = await browser.newContext(opts);
  const p = watch(await ctx.newPage(), name);
  const r = { ctx, p, name, frames: [], miss: [], on: true, dir: path.join(RAW, name) };
  fs.mkdirSync(r.dir, { recursive: true });
  r.loop = (async () => {
    for (let i = 0; r.on; i++) {
      const t0 = Date.now();
      const f = path.join(r.dir, String(i).padStart(5, "0") + ".jpg");
      // 한 장이 오래 걸리면(화면을 옮기는 순간 등, 기본은 30초 기다림) 3초에서 끊고 다음 장으로, 끊긴 시각은 기록
      try { await p.screenshot({ path: f, type: "jpeg", quality: 85, timeout: 3000 }); r.frames.push({ f, t: (t0 - T0) / 1000 }); }
      catch (e) { r.miss.push(`${((t0 - T0) / 1000).toFixed(1)}초 ${(Date.now() - t0) / 1000}초 걸림 ${e.message.split("\n")[0].slice(0, 60)}`); }
      await new Promise((res) => setTimeout(res, Math.max(0, 150 - (Date.now() - t0))));
    }
  })();
  return r;
};
const CITY = await rec({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, locale: "ko-KR" }, "city");
const JUDGE = await rec(PHONE, "judge");
const OWNER = await rec(PHONE, "owner");
const now = () => (Date.now() - T0) / 1000;
const wait = (s) => new Promise((r) => setTimeout(r, (SHORT ? s * 0.55 : s) * 1000));
const hold = (s) => new Promise((r) => setTimeout(r, s * 1000));
const tap = async (p, sel) => { await p.locator(sel).first().click(); };
const digits = async (p, act, ds) => { for (const d of ds) { await tap(p, `[data-act="${act}"][data-k="${d}"]`); await new Promise((r) => setTimeout(r, 120)); } };

// 사장님 폰은 손님이 가게를 고르기 전까지 「계산대에 세워 둔 폰」 자리 표시
await OWNER.p.setContent(`<meta name="viewport" content="width=device-width"><body style="margin:0;background:#F4F5FA;font:600 22px/1.5 sans-serif;color:#1D2030;display:grid;place-items:center;height:100vh;text-align:center"><div>사장님 폰<br><span style="font-weight:400;font-size:18px;color:#4A4F66">계산대에 세워 둠</span></div></body>`);
await CITY.p.goto(`${BASE}/city?r=${ROOM}#today`); // 맨 위 「오늘 밤」부터
await JUDGE.p.goto(`${BASE}/?r=${ROOM}`);
await JUDGE.p.waitForSelector('[data-act="rec"]'); // #145(12/18): 들어가면 조건 고르는 칸

const caps = []; // {a,b,kind,text}
let step = null;
let scene = null;
// 단계 글을 바꿀 때 진행판 세 줄도 다시 읽어, 숫자(이 방 계산 n건 등)가 바뀌었으면 그때부터 새 글로
async function say1(text) {
  const t = now();
  if (step) step.b = t;
  step = { a: t, b: null, kind: "step", text };
  caps.push(step);
  if (scene) { const s2 = await say(); if (s2 !== scene.say) { scene.b = t; scene = { ...scene, a: t, b: null, say: s2 }; caps.push(scene); } }
}
async function goScene(n) {
  await tap(demo, `[data-act="scene"][data-n="${n}"]`);
  await demo.waitForFunction((n) => document.querySelector(`[data-act="scene"][data-n="${n}"]`)?.getAttribute("aria-pressed") === "true", n);
  await new Promise((r) => setTimeout(r, 600));
  const t = now();
  if (scene) scene.b = t;
  const title = (await demo.innerText(`[data-act="scene"][data-n="${n}"]`)).replace(/\s+/g, " ").replace(/^\d\s*/, "");
  scene = { a: t, b: null, kind: "scene", n, title, say: await say() };
  caps.push(scene);
}

// 처음: 무엇인지 한 문장, 진짜와 시연용을 먼저 밝힘(5_시연_발표 「첫 문장」)
await say1("밤예보 AI는 번화가가 1시간 뒤 얼마나 붐빌지 미리 알려 주고, 손님을 빈자리 있는 골목 가게로 나눠 보내요");
await goScene(1);
await hold(SHORT ? 4.5 : 7); // 첫 두 문장은 60초 판에서도 읽을 만큼(줄이지 않음)
await say1("인구와 AI 예보는 진짜 서울 자료, 가게·쿠폰·택시는 시연용 예시예요");
await hold(SHORT ? 4 : 6);

// 장면 1: 9월 11일 밤 1시간 뒤 예보와 실제(서울시 판 「오늘 밤」 띠·지도·빈자리), 손님 폰 첫 화면 맨 위 예보
await say1("서울시 판: 1시간 뒤 붐빔 예보와 실제, 지도와 골목 가게 빈자리");
await CITY.p.mouse.wheel(0, 360);
await wait(10);
await say1("심사위원 폰: 첫 화면 맨 위에 1시간 뒤 붐빔 예보, 그 아래 오늘 밤 코스 고르기");
await JUDGE.p.mouse.wheel(0, 300);
await wait(SHORT ? 6 : 9);
await JUDGE.p.mouse.wheel(0, -300);

// 장면 2: 심사위원 폰 한 흐름
await goScene(2);
await CITY.p.evaluate(() => window.scrollTo(0, 0));
if (!SHORT) {
  await say1("가상 손님 3팀을 보내면, 자리가 찬 가게는 빼고 다음 팀을 다른 골목 가게로 나눠요");
  await tap(demo, '[data-act="crowd"]');
  await wait(9);
}
await say1("심사위원 폰: 4명·1차 → 2차를 고르고 「추천 받기」, 지도는 실제 을지로3가 골목");
for (let i = 0; i < 2; i++) { await tap(JUDGE.p, '[data-act="ppl"][data-d="1"]'); await new Promise((r) => setTimeout(r, 500)); }
await wait(3);
await tap(JUDGE.p, '.dock [data-act="rec"]');
await JUDGE.p.waitForSelector('[data-act="take"]');
await wait(6);
await say1("이 코스로 티켓 받기: 가입·전화번호 없이 바로");
await tap(JUDGE.p, '[data-act="take"]');
await JUDGE.p.waitForSelector('[data-act="scan"]');
const tk = await JUDGE.p.evaluate((r) => JSON.parse(localStorage.getItem("bamcast.t." + r)), ROOM);
const snap = await (await fetch(`${BASE}/api/live?r=${ROOM}&t=${tk}`)).json();
const c1 = snap.myTicket.stops.find((s) => s.coupon);
if (!c1) throw new Error("티켓에 쿠폰 있는 가게가 없음");
await OWNER.p.goto(`${BASE}/shop?r=${ROOM}&s=${c1.id}&k=${keys[c1.id]}`);
await OWNER.p.waitForSelector(".qrbox svg");
await wait(7);
await say1(`사장님 폰(${c1.name}): 「오는 중 1팀 · ${snap.myTicket.people}명」이 바로 뜸, 계산대에 QR`);
await wait(7);
await say1("계산할 때 심사위원이 계산대 QR을 찍음(녹화에서는 카메라 대신 번호 6자리)");
await tap(JUDGE.p, '[data-act="scan"]');
await wait(3);
await tap(JUDGE.p, '[data-act="code"]');
const code = (await OWNER.p.locator(".code").textContent()).replace(/\D/g, "");
await digits(JUDGE.p, "dig", code);
await JUDGE.p.waitForSelector("#amt");
// 할인 글은 이 티켓의 실제 값(가게마다 1인 할인이 다름, 가상 손님이 먼저 차지하면 1차 가게가 바뀜)
const won = (n) => n.toLocaleString("ko-KR") + "원";
await say1(`결제 금액을 넣으면 할인이 바로 셈: ${snap.myTicket.people}명 × ${won(c1.coupon.per)}, 결제의 ${c1.coupon.rate}% 넘지 않게`);
await digits(JUDGE.p, "amt", "68000");
await wait(6);
await tap(JUDGE.p, '[data-act="pay"]');
await JUDGE.p.waitForSelector(".res.ok");
await OWNER.p.waitForSelector(".res.ok", { timeout: 15000 });
await say1("두 폰이 함께 파랑: 손님은 낼 돈, 사장님은 빼 줄 돈과 받을 돈, 서울시 판 쿠폰 계산 1건");
await wait(SHORT ? 10 : 12);
await tap(OWNER.p, '[data-act="rclose"]').catch(() => {});
await tap(JUDGE.p, '[data-act="done"]').catch(() => {});

if (!SHORT) {
  // 귀가: 진행판 시각을 0시로 → 티켓 맨 아래 「같이 타기」 줄(티켓이 없을 때만 첫 화면 맨 위 띠) → 같이 타기
  await say1("0시 막차 전: 티켓 맨 아래 「같이 타기」에 막차 시각과 1인 요금");
  await tap(demo, '[data-act="clock"][data-h="0"]');
  await JUDGE.p.goto(`${BASE}/?r=${ROOM}#t=${tk}`); // 다시 들어오면 처음부터(12/18) → 티켓 링크로
  const ride = JUDGE.p.locator('[data-act="ride"]').first();
  await ride.waitFor();
  await ride.scrollIntoViewIfNeeded();
  await wait(6);
  await ride.click();
  await JUDGE.p.waitForSelector('[data-act="rdir"]');
  await say1("집 방향을 고르고 휴대폰 본인 인증, 인증한 성별로 같은 방향·같은 성별끼리 2~3명 묶음(동의 뒤, 타면 지움)");
  await tap(JUDGE.p, '[data-act="rdir"]');
  await wait(3);
  await tap(JUDGE.p, '[data-act="rverify"]');
  await JUDGE.p.waitForSelector(".idok");
  await wait(3);
  await tap(JUDGE.p, '[data-act="rgo"]');
  await wait(4);
  await tap(JUDGE.p, '[data-act="rfake"]').catch(() => {});
  await JUDGE.p.waitForFunction(() => /묶였어요/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  await say1("묶였어요: 같은 차 번호, 배차·요금은 택시 앱과 이을 예정");
  await wait(8);
  await tap(demo, '[data-act="clock"][data-h="22"]');
}

// 장면 3: 일·월·년 통계
await goScene(3);
await say1("서울시 판 일·월·년 통계: 발달상권 10곳 밤 인구를 일별·월별·연도별로, 아래 서울시 건의");
await wait(SHORT ? 9 : 12);
await CITY.p.mouse.wheel(0, 420);
await wait(SHORT ? 7 : 12);
const END = now() + 1;
scene.b = END; step.b = END;

for (const r of [CITY, JUDGE, OWNER]) r.on = false;
await Promise.all([CITY, JUDGE, OWNER].map((r) => r.loop));
await browser.close();
if (errors.length) { console.error("화면 오류:\n" + errors.join("\n")); }
// 사진마다 다음 사진까지 보여 줄 길이(첫 사진은 0초부터, 마지막은 끝까지)
const list = (r) => {
  const fr = r.frames, f = path.join(RAW, r.name + ".txt");
  if (!fr.length) { console.error(`${r.name} 화면을 한 장도 못 찍음: ${r.miss.slice(0, 2).join(" / ")}`); process.exit(1); }
  const lines = fr.map((x, k) => `file '${x.f}'\nduration ${((k + 1 < fr.length ? fr[k + 1].t : END) - (k ? x.t : 0)).toFixed(3)}`);
  fs.writeFileSync(f, lines.join("\n") + `\nfile '${fr[fr.length - 1].f}'\n`);
  return f;
};
const fps = (r) => (r.frames.length / END).toFixed(1);
console.log(`찍은 사진: 서울시 판 ${CITY.frames.length}장(초당 ${fps(CITY)}), 심사위원 폰 ${JUDGE.frames.length}장(초당 ${fps(JUDGE)}), 사장님 폰 ${OWNER.frames.length}장(초당 ${fps(OWNER)})`);
for (const r of [CITY, JUDGE, OWNER]) if (r.miss.length) console.log(`  ${r.name} 못 찍은 사진 ${r.miss.length}장: ${r.miss.slice(0, 5).join(" / ")}`);

// 2) 합치기(1920×1080 남색 바탕): 위 장면 제목, 왼쪽 서울시 판(1000)과 그 아래 지금 단계(노랑) · AI가 한 일 · 좋은 점,
//    오른쪽 두 폰은 실제 크기(390, 2배 사진을 반으로 줄여 선명), 맨 아래 시연용 표시 한 줄
const FONT = "/usr/share/fonts/truetype/nanum/NanumSquareB.ttf";
const FONTR = "/usr/share/fonts/truetype/nanum/NanumSquareR.ttf";
const txt = (name, s) => { const f = path.join(RAW, name + ".txt"); fs.writeFileSync(f, s); return f.replace(/\\/g, "/").replace(/:/g, "\\:"); };
function wrap(s, n = 36) {
  const out = [];
  let cur = "";
  for (const w of s.split(/(?<= )|(?<=,)(?!\d)/)) { if ((cur + w).trim().length > n && cur) { out.push(cur.trim()); cur = w; } else cur += w; }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const en = (c) => `enable='between(t,${c.a.toFixed(2)},${c.b.toFixed(2)})'`;
const draws = [];
const wrapAll = (t, n) => t.split("\n").flatMap((x) => wrap(x, n));
caps.forEach((c, i) => {
  if (c.kind === "scene") {
    draws.push(`drawtext=fontfile=${FONT}:expansion=none:textfile=${txt("s" + i, `${"①②③"[c.n - 1]} ${c.title}`)}:x=40:y=30:fontsize=46:fontcolor=white:${en(c)}`);
    // 진행판 .say는 「볼 것 / 글 / AI가 한 일 / 글 / 좋은 점 / 글」 순서, 볼 것은 노랑 단계 글이 대신함
    const L = c.say.split("\n").map((x) => x.trim()).filter(Boolean);
    const rows = [];
    for (let k = 2; k + 1 < L.length; k += 2) wrapAll(`${L[k]}  ${L[k + 1]}`, 40).slice(0, 2).forEach((x, m) => rows.push({ x, head: m === 0 }));
    rows.slice(0, 4).forEach((r, j) => draws.push(`drawtext=fontfile=${FONTR}:expansion=none:textfile=${txt(`s${i}_${j}`, r.x)}:x=${r.head ? 40 : 40}:y=${812 + j * 38}:fontsize=25:fontcolor=0xCDD3EE:${en(c)}`));
  } else {
    // 서울시 판 아래(가로 1000 안), 한 줄 40자 안쪽, 두 줄까지
    const all = wrapAll(c.text, 40);
    if (all.length > 2) console.warn(`단계 글이 두 줄을 넘어 잘림: ${c.text}`);
    const ls = all.slice(0, 2);
    ls.forEach((l, j) => draws.push(`drawtext=fontfile=${FONT}:expansion=none:textfile=${txt(`t${i}_${j}`, l)}:x=40:y=${692 + j * 46}:fontsize=32:fontcolor=0xFFD84D:${en(c)}`));
  }
});
const DUR = END.toFixed(2);
const fc = [
  `color=c=0x0F1528:s=1920x1080:d=${DUR}:r=25[bg]`,
  `[0:v]fps=25,scale=1000:-2[c]`,
  `[1:v]fps=25,scale=390:-2[j]`,
  `[2:v]fps=25,scale=390:-2[o]`,
  `[bg][c]overlay=40:104:eof_action=repeat[a]`,
  `[a][j]overlay=1080:150:eof_action=repeat[b]`,
  `[b][o]overlay=1490:150:eof_action=repeat[d]`,
  `[d]drawtext=fontfile=${FONT}:text='심사위원 폰':x=1080:y=108:fontsize=27:fontcolor=0xB8C0E8,drawtext=fontfile=${FONT}:text='사장님 폰':x=1490:y=108:fontsize=27:fontcolor=0xB8C0E8,drawtext=fontfile=${FONTR}:expansion=none:textfile=${txt("foot", "서울 생활인구로 9월 11일(금) 밤을 다시 봄 · 가게·쿠폰·택시는 시연용 예시 · 녹화본")}:x=40:y=1036:fontsize=22:fontcolor=0x8A90A6,${draws.join(",")}[v]`,
].join(";");
const out = path.join(OUT, `녹화본_${SHORT ? "60초" : "3분"}.mp4`);
const cat = (r) => ["-f", "concat", "-safe", "0", "-i", list(r)];
execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...cat(CITY), ...cat(JUDGE), ...cat(OWNER), "-filter_complex", fc, "-map", "[v]", "-t", DUR, "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: "inherit" });
const mb = (fs.statSync(out).size / 1e6).toFixed(1);
console.log(`끝: ${out} · ${DUR}초 · ${mb}MB · 장면 ${caps.filter((c) => c.kind === "scene").length} · 단계 글 ${caps.filter((c) => c.kind === "step").length}${errors.length ? ` · 화면 오류 ${errors.length}` : ""}`);
