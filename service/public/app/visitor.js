// 손님 앱(어두운 판): ① 갈 곳(동네 예보 + 코스) → 오늘 밤 티켓 → 계산할 때 계산대 QR 찍기 → 결제 금액 → ✓ 할인 / ✕ 이미 씀 / ! 다른 가게
//   ⑥ 집에 가는 길(첫 화면 아래 귀가 띠, 티켓 귀가 칸) → 출발편 잡기 → ⑦ 합승 매칭 완료(같은 방향·같은 성별 2~3명, 차 번호는 시연용 예시)
// 로그인 없음, 티켓·귀가 신청 번호는 이 폰에만, 카메라는 「카메라 켜기」를 누를 때만 켬, 귀가는 휴대폰 본인 인증한 폰만(성별은 인증 결과로만, 고르는 칸 없음), 방향만 보내고 내리면 지움
// 다섯 언어(한·영·태·일·중): 문구는 i18n.js 표에서, 오른쪽 위 언어 단추, 외국어는 AI 번역이라고 밝히고 가게는 간판 한국어 이름을 함께 보임
import { ROOM, store, esc, discount, kstClock, level, STATUS_LV, stName, lvTag, api, connect, readPay, scanner } from "./ui.js";
import { L, LANGS, setLang, own, t, tIn, tErr, won, num, v, vIn, thumb, md, wd, hr, hrS } from "./i18n.js";
import { dmText, sugQ, ui, HOLD_ANS, HOLD_MIN } from "./dm.js";
import { courseOptions, fits, mainOk, menuOk, budUp, budMin, couponNow as cpNow, nextHour as nhOf, budgetHint, filledBy, fullBy, freeSeats, closedNow, aiMenus, AI } from "./course.js";
import { alleyMap, walkMin, nvMount, nvRoute, nvAttrs } from "./alleymap.js";
import { LOOK, shopPic, menuPic } from "./look.js";
import { seoulMap, gap } from "./seoulmap.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const TK = "t." + (ROOM || "live"), RK = "r." + (ROOM || "live"), WK = "w." + (ROOM || "live"); // WK: 원격 줄서기 번호(이 폰에만)
const HOLD_MS = 5 * 60e3;
const AREA = "종로·을지로", NEAR_STN = "을지로3가"; // 시연 상권(12/10 홍대·합정에서 바꿈), 가게 걸어가는 시간은 을지로3가역 앞에서
const I = {
  re: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H7l1.5-2h7L17 6h1.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.8"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  bang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19.2v.1"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="4.5" r="2"/><path d="M9 21l2.5-6.5L14 17v4M8 11l3-3.5 3 2 3 1.5M11.5 14.5L13 9"/></svg>',
  right: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2z"/><path d="M9 6v12" stroke-dasharray="2 2"/></svg>',
  bowl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
};
// 가게 그림: 메뉴마다 선 그림(예시 사진이 없는 가게는 그림으로, 글 이름은 옆에 있어 읽기 도구에는 숨김)
const sv = (d) => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FOOD = {
  한식: sv('<path d="M5 15h22a11 11 0 0 1-22 0z"/><path d="M11 27h10"/><path d="M12 10c0-2 2-2 2-4M17 10c0-2 2-2 2-4"/>'),
  "고기·구이": sv('<path d="M4 14h24"/><path d="M6 14v4a10 6 0 0 0 20 0v-4"/><path d="M9 10h14M12 6h8"/><path d="M10 24l-2 4M22 24l2 4"/>'),
  "치킨·호프": sv('<path d="M8 9h13v17a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z"/><path d="M21 13h3a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-3"/><path d="M8 9a3 3 0 0 1 4-3 3 3 0 0 1 5 0 3 3 0 0 1 4 3"/><path d="M12 14v9M17 14v9"/>'),
  이자카야: sv('<path d="M16 3v3"/><path d="M10 9h12"/><path d="M10 9c-3 3-3 11 0 14h12c3-3 3-11 0-14"/><path d="M9 16h14"/><path d="M10 23h12"/><path d="M16 23v5"/>'),
  분식: sv('<path d="M6 27L26 5"/><circle cx="12" cy="21" r="3"/><circle cx="17" cy="15.5" r="3"/><circle cx="22" cy="10" r="3"/>'),
  양식: sv('<circle cx="16" cy="16" r="11"/><path d="M16 5v11l8 6"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="11" r="1.2"/><circle cx="13" cy="20" r="1.2"/>'),
  중식: sv('<path d="M5 15h22a11 11 0 0 1-22 0z"/><path d="M11 27h10"/><path d="M14 13L25 3M18 13L28 5"/>'),
  카페: sv('<path d="M6 12h16v8a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z"/><path d="M22 14h2a3 3 0 0 1 0 6h-2"/><path d="M11 4c0 2 2 2 2 4M16 4c0 2 2 2 2 4"/>'),
};
const foodPic = (menu) => `<span class="thumb" aria-hidden="true">${FOOD[menu] || `<b>${esc(thumb(menu))}</b>`}</span>`;
// #70 가게 자랑(기획자 12/12 지시): 음식 사진·사장님 한마디·장점 표는 look.js(5개 언어 배열)
const lk = (a) => (a ? a[Math.max(0, LANGS.findIndex((x) => x[0] === L))] || a[0] : "");
const photo = (id, cls, alt) => {
  const p = shopPic(id)?.pic;
  return p ? `<span class="fp ${cls}" role="img" aria-label="${esc(alt)}" style="background-image:url(/img/${p}.jpg)"></span>` : "";
};
// 가게 소개는 이름표 없이 이름 아래 흐린 두 줄(네이버 지도·캐치테이블 목록처럼 이름은 크고 굵게, 소개는 작고 흐리게)
const oneLine = (id, cls = "one") => (LOOK[id] ? `<span class="${cls}">${esc(lk(LOOK[id].one))}</span>` : "");
// 밤예보 인증(기획자 12/18 19:52): 이 앱의 가게는 모두 인증 기준을 넘은 곳이라는 뜻의 「인증」 표 + 공공 자료로 확인된 가게만 공공 표
const tagRow = (id) => `<span class="tags"><span class="ct">${I.ok}${t("certTag")}</span>${PUB[id] ? `<span class="pb">${t(PUB[id].k + "S")}</span>` : ""}${(LOOK[id]?.tags || []).map((x) => `<span>${esc(lk(x))}</span>`).join("")}</span>`;
// 밤 심야버스(서울 열린데이터광장 정류장별 노선·승차, 역 500m 안 N노선과 가장 가까운 N정류장, analysis/1_자정이후_승차상위15역_막차_심야버스.csv)
const NBUS = { 을지로3가: ["N15 N26 N30 N31 N37 N62 N73", 73], 종로3가: ["N15 N26 N31 N37 N62", 174], 을지로입구: ["N15 N26 N30 N31 N37 N62 N73 N75", 129] };

// 다시 들어오면 처음부터(12/18): 시연 서비스라 손님 기록(티켓·코스 조건·쓰던 글·줄서기·합승 신청)을 다음 방문까지 남기지 않음
//   예외 둘: 폰 기본 카메라로 계산대 QR을 찍어 들어온 주소(#pay=, 받은 티켓으로 바로 할인) / 둘러보기·진행판 안에 넣은 화면(iframe, 단계 사이 이어짐)
//   PC 손님 페이지(/guest)의 폰 틀 안 화면은 iframe이어도 fresh=1을 붙여 처음부터(12/18 16시 47분 지적: 지난 코스가 남아 첫 화면이 안 나옴)
//   고른 언어(lang)와 진행판 열쇠(demo.*)는 손님 기록이 아니라 그대로 둠
if (!/(^#|&)pay=/.test(location.hash) && (window.top === window || new URLSearchParams(location.search).get("fresh") === "1")) {
  const r = ROOM || "live";
  // m.(이 폰이 받은 티켓 번호)만 남김: 처음부터 다시 받아도 옛 티켓의 안 쓴 쿠폰·오는 중 자리를 돌려놓게(take의 prev)
  for (const k of ["t.", "r.", "w.", "q.", "k.", "c.", "h.", "n."]) store.set(k + r, null);
  for (const k of ["people", "rideDir", "rideGender"]) store.set(k, null);
  try { Object.keys(localStorage).filter((k) => k.startsWith("bamcast.dmseen.")).forEach((k) => localStorage.removeItem(k)); } catch { /* 저장 안 되는 창 */ }
}
const S = {
  snap: null, view: ROOM && new URLSearchParams(location.search).get("v") !== "seoul" ? "home" : "seoul", // v=seoul: 방이 있어도 서울 전체부터(둘러보기 밤 예보 단계) area: "", link: "", started: false, busy: false, err: "", note: "",
  people: Math.min(10, Math.max(1, +store.get("people") || 2)), menu: "AI", menu2: "AI", menu3: "AI", mslot: 1, budget: 0, quiet: false, soup: false, mild: false, pick: null,
  // 동네 화면 두 단계(12/18): ready=false면 조건 고르기, 「추천 받기」를 누르면 추천 가게(n=1)·추천 코스(n=2), alt = 「다른 코스 추천」 몇 번째
  n: 2, ready: false, alt: 0,
  q: "", asking: 0, why: null, askErr: "", heard: null, heardAI: false, dirty: false, askOpen: false, aiOn: false,
  tk: store.get(TK), ticket: null, pending: null,
  cam: null, camOn: false, digits: "", hold: null, amount: "", result: null,
  waitId: store.get(WK), wait: null, wShop: "", wPpl: 0,
  rideId: store.get(RK), ride: null, rideDir: store.get("rideDir"), rideSlot: "1:30", vid: null, vg: "", from: "home", howOpen: false,
};
// 합승 성별은 손님이 고르지 않음: 휴대폰 본인 인증 번호(vid)만 서버에 보내고 성별은 서버가 인증 기록에서 꺼냄(12/18)
//   인증 번호·성별 이름표는 이 화면 메모리에만(여럿이 돌려 쓰는 시연 폰에 남지 않게, 12/10 #62), 옛 판이 남긴 성별 값도 지움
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
    S.menu = typeof c.menu === "string" && c.menu ? c.menu : AI; S.menu2 = typeof c.menu2 === "string" && c.menu2 ? c.menu2 : AI; S.menu3 = typeof c.menu3 === "string" && c.menu3 ? c.menu3 : AI; S.budget = +c.budget || 0; S.quiet = !!c.quiet; S.soup = !!c.soup; S.mild = !!c.mild;
    S.pick = Array.isArray(c.pick) && c.pick.length ? c.pick : null; S.why = c.why || null; S.heard = Array.isArray(c.heard) ? c.heard : null; S.heardAI = c.heardAI === true; S.q = typeof c.q === "string" ? c.q : ""; S.askOpen = !!(S.q || S.heard);
  }
  const h = store.get(HK);
  if (h && h.hold && h.tk && h.tk === S.tk && Date.now() < h.hold.at + HOLD_MS - 5e3) { S.hold = h.hold; S.amount = /^\d{0,7}$/.test(h.amount || "") ? h.amount || "" : ""; S.view = "amount"; }
  else if (h) store.set(HK, null);
})();
function keep() {
  store.set(CK, { at: Date.now(), menu: S.menu, menu2: S.menu2, menu3: S.menu3, budget: S.budget, quiet: S.quiet, soup: S.soup, mild: S.mild, pick: S.pick, why: S.why, heard: S.heard, heardAI: S.heardAI, q: S.q });
  store.set(HK, S.view === "amount" && S.hold ? { hold: S.hold, amount: S.amount, tk: S.tk } : null);
}
const foreign = () => L !== "ko";
// 코스를 받은 손님인지(티켓 화면·「쿠폰 바꾸기」): 문의만 하려고 만든 쿠폰 없는 티켓(NK에 번호)은 빼고, 「코스로 쿠폰 받기」로 받은 티켓은 할인 시각 밖이라 쿠폰이 없어도 셈
const NK = "n." + (ROOM || "live");
const hasCp = () => !!S.ticket && S.tk !== store.get(NK);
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
    if (hasCp()) return check(code);
    S.view = "home"; S.note = "needTicket"; render(); scrollTo(0, 0);
  } else conn.refresh(true);
});

// 「말로 찾기」 옆 AI 표시는 서버 AI가 켜져 있을 때만(꺼져 있으면 정해진 규칙이 읽어서 AI라 하지 않음), 입력 중이면 다시 그리기를 미룸
fetch("/api/status").then((r) => r.json()).then((j) => { S.aiOn = j.ai === true; if (!S.aiOn || !S.snap) return; if (S.view === "home" && typingQ()) S.dirty = true; else render(); }).catch(() => {});
const conn = connect({ params: () => ({ t: S.tk || "", ride: S.rideId || "", w: S.waitId || "" }), onSnap, onLink: (s) => { S.link = s; const d = document.getElementById("dot"); if (d) d.className = "dot " + s; } });

function onSnap(d) {
  S.snap = d;
  if (d.noroom) { S.view = "noroom"; stopCam(); return render(); }
  // 시연 관리자 화면 「태국어로 바꾸기」: 바뀐 번호(n)가 새로 오면 그 언어로, 빈 값이면 이 폰의 원래 언어로(n이 0이면 아직 안 누름)
  if (d.stage && d.stage.n !== S.stageN) {
    const was = S.stageN; S.stageN = d.stage.n;
    if (d.stage.n > 0 && (d.stage.lang || was !== undefined)) { const l = d.stage.lang || own(); if (l !== L) setLang(l, false); } // 다른 화면(금액 넣는 중 등)은 다음에 그릴 때 바뀜
  }
  if (S.tk && d.myTicket) {
    // 티켓을 받은 폰이 새 코스로 바꿈 → 같이 가는 사람 폰도 새 티켓으로 따라감
    if (d.myTicket.gone && /^[A-Z0-9]{8}$/.test(d.myTicket.next || "")) { S.tk = d.myTicket.next; store.set(TK, S.tk); conn.refresh(true); }
    else if (d.myTicket.gone) { S.tk = null; S.ticket = null; store.set(TK, null); if (S.view === "ticket") S.view = "home"; }
    else {
      S.ticket = d.myTicket;
      // 할인 확인 화면을 보는 중에 사장님이 그 계산을 취소하면 티켓으로 돌아가 알림(파랑 화면이 남아 「할인 받음」으로 읽히지 않게)
      //   취소가 이 계산보다 뒤일 때만(다시 계산하기 전에 만든 늦은 판이 와도 성공 화면을 닫지 않음, #63 검토)
      if (S.view === "result" && S.result?.kind === "ok" && S.ticket.stops.some((x) => x.name === S.result.shop && x.coupon?.voided && x.coupon.voided.ms > (S.result.ms || 0))) { S.view = "ticket"; S.result = null; setTimeout(() => toast(t("voidedT")), 0); }
    }
  }
  // 원격 줄서기: 가게가 호출하면(기다림 → 호출) 진동과 알림, 내가 다른 폰에서 취소했거나 없어진 줄은 지움
  if (S.waitId && d.myWait) {
    const was = S.wait?.st;
    if (d.myWait.gone || (d.myWait.st === "x" && d.myWait.why === "me")) { S.waitId = null; S.wait = null; store.set(WK, null); }
    else {
      S.wait = d.myWait;
      if (was === "w" && S.wait.st === "c") { try { navigator.vibrate?.([200, 100, 200]); } catch { /* 진동 없는 기기 */ } setTimeout(() => toast(t("wCallH")), 0); }
    }
  }
  if (S.rideId && d.myRide) {
    if (d.myRide.gone) { S.rideId = null; S.ride = null; store.set(RK, null); }
    else S.ride = d.myRide;
  }
  if (!S.started) {
    S.started = true;
    if (hasCp() && (S.view === "home" || S.view === "seoul")) S.view = "ticket";
    if (S.pending) {
      const code = S.pending; S.pending = null;
      if (hasCp()) return check(code);
      S.view = "home"; S.note = "needTicket"; scrollTo(0, 0);
    }
    if (S.view === "amount") { if (S.ticket) return render(); S.view = "home"; S.hold = null; } // 금액 넣던 표로 다시 열림(티켓이 없어졌으면 처음으로)
  }
  dmOnSnap();
  if (S.view === "home" && typingQ()) { S.dirty = true; return; }
  if (["home", "ticket", "ride", "noroom", "seoul", "area"].includes(S.view)) render();
}

