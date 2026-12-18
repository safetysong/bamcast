// 둘러보기(tour.html): 왼쪽은 실제 서비스 화면(손님 앱·사장님 앱·웨이팅 관리·서울시 화면), 오른쪽은 안내 카드
// 단계 안을 「차례」로 나눔(고용24 해커톤 둘러보기와 같은 방식): 차례마다 볼 곳만 밝히고 나머지는 어둡게, 카드 글(여기서 볼 것 · AI가 한 일 · 좋은 점)도 차례마다 바뀜
// 다음 차례로 가는 큰 단추가 화면 속 실제 단추를 대신 누름(via), 「이전」은 화면 상태를 되돌리지 않고 앞 차례 설명만 다시 보여 줌
// ?q=1: 핵심만 둘러보기(같은 차례 가운데 고른 것만), 없으면 전체 둘러보기
// 이 둘러보기만의 시연 방을 새로 열어 씀(시연 관리자 화면과 같은 방 열기, 열쇠는 이 기기에만), 화면은 같은 주소의 iframe이라 안의 단추를 찾아 누름
// 숫자: 예보 성적은 /verify.json(분석 결과), 그 밖은 이 방 기록(GET /api/live)에서만, 손으로 쓴 숫자 없음
// 화면 속 단추 이름(data-act)은 tools/녹화본_만들기.mjs와 같음, 바꾸면 둘 다 고침
import { ROOM, esc, won, num, store, api, discount } from "./ui.js";
import * as SC from "./score.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);
const mine = ROOM ? store.get("demo." + ROOM) : null;
const Q = new URLSearchParams(location.search).get("q") === "1";
// 12/19 차례마다 한 번 누름(저절로 넘기기는 너무 빨라 뺌), 위 띠는 이야기 4장
//   옛 주소 ?pitch=1도 같은 판, 위 단계 이름을 누르면 앞 단계를 빠르게 채우고 그 단계로
const QS = Q ? "&q=1" : "";
const SK = "tour4." + ROOM + (Q ? ".q" : "");
const W = (ms) => sleep(ms);
// 12/18 둘러보기를 하나로(전체·핵심 차이가 작았음), 옛 주소 /tour?q=1도 같은 둘러보기
const T = { i: 0, p: 0, max: 0, busy: false, err: "", shop: null, cshop: null, crowd: null, dm: null, wt: null, wq: null, rec: {}, ai: false, V: null };
try { Object.assign(T, JSON.parse(sessionStorage.getItem(SK)) || {}); } catch { /* 저장 안 되는 창 */ }
const save = () => { try { sessionStorage.setItem(SK, JSON.stringify({ i: T.i, p: T.p, max: T.max, venue: T.venue, shop: T.shop, cshop: T.cshop, crowd: T.crowd, crowdPaid: T.crowdPaid, rec: T.rec, dm: T.dm, wt: T.wt, wq: T.wq, dir: T.dir, p4: T.p4, bk: T.bk, bkd: T.bkd, alt: T.alt })); } catch { /* 없음 */ } };

