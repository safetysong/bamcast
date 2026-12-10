// 사장님 계산대 화면(밝은 판): 손님이 찍는 QR(30초마다 새 번호), 지금 자리 여유·보통·만석, 오는 중, 오늘 쿠폰·수수료
// 손님이 찍고 금액을 넣으면 이 폰에 「8,000원 빼 주세요」 파랑 화면, 이미 쓴 쿠폰은 검정 ✕, 다른 가게 쿠폰은 흰 !
// 주소: /shop?r=방&s=가게&k=가게 열쇠(시연 진행판에서 받음), 로그인 없음
// 18시 준비 때(진행판 「18시 · 사장님 준비」)는 맨 위가 낮 12시 예보 줄 + 19~3시 띠 + 18시 할인 제안(설계서 8-2):
//   할인 금액·장수·빈 시각은 서버가 예보로 셈, AI는 손님 카드에 붙는 문구 한 줄과 번역만(/api/offer), 올리기·오늘은 안 함·구청 제안 답은 누른 뒤 3초 되돌리기
import { Q, ROOM, esc, won, num, kstClock, connect, api, qrSvg, payUrl, hoursLabel, level, discount } from "./ui.js";
import { tIn, wonIn, vIn } from "./i18n.js";
import { dayOf, usualOf } from "./brief.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const SHOP = (Q.get("s") || "").replace(/[^a-z]/g, "").slice(0, 3);
const KEY = (Q.get("k") || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
const STATUS = [["여유", "var(--k1)"], ["보통", "var(--k2)"], ["만석", "var(--k4)"]];
const SHOW_MS = 60e3, CLOSE_S = 60; // 계산 확인 화면 60초(사장님 대역 「밥 푸다 보면 놓쳐」), 닫기 단추와 새 손님이 찍으면 바로 바뀜
const I = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  bang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19.2v.1"/></svg>',
};
const S = { me: null, link: "", lastMs: null, off: 0, err: "", busy: false, lock: null, res: null, resLeft: 0, gone: null,
  hold: null, edit: null, redo: false, tr: false, asked: false, wait: false, pitch: null };
const PLAN_PER = [1000, 2000, 3000], PLAN_RATE = [10, 20, 30], HOLD_MS = 3000;

function gone(h, p) { S.gone = [h, p]; $app.innerHTML = `<div class="gone"><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`; }
if (!SHOP || KEY.length < 8) gone("가게 주소가 필요해요", "시연 진행판에서 받은 사장님 주소로 열어 주세요");

const conn = S.gone ? null : connect({ params: () => ({ s: SHOP, k: KEY }), onSnap, onLink: (s) => { S.link = s; if (S.me) render(); } });

let nextT = 0;
function onSnap(d) {
  if (d.noroom) return gone("없는 방이에요", "시연 방은 연 지 24시간 뒤 지워져요. 방을 새로 열어 주세요.");
  const m = d.myShop;
  if (!m || m.bad) return gone("가게 주소가 맞지 않아요", "시연 진행판에서 받은 사장님 주소로 다시 열어 주세요");
  S.gone = null; S.off = m.now - Date.now(); S.me = m;
  if (d.fc) S.fc = d.fc;
  // 새로 찍힘은 찍힌 때(ms)로 알아봄: 진행판 「처음 상태로」가 찍힌 수(n)를 0부터 다시 세도 다음 찍힘을 놓치지 않음(12/10 #62)
  const ms = m.scan?.ms || 0;
  if (S.lastMs === null) S.lastMs = ms;
  else if (ms > S.lastMs) { S.lastMs = ms; if (m.now - ms < SHOW_MS) showScan(m.scan); }
  render();
  // 번호가 바뀌는 순간 새로 읽음(판 번호는 그대로라 짧은 답만 옴)
  clearTimeout(nextT);
  nextT = setTimeout(() => conn.refresh(), Math.max(500, m.ends - m.now + 300));
}

