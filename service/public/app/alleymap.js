// 손님 앱 「오늘 밤 코스」 맨 위 골목 지도(구성안 B, 기획자 12/10 지시)
// 바탕: 을지로3가역 둘레 실제 길·건물(오픈스트리트맵 기여자, ODbL), 미리 셈한 자료는 alleymap_data.js(tools/골목지도_넣기.py가 만듦)
// 그 위: 큰길 붐빔 띠(다음 시각 동네 예보 단계 색), 큰길 가게 회색 네모(웨이팅 예상), 골목 가게 상태(여유·보통 점, 만석 ✕, 오는 손님으로 참 빈 고리),
//        고른 코스 번호와 역에서 걷는 실제 길(점선), 보기는 기본 위 230(M.h0)이고 코스 가게·걷는 길이 그 아래 남쪽이면 거기까지 늘림
//        (12/10 #63 「1차 가게가 지도 밖」: 길찾기 앱처럼 출발·도착을 한 지도 안에, 예전 가장자리 꼬리는 자료에 exit가 있을 때만)
//        (코스가 아닌 지도 밖 가게는 그리지 않음: 그 걷는 분이 코스 카드의 분과 섞여 헷갈림, 12/10 심사)
// 글씨(역 이름·길 이름)는 언어마다 폭이 달라 그 폭을 재서 표시·다른 글씨·출처 칸·지도 밖과 겹치지 않는 첫 후보 자리에 둠
import M from "./alleymap_data.js";
import { esc } from "./ui.js";
import { L, LANGS, t, v } from "./i18n.js";
import { nvLoad, onNvBad, NVS, NV_STYLE, nvDarkCheck } from "./nvbase.js";

const W = M.w, H = M.h, H0 = M.h0 || M.h, FS = 16;
let VH = H0; // 이번에 그리는 보기 높이(alleyMap이 코스에 맞춰 정함)
const f1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// 지도 가장자리 점 [x, y, 나가는 방향(도)]에서 안쪽으로 d만큼 들인 자리
const inset = ([x, y, a], d, m = 8) => { const r = (a * Math.PI) / 180; return [f1(clamp(x - Math.cos(r) * d, m, W - m)), f1(clamp(y - Math.sin(r) * d, m, VH - m))]; };
// path 글자의 가장 아래 y
const lowY = (d) => { const n = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number); let m = 0; for (let i = 1; i < n.length; i += 2) m = Math.max(m, n[i]); return m; };
const KIND = { 여유: "k1", 보통: "k2", 만석: "k4" };
let BASE = "", CV = null;
const base = () => BASE || (BASE = `<rect class="bg" width="${W}" height="${H}"/><path class="bld" d="${M.bld}"/><path class="al" d="${M.alley}"/><path class="big" d="${M.big}"/>`);

