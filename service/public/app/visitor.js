// 손님 앱(어두운 판): ① 갈 곳(동네 예보 + 코스) → 오늘 밤 티켓 → 계산할 때 계산대 QR 찍기 → 결제 금액 → ✓ 할인 / ✕ 이미 씀 / ! 다른 가게
//   ⑥ 집에 가는 길(첫 화면 아래 귀가 띠, 티켓 귀가 칸) → 출발편 잡기 → ⑦ 묶였어요(같은 방향·같은 성별 2~3명, 차 번호는 시연용 예시)
// 로그인 없음, 티켓·귀가 신청 번호는 이 폰에만, 카메라는 「카메라 켜기」를 누를 때만 켬, 귀가는 방향·성별만 보내고 내리면 지움
// 다섯 언어(한·영·태·일·중): 문구는 i18n.js 표에서, 오른쪽 위 언어 단추, 외국어는 AI 번역이라고 밝히고 가게는 간판 한국어 이름을 함께 보임
import { ROOM, store, esc, discount, kstClock, level, STATUS_LV, lvTag, api, connect, readPay, scanner } from "./ui.js";
import { L, LANGS, setLang, own, t, tIn, tErr, won, num, v, thumb, md, wd, hr, hrS } from "./i18n.js";
import { pickCourse, couponNow as cpNow, nextHour as nhOf, budgetHint, filledBy, fullBy } from "./course.js";
import { alleyMap } from "./alleymap.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const TK = "t." + (ROOM || "live"), RK = "r." + (ROOM || "live");
const HOLD_MS = 5 * 60e3;
const AREA = "종로·을지로", NEAR_STN = "을지로3가"; // 시연 상권(12/10 홍대·합정에서 바꿈), 가게 걸어가는 시간은 을지로3가역 앞에서
const I = {
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H7l1.5-2h7L17 6h1.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.8"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  bang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19.2v.1"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

const S = {
  snap: null, view: "home", link: "", started: false, busy: false, err: "", note: "",
  people: Math.min(10, Math.max(1, +store.get("people") || 2)), menu: "", budget: 0, quiet: false, soup: false, mild: false, pick: null,
  q: "", asking: 0, why: null, askErr: "", heard: null, heardAI: false, dirty: false,
  tk: store.get(TK), ticket: null, pending: null,
  cam: null, camOn: false, digits: "", hold: null, amount: "", result: null,
  rideId: store.get(RK), ride: null, rideDir: store.get("rideDir"), rideSlot: "1:30", rideGender: "", from: "home", howOpen: false,
};
// 성별은 신청할 때만 보내고 이 폰에도 남기지 않음(여럿이 돌려 쓰는 시연 폰에 남지 않게, 12/10 #62), 전에 남긴 값도 지움
store.set("rideGender", null);
// MK: 이 폰이 직접 받은 티켓 번호(같이 가는 사람 링크로 연 티켓은 새로 받을 때 옛 쿠폰을 지우지 않음), QK·KK: 귀가 신청·티켓 받기 다시 누름 번호
const MK = "m." + (ROOM || "live"), QK = "q." + (ROOM || "live"), KK = "k." + (ROOM || "live");
// 다시 누름 번호: 답이 끊겨(10초) 다시 눌러도 서버가 같은 요청으로 봄, 되면 지움(n=10 귀가, 8 티켓)
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const reqId = (key, n) => { let q = store.get(key); if (typeof q !== "string" || q.length !== n || ![...q].every((c) => ABC.includes(c))) { q = [...crypto.getRandomValues(new Uint8Array(n))].map((x) => ABC[x % 32]).join(""); store.set(key, q); } return q; };
// 앱을 닫았다 다시 열어도 이어서: 고른 조건·가게·쓰던 글(6시간 안), 금액 넣던 표(5분 표가 살아 있을 때만), 이 폰에만 남김
const CK = "c." + (ROOM || "live"), HK = "h." + (ROOM || "live"), KEEP_MS = 6 * 3600e3;
(() => {
  const c = store.get(CK);
  if (c && Date.now() - c.at < KEEP_MS) {
    S.menu = typeof c.menu === "string" ? c.menu : ""; S.budget = +c.budget || 0; S.quiet = !!c.quiet; S.soup = !!c.soup; S.mild = !!c.mild;
    S.pick = Array.isArray(c.pick) && c.pick.length ? c.pick : null; S.why = c.why || null; S.heard = Array.isArray(c.heard) ? c.heard : null; S.heardAI = c.heardAI === true; S.q = typeof c.q === "string" ? c.q : "";
  }
  const h = store.get(HK);
  if (h && h.hold && h.tk && h.tk === S.tk && Date.now() < h.hold.at + HOLD_MS - 5e3) { S.hold = h.hold; S.amount = /^\d{0,7}$/.test(h.amount || "") ? h.amount || "" : ""; S.view = "amount"; }
  else if (h) store.set(HK, null);
})();
function keep() {
  store.set(CK, { at: Date.now(), menu: S.menu, budget: S.budget, quiet: S.quiet, soup: S.soup, mild: S.mild, pick: S.pick, why: S.why, heard: S.heard, heardAI: S.heardAI, q: S.q });
  store.set(HK, S.view === "amount" && S.hold ? { hold: S.hold, amount: S.amount, tk: S.tk } : null);
}
const foreign = () => L !== "ko";
// 가게 이름: 외국어면 번역 이름 + 작은 간판 한국어 이름(길에서 간판과 맞춰 보게)
const shopNm = (ko, cls = "nm") => `<span class="${cls}" style="display:block">${esc(v(ko))}</span>${foreign() && v(ko) !== ko ? `<span class="ko" lang="ko">${esc(ko)}</span>` : ""}`;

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
    S.view = "home"; S.note = "needTicket"; render(); scrollTo(0, 0);
  } else conn.refresh(true);
});

const conn = connect({ params: () => ({ t: S.tk || "", ride: S.rideId || "" }), onSnap, onLink: (s) => { S.link = s; const d = document.getElementById("dot"); if (d) d.className = "dot " + s; } });

function onSnap(d) {
  S.snap = d;
  if (d.noroom) { S.view = "noroom"; stopCam(); return render(); }
  // 진행판 「태국어로 바꾸기」: 바뀐 번호(n)가 새로 오면 그 언어로, 빈 값이면 이 폰의 원래 언어로(n이 0이면 아직 안 누름)
  if (d.stage && d.stage.n !== S.stageN) {
    const was = S.stageN; S.stageN = d.stage.n;
    if (d.stage.n > 0 && (d.stage.lang || was !== undefined)) { const l = d.stage.lang || own(); if (l !== L) setLang(l, false); } // 다른 화면(금액 넣는 중 등)은 다음에 그릴 때 바뀜
  }
  if (S.tk && d.myTicket) {
    // 티켓을 받은 폰이 새 코스로 바꿈 → 같이 가는 사람 폰도 새 티켓으로 따라감
    if (d.myTicket.gone && /^[A-Z0-9]{8}$/.test(d.myTicket.next || "")) { S.tk = d.myTicket.next; store.set(TK, S.tk); conn.refresh(true); }
    else if (d.myTicket.gone) { S.tk = null; S.ticket = null; store.set(TK, null); if (S.view === "ticket") S.view = "home"; }
    else S.ticket = d.myTicket;
  }
  if (S.rideId && d.myRide) {
    if (d.myRide.gone) { S.rideId = null; S.ride = null; store.set(RK, null); }
    else S.ride = d.myRide;
  }
  if (!S.started) {
    S.started = true;
    if (S.ticket && S.view === "home") S.view = "ticket";
    if (S.pending) {
      const code = S.pending; S.pending = null;
      if (S.ticket) return check(code);
      S.note = "needTicket"; scrollTo(0, 0);
    }
    if (S.view === "amount") { if (S.ticket) return render(); S.view = "home"; S.hold = null; } // 금액 넣던 표로 다시 열림(티켓이 없어졌으면 처음으로)
  }
  if (S.view === "home" && typingQ()) { S.dirty = true; return; }
  if (["home", "ticket", "ride", "noroom"].includes(S.view)) render();
}

