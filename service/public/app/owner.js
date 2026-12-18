// 사장님 계산대 화면(밝은 판): 손님이 찍는 QR(30초마다 새 번호), 지금 자리 여유·보통·만석, 오는 중, 오늘 쿠폰 손님·할인·중개 수수료와 계산 목록
// 손님이 찍고 금액을 넣으면 이 폰에 「30,400원 받으세요」 파랑 화면(띵), 이미 쓴 쿠폰은 검정 ✕, 다른 가게 쿠폰은 흰 !(띵띵)
// 주소: /shop?r=방&s=가게&k=가게 열쇠(시연 관리자 화면에서 받음), 로그인 없음
// 자리(#63 사장님 점검 3): 맨 위는 QR과 세 단추로 고정, 손님 따라 생기고 없어지는 줄(오는 중·빈자리·되돌리기·오류)은 단추 아래나 이름 줄 안에만,
//   구청 제안·「아직 만석인가요?」처럼 가끔 오는 물음은 아래에서 올라오는 판 하나(#dock)로
// 18시 준비 때(시연 관리자 화면 「18시 · 사장님 준비」)는 맨 위가 18시 할인 제안(까닭·질문·돈·단추 네 줄, 설계서 8-2) + 손님 앱 미리 보기(다섯 말) + 낮 12시 예보 띠:
//   할인 금액·장수·빈 시각은 서버가 예보로 셈, AI는 손님 카드에 붙는 문구 한 줄과 번역만(/api/offer), 올리기·오늘은 안 함·구청 제안 답·할인 멈추기는 누른 뒤 3초 되돌리기
import { Q, ROOM, esc, won, num, kstClock, connect, api, qrSvg, payUrl, level, discount, stName } from "./ui.js";
import { tIn, wonIn, vIn, LANGS } from "./i18n.js";
import { dayOf, usualOf } from "./brief.js";
import { aiStrip, hr } from "./aistrip.js";
import { dmText } from "./dm.js";
import { shopPic } from "./look.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer"), $dock = document.getElementById("dock"), $modal = document.getElementById("modal");
const SHOP = (Q.get("s") || "").replace(/[^a-z]/g, "").slice(0, 3);
const KEY = (Q.get("k") || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
const STATUS = [["여유", "var(--k1)"], ["보통", "var(--k2)"], ["만석", "var(--k4)"]];
const SHOW_MS = 60e3, CLOSE_S = 60; // 계산 확인 화면 60초(사장님 대역 「밥 푸다 보면 놓쳐」), 「다음 손님」 단추와 새 손님이 찍으면 바로 바뀜
const I = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  bang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19.2v.1"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 13.6c2.6.2 4.5 2.1 4.5 4.9"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg>',
  tk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2z"/><path d="M9 6v12" stroke-dasharray="2 2"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 4.5L4 9l4.5 4.5"/><path d="M4.5 9H14a5.5 5.5 0 0 1 0 11H9"/></svg>',
};
const S = { me: null, link: "", lastMs: null, off: 0, err: "", busy: false, lock: null, res: null, resLeft: 0, gone: null,
  hold: null, edit: null, redo: false, pl: "ko", asked: false, wait: false, pitch: null, list: false, tt: false, cx: null, snd: false, noLock: false, codeAt: 0 };
const PLAN_PER = [1000, 1500, 2000], PLAN_RATE = [10, 15, 20];
// 되돌리기 3초, 둘러보기(/tour) 안에서는 0.6초(12/16 #101 기획자 지시, 큰 단추가 누르니 되돌릴 사람이 없음)
const IN_TOUR = (() => { try { return window.top !== window && window.top.location.pathname === "/tour"; } catch { return false; } })();
const HOLD_MS = IN_TOUR ? 600 : 3000;

// 주소가 없거나 틀리거나 방이 지워진 화면은 막다른 길이었음(12/17 남의 눈 심사): 사장님 앱(가게 고르기)으로 가는 단추 하나
function gone(h, p) { S.gone = [h, p]; $app.innerHTML = `<div class="gone"><h2>${esc(h)}</h2><p>${esc(p)}</p><a class="golink" href="/owner" target="_top">사장님 앱으로</a></div>`; $dock.innerHTML = ""; }
// 폰 틀(iframe) 밖에서 바로 연 사장님 앱만 가게 이름에 「다른 가게 고르기」 길(⌄)을 붙임, 폰 틀 안(/owner PC·둘러보기)은 옆에 가게 목록이 있음
const TOP = (() => { try { return window.top === window; } catch { return false; } })();
if (!SHOP || KEY.length < 8) gone("가게 주소가 필요해요", "사장님 앱에서 가게를 고르면 열려요");

const conn = S.gone ? null : connect({ params: () => ({ s: SHOP, k: KEY }), onSnap, onLink: (s) => { S.link = s; if (S.me) render(); } });

let nextT = 0;
function onSnap(d) {
  if (d.noroom) return gone("없는 방이에요", "시연 방은 연 지 24시간 뒤 지워져요, 사장님 앱에서 가게를 다시 골라 주세요");
  const m = d.myShop;
  if (!m || m.bad) return gone("가게 주소가 맞지 않아요", "사장님 앱에서 가게를 다시 골라 주세요");
  S.gone = null; S.off = m.now - Date.now(); S.me = m;
  if (d.fc) S.fc = d.fc;
  // 새로 찍힘은 찍힌 때(ms)로 알아봄: 시연 관리자 화면 「처음 상태로」가 찍힌 수(n)를 0부터 다시 세도 다음 찍힘을 놓치지 않음(12/10 #62)
  // 「금액이 달라요」로 취소해도 찍힌 때는 그대로라 파랑 화면이 다시 뜨지 않음, 손님이 금액을 다시 넣으면 새 찍힘(#63)
  const ms = m.scan?.ms || 0;
  if (S.lastMs === null) S.lastMs = ms;
  else if (ms > S.lastMs) { S.lastMs = ms; if (m.now - ms < SHOW_MS) showScan(m.scan); }
  render();
  // 번호가 바뀌는 순간 새로 읽음(판 번호는 그대로라 짧은 답만 옴), 「아직 만석인가요?」 30분도 이 읽기로 알아봄
  clearTimeout(nextT);
  nextT = setTimeout(() => conn.refresh(), Math.max(500, m.ends - m.now + 300));
}

// ---------- 그리기 ----------
// 빼기는 빼기표(−) 하나로(화면마다 -·− 섞임, 12/17 문구 점검)
const sign = (p) => (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p) + "%";
// 할인 시각은 사장님 말로 「21시~새벽 1시」(띠의 1시 칸이 밑줄 밖이라 「1시도?」 헷갈림, #63 점검 15), 0시는 「밤 12시」
const hrT = (h) => (h === 0 ? "밤 12시" : h < 6 ? `새벽 ${h}시` : `${h}시`);
const hrsT = (hs) => (hs && hs.length ? `${hrT(hs[0])}~${hrT((hs[hs.length - 1] + 1) % 24)}` : "");
let qrFor = "", qrHtml = "";
function render() {
  if (S.gone) return;
  const m = S.me;
  if (!m) { $app.innerHTML = `<div class="gone"><p>불러오는 중</p></div>`; return; }
  const P = m.prep, X = P ? null : sampleOf(m);
  // 준비가 새로 시작되면(18시를 다시 누름) 고르던 것·받은 문구를 비우고 문구를 다시 부탁
  if (!P || S.prepAt !== P.at) Object.assign(S, { prepAt: P ? P.at : 0, asked: false, pitch: null, edit: null, redo: false });
  // 18시 준비 ↔ 영업 중이 바뀌면 맨 위로(준비 화면에서 내려간 스크롤이 남아 계산대 QR이 위로 숨던 것)
  if (S.wasPrep !== undefined && S.wasPrep !== !!P) scrollTo(0, 0);
  S.wasPrep = !!P;
  if (P) ask(m);
  if (!P && qrFor !== m.code) { if (qrFor) S.codeAt = Date.now(); qrFor = m.code; qrHtml = qrSvg(payUrl(SHOP, m.code), 220, `손님이 찍는 계산대 QR, 번호 ${m.code}`); }
  // 12/17 밤(영업 중) 다시 짬: 사장님 앱(배민사장님·캐치테이블 웨이팅)처럼 머리줄에 영업 상태, 그 아래 한 줄 예보 띠(누르면 오늘 밤 예보 칸으로),
  //   계산대 QR · 지금 자리는 첫 화면 위쪽 그대로(계산대에서 바로 누름, #63 점검 3), 그 아래 바로 가기 탭(따라옴) → 오늘 밤 예보(AI가 한 일을 숫자로)
  //   → 방문 예정 → 오늘 실적(여섯 칸, 숫자가 잘리지 않게 두 칸씩) → 할인·쿠폰(남은 쿠폰 막대) → 손님 문의 목록
  $app.innerHTML = `
  <header class="top"><div class="tt0"><h1>${TOP ? `<a class="swap" href="/owner" aria-label="${esc(m.name)}, 다른 가게 고르기">${esc(m.name)}${I.down}</a>` : esc(m.name)}</h1>${P ? "" : `<p class="opn"><i aria-hidden="true"></i>${hrT(m.clock)} 영업 중</p>`}</div>${P ? `<span class="when">18:00 준비</span>` : awakeBtn()}</header>
  ${P ? "" : fcStrip(m)}
  ${!P && S.noLock ? `<p class="lockno">폰 설정에서 자동 잠금을 꺼 주세요</p>` : ""}
  ${P ? aiNow(m) : ""}
  ${P ? offerBlock(m) + fcBlock(P) + evBlock(P) + aheadBlock(P) : qrBlock(m)}
  ${seatBlock(m)}
  ${P ? "" : jumpBar(m) + tonight(m) + bookBlock(m) + comingBlock(m, X) + todayBlock(m, X) + offNow(m, X) + propDone(m) + inbox(m)
    + `<p class="terms"><b>쿠폰</b> 1장에 손님 한 팀, 쓰인 쿠폰마다 중개 수수료 ${won(m.fee || 1000)}(가게 부담, 달마다 모아 청구)</p>`}
  ${certCard(m)}
  ${DEMO}`;
  paintDock(); paintHold(); tick();
}
// 머리줄 단추 하나로 화면 켜 두기와 소리(브라우저는 한 번 누른 뒤에만 소리를 냄, #63 점검 7·16)
function awakeBtn() {
  const on = S.snd && (S.lock || S.noLock);
  return `<button class="awake${on ? " on" : ""}" data-act="wake" id="awake" aria-pressed="${on}"><i></i>${S.snd && S.lock ? "화면·소리 켜 둠" : S.snd && S.noLock ? "소리 켜 둠" : "화면·소리 켜기"}</button>`;
}
// QR은 가운데 크게, 번호는 바로 아래(손님 앱 「QR 아래 번호 6자리」와 같은 자리), 남은 초 막대·글은 뺌(앞 두 번호까지 받으니 서두를 까닭 없음, #63 점검 11), 번호가 바뀔 때만 0.3초 빛남
const qrBlock = (m) => `<section class="qr" id="s-qr" aria-label="계산대 QR">
    <div class="qrbox">${qrHtml}</div>
    <p class="code${Date.now() - S.codeAt < 400 ? " flash" : ""}" aria-label="번호 ${m.code}">${m.code.slice(0, 3)} ${m.code.slice(3)}</p>
    <p class="qrk">계산대 QR · 손님이 찍거나 이 번호를 넣어요</p>
    <button class="more" data-act="demores">손님 폰 없이 넘어가기(시연)</button>
  </section>`;