// ---------- 코스 고르기: 규칙은 course.js 하나(서버 말로 찾기와 같음), 사장님이 「여유」를 누른 골목 가게 먼저, 그다음 지금 할인되는 곳, 가까운 곳 ----------
const nextHour = (h) => nhOf(S.snap.fc, h);
const couponNow = (s) => cpNow(S.snap, s);
// 손님이 고른 조건 그대로(차마다 음식 종류는 고른 종류나 「AI」 = AI 추천)
const baseCond = () => ({ people: S.people, menu: S.menu, menu2: S.n >= 2 ? S.menu2 : "", menu3: S.n >= 3 ? S.menu3 : "", budget: S.budget, quiet: S.quiet, soup: S.soup, mild: S.mild });
// AI 추천(12/18): 「AI」인 차는 사람들이 그 차에 많이 가는 종류 순서(course.js PREF)로, 지금 맞는 골목 가게가 있는 종류를 고름, 같은 스냅샷·조건이면 다시 셈하지 않음
let aiMemo = { snap: null, key: "", val: null };
const aiPlan = () => {
  const b = baseCond(), key = JSON.stringify([b, S.n, foreign()]);
  if (aiMemo.snap !== S.snap || aiMemo.key !== key) aiMemo = { snap: S.snap, key, val: aiMenus(S.snap, b, S.n, foreign()) };
  return aiMemo.val;
};
const isAI = (m) => !m || m === AI;
// 코스 고르기에 넘기는 조건: AI 추천인 차는 AI가 고른 종류로 바꿈(고를 종류가 없으면 빈 값 = 앞 차와 다른 종류)
const cond = () => {
  const b = baseCond(), m = [b.menu, b.menu2, b.menu3];
  const ms = m.some((x, i) => i < S.n && isAI(x)) ? aiPlan()?.menus || [] : [];
  const r = (i) => (i >= S.n ? "" : isAI(m[i]) ? ms[i] || "" : m[i]);
  return { ...b, menu: r(0), menu2: r(1), menu3: r(2) };
};
const FLAGS = { quiet: "cQuiet", soup: "cSoup", mild: "cMild" };
const byScore = (a, b) => (a.status === "여유" ? 0 : 100) + (couponNow(a) ? 0 : 50) + a.walk - ((b.status === "여유" ? 0 : 100) + (couponNow(b) ? 0 : 50) + b.walk);
// 조건에 맞는 코스 후보들(첫째는 pickCourse와 같음), 「다른 코스 추천」이 alt로 돌아가며 보임
const options = () => courseOptions(S.snap, cond(), S.n);
function course() {
  const shops = S.snap.shops;
  if (S.pick) { const ps = S.pick.map((id) => shops.find((s) => s.id === id)).filter(Boolean); if (ps.length) return ps; }
  const os = options();
  return os.length ? os[S.alt % os.length] : [];
}
// 조건 요약 한 줄(결과 칸 머리·고정 단추 아래): 2명 · 1차 → 2차 · 한식 · 1인 2만 원
// 가격대 글: 양수는 「1인 N원까지」, 음수는 「1인 N원 이상」
const budTxt = (b) => (b < 0 ? t("budOver", won(-b)) : t("budgetChip", won(b)));
const condSum = () => [t("ppl", S.people), t("s" + S.n), ...(S.n < 2 ? [isAI(S.menu) ? "" : v(S.menu)] : [S.menu, S.menu2, S.menu3].slice(0, S.n).map((m, i) => (isAI(m) ? "" : `${t("mSlot", i + 1)} ${v(m)}`))), S.budget ? budTxt(S.budget) : "", ...Object.keys(FLAGS).filter((k) => S[k]).map((k) => t(FLAGS[k]))].filter(Boolean);
// 고르기 칸의 「조건에 맞는 가게 n곳」: AI 추천인 1차는 종류를 묶지 않고 셈(AI가 고르기 전 후보 수)
const fitCount = () => { const c = { ...baseCond() }; if (isAI(c.menu)) c.menu = ""; return S.snap.shops.filter((s) => fits(s, c, S.snap) && mainOk(s, c)).length; };
// AI가 쓴 고른 까닭: 지금 보이는 코스·언어가 그 글을 쓸 때와 같을 때만 보임(가게를 바꿔 고르거나 언어를 바꾸면 정해진 문장으로)
const aiWhy = (cs) => (S.why && S.why.lang === L && S.why.ids === cs.map((s) => s.id).join() ? S.why.text : "");

// 단계 줄 셋: ① 조건(AI가 알아들은 것) ② 골목 가게 N곳 중 M곳 ③ AI 추천 이유와 숫자 대조, 도는 표시 → ✓
function stepsHtml(rest = false) {
  const st = S.steps, ok = '<i class="stok" aria-hidden="true">✓</i>', sp = '<i class="spin" aria-hidden="true"></i>';
  const aim = st.ai ? `<span class="aim" title="${esc(t("aiHeard"))}">AI</span> ` : "";
  const hk = st.heard ? st.heard.heard || [] : [];
  const l1 = st.heard ? `<li class="done">${ok}<span>${aim}${esc(hk.length ? t("heard", heardOf(st.heard, hk)) : t("heardNone"))}</span></li>` : `<li>${sp}<span>${t("asking1")}</span></li>`;
  const l2 = st.course ? `<li class="done">${ok}<span>${esc(st.course.fit ? t("stepFit", st.course.total, st.course.fit) : t("stepAll", st.course.total))}</span></li>` : st.heard ? `<li>${sp}<span>${t("asking2")}</span></li>` : "";
  const l3 = st.ai === false || !st.course ? "" : st.check === null ? `<li>${sp}<span>${aim}${t("stepWhy")}</span></li>` : `<li class="done${st.check ? "" : " no"}">${st.check ? ok : '<i class="stok" aria-hidden="true">·</i>'}<span>${st.check && st.nums && st.nums.length ? esc(t("stepNums", st.nums.join(" · "))) : t(st.check ? "stepOk" : "stepNo")}</span></li>`;
  // rest: 끝난 뒤에는 ① 줄을 「알아들은 것」 줄(.askst.heard)이 맡고 ②③만
  return `<ol class="steps${rest ? " rest" : ""}" role="status" aria-live="polite">${rest ? "" : l1}${l2}${l3}</ol>`;
}
// ---------- 말로 찾기: 서버(/api/ask)가 인원·메뉴·1인 예산·안 붐비는·국물·안 매운을 뽑고 같은 규칙으로 코스, AI가 켜져 있으면 까닭 한 줄 ----------
// 쓴 글은 지우지 않고, 서버가 알아들은 칸(heard)을 「알아들은 것: 2명 · 국물 · 안 매운」 한 줄로 보임
const heardOf = (c, ks) => ks.map((k) => (k === "people" ? t("ppl", c.people) : k === "menu" ? (isAI(c.menu) ? "" : v(c.menu)) : k === "budget" ? budTxt(c.budget) : t(FLAGS[k]))).join(" · ");
const heardText = (ks) => heardOf(S, ks);
// 알아들은 조건을 칩에 넣음(단계 줄 heard 소식과 끝 답 둘 다)
function useHeard(r) {
  if (!Array.isArray(r.heard) || !r.heard.length) return;
  S.people = r.people; store.set("people", S.people);
  S.menu = r.menu || AI; S.menu2 = AI; S.menu3 = AI; S.budget = r.budget || 0;
  S.quiet = !!r.quiet; S.soup = !!r.soup; S.mild = !!r.mild;
}
// 고른 이유 속 숫자(단위 붙은 것)를 셋까지: 단계 줄 「고른 이유 속 17,000원 · 4분, 가게 정보와 같아요」
const UNIT = "원|분|명|곳|%|km|min|won|m|วอน|บาท|นาที|ร้าน|ウォン|韩元|韓元|円|分|元|軒|家";
const whyNums = (x) => [...new Set((String(x || "").match(new RegExp(`\\d[\\d,.]*\\s?(?:${UNIT})`, "g")) || []).map((m) => m.replace(/^\d{4,}/, (d) => Number(d).toLocaleString("en-US"))))].slice(0, 3);
// #97 단계 줄: 서버가 ?stream=1로 단계마다 보내는 소식(heard 알아들은 조건 → course 가게 N곳 중 M곳 → check 숫자 대조)
function askSse(res, on) {
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = "";
  const eat = () => { let i; while ((i = buf.indexOf("\n\n")) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = (blk.match(/^event: (.*)$/m) || [])[1], dm = blk.match(/^data: (.*)$/m); if (ev) { let x = {}; try { x = dm ? JSON.parse(dm[1]) : {}; } catch {} on(ev, x); } } };
  return (async () => { for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); eat(); } buf += "\n\n"; eat(); })();
}
let askSeq = 0;
async function askGo() {
  const q = S.q.trim();
  if (!q || S.asking) return;
  const my = ++askSeq;
  S.asking = 1; S.askErr = ""; S.steps = { heard: null, course: null, check: null }; render();
  const slow = setTimeout(() => { if (my === askSeq && S.asking && !S.steps.heard) { S.asking = 2; render(); } }, 900);
  let r;
  try {
    const res = await fetch("/api/ask?stream=1" + (ROOM ? "&r=" + ROOM : ""), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q, lang: L, people: S.people }) });
    if (res.ok && /event-stream/.test(res.headers.get("content-type") || "")) {
      await askSse(res, (ev, x) => {
        if (my !== askSeq) return;
        if (ev === "done") r = x;
        else if (ev === "heard") { S.steps.heard = x; S.steps.ai = true; useHeard(x); render(); } // 알아들은 조건을 그 자리에서 칩·가게 목록에 넣음(심사: 「3명」이라 했는데 칩은 2명)
        else if (ev === "course") { S.steps.course = x; render(); }
        else if (ev === "check") { S.steps.check = x.ok === true; render(); }
      });
      r = r || { error: "잠시 뒤에 다시 눌러 주세요" };
    } else r = await res.json().catch(() => ({}));
    if (!res.ok || r.error) throw new Error(r.error || "잠시 뒤에 다시 눌러 주세요");
  } catch (e) {
    clearTimeout(slow);
    if (my !== askSeq) return;
    S.asking = 0; S.steps = null; S.askErr = tErr(e.message === "Failed to fetch" || e.name === "TypeError" ? "연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요" : e.message); render();
    return;
  }
  clearTimeout(slow);
  if (my !== askSeq) return;
  S.asking = 0;
  const heard = Array.isArray(r.heard) ? r.heard : [];
  S.askNote = [r.over && "askOver", r.diet && "askDiet"].filter(Boolean); // 못 맞춰 주는 말을 말없이 버리지 않음(#64)
  S.heard = heard; S.heardAI = r.ai === true && heard.length > 0; // AI가 알아들었을 때만 AI 표시(꺼져 있으면 정해진 규칙이 읽은 것이라 표시 없음)
  // 단계 줄은 끝난 뒤에도 남김(AI가 한 일), 저장해 둔 답이어도 끝 답의 숫자로 채움
  S.steps = heard.length ? { ai: r.ai === true, heard: r, course: Number.isInteger(r.total) ? { total: r.total, fit: r.fit } : null, check: r.ai === true ? !!r.why : null, nums: whyNums(r.why), done: true } : null;
  if (!heard.length) { render(); return; } // 못 알아들으면 조건·코스는 그대로, 「알아들은 조건이 없어요」만
  useHeard(r);
  S.pick = r.pick && r.pick.length ? r.pick : null; S.alt = 0; S.ready = true;
  if (S.pick && S.pick.length > S.n) S.pick = S.pick.slice(0, S.n); // 「1차만」을 골랐으면 1차만(AI가 쓴 두 곳 이유는 코스와 안 맞아 안 보임)
  S.why = r.why ? { text: r.why, ids: (r.pick || []).join(), lang: L } : null;
  render();
}
const typingQ = () => document.activeElement && document.activeElement.name === "q" && $app.contains(document.activeElement);
function ago(at) {
  if (!at) return "";
  const m = Math.max(0, Math.round((S.snap.now - at) / 60e3));
  return m < 1 ? t("ago0") : m < 60 ? t("agoM", m) : t("agoH", Math.floor(m / 60));
}
// 손님 화면 자리 말(12/18): 「빈자리 많음」 대신 「자리 있음」·「자리 몇 개 남음」(빈 가게로 보이지 않게), 사장님 단추 이름은 그대로
const GST = { 여유: "자리 있음", 보통: "자리 몇 개 남음" };
// 공공 자료로 원문 확인된 가게만(12/18 조사: 서울시 물가정보 착한가격업소 중구 명단, 서울미래유산 누리집), 확인 못 한 가게는 표 없음
const PUB = {
  xbg: { k: "pubGood", u: "https://sftc.seoul.go.kr/seoul/mulga/goodBssh/areaSttus/goodpriceDetail.do?viewType=BODY&bsshSn=15376" },
  xai: { k: "pubGood", u: "https://sftc.seoul.go.kr/seoul/mulga/goodBssh/areaSttus/goodpriceDetail.do?viewType=BODY&bsshSn=18572" },
  cha: { k: "pubHer", u: "https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=2579" },
};
// 인증 기준 판: 다섯 기준(맛·위생·착한 가격·친절·외국어 메뉴) + 다시 보기, 시연 가게는 심사 전이라 예시라고 밝힘
function certSheet() {
  const rows = t("certRows").map(([h, d], i) => `<li><span class="cn">${i + 1}</span><span><b>${esc(h)}</b><span>${esc(d)}</span></span></li>`).join("");
  openSheet(sheetHtml(t("certH"), esc(t("certH")), `<p class="sub">${t("certSub")}</p><ol class="certl">${rows}</ol><p class="certre">${t("certRe")}</p><p class="note">${t("certFine")}</p>`));
}
const certBlock = (id) => `<div class="certb"><button class="certln" data-act="cert">${I.ok}<span>${t("certSh")}</span><span class="ar" aria-hidden="true">›</span></button>${PUB[id] ? `<p class="publ"><b>${t("pubH")}</b> ${t(PUB[id].k)} · <a href="${PUB[id].u}" target="_blank" rel="noopener">${t("pubSrc")}</a></p>` : ""}</div>`;
const stTag = (status) => lvTag(STATUS_LV[status] || 2, v(GST[status] || stName(status)));
// 오는 손님으로 빈자리가 다 찬 가게는 사장님이 누른 「여유」 대신 「오는 손님으로 빈자리 참」(#43)
const seatTag = (s) => (closedNow(S.snap, s) ? lvTag(4, t("closedNow")) : fullBy(S.snap, s) ? lvTag(4, t("fullBy")) : stTag(s.status));
const statusTag = (s) => seatTag(s) + (s.t && !fullBy(S.snap, s) && !closedNow(S.snap, s) ? `<span>${t("setAgo", ago(s.t))}</span>` : "");
// 사장님이 18시에 올린 혜택이면 그 가게가 고른 %, 그 아래 AI가 쓴 혜택 한 줄(이 언어 줄이 숫자 지킴이를 통과했을 때만)
const rateOf = (s) => s.rate ?? S.snap.rate;
const pitchTag = (s) => (couponNow(s) && s.pitch?.[L] ? `<span class="pitch"><span class="aim" title="${esc(t("aiWrote"))}">AI</span> ${esc(s.pitch[L])}</span>` : "");
const dealTag = (s) => (couponNow(s)
  ? `<span class="deal">${t("deal", rateOf(s))}</span><span class="capl">${t("cap", won(s.offer))}</span>${pitchTag(s)}`
  : `<p class="nodeal">${s.status === "만석" ? t("fullNow") : t("nodeal")}</p>`);
