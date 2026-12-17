// 실시간 현황(now.html, 12/16까지 「실시간 보기」): GET /api/live(기본 판, 읽기만)의 live = 서버가 10분마다 받아 쌓은 서울 실시간 인구(OA-21285)
//   발달상권 10곳: 지금 실제(장소 인구 범위의 가운데) · 평소(같은 시각 지난 밤들) 대비 % · 서울시 실시간 인구 예측(FCST_PPLTN 첫 칸, 받은 시각이 :30 전이면 다음 정각·뒤면 그다음 정각)
//   · 2시간 뒤 단계(붐빔 예보 AI가 서울시 실시간 인구 예측을 받아 다시 판단, src/lvai.js), 아래 카드 숫자는 /verify.json 「서울시예측」
//   12/14 바꿈: 「1시간 뒤 우리 예보(규칙)」 칸을 뺌, 인구 숫자는 서울시 예측을 그대로 받아 쓰고(결과14) AI는 단계 판단을 맡음
//   1분마다 다시 읽음, 받은 지 1시간 넘으면 「멈춤」이라고 밝힘
//   12/14 23시 더함: AI 오늘 밤 조사(GET /api/live/scan, src/scan.js) = Claude가 웹 검색으로 찾은 오늘~사흘 뒤 밤 행사, 발달상권 줄에 그날 행사 수, 표 아래 목록
import { esc, num } from "/app/ui.js";

const $ = (id) => document.getElementById(id);
const LV = { "여유": "l1", "보통": "l2", "약간 붐빔": "l3", "붐빔": "l4" };
const lv = (t) => (t ? `<span class="lv ${LV[t] || "l2"}">${esc(t)}</span>` : "");
const sg = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : "0");
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const kstNow = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const ago = (t) => { if (!t) return null; const a = Date.parse(kstNow().replace(" ", "T") + ":00Z"), b = Date.parse(String(t).replace(" ", "T") + ":00Z"); return Number.isFinite(a - b) ? Math.round((a - b) / 60000) : null; };

// ?pin=성수: 둘러보기 첫 단계(12/17 기획자 지시, 대회장 성수 가안), 그 발달상권을 맨 위 「지금 대회장」 줄로, 행사 목록도 그 동네 먼저
const PIN = (() => { const p = new URLSearchParams(location.search).get("pin") || ""; return p.length <= 12 ? p : ""; })();
function row(z, home, pin) {
  if (z.none) return `<div class="rw"><p class="an">${esc(z.area)}</p><p class="fc none">아직 못 받음</p></div>`;
  const p = z.pct, w = p == null ? 0 : Math.min(50, Math.abs(p));
  const dv = p == null ? `<div class="dv"><div class="dvb"></div><p class="dvv">–</p></div>`
    : `<div class="dv"><div class="dvb" role="img" aria-label="평소보다 ${sg(p)}%"><i class="${p >= 0 ? "up" : "dn"}" style="width:${w}%"></i></div><p class="dvv">${sg(p)}%</p></div>`;
  const sn = z.seoulNext, chg = sn && z.now > 0 ? Math.round((sn.v / z.now - 1) * 100) : null;
  const se = sn ? `<p class="fc"><span class="lab">서울시 실시간 인구 예측 · 1시간쯤 뒤</span>${num(sn.v)}명<small>${esc(sn.t)}${chg == null ? "" : ` · 지금보다 ${sg(chg)}%`}</small></p>` : `<p class="fc none"><span class="lab">서울시 실시간 인구 예측 · 1시간쯤 뒤</span>이번엔 안 옴</p>`;
  const a = z.aiLv;
  const ai = a ? `<div class="ai"><span class="lab">2시간쯤 뒤 단계 · 붐빔 예보 AI</span><p class="al">${lv(a.lvl)}<b>${esc(a.t)}</b></p><p class="as">약간 붐빔 이상일 확률 ${a.hot < 1 ? "1% 미만" : `${Math.round(a.hot)}%`}</p><p class="as">서울시 혼잡도 예측: ${esc(a.seoul)}</p></div>`
    : `<div class="ai none"><span class="lab">2시간쯤 뒤 단계 · 붐빔 예보 AI</span><p class="as">서울시 예측이 안 와 판단 안 함</p></div>`;
  const ne = SC && Array.isArray(SC.events) ? SC.events.filter((e) => e.area === z.area && e.date === SC.day).length : 0;
  const evt = ne ? `<span class="evc">오늘 밤 행사 ${ne} · AI 조사</span>` : "";
  return `<div class="rw${home || pin ? " home" : ""}${pin ? " pin" : ""}"><p class="an">${esc(z.area)}<small>${pin ? "지금 대회장 · " : home ? "시연 상권 · " : ""}${esc(String(z.t).slice(11))} 받음</small>${evt}</p>
    <p class="nw"><span class="lab">지금 실제</span>${num(z.now)}명<small>${lv(z.lvl)}</small></p>${dv}${se}${ai}</div>`;
}