// ---------- 방 ----------
async function openRoom() {
  const r = await api("room", {});
  if (!r.ok || !r.data.room) { $("guide").innerHTML = `<p class="gn">둘러보기</p><h1 class="gt">둘러보기를 못 열었어요</h1><p class="err">${esc(r.data.error || "잠시 뒤 다시 열어 주세요")}</p><div class="go"><button class="cta" onclick="location.reload()">다시 열기</button></div>`; return; }
  store.set("demo." + r.data.room, { keys: r.data.keys, admin: r.data.admin, at: Date.now() });
  const recent = (store.get("demo.list") || []).filter((x) => Date.now() - x.at < 24 * 3600e3);
  store.set("demo.list", [{ room: r.data.room, at: Date.now() }, ...recent].slice(0, 5));
  location.replace("/tour?r=" + r.data.room + QS);
}
const admin = (name, body = {}) => api(name, { ...body, admin: mine.admin });
async function snap(q = {}) {
  try { const r = await fetch("/api/live?" + new URLSearchParams({ r: ROOM, ...q }), { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; }
}
async function setClock(h) {
  const d = await snap();
  if (d && (h === 18 ? d.prep : !d.prep && d.clock === h)) return d;
  const r = await admin("clock", { h });
  if (!r.ok) throw new Error(r.data.error || "시각을 못 바꿨어요");
  await sleep(250);
  return snap();
}
const ticket = () => store.get("t." + ROOM);
// 티켓의 첫 쿠폰 가게(문의·계산대 할인 두 단계가 같은 가게를 씀)
async function firstStop() {
  const tk = ticket();
  const d = tk ? await snap({ t: tk }) : null;
  const c1 = d?.myTicket?.stops?.find((s) => s.coupon);
  if (!c1) throw new Error("「골목 코스」 단계에서 쿠폰을 먼저 받아 주세요");
  T.cshop = { id: c1.id, name: c1.name, per: c1.coupon.per, rate: c1.coupon.rate, people: d.myTicket.people }; save();
  return T.cshop;
}

// ---------- 화면(iframe) ----------
const NAMES = ["owner", "guest", "city"];
const F = Object.fromEntries(NAMES.map((n) => [n, { fr: $("f-" + n), box: $("f-" + n).querySelector(".box"), lab: $("l-" + n), ifr: null, src: "" }]));
const doc = (n) => { try { return F[n].ifr?.contentDocument || null; } catch { return null; } };
// 사장님 앱은 차례마다 그 칸만 보이게(shop.html body[data-tf])
function focus(n, tf) {
  F[n].tf = tf || "";
  const b = doc(n)?.body;
  if (b) { if (tf) b.dataset.tf = tf; else delete b.dataset.tf; }
}
function setSrc(n, src, force = false) {
  const f = F[n];
  if (f.ifr && f.src === src && !force) return Promise.resolve();
  if (!f.ifr) {
    f.ifr = document.createElement("iframe");
    f.ifr.title = f.lab.textContent.trim();
    f.ifr.setAttribute("allow", "camera 'none'; microphone 'none'; geolocation 'none'"); // 계산대 QR은 번호로 넣음(둘러보기가 카메라를 묻지 않게)
    f.box.appendChild(f.ifr);
    layout();
  }
  f.src = src;
  return new Promise((res) => {
    f.ifr.onload = () => { const d = doc(n); d?.addEventListener("scroll", () => paint(n), true); noBar(d); focus(n, f.tf); res(); };
    if (force && f.ifr.getAttribute("src") === src) f.ifr.contentWindow.location.reload(); else f.ifr.src = src;
    setTimeout(res, 8000);
  });
}
// 화면 틀 안 스크롤 막대 감춤(폰 그림 안에 PC 스크롤 막대가 보였음, 12/18), 내리기는 그대로 됨
function noBar(d) { if (!d?.head || d.getElementById("tg-nobar")) return; const s = d.createElement("style"); s.id = "tg-nobar"; s.textContent = "*{scrollbar-width:none}*::-webkit-scrollbar{display:none}"; d.head.appendChild(s); }
function label(n, t) { F[n].lab.innerHTML = `<i></i>${esc(t)}`; F[n].ifr && (F[n].ifr.title = t); }
let SHOWN = [];
function show(list) {
  SHOWN = list;
  NAMES.forEach((n) => (F[n].fr.hidden = !list.includes(n)));
  $("end").hidden = list.length > 0;
  layout();
}
// 폰은 가로 390(실제 폰 폭), 세로는 칸 높이에 맞춰 600~844, 서울시 화면은 가로 980 이상을 칸 폭에 맞춰 줄임
function layout() {
  const st = $("stage"), narrow = innerWidth <= 900;
  const W = st.clientWidth - 40, H = st.clientHeight - 32 - 32;
  const phones = SHOWN.filter((n) => n !== "city");
  for (const n of SHOWN) {
    let s, w, h;
    if (n === "city") {
      w = narrow ? 1000 : Math.max(980, W);
      s = Math.min(1, (narrow ? innerWidth - 32 : W) / w);
      h = narrow ? 760 : Math.max(600, H / s);
    } else {
      w = 390;
      s = narrow ? Math.min(1, (innerWidth - 44) / 390) : Math.min(1, H / 680, (W - (phones.length - 1) * 24) / (phones.length * 390));
      h = narrow ? 720 : Math.min(844, Math.max(600, H / s));
    }
    const f = F[n];
    f.box.style.width = Math.round(w * s) + "px";
    f.box.style.height = Math.round(h * s) + "px";
    if (f.ifr) { f.ifr.style.width = w + "px"; f.ifr.style.height = h + "px"; f.ifr.style.transform = `scale(${s})`; }
  }
}
addEventListener("resize", layout);

// ---------- 볼 곳만 밝히기(화면 안에 어두운 막 + 구멍 + 주황 테두리) ----------
// 안내는 서비스에 없는 주황 테두리라 서비스 모양과 구별됨, 볼 곳이 없는 화면(두 화면 중 지금 안 보는 쪽)은 통째로 어둡게
const HOLES = {}; // n → [선택자|함수...] 또는 "dim"(통째로 어둡게)
// 말풍선(12/19): 볼 곳 바로 옆에 한 문장(차례의 see), 대신 누를 때는 누를 단추 옆에 단추 이름
let BUB = { n: "", tx: "" }, TAPB = null, TAPL = "";
const CSS = `#tg-ov{position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000}
#tg-ov svg{position:absolute;inset:0;width:100%;height:100%}#tg-ov .ring{fill:none;stroke:#FF922B;stroke-width:4}
#tg-ov{transition:opacity .2s}#tg-ov .bub{position:absolute;background:#111827;color:#fff;font-family:"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;font-weight:700;line-height:1.45;letter-spacing:-0.01em;word-break:keep-all;box-shadow:0 6px 22px rgba(0,0,0,.38);border:1.5px solid #FF922B}`;
const find = (d, sel) => (typeof sel === "function" ? sel(d) : d.querySelector(sel));
function rectOf(d, sels) {
  let t = Infinity, l = Infinity, b = -Infinity, r = -Infinity;
  for (const sel of sels) {
    const el = find(d, sel), x = el?.getBoundingClientRect();
    if (!x || (x.width < 2 && x.height < 2)) continue;
    t = Math.min(t, x.top); l = Math.min(l, x.left); b = Math.max(b, x.bottom); r = Math.max(r, x.right);
  }
  return t === Infinity ? null : [l, t, r, b];
}
const SEEN = {};
function paint(n) {
  const d = doc(n);
  if (!d?.body) return;
  let ov = d.getElementById("tg-ov");
  const h = F[n].fr.hidden ? null : HOLES[n];
  if (!h) { if (ov) { ov.remove(); } return; }
  if (!d.getElementById("tg-css")) { const s = d.createElement("style"); s.id = "tg-css"; s.textContent = CSS; d.head.appendChild(s); }
  if (!ov) { ov = d.createElement("div"); ov.id = "tg-ov"; ov.setAttribute("aria-hidden", "true"); d.documentElement.appendChild(ov); }
  const vw = d.documentElement.clientWidth, vh = d.defaultView.innerHeight, p = 6;
  // 볼 곳이 늦게 나타나 다른 것으로 바뀌면(예: 사장님 화면에 새 웨이팅 줄) 그것을 한 번 더 가운데로
  if (h !== "dim" && h.length) { const el = find(d, h[0]); if (el && el !== SEEN[n]) { SEEN[n] = el; center(n, h[0]); } }
  const r = h === "dim" ? null : rectOf(d, h);
  const box = r && [Math.max(3, r[0] - p), Math.max(3, r[1] - p), Math.min(vw - 3, r[2] + p), Math.min(vh - 3, r[3] + p)];
  const bt = !box ? "" : TAPB ? (TAPB.n === n ? TAPB.tx : "") : BUB.n === n ? BUB.tx : "";
  const k = [n, vw, vh, bt, ...(box || [h === "dim" ? "d" : "x"])].map((v) => (typeof v === "number" ? Math.round(v) : v)).join("|");
  if (ov.dataset.k === k) return;
  ov.dataset.k = k;
  // 볼 곳을 아직 못 찾았으면(화면이 바뀌는 중) 막을 걷어 둠, 통째로 어둡게 할 때만 구멍 없이
  if (!box && h !== "dim") { ov.innerHTML = ""; return; }
  const hole = box ? `<rect x="${box[0]}" y="${box[1]}" width="${Math.max(8, box[2] - box[0])}" height="${Math.max(8, box[3] - box[1])}" rx="12" fill="black"/>` : "";
  ov.innerHTML = `<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none"><defs><mask id="tg-m"><rect width="${vw}" height="${vh}" fill="white"/>${hole}</mask></defs>
    <rect width="${vw}" height="${vh}" fill="rgba(6,9,20,.22)" mask="url(#tg-m)"/>${box ? `<rect class="ring" x="${box[0] - 2}" y="${box[1] - 2}" width="${Math.max(8, box[2] - box[0]) + 4}" height="${Math.max(8, box[3] - box[1]) + 4}" rx="14"/>` : ""}</svg>${bt ? bubble(n, bt, box, vw, vh) : ""}`;
}
// 말풍선 자리: 볼 곳 아래가 비면 아래, 아니면 위, 둘 다 좁으면 볼 곳 안 아래쪽, 화면 축소(scale)를 거꾸로 곱해 보이는 글씨는 16px
function bubble(n, tx, box, vw, vh) {
  const sc = (F[n].box.clientWidth / (parseFloat(F[n].ifr?.style.width) || vw)) || 1;
  const fs = Math.min(28, Math.round(16 / sc)), bw = Math.min(vw - 16, Math.round(340 / sc)), pd = Math.round(14 / sc);
  const lines = Math.max(1, Math.ceil((tx.length * fs * 0.98) / (bw - 2 * pd))), bh = lines * fs * 1.45 + Math.round(22 / sc), gap = Math.round(10 / sc);
  const x = Math.max(8, Math.min(vw - bw - 8, box[0]));
  const pos = vh - box[3] - gap > bh + 6 ? `top:${box[3] + gap}px` : box[1] - gap > bh + 6 ? `bottom:${vh - box[1] + gap}px` : `bottom:${Math.max(6, vh - box[3] + gap)}px`;
  return `<div class="bub" style="left:${x}px;${pos};max-width:${bw}px;font-size:${fs}px;padding:${Math.round(10 / sc)}px ${pd}px;border-radius:${Math.round(12 / sc)}px">${esc(tx)}</div>`;
}
setInterval(() => NAMES.forEach(paint), 250);
async function waitFor(n, sel, ms = 10000) {
  const t0 = Date.now();
  for (;;) {
    const d = doc(n), el = d?.body ? find(d, sel) : null;
    if (el && el.getBoundingClientRect().height > 0) return el;
    if (Date.now() - t0 > ms) throw new Error(`${WHO[n]} 화면이 아직 안 바뀌었어요`);
    await sleep(150);
  }
}
const WHO = { owner: "사장님 앱", guest: "손님 앱", city: "서울시 화면" };
function fade(d) { const ov = d.getElementById("tg-ov"); if (!ov) return; ov.style.opacity = "0"; clearTimeout(ov._t); ov._t = setTimeout(() => (ov.style.opacity = "1"), 260); }
// 볼 곳을 세로 가운데 3분의 1쯤으로(이미 그 둘레에 있으면 그대로)
function center(n, sel) {
  const d = doc(n), el = d && find(d, sel);
  if (!el) return;
  const r = el.getBoundingClientRect(), vh = d.defaultView.innerHeight;
  // 넓은 화면(서울시·실시간 현황)은 볼 곳 위를 빈 틈에 맞춰 붙임: 가운데로 두면 틀 맨 위에서 윗글 줄이 반쯤 잘려 보였음
  if (n === "city") {
    if (r.top >= 0 && r.bottom <= vh && d.defaultView.scrollY < 2) return;
    fade(d);
    const prev = el.previousElementSibling?.getBoundingClientRect();
    const off = Math.max(4, Math.min(16, prev ? r.top - prev.bottom - 4 : 16));
    el.scrollIntoView({ block: "start" });
    d.defaultView.scrollBy(0, el.getBoundingClientRect().top - off);
    return;
  }
  const pd0 = d.getElementById("tg-pad"), se = d.scrollingElement || d.documentElement;
  if (se.scrollHeight - (pd0?.offsetHeight || 0) <= vh + 2) { pd0?.remove(); if (d.defaultView.scrollY) d.defaultView.scrollTo(0, 0); return; }
  if (r.top >= vh * 0.18 && r.bottom <= vh * 0.82) return;
  fade(d);
  el.scrollIntoView({ block: r.height > vh * 0.6 ? "start" : "center" });
  // 긴 볼 곳은 맨 위 고정 머리줄 아래 12px에 붙임(머리줄 밑으로 들어가 테두리 윗변이 틀 끝에 붙었음)
  if (r.height > vh * 0.6) {
    const w = d.defaultView, vw = d.documentElement.clientWidth;
    let hb = 0;
    for (let e = d.elementFromPoint(vw / 2, 2); e && e !== d.body; e = e.parentElement) {
      const ps = w.getComputedStyle(e).position;
      if (ps === "fixed" || ps === "sticky") { const b = e.getBoundingClientRect().bottom; if (b < vh * 0.35) hb = b; break; }
    }
    let sc = el.parentElement;
    while (sc && sc !== d.body) { const o = w.getComputedStyle(sc).overflowY; if ((o === "auto" || o === "scroll") && sc.scrollHeight > sc.clientHeight) break; sc = sc.parentElement; }
    const dy = el.getBoundingClientRect().top - (hb + 12);
    if (sc && sc !== d.body) sc.scrollBy(0, dy); else w.scrollBy(0, dy);
  }
  // 맨 아래 줄이라 더 못 올라가면(아래 고정 단추에 가림) 끝에 빈 여백을 붙여 한 번 더 올림
  //   여백은 볼 곳을 아래 고정 단추 위로 올릴 만큼만(45vh로 붙였더니 아무것도 없는 곳까지 내려갔음, 12/18), 다음 차례에서 걷음
  const need = Math.ceil(el.getBoundingClientRect().bottom - vh * 0.72);
  if (need > 0 && !d.getElementById("tg-pad")) {
    let sc = el.parentElement;
    while (sc && sc !== d.body) { const o = d.defaultView.getComputedStyle(sc).overflowY; if ((o === "auto" || o === "scroll") && sc.scrollHeight > sc.clientHeight) break; sc = sc.parentElement; }
    const pad = d.createElement("div"); pad.id = "tg-pad"; pad.style.cssText = `height:${Math.min(need, Math.round(vh * 0.45))}px;pointer-events:none`;
    (sc || d.body).appendChild(pad);
    el.scrollIntoView({ block: "center" });
  }
}
// 차례의 볼 곳 정하기: holes = { guest: [선택자...], owner: "dim" }
async function spot(holes = {}, tx = "") {
  for (const n of NAMES) { delete HOLES[n]; doc(n)?.getElementById("tg-pad")?.remove(); }
  Object.assign(HOLES, holes);
  BUB = { n: Object.entries(holes).find(([, h]) => h !== "dim" && h?.length)?.[0] || "", tx };
  for (const [n, h] of Object.entries(holes)) {
    if (h === "dim" || !h.length) continue;
    await waitFor(n, h[0], 8000).catch(() => null);
    center(n, h[0]);
  }
  NAMES.forEach(paint);
}
// 큰 단추가 화면 속 단추를 대신 누름: 누를 단추를 밝히고 옆 말풍선에 단추 이름을 1.2초 보인 뒤 누름(눈이 오른쪽 글에서 왼쪽 단추로 옮겨 가는 시간), 누른 뒤 0.8초 쉼
async function tap(n, sel) {
  const el = await waitFor(n, sel);
  const keep = HOLES[n];
  HOLES[n] = [sel]; TAPB = { n, tx: TAPL || "여기를 눌러요" }; center(n, sel); paint(n);
  try {
    await W(1200);
    const cur = find(doc(n), sel) || el;
    if (cur.disabled) throw new Error("화면 속 단추가 아직 눌리지 않아요");
    cur.click();
  } finally { TAPB = null; HOLES[n] = keep; paint(n); }
  await W(800);
}
// 숫자 넣기: 숫자판을 한 번만 밝히고 한 자에 0.2초(사람이 숫자를 따라 읽는 빠르기)
async function digits(n, act, ds) {
  const first = `[data-act="${act}"][data-k="${ds[0]}"]`;
  await waitFor(n, first);
  const keep = HOLES[n], padOf = (d) => d.querySelector(first)?.closest(".pad") || d.querySelector(first);
  HOLES[n] = [padOf]; TAPB = { n, tx: TAPL || "숫자를 눌러요" }; center(n, padOf); paint(n);
  try {
    await sleep(900);
    for (const c of ds) {
      const k = find(doc(n), `[data-act="${act}"][data-k="${c}"]`);
      if (!k || k.disabled) throw new Error("화면 속 숫자 단추가 아직 눌리지 않아요");
      k.click();
      await sleep(200);
    }
  } finally { TAPB = null; HOLES[n] = keep; paint(n); }
  await sleep(600);
}

// ---------- 내용 ----------
// 조사 「로/으로」: 받침이 있으면(ㄹ 받침 빼고) 「으로」
const ro = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 && c % 28 && c % 28 !== 8 ? `${w}으로` : `${w}로`; };
const B = { ai1: ["ai1", "붐빔 예보 AI"], ai2: ["ai2", "귀가 예보 AI"], cl: ["cl", "밤 비서 AI"] };
const offAI = () => (T.ai ? "" : " · 지금은 AI 대신 정해진 문장으로 보여요");
const ownerUrl = (id) => `/shop?r=${ROOM}&s=${encodeURIComponent(id)}&k=${encodeURIComponent(mine.keys[id])}`;
// 손님 앱 동네 화면은 조건 고르는 칸부터(12/18): 둘러보기에서는 「AI 추천 받기」를 대신 눌러 AI가 차마다 고른 코스를 보여 줌
async function recNow() {
  await waitFor("guest", '[data-act="rec"], [data-act="take"], [data-act="scan"]', 9000).catch(() => null);
  if (!doc("guest")?.querySelector('.dock [data-act="rec"]')) return;
  await tap("guest", '.dock [data-act="rec"]');
  await waitFor("guest", '[data-act="take"], .empty', 9000).catch(() => null);
}
const guestUrl = (x = "") => `/?r=${ROOM}&lang=ko${x}`; // 안내 글이 한국어라 손님 앱도 한국어로(외국어는 문의 단계 설명으로)
// 사장님 앱 가게: 18시 할인 제안이 있는 첫 가게(제안은 서버가 낮 12시 예보로 셈)
async function pickShop() {
  if (T.shop) return T.shop;
  for (const id of Object.keys(mine.keys)) {
    const d = await snap({ s: id, k: mine.keys[id] });
    const m = d?.myShop;
    if (m?.prep?.offer) { T.shop = { id, name: m.name, hours: m.prep.offer.hours, n: m.prep.offer.n, per: m.prep.offer.per, rate: m.prep.offer.rate }; save(); return T.shop; }
  }
  throw new Error("할인 제안이 있는 가게가 없어요");
}
async function ownerAt(tf) {
  await setClock(18);
  const s = await pickShop();
  label("owner", `사장님 앱 · ${s.name}`);
  show(["owner"]);
  focus("owner", tf);
  await setSrc("owner", ownerUrl(s.id));
  focus("owner", tf);
  setSrc("guest", guestUrl("&v=seoul")); // 다음 단계 손님 앱을 미리 열어 둠(가려진 채)
}
// 대회장 성수: 기본 판 실시간 인구(GET /api/live)와 AI 오늘 밤 조사(GET /api/live/scan), 읽기만
const VENUE = "성수";
const sgn = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : "0");
async function venue() {
  const [l, sc] = await Promise.all([fetch("/api/live", { cache: "no-store" }).then((r) => r.json()).catch(() => null), fetch("/api/live/scan", { cache: "no-store" }).then((r) => r.json()).catch(() => null)]);
  const z = l?.live?.areas?.find((a) => a.area === VENUE && !a.none);
  if (!z) return null;
  const ev = Array.isArray(sc?.events) ? new Set(sc.events.filter((e) => e.area === VENUE && e.date === sc.day).map((e) => e.name)).size : 0;
  return { now: z.now, pct: z.pct, t: String(z.t || "").slice(11), ai: z.aiLv?.lvl || "", ev };
}
const hrs = (hs) => `${hs[0]}시~${(hs[hs.length - 1] + 1) % 24 === 0 ? "밤 12" : (hs[hs.length - 1] + 1) % 24}시`;
const DEMO = "여기부터는 시범 상권 종로·을지로의 지난 9월 11일(금) 밤을 서울 생활인구로 다시 봐요";
// 예약 가게: 18시에 할인을 건 가게에 4명 자리가 남았으면 그 가게, 아니면 4명 자리가 남은 다른 가게(열쇠가 있는)
async function bookPick() {
  if (T.bk) return T.bk;
  const d = await snap(), bk = d?.book || {};
  const slot = (id) => (bk[id] || []).find((x) => x.left >= 4);
  const id = T.shop && slot(T.shop.id) ? T.shop.id : Object.keys(bk).find((k) => slot(k) && mine.keys[k]);
  if (!id) throw new Error("예약할 자리가 남은 가게가 없어요");
  const s = (d.shops || []).find((x) => x.id === id);
  T.bk = { id, name: s?.name || id, h: slot(id).h }; save();
  return T.bk;
}
// 큰길 웨이팅 가게: 웨이팅을 받는 첫 가게(열쇠는 방을 열 때 받음)
async function waitShop() {
  if (T.wt?.id) return T.wt;
  const d = await snap();
  const s = (d?.main || []).find((x) => x.join && d.wait?.[x.id] && mine.keys[x.id]);
  if (!s) throw new Error("웨이팅을 받는 큰길 가게가 없어요");
  T.wt = { id: s.id, name: s.name }; save();
  return T.wt;
}
const myWait = () => { try { return JSON.parse(doc("guest")?.defaultView.localStorage.getItem("bamcast.w." + ROOM) || "null"); } catch { return null; } };