// 지금 자리: 이름 줄 높이 56px 고정, 오른쪽 끝에 되돌리기(10분) 또는 「N분 전 바꿈」, 그 아래 세 단추(자리가 안 움직임)
//   #49의 「가게 안 지금 · 사장님이 누름」 이름표와 「오늘 기본값」은 뺌: 빈자리 줄이 「오는 중」 칸으로 옮겨 가 단추 묶음은 「내가 누르는 것」 하나로 읽힘(#63 점검 13)
function seatBlock(m) {
  const dis = S.busy ? "disabled" : "";
  return `<section class="sec seat" id="s-seat">
    <div class="sech"><b>지금 자리</b>${m.undo ? `<button class="undo" data-act="undo" ${dis}>되돌리기 → ${esc(stName(m.undo))}</button>` : `<span id="stt">${stLabel(m)}</span>`}</div>
    <div class="seg" role="group" aria-label="지금 자리">${STATUS.map(([s, col]) => `<button class="${m.status === s ? "sel" : ""}" aria-pressed="${m.status === s}" data-act="status" data-s="${s}" ${dis}><i style="background:${col}"></i>${stName(s)}</button>`).join("")}</div>
  </section>`;
}
// 시각은 「방금 · N분 전」으로(손님 앱과 같은 방식): 시연 관리자 화면이 시연 시각(18시·22시)을 바꿔도 실제 시계 「15:02」와 엇갈려 보이지 않게
const agoOf = (at) => { const n = Math.max(0, Math.floor((Date.now() + S.off - at) / 60e3)); return n < 1 ? "방금" : n < 60 ? `${n}분 전` : `${Math.floor(n / 60)}시간 전`; };
const stLabel = (m) => (m.statusT ? agoOf(m.statusT) + " 바꿈" : "");
// 오는 중 칸은 늘 두 줄(높이 고정): 위 오는 팀, 아래 새 손님에게 남은 빈자리(#43 오는 손님 몫을 뺌, #63 점검 13), 만석이면 다시 물을 때
// 오늘 밤 미리 잡은 손님(12/18): 낮 12시 예보로 연 할인 시간의 자리를 손님이 손님 앱에서 미리 잡음, 시각마다 팀·인원
const LANG_NM = { en: "영어", th: "태국어", ja: "일본어", zh: "중국어" };
function bookLine(m) {
  const b = m.books || [];
  return b.length ? ` · 지금까지 ${b.length}팀 ${b.reduce((t, x) => t + x.people, 0)}명 예약` : "";
}
// 밤예보 인증(12/18): 이 앱에는 기준을 넘은 가게만 올라감, 사장님은 인증 상태·다시 보기 기준·명패 키트를 봄(숫자는 시범 운영 때 정할 예시)
function certCard(m) {
  const pub = { xbg: "착한가격업소", xai: "착한가격업소", cha: "서울미래유산 「을지로 노가리 골목」" }[m.id];
  return `<section class="cert" aria-label="밤예보 인증"><p class="cardh"><span class="ctk">${I.ok}</span>밤예보 인증 가게</p>
    <p class="ct1">맛 · 위생 · 착한 가격 · 친절 · 외국어 메뉴, 다섯 기준을 넘어 손님 앱에 올라 있어요${pub ? `<br><b>공공 자료 확인</b> ${pub}` : ""}</p>
    <ul class="ctl"><li><b>다시 보기</b><span>이 앱으로 온 손님 별점이 3달 평균 4.0 아래면 인증이 잠시 멈춰요</span></li>
    <li><b>인증 유지</b><span>연 4만 원(현장 점검·다시 보기)</span></li>
    <li><b>가게 앞 명패 키트</b><span>인증 명패·창문 스티커·외국어 메뉴판 4만 원</span></li></ul></section>`;
}
function bookBlock(m) {
  const b = m.books || [];
  if (!b.length && !(m.offer > 0 && m.hours?.length)) return "";
  const rows = b.map((x) => `<li><b>${hrT(x.h)}</b> ${x.people}명${LANG_NM[x.lang] ? ` · ${LANG_NM[x.lang]} 손님` : ""}<span>${esc(x.at)} 예약</span></li>`).join("");
  return `<div class="coming bkown${b.length ? "" : " none"}" id="s-book"><p class="c1"><b>${b.length ? `예약 손님 <span class="nw">${b.length}팀 · ${b.reduce((t, x) => t + x.people, 0)}명</span>` : "예약 손님 없음"}</b><span>${hrsT(m.hours)} 할인 시간 자리 ${m.bookCap || 0}석</span></p>${rows ? `<ul class="bkrows">${rows}</ul>` : ""}</div>`;
}
function comingBlock(m, X) {
  const c = X ? X.coming : m.coming, f = m.full, full = m.status === "만석", fill = !full && m.seats > 0 && c.people >= m.seats;
  // 「오는 중」은 사장님 앱에서 안 쓰는 말이라 「방문 예정」(캐치테이블·네이버 예약 사장님 화면의 말)으로, 쿠폰 받고 2시간 안 쓴 팀
  // 예시 값·가상 손님에는 칸마다 표지를 붙이지 않음: 칸마다 붙이면 화면 전체가 가짜처럼 읽혀(12/17 남의 눈 심사) 화면 맨 아래 한 줄(DEMO)로 모음
  const l1 = c.teams ? `<b>방문 예정 <span class="nw">${c.teams}팀 · ${c.people}명</span></b><span>${X ? "쿠폰 받음" : `${c.at ? agoOf(c.at) : esc(c.t)} 쿠폰 받음`}</span>` : `<b>방문 예정 없음</b>`;
  const l2 = full ? `만석이라 추천에서 빠져 있어요${f ? (f.due ? `, ${esc(f.at)}부터` : `, ${esc(f.ask)}에 다시 문의해요`) : ""}`
    : fill ? "오는 손님으로 곧 만석, 새 손님은 다른 가게로 안내해요"
    : `새 손님 받을 빈자리 ${Math.max(0, m.seats - c.people)}석(${m.seats}석 중)`;
  return `<div class="coming${c.teams ? "" : " none"}" id="s-come"><p class="c1">${l1}</p><p class="seatl${full || fill ? " full" : ""}">${l2}</p></div>`;
}
// 오늘: 사장님이 돈으로 따지는 세 칸, 쿠폰 10장이 어디 갔는지 한 줄(「오는 중」 칸은 2시간 안 첫 가게만 세서 숫자가 다를 수 있어 「받고 안 씀」으로 씀), 「오늘 계산 보기」를 펴면 계산마다 한 줄(#63 점검 4)
const fixOk = (m, p) => p.fix && Date.now() + S.off - p.ms <= (m.fixMs || 6e5);
// 기록이 없을 때(12/17 점검 6): 방을 막 열었거나 손님이 아직 안 온 가게는 「오늘 실적」 0원·0팀, 「방문 예정 없음」이 고장처럼 보임
//   → 이 가게 쿠폰 기록(받음·계산·취소·방문 예정)이 하나도 없으면 시연용 예시 값을 그림, 실제 기록이 생기면 바로 실제 값(서울시 화면 예시 기록과 같은 생각)
//   「시연용 예시」는 칸마다가 아니라 화면 맨 아래 한 줄(DEMO)에 한 번만
//   예시는 지어낸 성과가 아니라 서비스 규칙대로 셈한 값: 쿠폰 받은 3팀 중 2팀(2명·4명)이 이 가게 1인 가격 × 인원으로 계산(가상 손님 계산 crowdPay와 같은 셈),
//   할인 = 인원 × 1인 할인과 결제 금액의 할인율 중 작은 값(ui.js discount, 서버와 같은 셈), 중개 수수료 = 쓴 쿠폰 2장 × 1,000원, 남은 1팀 3명은 방문 예정
//   오늘 밤 할인을 안 하는 가게(할인 시각 없음·만석)는 쿠폰 손님이 생길 수 없어 예시 대신 한 줄
// 화면 맨 아래 한 줄: 가게 이름은 실제, 빈자리·할인·손님·실적은 시연용 예시(사진은 실제 가게 사진이 아닌 것이 많아 「사진은 실제」라고 쓰지 않음, /photos)
const DEMO = `<p class="demo">가게 이름은 실제, 빈자리·할인·손님·실적·인증은 <span class="nw">시연용 예시</span></p>`;
const cpNone = (m) => !m.today?.issued && !m.today?.used && !(m.paid || []).length && !(m.voided || []).length && !m.coming?.teams;
const canCp = (m) => m.offer > 0 && m.hours?.length > 0 && m.price > 0;
function sampleOf(m) {
  if (!m.today || !cpNone(m) || !canCp(m)) return null;
  const rate = m.rate || 20, fee = m.fee || 1000;
  const pay = [2, 4].map((n) => ({ amount: n * m.price, off: discount(n, m.offer, n * m.price, rate) }));
  const amount = pay.reduce((a, x) => a + x.amount, 0), off = pay.reduce((a, x) => a + x.off, 0);
  return { today: { issued: 3, used: 2, amount, off, fee: 2 * fee, left: Math.max(0, (m.quota || 10) - 3) }, coming: { teams: 1, people: 3 } };
}
function todayBlock(m, X) {
  if (!X && cpNone(m) && !canCp(m)) return `<section class="today" id="s-today" aria-label="오늘 실적"><p class="cardh">오늘 실적 <span>쿠폰 손님 기준</span></p><p class="iz">오늘 밤은 할인을 안 해서 쿠폰 손님 실적이 없어요</p></section>`;
  const t = X ? X.today : m.today, paid = X ? [] : m.paid || [], vd = X ? [] : m.voided || [];
  const rows = [...paid.map((p) => ({ ...p, k: "p" })), ...vd.map((x) => ({ ...x, k: "v" }))].sort((a, b) => b.ms - a.ms);
  const li = (r) => r.k === "v"
    ? `<li class="vo"><div><p><b>${esc(r.at)}</b> ${r.people}명</p><p>${won(r.amount)} 계산 취소함</p></div></li>`
    : `<li><div><p><b>${esc(r.at)}</b> ${r.people}명</p><p><span class="nw">${won(r.amount)}에서</span> <span class="nw">${won(r.off)} 할인</span></p></div>${fixOk(m, r) ? `<button class="fix" data-act="void" data-code="${esc(r.code)}" data-fixms="${r.ms}">금액이 달라요</button>` : ""}</li>`;
  const list = S.list && rows.length ? `<ul class="paid" aria-label="오늘 계산">${rows.map(li).join("")}</ul>
    <p class="psum">합계 결제 <b>${won(t.amount)}</b>, 할인 <b>${won(t.off)}</b>, 받은 금액 <b>${won(t.amount - t.off)}</b></p>` : "";
  // 여섯 칸(세 줄 두 칸, 사장님이 보는 보낸 손님·온 손님·돈): 세 칸 한 줄은 360px 폰에서 「중개 수수료」·큰 금액이 잘렸음(12/17), 칸마다 이름 위·숫자 아래, 숫자는 줄바꿈 없이
  return `<section class="today" id="s-today" aria-label="오늘 실적">
    <p class="cardh">오늘 실적 <span>쿠폰 손님 기준</span></p>
    <div class="stats">
      <div><p class="l">쿠폰 받은 손님</p><p class="v">${t.issued}<small>팀</small></p></div>
      <div><p class="l">쿠폰 쓴 손님</p><p class="v">${t.used}<small>팀</small></p></div>
      <div><p class="l">결제 금액</p><p class="v">${num(t.amount || 0)}<small>원</small></p></div>
      <div><p class="l">쿠폰 할인</p><p class="v">${num(t.off)}<small>원</small></p></div>
      <div><p class="l">받은 금액</p><p class="v">${num((t.amount || 0) - t.off)}<small>원</small></p></div>
      <div><p class="l">중개 수수료</p><p class="v">${num(t.fee)}<small>원</small></p></div>
    </div>
    ${rows.length ? `<button class="more" data-act="list" aria-expanded="${S.list}">${S.list ? "오늘 계산 접기" : `오늘 계산 보기 · ${paid.length}건`}</button>` : ""}
    ${list}
  </section>`;
}
// 할인 줄: 멈추기도 누른 뒤 3초 되돌리기(18시 단추·구청 제안과 같게, #63 점검 16), 다시 열기는 바로
function offNow(m, X) {
  const H = S.hold && S.hold.kind === "pause" ? S.hold : null, dis = S.busy || S.hold ? "disabled" : "", t = X ? X.today : m.today;
  const st = m.paused ? ["off", "잠시 중지"] : m.offer ? ["on", "할인 중"] : ["no", "오늘 없음"];
  // 할인 조건은 뜻 단위(「결제 금액의 20%」「1인 최대 2,000원」「21시~23시」)로 묶어 줄이 그 사이에서만 바뀜(12/17 글자 잘림·줄바꿈)
  const cond = m.paused ? `<p class="ow"><b>할인 잠시 중지</b> · <span class="nw">이미 받은 쿠폰은</span> <span class="nw">그대로 쓸 수 있어요</span></p>`
    : m.offer ? `<p class="ow"><b>할인</b> <span class="nw">결제 금액의 ${m.rate}%</span> · <span class="nw">1인 최대 ${won(m.offer)}</span> · <span class="nw">${hrsT(m.hours)}</span></p>` : `<p class="ow"><b>할인</b> 오늘 없음</p>`;
  const pct = m.quota ? Math.round((t.left / m.quota) * 100) : 0;
  const cp = `<p class="cpl">쿠폰 ${m.quota}장 중 사용 ${t.used} · 방문 예정 ${Math.max(0, t.issued - t.used)} · 남음 ${t.left}</p><i class="cbar" aria-hidden="true"><i style="width:${pct}%"></i></i>`;
  const act = H ? `<div class="ohold" role="status"><p><b>${esc(H.label)}</b> · <span id="holdt"></span><i class="hb" aria-hidden="true"><i id="holdbar"></i></i></p><button data-act="unhold">되돌리기</button></div>`
    : m.paused || m.offer ? `<button class="obtn" data-act="pause" data-on="${m.paused ? 0 : 1}" ${dis}>${m.paused ? "할인 다시 시작" : "할인 잠시 중지"}</button>` : "";
  return `<section class="offnow" id="s-off" aria-label="할인·쿠폰"><p class="cardh">할인·쿠폰 <span class="ost ${st[0]}">${st[1]}</span></p>${cond}${cp}${act}</section>`;
}
const propDone = (m) => (m.prop && m.prop.ans ? `<p class="propdone">구청 할인 제안 ${m.prop.ans === "y" ? `받음 · ${hrT(m.prop.h)} 할인 시작` : "안 받음"}</p>` : "");
// 밤(영업 중): 다음 시각 동네 예보 한 줄은 오늘 합계 아래(지금 할 일이 아니라서, #63 점검 10), 밤에 1시간마다 다시 예보한 값이 낮 12시 예보와 3%p 넘게 다르면 바뀐 것을 함께(손님 첫 화면·서울시 화면과 같은 규칙)
// 「AI가 방금 한 일」 띠(app/aistrip.js): 이 화면에서 실제로 돈 AI만
//   자리: 18시 준비 때는 맨 위(오늘 할인을 고르는 까닭), 밤(영업 중)에는 계산대 QR·세 단추 아래(밤에 사장님이 바로 할 일이 먼저, #63 점검 3)
//   붐빔 예보 AI는 저장된 AI 예보일 때만(실시간 밤 예보는 지난 4주 같은 요일 변화로 센 규칙, #38), Claude는 혜택 문구가 왔을 때만(꺼져 있으면 문구 없음)
function aiNow(m) {
  const P = m.prep, xs = [];
  if (P) {
    if (P.src !== "rt" && P.max) xs.push({ k: "busy", did: `낮 12시에 오늘 밤 ${P.area} 시각별 붐빔을 예보, 가장 많을 때 ${sign(P.max.p)}(${P.h.filter((h, j) => P.n[j] === P.max.p).join("·")}시)` });
    const A = aheadTop(P);
    if (A) xs.push({ k: "busy", did: `같은 때 앞으로 사흘 밤도 예보, ${A.top.p > 10 ? `${A.lab(A.top)} 밤이 가장 붐빔(${sign(A.top.p)})` : "사흘 모두 보통 이하"}` });
    const pitch = P.pitch || (P.plan !== "y" ? S.pitch : null);
    if (pitch && pitch.ko) xs.push({ k: "claude", did: "손님 앱에 보일 할인 안내 문구를 5개 말로 씀" });
  } else {
    const F = S.fc, i = F ? F.h.indexOf(m.clock) + 1 : 0;
    if (F && F.src !== "rt" && i > 0 && i < F.h.length) {
      const r = F.r[i], n = F.n[i], p = r ?? n;
      if (p != null) xs.push({ k: "busy", did: `${hr(m.clock)}에 ${hr(F.h[i])} 이 동네 평소보다 ${sign(p)} 예보${r != null && n != null && Math.abs(r - n) >= 3 ? `, 낮 12시 예보 ${sign(n)}에서 고침` : ""}` });
    }
  }
  return aiStrip(xs);
}
// 머리줄 아래 한 줄 예보 띠(높이 고정, 시각이 바뀌어도 아래 세 단추 자리가 안 움직임): 1시간 뒤 예보, 누르면 오늘 밤 예보 칸으로
function fcStrip(m) {
  const F = S.fc, i = F ? F.h.indexOf(m.clock) + 1 : 0;
  if (!F || i < 1 || i >= F.h.length) return `<div class="fband0" aria-hidden="true"></div>`;
  const p = F.r?.[i] ?? F.n?.[i];
  if (p == null) return `<div class="fband0" aria-hidden="true"></div>`;
  return `<button class="fband" data-act="go" data-to="s-fc">${F.src === "rt" ? "" : `<span class="aim">AI</span>`}<span class="ft">${hr(F.h[i])} 예보 <b>평소보다 ${sign(p)}</b> · ${level(p).name}</span><span class="fa" aria-hidden="true">›</span></button>`;
}
// 바로 가기 탭(배민사장님 앱 위 탭처럼): 폰 한 화면에 다 안 들어가 눌러서 그 칸으로, 문의는 답 기다리는 수
function jumpBar(m) {
  const w = (m.dm || []).filter((x) => x.wait).length;
  const L = [["s-fc", "오늘 예보"], ["s-qr", "계산대 QR"], ["s-come", "방문 예정"], ["s-today", "오늘 실적"], ["s-off", "할인·쿠폰"], ["s-dm", w ? `문의 <em>${w}</em>` : "문의"]];
  return `<nav class="jump" aria-label="바로 가기">${L.map(([id, t]) => `<button data-act="go" data-to="${id}">${t}</button>`).join("")}</nav>`;
}
// 오늘 밤 예보(맨 위, 12/17 「오늘 예보에 대한 정보가 없는데?」): 지금 이 동네 붐빔 한 문장 → 1시간 뒤 예보와 AI가 다시 예보한 것 → 남은 시간 시간표(펼치기)
//   숫자는 서버 예보 그대로(지금 시각은 실제 a, 1시간 뒤는 AI가 지금 다시 낸 예보 r, 그 뒤는 낮 12시 예보 n), 지어낸 값 없음
function tonight(m) {
  const F = S.fc, i = F ? F.h.indexOf(m.clock) : -1;
  if (!F || i < 0) return "";
  const now = F.a?.[i] ?? F.r?.[i] ?? F.n?.[i];
  const L = now == null ? null : level(now);
  const head = !L ? `지금 ${hrT(m.clock)}, 이 동네 예보를 받는 중이에요`
    : L.lv >= 3 ? `지금 ${hrT(m.clock)}, 이 동네는 <span class="nw">평소보다 ${now}%</span> <span class="nw">붐벼요</span>`
    : L.lv === 2 ? `지금 ${hrT(m.clock)}, 이 동네는 <span class="nw">평소와 비슷해요</span>` : `지금 ${hrT(m.clock)}, 이 동네는 <span class="nw">평소보다 ${-now}%</span> <span class="nw">한산해요</span>`;
  const rest = F.h.slice(i + 1).map((h, k) => { const j = i + 1 + k; return { h, p: k === 0 ? (F.r?.[j] ?? F.n?.[j]) : F.n?.[j] }; });
  const rows = [];
  for (const x of rest) {
    const lv = x.p == null ? 0 : level(x.p).lv, last = rows[rows.length - 1];
    if (last && (last.lv === lv || lv === 0)) { last.hs.push(x.h); if (x.p != null) last.ps.push(x.p); }
    else rows.push({ lv, hs: [x.h], ps: x.p == null ? [] : [x.p] });
  }
  const pc = (ps) => { if (!ps.length) return ""; const a = Math.min(...ps), b = Math.max(...ps); return `평소보다 ${a === b ? sign(a) : `${sign(a)}~${sign(b)}`}`; };
  const ai = F.src === "rt" ? "" : "AI ";
  const tt = rows.length ? `<button class="ttb" data-act="tt" aria-expanded="${S.tt}">${S.tt ? "남은 시간 예보 접기" : `남은 시간 예보 보기 · ${hrsT(rest.map((x) => x.h))}`}</button>
    ${S.tt ? `<ol class="fct">${rows.map((r) => `<li class="lv${r.lv}"><span class="tr1"><span class="tt">${hrsT(r.hs)}</span><b class="tw">${TT_W[r.lv]}</b></span><span class="td">${TT_DO[r.lv]}</span>${r.ps.length ? `<small class="tp">${pc(r.ps)}</small>` : ""}</li>`).join("")}</ol>
    <p class="fcl">${hrT(rest[0].h)}는 ${hrT(m.clock)}에 다시 낸 ${ai}예보, 그 뒤는 낮 12시 ${ai}예보 · 자료: 서울 생활인구</p>` : ""}` : "";
  return `<section class="tn" id="s-fc" aria-label="오늘 밤 예보">
    <p class="tnk">오늘 밤 예보 · ${esc(dayOf(F.night, F.w))}</p>
    <p class="tnh">${head}</p>
    ${fcNow(m)}
    ${tt}
  </section>`;
}
// 손님 문의함(캐치테이블 웨이팅·네이버 톡톡 사장님 화면처럼 목록): 아래 판은 답 기다리는 하나만 보여 줘 지난 문의를 볼 곳이 없었음
function inbox(m) {
  const last = (c) => c.msgs[c.msgs.length - 1]?.ms || 0;
  const L = (m.dm || []).filter((x) => x.msgs?.length).sort((a, b) => last(b) - last(a)), w = L.filter((x) => x.wait).length;
  const li = (c) => {
    const g = [...c.msgs].reverse().find((x) => x.who !== "o"), o = [...c.msgs].reverse().find((x) => x.who === "o");
    return `<li><p class="ih"><b>손님 ${c.people}명${c.lang !== "ko" ? ` · ${LANG_KO[c.lang]}` : ""}</b><span class="ist${c.wait ? " w" : ""}">${c.wait ? "답 기다림" : "답함"}</span></p>
      ${g ? `<p class="ib">${esc(dmText("ko", g.k, g.p))}</p>` : ""}${o && !c.wait ? `<p class="ia">내 답: ${esc(dmText("ko", o.k, o.p))}</p>` : ""}
      <p class="it">${g && g.k === "hold" ? "방문 예약 요청" : "문의"} · ${agoT(m.now - last(c))}</p></li>`;
  };
  // 받은 문의가 없으면 「0건」 대신 예시 두 건(맨 아래 「시연용 예시」 한 줄에 포함)(정해진 질문·답 틀 그대로, 외국어 손님 한 팀), 실제 문의가 오면 바로 실제 목록
  if (!L.length) {
    const ex = [{ people: 2, lang: "en", q: ["seat", { n: 2 }], a: m.status === "만석" ? ["waitShort", { m: 20 }] : ["seatYes", { n: 2, m: 10 }] },
      canCp(m) ? { people: 4, lang: "ko", q: ["deal", {}], a: ["dealYes", {}] } : { people: 4, lang: "ko", q: ["card", {}], a: ["cardYes", {}] }];
    return `<section class="inbox" id="s-dm" aria-label="손님 문의"><p class="cardh">손님 문의 <span>${ex.length}건</span></p>
    <ul>${ex.map((x) => `<li><p class="ih"><b>손님 ${x.people}명${x.lang !== "ko" ? ` · ${LANG_KO[x.lang]}` : ""}</b><span class="ist">답함</span></p>
      <p class="ib">${esc(dmText("ko", ...x.q))}</p><p class="ia">내 답: ${esc(dmText("ko", ...x.a))}</p></li>`).join("")}</ul></section>`;
  }
  return `<section class="inbox" id="s-dm" aria-label="손님 문의"><p class="cardh">손님 문의 <span>${L.length}건${w ? ` · 답 기다림 ${w}` : ""}</span></p>
    <ul>${L.slice(0, 5).map(li).join("")}</ul></section>`;
}
function fcNow(m) {
  const F = S.fc, i = F ? F.h.indexOf(m.clock) + 1 : 0;
  if (!F || i < 1 || i >= F.h.length) return "";
  const r = F.r[i], n = F.n[i], p = r ?? n;
  if (p == null) return "";
  const chg = r != null && n != null && Math.abs(r - n) >= 3, ai = F.src === "rt" ? "" : "AI "; // 실시간 밤 예보는 AI 모델이 아니라 지난 4주 같은 요일 변화로 계산(#38)
  // 「AI 방금 한 일」 띠는 뜻이 안 읽혀(12/17) 이 줄 하나로: 무엇을(1시간 뒤 몇 %) · 누가 언제(AI가 지금 시각에 다시 예보) · 무엇이 바뀜(낮 12시 예보보다 늘어남)
  const who = F.src === "rt" ? "" : `<span class="aim">AI</span> `;
  return `<div class="fcnow"><p><b>1시간 뒤 ${hrT(F.h[i])} 이 동네 생활인구 <span class="nw">평소보다 ${sign(p)}</span></b></p><p>${who}${r != null ? `<span class="nw">${hr(m.clock)}에 다시 예보,</span> ` : ""}${chg ? `<span class="nw">낮 12시 ${ai}예보(${sign(n)})보다</span> <span class="nw">${r > n ? "늘었어요" : "줄었어요"}</span>` : r != null ? `<span class="nw">낮 12시 예보와</span> <span class="nw">비슷해요</span>` : `낮 12시 ${ai}예보`}</p></div>`;
}

