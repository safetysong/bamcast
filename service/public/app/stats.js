// 서울시 화면 「일·월·년 통계」(12/17): 발달상권 10곳의 밤 인구를 일별·월별·연도별로, 정책 자료로 쓰게
// 자료: /stats.json(analysis/고도화/통계표_만들기.py), 2017.01.01~2026.11.30 밤마다 동네별 두 값(10명 단위)
//   n = 밤 평균 인구(그날 19~23시 + 다음 날 0~3시, 9시각 평균), l = 늦은 밤 평균 인구(0~3시)
// 붐빈 밤 = 그 밤 평균이 같은 요일 지난 4주 평균(평소)보다 10% 넘게 많은 밤(서비스 붐빔 단계 「약간 붐빔」 기준과 같음)
// 전년 대비 = 같은 기간(날짜)의 한 해 전과 견줌, 2017~2022년은 옛 생활인구를 지금 방식에 맞춘 값이라 옅게 그림
import { esc, num, level, lvTag } from "./ui.js";

export const ST = { j: null, bad: false, mode: "day", ym: "", y: 0 };
// 발달상권 10곳 합(서울시 화면 동네 고르기 첫 칸과 같은 이름): 밤마다 10곳 값을 더함, 한 곳이라도 빈 밤은 비움
export const TOT = "발달상권 10곳 합";
function addTot(j) {
  const ks = Object.keys(j.areas).filter((k) => k !== TOT), L = j.areas[ks[0]].n.length, t = {};
  for (const k of ["n", "l"]) t[k] = Array.from({ length: L }, (_, i) => { let s = 0; for (const x of ks) { const v = j.areas[x][k]?.[i]; if (v == null) return null; s += v; } return s; });
  j.areas[TOT] = t;
}
// 첫 화면 달: 마지막 달은 자료가 덜 차 「붐빈 밤 0번」·빈 막대로 열려 통계가 비어 보임 →
//   시범 동네(area) 자료가 그 달 모든 밤에 있고 붐빈 밤이 한 번 이상인 가장 최근 달(24달 안), 없으면 마지막 달
//   월별·연도별 첫 해도 그 달의 해(일별과 같은 해로 열림)
function firstYm(area) {
  const [ty, tm] = ST.j.to.split("-").map(Number), a = ST.j.areas[area] ? area : Object.keys(ST.j.areas)[0];
  for (let k = 0; k < 24; k++) {
    const x = ty * 12 + tm - 1 - k, y = Math.floor(x / 12), m = (x % 12) + 1;
    const f = iOf(y, m, 1), e = iOf(y, m + 1, 1) - 1;
    if (f < 0) break;
    if (e > len() - 1) continue;
    let full = true;
    for (let i = f; i <= e && full; i++) if (val(a, "n", i) == null) full = false;
    if (full && agg(a, f, e).busy > 0) return `${y}-${String(m).padStart(2, "0")}`;
  }
  return `${ty}-${String(tm).padStart(2, "0")}`;
}
export function loadStats(done, area = "종로·을지로") {
  fetch("/stats.json").then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((j) => {
    addTot(j);
    ST.j = j;
    ST.ym = firstYm(area);
    ST.y = +ST.ym.slice(0, 4);
    done();
  }).catch(() => { ST.bad = true; done(); });
}

