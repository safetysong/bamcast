// 실시간 예보 현황(now.html, 12/17 기획자 지시)
//   GET /api/live(기본 판, 읽기만)의 live = 서버가 10분마다 받아 쌓은 실시간 도시데이터 인구(OA-21285)
//   발달상권 10곳: 지금 실제(장소 인구 범위의 가운데) · 평소(같은 시각 지난 밤들) 대비 % · 실시간 도시데이터 인구 예측(FCST_PPLTN 첫 칸)
//   · 2시간 뒤 단계(붐빔 예보 AI가 실시간 도시데이터 인구 예측을 받아 다시 판단, src/lvai.js), 아래 카드 숫자는 /verify.json 「서울시예측」
//   12/17 더함: 맨 위 실시간 띠(1초마다 가는 한국 시각·서울시 자료 받은 시각·다음 받기 초읽기), 서울 지도(2시간쯤 뒤 단계 / 지금), 「AI가 방금 한 일」 기록,
//     표는 빈 칸에서 시작해 기록 순서대로 AI가 칸을 채우고(숫자 올라감·막대 자람·서울시 예측 받음·AI 판단 중 → 단계), 서울시 혼잡도 예측과 다르면 줄 긋고 고침
//     움직임은 서버가 받아 판단한 실제 값을 순서대로 다시 보여 주는 것(값을 지어내지 않음), 1분마다 다시 읽어 바뀐 상권만 다시 채움
//   AI 오늘 밤 조사(GET /api/live/scan, src/scan.js) = Claude가 웹 검색으로 찾은 오늘~사흘 뒤 밤 행사, 발달상권 줄에 그날 행사 수, 표 아래 목록
import { esc, num } from "/app/ui.js";
import { seoulMap } from "/app/seoulmap.js";