// ---------- 아래에서 올라오는 판(가끔 오는 물음 하나, 위 칸 자리를 밀지 않음) ----------
let dockHtml = null, dockKind = "";
function paintDock() {
  const m = S.me;
  let h = "", kind = "";
  if (m && !S.gone) {
    const sheet = dmSheet(m) || propSheet(m) || fullSheet(m);
    kind = sheet ? sheet.slice(0, 40) : "";
    h = (S.link === "poll" ? `<p class="toast">연결이 느려요, 10초마다 다시 불러와요</p>` : "") + (S.err ? `<p class="toast err" role="alert">${esc(S.err)}</p>` : "")
      + (sheet ? sheet.replace("<section class=\"", `<section class="${kind !== dockKind ? "rise " : ""}`) : "");
  }
  if (h !== dockHtml) { dockHtml = h; $dock.innerHTML = h; $dock.querySelectorAll(".kth").forEach((k) => { k.scrollTop = k.scrollHeight; }); } // 대화는 맨 아래(새 말)부터 보이게
  dockKind = kind;
  $app.style.paddingBottom = $dock.offsetHeight ? $dock.offsetHeight + 12 + "px" : "";
}
// 손님 질문(A안 12/15, 손님 앱과 같은 「밤예보 대화」 모양): 손님 말풍선(한국어 + 외국어 손님은 원문 작게) → AI 추천 답변 3개(첫 추천은 달빛 단추, 까닭 한 줄),
//   한 번 누르면 그 틀이 손님 앱에 손님 말로 감(사장님은 글을 쓰지 않음), 기다리는 질문이 여럿이면 오래 기다린 것부터 하나씩
const LANG_KO = { ko: "한국어", en: "영어", th: "태국어", ja: "일본어", zh: "중국어" };
const agoT = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? "방금" : `${Math.floor(s / 60)}분 전`; };
// 말풍선 하나(사장님 답은 오른쪽, 손님 말은 왼쪽 + 외국어 손님은 원문 작게)
const dmBub = (c, fl) => (x) => x.who === "o"
    ? `<div class="kr me"><p class="kb">${esc(dmText("ko", x.k, x.p))}</p></div>`
    : `<div class="kr"><span class="kav" aria-hidden="true">${I.users}</span><div><p class="kn">손님 ${c.people}명${fl ? ` · ${LANG_KO[c.lang]}` : ""}</p><p class="kb">${esc(dmText("ko", x.k, x.p))}</p>${fl ? `<p class="korig" lang="${esc(c.lang)}">${esc(dmText(c.lang, x.k, x.p, vIn))}</p>` : ""}</div></div>`;