// ---------- 그리기 ----------
let qrFor = "", qrHtml = "";
function render() {
  if (S.gone) return;
  const m = S.me;
  if (!m) { $app.innerHTML = `<div class="gone"><p>불러오는 중</p></div>`; return; }
  const t = m.today, c = m.coming, P = m.prep;
  // 준비가 새로 시작되면(18시를 다시 누름) 고르던 것·받은 문구를 비우고 문구를 다시 부탁
  if (!P || S.prepAt !== P.at) Object.assign(S, { prepAt: P ? P.at : 0, asked: false, pitch: null, edit: null, redo: false });
  if (P) ask(m);
  if (!P && qrFor !== m.code) { qrFor = m.code; qrHtml = qrSvg(payUrl(SHOP, m.code), 168, `손님이 찍는 계산대 QR, 번호 ${m.code}`); }
  $app.innerHTML = `
  <header class="top"><h1>${esc(m.name)}</h1>
    ${P ? `<span class="when">18:00 준비</span>` : `<button class="awake ${S.lock ? "on" : ""}" data-act="wake" id="awake"><i></i>${S.lock ? "화면 안 꺼짐" : "화면 안 꺼지게"}</button>`}</header>
  ${P ? offerBlock(m) + fcBlock(P) : `<section class="qr" aria-label="계산대 QR">
    <div class="qrbox">${qrHtml}</div>
    <div><p class="qrt">손님이 찍는 QR</p><p class="qrh">계산할 때</p>
      <p class="code" aria-label="번호 ${m.code}">${m.code.slice(0, 3)} ${m.code.slice(3)}</p>
      <div class="tmr"><i id="bar"></i></div><p class="tmrt" id="tmrt"></p></div>
  </section>`}
  ${P ? "" : fcNow(m)}
  ${propBlock(m)}
  ${S.link === "poll" ? `<p class="err">연결이 느려요, 10초마다 새로 읽어요</p>` : ""}
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <section class="sec">
    <div class="sech"><b>지금 자리</b><span id="stt">${stLabel(m)}</span></div>
    ${seatLine(m, c)}
    ${seatLine(m, c) ? `<p class="segl">가게 안 지금 · 사장님이 누름</p>` : ""}
    <div class="seg" role="group" aria-label="가게 안 지금 자리">${STATUS.map(([s, col]) => `<button class="${m.status === s ? "sel" : ""}" aria-pressed="${m.status === s}" data-act="status" data-s="${s}" ${S.busy ? "disabled" : ""}><i style="background:${col}"></i>${s}</button>`).join("")}</div>
    ${m.undo ? `<button class="undo" data-act="undo" ${S.busy ? "disabled" : ""}>되돌리기 → ${esc(m.undo)}</button>` : ""}
  </section>
  ${P ? "" : `<div class="coming ${c.teams ? "" : "none"}">${c.teams ? `<b>오는 중 ${c.teams}팀 · ${c.people}명${c.fake ? `<small>가상 ${c.fake}팀</small>` : ""}</b><span>${c.at ? agoOf(c.at) : esc(c.t)} 티켓 받음</span>` : `<b>오는 중 없음</b>`}</div>
  <div class="stats">
    <div><p class="l">쓴 쿠폰</p><p class="v">${t.used}<small>장</small></p></div>
    <div><p class="l">낼 수수료</p><p class="v">${num(t.fee)}<small>원</small></p></div>
    <div><p class="l">남은 쿠폰</p><p class="v">${t.left}<small>/${m.quota}</small></p></div>
  </div>
  <div class="offnow"><p>${m.paused ? "<b>할인 멈춤</b> · 티켓에 담긴 쿠폰은 그대로" : m.offer ? `<b>할인</b> 1인 ${won(m.offer)} · 결제의 ${m.rate}% 넘지 않게 · ${hoursLabel(m.hours)}` : "<b>할인</b> 오늘 없음"}</p>
    ${m.paused || m.offer ? `<button data-act="pause" data-on="${m.paused ? 0 : 1}" ${S.busy ? "disabled" : ""}>${m.paused ? "다시 열기" : "할인 멈추기"}</button>` : ""}</div>
  <p class="money">쿠폰 손님 원래 금액 <b>${won(t.amount)}</b> · 할인 <b>${won(t.off)}</b> · 받은 돈 <b>${won(t.amount - t.off)}</b>${m.scan && m.scan.kind === "ok" ? `<br>마지막 계산 ${esc(m.scan.at)} · ${m.scan.people}명 · 받은 돈 <b>${won(m.scan.amount - m.scan.off)}</b>` : ""}</p>
  <p class="terms"><b>쿠폰</b> 1장 = 손님 한 팀 · 쓰인 장마다 수수료 ${won(m.fee || 1000)}, 달마다 모아 청구</p>`}`;
  tick(); paintHold();
}