// 차례: t 제목, see 여기서 볼 것, ai AI가 한 일([표, 글]…, 표가 없으면 보통 글), good 좋은 점({n,u,cap,sub} 큰 숫자 또는 {tx} 한 줄)
//   holes 볼 곳, via 이 차례로 올 때 큰 단추가 대신 하는 일({l 단추 글, run, done}), lead via 없이 올 때 단추 글, note 단추 위 한 줄, q 핵심에도 넣음
const P = {};
P.map = { t: "서울 번화가 10곳, 평소보다 얼마나 붐빌지",
  see: "현재 서울시 실시간 붐빔 예보 데이터",
  ai: () => [[B.ai1, "실시간 인구를 받아 평소(같은 시각 지난 밤들 평균)와 비교"]],
  good: () => ({ tx: "밤예보 데이터를 통해 붐빌 동네를 미리 파악해서 헛걸음 및 긴 웨이팅을 피함" }),
  holes: () => ({ city: [".duo"] }), dw: 4200, note: "실시간이라 밤 9시쯤부터 색이 바뀜, 2장부터는 지난 9월 11일(금) 밤 기록" };
P.fill = { via: { l: "AI가 표 채우는 모습 보기", b: "AI가 10곳을 예보하는 중", min: 600, run: async () => { await tap("city", "#replay"); } },
  t: "AI가 10곳 예보를 한 줄씩 채움",
  see: "동네마다 지금 인원 · 평소 대비 % · 1~2시간 뒤 붐빔",
  ai: () => [[B.ai1, "평소보다 10% 넘게 많으면 「붐빔」 경보"]],
  good: () => ({ tx: "사람이 조사하지 않아도 예보가 계속 최신으로 바뀜" }),
  holes: () => ({ city: ["#lst"] }), dw: 5200 };
P.venue = { q: false, t: "지금 대회장 성수부터 봐요",
  see: "서울시 실시간 인구로 본 성수카페거리의 지금 사람 수, 평소보다 몇 %, 2시간쯤 뒤 붐빌지",
  ai: () => [[B.ai1, "서울시가 주는 지금 인구와 인구 예측을 받아, 2시간쯤 뒤 붐빌지 다시 판단해요"]],
  good: () => { const v = T.venue; return v ? { n: num(v.now), u: "명 지금 성수카페거리", cap: `서울시 실시간 인구 ${v.t} 받음${v.pct == null ? "" : ` · 평소보다 ${sgn(v.pct)}%`}${v.ai ? ` · 2시간쯤 뒤 「${v.ai}」` : ""}`, short: `지금 성수 ${num(v.now)}명` } : null; },
  holes: () => ({ city: [".rw.pin"] }) };
P.scan = { lead: "AI가 찾은 오늘 밤 행사 보기", t: "AI가 웹에서 오늘 밤 행사를 찾아요",
  see: "하루 두 번(12시·17시) 웹 검색으로 찾은 오늘 밤 서울 행사, 대회장 성수 행사가 맨 위",
  ai: () => [[B.cl, "찾은 행사를 번화가마다 묶고, 어디서 찾았는지 출처를 붙여요"], [B.ai1, "찾은 큰 행사는 그날 밤 붐빔 예보에 반영해요"]],
  good: () => (T.venue?.ev ? { n: `${T.venue.ev}건`, u: "오늘 밤 성수 행사", cap: "사람이 행사를 찾아 넣지 않아도, 행사가 있는 밤의 붐빔이 예보에 들어가요", short: `성수 행사 ${T.venue.ev}건` } : null),
  holes: () => ({ city: ["#scan h2", (d) => { const l = d.querySelectorAll("#scan .sl li"); return l[Math.min(4, l.length - 1)] || d.querySelector("#scan .sw"); }] }), note: DEMO };
P.noon = { t: "낮 12시, 사장님이 오늘 밤 붐빔을 미리 봐요",
  see: "「낮 12시 AI 예보」, 오늘 밤 19시~새벽 3시 시각마다 이 동네 사람이 평소보다 몇 % 많을지, 맨 위 한 줄은 「재료 넉넉히, 일손 한 명 더」 같은 오늘 밤 준비 안내",
  ai: () => [[B.ai1, "서울 생활인구로 배워, 낮 12시에 오늘 밤 시각마다 붐빔을 예보해요"], [B.cl, "웹에서 오늘 밤 큰 행사를 찾아 예보에 더해요"]],
  // 좋은 점(12/18): 낮 12시 경보 정확도 숫자는 약해 보여 빼고, 사장님에게 생기는 일로
  good: () => ({ tx: "장사 시작 전에 오늘 밤 붐빌 시각을 알아, 재료와 일손을 미리 맞춰요" }),
  focus: "fc", holes: () => ({ owner: ["section.fc"] }) };
P.quiet = { q: false, lead: "우리 가게 한가한 때 보기", t: "예보에서 우리 가게가 한가한 때를 골라요",
  see: () => `시간표에 「우리 가게 한산한 시간대」 ${T.shop ? hrs(T.shop.hours) : ""}, 이 시간에만 할인을 걸어 빈자리를 채워요`,
  ai: () => [[B.ai1, "동네에는 사람이 평소만큼 있는데 우리 가게만 비는 시간을 골라요"]],
  good: () => ({ tx: "사람이 없는 시간에 할인하면 손님이 안 와요, 지나가는 사람은 있는데 우리 가게만 빈 시간에만 할인해요" }), focus: "fc", holes: () => ({ owner: [".fct li.on"] }) };
P.offer = { t: "18시, 한가한 시간에만 할인 등록",
  see: "AI가 채운 할인 제안, 사장님은 「할인 등록」 한 번",
  ai: () => [[B.ai1, "할인 시간: 낮 12시 예보로 고름"], [B.cl, `할인 안내 한 줄 + 외국어 4개 번역${offAI()}`], [null, "할인율·쿠폰 장수: AI 아닌 정해진 계산식"]],
  // 좋은 점(12/19): 할인 조건 나열이 아니라 왜 좋은지, 밤예보로 손님이 적을 때를 알고 그때만 할인해 손님을 끌어옴
  good: () => ({ tx: "밤예보로 손님이 적을 날·시간을 미리 알고, 그때만 할인 등록해 손님을 끌어옴", short: T.shop ? `${hrs(T.shop.hours)}에만 할인` : "" }),
  focus: "offer", holes: () => ({ owner: ["section.offer, .plandone"] }) };