// ---------- 코스 고르기: 규칙은 course.js 하나(서버 말로 찾기와 같음), 사장님이 「여유」를 누른 골목 가게 먼저, 그다음 지금 할인되는 곳, 가까운 곳 ----------
const nextHour = (h) => nhOf(S.snap.fc, h);
const couponNow = (s) => cpNow(S.snap, s);
const cond = () => ({ people: S.people, menu: S.menu, budget: S.budget, quiet: S.quiet, soup: S.soup, mild: S.mild });
const FLAGS = { quiet: "cQuiet", soup: "cSoup", mild: "cMild" };
const byScore = (a, b) => (a.status === "여유" ? 0 : 100) + (couponNow(a) ? 0 : 50) + a.walk - ((b.status === "여유" ? 0 : 100) + (couponNow(b) ? 0 : 50) + b.walk);
function course() {
  const shops = S.snap.shops;
  if (S.pick) { const ps = S.pick.map((id) => shops.find((s) => s.id === id)).filter(Boolean); if (ps.length) return ps; }
  return pickCourse(S.snap, cond());
}
// AI가 쓴 고른 까닭: 지금 보이는 코스·언어가 그 글을 쓸 때와 같을 때만 보임(가게를 바꿔 고르거나 언어를 바꾸면 정해진 문장으로)
const aiWhy = (cs) => (S.why && S.why.lang === L && S.why.ids === cs.map((s) => s.id).join() ? S.why.text : "");

// ---------- 말로 찾기: 서버(/api/ask)가 인원·메뉴·1인 예산·안 붐비는·국물·안 매운을 뽑고 같은 규칙으로 코스, AI가 켜져 있으면 까닭 한 줄 ----------
// 쓴 글은 지우지 않고, 서버가 알아들은 칸(heard)을 「알아들은 것: 2명 · 국물 · 안 매운」 한 줄로 보임
const heardText = (ks) => ks.map((k) => (k === "people" ? t("ppl", S.people) : k === "menu" ? v(S.menu) : k === "budget" ? t("budgetChip", won(S.budget)) : t(FLAGS[k]))).join(" · ");
let askSeq = 0;
async function askGo() {
  const q = S.q.trim();
  if (!q || S.asking) return;
  const my = ++askSeq;
  S.asking = 1; S.askErr = ""; render();
  const slow = setTimeout(() => { if (my === askSeq && S.asking) { S.asking = 2; render(); } }, 900);
  let r;
  try {
    const res = await fetch("/api/ask" + (ROOM ? "?r=" + ROOM : ""), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q, lang: L, people: S.people }) });
    r = await res.json().catch(() => ({}));
    if (!res.ok || r.error) throw new Error(r.error || "잠시 뒤에 다시 눌러 주세요");
  } catch (e) {
    clearTimeout(slow);
    if (my !== askSeq) return;
    S.asking = 0; S.askErr = tErr(e.message === "Failed to fetch" ? "연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요" : e.message); render();
    return;
  }
  clearTimeout(slow);
  if (my !== askSeq) return;
  S.asking = 0;
  const heard = Array.isArray(r.heard) ? r.heard : [];
  S.heard = heard; S.heardAI = r.ai === true && heard.length > 0; // AI가 알아들었을 때만 AI 표시(꺼져 있으면 정해진 규칙이 읽은 것이라 표시 없음)
  if (!heard.length) { render(); return; } // 못 알아들으면 조건·코스는 그대로, 「알아들은 조건이 없어요」만
  S.people = r.people; store.set("people", S.people);
  S.menu = r.menu || ""; S.budget = r.budget || 0;
  S.quiet = !!r.quiet; S.soup = !!r.soup; S.mild = !!r.mild;
  S.pick = r.pick && r.pick.length ? r.pick : null;
  S.why = r.why ? { text: r.why, ids: (r.pick || []).join(), lang: L } : null;
  render();
}
const typingQ = () => document.activeElement && document.activeElement.name === "q" && $app.contains(document.activeElement);
function ago(at) {
  if (!at) return "";
  const m = Math.max(0, Math.round((S.snap.now - at) / 60e3));
  return m < 1 ? t("ago0") : m < 60 ? t("agoM", m) : t("agoH", Math.floor(m / 60));
}
const stTag = (status) => lvTag(STATUS_LV[status] || 2, v(status));
// 오는 손님으로 빈자리가 다 찬 가게는 사장님이 누른 「여유」 대신 「오는 손님으로 빈자리 참」(#43)
const seatTag = (s) => (fullBy(S.snap, s) ? lvTag(4, t("fullBy")) : stTag(s.status));
const statusTag = (s) => seatTag(s) + (s.t && !fullBy(S.snap, s) ? `<span>${ago(s.t)}</span>` : "");
// 사장님이 18시에 올린 혜택이면 그 가게가 고른 %, 그 아래 AI가 쓴 혜택 한 줄(이 언어 줄이 숫자 지킴이를 통과했을 때만)
const rateOf = (s) => s.rate ?? S.snap.rate;
const pitchTag = (s) => (couponNow(s) && s.pitch?.[L] ? `<span class="pitch"><span class="aim" title="${esc(t("aiWrote"))}">AI</span> ${esc(s.pitch[L])}</span>` : "");
const dealTag = (s) => (couponNow(s)
  ? `<span class="deal">${t("deal", won(s.offer))}<small>${t("cap", rateOf(s))}</small></span>${pitchTag(s)}`
  : `<p class="nodeal">${s.status === "만석" ? t("fullNow") : t("nodeal")}</p>`);
// ±10% 안은 「평소와 비슷해요 · +6%」(단계 「평소 수준」과 같은 말), 그 밖은 많아요·적어요
const pctText = (p) => (p > 10 ? t("pctUp", p) : p < -10 ? t("pctDown", -p) : t("pctSame") + (p ? ` · ${p > 0 ? "+" : ""}${p}%` : ""));
const sgn = (x) => `${x > 0 ? "+" : ""}${x}%`;
const hhmm = (s) => s.replace(/^0(\d):/, "$1:");
const hoursText = (hs) => (hs && hs.length ? t("hours", hs[0], (hs[hs.length - 1] + 1) % 24) : "");

