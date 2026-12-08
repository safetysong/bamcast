// 시험용 방 열기(진행하는 사람이 PC로 봄): 방을 열면 손님 주소 1개 + 골목 가게 8곳 사장님 주소(QR)를 줌
// 방마다 따로 판이라 여러 사람이 동시에 시험해도 안 섞임, 24시간 뒤 저절로 지워짐, 사장님 열쇠는 방을 연 이 기기에만 둠
// 방을 연 기기만: 시연 시각(22시·0시·1시) 바꾸기, 같이 타기 묶음에 가상 손님 한 명 넣기(혼자 시험할 때 묶임 화면을 보려고)
import { ROOM, esc, won, num, store, connect, api, qrSvg } from "./ui.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const DOT = { 여유: "var(--k1)", 보통: "var(--k2)", 만석: "var(--k4)" };
const CLOCKS = [[22, "22시"], [0, "0시 · 막차 전"], [1, "1시 · 막차 뒤"]];
const S = { snap: null, busy: false, err: "" };
const mine = ROOM ? store.get("demo." + ROOM) : null;
const recent = (store.get("demo.list") || []).filter((r) => Date.now() - r.at < 24 * 3600e3);

const head = `<header class="dh"><h1>밤예보 AI · 시험용 방</h1><p>방마다 따로 판 · 24시간 뒤 저절로 지워짐</p></header>`;
const visitorUrl = () => `${location.origin}/?r=${ROOM}`;
const ownerUrl = (id, k) => `${location.origin}/shop?r=${ROOM}&s=${id}&k=${k}`;

function toast(t) { $layer.innerHTML = `<div class="toast" role="status">${esc(t)}</div>`; setTimeout(() => ($layer.innerHTML = ""), 1800); }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("주소 복사함"); } catch { toast("복사가 안 돼요, 주소를 길게 눌러 복사해 주세요"); } }

function openPage() {
  $app.innerHTML = `${head}
  <section class="open"><h2>새 시험용 방</h2><p>손님 1곳 · 골목 가게 8곳 · 처음 상태 22시</p>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
    <button class="cta" data-act="open" ${S.busy ? "disabled" : ""}>${S.busy ? "여는 중" : "방 열기"}</button>
    ${recent.length ? `<p class="recent">이 기기에서 연 방 ${recent.map((r) => `<a href="/demo?r=${esc(r.room)}">${esc(r.room)}</a>`).join("")}</p>` : ""}
    <p class="recent"><a href="/before.html">옛 시연판</a></p></section>`;
}