// 둘러보기 「가게에 문의하기」 단계(body data-tf="dm")에서 답을 다 보낸 뒤: 판이 닫혀 사장님 폰이 비지 않게 마지막 대화를 그대로 보여 줌(단추 없음, 12/17 점검 8)
function dmLast(m) {
  const last = (c) => c.msgs[c.msgs.length - 1]?.ms || 0;
  const c = (m.dm || []).filter((x) => x.msgs?.length).sort((a, b) => last(b) - last(a))[0];
  if (!c) return "";
  const g = [...c.msgs].reverse().find((x) => x.who !== "o");
  return `<section class="dmo" data-t="${esc(c.ticket)}done" aria-label="손님 질문">
    <p class="dk"><b>${g && g.k === "hold" ? "방문 예약 요청" : "손님 질문"}</b><span>${agoT(m.now - last(c))}</span></p>
    <div class="kth">${c.msgs.slice(-4).map(dmBub(c, c.lang !== "ko")).join("")}</div>
  </section>`;
}
function dmSheet(m) {
  const all = (m.dm || []).filter((x) => x.wait);
  if (!all.length) return document.body.dataset.tf === "dm" ? dmLast(m) : "";
  const c = all[0], w = c.wait, msg = c.msgs.find((x) => x.n === w.n), dis = S.busy ? "disabled" : "";
  const prev = c.msgs.filter((x) => x.n < w.n).slice(-2);
  const fl = c.lang !== "ko";
  const bub = dmBub(c, fl);
  return `<section class="dmo" data-t="${esc(c.ticket)}${w.n}" aria-label="손님 질문">
    <p class="dk"><b>${w.k === "hold" ? "방문 예약 요청" : "손님 질문"}</b><span>${agoT(m.now - w.ms)}${all.length > 1 ? ` · 기다리는 질문 ${all.length}개` : ""}</span></p>
    <div class="kth">${prev.map(bub).join("")}${bub(msg)}</div>
    <p class="dsug"><span class="aim">AI</span>추천 답변 · 한 번 누르면 ${fl ? `${LANG_KO[c.lang]}로 바뀌어` : "바로"} 가요</p>
    <div class="dans">${c.sug.map((a, i) => `<button data-act="dmr" data-t="${esc(c.ticket)}" data-i="${i}" ${dis}><b>${esc(dmText("ko", a.k, a.p))}</b><small>${a.ai ? `<span class="aim">AI 예보</span>` : ""}${esc(a.why)}</small></button>`).join("")}</div>
  </section>`;
}
// 구청 제안(서울시 화면에서 보냄): 할인은 가게 몫이라고 밝힘(5회차 심사 보는 사람: 「구청 제안」이라 구청이 보태는 줄 앎), 낮에 정한 규칙대로(#46)
const pctT = (p) => (p > 0 ? `평소보다 +${p}%` : p < 0 ? `평소보다 −${-p}%` : "평소와 비슷");
function propSheet(m) {
  const p = m.prop;
  if (!p || p.ans) return "";
  const H = S.hold && S.hold.kind === "prop" ? S.hold : null, dis = S.busy || S.hold ? "disabled" : "";
  return `<section class="prop" aria-label="구청 할인 제안">
    <p class="pk"><span>구청 할인 제안 · 낮에 정한 규칙대로</span> <span id="ptt"></span></p>
    <p class="ph">${hrT(p.h)}에도 골목 할인을 할까요?</p>
    <p class="pw">이 동네 ${hrT(p.h)} 생활인구 ${pctT(p.pct)}${p.offer ? ` · 할인 1인 최대 ${won(p.offer)}은 가게 부담이에요` : ""}</p>
    ${H ? holdUi(H) : `<div class="pb"><button class="main" data-act="ans" data-y="1" ${dis}>받기</button><button data-act="ans" data-y="0" ${dis}>안 받기</button></div>`}
  </section>`;
}
// 만석 30분 뒤 한 번 물음(설계서 8-3), 30분은 방 시계로 셈(시연에서 22시→23시로 넘기면 바로 옴, 서버 fullView)
function fullSheet(m) {
  const f = m.full;
  if (!f || !f.due || m.status !== "만석") return "";
  const dis = S.busy ? "disabled" : "";
  return `<section class="ask" aria-label="만석 다시 묻기"><p class="ah">아직 만석인가요?</p><p class="aw">${esc(f.at)}에 만석으로 바꾼 뒤 추천에서 빠져 있어요</p>
    <div class="ab"><button data-act="still" ${dis}>아직 만석</button><button data-act="free" ${dis}>빈자리 생김</button></div></section>`;
}

