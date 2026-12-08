// 사장님 계산대 화면(밝은 판): 손님이 찍는 QR(30초마다 새 번호), 지금 자리 여유·보통·만석, 오는 중, 오늘 쿠폰·수수료
// 손님이 찍고 금액을 넣으면 이 폰에 「8,000원 빼 주세요」 파랑 화면, 이미 쓴 쿠폰은 검정 ✕, 다른 가게 쿠폰은 흰 !
// 주소: /shop?r=방&s=가게&k=가게 열쇠(시험용 방 열기 쪽에서 받음), 로그인 없음
import { Q, esc, won, num, kstClock, connect, api, qrSvg, payUrl, hoursLabel } from "./ui.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const SHOP = (Q.get("s") || "").replace(/[^a-z]/g, "").slice(0, 3);
const KEY = (Q.get("k") || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
const STATUS = [["여유", "var(--k1)"], ["보통", "var(--k2)"], ["만석", "var(--k4)"]];
const SHOW_MS = 60e3, CLOSE_S = 20;
const I = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  bang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19.2v.1"/></svg>',
};
const S = { me: null, link: "", baseN: null, off: 0, err: "", busy: false, lock: null, res: null, resLeft: 0, gone: null };

function gone(h, p) { S.gone = [h, p]; $app.innerHTML = `<div class="gone"><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`; }
if (!SHOP || KEY.length < 8) gone("가게 주소가 필요해요", "시험용 방 쪽에서 받은 사장님 주소로 열어 주세요");

const conn = S.gone ? null : connect({ params: () => ({ s: SHOP, k: KEY }), onSnap, onLink: (s) => { S.link = s; if (S.me) render(); } });

let nextT = 0;
function onSnap(d) {
  if (d.noroom) return gone("없는 방이에요", "시험용 방은 연 지 24시간 뒤 지워져요. 방을 새로 열어 주세요.");
  const m = d.myShop;
  if (!m || m.bad) return gone("가게 주소가 맞지 않아요", "시험용 방 쪽에서 받은 사장님 주소로 다시 열어 주세요");
  S.gone = null; S.off = m.now - Date.now(); S.me = m;
  const n = m.scan?.n || 0;
  if (S.baseN === null) S.baseN = n;
  else if (n > S.baseN) { S.baseN = n; if (m.now - m.scan.ms < SHOW_MS) showScan(m.scan); }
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
  if (qrFor !== m.code) { qrFor = m.code; qrHtml = qrSvg(payUrl(SHOP, m.code), 168, `손님이 찍는 계산대 QR, 번호 ${m.code}`); }
  const t = m.today, c = m.coming;
  $app.innerHTML = `
  <header class="top"><h1>${esc(m.name)}</h1>
    <button class="awake ${S.lock ? "on" : ""}" data-act="wake" id="awake"><i></i>${S.lock ? "화면 켜 둠" : "화면 켜 두기"}</button></header>
  <section class="qr" aria-label="계산대 QR">
    <div class="qrbox">${qrHtml}</div>
    <div><p class="qrt">손님이 찍는 QR</p><p class="qrh">계산할 때</p>
      <p class="code" aria-label="번호 ${m.code}">${m.code.slice(0, 3)} ${m.code.slice(3)}</p>
      <div class="tmr"><i id="bar"></i></div><p class="tmrt" id="tmrt"></p></div>
  </section>
  ${propBlock(m)}
  ${S.link === "poll" ? `<p class="err">연결이 느려요, 10초마다 새로 읽어요</p>` : ""}
  ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
  <section class="sec">
    <div class="sech"><b>지금 자리</b><span>${m.statusT ? hhmmOf(m.statusT) + " 바꿈" : "오늘 기본값"}</span></div>
    <div class="seg" role="group" aria-label="지금 자리">${STATUS.map(([s, col]) => `<button class="${m.status === s ? "sel" : ""}" aria-pressed="${m.status === s}" data-act="status" data-s="${s}" ${S.busy ? "disabled" : ""}><i style="background:${col}"></i>${s}</button>`).join("")}</div>
    ${m.undo ? `<button class="undo" data-act="undo" ${S.busy ? "disabled" : ""}>되돌리기 → ${esc(m.undo)}</button>` : ""}
  </section>
  <div class="coming ${c.teams ? "" : "none"}">${c.teams ? `<b>오는 중 ${c.teams}팀 · ${c.people}명</b><span>${esc(c.t)} 티켓</span>` : `<b>오는 중 없음</b>`}</div>
  <div class="stats">
    <div><p class="l">쓴 쿠폰</p><p class="v">${t.used}<small>장</small></p></div>
    <div><p class="l">수수료</p><p class="v">${num(t.fee)}<small>원</small></p></div>
    <div><p class="l">남은 쿠폰</p><p class="v">${t.left}<small>/${m.quota}</small></p></div>
  </div>
  <p class="terms">${m.offer ? `<b>할인</b> 1인 ${won(m.offer)} · 결제의 ${m.rate}%까지 · ${hoursLabel(m.hours)}<br>` : "<b>할인</b> 오늘 없음<br>"}오늘 할인해 준 돈 ${won(t.off)} · 쿠폰 손님 결제 ${won(t.amount)}</p>`;
  tick();
}
const hhmmOf = (ms) => kstClock(ms).slice(0, 5);
// 구청 제안(서울시 판에서 보냄): 답할 것이 있으면 파랑 띠 + 받기·안 받기, 답한 뒤엔 한 줄
const pctT = (p) => (p > 0 ? `평소보다 +${p}%` : p < 0 ? `평소보다 ${p}%` : "평소와 같음");
function propBlock(m) {
  const p = m.prop;
  if (!p) return "";
  if (p.ans) return `<p class="propdone">구청 제안 ${p.ans === "y" ? `받음 · ${p.h}시 할인 열림` : "안 받음"}</p>`;
  return `<section class="prop" aria-label="구청 제안">
    <p class="pk">구청 제안 · ${esc(p.t)}</p>
    <p class="ph">${p.h}시도 골목 할인 열기</p>
    <p class="pw">${p.offer ? `1인 ${won(p.offer)} · 결제의 ${m.rate}%까지 · ` : ""}이 동네 ${p.h}시 ${pctT(p.pct)}</p>
    <div class="pb"><button data-act="ans" data-y="1" ${S.busy ? "disabled" : ""}>받기</button><button data-act="ans" data-y="0" ${S.busy ? "disabled" : ""}>안 받기</button></div>
  </section>`;
}
function tick() {
  const m = S.me, bar = document.getElementById("bar"), tx = document.getElementById("tmrt");
  if (!m || !bar) return;
  const left = Math.max(0, m.ends - (Date.now() + S.off));
  bar.style.width = (left / 300).toFixed(1) + "%";
  tx.textContent = `${Math.ceil(left / 1000)}초 뒤 새 번호`;
}
setInterval(tick, 250);