// 아래 카드 셋: 서울시 실시간 인구 예측을 받음 · AI가 단계를 다시 판단 · 서울시 혼잡도 예측보다 얼마나 나은가(숫자는 verify.json, 못 읽으면 숫자 없이)
//   12/14 22시 기획자 화면은 대표 비교만 간추려 보임: AI가 앞선 숫자(잘못된 경보·단계 맞힘·종합 점수)만 보임
function cards(V) {
  const S = V && V.서울시예측, D = S && S.단계;
  const c3 = D ? `<p class="n">잘못된 경보 ${D.서울시표시.헛경보}번 → ${D.AI.헛경보}번</p><p>정확도 ${r1(D.서울시표시.같음)}% → ${r1(D.AI.같음)}%(12월 둘째 주 시험 ${D.시험밤 || 5}밤) · 종합 점수 ${r1(D.서울시표시.F1)} → ${r1(D.AI.F1)} · 앞 밤들로만 배우고 학습하지 않은 다음 밤 ${num(D.AI.건수)}번 판단으로 검증, 「약간 붐빔 이상」 기준</p>` : `<p>시험 결과는 AI 검증 결과에 있어요</p>`;
  return `<div class="k3">
      <div class="card"><h2><span class="badge sc">서울시</span>서울시 실시간 인구 예측을 10분마다 받음</h2><p>서울 실시간 도시데이터가 장소마다 주는 1~12시간 뒤 예측 인구를 그대로 받아, 붐빔 예보 AI의 입력으로 씀</p></div>
      <div class="card"><h2><span class="badge ai1">붐빔 예보 AI</span>단계는 AI가 다시 판단</h2><p>서울시 예측에 붙은 단계 이름은 그 시각 실제 단계보다 기준이 낮아 「붐빔」을 너무 자주 말함, AI가 서울시 실시간 인구 예측·지금 인구·시각·장소를 보고 그 시각 서울시가 실제로 낼 단계를 판단(앞 밤들로 배운 분류 AI)</p></div>
      <div class="card"><h2><span class="badge ai1">붐빔 예보 AI</span>서울시 혼잡도 예측보다 정확 · 1~3시간 뒤 단계</h2>${c3}<a class="cta" href="/ai#seoul">AI 검증 결과 보기</a></div>
    </div>`;
}