// ---------- 귀가: 밤 시각을 분으로(0~3시는 24시 뒤로 셈), 막차·출발편·방향 ----------
const nightMin = (tm) => { const [h, m] = String(tm).split(":").map(Number); return (h < 12 ? h + 24 : h) * 60 + (m || 0); };
const minText = (x) => `${Math.floor(x / 60) % 24}:${String(x % 60).padStart(2, "0")}`;
const nowMin = () => nightMin(S.snap.clock + ":00"); // 시연 시각(방 시계, 시 단위)
// 역마다 가장 이른 방향 막차(fc.last.각역 = [역, 평일, 토요일]), 이른 순서, 평일·토요일 두 값은 상권 전체 범위(가장 이른~가장 늦은)라 역과 짝짓지 않음
function trains() {
  const fc = S.snap.fc, sat = fc.w === "토" || fc.w === "일";
  const rows = fc.last.각역 || [[fc.last.역.split(", ")[0], fc.last.평일[0], fc.last.토요일[0]]];
  return rows.map(([st, wk, sa]) => ({ st, t: hhmm(sat ? sa : wk), m: nightMin(sat ? sa : wk) })).sort((a, b) => a.m - b.m);
}
const untilLast = () => trains()[0].m - nowMin(); // 가장 이른 막차까지 남은 분
const openSlots = () => S.snap.slots.filter((x) => nightMin(x) >= nowMin());
const dirOf = (gu) => S.snap.dirs.find((d) => d.gu === gu);
const curDir = () => dirOf(S.rideDir); // 손님이 고르기 전엔 없음(첫 방향을 미리 고르지 않음)
// 같이 타기 1인 값 범위: 고른 방향이면 3명~2명 값, 고르기 전엔 모든 방향의 가장 싼 3명 값~가장 비싼 2명 값(「7,100원부터」만 보이면 실제 묶인 2명 11,110원과 안 맞아 보였음, 4회차 심사)
const fareSpan = () => { const d = curDir(), ds = S.snap.dirs; return [won(d ? d.three : Math.min(...ds.map((x) => x.three))), won(d ? d.two : Math.max(...ds.map((x) => x.two)))]; };
const chev = `<span class="chev" aria-hidden="true">›</span>`;
const lastHead = (u, tr0) => (u > 45 ? t("lastAt", esc(v(tr0.st)), tr0.t) : u > 0 ? t("lastIn", u) : t("lastGone"));
function rideBand() {
  const r = S.ride, u = untilLast(), first = trains()[0];
  if (r) return `<button class="band on" data-act="ride"><span class="bt"><b>${t("rideOn", esc(r.slot), esc(v(r.dir)))}</b><span>${r.n >= 2 ? t("matched", r.n, won(r.each)) : t("seeking")}</span></span>${chev}</button>`;
  if (!openSlots().length) return "";
  return `<button class="band ${u > 0 && u <= 45 ? "warn" : ""}" data-act="ride"><span class="bt"><b>${lastHead(u, first)}</b><span>${t("rideFrom", u > 0, ...fareSpan())}</span></span>${chev}</button>`;
}

// ---------- 그리기 ----------
// 머리줄: 제목 + 오른쪽 단추들 + 언어 단추(모든 화면 같은 자리)
// 외국어는 모든 화면 언어 단추에 작은 「AI」 표(번역이 AI라고 밝힘, 5회차 대역 12: 태국어 화면에 AI 번역 표시가 언어 판 안에만 있었음)
const langPill = () => `<button class="pill lang" data-act="lang" aria-label="${esc(t("langAria") + (L !== "ko" ? " · " + t("aiTag") : ""))}">${I.globe}<span>${L.toUpperCase()}</span>${L !== "ko" ? `<small class="ait" aria-hidden="true">AI</small>` : ""}</button>`;
function top(title, right) {
  return `<header class="top"><h1>${title}</h1><span class="tr">${right || ""}${langPill()}</span></header>`;
}
const linkPill = () => `<span class="pill"><i class="dot ${S.link}" id="dot"></i>${S.snap ? S.snap.clock + ":00" : ""}</span>`;