P.pv = { via: { l: "「할인 등록」 누르기", done: () => !!doc("owner")?.querySelector(".plandone"), run: async () => { await tap("owner", '[data-act="up"]'); await waitFor("owner", ".plandone", 9000); } },
  t: "등록 즉시 손님 앱에 할인 표시",
  see: "손님 앱에 뜰 할인 카드 미리 보기, 언어 단추로 5개 언어 확인",
  ai: () => [[B.cl, `안내 한 줄 작성 + 영어·태국어·일본어·중국어 번역${offAI()}`]],
  good: () => ({ tx: "AI의 예보 분석·추천대로 사장님은 확인 후 등록만(10초)", short: "사장님은 확인 후 등록만" }),
  focus: "offer", holes: () => ({ owner: ["section.pv"] }) }; // 테두리는 설명하는 미리 보기 칸에만(위 「등록함」 칸에 걸려 있었음)
P.seoul = { t: "밤 10시, 손님은 서울 번화가 10곳 예보부터 봐요",
  see: "서울 지도 위 번화가 10곳의 23시 붐빔 예보, 동네마다 평소보다 몇 %",
  ai: () => [[B.ai1, "저녁 6시에 그 밤을 다시 예보하고, 밤에는 1시간마다 지금 인구를 넣어 고쳐요"]],
  good: () => { const k = SC.top(T.V); return k ? { n: `${k.acc}%`, u: "경보 정확도", cap: `1시간 전 붐빔 예보, ${SC.CMP} ${k.accOld}% · 잘못된 경보 비율 ${k.far}%(${SC.CMP} ${k.farOld}%)`, short: `경보 정확도 ${k.acc}%(${SC.CMP} ${k.accOld}%)` } : null; },
  holes: () => ({ guest: [".smap"] }) };
P.hero = { via: { l: "붐빌 동네 종로·을지로 누르기", done: () => { const d = doc("guest"); return !!d?.querySelector("section.hero") && !d.querySelector(".smap"); }, run: async () => { await tap("guest", '.arow[data-a="종로·을지로"]'); label("guest", "손님 앱 · 종로·을지로"); await waitFor("guest", "section.hero"); } },
  t: "종로·을지로: 큰길은 붐빔, 골목은 빈자리",
  see: "큰길 붐빔 예상, 지도에 빈자리 있는 골목 가게(초록·노랑)",
  ai: () => [[B.ai1, "밤에는 지금 인구로 붐빔 예보를 다시 고침"]],
  good: () => ({ tx: "붐비는 큰길 대신 지금 빈자리 있는 골목 가게를 바로 찾음", short: "큰길 대신 빈자리 골목 가게" }),
  holes: () => ({ guest: ["section.hero"] }), note: "시연: 서울 생활인구로 다시 본 지난 9월 11일(금) 밤" };
// 인증(12/18): 아무 가게나 올리지 않고 기준을 넘은 가게만, 손님은 믿고 감
P.cert = { via: { l: "「인증 가게만 보여요」 누르기", done: () => !!doc("guest")?.querySelector(".sheet .certl"), run: async () => { await tap("guest", '.hero [data-act="cert"]'); await waitFor("guest", ".sheet .certl", 6000); } },
  t: "다섯 기준을 넘은 인증 가게만 표시",
  see: "맛·위생·착한 가격·친절·외국어 메뉴, 다섯 가지 확인",
  ai: () => [[null, "공공 자료 표시(착한가격업소 등)는 원문 링크와 함께"], [null, "앱으로 온 손님 석 달 평균 별점 4.0 아래면 인증 잠시 멈춤"]],
  good: () => ({ tx: "처음 가는 골목 가게도 믿고 선택" }),
  holes: () => ({ guest: [".sheet"] }), note: "시연 가게는 인증 심사 전, 기준 숫자는 예시, 공공 자료 표시(3곳)만 실제" };
P.strip = { q: false, via: { l: "시간대별 흐름 보기", done: () => !doc("guest")?.querySelector(".sheet .certl"), run: async () => { doc("guest")?.querySelector('.sheet [data-act="close"]')?.click(); await sleep(350); } }, t: "시각마다 평소보다 몇 %인지 한눈에",
  see: "19시~새벽 3시 막대, 점선은 낮 12시에 낸 예보",
  ai: () => [[B.ai1, "낮 12시 예보(점선)와 밤에 고친 예보를 한 줄에 보여 줘요"]],
  good: () => ({ tx: "몇 시에 가면 덜 붐비는지 손님이 한눈에 골라요" }), holes: () => ({ guest: [".stripw"] }) };
// 예약(12/18, 12/19 이름 바꿈): 낮 12시 예보로 고른 한가한 시간에 사장님이 할인을 걸면 그 시간 빈자리가 손님 앱에 열리고, 손님이 예약
P.book = { t: "줄 서지 않게 할인 시간 빈자리 예약",
  see: "인원 선택 → 예약 가능한 시각과 가게만 표시",
  ai: () => [[B.ai1, "예약 시간: 낮 12시 예보로 고른 가게의 한가한 시간"], [null, "남은 자리 = 사장님이 연 자리 − 예약 인원"]],
  good: () => ({ tx: "손님은 줄 없이 입장, 사장님은 한가한 시간을 미리 채움" }),
  holes: () => ({ guest: ["#book"], owner: ["#s-book"] }) };
P.bkfor = { via: { l: "영어 손님 4명 예약하기", b: "예약하는 중", min: 1200, done: () => !!T.bkd,
    run: async () => { const b = await bookPick(); const r = await api("book", { shop: b.id, hour: b.h, people: 4, lang: "en" }); if (!r.ok) throw new Error(r.data.error || "예약하지 못했어요"); T.bkd = true; save(); await sleep(900);
      // 4명을 예약하고 나면 그 가게는 4명 목록에서 빠지므로 2명 목록으로 바꿔 남은 자리가 준 것이 보이게
      await tap("guest", '#book [data-act="bkp"][data-n="2"]').catch(() => null);
      // 잡은 가게 줄이 위 세 줄 밖이면 「더 보기」를 눌러 그 줄(남은 자리가 준 것)이 보이게
      if (!doc("guest")?.querySelector(`#book .bkr[data-id="${b.id}"]`)) await tap("guest", '#book [data-act="bkall"]').catch(() => null); } },
  t: "외국인 손님 예약, 사장님 앱에 바로 표시",
  see: "영어 손님 4명 예약 → 남은 자리 줄고, 사장님 앱에 시각·인원 표시",
  ai: () => [[null, "남은 자리보다 많이 예약 못 하게 서버가 셈, 예약 자리에 할인 쿠폰"]],
  good: () => ({ tx: "말이 안 통하는 외국인 손님도 자리 확정" }),
  holes: () => ({ guest: [(d) => d.querySelector(`#book .bkr[data-id="${T.bk?.id}"]`) || d.querySelector("#book")], owner: ["#s-book"] }) };
// 골목 코스(12/18 다시): 조건 고르기를 먼저 보이고, 「AI 추천 받기」를 따로 눌러 AI가 코스를 짜는 모습이 보이게(한 번에 결과로 건너뛰었음)
P.cond = { t: "인원과 몇 차까지 갈지 고르기",
  see: "인원(− +)과 코스(1차만·2차까지·3차까지) 선택",
  ai: () => [[null, "추천 대상: 지금 빈자리 있는 골목 가게만"]],
  good: () => ({ tx: "가입·전화번호 없이 인원과 차수만 고르면 끝" }),
  holes: () => ({ guest: ["#qcard"] }) };
P.course = { via: { l: "AI 추천 받기", b: "AI가 빈자리 보고 코스 짜는 중", min: 1800, done: () => !!doc("guest")?.querySelector('.dock [data-act="take"], [data-act="scan"]'), run: recNow },
  t: "AI 추천: 빈자리 있는 골목 가게 코스",
  see: "1차·2차 가게와 걷는 길, 「다른 코스 추천」 가능",
  ai: () => [[B.cl, `코스 고른 이유 한 줄 작성${offAI()}`], [null, "빈자리·거리로만 선택, 한 가게로 몰지 않음, 광고비로 순서 안 바꿈"]],
  good: () => ({ tx: "줄 서는 큰길 대신 바로 앉을 골목 가게 코스, 골목 가게에는 새 손님" }),
  holes: () => ({ guest: [(d) => d.querySelector("ol.course > li") || d.querySelector(".tk .st") || d.querySelector("ol.course, .tk")] }) };
P.crowd = { via: { l: "다른 손님 3팀 먼저 보내기", b: "다른 손님 3팀에게 빈자리만큼 나눠 주는 중", min: 1800, done: () => !!T.crowd || !!ticket(), run: async () => { const r = await admin("crowd"); if (!r.ok) throw new Error(r.data.error || "다른 손님을 못 보냈어요"); T.crowd = r.data.teams; save(); await sleep(800); } },
  t: "한 가게로 몰지 않고 빈자리만큼 나눠 보냄",
  see: "다른 손님 3팀이 먼저 받으면 자리가 찬 가게는 빠짐",
  ai: () => [[null, "가게마다 빈자리 수 안에서만 나눠 보냄"]],
  good: () => { const t = (T.crowd || []).filter((x) => x.stops?.length); if (!t.length) return null; const shops = new Set(t.map((x) => x.stops[0])), moved = t.find((x) => x.full?.length);
    // 팀마다 어디로 갔는지 줄로(숫자만 보이고 지나갔음, 12/18): 자리가 찬 가게는 지우고 다른 가게로
    const rows = t.map((x) => ({ k: `${x.people}명 팀`, from: x.full?.[0] || "", to: x.stops[0] }));
    return { n: `${t.length}팀 → ${shops.size}곳`, u: "", rows, cap: moved ? `${moved.people}명 팀은 자리가 찬 ${moved.full[0]} 대신 ${ro(moved.stops[0])}` : `다른 손님 ${t.length}팀이 빈자리만큼 골목 가게로`, short: `${t.length}팀을 ${shops.size}곳에 나눔` }; },
  holes: () => ({ guest: [(d) => d.querySelector("ol.course > li") || d.querySelector("ol.course")] }) };