// ---------- 18시 준비 ----------
// 낮 12시 예보: 판단 먼저(장보기·일손 한마디), 띠 막대 높이는 %에 맞춤(모두 「평소」 색이라도 많은 시각이 보이게, #63 점검 15), 빈 시각(18시 제안 시각)은 띠에 표시
// 오늘 밤 시간표(12/15 기획자 지시): 막대 9칸 대신
//   붐빔 정도가 같고 이어진 시각을 한 줄로 묶어 「몇 시~몇 시 · 동네 사람 쉬운 말 · 할 일」, % 숫자는 작게, 우리 가게 한산한 시간대는 따로 한 줄(할인으로 손님 모으기)
const TT_W = { 0: "자료 없음", 1: "여유 있어요", 2: "보통이에요", 3: "약간 붐벼요", 4: "붐벼요" };
const TT_DO = { 0: "", 1: "재료·일손 줄여도 돼요", 2: "재료·일손 평소대로", 3: "재료 넉넉히", 4: "재료 넉넉히, 일손 한 명 더" };
function ttRows(P) {
  const o = P.offer, on = (h) => !!(o && o.hours.includes(h)), out = [];
  P.h.forEach((h, j) => {
    const p = P.n[j], lv = p == null ? 0 : level(p).lv, last = out[out.length - 1];
    // 같은 붐빔·이어진 시각은 한 줄, 우리 가게 한산한 시간대는 붐빔이 달라도 한 줄(가장 붐빈 말), 자료 없는 시각은 앞 줄에 붙임
    if (last && last.on === on(h) && (last.lv === lv || last.on || lv === 0)) { last.hs.push(h); if (p != null) { last.ps.push(p); last.lv = Math.max(last.lv, lv); } }
    else out.push({ lv, on: on(h), hs: [h], ps: p == null ? [] : [p] });
  });
  return out;
}
function fcBlock(P) {
  const o = P.offer, mx = P.max, us = esc(usualOf(P)); // 평소 금요일(9월 11일) · 평소 금·토 밤(실시간 밤)
  const head = mx.p > 10 ? `오늘 밤 ${us}보다 붐벼요, 재료·일손을 넉넉히 준비하세요` : mx.p >= -10 ? `오늘 밤은 ${us} 수준이에요, 재료·일손은 평소대로` : `오늘 밤 ${us}보다 여유 있어요, 재료·일손을 줄여도 돼요`;
  const top = P.h.filter((h, j) => P.n[j] === mx.p).join("·");
  // 작은 % 줄(12/15 처음 보는 AI 「평소만큼이라면서 +7%」 헷갈림): 평소 범위(위아래 10% 안)는 「비슷」, 넘으면 「많음·적음」을 말로
  const pc = (ps, lv) => { if (!ps.length) return ""; const a = Math.min(...ps), b = Math.max(...ps), f = (x) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x), r = a === b ? f(a) : `${f(a)}~${f(b)}`;
    return lv === 2 ? `${us}과 비슷(${r}%)` : lv >= 3 ? `${us}보다 ${r}% 많음` : `${us}보다 ${a === b ? -a : `${-b}~${-a}`}% 적음`; };
  const rows = ttRows(P).map((r) => `<li class="lv${r.lv}${r.on ? " on" : ""}"><span class="tr1"><span class="tt">${hrsT(r.hs)}</span><b class="tw">${TT_W[r.lv]}</b></span><span class="td">${r.on ? `<em class="vac">우리 가게 한산한 시간대</em> · 할인으로 손님 모으기` : TT_DO[r.lv]}</span>${r.ps.length ? `<small class="tp">${pc(r.ps, r.lv)}</small>` : ""}</li>`).join("");
  const fk = `낮 12시 ${P.src === "rt" ? "" : "AI "}예보`; // 실시간 밤은 낮 12시 실제 × 지난 4주 같은 요일 변화라 AI 모델 아님(#38)
  return `<section class="fc" aria-label="${fk}">
    <p class="fck">${fk} · ${esc(dayOf(P.night, P.w))}</p>
    <p class="fch">${head}</p>
    <p class="fcs">${esc(P.area)} 가장 많을 때 ${sign(mx.p)} (${top}시)</p>
    <p class="fct-h">오늘 밤 시간표 · 이 동네에 오가는 사람</p>
    <ol class="fct">${rows}</ol>
    <p class="fcl">${P.src === "rt" ? "자료: 서울 열린데이터광장 서울시 실시간 도시데이터 인구(낮 12시 값 × 생활인구 지난 4주 같은 요일 시각별 변화)" : "자료: 서울 열린데이터광장 서울 생활인구"}</p>
  </section>`;
}
// 오늘 밤 근처 행사(AI 조사, src/scan.js): 실시간 밤(지금 실제·어젯밤)에만, 그 밤·이 가게 번화가 행사를 큰 것부터 3줄
//   시연 밤(9월 11일 다시 보기)은 날짜가 달라 붙이지 않음, 같은 밤은 10분에 한 번만 다시 읽음(받으면 다시 그림)
const SC = { night: "", ev: null, eff: null, at: 0 };
function scanFor(night) {
  if (SC.night === night && Date.now() - SC.at < 600e3) return;
  SC.night = night; SC.at = Date.now();
  fetch("/api/live/scan?day=" + encodeURIComponent(night), { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (SC.night !== night || !d) return; SC.ev = Array.isArray(d.events) ? d.events : []; SC.eff = d.effect || null; if (S.me) render(); })
    .catch(() => {});
}
const EV_RANK = { 큰: 0, 중간: 1, 작은: 2 };
function evBlock(P) {
  if (P.src !== "rt" || !/^\d{4}-\d{2}-\d{2}$/.test(P.night || "")) return "";
  scanFor(P.night);
  const seen = new Set(), E = (SC.night === P.night && SC.ev ? SC.ev : []).filter((e) => e.area === P.area && e.date === P.night && !seen.has(e.name) && seen.add(e.name));
  if (!E.length) return "";
  const L = [...E].sort((a, b) => (EV_RANK[a.size] ?? 3) - (EV_RANK[b.size] ?? 3)).slice(0, 3);
  const big = E.some((e) => e.size === "큰"), ef = SC.eff && SC.eff.큰 && Number.isFinite(SC.eff.큰.chg) && SC.eff.큰.chg > 0 ? SC.eff.큰.chg : null;
  const head = big ? `오늘 밤 근처에 큰 행사가 있어요, 손님 맞을 준비를 넉넉히` : `오늘 밤 근처에서 행사 ${E.length}개가 열려요`;
  return `<section class="fc evs" aria-label="오늘 밤 근처 행사, AI 조사">
    <p class="fck"><span class="aim" title="AI가 웹에서 찾음">AI</span> 오늘 밤 근처 행사 · AI가 웹에서 찾음</p>
    <p class="fch">${esc(head)}</p>
    <ul class="evl">${L.map((e) => `<li><b>${esc(e.name)}</b><span>${esc([e.start, e.venue, e.size ? `${e.size} 행사` : ""].filter(Boolean).join(" · "))}</span></li>`).join("")}</ul>
    ${E.length > L.length ? `<p class="fcl">그 밖 ${E.length - L.length}개 · 실시간 예보 현황에서 모두 봐요</p>` : ""}
    ${big && ef ? `<p class="fcl">큰 행사로 일대 혼잡 예상, 낮 12시 예보에 평소보다 +${Math.round(ef * 10) / 10}% 반영</p>` : ""}
  </section>`;
}
// 앞으로 사흘 AI 예보(기획자 12/14 지시): 그날 낮 12시에 1·2·3일 뒤 밤을 예보(저장된 AI 예보가 있는 시연 밤만, 실시간 밤은 없음)
//   하루에 한 줄: 언제 · 붐빔 단계 · 가장 많을 때 %, 맨 위 한 문장은 가장 붐빌 밤(장보기·일손 미리), 성적 줄은 최종 시험 숫자(있을 때만)
const DAYK = { 1: "내일", 2: "모레", 3: "사흘 뒤" };
function aheadTop(P) {
  const A = P.ahead;
  if (!A || !A.d || !A.d.length) return null;
  const rows = A.d.map((x) => {
    const j = x.n.reduce((k, v, i) => (v != null && (x.n[k] == null || v > x.n[k]) ? i : k), 0);
    return { ...x, p: x.n[j], ph: P.h[j] };
  }).filter((x) => x.p != null);
  if (!rows.length) return null;
  const top = rows.reduce((t, x) => (x.p > t.p ? x : t), rows[0]);
  return { rows, top, acc: A.acc, lab: (x) => `${DAYK[x.k] || x.k + "일 뒤"} ${dayOf(x.night, x.w)}` };
}
function aheadBlock(P) {
  const A = aheadTop(P);
  if (!A) return "";
  const { rows, top } = A, low = rows.filter((x) => x.p < -10);
  const head = top.p > 10 ? `${A.lab(top)} 밤이 가장 붐벼요, 재료·일손을 미리 챙기세요`
    : low.length ? `사흘 모두 평소 이하예요, ${DAYK[low[0].k]}은 재료를 줄여도 돼요` : "앞으로 사흘은 보통이에요";
  const li = rows.map((x) => { const L = level(x.p); return `<li><span class="ad"><b>${DAYK[x.k] || x.k + "일 뒤"}</b><span>${esc(dayOf(x.night, x.w))}</span></span><span class="al"><i class="b lv${L.lv}"></i>${L.name}</span><span class="ap">${sign(x.p)}<small>${hrT(x.ph)}</small></span></li>`; }).join("");
  return `<section class="fc ahd" aria-label="앞으로 사흘 AI 예보">
    <p class="fck">앞으로 사흘 AI 예보 · 오늘 낮 12시에 냄</p>
    <p class="fch">${esc(head)}</p>
    <ol class="ahl">${li}</ol>
    <p class="fcl">숫자: ${esc(P.area)} 생활인구가 평소 같은 요일보다 가장 많을 때 몇 % 많은지</p>
    ${A.acc && A.acc.line ? `<p class="fcl">${esc(A.acc.line)}</p>` : ""}
  </section>`;
}
// 빈 시각의 까닭을 숫자 하나로(띠 색이 모두 「평소」면 왜 비는지 그림으로 안 보임): 동네 사람은 평소 이상인데 우리 가게는 대개 빔, #69 아이콘 줄 아래 작은 줄
function whySub(P) {
  const o = P.offer, ns = o.hours.map((h) => P.n[P.h.indexOf(h)]).filter((x) => x != null), hi = ns.length ? Math.max(...ns) : 0;
  return hi > 0 ? `동네는 ${esc(usualOf(P))}보다 최대 ${hi}% 붐비는데, 우리 가게는 보통 비어요` : `동네는 ${esc(usualOf(P))}만큼인데, 우리 가게는 보통 비어요`;
}
// 지금 고른 값(고치기 중이면 그 값, 올린 뒤 바꾸기면 올린 값, 아니면 제안 값)
function vals(m) {
  const P = m.prep, o = P.offer;
  if (S.edit) return S.edit;
  if (P.plan === "y" && P.now) return { per: P.now.per, rate: P.now.rate };
  return { per: o.per, rate: o.rate };
}
// 남은 초는 paintHold가 채움(판을 다시 그려도 글이 안 바뀌어 아래 판이 다시 올라오지 않게)
const holdUi = (H) => `<div class="hold" role="status"><p>${esc(H.label)} · <span id="holdt"></span></p><i class="hb" aria-hidden="true"><i id="holdbar"></i></i></div>
    <div class="pb"><button class="main" data-act="unhold">되돌리기</button></div>`;