// ±10% 안은 「평소와 비슷해요 · +6%」(단계 「평소 수준」과 같은 말), 그 밖은 많아요·적어요
const sgn = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x)}%`; // 빼기는 빼기표(−) 하나로(12/17 문구 점검)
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
// 택시 합승 1인 값 범위: 고른 방향이면 3명~2명 값, 고르기 전엔 모든 방향의 가장 싼 3명 값~가장 비싼 2명 값(「7,100원부터」만 보이면 실제 묶인 2명 11,110원과 안 맞아 보였음, 4회차 심사)
const fareSpan = () => { const d = curDir(), ds = S.snap.dirs; return [won(d ? d.three : Math.min(...ds.map((x) => x.three))), won(d ? d.two : Math.max(...ds.map((x) => x.two)))]; };
const chev = `<span class="chev" aria-hidden="true">›</span>`;
// 금액·시각 범위가 줄 중간에서 끊기지 않게: 「택시 합승 1인 / 8,410~11,110원」처럼 범위(숫자~숫자) 덩어리를 한 줄로 묶고, 앞말도 한 덩어리로
// 「메뉴 · 1인 값 · 걸어서 n분」 같은 점 이음 줄: 덩어리마다 줄바꿈 안 함(「걸어서 / 1분」처럼 뜻 중간에서 끊기지 않게)
const nwDots = (x) => String(x).split(" · ").map((q, i) => (i ? `<span class="nw">${q}</span>` : q)).join(" · "); // 첫 덩어리(메뉴 이름)는 길 수 있어 묶지 않음
const nwSplit = (x) => { const m = String(x).match(/^(.*?)\s*([\d,]+원?\s*[~–]\s*[\d,]+\s*원?.*)$/); return m ? `<span class="nw">${esc(m[1])}</span> <span class="nw">${esc(m[2])}</span>` : esc(x); };
const lastHead = (u, tr0) => (u > 45 ? t("lastAt", esc(v(tr0.st)), tr0.t) : u > 0 ? t("lastIn", u) : t("lastGone"));
function rideBand() {
  const r = S.ride, u = untilLast(), first = trains()[0];
  if (r) return `<button class="band on" data-act="ride"><span class="bt"><b>${t("rideOn", esc(r.slot), esc(v(r.dir)))}</b><span>${r.n >= 2 ? t("matched", r.n, won(r.each)) : t("seeking")}</span></span>${chev}</button>`;
  if (!openSlots().length) return "";
  // 외국어(관광객)는 집 방향 택시 합승보다 숙소 가는 길이 먼저(#63 5)
  return `<button class="band ${u > 0 && u <= 45 ? "warn" : ""}" data-act="ride"><span class="bt"><b>${lastHead(u, first)}</b><span>${foreign() ? t("rideFromF") : nwSplit(t("rideFrom", u > 0, ...fareSpan()))}</span></span>${chev}</button>`;
}
// ---------- 그리기 ----------
// 머리줄: 제목 + 오른쪽 단추들 + 언어 단추(모든 화면 같은 자리)
// 외국어는 모든 화면 언어 단추에 작은 「AI」 표(번역이 AI라고 밝힘, 5회차 대역 12: 태국어 화면에 AI 번역 표시가 언어 판 안에만 있었음)
const langPill = () => `<button class="pill lang" data-act="lang" aria-label="${esc(t("langAria") + (L !== "ko" ? " · " + t("aiTag") : ""))}">${I.globe}<span>${L.toUpperCase()}</span>${L !== "ko" ? `<small class="ait" aria-hidden="true">AI</small>` : ""}</button>`;
// 머리줄 제목은 한 줄로(「종로·을지로」가 「종로·」「을지로」로 꺾이면 읽기 나쁨): 넘치면 글씨를 1px씩 15px까지 줄임,
//   그래도 넘치면 오른쪽 단추(링크·언어)를 아랫줄로 보내 제목 칸을 넓히고 글씨를 다시 맞춤, 그래도 넘치는 긴 외국어 이름만 낱말 사이 줄바꿈
//   오른쪽 단추 폭이 바뀌거나(시각·티켓 알약) 글꼴이 늦게 오면 다시 맞춤
let fitRO = null, fitEl = null;
function fitTitle() {
  const h = $app.querySelector(".top h1");
  if (!h) return;
  const top = h.parentElement, tr = top.querySelector(":scope > .tr");
  if (window.ResizeObserver && tr && tr !== fitEl) { fitRO ??= new ResizeObserver(() => fitTitle()); fitRO.disconnect(); fitRO.observe(tr); fitEl = tr; }
  const over = () => h.scrollWidth > h.clientWidth + 1;
  const shrink = () => { let fs = parseFloat(getComputedStyle(h).fontSize); while (over() && fs > 15) h.style.fontSize = `${--fs}px`; return over(); };
  h.classList.remove("twrap", "twrap2"); h.style.fontSize = ""; h.style.flexBasis = "";
  if (!shrink()) return;
  const cs = getComputedStyle(top), back = top.querySelector(":scope > .back");
  const room = top.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (back ? back.offsetWidth + (parseFloat(cs.columnGap) || 0) : 0);
  h.classList.add("twrap"); h.style.fontSize = ""; h.style.flexBasis = `${Math.floor(room) - 1}px`;
  if (shrink()) h.classList.add("twrap2");
}
addEventListener("resize", () => fitTitle());
document.fonts?.ready?.then(() => fitTitle());
function top(title, right, back = "") {
  return `<header class="top">${back}<h1>${title}</h1><span class="tr">${right || ""}${langPill()}</span></header>`;
}
const linkPill = () => `<span class="pill"><i class="dot ${S.link}" id="dot"></i>${S.snap ? S.snap.clock + ":00" : ""}</span>`;

// 막차가 45분 안에 오거나 택시 합승을 신청했으면 띠를 화면 맨 위로(그 밖에는 코스 아래)
const rideUrgent = () => !!S.ride || (openSlots().length > 0 && untilLast() > 0 && untilLast() <= 45);
// 다음 시각 동네 예보 단계(첫 화면 제목·골목 지도 붐빔 띠)
function nextFc() {
  const fc = S.snap.fc, nx = nextHour(S.snap.clock), hi = fc.h.indexOf(nx);
  const p = fc.r[hi] ?? fc.n[hi];
  return { nx, hi, p, lvl: p == null ? { lv: 0, name: "–" } : level(p) };
}
// 2차부터는 1차에서 걷는 분(지도 길 길이로 셈), 길이 없으면 역에서 걷는 분
// 바로 앞 차에서 걸어서 몇 분(2차는 1차에서, 3차는 2차에서)
const walkFrom = (stops, i) => (i ? walkMin(stops[i - 1].id, stops[i].id) : null);

function homeView() {
  const d = S.snap, fc = d.fc, h = d.clock, { nx, hi, p, lvl } = nextFc();
  const [, mo, da] = fc.night.split("-").map(Number);
  // 예보 바뀜: 맨 위 시각의 1시간 전 다시 예보가 낮 12시 예보와 3%p 넘게 다르면 「낮 12시 예보(+7%)보다 더 붐빌 듯」(서울시 화면·사장님 앱과 같은 규칙)
  const chg = fc.r[hi] != null && fc.n[hi] != null && Math.abs(fc.r[hi] - fc.n[hi]) >= 3 ? { up: fc.r[hi] > fc.n[hi], n: fc.n[hi] } : null;
  // 막대: 다음 시각까지는 맨 위 제목과 같은 1시간 전 예보, 그 뒤는 낮 12시 예보(같은 시각 숫자가 두 곳에서 다르지 않게)
  const from = fc.h.indexOf(h), upto = Math.max(hi, from);
  // 칸 모양은 하나로(12/17: 23시 테두리·「점선은 낮 12시 예보」가 무슨 뜻인지 모르겠다는 지적), 어느 예보인지는 「예보 설명」 펼침에
  // 지금 칸은 실제 값(있으면), 칸 이름은 시각 대신 「지금」(머리줄에 지금 시각이 있음)
  const nowA = from >= 0 ? fc.a?.[from] ?? null : null;
  const strip = fc.h.slice(from).map((x, i) => {
    const val = (i === 0 ? nowA : null) ?? (from + i <= upto ? fc.r[from + i] : null) ?? fc.n[from + i], l = val == null ? { lv: 0 } : level(val);
    return `<div class="${i === 0 ? "now" : ""}"><span class="col lv${l.lv}"><i style="height:${Math.round(5 + Math.min(17, Math.max(0, val || 0) * 0.9))}px"></i></span><span class="v">${val == null ? "–" : `${val > 0 ? "+" : ""}${val}%`}</span><span class="h">${i === 0 ? t("nowLab") : hrS(x)}</span></div>`;
  }).join("");
  // 조건 고르기 단계(ready=false)에선 코스를 아직 고르지 않음(지도에 번호 없음), 「추천 받기」 뒤에 보임
  const cs = S.ready ? course() : [];
  // 시안 A(12/14): 제목 둘째 줄 「골목 가게 N곳에 빈자리 S석」, 오는 손님으로 찬 자리는 빼고 빈자리 있는 가게만 셈(시연 관리자 화면 장면 1과 같은 셈)
  const free = d.shops.filter((s) => s.status !== "만석" && !closedNow(d, s)).map((s) => freeSeats(d, s)).filter((f) => f > 0), seatSum = free.reduce((a, f) => a + f, 0);
  // 말로 찾기 칸은 코스 제목 옆 「말로 찾기」를 눌러야 펼침(첫 화면에서 코스 카드가 먼저 보이게), 묻는 중·물은 뒤에는 펼친 채
  const askShow = S.askOpen || !!S.asking;
  const askBox = `<form class="ask" data-form="ask" role="search">
    <input name="q" type="search" maxlength="200" value="${esc(S.q)}" placeholder="${esc(t("askPh"))}" aria-label="${esc(t("askAria"))}" enterkeyhint="search" autocomplete="off" ${S.asking ? "disabled" : ""}>
    <button type="submit" aria-label="${esc(t("askGo"))}" ${S.asking ? "disabled" : ""}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></form>
    ${S.steps && S.asking && !S.askErr ? stepsHtml() : S.asking ? `<p class="askst" role="status"><i class="spin" aria-hidden="true"></i>${t(S.asking === 1 ? "asking1" : "asking2")}</p>` : ""}
    ${S.askErr ? `<p class="askst bad" role="alert">${esc(S.askErr)}</p>` : ""}
    ${S.heard && !S.asking && !S.askErr ? `<p class="askst heard${S.heard.length ? "" : " none"}${S.steps?.done ? " sdone" : ""}" role="status"><span>${S.heard.length ? `${S.heardAI ? `<span class="aim" title="${esc(t("aiHeard"))}">AI</span> ` : ""}${esc(t("heard", heardText(S.heard)))}` : esc(t("heardNone"))}</span></p>${S.steps?.done ? stepsHtml(true) : ""}${(S.askNote || []).map((k) => `<p class="askst note" role="status">${esc(t(k))}</p>`).join("")}` : ""}`;
  // 조건 고르기(12/18): 들어오자마자 코스를 들이밀지 않고 인원 · 코스(1차만/2차까지)를 먼저, 음식 종류·가격대·그 밖은 한 줄 필터
  //   고르기 단추를 모두 펼치지 않고 예약 앱 필터(캐치테이블: 인원·가격대·음식 종류)처럼 한 줄로 둠
  //   「음식 종류 ▾」「가격대 ▾」는 누르면 아래 판, 「안 붐비는 곳」「국물」「안 매운」은 눌러서 켜고 끔, 고른 칩은 채워진 색
  const dd = `<span class="dd" aria-hidden="true">▾</span>`;
  const fchip = (k) => `<button class="chip" data-act="flag" data-k="${k}" aria-pressed="${!!S[k]}">${t(FLAGS[k])}</button>`;
  const conds = `<div class="conds qform" role="group" aria-label="${esc(t("condAria"))}">
    <div class="qrow"><span class="ql">${t("lPpl")}</span><span class="step"><button data-act="ppl" data-d="-1" aria-label="${esc(t("minus"))}" ${S.people <= 1 ? "disabled" : ""}>−</button><span>${t("ppl", S.people)}</span><button data-act="ppl" data-d="1" aria-label="${esc(t("plus"))}" ${S.people >= 10 ? "disabled" : ""}>+</button></span></div>
    <div class="qrow"><span class="ql">${t("lStops")}</span><span class="seg">${[1, 2, 3].map((n) => `<button class="chip" data-act="stops" data-n="${n}" aria-pressed="${S.n === n}">${t("s" + n)}</button>`).join("")}</span></div>
    <div class="fbar" role="group" aria-label="${esc(t("filterAria"))}">
      ${[S.menu, S.menu2, S.menu3].slice(0, S.n).map((m, i) => {
        // AI 추천인 차: 추천을 받은 뒤에는 AI가 고른 종류에 AI 표, 받기 전에는 「AI 추천」, 손님이 고른 차는 채운 칩
        const am = isAI(m) && S.ready ? [cond().menu, cond().menu2, cond().menu3][i] : "";
        const lab = !isAI(m) ? esc(v(m)) : am ? `${esc(v(am))} <span class="aim">AI</span>` : `<span class="aim">AI</span> ${t("aiPick")}`;
        return `<button class="chip${isAI(m) ? " aic" : ""}" data-act="menus" data-slot="${i + 1}" data-m="${esc(m)}" aria-haspopup="dialog" aria-pressed="${!isAI(m)}">${S.n > 1 ? `<span class="slt">${t("mSlot", i + 1)}</span> ` : ""}${lab}${dd}</button>`;
      }).join("")}
      ${[S.menu, S.menu2, S.menu3].slice(0, S.n).some((m) => !isAI(m)) ? `<button class="chip aic" data-act="allai">${t("allAI")}</button>` : ""}
      <button class="chip" data-act="buds" data-b="${S.budget}" aria-haspopup="dialog" aria-pressed="${!!S.budget}">${S.budget ? budTxt(S.budget) : t("budDd")}${dd}</button>
      ${Object.keys(FLAGS).map(fchip).join("")}
    </div>
  </div>`;
  const stop = (s, i) => {
    const ord = `<span class="ord">${i ? t("mSlot", i + 1) : t("ord", i + 1, s.walk)}</span>`;
    // #70: 사진이 있는 가게는 맨 위 음식 사진(순서는 사진 위 띠) → 이름 → 사장님 한마디 → 장점 표 → 메뉴·값·자리 → 할인
    const pic = photo(s.id, "cph", v(s.sig || s.menu));
    return `<li><button class="stop${pic ? " pc" : ""}" data-act="shop" data-id="${s.id}" data-slot="${i}">
      ${pic ? `<span class="cpw">${pic}${ord}</span>` : foodPic(s.menu)}
      <span class="b">${pic ? "" : ord}${shopNm(s.name)}${oneLine(s.id)}${tagRow(s.id)}
      <span class="meta"><span>${t("menuPrice", esc(v(s.sig || s.menu)), won(s.price))}</span>${statusTag(s)}</span>${dealTag(s)}</span></button>
      <span class="minis cmin">${askBtn(s.id)}<button class="mini" data-act="near" data-id="${esc(s.id)}">${I.pin}${t("nearBtn")}</button></span></li>`;
  };
  const why = aiWhy(cs), hint = cs.length ? null : budgetHint(d, cond());
  // 역 앞 큰길 가게: 같은 메뉴·예산에 맞는 곳 수와 다음 시각 동네 예보 단계(지어낸 대기 분 없음)
  const c0 = cond(); const mains = (d.main || []).filter((s) => menuOk(s, c0.menu) && budUp(s, S.budget) && budMin(s, S.budget) && !S.soup);
  // 끝의 「· 23시 붐빔 예상」은 한 덩어리로 묶어 좁은 폰에서 「예상」 한 낱말만 떨어지지 않게(#36, 한국어 360폭)
  const mtx = mains.length ? t("mainOut", mains.length, t("heroHr", nx), v(lvl.name), c0.menu ? v(c0.menu) : "") : t("mapMain", t("heroHr", nx), v(lvl.name)), mk = mtx.lastIndexOf(" · ");
  const head = mk < 0 ? esc(mtx) : `${esc(mtx.slice(0, mk))} · <span class="nw">${esc(mtx.slice(mk + 3))}</span>`;
  // 골목 지도(기획자 12/10 지시): 시안 A(12/14)로 맨 위 제목 바로 아래(큰길 붐빔과 골목 빈자리를 한 번에), 지도 머리줄(큰길 가게를 뺀 까닭)은 코스 아래 한 줄로
  const map = alleyMap({ shops: d.shops, course: cs, mains, lv: lvl.lv, head, mainCls: mains.length ? "mainout" : "", isFull: (s) => fullBy(d, s), waits: d.wait || {}, pick: true });
  // 오는 손님(티켓을 받고 오는 중인 인원)으로 자리가 찬 골목 가게: 이름을 밝혀 「자리만큼 나눠 보냄」이 보이게
  const full = S.pick ? [] : filledBy(d, cond());
  const fullLine = full.length ? `<p class="mainout full">${esc(t("fullOut", "\u0000")).replace("\u0000", full.map((s) => `<b>${esc(v(s.name))}</b>`).join(" · "))}</p>` : "";
  // AI가 쓴 까닭은 코스 위(AI가 한 일이 먼저 보이게), 정해진 규칙 문장은 카드 아래
  const list = cs.length
    ? `${fullLine}${why ? `<p class="why"><b>${t("whyH")}</b> <span class="aim" title="${esc(t("aiWrote"))}">AI</span> ${esc(why)}</p>` : ""}
       ${[S.menu, S.menu2, S.menu3].slice(0, S.n).some(isAI) && !S.pick ? `<p class="aib"><span class="aim">AI</span> ${esc(t("aiBasis", [c0.menu, c0.menu2, c0.menu3].slice(0, cs.length).map((m) => v(m)).join(" → ")))}</p>` : ""}
       <ol class="course">${cs.map((s, i) => (i ? `<li class="gap"><span class="wk">${t("walkGap", walkFrom(cs, i) ?? s.walk)}</span></li>` : "") + stop(s, i)).join("")}</ol>
       ${cs.length < S.n && !S.pick ? `<p class="note short" role="status">${esc(t("shortC", cs.length + 1, [c0.menu, c0.menu2, c0.menu3][cs.length] ? v([c0.menu, c0.menu2, c0.menu3][cs.length]) : ""))}</p>` : ""}
       <details class="whyd"><summary>${t("whySum")}</summary><p>${String(t("why")).replace(/^<b>[^<]*<\/b>\s*/, "")}</p></details><p class="note">${head}</p>`
    : `${fullLine}<div class="empty"><p>${hint ? t("hintB", won(hint.budget), hint.n) : S.quiet || S.soup || S.mild ? t("emptyC") : S.budget ? t("emptyB") : t("empty", S.people)}</p>${hint ? `<button class="chip" data-act="braise" data-b="${hint.budget}">${t("hintGo", won(hint.budget))}</button>` : ""}</div>`;
  const askPill = `<button class="pill askpill" data-act="askopen" aria-expanded="${askShow}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>${t("askPill")}${S.aiOn ? ` <span class="aim">AI</span>` : ""}</button>`;
  const allBtn = `<button class="ghost wide allb" data-act="list">${I.list}${t("allBtn")}</button>`;
  const demo = `<p class="note">${t("demoShops")}</p>${foreign() ? `<p class="note ai">${t("aiNote")}</p>` : ""}`;
  // ① 조건 고르기 칸: 제목 + 말로 찾기(한 문장으로 조건을 한 번에), 질문 칸, 전체 가게 현황(직접 고르기)
  const askSect = `<section class="sect qsect" id="qcard">
    <div class="secth"><b>${t("qH")}</b>${askPill}</div>
    ${askShow ? askBox : ""}${conds}
    ${allBtn}${demo}
  </section>`;
  // ② 추천 칸: 제목(추천 가게·추천 코스·내가 고른 코스) + 고른 조건 한 줄(누르면 ①로) → 카드 → 다른 코스 추천 · 전체 가게 현황
  const os = S.pick ? null : options(), total = os ? os.length : 0;
  const recTitle = S.pick ? t("myH") : t(S.n > 1 ? "recH2" : "recH1");
  const altBtn = cs.length ? `<button class="ghost wide altb" data-act="alt" ${!S.pick && total < 2 ? "disabled" : ""}>${I.re}${!S.pick && total < 2 ? t("altNone") : t(S.n > 1 ? "alt2" : "alt1")}${!S.pick && total > 1 ? `<span class="altn">${(S.alt % total) + 1}/${total}</span>` : ""}</button>` : "";
  const recSect = `<section class="sect rsect" id="rec">
    <div class="secth"><b>${recTitle}</b>${askPill}</div>
    <div class="csum" data-ppl="${S.people}" data-n="${S.n}" data-m="${esc(S.menu)}" data-b="${S.budget}"><span class="cs">${condSum().map((x) => `<span class="nw">${esc(x)}</span>`).join(" · ")}</span><button class="lk" data-act="redo">${t("redo")}</button></div>
    ${askShow ? askBox : ""}
    ${cs.length ? `<p class="split">${t("splitLine", S.people)}</p>` : ""}
    ${list}
    ${altBtn}${allBtn}${demo}
  </section>`;
  const stations = trains().map((x) => `${esc(v(x.st))} ${x.t}`).join(", ");
  const urgent = rideUrgent(), band = rideBand();
  const nCp = cs.filter((s) => couponNow(s)).length;
  // 예보 설명 속 성적: verify.json 「한눈」 1시간 전 AI 경보 정확도 88.8%를 첫 화면 큰 숫자(score.js top)처럼 반올림한 89%
  return top(esc(v(AREA)), `${linkPill()}${hasCp() ? `<button class="pill" data-act="ticket">${t("myTicket")}</button>` : ""}`, backSeoul()) + `
  ${S.note ? `<div class="alert" role="alert"><b>${t(S.note + "H")}</b><p>${t(S.note)}</p></div>` : ""}
  ${waitCard()}
  <section class="hero">
    <p class="eyebrow">${t(fc.src !== "rt" ? "eyebrow" : fc.mode === "live" ? "eyebrowL" : "eyebrowY", md(mo, da), esc(wd(fc.w)))}${L !== "ko" ? ` · ${t("aiTag")}` : ""}</p>
    <h2>${lvl.lv ? t("heroA", t("heroHr", nx), esc(v(AREA)), esc(v(lvl.name))) : `${t("heroHr", nx)} ${esc(v(AREA))}`}<br>${t("heroSeats", free.length, num(seatSum))}</h2>
    <p class="fcrow"><span>${t("vsUsual", p == null ? "–" : sgn(p))} · ${chg ? t(chg.up ? "fcUpS" : "fcDownS", sgn(chg.n), fc.src !== "rt") : t("fcAhead", t(fc.src === "rt" ? "fcRt" : "fc1h"))}</span></p>
    <button class="certln hc" data-act="cert">${I.ok}<span>${t("certLn")}</span><span class="ar" aria-hidden="true">›</span></button>
    <div class="mtop">${map}</div>
    ${urgent ? band : ""}
  </section>
  ${bookSect()}
  ${S.ready ? recSect : askSect}
  <section class="sect fcinfo">
    <div class="stripw"><p class="sh"><span>${t("stripH")}</span></p><div class="strip" aria-label="${esc(t("stripAria"))}">${strip}</div></div>
    ${urgent ? "" : band || `<p class="note">${t("noteLast", stations)}</p>`}
    <details class="how" ${S.howOpen ? "open" : ""}><summary>${t("howFc")}</summary>${fc.src === "rt" ? `<p class="note">${t("noteRt", fc.days)}</p>` : `<p class="note">${t("noteBase", hr(fc.h[upto]))}</p><p class="note">${t("noteAcc", 48, 89)}</p>`}</details>
    <p class="src">${t(fc.src === "rt" ? "srcRt" : "srcFc")} · <a class="psrc" href="/photos" target="_blank" rel="noopener">${t("photoSrc")}</a></p>
  </section>
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <div class="dock">${!S.ready ? `<button class="cta" data-act="rec">${t("goRec")}</button><p class="fine">${t("fitN", fitCount())}</p>` : cs.length ? `<button class="cta" data-act="take" ${S.busy ? "disabled" : ""}>${S.busy ? t("taking") : hasCp() ? t("takeNew") : t(cs.length > 1 ? "take" : "takeOne")}</button>${hasCp() ? "" : `<p class="fine">${nCp ? t("takeFine", nCp) : t("noSignup")}</p>`}` : ""}</div>`;
}