// ---------- 18시 준비 ----------
const sign = (p) => (p > 0 ? "+" : "") + p + "%";
// 밤(영업 중): 다음 시각 동네 예보 한 줄, 밤에 1시간마다 다시 예보한 값이 낮 12시 예보와 3%p 넘게 다르면 바뀐 것을 함께(손님 첫 화면·서울시 판과 같은 규칙)
function fcNow(m) {
  const F = S.fc, i = F ? F.h.indexOf(m.clock) + 1 : 0;
  if (!F || i < 1 || i >= F.h.length) return "";
  const r = F.r[i], n = F.n[i], p = r ?? n;
  if (p == null) return "";
  const chg = r != null && n != null && Math.abs(r - n) >= 3, ai = F.src === "rt" ? "" : "AI "; // 실시간 밤 예보는 AI 모델이 아니라 지난 4주 같은 요일 변화로 셈(#38)
  return `<p class="fcnow"><b>1시간 뒤 ${F.h[i]}시 동네 사람 평소보다 ${sign(p)}</b><span>${chg ? `${ai}예보 ${r > n ? "올림" : "내림"} · 낮 12시엔 ${sign(n)}였음` : r != null ? `${ai}1시간 앞 예보` : `${ai}낮 12시 예보`}</span></p>`;
}
// 낮 12시 예보: 이 동네 오늘 밤 시각마다 평소 같은 요일 대비, 가장 많은 시각으로 장보기·일손 한마디, 빈 시각(18시 제안 시각)은 띠에 표시
function fcBlock(P) {
  const o = P.offer, mx = P.max;
  const say = mx.p > 10 ? "재료·일손 넉넉히" : mx.p >= -10 ? "평소만큼 준비" : "재료·일손 줄여도 됨";
  const cells = P.h.map((h, j) => `<span class="c${o && o.hours.includes(h) ? " on" : ""}"><span class="hh">${h}</span><i class="b lv${P.n[j] == null ? 0 : level(P.n[j]).lv}"></i><span class="pp">${P.n[j] == null ? "–" : (P.n[j] > 0 ? "+" : "") + P.n[j]}</span></span>`).join("");
  const us = esc(usualOf(P)); // 평소 금요일(9월 11일) · 평소 금·토 밤(실시간 밤)
  const lab = o ? `<span class="vac" style="grid-column:${P.h.indexOf(o.hours[0]) + 1} / span ${o.hours.length}">${o.hours.length >= 3 ? "우리 가게 빈 시각" : "빈 시각"}</span>` : "";
  const aria = "평소 대비 " + P.h.map((h, j) => `${h}시 ${P.n[j] == null ? "자료 없음" : sign(P.n[j])}`).join(", ") + (o ? `, 우리 가게 빈 시각 ${hoursLabel(o.hours)}` : "");
  const fk = `낮 12시 ${P.src === "rt" ? "" : "AI "}예보`; // 실시간 밤은 낮 12시 실제 × 지난 4주 같은 요일 변화라 AI 모델 아님(#38)
  return `<section class="fc" aria-label="${fk}">
    <p class="fck">${fk} · ${esc(dayOf(P.night, P.w))}</p>
    <p class="fch">오늘 밤 ${esc(P.area)}<br>${mx.p > 0 ? `${us}보다 최대 ${sign(mx.p)}` : `${us}보다 한산`}</p>
    <p class="fcs">${mx.p > 0 ? `${P.h.filter((h, j) => P.n[j] === mx.p).join("·")}시 가장 많음 · ` : ""}${say}</p>
    <div class="band" role="img" aria-label="${esc(aria)}">${cells}${lab}</div>
    ${vacLine(P)}
    <p class="lgd" aria-hidden="true">${[[1, "한산"], [2, "평소"], [3, "붐빔"], [4, "매우 붐빔"]].map(([k, x]) => `<span><i class="b lv${k}"></i>${x}</span>`).join("")}</p>
    <p class="fcl">띠 숫자 = 이 동네 사람 수가 ${us}보다 몇 % 많은지</p>
    <p class="fcl">${P.src === "rt" ? "자료: 서울 열린데이터광장 실시간 도시데이터 인구(낮 12시 값 × 생활인구 지난 4주 같은 요일 시각별 변화)" : "자료: 서울 열린데이터광장 서울 생활인구"}</p>
  </section>`;
}
// 빈 시각의 까닭을 숫자로(띠 색이 모두 「평소」면 왜 비는지 그림으로 안 보임, 사장님 대역): 동네 사람은 평소 이상인데 우리 가게는 대개 빔(「보통」은 자리 단추 이름이라 피함, 4회차 심사)
function vacLine(P) {
  const o = P.offer;
  if (!o) return "";
  const ns = o.hours.map((h) => P.n[P.h.indexOf(h)]).filter((x) => x != null);
  if (!ns.length) return "";
  const lo = Math.min(...ns), hi = Math.max(...ns), rng = lo === hi ? sign(lo) : `${sign(lo)}~${sign(hi)}`;
  return `<p class="vacl"><b>우리 가게 빈 시각</b> 동네 사람은 ${esc(usualOf(P))}${hi > 0 ? `보다 ${rng} 많은데` : "만큼인데"} 우리 가게는 대개 빔</p>`; // 빈 시각은 예보가 평소 이상인 시각만(서버 규칙)
}
// 지금 고른 값(고치기 중이면 그 값, 올린 뒤 바꾸기면 올린 값, 아니면 제안 값)
function vals(m) {
  const P = m.prep, o = P.offer;
  if (S.edit) return S.edit;
  if (P.plan === "y" && P.now) return { per: P.now.per, rate: P.now.rate };
  return { per: o.per, rate: o.rate };
}
function holdUi(H) {
  const left = Math.max(0, H.end - Date.now());
  return `<div class="hold" role="status"><p>${esc(H.label)} · <span id="holdt">${Math.ceil(left / 1000)}초</span></p><i class="hb" aria-hidden="true"><i id="holdbar" style="width:${((left / HOLD_MS) * 100).toFixed(1)}%"></i></i></div>
    <div class="pb"><button class="main" data-act="unhold">되돌리기</button></div>`;
}
// 사장님 돈 한 줄: 우리 가게 1인 가격으로 4명 한 팀 예, 할인은 손님 계산 때와 같은 셈(ui.js discount)
function moneyLine(m, per, rate) {
  if (!m.price) return "";
  const fee = m.fee || 1000, bill = m.price * 4, off = discount(4, per, bill, rate);
  return `<p class="pm">4명 ${won(bill)} 팀이면<span class="nw">할인 ${won(off)}</span> · <span class="nw">수수료 ${won(fee)}</span> · <span class="nw">가게가 받는 돈 <b>${won(bill - off - fee)}</b></span></p>`;
}
// 18시 제안: 화면에서 유일한 색 칸, 올리기 · 고치기(1인 금액·결제 %) · 오늘은 안 함, 고른 뒤엔 한 줄 + 바꾸기
function offerBlock(m) {
  const P = m.prep, o = P.offer, H = S.hold && S.hold.kind === "plan" ? S.hold : null;
  if (P.plan && !S.redo && !H) {
    const n = P.now, sum = P.plan === "y" && n ? `<b>오늘 할인 올림</b>${[`우리 가게 빈 시각 ${hoursLabel(n.hours)}`, `1인 ${won(n.per)}`, `결제의 ${n.rate}% 넘지 않게`, `쿠폰 ${n.n}장`].map((x) => `<span class="nw">${x}</span>`).join(" · ")}` : `<b>오늘은 할인 안 함</b>`;
    return `<div class="plandone"><p>${sum}</p>${o ? `<button class="redo" data-act="redo" ${S.busy || S.hold ? "disabled" : ""}>바꾸기</button>` : ""}</div>${P.plan === "y" && n ? preview(m, n.per, n.rate) : ""}`;
  }
  if (!o) return `<p class="nooffer">오늘 할인 제안 없음</p>`;
  const { per, rate } = vals(m), dis = S.busy || S.hold ? "disabled" : "";
  const chips = (k, list, cur, f) => `<div class="row" role="group" aria-label="${k}">${list.map((x) => `<button data-act="pick" data-k="${k}" data-x="${x}" aria-pressed="${cur === x}" ${dis}>${f(x)}</button>`).join("")}</div>`;
  const act = H ? holdUi(H)
    : S.edit ? `<div class="chips"><p class="cl">1인 금액</p>${chips("per", PLAN_PER, per, won)}<p class="cl">결제의 몇 % 넘지 않게</p>${chips("rate", PLAN_RATE, rate, (x) => x + "%")}</div>
      <div class="pb two"><button class="main" data-act="up" ${dis}>이대로 올리기</button><button data-act="noedit" ${dis}>닫기</button></div>`
    : `<div class="pb"><button class="main" data-act="up" ${dis}>올리기</button></div>
      <div class="pb two"><button data-act="edit" ${dis}>고치기</button><button data-act="skip" ${dis}>오늘은 안 함</button></div>`;
  return `<section class="prop offer" aria-label="18시 할인 제안">
    <p class="pk">18:00 제안 · 낮 12시 ${P.src === "rt" ? "" : "AI "}예보로 셈</p>
    <p class="ph">우리 가게 빈 시각 ${hoursLabel(o.hours)}에 1인 ${won(per)} 할인, 쿠폰 ${o.n}장 나눌까요?</p>
    <p class="pw">결제의 ${rate}% 넘지 않게 · 쿠폰 1장 = 한 팀 · 쓰인 장마다 수수료 ${won(m.fee || 1000)}(가게가 냄, 달마다 모아 청구)</p>
    ${moneyLine(m, per, rate)}
    ${act}
  </section>${preview(m, per, rate)}`;
}
// 손님 화면 미리 보기: 손님 코스 카드의 할인 줄과 같은 말(5개 언어 번역표), 그 아래 AI 문구 한 줄
function preview(m, per, rate) {
  const P = m.prep, pitch = P.pitch || (P.plan !== "y" ? S.pitch : null), langs = S.tr ? ["ko", "en", "th"] : ["ko"];
  const one = (l) => {
    const nm = vIn(l, m.name), line = pitch?.[l] ? `<span class="pt"><span class="aim" title="AI가 쓴 문장">AI</span> ${esc(pitch[l])}</span>`
      : S.wait && l === "ko" ? `<span class="pt" role="status"><i class="spin" aria-hidden="true"></i>AI가 문구를 쓰는 중</span>` : "";
    return `<div class="vr" lang="${l}">${l !== "ko" ? `<span class="vl">${l === "en" ? "English" : "ไทย"}</span>` : ""}<b class="vn">${esc(nm)}</b>${nm !== m.name ? `<span class="vk" lang="ko">${esc(m.name)}</span>` : ""}
      <span class="vd">${esc(tIn(l, "deal")(wonIn(l, per)))}<small>${esc(tIn(l, "cap")(rate))}</small></span>${line}</div>`;
  };
  return `<section class="pv" aria-label="손님 화면 미리 보기"><div class="pvh"><b>손님 화면 미리 보기</b><button class="tr" data-act="tr" aria-pressed="${S.tr}">${S.tr ? "번역 닫기" : "English · ไทย 번역 보기"}</button></div>
    <div class="vc">${langs.map(one).join("")}</div></section>`;
}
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
// 누른 뒤 3초 되돌리기: 그사이 「되돌리기」를 누르면 아무것도 안 보냄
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
// 시각은 「방금 · N분 전」으로(손님 화면과 같은 방식): 진행판이 시연 시각(18시·22시)을 바꿔도 실제 시계 「15:02」와 엇갈려 보이지 않게
const agoOf = (at) => { const n = Math.max(0, Math.floor((Date.now() + S.off - at) / 60e3)); return n < 1 ? "방금" : n < 60 ? `${n}분 전` : `${Math.floor(n / 60)}시간 전`; };
// 빈자리 줄(#43, 3회차 심사 「빈자리 6석이 오는 손님으로 참 위에 여유」): 오는 손님으로 빈자리가 다 차면 상태 단추보다 먼저 「오는 손님으로 빈자리 참」, 단추(사장님이 누른 상태)는 그대로
//   #49(4회차 심사 넷 모두 「빈자리 참인데 여유가 눌려 있음, 단추를 다시 눌러야 하나」): 위 줄은 「손님 화면」(오는 손님 몫을 뺀 결과), 아래 단추는 「가게 안 지금 · 사장님이 누름」으로 이름을 나누고, 다 찼을 땐 「누를 것 없음」
const seatLine = (m, c) => (m.prep || !c || !c.teams || !m.seats || m.status === "만석" ? ""
  : c.people >= m.seats ? `<div class="seatl full"><span class="k">손님 화면</span><p><b>오는 손님으로 빈자리 참</b>${m.seats}석에 ${c.people}명 오는 중 · 새 손님은 다른 골목 가게로<em>누를 것 없음</em></p></div>`
  : `<div class="seatl"><span class="k">손님 화면</span><p><b>${esc(m.status)} · 빈자리 ${m.seats - c.people}석 남음</b>${m.seats}석 중 오는 손님 ${c.people}명 몫을 뺌</p></div>`);
