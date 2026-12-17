// 함께 둘러보기(tour.html): 아홉 단계(12/17 대회장 성수 더함)마다 왼쪽에 실제 서비스 화면(손님 앱·사장님 앱·서울시 화면), 오른쪽에 「여기서 볼 것 · AI가 한 일 · 좋은 점(숫자)」
// 이 둘러보기만의 시연 방을 새로 열어 씀(시연 관리자 화면과 같은 방 열기, 열쇠는 이 기기에만), 큰 단추는 화면 속 실제 단추를 대신 누름
// 화면은 같은 주소(origin)의 iframe이라 안의 단추를 찾아 누르고 주황 점선을 얹음(서비스 화면은 점선을 쓰지 않아 안내로 구별됨)
// AI라고 부르는 것은 셋뿐: 붐빔 예보 AI(서울 생활인구), 귀가 예보 AI(서울 생활이동), Claude(문구·판단 첫 줄), 나눠 보냄·할인 셈은 「규칙」
// 숫자: 예보 성적은 /verify.json(분석 결과), 그 밖은 이 방 기록(GET /api/live)에서만, 손으로 쓴 숫자 없음
// 화면 속 단추 이름(data-act)은 tools/녹화본_만들기.mjs와 같음, 바꾸면 둘 다 고침
import { ROOM, esc, won, num, store, api, discount } from "./ui.js";
import * as SC from "./score.js";
import { wentOf } from "./brief.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);
const mine = ROOM ? store.get("demo." + ROOM) : null;
// ?q=1: 1분 둘러보기(12/16 기획자 지시), 다섯 단계만, 단계에 들어가면 화면 속 단추를 저절로 눌러 한 번에 한 장면
const Q = new URLSearchParams(location.search).get("q") === "1";
const QS = Q ? "&q=1" : "";
const SK = "tour." + ROOM + (Q ? ".q" : "");
if (Q) { const b = document.querySelector(".brand span"); if (b) b.textContent = "핵심만 둘러보기"; }
const T = { i: 0, max: 0, k: 0, busy: false, err: "", shop: null, cshop: null, crowd: null, dm: null, rec: {}, ai: false, V: null };
try { Object.assign(T, JSON.parse(sessionStorage.getItem(SK)) || {}); T.k = 0; } catch { /* 저장 안 되는 창 */ }
const save = () => { try { sessionStorage.setItem(SK, JSON.stringify({ i: T.i, max: T.max, venue: T.venue, shop: T.shop, cshop: T.cshop, crowd: T.crowd, crowdPaid: T.crowdPaid, rec: T.rec, dm: T.dm })); } catch { /* 없음 */ } };

// ---------- 방 ----------
async function openRoom() {
  const r = await api("room", {});
  if (!r.ok || !r.data.room) { $("guide").innerHTML = `<p class="gn">둘러보기</p><h1 class="gt">시연 방을 못 열었어요</h1><p class="err">${esc(r.data.error || "잠시 뒤 다시 열어 주세요")}</p><div class="go"><button class="cta" onclick="location.reload()">다시 열기</button></div>`; return; }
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
// 티켓의 첫 쿠폰 가게(가게에 묻기·계산대 할인 두 단계가 같은 가게를 씀)
async function firstStop() {
  const tk = ticket();
  const d = tk ? await snap({ t: tk }) : null;
  const c1 = d?.myTicket?.stops?.find((s) => s.coupon);
  if (!c1) throw new Error("「골목 추천」 단계에서 쿠폰을 먼저 받아 주세요");
  T.cshop = { id: c1.id, name: c1.name, per: c1.coupon.per, rate: c1.coupon.rate, people: d.myTicket.people }; save();
  return T.cshop;
}

// ---------- 화면(iframe) ----------
const NAMES = ["owner", "guest", "city"];
const F = Object.fromEntries(NAMES.map((n) => [n, { fr: $("f-" + n), box: $("f-" + n).querySelector(".box"), lab: $("l-" + n), ifr: null, src: "" }]));
const doc = (n) => { try { return F[n].ifr?.contentDocument || null; } catch { return null; } };
// 사장님 앱은 단계마다 그 칸만 보이게(shop.html body[data-tf], 12/15 기획자 지시)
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
    f.ifr.onload = () => { const d = doc(n); d?.addEventListener("scroll", () => draw(n), true); focus(n, f.tf); res(); };
    if (force && f.ifr.getAttribute("src") === src) f.ifr.contentWindow.location.reload(); else f.ifr.src = src;
    setTimeout(res, 8000);
  });
}
function label(n, t) { F[n].lab.innerHTML = `<i></i>${esc(t)}`; F[n].ifr && (F[n].ifr.title = t); }
let SHOWN = [];
function show(list) {
  SHOWN = list;
  NAMES.forEach((n) => (F[n].fr.hidden = !list.includes(n)));
  $("end").hidden = list.length > 0;
  layout();
}
// 폰은 가로 390(실제 폰 폭), 세로는 칸 높이에 맞춰 680~844, 글씨가 줄지 않게 되도록 1배, 서울시 화면은 가로 980 이상을 칸 폭에 맞춰 줄임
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