// 글씨 폭·위아래 높이(지도 단위 = 글씨 px): 화면 글꼴로 잼, 못 재면 넉넉히 어림
function measure(txt, weight) {
  try {
    CV ||= document.createElement("canvas").getContext("2d");
    CV.font = `${weight} ${FS}px ${getComputedStyle(document.body).fontFamily}`;
    const m = CV.measureText(txt);
    return { w: m.width, a: Math.max(m.fontBoundingBoxAscent || 0, m.actualBoundingBoxAscent || 0, FS * 0.95), d: Math.max(m.fontBoundingBoxDescent || 0, m.actualBoundingBoxDescent || 0, FS * 0.25) };
  } catch { return { w: txt.length * FS * 0.62, a: FS * 0.95, d: FS * 0.3 }; }
}
// 후보 [x, y, 돌림(0·90), 붙는 쪽]의 글씨 상자(어두운 테두리 2 포함)
function tbox(m, [x, y, r, a]) {
  const s = a === "end" ? -m.w : a === "middle" ? -m.w / 2 : 0;
  return r === 90 ? { l: x - m.d - 2, r: x + m.a + 2, t: y + s - 2, b: y + s + m.w + 2 } : { l: x + s - 2, r: x + s + m.w + 2, t: y - m.a - 2, b: y + m.d + 2 };
}
const sq = (x, y, h) => ({ l: x - h, r: x + h, t: y - h, b: y + h });
const apart = (b, o) => b.r <= o.l || o.r <= b.l || b.b <= o.t || o.b <= b.t;
// 겹치지 않는 첫 후보에 두고 그 상자를 막힌 곳에 더함, 없으면 must면 지도 안에서 가장 덜 겹치는 후보·아니면 뺌
function place(txt, weight, cands, obs, must) {
  const m = measure(txt, weight);
  let best = null, bestN = Infinity;
  for (const c of cands) {
    const b = tbox(m, c);
    if (b.l < 1 || b.t < 1 || b.r > W - 1 || b.b > VH - 1) continue;
    const n = obs.reduce((k, o) => k + (apart(b, o) ? 0 : 1), 0);
    if (!n) { obs.push(b); return c; }
    if (n < bestN) { best = c; bestN = n; }
  }
  if (!must) return null;
  const c = best || cands[0];
  obs.push(tbox(m, c));
  return c;
}
// 걷는 길(점선)도 글씨가 가리지 않게: 길을 5마다 나눈 점마다 작은 상자
function along(d, obs) {
  let px = null, py = null;
  for (const [, c, xs, ys] of d.matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g)) {
    const x = +xs, y = +ys;
    if (c === "L" && px != null) {
      const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 5));
      for (let i = 0; i <= n; i++) { const qx = px + ((x - px) * i) / n, qy = py + ((y - py) * i) / n; if (qx > -4 && qx < W + 4 && qy > -4 && qy < VH + 4) obs.push(sq(qx, qy, 3)); }
    }
    px = x; py = y;
  }
}
const text = ([x, y, r, a], txt, cls) => `<text x="${f1(x)}" y="${f1(y)}" class="hl ${cls}" text-anchor="${a}"${r ? ` transform="rotate(${r} ${f1(x)} ${f1(y)})"` : ""}>${esc(txt)}</text>`;
// 두 가게 사이 걷는 분: 지도 길(실제 골목) 길이 × 지도 1칸 미터 ÷ 분당 67m(역에서 가게 걷는 분과 같은 셈), 길이 없으면 null
const MPU = (M.mpu || 640) / M.w; // 지도 너비 640m를 360칸에 그림(tools/골목지도_넣기.py WM·W)
// #121 가게 → 가게 걷는 길: 자료에 미리 넣지 않고 길 그물(M.g)에서 그 자리에서 찾음(tools/골목지도_넣기.py와 같은 셈, 큰길은 e의 셋째 값배)
//   역 → 가게(「@>id」)는 미리 셈한 M.path 그대로, 한 번 찾은 길은 기억
const RC = {};
let ADJ = null;
export function route(a, b) {
  const k = `${a}>${b}`;
  if (M.path[k]) return M.path[k];
  if (k in RC) return RC[k];
  const g = M.g, A = M.shops[a]?.n, B = M.shops[b]?.n;
  if (!g || A == null || B == null || a === "@") return (RC[k] = null);
  const n = g.n, X = (i) => n[2 * i], Y = (i) => n[2 * i + 1];
  if (!ADJ) {
    ADJ = Array.from({ length: n.length / 2 }, () => []);
    for (let i = 0; i < g.e.length; i += 3) { const u = g.e[i], w = g.e[i + 1], c = Math.hypot(X(u) - X(w), Y(u) - Y(w)) * g.e[i + 2]; ADJ[u].push([w, c]); ADJ[w].push([u, c]); }
  }
  // 작은 힙(가장 가까운 점부터)
  const D = new Float64Array(ADJ.length).fill(Infinity), P = new Int32Array(ADJ.length).fill(-1), q = [[0, A]];
  D[A] = 0;
  const up = (i) => { while (i) { const p = (i - 1) >> 1; if (q[p][0] <= q[i][0]) break; [q[p], q[i]] = [q[i], q[p]]; i = p; } };
  const down = (i) => { for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < q.length && q[l][0] < q[m][0]) m = l; if (r < q.length && q[r][0] < q[m][0]) m = r; if (m === i) break; [q[m], q[i]] = [q[i], q[m]]; i = m; } };
  while (q.length) {
    const [d, u] = q[0], last = q.pop();
    if (q.length) { q[0] = last; down(0); }
    if (d > D[u]) continue;
    if (u === B) break;
    for (const [w, c] of ADJ[u]) if (d + c < D[w]) { D[w] = d + c; P[w] = u; q.push([d + c, w]); up(q.length - 1); }
  }
  if (A !== B && P[B] < 0) return (RC[k] = null);
  const ps = [B];
  while (ps[ps.length - 1] !== A) ps.push(P[ps[ps.length - 1]]);
  ps.reverse();
  if (ps.length < 2) ps.push(A);
  return (RC[k] = "M" + ps.map((i) => `${f1(X(i))} ${f1(Y(i))}`).join("L"));
}
export function walkMin(a, b) {
  const d = route(a, b) || route(b, a);
  if (!d) return null;
  const n = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  let len = 0;
  for (let i = 2; i + 1 < n.length; i += 2) len += Math.hypot(n[i] - n[i - 2], n[i + 1] - n[i - 1]);
  return Math.max(1, Math.round((len * MPU) / 67));
}
// shops: 골목 가게(상태 포함), course: 고른 코스 가게 차례, mains: 이 조건에 맞는 큰길 가게, lv: 다음 시각 동네 예보 단계(0~4)
// head: 맨 위 한 줄(이미 esc 된 HTML), mainCls: 큰길 가게를 뺐다는 줄이면 "mainout", isFull: 오는 손님으로 빈자리 참
// waits: 큰길 참여 가게 웨이팅 {id: {n, min}}(있으면 그 가게 표는 분홍 「웨이팅 n팀」, 없으면 주황 「웨이팅 예상」, 12/17 기획자 지시)
export function alleyMap({ shops, course, mains, lv, head, mainCls = "", isFull = () => false, waits = {}, pick = false }) {
  const li = Math.max(0, LANGS.findIndex(([k]) => k === L));
  const on = new Set(course.map((s) => s.id));
  // 보기 높이: 코스 가게·걷는 길 가장 아래 + 22(번호 동그라미 12 + 여유), 기본보다 아래일 때만 늘림
  let low = 0;
  course.forEach((s, i) => { const q = M.shops[s.id], d = route(i ? course[i - 1].id : "@", s.id); if (q && !q.out) low = Math.max(low, q.y); if (d) low = Math.max(low, Math.min(H, lowY(d))); });
  VH = low > H0 - 22 ? Math.min(H, Math.ceil(low + 22)) : H0;
  // 막힌 곳: 출처 칸(왼쪽 아래 「© OpenStreetMap」, 폭 320px 폰까지 넉넉히), 역, 네모·점·번호(꼬리 포함)
  const marks = [], obs = [{ l: 0, r: 162, t: VH - 28, b: VH }];
  const [sx, sy] = M.sta;
  obs.push(sq(sx, sy, 10));
  for (const s of mains) { const q = M.main[s.name]; if (q) { marks.push(`<rect class="sq" x="${q[0] - 5}" y="${q[1] - 5}" width="10" height="10" rx="2"/>`); obs.push(sq(q[0], q[1], 6.5)); } }
  let ring = false;
  for (const s of shops) {
    const q = M.shops[s.id];
    if (!q || on.has(s.id)) continue;
    const full = isFull(s), k = full ? "k4" : KIND[s.status] || "k2";
    ring ||= full;
    if (q.out || q.y > VH - 8) continue; // 이 보기 아래(남쪽)는 그리지 않음: 그 걷는 분이 코스 카드의 분과 섞여 헷갈림
    const qx = clamp(q.x, 8, W - 8); // 오른쪽 끝 가게 점이 잘리지 않게
    const da = `data-act="shop" data-id="${esc(s.id)}"`; // 점을 누르면 가게 판(사진·메뉴·코스에 넣기)
    if (full) marks.push(`<circle class="ring" ${da} cx="${qx}" cy="${q.y}" r="6"/>`);
    else if (s.status === "만석") marks.push(`<path class="x" ${da} d="M${qx - 5},${q.y - 5}l10,10m0,-10l-10,10"/>`);
    else marks.push(`<circle class="dt ${k}" ${da} cx="${qx}" cy="${q.y}" r="6.5"/>`);
    obs.push({ l: qx - 16, r: qx + 16, t: q.y - 10, b: q.y + 10 }); // 점 둘레 여유(옆으로 더): 같은 줄 글씨 바로 앞에 붙으면 글머리처럼 읽힘
  }
  const routes = [], nums = [], put = [];
  course.forEach((s, i) => {
    const q = M.shops[s.id], key = (i ? course[i - 1].id : "@") + ">" + s.id, rd = route(i ? course[i - 1].id : "@", s.id);
    if (rd) { routes.push(`<path class="rt" d="${rd}"/>`); along(rd, obs); }
    if (!q) return;
    const k = KIND[s.status] || "k2";
    let x = clamp(q.x, 14, W - 14), y = q.y; // 번호 동그라미(반지름 12)가 지도 끝에 잘리지 않게 안쪽으로
    if (q.out) {
      const e = M.exit[key];
      if (!e) return;
      // 지도 밖 가게: 가장자리 안쪽 번호 동그라미에 나가는 쪽을 가리키는 꼬리(동그라미가 꼬리 밑동을 덮음)
      [x, y] = inset(e, 32, 32); // 가장자리에서 32 들여 꼬리(28)까지 지도 안에 보이게
      const r = (e[2] * Math.PI) / 180;
      nums.push(`<path class="tip ${k}" d="M3,-11L28,0L3,11Z" transform="translate(${x} ${y}) rotate(${e[2]})"/>`);
      obs.push(sq(x + Math.cos(r) * 19, y + Math.sin(r) * 19, 9));
    }
    // 바로 붙은 두 가게(#121 가게 넓히기 뒤 1차·2차가 이웃 건물일 때): 뒤 번호 동그라미를 앞 동그라미에서 27 떨어지게 비켜 두고 실제 자리까지 짧은 선
    const near = !q.out && put.find(([px, py]) => Math.hypot(x - px, y - py) < 27);
    if (near) {
      const [px, py] = near, dx = x - px, dy = y - py, dd = Math.hypot(dx, dy) || 1, ux = dd > 1 ? dx / dd : 0.8, uy = dd > 1 ? dy / dd : -0.6;
      const nx = clamp(px + ux * 27, 14, W - 14), ny = clamp(py + uy * 27, 14, VH - 14);
      nums.push(`<path class="ld" d="M${f1(x)},${f1(y)}L${f1(nx)},${f1(ny)}"/><circle class="lp ${k}" cx="${f1(x)}" cy="${f1(y)}" r="3.5"/>`);
      [x, y] = [nx, ny];
    }
    put.push([x, y]);
    nums.push(`<circle class="nb ${k}" cx="${f1(x)}" cy="${f1(y)}" r="12"/><text class="num" x="${f1(x)}" y="${f1(y + 5.5)}" text-anchor="middle">${i + 1}</text>`);
    obs.push(sq(x, y, 13.5));
  });
  // 글씨 자리: 역 이름 → 길 이름(빈자리가 없으면 그 길 이름은 뺌)
  const sta = t("mapSta");
  // 역 이름: 오른쪽 아래(큰길 띠·역에서 나가는 걷는 길 아래)부터, 다음 오른쪽 위, 왼쪽 아래·위
  const staAt = place(sta, 800, [[sx + 12, sy + 26, 0, "start"], [W - 4, sy + 26, 0, "end"], [sx + 12, sy - 11, 0, "start"], [sx + 12, sy + 40, 0, "start"], [sx - 12, sy + 30, 0, "end"],
    [sx - 12, sy - 11, 0, "end"], [sx + 12, sy - 25, 0, "start"], [sx - 12, sy + 44, 0, "end"], [sx - 12, sy - 25, 0, "end"],
    [sx + 22, sy + 54, 0, "start"], [sx - 22, sy + 54, 0, "end"], [sx + 22, sy - 39, 0, "start"], [sx - 22, sy - 39, 0, "end"], [sx + 40, sy + 26, 0, "start"], [sx - 40, sy + 30, 0, "end"]], obs, true);
  // 길 이름은 역 이름에서 10 떨어지게(두 줄 이름처럼 쌓이지 않게)
  const sb = obs[obs.length - 1];
  obs.push({ l: sb.l - 10, r: sb.r + 10, t: sb.t - 10, b: sb.b + 10 });
  // 길 이름끼리도 8 떨어지게(위아래로 붙으면 두 줄 이름 하나처럼 읽힘)
  const roads = M.labels.map((r) => {
    const n = r.n[li] || r.n[1], at = place(n, 700, r.c, obs, false);
    if (!at) return "";
    const b = obs[obs.length - 1];
    obs.push({ l: b.l - 8, r: b.r + 8, t: b.t - 8, b: b.b + 8 });
    return text(at, n, "rd");
  });
  const o = [base(), `<path class="band b${lv || 0}" d="${M.band}"/>`, ...routes, ...roads, ...marks, `<circle class="stn" cx="${sx}" cy="${sy}" r="8"/>`, text(staAt, sta, "sta"), ...nums];
  const aria = `${t("mapH")}: ${sta} → ${course.map((s, i) => `${i + 1} ${v(s.name)}`).join(" → ")}`;
  const lg = [
    `<span><i class="k1"></i>${esc(v("자리 있음"))}</span>`, `<span><i class="k2"></i>${esc(v("자리 몇 개 남음"))}</span>`, `<span class="lx"><b class="kx" aria-hidden="true">✕</b>${esc(v("만석"))}</span>`,
    ring ? `<span><i class="kr"></i>${esc(t("fullBy"))}</span>` : "",
    mains.length ? `<span><i class="ksq"></i>${esc(t("mapBig"))}</span>` : "",
    course.length ? `<span><i class="kln"></i>${esc(t("mapWalk"))}</span>` : "",
    `<a class="osl" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>`, // 작은 지도(.mtop)에서만 보임(index.html)
  ].join("");
  // 네이버 지도용 자료(그림 좌표 → 위경도): 코스 번호·걷는 길·다른 골목 가게·큰길 가게·붐빔 띠
  // 가게 점을 누르거나(폰) 커서를 올리면(PC) 뜨는 간략 정보(12/17 15:04 기획자 지시): 이름·메뉴·역에서 걷는 분·빈자리, 네이버 지도 검색은 원래 한글 이름으로
  const stTx = { k1: v("자리 있음"), k2: v("자리 몇 개 남음"), k4: t("fullNow"), x: t("fullNow"), ring: t("fullBy") };
  // id·c(코스 몇 차)·w(원격 줄서기 받는 큰길 가게): 카드 단추(코스에 넣기·자세히·줄서기)
  const inf = (s, k, st, x = {}) => ({ id: s.id, ...x, n: v(s.name), q: s.name, a: [v(s.sig || s.menu || ""), s.walk ? t("walkStn", s.walk) : ""].filter(Boolean).join(" · "), b: st ?? (k !== "x" && k !== "k4" && k !== "ring" && s.seats > 0 ? t("nvSeat", s.seats) : stTx[k] || ""), k }); // 빈자리 수가 있으면 「빈자리 n석」만(색이 많음·조금을 말함)
  const nv = {
    // 12/17 15:01 기획자 지시: 그림 지도는 같은 길 점에 몰린 가게를 좌우로 벌려 그리지만(최대 약 140m), 네이버 지도에는 가게 실제 좌표(shops.json ll)를 씀
    c: course.map((s, i) => { const q = M.shops[s.id]; return q && !q.out ? [...RL(s, [q.x, q.y]), i + 1, KIND[s.status] || "k2", v(s.name), inf(s, isFull(s) ? "ring" : KIND[s.status] || "k2", undefined, { c: i + 1 })] : null; }).filter(Boolean),
    // 걷는 길: 길 그물의 가장 가까운 점까지 찾은 길에 앞 가게·이 가게 실제 자리를 이어 선이 핀에 닿게
    r: course.map((s, i) => route(i ? course[i - 1].id : "@", s.id)).filter(Boolean).map((d) => pts(d).map(ll)),
    // 길 그물이 닿지 않는 골목 안 가게: 길 끝 점 ↔ 가게 실제 자리를 지도 앱 길찾기처럼 점선으로(직선이 건물을 지나므로 실선으로 안 그림)
    k: course.flatMap((s, i) => { const d = route(i ? course[i - 1].id : "@", s.id); if (!d) return []; const p = pts(d).map(ll), o = []; if (i && course[i - 1].ll) o.push([course[i - 1].ll, p[0]]); if (s.ll) o.push([p[p.length - 1], s.ll]); return o; }),
    o: shops.filter((s) => M.shops[s.id] && !on.has(s.id)).map((s) => { const q = M.shops[s.id], k = isFull(s) ? "ring" : s.status === "만석" ? "x" : KIND[s.status] || "k2"; return [...RL(s, [q.x, q.y]), k, inf(s, k)]; }),
    m: mains.filter((s) => M.main[s.name]).map((s) => { const w = s.join && waits[s.id], lab = w ? t("wTeams", w.n) : t("mapWait"); return [...RL(s, M.main[s.name]), lab, w ? "j" : "", inf(s, w ? "j" : "w", lab, { m: 1, w: w ? 1 : 0 })]; }),
    pick: !!pick,
    lv: lv || 0,
    tx: { sta: t("mapSta"), st: t("mapStart"), wait: t("mapWait"), crowd: t("mapCrowd"), me: t("mapMe"), far: t("mapFar", "\u0000"), noloc: t("mapNoLoc"), app: t("mapApp"), big: t("mapZoom"), close: t("mapZoomX") },
  };
  // 손님 첫 화면 위 작은 지도(.mtop, 높이 122~146px로 위만 보임)는 역·코스 가게 가장 위에서 18 위부터 보이게 그림을 올림(실제 가게는 역 아래 남쪽이라 번호가 잘렸음, 12/17)
  const fy = Math.max(0, Math.min(M.sta[1], ...course.map((s) => M.shops[s.id]).filter((q) => q && !q.out).map((q) => q.y)) - 18);
  return `<figure class="amap" data-nv="${esc(JSON.stringify(nv))}"><p class="${mainCls ? mainCls + " " : ""}mh"><i class="sw b${lv || 0}" aria-hidden="true"></i><span>${head}</span></p>
    <div class="mw" style="--fy:${f1((fy / W) * 100)}%"><svg viewBox="0 0 ${W} ${VH}" role="img" aria-label="${esc(aria)}">${o.join("")}</svg><a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></div>
    <figcaption class="mlg">${lg}</figcaption></figure>`;
}

