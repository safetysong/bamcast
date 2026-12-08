// 손님 앱(어두운 판): ① 갈 곳(동네 예보 + 코스) → 오늘 밤 티켓 → 계산할 때 계산대 QR 찍기 → 결제 금액 → ✓ 할인 / ✕ 이미 씀 / ! 다른 가게
// 로그인 없음, 티켓 번호는 이 폰에만, 카메라는 「카메라 켜기」를 누를 때만 켬
import { ROOM, store, esc, won, num, discount, hoursLabel, kstClock, level, STATUS_LV, lvTag, api, connect, readPay, scanner } from "./ui.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const TK = "t." + (ROOM || "live");
const HOLD_MS = 5 * 60e3;
const THUMB = { 한식: "한식", "고기·구이": "구이", "치킨·호프": "호프", 이자카야: "술집", 분식: "분식", 카페: "카페" };
const I = {
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H7l1.5-2h7L17 6h1.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.8"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  bang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19.2v.1"/></svg>',
};

const S = {
  snap: null, view: "home", link: "", started: false, busy: false, err: "", note: "",
  people: Math.min(10, Math.max(1, +store.get("people") || 2)), menu: "", pick: null,
  tk: store.get(TK), ticket: null, pending: null,
  cam: null, camOn: false, digits: "", hold: null, amount: "", result: null,
};

// ---------- 주소 뒤 #t=티켓(같이 가는 사람이 연 링크), #pay=가게.번호(폰 기본 카메라로 계산대 QR을 찍어 들어옴) ----------
function readHash() {
  const h = location.hash.slice(1);
  if (!h) return;
  const p = new URLSearchParams(h);
  if (/^[A-Z0-9]{8}$/.test(p.get("t") || "")) { S.tk = p.get("t"); store.set(TK, S.tk); S.view = "ticket"; }
  if (/^[a-z]{2,3}\.\d{6}$/.test(p.get("pay") || "")) S.pending = p.get("pay");
  history.replaceState(null, "", location.pathname + location.search);
}
readHash();
// 앱이 이미 열린 채로 계산대 QR 주소가 다시 들어오면(같은 탭) 주소 뒤만 바뀜 → 그 자리에서 처리
addEventListener("hashchange", () => {
  readHash();
  if (!S.started) return;
  if (S.pending) {
    const code = S.pending; S.pending = null;
    stopCam(); S.sheet = ""; S.result = null;
    if (S.ticket) return check(code);
    S.view = "home"; S.note = "먼저 코스를 골라 티켓을 받은 뒤, 계산할 때 QR을 다시 찍어 주세요"; render();
  } else conn.refresh(true);
});

const conn = connect({ params: () => ({ t: S.tk || "" }), onSnap, onLink: (s) => { S.link = s; const d = document.getElementById("dot"); if (d) d.className = "dot " + s; } });

function onSnap(d) {
  S.snap = d;
  if (d.noroom) { S.view = "noroom"; stopCam(); return render(); }
  if (S.tk && d.myTicket) {
    if (d.myTicket.gone) { S.tk = null; S.ticket = null; store.set(TK, null); if (S.view === "ticket") S.view = "home"; }
    else S.ticket = d.myTicket;
  }
  if (!S.started) {
    S.started = true;
    if (S.ticket && S.view === "home") S.view = "ticket";
    if (S.pending) {
      const code = S.pending; S.pending = null;
      if (S.ticket) return check(code);
      S.note = "먼저 코스를 골라 티켓을 받은 뒤, 계산할 때 QR을 다시 찍어 주세요";
    }
  }
  if (["home", "ticket", "noroom"].includes(S.view)) render();
}