// 다른 코스·전체 가게(12/19): AI 추천이 마음에 안 들 때 다시 받거나 직접 고르는 길도 둘러보기에서 보이게
P.alt = { via: { l: "「다른 코스 추천」 누르기", done: () => !!T.alt,
    run: async () => { const b = doc("guest")?.querySelector('[data-act="alt"]'); if (b && !b.disabled) await tap("guest", '[data-act="alt"]'); T.alt = true; save(); } },
  t: "마음에 안 들면 다른 코스 추천",
  see: "「다른 코스 추천」 한 번에 다른 골목 가게로 다시 짬",
  ai: () => [[null, "빈자리 있는 다른 가게로 다시 조합"]],
  good: () => ({ tx: "추천이 마음에 안 들어도 단추 하나로 다시 받음" }),
  holes: () => ({ guest: [(d) => d.querySelector("ol.course > li") || d.querySelector("ol.course")] }) };
P.all = { via: { l: "「전체 가게 현황 보기」 누르기", done: () => !!doc("guest")?.querySelector(".sheet"),
    run: async () => { await tap("guest", '[data-act="list"]'); await waitFor("guest", ".sheet", 6000); } },
  t: "전체 가게 빈자리·할인 한눈에",
  see: "모든 가게의 빈자리·할인, 자리 찬 가게는 맨 뒤",
  ai: () => [[null, "빈자리는 사장님 앱에서 바꾸면 바로 반영"]],
  good: () => ({ tx: "AI 추천 말고 직접 골라도 빈자리 있는 가게를 바로 확인" }),
  holes: () => ({ guest: [".sheet"] }) };
P.ppl = { via: { l: "4명으로 바꾸고 다시 추천", b: "4명 자리가 있는 가게로 다시 고르는 중", min: 1500, done: () => !!T.p4 || !!ticket(),
    run: async () => {
      if (doc("guest")?.querySelector('[data-act="redo"]')) { await tap("guest", '[data-act="redo"]'); await waitFor("guest", ".qform", 9000); }
      for (let i = 0; i < 2; i++) { await tap("guest", '[data-act="ppl"][data-d="1"]'); await sleep(300); }
      await recNow(); T.p4 = true; save(); } },
  t: "4명이면 4명이 앉을 수 있는 가게로 다시 골라요",
  see: "인원을 4명으로 바꾸면 빈자리가 4석이 안 되는 가게는 빠지고, 코스가 다시 나와요",
  ai: () => [[null, "인원·빈자리·거리로 다시 골라요, 광고비로 순서를 바꾸지 않아요"]],
  good: () => ({ tx: "자리가 없는 가게로 보내 헛걸음하게 하지 않아요" }),
  holes: () => ({ guest: [(d) => d.querySelector("ol.course > li") || d.querySelector("ol.course")] }) };
P.coupon = { via: { l: "이 코스로 쿠폰 받기", b: "쿠폰 받는 중", min: 1000, done: () => !!ticket() && !!doc("guest")?.querySelector('[data-act="scan"]'),
    run: async () => {
      const sh = doc("guest")?.querySelector('.sheet [data-act="close"]'); if (sh) { sh.click(); await sleep(350); } // 전체 가게 현황을 닫고
      if (!doc("guest")?.querySelector('.dock [data-act="take"]')) await recNow();
      await tap("guest", '.dock [data-act="take"]'); await waitFor("guest", '[data-act="scan"]', 9000); } },
  t: "코스 가게마다 할인 쿠폰",
  see: "쿠폰 받으면 사장님 앱에 「방문 예정」 인원 바로 표시",
  ai: () => [[null, "할인은 인원 × 1인 할인, 결제의 20% 안에서 계산식으로"]],
  // short: 끝 장 기록 줄, 쿠폰 표에 실제로 뜬 인원과 쿠폰 받은 가게 수
  good: () => { const d = doc("guest"), n = d?.querySelectorAll(".tk .st").length || 0, ppl = (d?.querySelector(".tk .tkd")?.textContent || "").match(/(\d+)명/)?.[1];
    return { tx: "손님은 할인, 사장님은 올 손님 수를 미리 앎, 이름·전화번호 필요 없음", short: n ? `${ppl ? ppl + "명, " : ""}골목 가게 ${n}곳 쿠폰` : "" }; },
  holes: () => ({ guest: [(d) => d.querySelector(".tk .tktop") || d.querySelector('[data-act="scan"]'), (d) => d.querySelector(".tk .st")] }) };
// 문의(손님 앱 + 사장님 앱)
P.dm = { t: "가기 전에 가게에 물어봐요",
  see: () => `코스의 ${T.cshop?.name || "가게"}에 「문의하기」, 손님은 추천 질문을 누르기만 해요`,
  ai: () => [[B.ai1, "추천 질문은 이 가게 빈자리·할인과 오늘 밤 붐빔 예보로 골라요"]],
  good: () => ({ tx: "외국어 손님은 자기 말로 묻고, 사장님 앱에는 한국어로 떠요(5개 말)" }),
  holes: () => ({ guest: [(d) => d.querySelector(`[data-act="dm"][data-id="${T.cshop?.id}"]`) || d.querySelector(".sheet.dm")], owner: "dim" }) };
P.dmo = { via: { l: "추천 질문 누르기", done: () => !!T.dm?.q,
    run: async () => {
      if (!doc("guest")?.querySelector(".sheet.dm")) await tap("guest", `[data-act="dm"][data-id="${T.cshop.id}"]`);
      await waitFor("guest", '[data-act="dmq"]'); await sleep(250);
      const t0 = Date.now();
      await tap("guest", '[data-act="dmq"]');
      T.dm = { q: 1, t0 }; save();
      await waitFor("owner", '.dmo [data-act="dmr"]', 15000);
    } },
  t: "사장님 앱에 질문과 추천 답변 3개가 떠요",
  see: "손님 질문 아래 추천 답변 셋, 사장님은 하나만 누르면 돼요",
  ai: () => [[B.ai1, "추천 답변은 오늘 밤 붐빔 예보와 빈자리·할인으로 골라요, 예보를 쓴 답에는 「AI 예보」 표시"]],
  good: () => ({ tx: "바쁜 저녁에도 글을 쓰지 않고 단추 하나로 답해요" }),
  holes: () => ({ owner: [".dmo"], guest: "dim" }) };
P.dma = { via: { l: "사장님: 추천 답변 누르기", done: () => !!T.dm?.a,
    run: async () => { await tap("owner", '.dmo [data-act="dmr"][data-i="0"]'); await waitFor("guest", ".dmr.op .dmb:not(.typing)", 15000); T.dm.a = Math.max(1, Math.round((Date.now() - T.dm.t0) / 1000)); save(); } },
  t: "가게 답이 손님 앱에 바로 닿아요",
  see: "사장님이 누른 답이 손님 앱 대화에, 외국어 손님이면 그 말로",
  ai: () => [[null, "주고받는 말은 미리 정한 문장이라, 손님은 자기 나라 말로, 사장님은 한국어로 봐요"]],
  good: () => (T.dm?.a ? { n: `${T.dm.a}초`, u: "만에 답", cap: "손님이 질문을 누르고 가게 답이 닿기까지, 사장님이 쓴 글자 0자", short: `${T.dm.a}초 만에 답` } : null),
  holes: () => ({ guest: [(d) => [...d.querySelectorAll(".dmr.op .dmb:not(.typing)")].at(-1)], owner: "dim" }) };
P.dmh = { q: false, via: { l: "10분 뒤 도착으로 방문 예약", done: () => !!doc("guest")?.querySelector(".dmb.ok"),
    run: async () => { await tap("guest", '[data-act="dmh"][data-m="10"]'); await waitFor("owner", '.dmo [data-act="dmr"]', 15000); await sleep(400); await tap("owner", '.dmo [data-act="dmr"][data-i="0"]'); await waitFor("guest", ".dmb.ok", 15000); } },
  t: "방문 예약도 단추 하나로",
  see: "손님이 「10분 안에 도착」을 누르고, 사장님이 받으면 예약 확정",
  ai: () => [[null, "도착은 10분·20분 뒤 두 가지, 사장님은 한 번 눌러 확인해요"]],
  good: () => ({ tx: "전화 없이 자리를 잡아 두고 가요" }),
  holes: () => ({ guest: [".dmb.ok"], owner: "dim" }) };
// 큰길 웨이팅(손님 앱 + 웨이팅 관리판)
P.wlist = { t: "큰길 맛집은 줄 서지 않고 폰으로 웨이팅",
  see: "모든 가게 목록 아래 큰길 웨이팅 가게, 웨이팅 몇 팀·약 몇 분 예상을 보고 폰으로 줄을 서요",
  ai: () => [[B.ai1, "큰길이 붐빌 시각은 AI 예보로 미리 알려 줘요"], [null, "웨이팅 팀 수는 가게 웨이팅 관리판에서 바로 와요"]],
  good: () => ({ tx: "골목으로 손님을 나눠 보내지만, 손님이 원하는 경우 인기 가게에 웨이팅도 가능해요" }),
  holes: () => ({ guest: [(d) => d.querySelector(`[data-act="wjoin"][data-id="${T.wt?.id}"]`)?.closest("li") || d.querySelector(".bigr.wr")], owner: "dim" }) };
P.wing = { via: { l: "웨이팅 신청", done: () => !!doc("guest")?.querySelector(".wcard"),
    run: async () => { await tap("guest", `[data-act="wjoin"][data-id="${T.wt.id}"]`); await waitFor("guest", '[data-act="wgo"]'); await sleep(250); await tap("guest", '[data-act="wgo"]'); await waitFor("guest", ".wcard", 9000); } },
  t: "내 차례는 폰으로 봐요",
  see: "손님 앱 맨 위에 「웨이팅 중 · 몇 번 · 내 앞 몇 팀」, 가게 웨이팅 관리판 목록에도 바로 들어가요",
  ai: () => [[null, "한 사람이 한 곳에만 줄을 서고, 순서 미루기·취소도 폰에서 해요"]],
  good: () => { const w = doc("guest")?.querySelector(".wcard:not(.call):not(.end) .wd")?.textContent?.trim(); if (w && w !== T.wq) { T.wq = w; save(); }
    return { tx: "줄 앞에 서 있지 않고, 기다리는 동안 골목 가게에서 1차를 해요", short: T.wq || "" }; },
  holes: () => ({ guest: [".wcard"], owner: [(d) => { const w = myWait(); return (w && d.querySelector(`[data-a="waitCall"][data-id="${w}"]`)?.closest("li")) || d.querySelector(".list li:last-child"); }] }) };
P.wcall = { q: false, via: { l: "사장님: 이 팀 호출 누르기", done: () => !!doc("guest")?.querySelector(".wcard.call"),
    run: async () => { const w = myWait(); await tap("owner", w ? `[data-a="waitCall"][data-id="${w}"]` : ".list li:last-child [data-a=\"waitCall\"]"); await waitFor("guest", ".wcard.call", 15000); } },
  t: "차례가 되면 폰으로 호출해요",
  see: "호출을 받으면 손님 앱에 「입장 차례예요」, 10분 안에 가게로, 관리판에는 호출 뒤 지난 시간",
  ai: () => [[null, "노쇼는 호출한 팀만 처리해 다음 팀이 오래 기다리지 않아요"]],
  good: () => ({ tx: "사장님은 목록에서 호출·착석만 눌러요", short: doc("guest")?.querySelector(".wcard.call") ? `${T.wq ? T.wq + ", " : ""}폰으로 호출` : "" }),
  holes: () => ({ guest: [".wcard.call"], owner: [(d) => d.querySelector(".list li.c")] }), note: "시연은 앞 팀을 건너뛰고 바로 호출해 봐요" };
