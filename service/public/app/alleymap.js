// 손님 앱 「오늘 밤 코스」 맨 위 골목 지도(구성안 B, 기획자 12/10 지시)
// 바탕: 을지로3가역 둘레 실제 길·건물(오픈스트리트맵 기여자, ODbL), 미리 셈한 자료는 alleymap_data.js(tools/골목지도_넣기.py가 만듦)
// 그 위: 큰길 붐빔 띠(다음 시각 동네 예보 단계 색), 큰길 가게 회색 네모(빈자리 모름), 골목 가게 상태(여유·보통 점, 만석 ✕, 오는 손님으로 참 빈 고리),
//        고른 코스 번호와 역에서 걷는 실제 길(점선), 지도 밖 가게는 가장자리 화살표(코스면 번호, 아니면 걷는 분)
// 글씨(역 이름·걷는 분·길 이름)는 언어마다 폭이 달라 그 폭을 재서 표시·다른 글씨·출처 칸·지도 밖과 겹치지 않는 첫 후보 자리에 둠
import M from "./alleymap_data.js";
import { esc } from "./ui.js";
import { L, LANGS, t, v } from "./i18n.js";

const W = M.w, H = M.h, FS = 16;
const f1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// 지도 가장자리 점 [x, y, 나가는 방향(도)]에서 안쪽으로 d만큼 들인 자리
const inset = ([x, y, a], d, m = 8) => { const r = (a * Math.PI) / 180; return [f1(clamp(x - Math.cos(r) * d, m, W - m)), f1(clamp(y - Math.sin(r) * d, m, H - m))]; };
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
    if (b.l < 1 || b.t < 1 || b.r > W - 1 || b.b > H - 1) continue;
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
      for (let i = 0; i <= n; i++) { const qx = px + ((x - px) * i) / n, qy = py + ((y - py) * i) / n; if (qx > -4 && qx < W + 4 && qy > -4 && qy < H + 4) obs.push(sq(qx, qy, 3)); }
    }
    px = x; py = y;
  }
}
const text = ([x, y, r, a], txt, cls) => `<text x="${f1(x)}" y="${f1(y)}" class="hl ${cls}" text-anchor="${a}"${r ? ` transform="rotate(${r} ${f1(x)} ${f1(y)})"` : ""}>${esc(txt)}</text>`;
// 가장자리 화살표 둘레 걷는 분 자리 후보(왼쪽·위·아래·오른쪽, 지도 안으로 당김)
const nearEdge = (x, y) => [[-14, 5, "end"], [-14, -11, "end"], [-14, 21, "end"], [-28, 5, "end"], [-28, -11, "end"], [-28, 21, "end"], [12, 5, "start"], [12, -11, "start"], [12, 21, "start"], [0, -15, "middle"], [0, 23, "middle"],
  [-14, -27, "end"], [-14, 37, "end"], [-6, -27, "end"], [-6, 37, "end"], [-44, 5, "end"], [-44, -11, "end"], [-44, 21, "end"]]
  .map(([dx, dy, a]) => [x + dx, clamp(y + dy, 17, H - 7), 0, a]);