// ---------- 주황 점선(화면 안에 얹는 안내) ----------
const MARKS = {};
const CSS = `#tg-ov{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483000;font-family:Pretendard,system-ui,sans-serif}
#tg-ov .bx{position:fixed;border:3px dashed #F76707;border-radius:12px;box-shadow:0 0 0 5px rgba(247,103,7,.18)}
#tg-ov .bb{position:fixed;max-width:270px;background:#1F2937;color:#fff;font:700 15px/1.45 Pretendard,system-ui,sans-serif;letter-spacing:-.2px;padding:9px 12px;border-radius:10px;box-shadow:0 8px 22px rgba(0,0,0,.28)}`;
const find = (d, sel) => (typeof sel === "function" ? sel(d) : d.querySelector(sel));
// 12/17 새벽: 폰 화면 안 이름표는 어디에 두어도 시간표·지도 글을 조금씩 덮었음(1단계 「19시~21시」 줄, 3단계 지도 범례)
//   → 폰 옆에 빈자리(이름표 폭 + 화살 자리)가 있으면 이름표를 폰 밖에 두고 주황 줄로 점선 상자와 이음, 자리가 없으면(두 폰·서울시 화면·좁은 화면) 예전처럼 화면 안
const SIDE_W = 230, SIDE_GAP = 18;
function sideTag(n, x, y, x2, y2) {
  const id = "tg-side-" + n;
  let el = document.getElementById(id);
  const m = MARKS[n], f = F[n];
  if (x == null || !m?.say || f.fr.hidden || !f.ifr || innerWidth <= 900) { if (el) el.hidden = true; return false; }
  const st = $("stage").getBoundingClientRect(), bx = f.box.getBoundingClientRect();
  const s = bx.width / (f.ifr.offsetWidth || bx.width);
  let lo = st.left, hi = st.right; // 이 폰 옆 빈자리: 무대 끝과 옆에 보이는 다른 화면 사이
  for (const o of SHOWN) {
    if (o === n || F[o].fr.hidden) continue;
    const q = F[o].box.getBoundingClientRect();
    if (q.right <= bx.left) lo = Math.max(lo, q.right + 6); else if (q.left >= bx.right) hi = Math.min(hi, q.left - 6);
  }
  const left = bx.left - lo - 6, right = hi - bx.right - 6; // 6 = 폰 테두리
  const room = Math.min(SIDE_W, Math.max(left, right) - SIDE_GAP - 12); // 이름표 폭은 빈자리만큼(150px보다 좁으면 화면 안에)
  const onL = room >= 150 && left >= right, onR = room >= 150 && !onL;
  if (!onL && !onR) { if (el) el.hidden = true; return false; }
  if (!el) { el = document.createElement("div"); el.id = id; el.className = "tg-side"; el.setAttribute("aria-hidden", "true"); el.innerHTML = "<i></i><b></b>"; document.body.appendChild(el); }
  const b = el.querySelector("b"), ln = el.querySelector("i");
  if (b.textContent !== m.say) b.textContent = m.say;
  b.style.maxWidth = Math.floor(room) + "px";
  el.hidden = false;
  el.classList.toggle("r", onR);
  const cy = Math.max(bx.top + 20, Math.min(bx.bottom - 20, bx.top + ((y + y2) / 2) * s));
  const h = b.offsetHeight;
  const top = Math.max(st.top + 8, Math.min(st.bottom - h - 8, cy - h / 2));
  const edge = onL ? bx.left + x * s : bx.left + x2 * s; // 점선 상자 가장자리(바깥 문서 좌표)
  const bw = b.offsetWidth; // 글 길이만큼(최대 SIDE_W), 폰 쪽 끝을 맞춤
  const bl = onL ? bx.left - 6 - SIDE_GAP - bw : bx.right + 6 + SIDE_GAP;
  b.style.left = bl + "px"; b.style.top = top + "px";
  const l1 = onL ? bl + bw : edge, l2 = onL ? edge : bl;
  ln.style.left = Math.min(l1, l2) + "px"; ln.style.width = Math.max(0, Math.abs(l2 - l1)) + "px"; ln.style.top = Math.round(cy - 1) + "px";
  return onL ? "L" : "R";
}
function draw(n) {
  const d = doc(n), m = MARKS[n];
  if (!d?.body) return;
  let ov = d.getElementById("tg-ov");
  const el = m && !F[n].fr.hidden ? find(d, m.sel) : null;
  const r = el?.getBoundingClientRect();
  if (!r || r.width < 2 || r.height < 2) { sideTag(n); if (ov && ov.dataset.k) { ov.innerHTML = ""; ov.dataset.k = ""; } return; }
  if (!d.getElementById("tg-css")) { const s = d.createElement("style"); s.id = "tg-css"; s.textContent = CSS; d.head.appendChild(s); }
  if (!ov) { ov = d.createElement("div"); ov.id = "tg-ov"; ov.setAttribute("aria-hidden", "true"); d.documentElement.appendChild(ov); }
  const vw = d.documentElement.clientWidth, vh = d.defaultView.innerHeight, p = 6;
  const x = Math.max(3, r.left - p), y = Math.max(3, r.top - p), x2 = Math.min(vw - 3, r.right + p), y2 = Math.min(vh - 3, r.bottom + p);
  const out = m.say ? sideTag(n, x, y, x2, y2) : (sideTag(n), false); // 폰 옆 빈자리에 이름표를 두면 화면 속 이름표는 안 그림
  const k = [n, m.say, out, x, y, x2, y2].map((v) => (typeof v === "number" ? Math.round(v) : v)).join("|");
  if (ov.dataset.k === k) return;
  ov.dataset.k = k;
  ov.innerHTML = `<div class="bx" style="left:${x}px;top:${y}px;width:${Math.max(8, x2 - x)}px;height:${Math.max(8, y2 - y)}px"></div>${m.say && !out ? `<div class="bb">${esc(m.say)}</div>` : ""}`;
  const bb = ov.querySelector(".bb");
  if (bb) {
    const bh = bb.offsetHeight, bw = bb.offsetWidth;
    // 12/17 새벽 점검: 이름표가 늘 짚은 곳 왼쪽 아래에 붙어 그 자리 글(「4명 방문 예약」, 말풍선 시각, 서울시 제목)을 덮었음
    //   → 둘 수 있는 자리(아래·위 × 오른쪽·왼쪽 끝, 상자 안 오른쪽 아래) 가운데 화면 글을 가장 적게 덮는 곳(같으면 앞 순서)
    const cx = (l) => Math.max(6, Math.min(vw - bw - 6, l));
    const cand = [[y2 + 8, cx(x2 - bw)], [y2 + 8, cx(x)], [y - 8 - bh, cx(x2 - bw)], [y - 8 - bh, cx(x)], [y2 - 8 - bh, cx(x2 - bw - 8)]]
      .filter(([t]) => t > 4 && t + bh < vh - 4);
    const texts = [];
    const tw = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t && texts.length < 600; t = tw.nextNode()) {
      if (!t.textContent.trim() || ov.contains(t)) continue;
      const rg = d.createRange(); rg.selectNodeContents(t);
      for (const q of rg.getClientRects()) if (q.bottom > 0 && q.top < vh && q.width > 1) texts.push(q);
    }
    const cover = ([t, l]) => texts.reduce((a, q) => a + Math.max(0, Math.min(l + bw, q.right) - Math.max(l, q.left)) * Math.max(0, Math.min(t + bh, q.bottom) - Math.max(t, q.top)), 0);
    let best = cand[0] || [Math.max(4, Math.min(vh - bh - 4, y + 8)), cx(x2 - bw)], bc = best ? cover(best) : 0;
    for (const c of cand.slice(1)) { const v = cover(c); if (v < bc - 1) { best = c; bc = v; } }
    bb.style.top = best[0] + "px";
    bb.style.left = best[1] + "px";
  }
}
setInterval(() => NAMES.forEach(draw), 300);
async function waitFor(n, sel, ms = 10000) {
  const t0 = Date.now();
  for (;;) {
    const d = doc(n), el = d?.body ? find(d, sel) : null;
    if (el && el.getBoundingClientRect().height > 0) return el;
    if (Date.now() - t0 > ms) throw new Error(`${n === "owner" ? "사장님 앱" : n === "guest" ? "손님 앱" : "서울시 화면"} 화면이 아직 안 바뀌었어요`);
    await sleep(150);
  }
}
async function mark(n, sel, say, scroll = true) {
  MARKS[n] = { sel, say };
  const el = await waitFor(n, sel).catch(() => null);
  if (el && scroll) {
    const r = el.getBoundingClientRect(), vh = doc(n).defaultView.innerHeight;
    if (r.top < 60 || r.bottom > vh - 90) el.scrollIntoView({ block: r.height > vh * 0.6 ? "start" : "center" });
  }
  draw(n);
  return el;
}
const unmark = (...ns) => ns.forEach((n) => { delete MARKS[n]; draw(n); });
// 큰 단추가 화면 속 단추를 대신 누름: 먼저 점선으로 짚고 잠깐 뒤 누름
async function tap(n, sel, say = "") {
  const el = await mark(n, sel, say);
  await sleep(say ? 320 : 140); // 12/16 #101 기획자 지시: 짚고 누르는 틈 줄임
  const cur = find(doc(n), sel) || el;
  if (cur.disabled) throw new Error("화면 속 단추가 아직 눌리지 않아요");
  cur.click();
  if (MARKS[n]?.sel === sel) unmark(n); // 누른 뒤엔 이름표·점선을 치움(12/17: 누른 질문 칩이 사라지면 같은 자리 다음 칩에 점선이 남아 「다른 칩」을 짚었음)
  await sleep(120);
}
async function digits(n, act, ds) { for (const c of ds) { await tap(n, `[data-act="${act}"][data-k="${c}"]`); await sleep(0); } }