// 계산대 할인
P.qr = { t: "계산할 때 계산대 QR을 찍어요",
  see: () => `${T.cshop?.name || "가게"} 계산대 QR(30초마다 바뀜), 사장님 앱에는 「방문 예정 ${T.cshop?.people || 4}명」`,
  ai: () => [[null, "QR 안에 가게와 시각이 들어 있어 쿠폰은 그 가게에서 한 번만 써요"]],
  good: () => ({ tx: "손님은 앱에서 QR만 찍고, 사장님은 포스기를 바꾸지 않아요" }),
  holes: () => ({ owner: [".qrbox"], guest: "dim" }) };
P.amt = { via: { l: "계산대 QR 찍기(시연은 번호로)", done: () => !!doc("guest")?.querySelector("#amt, .res.ok"),
    run: async () => { await tap("guest", '[data-act="scan"]'); await sleep(250); await tap("guest", '[data-act="code"]'); const code = ((await waitFor("owner", ".code")).textContent || "").replace(/\D/g, ""); if (code.length < 4) throw new Error("사장님 앱 번호를 못 읽었어요"); await digits("guest", "dig", code); await waitFor("guest", "#amt", 8000); } },
  t: "계산대 QR 찍고 금액만 입력",
  see: "시연은 QR 대신 사장님 앱 번호 6자리 입력",
  ai: () => [[null, "QR은 30초마다 바뀜, 쿠폰은 그 가게에서 한 번만"]], good: () => ({ tx: "사장님은 포스기 그대로, 할인 계산도 필요 없음" }),
  holes: () => ({ guest: ["#amt"], owner: "dim" }) };
P.paid = { via: { l: "68,000원 넣고 할인 받기", done: () => !!doc("guest")?.querySelector(".res.ok"),
    run: async () => { await digits("guest", "amt", "68000"); await sleep(200); await tap("guest", '[data-act="pay"]'); await waitFor("guest", ".res.ok", 9000); await waitFor("owner", ".res.ok", 15000); } },
  t: "할인 자동 계산, 두 폰에 같은 결과",
  see: "손님 앱: 낼 금액, 사장님 앱: 받을 금액",
  ai: () => [[null, `할인 = 인원 × 1인 할인, 결제 금액의 ${T.cshop?.rate || 20}%를 넘지 않게, 쿠폰은 한 번만`]],
  good: () => { const c = T.cshop; if (!c) return null; const off = discount(c.people, c.per, 68000, c.rate); return { tx: "손님·사장님 폰에 같은 금액, 따로 계산하거나 다툴 일 없음", short: `${c.people}명 68,000원에 ${won(off)} 할인` }; },
  holes: () => ({ guest: [".res.ok .resbig", ".res.ok .rcard"], owner: [".res.ok .respay", ".res.ok .rcard"] }) };
// 택시 합승
P.ride = { t: "막차 즈음엔 같은 방향끼리 택시 합승",
  see: "0시가 되면 손님 앱에 「택시 합승」, 집 방향이 같은 사람끼리 묶어요",
  ai: () => [[B.ai2, "수도권 생활이동(서울 열린데이터광장)으로 배운 AI가 오늘 밤 1시쯤 이 동네에서 구마다 갈 사람 수를 예보해요"]],
  good: () => { const x = T.dir; return x?.fc ? { n: `${num(x.fc)}명`, u: "", cap: `오늘 밤 1시쯤 종로·을지로에서 ${x.gu}로 갈 사람 AI 예보`, short: `${x.gu} 방향 ${num(x.fc)}명 예보` } : null; },
  holes: () => ({ guest: [(d) => d.querySelector('[data-act="ride"]')] }) };
P.rdir = { q: false, via: { l: "「택시 합승」 열기", done: () => !!doc("guest")?.querySelector('[data-act="rdir"], [data-act="rgo"], .plate'), run: async () => { await tap("guest", '[data-act="ride"]'); await waitFor("guest", '[data-act="rdir"]'); } },
  t: "갈 사람이 많은 방향부터 보여 줘요",
  see: "집 방향을 고르고 휴대폰 본인 인증을 하면 신청 끝, 성별은 인증한 대로 정해져요",
  ai: () => [[B.ai2, "귀가 예보로 갈 사람이 많은 방향을 맨 앞에 둬요"]],
  good: null, holes: () => ({ guest: [(d) => d.querySelector('[data-act="rdir"]')?.parentElement] }) };
P.plate = { via: { l: "방향 고르고 본인 인증 뒤 신청하기", done: () => !!doc("guest")?.querySelector(".plate"),
    run: async () => {
      if (!doc("guest")?.querySelector('[data-act="rdir"]')) { await tap("guest", '[data-act="ride"]'); await waitFor("guest", '[data-act="rdir"]'); }
      await tap("guest", '[data-act="rdir"]:not([data-v="@other"])'); await sleep(120);
      if (doc("guest")?.querySelector('[data-act="rverify"]')) { await tap("guest", '[data-act="rverify"]'); await waitFor("guest", ".idok", 8000); }
      await tap("guest", '[data-act="rgo"]'); await sleep(300);
      await tap("guest", '[data-act="rfake"]'); await waitFor("guest", ".plate", 15000);
    } },
  t: "같은 방향·본인 인증한 같은 성별 2~3명을 한 차로",
  see: "묶이면 차 번호와 1인 요금, 시연은 같은 방향 손님 한 명을 넣어 봤어요",
  ai: () => [[null, "같은 방향·같은 시각, 본인 인증한 같은 성별끼리만 묶어요"], [null, "모두 동의해야 묶이고, 타고 나면 기록을 지워요"]],
  good: () => { const x = T.dir; return x?.two ? { n: won(x.two), u: "1인 요금(2명)", cap: `혼자 타면 ${won(x.alone)}${x.three ? ` · 3명이면 ${won(x.three)}` : ""}`, sub: "택시 호출은 택시 앱과 연결 예정", short: `1인 ${won(x.two)}(혼자 ${won(x.alone)})` } : null; },
  holes: () => ({ guest: [".plate"] }) };
// 서울시 화면
P.city = { t: "그 밤 기록이 서울시 화면에",
  see: "예보와 실제, 골목 가게로 간 손님, 쿠폰 계산을 한 화면에",
  ai: () => [[B.ai1, "밤마다 예보와 실제를 비교"]],
  good: () => { const cp = T.cp; if (!cp) return null; return { tx: "서울시는 따로 조사 없이 골목 방문·매출 기록을 매일 받아 정책 효과 확인", short: `골목 가게 매출 ${won(cp.amount)}` }; },
  holes: () => ({ city: ["main section:not(.aiband), #app > section:not(.aiband)"] }) };
P.stats = { q: false, lead: "일·월·년 통계 보기", t: "번화가 10곳 밤 인구를 일·월·년으로",
  see: "서울 생활인구로 쌓은 10곳 밤 인구, 날을 골라 그 밤도 다시 봐요",
  ai: () => [[null, "서울 열린데이터광장 생활인구를 날마다 자동으로 받아 쌓아요"]],
  good: () => ({ tx: "서울시는 따로 조사하지 않아도 날마다 밤 인구가 쌓여요" }), enter: async () => { F.city.ifr.contentWindow.location.hash = "stats"; await sleep(300); },
  holes: () => ({ city: [".sts .sbars"] }) };


