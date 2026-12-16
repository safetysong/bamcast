// 손님 앱 「오늘 밤 코스」 맨 위 골목 지도(구성안 B, 기획자 12/10 지시)
// 바탕: 을지로3가역 둘레 실제 길·건물(오픈스트리트맵 기여자, ODbL), 미리 셈한 자료는 alleymap_data.js(tools/골목지도_넣기.py가 만듦)
// 그 위: 큰길 붐빔 띠(다음 시각 동네 예보 단계 색), 큰길 가게 회색 네모(빈자리 모름), 골목 가게 상태(여유·보통 점, 만석 ✕, 오는 손님으로 참 빈 고리),
//        고른 코스 번호와 역에서 걷는 실제 길(점선), 보기는 기본 위 230(M.h0)이고 코스 가게·걷는 길이 그 아래 남쪽이면 거기까지 늘림
//        (12/10 #63 「1차 가게가 지도 밖」: 길찾기 앱처럼 출발·도착을 한 지도 안에, 예전 가장자리 꼬리는 자료에 exit가 있을 때만)
//        (코스가 아닌 지도 밖 가게는 그리지 않음: 그 걷는 분이 코스 카드의 분과 섞여 헷갈림, 12/10 심사)
// 글씨(역 이름·길 이름)는 언어마다 폭이 달라 그 폭을 재서 표시·다른 글씨·출처 칸·지도 밖과 겹치지 않는 첫 후보 자리에 둠
import M from "./alleymap_data.js";
import { esc } from "./ui.js";
import { L, LANGS, t, v } from "./i18n.js";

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
export function walkMin(a, b) {
  const d = M.path[`${a}>${b}`] || M.path[`${b}>${a}`];
  if (!d) return null;
  const n = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  let len = 0;
  for (let i = 2; i + 1 < n.length; i += 2) len += Math.hypot(n[i] - n[i - 2], n[i + 1] - n[i - 1]);
  return Math.max(1, Math.round((len * MPU) / 67));
}
// shops: 골목 가게(상태 포함), course: 고른 코스 가게 차례, mains: 이 조건에 맞는 큰길 가게, lv: 다음 시각 동네 예보 단계(0~4)
// head: 맨 위 한 줄(이미 esc 된 HTML), mainCls: 큰길 가게를 뺐다는 줄이면 "mainout", isFull: 오는 손님으로 빈자리 참
export function alleyMap({ shops, course, mains, lv, head, mainCls = "", isFull = () => false }) {
  const li = Math.max(0, LANGS.findIndex(([k]) => k === L));
  const on = new Set(course.map((s) => s.id));
  // 보기 높이: 코스 가게·걷는 길 가장 아래 + 22(번호 동그라미 12 + 여유), 기본보다 아래일 때만 늘림
  let low = 0;
  course.forEach((s, i) => { const q = M.shops[s.id], d = M.path[(i ? course[i - 1].id : "@") + ">" + s.id]; if (q && !q.out) low = Math.max(low, q.y); if (d) low = Math.max(low, Math.min(H, lowY(d))); });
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
    if (full) marks.push(`<circle class="ring" cx="${qx}" cy="${q.y}" r="6"/>`);
    else if (s.status === "만석") marks.push(`<path class="x" d="M${qx - 5},${q.y - 5}l10,10m0,-10l-10,10"/>`);
    else marks.push(`<circle class="dt ${k}" cx="${qx}" cy="${q.y}" r="6.5"/>`);
    obs.push({ l: qx - 16, r: qx + 16, t: q.y - 10, b: q.y + 10 }); // 점 둘레 여유(옆으로 더): 같은 줄 글씨 바로 앞에 붙으면 글머리처럼 읽힘
  }
  const routes = [], nums = [];
  course.forEach((s, i) => {
    const q = M.shops[s.id], key = (i ? course[i - 1].id : "@") + ">" + s.id;
    if (M.path[key]) { routes.push(`<path class="rt" d="${M.path[key]}"/>`); along(M.path[key], obs); }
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
    nums.push(`<circle class="nb ${k}" cx="${x}" cy="${y}" r="12"/><text class="num" x="${x}" y="${f1(y + 5.5)}" text-anchor="middle">${i + 1}</text>`);
    obs.push(sq(x, y, 13.5));
  });
  // 글씨 자리: 역 이름 → 길 이름(빈자리가 없으면 그 길 이름은 뺌)
  const sta = t("mapSta");
  // 역 이름: 오른쪽 아래(큰길 띠·역에서 나가는 걷는 길 아래)부터, 다음 오른쪽 위, 왼쪽 아래·위
  const staAt = place(sta, 800, [[sx + 12, sy + 26, 0, "start"], [W - 4, sy + 26, 0, "end"], [sx + 12, sy - 11, 0, "start"], [sx + 12, sy + 40, 0, "start"], [sx - 12, sy + 30, 0, "end"],
    [sx - 12, sy - 11, 0, "end"], [sx + 12, sy - 25, 0, "start"], [sx - 12, sy + 44, 0, "end"], [sx - 12, sy - 25, 0, "end"]], obs, true);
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
    `<span><i class="k1"></i>${esc(v("빈자리 많음"))}</span>`, `<span><i class="k2"></i>${esc(v("빈자리 조금"))}</span>`, `<span><b class="kx" aria-hidden="true">✕</b>${esc(v("만석"))}</span>`,
    ring ? `<span><i class="kr"></i>${esc(t("fullBy"))}</span>` : "",
    mains.length ? `<span><i class="ksq"></i>${esc(t("mapBig"))}</span>` : "",
    course.length ? `<span><i class="kln"></i>${esc(t("mapWalk"))}</span>` : "",
  ].join("");
  // 네이버 지도용 자료(그림 좌표 → 위경도): 코스 번호·걷는 길·다른 골목 가게·큰길 가게·붐빔 띠
  const nv = {
    c: course.map((s, i) => { const q = M.shops[s.id]; return q && !q.out ? [...ll([q.x, q.y]), i + 1, KIND[s.status] || "k2"] : null; }).filter(Boolean),
    r: course.map((s, i) => M.path[(i ? course[i - 1].id : "@") + ">" + s.id]).filter(Boolean).map((d) => pts(d).map(ll)),
    o: shops.filter((s) => M.shops[s.id] && !on.has(s.id)).map((s) => { const q = M.shops[s.id]; return [...ll([q.x, q.y]), isFull(s) ? "ring" : s.status === "만석" ? "x" : KIND[s.status] || "k2"]; }),
    m: mains.map((s) => M.main[s.name]).filter(Boolean).map(ll),
    lv: lv || 0,
  };
  return `<figure class="amap" data-nv="${esc(JSON.stringify(nv))}"><p class="${mainCls ? mainCls + " " : ""}mh"><i class="sw b${lv || 0}" aria-hidden="true"></i><span>${head}</span></p>
    <div class="mw"><svg viewBox="0 0 ${W} ${VH}" role="img" aria-label="${esc(aria)}">${o.join("")}</svg><a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></div>
    <figcaption class="mlg">${lg}</figcaption></figure>`;
}

