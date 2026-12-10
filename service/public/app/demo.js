// 시연 진행판(발표자 화면, 진행하는 사람이 PC로 봄, 「시험용 방」은 개발 도구처럼 읽힌다는 2회차 심사로 이름 바꿈 #39): 방을 열면 손님 주소 1개 + 골목 가게 8곳 사장님 주소(QR)를 줌
// 방마다 따로 판이라 여러 사람이 동시에 시험해도 안 섞임, 24시간 뒤 저절로 지워짐, 사장님 열쇠는 방을 연 이 기기에만 둠
// 방을 연 기기만: 시연 시각(22시·0시·1시) 바꾸기, 같이 타기 묶음에 가상 손님 한 명 넣기(혼자 시험할 때 묶임 화면을 보려고)
// 진행판(발표자만 봄, 설계서 13장): 장면 셋마다 「볼 것 · AI가 한 일 · 좋은 점」 한 줄씩, 장면을 누르면 서울시 판이 그 탭으로,
//   「태국어로 바꾸기」는 이 방 손님 폰을 모두 태국어로(다시 누르면 각자 원래 언어로), 「녹화본 틀기」는 /rec/demo.mp4가 있을 때만
import { ROOM, esc, won, num, store, connect, api, qrSvg } from "./ui.js";
import { fullBy } from "./course.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const DOT = { 여유: "var(--k1)", 보통: "var(--k2)", 만석: "var(--k4)" };
// 18시 = 사장님 준비 때(사장님 폰에 12시 예보·18시 할인 제안, 시계는 19시), 22시로 넘기면 영업 중
const CLOCKS = [[18, "18시 · 사장님 준비"], [22, "22시"], [0, "0시 · 막차 전"], [1, "1시 · 막차 뒤"]];
const PLAN = { y: "할인 올림", n: "오늘 안 함" };
const S = { snap: null, busy: false, err: "", D: null, rec: false, crowd: null };
// 장면 셋: 숫자는 예보 시험 결과(data.json)와 이 방 기록, 할인 예는 서버와 같은 셈(1인 2,000원 × 2명, 결제의 20% 넘지 않게)
const off2 = (amount) => Math.min(2 * 2000, Math.floor((amount * 20) / 1000) * 10);
const SCENES = [
  { t: (d) => { const [, m, dd] = d.fc.night.split("-").map(Number); return `${m}월 ${dd}일 밤 예보와 실제`; }, see: "서울시 판 「예보 정확도」, 예보가 그 밤 실제와 맞았는지",
    // 실시간 밤(지금 실제·어젯밤) 예보는 AI 모델이 아니라 지난 4주 같은 요일 변화로 셈, 발표자가 「AI가 한 일」로 잘못 말하지 않게(#38)
    ai: (d) => d.fc.src === "rt" ? "실시간 밤 예보는 AI 모델이 아니라 지난 4주 같은 요일 변화로 셈 · AI 모델 예보와 맞힘 성적은 9월 11일 다시 보기" : "낮 12시에 그 밤 19~03시 붐빔을 예보하고, 밤에는 1시간마다 다시 예보",
    good: () => { const a = S.D && S.D.night.all; return a ? `붐빈 시간 맞힘 1시간 앞 <b>${a.한시간앞.맞힘}%</b> · 낮 12시 ${a.낮12시.맞힘}% · 지난주 그대로 ${a.지난주.맞힘}%(학습에 안 쓴 가을 ${a.밤}밤)` : "불러오는 중"; } },
  { t: "심사위원 폰 한 흐름", see: "가상 손님 3팀 → 손님 QR → 코스(자리 찬 가게는 빠짐) → 티켓 → 계산대 QR → 사장님 폰 파랑 「할인해 주세요」 · 서울시 판 쿠폰 계산 1건 늘어남 · 자리 상태 → 0시 같이 타기",
    ai: (d) => d.fc.src === "rt" ? "외국어 손님 화면은 AI 번역(태국어로 바꾸기), 첫 화면 예보는 실시간 밤이라 지난 4주 같은 요일 변화로 셈" : "첫 화면 맨 위에 1시간 뒤 붐빔 예보, 외국어 손님 화면은 AI 번역(태국어로 바꾸기)",
    good: (d) => `2명이 3만 원 내면 <b>${num(off2(30000))}원</b> 할인(결제의 20% 넘지 않게) · 가게는 계산한 팀만 수수료 ${num(d.fee)}원 · 이 방 계산 ${d.cp ? d.cp.used : 0}건` },
  { t: "아침 보고서", see: "서울시 판 「아침 보고서」 첫 줄과 오늘 밤 할 일",
    ai: "그 밤 예보와 실제를 견줘 첫 줄에 씀, 할 일은 이 방 기록에서 뽑음",
    good: (d) => `아침에 한 장으로 확인 · 이 방 티켓 ${d.cp ? d.cp.tickets : 0}팀 · 할인 ${num(d.cp ? d.cp.off : 0)}원 · 같이 타기 ${d.rides.people}명` },
];
const mine = ROOM ? store.get("demo." + ROOM) : null;
const recent = (store.get("demo.list") || []).filter((r) => Date.now() - r.at < 24 * 3600e3);