// 18시 제안: 화면에서 유일한 색 칸, 까닭 · 질문 · 돈 · 단추 네 줄(규칙은 「고치기」를 열면), 고른 뒤엔 한 줄 + 바꾸기
function offerBlock(m) {
  const P = m.prep, o = P.offer, H = S.hold && S.hold.kind === "plan" ? S.hold : null;
  if (P.plan && !S.redo && !H) {
    const n = P.now, sum = P.plan === "y" && n ? `<b>오늘 할인 등록함</b>${hrsT(n.hours)} · 결제 금액의 ${n.rate}% 할인 (1인 최대 ${won(n.per)}) · 쿠폰 ${n.n}장${P.cap ? ` · 손님 앱에 예약 자리 ${P.cap}석 열림` : ""}${bookLine(m)}` : `<b>오늘은 할인 안 함</b>`;
    return `<div class="plandone"><p>${sum}</p>${o ? `<button class="redo" data-act="redo" ${S.busy || S.hold ? "disabled" : ""}>바꾸기</button>` : ""}</div>${P.plan === "y" && n ? preview(m, n.per, n.rate) : ""}`;
  }
  if (!o) return `<p class="nooffer">오늘 할인 제안 없음</p>`;
  const { per, rate } = vals(m), dis = S.busy || S.hold ? "disabled" : "";
  const chips = (k, list, cur, f) => `<div class="row" role="group" aria-label="${k}">${list.map((x) => `<button data-act="pick" data-k="${k}" data-x="${x}" aria-pressed="${cur === x}" ${dis}>${f(x)}</button>`).join("")}</div>`;
  const act = H ? holdUi(H)
    : S.edit ? `<div class="chips"><p class="cl">할인율 (결제 금액의 몇 %)</p>${chips("rate", PLAN_RATE, rate, (x) => x + "%")}<p class="cl">1인 최대 할인</p>${chips("per", PLAN_PER, per, won)}
        <p class="pw">결제 금액의 ${rate}%를 할인하되 1인 ${won(per)}까지 · 쿠폰 ${o.n}장(1장에 한 팀) · 쓰인 쿠폰마다 중개 수수료 ${won(m.fee || 1000)}(가게 부담, 달마다 모아 청구)</p></div>
      <div class="pb two"><button class="main" data-act="up" ${dis}>이대로 등록</button><button data-act="noedit" ${dis}>닫기</button></div>`
    : `<div class="pb"><button class="main" data-act="up" ${dis}>할인 등록</button></div>
      <div class="pb two"><button data-act="edit" ${dis}>고치기</button><button data-act="skip" ${dis}>오늘은 안 함</button></div>`;
  // #69 기획자 고름 나: 흰 카드, 질문 한 줄 크게 → 아이콘 줄(까닭 예보 → 예상 빈자리·미리 잡기 → 돈 → 쿠폰, 12/18 이야기 순서) → 할인 등록 단추
  const irow = (ic, b, sp) => `<div class="ir"><span class="ic">${ic}</span><span class="tx"><b>${b}</b>${sp ? `<span>${sp}</span>` : ""}</span></div>`;
  const bill = m.price ? m.price * 4 : 0;
  return `<section class="prop offer wh" aria-label="18시 할인 제안">
    <p class="olab">오늘 밤 제안</p>
    <p class="ph">${hrsT(o.hours)},<br>결제 금액의 ${rate}% 할인할까요?</p>
    <p class="psub">1인 최대 ${won(per)}</p>
    <div class="irs">
      ${irow(I.spark, whySub(P), `낮 12시 ${P.src === "rt" ? "" : "AI "}예보, 아래 시간표에서 시각별로 봐요`)}
      ${P.cap ? irow(I.users, `${hrsT(o.hours)} 예상 빈자리 ${P.cap}석`, "할인을 등록하면 손님이 이 자리를 손님 앱에서 예약해요(평소 이 시간 빈자리, 예시)") : ""}
      ${bill ? irow(I.users, `4명 ${won(bill)}이면 ${won(discount(4, per, bill, rate))} 할인`, `쓰인 쿠폰 1장에 중개 수수료 ${won(m.fee || 1000)}(가게 부담)`) : ""}
      ${irow(I.tk, `쿠폰 ${o.n}장`, `${hrsT(o.hours).split("~")[1]}에 자동으로 끝나요`)}
    </div>
    ${act}
  </section>${preview(m, per, rate)}`;
}
// 손님 앱 미리 보기: 손님 코스 카드의 할인 줄과 같은 말(5개 언어 번역표), 그 아래 AI 문구 한 줄
//   다섯 말 칩을 늘 보이고 누른 말 하나로 보여 줌(「번역 보기」를 눌러야 보이던 것, #63 점검 9)
function preview(m, per, rate) {
  const P = m.prep, pitch = P.pitch || (P.plan !== "y" ? S.pitch : null), l = S.pl;
  const nm = vIn(l, m.name), line = pitch?.[l] ? `<span class="pt"><span class="aim" title="AI가 쓴 문장">AI</span> ${esc(pitch[l])}</span>`
    : S.wait ? `<span class="pt" role="status"><i class="spin" aria-hidden="true"></i>AI가 문구를 쓰는 중</span>` : "";
  return `<section class="pv" aria-label="손님 앱 미리 보기"><p class="pvh">손님 앱 미리 보기</p>
    <div class="lcs" role="group" aria-label="손님 말">${LANGS.map(([c, x]) => `<button class="lc" data-act="pl" data-l="${c}" lang="${c}" aria-pressed="${l === c}">${x}</button>`).join("")}</div>
    <div class="vc vcp">${phBox()}<div class="vr" lang="${l}"><b class="vn">${esc(nm)}</b>${nm !== m.name ? `<span class="vk" lang="ko">${esc(m.name)}</span>` : ""}
      <span class="vd">${esc(tIn(l, "deal")(rate))}</span><span class="vcap">${esc(tIn(l, "cap")(wonIn(l, per)))}</span>${line}</div></div></section>`;
}
// 가게 사진(12/18): 시범 서비스라 예시 사진을 쓰고, 「사진 바꾸기」로 고른 사진은 이 화면에서만 바로 바뀜(서버에 올리지 않음, 실제 서비스에서는 가게·메뉴 사진 등록)
function phBox() {
  const p = S.myPic || (shopPic(SHOP)?.pic ? `/img/${shopPic(SHOP).pic}.jpg` : "");
  return `<div class="vph">${p ? `<span class="fp" role="img" aria-label="가게 사진" style="background-image:url('${esc(p)}')"></span>` : ""}<span class="phk">${S.myPic ? "고른 사진" : "예시 사진"}</span><label class="phup">사진 바꾸기<input type="file" accept="image/*" class="phin"></label></div>`;
}
document.addEventListener("change", (e) => {
  const f = e.target.closest?.(".phin")?.files?.[0];
  if (!f || !/^image\//.test(f.type)) return;
  if (S.myPic) URL.revokeObjectURL(S.myPic);
  S.myPic = URL.createObjectURL(f); render();
});
// 혜택 문구는 준비 때 한 번만 부탁(서버가 AI로 만들고 숫자 지킴이를 거친 것만 저장, AI가 꺼져 있으면 문구 없이 할인 줄만)
async function ask(m) {
  const P = m.prep;
  if (!P.offer || P.pitch || S.asked) return;
  S.asked = true; S.wait = true;
  let r = null;
  try {
    const res = await fetch("/api/offer" + (ROOM ? "?r=" + ROOM : ""), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ shop: SHOP, key: KEY }) });
    if (res.ok) r = await res.json();
  } catch { /* 문구 없이 */ }
  S.wait = false; S.pitch = (r && r.pitch) || null;
  render();
}