// ---------- 네이버 지도(12/16 기획자 지시) ----------
// https 페이지에서만 네이버 지도 v3를 불러 그림 지도 자리에 넣음, 못 뜨면(인증 실패·끊김·http 시험) 위 그림 지도가 그대로 보임
// 손님 화면은 몇 초마다 통째로 다시 그려서, 지도 하나를 만들어 두고 다시 그릴 때마다 새 자리에 옮겨 끼움(깜빡임·지도 불러오기 횟수 줄임)
const NV_ID = "vr4jg4tz89"; // 네이버 클라우드 Maps Client ID(웹 페이지에 드러나는 공개용, 등록한 주소에서만 통함)
const LAT0 = 37.5665, LON0 = 126.9918, WM = 640, MLAT = 111000, MLON = 111000 * Math.cos((LAT0 * Math.PI) / 180); // tools/골목지도_넣기.py와 같은 값
function ll([x, y]) { return [+(LAT0 - ((y - H0 / 2) * WM) / W / MLAT).toFixed(7), +(LON0 + ((x - W / 2) * WM) / W / MLON).toFixed(7)]; }
function pts(d) { const n = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; }
const BAND = (() => { const segs = (M.band || "").split("M").filter(Boolean).map((s) => pts(s).map(ll)); return segs; })();
const COL = { k1: "#2DD4BF", k2: "#FDE047", k4: "#F472B6" }, LVC = ["#B0B6C8", "#2DD4BF", "#FDE047", "#F472B6", "#D61F69"];
let NVP = null, NVBAD = false;
const NV = { box: null, map: null, key: "", ov: [] };
function nvLoad() {
  if (NVP) return NVP;
  NVP = new Promise((ok, no) => {
    if (location.protocol !== "https:") return no(new Error("https 아님"));
    window.navermap_authFailure = () => { NVBAD = true; document.querySelectorAll(".amap.nv").forEach((f) => f.classList.remove("nv")); NV.box?.remove(); };
    const s = document.createElement("script");
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NV_ID}`;
    s.onload = () => (window.naver && window.naver.maps ? ok(window.naver.maps) : no(new Error("지도 없음")));
    s.onerror = () => no(new Error("못 받음"));
    document.head.appendChild(s);
  });
  return NVP;
}
const dot = (bg, sz, bd, inner = "", fg = "#0F1528") => `<div style="box-sizing:border-box;width:${sz}px;height:${sz}px;border-radius:50%;background:${bg};border:${bd};color:${fg};font:800 14px/${sz - 5}px system-ui,sans-serif;text-align:center">${inner}</div>`;
function nvDraw(nm, d) {
  NV.ov.forEach((o) => o.setMap(null)); NV.ov = [];
  const P = ([a, b]) => new nm.LatLng(a, b), map = NV.map;
  const add = (o) => NV.ov.push(o);
  const mk = (p, html, sz, z) => add(new nm.Marker({ map, position: P(p), clickable: false, zIndex: z, icon: { content: html, size: new nm.Size(sz, sz), anchor: new nm.Point(sz / 2, sz / 2) } }));
  for (const seg of BAND) if (seg.length > 1) add(new nm.Polyline({ map, path: seg.map(P), strokeColor: LVC[d.lv] || LVC[0], strokeOpacity: 0.55, strokeWeight: 12, strokeLineCap: "round", strokeLineJoin: "round" }));
  for (const r of d.r) add(new nm.Polyline({ map, path: r.map(P), strokeColor: "#3A4BD6", strokeWeight: 5, strokeStyle: "shortdot", strokeLineCap: "round", strokeLineJoin: "round", zIndex: 5 }));
  for (const p of d.m) mk(p, `<div style="box-sizing:border-box;width:12px;height:12px;border-radius:2px;background:#8A90A6;border:2px solid #0F1528"></div>`, 12, 10);
  for (const [a, b, k] of d.o) mk([a, b], k === "x" ? `<div style="width:16px;height:16px;color:#D61F69;font:900 16px/16px system-ui,sans-serif;text-align:center">✕</div>` : k === "ring" ? dot("#fff", 15, "3px solid #D61F69") : dot(COL[k] || COL.k2, 15, "2px solid #0F1528"), 16, 20);
  for (const [a, b, n, k] of d.c) mk([a, b], dot(COL[k] || COL.k2, 28, "3px solid #0F1528", String(n)), 28, 40);
  const all = [[37.5665156, 126.9926181], ...d.c.map(([a, b]) => [a, b]), ...d.r.flat()];
  map.fitBounds(all.map(P), { top: 24, right: 24, bottom: 24, left: 24, maxZoom: 18 });
}
// 손님 화면을 그린 뒤 부름: 그 화면에 골목 지도가 있으면 네이버 지도를 끼움
export function nvMount() {
  if (NVBAD || location.protocol !== "https:" || !document.querySelector(".amap[data-nv]")) return;
  nvLoad().then((nm) => {
    const fig = document.querySelector(".amap[data-nv]");
    if (!fig || NVBAD) return;
    const mw = fig.querySelector(".mw");
    fig.classList.add("nv"); // 지도 칸을 먼저 펼친 뒤 지도를 만들거나 범위를 맞춤(접힌 칸에서는 크기가 0)
    if (!NV.box) {
      NV.box = document.createElement("div"); NV.box.className = "nvb";
      mw.appendChild(NV.box);
      NV.map = new nm.Map(NV.box, { center: new nm.LatLng(37.5665156, 126.9926181), zoom: 17, scaleControl: false, mapDataControl: false, zoomControl: false, scrollWheel: false, keyboardShortcuts: false, disableDoubleClickZoom: true, maxZoom: 19, minZoom: 14 });
    } else if (NV.box.parentNode !== mw) mw.appendChild(NV.box);
    NV.map.autoResize();
    const key = fig.dataset.nv;
    if (key !== NV.key) { NV.key = key; nvDraw(nm, JSON.parse(key)); }
  }).catch(() => {});
}
