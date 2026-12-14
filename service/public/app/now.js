// 실시간 보기(now.html): GET /api/live(기본 판, 읽기만)의 live = 서버가 10분마다 받아 쌓은 서울 실시간 인구(OA-21285)
//   번화가 10곳: 지금 실제(장소 인구 범위의 가운데) · 평소(같은 시각 지난 밤들) 대비 % · 1시간 뒤 우리 예보(규칙) · 서울시 예측(FCST_PPLTN)
//   1분마다 다시 읽음, 받은 지 1시간 넘으면 「멈춤」이라고 밝힘
import { esc, num } from "/app/ui.js";

const $ = (id) => document.getElementById(id);
const LV = { "여유": "l1", "보통": "l2", "약간 붐빔": "l3", "붐빔": "l4" };
const lv = (t) => (t ? `<span class="lv ${LV[t] || "l2"}">${esc(t)}</span>` : "");
const sg = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : "0");
const kstNow = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const ago = (t) => { if (!t) return null; const a = Date.parse(kstNow().replace(" ", "T") + ":00Z"), b = Date.parse(String(t).replace(" ", "T") + ":00Z"); return Number.isFinite(a - b) ? Math.round((a - b) / 60000) : null; };

function row(z, home) {
  if (z.none) return `<div class="rw"><p class="an">${esc(z.area)}</p><p class="fc none">아직 못 받음</p></div>`;
  const p = z.pct, w = p == null ? 0 : Math.min(50, Math.abs(p));
  const dv = p == null ? `<div class="dv"><div class="dvb"></div><p class="dvv">–</p></div>`
    : `<div class="dv"><div class="dvb" role="img" aria-label="평소보다 ${sg(p)}%"><i class="${p >= 0 ? "up" : "dn"}" style="width:${w}%"></i></div><p class="dvv">${sg(p)}%</p></div>`;
  const us = z.ahead ? `<p class="fc"><span class="lab">1시간 뒤 · 우리 예보</span>${num(z.ahead.v)}명<small>${esc(z.ahead.t)} · 지금보다 ${sg(z.ahead.chg)}%</small></p>` : `<p class="fc none"><span class="lab">1시간 뒤 · 우리 예보</span>예보 없음</p>`;
  const sn = z.seoulNext;
  const se = sn ? `<p class="fc"><span class="lab">1시간 뒤 · 서울시 예측</span>${num(sn.v)}명<small>${esc(sn.t)} ${lv(sn.lvl)}</small></p>` : `<p class="fc none"><span class="lab">1시간 뒤 · 서울시 예측</span>이번엔 안 옴</p>`;
  return `<div class="rw${home ? " home" : ""}"><p class="an">${esc(z.area)}<small>${home ? "시연 상권 · " : ""}${esc(String(z.t).slice(11))} 받음</small></p>
    <p class="nw"><span class="lab">지금 실제</span>${num(z.now)}명<small>${lv(z.lvl)}</small></p>${dv}${us}${se}</div>`;
}

function render(L) {
  const A = (L.areas || []).slice().sort((a, b) => (b.area === L.home) - (a.area === L.home) || (b.pct ?? -999) - (a.pct ?? -999));
  const got = A.filter((z) => !z.none && z.t).map((z) => String(z.t)).sort().at(-1) || null, m = ago(got); // 받은 자료의 가장 늦은 시각(한국 시각 YYYY-MM-DD HH:MM)
  const stale = m != null && m > 60;
  const days = Math.min(...A.filter((z) => !z.none && z.days).map((z) => z.days)), same = A.filter((z) => !z.none).every((z) => z.same);
  $("app").innerHTML = `<p class="eb"><i class="dot" aria-hidden="true"></i>실시간 보기 · 서울 실시간 도시데이터</p>
    <h1>지금 서울 번화가 10곳, 평소보다 얼마나 붐비고 1시간 뒤엔 어떨까</h1>
    <p class="how">서버가 서울시 실시간 인구를 10분마다(시연 상권) 또는 30분마다 받아 쌓음 · 마지막 자료 ${got ? esc(got.slice(5, 10).replace("-", "/") + " " + got.slice(11)) : "없음"}${m != null ? `(${m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`})` : ""}${stale ? " · 지금은 받기가 멈춰 있어 마지막 값을 보여요" : ""} · 평소 = 같은 시각 지난 ${Number.isFinite(days) ? `${days}밤` : "밤들"} 평균${same ? "(금·토 밤은 금·토끼리)" : ""}</p>
    <div class="lst" role="table" aria-label="번화가 10곳 지금과 1시간 뒤">
      <div class="hd" role="row"><span>번화가</span><span>지금 실제</span><span>평소 대비(왼쪽 한산 · 오른쪽 붐빔)</span><span>1시간 뒤 · 우리 예보</span><span>1시간 뒤 · 서울시 예측</span></div>
      ${A.map((z) => row(z, z.area === L.home)).join("")}
    </div>
    <div class="k3">
      <div class="card"><h2><span class="badge rule">규칙</span>우리 1시간 뒤 예보</h2><p>지금 인구 × 지난 4주 같은 요일 그 시각 변화, AI 아님 · 실시간 자료로 배우는 붐빔 예보 AI는 실험 중이라 끝나면 이 칸을 AI로 바꿈</p></div>
      <div class="card"><h2><span class="badge sc">서울시</span>서울시 예측</h2><p>서울 실시간 도시데이터가 함께 주는 장소별 인구 예측, 우리가 셈하지 않고 받은 그대로</p></div>
      <div class="card"><h2><span class="badge ai1">붐빔 예보 AI</span>누가 더 맞나</h2><p>두 예보를 그 시각 실제와 견준 결과는 재는 중, 지금까지 검증한 AI 숫자는 AI 검증 결과에 있어요</p><a class="cta" href="/ai">AI 검증 결과 보기</a></div>
    </div>
    <p class="src">자료: 서울 열린데이터광장 서울시 실시간 도시데이터(OA-21285) 인구 칸 · 지금 실제는 장소 인구 범위(최소~최대)의 가운데 · 여러 장소인 번화가(홍대·합정 3곳)는 더함 · ${esc(L.bad ? `이번에 못 받은 곳: ${L.bad}` : "")}</p>`;
}

async function load() {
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