// ---------- 누른 뒤 3초 되돌리기: 그사이 「되돌리기」를 누르면 아무것도 안 보냄 ----------
let holdT = 0, holdI = 0, lineQ = Promise.resolve();
// 3초가 끝난 것은 줄 세워 누른 차례대로 보냄, 다른 단추 요청이 아직 가는 중이면 끝난 뒤(그냥 버려지지 않게)
const later = (name, body) => { lineQ = lineQ.then(async () => { while (S.busy) await new Promise((r) => setTimeout(r, 300)); await send(name, body); }); };
function hold(kind, name, body, label) {
  clearTimeout(holdT); clearInterval(holdI);
  S.hold = { kind, name, body, label, end: Date.now() + HOLD_MS }; S.err = "";
  holdT = setTimeout(() => {
    const h = S.hold;
    clearInterval(holdI); S.hold = null;
    if (!h) return;
    if (h.kind === "plan") { S.edit = null; S.redo = false; }
    later(h.name, h.body);
  }, HOLD_MS);
  holdI = setInterval(paintHold, 200);
  render();
}
function unhold() { clearTimeout(holdT); clearInterval(holdI); S.hold = null; render(); }
// 3초 사이에 화면을 닫거나 다른 앱으로 가면 기다리지 않고 바로 보냄(되돌리기를 안 눌렀으니 누른 대로, 조용히 취소되지 않게)
function flushHold() {
  const h = S.hold;
  if (!h) return;
  clearTimeout(holdT); clearInterval(holdI); S.hold = null;
  if (h.kind === "plan") { S.edit = null; S.redo = false; }
  api(h.name, { shop: SHOP, key: KEY, ...h.body }, true).then((r) => { if (r.ok && r.data.myShop) { S.me = { ...S.me, ...r.data.myShop }; render(); } });
}
addEventListener("pagehide", flushHold);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushHold(); });
function paintHold() {
  const el = document.getElementById("holdt"), bar = document.getElementById("holdbar");
  if (!S.hold || !el || !bar) return;
  const left = Math.max(0, S.hold.end - Date.now());
  el.textContent = Math.ceil(left / 1000) + "초"; bar.style.width = ((left / HOLD_MS) * 100).toFixed(1) + "%";
}

let pullAt = 0;
function tick() {
  const m = S.me;
  if (!m) return;
  const st = document.getElementById("stt"), pt = document.getElementById("ptt");
  if (st) st.textContent = stLabel(m);
  if (pt && m.prop) pt.textContent = agoOf(m.prop.at);
  // 10분 지난 계산은 「금액이 달라요」를 거둠(서버도 10분 뒤엔 안 받음)
  for (const b of document.querySelectorAll("[data-fixms]")) if (Date.now() + S.off - +b.dataset.fixms > (m.fixMs || 6e5)) b.remove();
  // 번호 바뀔 때가 지났는데 새로 못 읽었으면(한 번 읽기 실패) 2초마다 다시 읽음, 옛 QR이 화면에 남지 않게
  if (!m.prep && conn && m.ends - (Date.now() + S.off) <= 0 && Date.now() - pullAt > 2000) { pullAt = Date.now(); conn.refresh(); }
}
setInterval(tick, 1000);

// ---------- 소리(WebAudio, 녹음 파일 없음): 계산 「띵」 한 번, 이미 쓴·다른 가게 쿠폰 「띵띵」 두 번(#63 점검 7) ----------
let AC = null;
function soundOn() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    AC = AC || new C();
    if (AC.state !== "running") AC.resume().catch(() => {});
    // 아이폰은 누르는 순간 소리를 한 번 내야 열림(소리 없는 짧은 조각)
    const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource();
    s.buffer = b; s.connect(AC.destination); s.start(0);
    S.snd = true;
  } catch { S.snd = false; }
  document.body.dataset.snd = S.snd ? "on" : "off";
}
function tone(n) {
  if (!AC) return;
  try {
    const t0 = AC.currentTime + 0.03;
    for (let i = 0; i < n; i++) {
      const o = AC.createOscillator(), g = AC.createGain(), t = t0 + i * 0.24;
      o.type = "sine"; o.frequency.value = n === 1 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.45);
    }
  } catch { /* 소리 없음 */ }
}
// 몇 번 울렸는지 body에 남김(화면 시험이 소리를 셈)
function ding(n) {
  const d = document.body.dataset;
  d.ding = String((+d.ding || 0) + 1); d.dingN = String(n);
  if (AC && AC.state === "suspended") AC.resume().catch(() => {});
  tone(n);
}