const stLabel = (m) => (m.status === "만석" ? "손님 화면에도 만석 · " : "") + (m.statusT ? agoOf(m.statusT) + " 바꿈" : "오늘 기본값");
// 구청 제안(서울시 판에서 보냄): 답할 것이 있으면 파랑 띠 + 받기·안 받기, 답한 뒤엔 한 줄
// 할인은 가게 몫이라고 밝힘(5회차 심사 보는 사람: 「구청 제안」이라 구청이 보태는 줄 앎)
const pctT = (p) => (p > 0 ? `평소보다 +${p}%` : p < 0 ? `평소보다 ${p}%` : "평소와 같음");
function propBlock(m) {
  const p = m.prop;
  if (!p) return "";
  if (p.ans) return `<p class="propdone">구청 제안 ${p.ans === "y" ? `받음 · ${p.h}시 할인 열림` : "안 받음"}</p>`;
  const H = S.hold && S.hold.kind === "prop" ? S.hold : null;
  return `<section class="prop" aria-label="구청 제안">
    <p class="pk">구청 제안 · 낮에 정한 규칙대로 · <span id="ptt">${agoOf(p.at)}</span></p>
    <p class="ph">${p.h}시도 골목 할인 열기</p>
    <p class="pw">${p.offer ? `가게가 내는 할인 1인 ${won(p.offer)} · 결제의 ${m.rate}% 넘지 않게 · ` : ""}이 동네 ${p.h}시 ${pctT(p.pct)}</p>
    ${H ? holdUi(H) : `<div class="pb"><button class="main" data-act="ans" data-y="1" ${S.busy || S.hold ? "disabled" : ""}>받기</button><button data-act="ans" data-y="0" ${S.busy || S.hold ? "disabled" : ""}>안 받기</button></div>`}
  </section>`;
}
let pullAt = 0;
function tick() {
  const m = S.me, bar = document.getElementById("bar"), tx = document.getElementById("tmrt");
  if (!m) return;
  const st = document.getElementById("stt"), pt = document.getElementById("ptt");
  if (st) st.textContent = stLabel(m);
  if (pt && m.prop) pt.textContent = agoOf(m.prop.at);
  if (!bar) return;
  const left = Math.max(0, m.ends - (Date.now() + S.off));
  // 번호 바뀔 때가 지났는데 새로 못 읽었으면(한 번 읽기 실패) 2초마다 다시 읽음, 옛 QR이 화면에 남지 않게
  if (!left && conn && Date.now() - pullAt > 2000) { pullAt = Date.now(); conn.refresh(); }
  bar.style.width = (left / 300).toFixed(1) + "%";
  tx.textContent = `${Math.ceil(left / 1000)}초 뒤 번호 바뀜`;
}
setInterval(tick, 250);

