// 서울시 판(PC, 밝은 판): 오늘 밤 · 예보 정확도 · 아침 보고서
// 오늘 밤: 「지금 할 일」(실증 구역 홍대·합정의 1시간 뒤 예보 + 구청 제안 단추), 서울 번화가 10곳 1시간 뒤 예보 지도·순위, 이 방 기록 숫자, 홍대·합정 밤 사람 수 그림
// 숫자는 모두 같은 밤 자료(data.json, 서버 예보 줄과 같은 밤)와 이 방 기록에서만 셈, 지어낸 비교 없음
// 구청 제안 단추는 이 방을 연 기기(진행판 열쇠가 있는 PC)에서만 보임, 주소: /city?r=방
import { ROOM, esc, won, num, store, connect, api, level, lvTag } from "./ui.js";
import { briefTpl, briefKey } from "./brief.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const mine = ROOM ? store.get("demo." + ROOM) : null;
const AREA = "홍대·합정";
const FILL = ["", "#209993", "#A1790C", "#BC3181", "#7B0F31"];
const LABEL = { "홍대·합정": [-22, -2, "end"], 신촌: [0, -18, "middle"], "종로·을지로": [0, -18, "middle"], 이태원: [-14, 16, "end"], 성수: [0, -18, "middle"],
  건대입구: [14, -10, "start"], 강남역: [16, 5, "start"], 잠실: [16, 5, "start"], 사당: [0, 28, "middle"], 신림: [-16, 5, "end"] };
const TABS = [["today", "오늘 밤"], ["acc", "예보 정확도"], ["report", "아침 보고서"]];
const S = { snap: null, D: null, tab: (location.hash.slice(1) in { today: 1, acc: 1, report: 1 }) ? location.hash.slice(1) : "today", busy: false, err: "", bad: "",
  aiOn: null, brief: null, bkey: "", bwait: false };

const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const man = (x) => (x / 1e4).toFixed(1) + "만";
const dayOf = (id, w) => { const [, m, d] = id.split("-").map(Number); return `${m}월 ${d}일(${w})`; };
function toast(t) { $layer.innerHTML = `<div class="toast" role="status">${esc(t)}</div>`; setTimeout(() => ($layer.innerHTML = ""), 1800); }