// ---------- 서울 전체 동네 예보 → 동네 고르기(12/16 22:23 기획자 지시) ----------
//   번화가 10곳(서울시 화면 지도와 같은 발달상권·같은 셈): 시범 동네(종로·을지로)는 코스 화면과 같은 값(fc), 다른 동네는 같은 밤 생활인구 동 합(data.json) 또는 실시간 사람 수(fc.abs)
//   시범 동네를 고르면 지금 코스 화면, 다른 동네는 그 동네 시간대별 예보·가까운 덜 붐비는 동네·시범 동네 안내
let D = null, Dp = null;
const loadD = () => Dp || (Dp = fetch("/data.json").then((r) => r.json()).then((j) => { D = j; if (S.view === "seoul" || S.view === "area") render(); }).catch(() => { Dp = null; }));
if (S.view === "seoul") loadD();
const backSeoul = () => `<button class="pill back" data-act="seoul" aria-label="${esc(t("areaList"))}"><span aria-hidden="true">‹</span><span class="bl"> ${t("seoulBack")}</span></button>`;
function areaPct(a, key, i) {
  const fc = S.snap.fc;
  if (i < 0) return null;
  if (a === AREA) return fc[key]?.[i] ?? null;
  if (fc.src === "rt") { const o = fc.abs?.[a], x = o?.[key]?.[i], b = o?.b?.[i]; return x == null || !b ? null : Math.round((x / b - 1) * 100); }
  const nt = D.night.nights[fc.night];
  if (!nt) return null;
  let x = 0, b = 0;
  for (const c of D.org[a].codes) { const q = nt[c]; if (!q || q[key]?.[i] == null || !q.b?.[i]) return null; x += q[key][i]; b += q.b[i]; }
  return b ? Math.round((x / b - 1) * 100) : null;
}
const areaFc = (a, i) => areaPct(a, "r", i) ?? areaPct(a, "n", i);
const lvOf = (p) => (p == null ? { lv: 0, name: "–" } : level(p));
const W0 = () => Math.min(480, innerWidth) - 32; // 지도가 그려질 폭(앱 폭 - 양옆 16)
const legend = () => `<p class="slg">${[1, 2, 3, 4].map((k) => `<span><i class="lv${k}" aria-hidden="true"></i>${esc(v(level([-20, 0, 20, 40][k - 1]).name))}</span>`).join("")}</p>`;
function areaRows(hi) {
  return Object.keys(D.org).map((a) => { const p = areaFc(a, hi); return { a, p, l: lvOf(p) }; })
    .sort((x, y) => (y.p ?? -999) - (x.p ?? -999) || x.a.localeCompare(y.a));
}
// 시범 서비스 설명(#127): 예보는 10곳 모두 실제 자료로 분석, 가게 정보(빈자리·할인·웨이팅)는 시연 동네 골목 가게만 등록
const pilotBox = () => `<div class="pilot"><p class="ph">${t("pilotH")}</p><dl><div><dt>${t("pilotL1")}</dt><dd>${t("pilotV1")}</dd></div><div><dt>${t("pilotL2")}</dt><dd>${esc(t("pilotV2", v(AREA)))}</dd></div></dl></div>`;
function seoulView() {
  const fc = S.snap.fc, [, mo, da] = fc.night.split("-").map(Number), eb = `<p class="eyebrow">${t(fc.src !== "rt" ? "eyebrow" : fc.mode === "live" ? "eyebrowL" : "eyebrowY", md(mo, da), esc(wd(fc.w)))}</p>`;
  if (!D) { loadD(); return top(t("seoulT"), linkPill()) + `<section class="hero">${eb}</section><div class="gone"><p>${t("loading")}</p></div>`; }
  const { nx, hi } = nextFc(), rows = areaRows(hi), lv = Object.fromEntries(rows.map((r) => [r.a, r.l.lv]));
  const busy = rows.filter((r) => r.l.lv >= 3).length;
  return top(t("seoulT"), linkPill()) + `
  <section class="hero">
    ${eb}
    <h2>${t("seoulH", t("heroHr", nx))}</h2>
    <p class="fcrow"><span>${t("seoulSub", busy)}</span></p>
    <div class="smap">${seoulMap(D, lv, { sel: AREA, W: W0(), name: (a) => v(a), aria: t("seoulAria") })}</div>
    ${legend()}
  </section>
  <section class="sect">
    <div class="secth"><b>${t("areaList")}</b></div>
    ${pilotBox()}
    <ul class="alist">${rows.map((r) => `<li><button class="arow${r.a === AREA ? " pilot" : ""}" data-act="area" data-a="${esc(r.a)}">
      <span class="an"><span class="nm">${esc(v(r.a))}</span>${r.a === AREA ? `<span class="pb">${t("pilotB")}</span>` : ""}</span>
      <span class="ar">${lvTag(r.l.lv, v(r.l.name))}<span class="ap">${r.p == null ? "–" : sgn(r.p)}</span></span><span class="chev" aria-hidden="true">›</span></button></li>`).join("")}</ul>
    <p class="src">${t(fc.src === "rt" ? "srcRt" : "srcFc")} · <a class="psrc" href="/photos" target="_blank" rel="noopener">${t("photoSrc")}</a></p>
  </section>`;
}
function areaView() {
  const a = S.area, fc = S.snap.fc, h = S.snap.clock;
  if (!D) { loadD(); return top(esc(v(a)), linkPill(), backSeoul()) + `<div class="gone"><p>${t("loading")}</p></div>`; }
  const { nx, hi } = nextFc(), p = areaFc(a, hi), l = lvOf(p), [, mo, da] = fc.night.split("-").map(Number);
  const from = fc.h.indexOf(h);
  const strip = fc.h.slice(Math.max(0, from)).map((x, i) => {
    const j = Math.max(0, from) + i, val = (i === 0 ? areaPct(a, "a", j) : null) ?? areaFc(a, j), q = lvOf(val);
    return `<div class="${i === 0 ? "now" : ""}"><span class="col lv${q.lv}"><i style="height:${Math.round(5 + Math.min(17, Math.max(0, val || 0) * 0.9))}px"></i></span><span class="v">${val == null ? "–" : sgn(val)}</span><span class="h">${i === 0 ? t("nowLab") : hrS(x)}</span></div>`;
  }).join("");
  // 가까운 덜 붐비는 동네: 이 동네보다 낮은 단계, 지도 점이 가까운 차례로 셋
  const calm = areaRows(hi).filter((r) => r.a !== a && r.p != null && (p == null || r.l.lv < l.lv || (r.l.lv <= 2 && r.p < p))).sort((x, y) => gap(D, a, x.a) - gap(D, a, y.a)).slice(0, 3);
  return top(esc(v(a)), linkPill(), backSeoul()) + `
  <section class="hero">
    <p class="eyebrow">${t(fc.src !== "rt" ? "eyebrow" : fc.mode === "live" ? "eyebrowL" : "eyebrowY", md(mo, da), esc(wd(fc.w)))}</p>
    <h2>${l.lv ? t("heroA", t("heroHr", nx), esc(v(a)), esc(v(l.name))) : `${t("heroHr", nx)} ${esc(v(a))}`}</h2>
    <p class="fcrow"><span>${t("vsUsual", p == null ? "–" : sgn(p))}</span></p>
    <div class="smap sm2">${seoulMap(D, { [a]: l.lv, ...Object.fromEntries(calm.map((r) => [r.a, r.l.lv])) }, { sel: a, W: W0(), name: (x) => v(x), aria: t("seoulAria") })}</div>
  </section>
  <section class="sect fcinfo">
    <div class="stripw"><p class="sh"><span>${t("stripH")}</span></p><div class="strip" aria-label="${esc(t("stripAria"))}">${strip}</div></div>
  </section>
  ${calm.length ? `<section class="sect">
    <div class="secth"><b>${t("calmH", esc(v(a)))}</b></div>
    <ul class="alist">${calm.map((r) => `<li><button class="arow${r.a === AREA ? " pilot" : ""}" data-act="area" data-a="${esc(r.a)}"><span class="an"><span class="nm">${esc(v(r.a))}</span>${r.a === AREA ? `<span class="pb">${t("pilotB")}</span>` : ""}</span><span class="ar">${lvTag(r.l.lv, v(r.l.name))}<span class="ap">${sgn(r.p)}</span></span><span class="chev" aria-hidden="true">›</span></button></li>`).join("")}</ul>
  </section>` : ""}
  <section class="sect pilotc">
    ${pilotBox()}
    <button class="ghost" data-act="area" data-a="${esc(AREA)}">${esc(t("pilotGo", v(AREA)))}</button>
    <p class="src">${t(fc.src === "rt" ? "srcRt" : "srcFc")} · <a class="psrc" href="/photos" target="_blank" rel="noopener">${t("photoSrc")}</a></p>
  </section>`;
}

// ---------- 오늘 밤 자리 미리 잡기(12/18) ----------
//   서버 snap.book: 가게마다 지금 시각 이후 할인 시각의 자리(cap 평소 그 시간 빈자리, left 남은 자리, teams 미리 잡은 팀)
//   인원(2·4·6명)을 고르면 그 인원이 앉을 자리가 남은 시각만, 이른 시각 → 남은 자리 많은 순, 처음엔 3줄
const BKP = [2, 4, 6];
function bookSlots(p) {
  const d = S.snap, out = [];
  for (const [id, hs] of Object.entries(d.book || {})) {
    const s = d.shops.find((x) => x.id === id);
    if (!s || closedNow(d, s)) continue;
    for (const x of hs) if (x.left >= p) out.push({ s, ...x });
  }
  const hi = (h) => (h < 6 ? h + 24 : h);
  return out.sort((a, b) => hi(a.h) - hi(b.h) || b.left - a.left || a.s.walk - b.s.walk);
}
function bookSect() {
  if (!S.snap.book || !Object.keys(S.snap.book).length) return "";
  const p = S.bkP || (BKP.includes(S.people) ? S.people : 2), all = bookSlots(p), rows = S.bkAll ? all : all.slice(0, 3);
  const row = (x) => `<li><button class="bkr" data-act="bk" data-id="${esc(x.s.id)}" data-h="${x.h}">
    <span class="bkt">${hrS(x.h)}</span>
    <span class="b">${shopNm(x.s.name)}<span class="meta"><span>${t("menuPrice", esc(v(x.s.sig || x.s.menu)), won(x.s.price))}</span></span>
      <span class="bkl">${t("bkRow", p, x.left)}</span><span class="deal">${t("deal", rateOf(x.s))}</span>${x.teams ? `<span class="bkn">${t("bkTeams", x.teams)}</span>` : ""}</span>
    <span class="bkgo">${t("bkGo")}</span></button></li>`;
  return `<section class="sect bksect" id="book">
    <div class="secth"><b>${t("bkH")}</b></div>
    <p class="bksub">${t("bkSub")}</p>
    <div class="qrow"><span class="ql">${t("lPpl")}</span><span class="seg">${BKP.map((n) => `<button class="chip" data-act="bkp" data-n="${n}" aria-pressed="${p === n}">${t("ppl", n)}</button>`).join("")}</span></div>
    ${all.length ? `<ul class="bklist">${rows.map(row).join("")}</ul>` : `<p class="note">${t("bkNone", p)}</p>`}
    ${all.length > 3 ? `<button class="ghost wide" data-act="bkall">${S.bkAll ? t("bkLess") : t("bkMore", all.length - 3)}</button>` : ""}
  </section>`;
}
function bookSheet(id, h) {
  const d = S.snap, s = d.shops.find((x) => x.id === id), x = (d.book?.[id] || []).find((y) => y.h === h);
  if (!s || !x) return;
  if (S.bkShop !== id || S.bkH !== h) S.err = "";
  S.bkShop = id; S.bkH = h;
  const p = Math.min(Math.max(1, S.bkN || S.bkP || 2), Math.max(1, x.left));
  S.bkN = p;
  const body = `<p class="wsum">${nwDots(t("listRow", esc(v(s.sig || s.menu)), won(s.price), s.walk))}</p>
    <p class="wbig bkb">${hrS(h)} · ${t("bkRow", p, x.left)}</p>
    <div class="wppl"><span>${t("lPpl")}</span><span class="step"><button data-act="bkn" data-d="-1" aria-label="${esc(t("minus"))}" ${p <= 1 ? "disabled" : ""}>−</button><span>${t("ppl", p)}</span><button data-act="bkn" data-d="1" aria-label="${esc(t("plus"))}" ${p >= Math.min(10, x.left) ? "disabled" : ""}>+</button></span></div>
    <p class="deal">${t("deal", rateOf(s))}</p><p class="capl">${t("cap", won(s.offer))}</p>
    <p class="note">${t("bkSure")}</p>
    ${hasCp() ? `<p class="note">${t("bkNew")}</p>` : ""}
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
    <button class="cta wgo" data-act="bkgo" ${S.busy ? "disabled" : ""}>${t("bkCta", hrS(h), p)}</button>
    <p class="note">${t("demoShops")}</p>`;
  openSheet(sheetHtml(v(s.name), esc(v(s.name)), body));
}
async function bookGo() {
  if (S.busy || !S.bkShop) return;
  S.busy = true; S.err = ""; bookSheet(S.bkShop, S.bkH);
  const mine = store.get(MK), prev = mine && (!S.tk || S.tk === mine) ? mine : undefined;
  const r = await api("book", { shop: S.bkShop, hour: S.bkH, people: S.bkN, lang: L, prev, rq: reqId(KK, 8) });
  S.busy = false;
  if (!r.ok) { S.err = r.data?.left != null ? t("bkFull", r.data.left) : tErr(r.data?.error) || t("bkFail"); return bookSheet(S.bkShop, S.bkH); }
  closeSheet();
  S.tk = r.data.ticket.id; store.set(TK, S.tk); store.set(MK, S.tk); store.set(KK, null); S.ticket = r.data.ticket; S.pick = null; S.note = ""; S.view = "ticket"; S.tkBack = true;
  render(); conn.refresh(true); scrollTo(0, 0);
}