const $ = (id) => document.getElementById(id);
// 둘러보기(tour) 안 틀에서 열리면 머리줄을 숨김(city.js와 같음)
try { if (window.top !== window) document.body.classList.add("inframe"); } catch { document.body.classList.add("inframe"); }
const LV = { "여유": "l1", "보통": "l2", "약간 붐빔": "l3", "붐빔": "l4" };
const LVN = { "여유": 1, "보통": 2, "약간 붐빔": 3, "붐빔": 4 };
const lv = (t) => (t ? `<span class="lv ${LV[t] || "l2"}">${esc(t)}</span>` : "");
const sg = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : "0");
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const two = (n) => String(n).padStart(2, "0");
const K = () => new Date(Date.now() + 9 * 3600e3); // 한국 시각(UTC 칸으로 읽음)
const kstNow = () => K().toISOString().slice(0, 16).replace("T", " ");
const ago = (t) => { if (!t) return null; const a = Date.parse(kstNow().replace(" ", "T") + ":00Z"), b = Date.parse(String(t).replace(" ", "T") + ":00Z"); return Number.isFinite(a - b) ? Math.round((a - b) / 60000) : null; };
// 확률 표시: 1% 아래는 「1% 미만」, 99% 넘으면 「99% 이상」(모델 확률이 100%로 반올림돼 단정처럼 읽히던 것, 12/17 심사)
const pctTxt = (p) => (p < 1 ? "1% 미만" : p > 99 ? "99% 이상" : `${Math.round(p)}%`);
const agoTxt = (m) => (m == null ? "" : m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 「여유로」·「보통으로」: 끝 글자에 받침(ㄹ 빼고)이 있으면 「으로」
const ro = (w) => { const c = String(w || "").charCodeAt(String(w || "").length - 1) - 0xac00, j = c >= 0 && c < 11172 ? c % 28 : 0; return j && j !== 8 ? "으로" : "로"; };
const WD = ["일", "월", "화", "수", "목", "금", "토"];
// "2026-12-16 12:30" → 오늘이면 「12시 30분」, 다른 날이면 「12월 16일 12시 30분」
const hmTxt = (t) => { const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/.exec(String(t || "")); if (!m) return ""; const hm = `${+m[4]}시 ${m[5]}분`; return `${m[1]}-${m[2]}-${m[3]}` === kstNow().slice(0, 10) ? hm : `${+m[2]}월 ${+m[3]}일 ${hm}`; };
// 띠 「실시간 도시데이터 ○○ 기준」: 오늘이면 「12:30」, 다른 날이면 「12/16 12:30」
const hmShort = (t) => { const x = String(t || ""); if (x.length < 16) return ""; return x.slice(0, 10) === kstNow().slice(0, 10) ? x.slice(11, 16) : `${+x.slice(5, 7)}/${+x.slice(8, 10)} ${x.slice(11, 16)}`; };

// ?pin=성수: 둘러보기 첫 단계(12/17 대회장 성수 가안), 그 발달상권을 맨 위 「지금 대회장」 줄로, 행사 목록도 그 동네 먼저
const PIN = (() => { const p = new URLSearchParams(location.search).get("pin") || ""; return p.length <= 12 ? p : ""; })();

let VJ = null, SC = null, SCt = 0, D = null, L = null, A = [], SIG = {}, RUN = 0, MAPMODE = "ai", SEL = "", GOT = null;
const mapLv = {}; // 지도에 칠한 단계(채워진 상권만)

// 사람 수: 값이 없으면 「–」(「명」만 남지 않게), 단위는 숫자와 한 덩어리
const ppl = (v) => (Number.isFinite(v) ? `<b class="cu" data-v="${Math.round(v)}">${num(v)}</b>명` : `<b>–</b>`);
// 서울시 자료가 이번에 안 왔을 때: 빨간 경고 대신 차분하게 「기다리는 중」, 이 화면을 연 동안 받은 마지막 값이 있으면 그 값과 받은 시각(LASTV)
const LASTV = {};
// 서울시 예측·AI 단계가 한 곳도 없으면 그 칸(머리줄·줄마다)을 숨김(빈 칸마다 「안 옴」을 늘어놓지 않게), render()가 정함
let NOFC = false, NOAI = false;
function row(z, i, home, pin) {
  if (z.none) return `<div class="rw" id="r${i}" data-a="${esc(z.area)}"><p class="an">${esc(z.area)}</p><p class="fc none">서울시 자료 기다리는 중</p></div>`;
  const p = z.pct, w = p == null ? 0 : Math.min(50, Math.abs(p));
  const dv = p == null ? `<div class="dv c1"><div class="dvb"></div><p class="dvv">–</p></div>`
    : `<div class="dv c1"><div class="dvb" role="img" aria-label="평소보다 ${sg(p)}%"><i class="${p >= 0 ? "up" : "dn"}" data-w="${w}%"></i></div><p class="dvv">${sg(p)}%</p>${p >= 10 && z.lvl === "여유" ? `<p class="gap">평소보다는 많지만, 붐비는 정도는 아직 여유</p>` : ""}</div>`;
  const last = LASTV[z.area] || {}, sn = z.seoulNext || last.sn, snOld = !z.seoulNext && !!last.sn, chg = sn && !snOld && z.now > 0 ? Math.round((sn.v / z.now - 1) * 100) : null;
  const se = sn ? `<p class="fc c2${snOld ? " old" : ""}"><span class="lab">실시간 도시데이터 인구 예측 · 1시간쯤 뒤</span>${ppl(sn.v)}<small>${esc(sn.t)}${snOld ? ` · 마지막으로 받은 값(${esc(last.snAt)})` : chg == null ? "" : ` · 지금보다 ${sg(chg)}%`}</small></p>`
    : NOFC ? "" : `<p class="fc c2 none"><span class="lab">실시간 도시데이터 인구 예측 · 1시간쯤 뒤</span>–</p>`;
  const a = z.aiLv || last.ai, aOld = !z.aiLv && !!last.ai, fix = a && a.seoul && a.seoul !== a.lvl;
  const ai = a ? `<div class="ai c3"><span class="lab">2시간쯤 뒤 단계 · 붐빔 예보 AI</span>
      <p class="th"><i class="spin" aria-hidden="true"></i>AI 예측 중<small>서울시 혼잡도 예측 ${esc(a.seoul || "–")} 받음</small></p>
      <div class="rs"><p class="al">${lv(a.lvl)}<b>${esc(a.t)}</b></p><p class="as">약간 붐빔 이상일 확률 ${pctTxt(a.hot)}</p>
      ${aOld ? `<p class="as">마지막 판단(${esc(last.aiAt)})</p>` : fix ? `<p class="as fix">서울시 혼잡도 예측 <s>${esc(a.seoul)}</s> → AI가 조정</p>` : `<p class="as">서울시 혼잡도 예측: ${esc(a.seoul)}</p>`}</div></div>`
    : NOAI ? "" : `<div class="ai c3 none"><span class="lab">2시간쯤 뒤 단계 · 붐빔 예보 AI</span><p class="as">–</p></div>`;
  const ne = SC && Array.isArray(SC.events) ? SC.events.filter((e) => e.area === z.area && e.date === SC.day).length : 0;
  const evt = ne ? `<span class="evc">AI가 찾은 오늘 밤 행사 ${ne}건</span>` : "";
  return `<div class="rw${home || pin ? " home" : ""}${pin ? " pin" : ""}" id="r${i}" data-a="${esc(z.area)}"><p class="an">${esc(z.area)}<small>${pin ? "지금 대회장 · " : home ? "시연 상권 · " : ""}${esc(String(z.t).slice(11))} 자료</small>${evt}</p>
    <p class="nw c1"><span class="lab">지금 실제</span>${ppl(z.now)}<small>${lv(z.lvl)}</small></p>${dv}${se}${ai}</div>`;
}

// 아래 카드 셋(숫자는 verify.json, 못 읽으면 숫자 없이)
function cards(V) {
  const S = V && V.서울시예측, Dd = S && S.단계;
  const c3 = Dd ? `<p class="n">잘못된 경보 ${Dd.서울시표시.헛경보}번 → ${Dd.AI.헛경보}번</p><p>단계 맞힘 비율 ${r1(Dd.서울시표시.같음)}% → ${r1(Dd.AI.같음)}%(12월 둘째 주 시험 ${Dd.시험밤 || 5}밤) · 종합 점수 ${r1(Dd.서울시표시.F1)} → ${r1(Dd.AI.F1)} · 이전 밤으로만 학습하고, 학습에 쓰지 않은 다음 밤의 판단 ${num(Dd.AI.건수)}번으로 검증, 「약간 붐빔 이상」 기준</p>` : `<p>시험 결과는 AI 검증 결과에 있어요</p>`;
  return `<div class="k3">
      <div class="card fl"><div class="fs"><h2><span class="badge sc">서울시</span>실시간 도시데이터 인구 예측을 30분마다 받음</h2><p>${esc(EVERY)} · 서울시 실시간 도시데이터가 장소마다 주는 1~12시간 뒤 예측 인구를 그대로 받아, 붐빔 예보 AI의 입력으로 씀</p></div>
      <div class="fs"><h2><span class="badge ai1">붐빔 예보 AI</span>단계는 AI가 다시 판단</h2><p>서울시 예측에 붙은 단계 이름은 그 시각 실제 단계보다 기준이 낮아 「붐빔」을 너무 자주 말함, AI가 실시간 도시데이터 인구 예측·지금 인구·시각·장소를 보고 그 시각 서울시가 실제로 낼 단계를 판단(이전 밤으로 학습한 분류 AI)</p></div></div>
      <div class="card"><h2><span class="badge ai1">붐빔 예보 AI</span>서울시 혼잡도 예측보다 정확 · 1~3시간 뒤 단계</h2>${c3}<a class="cta" href="/ai#seoul">AI 검증 결과 보기</a></div>
    </div>`;
}

// AI 오늘 밤 조사: 서울 열린데이터광장에 아직 없는 오늘~사흘 뒤 밤 행사(Claude 웹 검색), 서버 판(12·17시) 또는 미리 찾아 둔 판
const SZN = { 큰: "대규모", 중간: "중규모", 작은: "소규모" };
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${WD[new Date(d + "T00:00:00Z").getUTCDay()]})`;
function scanBlock(S) {
  if (!S || !Array.isArray(S.events)) return "";
  const who = S.src === "server" ? `서버가 오늘 ${esc(String(S.t || "").slice(11))}에 밤 비서 AI로 웹을 ${num(S.searches || 0)}번 검색해 찾음`
    : S.src === "pre" ? `미리 찾아 둔 판 · ${esc(String(S.t || "").slice(5, 10).replace("-", "/"))} ${esc(String(S.t || "").slice(11))} 밤 비서 AI 웹 검색`
    : "아직 조사 전";
  const E = S.effect && S.effect.큰 && Number.isFinite(S.effect.큰.chg) ? `<p class="sef">지난 약 4년치 서울 생활인구로 잰 행사 효과: 대규모 행사 밤 그 동네 인구가 평소보다 ${sg(Math.round(S.effect.큰.chg * 10) / 10)}%${S.effect.큰.n ? `(${num(S.effect.큰.n)}밤)` : ""}</p>` : "";
  // 같은 발달상권·같은 이름은 한 줄(여러 날 이어지는 전시·공연), 큰 행사 먼저, 12줄까지
  const G = new Map();
  for (const e of S.events) {
    const k = e.area + "|" + e.name, g = G.get(k);
    if (!g) G.set(k, { ...e, d1: e.date, d2: e.date });
    else { if (e.date < g.d1) g.d1 = e.date; if (e.date > g.d2) g.d2 = e.date; if (!g.start && e.start) g.start = e.start; }
  }
  const SZ = { "큰": 0, "중간": 1, "작은": 2 };
  // 「중간 행사」는 진행 중으로 읽혀 화면에는 대규모·중규모·소규모로
  const GL = [...G.values()].sort((a, b) => !!b.here - !!a.here || (b.area === PIN) - (a.area === PIN) || (SZ[a.size] ?? 3) - (SZ[b.size] ?? 3) || a.d1.localeCompare(b.d1) || (a.start || "").localeCompare(b.start || ""));
  const more = GL.length > 12 ? `<p class="sw">그 밖 ${num(GL.length - 12)}건</p>` : "";
  const li = GL.slice(0, 12).map((e, j) => `<li style="--d:${j * 70}ms"><span class="sd">${esc(md(e.d1))}${e.d2 !== e.d1 ? `~${esc(md(e.d2))}` : e.start ? ` ${esc(e.start)}` : ""}</span><span class="sa">${esc(e.area)}</span><span class="sn">${e.here ? `<em class="hr">지금 이 대회</em>` : ""}${esc(e.name)}<small>${esc([e.venue, e.here ? "" : e.size ? `${SZN[e.size] || e.size} 행사` : ""].filter(Boolean).join(" · "))}</small></span>${/^https:\/\//.test(e.url || "") ? `<a class="su" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">출처</a>` : ""}</li>`).join("");
  return `<section class="scan" id="scan" aria-label="AI 오늘 밤 조사"><h2><span class="badge cl">밤 비서 AI</span>오늘부터 사흘 밤 행사, 서비스에 연동된 AI가 스스로 웹에서 찾음</h2>
    <p class="sw">공연·축제·경기처럼 서울 열린데이터광장에 아직 없는 오늘 밤 일을 밤 비서 AI가 하루 두 번(12시·17시) 웹 검색으로 찾아 발달상권마다 묶음 · 출처 주소가 실제 검색 결과에 있던 것만 넣음 · ${who}</p>
    ${li ? `<ul class="sl">${li}</ul>${more}` : `<p class="sw">${esc(md(S.day))}~${esc(md(S.to || S.day))} 발달상권 10곳 근처에서 찾은 대규모 행사가 없어요</p>`}${E}</section>`;
}

