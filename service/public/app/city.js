// 서울시 화면(PC): 위 서울 야간경제 데이터(시연 밤, 날짜 고르기: 오늘 실시간·8/14~11/29 날마다, 발달상권 10곳 합) · 아래 일·월·년 통계
// 오늘 밤: 「지금 할 일」 띠(판단 · 왜 · 무엇을, 실증 구역 종로·을지로의 1시간 뒤 예보 + 구청 제안 단추), 오늘 밤 지금까지 숫자 넷과 방금 일어난 일,
//   서울 발달상권 10곳 1시간 뒤 예보 지도·순위, 골목 가게 빈자리, 고른 동네 예보와 실제 그림
// 숫자는 모두 같은 밤 자료(data.json, 서버 예보 줄과 같은 밤)와 이 방 기록에서만 셈, 지어낸 비교 없음(지난주 대비처럼 방에 없는 비교는 안 넣고 방 안의 분모로 견줌)
// 구청 제안 단추는 이 방을 연 기기(시연 관리자 화면 열쇠가 있는 PC)에서만 보임, 주소: /city?r=방(#stats면 통계 자리로, 옛 주소 #report도 통계로)
import { ROOM, esc, won, num, store, connect, api, level, lvTag } from "./ui.js";
import * as SC from "./score.js";
import { usualOf, wentOf } from "./brief.js";
import { ST, loadStats, statsSection, statsAct, statsCh } from "./stats.js";
import { fullBy, openFor, closedNow } from "./course.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const mine = ROOM ? store.get("demo." + ROOM) : null;
const AREA = "종로·을지로"; // 실증 구역(12/10 홍대·합정에서 바꿈, 서버 src/live.js AREA와 같게)
const FILL = ["#B8BCC6", "#209993", "#A1790C", "#BC3181", "#7B0F31"]; // 0 = 자료 없음
const LABEL = { "홍대·합정": [-22, -2, "end"], 신촌: [0, -18, "middle"], "종로·을지로": [0, -18, "middle"], 이태원: [-14, 16, "end"], 성수: [0, -18, "middle"],
  건대입구: [14, -10, "start"], 강남역: [16, 5, "start"], 잠실: [16, 5, "start"], 사당: [0, 28, "middle"], 신림: [-16, 5, "end"] };
// 둘째 줄: 위 「서울 야간경제 데이터」, 아래 「일·월·년 통계」(발달상권 10곳 밤 인구, 2017~2026)
//   일일 보고서는 빼고, 예보 정확도는 머리줄 「AI 검증 결과」에 있음(옛 주소 #acc는 그리로, #report는 통계로)
const TABS = [["today", "서울 야간경제 데이터"], ["stats", "일·월·년 통계"]];
const TABSET = { today: 1, stats: 1, report: 1 };
if (location.hash === "#acc") location.replace("/ai#seoul");
// 한국 시각(머리줄 받은 시각), 서버와 이 PC 시각 차이(S.off)를 더해 셈
const kst = (ms) => new Date(ms + 9 * 3600e3);
const two = (n) => String(n).padStart(2, "0");
const hm = (ms) => { const t = kst(ms); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}`; };
const hms = (ms) => `${hm(ms)}:${two(kst(ms).getUTCSeconds())}`;
// 한 장이라 처음엔 맨 위부터, 주소가 #stats(옛 #report)면 처음 그릴 때 통계 자리로
const tab0 = () => "today";
const S = { snap: null, D: null, tab: tab0(), busy: false, err: "", bad: "",
  aiOn: null, cfm: false, area: AREA, off: 0, pick: null, ph: null, cal: false, calM: null,
  link: "", got: 0, down: false, prev: null, bump: {}, adv: null, advKey: "", more: false, goto: /^#(stats|report)$/.test(location.hash) ? "stats" : null };

const sign = (p) => (p > 0 ? "+" : "") + p + "%";
// 사람 수는 한 화면에서 늘 「만」 꼴(통계 칸 stats.js와 같은 규칙): 1만 넘으면 소수 첫째 자리(7.5만), 1만 아래(실시간 장소 1곳인 작은 발달상권)는 둘째 자리(0.45만)
const man = (x) => { const r = Math.round(x / 1e3) / 10; return r >= 1 ? r.toFixed(1) + "만" : (Math.round(x / 100) / 100).toFixed(2) + "만"; };
const ppl = (x) => man(x) + " 명"; // 제목·띠: 「7.5만 명」
const manS = (x) => (x / 1e4).toFixed(x >= 1e4 ? 1 : 2) + "만"; // 그림 끝 이름표: 좁은 그림(폰)에도 들어가게 짧게, 1만 아래는 소수 둘째 자리(실제·예보가 「0.4만」으로 같아 보이지 않게)
// 서버 시각과 이 PC 시각 차이(S.off)를 빼고 셈
const ago = (at) => { const n = Math.max(0, Math.floor((Date.now() + S.off - at) / 60e3)); return n < 1 ? "방금" : n < 60 ? `${n}분 전` : `${Math.floor(n / 60)}시간 전`; };
const dayOf = (id, w) => { const [, m, d] = id.split("-").map(Number); return `${m}월 ${d}일(${w})`; };

// ---------- 자료 셈 ----------
// 9월 11일 다시 보기는 data.json 생활인구(동 합), 실시간 밤(어젯밤·지금 실제)은 서버가 센 발달상권 사람 수(fc.abs), 없는 시각은 null
// S.pick: 「다른 밤 보기」로 고른 지난 밤(시각마다 AI 예보와 실제가 있는 밤, data.json night.nights), 고르면 그 밤 생활인구로 셈
// 날마다 자료(city_days.json, tools/서울시_날마다_넣기.py): 2026-08-14~11-29 모든 요일, 동마다 19~3시 a·b·n·r(10명 단위), data.json 금·토 32밤과 같은 예보 파일
//   S.pick = "live"는 오늘 실시간(판의 live, 서울시 실시간 도시데이터 지금 인구), 날짜면 그 밤
let DAYS = null;
const DREC = {};
function dayRec(k) {
  if (S.D.night.nights[k]) return S.D.night.nights[k];
  if (DREC[k]) return DREC[k];
  const x = DAYS?.days?.[k];
  if (!x) return null;
  const r = { w: x.w, tag: x.tag };
  if (x.f) r.f = x.f;
  for (const [c, v] of Object.entries(x.c)) r[c] = Object.fromEntries(DAYS.keys.map((key, j) => [key, v.slice(j * 9, j * 9 + 9).map((y) => (y == null ? null : y * DAYS.unit))]));
  return (DREC[k] = r);
}
// 고른 밤의 갈래: "fc" = 실제가 아직 없고 AI 예보만(앞으로 밤), "a" = 실제·평소만(그 밤 AI 예보를 저장해 두지 않은 밤), "" = 실제와 AI 예보 다 있음
const kindOf = (N) => (!N ? "" : N.f ? "fc" : Object.values(N).some((v) => v && v.a && v.n && v.n.every((y) => y == null)) ? "a" : "");
const fcDay = () => !!(S.pick && S.pick !== "live" && dayRec(S.pick)?.f);
const mdOf = (k) => (k ? `${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일` : "");
// 서버가 날마다 받아 쌓은 서울 생활인구(GET /api/city_days, src/spop.js)를 날마다 자료 뒤에 이어 붙임
//   사람 수 → 10명 단위로, 평소 = 같은 요일 지난 4주 실제 평균(파일과 같은 규칙, 4주 다 있을 때만), 예보만 있던 밤은 실제로 바꿈
function mergeServer(j) {
  if (!DAYS || !j || !j.nights) return 0;
  const WDK = "일월화수목금토", A = {}, codes = Object.keys(Object.values(DAYS.days)[0].c);
  for (const [k, v] of Object.entries(DAYS.days)) if (!v.f) A[k] = Object.fromEntries(codes.map((c) => [c, v.c[c].slice(0, 9)]));
  const add = Object.keys(j.nights).filter((k) => !A[k] && codes.every((c) => Array.isArray(j.nights[k][c]) && j.nights[k][c].length === 9)).sort();
  for (const k of add) A[k] = Object.fromEntries(codes.map((c) => [c, j.nights[k][c].map((y) => Math.round(y / DAYS.unit))]));
  for (const k of add) {
    const ps = [7, 14, 21, 28].map((d) => new Date(Date.parse(k + "T00:00:00Z") - d * 864e5).toISOString().slice(0, 10)), ok = ps.every((p) => A[p]);
    DAYS.days[k] = { w: WDK[new Date(k + "T00:00:00Z").getUTCDay()], tag: "", c: Object.fromEntries(codes.map((c) => [c, [...A[k][c], ...(ok ? A[k][c].map((_, i) => Math.round(ps.reduce((t, p) => t + A[p][c][i], 0) / 4)) : Array(9).fill(null)), ...Array(18).fill(null)]])) };
    delete DREC[k];
    if (k > (DAYS.actual_last || DAYS.last)) DAYS.actual_last = k;
    if (k > DAYS.last) DAYS.last = k;
  }
  if (j.lag) DAYS.lag = j.lag;
  return add.length;
}
const hasDay = (k) => !!(S.D.night.nights[k] || DAYS?.days?.[k]);
// 발달상권 10곳 합: 서울 발달상권 10곳(19개 동)을 더한 값(「서울 전체」라 부르면 서울 모든 동으로 읽혀 이름을 바꿈)
const ALL = "발달상권 10곳 합";
const ALLN = "발달상권 10곳 합";
const nameOf = (a) => (a === ALL ? ALLN : a);
const codesOf = (a) => (a === ALL ? Object.values(S.D.org).flatMap((o) => o.codes) : S.D.org[a].codes);
const rtOn = () => !S.pick && S.snap.fc.src === "rt";
const night = () => (S.pick ? dayRec(S.pick) : S.D.night.nights[S.snap.fc.night]);
const rtSum = (key, i) => { let t = 0; for (const a of Object.keys(S.D.org)) { const v = S.snap.fc.abs[a]?.[key]?.[i]; if (v == null) return null; t += v; } return t; };
// 지난 밤 동 합: 동 하나라도 값이 없으면(예보만 있는 밤의 실제 등) null
const nightSum = (area, key, i) => { let t = 0; for (const c of codesOf(area)) { const v = night()[c]?.[key]?.[i]; if (v == null) return null; t += v; } return t; };
const sumOf = (area, key, i) => rtOn() ? (area === ALL ? rtSum(key, i) : S.snap.fc.abs[area]?.[key]?.[i] ?? null) : nightSum(area, key, i);
const pctOf = (area, key, i) => { const v = sumOf(area, key, i), b = sumOf(area, "b", i); return v == null || !b ? null : Math.round((v / b - 1) * 100); };
// 지도·순위·띠의 예보: 1시간 전, 없으면 낮 12시 예보(지금 실제 밤에 아직 안 온 시각)
const fcOf = (area, i) => pctOf(area, "r", i) ?? pctOf(area, "n", i);
const lvOf = (p) => (p == null ? { lv: 0, name: "자료 없음" } : level(p));
// 지금 실제 낮: 이 밤 실제·1시간 전이 아직 없고 낮 12시 예보만 있음 → 그림은 낮 12시 예보 선을 밤 전체에 그림
//   앞으로 밤(fcDay, 실제가 아직 없고 미리 낸 AI 예보만)도 같은 모양으로 그림
const noonOnly = (area) => (rtOn() || fcDay()) && S.D.night.h.every((_, i) => sumOf(area, "a", i) == null && sumOf(area, "r", i) == null);
const noonName = () => (fcDay() ? `AI 예보(${mdOf(dayRec(S.pick).f)}까지 자료로)` : `${AIp()}낮 12시 예보`);
const sg = (p) => (p == null ? "–" : sign(p));
const usual = () => usualOf(S.pick && S.pick !== "live" ? { src: "", w: dayRec(S.pick).w } : S.snap.fc);
// 실시간 밤(지금 실제·어젯밤) 예보는 AI 모델이 아니라 지금 인구 × 지난 4주 같은 요일 시각별 변화(src/shape.json)라 「AI」를 붙이지 않음(#38), 9월 11일 다시 보기는 저장된 AI 모델 예보
const AIp = () => (rtOn() ? "" : "AI ");
// 실시간 밤에 그 번화가 낮 12시 예보에 큰 행사 효과를 씌웠으면 이름표에 「(행사 반영)」(12/16 기획자 승인 문구 2)
const evTag = (d, A) => (rtOn() && d && d.fc && d.fc.abs && d.fc.abs[A] && d.fc.abs[A].ev ? "(행사 반영)" : "");
// 9월 11일 다시 보기: 그날 큰 행사를 반영했을 때 낮 12시 예보 오차 견줌(12/16 기획자 승인 문구 3)
const evrLine = (d) => { const e = !rtOn() && d && d.fc && d.fc.evr; return e ? `<p class="acc">그날 ${esc(e.short)}로 일대 혼잡, AI 조사가 찾은 큰 행사를 반영하면 낮 12시 예보 오차 ${e.e0.toFixed(1)}%p → <b>${e.e1.toFixed(1)}%p</b></p>` : ""; };
// 1시간 전 예보의 평균 오차(예보 그림의 옅은 띠, #63 점검 17): data.json에 든 학습에 안 쓴 가을 밤(첫밤부터)의 그 동네 동 합 |예보 ÷ 실제 − 1| 평균, 지어낸 범위 아님
const ERR = {};
function errOf(area) {
  if (area in ERR) return ERR[area];
  const N = S.D.night, first = N.all?.첫밤, ids = first ? Object.keys(N.nights).filter((k) => k >= first) : [];
  let t = 0, n = 0;
  const ws = new Set();
  for (const k of ids) {
    const nt = N.nights[k];
    ws.add(nt.w);
    N.h.forEach((_, i) => {
      let a = 0, r = 0;
      for (const c of codesOf(area)) { a += nt[c]?.a?.[i] ?? NaN; r += nt[c]?.r?.[i] ?? NaN; }
      if (a > 0 && Number.isFinite(r)) { t += Math.abs(r / a - 1); n++; }
    });
  }
  return (ERR[area] = n ? { e: t / n, nights: ids.length, ws: [...ws] } : null);
}

// ---------- 지도(동 모양은 한 번만 셈) ----------
const MW = 620, MH = 430;
let MAPW = 620; // 지도가 화면에 그려진 폭(fitChart에서 잼)
let geo = null;
function geom() {
  if (geo) return geo;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const v of Object.values(S.D.dongs)) {
    const n = v.d.match(/-?\d+\.?\d*/g).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
  }
  const pad = 14, s = Math.min((MW - 2 * pad) / (x1 - x0), (MH - 2 * pad) / (y1 - y0));
  const of = {};
  for (const [a, o] of Object.entries(S.D.org)) for (const c of o.codes) of[c] = a;
  geo = { s, ox: (MW - (x1 - x0) * s) / 2 - x0 * s, oy: (MH - (y1 - y0) * s) / 2 - y0 * s, of };
  return geo;
}
function mapSvg(lv) {
  const { s, ox, oy, of } = geom();
  const paths = Object.entries(S.D.dongs).map(([c, v]) => { const a = of[c]; return `<path d="${v.d}" fill="${a ? FILL[lv[a]] : "var(--r3)"}"${a ? ' fill-opacity="0.55"' : ""}/>`; }).join("");
  // 점·이름은 모든 칸을 그린 뒤 맨 위에
  // 12/16: 지도 칸이 좁아지면(1240 폭·폰) 16 글씨가 화면에서 9~13px로 작아졌음 → 그려진 폭(MAPW)에 맞춰 글씨·간격을 키워 늘 15px 넘게
  const k = Math.max(1, (15.5 * MW) / (16 * MAPW)), fs = 16 * k;
  const wl = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x1100 ? fs : fs * 0.6), 0);
  const order = Object.keys(S.D.org).sort((a, b) => (b === S.area) - (a === S.area) || (lv[b] || 0) - (lv[a] || 0));
  const shown = {}, taken = [];
  for (const a of order) {
    const o = S.D.org[a], cx = o.c[0] * s + ox, cy = o.c[1] * s + oy, w = wl(a);
    // 정해 둔 자리 → 위 → 왼쪽 → 오른쪽 → 아래 차례로 빈 곳(고른 동네는 정해 둔 자리 그대로)
    const cands = [LABEL[a] || [0, -16, "middle"], [0, -16, "middle"], [-14, 5, "end"], [14, 5, "start"], [0, 26, "middle"]];
    for (const [dx, dy, anc] of a === S.area ? cands.slice(0, 1) : cands) {
      const lx = cx + dx * k, ly = cy + dy * k, L = anc === "end" ? lx - w : anc === "middle" ? lx - w / 2 : lx, bx = [L - 2, ly - fs * 0.85, L + w + 2, ly + fs * 0.2];
      const dotsHit = Object.values(S.D.org).some((q) => { const qx = q.c[0] * s + ox, qy = q.c[1] * s + oy; return q !== o && qx > bx[0] - 6 && qx < bx[2] + 6 && qy > bx[1] - 6 && qy < bx[3] + 6; });
      const out = bx[0] < 0 || bx[2] > MW || bx[1] < 0 || bx[3] > MH;
      if (a !== S.area && (out || dotsHit || taken.some((t) => t[0] < bx[2] && bx[0] < t[2] && t[1] < bx[3] && bx[1] < t[3]))) continue;
      taken.push(bx); shown[a] = [lx, ly, anc]; break;
    }
  }
  const dots = Object.entries(S.D.org).map(([a, o]) => {
    const cx = o.c[0] * s + ox, cy = o.c[1] * s + oy, me = a === S.area, lb = shown[a];
    return `<g class="pin" data-act="area" data-a="${esc(a)}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="24" fill="transparent"/>
      ${me ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="17" fill="none" stroke="var(--ink)" stroke-width="3"/>` : ""}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${me ? 11 : 9}" fill="${FILL[lv[a]]}" stroke="var(--lc)" stroke-width="2"/>
      ${lb ? `<text x="${lb[0].toFixed(1)}" y="${lb[1].toFixed(1)}" text-anchor="${lb[2]}" font-size="${fs.toFixed(1)}" font-weight="${me ? 800 : 700}" fill="var(--l1)" stroke="var(--lc)" stroke-width="${(4 * k).toFixed(1)}" paint-order="stroke">${esc(a)}</text>` : ""}</g>`;
  }).join("");
  return `<svg viewBox="0 0 ${MW} ${MH}" role="img" aria-label="서울 발달상권 10곳 1시간 뒤 붐빔 예보 지도">
    <g transform="translate(${ox.toFixed(1)},${oy.toFixed(1)}) scale(${s.toFixed(4)})" stroke="var(--lc)" stroke-width="${(0.8 / s).toFixed(3)}" stroke-linejoin="round">${paths}</g>${dots}</svg>`;
}