// ---------- 코스 고르기: 사장님이 「여유」를 누른 골목 가게 먼저, 그다음 지금 할인되는 곳, 가까운 곳(광고비로 순서를 바꾸지 않음) ----------
const nextHour = (h) => { const hs = S.snap.fc.h; return hs[(hs.indexOf(h) + 1) % hs.length]; };
function couponNow(s) {
  const d = S.snap, h = d.clock, left = d.cp?.per?.[s.id]?.left ?? 0;
  return s.offer > 0 && s.status !== "만석" && (s.hours.includes(h) || s.hours.includes(nextHour(h))) && left > 0;
}
const score = (s) => (s.status === "여유" ? 0 : 100) + (couponNow(s) ? 0 : 50) + s.walk;
const byScore = (a, b) => score(a) - score(b);
function course() {
  const shops = S.snap.shops;
  if (S.pick) { const ps = S.pick.map((id) => shops.find((s) => s.id === id)).filter(Boolean); if (ps.length) return ps; }
  const ok = shops.filter((s) => s.status !== "만석" && (s.seats || 0) >= S.people);
  const first = ok.filter((s) => !S.menu || s.menu === S.menu).sort(byScore)[0];
  if (!first) return [];
  const second = ok.filter((s) => s.id !== first.id && s.menu !== first.menu).sort(byScore)[0];
  return second ? [first, second] : [first];
}
function ago(t) {
  if (!t) return "";
  const m = Math.max(0, Math.round((S.snap.now - t) / 60e3));
  return m < 1 ? "방금" : m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간 전`;
}
const statusTag = (s) => lvTag(STATUS_LV[s.status] || 2, s.status) + (s.t ? `<span>${ago(s.t)}</span>` : "");
const dealTag = (s) => (couponNow(s)
  ? `<span class="deal">1인 ${won(s.offer)} 할인<small>결제의 ${S.snap.rate}%까지</small></span>`
  : `<p class="nodeal">${s.status === "만석" ? "지금 만석" : "지금 할인 없음"}</p>`);
const pctText = (p) => (p > 0 ? `평소보다 <em>${p}% 많아요</em>` : p < 0 ? `평소보다 <em>${-p}% 적어요</em>` : "평소와 <em>비슷해요</em>");
const hhmm = (s) => s.replace(/^0(\d):/, "$1:");

// ---------- 그리기 ----------
function top(title, right) {
  return `<header class="top"><h1>${title}</h1>${right || ""}</header>`;
}
const linkPill = () => `<span class="pill"><i class="dot ${S.link}" id="dot"></i>${S.snap ? S.snap.clock + ":00" : ""}</span>`;

function homeView() {
  const d = S.snap, fc = d.fc, h = d.clock, nx = nextHour(h), hi = fc.h.indexOf(nx);
  const p = fc.r[hi], L = level(p);
  const [y, mo, da] = fc.night.split("-").map(Number);
  const last = fc.w === "토" || fc.w === "일" ? fc.last.토요일 : fc.last.평일;
  const st = fc.last.역.split(", ");
  // 막대: 다음 시각까지는 맨 위 큰 글과 같은 1시간 앞 예보, 그 뒤는 낮 12시 예보(같은 시각 숫자가 두 곳에서 다르지 않게)
  const from = fc.h.indexOf(h), upto = Math.max(hi, from);
  const strip = fc.h.slice(from).map((x, i) => {
    const v = (from + i <= upto ? fc.r : fc.n)[from + i], l = level(v);
    return `<div class="${i === 0 ? "now" : ""}"><span class="col lv${l.lv}"><i style="height:${Math.round(4 + Math.min(40, Math.max(0, v)) * 1)}px"></i></span><span class="v">${v > 0 ? "+" : ""}${v}%</span><span class="h">${x}시</span></div>`;
  }).join("");
  const cs = course();
  const menus = [...new Set(d.shops.map((s) => s.menu))];
  const conds = `<div class="conds" role="group" aria-label="조건">
    <span class="step"><button data-act="ppl" data-d="-1" aria-label="한 명 빼기">−</button><span>${S.people}명</span><button data-act="ppl" data-d="1" aria-label="한 명 더하기">+</button></span>
    <button class="chip" data-act="menu" data-m="" aria-pressed="${!S.menu}">아무거나</button>
    ${menus.map((m) => `<button class="chip" data-act="menu" data-m="${esc(m)}" aria-pressed="${S.menu === m}">${esc(m)}</button>`).join("")}
  </div>`;
  const stop = (s, i) => `<li><button class="stop" data-act="shop" data-id="${s.id}" data-slot="${i}">
      <span class="thumb">${esc(THUMB[s.menu] || "")}</span>
      <span class="b"><span class="ord">${i + 1}차 · 걸어서 ${s.walk}분</span><span class="nm" style="display:block">${esc(s.name)}</span>
      <span class="meta"><span>${esc(s.menu)} · 1인 ${num(s.price / 1000)}천 원</span>${statusTag(s)}</span>${dealTag(s)}</span></button></li>`;
  const list = cs.length
    ? `<ol class="course">${cs.map((s, i) => (i ? `<li class="gap">그다음</li>` : "") + stop(s, i)).join("")}</ol>
       <p class="why"><b>고른 까닭</b> 사장님이 「여유」를 누른 골목 가게 먼저, 그다음 지금 할인되는 곳, 가까운 곳 순이에요. 광고비로 순서를 바꾸지 않아요.</p>`
    : `<p class="empty">${S.people}명이 앉을 골목 가게가 지금 다 찼어요. 인원이나 메뉴를 바꿔 보세요.</p>`;
  return top("홍대·합정", linkPill()) + `
  <section class="hero">
    <p class="eyebrow">${mo}월 ${da}일(${esc(fc.w)}) 밤 다시 보기 · 시연</p>
    <h2>${nx}시 홍대·합정<br>${pctText(p)}</h2>
    <p class="fcrow">${lvTag(L.lv, L.name)}<span>1시간 앞 예보</span></p>
    <div class="strip" aria-label="오늘 밤 흐름">${strip}</div>
    <p class="note">평소 같은 요일 대비 · ${fc.h[upto]}시까지 1시간 앞 예보, 그 뒤 낮 12시 예보</p>
    <p class="note">막차 ${esc(st[0])} ${hhmm(last[0])}, ${esc(st[1] || "")} ${hhmm(last[1])}</p>
    <p class="note">처음 보는 가을 ${num(56)}밤 시험에서 1시간 앞 예보가 붐빔을 맞힌 비율 <b>${fc.acc}%</b></p>
  </section>
  ${S.note ? `<p class="err">${esc(S.note)}</p>` : ""}
  <section class="sect">
    <div class="secth"><b>오늘 밤 코스</b><span>골목 참여 가게 ${d.shops.length}곳 중</span></div>
    ${conds}${list}
    <button class="ghost more" data-act="list">다른 골목 가게 보기</button>
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="dock">${cs.length ? `<button class="cta" data-act="take" ${S.busy ? "disabled" : ""}>${S.busy ? "티켓 받는 중" : S.ticket ? "이 코스로 새 티켓 받기" : "이 코스로 티켓 받기"}</button>` : ""}
    ${S.ticket ? `<button class="ghost" data-act="ticket">지금 티켓 보기</button>` : ""}</div>`;
}

function ticketView() {
  const t = S.ticket;
  if (!t) return homeView();
  const next = t.stops.find((s) => s.coupon && !s.coupon.used);
  const row = (s, i) => {
    const c = s.coupon, used = c && c.used, now = next && next.id === s.id;
    const line = !c ? `<p class="s">이 가게는 쿠폰 없음</p>`
      : used ? `<p class="s on">할인 ${won(c.off)} 받음 · 결제 ${won(c.amount)}</p>`
      : `<p class="s on">1인 ${won(c.per)} 할인 · 결제의 ${c.rate}%까지</p>`;
    return `<div class="st ${used ? "used" : ""} ${now ? "now" : ""}"><span class="k">${i + 1}차</span><div class="b">
      <p class="n">${esc(s.name)}</p><p class="s">${esc(s.menu)} · 걸어서 ${s.walk}분 · ${lvTag(STATUS_LV[s.status] || 2, s.status)}</p>${line}</div>
      ${used ? `<span class="stamp" aria-label="${c.used}에 사용"><b>사용</b><em>${c.used}</em></span>` : ""}</div>`;
  };
  return top("오늘 밤 티켓", `<button class="pill" data-act="home">새 코스</button>`) + `
  <div class="tk">
    <div class="tktop"><span class="moon"></span><p class="tkd">${t.t} 받음 · ${t.people}명</p><p class="tkt">홍대·합정 오늘 밤</p></div>
    <div class="perf"><i></i></div>
    ${t.stops.map(row).join("")}
    <p class="tkfoot">${next ? `계산할 때 ${esc(next.name)} 사장님 폰의 QR을 찍으면 할인돼요` : t.stops.some((s) => s.coupon) ? "오늘 밤 쿠폰을 다 썼어요" : "이 티켓에는 쿠폰이 없어요"}</p>
  </div>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="dock">${next ? `<button class="cta" data-act="scan">계산할 때 QR 찍기</button>` : ""}
    <button class="ghost" data-act="share">같이 가는 사람에게 보내기</button></div>`;
}

function scanView() {
  return top("계산대 QR 찍기", `<button class="pill" data-act="back">닫기</button>`) + `
  <section class="pane">
    ${S.camOn
      ? `<div class="cam"><video id="v" playsinline muted></video></div><p class="sub" style="text-align:center">사장님 폰의 QR을 네모 안에 맞춰 주세요</p>`
      : `<div class="camicon">${I.cam}</div><h2>사장님 폰의 QR을 찍어요</h2><p class="sub">계산대 QR을 읽으려고 카메라를 써요. 사진은 남기지 않아요.</p>`}
    <p class="err" id="err" ${S.err ? "" : "hidden"} style="margin:14px 0 0">${esc(S.err)}</p>
  </section>
  <div class="dock">${S.camOn ? "" : `<button class="cta" data-act="cam">카메라 켜기</button>`}<button class="ghost" data-act="code">번호 6자리로 넣기</button></div>`;
}

const PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "del"];
const pad = (act, no00) => `<div class="pad">${PAD.map((k) => k === "del"
  ? `<button class="fn" data-act="${act}" data-k="del" aria-label="지우기">지우기</button>`
  : k === "00" && no00 ? `<span></span>` : `<button data-act="${act}" data-k="${k}">${k}</button>`).join("")}</div>`;

function codeView() {
  const ds = S.digits.padEnd(6, " ").split("");
  return top("번호로 넣기", `<button class="pill" data-act="scan">QR 찍기</button>`) + `
  <section class="pane"><h2>사장님 폰 QR 아래<br>번호 6자리</h2><p class="sub">번호는 30초마다 바뀌어요</p>
    <div class="six" aria-label="넣은 번호 ${esc(S.digits)}">${ds.map((c, i) => `<i class="${i === S.digits.length ? "on" : ""}">${c.trim()}</i>`).join("")}</div>
    <p class="err" ${S.err ? "" : "hidden"} style="margin:14px 0 0">${esc(S.err)}</p></section>
  ${pad("dig", true)}<div style="height:24px"></div>`;
}

function amountView() {
  const h = S.hold, a = +S.amount || 0, off = a >= 1000 ? discount(h.people, h.per, a, h.rate) : 0;
  const how = off && off === h.people * h.per ? `${h.people}명 × ${won(h.per)}` : `결제의 ${h.rate}%까지`;
  return top(esc(h.shop.name), `<button class="pill" data-act="back">취소</button>`) + `
  <section class="pane"><p class="sub" style="margin:0">결제 금액(할인 전)을 넣어 주세요</p>
    <p class="amt ${a ? "" : "zero"}" id="amt">${num(a)}원</p>
    <p class="prev" id="prev">${off ? `할인 <b>${won(off)}</b> · ${how}<br>낼 돈 ${won(a - off)}` : `${h.people}명 × ${won(h.per)}, 결제의 ${h.rate}%까지`}</p>
    <p class="timer" id="timer"></p>
    <p class="err" ${S.err ? "" : "hidden"} style="margin:10px 0 0">${esc(S.err)}</p></section>
  ${pad("amt")}
  <div class="dock"><button class="cta" data-act="pay" ${a >= 1000 && !S.busy ? "" : "disabled"}>${S.busy ? "확인하는 중" : off ? `${won(off)} 할인 받기` : "할인 받기"}</button></div>`;
}

function resultView() {
  const r = S.result;
  if (r.kind === "ok") {
    const how = r.off === r.people * r.per ? `${r.people}명 × ${won(r.per)}` : `결제의 ${r.rate}%까지`;
    return `<div class="res ok" role="dialog" aria-label="할인 확인"><div class="in"><div class="resbody">
      <span class="mark">${I.ok}</span><p class="resl">할인 확인</p><p class="resbig">${won(r.off)} 할인</p>
      <p class="resshop">${esc(r.shop)} · 결제 ${won(r.amount)}</p><p class="clock" id="clk">${kstClock()}</p>
      <p class="resnote">${how}<br>사장님 폰에도 같은 화면이 떴어요</p></div>
      <button class="resbtn" data-act="done">티켓으로</button></div></div>`;
  }
  if (r.kind === "used") {
    return `<div class="res used" role="dialog" aria-label="이미 쓴 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.no}</span><p class="resl">${esc(r.shop || "")}</p><p class="resbig">이미 쓴<br>쿠폰이에요</p>
      <p class="clock" id="clk">${kstClock()}</p><p class="resnote">${esc(r.usedAt)}에 썼어요 · 할인은 한 번만 돼요</p></div>
      <button class="resbtn" data-act="done">티켓으로</button></div></div>`;
  }
  const mine = (r.mine || [])[0];
  return `<div class="res other" role="dialog" aria-label="다른 가게 쿠폰"><div class="in"><div class="resbody">
    <span class="mark">${I.bang}</span><p class="resl">${esc(r.shop || "")}</p><p class="resbig">이 가게 쿠폰이<br>아니에요</p>
    <p class="clock" id="clk">${kstClock()}</p><p class="resnote">${mine ? `이 티켓 쿠폰은 ${esc(mine)}에서 써요` : "이 티켓에 남은 쿠폰이 없어요"}</p></div>
    <button class="resbtn" data-act="done">티켓으로</button></div></div>`;
}

function render() {
  if (!S.snap && S.view !== "noroom") { $app.innerHTML = `<div class="gone"><p>불러오는 중</p></div>`; return; }
  if (S.view === "noroom") { $app.innerHTML = `<div class="gone"><h2>없는 방이에요</h2><p>방 번호 ${esc(ROOM)}를 다시 확인해 주세요. 시험용 방은 연 지 24시간 뒤 지워져요.</p></div>`; $layer.innerHTML = ""; return; }
  if (S.view === "result") { $layer.innerHTML = resultView(); return; }
  $layer.innerHTML = S.sheet || "";
  const v = { home: homeView, ticket: ticketView, scan: scanView, code: codeView, amount: amountView, checking: () => `<div class="gone"><p>확인하는 중</p></div>` }[S.view] || homeView;
  $app.innerHTML = v();
  if (S.view === "amount") tickTimer();
}

// ---------- 가게 판 ----------
function shopSheet(id) {
  const s = S.snap.shops.find((x) => x.id === id);
  if (!s) return;
  const left = S.snap.cp?.per?.[s.id]?.left ?? 0;
  S.sheet = `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-label="${esc(s.name)}"><div class="grab"></div>
    <h3>${esc(s.name)}</h3><p class="meta">${statusTag(s)}</p>
    <div class="rows">
      <div><span class="k">메뉴</span><span class="v">${esc(s.menu)} · 1인 ${won(s.price)}</span></div>
      <div><span class="k">합정역에서</span><span class="v">걸어서 ${s.walk}분</span></div>
      <div><span class="k">할인</span><span class="v">${s.offer ? `1인 ${won(s.offer)} · 결제의 ${S.snap.rate}%까지<br>${hoursLabel(s.hours)}` : "없음"}</span></div>
      <div><span class="k">오늘 남은 쿠폰</span><span class="v">${left}장 / ${S.snap.quota}장</span></div>
    </div>
    <div class="two"><button class="pri" data-act="pick" data-id="${s.id}" data-slot="0">1차로 담기</button><button data-act="pick" data-id="${s.id}" data-slot="1">2차로 담기</button></div>
  </div>`;
  $layer.innerHTML = S.sheet;
}
function listSheet() {
  const rows = [...S.snap.shops].sort((a, b) => (a.status === "만석") - (b.status === "만석") || byScore(a, b)).map((s) => `<li><button data-act="shop" data-id="${s.id}">
    <span class="thumb">${esc(THUMB[s.menu] || "")}</span><span class="b" style="flex:1"><span class="nm" style="display:block">${esc(s.name)}</span>
    <span class="meta"><span>${esc(s.menu)} · 걸어서 ${s.walk}분</span>${lvTag(STATUS_LV[s.status] || 2, s.status)}${couponNow(s) ? `<span style="color:var(--moon);font-weight:700">할인</span>` : ""}</span></span></button></li>`).join("");
  S.sheet = `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-label="골목 가게"><div class="grab"></div><h3>골목 참여 가게</h3><ul class="list">${rows}</ul></div>`;
  $layer.innerHTML = S.sheet;
}
function pick(id, slot) {
  const cur = course().map((s) => s.id), arr = [cur[0], cur[1]];
  const other = 1 - slot;
  if (arr[other] === id) arr[other] = arr[slot];
  arr[slot] = id;
  S.pick = arr.filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
  S.sheet = ""; render();
}

// ---------- 티켓·찍기·금액 ----------
async function take() {
  const ids = course().map((s) => s.id);
  if (!ids.length || S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api("ticket", { people: S.people, stops: ids, lang: "ko" });
  S.busy = false;
  if (!r.ok) { S.err = r.data.error || "티켓을 못 받았어요, 다시 눌러 주세요"; return render(); }
  S.tk = r.data.ticket.id; store.set(TK, S.tk); S.ticket = r.data.ticket; S.pick = null; S.note = ""; S.view = "ticket";
  render(); conn.refresh(true); scrollTo(0, 0);
}
function stopCam() { if (S.cam) { try { S.cam.destroy(); } catch { /* 이미 꺼짐 */ } S.cam = null; } S.camOn = false; }
function showErr(msg) { S.err = msg; const e = document.getElementById("err"); if (e) { e.textContent = msg; e.hidden = !msg; } }
async function startCam() {
  S.err = ""; S.camOn = true; render();
  const v = document.getElementById("v");
  const cam = await scanner(v, onScanText, (msg) => { S.camOn = false; S.err = msg; if (S.view === "scan") render(); });
  if (S.view !== "scan" || !S.camOn) { if (cam) cam.destroy(); return; }
  S.cam = cam;
}
function onScanText(text) {
  const p = readPay(text);
  if (!p) return showErr("밤예보 계산대 QR이 아니에요");
  if (p.room !== ROOM) return showErr(p.room ? `다른 시험 방(${p.room})의 QR이에요` : "이 시험 방의 QR이 아니에요");
  stopCam();
  check(p.code);
}
async function check(code) {
  S.view = "checking"; S.err = ""; render();
  const r = await api("check", { ticket: S.tk, code });
  const d = r.data || {};
  if (d.kind === "ready") { S.hold = { ...d, at: Date.now() }; S.amount = ""; S.view = "amount"; }
  else if (d.kind === "bad") { S.err = "번호가 맞지 않아요, 사장님 폰의 지금 번호를 확인해 주세요"; S.digits = ""; S.view = "code"; }
  else if (d.kind === "used" || d.kind === "other") { S.result = d; S.view = "result"; }
  else { S.err = d.error || "다시 찍어 주세요"; S.view = S.ticket ? "scan" : "home"; }
  render();
}
let timerT = 0;
function tickTimer() {
  clearInterval(timerT);
  const f = () => {
    const el = document.getElementById("timer");
    if (!el || S.view !== "amount") return clearInterval(timerT);
    const left = Math.max(0, S.hold.at + HOLD_MS - Date.now());
    if (!left) { clearInterval(timerT); S.err = "시간이 지났어요, QR을 다시 찍어 주세요"; S.view = "scan"; return render(); }
    el.textContent = `${Math.floor(left / 60e3)}분 ${String(Math.floor(left / 1e3) % 60).padStart(2, "0")}초 안에 넣어 주세요`;
  };
  f(); timerT = setInterval(f, 1000);
}
function typeAmount(k) {
  if (k === "del") S.amount = S.amount.slice(0, -1);
  else if ((S.amount + k).replace(/^0+/, "").length <= 7) S.amount = (S.amount + k).replace(/^0+/, "");
  if (+S.amount > 3000000) S.amount = "3000000";
  S.err = ""; render();
}
async function pay() {
  const a = +S.amount;
  if (a < 1000 || S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api("pay", { ticket: S.tk, hold: S.hold.hold, amount: a });
  S.busy = false;
  const d = r.data || {};
  if (d.kind === "ok") { S.result = d; S.ticket = d.ticket; S.view = "result"; }
  else if (d.kind === "used") { S.result = { ...d, shop: S.hold.shop.name }; S.view = "result"; }
  else { S.err = d.error || "다시 눌러 주세요"; if (r.status === 409) S.view = "scan"; }
  render(); conn.refresh(true);
}
async function share() {
  const url = `${location.origin}/${ROOM ? "?r=" + ROOM : ""}#t=${S.tk}`;
  try {
    if (navigator.share) await navigator.share({ title: "오늘 밤 티켓", url });
    else { await navigator.clipboard.writeText(url); S.err = "링크를 복사했어요"; render(); }
  } catch { /* 보내기를 닫음 */ }
}
setInterval(() => { const c = document.getElementById("clk"); if (c) c.textContent = kstClock(); }, 1000);