// ---------- 실시간 띠: 1초마다 가는 한국 시각, 서울시 자료 받은 시각, 다음 받기 초읽기 ----------
// 서버(크론 10분마다)가 시연 상권은 10분마다, 그 밖 9곳은 매시 :00·:30에 받음(src/seoul.js placesAt)
//   화면 글도 이 한 줄로(「10분마다」「10~30분마다」가 섞이지 않게)
const EVERY = "서버가 30분마다 받음(시연 상권 종로·을지로는 10분마다)";
let NEXTLOAD = 0;
function tick() {
  const k = K(), m = k.getUTCMinutes(), s = k.getUTCSeconds();
  if ($("clk")) $("clk").textContent = `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${WD[k.getUTCDay()]}) ${two(k.getUTCHours())}:${two(m)}:${two(s)}`;
  const since = (m % 10) * 60 + s, left = 600 - since, nm = (m - (m % 10) + 10) % 60, nh = (k.getUTCHours() + (m - (m % 10) + 10 >= 60 ? 1 : 0)) % 24;
  if ($("nxt")) {
    $("nxt").textContent = since < 50 ? "불러오는 중" : `${Math.floor(left / 60)}분 ${two(left % 60)}초`;
    $("nxw").textContent = since < 50 ? "실시간 도시데이터를 받고 있어요" : `${two(nh)}:${two(nm)} ${nm % 30 === 0 ? "10곳 모두" : (L && L.home) || "시연 상권"}`;
    $("nxt").closest(".lvi").classList.toggle("busy", since < 50);
  }
  if (L && $("gotA")) $("gotA").textContent = agoTxt(GOT ? ago(GOT) : gotAgo(L.got));
  // 서버가 받고 판단을 마칠 무렵(정각 10분 단위 + 50초) 한 번 더 읽음
  if (since === 50 && Date.now() - NEXTLOAD > 5000) { NEXTLOAD = Date.now(); load(); }
}
// live.got은 서버가 받은 한국 시각 "HH:MM"
const gotAgo = (g) => { if (!g || !/^\d\d:\d\d$/.test(g)) return null; const k = K(), now = k.getUTCHours() * 60 + k.getUTCMinutes(), t = +g.slice(0, 2) * 60 + +g.slice(3); return (now - t + 1440) % 1440; };