// ---------- 고른 동네 밤 사람 수 그림(처음은 실증 구역) ----------
// 그림 이름표 글자 폭을 화면 글꼴 그대로 잼(15px 굵게), 못 재면 어림셈
let MEASURE;
const measure = () => {
  if (MEASURE !== undefined) return MEASURE;
  try { const c = document.createElement("canvas").getContext("2d"); c.font = `700 15px ${getComputedStyle(document.body).fontFamily}`; MEASURE = c; } catch { MEASURE = null; }
  return MEASURE;
};
// 마지막으로 값이 있는 시각(지금 실제 밤은 이번 시 자료가 아직 안 왔을 수 있음)
const lastOf = (arr, to) => { for (let i = to; i >= 0; i--) if (arr[i] != null) return i; return -1; };
// 그림 폭은 실제 칸 폭에 맞춰 다시 셈(글씨가 늘 15px로 보이게)
// 위 28px: 지금 세로선 위 「예보 +19% · 실제 +18%」 한 줄과 세로축 「만 명」 자리(#63 점검 17)
let CW = 680, X1 = CW - 80;
const CH = 318, X0 = 52, Y0 = 46, Y1 = 272;
function chartSvg(hi, ni) {
  const H = S.D.night.h, n = H.length;
  const A = S.area, a = H.map((_, i) => sumOf(A, "a", i)), b = H.map((_, i) => sumOf(A, "b", i)), noon = noonOnly(A);
  const r = H.map((_, i) => sumOf(A, noon ? "n" : "r", i));
  // 낮 12시 예보 선: 밤에 1시간마다 다시 예보한 선(r)과 같은 시각까지만 그려 예보가 바뀐 것을 견줌(그 뒤까지 그리면 좁은 화면에서 이름표 자리가 없음, 낮만 있을 때는 r이 곧 낮 12시 예보라 따로 안 그림)
  const nn = noon ? H.map(() => null) : H.map((_, i) => sumOf(A, "n", i));
  if (noon) ni = n - 1;
  const all = [...a.slice(0, hi + 1), ...b, ...r.slice(0, ni + 1), ...nn.slice(0, ni + 1)].filter((v) => v != null);
  if (!all.length) return `<p class="none">${esc(A)} 실시간 인구 자료가 아직 없음</p>`;
  const ai = lastOf(a, hi), ri = noon ? (r[hi] != null ? hi : -1) : lastOf(r, ni), bi = lastOf(b, n - 1);
  // 옅은 띠: 1시간 전 예보 ± 가을 밤 평균 오차(9월 11일처럼 저장된 AI 예보 밤만, 실시간 밤 예보는 AI 모델이 아니라 오차 자료 없음)
  const eb = !noon && !rtOn() ? errOf(A) : null;
  const mx = Math.max(...all, ...(eb ? r.slice(0, ni + 1).filter((v) => v != null).map((v) => v * (1 + eb.e)) : []));
  // 눈금: 0부터 1·2·5 단위로 4~5칸(예 0·5·10·15·20만 명, 작은 발달상권은 0·0.2·0.4…), 홀수 눈금(1·3·5…)이 생기지 않게(#63 점검 17)
  const raw = Math.max(mx, 1) / 5, pw = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * pw).find((s) => s >= raw - 1e-9);
  const lo = 0;
  let top = Math.max(step, Math.ceil(mx / step - 1e-9) * step);
  // 맨 위 점과 그림 끝 사이에 이름표 한 줄(28px) 자리가 없으면 눈금 한 칸 더
  if (((top - mx) / (top - lo)) * (Y1 - Y0) < 28) top += step;
  const x = (i) => X0 + (i * (X1 - X0)) / (n - 1), y = (v) => Y1 - ((v - lo) / (top - lo)) * (Y1 - Y0);
  // 빈 칸에서 선을 끊음
  const line = (arr, from, to) => { let d = "", pen = false; for (let i = from; i <= to; i++) { if (arr[i] == null) { pen = false; continue; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(arr[i]).toFixed(1)}`; pen = true; } return d; };
  let g = "";
  const dig = step < 1e3 ? 2 : 1;
  for (let v = lo; v <= top + 1e-6; v += step) g += `<line x1="${X0}" x2="${X1}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--lln)"/><text x="${X0 - 10}" y="${(y(v) + 5).toFixed(1)}" text-anchor="end" font-size="15" fill="var(--l3)">${+(v / 1e4).toFixed(dig)}</text>`;
  g += `<text class="unitx" x="${X0 - 10}" y="${Y0 - 20}" text-anchor="start" font-size="15" fill="var(--l3)">만 명</text>`;
  const every = CW < 520 ? 2 : 1;
  const xl = H.map((h, i) => (i !== hi && (i % every || (every > 1 && Math.abs(i - hi) < 2)) ? "" : `<text x="${x(i).toFixed(1)}" y="${Y1 + 26}" text-anchor="middle" font-size="15" fill="${i === hi ? "var(--l1)" : "var(--l3)"}" font-weight="${i === hi ? 800 : 500}">${h}시</text>`)).join("");
  const lab = (i, v, t, dy, anc = "start", dx = 10) => `<text x="${(x(i) + dx).toFixed(1)}" y="${(y(v) + dy).toFixed(1)}" text-anchor="${anc}" font-size="15" font-weight="700" fill="var(--l1)" stroke="var(--lc)" stroke-width="4" paint-order="stroke">${t}</text>`;
  // 끝 이름표 자리: 점의 네 귀퉁이 가운데 선(실제·예보·평소·지금 세로선)·다른 이름표·그림 밖에 가장 덜 닿는 곳
  // (동네·시각마다 선이 오르내리는 방향이 달라 한 자리로 고정하면 글자 위로 선이 지나감)
  const segs = [], boxes = [];
  const addSegs = (arr, to) => { for (let i = 0; i < to; i++) if (arr[i] != null && arr[i + 1] != null) segs.push([x(i), y(arr[i]), x(i + 1), y(arr[i + 1])]); };
  addSegs(a, hi); addSegs(r, ni); addSegs(b, n - 1); addSegs(nn, ni); segs.push([x(hi), Y0 - 6, x(hi), Y1]);
  const wOf = (t) => { const m = measure(); return 1.1 * (m ? m.measureText(t).width : [...t].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x1100 ? 15 : 9.5), 0)) + 4; }; // 잰 폭이 그려진 폭보다 조금 좁게 나와 여유
  // 지금 칸 위 한 줄: 그 시각 예보와 실제(평소 대비 %), 예보가 맞았는지 그림 안에서 바로 읽힘(#63 점검 17)
  const pa = ai === hi && !noon ? pctOf(A, "a", hi) : null, pr = pa != null ? pctOf(A, "r", hi) : null;
  let ann = "";
  if (pa != null && pr != null) {
    // 왼쪽 위 「만 명」 글자와 겹치지 않게 그 오른쪽부터(12/16 기획자 지시: 폰 폭에서 「만 명」 위에 이 줄이 겹쳤음)
    const t = `${H[hi]}시 예보 ${sign(pr)} · 실제 ${sign(pa)}`, w = wOf(t), uR = X0 - 10 + wOf("만 명") + 8, cx = Math.min(Math.max(x(hi), X0 + w / 2, uR + w / 2), CW - 4 - w / 2);
    boxes.push([cx - w / 2, Y0 - 32, cx + w / 2, Y0 - 10]);
    ann = `<text class="ann" x="${cx.toFixed(1)}" y="${Y0 - 16}" text-anchor="middle" font-size="15" font-weight="800" fill="var(--l1)">${t}</text>`;
  }
  const touch = (bx) => segs.reduce((sum, [x1, y1, x2, y2]) => {
    for (let j = 0; j <= 24; j++) { const px = x1 + ((x2 - x1) * j) / 24, py = y1 + ((y2 - y1) * j) / 24; if (px > bx[0] - 3 && px < bx[2] + 3 && py > bx[1] - 3 && py < bx[3] + 3) sum++; }
    return sum;
  }, 0) + boxes.filter((o) => o[0] < bx[2] && bx[0] < o[2] && o[1] < bx[3] && bx[1] < o[3]).length * 1e4 + (bx[0] < X0 || bx[2] > CW - 4 || bx[1] < Y0 - 8 || bx[3] > Y1 + 6 ? 1e4 : 0); // 글자끼리·그림 밖은 선보다 훨씬 나쁨
  // 후보: 오른쪽 위·아래, 왼쪽 위·아래(order로 먼저 볼 순서), 그다음 바로 위·아래 가운데, 한 칸 더 위·아래
  const SPOTS = [[10, -12], [10, 22], [-10, -12], [-10, 22]], MORE = [[0, -14], [0, 30], [10, -30], [10, 40], [-10, -30], [-10, 40]];
  const spots = (i, v, t, order) => {
    const w = wOf(t), cx = x(i), cy = y(v);
    const near = [...order.map((k) => SPOTS[k]), ...MORE].map(([dx, dy]) => {
      const Yb = cy + dy, L = dx > 0 ? cx + dx - 2 : dx < 0 ? cx + dx - w + 2 : cx - w / 2, bx = [L, Yb - 16, L + w, Yb + 5];
      return { i, v, t, dx, dy, bx, n: touch(bx) };
    });
    // 오른쪽 끝 점(좁은 폰 화면): 시각 붙은 이름표가 오른쪽에 안 들어가고 왼쪽은 지금 세로선을 덮으면, 그림 오른쪽 끝에 맞춰 점 바로 아래·위에 둠
    const R0 = CW - 4, L0 = R0 - w;
    const edge = L0 <= cx + 10 && L0 >= X0 ? [22, 40, -12].map((dy) => {
      const Yb = cy + dy, bx = [L0, Yb - 16, R0, Yb + 5];
      return { i, v, t, dx: R0 - cx, dy, edge: true, bx, n: touch(bx) };
    }) : [];
    return [...near, ...edge];
  };
  const met = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  const draw = (o) => lab(o.i, o.v, o.t, o.dy, o.edge ? "end" : o.dx > 0 ? "start" : o.dx < 0 ? "end" : "middle", o.dx);
  // 「실제」와 「예보」 이름표는 따로 고르면 서로 막힐 수 있어 둘을 함께 고름(먼저 볼 순서가 앞선 짝이 같은 점수면 이김)
  const pair = (A, R) => {
    let best = null;
    for (const p of A) for (const q of R) { const sc = p.n + (q ? q.n + (met(p.bx, q.bx) ? 1e4 : 0) : 0); if (!best || sc < best.sc) best = { sc, p, q }; }
    return best;
  };
  const dot = (i, v, c) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="5.5" fill="${c}" stroke="var(--lc)" stroke-width="2.5"/>`;
  if (every === 1 && bi >= 0) boxes.push([x(bi) + 10, y(b[bi]) - 10, x(bi) + 10 + wOf("평소"), y(b[bi]) + 9]); // 「평소」 이름표 자리
  // 이름표에 시각을 붙임: 22시 실제와 23시 예보가 나란히 있어 「예보가 2만 명 틀렸나」로 읽히지 않게(#63 점검 17)
  const Rs = ri >= 0 && (noon || ni !== hi) ? spots(ri, r[ri], `${noon ? (fcDay() ? `${H[ri]}시 AI 예보` : "낮 12시 예보") : `${H[ri]}시 예보`} ${manS(r[ri])}`, [0, 1, 2, 3]) : [null];
  const lb2 = ai >= 0 ? pair(spots(ai, a[ai], `${H[ai]}시 실제 ${manS(a[ai])}`, [2, 3, 0, 1]), Rs) : { p: null, q: Rs[0] && Rs.reduce((m, o) => (o.n < m.n ? o : m)) };
  const labA = lb2.p ? draw(lb2.p) : "", labR = lb2.q ? draw(lb2.q) : "";
  const band = eb ? (() => {
    const js = r.map((v, i) => i).filter((i) => i <= ni && r[i] != null);
    if (js.length < 2) return "";
    const up = js.map((i) => `${x(i).toFixed(1)},${y(r[i] * (1 + eb.e)).toFixed(1)}`), dn = js.slice().reverse().map((i) => `${x(i).toFixed(1)},${y(r[i] * (1 - eb.e)).toFixed(1)}`);
    return `<polygon class="eband" points="${[...up, ...dn].join(" ")}" fill="var(--ink)" fill-opacity="0.16"/>`;
  })() : "";
  const hit = H.map((_, i) => `<rect data-hx="${i}" x="${(x(i) - (X1 - X0) / (n - 1) / 2).toFixed(1)}" y="${Y0}" width="${((X1 - X0) / (n - 1)).toFixed(1)}" height="${Y1 - Y0}" fill="transparent"/>`).join("");
  return `<svg viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${esc(A)} 19시~3시 사람 수: ${noon ? noonName() : `실제, ${AIp()}1시간 전 예보, ${AIp()}낮 12시 예보`}, 평소">
    ${g}${xl}
    ${band}
    <line x1="${x(hi).toFixed(1)}" x2="${x(hi).toFixed(1)}" y1="${Y0 - 6}" y2="${Y1}" stroke="var(--t3)" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="${line(b, 0, n - 1)}" fill="none" stroke="#8A8F9C" stroke-width="2" stroke-dasharray="6 5"/>
    ${nn.some((v) => v != null) ? `<path d="${line(nn, 0, ni)}" fill="none" stroke="#8E9AF0" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>` : ""}
    <path d="${line(r, 0, ni)}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${line(a, 0, hi)}" fill="none" stroke="var(--l1)" stroke-width="2.5" stroke-linejoin="round"/>
    ${ri >= 0 ? dot(ri, r[ri], "var(--ink)") : ""}${ai >= 0 ? dot(ai, a[ai], "var(--l1)") : ""}
    ${every > 1 || bi < 0 ? "" : lab(bi, b[bi], "평소", 5)}
    ${ann}
    ${labR}
    ${labA}
    ${hit}</svg>`;
}
// 그림 제목은 해석 문장(#63 점검 17): 「22시 실제 9.5만 명, 평소 금요일보다 +18%」 + 「1시간 전 예보(+19%)와 거의 같음」(차이 3%p 아래)
function chartHead(A, hi) {
  const H = S.D.night.h;
  if (noonOnly(A)) return { t: `${esc(A)} 오늘 밤 사람 수 · ${AIp()}낮 12시 예보`, s: "실제 인구는 19시부터 들어옴" };
  const ai = lastOf(H.map((_, i) => sumOf(A, "a", i)), hi);
  if (ai < 0) return { t: `${esc(A)} 밤 사람 수`, s: "" };
  const v = sumOf(A, "a", ai), pa = pctOf(A, "a", ai), pr = pctOf(A, "r", ai);
  const t = `${esc(A)} ${H[ai]}시 실제 ${ppl(v)}${pa == null ? "" : `, ${esc(usual())}보다 ${sign(pa)}`}`;
  if (pa == null || pr == null) return { t, s: "" };
  const df = Math.abs(pr - pa);
  return { t, s: df <= 3 ? `${AIp()}1시간 전 예보(${sign(pr)})와 거의 같음` : `${AIp()}1시간 전 예보(${sign(pr)})보다 실제가 ${df}%p ${pa > pr ? "많음" : "적음"}` };
}
function tip(i) {
  const box = document.getElementById("ctip");
  if (!box || !S.D || !S.snap) return;
  const H = S.D.night.h, hi = S.pick ? H.length - 1 : H.indexOf(S.snap.clock), ni = Math.min(hi + 1, H.length - 1);
  if (i === null) { box.hidden = true; return; }
  const rows = [];
  const at = (k) => sumOf(S.area, k, i);
  if (i <= hi && at("a") != null) rows.push(["실제", man(at("a"))]);
  if (i <= ni && at("r") != null) rows.push([`${AIp()}1시간 전 예보`, man(at("r"))]);
  if (at("n") != null && (noonOnly(S.area) || !(i <= ni && at("r") != null) || at("n") !== at("r"))) rows.push([fcDay() ? "AI 예보" : "낮 12시 예보", man(at("n"))]);
  if (at("b") != null) rows.push([usual(), man(at("b"))]);
  if (!rows.length) rows.push(["자료 없음", ""]);
  box.innerHTML = `<b>${H[i]}시</b>${rows.map(([k, v]) => `<span>${k} ${v}</span>`).join("")}`;
  box.style.left = ((X0 + (i * (X1 - X0)) / (H.length - 1)) / CW * 100).toFixed(1) + "%";
  box.hidden = false;
}

// ---------- 화면 ----------
// 머리줄 오른쪽(#63 점검 7): 어느 밤·몇 시 자료인지 + 이 화면이 판을 받은 시각 + 연결 상태(실시간 연결 / 10초마다 읽는 중 / 연결 끊김)
//   시연 시각(22시)과 나란히 있어 헷갈리지 않게 「받은 실제 시각」(#64 처음 보는 사람 시험)
function navR() {
  const d = S.snap;
  if (!d) return "불러오는 중";
  const st = S.down ? `<i class="dot"></i>연결 끊김` : S.link === "live" ? `<i class="dot live"></i>실시간 연결` : `<i class="dot poll"></i>10초마다 읽는 중`;
  return `<span>${nightLabel(d.fc)} · ${d.modes && d.modes.lock ? "지금" : "시연 시각"} <b>${d.clock}시</b></span><span class="lk">${d.modes && d.modes.lock ? "받은 시각" : "자료 받은 실제 시각"} ${hms(S.got)} · ${st}</span>`;
}
// 12/16 22:23 기획자 지시: 머리줄은 모든 화면과 같은 것(tokens.css .snav), 서울시 칸은 둘째 줄
//   실시간 보기(/now)는 12/17 기획자 지시로 머리줄 메뉴 「실시간 예보 현황」(서울시 둘째 줄에서 뺌)
try { if (window.top !== window) document.body.classList.add("inframe"); } catch { document.body.classList.add("inframe"); }
const SNAV = [["/guest", "손님"], ["/owner", "사장님"], ["/city", "서울시"], ["/now", "AI·데이터"], ["/biz", "사업화 계획"]];
function nav() {
  return `<header class="snav"><div class="in"><a class="sb" href="/" target="_top" aria-label="밤예보 AI 처음 화면"><i aria-hidden="true"></i>밤예보 AI</a>
    <nav aria-label="화면"><ul>${SNAV.map(([h, t]) => `<li><a class="sl" href="${h}" target="_top"${h === "/city" ? ' aria-current="page"' : ""}>${t}</a></li>`).join("")}<li><a class="sl go2" href="/tour" target="_top">전체 둘러보기</a></li></ul></nav></div></header>
    <div class="ssub"><div class="in"><nav class="tabs2" aria-label="서울시 화면 안 자리">${TABS.map(([k, t]) => `<button data-act="jump" data-t="${k}">${t}</button>`).join("")}</nav>
    <p class="navr">${navR()}</p></div></div>`;
}

// 지금 실제 밤인지(아니면 9월 11일·어젯밤 다시 보기): 구청 주무관 대역이 큰 탭 「오늘 밤」·「지금 할 일」을 보고 오늘인 줄 앎(12/10)
// 서울시 실시간 도시데이터 혼잡도(그 장소 지금 사람 수 기준 4단계)를 참고로(12/11 기획자 지시): 지금 실제 밤에만, 받은 자료가 있을 때만
//   값은 밤 셈(fc.abs[발달상권].lv, 기본 판 rtPack이 넘김), 방은 자기 rt가 비어 있어 d.live로는 못 씀
const seoulLv = (d, A) => { const x = isLive(d) && d.fc.abs?.[A]?.lv; return x && x.lvl ? ` · 참고 서울시 지금 ${esc(A)} <b>${esc(x.lvl)}</b>(${esc(String(x.t).slice(11, 16))})` : ""; };
const isLive = (d) => d.fc.src === "rt" && d.fc.mode === "live";
// 어느 밤을 보는지(밤 시계 셋): 9월 11일 다시 보기 · 어젯밤 다시 보기 · 지금 실제, 실시간 자료가 모자라 9월 11일로 보일 때도 밝힘
function nightLabel(fc) {
  const day = esc(dayOf(fc.night, fc.w));
  if (fc.src !== "rt") return fc.short ? `${day} 밤 자료(실시간 자료 모자람)` : `지난 ${day} 밤 자료`;
  return fc.mode === "live" ? `지금 실제 · ${day} 밤 실시간 인구${fc.got ? ` ${esc(fc.got)} 받음` : ""}` : `어젯밤 ${day} 다시 보기 · 실시간 인구`;
}
// 구청 제안 대상: 1시간 뒤 시각에 할인을 아직 안 연 골목 가게(만석·할인 없는 곳 빼고), 서버 propose와 같은 규칙
const candOf = (d, h) => d.shops.filter((s) => s.status !== "만석" && s.offer > 0 && !s.hours.includes(h) && openFor(s, h)); // #118 그 시각에 문 연 가게만
// 숫자가 오르면 「▲1」을 2분 동안 붙이고 칸을 0.3초 한 번 빛냄(#63 점검 2, 움직임 줄이기 설정이면 빛남 없음: tokens.css)
const BUMP = { went: (d) => d.cp.went, used: (d) => d.cp.used, off: (d) => d.cp.off, ride: (d) => d.rides.people };
const BUMP_MS = 120e3;
function bumpOf(d) {
  const now = Date.now(), prev = S.prev;
  S.prev = Object.fromEntries(Object.entries(BUMP).map(([k, f]) => [k, f(d)]));
  if (!prev) return;
  for (const k in BUMP) {
    const dv = S.prev[k] - prev[k], b = S.bump[k];
    if (dv > 0) S.bump[k] = { d: (b && now - b.at < BUMP_MS ? b.d : 0) + dv, at: now, hot: true };
    else if (dv < 0) delete S.bump[k]; // 처음 상태로
  }
}
const BUP = { went: (n) => `${n}팀`, used: (n) => `${n}장`, off: (n) => won(n), ride: (n) => `${n}명` };
const up = (k, f) => { const b = S.bump[k]; return b && Date.now() - b.at < BUMP_MS ? `<span class="up" aria-label="방금 ${esc(f(b.d))} 늘어남">▲${esc(f(b.d))}</span>` : ""; };
const hot = (k) => (S.bump[k]?.hot ? " hot" : "");
// 방금 일어난 일 한 줄: 서버 기록의 「가상 손님」「(가상 신청자 포함)」은 칸 머리 「시연용 예시 손님 포함」 한 번으로 갈음(줄마다 「가상」이면 다 가짜로 읽힘)
const evTx = (t) => String(t).replace(/\(가상 신청자 포함\)/g, "").replace(/^가상 손님 /, "손님 ");
const barP = (p) => `<i class="pbar" aria-hidden="true"><b style="width:${Math.max(0, Math.min(100, p || 0))}%"></b></i>`;
function today() {
  if (S.pick === "live") return liveView();
  if (S.pick) return pastView();
  const d = S.snap, H = S.D.night.h, hi = H.indexOf(d.clock), ni = Math.min(hi + 1, H.length - 1), h = H[ni];
  const lv = {}, rows = Object.keys(S.D.org).map((a) => { const p = fcOf(a, ni); lv[a] = lvOf(p).lv; return { a, p }; }).sort((x, y) => (y.p ?? -1e9) - (x.p ?? -1e9));
  const p = fcOf(AREA, ni), L = lvOf(p), pv = sumOf(AREA, "r", ni) ?? sumOf(AREA, "n", ni);
  // 예보 바뀜: 1시간 뒤 시각을 밤에 다시 예보한 값이 낮 12시 예보와 3%p 넘게 다름(손님 첫 화면·사장님 앱과 같은 규칙)
  const cr = ni !== hi ? pctOf(AREA, "r", ni) : null, cn = pctOf(AREA, "n", ni), chg = cr != null && cn != null && Math.abs(cr - cn) >= 3 ? { r: cr, n: cn } : null;
  const shops = d.shops, open = shops.filter((s) => s.status !== "만석" && s.offer > 0 && s.hours.includes(h)).length;
  const want = ni !== hi ? candOf(d, h).length : 0;
  const pr = d.prop && d.prop.live && d.prop.h === h ? d.prop : null;
  // 지난 제안: 제안한 시각이 지나면 답 없는 가게는 제안 끝
  const old = d.prop && !d.prop.live ? d.prop : null, oldWait = old ? old.n - old.yes - old.no : 0;
  // 동네 손님이 평소보다 적은 시각은 골목으로 나눌 손님이 없어 제안하지 않음(사장님 18시 빈 시각 규칙과 같음)
  const few = p == null || p < 0;
  // 띠 셋째 칸 「무엇을」(#63 점검 6): 발표 PC는 지금 단추, 다른 PC는 「지금 사람이 할 일 없음」과 규칙대로 자동인 일, +30% 넘으면 안전 관리 연락
  //   시연 말(「이 방」「진행 PC」「발표 PC」)은 쓰지 않음(보는 사람에겐 무대 뒤 말)
  const safe = p != null && p > 30 ? `${h}시 평소보다 ${sign(p)}, 구청 안전 담당에 인파 예보 알림` : "";
  const none = (t, dm = "") => `<div class="sent"><b>${safe ? "안전 관리 연락" : "자동으로 진행 중, 직원이 할 일 없음"}</b><span>${safe || t}</span>${dm && !safe ? `<span>${dm}</span>` : ""}</div>`;
  let act = "";
  if (pr) act = `<div class="sent" tabindex="-1"><b>${pr.n}곳 중 ${pr.yes}곳 받음</b><span>${h}시 구청 할인 제안 보냄(낮에 정한 규칙대로)${pr.no ? ` · 안 받음 ${pr.no}곳` : ""} · 응답 기다림 ${pr.n - pr.yes - pr.no}곳</span></div>`;
  else if (want && few) act = none(p == null ? `${h}시 예보 자료 없음, 구청 할인 제안 안 함` : `${h}시 이 동네 생활인구가 평소보다 적어 구청 할인 제안 안 함`);
  else if (want && mine) act = `<div class="pgo"><button class="go" data-act="propose" ${S.busy ? "disabled" : ""}>구청 할인 제안: 골목 가게 ${want}곳에 ${h}시 할인</button><span>${safe ? `안전 관리 연락: ${safe}` : "운영 땐 낮에 정한 규칙대로 자동 · 구청 직원 야간 근무 필요 없음"}</span></div>`;
  // 시연 관리자 화면 열쇠가 없는 화면(다른 PC·심사위원): 구청이 할 일은 보이되 단추는 방을 연 PC에만(참여 코드가 무대 화면에 보여 아무나 보내지 않게)
  else if (want) act = none(`${h}시 할인 없는 골목 가게 ${want}곳에 구청 할인 제안, 낮에 정한 규칙대로 자동`);
  // 제안할 가게 0곳: 준비 때는 사장님이 고르는 중, 할인 등록한 가게가 있으면 모두 시작, 없으면 할인할 가게 없음(만석·할인 0원)
  else if (ni !== hi) act = none(d.prep ? "사장님들이 오늘 할인을 고르는 중" : open ? `${h}시 할인 ${open}곳 시작, 더 제안할 가게 없음` : `${h}시 할인할 가게 없음(만석이거나 할인 0원)`);
  if (!(want && mine && !few && !pr)) S.cfm = false;
  const cp = d.cp, rd = d.rides;
  // 막차: 상권 역 가운데 가장 이른 방향 막차(역과 시각을 같은 줄에서 짝지음)
  const sat = d.fc.w === "토" || d.fc.w === "일", ls = d.fc.last, late = (tm) => (tm < "12" ? "3" : "") + tm; // 0~11시는 밤 24시 뒤로
  const l0 = (ls.각역 || [[ls.역.split(", ")[0], ls.평일[0], ls.토요일[0]]]).map(([s, a, b]) => [s, sat ? b : a]).sort((a, b) => late(a[1]).localeCompare(late(b[1])))[0];
  // #64(심사 둘): 같은 분에 같은 코스를 받은 두 팀이 똑같은 줄 두 개로 보여 「중복 집계」로 읽힘 → 잇달아 같은 줄은 한 줄에 「· 2팀」, 남는 자리에 다른 일(계산 등)
  const evs = [];
  for (const e of d.events.filter((x) => ["ticket", "pay", "shop", "ride", "prop", "check", "hold"].includes(x.k))) {
    const p = evs[evs.length - 1];
    if (p && p.k === e.k && p.t === e.t && p.text === e.text) p.n++;
    else if (evs.length < 3) evs.push({ ...e, n: 1 });
    else break;
  }
  const A = S.area, pa = hi >= 0 ? pctOf(AREA, "a", hi) : null;
  const roomy = shops.filter((s) => s.status === "여유" && !fullBy(d, s) && !closedNow(d, s)).length, filled = shops.filter((s) => fullBy(d, s)).length;
  // 띠 둘째 줄 「왜」(#63 점검 6·20): 흰 알약을 빼고 얇은 선으로 나눈 근거 한 줄(띠 안 단추처럼 보이는 것은 제안 단추 하나만)
  const why = [
    chg ? `<span class="chg">${rtOn() ? "" : `<i class="ai">AI</i>`}밤에 다시 예보 · 낮 12시 ${sign(chg.n)} → ${sign(chg.r)}</span>` : "",
    pa != null && ni !== hi ? `<span>${d.clock}시 실제 ${sign(pa)}</span>` : "",
    `<span>골목 가게 ${shops.length}곳 중 빈자리 많음 ${roomy}곳${filled ? ` · 만석 ${filled}곳` : ""}</span>`,
    `<span>${h}시 할인하는 가게 ${open}곳</span>`,
    `<span>막차 ${esc(l0[0])} ${esc(l0[1])}</span>`,
  ].join("");
  const wr = wentOf(cp), shopsN = shops.length, ch = chartHead(A, hi), eb = !noonOnly(A) && !rtOn() ? errOf(A) : null;
  // 숫자 카드 넷: 이름 · 큰 숫자 · 한 줄 설명, 기록이 하나도 없으면 0 대신 「–」와 무엇을 세는지(공용 판은 fill()이 예시 기록을 채움)
  //   예시 기록이면 칸 머리에 「시연용 예시」 한 번만(카드마다 붙이면 「다 가짜」로 읽힘)
  const empty = !d.smp && !cp.tickets && !cp.used && !rd.people;
  const card = (k, name, v, c, bar = "") => `<div class="${hot(k)}"><p class="l">${name}</p><p class="v">${empty ? "–" : v}${empty ? "" : up(k, BUP[k])}</p><p class="c">${c}</p>${bar}</div>`;
  const cards = [
    card("went", "골목 가게로 간 비율", `${wr == null ? "–" : `${wr}<small>%</small>`}`, empty ? "코스 받은 팀 중 골목 가게에서 계산한 팀" : cp.tickets ? `코스 받은 ${cp.tickets}팀(${cp.people}명) 중 ${cp.went}팀 계산` : "코스 받은 팀 없음", empty ? "" : barP(wr)),
    // 큰 숫자는 쓴 장수만(가게 47곳 × 10장 = 준비한 장수로 나누면 밤 초반엔 1%처럼 보여 「안 쓰임」으로 읽힘), 설명은 그 쿠폰으로 낸 결제액
    card("used", "골목 쿠폰 사용", `${cp.used}<small>장</small>`, empty ? `골목 가게 ${shopsN}곳 계산대 QR로 쓴 쿠폰` : `결제 ${won(cp.amount)} · 계산대 QR로 자동 기록`),
    card("off", "할인 금액", `<span class="nb">${num(cp.off)}<small>원</small></span>`, empty ? "손님 결제에서 할인해 준 금액" : `중개 수수료 ${won(cp.fee)} · 가게가 냄`),
    card("ride", "택시 합승", `${rd.matched}<small>건</small>`, empty ? "같은 방향 손님끼리 택시 합승" : `신청 ${rd.people}명 중 ${rd.people - rd.waiting}명 매칭`),
  ].join("");
  const ebN = eb ? `${eb.ws.length && eb.ws.every((w) => w === "금" || w === "토") ? "가을 금·토" : "가을"} ${eb.nights}밤` : "";
  return `
  ${dbar(0)}
  <section class="band" aria-label="지금 할 일">
    <div class="bt"><div class="bkr"><p class="k">${isLive(d) ? "지금 할 일" : `시연 밤 ${esc(dayOf(d.fc.night, d.fc.w))} ${d.clock}시 · 손님·사장님 화면과 같은 밤`} · 시범 운영 동네</p></div>
      <h2>${esc(AREA)}, ${h}시 ${esc(L.name)}${p == null ? "" : " 예상"}<em>${pv == null ? "" : `${ppl(pv)} · `}${p == null ? "" : `${esc(usual())}보다 ${sign(p)}`}</em></h2>
      <div class="why"><div class="wi">${why}</div></div>
      ${old && old.h !== h ? `<p class="old">지난 ${old.h}시 구청 할인 제안: ${old.n}곳 중 ${old.yes}곳 받음${old.no ? `, 안 받음 ${old.no}곳` : ""}${oldWait ? `, 응답 없이 제안 마감 ${oldWait}곳` : ""}</p>` : ""}</div>
    ${act}
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <section class="now" aria-label="오늘 밤 지금까지">
    <div class="nw">
      <div class="sh"><h3>오늘 밤 지금까지</h3><p class="unit">${d.prep ? "18시 사장님 준비, 손님 전" : `19~${d.clock}시`}</p>${d.smp ? `<span class="tag ex">시연용 예시 · 손님 ${cp.tickets}팀을 미리 보내 본 기록</span>` : empty ? `<span class="tag">시연에서 손님을 보내면 채워져요</span>` : cp.fake ? `<span class="tag">시연용 예시 손님 ${cp.fake}팀 포함</span>` : ""}</div>
      <div class="nums${empty ? " zero" : ""}">${cards}</div>
      ${d.dm && (d.dm.q || d.dm.hold) ? `<p class="dmline"><b>손님·사장님 문의</b> 질문 ${d.dm.q}건 · 방문 예약 ${d.dm.hold}건(잡힘 ${d.dm.held}) · 외국어 ${d.dm.foreign}건${d.dm.sec != null ? ` · 사장님 답까지 보통 ${d.dm.sec < 60 ? `${d.dm.sec}초` : `${Math.round(d.dm.sec / 60)}분`}` : ""}</p>` : ""}
    </div>
    <div class="evw"><div class="sh"><h3>방금 일어난 일</h3>${!d.smp && evs.some((e) => /가상/.test(e.text)) ? `<span class="tag ex">시연용 예시 손님 포함</span>` : ""}</div>
      ${evs.length ? `<ul class="evs">${evs.map((e) => `<li title="${esc(evTx(e.text))}"><b>${esc(e.t)}</b><span class="tx"><span class="tt">${esc(evTx(e.text))}</span>${e.n > 1 ? `<span class="n">${e.k === "ticket" ? `· ${e.n}팀` : `× ${e.n}`}</span>` : ""}</span><span class="ag">${esc(ago(e.at))}</span></li>`).join("")}</ul>` : `<p class="none">아직 없음</p>`}
    </div>
  </section>
  <div class="grid${d.prep ? " noseat" : ""}">
    ${d.prep ? "" : seatBoard(d, h, L)}
    <section class="col mapc">
      <div class="sh"><h3>1시간 뒤 ${h}시 붐빔 예보</h3></div>
      <div class="map">${mapSvg(lv)}</div>
      <p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "여유 −10% 아래", "보통 ±10%", "약간 붐빔 +10% 넘음", "붐빔 +30% 넘음"][k])).join("")}</p>
      <p class="lnote">단계는 평소 대비 기준, 서울시 실시간 혼잡도(여유·보통·약간 붐빔·붐빔, 사람 수 기준)와 다름${seoulLv(d, A)}</p>
      <ol class="rank">${rows.map((x, i) => `<li class="${x.a === A ? "me" : ""}"><button data-act="area" data-a="${esc(x.a)}" aria-pressed="${x.a === A}"><span class="r">${i + 1}</span><b>${esc(x.a)}</b>${lvTag(lv[x.a], lvOf(x.p).name)}<span class="p">${sg(x.p)}</span></button></li>`).join("")}</ol>
      ${rtOn() ? `<p class="unit">평소 = 실시간 도시데이터 인구 지난 ${d.fc.days}밤 같은 시각 평균(${esc(usual())})</p>
      <p class="src">자료: 서울 열린데이터광장 서울시 실시간 도시데이터 인구, 1시간 전 예보: 서울시가 한 시간 전에 낸 실시간 인구 예측(없을 땐 그 시각 인구 × 생활인구 OA-23016 지난 4주 같은 요일 시각별 변화)</p>`
      : `<p class="unit">평소 = 같은 요일 지난 4주 같은 시각 평균</p>
      <p class="src">자료: 서울 열린데이터광장 서울 생활인구(OA-23016)</p>`}
    </section>
    <section class="col side">
      ${areaRow()}
      <div class="sh ch"><h3>${ch.t}</h3>${ch.s ? `<p class="sub">${ch.s}</p>` : ""}</div>
      <div class="chart" id="chart">${chartSvg(hi, ni)}<div class="ctip" id="ctip" hidden></div></div>
      <p class="chleg">${noonOnly(S.area) ? `<span><i class="ln f"></i>${AIp()}낮 12시 예보${evTag(d, S.area)}</span>` : `<span><i class="ln a"></i>실제</span><span><i class="ln f"></i>${AIp()}1시간 전 예보</span><span><i class="ln n"></i>${AIp()}낮 12시 예보${evTag(d, S.area)}</span>`}<span><i class="ln u"></i>${esc(usual())}</span>${eb ? `<span><i class="bd"></i>옅은 띠: 1시간 전 예보 평균 오차 ±${(eb.e * 100).toFixed(1)}%(${ebN})</span>` : ""}</p>
      ${dongLine(A, hi)}
      ${rtOn() ? rtAcc(d, hi) : `<p class="acc">${accLine()}<br>이 밤 예보도 주마다 그 전 밤까지 자료로만 다시 학습한 AI가 냄(이 밤 자료는 학습에 안 씀)</p>`}
      ${evrLine(d)}
    </section>
  </div>`;
}
// ---------- 서울 야간경제 데이터: 날짜 고르기 ----------
// 고를 수 있는 날 = 오늘(서울시 실시간 도시데이터 지금 인구) + 2026-08-14~11-29 날마다(서울 생활인구 시각마다 실제·평소·AI 낮 12시·1시간 전 예보, city_days.json)
//   11-30부터 어제까지는 생활인구를 아직 받아 두지 않아 흐리게(지어내지 않음), 시연 밤(이 판의 밤)을 고르면 처음 화면으로
const WD = "일월화수목금토";
const wOf = (k) => WD[new Date(k + "T00:00:00Z").getUTCDay()];
const todayId = () => S.snap.modes?.live || kst(Date.now() + S.off).toISOString().slice(0, 10);
// 지금 보는 날: "live" · 날짜 · 판의 밤(고른 것 없음)
const curDay = () => S.pick || (isLive(S.snap) ? "live" : S.snap.fc.night);
function picker() {
  const d = S.snap, k = curDay(), room = d.fc.src === "rt" ? "" : d.fc.night;
  const t = k === "live" ? `오늘 ${dayOf(todayId(), wOf(todayId()))} 실시간` : `${dayOf(k, wOf(k))} 밤${k === room ? " · 시연 밤" : ""}`;
  return `<div class="npk"><button type="button" class="npb" data-act="cal" aria-expanded="${S.cal}" aria-controls="cal">${esc(t)}<span>날짜 고르기</span></button></div>`;
}
// 날짜 고르기 줄(12/18 지적: 큰 띠 안 날짜 고르기가 어색함): 큰 띠 밖 위 한 줄, 왼쪽 날짜 고르기 · 오른쪽 시연 밤(오늘 밤)으로 돌아가기, 달력은 그 줄 바로 아래
function dbar(go, room = "") {
  const back = go ? `<button type="button" class="gob" data-act="unpick">${room ? `시연 밤(${esc(room)})으로 돌아가기` : "오늘 밤으로 돌아가기"}</button>` : "";
  return `<div class="dbar"><div class="dl"><span class="dlk">볼 날짜</span>${picker()}</div>${back}</div>${calView()}`;
}
function calView() {
  if (!S.cal) return "";
  const d = S.snap, room = d.fc.src === "rt" ? "" : d.fc.night, cur = curDay(), td = todayId();
  const first = DAYS?.first || "2026-08-14", last = DAYS?.last || "2026-11-29", al = DAYS?.actual_last || last;
  const tm = new Date(Date.parse(td + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  // 고를 수 있는 마지막 달: 이번 달, 앞으로 밤 AI 예보가 다음 달까지 있으면 그 달
  const fcs = Object.keys(DAYS?.days || {}).filter((k) => DAYS.days[k].f).sort(), M0 = first.slice(0, 7), M1 = [td.slice(0, 7), ...fcs.map((k) => k.slice(0, 7))].sort().at(-1);
  const m = S.calM || (cur === "live" ? M1 : cur.slice(0, 7));
  const [y, mo] = m.split("-").map(Number), n = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(`<span class="cd e"></span>`);
  for (let i = 1; i <= n; i++) {
    const k = `${m}-${String(i).padStart(2, "0")}`, tag = DAYS?.days?.[k]?.tag || S.D.night.nights[k]?.tag || "";
    const val = k === td ? "live" : hasDay(k) ? k : null, on = val && (val === cur || (val === room && cur === room)), fc = !!DAYS?.days?.[k]?.f && k !== td;
    const wait = !val && k > (DAYS?.actual_last || last) && k < td; // 지난 날인데 생활인구가 아직 공개 전
    const mark = `${k === room ? `<i class="m rm" aria-hidden="true"></i>` : tag ? `<i class="m ev" aria-hidden="true"></i>` : ""}`;
    const lab = `${mo}월 ${i}일(${wOf(k)})${k === td ? " 오늘 실시간" : ""}${fc ? (k === tm ? " 내일 AI 예보" : " AI 예보") : ""}${k === room ? " 시연 밤" : ""}${tag ? ` ${tag}` : ""}`;
    cells.push(val ? `<button type="button" class="cd${k === td ? " td" : ""}${fc ? " fc" : ""}" data-act="pick" data-n="${val}" aria-pressed="${!!on}" aria-label="${esc(lab)}" title="${esc(lab)}">${i}${mark}</button>`
      : `<span class="cd x" aria-label="${esc(lab)} ${wait ? "생활인구 공개 전" : "자료 없음"}" title="${esc(lab)} ${wait ? "생활인구 공개 전" : "자료 없음"}">${i}</span>`);
  }
  const nav = (dm, t) => { const z = new Date(Date.UTC(y, mo - 1 + dm, 1)).toISOString().slice(0, 7), ok = z >= M0 && z <= M1; return `<button type="button" class="cm" data-act="calm" data-m="${z}" ${ok ? "" : "disabled"} aria-label="${t}">${dm < 0 ? "‹" : "›"}</button>`; };
  const qk = [`<button type="button" class="qk" data-act="pick" data-n="live" aria-pressed="${cur === "live"}">오늘 실시간</button>`,
    room ? `<button type="button" class="qk" data-act="unpick" aria-pressed="${cur === room}">시연 밤 ${esc(dayOf(room, wOf(room)))}</button>` : ""].join("");
  return `<div class="cal" id="cal" role="group" aria-label="날짜 고르기">
    <div class="cg"><div class="ch1">${nav(-1, "앞 달")}<b>${y}년 ${mo}월</b>${nav(1, "다음 달")}</div>
    <div class="cw7">${[..."월화수목금토일"].map((w) => `<span class="cwd">${w}</span>`).join("")}${cells.join("")}</div></div>
    <div class="cr"><div class="cq">${qk}</div>
    <ul class="cn">
      <li><i class="sw"></i>실제 생활인구 ${esc(mdOf(first))}~${esc(mdOf(al))}</li>
      <li><i class="sw td"></i>오늘 실시간 인구</li>${fcs.length ? `
      <li><i class="fcx"></i>AI 예보 ${esc(mdOf(fcs[0]))}~${esc(mdOf(fcs.at(-1)))}</li>` : ""}
      <li><b class="gx">흐린 날</b>생활인구 공개 전(4~5일 늦게 공개)</li>
      <li><i class="m rm"></i>시연 밤<i class="m ev"></i>명절·행사</li>
    </ul></div>
  </div>`;
}
// 동네 고르기: 발달상권 10곳 합과 10곳
const areaRow = () => `<div class="arow" role="group" aria-label="동네 고르기">${[ALL, ...Object.keys(S.D.org)].map((a) => `<button type="button" data-act="area" data-a="${esc(a)}" aria-pressed="${a === S.area}">${a === ALL ? `발달상권<small>10곳 합</small>` : esc(a)}</button>`).join("")}</div>`;
// 고른 밤의 가장 붐빈 시각(평소 대비 실제가 가장 높은 시각)
function peakOf(a, key = "a") {
  let i0 = -1, p0 = -1e9;
  S.D.night.h.forEach((_, i) => { const p = pctOf(a, key, i); if (p != null && p > p0) { p0 = p; i0 = i; } });
  return { i: i0, p: i0 < 0 ? null : p0 };
}
// 그 밤 예보 오차: 시각마다 |예보 − 실제|(평소 대비 %p) 평균
function nightGap(a, k) {
  const xs = S.D.night.h.map((_, i) => { const x = pctOf(a, "a", i), f = pctOf(a, k, i); return x == null || f == null ? null : Math.abs(x - f); }).filter((v) => v != null);
  return xs.length ? (xs.reduce((t, v) => t + v, 0) / xs.length).toFixed(1) : "–";
}
function pastView() {
  const d = S.snap, H = S.D.night.h, n = H.length, N = dayRec(S.pick);
  if (!N) return `${dbar(0)}<section class="band past" aria-label="서울 야간경제 데이터"><div class="bt"><div class="bkr"><p class="k">서울 야간경제 데이터</p></div><h2>날마다 자료 불러오는 중</h2></div></section>`;
  const day = dayOf(S.pick, N.w), A = S.area, nm = nameOf(A);
  // 갈래(kindOf): fc = 앞으로 밤(AI 예보만), a = 실제·평소만, "" = 실제와 AI 예보 둘 다
  const kd = kindOf(N), K = kd === "fc" ? "n" : "a", made = mdOf(N.f), lag = DAYS?.lag || "서울 생활인구는 4~5일 늦게 공개돼요";
  const pk = peakOf(A, K), hi = S.ph != null && S.ph >= 0 && S.ph < n ? S.ph : Math.max(0, pk.i), h = H[hi];
  const lv = {}, rows = Object.keys(S.D.org).map((a) => { const p = pctOf(a, K, hi); lv[a] = lvOf(p).lv; return { a, p }; }).sort((x, y) => (y.p ?? -1e9) - (x.p ?? -1e9));
  const L = lvOf(pk.p), v = pk.i >= 0 ? sumOf(A, K, pk.i) : null;
  const eb = kd ? null : errOf(A), ebN = eb ? `${eb.ws.length && eb.ws.every((w) => w === "금" || w === "토") ? "가을 금·토" : "가을"} ${eb.nights}밤` : "";
  const why = kd === "fc" ? `<span><i class="ai">AI</i>예보 · ${esc(made)}까지 받은 생활인구로 미리 냄</span><span>실제는 공개되면 채워져요(${esc(lag.replace(/요$/, "요"))})</span><span>19시~새벽 3시 ${n}시각</span>`
    : kd === "a" ? `<span>실제 생활인구</span><span>이 밤 AI 예보는 저장해 두지 않음</span><span>19시~새벽 3시 ${n}시각</span>`
    : `<span><i class="ai">AI</i>1시간 전 예보 오차 평균 ${nightGap(A, "r")}%p</span><span>AI 낮 12시 예보 오차 평균 ${nightGap(A, "n")}%p</span><span>19시~새벽 3시 ${n}시각</span>`;
  const leg = kd === "fc" ? `<span><i class="ln f"></i>${esc(noonName())}</span>` : kd === "a" ? `<span><i class="ln a"></i>실제</span>`
    : `<span><i class="ln a"></i>실제</span><span><i class="ln f"></i>AI 1시간 전 예보</span><span><i class="ln n"></i>AI 낮 12시 예보</span>`;
  const accP = kd === "fc" ? `<p class="acc">이 밤은 아직 실제가 없어요 · ${esc(lag)} · 공개되면 서버가 날마다 받아 실제 선을 채워요<br>이 예보는 ${esc(made)}까지의 생활인구로만 학습한 AI가 냄, 먼 밤일수록 덜 정확해요</p>`
    : kd === "a" ? `<p class="acc">이 밤은 실제 생활인구와 평소(같은 요일 지난 4주 평균)만 있어요 · 서버가 공개된 날을 날마다 받아 채움</p>`
    : `<p class="acc">이 밤 ${esc(nm)} 예보 오차(시각마다 평소 대비 % 차이 평균): AI 1시간 전 예보 <b>${nightGap(A, "r")}%p</b> · AI 낮 12시 예보 ${nightGap(A, "n")}%p · 작을수록 잘 맞음<br>이 밤 예보도 그 전 밤까지 자료로만 학습한 AI가 냄(이 밤 자료는 학습에 안 씀)</p>`;
  const room = d.fc.src === "rt" ? "" : dayOf(d.fc.night, d.fc.w);
  return `
  ${dbar(1, room)}
  <section class="band past" aria-label="서울 야간경제 데이터">
    <div class="bt"><div class="bkr"><p class="k">서울 야간경제 데이터 · ${esc(day)} 밤${N.tag ? ` · ${esc(N.tag)}` : ""}</p></div>
      <h2>${esc(A)}, 가장 붐${kd === "fc" ? "빌" : "빈"} ${pk.i >= 0 ? `${H[pk.i]}시` : ""} ${esc(L.name)}${kd === "fc" && pk.p != null ? " 예상" : ""}<em>${v == null ? "" : `${ppl(v)} · `}${pk.p == null ? "" : `${esc(usual())}보다 ${sign(pk.p)}`}</em></h2>
      <div class="why"><div class="wi">${why}</div></div></div>
  </section>
  <p class="pnote">쿠폰·택시 합승·구청 할인 제안 기록은 ${room ? `시연 밤(${esc(room)})` : "오늘 밤"} 화면에 있어요 · 이 밤은 ${kd === "fc" ? "AI 예보만" : kd === "a" ? "생활인구만" : "생활인구와 AI 예보만"}</p>
  ${areaRow()}
  <div class="grid noseat">
    <section class="col mapc">
      <div class="sh"><h3>${h}시 ${kd === "fc" ? "붐빔 AI 예보" : "실제 붐빔"}</h3></div>
      <div class="hrs" role="group" aria-label="시각 고르기">${H.map((x, i) => `<button type="button" data-act="ph" data-i="${i}" aria-pressed="${i === hi}">${x}시</button>`).join("")}</div>
      <div class="map">${mapSvg(lv)}</div>
      <p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "여유 −10% 아래", "보통 ±10%", "약간 붐빔 +10% 넘음", "붐빔 +30% 넘음"][k])).join("")}</p>
      <ol class="rank">${rows.map((x, i) => `<li class="${x.a === A ? "me" : ""}"><button data-act="area" data-a="${esc(x.a)}" aria-pressed="${x.a === A}"><span class="r">${i + 1}</span><b>${esc(x.a)}</b>${lvTag(lv[x.a], lvOf(x.p).name)}<span class="p">${sg(x.p)}</span></button></li>`).join("")}</ol>
      <p class="unit">평소 = 같은 요일 지난 4주 같은 시각 평균</p>
      <p class="src">자료: 서울 열린데이터광장 서울 생활인구(OA-23016)</p>
    </section>
    <section class="col side">
      <div class="sh ch"><h3>${esc(nm)} ${esc(day)} 밤 사람 수${kd === "fc" ? " · AI 예보" : ""}</h3><p class="sub">${pk.i >= 0 ? `가장 붐${kd === "fc" ? "빌" : "빈"} ${H[pk.i]}시 ${kd === "fc" ? "예보" : "실제"} ${ppl(v)}, ${esc(usual())}보다 ${sign(pk.p)}` : ""}</p></div>
      <div class="chart" id="chart">${chartSvg(hi, n - 1)}<div class="ctip" id="ctip" hidden></div></div>
      <p class="chleg">${leg}<span><i class="ln u"></i>${esc(usual())}</span>${eb ? `<span><i class="bd"></i>옅은 띠: 1시간 전 예보 평균 오차 ±${(eb.e * 100).toFixed(1)}%(${ebN})</span>` : ""}</p>
      ${kd === "fc" ? "" : dongLine(A, hi)}
      ${accP}
    </section>
  </div>`;
}
// 오늘 실시간: 판이 받은 서울시 실시간 도시데이터(d.live, 번화가마다 지금 사람 수·지난 밤들 같은 시각 평균), 시각마다 그림은 없음(지금 한 시점)
function liveView() {
  const d = S.snap, L = d.live || {}, xs = (L.areas || []).filter((x) => !x.none), A = S.area, nm = nameOf(A);
  const td = todayId(), day = dayOf(td, wOf(td));
  const at = xs.map((x) => x.t).sort().at(-1) || "";
  // 받은 마지막 값이 오늘 것이 아니면(자료 받기가 멈춤) 그 날짜를 붙여 오늘 값처럼 보이지 않게
  const atL = !at ? "" : at.slice(0, 10) === td ? at.slice(11, 16) : `${+at.slice(5, 7)}월 ${+at.slice(8, 10)}일 ${at.slice(11, 16)}`;
  const one = (a) => xs.find((x) => x.area === a);
  const all = xs.length === Object.keys(S.D.org).length && xs.every((x) => x.usual) ? { now: xs.reduce((t, x) => t + x.now, 0), usual: xs.reduce((t, x) => t + x.usual, 0) } : null;
  const me = A === ALL ? (all ? { now: all.now, pct: Math.round((all.now / all.usual - 1) * 100) } : null) : one(A);
  const lv = {}, rows = Object.keys(S.D.org).map((a) => { const x = one(a), p = x?.pct ?? null; lv[a] = lvOf(p).lv; return { a, p, now: x?.now }; }).sort((x, y) => (y.p ?? -1e9) - (x.p ?? -1e9));
  const room = d.fc.src === "rt" ? "" : dayOf(d.fc.night, d.fc.w), days = Math.min(...xs.map((x) => x.days || 0));
  const head = !xs.length ? `<h2>실시간 도시데이터 인구를 기다리는 중이에요</h2>`
    : `<h2>${esc(A)}, ${esc(atL)}${at.slice(0, 10) === td ? " 지금" : ""} ${esc(lvOf(me?.pct ?? null).name)}<em>${me ? `${ppl(me.now)}${me.pct == null ? "" : ` · 평소보다 ${sign(me.pct)}`}` : ""}</em></h2>`;
  return `
  ${dbar(1, room)}
  <section class="band past" aria-label="서울 야간경제 데이터">
    <div class="bt"><div class="bkr"><p class="k">서울 야간경제 데이터 · 오늘 ${esc(day)} · 실시간 도시데이터 인구${at ? ` ${esc(atL)} 기준` : ""}</p></div>
      ${head}</div>
  </section>
  <p class="pnote">오늘은 지금 한 시점의 사람 수 · 시각마다 실제 그림은 지난 날(${esc(mdOf(DAYS?.first || "2026-08-14"))}~${esc(mdOf(DAYS?.actual_last || "2026-11-29"))})을 고르면 보여요${DAYS?.days?.[td]?.f ? ` · <button type="button" class="lnk" data-act="pick" data-n="${td}">오늘 밤 AI 예보 보기</button>` : ""}</p>
  ${areaRow()}
  <div class="grid noseat">
    <section class="col mapc">
      <div class="sh"><h3>지금 붐빔 · 실시간 도시데이터 인구</h3></div>
      <div class="map">${mapSvg(lv)}</div>
      <p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "여유 −10% 아래", "보통 ±10%", "약간 붐빔 +10% 넘음", "붐빔 +30% 넘음"][k])).join("")}</p>
      <p class="unit">평소 = 실시간 도시데이터 인구 지난 ${days || "여러"}밤 같은 시각 평균</p>
      <p class="src">자료: 서울 열린데이터광장 서울시 실시간 도시데이터 인구</p>
    </section>
    <section class="col side">
      <div class="sh ch"><h3>발달상권 10곳 지금 사람 수</h3>${all ? `<p class="sub">${esc(ALLN)} ${ppl(all.now)}, 평소보다 ${sign(Math.round((all.now / all.usual - 1) * 100))}</p>` : ""}</div>
      <ol class="rank lr">${rows.map((x, i) => `<li class="${x.a === A ? "me" : ""}"><button data-act="area" data-a="${esc(x.a)}" aria-pressed="${x.a === A}"><span class="r">${i + 1}</span><b>${esc(x.a)}</b>${lvTag(lv[x.a], lvOf(x.p).name)}<span class="p">${x.now == null ? "–" : man(x.now)} · ${sg(x.p)}</span></button></li>`).join("")}</ol>
    </section>
  </div>`;
}
// 아래 「일·월·년 통계」 + 이 방 밤의 서울시 건의(심야버스·행사 분산·소음, /api/advice)
function statsSec(d) {
  const tail = `<h3>서울시 건의 · ${esc(dayOf(d.fc.night, d.fc.w))} 밤 자료로</h3>${advice(d)}`;
  return statsSection({ area: S.area, areas: Object.keys(S.D.org), picks: new Set([...Object.keys(S.D.night.nights), ...Object.keys(DAYS?.days || {})]), tail });
}
// 자리만큼 나눠 보냄(이 팀만의 것): 공고 예시처럼 모두에게 같은 알림을 보내면 한 가게로 다시 몰림, 우리는 가게마다 빈자리만큼만 코스에 넣고 차면 다음 가게로
//   외부 전문가 심사(12/10) 「숫자 띠 + 할인 쿠폰이라 공고 예시와 같은 앱으로 읽힘, 자리만큼 나눠 보냄은 작은 글자뿐」 → 빈자리 칸에 오는 손님을 채워 그림으로
//   빈자리 = 사장님이 알린 자리(seats), 오는 손님 = 티켓 받고 아직 계산 전인 인원(코스 고르기 freeSeats와 같은 셈)
// 표의 자리 칸: 오는 손님으로 빈자리가 다 찬 가게는 그것을 먼저, 사장님이 누른 상태는 작게(#43)
const stCell = (d, s) => (fullBy(d, s) ? `방문 예정 손님으로 곧 만석<small>사장님이 누른 것 ${esc(s.status)}</small>` : esc(s.status));
function seatBoard(d, h, L) {
  const per = d.cp.per || {};
  // #121 골목 가게가 60곳 넘게 늘어(12/17 기획자 지시) 한 줄씩 다 늘어놓지 않음:
  //   손님이 오는 가게(많이 오는 곳부터) → 오는 손님으로 다 찬 가게 → 빈자리 있는 가게(역에서 가까운 곳부터) → 만석·영업 종료 순서로 8곳까지, 나머지는 접어 둠
  const xs = d.shops.map((s) => {
    const c = per[s.id]?.coming || { teams: 0, people: 0 }, seats = s.seats || 0, n = Math.min(c.people, seats);
    const cl = closedNow(d, s), shut = cl || s.status === "만석" || !seats, full = !shut && n >= seats; // #118 닫는 시각이 지난 가게는 「영업 종료」
    return { s, c, seats, n, cl, shut, full, k: shut ? 3 : full ? 1 : n ? 0 : 2 };
  }).sort((a, b) => a.k - b.k || b.n - a.n || a.s.walk - b.s.walk);
  const row = ({ s, c, seats, n, cl, shut, full }) => {
    const sq = shut ? "" : Array.from({ length: seats }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("");
    const txt = cl ? "영업 종료" : shut ? "만석 · 안 보냄" : full ? `${seats}석 만석 · 다음 팀은 다른 가게로` : n ? `${seats}석 중 ${n}석 · 방문 예정 ${c.teams}팀` : `빈자리 ${seats}석`;
    return `<li class="${shut ? "x" : full ? "f" : ""}"><b>${esc(s.name)}</b><span class="sq" role="img" aria-label="빈자리 ${seats}석 중 방문 예정 ${n}명">${sq}</span><span class="t">${txt}</span></li>`;
  };
  const TOP = 8, open = xs.filter((x) => !x.shut), left = open.reduce((t, x) => t + Math.max(0, x.seats - x.n), 0), going = xs.filter((x) => x.n).length;
  const rows = xs.slice(0, TOP).map(row).join(""), more = xs.slice(TOP);
  const mains = (d.main || []).length;
  return `<section class="seats" aria-label="골목 가게 빈자리">
    <div class="sh"><h3>골목 가게 빈자리 · 자리만큼 나눠 보냄</h3><p class="leg"><span class="lk"><i class="on"></i>코스로 방문 예정</span><span class="lk"><i></i>빈자리</span></p></div>
    <p class="tot">골목 가게 <b>${xs.length}곳</b> · 빈자리 <b>${left}석</b> · 방문 예정 가게 <b>${going}곳</b> · 만석·영업 종료 ${xs.length - open.length}곳</p>
    <ul>${rows}</ul>
    ${more.length ? `<details class="more"><summary>골목 가게 ${more.length}곳 더보기</summary><ul>${more.map(row).join("")}</ul></details>` : ""}
    ${mains ? `<p class="unit">역 앞 큰길 웨이팅 가게 ${mains}곳은 코스에 안 넣음 · ${h}시 ${esc(L.name)} 예상</p><p class="unit">시범 상권(${esc(AREA)}) 가게 ${xs.length + mains}곳 = 골목 가게 ${xs.length}곳 + 큰길 웨이팅 가게 ${mains}곳</p>` : ""}
  </section>`;
}
// 동마다 시연 시각 실제(생활인구 밤만, 동네가 여러 동일 때): 중구청 주무관 대역 「을지로와 명동을 따로 봐야 중구 일이 됩니다」(12/10)
//   실시간 밤은 서울 실시간 자료가 장소 하나라 동마다 못 나눔을 밝힘
function dongLine(area, hi) {
  if (area === ALL) return "";
  const cs = S.D.org[area].codes;
  if (cs.length < 2) return "";
  if (rtOn()) return `<p class="dong">동마다: 서울 실시간 자료는 장소 하나(${esc(S.snap.fc.abs[area]?.at || area)})라 못 나눔, 9월 11일 다시 보기에서 봄</p>`;
  const h = S.D.night.h[hi], N = night();
  const xs = cs.map((c) => { const r = N[c], a = r?.a?.[hi], b = r?.b?.[hi]; return { n: S.D.dongs[c]?.n || c, g: S.D.dongs[c]?.g || "", p: a == null || !b ? null : Math.round((a / b - 1) * 100) }; });
  return `<p class="dong"><b>동마다 ${h}시 실제</b>${xs.map((x) => `<span>${esc(x.n)}(${esc(x.g)}) ${sg(x.p)}</span>`).join("")}</p>`;
}
// 대표 성적 한 줄(첫 화면·시연 관리자 화면과 같은 한 벌, score.js top·topLine): 1시간 전 붐빔 예보 경보 정확도와 지난주 그대로 예측, 잘못된 경보 비율 배수
//   글은 SC.topLine 그대로(굵게만 더함), 검증 파일이 옛 판이라 한 벌이 없으면 「AI 검증 결과」로 넘김
function accLine() {
  if (!S.V) return S.vBad ? "검증 숫자는 「AI 검증 결과」에 있어요" : "검증 숫자 불러오는 중";
  const T = SC.top(S.V);
  if (!T) return "검증 숫자는 「AI 검증 결과」에 있어요";
  return `1시간 전 붐빔 예보 경보 정확도 <b>${T.acc}%</b>(${SC.OLD} ${T.accOld}%) · 잘못된 경보 비율 약 ${T.k}배 낮음 · ${SC.TESTED}`;
}
// 실시간 밤: 이 밤 시연 시각까지 예보와 실제 차이(평소 대비 %p 평균, 실제가 있는 시각만)
function rtAcc(d, hi) {
  const f = d.fc, js = f.h.map((_, i) => i).filter((i) => i <= hi && f.a[i] != null);
  const g = (k) => { const xs = js.filter((i) => f[k][i] != null).map((i) => Math.abs(f.a[i] - f[k][i])); return xs.length ? (xs.reduce((t, x) => t + x, 0) / xs.length).toFixed(1) : "–"; };
  return js.length ? `<p class="acc">이 밤 예보 오차(19시~${f.h[js.at(-1)]}시 ${js.length}시각 평균, 평소 대비 % 차이): 1시간 전 예보 <b>${g("r")}%p</b> · 낮 12시 예보 ${g("n")}%p · 작을수록 잘 맞음, 하룻밤 값이라 흔들려 여러 밤 성적은 「AI 검증 결과」</p>`
    : `<p class="acc">이 밤 실제 인구는 19시부터 들어옴, 지금은 낮 12시 예보만 있음</p>`;
}
// 제안 확인 창: 어느 가게에·얼마를·누가 내는지·까닭을 보고 보내기 또는 취소
function cfmView() {
  const d = S.snap, H = S.D.night.h, h = H[H.indexOf(d.clock) + 1], ss = candOf(d, h), p = fcOf(AREA, H.indexOf(h));
  return `<div class="scrim" data-act="nocfm"></div>
  <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgt">
    <h3 id="dlgt">구청 할인 제안: 골목 가게 ${ss.length}곳에 ${h}시 할인</h3>
    <p class="dwhy"><b>이유</b>${esc(AREA)} ${h}시 ${AIp()}예보 ${esc(usual())}보다 ${sg(p)}(${esc(lvOf(p).name)}), 아래 가게는 ${h}시 할인을 아직 등록하지 않음</p>
    <div class="tw"><table><thead><tr><th>가게</th><th>지금 자리</th><th>할인율</th><th>1인 최대</th></tr></thead>
      <tbody>${ss.map((s) => `<tr><td>${esc(s.name)}<small>${esc(s.sig || s.menu)}</small></td><td>${stCell(d, s)}</td><td>결제 금액의 ${s.rate}%</td><td>${won(s.offer)}</td></tr>`).join("")}</tbody></table></div>
    <dl class="who">
      <div><dt>할인</dt><dd>가게가 손님 결제에서 할인해 줌</dd></div>
      <div><dt>중개 수수료</dt><dd>쿠폰 1장(손님 한 팀)이 쓰일 때마다 ${won(d.fee)}, 가게가 냄</dd></div>
      <div><dt>구청 부담 금액</dt><dd>0원</dd></div>
      <div><dt>응답</dt><dd>사장님이 「받기」를 누른 가게만 ${h}시 할인 시작, ${h}시까지 응답 없으면 제안 마감, 안 받아도 불이익 없음</dd></div>
      <div><dt>보내는 때</dt><dd>운영 땐 구청·상인회가 낮에 정한 규칙(1시간 뒤 이 동네 생활인구가 평소보다 많을 때)대로 밤에 자동으로 보냄, 구청 담당자는 밤에 일하지 않음, 시연은 이 단추로 보냄</dd></div>
      <div><dt>가게 고르기</dt><dd>그 시각 할인을 등록하지 않은 골목 가게 모두, 구청이 가게를 골라 넣거나 빼지 않음</dd></div>
    </dl>
    <div class="dbtn"><button class="no" data-act="nocfm">취소</button><button class="yes" data-act="send" ${S.busy ? "disabled" : ""}>${S.busy ? "보내는 중" : `${ss.length}곳에 보내기`}</button></div>
  </section>`;
}

// 행사 밤 1시간 전 성적: 핼러윈 이틀(10월 30·31일) × 이태원1동·서교동·합정동 붐빈 33시간(analysis/고도화/실험.py HW, 결과12_고도화.md 7절, 가을 확인 밤 안)
// 기획안 5쪽 「행사 2곳 붐빈 18시간 100%」는 핼러윈 서교동 10월 31일 9시간 + K-Wave 이태원1동 10월 4일 9시간(만들기/v53 eventnights), 지금 AI(섞음_최종)로 다시 세도 18 모두·잘못된 경보 0(12/10 4회차 심사 뒤 바로잡음)
const EVT = { 밤: "핼러윈 이틀(10월 30·31일)", 곳: "이태원·서교동·합정 세 곳", 붐빈: 33, 지금: 28, 처음: 24, 기획곳: "핼러윈 서교동 10월 31일, K-Wave 이태원 10월 4일", 기획붐빈: 18, 기획지금: 18 };

// 서울시 건의 재료(GET /api/advice, 저장된 자료로만 셈): 밤마다 한 번
function wantAdv() {
  if (!S.snap || S.bad) return;
  const k = S.snap.fc.night;
  if (S.advKey === k) return;
  S.advKey = k;
  const done = (x) => { if (S.advKey === k) { S.adv = { key: k, data: x }; render(); } };
  fetch("/api/advice?night=" + encodeURIComponent(k)).then((r) => (r.ok ? r.json() : null)).then(done, () => done(null)); // 못 받으면 건의 칸만 「못 불러옴」
}
// 붐빈 시각 묶음(「21~23시」): 밤 순서(19시 → 3시)로 이어지면 처음~끝, 끊기면 나열
function hoursTxt(hs) {
  const H = S.D.night.h, ix = hs.map((h) => H.indexOf(h)).sort((a, b) => a - b);
  const hh = (h) => (h < 6 ? `새벽 ${h}시` : `${h}시`); // 0~5시는 「새벽」을 붙여 밤을 넘긴 시각으로 읽히게
  if (!ix.every((v, k) => k === 0 || v === ix[k - 1] + 1)) return ix.map((i) => hh(H[i])).join(", ");
  const a = H[ix[0]], z = H[ix.at(-1)];
  return ix.length === 1 ? hh(a) : a < 6 ? `새벽 ${a}~${z}시` : z >= 6 ? `${a}~${z}시` : `${a}시~새벽 ${z}시`;
}
// 서울시 건의 세 줄(#63 점검 5, 기획안 4-3 서울시용 「행사 분산안, 심야버스 증차·소음 골목은 근거 자료로 넘김」): 줄마다 출처, 시연용 값은 「시연용」
//   ① 심야버스: 서버 /api/advice의 시범 상권 새벽 1시대 귀가 예보(생활이동 OA-22300으로 배운 AI) ② 행사·다음 같은 요일 분산: 그 밤 붐빈 시각과 같은 시각 덜 붐빈 동(reportInput 「손님을_나눌_곳」과 같은 셈)
//   ③ 소음: 시범 상권 동마다 0~2시 평소보다 10% 넘게 붐빈 칸(reportInput 「0~2시 실제 붐빈 칸」과 같은 셈)
function advice(d) {
  if (!S.adv || S.adv.key !== d.fc.night) return `<p class="none">건의 자료 불러오는 중</p>`;
  const X = S.adv.data;
  if (!X) return `<p class="none">건의 자료를 못 불러옴, 새로 고쳐 주세요</p>`;
  const fc = d.fc, rows = [], N = S.D.night.nights, day = dayOf(fc.night, fc.w);
  const bw = N[X.bus.night]?.w, bus = X.bus.list.slice(0, 2).map((x) => `${esc(x.도착)} 약 ${num(Math.round(x.예보 / 10) * 10)}명`).join(", ");
  if (bus) rows.push(["올빼미버스(심야버스)", `새벽 1시대 ${esc(AREA)}에서 ${bus} 귀가 예보 → 반딧불이버스·올빼미버스 배차 근거로 넘김`,
    `택시 합승 신청 ${d.rides.people}명(시연용) · 수도권 생활이동(OA-22300)으로 학습한 귀가 예보 AI, ${esc(bw ? dayOf(X.bus.night, bw) : X.bus.night)} 밤${X.bus.night !== fc.night ? " 기준" : ""}`]);
  const busy = fc.h.filter((_, i) => fc.a[i] != null && fc.a[i] > 10), me = X.areas?.find((x) => x.상권 === AREA);
  if (busy.length) {
    const mx = Math.max(...fc.h.map((_, i) => fc.a[i] ?? -1e9));
    const alt = me?.나눌곳 ? `, 가장 붐빈 ${esc(me.가장.동)} ${me.가장.시각}시 ${sign(me.가장.p)}일 때 같은 시각 ${esc(me.나눌곳.동)}은 ${sign(me.나눌곳.p)}` : "";
    rows.push(["행사 분산", `다음 ${esc(fc.w)}요일 ${hoursTxt(busy)} 대비: 지난밤 이 시각 평소보다 최대 ${sign(mx)}${alt} → 그 시각 골목 가게 ${d.shops.length}곳에 미리 할인 제안`,
      `${fc.src === "rt" ? "서울시 실시간 도시데이터 인구" : "서울 생활인구(OA-23016)"} ${esc(day)} 밤 실제`]);
  } else rows.push(["행사 분산", `지난밤은 평소보다 10% 넘게 붐빈 시각 없음 → 다음 ${esc(fc.w)}요일은 미리 제안 안 함`, `${fc.src === "rt" ? "서울시 실시간 도시데이터 인구" : "서울 생활인구(OA-23016)"} ${esc(day)} 밤 실제`]);
  if (X.late) {
    const by = {};
    for (const x of X.late) by[x.동] = (by[x.동] || 0) + 1;
    rows.push(["소음", X.late.length ? `0~2시 평소보다 10% 넘게 붐빈 「동 하나 × 1시간」 ${X.late.length}칸(${Object.entries(by).map(([n, k]) => `${esc(n)} ${k}칸`).join(", ")}) → 그 동 골목상권에는 늦은 밤 보내는 인원 줄임`
      : "0~2시 평소보다 10% 넘게 붐빈 동 없음 → 늦은 밤 보내는 인원 그대로", `서울 생활인구(OA-23016) ${esc(day)} 밤 실제`]);
  } else rows.push(["소음", "0~2시 동마다 붐빔은 동마다 나눈 생활인구 밤(9월 11일 다시 보기)에서 계산", "서울시 실시간 도시데이터는 발달상권마다 장소 하나라 동마다 못 나눔"]);
  return `<ol class="adv">${rows.map(([k, t, s]) => `<li><i class="tg">${k}</i><p>${t}<small>${s}</small></p></li>`).join("")}</ol>`;
}
function render() {
  if (S.bad) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">${esc(S.bad)}</p></main>`; return; }
  if (!S.snap || !S.D) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">불러오는 중</p></main>`; return; }
  const down = S.down ? `<p class="down" role="status">연결 끊김, ${hm(S.got)} 기준 숫자, 다시 잇는 중</p>` : "";
  $app.innerHTML = `${nav()}<main class="main">${down}<div id="top1">${today()}</div>${statsSec(S.snap)}</main>`;
  for (const k in S.bump) S.bump[k].hot = false; // 빛남은 오른 직후 한 번만
  layer();
  fitChart();
  wantAdv();
  // 통계 자리로 갈 때 통계 자료가 아직이면(자리가 짧음) 자료가 온 뒤 그릴 때 한 번 더 감
  if (S.goto) { const g = S.goto; S.goto = g === "stats" && !ST.j && !ST.bad ? "stats" : null; g === "chart" ? document.getElementById("chart")?.scrollIntoView({ block: "center" }) : g === "stats" ? document.getElementById("stats")?.scrollIntoView({ block: "start" }) : scrollTo(0, 0); }
}
let lastLayer = "";
function layer() {
  const html = S.cfm ? cfmView() : "";
  if (html !== lastLayer) {
    const opening = !lastLayer && html;
    lastLayer = html; $layer.innerHTML = html;
    if (opening) $layer.querySelector(".yes")?.focus();
  }
  // 창을 닫으면 초점을 제안 단추로, 보냈으면 「N곳 중 N곳 받음」 줄이 뜰 때 그 줄로(서버 소식이 늦게 와도)
  if (!html && S.back) {
    const el = document.querySelector(S.back === "sent" ? ".sent[tabindex]" : '[data-act="propose"]');
    if (el) { el.focus(); S.back = false; }
  }
}
function fitChart() {
  const c = document.getElementById("chart"), w = c ? Math.round(c.clientWidth) : 0;
  const m = document.querySelector(".map svg"), mw = m ? Math.round(m.clientWidth) : 0;
  let again = false;
  if (w > 200 && Math.abs(w - CW) > 4) { CW = w; X1 = CW - 80; again = true; }
  if (mw > 150 && Math.abs(mw - MAPW) > 8) { MAPW = mw; again = true; }
  if (again) render();
}
addEventListener("resize", fitChart);
// 주소의 #탭을 바꾸면(링크·뒤로 가기) 그 탭으로
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h === "acc") location.replace("/ai#seoul"); else if (h in TABSET) { S.goto = h === "today" ? "top" : "stats"; render(); } });

fetch("/api/status").then((r) => r.json()).then((x) => { S.aiOn = !!x.ai; render(); }).catch(() => { S.aiOn = false; });
loadStats(() => { if (S.snap && S.D) render(); }, AREA);
fetch("/city_days.json").then((r) => (r.ok ? r.json() : null)).then((j) => {
  DAYS = j; if (S.snap && S.D) render();
  // 그 뒤 날: 서버가 날마다 받아 쌓은 서울 생활인구(src/spop.js), 못 받으면 파일 것만
  if (j) fetch("/api/city_days?from=" + encodeURIComponent(j.actual_last || j.last)).then((r) => (r.ok ? r.json() : null)).then((x) => { if (mergeServer(x) && S.snap && S.D) render(); }).catch(() => {});
}).catch(() => {}); // 못 받으면 금·토 32밤(data.json)만
fetch("/verify.json").then((r) => r.json()).then((V) => { S.V = V; render(); }).catch(() => { S.vBad = true; render(); });
fetch("/data.json").then((r) => r.json()).then((D) => { S.D = D; try { render(); } catch (x) { console.error("render", x); } }).catch((x) => { console.error("data.json", x); S.bad = "예보 자료를 못 읽었어요, 새로 고쳐 주세요"; render(); });   // 12/17: 그리기 오류를 자료 못 읽음으로 덮지 않음
// 시연 관리자 화면이 장면을 누르면 이 판도 그 자리로(장면 1 그 밤 예보와 실제 그림 · 2 오늘 밤 숫자 · 3 일·월·년 통계), 고른 다른 밤은 내려놓음, 처음 열 때는 그대로(주소의 #자리)
const SCENE_TAB = { 1: "today", 2: "today", 3: "stats" };
let sc = null;
function follow(d) {
  if (!d.stage) return;
  const was = sc; sc = d.stage.sc;
  if (was === null || was === sc) return;
  S.pick = null; S.ph = null;
  S.goto = d.stage.scene === 1 ? "chart" : SCENE_TAB[d.stage.scene] === "stats" ? "stats" : "top";
}
// 방 없이 연 서울시 판(머리줄 「서울시」, 12/17 점검 7): 공용 판에 쿠폰·합승 기록이 하나도 없으면 0원·「–」 대신
//   시연용 예시 기록(sample_city.json, 로컬 시험 방에서 가상 손님 6팀·합승 신청으로 만든 판)을 채움, 진짜 기록이 생기면 그것을 씀
//   지금 실제(실시간 오늘 밤)·18시 준비·22시 전에는 채우지 않음(예시 기록 시각이 22:10~22:28이라)
let SAMPLE = null;
// 공개 방은 여러 사람이 코스만 받아 보고 떠나도 「골목 가게로 간 비율 0%」가 되지 않게, 실제 쿠폰 사용(계산)이 1건 이상일 때만 예시를 걷음
const blank = (d) => !d.cp.used;
function fill(d) {
  if (!SAMPLE || ROOM || d.prep || isLive(d) || d.clock < 22 || !blank(d)) return;
  d.smp = 1; d.cp = { ...SAMPLE.cp, per: { ...d.cp.per, ...SAMPLE.cp.per } };   /* 12/17: 예시 기록은 가게 풀을 넓히기 전 판이라 새 가게 칸은 지금 판 것을 씀(없으면 그리기가 멈춤) */ d.rides = SAMPLE.rides; d.events = [...SAMPLE.events.map((e) => ({ ...e, at: d.now - ({ ride: 2, pay: 5 }[e.k] ?? 20) * 60e3 })), ...d.events]; // #118 기록 시각 22:10 티켓 · 22:25 계산 · 22:28 합승(22:30에 닫는 을지정육 계산이 닫기 전)
}
if (!ROOM) fetch("/sample_city.json").then((r) => (r.ok ? r.json() : null)).then((j) => { SAMPLE = j; if (S.snap && !S.bad) { fill(S.snap); render(); } }).catch(() => {});
connect({
  onSnap: (d) => { if (d.noroom) S.bad = `${ROOM}번 방은 지워졌거나 열린 적이 없어요`; else { fill(d); S.snap = d; S.off = d.now - Date.now(); S.got = Date.now() + S.off; S.down = false; bumpOf(d); follow(d); } render(); },
  onLink: (s) => { S.link = s; navOnly(); },
});
// 머리줄만 새로(받은 시각·연결 상태), 판 전체를 다시 그리지 않음
function navOnly() { const n = document.querySelector(".navr"); if (n) n.innerHTML = navR(); }
// 연결 살핌(#63 점검 7): 15초마다 판 번호만 물어(바뀐 판은 connect가 받음) 답이 오면 「받은 시각」을 새로,
//   못 받거나 이 기기가 오프라인이면 맨 위 회색 띠 「연결 끊김, 13:46 기준 숫자, 다시 잇는 중」(connect는 끊김을 따로 알리지 않음)
async function beat() {
  if (document.hidden || !S.snap || S.bad) return;
  let ok = false;
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8e3);
  try {
    const q = new URLSearchParams({ v: S.snap.v });
    if (ROOM) q.set("r", ROOM);
    ok = (await fetch("/api/live?" + q, { cache: "no-store", signal: c.signal })).ok;
  } catch { ok = false; }
  clearTimeout(t);
  if (ok && navigator.onLine !== false) { S.got = Date.now() + S.off; if (S.down) { S.down = false; render(); } else navOnly(); }
  else if (!S.down) { S.down = true; render(); }
}
setInterval(beat, 15e3);
addEventListener("offline", () => { if (S.snap && !S.down) { S.down = true; render(); } });
addEventListener("online", () => beat());
// 「N분 전」·▲가 낡지 않게 30초마다(오늘 밤 탭만, 확인 창이 열려 있으면 쉼)
setInterval(() => { if (S.snap && !S.cfm) render(); }, 30e3);
render();