function homeView() {
  const d = S.snap, fc = d.fc, h = d.clock, nx = nextHour(h), hi = fc.h.indexOf(nx);
  const p = fc.r[hi] ?? fc.n[hi], lvl = p == null ? { lv: 0, name: "–" } : level(p); // 지금 실제 밤은 아직 안 온 시각의 1시간 앞 예보가 없어 낮 12시 예보
  const [, mo, da] = fc.night.split("-").map(Number);
  // 예보 바뀜: 맨 위 시각의 1시간 앞 다시 예보가 낮 12시 예보와 3%p 넘게 다르면 「낮 12시 예보 +7%에서 올림」(서울시 판·사장님 화면과 같은 규칙)
  const chg = fc.r[hi] != null && fc.n[hi] != null && Math.abs(fc.r[hi] - fc.n[hi]) >= 3 ? { up: fc.r[hi] > fc.n[hi], n: fc.n[hi] } : null;
  // 막대: 다음 시각까지는 맨 위 큰 글과 같은 1시간 앞 예보, 그 뒤는 낮 12시 예보(같은 시각 숫자가 두 곳에서 다르지 않게)
  const from = fc.h.indexOf(h), upto = Math.max(hi, from);
  // 1시간 앞 예보 뒤 칸(낮 12시 예보)은 흐리게 + 띠 아래 한 줄: 23시 +17%(1시간 앞) → 0시 +6%(낮 12시)로 뚝 떨어진 것처럼 보였음(3회차 심사 12/10, 실제 0시는 +11%)
  const oldAt = fc.h.slice(from).findIndex((x, i) => from + i > upto), mixed = oldAt > 0;
  // 지금 칸은 실제 값(있으면): 22시 칸이 21시에 낸 1시간 앞 예보(+19%)라 서울시 판 보고서의 22시 실제(+18%)와 이름표 없이 달랐음(5회차 심사 12/10)
  const nowA = from >= 0 ? fc.a?.[from] ?? null : null;
  const cap = [nowA != null ? t("stripNow", hrS(fc.h[from])) : "", mixed ? t("stripOld", hrS(fc.h[from + oldAt])) : ""].filter(Boolean).join(", ");
  const strip = fc.h.slice(from).map((x, i) => {
    const val = (i === 0 ? nowA : null) ?? (from + i <= upto ? fc.r[from + i] : null) ?? fc.n[from + i], l = val == null ? { lv: 0 } : level(val);
    return `<div class="${i === 0 ? "now" : ""}${from + i === hi && i ? " nx" : ""}${mixed && i >= oldAt ? " old" : ""}"><span class="col lv${l.lv}"><i style="height:${Math.round(4 + Math.min(40, Math.max(0, val || 0)) * 1)}px"></i></span><span class="v">${val == null ? "–" : `${val > 0 ? "+" : ""}${val}%`}</span><span class="h">${hrS(x)}</span></div>`;
  }).join("");
  const cs = course();
  const menus = [...new Set(d.shops.map((s) => s.menu))];
  const askBox = `<form class="ask" data-form="ask" role="search">
    <input name="q" type="search" maxlength="200" value="${esc(S.q)}" placeholder="${esc(t("askPh"))}" aria-label="${esc(t("askAria"))}" enterkeyhint="search" autocomplete="off" ${S.asking ? "disabled" : ""}>
    <button type="submit" aria-label="${esc(t("askGo"))}" ${S.asking ? "disabled" : ""}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></form>
    ${S.asking ? `<p class="askst" role="status"><i class="spin" aria-hidden="true"></i>${t(S.asking === 1 ? "asking1" : "asking2")}</p>` : ""}
    ${S.askErr ? `<p class="askst bad" role="alert">${esc(S.askErr)}</p>` : ""}
    ${S.heard && !S.asking && !S.askErr ? `<p class="askst heard${S.heard.length ? "" : " none"}" role="status">${S.heard.length ? `${S.heardAI ? `<span class="aim" title="${esc(t("aiHeard"))}">AI</span> ` : ""}${esc(t("heard", heardText(S.heard)))}` : esc(t("heardNone"))}</p>` : ""}`;
  const conds = `<div class="conds" role="group" aria-label="${esc(t("condAria"))}">
    <div class="crow c1"><span class="step"><button data-act="ppl" data-d="-1" aria-label="${esc(t("minus"))}">−</button><span>${t("ppl", S.people)}</span><button data-act="ppl" data-d="1" aria-label="${esc(t("plus"))}">+</button></span>
    ${S.budget ? `<button class="chip bud" data-act="nobudget" aria-pressed="true" aria-label="${esc(t("budgetChip", won(S.budget)) + ", " + t("budgetOff"))}">${t("budgetChip", won(S.budget))}<span aria-hidden="true">✕</span></button>` : ""}
    ${Object.keys(FLAGS).filter((k) => S[k]).map((k) => `<button class="chip bud" data-act="nocond" data-k="${k}" aria-pressed="true" aria-label="${esc(t(FLAGS[k]) + ", " + t("condOff"))}">${t(FLAGS[k])}<span aria-hidden="true">✕</span></button>`).join("")}</div>
    <div class="crow" data-row="menu"><button class="chip" data-act="menu" data-m="" aria-pressed="${!S.menu}">${t("any")}</button>
    ${menus.map((m) => `<button class="chip" data-act="menu" data-m="${esc(m)}" aria-pressed="${S.menu === m}">${esc(v(m))}</button>`).join("")}</div>
  </div>`;
  const stop = (s, i) => `<li><button class="stop" data-act="shop" data-id="${s.id}" data-slot="${i}">
      <span class="thumb">${esc(thumb(s.menu))}</span>
      <span class="b"><span class="ord">${t("ord", i + 1, s.walk)}</span>${shopNm(s.name)}
      <span class="meta"><span>${t("menuPrice", esc(v(s.sig || s.menu)), won(s.price))}</span>${statusTag(s)}</span>${dealTag(s)}</span></button></li>`;
  const why = aiWhy(cs), hint = cs.length ? null : budgetHint(d, cond());
  // 역 앞 큰길 가게: 같은 메뉴·예산에 맞는 곳 수와 다음 시각 동네 예보 단계(지어낸 대기 분 없음)
  const mains = (d.main || []).filter((s) => (!S.menu || s.menu === S.menu) && (!S.budget || s.price <= S.budget) && !S.soup);
  // 끝의 「· 23시 붐빔 예상」은 한 덩어리로 묶어 좁은 폰에서 「예상」 한 낱말만 떨어지지 않게(#36, 한국어 360폭)
  const mtx = mains.length ? t("mainOut", mains.length, t("heroHr", nx), v(lvl.name), S.menu ? v(S.menu) : "") : t("mapMain", t("heroHr", nx), v(lvl.name)), mk = mtx.lastIndexOf(" · ");
  const head = mk < 0 ? esc(mtx) : `${esc(mtx.slice(0, mk))} · <span class="nw">${esc(mtx.slice(mk + 3))}</span>`;
  // 골목 지도(기획자 12/10 지시): 맨 위 줄은 큰길 가게를 뺀 까닭 + 다음 시각 붐빔, 그 아래 실제 을지로3가 길 위에 가게 상태와 코스
  const map = alleyMap({ shops: d.shops, course: cs, mains, lv: lvl.lv, head, mainCls: mains.length ? "mainout" : "", isFull: (s) => fullBy(d, s) });
  // 오는 손님(티켓을 받고 오는 중인 인원)으로 자리가 찬 골목 가게: 이름을 밝혀 「자리만큼 나눠 보냄」이 보이게
  const full = S.pick ? [] : filledBy(d, cond());
  const fullLine = full.length ? `<p class="mainout full">${esc(t("fullOut", "\u0000")).replace("\u0000", full.map((s) => `<b>${esc(v(s.name))}</b>`).join(" · "))}</p>` : "";
  const list = cs.length
    ? `${map}${fullLine}${why ? `<p class="why"><b>${t("whyH")}</b> <span class="aim" title="${esc(t("aiWrote"))}">AI</span> ${esc(why)}</p>` : `<p class="why">${t("why")}</p>`}
       <ol class="course">${cs.map((s, i) => (i ? `<li class="gap">${t("then")}</li>` : "") + stop(s, i)).join("")}</ol>
       ${why ? `<p class="note">${t("noAds")}</p>` : ""}`
    : `${fullLine}<div class="empty"><p>${hint ? t("hintB", won(hint.budget), hint.n) : S.quiet || S.soup || S.mild ? t("emptyC") : S.budget ? t("emptyB") : t("empty", S.people)}</p>${hint ? `<button class="chip" data-act="braise" data-b="${hint.budget}">${t("hintGo", won(hint.budget))}</button>` : ""}</div>`;
  const stations = trains().map((x) => `${esc(v(x.st))} ${x.t}`).join(", ");
  return top(esc(v(AREA)).replace("·", "·<wbr>"), `${linkPill()}${S.ticket ? `<button class="pill" data-act="ticket">${t("myTicket")}</button>` : ""}`) + `
  ${S.note ? `<div class="alert" role="alert"><b>${t(S.note + "H")}</b><p>${t(S.note)}</p></div>` : ""}
  <section class="hero">
    <p class="eyebrow">${t(fc.src !== "rt" ? "eyebrow" : fc.mode === "live" ? "eyebrowL" : "eyebrowY", md(mo, da), esc(wd(fc.w)))}${L !== "ko" ? ` · ${t("aiTag")}` : ""}</p>
    <h2><span class="pre">${t("heroPre")}</span>${t("heroH", t("heroHr", nx), esc(v(AREA)), p == null ? "–" : pctText(p))}</h2>
    <p class="fcrow">${lvTag(lvl.lv, v(lvl.name))}<span>${t(fc.src === "rt" ? "fcRt" : "fc1h")}</span>${chg ? `<span class="chg">${t(chg.up ? "fcUp" : "fcDown", sgn(chg.n))}</span>` : ""}</p>
    <div class="strip" aria-label="${esc(t("stripAria"))}">${strip}</div>${cap ? `<p class="stripcap">${cap}</p>` : ""}
    ${rideBand() || `<p class="note">${t("noteLast", stations)}</p>`}
    <details class="how" ${S.howOpen ? "open" : ""}><summary>${t("howFc")}</summary>${fc.src === "rt" ? `<p class="note">${t("noteRt", fc.days)}</p>` : `<p class="note">${t("noteBase", hr(fc.h[upto]))}</p><p class="note">${t("noteAcc", num(56), fc.acc)}</p>`}</details>
    <p class="src">${t(fc.src === "rt" ? "srcRt" : "srcFc")}</p>
  </section>
  <section class="sect">
    <div class="secth"><b>${t("courseH")}</b><span>${t("courseOf", d.shops.length)}</span></div>
    ${askBox}${conds}${list}
    <button class="ghost more" data-act="list">${t("more")}</button>
    ${foreign() ? `<p class="note ai">${t("aiNote")}</p>` : ""}
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="dock">${cs.length ? `<button class="cta" data-act="take" ${S.busy ? "disabled" : ""}>${S.busy ? t("taking") : S.ticket ? t("takeNew") : t("take")}</button>${S.ticket ? "" : `<p class="fine">${t("noSignup")}</p>`}` : ""}</div>`;
}

