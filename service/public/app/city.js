// 서울시 화면(PC, 밝은 판): 오늘 밤 · 예보 정확도 · 일일 보고서
// 오늘 밤: 「지금 할 일」 띠(판단 · 왜 · 무엇을, 실증 구역 종로·을지로의 1시간 뒤 예보 + 구청 제안 단추), 오늘 밤 지금까지 숫자 넷과 방금 일어난 일,
//   서울 발달상권 10곳 1시간 뒤 예보 지도·순위, 골목 가게 빈자리, 고른 동네 예보와 실제 그림
// 숫자는 모두 같은 밤 자료(data.json, 서버 예보 줄과 같은 밤)와 이 방 기록에서만 셈, 지어낸 비교 없음(지난주 대비처럼 방에 없는 비교는 안 넣고 방 안의 분모로 견줌)
// 구청 제안 단추는 이 방을 연 기기(시연 관리자 화면 열쇠가 있는 PC)에서만 보임, 주소: /city?r=방(#today · #acc · #report로 탭, 없으면 실제 시각 6~18시는 일일 보고서)
import { ROOM, esc, won, num, store, connect, api, level, lvTag } from "./ui.js";
import * as SC from "./score.js";
import { briefTpl, briefKey, usualOf, staleOf, gapOf, wentOf } from "./brief.js";
import { fullBy } from "./course.js";
import { aiStrip, hr } from "./aistrip.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const mine = ROOM ? store.get("demo." + ROOM) : null;
const AREA = "종로·을지로"; // 실증 구역(12/10 홍대·합정에서 바꿈, 서버 src/live.js AREA와 같게)
const FILL = ["#B8BCC6", "#209993", "#A1790C", "#BC3181", "#7B0F31"]; // 0 = 자료 없음
const LABEL = { "홍대·합정": [-22, -2, "end"], 신촌: [0, -18, "middle"], "종로·을지로": [0, -18, "middle"], 이태원: [-14, 16, "end"], 성수: [0, -18, "middle"],
  건대입구: [14, -10, "start"], 강남역: [16, 5, "start"], 잠실: [16, 5, "start"], 사당: [0, 28, "middle"], 신림: [-16, 5, "end"] };
const TABS = [["today", "오늘 밤"], ["acc", "예보 정확도"], ["report", "일일 보고서"]];
const TABSET = { today: 1, acc: 1, report: 1 };
// 한국 시각(머리줄 받은 시각·보고서 작성 시각·처음 탭), 서버와 이 PC 시각 차이(S.off)를 더해 셈
const kst = (ms) => new Date(ms + 9 * 3600e3);
const two = (n) => String(n).padStart(2, "0");
const hm = (ms) => { const t = kst(ms); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}`; };
const hms = (ms) => `${hm(ms)}:${two(kst(ms).getUTCSeconds())}`;
const dateOf = (ms) => { const t = kst(ms); return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${"일월화수목금토"[t.getUTCDay()]})`; };
// 주소에 #탭이 없으면 실제 시각 6~18시(아침·낮 업무)는 일일 보고서부터, 그 밖(밤)은 오늘 밤(#63 점검 22: 공무원은 아침 9시에 보고서를 봄)
const tab0 = () => { const h = location.hash.slice(1); if (h in TABSET) return h; const k = kst(Date.now()).getUTCHours(); return k >= 6 && k < 18 ? "report" : "today"; };
const S = { snap: null, D: null, tab: tab0(), busy: false, err: "", bad: "",
  aiOn: null, brief: null, bkey: "", bwait: false, cfm: false, area: AREA, copied: false, off: 0,
  link: "", got: 0, down: false, prev: null, bump: {}, adv: null, advKey: "", more: false };

const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const man = (x) => (x >= 1e4 ? (x / 1e4).toFixed(1) + "만" : (Math.round(x / 100) * 100).toLocaleString("ko-KR") + "명"); // 말풍선: 1만 아래(실시간 장소 1곳인 작은 발달상권)는 「0.4만」 대신 「4,500명」
const ppl = (x) => (x >= 1e4 ? man(x) + " 명" : man(x)); // 제목·띠: 「7.5만 명」, 1만 아래는 「4,500명」
const manS = (x) => (x / 1e4).toFixed(x >= 1e4 ? 1 : 2) + "만"; // 그림 끝 이름표: 좁은 그림(폰)에도 들어가게 짧게, 1만 아래는 소수 둘째 자리(실제·예보가 「0.4만」으로 같아 보이지 않게)
// 서버 시각과 이 PC 시각 차이(S.off)를 빼고 셈
const ago = (at) => { const n = Math.max(0, Math.floor((Date.now() + S.off - at) / 60e3)); return n < 1 ? "방금" : n < 60 ? `${n}분 전` : `${Math.floor(n / 60)}시간 전`; };
const dayOf = (id, w) => { const [, m, d] = id.split("-").map(Number); return `${m}월 ${d}일(${w})`; };