// AI 오늘 밤 조사: 서울 열린데이터광장에 아직 없는 오늘~사흘 뒤 밤 행사(Claude 웹 검색), 서버 판(12·17시) 또는 미리 찾아 둔 판
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${WD[new Date(d + "T00:00:00Z").getUTCDay()]})`;
function scanBlock(S) {
  if (!S || !Array.isArray(S.events)) return "";
  const who = S.src === "server" ? `서버가 오늘 ${esc(String(S.t || "").slice(11))}에 Claude로 웹을 ${num(S.searches || 0)}번 검색해 찾음`
    : S.src === "pre" ? `미리 찾아 둔 판 · ${esc(String(S.t || "").slice(5, 10).replace("-", "/"))} ${esc(String(S.t || "").slice(11))} Claude 웹 검색`
    : "아직 조사 전";
  const E = S.effect && S.effect.큰 && Number.isFinite(S.effect.큰.chg) ? `<p class="sef">지난 약 4년치 서울 생활인구로 잰 행사 효과: 큰 행사 밤 그 동네 인구가 평소보다 ${sg(Math.round(S.effect.큰.chg * 10) / 10)}%${S.effect.큰.n ? `(${num(S.effect.큰.n)}밤)` : ""}</p>` : "";
  // 같은 발달상권·같은 이름은 한 줄(여러 날 이어지는 전시·공연), 큰 행사 먼저, 12줄까지
  const G = new Map();
  for (const e of S.events) {
    const k = e.area + "|" + e.name, g = G.get(k);
    if (!g) G.set(k, { ...e, d1: e.date, d2: e.date });
    else { if (e.date < g.d1) g.d1 = e.date; if (e.date > g.d2) g.d2 = e.date; if (!g.start && e.start) g.start = e.start; }
  }
  const SZ = { "큰": 0, "중간": 1, "작은": 2 };
  const GL = [...G.values()].sort((a, b) => (b.area === PIN) - (a.area === PIN) || (SZ[a.size] ?? 3) - (SZ[b.size] ?? 3) || a.d1.localeCompare(b.d1) || (a.start || "").localeCompare(b.start || ""));
  const more = GL.length > 12 ? `<p class="sw">그 밖 ${num(GL.length - 12)}건</p>` : "";
  const li = GL.slice(0, 12).map((e) => `<li><span class="sd">${esc(md(e.d1))}${e.d2 !== e.d1 ? `~${esc(md(e.d2))}` : e.start ? ` ${esc(e.start)}` : ""}</span><span class="sa">${esc(e.area)}</span><span class="sn">${esc(e.name)}<small>${esc([e.venue, e.size ? `${e.size} 행사` : ""].filter(Boolean).join(" · "))}</small></span>${/^https:\/\//.test(e.url || "") ? `<a class="su" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">출처</a>` : ""}</li>`).join("");
  return `<section class="scan" id="scan" aria-label="AI 오늘 밤 조사"><h2><span class="badge ai1">AI 조사</span>오늘부터 사흘 밤 행사, AI가 웹에서 찾음</h2>
    <p class="sw">공연·축제·경기처럼 서울 열린데이터광장에 아직 없는 오늘 밤 일을 Claude가 하루 두 번(12시·17시) 웹 검색으로 찾아 발달상권마다 묶음 · 출처 주소가 실제 검색 결과에 있던 것만 넣음 · ${who}</p>
    ${li ? `<ul class="sl">${li}</ul>${more}` : `<p class="sw">${esc(md(S.day))}~${esc(md(S.to || S.day))} 발달상권 10곳 근처에서 찾은 큰 행사가 없어요</p>`}${E}</section>`;
}

