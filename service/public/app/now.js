// 실시간 보기(now.html): GET /api/live(기본 판, 읽기만)의 live = 서버가 10분마다 받아 쌓은 서울 실시간 인구(OA-21285)
//   번화가 10곳: 지금 실제(장소 인구 범위의 가운데) · 평소(같은 시각 지난 밤들) 대비 % · 서울시 예측 인구(FCST_PPLTN 첫 칸, 받은 시각이 :30 전이면 다음 정각·뒤면 그다음 정각)
//   · 2시간 뒤 단계(붐빔 예보 AI가 서울시 예측 인구를 받아 다시 판단, src/lvai.js), 아래 카드 숫자는 /verify.json 「서울시예측」
//   12/14 바꿈: 「1시간 뒤 우리 예보(규칙)」 칸을 뺌, 인구 숫자는 서울시 예측이 더 정확해(결과14) 그대로 받아 쓰고 AI는 단계 판단을 맡음
//   1분마다 다시 읽음, 받은 지 1시간 넘으면 「멈춤」이라고 밝힘
import { esc, num } from "/app/ui.js";

const $ = (id) => document.getElementById(id);
const LV = { "여유": "l1", "보통": "l2", "약간 붐빔": "l3", "붐빔": "l4" };
const lv = (t) => (t ? `<span class="lv ${LV[t] || "l2"}">${esc(t)}</span>` : "");
const sg = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : "0");
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const kstNow = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const ago = (t) => { if (!t) return null; const a = Date.parse(kstNow().replace(" ", "T") + ":00Z"), b = Date.parse(String(t).replace(" ", "T") + ":00Z"); return Number.isFinite(a - b) ? Math.round((a - b) / 60000) : null; };

function row(z, home) {
  if (z.none) return `<div class="rw"><p class="an">${esc(z.area)}</p><p class="fc none">아직 못 받음</p></div>`;
  const p = z.pct, w = p == null ? 0 : Math.min(50, Math.abs(p));
  const dv = p == null ? `<div class="dv"><div class="dvb"></div><p class="dvv">–</p></div>`
    : `<div class="dv"><div class="dvb" role="img" aria-label="평소보다 ${sg(p)}%"><i class="${p >= 0 ? "up" : "dn"}" style="width:${w}%"></i></div><p class="dvv">${sg(p)}%</p></div>`;
  const sn = z.seoulNext, chg = sn && z.now > 0 ? Math.round((sn.v / z.now - 1) * 100) : null;
  const se = sn ? `<p class="fc"><span class="lab">서울시 예측 인구 · 1시간쯤 뒤</span>${num(sn.v)}명<small>${esc(sn.t)}${chg == null ? "" : ` · 지금보다 ${sg(chg)}%`}</small></p>` : `<p class="fc none"><span class="lab">서울시 예측 인구 · 1시간쯤 뒤</span>이번엔 안 옴</p>`;
  const a = z.aiLv;
  const ai = a ? `<div class="ai"><span class="lab">2시간쯤 뒤 단계 · 붐빔 예보 AI</span><p class="al">${lv(a.lvl)}<b>${esc(a.t)}</b></p><p class="as">약간 붐빔 이상일 확률 ${a.hot < 1 ? "1% 미만" : `${Math.round(a.hot)}%`}</p><p class="as">서울시 예측 표시: ${esc(a.seoul)}</p></div>`
    : `<div class="ai none"><span class="lab">2시간쯤 뒤 단계 · 붐빔 예보 AI</span><p class="as">서울시 예측이 안 와 판단 안 함</p></div>`;
  return `<div class="rw${home ? " home" : ""}"><p class="an">${esc(z.area)}<small>${home ? "시연 상권 · " : ""}${esc(String(z.t).slice(11))} 받음</small></p>
    <p class="nw"><span class="lab">지금 실제</span>${num(z.now)}명<small>${lv(z.lvl)}</small></p>${dv}${se}${ai}</div>`;
}