// ---------- 자료 셈 ----------
// 9월 11일 다시 보기는 data.json 생활인구(동 합), 실시간 밤(어젯밤·지금 실제)은 서버가 센 발달상권 사람 수(fc.abs), 없는 시각은 null
const rtOn = () => S.snap.fc.src === "rt";
const night = () => S.D.night.nights[S.snap.fc.night];
const sumOf = (area, key, i) => rtOn() ? (S.snap.fc.abs[area]?.[key]?.[i] ?? null) : S.D.org[area].codes.reduce((t, c) => t + night()[c][key][i], 0);
const pctOf = (area, key, i) => { const v = sumOf(area, key, i), b = sumOf(area, "b", i); return v == null || !b ? null : Math.round((v / b - 1) * 100); };
// 지도·순위·띠의 예보: 1시간 전, 없으면 낮 12시 예보(지금 실제 밤에 아직 안 온 시각)
const fcOf = (area, i) => pctOf(area, "r", i) ?? pctOf(area, "n", i);
const lvOf = (p) => (p == null ? { lv: 0, name: "자료 없음" } : level(p));
// 지금 실제 낮: 이 밤 실제·1시간 전이 아직 없고 낮 12시 예보만 있음 → 그림은 낮 12시 예보 선을 밤 전체에 그림
const noonOnly = (area) => rtOn() && S.D.night.h.every((_, i) => sumOf(area, "a", i) == null && sumOf(area, "r", i) == null);
const sg = (p) => (p == null ? "–" : sign(p));
const usual = () => usualOf(S.snap.fc);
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
      for (const c of S.D.org[area].codes) { a += nt[c]?.a?.[i] ?? NaN; r += nt[c]?.r?.[i] ?? NaN; }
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
  const Rs = ri >= 0 && (noon || ni !== hi) ? spots(ri, r[ri], `${noon ? "낮 12시 예보" : `${H[ri]}시 예보`} ${manS(r[ri])}`, [0, 1, 2, 3]) : [null];
  const lb2 = ai >= 0 ? pair(spots(ai, a[ai], `${H[ai]}시 실제 ${manS(a[ai])}`, [2, 3, 0, 1]), Rs) : { p: null, q: Rs[0] && Rs.reduce((m, o) => (o.n < m.n ? o : m)) };
  const labA = lb2.p ? draw(lb2.p) : "", labR = lb2.q ? draw(lb2.q) : "";
  const band = eb ? (() => {
    const js = r.map((v, i) => i).filter((i) => i <= ni && r[i] != null);
    if (js.length < 2) return "";
    const up = js.map((i) => `${x(i).toFixed(1)},${y(r[i] * (1 + eb.e)).toFixed(1)}`), dn = js.slice().reverse().map((i) => `${x(i).toFixed(1)},${y(r[i] * (1 - eb.e)).toFixed(1)}`);
    return `<polygon class="eband" points="${[...up, ...dn].join(" ")}" fill="var(--ink)" fill-opacity="0.16"/>`;
  })() : "";
  const hit = H.map((_, i) => `<rect data-hx="${i}" x="${(x(i) - (X1 - X0) / (n - 1) / 2).toFixed(1)}" y="${Y0}" width="${((X1 - X0) / (n - 1)).toFixed(1)}" height="${Y1 - Y0}" fill="transparent"/>`).join("");
  return `<svg viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${esc(A)} 19시~3시 사람 수: ${noon ? `${AIp()}낮 12시 예보` : `실제, ${AIp()}1시간 전 예보, ${AIp()}낮 12시 예보`}, 평소">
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
  const H = S.D.night.h, hi = H.indexOf(S.snap.clock), ni = Math.min(hi + 1, H.length - 1);
  if (i === null) { box.hidden = true; return; }
  const rows = [];
  const at = (k) => sumOf(S.area, k, i);
  if (i <= hi && at("a") != null) rows.push(["실제", man(at("a"))]);
  if (i <= ni && at("r") != null) rows.push([`${AIp()}1시간 전 예보`, man(at("r"))]);
  if (at("n") != null && (noonOnly(S.area) || !(i <= ni && at("r") != null) || at("n") !== at("r"))) rows.push(["낮 12시 예보", man(at("n"))]);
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
  return `<span>${nightLabel(d.fc)} · ${d.modes && d.modes.lock ? "지금" : "시연 시각"} <b>${d.clock}시</b></span><span class="lk">${d.modes && d.modes.lock ? "받은 시각" : "받은 실제 시각"} ${hms(S.got)} · ${st}</span>`;
}
// 12/16 22:23 기획자 지시: 머리줄은 모든 화면과 같은 것(tokens.css .snav), 서울시 칸은 둘째 줄
//   실시간 보기(/now)는 서울시 화면의 넷째 칸 「실시간 현황」으로(기획자 지시)
try { if (window.top !== window) document.body.classList.add("inframe"); } catch { document.body.classList.add("inframe"); }
const SNAV = [["/guest", "손님"], ["/owner", "사장님"], ["/city", "서울시"], ["/ai", "AI 검증 결과"]];
function nav() {
  const d = S.snap;
  return `<header class="snav"><div class="in"><a class="sb" href="/" target="_top" aria-label="밤예보 AI 처음 화면"><i aria-hidden="true"></i>밤예보 AI</a>
    <nav aria-label="화면"><ul>${SNAV.map(([h, t]) => `<li><a class="sl" href="${h}" target="_top"${h === "/city" ? ' aria-current="page"' : ""}>${t}</a></li>`).join("")}<li><a class="sl go2" href="/tour" target="_top">서비스 둘러보기</a></li></ul></nav></div></header>
    <div class="ssub"><div class="in"><nav class="tabs2" role="tablist" aria-label="서울시 화면">${TABS.map(([k, t]) => `<button role="tab" aria-selected="${S.tab === k}" data-act="tab" data-t="${k}">${k === "today" && d && !isLive(d) ? "다시 보는 밤" : t}</button>`).join("")}<a href="/now" target="_top">실시간 혼잡도</a></nav>
    <p class="navr">${navR()}</p></div></div>`;
}

// 지금 실제 밤인지(아니면 9월 11일·어젯밤 다시 보기): 구청 주무관 대역이 큰 탭 「오늘 밤」·「지금 할 일」을 보고 오늘인 줄 앎(12/10)
// 서울 실시간 도시데이터 혼잡도(그 장소 지금 사람 수 기준 4단계)를 참고로(12/11 기획자 지시): 지금 실제 밤에만, 받은 자료가 있을 때만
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
const candOf = (d, h) => d.shops.filter((s) => s.status !== "만석" && s.offer > 0 && !s.hours.includes(h));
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
const up = (k, f) => { const b = S.bump[k]; return b && Date.now() - b.at < BUMP_MS ? `<span class="up" aria-label="방금 ${esc(f(b.d))} 늘어남">▲${esc(f(b.d))}</span>` : ""; };
const hot = (k) => (S.bump[k]?.hot ? " hot" : "");
const barP = (p) => `<i class="pbar" aria-hidden="true"><b style="width:${Math.max(0, Math.min(100, p || 0))}%"></b></i>`;
function today() {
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
  //   시연 말(「이 방」「진행 PC」)은 「시연: 발표 PC에서 보냄」 한 마디로
  const safe = p != null && p > 30 ? `${h}시 평소보다 ${sign(p)}, 구청 안전 담당에 인파 예보 알림` : "";
  const none = (t, dm = "") => `<div class="sent"><b>${safe ? "안전 관리 연락" : "지금 직접 할 일은 없어요"}</b><span>${safe || t}</span>${dm && !safe ? `<span>${dm}</span>` : ""}</div>`;
  let act = "";
  if (pr) act = `<div class="sent" tabindex="-1"><b>${pr.n}곳 중 ${pr.yes}곳 받음</b><span>${h}시 할인 제안 보냄(낮에 정한 규칙대로)${pr.no ? ` · 안 받음 ${pr.no}곳` : ""} · 답 기다림 ${pr.n - pr.yes - pr.no}곳</span></div>`;
  else if (want && few) act = none(p == null ? `${h}시 예보 자료 없음, 할인 제안 안 함` : `${h}시 이 동네 생활인구가 평소보다 적어 할인 제안 안 함`);
  else if (want && mine) act = `<div class="pgo"><button class="go" data-act="propose" ${S.busy ? "disabled" : ""}>구청 제안: 골목 가게 ${want}곳에 ${h}시 할인</button><span>${safe ? `안전 관리 연락: ${safe}` : "운영 땐 낮에 정한 규칙대로 자동 · 구청 밤 근무 없음"}</span></div>`;
  // 시연 관리자 화면 열쇠가 없는 화면(다른 PC·심사위원): 구청이 할 일은 보이되 단추는 방을 연 PC에만(참여 코드가 무대 화면에 보여 아무나 보내지 않게)
  else if (want) act = none(`골목 가게 ${want}곳 ${h}시 할인 제안은 규칙대로 자동`, "시연: 발표 PC에서 보냄");
  // 제안할 가게 0곳: 준비 때는 사장님이 고르는 중, 할인 연 가게가 있으면 모두 열림, 없으면 열 가게 없음(만석·할인 0원)
  else if (ni !== hi) act = none(d.prep ? "사장님들이 오늘 할인을 고르는 중" : open ? `${h}시 할인 ${open}곳 열림, 더 제안할 가게 없음` : `${h}시 할인 열 가게 없음(만석이거나 할인 0원)`);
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
  const roomy = shops.filter((s) => s.status === "여유" && !fullBy(d, s)).length, filled = shops.filter((s) => fullBy(d, s)).length;
  // 띠 둘째 줄 「왜」(#63 점검 6·20): 흰 알약을 빼고 얇은 선으로 나눈 근거 한 줄(띠 안 단추처럼 보이는 것은 제안 단추 하나만)
  const why = [
    chg ? `<span class="chg">${rtOn() ? "" : `<i class="ai">AI</i>`}밤에 다시 예보 · 낮 12시 ${sign(chg.n)} → ${sign(chg.r)}</span>` : "",
    pa != null && ni !== hi ? `<span>${d.clock}시 실제 ${sign(pa)}</span>` : "",
    `<span>빈자리 많은 골목 가게 ${roomy}곳${filled ? ` · 다 참 ${filled}곳` : ""}</span>`,
    `<span>${h}시 할인 ${open}곳</span>`,
    `<span>막차 ${esc(l0[0])} ${esc(l0[1])}</span>`,
  ].join("");
  const wr = wentOf(cp), shopsN = shops.length, quota = d.quota || 0, ch = chartHead(A, hi), eb = !noonOnly(A) && !rtOn() ? errOf(A) : null;
  const ebN = eb ? `${eb.ws.length && eb.ws.every((w) => w === "금" || w === "토") ? "가을 금·토" : "가을"} ${eb.nights}밤` : "";
  return `
  <section class="band" aria-label="지금 할 일">
    <div class="bt"><p class="k">${isLive(d) ? "지금 할 일" : `${esc(dayOf(d.fc.night, d.fc.w))} 밤 ${d.clock}시로 다시 봄`} · 시범 운영 동네</p>
      <h2>${esc(AREA)}, ${h}시 ${esc(L.name)}${p == null ? "" : " 예상"}<em>${pv == null ? "" : `${ppl(pv)} · `}${p == null ? "" : `${esc(usual())}보다 ${sign(p)}`}</em></h2>
      <div class="why"><div class="wi">${why}</div></div>
      ${old && old.h !== h ? `<p class="old">지난 ${old.h}시 할인 제안: ${old.n}곳 중 ${old.yes}곳 받음${old.no ? `, 안 받음 ${old.no}곳` : ""}${oldWait ? `, 답 없이 제안 끝 ${oldWait}곳` : ""}</p>` : ""}</div>
    ${act}
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <section class="now" aria-label="오늘 밤 지금까지">
    <div class="nw">
      <div class="sh"><h3>오늘 밤 지금까지</h3><p class="unit">${d.prep ? "18시 사장님 준비, 손님 전" : `19~${d.clock}시`}</p><span class="tag">시연용 예시 기록 포함</span></div>
      <div class="nums">
        <div class="${hot("went")}"><p class="l">골목상권 가게로 간 비율</p><p class="v">${wr == null ? "–" : `${wr}<small>%</small>`}${up("went", (n) => `${n}팀`)}</p><p class="c">${cp.tickets ? `코스 받은 ${cp.tickets}팀(${cp.people}명) 중 ${cp.went}팀 계산` : "코스 받은 팀 없음"}${cp.fake ? ` · 가상 ${cp.fake}팀 포함` : ""}</p>${barP(wr)}</div>
        <div class="${hot("used")}"><p class="l">골목상권 가게 쿠폰 계산</p><p class="v">${cp.used}<small>장</small>${up("used", (n) => `${n}장`)}</p><p class="c">${shopsN}곳 ${num(shopsN * quota)}장 중 · 결제 ${won(cp.amount)}</p>${barP(shopsN * quota ? (cp.used / (shopsN * quota)) * 100 : 0)}</div>
        <div class="${hot("off")}"><p class="l">할인 금액</p><p class="v${cp.off >= 10000 ? " long" : ""}"><span class="nb">${num(cp.off)}<small>원</small></span>${up("off", (n) => won(n))}</p><p class="c">${cp.amount ? `결제 금액의 ${Math.round((cp.off / cp.amount) * 100)}%` : "결제 없음"} · 가게가 낸 중개 수수료 ${won(cp.fee)}</p></div>
        <div class="${hot("ride")}"><p class="l">택시 합승</p><p class="v">${rd.matched}<small>건 매칭</small>${up("ride", (n) => `${n}명`)}</p><p class="c">신청 ${rd.people}명 중 ${rd.people - rd.waiting}명 매칭</p></div>
      </div>
      ${d.dm && (d.dm.q || d.dm.hold) ? `<p class="dmline"><b>손님·사장님 문의</b> 질문 ${d.dm.q}건 · 방문 예약 ${d.dm.hold}건(잡힘 ${d.dm.held}) · 외국어 ${d.dm.foreign}건${d.dm.sec != null ? ` · 사장님 답까지 보통 ${d.dm.sec < 60 ? `${d.dm.sec}초` : `${Math.round(d.dm.sec / 60)}분`}` : ""}</p>` : ""}
    </div>
    <div class="evw"><div class="sh"><h3>방금 일어난 일</h3></div>
      ${evs.length ? `<ul class="evs">${evs.map((e) => `<li title="${esc(e.text)}"><b>${esc(e.t)}</b><span class="tx"><span class="tt">${esc(e.text)}</span>${e.n > 1 ? `<span class="n">${e.k === "ticket" ? `· ${e.n}팀` : `× ${e.n}`}</span>` : ""}</span><span class="ag">${esc(ago(e.at))}</span></li>`).join("")}</ul>` : `<p class="none">아직 없음</p>`}
    </div>
  </section>
  <div class="grid${d.prep ? " noseat" : ""}">
    ${d.prep ? "" : seatBoard(d, h, L)}
    <section class="col mapc">
      <div class="sh"><h3>1시간 뒤 ${h}시 붐빔 예보</h3><p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "여유 −10% 아래", "보통 ±10%", "약간 붐빔 +10% 넘음", "붐빔 +30% 넘음"][k])).join("")}</p></div>
      <p class="lnote">단계는 평소 대비 기준, 서울시 실시간 혼잡도(여유·보통·약간 붐빔·붐빔, 사람 수 기준)와 다름${seoulLv(d, A)}</p>
      <div class="map">${mapSvg(lv)}</div>
      <ol class="rank">${rows.map((x, i) => `<li class="${x.a === A ? "me" : ""}"><button data-act="area" data-a="${esc(x.a)}" aria-pressed="${x.a === A}"><span class="r">${i + 1}</span><b>${esc(x.a)}</b>${lvTag(lv[x.a], lvOf(x.p).name)}<span class="p">${sg(x.p)}</span></button></li>`).join("")}</ol>
      ${rtOn() ? `<p class="unit">평소 = 서울 실시간 인구 지난 ${d.fc.days}밤 같은 시각 평균(${esc(usual())})</p>
      <p class="src">자료: 서울 열린데이터광장 서울 실시간 도시데이터 인구, 1시간 전 예보: 서울시가 한 시간 앞에 낸 실시간 인구 예측(없을 땐 그 시각 인구 × 생활인구 OA-23016 지난 4주 같은 요일 시각별 변화)</p>`
      : `<p class="unit">평소 = 같은 요일 지난 4주 같은 시각 평균</p>
      <p class="src">자료: 서울 열린데이터광장 서울 생활인구(OA-23016)</p>`}
    </section>
    <section class="col side">
      <div class="sh ch"><h3>${ch.t}</h3>${ch.s ? `<p class="sub">${ch.s}</p>` : ""}</div>
      <div class="chart" id="chart">${chartSvg(hi, ni)}<div class="ctip" id="ctip" hidden></div></div>
      <p class="chleg">${noonOnly(S.area) ? `<span><i class="ln f"></i>${AIp()}낮 12시 예보${evTag(d, S.area)}</span>` : `<span><i class="ln a"></i>실제</span><span><i class="ln f"></i>${AIp()}1시간 전 예보</span><span><i class="ln n"></i>${AIp()}낮 12시 예보${evTag(d, S.area)}</span>`}<span><i class="ln u"></i>${esc(usual())}</span>${eb ? `<span><i class="bd"></i>옅은 띠: 1시간 전 예보 평균 오차 ±${(eb.e * 100).toFixed(1)}%(${ebN})</span>` : ""}</p>
      ${dongLine(A, hi)}
      ${rtOn() ? rtAcc(d, hi) : `<p class="acc">${SC.pick(S.V, /1시간/) ? `1시간 전 붐빔 예보 적중률, ${SC.TESTED}: <b>${SC.pick(S.V, /1시간/).ai.경보맞음}%</b> · ${SC.BASE} ${SC.pick(S.V, /1시간/).지속성.경보맞음}%` : "검증 숫자 불러오는 중"}<br>이 밤 예보도 주마다 그 앞 밤 자료로만 다시 배운 AI가 냄, 이 밤 자료는 배우지 않음</p>`}
      ${evrLine(d)}
    </section>
  </div>`;
}
// 자리만큼 나눠 보냄(이 팀만의 것): 공고 예시처럼 모두에게 같은 알림을 보내면 한 가게로 다시 몰림, 우리는 가게마다 빈자리만큼만 코스에 넣고 차면 다음 가게로
//   외부 전문가 심사(12/10) 「숫자 띠 + 할인 쿠폰이라 공고 예시와 같은 앱으로 읽힘, 자리만큼 나눠 보냄은 작은 글자뿐」 → 빈자리 칸에 오는 손님을 채워 그림으로
//   빈자리 = 사장님이 알린 자리(seats), 오는 손님 = 티켓 받고 아직 계산 전인 인원(코스 고르기 freeSeats와 같은 셈)
// 표의 자리 칸: 오는 손님으로 빈자리가 다 찬 가게는 그것을 먼저, 사장님이 누른 상태는 작게(#43)
const stCell = (d, s) => (fullBy(d, s) ? `오는 손님으로 곧 만석<small>사장님이 누른 것 ${esc(s.status)}</small>` : esc(s.status));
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
    ${mains ? `<p class="unit">역 앞 큰길 ${mains}곳은 웨이팅이 예상돼 코스에 안 넣음 · ${h}시 ${esc(L.name)} 예상</p>` : ""}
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
  return js.length ? `<p class="acc">이 밤 예보 오차(19시~${f.h[js.at(-1)]}시 ${js.length}시각 평균, 평소 대비 % 차이): 1시간 전 예보 <b>${g("r")}%p</b> · 낮 12시 예보 ${g("n")}%p · 작을수록 잘 맞음, 하룻밤 값이라 흔들려 여러 밤 성적은 「예보 정확도」</p>`
    : `<p class="acc">이 밤 실제 인구는 19시부터 들어옴, 지금은 낮 12시 예보만 있음</p>`;
}
// 제안 확인 창: 어느 가게에·얼마를·누가 내는지·까닭을 보고 보내기 또는 취소
function cfmView() {
  const d = S.snap, H = S.D.night.h, h = H[H.indexOf(d.clock) + 1], ss = candOf(d, h), p = fcOf(AREA, H.indexOf(h));
  return `<div class="scrim" data-act="nocfm"></div>
  <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgt">
    <h3 id="dlgt">구청 제안: 골목 가게 ${ss.length}곳에 ${h}시 할인</h3>
    <p class="dwhy"><b>이유</b>${esc(AREA)} ${h}시 ${AIp()}예보 ${esc(usual())}보다 ${sg(p)}(${esc(lvOf(p).name)}), 아래 가게는 ${h}시 할인을 아직 안 열었음</p>
    <div class="tw"><table><thead><tr><th>가게</th><th>지금 자리</th><th>할인율</th><th>1인 최대</th></tr></thead>
      <tbody>${ss.map((s) => `<tr><td>${esc(s.name)}<small>${esc(s.sig || s.menu)}</small></td><td>${stCell(d, s)}</td><td>결제 금액의 ${s.rate}%</td><td>${won(s.offer)}</td></tr>`).join("")}</tbody></table></div>
    <dl class="who">
      <div><dt>할인</dt><dd>가게가 손님 계산에서 깎아 줌</dd></div>
      <div><dt>중개 수수료</dt><dd>쿠폰 1장(손님 한 팀)이 쓰일 때마다 ${won(d.fee)}, 가게가 냄</dd></div>
      <div><dt>구청 부담 금액</dt><dd>0원</dd></div>
      <div><dt>답</dt><dd>사장님이 「받기」를 누른 가게만 ${h}시 할인을 엶, ${h}시까지 답 없으면 제안 끝, 안 받아도 불이익 없음</dd></div>
      <div><dt>보내는 때</dt><dd>운영 땐 구청·상인회가 낮에 정한 규칙(1시간 뒤 이 동네 생활인구가 평소보다 많을 때)대로 밤에 저절로 감, 구청 담당자는 밤에 일하지 않음, 시연은 이 단추로 보냄</dd></div>
      <div><dt>가게 고르기</dt><dd>그 시각 할인을 안 연 골목 가게 모두, 구청이 가게를 골라 넣거나 빼지 않음</dd></div>
    </dl>
    <div class="dbtn"><button class="no" data-act="nocfm">취소</button><button class="yes" data-act="send" ${S.busy ? "disabled" : ""}>${S.busy ? "보내는 중" : `${ss.length}곳에 보내기`}</button></div>
  </section>`;
}

// 행사 밤 1시간 전 성적: 핼러윈 이틀(10월 30·31일) × 이태원1동·서교동·합정동 붐빈 33시간(analysis/고도화/실험.py HW, 결과12_고도화.md 7절, 가을 확인 밤 안)
// 기획안 5쪽 「행사 2곳 붐빈 18시간 100%」는 핼러윈 서교동 10월 31일 9시간 + K-Wave 이태원1동 10월 4일 9시간(만들기/v53 eventnights), 지금 AI(섞음_최종)로 다시 세도 18 모두·잘못된 경보 0(12/10 4회차 심사 뒤 바로잡음)
const EVT = { 밤: "핼러윈 이틀(10월 30·31일)", 곳: "이태원·서교동·합정 세 곳", 붐빈: 33, 지금: 28, 처음: 24, 기획곳: "핼러윈 서교동 10월 31일, K-Wave 이태원 10월 4일", 기획붐빈: 18, 기획지금: 18 };
// 예보 정확도(시안 C, 12/14 기획자 지시): 큰 숫자 셋과 표를 같은 잣대(「붐빔」이라 한 것 중 맞음·미리 잡음·잘못된 경보)로, 종합(F1)은 표 끝 칸
//   숫자는 모두 /verify.json(AI 검증 결과 페이지 /ai와 같은 파일)에서
//   12/14 22시 기획자 화면은 대표 비교만 간추려 보임: 철마다 표는 AI가 모든 시각에서 앞선 철만, 지난주 그대로(종합 21.2, 「붐빔」을 거의 말하지 않아 오보만 적음)와 「미리 잡음」 칸은 표에서 뺌
//   개발 이력(처음 만든 AI·처음 공개한 77%)은 「자세히」 접힘 안으로(data.json)
// 12/15 기획자(13:09 서울시 데이터만 볼 때와 견주기, 13:36 「잘못된 경보」·모르는 사람도 아는 말과 숫자로): 밤예보 AI 대 서울시 생활인구만 볼 때, 글은 /app/score.js
function hnBlock(V, e) {
  const H = V.한눈;
  const td = (a, b) => `<td class="${a > b ? "win" : ""}"><b>${SC.pct(a)}</b> 대 ${SC.pct(b)}</td>`;
  const cell = (t, f, low, raw) => `<td class="${(low ? raw(t.ai) < raw(t.지속성) : raw(t.ai) > raw(t.지속성)) ? "win" : ""}"><b>${f(t.ai)}</b> 대 ${f(t.지속성)}</td>`;
  // 12/17 승인 표 B20(기획자 08:28 지시): 맨 위를 첫 화면·AI 검증과 같은 숫자(1시간 뒤 예보 경보 정확도·잘못된 경보 비율 배수)로, 말은 A11 승인된 것 그대로
  const T = SC.top(V), e1 = SC.pick(V, /1시간/), o1 = e1 && e1.지난주;
  const topk = T && o1 ? `<h2 class="al">1시간 뒤 붐빔 예보 경보 정확도 ${T.acc}%, 잘못된 경보 비율 ${SC.OLD}보다 약 ${T.k}배 낮음</h2>
    <div class="big3">
      <div><p class="v">${T.acc}<small>%</small></p><p class="l">경보 정확도</p><p class="c">${SC.OLD} ${T.accOld}%</p></div>
      <div><p class="v">약 ${T.k}배<small>낮음</small></p><p class="l">잘못된 경보 비율</p><p class="c">밤예보 AI ${T.far}% · ${SC.OLD} ${T.farOld}%</p></div>
      <div><p class="v">${Math.round(e1.ai.인원정확도)}<small>%</small></p><p class="l">밤 인원 예보 정확도</p><p class="c">${SC.OLD} ${Math.round(o1.인원정확도)}%</p></div>
    </div>
    <p class="wk">${SC.OLD}: ${esc(T.how.replace(/\s*\(기획안[^)]*\)/, ""))} · ${SC.TESTED}</p>` : "";
  return (topk ? topk + `<h3 class="al2">${esc(SC.title(e))}</h3>` : `<h2 class="al">${esc(SC.title(e))}</h2>`) + `
    <p class="wk">비교 대상: ${SC.BASE}(${SC.BASE_HOW}) · ${SC.TESTED}, ${num(H.칸)}개(동·시간), 저녁 6시에 그날 밤 예보 · 붐빔 = ${esc(V.붐빔뜻)}</p>
    <div class="big3">${SC.big3(e, num).map(([v, u, l, c]) => `<div><p class="v">${esc(v)}${u ? `<small>${u}</small>` : ""}</p><p class="l">${esc(l)}</p><p class="c">${esc(c)}</p></div>`).join("")}</div>
    <div class="sh"><h3>예보한 때마다</h3><p class="unit">밤예보 AI 대 ${SC.BASE} · 같은 시간·같은 곳</p></div>
    <div class="tw"><table class="ts"><thead><tr><th></th>${H.때.map((t) => `<th>${esc(t.이름)}</th>`).join("")}</tr></thead>
      <tbody>${SC.ROWS(num).map(([n, , f, raw, low]) => `<tr><th>${n}</th>${H.때.map((t) => cell(t, f, low, raw)).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="bnote">붐빔 예보 적중률: ${esc(H.뜻.경보맞음 || "")} · 잘못된 경보: ${esc(H.뜻.잘못된경보 || "")} · 틀린 예보: ${esc(H.뜻.틀린예보 || "")}</p>
    <div class="sh"><h3>계절마다 붐빔 예보 적중률</h3><p class="unit">밤예보 AI 대 ${SC.BASE} · 방법은 고치지 않음</p></div>
    <div class="tw"><table class="ts"><thead><tr><th></th>${H.철.map((c) => `<th>${esc(c.이름)}</th>`).join("")}</tr></thead>
      <tbody>${H.철때.map((n, j) => `<tr><th>${esc(n)}</th>${H.철.map((c) => td(c.칸[j][0], c.칸[j][1])).join("")}</tr>`).join("")}</tbody></table></div>
    ${H.철.every((c) => c.칸.every(([a, b]) => a > b)) ? `<p class="bnote">표의 모든 칸에서 밤예보 AI가 앞섬</p>` : ""}`;
}

function acc() {
  const A = S.D.night.all, V = S.V;
  if (!V) return `<section class="accp"><p class="none big">${S.vBad ? "검증 숫자를 못 읽었어요, 새로 고쳐 주세요" : "검증 숫자 불러오는 중"}</p></section>`;
  // 잰 기간이 해를 넘으면(48주: 2025.12.29~2026.11.29) 해도 붙임, 같은 해면 월·일만
  const yr = V.가을.첫밤.slice(0, 4) !== V.가을.끝밤.slice(0, 4);
  const f = (s) => s.replace(/^(\d{4})-(\d\d)-(\d\d)$/, (_, y, m, d) => `${yr ? `${y}년 ` : ""}${+m}월 ${+d}일`);
  const bar = (t, v, c, w = v, u = "%") => `<div class="br"><p class="bn">${t}</p><div class="bk"><i class="${c}" style="width:${Math.min(100, w)}%"></i></div><p class="bv">${v}${u}</p></div>`;
  const R = V.저녁6시.줄.filter((r) => r.이름 !== "지난주 그대로"), a = R.find((r) => r.종류 === "ai"), fl = R.find((r) => r.이름 === "흐름 따라가기"), now = R.find((r) => r.이름 === "지금 그대로");
  // 숫자 파일에 AI 줄이나 흐름 따라가기 줄이 없거나 AI 잘못된 경보가 0이면 나눗셈을 하지 않고 못 읽음 글로(검토 12/14)
  if (!a || !fl || !(a.헛경보 > 0)) return `<section class="accp"><p class="none big">검증 숫자를 못 읽었어요, 새로 고쳐 주세요</p></section>`;
  const mxF = Math.max(...R.map((r) => r.헛경보)), k = Math.round(fl.헛경보 / a.헛경보);
  const td = (v, mx, c) => `<td class="m"><span class="mb"><i class="${c}" style="width:${Math.round((v / mx) * 100)}%"></i></span><b>${v}</b></td>`;
  const row6 = (r) => `<tr class="${esc(r.종류)}"><th>${esc(r.이름)}</th>${td(r.맞음, 100, "p")}${td(r.헛경보, mxF, "fa")}<td class="f">${r.F1}</td></tr>`;
  const pair = ([x, y]) => `<td class="${x > y ? "win" : ""}"><b>${x.toFixed(1)}</b> 대 ${y.toFixed(1)}</td>`;
  // 철마다 표는 AI가 모든 시각에서 흐름 따라가기보다 같거나 높은 철만(파일 숫자로 고름)
  const J = V.철이름.map((_, j) => j).filter((j) => V.철.every((t) => t.칸[j][0] >= t.칸[j][1]));
  const N = V.새붐빔 && (V.새붐빔.전체 || V.새붐빔.겨울봄);
  const xs = [fl, now].filter(Boolean).map((r) => Math.round(r.헛경보 / a.헛경보)), xr = xs.length ? (Math.min(...xs) === Math.max(...xs) ? `${xs[0]}배` : `${Math.min(...xs)}~${Math.max(...xs)}배`) : "";
  const W = V.겨울헛경보;
  const HN = SC.pick(V); // 12/15 기획자 지시
  const OLD = `    <h2 class="al">${false ? `밤 붐빔 예보 정확도 ${HN.ai.정확도}%, 서울시 인구 데이터만 볼 때(${HN.서울시만.정확도}%)보다 잘못된 경보 ${Math.round(HN.서울시만.헛경보 / Math.max(HN.ai.헛경보, 1))}분의 1` : `저녁 6시 「오늘 밤 붐빔」 예보, AI는 10번 중 ${Math.round(a.맞음 / 10)}번 맞고 잘못된 경보는 AI 없이 흐름만 따라갈 때의 ${k}분의 1`}</h2>
    <p class="wk">${false ? `비교 대상: 서울시 인구 데이터만(서울 생활인구를 그대로 보고 지금 붐비면 밤에도 붐빈다고 봄), 학습에 안 쓴 ${num(V.한눈.칸)}개(동·밤) · 아래 표는 ` : "비교 대상: "}AI 없이 하는 방법 둘(흐름 따라가기 = 지금 인구 × 지난 4주 같은 요일 변화, 지금 그대로), 모두 같은 시간·같은 곳 · 붐빔 = ${esc(V.붐빔뜻)}</p>
    ${false ? `<div class="big3">
      <div><p class="v">${HN.ai.정확도}<small>%</small></p><p class="l">밤 붐빔 예보 맞힘(붐빔·안 붐빔 모두)</p><p class="c">서울시 인구 데이터만 ${HN.서울시만.정확도}%</p></div>
      <div><p class="v">${HN.ai.인원정확도}<small>%</small></p><p class="l">동네 밤 인원 예보 정확도</p><p class="c">서울시 인구 데이터만 ${HN.서울시만.인원정확도}%</p></div>
      <div><p class="v dk">${num(HN.ai.헛경보)}<small>번</small></p><p class="l">잘못된 경보 · 적을수록 좋음</p><p class="c">서울시 인구 데이터만 ${num(HN.서울시만.헛경보)}번</p></div>
    </div>` : ""}
    <div class="big3"${false ? ' hidden' : ''}>
      <div><p class="v">${a.맞음}<small>%</small></p><p class="l">「붐빔」이라 한 예보가 맞음</p><p class="c">흐름 따라가기 ${fl.맞음}%</p></div>
      <div><p class="v dk">${num(a.헛경보)}<small>번</small></p><p class="l">잘못된 경보 · 적을수록 좋음</p><p class="c">${Number.isFinite(V.저녁6시.풀린) ? `6시엔 붐볐다가 풀린 ${num(V.저녁6시.풀린)}시간 중` : `동 ${V.가을.곳}곳 · ${num(V.가을.밤)}밤`} · 흐름 따라가기 ${num(fl.헛경보)}번</p></div>
      ${N ? `<div><p class="v dk">${num(N.ai)}<small>개</small></p><p class="l">새로 붐빌 곳을 저녁 6시에 미리 잡음</p><p class="c">${esc(N.이름 || "겨울·봄 24주")} · 흐름 따라가기 ${num(N.흐름)}개, 지금 그대로 ${num(N.그대로)}개</p></div>` : ""}
    </div>
    <div class="sh"><h3>저녁 6시에 그날 밤 예보</h3><p class="unit">학습에 안 쓴 ${esc(V.가을.이름)} ${num(V.가을.밤)}밤 · 같은 시간·같은 곳</p></div>
    <div class="tw"><table class="t6"><thead><tr><th></th><th>「붐빔」이라 한 것 중 맞음</th><th>잘못된 경보(적을수록 좋음)</th><th>종합 점수</th></tr></thead>
      <tbody>${R.map(row6).join("")}</tbody></table></div>
    <p class="bnote">흐름 따라가기·지금 그대로는 「붐빔」을 자주 말해 잘못된 경보가 AI의 ${xr}, 손님은 한산한 곳을 피하고 사장님은 사람을 헛되이 부름 · 비교한 ${V.주.모두}주 중 ${V.주.ai}주, 동 ${V.곳마다.모두}곳 중 ${V.곳마다.ai}곳에서 흐름 따라가기보다 AI 종합 점수가 높음 · 종합 점수는 맞음과 미리 잡음을 함께 본 값(F1, 100이 만점)</p>
    <div class="sh"><h3>다른 시각, 다른 계절에서도 측정</h3><p class="unit">종합 점수 · AI 대 흐름 따라가기 · 방법은 고치지 않음</p></div>
    ${J.length ? `<div class="tw"><table class="ts"><thead><tr><th></th>${J.map((j) => `<th>${esc(V.철이름[j])}</th>`).join("")}</tr></thead>
      <tbody>${V.철.map((t) => `<tr><th>${esc(t.이름)}</th>${J.map((j) => pair(t.칸[j])).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
    <p class="bnote">${J.length ? "표의 모든 칸에서 AI가 앞섬" : ""}${W && W.ai < W.흐름 ? `${J.length ? " · " : ""}겨울 16주 저녁 6시 잘못된 경보는 AI ${num(W.ai)}번 대 흐름 따라가기 ${num(W.흐름)}번으로 ${Math.round(W.흐름 / W.ai)}분의 1` : ""}</p>`;
  return `<section class="accp">
    <p class="k">예보 정확도 · 방법은 고르기 기간(${esc(V.가을.고른기간)}) 숫자로만 고르고, AI가 학습하지 않은 ${esc(V.가을.이름)} ${V.가을.밤}밤(${f(V.가을.첫밤)}~${f(V.가을.끝밤)})으로 검증 · ${esc(V.자료.split(", ").slice(1).join(", ") || "서울 발달상권")}</p>
    ${HN && HN.지속성 ? hnBlock(V, HN) : `<div>${OLD}</div>`}
    <p class="more2"><a href="/ai">AI 검증 결과 전체 보기(새로 붐빌 곳·귀가 예보 AI·자료 기간)</a></p>
    <div class="sh ev"><h3>행사 밤 · ${EVT.밤}</h3><p class="unit">가을 ${A.밤}밤 안 · ${EVT.곳}이 실제 붐빈 ${EVT.붐빈}시간 중 1시간 전 맞힌 시간</p></div>
    <div class="bars">${bar(`AI 1시간 전 다시 예보 · ${EVT.지금}시간`, Math.round((EVT.지금 / EVT.붐빈) * 100), "ink")}</div>
    ${A.기획안방식 ? `<details class="more"${S.more ? " open" : ""}><summary>자세히: 처음 만든 AI와 비교</summary>
      <p class="plan"><b>처음 만든 AI에서 고친 점</b> AI가 사람 수 대신 늘고 주는 비율을 배우고, 1시간 전은 지금 인구와 섞음 · 같은 가을 ${A.밤}밤에서 ${A.기획안방식.맞힘}% → ${A.한시간앞.맞힘}%</p>
      <p class="plan2">처음 공개한 77%는 처음 만든 AI로 112밤(8월 10일~11월 29일)을 잰 값 · 가을 ${A.밤}밤은 방법을 고를 때 쓰지 않고 남겨 둔 밤 · 다시 보는 밤(9월 11일 등) 예보도 그 주 앞 밤 자료로만 배운 값, 미래 자료 안 씀</p>
      <div class="bars">${bar("처음 만든 AI 1시간 전 · 붐비는 시간 적중률", A.기획안방식.맞힘, "old")}${bar("처음 만든 AI 1시간 전 · 「붐빔」 맞음", A.기획안방식.맞은비율, "old")}${bar(`처음 만든 AI 1시간 전 · ${EVT.처음}시간`, Math.round((EVT.처음 / EVT.붐빈) * 100), "old")}</div>
      <p class="plan2 evn">처음 공개한 행사 2곳(${EVT.기획곳}) 붐빈 ${EVT.기획붐빈}시간은 처음 만든 AI(100%)도 지금 AI도 ${EVT.기획지금}시간 모두 맞힘 · 10월 4일은 방법을 고를 때 쓴 밤</p>
    </details>` : ""}
    <p class="seoul">${V.서울시예측 ? esc(V.서울시예측.한줄 || "") : "서울 실시간 도시데이터의 인구 예측과 비교: 12월 8일부터 10분마다 모으는 중, 본선 때 그 밤까지의 결과를 이 자리에"}</p>
    <p class="src">검증 숫자: <a href="/ai">AI 검증 결과</a> · ${esc(S.D.night.src)}</p>
  </section>`;
}

// 판단 세 문장(첫 줄·잘된 곳·걱정되는 곳): 지금 사실과 같은 열쇠로 받은 AI 문장이 있으면 그것, 없으면 정해진 문장(public/app/brief.js)
// AI가 켜져 있을 때만 서버에 물음(꺼져 있으면 서버도 같은 정해진 문장이라 묻지 않음), 보고서 탭이 보일 때만, 사실이 바뀌면 1초 뒤 한 번
let bt = 0;
function wantBrief() {
  if (S.aiOn !== true || S.tab !== "report" || !S.snap || S.bad || S.snap.smp) return; // 예시 기록을 채운 판은 서버 기록(0)과 달라 AI에 묻지 않고 정해진 문장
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
// 서울시 건의·발달상권 10곳 표 재료(GET /api/advice, 저장된 자료로만 셈): 보고서 탭이 보일 때 밤마다 한 번
function wantAdv() {
  if (S.tab !== "report" || !S.snap || S.bad) return;
  const k = S.snap.fc.night;
  if (S.advKey === k) return;
  S.advKey = k;
  const done = (x) => { if (S.advKey === k) { S.adv = { key: k, data: x }; render(); } };
  fetch("/api/advice?night=" + encodeURIComponent(k)).then((r) => (r.ok ? r.json() : null)).then(done, () => done(null)); // 못 받으면 건의 칸만 「못 불러옴」
}
// 보고서 맨 위(#63 점검 4): 판단 한 줄 → 숫자 3칸(골목으로 간 비율 · 골목 쿠폰 결제 · 예보 차이) → 잘된 곳 | 걱정되는 곳 두 칸, 셋 다 「3줄 복사」에 들어감
function judge(d) {
  const t = briefTpl(d), b = S.brief && S.brief.k === briefKey(d) ? S.brief : null, cp = d.cp, fc = d.fc, w = wentOf(cp);
  const txt = (k) => (b && b[k]) || t[k];
  const aim = (k) => (b?.ai?.includes(k) ? ` <span class="aim" title="AI가 쓴 문장">AI</span>` : "");
  const say = (k, pre) => `<p data-t="${esc(`${pre}: ${txt(k)}`)}"><b>${pre}</b>${esc(txt(k))}${aim(k)}</p>`;
  return `<div class="b3" id="b3">
    <p class="lead" data-t="${esc(txt("lead"))}">${esc(txt("lead"))}${aim("lead")}</p>
    ${S.bwait ? `<p class="aist" role="status"><i class="spin"></i>AI가 판단 문장을 쓰는 중</p>` : ""}
    <div class="k3">
      <div><p class="l">골목상권 가게로 간 비율</p><p class="v">${w == null ? "–" : `${w}<small>%</small>`}</p><p class="c">${cp.tickets ? `코스 받은 ${cp.tickets}팀 중 ${cp.went}팀 계산` : "코스 받은 팀 없음"}</p>${barP(w)}</div>
      <div><p class="l">골목상권 쿠폰 결제</p><p class="v">${num(cp.amount)}<small>원</small></p><p class="c">계산 ${cp.used}건 · 할인 ${won(cp.off)} · 중개 수수료 ${won(cp.fee)}</p></div>
      <div><p class="l">1시간 전 예보와 실제 차이 · 19~${d.clock}시 평균</p><p class="v">${gapOf(fc, "r")}<small>%p</small></p><p class="c">낮 12시 예보는 ${gapOf(fc, "n")}%p · 평소 대비 %의 차이</p></div>
    </div>
    <div class="gw">${say("good", "잘된 곳")}${say("worry", "걱정되는 곳")}</div>
  </div>`;
}
// 성과 지표: 기획안 8장 실증 목표(2027년 봄 금·토 8주)와 이 방 기록을 나란히, 구청이 돈을 내고 받는 「밤 지표 보고서」(기획안 7-1)가 무엇인지 보이게(외부 전문가 심사 12/10)
//   대조 상권(신촌·이태원)과 견주기는 실증 때 결제·생활인구 자료로 함, 시연 방 숫자에 지어낸 비교를 붙이지 않음
//   화면 말은 「시범 운영 목표(8주)」 「오늘 밤(시연용)」(#63 점검 15: 공무원 화면에 대회·시연 말을 쓰지 않음), 목표 문구는 기획안 원문 그대로
function kpi(d) {
  const cp = d.cp, rd = d.rides, A = S.D.night.all, pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const rows = [
    // 지표 이름·목표는 기획안 8장 표 그대로(3회차 심사 12/10: 화면 목표가 기획안과 달랐음, 85%·할인권 5,000장·옮긴 비율 30%는 기획안에 없던 숫자)
    ["참여 가게 · 쿠폰 사용", "골목상권 가게 계산에 쓴 쿠폰", `${cp.used}건`, "가게 100곳 · 쿠폰 사용 1,000건", cp.tickets ? `쿠폰 받은 ${cp.tickets}팀 중 ${cp.went}팀 계산 · ${pct(cp.went, cp.tickets)}${cp.fake ? ` · 가상 ${cp.fake}팀 포함` : ""}` : "쿠폰 받은 팀 없음"],
    ["참여 가게 야간 매출", "쿠폰 손님 결제 금액(할인 전)", won(cp.amount), "대조 상권 같은 업종보다 15% 더", `할인 ${won(cp.off)} · 중개 수수료 ${won(cp.fee)}`],
    ["체류 시간 연장", "막차 전 택시 합승 신청 · 매칭된 사람", `${rd.people}명 · ${rd.people - rd.waiting}명`, "귀가 안내 3,000건"],
    ["외국인 이용", "외국어로 받은 쿠폰", `${cp.foreign}팀`, "QR 쿠폰 300건 · AI 대화 1만 건"],
    ["예보 정확도", `1시간 전 붐빔 예보 적중률(${SC.TESTED})`, SC.pick(S.V, /1시간/) ? `${SC.pick(S.V, /1시간/).ai.경보맞음}%` : "–", "붐빈 시간 적중률 80% 이상, 오차가 큰 시간 1% 이하"],
  ];
  return `<h3>성과 지표 · 시범 운영 목표(8주)와 나란히</h3>
    <div class="tw"><table class="kpi"><thead><tr><th>지표</th><th>계산 기준</th><th>오늘 밤(시연용)</th><th>시범 운영 목표(8주)</th></tr></thead>
      <tbody>${rows.map(([a, b, c, e, n]) => `<tr><td>${a}</td><td>${esc(b)}</td><td><b>${esc(c)}</b>${n ? `<small>${esc(n)}</small>` : ""}</td><td>${esc(e)}</td></tr>`).join("")}</tbody></table></div>
    <p class="src">오늘 밤 = 시연용 예시 기록(예보 정확도만 ${SC.TESTED}), 대조 상권(신촌·이태원)과 비교는 시범 운영 때 결제·생활인구 자료로</p>`;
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
    `택시 합승 신청 ${d.rides.people}명(시연용) · 서울 생활이동(OA-22300)으로 배운 귀가 예보 AI, ${esc(bw ? dayOf(X.bus.night, bw) : X.bus.night)} 밤${X.bus.night !== fc.night ? " 기준" : ""}`]);
  const busy = fc.h.filter((_, i) => fc.a[i] != null && fc.a[i] > 10), me = X.areas?.find((x) => x.상권 === AREA);
  if (busy.length) {
    const mx = Math.max(...fc.h.map((_, i) => fc.a[i] ?? -1e9));
    const alt = me?.나눌곳 ? `, 가장 붐빈 ${esc(me.가장.동)} ${me.가장.시각}시 ${sign(me.가장.p)}일 때 같은 시각 ${esc(me.나눌곳.동)}은 ${sign(me.나눌곳.p)}` : "";
    rows.push(["행사 분산", `다음 ${esc(fc.w)}요일 ${hoursTxt(busy)} 대비: 지난밤 이 시각 평소보다 최대 ${sign(mx)}${alt} → 그 시각 골목 가게 ${d.shops.length}곳에 미리 할인 제안`,
      `${fc.src === "rt" ? "서울 실시간 도시데이터 인구" : "서울 생활인구(OA-23016)"} ${esc(day)} 밤 실제`]);
  } else rows.push(["행사 분산", `지난밤은 평소보다 10% 넘게 붐빈 시각 없음 → 다음 ${esc(fc.w)}요일은 미리 제안 안 함`, `${fc.src === "rt" ? "서울 실시간 도시데이터 인구" : "서울 생활인구(OA-23016)"} ${esc(day)} 밤 실제`]);
  if (X.late) {
    const by = {};
    for (const x of X.late) by[x.동] = (by[x.동] || 0) + 1;
    rows.push(["소음", X.late.length ? `0~2시 평소보다 10% 넘게 붐빈 동·시간 ${X.late.length}개(${Object.entries(by).map(([n, k]) => `${esc(n)} ${k}개`).join(", ")}) → 그 동 골목상권에는 늦은 밤 보내는 인원 줄임`
      : "0~2시 평소보다 10% 넘게 붐빈 동 없음 → 늦은 밤 보내는 인원 그대로", `서울 생활인구(OA-23016) ${esc(day)} 밤 실제, 동·시간 = 동 하나 × 1시간`]);
  } else rows.push(["소음", "0~2시 동마다 붐빔은 동마다 나눈 생활인구 밤(9월 11일 다시 보기)에서 계산", "서울 실시간 도시데이터는 발달상권마다 장소 하나라 동마다 못 나눔"]);
  return `<ol class="adv">${rows.map(([k, t, s]) => `<li><i class="tg">${k}</i><p>${t}<small>${s}</small></p></li>`).join("")}</ol>`;
}
// 상권별 집계(#63 점검 16, 기획안 4-3 「매주 월요일 상권별 보고서」): 발달상권 10곳 그 밤 가장 붐빈 동·시각과 1시간 전 맞힘(서버 reportInput과 같은 셈)
function tenAreas() {
  const X = S.adv && S.adv.key === S.snap.fc.night ? S.adv.data : null;
  if (!X) return "";
  if (!X.areas) return `<h3>발달상권 10곳</h3><p class="none">발달상권 10곳 표는 동마다 나눈 생활인구 밤(9월 11일 다시 보기)에서 보임, 서울 실시간 도시데이터는 발달상권마다 장소 하나</p>`;
  return `<h3>발달상권 10곳 · 그 밤 19시~3시</h3>
    <ol class="ten">${X.areas.map((x) => `<li${x.상권 === AREA ? ' class="me"' : ""}><b>${esc(x.상권)}</b><span>${esc(x.가장.동)} ${x.가장.시각}시 ${sign(x.가장.p)}</span><span class="h">${x.붐빈 ? `맞힘 ${x.맞힘}/${x.붐빈}` : "붐빈 동·시간 없음"}</span></li>`).join("")}</ol>
    <p class="src">가운데 = 평소 대비 가장 붐빈 동과 시각, 오른쪽 = 평소보다 10% 넘게 붐빈 동·시간(동 하나 × 1시간) 중 1시간 전 예보가 맞힌 수 · 매주 월요일엔 같은 틀로 한 주(금·토) 합계</p>`;
}
// 일일 보고서 = 지난밤 정리(19시~시연 시각까지 이 방 기록), A4 한 장(#63 점검 10)
function report() {
  const d = S.snap, cp = d.cp, rd = d.rides, pr = d.prop;
  const list = d.shops.map((s) => ({ s, p: cp.per[s.id] }));
  // 할 일: 누가 할지 꼬리표(#63 점검 21), 자동 = 밤예보 AI가 다음 밤에 저절로 하는 일
  const tips = [];
  for (const { s, p } of list) if (p.left === 0) tips.push(["상인회", `${s.name}: 쿠폰 ${d.quota}장 다 씀 → 다음 밤 장 수 늘릴지 사장님께 여쭘`]);
  const miss = list.filter(({ p }) => staleOf(p) > 0);
  if (miss.length) tips.push(["상인회", `쿠폰 받고 2시간 넘게 안 쓴 팀이 있는 가게 ${miss.length}곳(${miss.map(({ s }) => s.name).join(", ")}) → 가는 길·자리 안내 확인`]);
  if (pr && pr.no) tips.push(["구청", `구청 제안 안 받은 가게 ${pr.no}곳 → 이유 여쭘`]);
  if (rd.waiting) tips.push(["구청", `택시 합승 매칭 안 된 신청 ${rd.waiting}건 → 같은 방향 출발 시각을 다시 맞춰 봄`]);
  const full = list.filter(({ s }) => s.status === "만석").map(({ s }) => s.name);
  if (full.length) tips.push(["상인회", `끝날 때 만석이던 가게 ${full.join(", ")} → 다음 밤 알릴 빈자리 수 사장님과 다시 정함`]);
  tips.push(["자동", "다음 밤 18시 사장님 준비 뒤 붐빔 예보와 골목 가게 빈자리로 코스·할인 제안을 다시 계산"]);
  // 인쇄 땐 가게 표를 잘된 가게 2곳·걱정 가게 2곳만(나머지는 화면에), A4 한 장에 들게
  const good = list.filter(({ p }) => p.used > 0).sort((a, b) => b.p.used - a.p.used || b.p.amount - a.p.amount).slice(0, 2).map(({ s }) => s.id);
  const bad = list.filter(({ s, p }) => !good.includes(s.id) && (p.left === 0 || staleOf(p) > 0 || s.status === "만석")).sort((a, b) => staleOf(b.p) - staleOf(a.p) || a.p.left - b.p.left).slice(0, 2).map(({ s }) => s.id);
  const keep = new Set([...good, ...bad]);
  const now = Date.now() + S.off;
  return `<section class="rep" aria-label="일일 보고서">
    <div class="shh"><div><p class="k">일일 보고서 · 지난밤 정리</p><h2>${esc(AREA)} 골목상권 · ${esc(dayOf(d.fc.night, d.fc.w))} 밤 19시~${d.clock}시</h2></div>
      <div class="hb"><button class="pr" data-act="copy" aria-live="polite">${S.copied ? esc(S.copied) : "3줄 복사"}</button><button class="pr" data-act="print">인쇄</button></div></div>
    <p class="meta">작성 ${dateOf(now)} ${hm(now)} · 자료 기준 ${esc(dayOf(d.fc.night, d.fc.w))} ${d.clock}시 · 밤예보 AI 자동 작성(${S.brief && S.brief.k === briefKey(d) && S.brief.ai?.length ? "AI 문장은 「AI」 표시" : "숫자는 AI 예보와 그 밤 실제로 계산, 문장은 정해진 틀"})<span class="tag">시연용 예시 기록 포함</span></p>
    ${judge(d)}
    <h3>할 일</h3>
    <ul class="tips">${tips.map(([w, t]) => `<li><i class="who">${w}</i>${esc(t)}</li>`).join("")}</ul>
    <h3>서울시 건의 · 그 밤 자료로</h3>
    ${advice(d)}
    ${kpi(d)}
    ${tenAreas()}
    <h3>가게마다</h3>
    <div class="tw"><table class="shops"><thead><tr><th>가게</th><th>끝날 때 자리</th><th>쿠폰 씀/받음</th><th>결제</th><th>할인 금액</th><th>중개 수수료</th></tr></thead>
      <tbody>${list.map(({ s, p }) => `<tr${keep.has(s.id) ? "" : ' class="pz"'}><td>${esc(s.name)}</td><td>${stCell(d, s)}</td><td>${p.used}/${p.issued}</td><td>${won(p.amount)}</td><td>${won(p.off)}</td><td>${won(p.fee)}</td></tr>`).join("")}</tbody></table></div>
    <p class="po">인쇄본은 잘된 가게·걱정 가게만, 가게 ${list.length}곳 표는 화면에</p>
    <p class="sum">쿠폰 받은 팀 <b>${cp.tickets}팀 ${cp.people}명</b>${cp.fake ? `(시연 관리자 화면 가상 손님 ${cp.fake}팀 포함)` : ""} · 택시 합승 신청 <b>${rd.people}명</b>, 매칭 <b>${rd.matched}건</b>, 매칭 안 됨 <b>${rd.waiting}건</b>${pr ? ` · 구청 제안(${pr.h}시 할인) <b>${pr.n}곳 중 ${pr.yes}곳 받음</b>` : " · 구청 제안 없음"}</p>
    <p class="src">오늘 밤 숫자는 시연용 예시 기록(쿠폰 받기·계산·택시 합승·구청 제안)으로만 계산, 예보·실제는 ${esc(dayOf(d.fc.night, d.fc.w))} 밤 ${rtOn() ? "서울 실시간 도시데이터 인구" : "서울 생활인구"}</p>
    <p class="src">쓰는 서울 열린데이터광장 자료 4종: 생활인구(OA-23016) 붐빔 예보, 생활이동(OA-22300) 택시 합승·귀가 예보, 지하철 첫차·막차(OA-15492) 막차, 실시간 도시데이터(OA-21285) 지금 실제</p>
  </section>`;
}

// 「AI가 방금 한 일」 띠(app/aistrip.js): 이 탭에서 실제로 돈 AI만
//   붐빔 예보 AI는 저장된 AI 예보(9월 11일 다시 보기)일 때만, 실시간 밤 예보는 규칙(지난 4주 같은 요일 변화)이라 빠짐
//   귀가 예보 AI는 보고서 탭 심야버스 건의 줄이 있을 때, Claude는 켜져서 보고서 판단 문장을 썼을 때만
function aiNow(d) {
  if (S.tab === "acc") return "";
  const xs = [], H = S.D.night.h, hi = H.indexOf(d.clock), ni = Math.min(hi + 1, H.length - 1);
  if (d.fc.src !== "rt") {
    if (S.tab === "today" && hi >= 0 && ni !== hi) { // 시각이 밤 시각표 밖(hi -1)이면 첫 시각 예보를 「다음 시각」으로 붙이지 않음(검토 12/14)
      const r = pctOf(AREA, "r", ni), n = pctOf(AREA, "n", ni), p = r ?? n;
      if (p != null) xs.push({ k: "busy", did: `${hr(d.clock)}에 ${hr(H[ni])} ${AREA} 평소보다 ${sign(p)} 예보${r != null && n != null && Math.abs(r - n) >= 3 ? `, 낮 12시 예보 ${sign(n)}에서 고침` : ""}` });
    } else if (S.tab === "report") xs.push({ k: "busy", did: `19시~${hr(d.clock)} 시각마다 1시간 뒤 붐빔을 예보, 실제와 평균 ${gapOf(d.fc, "r")}%p 차이` });
  }
  if (S.tab === "report") {
    const X = S.adv && S.adv.key === d.fc.night ? S.adv.data : null, b0 = X?.bus?.night === d.fc.night ? X.bus.list?.[0] : null; // 다른 밤 기준 예보는 「방금」이 아니라 뺌
    if (b0) xs.push({ k: "home", did: `새벽 1시대 ${AREA}에서 ${b0.도착} 쪽 약 ${num(Math.round(b0.예보 / 10) * 10)}명 귀가 예보, 올빼미버스 건의에 씀` });
    const b = S.brief && S.brief.k === briefKey(d) ? S.brief : null;
    if (S.aiOn === true && b?.ai?.length) xs.push({ k: "claude", did: `보고서 판단 문장 ${b.ai.length}개를 씀, 숫자는 앱이 센 값 그대로` });
  }
  return aiStrip(xs);
}

function render() {
  if (S.bad) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">${esc(S.bad)}</p></main>`; return; }
  if (!S.snap || !S.D) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">불러오는 중</p></main>`; return; }
  const down = S.down ? `<p class="down" role="status">연결 끊김, ${hm(S.got)} 기준 숫자, 다시 잇는 중</p>` : "";
  $app.innerHTML = `${nav()}<main class="main">${down}${aiNow(S.snap)}${S.tab === "acc" ? acc() : S.tab === "report" ? report() : today()}</main>`;
  for (const k in S.bump) S.bump[k].hot = false; // 빛남은 오른 직후 한 번만
  layer();
  fitChart();
  wantBrief();
  wantAdv();
  if (S.goto) { const g = S.goto; S.goto = null; g === "chart" ? document.getElementById("chart")?.scrollIntoView({ block: "center" }) : scrollTo(0, 0); }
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
  const m = document.querySelector(".map svg"), mw = m ? Math.round(m.clientWidth) : 0;
  let again = false;
  if (w > 200 && Math.abs(w - CW) > 4) { CW = w; X1 = CW - 80; again = true; }
  if (mw > 150 && Math.abs(mw - MAPW) > 8) { MAPW = mw; again = true; }
  if (again) render();
}
addEventListener("resize", fitChart);
// 주소의 #탭을 바꾸면(링크·뒤로 가기) 그 탭으로
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h in TABSET && h !== S.tab) { S.tab = h; render(); } });