// ---------- 찍힌 순간 ----------
let resT = 0;
function showScan(r, sound = true) {
  S.res = r; S.resLeft = CLOSE_S;
  // 취소를 묻는 판이 떠 있을 때 새 손님이 찍으면 그 판은 닫음(계산대 앞 손님 앱이 먼저, 판이 파랑을 가리지 않게)
  if (sound && S.cx && !S.busy) { S.cx = null; paintCx(); }
  paintRes();
  clearInterval(resT);
  resT = setInterval(() => { S.resLeft--; if (S.resLeft <= 0) closeRes(); else { const b = document.getElementById("rclose"); if (b) b.innerHTML = `다음 손님 <span class="rsec">${S.resLeft}초 뒤 자동으로</span>`; } }, 1000);
  if (!sound) return;
  ding(r.kind === "ok" ? 1 : 2);
  try { navigator.vibrate && navigator.vibrate(r.kind === "ok" ? 200 : [120, 80, 120]); } catch { /* 진동 없음 */ }
}
// 찍힌 시각(시는 시연 시계, 분은 실제, 서버 dt와 같은 규칙)
const hmOf = (r) => r.at || kstClock(S.me?.clock, r.ms || Date.now() + S.off).slice(0, 5);
function paintRes() {
  const r = S.res, m = S.me;
  if (!r) { $layer.innerHTML = ""; return; }
  // 「닫기」는 다음에 무엇이 되는지 말하지 않음 → 「다음 손님」(#63 점검 6)
  const close = `<button class="resclose" data-act="rclose" id="rclose">다음 손님 <span class="rsec">${S.resLeft}초 뒤 자동으로</span></button>`;
  if (r.kind === "ok") {
    // #69 기획자 고름 A 영수증형: 맨 위 「쿠폰 확인됨 · n명 팀」, 큰 숫자는 받을 돈 하나, 그 아래 영수증 세 줄(결제 금액 − 쿠폰 할인 = 받을 돈), 남은 쿠폰·중개 수수료는 칩
    const capped = r.off !== r.people * r.per;
    const how = capped ? `결제 금액의 ${r.rate}%` : `${won(r.per)} × ${r.people}명`;
    const fix = r.cp && !r.voided && Date.now() + S.off - r.ms <= (m?.fixMs || 6e5);
    const left = m?.quota != null ? Math.max(0, m.quota - (r.used ?? m.today.used ?? 1)) : null;
    $layer.innerHTML = `<div class="res ok rcpt" role="alertdialog" aria-label="할인해 주세요"><div class="in">
      <div class="rhd"><b>${esc(m?.name || "")}</b><span><span id="clk">${esc(hmOf(r))}</span> 계산</span></div>
      <div class="resbody">
      <span class="mark">${I.ok}</span><p class="resl">쿠폰 확인됨 · ${r.people}명 팀</p>
      <p class="respay"><b>${won(r.amount - r.off)}</b> <span>받으세요</span></p>
      <div class="rcard">
        <p><span>결제 금액</span><b>${won(r.amount)}</b></p>
        <p><span>쿠폰 할인 <small>(${how})</small></span><b class="minus">−${won(r.off)}</b></p>
        <p class="tot"><span>받을 금액</span><b>${won(r.amount - r.off)}</b></p>
      </div>
      <div class="rchips">${left != null ? `<span>${I.tk || ""}남은 쿠폰 ${left}장</span>` : ""}<span>중개 수수료 ${won(r.fee ?? m?.fee ?? 1000)}(가게 부담)</span></div>
      ${r.demo ? `<p class="rstep">시연 예시 화면, 기록되지 않음</p>` : ""}
      ${r.step ? `<p class="rstep">자리 ${esc(stName(r.step[0]))} → ${esc(stName(r.step[1]))}으로 바꿈${m && m.undo ? ` <button class="resundo" data-act="undo">되돌리기</button>` : ""}</p>` : ""}</div>
      <div class="resbtn col">${close}${fix ? `<button class="resfix" data-act="void" data-code="${esc(r.cp)}">금액이 달라요</button>` : ""}</div></div></div>`;
  } else if (r.kind === "used") {
    $layer.innerHTML = `<div class="res used" role="alertdialog" aria-label="이미 쓴 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.no}</span><p class="resl">할인하지 마세요</p><p class="resbig">이미 쓴<br>쿠폰</p>
      <p class="reshow">${esc(r.usedAt)}에 씀</p><div class="resline"><span id="clk">${esc(hmOf(r))}</span> 찍음</div></div><div class="resbtn">${close}</div></div></div>`;
  } else if (r.kind === "void") {
    // 「금액이 달라요」로 취소한 뒤: 흰 화면, 쿠폰은 안 쓴 것으로 돌아가고 손님이 금액을 다시 넣으면 파랑이 다시 뜸
    $layer.innerHTML = `<div class="res void" role="alertdialog" aria-label="계산 취소함"><div class="in"><div class="resbody">
      <span class="mark">${I.back}</span><p class="resbig">계산 취소함</p>
      <p class="reshow">${r.people}명 ${won(r.amount)}, 할인 ${won(r.off)}</p>
      <p class="reshow">쿠폰은 안 쓴 것으로, 중개 수수료 ${won(m?.fee || 1000)} 빠짐</p>
      <div class="resline"><span class="nw"><span id="clk">${esc(hmOf(r))}</span> 취소,</span> <span class="nw">손님이 금액을 다시 넣으면 다시 뜸</span></div></div><div class="resbtn">${close}</div></div></div>`;
  } else {
    $layer.innerHTML = `<div class="res other" role="alertdialog" aria-label="다른 가게 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.bang}</span><p class="resl">할인하지 마세요</p><p class="resbig">다른 가게<br>쿠폰</p>
      <p class="reshow">${r.mine ? `이 손님 쿠폰은 ${esc(r.mine)}` : "이 손님은 이 가게 쿠폰이 없어요"}</p><div class="resline"><span id="clk">${esc(hmOf(r))}</span> 찍음</div></div><div class="resbtn">${close}</div></div></div>`;
  }
}
function closeRes() { clearInterval(resT); S.res = null; $layer.innerHTML = ""; }

// ---------- 「금액이 달라요」: 10분 안 계산 취소(서버 unpay, 쿠폰은 안 쓴 것으로·할인·중개 수수료·자리 되돌림) ----------
function paintCx() {
  const x = S.cx;
  if (!x) { $modal.innerHTML = ""; return; }
  $modal.innerHTML = `<div class="cxbg" data-act="cxno"></div><section class="cx" role="alertdialog" aria-label="계산 취소">
    <p class="ch">${won(x.amount)} 계산을 취소할까요?</p>
    <p class="cxw">${esc(x.at)} 계산, ${x.people}명, 할인 ${won(x.off)}</p>
    <p class="cxw">취소하면 손님이 폰에서 금액을 다시 넣어요, 쿠폰은 안 쓴 것으로·중개 수수료 ${won(S.me?.fee || 1000)} 빠짐</p>
    ${x.err ? `<p class="cerr" role="alert">${esc(x.err)}</p>` : ""}
    <div class="cb"><button data-act="cxno">닫기</button><button class="del" data-act="cxok" ${S.busy ? "disabled" : ""}>계산 취소</button></div></section>`;
}
async function unpay() {
  const x = S.cx;
  if (!x || S.busy) return;
  S.busy = true; paintCx();
  const r = await api("unpay", { shop: SHOP, key: KEY, code: x.code });
  S.busy = false;
  if (r.ok && r.data.myShop) {
    S.cx = null; paintCx();
    S.me = { ...S.me, ...r.data.myShop };
    render();
    showScan({ kind: "void", ...r.data.voided }, false);
  } else { S.cx = { ...x, err: r.data.error || "다시 눌러 주세요" }; paintCx(); }
}

// ---------- 화면 켜 두기(계산대에 세워 두는 폰) ----------
// 열 때 한 번 조용히 해 보고, 머리줄 단추를 누르면 소리와 함께 다시, 안 되는 폰이면 그 아래에 「폰 설정에서 자동 잠금 끄기」(#63 점검 16)
async function wake(byHand = false) {
  if (byHand) { soundOn(); tone(1); }
  if (!("wakeLock" in navigator)) S.noLock = true;
  else if (!S.lock && !document.hidden) {
    try {
      S.lock = await navigator.wakeLock.request("screen"); S.noLock = false;
      S.lock.addEventListener("release", () => { S.lock = null; if (S.me) render(); });
    } catch { S.lock = null; if (byHand) S.noLock = true; }
  }
  if (S.me) render();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { wake(); if (AC && AC.state === "suspended") AC.resume().catch(() => {}); } });
wake();

// ---------- 누르기 ----------
let errT = 0;
async function send(name, body) {
  if (S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api(name, { shop: SHOP, key: KEY, ...body });
  S.busy = false;
  if (r.ok && r.data.myShop) S.me = { ...S.me, ...r.data.myShop };
  else { S.err = r.data.error || "다시 눌러 주세요"; clearTimeout(errT); errT = setTimeout(() => { S.err = ""; render(); }, 10e3); }
  render();
  if (S.res) paintRes();
}
// 「금액이 달라요」를 누른 계산: 파랑 화면이면 그 찍힘, 목록이면 그 줄
function cxOf(code) {
  const r = S.res, p = (S.me?.paid || []).find((x) => x.code === code);
  if (r && r.kind === "ok" && r.cp === code) return { code, at: r.at, people: r.people, amount: r.amount, off: r.off };
  return p ? { code, at: p.at, people: p.people, amount: p.amount, off: p.off } : null;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!S.snd && !S.gone) soundOn(); // 어느 단추든 처음 누르면 조용히 소리를 엶(머리줄 단추를 안 눌러도 띵이 나게)
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "status") { if (b.dataset.s !== S.me.status) send("status", { status: b.dataset.s }); }
  else if (a === "still") send("status", { status: "만석" });
  else if (a === "free") send("status", { status: "보통" });
  else if (a === "undo") send("undo", {});
  else if (a === "pause") { if (b.dataset.on === "1") hold("pause", "pause", { on: true }, "할인 중지하는 중"); else send("pause", { on: false }); }
  else if (a === "ans") hold("prop", "answer", { yes: b.dataset.y === "1" }, b.dataset.y === "1" ? "받는 중" : "안 받음");
  else if (a === "unhold") unhold();
  else if (a === "up" && S.me.prep) hold("plan", "plan", { yes: true, ...vals(S.me) }, "등록하는 중");
  else if (a === "skip") hold("plan", "plan", { yes: false }, "오늘은 안 함");
  else if (a === "edit" && S.me.prep) { S.edit = { ...vals(S.me) }; render(); }
  else if (a === "noedit") { S.edit = null; render(); }
  else if (a === "pick" && S.edit) { S.edit = { ...S.edit, [b.dataset.k]: +b.dataset.x }; render(); }
  else if (a === "redo") { S.redo = true; render(); }
  else if (a === "pl") { S.pl = b.dataset.l; render(); }
  else if (a === "list") { S.list = !S.list; render(); }
  else if (a === "tt") { S.tt = !S.tt; render(); }
  else if (a === "go") document.getElementById(b.dataset.to)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  else if (a === "void") { const x = cxOf(b.dataset.code); if (x) { S.cx = x; paintCx(); } }
  else if (a === "cxok") unpay();
  else if (a === "cxno") { S.cx = null; paintCx(); }
  else if (a === "wake") wake(true);
  else if (a === "rclose") closeRes();
  else if (a === "demores") { const m = S.me || {}, per = m.offer || 5000, rate = m.rate || 20; showScan({ kind: "ok", demo: true, used: m.today?.used ?? 0, people: 4, per, rate, amount: 68000, off: discount(4, per, 68000, rate), fee: m.fee || 1000, ms: Date.now() + (S.off || 0) }, false); }
  else if (a === "dmr") send("dmr", { ticket: b.dataset.t, i: +b.dataset.i });
});
render();