function ticketView() {
  const tk = S.ticket;
  if (!tk) return homeView();
  const next = tk.stops.find((s) => s.coupon && !s.coupon.used);
  // 티켓을 받을 때 찍어 둔 자리 상태(여유 등)는 지난 값이라 보이지 않음(#43), 지금 갈 가게는 오는 손님으로 세어 빈자리에서 뺐다는 것만(서버 오는 중 셈과 같이 2시간 안)
  const counted = next && tk.ms && S.snap.now - tk.ms < 2 * 3600e3;
  const row = (s, i) => {
    const c = s.coupon, used = c && c.used, now = next && next.id === s.id;
    const line = !c ? `<p class="s">${t("noCoupon")}</p>`
      : used ? `<p class="s on">${t("gotOff", won(c.off), won(c.amount - c.off))}</p>`
      : `<p class="s on">${t("deal", won(c.per))} · ${t("cap", c.rate)}</p>`;
    return `<div class="st ${used ? "used" : ""} ${now ? "now" : ""}"><span class="k">${t("stopK", i + 1)}</span><div class="b">
      <div class="n">${shopNm(s.name, "nn")}</div><p class="s"><span>${t("walkSt", esc(v(s.menu)), s.walk)}</span>${now && counted ? `<span class="mine">${t("seatMe", tk.people)}</span>` : ""}</p>${line}</div>
      ${used ? `<span class="stamp" aria-label="${esc(t("usedAt", c.used))}"><b>${t("stamp")}</b><em>${c.used}</em></span>` : ""}</div>`;
  };
  return top(t("tkTitle"), `<button class="pill" data-act="home">${t("newCourse")}</button>`) + `
  <div class="tk">
    <div class="tktop"><span class="moon"></span><p class="tkd">${t("tkd", tk.ms ? ago(tk.ms) : esc(tk.t), tk.people)}</p><p class="tkt">${t("tkt", esc(v(AREA)))}</p></div>
    <div class="perf"><i></i></div>
    ${tk.stops.map(row).join("")}${rideRow()}
    ${next ? "" : `<p class="tkfoot">${tk.stops.some((s) => s.coupon) ? t("footDone") : t("footNone")}</p>`}
  </div>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="dock">${next ? `<p class="fine guide">${t("footNext", esc(v(next.name)))}</p><button class="cta" data-act="scan">${t("scanPay")}</button>` : ""}
    <button class="ghost" data-act="share">${t("shareTk")}</button></div>`;
}

function rideRow() {
  const r = S.ride, first = trains()[0];
  if (!r && !openSlots().length) return "";
  const line = r ? (r.n >= 2 ? `<p class="s on">${t("matched", r.n, won(r.each))}</p>` : `<p class="s">${t("seeking")}</p>`)
    : `<p class="s">${t("rideRowL", esc(v(first.st)), first.t, ...fareSpan())}</p>`;
  return `<button class="st rd" data-act="ride"><span class="k">${t("rideK")}</span><div class="b"><p class="n">${r ? t("rideRowN", esc(r.slot), esc(v(r.dir))) : t("shared")}</p>${line}</div>${chev}</button>`;
}

// ⑥ 집에 가는 길: 방향 → 세 가지 값 비교(한 숫자씩) → 출발편·성별 → 잡기
function rideView() {
  if (S.ride) return myRideView();
  const d = S.snap, dir = curDir(), u = untilLast(), tr = trains(), open = openSlots();
  const slot = open.includes(S.rideSlot) ? S.rideSlot : open[Math.min(1, open.length - 1)];
  const close = top(t("rideTitle"), `<button class="pill" data-act="back">${t("close")}</button>`);
  if (!slot) return close + `<section class="pane"><h2>${t("rideOver")}</h2><p class="sub">${t("lastSlot", esc(d.slots[d.slots.length - 1]))}</p></section>`;
  const due = tr[0].m - 15 - nowMin() > 0 ? minText(tr[0].m - 15) : "";
  const gen = t("genChip");
  const chips = (act, list, cur, label = (x) => x) => `<div class="opts">${list.map((x) => `<button class="chip" data-act="${act}" data-v="${esc(x)}" aria-pressed="${x === cur}">${esc(label(x))}</button>`).join("")}</div>`;
  return close + `
  <section class="pane">
    <h2>${lastHead(u, tr[0])}</h2>
    <p class="sub">${tr.map((x) => `${esc(v(x.st))} ${x.t}`).join(" · ")}${u > 0 ? "" : t("passed")}</p>
    <p class="lab">${t("homeDir")}</p><div class="opts">${d.dirs.map((x) => `<button class="chip dirc" data-act="rdir" data-v="${esc(x.gu)}" aria-pressed="${x.gu === dir?.gu}">${esc(v(x.gu))}<small>${won(x.three)}~</small></button>`).join("")}</div>
    ${dir ? `<div class="rows cmp">
      <div><span class="k">${t("subway")}</span><span class="v">${u > 0 ? t("subwayV", tr[0].t, won(1550)) : t("cut")}</span></div>
      <div class="hi"><span class="k">${t("sharedSlot", esc(slot))}</span><span class="v">${t("range", won(dir.three), won(dir.two))}</span></div>
      <div><span class="k">${t("alone")}</span><span class="v">${won(dir.alone)}</span></div>
    </div>
    <p class="note">${t("fareNote", dir.km, won(3000))}</p>
    ${dir.fc ? `<p class="note">${t("odNote", esc(v(d.area)), esc(v(dir.gu)), num(dir.fc))}<br>${t("odBasis")}</p>` : ""}` : ""}
    <p class="lab">${t("slotLab")}</p>${chips("rslot", open, slot)}
    <p class="lab">${t("genLab")}</p>${chips("rgen", ["여", "남"], S.rideGender, (x) => gen[x])}
    <p class="note">${due ? t("groupNote", due) : t("groupNote2")}</p>
    <p class="src">${t("srcRide")}</p>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  </section>
  <div class="dock"><button class="cta" data-act="rgo" data-slot="${esc(slot)}" ${dir && S.rideGender && !S.busy ? "" : "disabled"}>${S.busy ? t("grabbing") : !dir ? t("pickDir") : S.rideGender ? t("grab", esc(slot)) : t("pickGen")}</button>
    <p class="fine">${t("privacy")}</p></div>`;
}