fetch("/api/status").then((r) => r.json()).then((x) => { S.aiOn = !!x.ai; render(); }).catch(() => { S.aiOn = false; });
fetch("/verify.json").then((r) => r.json()).then((V) => { S.V = V; render(); }).catch(() => { S.vBad = true; render(); });
fetch("/data.json").then((r) => r.json()).then((D) => { S.D = D; render(); }).catch(() => { S.bad = "예보 자료를 못 읽었어요, 새로 고쳐 주세요"; render(); });
// 시연 관리자 화면이 장면을 누르면 이 판도 그 탭으로(장면 1 그 밤 예보와 실제 그림 · 2 오늘 밤 숫자 · 3 일일 보고서, #63 점검 8: 장면 1 제목과 같은 화면), 처음 열 때는 그대로(주소의 #탭 또는 시각)
const SCENE_TAB = { 1: "today", 2: "today", 3: "report" };
let sc = null;
function follow(d) {
  if (!d.stage) return;
  const was = sc; sc = d.stage.sc;
  if (was === null || was === sc) return;
  S.tab = SCENE_TAB[d.stage.scene] || "today"; history.replaceState(null, "", "#" + S.tab);
  S.goto = d.stage.scene === 1 ? "chart" : "top";
}
// 방 없이 연 서울시 판(머리줄 「서울시」, 12/17 점검 7): 공용 판에 쿠폰·합승 기록이 하나도 없으면 0원·「–」 대신
//   시연용 예시 기록(sample_city.json, 로컬 시험 방에서 가상 손님 6팀·합승 신청으로 만든 판)을 채움, 진짜 기록이 생기면 그것을 씀
//   지금 실제(실시간 오늘 밤)·18시 준비·22시 전에는 채우지 않음(예시 기록 시각이 22:54~22:56이라)
let SAMPLE = null;
const blank = (d) => !d.cp.went && !d.cp.issued && !d.rides.people && !d.prop;
function fill(d) {
  if (!SAMPLE || ROOM || d.prep || isLive(d) || d.clock < 22 || !blank(d)) return;
  d.smp = 1; d.cp = SAMPLE.cp; d.rides = SAMPLE.rides; d.events = [...SAMPLE.events.map((e) => ({ ...e, at: d.now - (e.t === "22:56" ? 4 : 6) * 60e3 })), ...d.events];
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
setInterval(() => { if (S.tab === "today" && S.snap && !S.cfm) render(); }, 30e3);
render();

document.addEventListener("toggle", (e) => { if (e.target.matches?.("details.more")) S.more = e.target.open; }, true);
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
    const t = [...document.querySelectorAll("#b3 [data-t]")].map((x, i) => `${i + 1}. ${x.dataset.t}`).join("\n");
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
