// 손님 앱 서울 전체 지도(어두운 판, 12/16 22:23 기획자 지시)
//   서울시 화면 지도(city.js mapSvg)와 같은 동 모양·같은 점 자리·같은 이름표 피하기 규칙, 색만 어두운 판(--c1~c4)
//   이름표는 그려진 폭(W)에 맞춰 키워 화면에서 늘 15px 넘게, 다른 점·이름표·지도 밖과 겹치면 다른 자리, 그래도 겹치면 숨김(고른 동네는 늘 보임)
import { esc } from "./ui.js";

const MW = 620, MH = 430;
const FILL = ["var(--r3)", "var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)"]; // 0 = 자료 없음
const LABEL = { "홍대·합정": [-22, -2, "end"], 신촌: [0, -18, "middle"], "종로·을지로": [0, -18, "middle"], 이태원: [-14, 16, "end"], 성수: [0, -18, "middle"],
  건대입구: [14, -10, "start"], 강남역: [16, 5, "start"], 잠실: [16, 5, "start"], 사당: [0, 28, "middle"], 신림: [-16, 5, "end"] };

let geo = null, geoOf = null;
function geom(D) {
  if (geo && geoOf === D) return geo;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const v of Object.values(D.dongs)) {
    const n = v.d.match(/-?\d+\.?\d*/g).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
  }
  const pad = 14, s = Math.min((MW - 2 * pad) / (x1 - x0), (MH - 2 * pad) / (y1 - y0));
  const of = {};
  for (const [a, o] of Object.entries(D.org)) for (const c of o.codes) of[c] = a;
  geo = { s, ox: (MW - (x1 - x0) * s) / 2 - x0 * s, oy: (MH - (y1 - y0) * s) / 2 - y0 * s, of };
  geoOf = D;
  return geo;
}

// lv: {동네: 0~4}, sel: 고른(강조) 동네, W: 화면에 그려질 폭(px), name: 동네 이름 번역, aria: 지도 설명
export function seoulMap(D, lv, { sel = "", W = 358, name = (a) => a, aria = "" } = {}) {
  const { s, ox, oy, of } = geom(D);
  const paths = Object.entries(D.dongs).map(([c, v]) => { const a = of[c]; return `<path d="${v.d}" fill="${a ? FILL[lv[a] || 0] : "var(--r2)"}"${a ? ' fill-opacity="0.5"' : ""}/>`; }).join("");
  // 폰에서 지도가 작아 보이지 않게 번화가 10곳 둘레만 잘라 크게(이름표 자리만큼 여백, 가로세로 비는 620:430 그대로)
  const P = Object.values(D.org).map((o) => [o.c[0] * s + ox, o.c[1] * s + oy]);
  let X0 = Math.min(...P.map((q) => q[0])) - 70, X1 = Math.max(...P.map((q) => q[0])) + 80, Y0 = Math.min(...P.map((q) => q[1])) - 45, Y1 = Math.max(...P.map((q) => q[1])) + 45;
  const R = MW / MH;
  if ((X1 - X0) / (Y1 - Y0) < R) { const w = (Y1 - Y0) * R, m = (X0 + X1) / 2; X0 = m - w / 2; X1 = m + w / 2; } else { const h = (X1 - X0) / R, m = (Y0 + Y1) / 2; Y0 = m - h / 2; Y1 = m + h / 2; }
  const VW = X1 - X0, VH = Y1 - Y0;
  const k = Math.max(1, (15.5 * VW) / (16 * W)), fs = 16 * k;
  const wl = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x1100 ? fs : fs * 0.6), 0);
  const order = Object.keys(D.org).sort((a, b) => (b === sel) - (a === sel) || (lv[b] || 0) - (lv[a] || 0));
  const shown = {}, taken = [];
  for (const a of order) {
    const o = D.org[a], cx = o.c[0] * s + ox, cy = o.c[1] * s + oy, nm = name(a), w = wl(nm);
    const cands = [LABEL[a] || [0, -16, "middle"], [0, -16, "middle"], [-14, 5, "end"], [14, 5, "start"], [0, 26, "middle"]];
    for (const [dx, dy, anc] of cands) {
      const lx = cx + dx * k, ly = cy + dy * k, L = anc === "end" ? lx - w : anc === "middle" ? lx - w / 2 : lx, bx = [L - 2, ly - fs * 0.85, L + w + 2, ly + fs * 0.2];
      const dotsHit = Object.values(D.org).some((q) => { const qx = q.c[0] * s + ox, qy = q.c[1] * s + oy; return q !== o && qx > bx[0] - 6 && qx < bx[2] + 6 && qy > bx[1] - 6 && qy < bx[3] + 6; });
      const out = bx[0] < X0 || bx[2] > X1 || bx[1] < Y0 || bx[3] > Y1;
      const hit = taken.some((t) => t[0] < bx[2] && bx[0] < t[2] && t[1] < bx[3] && bx[1] < t[3]);
      if (out || hit || (a !== sel && dotsHit)) continue;
      taken.push(bx); shown[a] = [lx, ly, anc]; break;
    }
    if (a === sel && !shown[a]) { const [dx, dy, anc] = cands[0]; shown[a] = [cx + dx * k, cy + dy * k, anc]; }
  }
  const dots = Object.entries(D.org).map(([a, o]) => {
    const cx = o.c[0] * s + ox, cy = o.c[1] * s + oy, me = a === sel, lb = shown[a];
    return `<g class="pin" data-act="area" data-a="${esc(a)}" role="button" aria-label="${esc(name(a))}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(24 * k).toFixed(1)}" fill="transparent"/>
      ${me ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(16 * k).toFixed(1)}" fill="none" stroke="var(--moon)" stroke-width="${(3 * k).toFixed(1)}"/>` : ""}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${((me ? 10 : 8.5) * k).toFixed(1)}" fill="${FILL[lv[a] || 0]}" stroke="var(--bg)" stroke-width="${(2.2 * k).toFixed(1)}"/>
      ${lb ? `<text x="${lb[0].toFixed(1)}" y="${lb[1].toFixed(1)}" text-anchor="${lb[2]}" font-size="${fs.toFixed(1)}" font-weight="${me ? 800 : 700}" fill="var(--t1)" stroke="var(--bg)" stroke-width="${(4 * k).toFixed(1)}" paint-order="stroke">${esc(name(a))}</text>` : ""}</g>`;
  }).join("");
  return `<svg viewBox="${X0.toFixed(1)} ${Y0.toFixed(1)} ${VW.toFixed(1)} ${VH.toFixed(1)}" role="img" aria-label="${esc(aria)}">
    <g transform="translate(${ox.toFixed(1)},${oy.toFixed(1)}) scale(${s.toFixed(4)})" stroke="var(--bg)" stroke-width="${(0.8 / s).toFixed(3)}" stroke-linejoin="round">${paths}</g>${dots}</svg>`;
}
// 동네 사이 거리(지도 점 사이, 가까운 덜 붐비는 동네 고를 때)
export const gap = (D, a, b) => Math.hypot(D.org[a].c[0] - D.org[b].c[0], D.org[a].c[1] - D.org[b].c[1]);
