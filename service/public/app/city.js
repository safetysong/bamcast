// 서울시 판(PC, 밝은 판): 오늘 밤 · 예보 정확도 · 아침 보고서
// 오늘 밤: 「지금 할 일」(실증 구역 종로·을지로의 1시간 뒤 예보 + 구청 제안 단추), 서울 번화가 10곳 1시간 뒤 예보 지도·순위, 이 방 기록 숫자, 고른 동네 밤 사람 수 그림
// 숫자는 모두 같은 밤 자료(data.json, 서버 예보 줄과 같은 밤)와 이 방 기록에서만 셈, 지어낸 비교 없음
// 구청 제안 단추는 이 방을 연 기기(진행판 열쇠가 있는 PC)에서만 보임, 주소: /city?r=방
import { ROOM, esc, won, num, store, connect, api, level, lvTag } from "./ui.js";
import { briefTpl, briefKey, usualOf, staleOf } from "./brief.js";
import { fullBy } from "./course.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const mine = ROOM ? store.get("demo." + ROOM) : null;
const AREA = "종로·을지로"; // 실증 구역(12/10 홍대·합정에서 바꿈, 서버 src/live.js AREA와 같게)
const FILL = ["#B8BCC6", "#209993", "#A1790C", "#BC3181", "#7B0F31"]; // 0 = 자료 없음
const LABEL = { "홍대·합정": [-22, -2, "end"], 신촌: [0, -18, "middle"], "종로·을지로": [0, -18, "middle"], 이태원: [-14, 16, "end"], 성수: [0, -18, "middle"],
  건대입구: [14, -10, "start"], 강남역: [16, 5, "start"], 잠실: [16, 5, "start"], 사당: [0, 28, "middle"], 신림: [-16, 5, "end"] };
const TABS = [["today", "오늘 밤"], ["acc", "예보 정확도"], ["report", "아침 보고서"]];
const S = { snap: null, D: null, tab: (location.hash.slice(1) in { today: 1, acc: 1, report: 1 }) ? location.hash.slice(1) : "today", busy: false, err: "", bad: "",
  aiOn: null, brief: null, bkey: "", bwait: false, cfm: false, area: AREA, copied: false, off: 0 };

const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const man = (x) => (x >= 1e4 ? (x / 1e4).toFixed(1) + "만" : (Math.round(x / 100) * 100).toLocaleString("ko-KR") + "명"); // 말풍선: 1만 아래(실시간 장소 1곳인 작은 번화가)는 「0.4만」 대신 「4,500명」
const manS = (x) => (x / 1e4).toFixed(x >= 1e4 ? 1 : 2) + "만"; // 그림 끝 이름표: 좁은 그림(폰)에도 들어가게 짧게, 1만 아래는 소수 둘째 자리(실제·예보가 「0.4만」으로 같아 보이지 않게)
// 서버 시각과 이 PC 시각 차이(S.off)를 빼고 셈
const ago = (at) => { const n = Math.max(0, Math.floor((Date.now() + S.off - at) / 60e3)); return n < 1 ? "방금" : n < 60 ? `${n}분 전` : `${Math.floor(n / 60)}시간 전`; };
const dayOf = (id, w) => { const [, m, d] = id.split("-").map(Number); return `${m}월 ${d}일(${w})`; };

// ---------- 자료 셈 ----------
// 9월 11일 다시 보기는 data.json 생활인구(동 합), 실시간 밤(어젯밤·지금 실제)은 서버가 센 번화가 사람 수(fc.abs), 없는 시각은 null
const rtOn = () => S.snap.fc.src === "rt";
const night = () => S.D.night.nights[S.snap.fc.night];
const sumOf = (area, key, i) => rtOn() ? (S.snap.fc.abs[area]?.[key]?.[i] ?? null) : S.D.org[area].codes.reduce((t, c) => t + night()[c][key][i], 0);
const pctOf = (area, key, i) => { const v = sumOf(area, key, i), b = sumOf(area, "b", i); return v == null || !b ? null : Math.round((v / b - 1) * 100); };
// 지도·순위·띠의 예보: 1시간 앞, 없으면 낮 12시 예보(지금 실제 밤에 아직 안 온 시각)
const fcOf = (area, i) => pctOf(area, "r", i) ?? pctOf(area, "n", i);
const lvOf = (p) => (p == null ? { lv: 0, name: "자료 없음" } : level(p));
// 지금 실제 낮: 이 밤 실제·1시간 앞이 아직 없고 낮 12시 예보만 있음 → 그림은 낮 12시 예보 선을 밤 전체에 그림
const noonOnly = (area) => rtOn() && S.D.night.h.every((_, i) => sumOf(area, "a", i) == null && sumOf(area, "r", i) == null);
const sg = (p) => (p == null ? "–" : sign(p));
const usual = () => usualOf(S.snap.fc);
// 실시간 밤(지금 실제·어젯밤) 예보는 AI 모델이 아니라 지금 인구 × 지난 4주 같은 요일 시각별 변화(src/shape.json)라 「AI」를 붙이지 않음(#38), 9월 11일 다시 보기는 저장된 AI 모델 예보
const AIp = () => (rtOn() ? "" : "AI ");