// ---------- 자료 셈 ----------
const night = () => S.D.night.nights[S.snap.fc.night];
const sumOf = (area, key, i) => S.D.org[area].codes.reduce((t, c) => t + night()[c][key][i], 0);
const pctOf = (area, key, i) => Math.round((sumOf(area, key, i) / sumOf(area, "b", i) - 1) * 100);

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
    const cx = o.c[0] * s + ox, cy = o.c[1] * s + oy, me = a === AREA, [dx, dy, anc] = LABEL[a] || [0, -16, "middle"];
    return `${me ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="17" fill="none" stroke="#3A4BD6" stroke-width="3"/>` : ""}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${me ? 11 : 9}" fill="${FILL[lv[a]]}" stroke="#fff" stroke-width="2"/>
      <text x="${(cx + dx).toFixed(1)}" y="${(cy + dy).toFixed(1)}" text-anchor="${anc}" font-size="16" font-weight="${me ? 800 : 700}" fill="#111318" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(a)}</text>`;
  }).join("");
  return `<svg viewBox="0 0 ${MW} ${MH}" role="img" aria-label="서울 번화가 10곳 1시간 뒤 붐빔 예보 지도">
    <g transform="translate(${ox.toFixed(1)},${oy.toFixed(1)}) scale(${s.toFixed(4)})" stroke="#fff" stroke-width="${(0.8 / s).toFixed(3)}" stroke-linejoin="round">${paths}</g>${dots}</svg>`;
}

// ---------- 홍대·합정 밤 사람 수 그림 ----------
// 그림 폭은 실제 칸 폭에 맞춰 다시 셈(글씨가 늘 15px로 보이게)
let CW = 680, X1 = CW - 80;
const CH = 300, X0 = 52, Y0 = 18, Y1 = 254;
function chartSvg(hi, ni) {
  const H = S.D.night.h, n = H.length;
  const a = H.map((_, i) => sumOf(AREA, "a", i)), b = H.map((_, i) => sumOf(AREA, "b", i)), r = H.map((_, i) => sumOf(AREA, "r", i));
  const all = [...a.slice(0, hi + 1), ...b, ...r.slice(0, ni + 1)];
  const lo = Math.floor(Math.min(...all) / 1e4) * 1e4, top = Math.ceil(Math.max(...all) / 1e4) * 1e4, step = top - lo > 6e4 ? 2e4 : 1e4;
  const x = (i) => X0 + (i * (X1 - X0)) / (n - 1), y = (v) => Y1 - ((v - lo) / (top - lo)) * (Y1 - Y0);
  const line = (arr, from, to) => arr.slice(from, to + 1).map((v, k) => `${k ? "L" : "M"}${x(from + k).toFixed(1)},${y(v).toFixed(1)}`).join("");
  let g = "";
  for (let v = lo; v <= top; v += step) g += `<line x1="${X0}" x2="${X1}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#E3E5EA"/><text x="${X0 - 10}" y="${(y(v) + 5).toFixed(1)}" text-anchor="end" font-size="15" fill="#5A5F6E">${v / 1e4}</text>`;
  const every = CW < 520 ? 2 : 1;
  const xl = H.map((h, i) => (i !== hi && (i % every || (every > 1 && Math.abs(i - hi) < 2)) ? "" : `<text x="${x(i).toFixed(1)}" y="${Y1 + 26}" text-anchor="middle" font-size="15" fill="${i === hi ? "#111318" : "#5A5F6E"}" font-weight="${i === hi ? 800 : 500}">${h}시</text>`)).join("");
  const lab = (i, v, t, dy, anc = "start", dx = 10) => `<text x="${(x(i) + dx).toFixed(1)}" y="${(y(v) + dy).toFixed(1)}" text-anchor="${anc}" font-size="15" font-weight="700" fill="#111318" stroke="#fff" stroke-width="4" paint-order="stroke">${t}</text>`;
  const dot = (i, v, c) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="5.5" fill="${c}" stroke="#fff" stroke-width="2.5"/>`;
  // 예보 끝 이름은 실제 줄과 겹치지 않게 위·아래를 고름
  const fUp = r[ni] >= a[hi];
  const hit = H.map((_, i) => `<rect data-hx="${i}" x="${(x(i) - (X1 - X0) / (n - 1) / 2).toFixed(1)}" y="${Y0}" width="${((X1 - X0) / (n - 1)).toFixed(1)}" height="${Y1 - Y0}" fill="transparent"/>`).join("");
  return `<svg viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${AREA} 19시~3시 사람 수: 실제, AI 1시간 앞 예보, 평소">
    ${g}${xl}
    <line x1="${x(hi).toFixed(1)}" x2="${x(hi).toFixed(1)}" y1="${Y0 - 6}" y2="${Y1}" stroke="#9AA0AE" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="${line(b, 0, n - 1)}" fill="none" stroke="#8A8F9C" stroke-width="2" stroke-dasharray="6 5"/>
    <path d="${line(r, 0, ni)}" fill="none" stroke="#3A4BD6" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${line(a, 0, hi)}" fill="none" stroke="#111318" stroke-width="2.5" stroke-linejoin="round"/>
    ${dot(ni, r[ni], "#3A4BD6")}${dot(hi, a[hi], "#111318")}
    ${every > 1 ? "" : lab(n - 1, b[n - 1], "평소", 5)}
    ${ni !== hi ? lab(ni, r[ni], `예보 ${man(r[ni])}`, fUp ? -12 : 22) : ""}
    ${lab(hi, a[hi], `실제 ${man(a[hi])}`, fUp ? 24 : -12, "end", -10)}
    ${hit}</svg>`;
}
function tip(i) {
  const box = document.getElementById("ctip");
  if (!box || !S.D || !S.snap) return;
  const H = S.D.night.h, hi = H.indexOf(S.snap.clock), ni = Math.min(hi + 1, H.length - 1);
  if (i === null) { box.hidden = true; return; }
  const rows = [];
  if (i <= hi) rows.push(["실제", man(sumOf(AREA, "a", i))]);
  if (i <= ni) rows.push(["AI 예보", man(sumOf(AREA, "r", i))]);
  rows.push([`평소 ${S.snap.fc.w}요일`, man(sumOf(AREA, "b", i))]);
  box.innerHTML = `<b>${H[i]}시</b>${rows.map(([k, v]) => `<span>${k} ${v}</span>`).join("")}`;
  box.style.left = ((X0 + (i * (X1 - X0)) / (H.length - 1)) / CW * 100).toFixed(1) + "%";
  box.hidden = false;
}

// ---------- 화면 ----------
function nav() {
  const d = S.snap;
  return `<header class="nav"><p class="logo" aria-label="밤예보 AI 서울시"><i></i><b>밤예보 AI</b><span>서울시</span></p>
    <nav class="tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" aria-selected="${S.tab === k}" data-act="tab" data-t="${k}">${t}</button>`).join("")}</nav>
    <p class="navr">${d ? `${ROOM ? `방 <b>${esc(ROOM)}</b> · ` : ""}시연 <b>${d.clock}시</b> · ${esc(dayOf(d.fc.night, d.fc.w))} 밤 다시 보기` : "불러오는 중"}</p></header>`;
}