// ---------- 서울 지도: 2시간쯤 뒤 단계(붐빔 예보 AI) / 지금(서울시 실시간 혼잡도) ----------
function drawMap() {
  const box = $("smap");
  if (!box || !D) return;
  const lvs = {};
  const aiOf = (z) => z.aiLv || (LASTV[z.area] || {}).ai || null;
  for (const z of A) if (!z.none && mapLv[z.area]) lvs[z.area] = MAPMODE === "ai" ? (aiOf(z) ? LVN[aiOf(z).lvl] || 0 : 0) : LVN[z.lvl] || 0;
  box.innerHTML = seoulMap(D, lvs, { sel: SEL, W: box.clientWidth || 560, aria: MAPMODE === "ai" ? "발달상권 10곳 2시간쯤 뒤 붐빔 예보 지도" : "발달상권 10곳 지금 혼잡도 지도" });
  const a1 = A.map(aiOf).find(Boolean);
  $("mcap").textContent = MAPMODE === "ai" ? (a1 ? `${a1.t || ""} 단계 · 붐빔 예보 AI가 서울시 예측을 받아 판단` : "2시간쯤 뒤 단계 · 서울시 예측을 기다리는 중") : "지금 단계 · 서울시 실시간 혼잡도";
}

// ---------- AI가 방금 한 일: 기록 한 줄씩 ----------
function logLine(html, cls = "") {
  const ol = $("log");
  if (!ol) return null;
  ol.querySelectorAll("li.cur").forEach((x) => x.classList.remove("cur"));
  const li = document.createElement("li");
  li.className = "cur " + cls;
  // 기록 시각은 서울시 자료 시각(서버가 받은 시각과 자료 시각이 다르면 「15:04에 받음」과 「12:30 기준」이 어긋나 보임)
  li.innerHTML = `<time>${esc(GOT ? String(GOT).slice(11, 16) : (L && L.got) || "")}</time><p>${html}</p>`;
  ol.appendChild(li);
  while (ol.children.length > 80) ol.removeChild(ol.firstChild);
  ol.scrollTop = ol.scrollHeight;
  return li;
}

