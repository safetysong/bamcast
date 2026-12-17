// 지도 위 가게 표(12/17 기획자 지시)
//   손님 지도(.nvp)와 같은 모양: 가게 자리 점과 옆 이름·숫자(흰 글씨, 검은 테두리)
//   12/17 15:01 기획자 지시: 흰 말풍선을 빼고 네이버 지도 장소 이름처럼 흰 글씨·검은 테두리로
//   그림 단위가 아니라 픽셀로 그림: px는 그림 1칸이 몇 픽셀인지(핀 scale과 같은 값)
//   이름과 값은 한 줄 글(tspan)이라 글자 폭을 어림하지 않음, 오른쪽이 칸 밖이거나 다른 이름과 겹치면 pinFlip이 왼쪽으로 돌림
const E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function pinTag(name, val, vmax = val, px = 2) {
  return `<g transform="scale(${(1 / px).toFixed(4)})"><circle class="tgd" r="7"/><text class="tgn" x="13" y="5">${E(name)}<tspan class="bt tgv" dx="7">${E(val)}</tspan></text></g>`;
}
// 이름표 자리 고르기: 중요한 핀(골목 가게)부터 오른쪽·왼쪽 중 칸 밖으로 덜 나가고 덜 겹치는 쪽
export function pinFlip(holder) {
  if (!holder) return;
  const B = holder.getBoundingClientRect(); if (!B.width) return;
  const pins = [...holder.querySelectorAll(".pin")].sort((a, b) => a.classList.contains("jam") - b.classList.contains("jam"));
  const R = (el) => el.getBoundingClientRect(), dots = pins.map((g) => (g.querySelector("circle.tgd") ? R(g.querySelector("circle.tgd")) : null));
  const ov = (a, b) => (b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0);
  const out = (r) => Math.max(0, B.left + 2 - r.left) + Math.max(0, r.right - B.right + 2) + Math.max(0, B.top - r.top) + Math.max(0, r.bottom - B.bottom);
  const put = [];
  pins.forEach((g, i) => {
    const t = g.querySelector("text.tgn"); if (!t) return;
    t.style.display = "";
    // 자리 넷: 오른쪽·왼쪽·위·아래(점 가운데 맞춤)
    const PL = [[13, 5, "start"], [-13, 5, "end"], [0, -13, "middle"], [0, 23, "middle"]];
    const side = (p) => { t.setAttribute("x", p[0]); t.setAttribute("y", p[1]); t.setAttribute("text-anchor", p[2]); const r = R(t); return out(r) * 400 + put.reduce((a, q) => a + ov(r, q), 0) + dots.reduce((a, d, j) => a + (j === i ? 0 : ov(r, d)), 0); };
    const sc = PL.map(side), best = Math.min(...sc);
    side(PL[sc.indexOf(best)]);
    // 큰길 웨이팅 핀(덜 중요)은 어느 쪽도 겹치면 이름표를 접고 점만(누가 봐도 핀 위치는 남음)
    const hide = g.classList.contains("jam") && best > 0;
    t.style.display = hide ? "none" : "";
    if (!hide) put.push(R(t));
  });
}
// 두 화면(진행판 demo.html·소개 영상 start.html)이 같이 쓰는 모양
export const PIN_CSS = `svg .pin text.tgn{font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:15px;font-weight:800;fill:#fff;stroke:#0B1020;stroke-width:4px;stroke-linejoin:round;paint-order:stroke}svg .pin .bt.tgv{font-size:15px;font-weight:800;fill:#5EEAD4}svg .pin.jam .bt.tgv{fill:#F9A8D4}svg .pin circle.tgd{fill:#0D9488;stroke:#fff;stroke-width:2.5}svg .pin.jam circle.tgd{fill:#DB2777}`; // 옛 핀 규칙(.bt 글씨 크기 등)보다 앞서게 선택자를 길게
if (typeof document !== "undefined" && !document.getElementById("pintag")) { const st = document.createElement("style"); st.id = "pintag"; st.textContent = PIN_CSS; document.head.appendChild(st); }