let VJ = null, SC = null, SCt = 0;
function render(L) {
  const pin = (L.areas || []).some((z) => z.area === PIN) ? PIN : "";
  const A = (L.areas || []).slice().sort((a, b) => (b.area === pin) - (a.area === pin) || (b.area === L.home) - (a.area === L.home) || (b.pct ?? -999) - (a.pct ?? -999));
  const got = A.filter((z) => !z.none && z.t).map((z) => String(z.t)).sort().at(-1) || null, m = ago(got); // 받은 자료의 가장 늦은 시각(한국 시각 YYYY-MM-DD HH:MM)
  const stale = m != null && m > 60;
  const days = Math.min(...A.filter((z) => !z.none && z.days).map((z) => z.days)), same = A.filter((z) => !z.none).every((z) => z.same);
  $("app").innerHTML = `<p class="eb"><i class="dot" aria-hidden="true"></i>서울시 · 실시간 혼잡도</p>
    <h1>지금 서울 발달상권 10곳, 평소보다 얼마나 붐비고 2시간쯤 뒤엔 어떨까</h1>
    <ol class="what" aria-label="이 화면에서 보는 것"><li><b>지금 사람 수</b><span>서울시 실시간 인구, 서버가 10~30분마다 받음</span></li><li><b>평소 대비</b><span>같은 요일·같은 시각 지난 밤들과 견줌</span></li><li><b>1~2시간 뒤</b><span>서울시 예측을 받아 붐빔 예보 AI가 단계로 다시 판단</span></li></ol>
    <p class="use">실시간 밤에는 손님 앱 서울 지도와 사장님 시간표가 이 값을 그대로 써요</p>
    <p class="how">서버가 서울시 실시간 인구를 10분마다(시연 상권) 또는 30분마다 받아 쌓음 · 마지막 자료 ${got ? esc(got.slice(5, 10).replace("-", "/") + " " + got.slice(11)) : "없음"}${m != null ? `(${m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`})` : ""}${stale ? " · 지금은 받기가 멈춰 있어 마지막 값을 보여요" : ""} · 평소 = 같은 시각 지난 ${Number.isFinite(days) ? `${days}밤` : "밤들"} 평균${same ? "(금·토 밤은 금·토끼리)" : ""}</p>
    <div class="lst" role="table" aria-label="발달상권 10곳 지금과 2시간쯤 뒤">
      <div class="hd" role="row"><span>발달상권</span><span>지금 실제</span><span>평소 대비(왼쪽 여유 · 오른쪽 붐빔)</span><span>서울시 실시간 인구 예측 · 1시간쯤 뒤</span><span><b class="hb">붐빔 예보 AI</b> 2시간쯤 뒤 단계</span></div>
      ${A.map((z) => row(z, !pin && z.area === L.home, z.area === pin)).join("")}
    </div>
    ${scanBlock(SC)}
    ${cards(VJ)}
    <p class="src">자료: 서울 열린데이터광장 서울 실시간 도시데이터(OA-21285) 인구 칸 · 지금 실제는 장소 인구 범위(최소~최대)의 가운데 · 여러 장소인 발달상권(홍대·합정 3곳)는 인구를 더하고 단계는 첫 장소(홍대 관광특구) 기준 · 2시간쯤 뒤 단계는 서울시 예측 칸 중 2시간 뒤에 가장 가까운 시각(1시간 30분~2시간 30분 뒤, 표에 시각을 적음) · ${esc(L.bad ? `이번에 못 받은 곳: ${L.bad}` : "")}</p>`;
}

async function load() {
  if (!VJ) { try { const r = await fetch("/verify.json", { cache: "no-store" }); if (r.ok) VJ = await r.json(); } catch { VJ = null; } }
  // AI 오늘 밤 조사는 10분마다만 다시 읽음(하루 두 번 바뀜)
  if (Date.now() - SCt > 600e3) { SCt = Date.now(); try { const r = await fetch("/api/live/scan", { cache: "no-store" }); if (r.ok) SC = await r.json(); } catch { /* 없으면 칸을 안 그림 */ } }
  try {
    const r = await fetch("/api/live", { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    if (!d.live || !d.live.areas || !d.live.areas.length) throw new Error("실시간 인구를 아직 못 받았어요");
    render(d.live);
  } catch (e) {
    if (!$("app").querySelector(".lst")) $("app").innerHTML = `<p class="eb">서울시 · 실시간 혼잡도</p><h1>서울 실시간 인구를 못 불러왔어요</h1><p class="err">${esc(String(e.message || e))}, 1분 뒤 다시 읽어요</p>${scanBlock(SC)}`;
  }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