// 숫자 올라가기(0 → 값, 0.6초)
function countUp(el) {
  const v = +el.dataset.v;
  if (!Number.isFinite(v)) return;
  const t0 = performance.now(), dur = 600;
  const step = (t) => { const q = Math.min(1, (t - t0) / dur), e = 1 - (1 - q) ** 3; el.textContent = num(v * e); if (q < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const open = (r, sel) => { const c = r && r.querySelector(sel); if (!c) return null; c.classList.remove("sk"); return c; };

// 한 상권을 AI가 채우는 순서: 지금 인구 받음 → 평소와 견줌 → 서울시 예측 받음 → AI 판단 중 → 단계(서울시와 다르면 줄 긋고 고침)
async function fill(z, i, run) {
  const r = $("r" + i);
  if (!r || z.none) return;
  const live = () => run === RUN;
  SEL = z.area; r.classList.add("now1");
  const c1 = open(r, ".nw"); if (c1) c1.querySelectorAll(".cu").forEach(countUp);
  logLine(`<b>${esc(z.area)}</b> 실시간 도시데이터 인구 <strong>${Number.isFinite(z.now) ? `${num(z.now)}명` : "–"}</strong> 받음 · 서울시 혼잡도 ${esc(z.lvl || "–")}`);
  await sleep(120); if (!live()) return;
  const c2 = open(r, ".dv"); if (c2) c2.querySelectorAll("i[data-w]").forEach((x) => { x.style.width = x.dataset.w; });
  if (z.pct != null) logLine(`평소(지난 ${num(z.days || 0)}밤 같은 시각 ${num(z.usual || 0)}명)와 비교 → <strong>${sg(z.pct)}%</strong>`);
  await sleep(120); if (!live()) return;
  const c3 = open(r, ".fc"); if (c3) c3.querySelectorAll(".cu").forEach(countUp);
  if (z.seoulNext) logLine(`실시간 도시데이터 인구 예측 ${esc(z.seoulNext.t)} <strong>${num(z.seoulNext.v)}명</strong> 받음`);
  await sleep(110); if (!live()) return;
  const c4 = open(r, ".ai");
  const a = z.aiLv;
  if (c4 && a) {
    c4.classList.add("thinking");
    const th = logLine(`<span class="tag">붐빔 예보 AI</span> ${esc(a.t)} 단계 예측 중<span class="dots" aria-hidden="true"></span>`, "think");
    await sleep(300); if (!live()) return;
    c4.classList.remove("thinking");
    const fix = a.seoul && a.seoul !== a.lvl;
    if (fix) c4.classList.add("fixed");
    if (th) { th.classList.remove("think"); th.querySelector("p").innerHTML = `<span class="tag">붐빔 예보 AI</span> ${esc(a.t)} ${lv(a.lvl)} 예측 · 약간 붐빔 이상일 확률 ${pctTxt(a.hot)}`; }
    if (fix) logLine(`서울시 혼잡도 예측 <s>${esc(a.seoul)}</s> → AI가 ${lv(a.lvl)}${ro(a.lvl)} 고침`, "fixl");
    mapLv[z.area] = 1; drawMap();
  } else {
    if (c4) c4.classList.remove("sk");
    mapLv[z.area] = 1; drawMap();
  }
  r.classList.remove("now1");
  await sleep(60);
}

// 처음(또는 다시 보기): 바뀐 상권만 빈 칸에서 채움, 나머지는 채운 채로
async function play(changed) {
  const run = ++RUN;
  $("lst")?.classList.add("playing");
  const n = changed.length;
  if (n) logLine(`서울시 실시간 도시데이터(${esc(GOT ? hmTxt(GOT) : L.got || "")} 자료) 받음 · 발달상권 ${n}곳 차례로 ${NOAI ? "평소와 견줌" : "예측"}`, "head");
  for (const i of changed) { if (run !== RUN) return; await fill(A[i], i, run); }
  if (run !== RUN) return;
  SEL = A.some((z) => z.area === PIN) ? PIN : "";
  drawMap();
  $("lst")?.classList.remove("playing");
  if (n) {
    const fx = changed.filter((i) => A[i].aiLv && A[i].aiLv.seoul && A[i].aiLv.seoul !== A[i].aiLv.lvl).length;
    const na = changed.filter((i) => A[i].aiLv).length;
    logLine(na ? `끝 · ${na}곳 예측${fx ? `, 그중 ${fx}곳은 서울시 혼잡도 예측과 달라 AI가 조정` : ""} · 다음 업데이트 때 바뀐 곳만 다시 예측` : `끝 · ${n}곳 서울시 인구 받음 · 2시간 뒤 단계는 서울시 예측을 받으면 판단`, "done");
  }
}

function render() {
  const pin = A.some((z) => z.area === PIN) ? PIN : "";
  const got = A.filter((z) => !z.none && z.t).map((z) => String(z.t)).sort().at(-1) || null, m = ago(got);
  const stale = m != null && m > 60;
  GOT = got;
  NOFC = !A.some((z) => !z.none && (z.seoulNext || (LASTV[z.area] || {}).sn));
  NOAI = !A.some((z) => !z.none && (z.aiLv || (LASTV[z.area] || {}).ai));
  if (NOAI) MAPMODE = "now";
  const days = Math.min(...A.filter((z) => !z.none && z.days).map((z) => z.days)), same = A.filter((z) => !z.none).every((z) => z.same);
  $("app").innerHTML = `<p class="eb"><i class="dot${stale ? " off" : ""}" aria-hidden="true"></i>실시간 예보 현황</p>
    <h1>${NOAI ? "지금 서울 발달상권 10곳, 평소보다 얼마나 붐빌까" : "지금 서울 발달상권 10곳, 평소보다 얼마나 붐비고 2시간쯤 뒤엔 어떨까"}</h1>
    <div class="live${stale ? " stale" : ""}" role="status" aria-live="off">
      <p class="lvk"><i class="pulse" aria-hidden="true"></i>${stale ? "최근 받은 자료" : "실시간"}</p>
      <p class="clk" id="clk"></p>
      <p class="lvi"><small>실시간 도시데이터</small><b>${esc(hmShort(got) || L.got || "–")} 기준</b><em id="gotA">${esc(agoTxt(got ? m : gotAgo(L.got)))}</em></p>
      <p class="lvi"><small>다음 업데이트</small><b id="nxt">–</b><em id="nxw"></em></p>
      <p class="lvi rd"><small>화면 새로고침</small><b>1분마다</b></p>
    </div>
    ${stale ? `<p class="wait">실시간 도시데이터 인구 ${esc(hmTxt(got))} 받음 · 새 자료가 오면 바로 바뀌어요</p>` : ""}
    <div class="duo">
      <section class="pane mapc" aria-label="서울 지도"><div class="ph"><h2>서울 발달상권 10곳</h2>
        ${NOAI ? "" : `<div class="seg" role="group" aria-label="지도 단계"><button data-m="ai" aria-pressed="${MAPMODE === "ai"}">2시간쯤 뒤</button><button data-m="now" aria-pressed="${MAPMODE === "now"}">지금</button></div>`}</div>
        <div class="smap" id="smap"></div>
        <div class="mft"><p id="mcap"></p><ul class="lgd" aria-label="혼잡도 범례"><li><i class="c1"></i>여유</li><li><i class="c2"></i>보통</li><li><i class="c3"></i>약간 붐빔</li><li><i class="c4"></i>붐빔</li></ul></div></section>
      <section class="pane logc" aria-label="AI가 방금 한 일"><div class="ph"><h2><span class="badge ai1">붐빔 예보 AI</span>AI가 방금 한 일</h2><button class="rp" id="replay">다시 보기</button></div>
        <ol class="log" id="log" aria-live="polite"></ol></section>
    </div>
    <ol class="what" aria-label="이 화면에서 보는 것"><li><b>지금 사람 수</b><span>실시간 도시데이터 인구, ${esc(EVERY)}</span></li><li><b>평소 대비</b><span>같은 시각 지난 ${Number.isFinite(days) ? `${days}밤` : "밤들"} 평균과 견줌</span></li><li><b>1~2시간 뒤</b><span>서울시 예측을 받아 붐빔 예보 AI가 단계로 다시 판단</span></li></ol>
    <p class="use">실시간 밤에는 손님 앱 서울 지도와 사장님 시간표가 이 값을 그대로 써요 · 평소 = 같은 시각 지난 ${Number.isFinite(days) ? `${days}밤` : "밤들"} 평균${same ? "(금·토 밤은 금·토끼리)" : ""}</p>
    <div class="lst${NOFC ? " nofc" : ""}${NOAI ? " noai" : ""}" id="lst" role="table" aria-label="${NOAI ? "발달상권 10곳 지금" : "발달상권 10곳 지금과 2시간쯤 뒤"}">
      <div class="hd" role="row"><span>발달상권</span><span>지금 실제 · 혼잡도</span><span>평소(지난 ${Number.isFinite(days) ? `${days}밤` : "밤들"}) 대비 · 왼쪽 여유 · 오른쪽 붐빔</span>${NOFC ? "" : "<span>실시간 도시데이터 인구 예측 · 1시간쯤 뒤</span>"}${NOAI ? "" : `<span><b class="hb">붐빔 예보 AI</b> 2시간쯤 뒤 단계</span>`}</div>
      ${A.map((z, i) => row(z, i, !pin && z.area === L.home, z.area === pin)).join("")}
    </div>
    ${scanBlock(SC)}
    ${cards(VJ)}
    <p class="src">자료: 서울 열린데이터광장 서울시 실시간 도시데이터(OA-21285) 인구 칸 · 지금 실제는 장소 인구 범위(최소~최대)의 가운데 · 여러 장소인 발달상권(홍대·합정 3곳)은 인구를 더하고 단계는 첫 장소(홍대 관광특구) 기준 · 2시간쯤 뒤 단계는 서울시 예측 칸 중 2시간 뒤에 가장 가까운 시각(1시간 30분~2시간 30분 뒤, 표에 시각을 적음) · 「AI가 방금 한 일」은 서버가 받아 판단한 값을 차례로 다시 보여 줌${L.bad ? ` · 이번에 아직 안 온 곳: ${esc(L.bad)}` : ""}</p>`;
  tick();
}

// 칸을 빈 칸(반짝이는 자리)으로 돌림
function blank(i) {
  const r = $("r" + i);
  if (!r) return;
  r.querySelectorAll(".nw, .dv, .fc, .ai").forEach((c) => c.classList.add("sk"));
  r.querySelectorAll("i[data-w]").forEach((x) => { x.style.width = "0"; });
  r.querySelectorAll(".cu").forEach((x) => { x.textContent = "0"; });
  r.querySelector(".ai")?.classList.remove("fixed");
  delete mapLv[A[i].area];
}
function filled(i) {
  const r = $("r" + i);
  if (!r) return;
  r.querySelectorAll("i[data-w]").forEach((x) => { x.style.width = x.dataset.w; });
  if (A[i].aiLv && A[i].aiLv.seoul && A[i].aiLv.seoul !== A[i].aiLv.lvl) r.querySelector(".ai")?.classList.add("fixed");
  if (!A[i].none) mapLv[A[i].area] = 1;
}

const sig = (z) => (z.none ? "none" : [z.t, z.now, z.aiLv && z.aiLv.lvl, z.aiLv && z.aiLv.t, z.seoulNext && z.seoulNext.v].join("|"));
async function load() {
  if (!VJ) { try { const r = await fetch("/verify.json", { cache: "no-store" }); if (r.ok) VJ = await r.json(); } catch { VJ = null; } }
  if (!D) { try { const r = await fetch("/data.json"); if (r.ok) D = await r.json(); } catch { D = null; } }
  // AI 오늘 밤 조사는 10분마다만 다시 읽음(하루 두 번 바뀜)
  if (Date.now() - SCt > 600e3) { SCt = Date.now(); try { const r = await fetch("/api/live/scan", { cache: "no-store" }); if (r.ok) SC = await r.json(); } catch { /* 없으면 칸을 안 그림 */ } }
  let d;
  try {
    const r = await fetch("/api/live", { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    d = await r.json();
    if (!d.live || !d.live.areas || !d.live.areas.length) throw new Error("실시간 인구를 아직 못 받았어요");
  } catch (e) {
    if (!$("app").querySelector(".lst")) $("app").innerHTML = `<p class="eb">실시간 예보 현황</p><h1>실시간 도시데이터 인구를 기다리는 중이에요</h1><p class="wait">서버가 서울시 자료를 받으면 바로 보여 줘요 · 1분마다 다시 불러와요</p>${scanBlock(SC)}`;
    return;
  }
  const first = !L;
  // 이 화면을 연 동안 받은 마지막 서울시 예측·AI 판단(다음에 안 오면 「마지막으로 받은 값」으로)
  for (const z of d.live.areas) {
    if (z.none) continue;
    const o = LASTV[z.area] || (LASTV[z.area] = {}), at = hmTxt(z.t);
    if (z.seoulNext) { o.sn = z.seoulNext; o.snAt = at; }
    if (z.aiLv) { o.ai = z.aiLv; o.aiAt = at; }
  }
  // 처음 열 때 2시간 뒤 단계가 한 곳도 없으면 지도는 「지금」부터
  if (first && !d.live.areas.some((z) => z.aiLv)) MAPMODE = "now";
  const pin = d.live.areas.some((z) => z.area === PIN) ? PIN : "";
  const nA = d.live.areas.slice().sort((a, b) => (b.area === pin) - (a.area === pin) || (b.area === d.live.home) - (a.area === d.live.home) || (b.pct ?? -999) - (a.pct ?? -999));
  const changedAreas = new Set(nA.filter((z) => SIG[z.area] !== sig(z)).map((z) => z.area));
  if (!first && !changedAreas.size && d.live.got === L.got) { L = d.live; tick(); return; } // 그대로면 시각 글만
  // 앞 기록은 남기고 화면을 다시 그림
  const keep = $("log") ? $("log").innerHTML : "";
  RUN++; // 하던 움직임은 멈춤
  L = d.live; A = nA;
  render();
  if (keep) { $("log").innerHTML = keep; }
  const changed = [];
  A.forEach((z, i) => { if (changedAreas.has(z.area)) { blank(i); changed.push(i); } else filled(i); SIG[z.area] = sig(z); });
  drawMap();
  play(changed);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-m]");
  if (b) { MAPMODE = b.dataset.m; document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); drawMap(); return; }
  if (e.target.closest("#replay")) { A.forEach((z, i) => blank(i)); drawMap(); play(A.map((z, i) => i).filter((i) => !A[i].none)); return; }
  const p = e.target.closest(".smap .pin");
  if (p) { const i = A.findIndex((z) => z.area === p.dataset.a); const r = $("r" + i); if (r) { r.scrollIntoView({ behavior: "smooth", block: "center" }); r.classList.add("flash"); setTimeout(() => r.classList.remove("flash"), 1400); } }
});
let rz = 0;
addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(drawMap, 150); });

load();
setInterval(tick, 1000);
setInterval(() => { if (!document.hidden) load(); }, 60000);