// ⑦ 묶였어요 / 같은 방향 찾는 중
function myRideView() {
  const r = S.ride, dir = dirOf(r.dir) || S.snap.dirs[0], tr = trains();
  const due = tr[0].m - 15 - nowMin() > 0 ? minText(tr[0].m - 15) : "";
  const close = top(t("shared"), `<button class="pill" data-act="back">${t("close")}</button>`);
  const err = S.err ? `<p class="err">${esc(S.err)}</p>` : "";
  const sub = `<p class="sub">${t("rideSub", esc(r.slot), esc(v(r.dir)), t("genWho")[r.gender] || "")}</p>`;
  if (r.n >= 2) return close + `
  <section class="pane">
    <h2>${t("matchedH", r.n)}</h2>${sub}
    <div class="plate" aria-label="${esc(t("plate"))} ${esc(r.car)}"><small>${t("plate")}</small><b lang="ko">${esc(r.car)}</b></div>
    <div class="rows cmp">
      <div><span class="k">${t("pickup")}</span><span class="v">${t("pickupV")}</span></div>
      <div class="hi"><span class="k">${t("fareEach")}</span><span class="v">${won(r.each)}</span></div>
      <div><span class="k">${t("vsAlone")}</span><span class="v">${t("less", won(r.alone - r.each))}</span></div>
      <div><span class="k">${t("taxiK")}</span><span class="v">${t("taxiV")}</span></div>
    </div>
    ${r.full ? "" : `<p class="note">${t("oneMore", won(dir.three))}</p>`}
    <p class="note">${t("checkPlate")}</p>${err}
  </section>
  <div class="dock"><button class="cta" data-act="rshare">${t("sendFamily")}</button><button class="ghost" data-act="rcancel" ${S.busy ? "disabled" : ""}>${t("dropped")}</button></div>`;
  return close + `
  <section class="pane">
    <h2>${t("seekingH")}</h2>${sub}
    <div class="rows cmp">
      <div><span class="k">${t("if2")}</span><span class="v">${t("each1", won(dir.two))}</span></div>
      <div class="hi"><span class="k">${t("if3")}</span><span class="v">${t("each1", won(dir.three))}</span></div>
      <div><span class="k">${t("alone")}</span><span class="v">${won(dir.alone)}</span></div>
    </div>
    <p class="note">${due ? t("waitNote", due) : t("waitNote2")}</p>
    ${ROOM ? `<button class="ghost" data-act="rfake" ${S.busy ? "disabled" : ""}>${t("fakeOne")}</button>` : ""}${err}
  </section>
  <div class="dock"><button class="ghost" data-act="rcancel" ${S.busy ? "disabled" : ""}>${t("cancelReq")}</button></div>`;
}

function scanView() {
  return top(t("scanTitle"), `<button class="pill" data-act="back">${t("close")}</button>`) + `
  <section class="pane">
    ${S.camOn
      ? `<div class="cam"><video id="v" playsinline muted></video></div><p class="sub" style="text-align:center">${t("aim")}</p>`
      : `<div class="camicon">${I.cam}</div><h2>${t("scanH")}</h2><p class="sub">${t("camWhy")}</p>`}
    <p class="err" id="err" ${S.err ? "" : "hidden"} style="margin:14px 0 0">${esc(S.err)}</p>
  </section>
  <div class="dock">${S.camOn ? "" : `<button class="cta" data-act="cam">${t("camOn")}</button>`}<button class="ghost" data-act="code">${t("byCode")}</button></div>`;
}

const PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "del"];
const pad = (act, no00) => `<div class="pad">${PAD.map((k) => k === "del"
  ? `<button class="fn" data-act="${act}" data-k="del" aria-label="${esc(t("del"))}">${t("del")}</button>`
  : k === "00" && no00 ? `<span></span>` : `<button data-act="${act}" data-k="${k}">${k}</button>`).join("")}</div>`;

function codeView() {
  const ds = S.digits.padEnd(6, " ").split("");
  return top(t("codeTitle"), `<button class="pill" data-act="scan">${t("scanShort")}</button>`) + `
  <section class="pane"><h2>${t("codeH")}</h2><p class="sub">${t("codeSub")}</p>
    <div class="six" aria-label="${esc(t("codeAria", S.digits))}">${ds.map((c, i) => `<i class="${i === S.digits.length ? "on" : ""}">${c.trim()}</i>`).join("")}</div>
    <p class="err" ${S.err ? "" : "hidden"} style="margin:14px 0 0">${esc(S.err)}</p></section>
  ${pad("dig", true)}<div style="height:24px"></div>`;
}

function amountView() {
  const h = S.hold, a = +S.amount || 0, off = a >= 1000 ? discount(h.people, h.per, a, h.rate) : 0;
  const how = off && off === h.people * h.per ? t("how1", h.people, won(h.per)) : t("capHow", h.rate);
  return top(esc(v(h.shop.name)), `<button class="pill" data-act="back">${t("cancel")}</button>`) + `
  <section class="pane"><p class="sub" style="margin:0">${t("amtAsk")}</p>
    <p class="amt ${a ? "" : "zero"}" id="amt">${won(a)}</p>
    <p class="prev" id="prev">${off ? t("prevOff", won(off), how, won(a - off)) : `${t("how1", h.people, won(h.per))}, ${t("cap", h.rate)}`}</p>
    <p class="timer" id="timer"></p>
    <p class="err" ${S.err ? "" : "hidden"} style="margin:10px 0 0">${esc(S.err)}</p></section>
  ${pad("amt")}
  <div class="dock"><button class="cta" data-act="pay" ${a >= 1000 && !S.busy ? "" : "disabled"}>${S.busy ? t("checking") : off ? t("getOff", won(off)) : t("getOff0")}</button></div>`;
}

function resultView() {
  const r = S.result;
  if (r.kind === "ok") {
    const how = r.off === r.people * r.per ? t("how1", r.people, won(r.per)) : t("capHow", r.rate);
    return `<div class="res ok" role="dialog" aria-label="${esc(t("okL"))}"><div class="in"><div class="resbody">
      <span class="mark">${I.ok}</span><p class="resl">${t("okL")} · ${esc(v(r.shop))}</p><p class="respk">${t("payK")}</p><p class="resbig">${won(r.amount - r.off)}</p>
      <p class="resshop">${t("beforeOff", won(r.amount), won(r.off))}</p><p class="clock" id="clk">${kstClock(S.snap?.clock)}</p>
      <p class="resnote">${how}<br>${t("sameOnOwner")}</p></div>
      <button class="resbtn" data-act="done">${t("toTicket")}</button></div></div>`;
  }
  if (r.kind === "used") {
    return `<div class="res used" role="dialog" aria-label="${esc(t("usedAria"))}"><div class="in"><div class="resbody">
      <span class="mark">${I.no}</span><p class="resl">${esc(v(r.shop || ""))}</p><p class="resbig">${t("usedBig")}</p>
      <p class="clock" id="clk">${kstClock(S.snap?.clock)}</p><p class="resnote">${t("usedNote", esc(r.usedAt))}</p></div>
      <button class="resbtn" data-act="done">${t("toTicket")}</button></div></div>`;
  }
  const mine = (r.mine || [])[0];
  return `<div class="res other" role="dialog" aria-label="${esc(t("otherAria"))}"><div class="in"><div class="resbody">
    <span class="mark">${I.bang}</span><p class="resl">${esc(v(r.shop || ""))}</p><p class="resbig">${t("otherBig")}</p>
    <p class="clock" id="clk">${kstClock(S.snap?.clock)}</p><p class="resnote">${mine ? t("otherNote", esc(v(mine))) : t("otherNone")}</p></div>
    <button class="resbtn" data-act="done">${t("toTicket")}</button></div></div>`;
}