function today() {
  const d = S.snap, H = S.D.night.h, hi = H.indexOf(d.clock), ni = Math.min(hi + 1, H.length - 1), h = H[ni];
  const lv = {}, rows = Object.keys(S.D.org).map((a) => { const p = pctOf(a, "r", ni); lv[a] = level(p).lv; return { a, p }; }).sort((x, y) => y.p - x.p);
  const p = pctOf(AREA, "r", ni), L = level(p);
  const shops = d.shops, open = shops.filter((s) => s.status !== "만석" && s.offer > 0 && s.hours.includes(h)).length;
  const want = ni !== hi ? shops.filter((s) => s.status !== "만석" && s.offer > 0 && !s.hours.includes(h)).length : 0;
  const pr = d.prop && d.prop.live && d.prop.h === h ? d.prop : null;
  const last = d.fc.w === "토" || d.fc.w === "일" ? d.fc.last.토요일 : d.fc.last.평일, st = d.fc.last.역.split(", ");
  let act = "";
  if (pr) act = `<div class="sent"><b>${pr.n}곳 중 ${pr.yes}곳 받음</b><span>제안 보냄 ${esc(pr.t)}${pr.no ? ` · 안 받음 ${pr.no}곳` : ""}</span></div>`;
  else if (want && mine) act = `<button class="go" data-act="propose" ${S.busy ? "disabled" : ""}>골목 가게 ${want}곳에 ${h}시 할인 제안</button>`;
  else if (ni !== hi && !want) act = `<div class="sent"><b>${h}시 할인 모두 열림</b></div>`;
  const cp = d.cp, rd = d.rides;
  const evs = d.events.filter((e) => ["ticket", "pay", "shop", "ride", "prop", "check"].includes(e.k)).slice(0, 5);
  return `
  <section class="band" aria-label="지금 할 일">
    <div class="bt"><p class="k">지금 할 일 · 실증 구역</p>
      <h2>${esc(AREA)}, ${h}시 ${esc(L.name)}<em>평소 ${esc(d.fc.w)}요일보다 ${sign(p)}</em></h2>
      <p class="why"><span>골목 가게 ${shops.length}곳 중 여유 ${shops.filter((s) => s.status === "여유").length}</span><span>${h}시 할인 연 곳 ${open}</span><span>막차 ${esc(st[0])} ${esc(last[0])}</span></p></div>
    ${act}
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="grid">
    <section class="col">
      <div class="sh"><h3>1시간 뒤 ${h}시 붐빔 예보</h3><p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "한산 −10% 아래", "평소 수준 ±10%", "붐빔 +10% 넘음", "매우 붐빔 +30% 넘음"][k])).join("")}</p></div>
      <div class="map">${mapSvg(lv)}</div>
      <ol class="rank">${rows.map((x, i) => `<li class="${x.a === AREA ? "me" : ""}"><span class="r">${i + 1}</span><b>${esc(x.a)}</b>${lvTag(lv[x.a], level(x.p).name)}<span class="p">${sign(x.p)}</span></li>`).join("")}</ol>
    </section>
    <section class="col">
      <div class="nums">
        <div><p class="l">티켓</p><p class="v">${cp.tickets}<small>팀</small></p><p class="c">${cp.people}명</p></div>
        <div><p class="l">골목 가게 계산</p><p class="v">${cp.used}<small>건</small></p><p class="c">결제 ${won(cp.amount)}</p></div>
        <div><p class="l">할인</p><p class="v">${num(cp.off)}<small>원</small></p><p class="c">수수료 ${won(cp.fee)}</p></div>
        <div><p class="l">같이 타기</p><p class="v">${rd.matched}<small>묶음</small></p><p class="c">신청 ${rd.people}명</p></div>
      </div>
      <div class="sh"><h3>${esc(AREA)} 밤 사람 수</h3><p class="unit">만 명</p></div>
      <div class="chart" id="chart">${chartSvg(hi, ni)}<div class="ctip" id="ctip" hidden></div></div>
      <p class="chleg"><span><i class="ln a"></i>실제</span><span><i class="ln f"></i>AI 1시간 앞 예보</span><span><i class="ln u"></i>평소 ${esc(d.fc.w)}요일</span></p>
      <p class="acc">붐빈 시간 맞힘, 처음 보는 가을 ${S.D.night.all.밤}밤: 1시간 앞 예보 <b>${S.D.night.all.한시간앞.맞힘}%</b> · 지난주 그대로 ${S.D.night.all.지난주.맞힘}%</p>
      <div class="sh ev"><h3>방금 일어난 일</h3></div>
      ${evs.length ? `<ul class="evs">${evs.map((e) => `<li><span>${esc(e.t)}</span>${esc(e.text)}</li>`).join("")}</ul>` : `<p class="none">아직 없음</p>`}
    </section>
  </div>`;
}