// ---------- 지도(동 모양은 한 번만 셈) ----------
const MW = 620, MH = 430;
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
  const paths = Object.entries(S.D.dongs).map(([c, v]) => { const a = of[c]; return `<path d="${v.d}" fill="${a ? FILL[lv[a]] : "#E6E8EE"}"${a ? ' fill-opacity="0.55"' : ""}/>`; }).join("");
  // 점·이름은 모든 칸을 그린 뒤 맨 위에
  const dots = Object.entries(S.D.org).map(([a, o]) => {
    const cx = o.c[0] * s + ox, cy = o.c[1] * s + oy, me = a === S.area, [dx, dy, anc] = LABEL[a] || [0, -16, "middle"];
    return `<g class="pin" data-act="area" data-a="${esc(a)}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="24" fill="transparent"/>
      ${me ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="17" fill="none" stroke="#3A4BD6" stroke-width="3"/>` : ""}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${me ? 11 : 9}" fill="${FILL[lv[a]]}" stroke="#fff" stroke-width="2"/>
      <text x="${(cx + dx).toFixed(1)}" y="${(cy + dy).toFixed(1)}" text-anchor="${anc}" font-size="16" font-weight="${me ? 800 : 700}" fill="#111318" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(a)}</text></g>`;
  }).join("");
  return `<svg viewBox="0 0 ${MW} ${MH}" role="img" aria-label="서울 번화가 10곳 1시간 뒤 붐빔 예보 지도">
    <g transform="translate(${ox.toFixed(1)},${oy.toFixed(1)}) scale(${s.toFixed(4)})" stroke="#fff" stroke-width="${(0.8 / s).toFixed(3)}" stroke-linejoin="round">${paths}</g>${dots}</svg>`;
}

// ---------- 고른 동네 밤 사람 수 그림(처음은 실증 구역) ----------
// 그림 이름표 글자 폭을 화면 글꼴 그대로 잼(15px 굵게), 못 재면 어림셈
let MEASURE;
const measure = () => {
  if (MEASURE !== undefined) return MEASURE;
  try { const c = document.createElement("canvas").getContext("2d"); c.font = `700 15px ${getComputedStyle(document.body).fontFamily}`; MEASURE = c; } catch { MEASURE = null; }
  return MEASURE;
};
// 그림 폭은 실제 칸 폭에 맞춰 다시 셈(글씨가 늘 15px로 보이게)
let CW = 680, X1 = CW - 80;
const CH = 300, X0 = 52, Y0 = 18, Y1 = 254;
function chartSvg(hi, ni) {
  const H = S.D.night.h, n = H.length;
  const A = S.area, a = H.map((_, i) => sumOf(A, "a", i)), b = H.map((_, i) => sumOf(A, "b", i)), noon = noonOnly(A);
  const r = H.map((_, i) => sumOf(A, noon ? "n" : "r", i));
  // 낮 12시 예보 선: 밤에 1시간마다 다시 예보한 선(r)과 같은 시각까지만 그려 예보가 바뀐 것을 견줌(그 뒤까지 그리면 좁은 화면에서 이름표 자리가 없음, 낮만 있을 때는 r이 곧 낮 12시 예보라 따로 안 그림)
  const nn = noon ? H.map(() => null) : H.map((_, i) => sumOf(A, "n", i));
  if (noon) ni = n - 1;
  const all = [...a.slice(0, hi + 1), ...b, ...r.slice(0, ni + 1), ...nn.slice(0, ni + 1)].filter((v) => v != null);
  if (!all.length) return `<p class="none">${esc(A)} 실시간 인구 자료가 아직 없음</p>`;
  // 마지막으로 값이 있는 시각(지금 실제 밤은 이번 시 자료가 아직 안 왔을 수 있음)
  const last = (arr, to) => { for (let i = to; i >= 0; i--) if (arr[i] != null) return i; return -1; };
  const ai = last(a, hi), ri = noon ? (r[hi] != null ? hi : -1) : last(r, ni), bi = last(b, n - 1);
  const mn = Math.min(...all), mx = Math.max(...all);
  // 눈금: 3만 명 넘는 곳은 1만 명씩(9월 11일 그림 그대로), 작은 번화가(실시간 장소 1곳 수천 명)는 5천·2천·1천 명씩
  const unit = mx >= 3e4 ? 1e4 : mx >= 1e4 ? 5e3 : mx >= 4e3 ? 2e3 : 1e3;
  let lo = Math.floor(mn / unit) * unit;
  const top0 = Math.ceil(mx / unit) * unit, step = top0 - lo > 6 * unit ? 2 * unit : unit;
  let top = Math.max(lo + step, lo + Math.ceil((top0 - lo) / step) * step); // 맨 위 눈금이 줄보다 낮지 않게(모든 값이 같아도 한 칸)
  // 맨 아래·맨 위 점과 그림 끝 사이에 이름표 한 줄(28px) 자리가 없으면 눈금 한 칸 더
  if (((mn - lo) / (top - lo)) * (Y1 - Y0) < 28 && lo > 0) lo = Math.max(0, lo - step);
  if (((top - mx) / (top - lo)) * (Y1 - Y0) < 28) top += step;
  const x = (i) => X0 + (i * (X1 - X0)) / (n - 1), y = (v) => Y1 - ((v - lo) / (top - lo)) * (Y1 - Y0);
  // 빈 칸에서 선을 끊음
  const line = (arr, from, to) => { let d = "", pen = false; for (let i = from; i <= to; i++) { if (arr[i] == null) { pen = false; continue; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(arr[i]).toFixed(1)}`; pen = true; } return d; };
  let g = "";
  for (let v = lo; v <= top; v += step) g += `<line x1="${X0}" x2="${X1}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#E3E5EA"/><text x="${X0 - 10}" y="${(y(v) + 5).toFixed(1)}" text-anchor="end" font-size="15" fill="#4A4F5C">${+(v / 1e4).toFixed(1)}</text>`;
  const every = CW < 520 ? 2 : 1;
  const xl = H.map((h, i) => (i !== hi && (i % every || (every > 1 && Math.abs(i - hi) < 2)) ? "" : `<text x="${x(i).toFixed(1)}" y="${Y1 + 26}" text-anchor="middle" font-size="15" fill="${i === hi ? "#111318" : "#4A4F5C"}" font-weight="${i === hi ? 800 : 500}">${h}시</text>`)).join("");
  const lab = (i, v, t, dy, anc = "start", dx = 10) => `<text x="${(x(i) + dx).toFixed(1)}" y="${(y(v) + dy).toFixed(1)}" text-anchor="${anc}" font-size="15" font-weight="700" fill="#111318" stroke="#fff" stroke-width="4" paint-order="stroke">${t}</text>`;
  // 끝 이름표 자리: 점의 네 귀퉁이 가운데 선(실제·예보·평소·지금 세로선)·다른 이름표·그림 밖에 가장 덜 닿는 곳
  // (동네·시각마다 선이 오르내리는 방향이 달라 한 자리로 고정하면 글자 위로 선이 지나감)
  const segs = [], boxes = [];
  const addSegs = (arr, to) => { for (let i = 0; i < to; i++) if (arr[i] != null && arr[i + 1] != null) segs.push([x(i), y(arr[i]), x(i + 1), y(arr[i + 1])]); };
  addSegs(a, hi); addSegs(r, ni); addSegs(b, n - 1); addSegs(nn, ni); segs.push([x(hi), Y0 - 6, x(hi), Y1]);
  const wOf = (t) => { const m = measure(); return 1.1 * (m ? m.measureText(t).width : [...t].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x1100 ? 15 : 9.5), 0)) + 4; }; // 잰 폭이 그려진 폭보다 조금 좁게 나와 여유
  const touch = (bx) => segs.reduce((sum, [x1, y1, x2, y2]) => {
    for (let j = 0; j <= 24; j++) { const px = x1 + ((x2 - x1) * j) / 24, py = y1 + ((y2 - y1) * j) / 24; if (px > bx[0] - 3 && px < bx[2] + 3 && py > bx[1] - 3 && py < bx[3] + 3) sum++; }
    return sum;
  }, 0) + boxes.filter((o) => o[0] < bx[2] && bx[0] < o[2] && o[1] < bx[3] && bx[1] < o[3]).length * 1e4 + (bx[0] < X0 || bx[2] > CW - 4 || bx[1] < 0 || bx[3] > Y1 + 6 ? 1e4 : 0); // 글자끼리·그림 밖은 선보다 훨씬 나쁨
  // 후보: 오른쪽 위·아래, 왼쪽 위·아래(order로 먼저 볼 순서), 그다음 바로 위·아래 가운데, 한 칸 더 위·아래
  const SPOTS = [[10, -12], [10, 22], [-10, -12], [-10, 22]], MORE = [[0, -14], [0, 30], [10, -30], [10, 40], [-10, -30], [-10, 40]];
  const spots = (i, v, t, order) => {
    const w = wOf(t), cx = x(i), cy = y(v);
    return [...order.map((k) => SPOTS[k]), ...MORE].map(([dx, dy]) => {
      const Yb = cy + dy, L = dx > 0 ? cx + dx - 2 : dx < 0 ? cx + dx - w + 2 : cx - w / 2, bx = [L, Yb - 16, L + w, Yb + 5];
      return { i, v, t, dx, dy, bx, n: touch(bx) };
    });
  };
  const met = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  const draw = (o) => lab(o.i, o.v, o.t, o.dy, o.dx > 0 ? "start" : o.dx < 0 ? "end" : "middle", o.dx);
  // 「실제」와 「예보」 이름표는 따로 고르면 서로 막힐 수 있어 둘을 함께 고름(먼저 볼 순서가 앞선 짝이 같은 점수면 이김)
  const pair = (A, R) => {
    let best = null;
    for (const p of A) for (const q of R) { const sc = p.n + (q ? q.n + (met(p.bx, q.bx) ? 1e4 : 0) : 0); if (!best || sc < best.sc) best = { sc, p, q }; }
    return best;
  };
  const dot = (i, v, c) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="5.5" fill="${c}" stroke="#fff" stroke-width="2.5"/>`;
  if (every === 1 && bi >= 0) boxes.push([x(bi) + 10, y(b[bi]) - 10, x(bi) + 10 + wOf("평소"), y(b[bi]) + 9]); // 「평소」 이름표 자리
  const Rs = ri >= 0 && (noon || ni !== hi) ? spots(ri, r[ri], `${noon ? "낮 12시 예보" : "예보"} ${manS(r[ri])}`, [0, 1, 2, 3]) : [null];
  const two = ai >= 0 ? pair(spots(ai, a[ai], `실제 ${manS(a[ai])}`, [2, 3, 0, 1]), Rs) : { p: null, q: Rs[0] && Rs.reduce((m, o) => (o.n < m.n ? o : m)) };
  const labA = two.p ? draw(two.p) : "", labR = two.q ? draw(two.q) : "";
  const hit = H.map((_, i) => `<rect data-hx="${i}" x="${(x(i) - (X1 - X0) / (n - 1) / 2).toFixed(1)}" y="${Y0}" width="${((X1 - X0) / (n - 1)).toFixed(1)}" height="${Y1 - Y0}" fill="transparent"/>`).join("");
  return `<svg viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${esc(A)} 19시~3시 사람 수: ${noon ? `${AIp()}낮 12시 예보` : `실제, ${AIp()}1시간 앞 예보, ${AIp()}낮 12시 예보`}, 평소">
    ${g}${xl}
    <line x1="${x(hi).toFixed(1)}" x2="${x(hi).toFixed(1)}" y1="${Y0 - 6}" y2="${Y1}" stroke="#9AA0AE" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="${line(b, 0, n - 1)}" fill="none" stroke="#8A8F9C" stroke-width="2" stroke-dasharray="6 5"/>
    ${nn.some((v) => v != null) ? `<path d="${line(nn, 0, ni)}" fill="none" stroke="#8E9AF0" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>` : ""}
    <path d="${line(r, 0, ni)}" fill="none" stroke="#3A4BD6" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${line(a, 0, hi)}" fill="none" stroke="#111318" stroke-width="2.5" stroke-linejoin="round"/>
    ${ri >= 0 ? dot(ri, r[ri], "#3A4BD6") : ""}${ai >= 0 ? dot(ai, a[ai], "#111318") : ""}
    ${every > 1 || bi < 0 ? "" : lab(bi, b[bi], "평소", 5)}
    ${labR}
    ${labA}
    ${hit}</svg>`;
}
function tip(i) {
  const box = document.getElementById("ctip");
  if (!box || !S.D || !S.snap) return;
  const H = S.D.night.h, hi = H.indexOf(S.snap.clock), ni = Math.min(hi + 1, H.length - 1);
  if (i === null) { box.hidden = true; return; }
  const rows = [];
  const at = (k) => sumOf(S.area, k, i);
  if (i <= hi && at("a") != null) rows.push(["실제", man(at("a"))]);
  if (i <= ni && at("r") != null) rows.push([`${AIp()}1시간 앞 예보`, man(at("r"))]);
  if (at("n") != null && (noonOnly(S.area) || !(i <= ni && at("r") != null) || at("n") !== at("r"))) rows.push(["낮 12시 예보", man(at("n"))]);
  if (at("b") != null) rows.push([usual(), man(at("b"))]);
  if (!rows.length) rows.push(["자료 없음", ""]);
  box.innerHTML = `<b>${H[i]}시</b>${rows.map(([k, v]) => `<span>${k} ${v}</span>`).join("")}`;
  box.style.left = ((X0 + (i * (X1 - X0)) / (H.length - 1)) / CW * 100).toFixed(1) + "%";
  box.hidden = false;
}

// ---------- 화면 ----------
function nav() {
  const d = S.snap;
  return `<header class="nav"><p class="logo" aria-label="밤예보 AI 서울시·구청"><i></i><b>밤예보 AI</b><span>서울시·구청</span></p>
    <nav class="tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" aria-selected="${S.tab === k}" data-act="tab" data-t="${k}">${k === "today" && d && !isLive(d) ? "다시 보는 밤" : t}</button>`).join("")}</nav>
    <p class="navr">${d ? `${ROOM ? `시연 방 ${esc(ROOM)} · ` : ""}${nightLabel(d.fc)} · ${d.modes && d.modes.lock ? "지금" : "시연 시각"} <b>${d.clock}시</b>` : "불러오는 중"}</p></header>`;
}