const head = `<header class="dh"><h1>밤예보 AI · 시연 진행판</h1><p>발표자 화면 · 방마다 따로 판, 24시간 뒤 저절로 지워짐</p></header>`;
const visitorUrl = () => `${location.origin}/?r=${ROOM}`;
const ownerUrl = (id, k) => `${location.origin}/shop?r=${ROOM}&s=${id}&k=${k}`;

function toast(t) { $layer.innerHTML = `<div class="toast" role="status">${esc(t)}</div>`; setTimeout(() => ($layer.innerHTML = ""), 1800); }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("주소 복사함"); } catch { toast("복사가 안 돼요, 주소를 길게 눌러 복사해 주세요"); } }

function openPage() {
  $app.innerHTML = `${head}
  <section class="open"><h2>새 시연 방</h2><p>종로·을지로 · 손님 주소 1개 · 골목 가게 8곳 · 처음 22시</p>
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
      <p class="rmeta">${d ? `시연 시각 ${d.prep ? "18시 사장님 준비" : d.clock + "시"} · 가게마다 쿠폰 ${d.quota}장 · 할인은 결제의 ${d.rate}% 넘지 않게` : "불러오는 중"}</p>
      <div class="rbtn"><a href="/city?r=${esc(ROOM)}" target="_blank" rel="noopener">서울시 판</a>${mine && d ? langBtn(d) : ""}${S.rec ? `<button data-act="rec">녹화본 틀기</button>` : ""}${mine ? `<button class="warn" data-act="reset" ${S.busy ? "disabled" : ""}>처음 상태로</button>` : ""}<button data-act="newroom">새 방</button></div></div>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
    ${d ? scenes(d) : ""}
    <p class="numh">이 방 지금까지${d ? ` · ${d.prep ? "18시 사장님 준비, 손님 전" : `19시~${d.clock}시`}` : ""}</p>
    <div class="nums">
      <div><p class="l">티켓</p><p class="v">${n("tickets")}<small>팀${n("fake") ? ` · 가상 ${n("fake")}팀 포함` : ""}</small></p></div>
      <div><p class="l">손님</p><p class="v">${n("people")}<small>명</small></p></div>
      <div><p class="l">계산에 쓴 쿠폰</p><p class="v">${n("used")}<small>장 · 받아 간 ${n("issued")}장</small></p></div>
      <div><p class="l">할인</p><p class="v">${num(n("off"))}<small>원</small></p></div>
      <div><p class="l">수수료</p><p class="v">${num(n("fee"))}<small>원</small></p></div>
    </div>
    ${mine && d ? modeBox(d) : ""}
    ${mine && d ? `<div class="clk" role="group" aria-label="시연 시각">${CLOCKS.map(([h, t]) => `<button data-act="clock" data-h="${h}" aria-pressed="${h === 18 ? d.prep : !d.prep && d.clock === h}" ${S.busy || (d.modes && d.modes.lock) ? "disabled" : ""}>${t}</button>`).join("")}</div>` : ""}
    ${mine && d ? crowdBox(d) : ""}
    <div class="who">
      <div class="vis"><h3>손님 폰 · 심사위원이 찍는 QR</h3><div class="qrb">${qrSvg(visitorUrl(), 220, "손님 주소 QR")}</div>
        <a class="link" href="${esc(visitorUrl())}" target="_blank" rel="noopener">${esc(visitorUrl())}</a>
        <button class="copy" data-act="copy" data-u="${esc(visitorUrl())}">주소 복사</button></div>
      <div class="own"><h3>사장님 폰</h3>
        ${mine ? `<div class="shops">${shops.map((s) => shopRow(s, cp)).join("")}</div>` : `<p class="nokey">사장님 주소는 이 방을 연 기기에서만 보여요</p>`}</div>
    </div>
    ${d ? rideList(d) : ""}
  </section>`;
}
// 밤 시계 셋(설계서 13장): 9월 11일 다시 보기(생활인구, 기본이자 자료·와이파이가 안 될 때 대본 몫) · 어젯밤 다시 보기 · 지금 실제(서울 실시간 인구)
const dayW = (id) => { const [, m, dd] = id.split("-").map(Number); return `${m}월 ${dd}일(${"일월화수목금토"[new Date(id + "T00:00:00Z").getUTCDay()]})`; };
function modeBox(d) {
  const M = d.modes, f = d.fc;
  if (!M) return "";
  const opts = [["replay", `${dayW(M.replay)} 다시 보기`], ["yday", `어젯밤 ${dayW(M.yday)}`], ["live", `지금 실제 ${dayW(M.live)}`]];
  const say = f.short ? `실시간 자료 모자람(${f.short}), 손님·사장님·서울시 화면은 ${dayW(M.replay)} 밤으로 보임`
    : f.src === "rt" ? `서울 실시간 인구 · 마지막으로 받은 시각 ${f.got || "없음"} · 평소 = 지난 ${f.days}밤 같은 시각 평균${f.mode !== "live" ? "" : M.lock ? " · 19~3시라 시연 시각이 실제 시각을 따라감" : " · 19시 전이라 시각 단추로 오늘 밤을 미리 봄"}`
    : "서울 생활인구로 지난 밤을 다시 봄 · 시각 단추로 장면을 넘김";
  return `<div class="mode"><p class="numh">보여 줄 밤</p><div class="clk" role="group" aria-label="보여 줄 밤">${opts.map(([k, t]) => `<button data-act="mode" data-m="${k}" aria-pressed="${f.mode === k}" ${S.busy ? "disabled" : ""}>${esc(t)}</button>`).join("")}</div>
    <p class="msay${f.short ? " warn" : ""}" role="status">${esc(say)}</p></div>`;
}
function langBtn(d) {
  const on = d.stage && d.stage.lang === "th";
  return `<button data-act="lang" aria-pressed="${on}" ${S.busy ? "disabled" : ""}>${on ? "원래 언어로" : "태국어로 바꾸기"}</button>`;
}
// 장면 셋: 방을 연 기기는 장면을 누를 수 있음(서울시 판이 따라옴), 지금 장면의 세 줄만 크게
function scenes(d) {
  const cur = (d.stage && d.stage.scene) || 1, sc = SCENES[cur - 1];
  const tt = (x) => esc(typeof x.t === "function" ? x.t(d) : x.t);
  const step = (x, i) => mine
    ? `<button data-act="scene" data-n="${i + 1}" aria-pressed="${cur === i + 1}" ${S.busy ? "disabled" : ""}><i>${i + 1}</i>${tt(x)}</button>`
    : `<span ${cur === i + 1 ? 'aria-current="step"' : ""}><i>${i + 1}</i>${tt(x)}</span>`;
  return `<div class="scn"><div class="steps" role="group" aria-label="장면">${SCENES.map(step).join("")}</div>
    <dl class="say"><dt>볼 것</dt><dd>${esc(sc.see)}</dd><dt>AI가 한 일</dt><dd>${esc(typeof sc.ai === "function" ? sc.ai(d) : sc.ai)}</dd><dt>좋은 점</dt><dd>${sc.good(d)}</dd></dl></div>`;
}
// 22시 손님 몰림 장면(처음 보는 발표자 「단추가 없어서 무대에서 제일 불안」): 가상 손님 3팀(한식 4·3·2명)이 차례로 지금 코스를 받음,
//   손님 폰과 같은 규칙이라 앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로, 심사위원 폰 코스에서도 자리 찬 가게가 빠짐
function crowdBox(d) {
  const r = S.crowd;
  const team = (x) => `<li><b>${x.people}명</b><span>${x.stops.length ? esc(x.stops.join(" → ")) : "자리 없음, 못 보냄"}</span>${x.full.length ? `<em>${esc(x.full.join("·"))} 빈자리 모자람${x.menu ? "" : ", 한식 자리가 없어 다른 메뉴로"}</em>` : ""}${(x.full2 || []).length ? `<em>2차 ${esc(x.full2.join("·"))} 빈자리 모자람</em>` : ""}</li>`;
  return `<div class="crowd"><div class="ch"><button data-act="crowd" ${S.busy || d.prep ? "disabled" : ""}>가상 손님 3팀 보내기</button>
    <p>${d.prep ? "18시 준비 때는 영업 전, 22시로 넘긴 뒤 눌러요" : "한식 4·3·2명 팀이 차례로 지금 코스를 받음 · 앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로"}</p></div>
    ${r ? `<ol aria-label="방금 보낸 가상 손님">${r.map(team).join("")}</ol>` : ""}</div>`;
}
function playRec() {
  $layer.innerHTML = `<div class="vid" role="dialog" aria-label="녹화본"><video src="/rec/demo.mp4" controls autoplay playsinline></video><button data-act="vclose">닫기</button></div>`;
}
// 같이 타기 묶음(성별은 안 보임): 방향 · 출발편 · 몇 명, 3명 안 찬 묶음에 가상 손님 넣기
function rideList(d) {
  const g = d.rides.groups;
  return `<div class="rides"><div class="rh"><h3>같이 타기</h3><p>신청 ${d.rides.people}명 · 함께 탈 차 ${d.rides.matched}대 · 혼자 기다림 ${d.rides.waiting}명 · 성별끼리 따로 묶음(성별은 안 보임)</p></div>
    ${g.length ? `<ul>${g.map((x) => `<li><b>${esc(x.dir)} · ${esc(x.slot)}</b><span>${x.n}명${x.fake ? `(가상 손님 ${x.fake}명 포함)` : ""} · ${x.n >= 2 ? "묶임" : "기다림"} · ${esc(x.t)} 신청</span>
      ${mine && x.n < 3 && x.n > x.fake ? `<button data-act="fake" data-g="${esc(x.g)}" ${S.busy ? "disabled" : ""}>가상 손님 한 명</button>` : ""}</li>`).join("")}</ul>`
      : `<p class="none">아직 신청 없음, 손님 폰 첫 화면 막차 띠나 티켓의 「귀가」 줄에서 같이 타기를 눌러 보세요</p>`}</div>`;
}
function shopRow(s, cp) {
  const k = mine.keys[s.id];
  if (!k) return "";
  const u = ownerUrl(s.id, k), p = cp && cp.per[s.id], fb = !("plan" in s) && cp && fullBy({ cp }, s); // 오는 손님으로 빈자리 다 참(#43)
  return `<div class="shop"><div class="qrb">${qrSvg(u, 96, s.name + " 사장님 주소 QR")}</div>
    <div><b>${esc(s.name)}</b><p class="st"><i style="background:${fb ? DOT.만석 : DOT[s.status] || "var(--l3)"}"></i>${fb ? `오는 손님으로 빈자리 참 · 사장님이 누른 것 ${esc(s.status)}` : esc(s.status)}${"plan" in s ? ` · ${s.plan ? PLAN[s.plan] : "아직 안 고름"}` : p ? ` · 받은 쿠폰 ${p.issued}장 중 ${p.used}장 씀 · 남은 ${p.left}장` : ""}</p>
    ${p && p.coming.people && !("plan" in s) ? `<p class="cm ${p.coming.people >= (s.seats || 0) ? "full" : ""}">오는 중 ${p.coming.people}명 · ${p.coming.people >= (s.seats || 0) ? `빈자리 ${s.seats || 0}석 참` : `빈자리 ${s.seats}석 중 ${s.seats - p.coming.people}석 남음`}</p>` : ""}${p && p.later && p.later.people && !("plan" in s) ? `<p class="cm">2차로 올 예정 ${p.later.people}명</p>` : ""}
    <a href="${esc(u)}" target="_blank" rel="noopener">사장님 화면 열기</a></div></div>`;
}