function ticketView() {
  const tk = S.ticket;
  if (!tk) return homeView();
  const next = tk.stops.find((s) => s.coupon && !s.coupon.used);
  // 티켓을 받을 때 찍어 둔 자리 상태(여유 등)는 지난 값이라 보이지 않음(#43), 지금 갈 가게는 「가게에 N명이 간다고 알렸어요」(예약이 아님도 함께, #63 3)
  // 사장님이 계산을 취소한 가게(voided)는 이미 그 팀이 계산대에 있어 서버도 「오는 중」으로 안 셈, 「간다고 알렸어요」도 안 보임(#64)
  const counted = next && tk.ms && S.snap.now - tk.ms < 2 * 3600e3;
  const urgent = rideUrgent();
  const row = (s, i) => {
    const c = s.coupon, used = c && c.used, now = next && next.id === s.id, w2 = walkFrom(tk.stops, i);
    // 사장님이 「금액이 달라요」로 계산을 취소함(#63 사장님 5): 쿠폰은 안 쓴 것으로 돌아와 QR을 다시 찍어 맞는 금액을 넣음
    const bk = tk.book && tk.book.shop === s.id ? `<p class="s on bkd">${t("bkDone", hrS(tk.book.hour), tk.book.people)}</p>` : "";
    const line = bk + (!c ? `<p class="s">${t("noCoupon")}</p>`
      : used ? `<p class="s on">${t("gotOff", won(c.off), won(c.amount - c.off))}</p>`
      : `${c.voided ? `<p class="s vd" role="status">${t("voided", won(c.voided.amount))}</p>` : ""}<p class="s on">${t("deal", c.rate)}</p><p class="s capl">${t("cap", won(c.per))} · ${t("teamMax", tk.people, won(tk.people * c.per))}</p>`);
    // 가게 이름을 누르면 가게 판, 지금 갈 가게에는 「길 보기」(#63 2)
    return `<div class="st ${used ? "used" : ""} ${now ? "now" : ""}"><span class="k">${t("stopK", i + 1)}</span><div class="b">
      <button class="n tsn" data-act="tshop" data-id="${esc(s.id)}">${shopNm(s.name, "nn")}</button><p class="s"><span>${w2 ? t("walkSt2", esc(v(s.menu)), w2, i + 1) : t("walkSt", esc(v(s.menu)), s.walk)}</span>${now && counted && !c?.voided && !dmHeld(s.id) && bk === "" ? `<span class="mine">${t("seatMe", tk.people)}</span>` : ""}</p>${line}
      ${dmHoldPill(s.id)}<span class="minis">${now ? `<button class="mini" data-act="route" data-id="${esc(s.id)}">${I.pin}${t("route")}</button>` : ""}${askBtn(s.id)}${now && foreign() ? `<button class="mini" data-act="staff">${t("staffBtn")}</button>` : ""}</span></div>
      ${used ? `<span class="stamp" aria-label="${esc(t("usedAt", c.used))}"><b>${t("stamp")}</b><em>${c.used}</em></span>` : ""}</div>`;
  };
  return top(t("tkTitle"), `<button class="pill" data-act="home">${t("newCourse")}</button>`) + `
  ${waitCard()}
  ${urgent ? `<div class="urg">${rideBand()}</div>` : ""}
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

// ⑥ 집에 가는 길: 방향(맨 앞 「숙소·다른 동네」) → 세 가지 값 비교(한 숫자씩) → 출발편·본인 인증 → 잡기
function rideView() {
  if (S.ride) return myRideView();
  const d = S.snap, other = S.rideDir === "@other", dir = other ? null : curDir(), u = untilLast(), tr = trains(), open = openSlots();
  const slot = open.includes(S.rideSlot) ? S.rideSlot : open[Math.min(1, open.length - 1)];
  const close = top(t("rideTitle"), `<button class="pill" data-act="back">${t("close")}</button>`);
  if (!slot && !other) return close + `<section class="pane"><h2>${t("rideOver")}</h2><p class="sub">${t("lastSlot", esc(d.slots[d.slots.length - 1]))}</p></section>`;
  const due = tr[0].m - 15 - nowMin() > 0 ? minText(tr[0].m - 15) : "";
  const gen = t("genChip");
  const chips = (act, list, cur, label = (x) => x) => `<div class="opts">${list.map((x) => `<button class="chip" data-act="${act}" data-v="${esc(x)}" aria-pressed="${x === cur}">${esc(label(x))}</button>`).join("")}</div>`;
  // 지하철 줄: 방향마다 노선 자료가 없어 가장 이른 막차(작은 글로 밝힘, #63 23)
  const subway = `<div><span class="k">${t("subway")}</span><span class="v">${u > 0 ? t("subwayV", tr[0].t, won(1550)) : t("cut")}<small>${t("lastEarly")}</small></span></div>`;
  const nb = NBUS[NEAR_STN];
  // 「숙소·다른 동네」: 외국 손님은 숙소 가는 길이 먼저라 맨 앞, 한국어는 집 방향 넷 다음 맨 끝(「그 밖」은 끝이 익숙함)
  const otherChip = `<button class="chip dirc" data-act="rdir" data-v="@other" aria-pressed="${other}">${t("otherDir")}</button>`;
  const dirs = `<p class="lab">${t("homeDir")}</p><div class="opts">${foreign() ? otherChip : ""}${d.dirs.map((x) => `<button class="chip dirc" data-act="rdir" data-v="${esc(x.gu)}" aria-pressed="${x.gu === dir?.gu}">${esc(v(x.gu))}<small>${t("fromEach", won(x.three))}</small></button>`).join("")}${foreign() ? "" : otherChip}</div>`;
  const head = `<h2>${lastHead(u, tr[0])}</h2><p class="sub">${tr.map((x) => `${esc(v(x.st))} ${x.t}`).join(" · ")}${u > 0 ? "" : t("passed")}</p>`;
  // 숙소·다른 동네: 택시 합승 방향이 아니라 지하철 막차 · 실제 심야버스 노선 · 혼자 택시만(#63 5)
  if (other) return close + `
  <section class="pane">${head}${dirs}
    <div class="rows cmp">${subway}
      <div class="hi"><span class="k">${t("nightBus")}</span><span class="v">${t("nightBusV", nb[0], nb[1], esc(v(NEAR_STN)))}</span></div>
      <div><span class="k">${t("alone")}</span><span class="v">${t("taxiApp")}</span></div>
    </div>
    <p class="note">${t("otherRideNote")}</p>
    <p class="src">${t("srcRide")}</p>
  </section>
  <div class="dock"><button class="ghost" data-act="back">${t("close")}</button></div>`;
  // 시각·본인 인증은 방향 바로 아래(12/11 최종 검토: 방향을 고르면 요금 표가 사이에 끼어 성별 칸이 화면 밖으로 밀림), 요금 표는 그 아래
  //   성별은 고르지 않음: 인증하면 서버가 준 성별을 「본인 인증 완료 · 여성」으로 보여 줌(시연판은 시연 계정 여성)
  const idRow = S.vid ? `<p class="idok">${I.check}<b>${t("idDone", gen[S.vg] || "")}</b></p>`
    : `<button class="chip idbtn" data-act="rverify" ${S.busy ? "disabled" : ""}>${I.phone}${S.busy ? t("idBusy") : t("idBtn")}</button>`;
  return close + `
  <section class="pane">${head}${dirs}
    <p class="lab">${t("slotLab")}</p>${chips("rslot", open, slot)}
    <p class="lab">${t("idLab")}</p><div class="idrow">${idRow}</div>
    <p class="note">${t("idNote")}<br>${t("idDemo")}</p>
    <p class="note">${due ? t("groupNote", due) : t("groupNote2")}</p>
    ${dir ? `<div class="rows cmp">${subway}
      <div class="hi"><span class="k">${t("sharedSlot", esc(slot))}</span><span class="v">${t("fare3", won(dir.three))}<small>${t("fare2", won(dir.two))}</small></span></div>
      <div><span class="k">${t("alone")}</span><span class="v">${won(dir.alone)}</span></div>
    </div>
    <p class="note">${t("fareNote", dir.km, won(3000))}</p>
    ${dir.fc ? `<p class="note">${t("odNote", esc(v(d.area)), esc(v(dir.gu)), num(dir.fc))}</p><p class="note">${t("odBasis").split("<br>")[0]}</p><details class="how"><summary>${t("basisH")}</summary><p class="note">${t("odBasis").split("<br>").slice(1).join("<br>")}</p></details>` : ""}` : ""}
    <p class="src">${t("srcRide")}</p>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  </section>
  <div class="dock"><button class="cta" data-act="rgo" data-slot="${esc(slot)}" ${dir && !S.busy ? "" : "disabled"}>${S.busy ? (S.vid ? t("grabbing") : t("idBusy")) : !dir ? t("pickDir") : S.vid ? t("grab", esc(slot)) : t("idBtn")}</button>
    <p class="fine">${t("privacy")}</p></div>`;
}

// ⑦ 합승 매칭 완료 / 같은 방향 찾는 중
function myRideView() {
  const r = S.ride, dir = dirOf(r.dir) || S.snap.dirs[0], tr = trains();
  const due = tr[0].m - 15 - nowMin() > 0 ? minText(tr[0].m - 15) : "";
  const close = top(t("shared"), `<button class="pill" data-act="back">${t("close")}</button>`);
  const err = S.err ? `<p class="err">${esc(S.err)}</p>` : "";
  const sub = `<p class="sub">${t("rideSub", esc(r.slot), esc(v(r.dir)), t("genWho")[r.gender] || "")}</p>`;
  // 위급하면 112: 차 번호 바로 아래(맨 끝에 두면 아래 고정 단추에 반쯤 가려짐, #64 처음 보는 사람 시험)
  const sos = `<a class="sos" href="tel:112">${t("sos")}</a>`;
  if (r.n >= 2) {
    // #69 기획자 고름 나: 맨 위 매칭 한 줄 → 차 번호(안전 먼저) → 돈 한 줄 크게 → 아이콘 줄 셋, 아래 112 단추를 늘 보이게
    const left = nightMin(r.slot) - nowMin(), g = t("genWho")[r.gender] || "";
    const irow = (ic, b, sp) => `<div class="ir"><span class="ic">${ic}</span><span class="tx"><b>${b}</b>${sp ? `<span>${sp}</span>` : ""}</span></div>`;
    return close + `
  <section class="pane ride2">
    <p class="mh">${I.check}${t("matchedG", r.n, g)}</p>
    <div class="plate" aria-label="${esc(t("plate"))} ${esc(r.car)}"><small>${t("plate")}</small><b lang="ko">${esc(r.car)}</b></div>
    <p class="pnote"><b>${t("checkB")}</b><br>${t("demoCar")}</p>
    <h2 class="save">${t("bigSave", won(r.each), won(r.alone - r.each))}</h2>
    <div class="irs">
      ${irow(I.clock, t("leaveAt", esc(r.slot)), left > 0 ? t("minLeft", left) : "")}
      ${irow(I.pin, t("pickupV"), t("dirK", esc(v(r.dir))))}
      ${irow(I.ticket, t("fareSplit", won(r.alone), dir.km, r.n), t("feeAdd", won(3000)))}
    </div>
    ${r.full ? "" : `<p class="note">${t("oneMore", won(dir.three))}</p>`}
    ${err}
  </section>
  <div class="dock"><div class="dock2"><a class="sos2" href="tel:112" aria-label="${esc(t("sos"))}">${t("sosBtn")}</a><button class="cta" data-act="rshare">${t("sendFamily")}</button></div><button class="ghost" data-act="rcancel" ${S.busy ? "disabled" : ""}>${t("dropped")}</button></div>`;
  }
  const wait = due ? tr[0].m - 15 - nowMin() : 0;
  return close + `
  <section class="pane">
    <h2>${t("seekingH")}</h2>${sub}${due ? `<p class="sub em">${t("waitLeft", due, wait)}</p>` : ""}
    <div class="rows cmp">
      <div><span class="k">${t("if2")}</span><span class="v">${t("each1", won(dir.two))}</span></div>
      <div class="hi"><span class="k">${t("if3")}</span><span class="v">${t("each1", won(dir.three))}</span></div>
      <div><span class="k">${t("alone")}</span><span class="v">${won(dir.alone)}</span></div>
    </div>
    <p class="note">${due ? t("waitNote", due) : t("waitNote2")}</p>
    <p class="note">${t("stayNote")}</p>
    ${ROOM ? `<button class="ghost demo" data-act="rfake" ${S.busy ? "disabled" : ""}><span class="dtag">${t("demoTag")}</span>${t("fakeOne")}</button>` : ""}${err}
  </section>
  <div class="dock"><button class="ghost" data-act="rcancel" ${S.busy ? "disabled" : ""}>${t("cancelReq")}</button></div>`;
}

// 찍을 가게: 티켓에서 아직 안 쓴 첫 쿠폰 가게
const scanShop = (cls = "") => { const n = S.ticket?.stops.find((s) => s.coupon && !s.coupon.used); return n ? `<p class="scanshop ${cls}">${shopNm(n.name)}</p>` : ""; };
function scanView() {
  return top(t("scanTitle"), `<button class="pill" data-act="back">${t("close")}</button>`) + `
  <section class="pane">
    ${S.camOn
      ? `<div class="cam"><video id="v" playsinline muted></video></div><p class="sub" style="text-align:center">${t("aim")}</p>`
      : `<div class="camicon">${I.cam}</div>${scanShop()}<h2>${t("scanH")}</h2><p class="sub">${t("camWhy")}</p>`}
    <p class="err" id="err" ${S.err ? "" : "hidden"} style="margin:14px 0 0">${esc(S.err)}</p>
    ${S.camOn ? "" : skipBtn()}
  </section>
  <div class="dock">${S.camOn ? "" : `<button class="cta" data-act="cam">${t("camOn")}</button>`}<button class="ghost" data-act="code">${t("byCode")}</button></div>`;
}

// 시연: 계산대(사장님 폰) 없이 혼자 둘러보는 사람도 금액 넣기로 넘어가게, 서버가 이 쿠폰 가게의 지금 번호로 확인
const skipBtn = () => `<button class="ghost allb" data-act="skipc" style="width:100%;margin-top:18px">${t("skipCode")}</button>`;
const PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "del"];
const pad = (act, no00) => `<div class="pad">${PAD.map((k) => k === "del"
  ? `<button class="fn" data-act="${act}" data-k="del" aria-label="${esc(t("del"))}">${t("del")}</button>`
  : k === "00" && no00 ? `<span></span>` : `<button data-act="${act}" data-k="${k}">${k}</button>`).join("")}</div>`;

function codeView() {
  const ds = S.digits.padEnd(6, " ").split("");
  return top(t("codeTitle"), `<button class="pill" data-act="scan">${t("scanShort")}</button>`) + `
  <section class="pane">${scanShop("l")}<h2>${t("codeH")}</h2><p class="sub">${t("codeSub")}</p>
    <div class="six" aria-label="${esc(t("codeAria", S.digits))}">${ds.map((c, i) => `<i class="${i === S.digits.length ? "on" : ""}">${c.trim()}</i>`).join("")}</div>
    <p class="err" ${S.err ? "" : "hidden"} style="margin:14px 0 0">${esc(S.err)}</p></section>
  ${pad("dig", true)}<div style="padding:14px 20px 24px">${skipBtn()}</div>`;
}

function amountView() {
  const h = S.hold, a = +S.amount || 0, off = a >= 1000 ? discount(h.people, h.per, a, h.rate) : 0;
  const how = off && off === h.people * h.per ? t("how1", h.people, won(h.per)) : t("capHow", h.rate);
  return top(esc(v(h.shop.name)), `<button class="pill" data-act="back">${t("cancel")}</button>`) + `
  <section class="pane"><p class="sub" style="margin:0">${t("amtAsk")}</p>
    <p class="amt ${a ? "" : "zero"}" id="amt">${won(a)}</p>
    <p class="prev" id="prev">${off ? t("prevOff", won(off), how, won(a - off)) : a && a < 1000 ? t("amtMin", won(1000)) : `${t("deal", h.rate)} · ${t("cap", won(h.per))}`}</p>
    <p class="timer" id="timer"></p>
    <p class="err" ${S.err ? "" : "hidden"} style="margin:10px 0 0">${esc(S.err)}</p></section>
  ${pad("amt")}
  <div class="dock"><button class="cta" data-act="pay" ${a >= 1000 && !S.busy ? "" : "disabled"}>${S.busy ? t("checking") : off ? t("getOff", won(off)) : t("getOff0")}</button></div>`;
}

// 할인 확인 뒤 다음 할 일(#63 10, #69 A 영수증형): 다음 가게가 있으면 다음 가게 한 줄 + 큰 단추 「2차 길 보기」 + 글 단추 「티켓 보기」, 없고 귀가 출발편이 남았으면 「집에 가는 길 보기」
function nextBtns(paidName) {
  const st = S.ticket?.stops || [], nx = st.find((s) => s.coupon && !s.coupon.used), paid = st.find((s) => s.name === paidName);
  if (nx) {
    const w = (paid && walkMin(paid.id, nx.id)) || nx.walk, i = st.indexOf(nx) + 1;
    return `<div class="resnx"><button class="nxrow" data-act="done" data-to="next"><span class="ic">${I.walk}</span><span class="tx"><b>${t("nextRow", i, esc(v(nx.name)))}</b><span>${t("walkV", w)}</span></span>${I.right}</button></div>
      <button class="resbtn" data-act="done" data-to="route" data-id="${esc(nx.id)}">${t("routeTo", i)}</button><button class="resbtn2" data-act="done">${t("seeTicket")}</button>`;
  }
  if (S.snap && openSlots().length) return `<button class="resbtn" data-act="done">${t("toTicket")}</button><button class="resbtn2" data-act="done" data-to="ride">${t("homeGo")}</button>`;
  return `<button class="resbtn" data-act="done">${t("toTicket")}</button>`;
}
function resultView() {
  const r = S.result;
  if (r.kind === "ok") {
    // #69 기획자 고름 A 영수증형: 「n원 할인 받았어요」 한 줄 크게, 움직이는 시계 칩(캡처 막기), 영수증 세 줄, 사장님 앱 같은 금액 한 줄
    const how = r.off === r.people * r.per ? t("howR", r.people, won(r.per)) : t("capHow", r.rate);
    return `<div class="res ok rcpt" role="dialog" aria-label="${esc(t("okL"))}"><div class="in">
      <div class="rhd"><b>${t("okHead")}</b><span>${esc(v(r.shop))}</span></div>
      <div class="resbody">
      <span class="mark">${I.ok}</span><p class="resbig">${t("gotOff2", won(r.off))}</p>
      <p class="clock"><i aria-hidden="true"></i>${t("nowK")} <span id="clk">${kstClock(S.snap?.clock)}</span></p><p class="clockl">${t("clockL2")}</p>
      <div class="rcard">
        <p><span>${t("billK")}</span><b>${won(r.amount)}</b></p>
        <p><span>${t("cpOffK")} <small>(${how})</small></span><b class="minus">−${won(r.off)}</b></p>
        <p class="tot"><span>${t("payK")}</span><b>${won(r.amount - r.off)}</b></p>
      </div>
      <p class="resnote">${I.phone}${t("sameAmtOwner")}</p></div>
      ${nextBtns(r.shop)}</div></div>`;
  }
  if (r.kind === "used") {
    return `<div class="res used" role="dialog" aria-label="${esc(t("usedAria"))}"><div class="in"><div class="resbody">
      <span class="mark">${I.no}</span><p class="resl">${esc(v(r.shop || ""))}</p><p class="resbig">${t("usedBig")}</p>
      <p class="clock" id="clk">${kstClock(S.snap?.clock)}</p><p class="clockl">${t("clockL")}</p><p class="resnote">${t("usedNote", esc(r.usedAt))}</p></div>
      <button class="resbtn" data-act="done">${t("toTicket")}</button></div></div>`;
  }
  const mine = (r.mine || [])[0];
  return `<div class="res other" role="dialog" aria-label="${esc(t("otherAria"))}"><div class="in"><div class="resbody">
    <span class="mark">${I.bang}</span><p class="resl">${esc(v(r.shop || ""))}</p><p class="resbig">${t("otherBig")}</p>
    <p class="clock" id="clk">${kstClock(S.snap?.clock)}</p><p class="clockl">${t("clockL")}</p><p class="resnote">${mine ? t("otherNote", esc(v(mine))) : t("otherNone")}</p></div>
    <button class="resbtn" data-act="done">${t("toTicket")}</button></div></div>`;
}

let lastLayer = "";
const setLayer = (h) => { if (h !== lastLayer) { $layer.innerHTML = h; lastLayer = h; } };
function render() {
  if (!S.snap && S.view !== "noroom") { $app.innerHTML = `<div class="gone"><p>${t("loading")}</p></div>`; return; }
  if (S.view === "noroom") { $app.innerHTML = `<div class="gone"><h2>${t("noroomH")}</h2><p>${t("noroomP", esc(ROOM))}</p></div>`; setLayer(""); return; }
  keep();
  // 다른 화면으로 넘어가면 앞 화면 알림(「2차를 바꿨어요」 등)은 지움
  if (S.view !== S.toastView) { document.querySelector(".toast")?.remove(); S.toastView = S.view; }
  if (S.view === "result") { setLayer(resultView()); syncNav(); return; }
  setLayer(S.sheet || "");
  const view = { home: homeView, seoul: seoulView, area: areaView, ticket: ticketView, ride: rideView, scan: scanView, code: codeView, amount: amountView, checking: () => `<div class="gone"><p>${t("checking")}</p></div>` }[S.view] || homeView;
  S.dirty = false;
  $app.innerHTML = view();
  fitTitle();
  nvMount(); // 골목 지도가 있으면 네이버 지도를 끼움(https에서만, 못 뜨면 그림 지도)
  if (S.view === "amount") tickTimer();
  syncNav();
}

// ---------- 폰 「뒤로」(#63 9): 티켓·찍기·번호·금액·귀가 화면과 아래 판을 열 때 기록 하나, 뒤로는 그 화면의 닫기·취소와 같은 일 ----------
const DEEP = ["ride", "scan", "code", "amount", "result", "checking", "area"];
//   #64 처음 보는 사람 시험: 코스(home)에서 티켓을 받거나 열면 기록 하나 더(tkPushed), 티켓에서 뒤로 → 코스(앱 밖 빈 화면으로 나가지 않게)
let navPushed = false, navSkip = 0, tkPushed = false;
function syncNav() {
  const want = DEEP.includes(S.view) || !!S.sheet;
  let pop = 0; // 앱 안 단추로 나왔으면 남긴 기록을 걷어 냄(한 번에 go(-n), 그 뒤로는 조용히 넘김)
  if (!want && navPushed) { navPushed = false; pop++; }
  if (S.view === "home" && tkPushed) { tkPushed = false; pop++; }
  if (pop) { S.tkBack = false; navSkip++; history.go(-pop); return; }
  if (S.tkBack && S.view === "ticket" && !tkPushed) { history.pushState({ bam: 2 }, ""); tkPushed = true; }
  S.tkBack = false;
  if (want && !navPushed) { history.pushState({ bam: 1 }, ""); navPushed = true; }
}
addEventListener("popstate", () => {
  if (navSkip) { navSkip--; return; }
  if (!navPushed) { // 앱이 남긴 기록이 아니면 폰 기본 뒤로, 티켓 기록이면 코스로
    if (tkPushed) { tkPushed = false; if (S.view === "ticket") { S.view = "home"; S.err = ""; render(); scrollTo(0, 0); } }
    return;
  }
  navPushed = false;
  if (S.sheet) { closeSheet(); return; }
  if (S.view === "result") act("done", {});
  else if (S.view === "code") act("scan", {});
  else if (S.view === "checking") syncNav(); // 확인 중에는 그대로(답이 오면 그 화면으로)
  else act("back", {});
});

// ---------- 아래 판: 오른쪽 위 「닫기」, 손잡이를 아래로 끌면 닫힘(#63 8) ----------
const sheetHtml = (label, h3, body) => `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grab" aria-hidden="true"></div>
  <div class="shd"><h3>${h3}</h3><button class="pill" data-act="close">${t("close")}</button></div>${body}</div>`;
function openSheet(html) { S.sheet = html; setLayer(html); syncNav(); }
function closeSheet() { S.sheet = ""; S.dmShop = null; S.dmErr = ""; setLayer(""); syncNav(); nvMount(); } // 칸 안에 있던 네이버 지도를 화면 지도로 되돌림
let drag = null;
document.addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".sheet .grab, .sheet .shd");
  if (!h || e.target.closest("button")) return;
  drag = { y: e.clientY, el: h.closest(".sheet"), dy: 0 };
});
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.dy = Math.max(0, e.clientY - drag.y);
  drag.el.style.transform = `translateY(${drag.dy}px)`;
});
const endDrag = () => {
  if (!drag) return;
  const { el, dy } = drag; drag = null;
  if (dy > 80) closeSheet(); else { el.style.transition = "transform .15s"; el.style.transform = ""; setTimeout(() => { el.style.transition = ""; }, 160); }
};
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);

// 짧은 알림(복사됨·코스 바꿈): 아래 단추 위에 2초(빨간 오류 상자로 보이던 것, #63 17)
let toastT = 0;
function toast(msg) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg;
  S.toastView = S.view;
  // 아래 고정 칸(티켓 안내 글·큰 단추)을 가리지 않게 그 칸 바로 위에 띄움
  const dock = document.querySelector(".dock");
  el.style.bottom = dock && dock.offsetHeight ? `${Math.round(innerHeight - dock.getBoundingClientRect().top + 10)}px` : "";
  clearTimeout(toastT);
  toastT = setTimeout(() => el.remove(), 2200);
}

// ---------- 묻기·방문 예약(A안, 12/15): 티켓에 담은 가게 사장님과 인스타 DM 모양 대화 ----------
// 손님은 정해진 질문(추천 3개)과 「N명 방문 예약 · M분 안에 도착」만 보냄(자유 글 없음), 사장님 답은 서버가 고른 틀 키로 와서 이 폰 언어로 그림
const dmMsgs = (id) => S.ticket?.dm?.[id] || [];
const dmNm = (l, x) => vIn(l, x);
const dmSeenKey = () => "dmseen." + (S.tk || "");
const dmSeen = () => { const o = store.get(dmSeenKey()); return o && typeof o === "object" ? o : {}; };
const dmLastO = (id) => dmMsgs(id).filter((x) => x.who === "o").at(-1);
const dmUnread = (id) => { const o = dmLastO(id); return !!o && (dmSeen()[id] || 0) < o.n && S.dmShop !== id; };
const dmWait = (id) => { const ms = dmMsgs(id); return ms.filter((x) => x.who === "g" && !ms.some((y) => y.re === x.n)); };
// 방문 예약 마지막 답: 티켓 가게 줄에 잡힘(초록)·나중·어려움 한 줄
const dmHeld = (id) => { const ms = dmMsgs(id), h = ms.filter((x) => x.who === "g" && x.k === "hold").at(-1), a = h && ms.find((y) => y.re === h.n); return !!a && HOLD_ANS[a.k] === "ok"; };
function dmHoldPill(id) {
  const ms = dmMsgs(id), h = ms.filter((x) => x.who === "g" && x.k === "hold").at(-1);
  if (!h) return "";
  const a = ms.find((y) => y.re === h.n);
  if (!a) return `<p class="dmhp wait">${ui(L, "waitH")}</p>`;
  const k = HOLD_ANS[a.k];
  return k ? `<p class="dmhp ${k}">${k === "ok" ? ui(L, "held", { m: h.p.m }) : k === "later" ? ui(L, "later", { m: a.p.m }) : ui(L, "no")}</p>` : "";
}
function dmHtml(still) {
  const id = S.dmShop, s = S.snap.shops.find((x) => x.id === id) || S.ticket.stops.find((x) => x.id === id);
  if (!s) return "";
  const nm = esc(v(s.name)), ini = esc(v(s.name)).slice(0, 1), ms = dmMsgs(id), wait = dmWait(id);
  const ava = (cls) => `<span class="dmav ${cls}" aria-hidden="true">${ini}</span>`;
  // 말풍선: 같은 사람이 이어 말하면 묶고 마지막 말풍선 아래에 시각, 사장님 쪽은 묶음 마지막에 얼굴
  const rows = ms.map((x, i) => {
    const me = x.who === "g", last = !ms[i + 1] || ms[i + 1].who !== x.who;
    const txt = esc(dmText(L, x.k, x.p, dmNm));
    const hold = x.k === "hold" || HOLD_ANS[x.k];
    return `<div class="dmr ${me ? "me" : "op"}${last ? " last" : ""}">${me ? "" : last ? ava("sm") : `<span class="dmav sm gap"></span>`}<div class="dmbw"><p class="dmb${hold ? " hold" : ""}${HOLD_ANS[x.k] ? " " + HOLD_ANS[x.k] : ""}">${txt}</p>${last ? `<span class="dmt">${esc(x.at || "")}</span>` : ""}</div></div>`;
  }).join("");
  const typing = wait.length ? `<div class="dmr op last">${ava("sm")}<div class="dmbw"><p class="dmb typing" aria-label="${esc(ui(L, "waitH"))}"><i></i><i></i><i></i></p><span class="dmt">${ui(L, "waitH")}</span></div></div>` : "";
  const head = ms.length ? "" : `<div class="dmempty">${ava("lg")}<b>${nm}</b><span>${ui(L, "owner")}</span><p>${ui(L, "empty")}</p></div>`;
  const asked = ms.filter((x) => x.who === "g").map((x) => x.k);
  const st = S.snap.shops.find((x) => x.id === id);
  const nh = nextHour(S.snap.clock), fcv = (() => { const f = S.snap.fc, i = f.h.indexOf(nh); return f.r?.[i] ?? f.n?.[i]; })();
  const qs = sugQ({ lang: L, free: st ? (st.status === "만석" ? 0 : freeSeats(S.snap, st)) : null, people: S.ticket.people, deal: !!(st && couponNow(st)), busy: fcv != null && fcv >= 10 }, asked);
  const holdWait = wait.some((x) => x.k === "hold");
  const busy = S.dmBusy ? "disabled" : "";
  const chips = `<p class="dmsug"><span class="aim">AI</span>${ui(L, "sugQ")}</p><div class="dmchips">${qs.map((k) => `<button class="dmchip" data-act="dmq" data-q="${k}" ${busy}>${esc(dmText(L, k, { n: S.ticket.people }, dmNm))}</button>`).join("")}</div>`;
  const hold = `<div class="dmhold"><b>${I.ticket}${ui(L, "hold", { n: S.ticket.people })}</b><span>${HOLD_MIN.map((m) => `<button class="dmhb" data-act="dmh" data-m="${m}" ${holdWait || S.dmBusy ? "disabled" : ""}>${ui(L, "holdIn", { m })}</button>`).join("")}</span>${holdWait ? `<small>${ui(L, "holdWait")}</small>` : ""}</div>`;
  const err = S.dmErr ? `<p class="err" role="alert">${esc(S.dmErr)}</p>` : "";
  return `<div class="sheet-bg${still ? " still" : ""}" data-act="close"></div><div class="sheet dm${still ? " still" : ""}" role="dialog" aria-modal="true" aria-label="${esc(ui(L, "ask"))} · ${nm}"><div class="grab" aria-hidden="true"></div>
  <div class="shd dmhd">${ava("md")}<div class="dmwho"><b>${nm}</b><span>${foreign() ? ui(L, "trans") : ui(L, "owner")}</span></div><button class="pill" data-act="close">${t("close")}</button></div>
  <div class="dmth" id="dmth" aria-live="polite">${head}${rows}${typing}${ms.some((x) => x.who === "g") && !ms.some((x) => x.who === "o") ? `<p class="dmsent">${ui(L, "sent")}</p>` : ""}</div>
  ${err}<div class="dmin">${chips}${hold}</div></div>`;
}
function dmPaint(still = true) {
  if (!S.dmShop) return;
  const th0 = document.getElementById("dmth"), atEnd = !th0 || th0.scrollHeight - th0.scrollTop - th0.clientHeight < 40;
  S.sheet = dmHtml(still); setLayer(S.sheet);
  const o = dmLastO(S.dmShop);
  if (o) store.set(dmSeenKey(), { ...dmSeen(), [S.dmShop]: o.n });
  const th = document.getElementById("dmth");
  if (th && atEnd) th.scrollTop = th.scrollHeight;
}
// 문의하기 단추(코스 카드·가게 판·내 코스): 읽지 않은 답이 있으면 점
const askBtn = (id) => `<button class="mini dmb" data-act="dm" data-id="${esc(id)}">${I.chat}${t("askRes")}${dmUnread(id) ? `<i class="dot" aria-label="${esc(ui(L, "newR"))}"></i>` : ""}</button>`;
async function dmOpen(id) {
  if (!S.ticket) {
    // 쿠폰을 받지 않은 손님: 쿠폰 없는 코스(그 가게 하나)를 만들어 문의·방문 예약만(쿠폰이 없어 「오는 중」에도 안 셈), 나중에 쿠폰을 받으면 대화는 새 코스로 옮겨짐
    if (S.busy) return;
    S.busy = true;
    const r = await api("ticket", { people: S.people, stops: [id], lang: L, nocp: true, rq: reqId(KK, 8) });
    S.busy = false;
    if (!r.ok) { toast(tErr(r.data.error) || t("retry")); return; }
    S.tk = r.data.ticket.id; store.set(TK, S.tk); store.set(MK, S.tk); store.set(NK, S.tk); store.set(KK, null); S.ticket = r.data.ticket; conn.refresh(true);
  }
  S.dmShop = id; S.dmErr = ""; S.dmLast = S.dmLast || {};
  dmPaint(false); syncNav();
}
async function dmSend(q, m) {
  if (S.dmBusy || !S.dmShop || !S.tk) return;
  S.dmBusy = true; S.dmErr = ""; dmPaint();
  const r = await api("dm", q === "hold" ? { ticket: S.tk, shop: S.dmShop, q, m } : { ticket: S.tk, shop: S.dmShop, q });
  S.dmBusy = false;
  if (!r.ok) S.dmErr = tErr(r.data.error) || t("retry");
  else if (r.data.ticket) S.ticket = r.data.ticket;
  const th = document.getElementById("dmth"); if (th) th.scrollTop = th.scrollHeight;
  dmPaint();
  const t2 = document.getElementById("dmth"); if (t2) t2.scrollTop = t2.scrollHeight;
}
// 새 자료가 오면: 대화 판이 열려 있으면 다시 그림, 닫혀 있는데 사장님 새 답이 오면 짧은 알림(티켓 가게 줄 「묻기」에 점)
function dmOnSnap() {
  if (!S.ticket) return;
  const seen = S.dmKnown || (S.dmKnown = {});
  let fresh = null;
  for (const st of S.ticket.stops) { const o = dmLastO(st.id); if (o && seen[st.id] !== undefined && o.n > seen[st.id] && S.dmShop !== st.id) fresh = st; if (o) seen[st.id] = o.n; else if (seen[st.id] === undefined) seen[st.id] = 0; }
  if (S.dmShop && S.sheet) dmPaint();
  if (fresh) setTimeout(() => toast(`${ui(L, "newR")} · ${v(fresh.name)}`), 0);
}

// ---------- 가게 판·목록·메뉴·예산·언어·길 보기·직원 카드 ----------
// fromTicket: 티켓에서 연 판은 코스를 바꾸는 단추 대신 「길 보기」만(티켓은 이미 받은 코스)
function shopSheet(id, fromTicket = false) {
  const s = S.snap.shops.find((x) => x.id === id);
  if (!s) return;
  const left = S.snap.cp?.per?.[s.id]?.left ?? 0;
  const cur = course().map((x) => x.id);
  // 3차까지 고른 코스면 단추 셋(짧은 글 「N차로」, 읽는 기계에는 긴 글)
  const nb = Math.max(2, S.n, cur.length), sh = nb > 2;
  const btn = (i) => (cur[i] === s.id ? `<button disabled>${t(sh ? "isStopS" : "isStop", i + 1)}</button>` : `<button ${i ? "" : 'class="pri"'} data-act="pick" data-id="${s.id}" data-slot="${i}"${sh ? ` aria-label="${esc(t("add", i + 1))}"` : ""}>${t(sh ? "addS" : "add", i + 1)}</button>`);
  // #69 기획자 고름 나: 맨 위 자리 상태·남은 쿠폰 한 줄 → 할인 한 줄 크게 → 아이콘 줄(메뉴·걸어서·할인 시각) → 단추
  const irow = (ic, b, sp) => `<div class="ir"><span class="ic">${ic}</span><span class="tx"><b>${b}</b>${sp ? `<span>${sp}</span>` : ""}</span></div>`;
  const deal = !!s.offer && !closedNow(S.snap, s), n = S.ticket?.people || S.people;
  const taste = [s.sig && s.sig !== s.menu ? v(s.menu) : "", s.soup ? t("cSoup") : "", t("sp" + (s.spicy || 0))].filter(Boolean).map(esc).join(", ");
  // #70: 맨 위 큰 음식 사진(출처는 /photos 사진 출처 쪽에 모음) → 사장님 한마디 → 장점 표 → 대표 메뉴(사진·한 줄·값) → 그 아래 자리·할인(카카오맵 장소 상세·캐치테이블처럼)
  const lo = LOOK[s.id], sp = shopPic(s.id);
  const menus = lo?.menus?.length ? `<p class="sgh">${t("sigH")}</p><ul class="mns">${lo.menus.map((m) => `<li${m.d ? "" : ' class="nod"'}>${menuPic(m, s.id) ? `<span class="fp mph" style="background-image:url(/img/${menuPic(m, s.id)}.jpg)" aria-hidden="true"></span>` : foodPic(s.menu)}<b>${esc(lk(m.n))}${foreign() ? `<span class="ko" lang="ko">${esc(m.n[0])}</span>` : ""}</b>${m.d ? `<span class="md">${esc(lk(m.d))}</span>` : ""}<em>${won(m.p)}</em></li>`).join("")}</ul>` : "";
  const look = lo ? `${photo(s.id, "hph", v(s.sig || s.menu))}<p class="sone">${oneLine(s.id)}</p><p class="stags">${tagRow(s.id)}</p>${menus}` : sp ? photo(s.id, "hph", v(s.sig || s.menu)) : "";
  const body = `${foreign() && v(s.name) !== s.name ? `<p class="ko" lang="ko">${esc(s.name)}</p>` : ""}${look}
    ${certBlock(s.id)}
    <div class="sd"><p class="sdtop"><span class="meta">${statusTag(s)}</span>${deal && s.status !== "만석" ? `<span class="cpl">${t("cpLeft", left)}</span>` : ""}</p>
    ${deal ? `<p class="sdbig">${t("teamOff", n, won(n * s.offer))}</p><p class="sdsub">${t("dealSub", rateOf(s), won(s.offer))}</p>${s.pitch?.[L] ? `<p class="sdpl"><span class="aim" title="${esc(t("aiWrote"))}">AI</span><span>${esc(s.pitch[L])}</span></p>` : ""}`
      : `<p class="nodeal">${closedNow(S.snap, s) ? t("closedNow") : s.status === "만석" ? t("fullNow") : t("nodeal")}</p>`}
    <div class="irs">
      ${irow(I.bowl || foodPic(s.menu), t("menuPrice", esc(v(s.sig || s.menu)), won(s.price)), taste)}
      ${irow(I.walk, t("walkV", s.walk), t("fromStn", esc(v(NEAR_STN))))}
      ${deal ? irow(I.clock, t("hoursOff", hoursText(s.hours)), "") : ""}
    </div></div>
    <div class="two sbtn"><button class="ghost" data-act="route" data-id="${s.id}">${I.pin}${t("route")}</button><button class="ghost dmb" data-act="dm" data-id="${s.id}">${I.chat}${t("askRes")}</button></div>
    <p class="note">${t("notResL")}</p>
    ${nearHtml(s, 3)}
    <p class="note">${t("demoShops")}</p>
    ${fromTicket ? "" : s.status === "만석" ? `<p class="nodeal">${t("fullNo")}</p>` : closedNow(S.snap, s) ? `<p class="nodeal">${t("closedNo")}</p>` : `<div class="two stk">${Array.from({ length: nb }, (_, i) => btn(i)).join("")}</div>`}`;
  openSheet(sheetHtml(v(s.name), esc(v(s.name)), body));
}
// ---------- 근처 가게: 고른 가게에서 가까운 다른 골목 가게(실제 위경도, 걷는 분은 골목 길 그물로 잰 값이 있으면 그것) ----------
const distM = (a, b) => { const R = 6371000, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r; return 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2)); };
function nearOf(s, n) {
  if (!Array.isArray(s.ll)) return [];
  return S.snap.shops.filter((x) => x.id !== s.id && Array.isArray(x.ll) && !closedNow(S.snap, x))
    .map((x) => { const m = distM(s.ll, x.ll); return { x, m, w: walkMin(s.id, x.id) ?? Math.max(1, Math.round((m * 1.3) / 67)) }; })
    .sort((a, b) => a.m - b.m).slice(0, n);
}
const nearRow = ({ x, w }) => `<li><button data-act="shop" data-id="${esc(x.id)}">${photo(x.id, "lph", v(x.sig || x.menu)) || foodPic(x.menu)}<span class="b" style="flex:1">${shopNm(x.name)}<span class="meta"><span class="ds">${nwDots(t("nearRow", esc(v(x.sig || x.menu)), won(x.price), w))}</span>${seatTag(x)}${couponNow(x) ? `<span class="lo">${t("deal", rateOf(x))}</span>` : ""}</span></span></button></li>`;
const nearHtml = (s, n) => { const ns = nearOf(s, n); return ns.length ? `<div class="near"><p class="sgh">${t("nearH", esc(v(s.name)))}</p><ul class="list">${ns.map(nearRow).join("")}</ul>${n < 8 ? `<button class="ghost wide" data-act="near" data-id="${esc(s.id)}">${t("nearMore")}</button>` : ""}</div>` : ""; };
function nearSheet(id) {
  const s = S.snap.shops.find((x) => x.id === id);
  if (!s) return;
  const ns = nearOf(s, 8);
  openSheet(sheetHtml(t("nearH", v(s.name)), esc(t("nearH", v(s.name))), ns.length ? `<p class="sub">${t("nearSub")}</p><ul class="list">${ns.map(nearRow).join("")}</ul>` : `<p class="sub">${t("nearNone")}</p>`));
}
// ---------- 원격 줄서기(큰길 참여 가게): 줄서기 판 → 첫 화면·티켓 맨 위 카드(기다림 · 호출 · 착석/노쇼) ----------
function waitSheet(id) {
  const s = (S.snap.main || []).find((x) => x.id === id), wl = S.snap.wait?.[id];
  if (!s || !wl) return;
  if (S.wShop !== id) S.err = "";
  S.wShop = id; S.wPpl = S.wPpl || S.people;
  const body = `<p class="wsum">${nwDots(t("listRow", esc(v(s.menu)), won(s.price), s.walk))}</p>
    <p class="wbig">${wl.n ? t("wLine", wl.n, wl.min) : t("wNone")}</p>
    <div class="wppl"><span>${t("wPpl")}</span><span class="step"><button data-act="wppl" data-d="-1" aria-label="${esc(t("minus"))}" ${S.wPpl <= 1 ? "disabled" : ""}>−</button><span>${t("ppl", S.wPpl)}</span><button data-act="wppl" data-d="1" aria-label="${esc(t("plus"))}" ${S.wPpl >= 10 ? "disabled" : ""}>+</button></span></div>
    <p class="note">${t("wHow", 10)}</p>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
    <button class="cta wgo" data-act="wgo" ${S.busy ? "disabled" : ""}>${t("wGo", S.wPpl)}</button>
    <p class="note">${t("demoShops")}</p>`;
  openSheet(sheetHtml(v(s.name), esc(v(s.name)), body));
}
function waitCard() {
  const w = S.wait;
  if (!w || w.gone || !S.snap) return "";
  const nm = esc(v(w.name)), no = `<b class="wno">${t("wNo", w.no)}</b>`, top = (k) => `<p class="wtop"><span class="wk">${k}</span>${no}</p>`;
  if (w.st === "c") {
    const ago = Math.max(0, Math.floor((S.snap.now - (w.calledMs || S.snap.now)) / 60e3));
    return `<section class="wcard call" role="alert">${top(t("wCallH"))}<p class="wn">${nm}</p><p class="wd">${t("wCallP", w.callMin)} · ${t("wAgo", ago)}</p><div class="wbtn"><button class="mini" data-act="wout">${t("wOut")}</button></div></section>`;
  }
  if (w.st === "s" || w.st === "x") return `<section class="wcard end" role="status"><p class="wtop"><span class="wn">${nm}</span>${no}</p><p class="wd">${t(w.st === "s" ? "wSeat" : "wNoShow")}</p><div class="wbtn"><button class="mini" data-act="wclose">${t("close")}</button></div></section>`;
  return `<section class="wcard">${top(t("wIng"))}<p class="wn">${nm}</p><p class="wd">${w.ahead ? t("wAhead", w.ahead, w.min) : t("wNext")}</p>${w.ahead >= 2 ? `<p class="wm">${t("wMean")}</p>` : ""}
    <div class="wbtn"><button class="mini" data-act="wpush" ${w.push >= w.maxPush || S.busy ? "disabled" : ""}>${t("wPush", w.push, w.maxPush)}</button><button class="mini" data-act="wout">${t("wOut")}</button></div></section>`;
}
function waitOutSheet() {
  if (!S.wait) return;
  openSheet(sheetHtml(t("wOutQ"), t("wOutQ"), `<p class="wsum">${esc(v(S.wait.name))} · ${t("wNo", S.wait.no)}</p><div class="two stk"><button class="ghost" data-act="close">${t("wKeep")}</button><button class="cta" data-act="woutgo">${t("wOut")}</button></div>`));
}
async function waitSend(name, body, after) {
  if (S.busy) return;
  S.busy = true; S.err = "";
  const r = await api(name, body);
  S.busy = false;
  if (!r.ok) { S.err = tErr(r.data.error) || t("retry"); if (name === "wait" && S.sheet) waitSheet(S.wShop); else { toast(S.err); S.err = ""; } }
  else after(r.data);
  render(); conn.refresh(true);
}
const waitGo = () => waitSend("wait", { shop: S.wShop, people: S.wPpl, lang: L, prev: S.waitId || "" }, (d) => {
  S.waitId = d.wait.id; S.wait = d.wait; store.set(WK, S.waitId); closeSheet(); setTimeout(() => { scrollTo(0, 0); toast(t("wDone", d.wait.no)); }, 0); // 맨 위 내 웨이팅 카드가 보이게
});
const waitPush = () => S.waitId && waitSend("waitPush", { id: S.waitId }, (d) => { S.wait = d.wait; toast(t("wPushed", d.wait.ahead)); });
const waitOut = () => S.waitId && waitSend("waitOut", { id: S.waitId }, () => { S.waitId = null; S.wait = null; store.set(WK, null); closeSheet(); toast(t("wOuted")); });
function listSheet() {
  // 만석과 오는 손님으로 빈자리가 다 찬 가게는 목록 뒤로(#43), 줄마다 「메뉴 · 1인 값 · 걸어서 n분」 + 자리·할인(#63 7), 맨 아래 큰길 가게는 회색 줄로(#63 19), 큰길 참여 가게는 「지금 만석」, 비참여는 「웨이팅이 예상돼요」(기획자 12/16 21:20)
  const off = (s) => (closedNow(S.snap, s) ? 2 : s.status === "만석" || fullBy(S.snap, s) ? 1 : 0); // #118 영업 끝난 가게는 맨 뒤
  const rows = [...S.snap.shops].sort((a, b) => off(a) - off(b) || byScore(a, b)).map((s) => `<li><button data-act="shop" data-id="${s.id}">
    ${photo(s.id, "lph", v(s.sig || s.menu)) || foodPic(s.menu)}<span class="b" style="flex:1">${shopNm(s.name)}${oneLine(s.id, "one1")}
    <span class="meta"><span class="ds">${nwDots(t("listRow", esc(v(s.sig || s.menu)), won(s.price), s.walk))}</span>${seatTag(s)}${couponNow(s) ? `<span class="lo">${t("deal", rateOf(s))} (${t("cap", won(s.offer))})</span>` : ""}</span></span></button></li>`).join("");
  // 큰길 참여 가게는 원격 줄서기(웨이팅 n팀 · 약 n분 예상 + 단추, 12/17 기획자 지시), 비참여는 회색 「웨이팅이 예상돼요」
  const wOn = S.wait && ["w", "c"].includes(S.wait.st);
  const wRight = (s) => (wOn && S.wait.shop === s.id ? `<span class="wmine">${t("wMine", S.wait.no)}</span>` : wOn ? `<span class="wone">${t("wOne")}</span>` : `<button class="mini wj" data-act="wjoin" data-id="${esc(s.id)}">${t("wJoin")}</button>`);
  const big = [...(S.snap.main || [])].sort((a, b) => (b.join ? 1 : 0) - (a.join ? 1 : 0)).map((s) => {
    const wl = s.join && S.snap.wait?.[s.id];
    return `<li class="bigr${wl ? " wr" : ""}">${photo(s.id, "lph", v(s.menu))}<span class="b" style="flex:1">${shopNm(s.name)}<span class="meta"><span class="ds">${nwDots(t("listRow", esc(v(s.menu)), won(s.price), s.walk))}</span><span${s.join ? ' class="bj"' : ""}>${wl ? (wl.n ? t("wLine", wl.n, wl.min) : t("wNone")) : t(s.join ? "bigJoin" : "bigRow")}</span></span>${wl ? wRight(s) : ""}</span></li>`;
  }).join("");
  const fr = S.snap.shops.filter((s) => s.status !== "만석" && !closedNow(S.snap, s)).map((s) => freeSeats(S.snap, s)).filter((f) => f > 0);
  openSheet(sheetHtml(t("listH"), t("listH"), `<p class="sub lsum">${t("allSum", fr.length, num(fr.reduce((a, f) => a + f, 0)))}</p><ul class="list">${rows}</ul>${big ? `<p class="lab">${t("bigH")}</p><ul class="list">${big}</ul>` : ""}`));
}
// 메뉴·1인 예산: 칩 줄 대신 아래 판에서 고름(고르면 판이 닫히고 코스가 바로 바뀜)
// 음식 종류: 업종(menu)과 세부 종류(kinds, 네이버 지도 업종 이름을 줄여 씀)를 한 줄에 이 순서로, 골목 가게에 있는 것만
const KORDER = ["한식", "고기·구이", "국밥·탕", "찌개·전골", "면 요리", "닭요리", "곱창·대창", "해물·생선", "일식", "이자카야", "치킨·호프", "수제맥주", "와인바", "양식", "피자", "멕시칸", "중식", "오마카세", "분식", "카페", "디저트"];
function menuSheet(slot = 1) {
  S.mslot = slot; const cur = slot === 2 ? S.menu2 : slot === 3 ? S.menu3 : S.menu, hd = S.n > 1 ? `${t("mSlot", slot)} ${t("menuH")}` : t("menuH");
  const have = new Set(S.snap.shops.flatMap((s) => [s.menu, ...(s.kinds || [])]));
  const menus = [...KORDER.filter((m) => have.has(m)), ...[...have].filter((m) => !KORDER.includes(m))];
  openSheet(sheetHtml(hd, hd, `<p class="sub">${t("mAI", slot)}</p><div class="opts" data-row="menu"><button class="chip aic" data-act="menu" data-m="AI" aria-pressed="${isAI(cur)}"><span class="aim">AI</span> ${t("aiPick")}</button>
    ${menus.map((m) => `<button class="chip" data-act="menu" data-m="${esc(m)}" aria-pressed="${cur === m}">${esc(v(m))}</button>`).join("")}</div>`));
}
// 가격대: 1만~5만 원까지, 그리고 5만 원 이상(음수로 둠, 1차에만 적용)
const BUDS = [10000, 15000, 20000, 30000, 40000, 50000], BUD_OVER = -50000;
function budSheet() {
  const bs = BUDS.includes(S.budget) || !S.budget || S.budget === BUD_OVER ? BUDS : [...BUDS, S.budget].sort((a, b) => a - b);
  openSheet(sheetHtml(t("budH"), t("budH"), `<div class="opts">${[...bs, BUD_OVER].map((b) => `<button class="chip" data-act="bud" data-b="${b}" aria-pressed="${S.budget === b}">${budTxt(b)}</button>`).join("")}
    <button class="chip" data-act="nobudget" aria-pressed="${!S.budget}">${t("budAny")}</button></div>`));
}
// 언어 판: 줄마다 그 언어 이름과 그 언어로 쓴 「AI 번역」(한국어는 「원문」), 지금 언어에 ✓
function langSheet() {
  const rows = LANGS.map(([code, name]) => `<li><button class="lg" data-act="setlang" data-l="${code}" lang="${code}" aria-pressed="${code === L}">
    <span class="b" style="flex:1"><span class="nm" style="display:block">${name}</span><span class="meta">${tIn(code, "aiTag")}</span></span>${code === L ? `<span class="ck">${I.check}</span>` : ""}</button></li>`).join("");
  openSheet(sheetHtml(t("langH"), `${I.globe} ${t("langH")}`, `<ul class="list">${rows}</ul><p class="note">${t("langMore")}</p>`));
}
// 길 보기(#63 2): 골목 지도에 코스(1·2 번호와 걷는 길) + 네이버 지도에서 그 가게 찾기(12/17 기획자 지시, 단추 글 mapApp과 맞춤)
function routeSheet(id) {
  // 티켓 화면에서 누르면 받은 티켓 코스, 집 화면(새 코스 고르기)에서 누르면 지금 고른 코스, 누른 가게가 그 코스에 없으면 그 가게만(#63 검토)
  const d = S.snap, base = (S.view === "ticket" && S.ticket ? S.ticket.stops : course()).map((s) => s.id), ids = base.includes(id) ? base : [id];
  const stops = ids.map((x) => d.shops.find((s) => s.id === x)).filter(Boolean);
  const s = d.shops.find((x) => x.id === id);
  if (!s) return;
  const i = stops.findIndex((x) => x.id === id), w2 = i > 0 ? walkFrom(stops, i) : null;
  // 맨 위 분홍 띠 줄은 코스 화면과 같은 「역 앞 큰길 · 23시 붐빔 예상」(띠 색이 큰길 붐빔이라, 12/11 최종 검토: 「길은 실제 골목」 줄 앞에 띠가 붙어 분홍 = 골목길로 읽힘), 실제 지도·예시 가게 자리 줄은 지도 아래
  const { nx, lvl } = nextFc(), mtx = t("mapMain", t("heroHr", nx), v(lvl.name)), mk = mtx.lastIndexOf(" · ");
  const head = mk < 0 ? esc(mtx) : `${esc(mtx.slice(0, mk))} · <span class="nw">${esc(mtx.slice(mk + 3))}</span>`;
  const map = alleyMap({ shops: d.shops, course: stops, mains: [], lv: lvl.lv, head, isFull: (x) => fullBy(d, x) });
  // 역 → (1차) → 누른 가게까지 걷기 길찾기(가게 이름은 간판 한국어 그대로)
  const nvR = nvRoute(stops.slice(0, i + 1).map((x) => ({ ll: x.ll, name: x.name })));
  const html = () => sheetHtml(t("routeH"), `${t("routeH")} · ${esc(v(s.name))}`, `${map}
    <p class="note">${esc(t("routeNote"))}</p>
    <p class="sub">${w2 ? t("walkSt2", esc(v(s.menu)), w2, i + 1) : t("walkSt", esc(v(s.menu)), s.walk)}</p>
    ${nvR ? `<a class="cta lnk" ${nvAttrs(nvR)}>${t("mapApp")}</a>` : `<a class="cta lnk" target="_blank" rel="noopener" href="${esc(`https://map.naver.com/p/search/${encodeURIComponent(s.name)}`)}">${t("mapApp")}</a>`}`);
  openSheet(html());
  nvMount(); // 칸 안 골목 지도에 네이버 지도를 끼움(칸을 닫으면 render가 다시 화면 지도로 옮김)
}
// 직원에게 보여 주기(외국어 티켓, #63 16): 큰 한국어 카드 + 아래 작게 손님 언어
function staffSheet() {
  const n = S.ticket?.people || S.people;
  openSheet(sheetHtml(t("staffBtn"), t("staffBtn"), `<div class="staff" lang="ko"><p>밤예보 할인 쿠폰을 쓸게요</p><p>계산대 QR을 보여 주세요</p><p class="n">${n}명</p></div><p class="sub">${esc(t("staffT", n))}</p>`));
}
// 복사도 막히면 주소 칸 + 「복사」 단추(#63 17)
function copySheet(text, key) {
  openSheet(sheetHtml(t("copyH"), t("copyH"), `<textarea class="copytx" readonly rows="3">${esc(text)}</textarea><button class="cta" data-act="copy" data-k="${esc(key)}">${t("copyBtn")}</button>`));
}
function pick(id, slot) {
  if (S.snap.shops.find((s) => s.id === id)?.status === "만석") return;
  const cur = course().map((s) => s.id), arr = [cur[0], cur[1], cur[2]];
  const other = arr.findIndex((x, i) => i !== slot && x === id), swap = other >= 0 && !!arr[slot];
  if (other >= 0) arr[other] = arr[slot];
  arr[slot] = id;
  S.pick = arr.filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
  S.why = null; S.ready = true; if (S.pick.length > S.n) S.n = S.pick.length;
  closeSheet(); render();
  // 바뀐 카드로 옮겨 잠깐 빛나게 + 한 줄 알림(#63 8)
  const card = document.querySelector(`.stop[data-id="${id}"]`);
  if (card) { card.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); card.classList.add("flash"); }
  const s = S.snap.shops.find((x) => x.id === id);
  const nm = (x) => v(S.snap.shops.find((y) => y.id === x)?.name || "");
  toast(swap && S.pick.length === 2 ? t("swapped", nm(S.pick[0]), nm(S.pick[1])) : t("picked", S.pick.indexOf(id) + 1, v(s.name)));
}

