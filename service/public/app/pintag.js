// 지도 위 가게 표(12/17 기획자 지시)
//   손님 지도(.nvp)와 같은 모양: 흰 말풍선 한 줄(가게 이름 + 숫자)과 아래 꼬리, 가게 자리는 작은 점
//   많이 쓰는 지도 앱(네이버 지도 장소 이름표, 에어비앤비·부킹닷컴 값 말풍선, 구글 지도 대기 시간 표시)처럼 값이 표 안에 들어가고 지도는 점 하나만 가림
//   그림 단위가 아니라 픽셀로 그림: px는 그림 1칸이 몇 픽셀인지(핀 scale과 같은 값), 숫자 칸은 가장 긴 값(vmax) 너비로 잡아 숫자가 바뀌어도 표 너비가 그대로
const E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cw = (s) => [...String(s)].reduce((a, c) => a + (/[가-힣]/.test(c) ? 13.4 : /[0-9]/.test(c) ? 8 : c === " " ? 3.8 : c === "/" ? 5.4 : 8.2), 0);
export function pinTag(name, val, vmax = val, px = 2) {
  const w1 = cw(name), w2 = cw(vmax), W = Math.round(w1 + 6 + w2 + 20), h = W / 2, x0 = -h;
  const d = `M${x0 + 13} -38h${W - 26}a13 13 0 0 1 0 26h${-(h - 19)}l-6 7l-6 -7h${-(h - 19)}a13 13 0 0 1 0 -26z`;
  return `<g transform="scale(${(1 / px).toFixed(4)})"><path class="tgb" d="${d}"/><text class="tgn" x="${x0 + 10}" y="-20.5">${E(name)}</text><text class="bt tgv" x="${(x0 + 10 + w1 + 6).toFixed(1)}" y="-20.5">${E(val)}</text><circle class="tgd" r="4.5"/></g>`;
}
// 두 화면(진행판 demo.html·소개 영상 start.html)이 같이 쓰는 모양
export const PIN_CSS = `svg .pin .tgb{fill:#fff;stroke:rgba(15,21,40,.35);stroke-width:1}svg .pin text.tgn,svg .pin text.bt.tgv{font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:13px;font-weight:800;stroke:none;paint-order:normal}svg .pin text.tgn{fill:#111827}svg .pin text.bt.tgv{fill:#0D9488}svg .pin.jam text.bt.tgv{fill:#DB2777}svg .pin circle.tgd{fill:#0D9488;stroke:#fff;stroke-width:2}svg .pin.jam circle.tgd{fill:#DB2777}`; // 옛 핀 규칙(.bt 글씨 크기 등)보다 앞서게 선택자를 길게
if (typeof document !== "undefined" && !document.getElementById("pintag")) { const st = document.createElement("style"); st.id = "pintag"; st.textContent = PIN_CSS; document.head.appendChild(st); }