function acc() {
  const A = S.D.night.all, rows = [["AI 1시간 앞 다시 예보", A.한시간앞, "ink"], ["AI 낮 12시 예보", A.낮12시, "ink2"], ["지난주 같은 시각 그대로", A.지난주, "base"]];
  const f = (s) => s.replace(/^(\d{4})-(\d\d)-(\d\d)$/, (_, y, m, d) => `${+m}월 ${+d}일`);
  return `<section class="accp">
    <div class="sh"><h3>붐빈 시간 맞힘</h3><p class="unit">학습에 안 쓴 가을 ${A.밤}밤(${f(A.첫밤)}~${f(A.끝밤)}) · 붐빈 시간 ${num(A.한시간앞.붐빈)}칸</p></div>
    <div class="bars">${rows.map(([t, v, c]) => `<div class="br"><p class="bn">${t}</p><div class="bk"><i class="${c}" style="width:${v.맞힘}%"></i></div><p class="bv">${v.맞힘}%</p></div>`).join("")}</div>
    <div class="sh"><h3>붐빈다고 한 것 중 맞음</h3></div>
    <div class="bars">${rows.map(([t, v, c]) => `<div class="br"><p class="bn">${t}</p><div class="bk"><i class="${c}" style="width:${v.맞은비율}%"></i></div><p class="bv">${v.맞은비율}%</p></div>`).join("")}</div>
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
  const say = (k) => esc((b && b[k]) || t[k]) + (b?.ai?.includes(k) ? ` <span class="aim" title="AI가 쓴 문장">AI</span>` : "");
  return `<p class="lead">${say("lead")}</p>
    <div class="gw"><p><b>잘된 곳</b>${say("good")}</p><p><b>걱정되는 곳</b>${say("worry")}</p></div>
    ${S.bwait ? `<p class="aist" role="status"><i class="spin"></i>AI가 판단 문장을 쓰는 중</p>` : ""}`;
}
function report() {
  const d = S.snap, cp = d.cp, rd = d.rides, pr = d.prop;
  const list = d.shops.map((s) => ({ s, p: cp.per[s.id] }));
  const tips = [];
  for (const { s, p } of list) if (p.left === 0) tips.push(`${s.name}: 쿠폰 ${d.quota}장 다 씀 → 오늘 장 수 늘릴지 사장님께 여쭘`);
  const miss = list.filter(({ p }) => p.issued > p.used);
  if (miss.length) tips.push(`쿠폰 받고 아직 안 쓴 팀이 있는 가게 ${miss.length}곳(${miss.map(({ s }) => s.name).join(", ")}) → 가는 길·자리 확인`);
  if (pr && pr.no) tips.push(`구청 제안 안 받은 가게 ${pr.no}곳 → 까닭 여쭘`);
  if (rd.waiting) tips.push(`같이 타기 혼자 남은 신청 ${rd.waiting}건 → 출발편 묶음 다시 봄`);
  const full = list.filter(({ s }) => s.status === "만석").map(({ s }) => s.name);
  if (full.length) tips.push(`지금 만석 ${full.join(", ")} → 오늘 밤 추천에서 뒤로`);
  return `<section class="rep" aria-label="아침 보고서">
    <div class="shh"><div><p class="k">아침 보고서</p><h2>${esc(AREA)} 골목 · ${esc(dayOf(d.fc.night, d.fc.w))} 밤</h2></div><button class="pr" data-act="print">인쇄</button></div>
    ${judge(d)}
    <p class="sum">티켓 <b>${cp.tickets}팀 ${cp.people}명</b> · 골목 가게 계산 <b>${cp.used}건</b> · 결제 <b>${won(cp.amount)}</b> · 할인 <b>${won(cp.off)}</b> · 수수료 <b>${won(cp.fee)}</b></p>
    <h3>오늘 밤 할 일과 건의</h3>
    ${tips.length ? `<ol class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : `<p class="none">건의할 것 없음</p>`}
    <h3>가게마다</h3>
    <div class="tw"><table><thead><tr><th>가게</th><th>지금 자리</th><th>쿠폰 씀/받음</th><th>결제</th><th>할인</th><th>수수료</th></tr></thead>
      <tbody>${list.map(({ s, p }) => `<tr><td>${esc(s.name)}</td><td>${esc(s.status)}</td><td>${p.used}/${p.issued}</td><td>${won(p.amount)}</td><td>${won(p.off)}</td><td>${won(p.fee)}</td></tr>`).join("")}</tbody></table></div>
    <h3>같이 타기 · 구청 제안</h3>
    <p class="sum">같이 타기 신청 <b>${rd.people}명</b> · 묶음 <b>${rd.matched}</b> · 혼자 기다림 <b>${rd.waiting}</b>${pr ? ` · 구청 제안(${pr.h}시 할인) <b>${pr.n}곳 중 ${pr.yes}곳 받음</b>` : " · 구청 제안 없음"}</p>
    <p class="src">이 방 기록으로 만듦 · ${new Date(d.now + 9 * 3600e3).toISOString().slice(11, 16)} 기준</p>
  </section>`;
}

function render() {
  if (S.bad) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">${esc(S.bad)}</p></main>`; return; }
  if (!S.snap || !S.D) { $app.innerHTML = `${nav()}<main class="main"><p class="none big">불러오는 중</p></main>`; return; }
  $app.innerHTML = `${nav()}<main class="main">${S.tab === "acc" ? acc() : S.tab === "report" ? report() : today()}</main>`;
  fitChart();
  wantBrief();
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
connect({ onSnap: (d) => { if (d.noroom) S.bad = `${ROOM}번 방은 지워졌거나 열린 적이 없어요`; else { S.snap = d; follow(d); } render(); } });
render();

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "tab") { S.tab = b.dataset.t; history.replaceState(null, "", "#" + S.tab); render(); }
  if (a === "print") window.print();
  if (a === "propose") {
    S.busy = true; S.err = ""; render();
    const r = await api("propose", { admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast("제안 보냄");
    render();
  }
});
document.addEventListener("mouseover", (e) => { const h = e.target.closest("[data-hx]"); tip(h ? +h.dataset.hx : null); });
document.addEventListener("mouseleave", () => tip(null));