const DAY = 864e5, W = "일월화수목금토";
const t0 = () => Date.parse(ST.j.from + "T00:00:00Z");
const len = () => ST.j.areas[Object.keys(ST.j.areas)[0]].n.length;
const dOf = (i) => new Date(t0() + i * DAY);
const iOf = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - t0()) / DAY);
const dayTxt = (i) => { const t = dOf(i); return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${W[t.getUTCDay()]})`; };
const idOf = (i) => dOf(i).toISOString().slice(0, 10);
const yOf = (i) => dOf(i).getUTCFullYear();
const val = (a, k, i) => { const v = ST.j.areas[a]?.[k]?.[i]; return v == null ? null : v * ST.j.unit; };
// 평소 대비(%): 같은 요일 지난 4주 가운데 자료 있는 밤이 둘 넘을 때만
function pOf(a, i) {
  const v = val(a, "n", i);
  if (v == null) return null;
  const xs = [7, 14, 21, 28].map((k) => val(a, "n", i - k)).filter((x) => x != null);
  return xs.length >= 2 ? Math.round((v / (xs.reduce((t, x) => t + x, 0) / xs.length) - 1) * 100) : null;
}
function agg(a, from, to) {
  from = Math.max(0, from); to = Math.min(len() - 1, to);
  let s = 0, c = 0, ls = 0, lc = 0, busy = 0, cnt = 0, mx = null;
  for (let i = from; i <= to; i++) {
    const v = val(a, "n", i);
    if (v == null) continue;
    s += v; c++;
    const l = val(a, "l", i);
    if (l != null) { ls += l; lc++; }
    const p = pOf(a, i);
    if (p != null) { cnt++; if (p > 10) busy++; }
    if (!mx || v > mx.v) mx = { i, v, p };
  }
  return { avg: c ? s / c : null, late: lc ? ls / lc : null, busy, cnt, mx, c };
}
// 한 해 전 같은 날짜 범위(2월 29일은 3월 1일로)
const back = (i) => { const t = dOf(i); return iOf(t.getUTCFullYear() - 1, t.getUTCMonth() + 1, t.getUTCDate()); };
function yoy(a, from, to) {
  const now = agg(a, from, to), b0 = back(from), b1 = back(Math.min(to, len() - 1));
  if (b1 < 0) return null;
  const old = agg(a, b0, b1);
  return now.avg && old.avg ? Math.round((now.avg / old.avg - 1) * 100) : null;
}
const sg = (p) => (p == null ? "–" : (p > 0 ? "+" : "") + p + "%");
// 사람 수는 늘 「만 명」 꼴 하나로(한 표 안에 「13.6만 명」과 「10,000명」이 섞이지 않게): 1만 넘으면 소수 첫째 자리, 1만 아래는 둘째 자리(0.56만)
const man = (x) => { if (x == null) return "–"; const r = Math.round(x / 1e3) / 10; return r >= 1 ? r.toFixed(1) + "만" : (Math.round(x / 100) / 100).toFixed(2) + "만"; };
const ppl = (x) => (x == null ? "–" : man(x) + " 명");
// 붐빈 밤 기준 한 줄(숫자 칸·표 머리가 같은 말)
const BUSY = "같은 요일 지난 4주 평균보다 10% 넘게 많은 밤";
// 자료 없는 밤(통계표 마지막 날 등): 막대를 0처럼 비우지 않고 「자료 없음」 표, 까닭은 막대 아래 한 줄
//   (analysis/고도화/통계표_만들기.py: 밤은 19~23시와 다음 날 0~3시 9시각이 다 있을 때만 셈, 통계표 마지막 날 밤은 다음 날 새벽 자료가 없어 빔)
const NOTE_NA = "밤은 그날 19시~다음 날 새벽 3시 9시각이 다 있어야 셈, 다음 날 새벽 자료가 아직 이 통계표에 없음(서울 생활인구는 4~5일 늦게 공개)";
// 눈금: 0부터 1·2·5 단위 4~5칸
function scale(mx) {
  const raw = Math.max(mx, 1) / 4, pw = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * pw).find((s) => s >= raw - 1e-9);
  return { step, top: Math.ceil(mx / step - 1e-9) * step || step };
}

// 기간: 일별 = 고른 달, 월별·연도별 = 고른 해
function period() {
  const [fy] = ST.j.from.split("-").map(Number), [ty, tm, td] = ST.j.to.split("-").map(Number);
  if (ST.mode === "day") {
    const [y, m] = ST.ym.split("-").map(Number);
    return { from: iOf(y, m, 1), to: Math.min(iOf(y, m + 1, 1) - 1, len() - 1), name: `${y}년 ${m}월`, prev: `${y - 1}년 ${m}월` };
  }
  const y = ST.y, part = y === ty && (tm < 12 || td < 31);
  return { from: iOf(y, 1, 1), to: Math.min(iOf(y + 1, 1, 1) - 1, len() - 1), name: `${y}년${part ? `(1~${tm}월)` : ""}`, prev: `${y - 1}년${part ? ` 같은 기간` : ""}`, fy, part };
}

function bars(a, P, picks) {
  const [fy] = ST.j.from.split("-").map(Number), [ty, tm] = ST.j.to.split("-").map(Number);
  let cols = [];
  if (ST.mode === "day") {
    for (let i = P.from; i <= P.to; i++) {
      const v = val(a, "n", i), p = pOf(a, i), t = dOf(i), w = t.getUTCDay(), id = idOf(i);
      cols.push({ v, na: v == null, lv: p == null ? 0 : level(p).lv, x: String(t.getUTCDate()), x2: W[w], we: w === 5 || w === 6, tip: v == null ? `${dayTxt(i)} 밤 자료 없음` : `${dayTxt(i)} 밤 ${ppl(v)}${p == null ? "" : `, 평소 ${W[w]}요일보다 ${sg(p)}`}`, pick: picks.has(id) && v != null ? id : "" });
    }
  } else if (ST.mode === "month") {
    for (let m = 1; m <= 12; m++) {
      if (ST.y === ty && m > tm) break;
      const f = iOf(ST.y, m, 1), e = Math.min(iOf(ST.y, m + 1, 1) - 1, len() - 1), g = agg(a, f, e), q = yoy(a, f, e);
      cols.push({ v: g.avg, x: `${m}월`, x2: sg(q), up: q, old: ST.y <= 2022, tip: `${ST.y}년 ${m}월 밤 평균 ${ppl(g.avg)}, 전년 같은 달보다 ${sg(q)}, 붐빈 밤 ${g.busy}번` });
    }
  } else {
    for (let y = fy; y <= ty; y++) {
      const f = iOf(y, 1, 1), e = Math.min(iOf(y + 1, 1, 1) - 1, len() - 1), g = agg(a, f, e), q = y > fy ? yoy(a, f, e) : null;
      cols.push({ v: g.avg, x: `${y}`, x2: y === fy ? "" : sg(q), up: q, old: y <= 2022, part: y === ty && tm < 12, sel: y === ST.y, tip: `${y}년${y === ty && tm < 12 ? `(1~${tm}월)` : ""} 밤 평균 ${ppl(g.avg)}${y > fy ? `, 전년보다 ${sg(q)}` : ""}`, y });
    }
  }
  const mx = Math.max(...cols.map((c) => c.v || 0)), { step, top } = scale(mx), mi = cols.findIndex((c) => c.v === mx);
  const grid = [];
  for (let v = 0; v <= top + 1e-6; v += step) grid.push(`<i style="bottom:${((v / top) * 100).toFixed(2)}%"><b>${+(v / 1e4).toFixed(step < 1e4 ? 1 : 0)}</b></i>`);
  const lab = ST.mode !== "day";
  const col = (c, k) => {
    if (c.na) return `<div class="cl na" title="${esc(c.tip)}"><span class="nab" aria-label="${esc(c.tip)}">–</span></div>`;
    const h = c.v == null ? 0 : (c.v / top) * 100, cls = ["b", ST.mode === "day" ? `l${c.lv}` : "", c.old ? "old" : "", c.sel ? "sel" : ""].filter(Boolean).join(" ");
    const top1 = (lab || k === mi) && c.v != null ? `<span class="bv${k === mi ? " mx" : ""}" style="bottom:${h.toFixed(2)}%">${man(c.v)}</span>` : "";
    const bar = c.pick ? `<button type="button" class="${cls}" style="height:${h.toFixed(2)}%" data-act="pick" data-n="${esc(c.pick)}" title="${esc(c.tip)} · 눌러서 그 밤 시각별 예보와 실제 보기" aria-label="${esc(c.tip)}, 그 밤 시각별 예보와 실제 보기"></button>`
      : c.y ? `<button type="button" class="${cls}" style="height:${h.toFixed(2)}%" data-act="sty" data-y="${c.y}" title="${esc(c.tip)}" aria-label="${esc(c.tip)}"></button>`
      : `<i class="${cls}" style="height:${h.toFixed(2)}%" title="${esc(c.tip)}"></i>`;
    return `<div class="cl${c.pick ? " pk" : ""}">${top1}${bar}</div>`;
  };
  const xl = (c) => `<span class="x${c.we ? " we" : ""}${ST.mode === "day" && !(+c.x === 1 || +c.x % 5 === 0) ? " sm" : ""}">${esc(c.x)}${c.x2 != null && c.x2 !== "" ? `<small class="${c.up > 0 ? "pl" : c.up < 0 ? "mn" : ""}">${esc(c.x2)}</small>` : ""}${c.part ? `<small>1~${tm}월</small>` : ""}</span>`;
  const na = cols.filter((c) => c.na);
  const naNote = na.length ? `<p class="nanote"><b>자료 없음</b>${esc(na.map((c) => c.tip.replace(/ 밤 자료 없음$/, "")).join(", "))} · ${esc(NOTE_NA)}</p>` : "";
  return `<div class="sbars" style="--n:${cols.length}" role="img" aria-label="${esc(a)} ${esc(P.name)} 밤 평균 인구 막대 그림, 표는 아래 「숫자로 보기」">
    <div class="pl0"><div class="gl" aria-hidden="true">${grid.join("")}</div><div class="cols">${cols.map(col).join("")}</div></div>
    <div class="xs" aria-hidden="true">${cols.map(xl).join("")}</div></div>${naNote}
    <details class="nums2"><summary>숫자로 보기</summary><div class="tw"><table><thead><tr><th>${ST.mode === "day" ? "밤" : ST.mode === "month" ? "달" : "해"}</th><th>밤 평균 인구</th><th>${ST.mode === "day" ? "평소 대비" : "전년 대비"}</th></tr></thead>
      <tbody>${cols.map((c) => `<tr><td>${esc(ST.mode === "day" ? c.tip.split(" 밤 ")[0] : c.x + (ST.mode === "month" ? "" : "년"))}</td><td>${c.na ? "자료 없음" : ppl(c.v)}</td><td>${esc(ST.mode === "day" ? (c.tip.match(/보다 (.+)$/)?.[1] || "–") : c.x2 || "–")}</td></tr>`).join("")}</tbody></table></div></details>`;
}

// 서울시 화면이 부름: area = 고른 동네, areas = 동네 순서, picks = 시각별 예보·실제가 있는 밤(지난 밤 데이터로 열 수 있음), tail = 그 아래 붙일 글(시연 밤 건의)
export function statsSection({ area, areas, picks, tail = "" }) {
  const head = `<div class="sth"><div><p class="k">일·월·년 통계 · 정책 자료</p><h2>발달상권 10곳 밤 인구</h2></div>
    <div class="seg" role="group" aria-label="통계 단위">${[["day", "일별"], ["month", "월별"], ["year", "연도별"]].map(([k, t]) => `<button type="button" data-act="stm" data-m="${k}" aria-pressed="${ST.mode === k}">${t}</button>`).join("")}</div></div>`;
  if (ST.bad) return `<section class="sts" id="stats" aria-label="일·월·년 통계">${head}<p class="none">통계 자료를 못 읽었어요, 새로 고쳐 주세요</p>${tail}</section>`;
  if (!ST.j) return `<section class="sts" id="stats" aria-label="일·월·년 통계">${head}<p class="none">통계 자료 불러오는 중</p>${tail}</section>`;
  const [fy, fm] = ST.j.from.split("-").map(Number), [ty, tm] = ST.j.to.split("-").map(Number);
  const P = period(), a = area === TOT || areas.includes(area) ? area : areas[0], g = agg(a, P.from, P.to), q = yoy(a, P.from, P.to);
  const months = [];
  for (let y = ty; y >= fy; y--) for (let m = y === ty ? tm : 12; m >= (y === fy ? fm : 1); m--) months.push(`${y}-${String(m).padStart(2, "0")}`);
  const years = [];
  for (let y = ty; y >= fy; y--) years.push(y);
  const pick = ST.mode === "day"
    ? `<label class="sel2"><span>달</span><select data-ch="stym">${months.map((k) => { const [y, m] = k.split("-"); return `<option value="${k}"${k === ST.ym ? " selected" : ""}>${y}년 ${+m}월</option>`; }).join("")}</select></label>`
    : `<label class="sel2"><span>해</span><select data-ch="sty">${years.map((y) => `<option value="${y}"${y === ST.y ? " selected" : ""}>${y}년${y === ty && tm < 12 ? `(1~${tm}월)` : ""}</option>`).join("")}</select></label>`;
  const ctl = `<div class="sctl"><label class="sel2"><span>동네</span><select data-ch="sta">${[TOT, ...areas].map((x) => `<option${x === a ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>${pick}</div>`;
  const mx = g.mx;
  const tiles = `<div class="stiles">
    <div><p class="l">밤 평균 인구</p><p class="v">${man(g.avg)}<small>명</small></p><p class="c">19시~새벽 3시 · 늦은 밤(0~3시) ${ppl(g.late)}</p></div>
    <div><p class="l">전년 같은 기간 대비</p><p class="v">${sg(q)}</p><p class="c">${esc(P.prev)}보다</p></div>
    <div><p class="l">붐빈 밤</p><p class="v">${g.busy}<small>번</small></p><p class="c">${g.busy ? `${g.cnt}밤 중 · ${BUSY}` : `${g.cnt}밤 중 ${BUSY}이 없었음`}</p></div>
    <div><p class="l">가장 붐빈 밤</p><p class="v sm">${mx ? esc(dayTxt(mx.i)) : "–"}</p><p class="c">${mx ? `${ppl(mx.v)}${mx.p != null ? ` · 평소보다 ${sg(mx.p)}` : ""}` : ""}</p></div></div>`;
  const leg = ST.mode === "day"
    ? `<p class="leg">${[1, 2, 3, 4].map((k) => lvTag(k, ["", "여유 −10% 아래", "보통 ±10%", "약간 붐빔 +10% 넘음", "붐빔 +30% 넘음"][k])).join("")}<span class="pkl"><i></i>점 있는 밤: 눌러서 시각별 AI 예보와 실제 보기</span></p>`
    : `<p class="leg">${ST.mode === "year" || ST.y <= 2022 ? `<span class="ob"><i></i>옅은 막대 2017~2022년: 옛 생활인구를 지금 방식에 맞춘 값</span>` : ""}${ST.mode === "year" ? `<span class="nb"><i></i>진한 막대 2023년부터: 서울 생활인구 그대로</span>` : ""}${ST.mode === "year" ? `<span>${ty}년은 1~${tm}월 · 막대를 누르면 그해 표</span>` : `<span>아래 숫자: 전년 같은 달 대비</span>`}</p>`;
  const rows = areas.map((x) => ({ x, g: agg(x, P.from, P.to), q: yoy(x, P.from, P.to) })).sort((u, v) => (v.g.avg || 0) - (u.g.avg || 0));
  rows.push({ x: TOT, g: agg(TOT, P.from, P.to), q: yoy(TOT, P.from, P.to), tot: 1 });   // 맨 아래 합계 줄(10곳을 더한 밤마다 값으로 셈, 붐빈 밤도 합한 인구 기준)
  const table = `<h3>발달상권 10곳 · ${esc(P.name)}</h3>
    <div class="tw"><table class="s10"><thead><tr><th>동네</th><th>밤 평균 인구</th><th>전년 대비</th><th>붐빈 밤</th><th>늦은 밤(0~3시)</th><th>가장 붐빈 밤</th></tr></thead>
      <tbody>${rows.map(({ x, g: r, q: rq, tot }) => `<tr${[x === a ? "me" : "", tot ? "tot" : ""].filter(Boolean).length ? ` class="${[x === a ? "me" : "", tot ? "tot" : ""].filter(Boolean).join(" ")}"` : ""}><td><button type="button" data-act="sta" data-a="${esc(x)}" aria-pressed="${x === a}">${esc(x)}</button></td><td>${ppl(r.avg)}</td><td class="${rq > 0 ? "pl" : rq < 0 ? "mn" : ""}">${sg(rq)}</td><td>${r.busy}번</td><td>${ppl(r.late)}</td><td>${r.mx ? `${esc(dayTxt(r.mx.i))}${r.mx.p != null ? ` ${sg(r.mx.p)}` : ""}` : "–"}</td></tr>`).join("")}</tbody></table></div>`;
  const pol = `<h3>정책에 쓰는 곳</h3><ul class="pol">
    <li><b>붐빈 밤 · 가장 붐빈 밤</b><span>현장 안전 관리 인력을 둘 날과 동네를 고를 때</span></li>
    <li><b>늦은 밤(0~3시) 인구</b><span>올빼미버스(심야버스) 노선·배차를 검토할 때</span></li>
    <li><b>전년 같은 기간 대비</b><span>골목상권 지원 사업 전후를 견줄 때</span></li></ul>`;
  return `<section class="sts" id="stats" aria-label="일·월·년 통계">
    ${head}${ctl}
    <h3 class="stt">${esc(a)} · ${ST.mode === "year" ? `${fy}~${ty}년 해마다 평균 인구 · 숫자 칸과 표는 ${esc(P.name)}` : `${esc(P.name)} ${ST.mode === "day" ? "밤마다" : "달마다"} 평균 인구`}</h3>
    ${tiles}
    ${bars(a, P, picks)}
    ${leg}
    ${table}
    ${pol}
    ${tail}
    <p class="src">자료: ${esc(ST.j.src)} · ${esc(ST.j.from.replaceAll("-", "."))}~${esc(ST.j.to.replaceAll("-", "."))} ${num(len())}밤 · 밤 = 그날 19시~다음 날 3시 · 평소 = 같은 요일 지난 4주 평균</p>
  </section>`;
}
// 서울시 화면 click·change에서 부름, 바뀌었으면 true
export function statsAct(b) {
  const a = b.dataset.act;
  if (a === "stm" && ST.mode !== b.dataset.m) { ST.mode = b.dataset.m; return true; }
  if (a === "sty") { ST.y = +b.dataset.y; return true; }
  return false;
}
export function statsCh(el) {
  const k = el.dataset.ch;
  if (k === "stym") { ST.ym = el.value; return true; }
  if (k === "sty") { ST.y = +el.value; return true; }
  return false;
}