// ---------- 누르기 ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "ppl") { S.people = Math.min(10, Math.max(1, S.people + +b.dataset.d)); store.set("people", S.people); S.pick = null; render(); }
  else if (a === "menu") { S.menu = b.dataset.m; S.pick = null; render(); }
  else if (a === "shop") shopSheet(b.dataset.id);
  else if (a === "list") listSheet();
  else if (a === "close") { S.sheet = ""; $layer.innerHTML = ""; }
  else if (a === "pick") pick(b.dataset.id, +b.dataset.slot);
  else if (a === "take") take();
  else if (a === "ticket") { S.view = "ticket"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "home") { S.view = "home"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "scan") { stopCam(); S.view = "scan"; S.err = ""; render(); }
  else if (a === "cam") startCam();
  else if (a === "code") { stopCam(); S.view = "code"; S.digits = ""; S.err = ""; render(); }
  else if (a === "dig") {
    S.digits = b.dataset.k === "del" ? S.digits.slice(0, -1) : (S.digits + b.dataset.k).slice(0, 6);
    S.err = ""; render();
    if (S.digits.length === 6) check(S.digits);
  }
  else if (a === "amt") typeAmount(b.dataset.k);
  else if (a === "pay") pay();
  else if (a === "back") { stopCam(); S.view = S.ticket ? "ticket" : "home"; S.err = ""; render(); }
  else if (a === "done") { S.result = null; S.view = S.ticket ? "ticket" : "home"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "share") share();
});
render();