// 단계를 바꾼 뒤 그 칸 머리를 화면 위로(움직임 줄이기 설정이면 바로)
function toSect(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
// ---------- 티켓·찍기·금액 ----------
async function take() {
  const ids = course().map((s) => s.id);
  if (!ids.length || S.busy) return;
  S.busy = true; S.err = ""; render();
  // 이 폰이 받은 옛 티켓이면 번호를 같이 보내 그 안 쓴 쿠폰을 돌려놓음(가게마다 10장·오는 중 인원을 헛되이 잡지 않게, 12/10 #62)
  // 다시 들어와 티켓 화면이 비었으면(S.tk 없음) 이 폰이 마지막에 받은 티켓을 바꿈, 친구 링크로 연 남의 티켓은 안 건드림
  const mine = store.get(MK);
  const prev = mine && (!S.tk || S.tk === mine) ? mine : undefined;
  const r = await api("ticket", { people: S.people, stops: ids, lang: L, prev, rq: reqId(KK, 8) });
  S.busy = false;
  if (!r.ok) { S.err = tErr(r.data.error) || t("tkFail"); return render(); }
  S.tk = r.data.ticket.id; store.set(TK, S.tk); store.set(MK, S.tk); store.set(KK, null); S.ticket = r.data.ticket; S.pick = null; S.note = ""; S.view = "ticket"; S.tkBack = true;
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
async function check(code, demo) {
  S.view = "checking"; S.err = ""; render();
  const r = await api("check", demo ? { ticket: S.tk, demo: 1 } : { ticket: S.tk, code });
  const d = r.data || {};
  if (d.kind === "ready") { S.hold = { ...d, at: Date.now() }; S.amount = ""; S.view = "amount"; }
  else if (d.kind === "bad") { S.err = t("badCode"); S.digits = ""; S.view = "code"; }
  else if (d.kind === "used" || d.kind === "other") { S.result = d; S.view = "result"; }
  else { S.err = tErr(d.error) || t("rescan"); S.view = S.ticket ? "scan" : "home"; }
  render(); scrollTo(0, 0); // 앞 화면에서 내려간 채로 금액 화면 위가 잘려 보였음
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
  S.err = "";
  if (+S.amount > 3000000) { S.amount = "3000000"; S.err = t("amtMax", won(3000000)); }
  render();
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
// 폰 보내기 창이 안 열리면 복사(되면 짧은 알림), 복사도 막히면 글 칸 + 복사 단추 판(눌렀는데 아무 반응 없음을 막음)
async function copyOr(text, key) {
  try { await navigator.clipboard.writeText(text); toast(t(key)); } catch { copySheet(text, key); }
}
async function share() {
  const url = `${location.origin}/${ROOM ? "?r=" + ROOM : ""}#t=${S.tk}`;
  try {
    if (navigator.share) await navigator.share({ title: t("tkTitle").replace(/\u200b/g, ""), url });
    else await copyOr(url, "linkCopied");
  } catch (e) { if (e && e.name !== "AbortError") copyOr(url, "linkCopied"); } // 닫은 것만 조용히, 보내기 안 되면 복사
}
setInterval(() => { const c = document.getElementById("clk"); if (c) c.textContent = kstClock(S.snap?.clock); }, 1000);

// ---------- 귀가 신청·가상 손님(시연 방)·취소·보내기 ----------
async function rideSend(name, body, after) {
  if (S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api(name, body);
  S.busy = false;
  if (!r.ok) { S.err = tErr(r.data.error) || t("retry"); if (name === "ride" && r.status === 403) { S.vid = null; S.vg = ""; } }
  else after(r.data);
  render(); conn.refresh(true);
}
// 휴대폰 본인 인증(시연판은 대역): 인증 번호와 성별 이름표만 메모리에, 성별은 서버가 정함
const rideVerify = () => rideSend("verify", {}, (d) => { S.vid = d.verify.id; S.vg = d.verify.gender; });
// 귀가 신청 번호(rq): 답이 끊겨 다시 눌러도 서버가 같은 신청으로 봄(나와 나를 묶지 않게), 신청이 된 것을 알 때만 지움
//   (고른 것을 바꿔 다시 눌러도 같은 번호: 앞 신청이 사실 됐으면 그 신청이 보이고 취소할 수 있음, 주인 없는 신청이 남지 않게)
const rideGo = (slot) => curDir() && rideSend("ride", { dir: curDir().gu, slot, vid: S.vid, consent: true, rq: reqId(QK, 10) }, (d) => { S.rideId = d.ride.id; S.ride = d.ride; store.set(RK, S.rideId); store.set(QK, null); scrollTo(0, 0); });
const rideFake = () => rideSend("fake", { id: S.rideId }, (d) => { S.ride = d.ride; });
const rideCancel = () => rideSend("cancel", { id: S.rideId }, () => { S.rideId = null; S.ride = null; store.set(RK, null); S.view = S.from === "ride" ? "home" : S.from; scrollTo(0, 0); });
async function rideShare() {
  const r = S.ride;
  const text = t("rideText", r.slot, v(r.dir), r.n, r.car, t("pickupV"));
  try {
    if (navigator.share) await navigator.share({ title: t("shared"), text });
    else await copyOr(text, "textCopied");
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
  act(b.dataset.act, b.dataset);
});
function act(a, ds) {
  const b = { dataset: ds };
  // 조건을 손으로 바꾸면 AI 까닭은 지움(그 조건으로 쓴 글이라 같은 코스가 나와도 맞지 않을 수 있음)
  if (a === "ppl") { S.people = Math.min(10, Math.max(1, S.people + +b.dataset.d)); store.set("people", S.people); S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; render(); }
  else if (a === "allai") { S.menu = S.menu2 = S.menu3 = AI; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; render(); }
  else if (a === "menu") { if (S.mslot === 2) S.menu2 = b.dataset.m; else if (S.mslot === 3) S.menu3 = b.dataset.m; else S.menu = b.dataset.m; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; S.sheet = ""; render(); }
  else if (a === "nobudget") { S.budget = 0; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; S.sheet = ""; render(); }
  else if (a === "bud") { S.budget = +b.dataset.b || 0; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; S.sheet = ""; render(); }
  else if (a === "menus") menuSheet(+b.dataset.slot || 1);
  else if (a === "buds") budSheet();
  else if (a === "tshop") shopSheet(b.dataset.id, true);
  else if (a === "route") routeSheet(b.dataset.id);
  else if (a === "staff") staffSheet();
  else if (a === "copy") { // 판의 글 칸을 골라 둔 채 옛 복사 명령(새 복사가 막혀 이 판이 열렸음), 안 되면 글이 골라져 있어 손으로 복사
    const tx = document.querySelector(".copytx");
    if (tx) { tx.focus(); tx.select(); let done = false; try { done = document.execCommand("copy"); } catch { done = false; } if (done) { closeSheet(); toast(t(b.dataset.k || "linkCopied")); } }
  }
  else if (a === "flag" && FLAGS[b.dataset.k]) { S[b.dataset.k] = !S[b.dataset.k]; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; render(); }
  else if (a === "nocond" && FLAGS[b.dataset.k]) { S[b.dataset.k] = false; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; render(); }
  else if (a === "braise") { S.budget = +b.dataset.b; S.pick = null; S.alt = 0; S.why = null; S.heard = null; S.steps = null; render(); }
  else if (a === "shop") shopSheet(b.dataset.id);
  else if (a === "list") listSheet();
  // 조건 고르기 → 추천(맨 위 지도는 두고 추천 칸 머리로 옮김), 조건 바꾸기 → 질문 칸으로, 다른 코스 추천 → 다음 후보(끝이면 처음으로)
  else if (a === "stops") { S.n = Math.min(3, Math.max(1, +b.dataset.n || 2)); S.pick = null; S.alt = 0; S.why = null; render(); }
  else if (a === "rec") { S.ready = true; S.pick = null; S.alt = 0; S.err = ""; render(); toSect("rec"); }
  else if (a === "redo") { S.ready = false; S.err = ""; render(); toSect("qcard"); }
  else if (a === "alt") { if (S.pick) S.pick = null; else S.alt++; S.why = null; render(); const c = document.querySelector(".course .stop"); if (c) c.classList.add("flash"); }
  else if (a === "near") nearSheet(b.dataset.id);
  else if (a === "askopen") { S.askOpen = !S.askOpen; render(); if (S.askOpen) { const q = document.querySelector('form.ask input[name="q"]'); if (q) q.focus(); } }
  else if (a === "lang") langSheet();
  else if (a === "setlang") { if (S.view === "scan") stopCam(); setLang(b.dataset.l); S.sheet = ""; S.err = ""; render(); }
  else if (a === "close") closeSheet();
  else if (a === "pick") pick(b.dataset.id, +b.dataset.slot);
  else if (a === "take") take();
  else if (a === "ticket") { S.tkBack = S.view === "home"; S.view = "ticket"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "home") { S.view = "home"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "scan") { stopCam(); S.view = "scan"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "cam") startCam();
  else if (a === "code") { stopCam(); S.view = "code"; S.digits = ""; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "skipc") { stopCam(); check("", true); }
  else if (a === "dig") {
    S.digits = b.dataset.k === "del" ? S.digits.slice(0, -1) : (S.digits + b.dataset.k).slice(0, 6);
    S.err = ""; render();
    if (S.digits.length === 6) check(S.digits);
  }
  else if (a === "amt") typeAmount(b.dataset.k);
  else if (a === "pay") pay();
  else if (a === "back" && S.view === "area") { S.view = "seoul"; render(); scrollTo(0, 0); }
  else if (a === "area") { if (!ds.a || !D?.org[ds.a]) return; if (ds.a === AREA) { S.view = "home"; S.err = ""; } else { S.view = "area"; S.area = ds.a; } render(); scrollTo(0, 0); }
  else if (a === "seoul") { S.view = "seoul"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "back") { stopCam(); S.view = S.view === "ride" ? (S.from === "ticket" && hasCp() ? "ticket" : "home") : hasCp() ? "ticket" : "home"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "ride") { S.from = S.view; S.view = "ride"; S.err = ""; render(); scrollTo(0, 0); }
  else if (a === "rdir") { S.rideDir = b.dataset.v; store.set("rideDir", S.rideDir); render(); }
  else if (a === "rslot") { S.rideSlot = b.dataset.v; render(); }
  else if (a === "rverify") rideVerify();
  else if (a === "rgo") S.vid ? rideGo(b.dataset.slot) : rideVerify(); // 인증 전이면 아래 큰 단추가 곧 인증 단추
  else if (a === "rfake") rideFake();
  else if (a === "rcancel") rideCancel();
  else if (a === "rshare") rideShare();
  else if (a === "done") {
    S.result = null; S.err = "";
    if (b.dataset.to === "ride" && S.snap) { S.from = hasCp() ? "ticket" : "home"; S.view = "ride"; render(); scrollTo(0, 0); return; }
    if (b.dataset.to === "route" && b.dataset.id) { S.view = hasCp() ? "ticket" : "home"; render(); scrollTo(0, 0); routeSheet(b.dataset.id); return; }
    S.view = hasCp() ? "ticket" : "home"; render();
    // 「다음: 2차 …」: 티켓의 지금 갈 가게 줄로
    const nowRow = b.dataset.to === "next" && document.querySelector(".st.now");
    if (nowRow) nowRow.scrollIntoView({ block: "center" }); else scrollTo(0, 0);
  }
  else if (a === "wjoin") { S.wPpl = 0; waitSheet(b.dataset.id); }
  else if (a === "wppl") { S.wPpl = Math.min(10, Math.max(1, S.wPpl + +b.dataset.d)); waitSheet(S.wShop); }
  else if (a === "wgo") waitGo();
  else if (a === "wpush") waitPush();
  else if (a === "wout") waitOutSheet();
  else if (a === "woutgo") waitOut();
  else if (a === "wclose") { S.waitId = null; S.wait = null; store.set(WK, null); render(); }
  else if (a === "share") share();
  else if (a === "dm") dmOpen(b.dataset.id);
  else if (a === "dmq") dmSend(b.dataset.q);
  else if (a === "dmh") dmSend("hold", +b.dataset.m);
  else if (a === "bkp") { S.bkP = +b.dataset.n || 2; S.bkAll = false; render(); }
  else if (a === "bkall") { S.bkAll = !S.bkAll; render(); }
  else if (a === "cert") certSheet();
  else if (a === "bk") { S.bkN = S.bkP || (BKP.includes(S.people) ? S.people : 2); bookSheet(b.dataset.id, +b.dataset.h); }
  else if (a === "bkn") { S.bkN = Math.min(10, Math.max(1, (S.bkN || 2) + +b.dataset.d)); bookSheet(S.bkShop, S.bkH); }
  else if (a === "bkgo") bookGo();
}
render();
// 글꼴이 늦게 들어오면 골목 지도 글씨 폭을 대신 글꼴로 쟀을 수 있어, 다 들어온 뒤 한 번 다시 그림(입력 중이면 건너뜀)
document.fonts?.ready.then(() => { if (S.view === "home" && !typingQ()) render(); });
