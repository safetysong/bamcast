// 사업화 5년 그래프(억 원, 추정): 수익원별로 쌓은 매출 막대 + 비용 선, 커서를 올리면 그해 금액과 계산 근거
// /biz와 첫 화면 사업화 칸이 같은 그림을 쓰도록 한 곳에 둠(숫자는 예선 제출본 7-1 표 그대로)
export const Y = ["2027", "2028", "2029", "2030", "2031"];
export const S = [
  ["가게 수수료", "#9DB2FF", [0.3, 7.2, 21.6, 34.8, 50.4], "골목 가게", "먼저", "보낸 방문객 한 팀 1,000원", "기본 무료, 시범 뒤 간편결제 결제액 3%(건당 최대 1,500원)",
    ["가게 1,000곳 × 주 3건 × 10주 × 1,000원", "가게 1,500곳 × 주 8건 × 50주 × 4만 원 × 3%", "가게 4,500곳 × 주 8건 × 50주 × 4만 원 × 3%", "가게 9,000곳 × 주 8건(서울 밖 4건) × 50주 × 4만 원 × 3%", "가게 15,000곳 × 주 8건(서울 밖 4건) × 50주 × 4만 원 × 3%"]],
  ["자치구·시", "#5EEAD4", [0.2, 1.2, 3.0, 6.6, 10.0], "자치구", "먼저", "구당 연 2,000만 원", "행사 날 인파 예보·골목 안내, 일·월·년 골목 통계",
    ["서울 1개 구 × 연 2,000만 원", "서울 6개 구 × 연 2,000만 원", "서울 15개 구 × 연 2,000만 원", "서울 25개 구 + 서울 밖 8곳 × 연 2,000만 원", "서울 25개 구 + 서울 밖 25곳 × 연 2,000만 원"]],
  ["기업 데이터", "#FDE68A", [0, 0.6, 1.8, 2.7, 4.2], "기업 데이터", "2028~", "기업당 연 600만 원", "쌓인 골목·시간별 밤 인파 예보 자료, 광고·할인 시간 잡기에",
    ["아직 없음(2028년부터)", "10개 기업 × 연 600만 원", "30개 기업 × 연 600만 원", "45개 기업 × 연 600만 원", "70개 기업 × 연 600만 원"]],
  ["귀가 연결", "#F9A8D4", [0.3, 1.0, 3.0, 4.0, 6.0], "귀가 연결", "2027 하반기~", "연결 1명당 500원", "택시 플랫폼·심야 운송에 막차 뒤 귀가 방문객 연결(플랫폼이 냄)",
    ["5만 명 × 500원", "20만 명 × 500원", "60만 명 × 500원", "80만 명 × 500원", "120만 명 × 500원"]],
  ["인증·명패", "#FDBA74", [0.4, 0.8, 3.0, 5.4, 8.4], "인증 가게", "2027~", "심사·유지 연 4만 원 + 명패 키트 4만 원", "밤예보 인증 심사·다시 보기, 가게 앞 인증 명패·창문 스티커·외국어 메뉴판(떨어진 가게의 심사비는 셈에 안 넣음)",
    ["새 인증 가게 1,000곳 × 명패 키트 4만 원(시범이라 심사·유지 무료)", "인증 가게 1,500곳 × 연 4만 원 + 새 가게 500곳 × 키트 4만 원", "4,500곳 × 연 4만 원 + 새 가게 3,000곳 × 키트 4만 원", "9,000곳 × 연 4만 원 + 새 가게 4,500곳 × 키트 4만 원", "15,000곳 × 연 4만 원 + 새 가게 6,000곳 × 키트 4만 원"]],
];
export const REV = [1.2, 10.8, 32.4, 53.5, 79.0], COST = [3.3, 6.4, 13.1, 20.5, 27.6], OP = [-2.1, 4.4, 19.3, 33.0, 51.4];
const INV = ["첫 투자 3억 원(시범 개발·2027 적자)", "", "전국 확대 투자 10억 원(사람·가게 모집)", "", ""];
const COSTC = "#E2E8F0", MAX = 80, TICKS = [0, 20, 40, 60, 80];
const COSTW = "사람(1명 연 6천만 원, 3명에서 16명으로), 홍보·가게 모집, 새 가게 현장 점검(1곳 2만 원), AI·서버·사무실";
const f1 = (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const CSS = `
.bzplot { position: relative; min-height: 340px; }
.bzplot > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.bzplot text { font-family: inherit; font-variant-numeric: tabular-nums; }
.bzplot .hit { fill: transparent; cursor: pointer; outline: none; }
.bzplot .hit:hover, .bzplot .hit:focus-visible { fill: rgba(157,178,255,.07); }
.bztip { position: absolute; z-index: 5; width: max-content; max-width: min(360px, calc(100% - 8px)); padding: 12px 14px; border-radius: 14px; background: #0B1020; border: 1px solid rgba(157,178,255,.45); box-shadow: 0 10px 30px rgba(0,0,0,.45); pointer-events: none; font-size: 15px; line-height: 1.4; color: var(--t1); }
.bztip h4 { font-size: 16px; font-weight: 800; margin: 0 0 8px; }
.bztip h4 small { font-size: 15px; font-weight: 600; color: var(--t3); margin-left: 6px; }
.bztip .tr { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; gap: 2px 8px; align-items: baseline; padding: 4px 6px; margin: 0 -6px; border-radius: 8px; }
.bztip .tr i { width: 12px; height: 12px; border-radius: 3px; align-self: center; }
.bztip .tr b { font-weight: 800; white-space: nowrap; text-align: right; }
.bztip .tr span { font-weight: 700; }
.bztip .tr p { grid-column: 2 / 4; font-size: 15px; color: var(--t3); }
.bztip .tr.on { background: rgba(157,178,255,.16); }
.bztip .sum { display: flex; justify-content: space-between; gap: 12px; padding-top: 6px; margin-top: 4px; border-top: 1px solid var(--ln); font-weight: 800; }
.bztip .sum.op b { color: #5EEAD4; } .bztip .sum.op.neg b { color: #F9A8D4; }
.bzlg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 15px; font-weight: 600; color: var(--t2); }
.bzlg i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
`;

// 범례 HTML(수익원 다섯 + 비용 선)
export function legendHtml() {
  return S.map((s) => `<span><i style="background:${s[1]}"></i>${s[0]}</span>`).join("") + `<span><svg width="22" height="12" aria-hidden="true" style="margin-right:6px;vertical-align:-1px"><line x1="1" x2="21" y1="6" y2="6" stroke="#E2E8F0" stroke-width="2.5"/><circle cx="11" cy="6" r="4" fill="#E2E8F0" stroke="#0B1020" stroke-width="2"/></svg>비용</span>`;
}
export const ariaText = () => "5년 매출과 비용, 억 원, 추정: " + Y.map((y, i) => `${y}년 매출 ${REV[i]} 비용 ${COST[i]} 영업이익 ${OP[i]}`).join(", ");

// plot: 그림이 들어갈 칸(높이가 있는 div), 그 안에 svg와 안내 창을 만들어 넣음
export function mountBizChart(plot) {
  if (!document.getElementById("bzcss")) { const st = document.createElement("style"); st.id = "bzcss"; st.textContent = CSS; document.head.appendChild(st); }
  plot.classList.add("bzplot");
  plot.innerHTML = `<svg role="img" aria-label="5년 매출과 비용 막대 그래프"></svg><div class="bztip" hidden></div>`;
  const svg = plot.querySelector("svg"), tip = plot.querySelector(".bztip");
  let G = null; // 그린 자리(커서 위치로 어느 칸인지 찾을 때 씀)

  // 그해 수익원별 금액·계산 근거, 매출 합, 비용과 구성, 영업이익(k: 커서가 놓인 칸, 수익원 번호 또는 "c" 비용)
  function tipHtml(i, k) {
    const row = (on, c, n, v, w) => `<div class="tr${on ? " on" : ""}"><i style="background:${c}"></i><span>${n}</span><b>${v}</b><p>${esc(w)}</p></div>`;
    return `<h4>${Y[i]}년<small>억 원, 추정</small></h4>`
      + S.map((s, j) => row(k === j, s[1], s[0], `${f1(s[2][i])}억 원`, s[7][i])).join("")
      + `<div class="sum"><span>매출 합</span><b>${f1(REV[i])}억 원</b></div>`
      + row(k === "c", COSTC, "비용", `${f1(COST[i])}억 원`, COSTW)
      + `<div class="sum op${OP[i] < 0 ? " neg" : ""}"><span>영업이익${i === 1 ? " · 흑자 전환" : ""}</span><b>${f1(OP[i])}억 원</b></div>`
      + (INV[i] ? `<p style="margin-top:6px;color:var(--t3)">${INV[i]}</p>` : "");
  }
  // 안내 창은 커서가 놓인 해의 막대를 가리지 않게 그 칸 옆에(왼쪽 해는 오른쪽, 오른쪽 해는 왼쪽에)
  function show(i, k, x, y) {
    tip.innerHTML = tipHtml(i, k);
    svg.querySelectorAll(".hit").forEach((h) => h.classList.toggle("act", +h.dataset.i === i));
    tip.hidden = false;
    const g = G[i], W = plot.clientWidth, H = plot.clientHeight, tw = tip.offsetWidth, th = tip.offsetHeight;
    let l = g.cx < W / 2 ? g.cx + g.bw / 2 : g.cx - g.bw / 2 - tw;
    l = Math.max(0, Math.min(W - tw, l));
    const t = Math.max(-8, Math.min(H - th + 8, y - th / 2));
    tip.style.left = `${l}px`; tip.style.top = `${t}px`;
  }
  const hide = () => { tip.hidden = true; };

  function draw() {
    const W = plot.clientWidth, H = plot.clientHeight, nar = W < 560;
    if (!W || !H) return;
    const L = nar ? 38 : 50, R = nar ? 4 : 10, T = 40, B = 58, pw = W - L - R, ph = H - T - B, bw = pw / Y.length, base = T + ph;
    const yv = (v) => base - (Math.max(0, v) / MAX) * ph;
    const rw = nar ? Math.min(40, bw * 0.62) : Math.min(76, bw * 0.52);
    let o = `<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-color="#000" flood-opacity=".5"/></filter></defs>`;
    for (const t of TICKS) o += `<line x1="${L}" x2="${W - R}" y1="${yv(t)}" y2="${yv(t)}" stroke="${t ? "rgba(157,178,255,.12)" : "rgba(157,178,255,.35)"}" stroke-width="1"/><text x="${L - 10}" y="${yv(t) + 5}" text-anchor="end" font-size="15" fill="var(--t3)">${t}${t && !nar ? "억" : ""}</text>`;
    G = [];
    const pts = [];
    Y.forEach((y, i) => {
      const cx = L + bw * i + bw / 2, rx = cx - rw / 2;
      const segs = []; let acc = 0;
      S.forEach((s, j) => { const v = s[2][i]; if (!v) return; segs.push({ j, y1: yv(acc + v), y0: yv(acc) }); acc += v; });
      const top = yv(REV[i]), ct = yv(COST[i]);
      // 매출: 수익원을 쌓은 막대 하나, 위 끝 둥글게, 칸 사이 2px
      o += `<clipPath id="cr${i}"><rect x="${rx}" y="${top}" width="${rw}" height="${base - top + 8}" rx="${nar ? 5 : 8}"/></clipPath>`;
      o += `<g clip-path="url(#cr${i})">` + segs.map((g, n) => `<rect x="${rx}" y="${g.y1}" width="${rw}" height="${Math.max(1.5, g.y0 - g.y1 - (n < segs.length - 1 ? 2 : 0))}" fill="${S[g.j][1]}"/>`).join("") + `</g>`;
      o += `<text x="${cx}" y="${Math.min(top, ct - 8) - 10}" text-anchor="middle" font-size="${nar ? 15 : 18}" font-weight="800" fill="var(--t1)">${f1(REV[i])}</text>`; // 비용 점이 막대보다 위(적자)면 매출 숫자를 점 위로
      if (i === 1) {
        const ty = nar ? yv(56) : top - 66, tw = 84; // 폰 폭은 칸이 좁아 옆 해 숫자에 닿지 않게 위 빈 곳으로
        o += `<line x1="${cx}" x2="${cx}" y1="${ty + 28}" y2="${top - 30}" stroke="#5EEAD4" stroke-width="1.5"/><rect x="${cx - tw / 2}" y="${ty}" width="${tw}" height="28" rx="14" fill="#5EEAD4"/><text x="${cx}" y="${ty + 19.5}" text-anchor="middle" font-size="15" font-weight="800" fill="#0B1020">흑자 전환</text>`;
      }
      o += `<text x="${cx}" y="${base + 25}" text-anchor="middle" font-size="16" font-weight="800" fill="var(--t1)">${y}</text>`;
      o += `<text x="${cx}" y="${base + 48}" text-anchor="middle" font-size="15" font-weight="700" fill="${OP[i] < 0 ? "#F9A8D4" : "#5EEAD4"}">${nar ? "" : "이익 "}${OP[i] > 0 ? "+" : ""}${f1(OP[i])}</text>`;
      pts.push([cx, ct]);
      G.push({ rx, rw, segs, ct, cx, bw });
    });
    // 비용: 해마다 점을 이은 선(매출 막대 위로 올라오면 적자, 막대 안으로 들어가면 흑자)
    o += `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#E2E8F0" stroke-width="2.5" stroke-linejoin="round" filter="url(#sh)"/>`;
    o += pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${nar ? 4.5 : 6}" fill="#E2E8F0" stroke="#0B1020" stroke-width="2.5"/>`).join("");
    if (!nar) o += pts.map(([x, y], i) => `<text x="${x + rw / 2 + 6}" y="${y + 5}" font-size="15" font-weight="700" fill="#CBD5E1" paint-order="stroke" stroke="var(--r1)" stroke-width="4">${f1(COST[i])}</text>`).join("");
    o += Y.map((y, i) => `<rect class="hit" data-i="${i}" x="${L + bw * i + 2}" y="${T - 30}" width="${bw - 4}" height="${ph + 30}" rx="10" tabindex="0" role="button" aria-label="${y}년 매출 ${f1(REV[i])}억 원, 비용 ${f1(COST[i])}억 원, 영업이익 ${f1(OP[i])}억 원"/>`).join("");
    svg.innerHTML = o;
  }
  // 커서가 놓인 칸: 매출 막대의 어느 수익원인지, 비용 점인지
  function which(i, x, y) {
    const g = G && G[i]; if (!g) return null;
    if (Math.hypot(x - g.cx, y - g.ct) < 14) return "c";
    if (x >= g.rx - 4 && x <= g.rx + g.rw + 4) { const s = g.segs.find((s) => y >= s.y1 - 1 && y <= s.y0 + 1); return s ? s.j : null; }
    return null;
  }
  const at = (e) => { const r = plot.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  svg.addEventListener("pointermove", (e) => { const h = e.target.closest(".hit"); if (!h) return hide(); const i = +h.dataset.i, [x, y] = at(e); show(i, which(i, x, y), x, y); });
  svg.addEventListener("pointerdown", (e) => { const h = e.target.closest(".hit"); if (!h) return; const i = +h.dataset.i, [x, y] = at(e); show(i, which(i, x, y), x, y); });
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
  svg.addEventListener("focusin", (e) => { const h = e.target.closest(".hit"); if (!h) return; const i = +h.dataset.i, r = h.getBBox(); show(i, null, r.x + r.width / 2, r.y + r.height / 2); });
  svg.addEventListener("focusout", hide);
  document.addEventListener("pointerdown", (e) => { if (!plot.contains(e.target)) hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  const ro = new ResizeObserver(() => { hide(); draw(); }); ro.observe(plot);
  return { hide, draw };
}