let lastLayer = "";
const setLayer = (h) => { if (h !== lastLayer) { $layer.innerHTML = h; lastLayer = h; } };
function render() {
  if (!S.snap && S.view !== "noroom") { $app.innerHTML = `<div class="gone"><p>${t("loading")}</p></div>`; return; }
  if (S.view === "noroom") { $app.innerHTML = `<div class="gone"><h2>${t("noroomH")}</h2><p>${t("noroomP", esc(ROOM))}</p></div>`; setLayer(""); return; }
  keep();
  if (S.view === "result") { setLayer(resultView()); return; }
  setLayer(S.sheet || "");
  const view = { home: homeView, ticket: ticketView, ride: rideView, scan: scanView, code: codeView, amount: amountView, checking: () => `<div class="gone"><p>${t("checking")}</p></div>` }[S.view] || homeView;
  S.dirty = false;
  // 메뉴 칩 줄은 여러 줄로 감싸 모든 칩이 늘 보임(옆으로 밀면 끝 칩이 숨었음, 12/10 2회차 심사)
  $app.innerHTML = view();
  if (S.view === "amount") tickTimer();
}

// ---------- 가게 판·언어 판 ----------
function shopSheet(id) {
  const s = S.snap.shops.find((x) => x.id === id);
  if (!s) return;
  const left = S.snap.cp?.per?.[s.id]?.left ?? 0;
  S.sheet = `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-label="${esc(v(s.name))}"><div class="grab"></div>
    <h3>${esc(v(s.name))}</h3>${foreign() && v(s.name) !== s.name ? `<p class="ko" lang="ko">${esc(s.name)}</p>` : ""}<p class="meta">${statusTag(s)}</p>
    <div class="rows">
      <div><span class="k">${t("menuK")}</span><span class="v">${t("menuPrice", esc(v(s.menu)), won(s.price))}</span></div>${s.sig ? `
      <div><span class="k">${t("sigK")}</span><span class="v">${esc(v(s.sig))}<br>${[s.soup ? t("cSoup") : "", t("sp" + (s.spicy || 0))].filter(Boolean).join(" · ")}</span></div>` : ""}
      <div><span class="k">${t("fromStn", esc(v(NEAR_STN)))}</span><span class="v">${t("walkV", s.walk)}</span></div>
      <div><span class="k">${t("discK")}</span><span class="v">${s.offer ? `${t("each1", won(s.offer))} · ${t("cap", rateOf(s))}<br>${hoursText(s.hours)}` : t("none")}</span></div>${s.offer && s.pitch?.[L] ? `
      <div class="pl"><span class="aim" title="${esc(t("aiWrote"))}">AI</span><span>${esc(s.pitch[L])}</span></div>` : ""}
      ${s.offer && s.status !== "만석" ? `<div><span class="k">${t("leftK")}</span><span class="v">${t("leftV", left, S.snap.quota)}</span></div>` : ""}
    </div>
    ${s.status === "만석" ? `<p class="nodeal">${t("fullNo")}</p>` : `<div class="two"><button class="pri" data-act="pick" data-id="${s.id}" data-slot="0">${t("add", 1)}</button><button data-act="pick" data-id="${s.id}" data-slot="1">${t("add", 2)}</button></div>`}
  </div>`;
  setLayer(S.sheet);
}
function listSheet() {
  // 만석과 오는 손님으로 빈자리가 다 찬 가게는 목록 뒤로(#43)
  const off = (s) => (s.status === "만석" || fullBy(S.snap, s) ? 1 : 0);
  const rows = [...S.snap.shops].sort((a, b) => off(a) - off(b) || byScore(a, b)).map((s) => `<li><button data-act="shop" data-id="${s.id}">
    <span class="thumb">${esc(thumb(s.menu))}</span><span class="b" style="flex:1">${shopNm(s.name)}
    <span class="meta"><span class="ds">${esc(v(s.sig || s.menu))} · ${t("walkStn", s.walk)}</span>${seatTag(s)}${couponNow(s) ? `<span style="color:var(--moon);font-weight:700">${t("discK")}</span>` : ""}</span></span></button></li>`).join("");
  S.sheet = `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-label="${esc(t("listH"))}"><div class="grab"></div><h3>${t("listH")}</h3><ul class="list">${rows}</ul></div>`;
  setLayer(S.sheet);
}
// 언어 판: 줄마다 그 언어 이름과 그 언어로 쓴 「AI 번역」(한국어는 「원문」), 지금 언어에 ✓
function langSheet() {
  const rows = LANGS.map(([code, name]) => `<li><button class="lg" data-act="setlang" data-l="${code}" lang="${code}" aria-pressed="${code === L}">
    <span class="b" style="flex:1"><span class="nm" style="display:block">${name}</span><span class="meta">${tIn(code, "aiTag")}</span></span>${code === L ? `<span class="ck">${I.check}</span>` : ""}</button></li>`).join("");
  S.sheet = `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-label="${esc(t("langH"))}"><div class="grab"></div><h3>${I.globe} ${t("langH")}</h3><ul class="list">${rows}</ul></div>`;
  setLayer(S.sheet);
}
function pick(id, slot) {
  if (S.snap.shops.find((s) => s.id === id)?.status === "만석") return;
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
  // 이 폰이 받은 옛 티켓이면 번호를 같이 보내 그 안 쓴 쿠폰을 돌려놓음(가게마다 10장·오는 중 인원을 헛되이 잡지 않게, 12/10 #62)
  const prev = S.tk && S.tk === store.get(MK) ? S.tk : undefined;
  const r = await api("ticket", { people: S.people, stops: ids, lang: L, prev, rq: reqId(KK, 8) });
  S.busy = false;
  if (!r.ok) { S.err = tErr(r.data.error) || t("tkFail"); return render(); }
  S.tk = r.data.ticket.id; store.set(TK, S.tk); store.set(MK, S.tk); store.set(KK, null); S.ticket = r.data.ticket; S.pick = null; S.note = ""; S.view = "ticket";
  render(); conn.refresh(true); scrollTo(0, 0);
}
let camSeq = 0;
function stopCam() { camSeq++; if (S.cam) { try { S.cam.destroy(); } catch { /* 이미 꺼짐 */ } S.cam = null; } S.camOn = false; }
function showErr(msg) { S.err = msg; const e = document.getElementById("err"); if (e) { e.textContent = msg; e.hidden = !msg; } }
async function startCam() {
  const my = ++camSeq;
  S.err = ""; S.camOn = true; render();
  const vid = document.getElementById("v");
  const cam = await scanner(vid, onScanText, (msg) => { if (my !== camSeq) return; S.camOn = false; S.err = tErr(msg); if (S.view === "scan") render(); });
  if (my !== camSeq || S.view !== "scan" || !S.camOn) { if (cam) cam.destroy(); return; }
  S.cam = cam;
}
function onScanText(text) {
  const p = readPay(text);
  if (!p) return showErr(t("notOurQr"));
  if (p.room !== ROOM) return showErr(p.room ? t("otherRoom", p.room) : t("notRoom"));
  stopCam();
  check(p.code);
}
async function check(code) {
  S.view = "checking"; S.err = ""; render();
  const r = await api("check", { ticket: S.tk, code });
  const d = r.data || {};
  if (d.kind === "ready") { S.hold = { ...d, at: Date.now() }; S.amount = ""; S.view = "amount"; }
  else if (d.kind === "bad") { S.err = t("badCode"); S.digits = ""; S.view = "code"; }
  else if (d.kind === "used" || d.kind === "other") { S.result = d; S.view = "result"; }
  else { S.err = tErr(d.error) || t("rescan"); S.view = S.ticket ? "scan" : "home"; }
  render();
}
let timerT = 0;
function tickTimer() {
  clearInterval(timerT);
  const f = () => {
    const el = document.getElementById("timer");
    if (!el || S.view !== "amount") return clearInterval(timerT);
    const left = Math.max(0, S.hold.at + HOLD_MS - Date.now());
    if (!left) { clearInterval(timerT); S.err = t("expired"); S.view = "scan"; return render(); }
    el.textContent = t("timer", Math.floor(left / 60e3), String(Math.floor(left / 1e3) % 60).padStart(2, "0"));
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
  else { S.err = tErr(d.error) || t("retry"); if (r.status === 409) S.view = "scan"; }
  render(); conn.refresh(true);
}
// 폰 보내기 창이 안 열리면 복사, 복사도 막히면 글을 그대로 보여 줌(눌렀는데 아무 반응 없음을 막음)
async function copyOr(text, key) {
  try { await navigator.clipboard.writeText(text); S.err = t(key); } catch { S.err = text; }
  render();
}
async function share() {
  const url = `${location.origin}/${ROOM ? "?r=" + ROOM : ""}#t=${S.tk}`;
  try {
    if (navigator.share) await navigator.share({ title: t("tkTitle").replace(/\u200b/g, ""), url });
    else { await navigator.clipboard.writeText(url); S.err = t("linkCopied"); render(); }
  } catch (e) { if (e && e.name !== "AbortError") copyOr(url, "linkCopied"); } // 닫은 것만 조용히, 보내기 안 되면 복사
}
setInterval(() => { const c = document.getElementById("clk"); if (c) c.textContent = kstClock(S.snap?.clock); }, 1000);

// ---------- 귀가 신청·가상 손님(시연 방)·취소·보내기 ----------
async function rideSend(name, body, after) {
  if (S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api(name, body);
  S.busy = false;
  if (!r.ok) S.err = tErr(r.data.error) || t("retry");
  else after(r.data);
  render(); conn.refresh(true);
}
// 귀가 신청 번호(rq): 답이 끊겨 다시 눌러도 서버가 같은 신청으로 봄(나와 나를 묶지 않게), 신청이 된 것을 알 때만 지움
//   (고른 것을 바꿔 다시 눌러도 같은 번호: 앞 신청이 사실 됐으면 그 신청이 보이고 취소할 수 있음, 주인 없는 신청이 남지 않게)
const rideGo = (slot) => curDir() && rideSend("ride", { dir: curDir().gu, slot, gender: S.rideGender, consent: true, rq: reqId(QK, 10) }, (d) => { S.rideId = d.ride.id; S.ride = d.ride; store.set(RK, S.rideId); store.set(QK, null); scrollTo(0, 0); });
const rideFake = () => rideSend("fake", { id: S.rideId }, (d) => { S.ride = d.ride; });
const rideCancel = () => rideSend("cancel", { id: S.rideId }, () => { S.rideId = null; S.ride = null; store.set(RK, null); S.view = S.from === "ride" ? "home" : S.from; scrollTo(0, 0); });
async function rideShare() {
  const r = S.ride;
  const text = t("rideText", r.slot, v(r.dir), r.n, r.car, t("pickupV"));
  try {
    if (navigator.share) await navigator.share({ title: t("shared"), text });
    else { await navigator.clipboard.writeText(text); S.err = t("textCopied"); render(); }
  } catch (e) { if (e && e.name !== "AbortError") copyOr(text, "textCopied"); }
}

// ---------- 누르기 ----------
// 말로 찾기 칸: 쓰는 글은 S.q에 두어 다시 그려도 남음, 엔터·찾기 단추로 보냄
document.addEventListener("toggle", (e) => { if (e.target.classList && e.target.classList.contains("how")) S.howOpen = e.target.open; }, true);
document.addEventListener("input", (e) => { if (e.target.name === "q") { S.q = e.target.value; if (S.snap) keep(); } });
document.addEventListener("submit", (e) => { if (e.target.dataset.form === "ask") { e.preventDefault(); document.activeElement?.blur(); askGo(); } });
// 글 쓰는 동안 미룬 다시 그리기: 칸을 떠날 때, 다른 곳을 누르는 중이면 누름(click)이 끝난 뒤에
let ptr = false;
document.addEventListener("pointerdown", () => { ptr = true; }, true);
document.addEventListener("pointerup", () => { ptr = false; if (S.dirty) setTimeout(() => { if (S.dirty && !typingQ()) render(); }, 0); }, true);
document.addEventListener("focusout", (e) => { if (e.target.name === "q" && S.dirty && !ptr) setTimeout(() => { if (S.dirty && !typingQ()) render(); }, 0); });

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  // 조건을 손으로 바꾸면 AI 까닭은 지움(그 조건으로 쓴 글이라 같은 코스가 나와도 맞지 않을 수 있음)
  if (a === "ppl") { S.people = Math.min(10, Math.max(1, S.people + +b.dataset.d)); store.set("people", S.people); S.pick = null; S.why = null; S.heard = null; render(); }
  else if (a === "menu") { S.menu = b.dataset.m; S.pick = null; S.why = null; S.heard = null; render(); }
  else if (a === "nobudget") { S.budget = 0; S.pick = null; S.why = null; S.heard = null; render(); }
  else if (a === "nocond" && FLAGS[b.dataset.k]) { S[b.dataset.k] = false; S.pick = null; S.why = null; S.heard = null; render(); }
  else if (a === "braise") { S.budget = +b.dataset.b; S.pick = null; S.why = null; S.heard = null; render(); }
  else if (a === "shop") shopSheet(b.dataset.id);
  else if (a === "list") listSheet();
  else if (a === "lang") langSheet();
  else if (a === "setlang") { if (S.view === "scan") stopCam(); setLang(b.dataset.l); S.sheet = ""; S.err = ""; render(); }
  else if (a === "close") { S.sheet = ""; setLayer(""); }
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
  else if (a === "back") { stopCam(); S.view = S.view === "ride" ? (S.from === "ticket" && S.ticket ? "ticket" : "home") : S.ticket ? "ticket" : "home"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "ride") { S.from = S.view; S.view = "ride"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "rdir") { S.rideDir = b.dataset.v; store.set("rideDir", S.rideDir); render(); }
  else if (a === "rslot") { S.rideSlot = b.dataset.v; render(); }
  else if (a === "rgen") { S.rideGender = b.dataset.v; render(); }
  else if (a === "rgo") rideGo(b.dataset.slot);
  else if (a === "rfake") rideFake();
  else if (a === "rcancel") rideCancel();
  else if (a === "rshare") rideShare();
  else if (a === "done") { S.result = null; S.view = S.ticket ? "ticket" : "home"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "share") share();
});
render();
// 글꼴이 늦게 들어오면 골목 지도 글씨 폭을 대신 글꼴로 쟀을 수 있어, 다 들어온 뒤 한 번 다시 그림(입력 중이면 건너뜀)
document.fonts?.ready.then(() => { if (S.view === "home" && !typingQ()) render(); });