// 단계: c 머리 이름, who 카드 위 이름, enter 화면 준비(차례가 바뀌어도 그대로인 것), ps 차례
const ALL = [
  { c: "서울 밤 예보", who: "서울시 · 실시간 예보 현황", ps: [P.map, P.fill, P.venue, P.scan],
    enter: async () => { label("city", "실시간 예보 현황 · 서울 번화가 10곳"); show(["city"]); await setSrc("city", `/now?pin=${encodeURIComponent(VENUE)}`); T.venue = await venue(); save(); } },
  { c: "낮 12시 예보", who: "사장님 앱 · 낮 12시", ps: [P.noon], enter: () => ownerAt("fc") },
  { c: "18시 할인", who: "사장님 앱 · 18시", ps: [P.offer, P.pv], enter: () => ownerAt("offer") },
  { c: "밤 예보", who: "손님 앱 · 밤 10시", ps: [P.seoul, P.hero, P.cert],
    enter: async () => { await setClock(22); label("guest", "손님 앱 · 서울 전체"); show(["guest"]); await setSrc("guest", guestUrl("&v=seoul")); } },
  { c: "큰길 웨이팅", who: "손님 앱 + 웨이팅 관리", ps: [P.wlist, P.wing, P.wcall],
    enter: async () => {
      await setClock(22);
      const w = await waitShop();
      label("guest", "손님 앱"); label("owner", `웨이팅 관리 · ${w.name}`);
      show(["guest", "owner"]);
      focus("owner", "");
      await Promise.all([setSrc("guest", guestUrl()), setSrc("owner", `/wait?r=${ROOM}&s=${encodeURIComponent(w.id)}&k=${encodeURIComponent(mine.keys[w.id])}`)]);
      if (!doc("guest")?.querySelector(".wcard")) { await tap("guest", '[data-act="list"]'); await waitFor("guest", ".bigr", 8000).catch(() => null); }
    } },
  { c: "골목 코스", who: "손님 앱 · 종로·을지로", ps: [P.cond, P.course, P.crowd, P.ppl, P.coupon],
    enter: async () => {
      await setClock(22);
      const w = myWait();
      if (w && T.wt?.id) await api("waitSeat", { shop: T.wt.id, key: mine.keys[T.wt.id], id: w }).catch(() => null); // 웨이팅 단계에서 호출받은 손님은 큰길 가게에 들어간 것으로(손님 앱 맨 위 호출 카드 정리)
      label("guest", "손님 앱 · 종로·을지로"); show(["guest"]); await setSrc("guest", guestUrl(), !!w);
      // 조건 고르기 칸으로 돌림(앞서 추천을 받아 둔 방이면), 「AI 추천 받기」는 다음 차례 단추가 누름
      if (!ticket() && doc("guest")?.querySelector('[data-act="redo"]')) await tap("guest", '[data-act="redo"]').catch(() => null);
    } },
  { c: "가게에 문의", who: "손님 앱 + 사장님 앱", ps: [P.dm, P.dmo, P.dma],
    enter: async () => {
      await setClock(22);
      const c1 = await firstStop();
      label("guest", "손님 앱"); label("owner", `사장님 앱 · ${c1.name}`);
      show(["guest", "owner"]);
      focus("owner", "dm");
      await Promise.all([setSrc("guest", guestUrl()), setSrc("owner", ownerUrl(c1.id))]);
      focus("owner", "dm");
    } },
  { c: "계산대 할인", who: "손님 앱 + 사장님 앱", ps: [P.qr, P.amt, P.paid],
    enter: async () => {
      const c1 = await firstStop();
      const d = doc("guest");
      d?.querySelector('.sheet [data-act="close"]')?.click();
      label("guest", "손님 앱"); label("owner", `사장님 앱 · ${c1.name} 계산대`);
      show(["guest", "owner"]);
      focus("owner", "qr");
      await Promise.all([setSrc("guest", guestUrl()), setSrc("owner", ownerUrl(c1.id))]);
      focus("owner", "qr");
    } },
  { c: "택시 합승", who: "손님 앱 · 0시", ps: [P.ride, P.plate],
    enter: async () => { const d = await setClock(0); T.dir = d?.dirs?.[0] || T.dir || null; save(); label("guest", "손님 앱 · 0시"); show(["guest"]); await setSrc("guest", guestUrl(), true); } },
  { c: "서울시 화면", who: "서울시 화면", ps: [P.city, P.stats],
    enter: async () => {
      await setClock(22);
      if (T.crowd && !T.crowdPaid) { const r = await admin("crowdPay"); if (r.ok) { T.crowdPaid = true; save(); } } // 다른 손님 팀도 1차 가게에서 계산(서울시 화면에 「시연용 예시 N팀 포함」)
      T.cp = (await snap())?.cp || null;
      label("city", "서울시 화면 · 종로·을지로");
      show(["city"]);
      await setSrc("city", `/city?r=${ROOM}#today`);
    } },
  { c: "예약", who: "손님 앱 + 사장님 앱 · 밤 10시", ps: [P.book, P.bkfor],
    enter: async () => {
      await setClock(22);
      const b = await bookPick();
      doc("guest")?.querySelector('.sheet [data-act="close"]')?.click();
      label("guest", "손님 앱 · 종로·을지로"); label("owner", `사장님 앱 · ${b.name}`);
      show(["guest", "owner"]);
      focus("owner", "book");
      await Promise.all([setSrc("guest", guestUrl()), setSrc("owner", ownerUrl(b.id))]);
      focus("owner", "book");
      await tap("guest", '#book [data-act="bkp"][data-n="4"]').catch(() => null);
    } },
];
const merge = (a, b, c, who) => ({ c, who, ps: [...a.ps, ...b.ps], enter: b.enter, enters: [a.enter, b.enter] });
// 하나로 합친 둘러보기(12/18): 서울시 → 사장님 → 손님 → 사장님 → 손님 귀가 → 서울시, 웨이팅은 빼고(손님 앱에는 그대로)
// 사업 계획·데이터·AI 검증은 서비스 화면이 아니라 끝 화면에서 들어가 보게 함
// 12/19 7단계 14차례로 줄임(낮 12시 예보·웨이팅·문의·택시·통계 차례는 서비스에 그대로, 둘러보기에서만 뺌)
// 단계의 첫 차례가 화면 속 단추를 눌러야 보이는 것이면(종로·을지로 고르기·AI 추천·계산대 QR) 단계를 열 때 그 단추까지 대신 누름
const pre = (S, ph, ps, extra = {}) => ({ ...S, ...extra, ps, enter: async () => {
  await S.enter();
  if (ph.via && !ph.via.done?.()) { TAPL = ph.via.l; T.bl = ph.via.b || ph.via.l; guide(); try { await ph.via.run(); } finally { TAPL = ""; } }
} });
const STEPS = [{ ...ALL[0], ps: [P.map, P.fill] }, ALL[2], pre(ALL[3], P.hero, [P.hero, P.cert], { c: "인증 가게" }), ALL[10],
  { ...ALL[5], ps: [P.cond, P.course, P.alt, P.all, P.coupon] }, pre(ALL[7], P.amt, [P.amt, P.paid]), { ...ALL[9], ps: [P.city] }];
// 위 띠는 4장, 장 이름은 발표 자료 「골목 상권을 살리는 방법」 낱말(붐빔 예보 → 사장님 미리 준비 → 손님을 골목으로 → 실제 방문·결제)
const CH = [["붐빔 예보", [0]], ["사장님 미리 준비", [1]], ["손님을 골목으로", [2, 3, 4]], ["실제 방문·결제", [5, 6]]];
const chOf = (i) => CH.findIndex(([, st]) => st.includes(i));
// 단계 마지막 차례에 다음 단계로 넘어가는 까닭 한 줄(흐름이 끊기지 않게)
const BRIDGE = [
  "다음: 이 예보로 낮 12시에 사장님이 할인 준비",
  "다음: 밤 10시, 손님 앱",
  "다음: 믿고 고른 가게에 줄 없이 예약",
  "다음: 예약 없이도 빈자리 골목 가게 코스",
  "다음: 가게 계산대에서 쿠폰 할인",
  "다음: 이 밤의 기록이 서울시 화면으로",
  "다음 화면: 사업 계획·데이터·AI 검증 결과",
];
STEPS.forEach((st, j) => { if (BRIDGE[j]) st.bridge = BRIDGE[j]; });
["붐빔 예보", "한가한 시간 할인", "밤예보 인증 가게", "줄 없이 예약", "골목 코스", "계산대 QR 할인", "서울시 화면"].forEach((x, j) => { if (STEPS[j]) STEPS[j].cs = x; });
// 합친 단계는 차례가 어느 쪽에서 왔는지에 따라 사장님 앱 칸을 바꿈(낮 12시 칸 ↔ 18시 칸)
const phEnter = async (S, ph) => { if (ph.focus) { focus("owner", ph.focus); if (S.enters && ph.focus === "offer" && !(await snap())?.prep) await S.enters[1](); } if (ph.enter) await ph.enter(); };