// 지금 실제 밤인지(아니면 9월 11일·어젯밤 다시 보기): 구청 주무관 대역이 큰 탭 「오늘 밤」·「지금 할 일」을 보고 오늘인 줄 앎(12/10)
const isLive = (d) => d.fc.src === "rt" && d.fc.mode === "live";
// 어느 밤을 보는지(밤 시계 셋): 9월 11일 다시 보기 · 어젯밤 다시 보기 · 지금 실제, 실시간 자료가 모자라 9월 11일로 보일 때도 밝힘
function nightLabel(fc) {
  const day = esc(dayOf(fc.night, fc.w));
  if (fc.src !== "rt") return fc.short ? `${day} 밤 자료(실시간 자료 모자람)` : `지난 ${day} 밤 자료`;
  return fc.mode === "live" ? `지금 실제 · ${day} 밤 실시간 인구${fc.got ? ` ${esc(fc.got)} 받음` : ""}` : `어젯밤 ${day} 다시 보기 · 실시간 인구`;
}
// 구청 제안 대상: 1시간 뒤 시각에 할인을 아직 안 연 골목 가게(만석·할인 없는 곳 빼고), 서버 propose와 같은 규칙
const candOf = (d, h) => d.shops.filter((s) => s.status !== "만석" && s.offer > 0 && !s.hours.includes(h));
function today() {
  const d = S.snap, H = S.D.night.h, hi = H.indexOf(d.clock), ni = Math.min(hi + 1, H.length - 1), h = H[ni];
  const lv = {}, rows = Object.keys(S.D.org).map((a) => { const p = fcOf(a, ni); lv[a] = lvOf(p).lv; return { a, p }; }).sort((x, y) => (y.p ?? -1e9) - (x.p ?? -1e9));
  const p = fcOf(AREA, ni), L = lvOf(p);
  // 예보 바뀜: 1시간 뒤 시각을 밤에 다시 예보한 값이 낮 12시 예보와 3%p 넘게 다름(손님 첫 화면·사장님 화면과 같은 규칙)
  const cr = ni !== hi ? pctOf(AREA, "r", ni) : null, cn = pctOf(AREA, "n", ni), chg = cr != null && cn != null && Math.abs(cr - cn) >= 3 ? { r: cr, n: cn } : null;
  const shops = d.shops, open = shops.filter((s) => s.status !== "만석" && s.offer > 0 && s.hours.includes(h)).length;
  const want = ni !== hi ? candOf(d, h).length : 0;
  const pr = d.prop && d.prop.live && d.prop.h === h ? d.prop : null;
  // 지난 제안: 제안한 시각이 지나면 답 없는 가게는 제안 끝
  const old = d.prop && !d.prop.live ? d.prop : null, oldWait = old ? old.n - old.yes - old.no : 0;
  // 동네 손님이 평소보다 적은 시각은 골목으로 나눌 손님이 없어 제안하지 않음(사장님 18시 빈 시각 규칙과 같음)
  const few = p == null || p < 0;
  let act = "";
  if (pr) act = `<div class="sent" tabindex="-1"><b>${pr.n}곳 중 ${pr.yes}곳 받음</b><span>${h}시 할인 제안 보냄(낮에 정한 규칙대로)${pr.no ? ` · 안 받음 ${pr.no}곳` : ""} · 답 기다림 ${pr.n - pr.yes - pr.no}곳</span></div>`;
  else if (want && few) act = `<div class="sent"><b>제안 안 함</b><span>${h}시 동네 사람이 평소보다 적음</span></div>`;
  else if (want && mine) act = `<div class="pgo"><button class="go" data-act="propose" ${S.busy ? "disabled" : ""}>구청 제안: 골목 가게 ${want}곳에 ${h}시 할인</button><span>운영 땐 낮에 정한 규칙대로 자동 · 구청 밤 근무 없음</span></div>`;
  // 진행판 열쇠가 없는 화면(다른 PC·심사위원): 구청이 할 일은 보이되 단추는 방을 연 PC에만(방 번호가 무대 화면에 보여 아무나 보내지 않게)
  else if (want) act = `<div class="sent"><b>골목 가게 ${want}곳 ${h}시 할인 안 엶</b><span>운영 땐 낮에 정한 규칙대로 자동 · ${ROOM ? "시연은 이 방을 연 진행 PC에서 보냄" : "시연은 시연 방에서 보냄"}</span></div>`;
  else if (ni !== hi && !want) act = `<div class="sent"><b>${h}시 할인 모두 열림</b></div>`;
  if (!(want && mine && !few && !pr)) S.cfm = false;
  const cp = d.cp, rd = d.rides;
  // 막차: 상권 역 가운데 가장 이른 방향 막차(역과 시각을 같은 줄에서 짝지음)
  const sat = d.fc.w === "토" || d.fc.w === "일", ls = d.fc.last, late = (tm) => (tm < "12" ? "3" : "") + tm; // 0~11시는 밤 24시 뒤로
  const l0 = (ls.각역 || [[ls.역.split(", ")[0], ls.평일[0], ls.토요일[0]]]).map(([s, a, b]) => [s, sat ? b : a]).sort((a, b) => late(a[1]).localeCompare(late(b[1])))[0];
  const evs = d.events.filter((e) => ["ticket", "pay", "shop", "ride", "prop", "check"].includes(e.k)).slice(0, 5);
  const A = S.area;
  return `
  <section class="band" aria-label="지금 할 일">
    <div class="bt"><p class="k">${isLive(d) ? "지금 할 일" : `${esc(dayOf(d.fc.night, d.fc.w))} 밤 ${d.clock}시로 다시 봄 · 할 일`} · 시범 운영 동네</p>
      <h2>${esc(AREA)}, ${h}시 ${esc(L.name)}<em>${p == null ? "" : `${esc(usual())}보다 ${sign(p)}`}</em></h2>
      <p class="why">${chg ? `<span class="chg">${AIp()}예보 ${chg.r > chg.n ? "올림" : "내림"} · 낮 12시엔 ${sign(chg.n)}, 밤에 다시 보니 ${sign(chg.r)}</span>` : ""}<span>골목 가게 ${shops.length}곳 중 여유 ${shops.filter((s) => s.status === "여유" && !fullBy(d, s)).length}${shops.some((s) => fullBy(d, s)) ? ` · 오는 손님으로 빈자리 참 ${shops.filter((s) => fullBy(d, s)).length}` : ""}</span><span>${h}시 할인 여는 가게 ${open}</span><span>막차 ${esc(l0[0])} ${esc(l0[1])}</span></p>
      ${old && old.h !== h ? `<p class="old">지난 ${old.h}시 할인 제안: ${old.n}곳 중 ${old.yes}곳 받음${old.no ? `, 안 받음 ${old.no}곳` : ""}${oldWait ? `, 답 없이 제안 끝 ${oldWait}곳` : ""}</p>` : ""}</div>
    ${act}
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="grid${d.prep ? " noseat" : ""}">
    ${d.prep ? "" : seatBoard(d, h, L)}
    <section class="col mapc">
      <div class="sh"><h3>1시간 뒤 ${h}시 붐빔 예보</h3><p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "한산 −10% 아래", "평소 수준 ±10%", "붐빔 +10% 넘음", "매우 붐빔 +30% 넘음"][k])).join("")}</p></div>
      <div class="map">${mapSvg(lv)}</div>
      <ol class="rank">${rows.map((x, i) => `<li class="${x.a === A ? "me" : ""}"><button data-act="area" data-a="${esc(x.a)}" aria-pressed="${x.a === A}"><span class="r">${i + 1}</span><b>${esc(x.a)}</b>${lvTag(lv[x.a], lvOf(x.p).name)}<span class="p">${sg(x.p)}</span></button></li>`).join("")}</ol>
      ${rtOn() ? `<p class="unit">평소 = 서울 실시간 인구 지난 ${d.fc.days}밤 같은 시각 평균(${esc(usual())})</p>
      <p class="src">자료: 서울 열린데이터광장 실시간 도시데이터 인구, 1시간 앞 = 그 시각 인구 × 생활인구(OA-23016) 지난 4주 같은 요일 시각별 변화</p>`
      : `<p class="unit">평소 = 같은 요일 지난 4주 같은 시각 평균</p>
      <p class="src">자료: 서울 열린데이터광장 서울 생활인구(OA-23016)</p>`}
    </section>
    <section class="col side">
      <div class="sh"><h3>이 방 지금까지</h3><p class="unit">${ROOM ? `시연 방 ${esc(ROOM)} · ` : ""}${d.prep ? "18시 사장님 준비, 손님 전" : `19시~${d.clock}시`}</p></div>
      <div class="nums">
        <div><p class="l">티켓</p><p class="v">${cp.tickets}<small>팀</small></p><p class="c">${cp.people}명${cp.fake ? ` · 가상 ${cp.fake}팀 포함` : ""}</p></div>
        <div><p class="l">골목 가게 계산</p><p class="v">${cp.used}<small>건</small></p><p class="c">결제 ${won(cp.amount)}</p></div>
        <div><p class="l">할인해 준 돈</p><p class="v">${num(cp.off)}<small>원</small></p><p class="c">가게가 낸 수수료 ${won(cp.fee)}</p></div>
        <div><p class="l">같이 타기</p><p class="v">${rd.matched}<small>묶음</small></p><p class="c">묶인 ${rd.people - rd.waiting}명 · 짝 기다림 ${rd.waiting}명</p></div>
      </div>
      <div class="sh"><h3>${esc(A)} 밤 사람 수</h3><p class="unit">${rtOn() ? `만 명 · 실시간 장소 ${esc(d.fc.abs[A]?.at || A)}` : "만 명 · 생활인구 동 합계"}</p></div>
      <div class="chart" id="chart">${chartSvg(hi, ni)}<div class="ctip" id="ctip" hidden></div></div>
      <p class="chleg">${noonOnly(S.area) ? `<span><i class="ln f"></i>${AIp()}낮 12시 예보</span>` : `<span><i class="ln a"></i>실제</span><span><i class="ln f"></i>${AIp()}1시간 앞 예보</span><span><i class="ln n"></i>${AIp()}낮 12시 예보</span>`}<span><i class="ln u"></i>${esc(usual())}</span></p>
      ${dongLine(A, hi)}
      ${rtOn() ? rtAcc(d, hi) : `<p class="acc">붐빈 때 맞힘, 학습에 안 쓴 가을 ${S.D.night.all.밤}밤 · 10곳의 붐빈 때 ${num(S.D.night.all.한시간앞.붐빈)}번 중: 1시간 앞 예보 <b>${S.D.night.all.한시간앞.맞힘}%</b> · 지난주 그대로 ${S.D.night.all.지난주.맞힘}%</p>`}
      <div class="sh ev"><h3>방금 일어난 일</h3></div>
      ${evs.length ? `<ul class="evs">${evs.map((e) => `<li><span>${esc(ago(e.at))}</span>${esc(e.text)}</li>`).join("")}</ul>` : `<p class="none">아직 없음</p>`}
    </section>
  </div>`;
}
// 자리만큼 나눠 보냄(이 팀만의 것): 공고 예시처럼 모두에게 같은 알림을 보내면 한 가게로 다시 몰림, 우리는 가게마다 빈자리만큼만 코스에 넣고 차면 다음 가게로
//   외부 전문가 심사(12/10) 「숫자 띠 + 할인 쿠폰이라 공고 예시와 같은 앱으로 읽힘, 자리만큼 나눠 보냄은 작은 글자뿐」 → 빈자리 칸에 오는 손님을 채워 그림으로
//   빈자리 = 사장님이 알린 자리(seats), 오는 손님 = 티켓 받고 아직 계산 전인 인원(코스 고르기 freeSeats와 같은 셈)
// 표의 자리 칸: 오는 손님으로 빈자리가 다 찬 가게는 그것을 먼저, 사장님이 누른 상태는 작게(#43)
const stCell = (d, s) => (fullBy(d, s) ? `오는 손님으로 빈자리 참<small>사장님이 누른 것 ${esc(s.status)}</small>` : esc(s.status));
function seatBoard(d, h, L) {
  const per = d.cp.per || {};
  const rows = d.shops.map((s) => {
    const c = per[s.id]?.coming || { teams: 0, people: 0 }, seats = s.seats || 0, n = Math.min(c.people, seats);
    const shut = s.status === "만석" || !seats, full = !shut && n >= seats;
    const sq = shut ? "" : Array.from({ length: seats }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("");
    const txt = shut ? "만석 · 안 보냄" : full ? `${seats}석 다 참 · 다음 팀은 다른 가게로` : n ? `${seats}석 중 ${n}석 · ${c.teams}팀 오는 중` : `빈자리 ${seats}석`;
    return `<li class="${shut ? "x" : full ? "f" : ""}"><b>${esc(s.name)}</b><span class="sq" role="img" aria-label="빈자리 ${seats}석 중 오는 손님 ${n}명">${sq}</span><span class="t">${txt}</span></li>`;
  }).join("");
  const mains = (d.main || []).length;
  return `<section class="seats" aria-label="골목 가게 빈자리">
    <div class="sh"><h3>골목 가게 빈자리 · 자리만큼 나눠 보냄</h3><p class="leg"><span class="lk"><i class="on"></i>코스로 오는 손님</span><span class="lk"><i></i>빈자리</span></p></div>
    <ul>${rows}</ul>
    ${mains ? `<p class="unit">역 앞 큰길 ${mains}곳은 빈자리를 몰라 코스에 안 넣음 · ${h}시 ${esc(L.name)} 예상</p>` : ""}
  </section>`;
}
// 동마다 시연 시각 실제(생활인구 밤만, 동네가 여러 동일 때): 중구청 주무관 대역 「을지로와 명동을 따로 봐야 중구 일이 됩니다」(12/10)
//   실시간 밤은 서울 실시간 자료가 장소 하나라 동마다 못 나눔을 밝힘
function dongLine(area, hi) {
  const cs = S.D.org[area].codes;
  if (cs.length < 2) return "";
  if (rtOn()) return `<p class="dong">동마다: 서울 실시간 자료는 장소 하나(${esc(S.snap.fc.abs[area]?.at || area)})라 못 나눔, 9월 11일 다시 보기에서 봄</p>`;
  const h = S.D.night.h[hi], N = night();
  const xs = cs.map((c) => { const r = N[c], a = r?.a?.[hi], b = r?.b?.[hi]; return { n: S.D.dongs[c]?.n || c, g: S.D.dongs[c]?.g || "", p: a == null || !b ? null : Math.round((a / b - 1) * 100) }; });
  return `<p class="dong"><b>동마다 ${h}시 실제</b>${xs.map((x) => `<span>${esc(x.n)}(${esc(x.g)}) ${sg(x.p)}</span>`).join("")}</p>`;
}
// 실시간 밤: 이 밤 시연 시각까지 예보와 실제 차이(평소 대비 %p 평균, 실제가 있는 시각만)
function rtAcc(d, hi) {
  const f = d.fc, js = f.h.map((_, i) => i).filter((i) => i <= hi && f.a[i] != null);
  const g = (k) => { const xs = js.filter((i) => f[k][i] != null).map((i) => Math.abs(f.a[i] - f[k][i])); return xs.length ? (xs.reduce((t, x) => t + x, 0) / xs.length).toFixed(1) : "–"; };
  return js.length ? `<p class="acc">이 밤 예보가 빗나간 폭(19시~${f.h[js.at(-1)]}시 ${js.length}시각 평균, 평소 대비 % 차이): 1시간 앞 예보 <b>${g("r")}</b> · 낮 12시 예보 ${g("n")} · 작을수록 잘 맞음, 하룻밤 값이라 흔들려 여러 밤 성적은 「예보 정확도」</p>`
    : `<p class="acc">이 밤 실제 인구는 19시부터 들어옴, 지금은 낮 12시 예보만 있음</p>`;
}
// 제안 확인 창: 어느 가게에·얼마를·누가 내는지·까닭을 보고 보내기 또는 취소
function cfmView() {
  const d = S.snap, H = S.D.night.h, h = H[H.indexOf(d.clock) + 1], ss = candOf(d, h), p = fcOf(AREA, H.indexOf(h));
  return `<div class="scrim" data-act="nocfm"></div>
  <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgt">
    <h3 id="dlgt">구청 제안: 골목 가게 ${ss.length}곳에 ${h}시 할인</h3>
    <p class="dwhy"><b>까닭</b>${esc(AREA)} ${h}시 ${AIp()}예보 ${esc(usual())}보다 ${sg(p)}(${esc(lvOf(p).name)}), 아래 가게는 ${h}시 할인을 아직 안 열었음</p>
    <div class="tw"><table><thead><tr><th>가게</th><th>지금 자리</th><th>1인 할인</th><th>한 팀 최대</th></tr></thead>
      <tbody>${ss.map((s) => `<tr><td>${esc(s.name)}<small>${esc(s.sig || s.menu)}</small></td><td>${stCell(d, s)}</td><td>${won(s.offer)}</td><td>결제의 ${s.rate}%</td></tr>`).join("")}</tbody></table></div>
    <dl class="who">
      <div><dt>할인</dt><dd>가게가 손님 계산에서 깎아 줌</dd></div>
      <div><dt>수수료</dt><dd>쿠폰 1장(손님 한 팀)이 쓰일 때마다 ${won(d.fee)}, 가게가 냄</dd></div>
      <div><dt>구청이 낼 돈</dt><dd>0원</dd></div>
      <div><dt>답</dt><dd>사장님이 「받기」를 누른 가게만 ${h}시 할인을 엶, ${h}시까지 답 없으면 제안 끝, 안 받아도 불이익 없음</dd></div>
      <div><dt>보내는 때</dt><dd>운영 땐 구청·상인회가 낮에 정한 규칙(1시간 뒤 동네 사람이 평소보다 많음)대로 밤에 저절로 감, 구청 담당자는 밤에 일하지 않음, 시연은 이 단추로 보냄</dd></div>
      <div><dt>가게 고르기</dt><dd>그 시각 할인을 안 연 골목 가게 모두, 구청이 가게를 골라 넣거나 빼지 않음</dd></div>
    </dl>
    <div class="dbtn"><button class="no" data-act="nocfm">취소</button><button class="yes" data-act="send" ${S.busy ? "disabled" : ""}>${S.busy ? "보내는 중" : `${ss.length}곳에 보내기`}</button></div>
  </section>`;
}

// 행사 밤 1시간 앞 성적: 핼러윈 이틀(10월 30·31일) × 이태원1동·서교동·합정동 붐빈 33시간(analysis/고도화/실험.py HW, 결과12_고도화.md 7절, 가을 확인 밤 안)
// 기획안 5쪽 「행사 2곳 붐빈 18시간 100%」는 핼러윈 서교동 10월 31일 9시간 + K-Wave 이태원1동 10월 4일 9시간(만들기/v53 eventnights), 지금 AI(섞음_최종)로 다시 세도 18 모두·헛경보 0(12/10 4회차 심사 뒤 바로잡음)
const EVT = { 밤: "핼러윈 이틀(10월 30·31일)", 곳: "이태원·서교동·합정 세 곳", 붐빈: 33, 지금: 28, 처음: 24, 기획곳: "핼러윈 서교동 10월 31일, K-Wave 이태원 10월 4일", 기획붐빈: 18, 기획지금: 18 };
function acc() {
  const A = S.D.night.all, rows = [["AI 1시간 앞 다시 예보", A.한시간앞, "ink"], ...(A.기획안방식 ? [["처음 만든 AI 1시간 앞", A.기획안방식, "old"]] : []), ["AI 낮 12시 예보", A.낮12시, "ink2"], ["지난주 같은 시각 그대로", A.지난주, "base"]];
  const f = (s) => s.replace(/^(\d{4})-(\d\d)-(\d\d)$/, (_, y, m, d) => `${+m}월 ${+d}일`);
  return `<section class="accp">
    <div class="sh"><h3>실제 붐빈 때를 미리 맞힘</h3><p class="unit">학습에 안 쓴 가을 ${A.밤}밤(${f(A.첫밤)}~${f(A.끝밤)}) · 10곳이 실제 붐빈 ${num(A.한시간앞.붐빈)}시간 중 · 놓칠수록 낮음</p></div>
    <div class="bars">${rows.map(([t, v, c]) => `<div class="br"><p class="bn">${t}</p><div class="bk"><i class="${c}" style="width:${v.맞힘}%"></i></div><p class="bv">${v.맞힘}%</p></div>`).join("")}</div>
    <div class="sh"><h3>「붐빔」 예보가 맞음</h3><p class="unit">「붐빔」이라고 한 시간 중 · 헛경보가 많을수록 낮음</p></div>
    <div class="bars">${rows.map(([t, v, c]) => `<div class="br"><p class="bn">${t}</p><div class="bk"><i class="${c}" style="width:${v.맞은비율}%"></i></div><p class="bv">${v.맞은비율}%</p></div>`).join("")}</div>
    ${A.기획안방식 ? `<p class="plan"><b>처음 만든 AI에서 고친 점</b> AI가 사람 수 대신 늘고 주는 비율을 배우고, 1시간 앞은 지금 인구와 섞음 · 같은 가을 ${A.밤}밤에서 ${A.기획안방식.맞힘}% → ${A.한시간앞.맞힘}%</p>
    <p class="plan2">기획안에 적은 77%는 처음 만든 AI로 112밤(8월 10일~11월 29일)을 잰 값 · 가을 ${A.밤}밤은 방법을 고를 때 쓰지 않고 남겨 둔 밤 · 다시 보는 밤(9월 11일 등) 예보도 그 주 앞 밤 자료로만 배운 값, 미래 자료 안 씀</p>` : ""}
    <div class="sh ev"><h3>행사 밤 · ${EVT.밤}</h3><p class="unit">가을 ${A.밤}밤 안 · ${EVT.곳}이 실제 붐빈 ${EVT.붐빈}시간 중 1시간 앞 맞힌 시간</p></div>
    <div class="bars">${[["AI 1시간 앞 다시 예보", EVT.지금, "ink"], ["처음 만든 AI 1시간 앞", EVT.처음, "old"]].map(([t, v, c]) => `<div class="br"><p class="bn">${t} · ${v}시간</p><div class="bk"><i class="${c}" style="width:${Math.round((v / EVT.붐빈) * 100)}%"></i></div><p class="bv">${Math.round((v / EVT.붐빈) * 100)}%</p></div>`).join("")}</div>
    <p class="plan2 evn">기획안 5쪽 행사 2곳(${EVT.기획곳}) 붐빈 ${EVT.기획붐빈}시간은 처음 만든 AI(기획안 100%)도 지금 AI도 ${EVT.기획지금}시간 모두 맞힘 · 10월 4일은 방법을 고를 때 쓴 밤</p>
    <p class="src">${esc(S.D.night.src)}</p>
  </section>`;
}

// 판단 세 문장(첫 줄·잘된 곳·걱정되는 곳): 지금 사실과 같은 열쇠로 받은 AI 문장이 있으면 그것, 없으면 정해진 문장(public/app/brief.js)
// AI가 켜져 있을 때만 서버에 물음(꺼져 있으면 서버도 같은 정해진 문장이라 묻지 않음), 보고서 탭이 보일 때만, 사실이 바뀌면 1초 뒤 한 번
let bt = 0;
function wantBrief() {
  if (S.aiOn !== true || S.tab !== "report" || !S.snap || S.bad) return;
  const k = briefKey(S.snap);
  if (k === S.bkey || k === S.bfail) return; // 실패한 판은 판이 바뀔 때까지 다시 안 물음
  S.bkey = k; clearTimeout(bt);
  bt = setTimeout(async () => {
    S.bwait = true; render();
    let r = null;
    try { const res = await fetch("/api/brief" + (ROOM ? "?r=" + ROOM : ""), { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); if (res.ok) r = await res.json(); } catch { /* 정해진 문장 그대로 */ }
    if (S.bkey !== k) return;
    S.bwait = false;
    S.brief = r && !r.error ? { ...r, k } : null;
    if (!r || r.error) { S.bfail = k; S.bkey = ""; } // 못 받았으면 다음 판에 다시 물음(같은 판은 1초마다 되풀이하지 않음)
    render();
  }, 1000);
}
function judge(d) {
  const t = briefTpl(d), b = S.brief && S.brief.k === briefKey(d) ? S.brief : null;
  const txt = (k) => (b && b[k]) || t[k];
  const say = (k, pre = "") => `<li data-t="${esc(pre + txt(k))}">${pre ? `<b>${esc(pre.replace(/: $/, ""))}</b>` : ""}${esc(txt(k))}${b?.ai?.includes(k) ? ` <span class="aim" title="AI가 쓴 문장">AI</span>` : ""}</li>`;
  return `<div class="b3h"><h3>보고용 3줄</h3><button class="pr" data-act="copy" aria-live="polite">${S.copied ? esc(S.copied) : "3줄 복사"}</button></div>
    <ol class="b3" id="b3">${say("lead")}${say("good", "잘된 곳: ")}${say("worry", "걱정되는 곳: ")}</ol>
    ${S.bwait ? `<p class="aist" role="status"><i class="spin"></i>AI가 판단 문장을 쓰는 중</p>` : ""}`;
}
// 성과 지표: 기획안 8장 실증 목표(2027년 봄 금·토 8주)와 이 방 기록을 나란히, 구청이 돈을 내고 받는 「밤 지표 보고서」(기획안 7-1)가 무엇인지 보이게(외부 전문가 심사 12/10)
//   대조 상권(신촌·이태원)과 견주기는 실증 때 결제·생활인구 자료로 함, 시연 방 숫자에 지어낸 비교를 붙이지 않음
function kpi(d) {
  const cp = d.cp, rd = d.rides, A = S.D.night.all, pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const rows = [
    // 지표 이름·목표는 기획안 8장 표 그대로(3회차 심사 12/10: 화면 목표가 기획안과 달랐음, 85%·할인권 5,000장·옮긴 비율 30%는 기획안에 없던 숫자)
    ["참여 가게 · 쿠폰 사용", "골목 가게 계산에 쓴 쿠폰", `${cp.used}건`, "가게 100곳 · 쿠폰 사용 1,000건", cp.tickets ? `티켓 ${cp.tickets}팀 중 ${cp.went}팀 계산 · ${pct(cp.went, cp.tickets)}${cp.fake ? ` · 가상 ${cp.fake}팀 포함` : ""}` : "티켓 없음"],
    ["참여 가게 야간 매출", "쿠폰 손님 결제 금액(할인 전)", won(cp.amount), "대조 상권 같은 업종보다 15% 더", `할인 ${won(cp.off)} · 수수료 ${won(cp.fee)}`],
    ["체류 시간 연장", "막차 같이 타기 신청 · 묶인 사람", `${rd.people}명 · ${rd.people - rd.waiting}명`, "귀가 안내 3,000건"],
    ["외국인 이용", "외국어로 받은 티켓", `${cp.foreign}팀`, "QR 쿠폰 300건 · AI 대화 1만 건"],
    ["예보 정확도", `붐빈 때 1시간 앞 예보 맞힘(학습에 안 쓴 가을 ${A.밤}밤)`, `${A.한시간앞.맞힘}%`, "붐빈 시간 적중률 80% 이상"],
  ];
  return `<h3>성과 지표 · 기획안 실증 목표와 나란히</h3>
    <div class="tw"><table class="kpi"><thead><tr><th>지표</th><th>무엇을 셈</th><th>이 시연</th><th>기획안 실증 목표(8주)</th></tr></thead>
      <tbody>${rows.map(([a, b, c, e, n]) => `<tr><td>${a}</td><td>${esc(b)}</td><td><b>${esc(c)}</b>${n ? `<small>${esc(n)}</small>` : ""}</td><td>${esc(e)}</td></tr>`).join("")}</tbody></table></div>
    <p class="src">이 시연 = 이 방 기록(예보 정확도만 가을 ${A.밤}밤 시험), 대조 상권(신촌·이태원)과 견주기는 실증 때 결제·생활인구 자료로</p>`;
}
// 아침 보고서 = 지난밤 정리(19시~시연 시각까지 이 방 기록), 다음 밤에 할 일
function report() {
  const d = S.snap, cp = d.cp, rd = d.rides, pr = d.prop;
  const list = d.shops.map((s) => ({ s, p: cp.per[s.id] }));
  const tips = [];
  for (const { s, p } of list) if (p.left === 0) tips.push(`${s.name}: 쿠폰 ${d.quota}장 다 씀 → 다음 밤 장 수 늘릴지 사장님께 여쭘`);
  const miss = list.filter(({ p }) => staleOf(p) > 0);
  if (miss.length) tips.push(`쿠폰 받고 2시간 넘게 안 쓴 팀이 있는 가게 ${miss.length}곳(${miss.map(({ s }) => s.name).join(", ")}) → 가는 길·자리 안내 확인`);
  if (pr && pr.no) tips.push(`구청 제안 안 받은 가게 ${pr.no}곳 → 까닭 여쭘`);
  if (rd.waiting) tips.push(`같이 타기에서 짝을 못 찾은 신청 ${rd.waiting}건 → 같은 방향 출발 시각 묶음 다시 봄`);
  const full = list.filter(({ s }) => s.status === "만석").map(({ s }) => s.name);
  if (full.length) tips.push(`끝날 때 만석이던 가게 ${full.join(", ")} → 다음 밤 코스 추천 순서 확인`);
  return `<section class="rep" aria-label="아침 보고서">
    <div class="shh"><div><p class="k">아침 보고서 · 지난밤 정리</p><h2>${esc(AREA)} 골목 · ${esc(dayOf(d.fc.night, d.fc.w))} 밤 19시~${d.clock}시</h2></div><button class="pr" data-act="print">인쇄</button></div>
    ${judge(d)}
    <p class="sum">티켓 <b>${cp.tickets}팀 ${cp.people}명</b>${cp.fake ? `(진행판 가상 손님 ${cp.fake}팀 포함)` : ""} · 골목 가게 쿠폰 계산 <b>${cp.used}건</b> · 결제 <b>${won(cp.amount)}</b> · 할인해 준 돈 <b>${won(cp.off)}</b> · 가게가 낸 수수료 <b>${won(cp.fee)}</b></p>
    <h3>다음 밤에 할 일</h3>
    ${tips.length ? `<ol class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : `<p class="none">할 일 없음</p>`}
    ${kpi(d)}
    <h3>가게마다</h3>
    <div class="tw"><table><thead><tr><th>가게</th><th>끝날 때 자리</th><th>쿠폰 씀/받음</th><th>결제</th><th>할인해 준 돈</th><th>수수료</th></tr></thead>
      <tbody>${list.map(({ s, p }) => `<tr><td>${esc(s.name)}</td><td>${stCell(d, s)}</td><td>${p.used}/${p.issued}</td><td>${won(p.amount)}</td><td>${won(p.off)}</td><td>${won(p.fee)}</td></tr>`).join("")}</tbody></table></div>
    <h3>같이 타기 · 구청 제안</h3>
    <p class="sum">같이 타기 신청 <b>${rd.people}명</b> · 묶음 <b>${rd.matched}</b> · 짝 못 찾음 <b>${rd.waiting}</b>${pr ? ` · 구청 제안(${pr.h}시 할인) <b>${pr.n}곳 중 ${pr.yes}곳 받음</b>` : " · 구청 제안 없음"}</p>
    <p class="src">이 시연 방에서 생긴 기록(티켓·쿠폰 계산·같이 타기·구청 제안)으로만 셈, 예보·실제는 ${esc(dayOf(d.fc.night, d.fc.w))} 밤 ${rtOn() ? "서울 실시간 도시데이터 인구" : "서울 생활인구"}</p>
    <p class="src">이 시연판이 쓰는 서울 열린데이터 4종: 생활인구(OA-23016) 붐빔 예보, 생활이동(OA-22300) 같이 타기 방향 예보, 지하철 첫차·막차(OA-15492) 막차, 실시간 도시데이터(OA-21285) 지금 실제</p>
  </section>`;
}

function render() {
  if (S.bad) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">${esc(S.bad)}</p></main>`; return; }
  if (!S.snap || !S.D) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">불러오는 중</p></main>`; return; }
  $app.innerHTML = `${nav()}<main class="main">${S.tab === "acc" ? acc() : S.tab === "report" ? report() : today()}</main>`;
  layer();
  fitChart();
  wantBrief();
}
let lastLayer = "";
function layer() {
  const html = S.cfm && S.tab === "today" ? cfmView() : "";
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
  if (w > 200 && Math.abs(w - CW) > 4) { CW = w; X1 = CW - 80; render(); }
}
addEventListener("resize", fitChart);