// shops: 골목 가게(상태 포함), course: 고른 코스 가게 차례, mains: 이 조건에 맞는 큰길 가게, lv: 다음 시각 동네 예보 단계(0~4)
// head: 맨 위 한 줄(이미 esc 된 HTML), mainCls: 큰길 가게를 뺐다는 줄이면 "mainout", isFull: 오는 손님으로 빈자리 참
export function alleyMap({ shops, course, mains, lv, head, mainCls = "", isFull = () => false }) {
  const li = Math.max(0, LANGS.findIndex(([k]) => k === L));
  const on = new Set(course.map((s) => s.id));
  // 막힌 곳: 출처 칸(왼쪽 아래 「© OpenStreetMap」, 폭 320px 폰까지 넉넉히), 역, 네모·점·화살표·번호
  const marks = [], edges = [], obs = [{ l: 0, r: 162, t: H - 28, b: H }];
  const [sx, sy] = M.sta;
  obs.push(sq(sx, sy, 10));
  for (const s of mains) { const q = M.main[s.name]; if (q) { marks.push(`<rect class="sq" x="${q[0] - 5}" y="${q[1] - 5}" width="10" height="10" rx="2"/>`); obs.push(sq(q[0], q[1], 6.5)); } }
  let ring = false;
  for (const s of shops) {
    const q = M.shops[s.id];
    if (!q || on.has(s.id)) continue;
    const full = isFull(s), k = full ? "k4" : KIND[s.status] || "k2";
    ring ||= full;
    if (q.out) {
      const e = M.exit["@>" + s.id];
      if (!e) continue;
      const [x, y] = inset(e, 6), r = (e[2] * Math.PI) / 180;
      marks.push(`<path class="ch ${k}" d="M-9,-6L0,0L-9,6" transform="translate(${x} ${y}) rotate(${e[2]})"/>`);
      obs.push(sq(x - Math.cos(r) * 4.5, y - Math.sin(r) * 4.5, 8));
      edges.push({ x, y, txt: t("mapMin", s.walk), k });
      continue;
    }
    if (full) marks.push(`<circle class="ring" cx="${q.x}" cy="${q.y}" r="6"/>`);
    else if (s.status === "만석") marks.push(`<path class="x" d="M${q.x - 5},${q.y - 5}l10,10m0,-10l-10,10"/>`);
    else marks.push(`<circle class="dt ${k}" cx="${q.x}" cy="${q.y}" r="6.5"/>`);
    obs.push({ l: q.x - 16, r: q.x + 16, t: q.y - 10, b: q.y + 10 }); // 점 둘레 여유(옆으로 더): 같은 줄 글씨 바로 앞에 붙으면 글머리처럼 읽힘
  }
  const routes = [], nums = [];
  course.forEach((s, i) => {
    const q = M.shops[s.id], key = (i ? course[i - 1].id : "@") + ">" + s.id;
    if (M.path[key]) { routes.push(`<path class="rt" d="${M.path[key]}"/>`); along(M.path[key], obs); }
    if (!q) return;
    const k = KIND[s.status] || "k2";
    let x = q.x, y = q.y;
    if (q.out) {
      const e = M.exit[key];
      if (!e) return;
      [x, y] = inset(e, 26, 13);
      const [cx, cy] = inset(e, 6);
      nums.push(`<path class="ch ${k}" d="M-9,-6L0,0L-9,6" transform="translate(${cx} ${cy}) rotate(${e[2]})"/>`);
      obs.push(sq(cx, cy, 8));
    }
    nums.push(`<circle class="nb ${k}" cx="${x}" cy="${y}" r="12"/><text class="num" x="${x}" y="${f1(y + 5.5)}" text-anchor="middle">${i + 1}</text>`);
    obs.push(sq(x, y, 13.5));
  });
  // 글씨 자리: 역 이름 → 지도 밖 가게 걷는 분 → 길 이름(빈자리가 없으면 그 길 이름은 뺌)
  const sta = t("mapSta");
  // 역 이름: 오른쪽 아래(큰길 띠·역에서 나가는 걷는 길 아래)부터, 다음 오른쪽 위, 왼쪽 아래·위
  const staAt = place(sta, 800, [[sx + 12, sy + 26, 0, "start"], [W - 4, sy + 26, 0, "end"], [sx + 12, sy - 11, 0, "start"], [sx + 12, sy + 40, 0, "start"], [sx - 12, sy + 30, 0, "end"],
    [sx - 12, sy - 11, 0, "end"], [sx + 12, sy - 25, 0, "start"], [sx - 12, sy + 44, 0, "end"], [sx - 12, sy - 25, 0, "end"]], obs, true);
  const mins = edges.map((e) => text(place(e.txt, 800, nearEdge(e.x, e.y), obs, true), e.txt, "mn " + e.k));
  // 길 이름은 역 이름·걷는 분에서 10 떨어지게(「마른내로 6분」처럼 한 말로 읽히거나 두 줄 이름처럼 쌓이지 않게)
  for (const b of obs.slice(-1 - edges.length)) obs.push({ l: b.l - 10, r: b.r + 10, t: b.t - 10, b: b.b + 10 });
  // 길 이름끼리도 8 떨어지게(위아래로 붙으면 두 줄 이름 하나처럼 읽힘)
  const roads = M.labels.map((r) => {
    const n = r.n[li] || r.n[1], at = place(n, 700, r.c, obs, false);
    if (!at) return "";
    const b = obs[obs.length - 1];
    obs.push({ l: b.l - 8, r: b.r + 8, t: b.t - 8, b: b.b + 8 });
    return text(at, n, "rd");
  });
  const o = [base(), `<path class="band b${lv || 0}" d="${M.band}"/>`, ...routes, ...roads, ...marks, `<circle class="stn" cx="${sx}" cy="${sy}" r="8"/>`, text(staAt, sta, "sta"), ...mins, ...nums];
  const aria = `${t("mapH")}: ${sta} → ${course.map((s, i) => `${i + 1} ${v(s.name)}`).join(" → ")}`;
  const lg = [
    `<span><i class="k1"></i>${esc(v("여유"))}</span>`, `<span><i class="k2"></i>${esc(v("보통"))}</span>`, `<span><b class="kx" aria-hidden="true">✕</b>${esc(v("만석"))}</span>`,
    ring ? `<span><i class="kr"></i>${esc(t("fullBy"))}</span>` : "",
    mains.length ? `<span><i class="ksq"></i>${esc(t("mapBig"))}</span>` : "",
    course.length ? `<span><i class="kln"></i>${esc(t("mapWalk"))}</span>` : "",
  ].join("");
  return `<figure class="amap"><p class="${mainCls ? mainCls + " " : ""}mh"><i class="sw b${lv || 0}" aria-hidden="true"></i><span>${head}</span></p>
    <div class="mw"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${o.join("")}</svg><a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></div>
    <figcaption class="mlg">${lg}</figcaption></figure>`;
}