// ---------- 찍힌 순간 ----------
let resT = 0;
function showScan(r) {
  S.res = r; S.resLeft = CLOSE_S;
  paintRes();
  clearInterval(resT);
  resT = setInterval(() => { S.resLeft--; if (S.resLeft <= 0) closeRes(); else { const b = document.getElementById("rclose"); if (b) b.textContent = `닫기 · ${S.resLeft}초`; const k = document.getElementById("clk"); if (k) k.textContent = kstClock(S.me?.clock); } }, 1000);
  try { navigator.vibrate && navigator.vibrate(r.kind === "ok" ? 200 : [120, 80, 120]); } catch { /* 진동 없음 */ }
}
function paintRes() {
  const r = S.res, m = S.me;
  if (!r) { $layer.innerHTML = ""; return; }
  const close = `<button class="resclose" data-act="rclose" id="rclose">닫기 · ${S.resLeft}초</button>`;
  if (r.kind === "ok") {
    // 원래 금액과 할인 셈은 줄을 나눔(한 줄이면 「40,000원 · 4명 × 2,000원」이 4×2,000=40,000처럼 읽힘, 3회차 심사 12/10)
    const how = r.off === r.people * r.per ? `${r.people}명 × ${won(r.per)}` : `결제의 ${r.rate}%(넘지 않게 줄임)`;
    $layer.innerHTML = `<div class="res ok" role="alertdialog" aria-label="할인해 주세요"><div class="in"><div class="resbody">
      <span class="mark">${I.ok}</span><p class="resl">할인해 주세요</p>
      <div class="respay"><p><span>빼 주세요</span><b>${won(r.off)}</b></p><p><span>받을 돈</span><b>${won(r.amount - r.off)}</b></p></div>
      <p class="reshow">원래 금액 ${won(r.amount)}<br>할인 셈 ${how}</p>
      <div class="resline"><span id="clk">${kstClock(S.me?.clock)}</span> 손님 폰과 같은 화면${r.step ? `<br>자리 ${esc(r.step[0])} → ${esc(r.step[1])}로 바꿈` : ""}
      ${r.step && m && m.undo ? `<br><button class="resundo" data-act="undo">자리 되돌리기</button>` : ""}</div></div>${close}</div></div>`;
  } else if (r.kind === "used") {
    $layer.innerHTML = `<div class="res used" role="alertdialog" aria-label="이미 쓴 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.no}</span><p class="resl">할인하지 마세요</p><p class="resbig">이미 쓴<br>쿠폰</p>
      <p class="reshow">${esc(r.usedAt)}에 씀</p><div class="resline"><span id="clk">${kstClock(S.me?.clock)}</span></div></div>${close}</div></div>`;
  } else {
    $layer.innerHTML = `<div class="res other" role="alertdialog" aria-label="다른 가게 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.bang}</span><p class="resl">할인하지 마세요</p><p class="resbig">다른 가게<br>쿠폰</p>
      <p class="reshow">${r.mine ? `이 손님 쿠폰은 ${esc(r.mine)}` : "이 손님은 이 가게 쿠폰이 없어요"}</p><div class="resline"><span id="clk">${kstClock(S.me?.clock)}</span></div></div>${close}</div></div>`;
  }
}
function closeRes() { clearInterval(resT); S.res = null; $layer.innerHTML = ""; }