fetch("/api/status").then((r) => r.json()).then((x) => { S.aiOn = !!x.ai; render(); }).catch(() => { S.aiOn = false; });
fetch("/data.json").then((r) => r.json()).then((D) => { S.D = D; render(); }).catch(() => { S.bad = "예보 자료를 못 읽었어요, 새로 고쳐 주세요"; render(); });
// 진행판이 장면을 누르면 이 판도 그 탭으로(장면 1 예보 정확도 · 2 오늘 밤 · 3 아침 보고서), 처음 열 때는 그대로(주소의 #탭 또는 오늘 밤)
const SCENE_TAB = { 1: "acc", 2: "today", 3: "report" };
let sc = null;
function follow(d) {
  if (!d.stage) return;
  const was = sc; sc = d.stage.sc;
  if (was === null || was === sc) return;
  S.tab = SCENE_TAB[d.stage.scene] || "today"; history.replaceState(null, "", "#" + S.tab);
}
connect({ onSnap: (d) => { if (d.noroom) S.bad = `${ROOM}번 방은 지워졌거나 열린 적이 없어요`; else { S.snap = d; S.off = d.now - Date.now(); follow(d); } render(); } });
// 「N분 전」이 낡지 않게 30초마다(오늘 밤 탭만, 확인 창이 열려 있으면 쉼)
setInterval(() => { if (S.tab === "today" && S.snap && !S.cfm) render(); }, 30e3);
render();

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "tab") { S.tab = b.dataset.t; history.replaceState(null, "", "#" + S.tab); render(); }
  if (a === "print") window.print();
  if (a === "area") { S.area = b.dataset.a; render(); }
  if (a === "propose") { S.cfm = true; S.err = ""; render(); }
  if (a === "nocfm" && !S.busy) { S.cfm = false; S.back = true; render(); }
  if (a === "send") {
    S.busy = true; render();
    const r = await api("propose", { admin: mine.admin });
    S.busy = false; S.cfm = false; S.back = r.ok ? "sent" : true;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    render();
  }
  if (a === "copy") {
    const t = [...document.querySelectorAll("#b3 li")].map((x, i) => `${i + 1}. ${x.dataset.t}`).join("\n");
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch { /* 복사 막힘: 글을 골라 둠 */ }
    if (!ok) { const r = document.createRange(); r.selectNodeContents(document.getElementById("b3")); getSelection().removeAllRanges(); getSelection().addRange(r); }
    S.copied = ok ? "복사함" : "글을 골라 둠"; render();
    setTimeout(() => { S.copied = false; render(); }, 2000);
  }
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