document.addEventListener("toggle", (e) => { if (e.target.matches?.("details.more")) S.more = e.target.open; }, true);
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "jump") { const el = b.dataset.t === "stats" ? document.getElementById("stats") : null; el ? el.scrollIntoView({ behavior: "smooth", block: "start" }) : scrollTo({ top: 0, behavior: "smooth" }); }
  if (a === "area" || a === "sta") { S.area = b.dataset.a; render(); }
  if (a === "pick") { const v = b.dataset.n, base = isLive(S.snap) ? "live" : S.snap.fc.night; S.pick = v === base ? null : v; S.ph = null; S.cal = false; S.calM = null; render(); scrollTo({ top: 0, behavior: "smooth" }); }
  if (a === "unpick") { S.pick = null; S.ph = null; S.cal = false; S.calM = null; render(); }
  if (a === "cal") { S.cal = !S.cal; S.calM = null; render(); if (S.cal) document.querySelector('#cal [aria-pressed="true"], #cal .cd')?.focus(); }
  if (a === "calm") { S.calM = b.dataset.m; render(); document.querySelector(`[data-act="calm"][data-m="${b.dataset.m}"]`)?.focus(); }
  if (a === "ph") { S.ph = +b.dataset.i; render(); }
  if (statsAct(b)) render();
  if (a === "propose") { S.cfm = true; S.err = ""; render(); }
  if (a === "nocfm" && !S.busy) { S.cfm = false; S.back = true; render(); }
  if (a === "send") {
    S.busy = true; render();
    const r = await api("propose", { admin: mine.admin });
    S.busy = false; S.cfm = false; S.back = r.ok ? "sent" : true;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    render();
  }
});
// 고르기 칸: 다른 밤 보기(night), 통계 동네(sta)·달(stym)·해(sty)
document.addEventListener("change", (e) => {
  const el = e.target.closest?.("select[data-ch]");
  if (!el || !S.snap) return;
  const k = el.dataset.ch;
  if (k === "night") { const v = el.value, room = S.snap.fc.src === "rt" ? "" : S.snap.fc.night; S.pick = !v || v === room ? null : v; S.ph = null; render(); }
  else if (k === "sta") { S.area = el.value; render(); }
  else if (statsCh(el)) render();
  const again = document.querySelector(`select[data-ch="${k}"]`); if (again) again.focus(); // 다시 그린 뒤에도 고르기 칸에 초점
});
document.addEventListener("keydown", (e) => {
  if (!S.cfm) return;
  if (e.key === "Escape" && !S.busy) { S.cfm = false; S.back = true; render(); }
  if (e.key === "Tab") {
    const bs = [...$layer.querySelectorAll("button:not([disabled])")];
    if (!bs.length) return;
    const i = bs.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? bs.length - 1 : i - 1) : (i + 1) % bs.length;
    e.preventDefault(); bs[n].focus();
  }
});
document.addEventListener("mouseover", (e) => { const h = e.target.closest("[data-hx]"); tip(h ? +h.dataset.hx : null); });
document.addEventListener("mouseleave", () => tip(null));