// ---------- 찍힌 순간 ----------
let resT = 0;
function showScan(r) {
  S.res = r; S.resLeft = CLOSE_S;
  paintRes();
  clearInterval(resT);
  resT = setInterval(() => { S.resLeft--; if (S.resLeft <= 0) closeRes(); else { const b = document.getElementById("rclose"); if (b) b.textContent = `닫기 · ${S.resLeft}초`; const k = document.getElementById("clk"); if (k) k.textContent = kstClock(); } }, 1000);
  try { navigator.vibrate && navigator.vibrate(r.kind === "ok" ? 200 : [120, 80, 120]); } catch { /* 진동 없음 */ }
}
function paintRes() {
  const r = S.res, m = S.me;
  if (!r) { $layer.innerHTML = ""; return; }
  const close = `<button class="resclose" data-act="rclose" id="rclose">닫기 · ${S.resLeft}초</button>`;
  if (r.kind === "ok") {
    const how = r.off === r.people * r.per ? `${r.people}명 × ${won(r.per)}` : `결제의 ${r.rate}%까지`;
    $layer.innerHTML = `<div class="res ok" role="alertdialog" aria-label="할인해 주세요"><div class="in"><div class="resbody">
      <span class="mark">${I.ok}</span><p class="resl">할인해 주세요</p><p class="resbig">${won(r.off)}<br>빼 주세요</p>
      <p class="reshow">결제 ${won(r.amount)} · ${how}</p>
      <div class="resline"><span id="clk">${kstClock()}</span> 손님 폰과 같은 화면${r.step ? `<br>자리 ${esc(r.step[0])} → ${esc(r.step[1])}로 바꿈` : ""}
      ${r.step && m && m.undo ? `<br><button class="resundo" data-act="undo">자리 되돌리기</button>` : ""}</div></div>${close}</div></div>`;
  } else if (r.kind === "used") {
    $layer.innerHTML = `<div class="res used" role="alertdialog" aria-label="이미 쓴 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.no}</span><p class="resl">할인하지 마세요</p><p class="resbig">이미 쓴<br>쿠폰</p>
      <p class="reshow">${esc(r.usedAt)}에 씀</p><div class="resline"><span id="clk">${kstClock()}</span></div></div>${close}</div></div>`;
  } else {
    $layer.innerHTML = `<div class="res other" role="alertdialog" aria-label="다른 가게 쿠폰"><div class="in"><div class="resbody">
      <span class="mark">${I.bang}</span><p class="resl">할인하지 마세요</p><p class="resbig">다른 가게<br>쿠폰</p>
      <p class="reshow">${r.mine ? `이 손님 쿠폰은 ${esc(r.mine)}` : "이 손님은 이 가게 쿠폰이 없어요"}</p><div class="resline"><span id="clk">${kstClock()}</span></div></div>${close}</div></div>`;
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
  else if (a === "ans") send("answer", { yes: b.dataset.y === "1" });
  else if (a === "wake") wake();
  else if (a === "rclose") closeRes();
});
render();