function roomPage() {
  const d = S.snap;
  if (d && d.noroom) {
    $app.innerHTML = `${head}<section class="open"><h2>없는 방이에요</h2><p>${esc(ROOM)}번 방은 지워졌거나 열린 적이 없어요</p><a class="cta" href="/demo" style="display:flex;align-items:center;justify-content:center;max-width:360px;margin:28px auto 0;text-decoration:none">새 방 열기</a></section>`;
    return;
  }
  const cp = d ? d.cp : null, shops = d ? d.shops : [];
  const n = (k) => (cp ? cp[k] : 0);
  $app.innerHTML = `${head}
  <section class="room">
    <div class="rhead"><p class="rno">방 번호<b>${esc(ROOM)}</b></p>
      <p class="rmeta">${d ? `시연 시각 ${d.clock}시 · 가게마다 쿠폰 ${d.quota}장 · 결제의 ${d.rate}%까지` : "불러오는 중"}</p>
      <div class="rbtn"><a href="/city?r=${esc(ROOM)}" target="_blank" rel="noopener">서울시 판</a>${mine ? `<button class="warn" data-act="reset" ${S.busy ? "disabled" : ""}>처음 상태로</button>` : ""}<a href="/demo">새 방</a></div></div>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
    <div class="nums">
      <div><p class="l">티켓</p><p class="v">${n("tickets")}<small>장</small></p></div>
      <div><p class="l">손님</p><p class="v">${n("people")}<small>명</small></p></div>
      <div><p class="l">쓴 쿠폰</p><p class="v">${n("used")}<small>/${n("issued")}</small></p></div>
      <div><p class="l">할인</p><p class="v">${num(n("off"))}<small>원</small></p></div>
      <div><p class="l">수수료</p><p class="v">${num(n("fee"))}<small>원</small></p></div>
    </div>
    ${mine && d ? `<div class="clk" role="group" aria-label="시연 시각">${CLOCKS.map(([h, t]) => `<button data-act="clock" data-h="${h}" aria-pressed="${d.clock === h}" ${S.busy ? "disabled" : ""}>${t}</button>`).join("")}</div>` : ""}
    <div class="who">
      <div class="vis"><h3>손님 폰</h3><div class="qrb">${qrSvg(visitorUrl(), 220, "손님 주소 QR")}</div>
        <a class="link" href="${esc(visitorUrl())}" target="_blank" rel="noopener">${esc(visitorUrl())}</a>
        <button class="copy" data-act="copy" data-u="${esc(visitorUrl())}">주소 복사</button></div>
      <div class="own"><h3>사장님 폰</h3>
        ${mine ? `<div class="shops">${shops.map((s) => shopRow(s, cp)).join("")}</div>` : `<p class="nokey">사장님 주소는 이 방을 연 기기에서만 보여요</p>`}</div>
    </div>
    ${d ? rideList(d) : ""}
  </section>`;
}
// 같이 타기 묶음(성별은 안 보임): 방향 · 출발편 · 몇 명, 3명 안 찬 묶음에 가상 손님 넣기
function rideList(d) {
  const g = d.rides.groups;
  return `<div class="rides"><div class="rh"><h3>같이 타기</h3><p>신청 ${d.rides.people}명 · 묶임 ${d.rides.matched} · 기다림 ${d.rides.waiting} · 성별끼리 따로 묶음(성별은 안 보임)</p></div>
    ${g.length ? `<ul>${g.map((x) => `<li><b>${esc(x.dir)} · ${esc(x.slot)}</b><span>${x.n}명${x.fake ? `(가상 ${x.fake})` : ""} · ${x.n >= 2 ? "묶임" : "기다림"} · ${esc(x.t)} 신청</span>
      ${mine && x.n < 3 && x.n > x.fake ? `<button data-act="fake" data-g="${esc(x.g)}" ${S.busy ? "disabled" : ""}>가상 손님 한 명</button>` : ""}</li>`).join("")}</ul>`
      : `<p class="none">아직 신청 없음, 손님 폰에서 아래 띠 「같이 타기」를 눌러 보세요</p>`}</div>`;
}
function shopRow(s, cp) {
  const k = mine.keys[s.id];
  if (!k) return "";
  const u = ownerUrl(s.id, k), p = cp && cp.per[s.id];
  return `<div class="shop"><div class="qrb">${qrSvg(u, 96, s.name + " 사장님 주소 QR")}</div>
    <div><b>${esc(s.name)}</b><p class="st"><i style="background:${DOT[s.status] || "var(--l3)"}"></i>${esc(s.status)}${p ? ` · 쿠폰 ${p.used}/${p.issued} 씀 · 남은 ${p.left}장` : ""}</p>
    <a href="${esc(u)}" target="_blank" rel="noopener">사장님 화면 열기</a></div></div>`;
}

const render = () => (ROOM ? roomPage() : openPage());
if (ROOM) connect({ onSnap: (d) => { S.snap = d; render(); } });
render();

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "copy") return copy(b.dataset.u);
  if (a === "open") {
    S.busy = true; S.err = ""; render();
    const r = await api("room", {});
    S.busy = false;
    if (!r.ok || !r.data.room) { S.err = r.data.error || "방을 못 열었어요, 다시 눌러 주세요"; return render(); }
    store.set("demo." + r.data.room, { keys: r.data.keys, admin: r.data.admin, at: Date.now() });
    store.set("demo.list", [{ room: r.data.room, at: Date.now() }, ...recent].slice(0, 5));
    location.href = "/demo?r=" + r.data.room;
  }
  if (a === "clock" || a === "fake") {
    S.busy = true; S.err = ""; render();
    const r = a === "clock" ? await api("clock", { h: +b.dataset.h, admin: mine.admin }) : await api("fake", { g: b.dataset.g, admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast(a === "clock" ? "시연 시각 바꿈" : "가상 손님 넣음");
    return render();
  }
  if (a === "reset") {
    if (!confirm(`${ROOM}번 방을 처음 상태로 되돌릴까요? 티켓·쿠폰 기록이 지워져요`)) return;
    S.busy = true; S.err = ""; render();
    const r = await api("reset", { admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast("처음 상태로 되돌림");
    render();
  }
});