// ---------- 화면 켜 두기(계산대에 세워 두는 폰) ----------
async function wake() {
  try {
    if ("wakeLock" in navigator && !S.lock && !document.hidden) {
      S.lock = await navigator.wakeLock.request("screen");
      S.lock.addEventListener("release", () => { S.lock = null; if (S.me) render(); });
    }
  } catch { S.lock = null; }
  if (S.me) render();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
wake();

// ---------- 누르기 ----------
async function send(name, body) {
  if (S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api(name, { shop: SHOP, key: KEY, ...body });
  S.busy = false;
  if (r.ok && r.data.myShop) S.me = { ...S.me, ...r.data.myShop };
  else S.err = r.data.error || "다시 눌러 주세요";
  render();
  if (S.res) paintRes();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "status") { if (b.dataset.s !== S.me.status) send("status", { status: b.dataset.s }); }
  else if (a === "undo") send("undo", {});
  else if (a === "pause") send("pause", { on: b.dataset.on === "1" });
  else if (a === "ans") hold("prop", "answer", { yes: b.dataset.y === "1" }, b.dataset.y === "1" ? "받는 중" : "안 받음");
  else if (a === "unhold") unhold();
  else if (a === "up" && S.me.prep) hold("plan", "plan", { yes: true, ...vals(S.me) }, "올리는 중");
  else if (a === "skip") hold("plan", "plan", { yes: false }, "오늘은 안 함");
  else if (a === "edit" && S.me.prep) { S.edit = { ...vals(S.me) }; render(); }
  else if (a === "noedit") { S.edit = null; render(); }
  else if (a === "pick" && S.edit) { S.edit = { ...S.edit, [b.dataset.k]: +b.dataset.x }; render(); }
  else if (a === "redo") { S.redo = true; render(); }
  else if (a === "tr") { S.tr = !S.tr; render(); }
  else if (a === "wake") wake();
  else if (a === "rclose") closeRes();
});
render();