// ---------- 여덟 단계 ----------
const VR = () => T.V?.저녁6시?.줄 || [];
const pct = (x) => Math.round(x);
const B = {
  ai1: ["ai1", "붐빔 예보 AI"], ai2: ["ai2", "귀가 예보 AI"], cl: ["cl", "밤 비서 AI"], rule: ["rule", "규칙 기반"],
};
const offAI = () => (T.ai ? "" : " · 본선 전까지 꺼 둬서 지금은 정해진 틀로 보여요");
const ownerUrl = (id) => `/shop?r=${ROOM}&s=${encodeURIComponent(id)}&k=${encodeURIComponent(mine.keys[id])}`;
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
// 대회장 성수(12/17 기획자 지시 가안: 첫 장면만 대회장 성수, 그다음 시범 상권 종로·을지로 9/11 밤): 기본 판 실시간 인구(GET /api/live)와 AI 오늘 밤 조사(GET /api/live/scan), 읽기만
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

const ALL = [
  { c: "대회장 성수", who: "실시간 현황",
    t: "지금 대회장 성수, 오늘 밤 붐빔부터 봐요",
    see: "서울시 실시간 인구로 본 성수의 지금 사람 수와 평소 대비, 2시간쯤 뒤 붐빔 단계, AI가 웹에서 찾은 오늘 밤 성수 행사",
    ai: () => [[B.ai1, "서울시 실시간 인구 예측을 받아 2시간쯤 뒤 붐빔 단계를 다시 판단해요"], [B.cl, "하루 두 번(12·17시) 웹 검색으로 오늘 밤 행사를 찾아 발달상권마다 묶어요"], [null, "다음 단계부터는 시범 운영 상권 종로·을지로의 9월 11일(금) 밤으로 봐요"]],
    good: () => { const v = T.venue; return v ? { n: num(v.now), u: "명 지금 성수카페거리", cap: `서울시 실시간 인구 ${v.t} 받음${v.pct == null ? "" : ` · 평소보다 ${sgn(v.pct)}%`}${v.ai ? ` · 2시간쯤 뒤 「${v.ai}」` : ""}`, short: `지금 성수 ${num(v.now)}명`, sub: v.ev ? `AI가 찾은 오늘 밤 성수 행사 ${v.ev}건` : "" } : null; },
    enter: async () => {
      label("city", "실시간 현황 · 대회장 성수");
      show(["city"]);
      await setSrc("city", `/now?pin=${encodeURIComponent(VENUE)}`);
      T.venue = await venue(); save();
      await mark("city", ".rw.pin", "지금 대회장 성수: 지금 사람 수 · 평소 대비 · 2시간쯤 뒤 단계");
    },
    acts: [{ l: "AI가 찾은 오늘 밤 성수 행사 보기", run: async () => { await mark("city", "#scan", "AI가 웹에서 찾은 오늘 밤 행사, 성수 먼저"); } }] },

  { c: "낮 12시 예보", who: "사장님 앱",
    t: "낮 12시, 사장님이 오늘 밤을 미리 봐요",
    see: "사장님 앱 「낮 12시 AI 예보」 띠, 오늘 밤 시각마다 이 동네 사람이 평소보다 몇 % 많을지와 재료·일손 한마디",
    ai: () => [[B.ai1, "서울 생활인구(서울 열린데이터광장)로 배운 AI가 낮 12시에 그 밤 19시~3시를 시각마다 예보해요"], [B.ai1, "AI가 웹에서 찾은 오늘 밤 큰 행사를 낮 12시 예보에 반영해요"], [null, "이 예보에서 「우리 가게 한산한 시간대」을 찾아 18시 할인 제안을 만들어요"]],
    good: () => { const h = SC.pick(T.V, /낮 12시/); if (h && h.지속성) return { n: SC.pct(SC.hit(h.ai)), u: "적중률", cap: `낮 12시에 낸 「오늘 밤 붐빔」 예보 적중률 ${SC.pct(SC.hit(h.ai))}, ${SC.BASE} ${SC.pct(SC.hit(h.지속성))}`, short: `붐빔 예보 적중률 ${SC.pct(SC.hit(h.ai))}, ${SC.BASE_SHORT} ${SC.pct(SC.hit(h.지속성))}`, sub: `잘못된 경보는 ${SC.BASE}의 ${SC.part(h.ai.오보, h.지속성.오보)}(${num(h.ai.오보)}번 대 ${num(h.지속성.오보)}번) · AI가 학습하지 않은 ${T.V.가을.이름}로 검증` };
      return null; },
    enter: async () => {
      await setClock(18);
      const s = await pickShop();
      label("owner", `사장님 앱 · ${s.name}`);
      show(["owner"]);
      await setSrc("owner", ownerUrl(s.id));
      setSrc("guest", `/?r=${ROOM}`); // 다음 단계 손님 앱을 미리 열어 둠(가려진 채, 12/16 #101 기획자 지시)
      focus("owner", "fc");
      await mark("owner", "section.fc", "낮 12시 AI 예보: 오늘 밤 시각마다 평소보다 몇 %");
    },
    acts: [{ l: "우리 가게 한산한 시간대 짚어 보기", run: async () => { await mark("owner", ".fct li.on", `시간표의 「우리 가게는 보통 한가한 때」 ${hrs(T.shop.hours)}`); } }] },

  { c: "사장님 준비", who: "사장님 앱",
    t: "18시, 할인 제안을 한 번에 등록해요",
    see: "예보로 찾은 한산한 시간대에만 결제 금액 할인, 쿠폰 장수와 손님 앱에 보일 줄을 미리 보고 「할인 등록」 한 번",
    ai: () => [[B.ai1, "한산한 시간대는 낮 12시 예보에서 찾아요"], [B.cl, `손님 카드에 붙는 할인 안내 문구 한 줄과 4개 외국어 번역${offAI()}`], [B.rule, "할인 %·1인 최대·쿠폰 장수는 서버가 규칙으로 계산, 문구에 숫자를 넣지 않음"]],
    good: () => T.shop ? { n: T.shop.hours.length, u: "시간", cap: `비는 ${hrs(T.shop.hours)}에만 쿠폰 ${T.shop.n}장, 결제 금액의 ${T.shop.rate}% 할인(1인 최대 ${won(T.shop.per)})`, sub: "중개 수수료는 쓰인 쿠폰 1장에 1,000원(가게 부담), 손님이 안 오면 0원" } : null,
    enter: async () => {
      await setClock(18);
      const s = await pickShop();
      label("owner", `사장님 앱 · ${s.name}`);
      show(["owner"]);
      await setSrc("owner", ownerUrl(s.id));
      focus("owner", "offer");
      await mark("owner", "section.offer, .plandone", "18시 할인 제안(예보에서 찾은 한산한 시간대)");
    },
    acts: [{ l: "「할인 등록」 누르기", skip: () => !!doc("owner")?.querySelector(".plandone"),
      run: async () => { await tap("owner", '[data-act="up"]', "할인 등록"); await waitFor("owner", ".plandone", 9000); await mark("owner", "section.pv", "손님 앱에 이렇게 보여요(다국어 5개)"); } }] },

  { c: "밤 예보", who: "손님 앱",
    t: "밤 10시, 손님은 서울 번화가 10곳 예보를 먼저 봐요",
    see: "서울 지도에 23시 번화가 10곳 붐빔 예보, 붐빌 동네를 누르면 그 동네 1시간 뒤 예보와 골목 가게 빈자리 수, 평소보다 몇 %",
    ai: () => [[B.ai1, "저녁 6시에 그 밤을 다시 예보하고, 밤에는 1시간마다 지금 인구를 넣어 고쳐요"], [null, "시연은 서울 생활인구로 지난 9월 11일(금) 밤을 다시 보는 것"]],
    // 12/16 23시 심사 넷 중 셋: 「63% 틀린 예보 적음」이 「63%가 틀림」으로 읽히고 첫 화면(경보 정확도·잘못된 경보 비율 배수)과 숫자가 다름 → 이 단계가 보이는 1시간 뒤 예보의 첫 화면 숫자 그대로(SC.top)
    good: () => { const k = SC.top(T.V); if (k) return { n: `${k.acc}%`, u: "경보 정확도", cap: `1시간 뒤 붐빔 예보, 잘못된 경보 비율은 ${SC.OLD}보다 약 ${k.k}배 낮음(${SC.OLD} 경보 정확도 ${k.accOld}%)`, short: `경보 정확도 ${k.acc}%, 잘못된 경보 비율 약 ${k.k}배 낮음` };
      const h = SC.pick(T.V); if (h && h.지속성) return { n: `${SC.cut(h)}%`, u: "틀린 예보 적음", cap: `${SC.BASE}와 비교, ${SC.line(h)}`, short: `틀린 예보 ${SC.cut(h)}% 적음` };
      const a = VR().find((r) => r.종류 === "ai"), f = VR().find((r) => r.이름 === "흐름 따라가기"); return a && f ? { n: `10번 중 ${Math.round(a.맞음 / 10)}`, u: "번 맞음", cap: `저녁 6시 「오늘 밤 붐빔」 예보가 맞은 비율 ${a.맞음}%, AI 없이 흐름만 따라가면 ${f.맞음}%`, short: `「붐빔」 예보 맞은 비율 ${a.맞음}%, 흐름만은 ${f.맞음}%`, sub: `잘못된 경보 ${a.헛경보}번 대 ${f.헛경보}번 · 처음 보는 ${T.V.가을.이름}` } : null; },
    enter: async () => {
      await setClock(22);
      label("guest", "손님 앱 · 서울 전체");
      show(["guest"]);
      // 12/16 22시 23분 기획자 지시
      //   9/11 23시는 번화가 10곳 중 종로·을지로만 「약간 붐빔」(+17%) → 서울 지도에서 그 동네를 눌러 골목 가게로
      await setSrc("guest", `/?r=${ROOM}&v=seoul`);
      await mark("guest", ".smap", "서울 번화가 10곳, 23시 붐빔 예보");
    },
    acts: [
      // 서울 전체 화면에도 section.hero가 있어서, 지도(.smap)가 없을 때만 동네로 들어간 것으로 봄
      { l: "붐빌 동네 종로·을지로 누르기", skip: () => { const d = doc("guest"); return !!d?.querySelector("section.hero") && !d.querySelector(".smap"); },
        run: async () => { await tap("guest", '.arow[data-a="종로·을지로"]', "오늘 밤 붐빌 동네"); label("guest", "손님 앱 · 종로·을지로"); await mark("guest", "section.hero", "1시간 뒤 붐빔 AI 예보"); } },
      { l: "시간대별 흐름 보기", run: async () => { await mark("guest", ".stripw", "시각마다 평소보다 몇 %, 점선은 낮 12시 예보"); } }] },

  { c: "골목 추천", who: "손님 앱",
    t: "손님을 빈자리 있는 골목 가게로 나눠요",
    see: "큰길 대신 사장님이 「빈자리 많음」을 누른 골목 가게로 1차·2차 코스, 앞 팀이 자리를 채운 가게는 다음 팀 코스에서 빠짐",
    ai: () => [[B.rule, "나눠 보냄은 규칙, 가게마다 남은 빈자리만큼만 보내요"], [B.cl, `코스 고른 이유 한 줄과 말로 찾기(5개 말)${offAI()}`], [B.ai1, "코스 위 지도에 23시 큰길 붐빔 예보"]],
    good: () => {
      const t = (T.crowd || []).filter((x) => x.stops?.length);
      if (!t.length) return { n: "3팀", u: "먼저", cap: "큰 단추로 다른 손님 3팀(4·3·2명)을 먼저 보내 봐요", sub: "자리가 찬 가게는 다음 팀 코스에서 빠져요" };
      // 가상 손님 팀의 stops는 가게 이름, full은 자리가 차서 그 팀 코스에서 빠진 가게
      const shops = new Set(t.map((x) => x.stops[0])), moved = t.find((x) => x.full?.length);
      return { n: `${t.length}팀 → ${shops.size}곳`, u: "", cap: moved ? `${moved.people}명 팀은 자리가 찬 ${moved.full[0]} 대신 ${moved.stops[0]}로` : `다른 손님 ${t.length}팀(${t.map((x) => x.people + "명").join("·")})이 빈자리만큼 골목 가게로`, sub: "가게마다 빈자리 수를 넘지 않게 보내요, 광고비로 순서를 바꾸지 않음" };
    },
    enter: async () => {
      await setClock(22);
      label("guest", "손님 앱 · 종로·을지로");
      show(["guest"]);
      await setSrc("guest", `/?r=${ROOM}`);
      await mark("guest", "ol.course, .tk, .tkt", "오늘 밤 코스: 빈자리 있는 골목 가게");
    },
    acts: [
      { l: "다른 손님 3팀 먼저 보내기", skip: () => !!T.crowd || !!ticket(),
        run: async () => { const r = await admin("crowd"); if (!r.ok) throw new Error(r.data.error || "가상 손님을 못 보냈어요"); T.crowd = r.data.teams; save(); await sleep(700); await mark("guest", "ol.course", "앞 팀이 채운 가게는 빠지고 코스가 다시 나와요"); } },
      { l: "4명으로 바꾸고 쿠폰 받기", full: true, skip: () => !!ticket() && !!doc("guest")?.querySelector('[data-act="scan"]'),
        run: async () => {
          for (let i = 0; i < 2; i++) { await tap("guest", '[data-act="ppl"][data-d="1"]', i ? "" : "인원 4명으로"); await sleep(200); }
          await tap("guest", '[data-act="take"]', "이 코스로 쿠폰 받기");
          await waitFor("guest", '[data-act="scan"]', 9000);
          await mark("guest", (d) => d.querySelector(".tk") || d.querySelector('[data-act="scan"]'), "가입·전화번호 없이 할인 쿠폰 받기");
        } },
    ] },

  { c: "가게에 문의하기", who: "손님 앱 + 사장님 앱",
    t: "가기 전에 가게에 묻고 자리를 잡아요",
    see: "손님은 추천 질문을 누르기만, 사장님은 추천 답변 하나를 누르기만 해요, 외국어 손님이면 손님 앱은 손님 말로·사장님 앱은 한국어로",
    ai: () => [[B.ai1, "추천 답변은 오늘 밤 붐빔 AI 예보와 빈자리·할인으로 골라요, 예보를 쓴 답에 「AI 예보」"], [B.rule, "글 대신 정해진 말 틀만 주고받아, 받는 쪽 화면이 자기 말(5개 말)로 보여 줘요"], [null, "방문 예약은 10분·20분 뒤 도착, 사장님이 한 번 눌러 확인"]],
    good: () => T.dm?.a ? { n: `${T.dm.a}초`, u: "만에 답", cap: `손님이 질문을 누르고 가게 답이 손님 앱에 닿기까지 ${T.dm.a}초, 사장님은 추천 답변 한 번 누르기`, sub: "사장님이 쓴 글자 0자, 손님 말로 바꾸는 일도 화면이 해요" } : null,
    enter: async () => {
      await setClock(22);
      const c1 = await firstStop();
      label("guest", "손님 앱");
      label("owner", `사장님 앱 · ${c1.name}`);
      show(["guest", "owner"]);
      await Promise.all([setSrc("guest", `/?r=${ROOM}`), setSrc("owner", ownerUrl(c1.id))]);
      focus("owner", "dm");
      await mark("guest", (d) => d.querySelector(`[data-act="dm"][data-id="${c1.id}"]`) || d.querySelector(".sheet.dm"), "가게에 문의하기");
    },
    acts: [
      { l: "「문의하기」 열고 추천 질문 누르기", skip: () => !!T.dm?.q,
        run: async () => {
          if (!doc("guest")?.querySelector(".sheet.dm")) await tap("guest", `[data-act="dm"][data-id="${T.cshop.id}"]`, "가게에 문의하기");
          await waitFor("guest", '[data-act="dmq"]');
          await mark("guest", ".dmchips", "추천 질문: 이 가게 빈자리·할인·오늘 밤 예보로 골라요");
          await sleep(250);
          const t0 = Date.now();
          await tap("guest", '[data-act="dmq"]', "질문 누르기");
          T.dm = { q: 1, t0 }; save();
          await waitFor("owner", '.dmo [data-act="dmr"]', 15000);
          await mark("owner", ".dmo", "손님 질문과 추천 답변 3개");
        } },
      { l: "사장님: 추천 답변 하나 누르기", skip: () => !!T.dm?.a,
        run: async () => {
          await tap("owner", '.dmo [data-act="dmr"][data-i="0"]', "추천 답변 누르기");
          await waitFor("guest", ".dmr.op .dmb:not(.typing)", 15000);
          T.dm.a = Math.max(1, Math.round((Date.now() - T.dm.t0) / 1000)); save();
          await mark("guest", (d) => [...d.querySelectorAll(".dmr.op .dmb:not(.typing)")].at(-1), `가게 답이 손님 앱에(${T.dm.a}초)`);
        } },
      { l: "10분 뒤 도착으로 방문 예약", skip: () => !!doc("guest")?.querySelector(".dmb.ok"),
        run: async () => {
          await tap("guest", '[data-act="dmh"][data-m="10"]', "10분 안에 도착");
          await waitFor("owner", '.dmo [data-act="dmr"]', 15000);
          await mark("owner", ".dmo", "방문 예약 요청");
          await sleep(200);
          await tap("owner", '.dmo [data-act="dmr"][data-i="0"]', "방문 예약 받기");
          await waitFor("guest", ".dmb.ok", 15000);
          await mark("guest", ".dmb.ok", "예약 확정");
        } },
    ] },

  { c: "계산대 할인", who: "손님 앱 + 사장님 앱",
    t: "계산대 QR을 찍으면 할인이 바로",
    see: "손님이 계산대 QR을 찍고 결제 금액을 넣으면 할인이 바로 계산되고, 두 폰이 함께 파랑으로 바뀜",
    ai: () => [[B.rule, `할인 = 인원 × 1인 할인, 결제 금액의 ${T.cshop?.rate || 20}%를 넘지 않게, 쿠폰은 한 번만`], [null, "사장님 앱에는 손님이 오기 전부터 「오는 중」 인원이 떠요"]],
    good: () => { const c = T.cshop; if (!c) return null; const off = discount(c.people, c.per, 68000, c.rate); return { n: won(off), u: "할인", cap: `${c.people}명이 ${c.name}에서 68,000원 낼 때(${c.people}명 × ${won(c.per)}, 결제의 ${c.rate}% 안)`, short: `${c.people}명이 ${c.name}에서 68,000원 낼 때`, sub: "사장님은 쓰인 쿠폰 1장에 중개 수수료 1,000원, 서울시 화면에 계산 1건이 바로 쌓임" }; },
    enter: async () => {
      const c1 = await firstStop();
      doc("guest")?.querySelector('.sheet.dm [data-act="close"]')?.click(); // 앞 단계 묻기 창이 열려 있으면 닫음
      label("guest", "손님 앱");
      label("owner", `사장님 앱 · ${c1.name} 계산대`);
      show(["guest", "owner"]);
      await Promise.all([setSrc("guest", `/?r=${ROOM}`), setSrc("owner", ownerUrl(c1.id))]);
      focus("owner", "qr");
      await mark("owner", ".qrbox", `계산대 QR(30초마다 바뀜) · 오는 중 ${T.cshop.people}명`);
      await mark("guest", '[data-act="scan"], .res', "계산할 때 찍기");
    },
    acts: [
      { l: "계산대 QR 찍기(시연은 번호 6자리로)", skip: () => !!doc("guest")?.querySelector("#amt, .res.ok"),
        run: async () => {
          await tap("guest", '[data-act="scan"]', "계산대 QR 찍기");
          await sleep(250);
          await tap("guest", '[data-act="code"]', "카메라 대신 번호로");
          const code = ((await waitFor("owner", ".code")).textContent || "").replace(/\D/g, "");
          if (code.length < 4) throw new Error("사장님 앱 번호를 못 읽었어요");
          await digits("guest", "dig", code);
          await waitFor("guest", "#amt", 8000);
          await mark("guest", "#amt", "결제 금액 넣기");
        } },
      { l: "결제 금액 68,000원 넣고 할인 받기", skip: () => !!doc("guest")?.querySelector(".res.ok"),
        run: async () => {
          await digits("guest", "amt", "68000");
          await sleep(200);
          await tap("guest", '[data-act="pay"]', "할인 받기");
          await waitFor("guest", ".res.ok", 9000);
          await mark("guest", ".res.ok", "손님: 할인 뒤 결제 금액");
          await waitFor("owner", ".res.ok", 15000);
          await mark("owner", ".res.ok", "사장님: 할인 금액과 받을 금액");
        } },
    ] },

  { c: "서울시 화면", who: "서울시 화면",
    t: "그 밤 기록과 10년 밤 인구 통계가 서울시 화면으로",
    see: "서울시 화면에 예보와 실제, 골목 가게로 간 손님, 쿠폰 계산이 모이고, 아래 발달상권 10곳 밤 인구를 일별·월별·연도별로",
    ai: () => [[B.ai1, "지난 밤마다 예보와 실제를 견줘요"], [B.ai2, "서울시 건의 심야버스 줄은 귀가 예보로"]],
    good: () => { const cp = T.cp; if (!cp) return null; const w = wentOf(cp); return { n: w == null ? `${cp.used}건` : `${w}%`, u: w == null ? "쿠폰 계산" : "골목 가게로", cap: `코스 받은 ${cp.tickets}팀 중 ${cp.went}팀이 골목 가게에서 계산, 골목 가게 매출 ${won(cp.amount)}`, sub: `가상 손님 ${cp.fake || 0}팀 포함 · 중개 수수료 ${won(cp.fee)}` }; },
    enter: async () => {
      await setClock(22);
      if (T.crowd && !T.crowdPaid) { const r = await admin("crowdPay"); if (r.ok) { T.crowdPaid = true; save(); } } // 가상 손님 팀도 1차 가게에서 계산(서울시 화면에 「가상 N팀 포함」)
      T.cp = (await snap())?.cp || null;
      label("city", "서울시 화면 · 종로·을지로");
      show(["city"]);
      await setSrc("city", `/city?r=${ROOM}#today`);
      await mark("city", "main section:not(.aiband), #app > section:not(.aiband)", "오늘 밤 지금: 예보·실제·골목 가게 빈자리", false);
    },
    acts: [{ l: "일·월·년 통계 보기", run: async () => {
      F.city.ifr.contentWindow.location.hash = "stats";
      await mark("city", ".sts .sbars", "발달상권 10곳 밤 인구 통계: 일별·월별·연도별");
      T.cp = (await snap())?.cp || T.cp;
    } }] },

  { c: "택시 합승", who: "손님 앱",
    t: "막차 즈음엔 같은 방향끼리 택시 합승",
    see: "집 방향과 성별을 고르면 같은 방향·같은 성별 2~3명을 묶고 1인 요금을 보여 줌",
    ai: () => [[B.ai2, `서울 생활이동(서울 열린데이터광장)으로 배운 AI가 오늘 밤 1시쯤 이 동네에서 구마다 갈 사람 수를 예보해, 많은 방향부터 보여 줘요`], [B.rule, "묶기는 같은 방향·같은 성별·같은 시각, 동의한 뒤에만, 타면 지움"]],
    good: () => { const x = T.dir; return x?.fc ? { n: `${num(x.fc)}명`, u: "", cap: `오늘 밤 1시쯤 종로·을지로에서 ${x.gu}로 갈 사람 AI 예보`, sub: `택시 같이 타면 1인 ${won(x.three)}(혼자 ${won(x.alone)}) · 배차·요금은 택시 앱과 이을 예정` } : null; },
    enter: async () => {
      const d = await setClock(0);
      T.dir = d?.dirs?.[0] || null;
      label("guest", "손님 앱 · 0시");
      show(["guest"]);
      await setSrc("guest", `/?r=${ROOM}`, true);
      await mark("guest", (dd) => dd.querySelector('[data-act="ride"]'), "막차 전: 택시 합승");
    },
    acts: [
      { l: "「택시 합승」 열기", skip: () => !!doc("guest")?.querySelector('[data-act="rdir"], [data-act="rgo"]'),
        run: async () => { await tap("guest", '[data-act="ride"]', "택시 합승"); await waitFor("guest", '[data-act="rdir"]'); await mark("guest", (d) => d.querySelector('[data-act="rdir"]')?.parentElement, "AI 예보로 사람 많은 방향부터"); } },
      { l: "방향·성별 고르고 신청", skip: () => !!doc("guest")?.querySelector('[data-act="rfake"], .plate'),
        run: async () => {
          await tap("guest", '[data-act="rdir"]:not([data-v="@other"])', "집 방향");
          await sleep(150);
          await tap("guest", '[data-act="rgen"][data-v="여"]', "성별");
          await sleep(150);
          await tap("guest", '[data-act="rgo"]', "택시 합승 신청");
          await sleep(200);
        } },
      { l: "같은 방향 손님 한 명 들어오기", skip: () => !!doc("guest")?.querySelector(".plate"),
        run: async () => {
          await tap("guest", '[data-act="rfake"]', "같은 방향 손님(시연용)");
          await waitFor("guest", ".plate", 15000);
          await mark("guest", ".plate", "같은 방향·같은 성별끼리 묶여 같은 차로");
        } },
    ] },
];
// 1분 둘러보기: 대회장 성수 → 낮 12시 예보 → 사장님 할인 → 밤 예보 → 골목으로 나눠 보냄 → 서울시 화면 통계(쿠폰 받기처럼 손이 많이 가는 차례는 뺌)
const STEPS = Q ? [0, 1, 2, 3, 4, 7].map((i) => ({ ...ALL[i], acts: ALL[i].acts.filter((a) => !a.full) })) : ALL;