const render = () => (ROOM ? roomPage() : openPage());
if (ROOM) {
  connect({ onSnap: (d) => { S.snap = d; render(); } });
  fetch("/data.json").then((r) => r.json()).then((D) => { S.D = D; render(); }).catch(() => {});
  fetch("/api/status").then((r) => r.json()).then((j) => { S.rec = !!j.rec; render(); }).catch(() => {});
}
render();

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "copy") return copy(b.dataset.u);
  if (a === "rec") return playRec();
  if (a === "vclose") { $layer.innerHTML = ""; return; }
  if (a === "scene" || a === "lang") {
    S.busy = true; S.err = ""; render();
    const body = a === "scene" ? { admin: mine.admin, scene: +b.dataset.n } : { admin: mine.admin, lang: S.snap.stage && S.snap.stage.lang === "th" ? "" : "th" };
    const r = await api("stage", body);
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else if (a === "lang") toast(body.lang ? "손님 폰 태국어로" : "손님 폰 원래 언어로");
    return render();
  }
  if (a === "open") {
    S.busy = true; S.err = ""; render();
    const r = await api("room", {});
    S.busy = false;
    if (!r.ok || !r.data.room) { S.err = r.data.error || "방을 못 열었어요, 다시 눌러 주세요"; return render(); }
    store.set("demo." + r.data.room, { keys: r.data.keys, admin: r.data.admin, at: Date.now() });
    store.set("demo.list", [{ room: r.data.room, at: Date.now() }, ...recent].slice(0, 5));
    location.href = "/demo?r=" + r.data.room;
  }
  if (a === "mode") {
    S.busy = true; S.err = ""; render();
    const r = await api("mode", { mode: b.dataset.m, admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast("보여 줄 밤 바꿈");
    return render();
  }
  if (a === "clock" || a === "fake") {
    S.busy = true; S.err = ""; render();
    const r = a === "clock" ? await api("clock", { h: +b.dataset.h, admin: mine.admin }) : await api("fake", { g: b.dataset.g, admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast(a === "clock" ? "시연 시각 바꿈" : "가상 손님 넣음");
    return render();
  }
  if (a === "crowd") {
    S.busy = true; S.err = ""; render();
    const r = await api("crowd", { admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else { S.crowd = r.data.teams; toast(`가상 손님 ${r.data.teams.filter((x) => x.stops.length).length}팀 보냄`); }
    return render();
  }
  if (a === "newroom") {
    if (!confirm(`새 방을 열면 ${ROOM}번 방에 들어온 손님·사장님 폰과 끊겨요, 새 방으로 갈까요?`)) return;
    location.href = "/demo";
    return;
  }
  if (a === "reset") {
    if (!confirm(`${ROOM}번 방을 처음 상태로 되돌릴까요? 티켓·쿠폰 기록이 지워져요`)) return;
    S.busy = true; S.err = ""; render();
    const r = await api("reset", { admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else { S.crowd = null; toast("처음 상태로 되돌림"); }
    render();
  }
});