// ---------- 안내 카드 ----------
const txt = (x) => (typeof x === "function" ? x() : x);
const side = () => (matchMedia("(max-width: 900px)").matches ? "아래" : "왼쪽");
function btnLabel() {
  const S = STEPS[T.i], nx = S.ps[T.p + 1];
  if (nx) return nx.via && !nx.via.done?.() ? nx.via.l : nx.lead || "다음";
  return T.i + 1 < STEPS.length ? `다음 단계: ${STEPS[T.i + 1].cs || STEPS[T.i + 1].c}` : "둘러보기 마치기";
}
// 단추 칸(12/19): 저절로 넘기지 않고 차례마다 사람이 누름, 읽는 시간은 보는 사람이 정함
const locked = () => Date.now() < (T.lockUntil || 0);
function lockNext() { T.lockUntil = Date.now() + 2000; setTimeout(() => { if (!locked()) $("guide").querySelector(".cta.hold")?.classList.remove("hold"); }, 2050); }
function ctaHtml() {
  if (T.busy) return `<button class="cta" disabled><i class="spin" aria-hidden="true"></i><span class="bl">${esc(T.ff || T.bl || "화면에서 누르는 중")}</span></button>`;
  return `<button class="cta${locked() ? " hold" : ""}" data-act="fwd">${esc(btnLabel())} →</button>`;
}
function autoLine(nx, S) {
  const k = S.ps.length > 1 ? `차례 ${T.p + 1} / ${S.ps.length} · ` : "";
  return `<p class="hint">${k}다 보면 단추를 눌러 넘겨요<br>${side()} 화면을 직접 눌러 봐도 돼요</p>`;
}
function guide() {
  if (T.i >= STEPS.length) return endGuide();
  const S = STEPS[T.i], ph = S.ps[T.p], good = ph.good ? ph.good() : null, ai = ph.ai ? ph.ai() : null;
  const nx = S.ps[T.p + 1];
  const note = !nx && S.bridge ? S.bridge : ph.note;
  const dots = S.ps.length > 1 ? `<span class="pd" aria-label="차례 ${T.p + 1} / ${S.ps.length}">${S.ps.map((_, j) => `<i class="${j < T.p ? "d" : j === T.p ? "on" : ""}"></i>`).join("")}</span>` : "";
  const aiL = ai?.length ? ai.slice(0, 2) : ai;
  const aiRow = aiL?.length ? `<div><dt>${aiL.some(([b]) => b) ? "AI가 한 일" : "서비스가 한 일"}</dt><dd class="ail">${aiL.map(([b, t]) => b ? `<p><span class="badge ${b[0]}">${b[1]}</span><span>${esc(t)}</span></p>` : `<p class="nb">${esc(t)}</p>`).join("")}</dd></div>` : "";
  const goodRow = good ? `<div class="good"><dt>좋은 점</dt><dd>${good.tx ? `<p class="gtx">${esc(good.tx)}</p>` : `<p class="big">${esc(String(good.n))}${good.u ? `<small>${esc(good.u)}</small>` : ""}</p><p class="gc">${esc(good.cap)}</p>${good.rows?.length ? `<ul class="tm">${good.rows.map((r) => `<li><b>${esc(r.k)}</b><span>${r.from ? `<s>${esc(r.from)}</s> 자리 모자람 → ` : "→ "}${esc(r.to)}</span></li>`).join("")}</ul>` : ""}${good.sub ? `<p class="gs">${esc(good.sub)}${/경보 정확도/.test(good.u || "") ? ` · <a href="/ai" target="_blank" rel="noopener">AI 검증 결과</a>` : ""}</p>` : ""}`}</dd></div>` : "";
  const ci = chOf(T.i), cs = CH[ci][1], sub = cs.length > 1 ? ` (${cs.indexOf(T.i) + 1}/${cs.length})` : "";
  // 「여기서 볼 것」은 왼쪽 화면 볼 곳 옆 말풍선으로 옮김(12/19), 카드는 제목·한 일·좋은 점
  $("guide").innerHTML = `<div class="gtop"><p class="gn"><b>${ci + 1} / ${CH.length}장</b> · ${esc(S.cs || S.c)}${sub}</p>${dots}</div>
    <h1 class="gt">${esc(txt(ph.t))}</h1>
    <dl class="rows">${aiRow}${goodRow}</dl>
    ${T.err ? `<p class="err" role="alert">${esc(T.err)}</p>` : ""}
    <div class="go">${note ? `<p class="note">${esc(note)}</p>` : ""}
      <div class="btns"><button class="back" data-act="prev" ${(T.i === 0 && T.p === 0) || T.busy ? "disabled" : ""}>← 이전</button>${ctaHtml()}</div>
      ${autoLine(nx, S)}
    </div>`;
  chips();
}
// 단계 막대 양끝 흐림: 왼쪽·오른쪽에 더 있는 단계가 있을 때만
function chipEdge() {
  const c = $("chips"); if (!c) return;
  c.classList.toggle("eL", c.scrollLeft > 2);
  c.classList.toggle("eR", c.scrollLeft + c.clientWidth < c.scrollWidth - 2);
}
function chips() {
  const ci = T.i >= STEPS.length ? CH.length : chOf(T.i);
  $("chips").innerHTML = CH.map(([t, st], j) => `<button data-act="go" data-i="${st[0]}" ${j === ci ? 'aria-current="step"' : ""} class="${j < ci || st[st.length - 1] < T.max ? "done" : ""}" ${T.busy ? "disabled" : ""}><b>${j + 1}</b>${esc(t)}</button>`).join("")
    + `<button data-act="go" data-i="${STEPS.length}" ${T.i >= STEPS.length ? 'aria-current="step"' : ""} ${T.busy ? "disabled" : ""}><b>✓</b>정리</button>`;
  $("chips").querySelector('[aria-current="step"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  chipEdge();
  if (!chipEdge.on) { chipEdge.on = 1; $("chips").addEventListener("scroll", chipEdge, { passive: true }); addEventListener("resize", chipEdge); }
}
function endGuide() {
  // 둘러보기 끝(12/18): 서비스 밖 자료(사업 계획·데이터·AI 검증)는 여기서 들어가 보게 크게, 서비스 화면은 작게
  const more = [["/biz", "사업화 계획", "가게·자치구·기업 데이터·귀가 연결, 누가 무엇을 받고 얼마를 내는지, 5년 매출과 2028년 흑자 전환(추정)"],
    ["/data", "열린데이터 활용 내역", "서울 생활인구·생활이동·상권 자료를 어디에 어떻게 썼는지"],
    ["/ai", "AI 검증 결과", "붐빔 예보가 지난 밤들을 얼마나 맞혔는지, 옛 방식과 견준 숫자"]];
  const links = [[`/?r=${ROOM}`, "손님 앱"], [T.shop ? ownerUrl(T.shop.id) : "", "사장님 앱"], [`/city?r=${ROOM}`, "서울시 화면"], ["/now", "실시간 예보 현황"]].filter((x) => x[0]);
  show([]);
  for (const n of NAMES) { delete HOLES[n]; doc(n)?.getElementById("tg-pad")?.remove(); }
  const rec = STEPS.map((s, j) => { const r = T.rec[j]; return `<li><b>${j + 1}</b><div><p class="rt">${esc(s.cs || s.c)}</p><p class="rs">${esc(txt(s.ps[0].t))}</p></div><p class="rn">${r ? esc(r) : ""}</p></li>`; }).join("");
  $("end").innerHTML = `<h2>사업 계획 · 데이터 · AI 검증 결과</h2><p>수익 구조, 서울 열린데이터 활용, 예보 적중 결과(새 탭)</p>
    <div class="more">${more.map(([u, t, d], j) => `<a class="${j === 0 ? "m1" : ""}" href="${esc(u)}" target="_blank" rel="noopener"><b>${esc(t)} →</b><span>${esc(d)}</span></a>`).join("")}</div>
    <h3 class="eh">${STEPS.length}단계로 본 오늘 밤</h3><p>방금 누른 기록, 아래 화면은 이어서 직접 눌러 보기 가능</p>
    <div class="links">${links.map(([u, t]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join("")}</div>
    <ol class="recap">${rec}</ol>`;
  $("guide").innerHTML = `<div class="gtop"><p class="gn"><b>둘러보기 끝</b></p></div><h1 class="gt">AI가 오늘 밤 붐빔 예보, 손님은 빈자리 있는 골목 가게로</h1>
    <dl class="rows"><div><dt>쓰인 AI</dt><dd class="ail">
      <p><span class="badge ai1">붐빔 예보 AI</span><span>서울 생활인구로 학습, 오늘 밤 동네마다 붐빌 시각 예보</span></p>
      <p><span class="badge cl">밤 비서 AI</span><span>할인 안내 문구·번역, 코스 고른 이유, 오늘 밤 행사 찾기${esc(offAI())}</span></p>
      <p><span class="badge ai2">귀가 예보 AI</span><span>수도권 생활이동으로 학습, 새벽 1시쯤 구마다 갈 사람 수 예보</span></p></dd></div></dl>
    <div class="go"><a class="cta next" href="/biz" target="_blank" rel="noopener" style="text-decoration:none">사업화 계획 보기 →</a>
      <div class="nav3"><a href="/data" target="_blank" rel="noopener">데이터 활용 내역</a><a href="/ai" target="_blank" rel="noopener">AI 검증 결과</a></div>
      <div class="nav2"><button data-act="prev">← 이전</button><button data-act="again">새 방에서 다시</button></div></div>`;
  chips();
}

// ---------- 옮기기 ----------
function keep() { const S = STEPS[T.i]; if (!S) return; for (const ph of S.ps.slice(0, T.p + 1)) { const g = ph.good?.(); if (g?.short || g?.n) T.rec[T.i] = g.short || `${g.n}${g.u ? " " + g.u : ""}`; } }
async function goStep(i, p = 0) {
  keep();
  ++RUN;
  T.i = i; T.p = p; T.err = ""; T.max = Math.max(T.max, i);
  for (const n of NAMES) delete HOLES[n];
  save();
  if (i >= STEPS.length) return guide();
  T.busy = true; guide();
  $("guide").scrollTop = 0;
  try { await STEPS[i].enter(); await showPhase(); }
  catch (e) { T.err = `${e.message}. ${side()} 화면을 직접 눌러 보거나 「새 방에서 다시」를 눌러 주세요`; }
  T.busy = false; T.bl = ""; keep(); save(); lockNext(); guide();
}
async function showPhase() {
  const S = STEPS[T.i], ph = S.ps[T.p];
  await phEnter(S, ph);
  await spot(ph.holes ? ph.holes() : {}, txt(ph.see) || "");
}
let RUN = 0;
// 같은 단계 안 다음 차례로: 화면 속 단추를 대신 누르고(누를 단추 옆 말풍선에 단추 이름) 볼 곳을 밝힘
async function advance() {
  const S = STEPS[T.i], nx = S.ps[T.p + 1];
  if (!nx) return;
  T.busy = true; T.err = ""; T.bl = nx.via?.b || nx.via?.l || ""; guide();
  try {
    if (nx.via && !nx.via.done?.()) {
      // 누르는 동안 무엇을 하는지·몇 초를 단추에, 짧아도 min만큼은 보임
      const t0 = Date.now(), b = () => $("guide").querySelector(".cta .bl");
      const tick = setInterval(() => { const e = b(); if (e) e.textContent = `${T.bl || "화면에서 누르는 중"} ${Math.round((Date.now() - t0) / 1000)}초`; }, 250);
      TAPL = nx.via.l;
      try { await nx.via.run(); const left = Math.min(nx.via.min || 600, 1200) - (Date.now() - t0); if (left > 0) await sleep(left); } finally { clearInterval(tick); TAPL = ""; }
    }
    T.p++; save();
    await showPhase();
  } catch (e) { T.err = `${e.message}. 한 번 더 누르거나 ${side()} 화면을 직접 눌러 주세요`; }
  T.busy = false; T.bl = ""; keep(); save(); lockNext(); guide();
  $("guide").scrollTop = 0;
}
// 위 단계 이름: 앞 단계들을 화면 누르기로 빠르게 채운 뒤 j 단계로(뒤로 갈 때는 채운 상태 그대로)
async function fastTo(j) {
  RUN++;
  if (j <= T.i) return goStep(j);
  T.busy = true; T.err = ""; guide();
  try {
    for (let k = T.i; k < Math.min(j, STEPS.length); k++) {
      const S = STEPS[k];
      T.ff = `${k + 1}단계 ${S.cs || S.c} 채우는 중`; guide();
      if (k !== T.i) { T.i = k; T.p = 0; await S.enter(); T.ff = `${k + 1}단계 ${S.cs || S.c} 채우는 중`; }
      for (let p = T.p + 1; p < S.ps.length; p++) { const ph = S.ps[p]; if (ph.via && !ph.via.done?.()) { await phEnter(S, S.ps[p - 1]); await ph.via.run(); } T.p = p; }
      T.max = Math.max(T.max, k + 1); keep(); save();
    }
  } catch (e) { T.ff = ""; T.busy = false; T.err = `${e.message}. 이 단계부터 직접 눌러 주세요`; save(); guide(); return; }
  T.ff = ""; T.busy = false;
  return goStep(j);
}
async function prev() {
  RUN++;
  if (T.i >= STEPS.length) return goStep(STEPS.length - 1, STEPS[STEPS.length - 1].ps.length - 1);
  if (T.p > 0) { T.busy = true; T.err = ""; T.p--; save(); guide(); try { await showPhase(); } catch { /* 화면이 바뀌었으면 밝히기만 못함 */ } T.busy = false; guide(); return; }
  if (T.i > 0) goStep(T.i - 1, STEPS[T.i - 1].ps.length - 1);
}
// 앞으로: 같은 단계에 다음 차례가 있으면 그 차례(화면 속 단추를 대신 누름), 단계 끝이면 다음 단계
function forward() {
  if (T.i >= STEPS.length || T.busy || locked()) return;
  if (STEPS[T.i].ps[T.p + 1]) advance(); else goStep(T.i + 1);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled || !b.closest("#guide, #chips")) return;
  const a = b.dataset.act;
  if (T.busy) return;
  if (a === "fwd") forward();
  else if (a === "prev") prev();
  else if (a === "go") fastTo(+b.dataset.i);
  else if (a === "again") { try { sessionStorage.removeItem(SK); } catch { /* 없음 */ } location.href = "/tour" + (QS ? "?" + QS.slice(1) : ""); }
});
// 키보드: 오른쪽 화살표·Enter·빈칸은 앞으로, 왼쪽 화살표는 이전(글 칸에 쓰는 중이 아닐 때)
document.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, select, button") && e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  if (e.target.closest?.("input, textarea, select") || e.altKey || e.ctrlKey || e.metaKey) return;
  if (T.busy) return;
  if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") { e.preventDefault(); forward(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
});

// ---------- 시작 ----------
if (!ROOM || !mine?.admin) {
  if (ROOM) location.replace("/tour" + (QS ? "?" + QS.slice(1) : "")); // 다른 기기에서 연 방 주소는 열쇠가 없어 새 방으로
  else openRoom();
} else {
  const [v, st] = await Promise.all([fetch("/verify.json").then((r) => r.json()).catch(() => null), fetch("/api/status").then((r) => r.json()).catch(() => ({}))]);
  T.V = v; T.ai = !!st.ai;
  const i = Math.min(T.i, STEPS.length);
  goStep(i, i < STEPS.length ? Math.min(T.p || 0, STEPS[i].ps.length - 1) : 0);
}