// ---------- 안내 칸 ----------
function guide() {
  const g = $("guide");
  if (T.i >= STEPS.length) return endGuide();
  const S = STEPS[T.i], good = S.good(), acts = S.acts, act = acts[T.k];
  const badges = S.ai().map(([b, t]) => `<p>${b ? `<span class="badge ${b[0]}">${b[1]}</span>` : ""}${esc(t)}</p>`).join("");
  const label2 = act ? act.l : T.i + 1 < STEPS.length ? `다음: ${STEPS[T.i + 1].c} →` : "둘러보기 마치기 →";
  g.innerHTML = `<div class="gtop"><p class="gn">${T.i + 1} / ${STEPS.length} · ${esc(S.who)}</p><span class="nv"><button data-act="prev" ${T.i === 0 || T.busy ? "disabled" : ""}>← 앞 단계</button><button data-act="next" ${T.busy ? "disabled" : ""}>${T.i + 1 < STEPS.length ? "건너뛰기 →" : "마치기 →"}</button></span></div>
    <h1 class="gt">${esc(S.t)}</h1>
    <div><p class="gk">여기서 볼 것</p><p class="see">${esc(S.see)}</p></div>
    <div class="ai"><p class="gk">AI가 한 일</p>${badges}</div>
    ${good ? `<div class="good"><p class="gk">좋은 점</p><p class="big">${esc(String(good.n))}${good.u ? `<small>${esc(good.u)}</small>` : ""}</p><p class="gc">${esc(good.cap)}</p>${good.sub ? `<p class="gs">${esc(good.sub)}${S.c.includes("예보") ? ` · <a href="/ai" target="_blank" rel="noopener">AI 검증 결과</a>` : ""}</p>` : ""}</div>` : ""}
    ${T.err ? `<p class="err" role="alert">${esc(T.err)}</p>` : ""}
    <div class="go">
      <button class="cta${act ? "" : " next"}" data-act="${act ? "do" : "next"}" ${T.busy ? "disabled" : ""}>${T.busy ? `<i class="spin" aria-hidden="true"></i>화면에서 누르는 중` : esc(label2)}</button>
      <p class="hint">${act ? `큰 단추를 누르면 ${side()} 화면의 실제 단추를 대신 눌러요${acts.length > 1 ? ` (${T.k + 1}/${acts.length})` : ""}` : `${side()} 화면을 직접 눌러 봐도 돼요`}</p>
    </div>`;
  chips();
}
function chips() {
  $("chips").innerHTML = STEPS.map((s, j) => `<button data-act="go" data-i="${j}" ${j === T.i ? 'aria-current="step"' : ""} class="${j < T.max || j < T.i ? "done" : ""}" ${j > T.max || T.busy ? "disabled" : ""}><b>${j + 1}</b>${esc(s.c)}</button>`).join("")
    + `<button data-act="go" data-i="${STEPS.length}" ${T.i >= STEPS.length ? 'aria-current="step"' : ""} ${T.max < STEPS.length || T.busy ? "disabled" : ""}><b>✓</b>정리</button>`;
}
const side = () => (matchMedia("(max-width: 900px)").matches ? "아래" : "왼쪽");
function endGuide() {
  const links = [[`/?r=${ROOM}`, "손님 앱"], [T.shop ? ownerUrl(T.shop.id) : "", "사장님 앱"], [`/city?r=${ROOM}`, "서울시 화면"], ["/ai", "AI 검증 결과"], ["/now", "실시간 예보 현황"]].filter((x) => x[0]);
  show([]);
  $("end").innerHTML = `<h2>${STEPS.length}단계로 본 오늘 밤</h2><p>낮 12시 예보에서 서울시 통계까지, 같은 방(${esc(ROOM)}번)에서 실제로 누른 기록이에요</p>
    <div class="links">${links.map(([u, t], j) => `<a class="${j === 3 ? "main1" : ""}" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join("")}</div>
    <ol class="recap">${STEPS.map((s, j) => { const r = T.rec[j]; return `<li><b>${j + 1}</b><div><p class="rt">${esc(s.t)}</p><p class="rs">${esc([...new Set(s.ai().filter((x) => x[0]).map((x) => x[0][1]))].join(" · "))}</p></div><p class="rn">${r ? `${esc(String(r.n))}${r.u ? ` ${esc(r.u)}` : ""}<small>${esc(r.short || r.cap.split(", ")[0])}</small>` : "–"}</p></li>`; }).join("")}</ol>`;
  $("guide").innerHTML = `<p class="gn">둘러보기 끝</p><h1 class="gt">오늘 밤 붐빌 동네를 AI가 미리 읽고, 웨이팅 없는 골목 가게로 손님을 나눠요</h1>
    <div class="ai"><p class="gk">이 서비스의 AI 셋</p>
      <p><span class="badge ai1">붐빔 예보 AI</span>서울 생활인구로 배움, 낮 12시·저녁 6시·밤 1시간마다</p>
      <p><span class="badge ai2">귀가 예보 AI</span>서울 생활이동으로 배움, 1시쯤 구마다 갈 사람 수</p>
      <p><span class="badge cl">밤 비서 AI</span>할인 문구·번역, 코스 이유${esc(offAI())}</p></div>
    <div class="go"><a class="cta next" href="/ai" target="_blank" rel="noopener" style="text-decoration:none">AI 검증 결과 보기</a>
      <div class="nav2"><button data-act="prev">← 앞 단계</button><button data-act="again">새 방에서 다시</button>${Q ? `<a href="/tour">전체 둘러보기 · ${ALL.length}단계</a>` : ""}</div></div>`;
  chips();
}

// ---------- 단계 옮기기 ----------
async function goStep(i) {
  if (T.i < STEPS.length) { const g = STEPS[T.i].good(); if (g) T.rec[T.i] = g; }
  T.i = i; T.k = 0; T.err = ""; T.max = Math.max(T.max, i);
  NAMES.forEach((n) => unmark(n));
  save();
  if (i >= STEPS.length) return guide();
  T.busy = true; guide();
  $("guide").scrollTop = 0; // 12/17 1280×720: 앞 단계 큰 단추를 누르려 내린 자리 그대로라 새 단계 제목이 가려졌음
  try { await STEPS[i].enter(); }
  catch (e) { T.err = `${e.message}. ${side()} 화면을 직접 눌러 보거나 「새 방에서 다시」를 눌러 주세요`; }
  T.busy = false;
  // 이미 해 둔 차례는 건너뜀(새로 고친 뒤 이어 볼 때)
  while (STEPS[i].acts[T.k]?.skip?.()) T.k++;
  guide();
  if (Q && !T.err) while (STEPS[i].acts[T.k] && !T.err && T.i === i) await doAct();
}
async function doAct() {
  const S = STEPS[T.i], a = S.acts[T.k];
  if (!a || T.busy) return;
  T.busy = true; T.err = ""; guide();
  try { if (!a.skip?.()) await a.run(); T.k++; }
  catch (e) { T.err = `${e.message}. 한 번 더 누르거나 ${side()} 화면을 직접 눌러 주세요`; }
  T.busy = false;
  while (S.acts[T.k]?.skip?.()) T.k++;
  save(); guide();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled || !b.closest("#guide, #chips")) return;
  const a = b.dataset.act;
  if (a === "do") doAct();
  else if (a === "next") goStep(T.i + 1);
  else if (a === "prev") goStep(Math.max(0, T.i - 1));
  else if (a === "go") goStep(+b.dataset.i);
  else if (a === "again") { try { sessionStorage.removeItem(SK); } catch { /* 없음 */ } location.href = "/tour" + (Q ? "?q=1" : ""); }
});

// ---------- 시작 ----------
if (!ROOM || !mine?.admin) {
  if (ROOM) location.replace("/tour" + (Q ? "?q=1" : "")); // 다른 기기에서 연 방 주소는 열쇠가 없어 새 방으로
  else openRoom();
} else {
  const [v, st] = await Promise.all([fetch("/verify.json").then((r) => r.json()).catch(() => null), fetch("/api/status").then((r) => r.json()).catch(() => ({}))]);
  T.V = v; T.ai = !!st.ai;
  goStep(Math.min(T.i, STEPS.length));
}