// 아래 카드 셋: 서울시 숫자를 받아 쓰는 까닭 · AI가 단계를 다시 판단 · 누가 더 맞나(숫자는 verify.json, 못 읽으면 숫자 없이)
function cards(V) {
  const S = V && V.서울시예측, P = S && S.인구, D = S && S.단계;
  const c1 = P ? `1시간 뒤 인구를 서울시 예측은 ${r1(P["1"].서울시)}% 틀리고, 지금 인구에 지난 4주 같은 요일 변화를 곱한 우리 규칙은 ${r1(P["1"].규칙)}% 틀림(3시간 뒤는 ${r1(P["3"].서울시)}% 대 ${r1(P["3"].규칙)}%), 더 정확한 숫자를 그대로 받아 씀` : "서울시 실시간 도시데이터가 함께 주는 장소별 인구 예측, 우리 규칙보다 정확해 그대로 받아 씀";
  const c3 = D ? `<p class="n">헛경보 ${D.서울시표시.헛경보}번 → ${D.AI.헛경보}번</p><p>시험 ${D.시험밤}밤 ${num(D.AI.건수)}번 판단, 「약간 붐빔 이상」 기준 · 종합 점수 서울시 표시 ${D.서울시표시.F1} → AI ${D.AI.F1} · 대신 놓친 붐빔은 AI가 더 많음(${D.서울시표시.놓침}번 대 ${D.AI.놓침}번) · ${esc(S.작은표본)}</p>` : `<p>시험 결과는 AI 검증 결과에 있어요</p>`;
  return `<div class="k3">
      <div class="card"><h2><span class="badge sc">서울시</span>인구 숫자는 서울시 예측을 받아 씀</h2><p>${c1}</p></div>
      <div class="card"><h2><span class="badge ai1">붐빔 예보 AI</span>단계는 AI가 다시 판단</h2><p>서울시 예측에 붙은 단계 이름은 그 시각 실제 단계보다 기준이 낮아 「붐빔」을 너무 자주 말함, AI가 서울시 예측 인구·지금 인구·시각·장소를 보고 그 시각 서울시가 실제로 낼 단계를 판단(앞 밤들로 배운 분류 AI)</p></div>
      <div class="card"><h2><span class="badge ai1">붐빔 예보 AI</span>누가 더 맞나 · 1~3시간 뒤 단계</h2>${c3}<a class="cta" href="/ai#seoul">AI 검증 결과 보기</a></div>
    </div>`;
}

let VJ = null;
function render(L) {
  const A = (L.areas || []).slice().sort((a, b) => (b.area === L.home) - (a.area === L.home) || (b.pct ?? -999) - (a.pct ?? -999));
  const got = A.filter((z) => !z.none && z.t).map((z) => String(z.t)).sort().at(-1) || null, m = ago(got); // 받은 자료의 가장 늦은 시각(한국 시각 YYYY-MM-DD HH:MM)
  const stale = m != null && m > 60;
  const days = Math.min(...A.filter((z) => !z.none && z.days).map((z) => z.days)), same = A.filter((z) => !z.none).every((z) => z.same);
  $("app").innerHTML = `<p class="eb"><i class="dot" aria-hidden="true"></i>실시간 보기 · 서울 실시간 도시데이터</p>
    <h1>지금 서울 번화가 10곳, 평소보다 얼마나 붐비고 2시간쯤 뒤엔 어떨까</h1>
    <p class="how">서버가 서울시 실시간 인구를 10분마다(시연 상권) 또는 30분마다 받아 쌓음 · 마지막 자료 ${got ? esc(got.slice(5, 10).replace("-", "/") + " " + got.slice(11)) : "없음"}${m != null ? `(${m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`})` : ""}${stale ? " · 지금은 받기가 멈춰 있어 마지막 값을 보여요" : ""} · 평소 = 같은 시각 지난 ${Number.isFinite(days) ? `${days}밤` : "밤들"} 평균${same ? "(금·토 밤은 금·토끼리)" : ""}</p>
    <div class="lst" role="table" aria-label="번화가 10곳 지금과 2시간쯤 뒤">
      <div class="hd" role="row"><span>번화가</span><span>지금 실제</span><span>평소 대비(왼쪽 한산 · 오른쪽 붐빔)</span><span>서울시 예측 인구 · 1시간쯤 뒤</span><span><b class="hb">붐빔 예보 AI</b> 2시간쯤 뒤 단계</span></div>
      ${A.map((z) => row(z, z.area === L.home)).join("")}
    </div>
    ${cards(VJ)}
    <p class="src">자료: 서울 열린데이터광장 서울시 실시간 도시데이터(OA-21285) 인구 칸 · 지금 실제는 장소 인구 범위(최소~최대)의 가운데 · 여러 장소인 번화가(홍대·합정 3곳)는 인구를 더하고 단계는 첫 장소(홍대 관광특구) 기준 · 2시간쯤 뒤 단계는 서울시 예측 칸 중 2시간 뒤에 가장 가까운 시각(1시간 30분~2시간 30분 뒤, 표에 시각을 적음) · ${esc(L.bad ? `이번에 못 받은 곳: ${L.bad}` : "")}</p>`;
}

async function load() {
  if (!VJ) { try { const r = await fetch("/verify.json", { cache: "no-store" }); if (r.ok) VJ = await r.json(); } catch { VJ = null; } }
  try {
    const r = await fetch("/api/live", { cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    if (!d.live || !d.live.areas || !d.live.areas.length) throw new Error("실시간 인구를 아직 못 받았어요");
    render(d.live);
  } catch (e) {
    if (!$("app").querySelector(".lst")) $("app").innerHTML = `<p class="eb">실시간 보기</p><h1>서울 실시간 인구를 못 불러왔어요</h1><p class="err">${esc(String(e.message || e))}, 1분 뒤 다시 읽어요</p>`;
  }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