// ---------- 네이버 지도(12/16 기획자 지시) ----------
// https 페이지에서만 네이버 지도 v3를 불러 그림 지도 자리에 넣음, 못 뜨면(인증 실패·끊김·http 시험) 위 그림 지도가 그대로 보임
// 손님 화면은 몇 초마다 통째로 다시 그려서, 지도 하나를 만들어 두고 다시 그릴 때마다 새 자리에 옮겨 끼움(깜빡임·지도 불러오기 횟수 줄임)
const LAT0 = 37.5665, LON0 = 126.9918, WM = 640, MLAT = 111000, MLON = 111000 * Math.cos((LAT0 * Math.PI) / 180); // tools/골목지도_넣기.py와 같은 값
function ll([x, y]) { return [+(LAT0 - ((y - H0 / 2) * WM) / W / MLAT).toFixed(7), +(LON0 + ((x - W / 2) * WM) / W / MLON).toFixed(7)]; }
const RL = (s, xy) => (Array.isArray(s.ll) && s.ll.length === 2 ? s.ll : ll(xy)); // 가게 실제 위경도, 없으면 그림 좌표에서 셈
function pts(d) { const n = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; }
const BAND = (() => { const segs = (M.band || "").split("M").filter(Boolean).map((s) => pts(s).map(ll)); return segs; })();
const COL = { k1: "#2DD4BF", k2: "#FDE047", k4: "#F472B6" }, LVC = ["#B0B6C8", "#2DD4BF", "#FDE047", "#F472B6", "#D61F69"];
const NV = { box: null, map: null, key: "", ov: [] };
// 인증이 안 되면 손님 지도도 그림 지도로 되돌림(불러오기는 nvbase.js가 진행판·소개 영상 지도와 함께 맡음)
onNvBad(() => { document.querySelectorAll(".amap.nv").forEach((f) => f.classList.remove("nv")); NV.box?.remove(); });
const STA_LL = [37.5665156, 126.9926181];
// 네이버 지도 걷기 길찾기(12/17 PC에서 앱 주소는 길이 안 그려짐): 역 → (1차) → 2차
//   웹: map.naver.com/p/directions/{경도,위도,이름,,}/{도착}/{경유 또는 -}/walk, 12/17 실제로 열어 출발·경유·도착과 걷는 길이 그려지는 것을 확인(폰 웹은 네이버 빠른길찾기 도보로 넘어감)
//   앱: nmap://route/walk(네이버 지도 URL Scheme, appname 필수), 안드로이드는 intent 주소 + 앱이 없으면 웹(browser_fallback_url), 아이폰은 앱을 열어 보고 1.5초 안에 안 넘어가면 웹
export function nvRoute(stops) {
  const ps = (stops || []).filter((s) => Array.isArray(s.ll) && s.ll.length === 2).map((s) => ({ lat: s.ll[0], lng: s.ll[1], name: s.name || "" }));
  if (!ps.length) return null;
  const st = { lat: STA_LL[0], lng: STA_LL[1], name: "을지로3가역" }, goal = ps[ps.length - 1], via = ps.length > 1 ? ps[0] : null;
  const seg = (x) => `${x.lng},${x.lat},${encodeURIComponent(x.name)},,`;
  const web = `https://map.naver.com/p/directions/${seg(st)}/${seg(goal)}/${via ? seg(via) : "-"}/walk`;
  const q = new URLSearchParams({ slat: st.lat, slng: st.lng, sname: st.name, dlat: goal.lat, dlng: goal.lng, dname: goal.name });
  if (via) { q.set("v1lat", via.lat); q.set("v1lng", via.lng); q.set("v1name", via.name); }
  q.set("appname", location.origin);
  const intent = `intent://route/walk?${q}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(web)};end`;
  return { web, app: "nmap://route/walk?" + q, intent };
}
const nvPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
export function nvOpen(r) {
  if (!r) return;
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) { location.href = r.intent; return; }
  if (/iPhone|iPad|iPod/i.test(ua)) {
    const tm = setTimeout(() => { if (!document.hidden) location.href = r.web; }, 1500);
    const stop = () => { if (document.hidden) clearTimeout(tm); };
    document.addEventListener("visibilitychange", stop, { once: true });
    addEventListener("pagehide", () => clearTimeout(tm), { once: true });
    location.href = r.app;
    return;
  }
  open(r.web, "_blank", "noopener");
}
// 길찾기 단추(<a data-nvweb>)는 웹 주소를 걸어 두고(PC는 그대로 새 창), 폰에서만 앱 먼저 열기로 바꿈
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[data-nvweb]");
  if (!a || !nvPhone()) return;
  e.preventDefault();
  nvOpen({ web: a.href, app: a.dataset.nvapp, intent: a.dataset.nvint });
}, true);
export const nvAttrs = (r) => (r ? `href="${r.web.replace(/"/g, "&quot;")}" target="_blank" rel="noopener" data-nvweb="1" data-nvapp="${r.app.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" data-nvint="${r.intent.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"` : "");
// 이름표 HTML(꾸밈은 index.html .nvp 등): 크기를 모르는 글씨 이름표는 점 하나 크기로 두고 CSS로 점 위에 세움
const tag = (cls, inner) => ({ content: `<div class="${cls}">${inner}</div>`, size: new window.naver.maps.Size(1, 1), anchor: new window.naver.maps.Point(0, 0) });
function nvDraw(nm, d) {
  NV.ov.forEach((o) => o.setMap(null)); NV.ov = [];
  NV.d = d; NV.hov = [];
  const P = ([a, b]) => new nm.LatLng(a, b), map = NV.map, add = (o) => NV.ov.push(o);
  const mk = (p, icon, z, info) => {
    if (info) { NV.hov.push([p, info]); icon.content = icon.content.replace("<div ", `<div data-i="${NV.hov.length - 1}" `); }
    const m = new nm.Marker({ map, position: P(p), clickable: !!info, zIndex: z, icon }); add(m);
    if (info) { const i = NV.hov.length - 1; nm.Event.addListener(m, "click", () => nvInfo(nm, p, info, true, i)); }
  };
  nvInfoHide();
  // 붐빔 예상 큰길: 옅은 붉은 띠와 「붐빔 예상」 이름표 하나(가장 긴 토막 가운데)
  const col = LVC[d.lv] || LVC[0];
  for (const seg of BAND) if (seg.length > 1) add(new nm.Polyline({ map, path: seg.map(P), strokeColor: col, strokeOpacity: 0.32, strokeWeight: 16, strokeLineCap: "round", strokeLineJoin: "round" }));
  // 이름표 자리: 을지로(동서로 난 띠) 위 점들 중 역에서 동쪽 170m에 가까운 순, 핀과 겹치지 않는 첫 자리는 nvTidy가 고름
  const m170 = (p) => Math.abs((p[1] - STA_LL[1]) * 88200 - 170) + Math.abs(p[0] - STA_LL[0]) * 111000 * 3;
  const cps = BAND.flat().sort((x, y) => m170(x) - m170(y)).filter((p, i, a) => a.findIndex((q) => Math.hypot((q[0] - p[0]) * 111000, (q[1] - p[1]) * 88200) < 25) === i).slice(0, 40);
  NV.crowd = d.lv >= 2 && cps.length ? { m: null, cps } : null;
  if (NV.crowd) { mk(cps[0], tag("nvc", `<i style="background:${col}"></i>${esc(d.tx.crowd)}`), 15); NV.crowd.m = NV.ov[NV.ov.length - 1]; }
  // 걷는 길: 길찾기 앱처럼 흰 테두리 + 파란 선
  for (const r of d.r) {
    add(new nm.Polyline({ map, path: r.map(P), strokeColor: "#FFFFFF", strokeWeight: 10, strokeLineCap: "round", strokeLineJoin: "round", zIndex: 4 }));
    add(new nm.Polyline({ map, path: r.map(P), strokeColor: "#2F6BFF", strokeWeight: 6, strokeLineCap: "round", strokeLineJoin: "round", zIndex: 5 }));
  }
  for (const [a, b] of d.k || []) if (Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 88200) > 4) add(new nm.Polyline({ map, path: [P(a), P(b)], strokeColor: "#7FA6FF", strokeWeight: 4, strokeStyle: "shortdot", strokeLineCap: "round", zIndex: 5 }));
  // 큰길 가게(참여 안 함): 「웨이팅 예상」
  for (const [a, b, lab, k, info] of d.m) mk([a, b], tag(k ? "nvw j" : "nvw", `<i></i>${esc(lab)}`), k ? 19 : 18, info);
  // 다른 골목 가게: 빈자리 색 점(만석은 회색 ✕, 오는 손님으로 참은 빈 고리)
  for (const [a, b, k, info] of d.o) mk([a, b], tag(`nvd ${k}`, k === "x" ? "✕" : ""), 20, info);
  // 출발(역)과 코스 가게: 번호·이름 핀
  mk(STA_LL, tag("nvs", `<b>${esc(d.tx.st)}</b><span>${esc(d.tx.sta)}</span>`), 30);
  for (const [a, b, n, k, name, info] of d.c) mk([a, b], tag("nvp", `<b class="${k}">${n}</b><span>${esc(name || "")}</span>`), 49 - n, info); // 가까운 두 코스 가게는 1차 번호가 위에
  if (NV.me) NV.me.setMap(map);
  nvFit(nm);
  requestAnimationFrame(() => requestAnimationFrame(nvTidy));
  // 폰에서는 네이버 지도 앱 걷기 길찾기로 이어 줌(앱 길찾기 주소: nmap://route/walk, 2곳이면 1차를 거쳐 감)
  if (NV.app) {
    const c = d.c, last = c[c.length - 1];
    if (!last) { NV.app.hidden = true; return; }
    const r = nvRoute(c.map((x) => ({ ll: [x[0], x[1]], name: x[4] || "" })));
    NV.app.href = r.web; NV.app.target = "_blank"; NV.app.rel = "noopener"; NV.app.dataset.nvweb = "1"; NV.app.dataset.nvapp = r.app; NV.app.dataset.nvint = r.intent;
    NV.app.textContent = d.tx.app; NV.app.hidden = false;
  }
}
// 가게 정보 카드: 지도 칸 안에 점 위로(위가 좁으면 아래로) 띄움, 누르면 고정(지도 빈 곳을 누르거나 옮기면 닫힘), 커서만 올렸으면 떼면 닫힘
function nvInfoHide() { NV.infoPin = false; if (NV.info) NV.info.hidden = true; }
function nvInfo(nm, p, f, pin, i) {
  const box = NV.box; if (!box || !NV.map) return;
  if (!NV.info) { NV.info = document.createElement("div"); NV.info.className = "nvi"; box.appendChild(NV.info); }
  const e = NV.info, url = "https://map.naver.com/p/search/" + encodeURIComponent(f.q), id = esc(f.id || "");
  // 단추(12/17 #127 가게 점에서 바로 코스에 넣기): 골목 가게는 1차·2차로 넣기(코스 고르는 화면에서만, 만석·오는 손님으로 참은 뺌) + 자세히(사진·메뉴 판), 원격 줄서기 큰길 가게는 줄서기
  const full = ["x", "k4", "ring"].includes(f.k), add = (i) => `<button type="button" class="${i === 1 ? "pri" : ""}" data-act="pick" data-id="${id}" data-slot="${i - 1}">${esc(t("nvAdd", i))}</button>`;
  const act = !f.id ? "" : f.m ? (f.w ? `<p class="nva"><button type="button" class="pri" data-act="wjoin" data-id="${id}">${esc(t("wJoin"))}</button></p>` : "")
    : f.c ? `<p class="nin">${esc(t("nvIn", f.c))}</p>` : NV.d?.pick && !full ? `<p class="nva">${add(1)}${add(2)}</p>` : "";
  const more = f.id && !f.m ? `<button type="button" class="nvm2" data-act="shop" data-id="${id}">${esc(t("nvMore"))} ›</button>` : "";
  // PC 커서만 올렸을 때(12/17 22:42 지적 「안내 창이 너무 커서 지도를 다 가림」): 이름과 빈자리·웨이팅 한 줄만 작게, 누르면(pin) 설명·단추가 있는 큰 카드
  const keep = pin || (NV.infoPin && e.dataset.q === f.q);
  e.innerHTML = keep ? `<b>${esc(f.n)}</b>${f.a ? `<p>${esc(f.a)}</p>` : ""}${f.b ? `<p class="nst ${f.k}">${esc(f.b)}</p>` : ""}${act}<p class="nvl">${more}<a href="${url}" target="_blank" rel="noopener">${esc(t(more ? "nvMap" : "nvOpen"))} ›</a></p>`
    : `<b>${esc(f.n)}</b>${f.b ? `<p class="nst ${f.k}">${esc(f.b)}</p>` : ""}`;
  e.classList.toggle("sm", !keep);
  e.hidden = false; NV.infoPin = keep; e.dataset.q = f.q; e.dataset.at = i ?? "";
  // 자리: 화면에 그려진 핀 점(번호 동그라미·색 점)에서 재고, 없으면 지도 좌표로 셈. 카드는 점을 덮지 않게 위(모자라면 아래)에 둠
  const B = box.getBoundingClientRect(), pe = i == null ? null : box.querySelector(`[data-i="${i}"]`), dr = pe && (pe.querySelector("b, i") || pe).getBoundingClientRect();
  let x, top, bot;
  if (dr && dr.width) { x = dr.left + dr.width / 2 - B.left; top = dr.top - B.top; bot = dr.bottom - B.top; }
  else { const pj = NV.map.getProjection(), oc = pj.fromCoordToOffset(NV.map.getCenter()), o = pj.fromCoordToOffset(new nm.LatLng(p[0], p[1])); x = B.width / 2 + o.x - oc.x; top = bot = B.height / 2 + o.y - oc.y; }
  const w = e.offsetWidth, h = e.offsetHeight;
  e.style.left = Math.max(8, Math.min(B.width - w - 8, x - w / 2)) + "px";
  const gap = keep ? 10 : 6; // 작은 카드는 핀에 더 붙임
  e.style.top = (top - h - gap > 8 ? top - h - gap : Math.min(B.height - h - 8, bot + gap)) + "px";
}
// 이름표가 겹치면 덜 중요한 것을 줄임: 코스 핀·출발 > 웨이팅 예상(겹치면 글씨 없이 주황 네모) > 붐빔 예상(빈 자리를 찾아 옮기고, 없으면 숨김)
function nvTidy() {
  const box = NV.box, nm = window.naver?.maps; if (!box || !nm) return;
  const q = (s) => [...box.querySelectorAll(s)], R = (e) => e.getBoundingClientRect();
  q(".nvw.sm").forEach((e) => e.classList.remove("sm"));
  const hit = (r, ks) => ks.some((k) => r.left < k.right + 4 && r.right > k.left - 4 && r.top < k.bottom + 4 && r.bottom > k.top - 4);
  // 코스·출발 이름(12/17 15:01): 동그라미 오른쪽이 기본, 다른 동그라미·앞 이름·지도 칸 끝과 겹치면 왼쪽으로, 그래도 겹치면 코스 가게는 이름을 숨기고 번호만(크게 보기에서 보임)
  const B0 = R(box), edge = (r) => r.left < B0.left + 2 || r.right > B0.right - 2 || r.top < B0.top + 2 || r.bottom > B0.bottom - 2;
  const labs = q(".nvs, .nvp"), dot = (x) => { if (x.classList.contains("nvp")) return R(x.querySelector("b")); const r = R(x), l = x.classList.contains("l") ? r.right - 16 : r.left; return { left: l, right: l + 16, top: r.top + r.height / 2 - 8, bottom: r.top + r.height / 2 + 8 }; };
  labs.forEach((x) => x.classList.remove("l", "nn"));
  const dots = labs.map(dot), used = q(".nvloc, .nvbig, .nvapp:not([hidden])").map(R);
  const nameBox = (x) => { const r = R(x), c = dot(x); return x.classList.contains("l") ? { left: r.left, right: c.left, top: r.top, bottom: r.bottom } : { left: c.right, right: r.right, top: r.top, bottom: r.bottom }; };
  const bad = (x, i) => { const r = nameBox(x); return edge(r) || hit(r, used) || hit(r, dots.filter((_, j) => j !== i)); };
  labs.forEach((x, i) => {
    if (bad(x, i)) { x.classList.add("l"); if (bad(x, i)) { x.classList.remove("l"); if (x.classList.contains("nvp")) x.classList.add("nn"); } }
    if (!x.classList.contains("nn")) used.push(nameBox(x));
  });
  const keep = q(".nvp, .nvs, .nvloc, .nvbig, .nvapp:not([hidden])").map(R), ws = q(".nvw").map(R);
  // 붐빔 예상: 띠 위 후보 자리를 차례로 대어 봄, 핀·웨이팅과 안 겹치는 자리가 먼저, 없으면 핀만 피한 자리(그 자리 웨이팅은 아래에서 네모로 줄어듦), 그것도 없으면 숨김
  const c = NV.crowd, e = box.querySelector(".nvc");
  if (c && e) {
    e.classList.remove("hide");
    const B = R(box), r0 = R(e), w = r0.width, h = r0.height, pj = NV.map.getProjection();
    // 화면 자리 = 지도 칸 가운데 + (후보 점 - 지도 가운데 점), 지도를 옮긴 뒤에도 맞음
    const oc = pj.fromCoordToOffset(NV.map.getCenter()), cx = B.left + B.width / 2, cy = B.top + B.height / 2;
    const rect = ([a, b]) => { const o = pj.fromCoordToOffset(new nm.LatLng(a, b)), x = cx + o.x - oc.x - w / 2, y = cy + o.y - oc.y - h / 2; return { left: x, right: x + w, top: y, bottom: y + h }; };
    const inside = (r) => r.left > B.left + 4 && r.right < B.right - 4 && r.top > B.top + 4 && r.bottom < B.bottom - 4;
    const at = c.cps.find((p) => { const r = rect(p); return inside(r) && !hit(r, keep) && !hit(r, ws); }) || c.cps.find((p) => { const r = rect(p); return inside(r) && !hit(r, keep); });
    if (at) { c.m.setPosition(new nm.LatLng(at[0], at[1])); keep.push(R(box.querySelector(".nvc"))); }
    else e.classList.add("hide");
  }
  // 웨이팅 예상: 핀·붐빔 예상·앞의 웨이팅과 겹치면 글씨 없이 주황 네모로
  const Bx = R(box), out = (r) => r.left < Bx.left + 2 || r.right > Bx.right - 2 || r.top < Bx.top + 2 || r.bottom > Bx.bottom - 2;
  for (const x of q(".nvw")) { const r = R(x); if (hit(r, keep) || out(r)) x.classList.add("sm"); keep.push(R(x)); }
}
// 코스(역·가게·걷는 길)와, 가까이 있으면 내 위치까지 한 화면에
function nvFit(nm) {
  const d = NV.d; if (!d) return;
  const all = [STA_LL, ...d.c.map(([a, b]) => [a, b]), ...d.r.flat()];
  if (NV.mePos && NV.meNear) all.push(NV.mePos);
  NV.map.fitBounds(all.map(([a, b]) => new nm.LatLng(a, b)), NV.big ? { top: 80, right: 70, bottom: 60, left: 50, maxZoom: 18 } : { top: 56, right: 40, bottom: 52, left: 40, maxZoom: 18 });
}
// 내 위치: 휴대폰 위치를 받아 파란 점, 지도 범위(역에서 2km) 밖이면 거리만 알림
function nvLocate(nm) {
  const say = (m) => { NV.msg.textContent = m; NV.msg.hidden = false; clearTimeout(NV.msgT); NV.msgT = setTimeout(() => (NV.msg.hidden = true), 4500); };
  if (!navigator.geolocation) return say(NV.d?.tx.noloc || "");
  navigator.geolocation.getCurrentPosition((g) => {
    const p = [g.coords.latitude, g.coords.longitude], km = Math.hypot((p[0] - STA_LL[0]) * 111, (p[1] - STA_LL[1]) * 88.2);
    NV.me ||= new nm.Marker({ clickable: false, zIndex: 50, icon: tag("nvme", "") });
    NV.me.setPosition(new nm.LatLng(p[0], p[1])); NV.me.setMap(NV.map);
    NV.mePos = p; NV.meNear = km <= 2;
    if (!NV.meNear) say((NV.d?.tx.far || "").replace("\u0000", km.toFixed(1)));
    else nvFit(nm);
  }, () => say(NV.d?.tx.noloc || ""), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
}
// 크게 보기: 지도 칸을 화면 가득 펼치고 확대·축소 단추를 켬(두 손가락 확대·끌어 옮기기는 늘 됨), 닫기·Esc로 돌아옴
function nvBigLabel() {
  const bt = NV.box?.querySelector(".nvbig"); if (!bt || !NV.tx) return;
  bt.querySelector("b").textContent = NV.big ? NV.tx.close : NV.tx.big; bt.setAttribute("aria-expanded", NV.big ? "true" : "false");
}
function nvBig(nm, on) {
  NV.big = on; nvInfoHide();
  // 펼칠 때는 지도 상자를 body로 옮김(손님 화면이 몇 초마다 다시 그려져도 손가락 확대가 끊기지 않게), 닫으면 지금 화면의 지도 칸으로
  if (on) document.body.appendChild(NV.box);
  else { const mw = nvFig()?.querySelector(".mw"); if (mw) mw.appendChild(NV.box); else NV.box.remove(); }
  NV.box.classList.toggle("big", on); document.documentElement.classList.toggle("nvlock", on);
  NV.map.setOptions({ zoomControl: on, zoomControlOptions: { position: nm.Position.RIGHT_CENTER, style: nm.ZoomControlStyle.SMALL }, scrollWheel: on });
  nvBigLabel();
  NV.map.autoResize(); nvFit(nm);
  requestAnimationFrame(() => requestAnimationFrame(nvTidy));
}
// 손님 화면을 그린 뒤 부름: 그 화면에 골목 지도가 있으면 네이버 지도를 끼움(위에 열린 칸 「가는 길」 지도가 있으면 그쪽, 12/17)
const nvFig = () => document.querySelector("#layer .amap[data-nv]") || document.querySelector(".amap[data-nv]");
export function nvMount() {
  if (NVS.bad || location.protocol !== "https:" || !nvFig()) return;
  nvLoad().then((nm) => {
    const fig = nvFig();
    if (!fig || NVS.bad) return;
    const mw = fig.querySelector(".mw");
    fig.classList.add("nv"); // 지도 칸을 먼저 펼친 뒤 지도를 만들거나 범위를 맞춤(접힌 칸에서는 크기가 0)
    if (!NV.box) {
      // 상자(.nvb) 안에 지도 칸·내 위치 단추·앱 길찾기·알림 한 줄
      NV.box = document.createElement("div"); NV.box.className = "nvb";
      NV.box.innerHTML = `<div class="nvm nvwait"></div><button type="button" class="nvloc"><span aria-hidden="true"></span></button><a class="nvapp" hidden></a><button type="button" class="nvbig" aria-expanded="false"><span aria-hidden="true"></span><b></b></button><p class="nvt" role="status" hidden></p>`;
      mw.appendChild(NV.box);
      NV.msg = NV.box.querySelector(".nvt"); NV.app = /Android|iPhone|iPad/i.test(navigator.userAgent) ? NV.box.querySelector(".nvapp") : null;
      NV.map = new nm.Map(NV.box.querySelector(".nvm"), { gl: true, customStyleId: NV_STYLE, center: new nm.LatLng(STA_LL[0], STA_LL[1]), zoom: 17, scaleControl: false, mapDataControl: false, zoomControl: false, scrollWheel: false, keyboardShortcuts: false, disableDoubleClickZoom: true, maxZoom: 19, minZoom: 12 });
      nvDarkCheck(NV.map, NV.box.querySelector(".nvm"));
      NV.box.querySelector(".nvloc").addEventListener("click", () => nvLocate(nm));
      NV.box.querySelector(".nvbig").addEventListener("click", () => nvBig(nm, !NV.big));
      NV.box.addEventListener("click", (e) => { if (e.target.closest?.(".nvi [data-act]")) { nvInfoHide(); if (NV.big) nvBig(nm, false); } }); // 문서 누르기(visitor.js act)보다 먼저 돎
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && NV.big) nvBig(nm, false); });
      for (const ev of ["click", "dragstart", "zoom_changed"]) nm.Event.addListener(NV.map, ev, nvInfoHide); // 가게 정보 카드: 지도 빈 곳을 누르거나 옮기면 닫힘
      nm.Event.addListener(NV.map, "idle", () => setTimeout(nvTidy, 80)); // 지도가 멈추고 핀 자리가 다 옮겨진 뒤
      // PC 커서 올리기(12/17 15:04): 네이버 Marker의 mouseover는 다시 그릴 때 빠지기도 해서, 핀 DOM(data-i)에 직접 건 사건으로 카드를 띄움
      NV.box.addEventListener("pointerover", (e) => { if (e.pointerType !== "mouse") return; const el = e.target.closest?.("[data-i]"), h = el && NV.hov[+el.dataset.i]; if (h) nvInfo(nm, h[0], h[1], false, +el.dataset.i); });
      NV.box.addEventListener("pointerout", (e) => { if (e.pointerType !== "mouse" || NV.infoPin) return; const el = e.target.closest?.("[data-i]"), inCard = NV.info && NV.info.contains(e.target), to = e.relatedTarget; // 핀에서 카드로(링크 누르러) 옮기면 그대로 둠
        if ((el && !el.contains(to) || inCard && !NV.info.contains(to)) && !(NV.info && NV.info.contains(to)) && !to?.closest?.(`[data-i="${NV.info?.dataset.at}"]`)) nvInfoHide(); });
    } else if (!NV.big && NV.box.parentNode !== mw) mw.appendChild(NV.box); // 크게 보는 동안은 body에 둠
    const lb = NV.box.querySelector(".nvloc"), tx = JSON.parse(fig.dataset.nv).tx;
    lb.setAttribute("aria-label", tx.me); lb.title = tx.me;
    NV.tx = tx; nvBigLabel();
    NV.map.autoResize();
    const key = fig.dataset.nv;
    if (key !== NV.key) { NV.key = key; nvDraw(nm, JSON.parse(key)); }
  }).catch(() => {});
}
