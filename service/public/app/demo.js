// 시연 관리자 화면(발표자 화면, 진행하는 사람이 PC로 봄, 「시험용 방」은 개발 도구처럼 읽힌다는 2회차 심사로 이름 바꿈 #39): 방을 열면 손님 주소 1개 + 골목 가게 8곳 사장님 주소(QR)를 줌
// 방마다 따로 판이라 여러 사람이 동시에 시험해도 안 섞임, 24시간 뒤 저절로 지워짐, 사장님 열쇠는 방을 연 이 기기에만 둠
// 방을 연 기기만: 시연 시각(18시·22시·0시·1시) 바꾸기, 택시 합승에 가상 손님 한 명 넣기(혼자 시험할 때 매칭 완료 화면을 보려고)
// 시연 관리자 화면(발표자만 봄, 설계서 13장): 장면 셋마다 「볼 것 · AI가 한 일 · 좋은 점」 한 줄씩, 장면을 누르면 서울시 화면이 그 탭으로,
//   「태국어로 바꾸기」는 이 방 손님 앱을 모두 태국어로(다시 누르면 각자 원래 언어로), 「녹화본 틀기」는 /rec/demo.mp4가 있을 때만(없으면 회색 「녹화본 없음」, #63 점검 22)
// #63 점검(12/10 밤): 손님 QR은 오른쪽에 늘 크게(사장님 QR 8개는 접힌 칸 안, 가게 열쇠가 들어 있어 객석에서 찍지 않게),
//   장면마다 누를 단추만 순서대로(장면 1·2를 고르면 22시로), 보여 줄 밤은 「설정」 접힘, 처음 상태로·새 방은 아래 회색 줄,
//   「발표 화면」(F 키)을 켜면 장면 제목·세 줄·좋은 점 숫자 하나·손님 QR만 크게, 화면에 「심사위원」 같은 대회 말을 쓰지 않음
import { ROOM, esc, won, num, store, connect, api, qrSvg, level, stName } from "./ui.js";
import * as SC from "./score.js";
import { fullBy, freeSeats, nextHour, closedNow } from "./course.js";
import { wentOf } from "./brief.js";
import { pinTag, pinFlip } from "./pintag.js";
import { hr } from "./aistrip.js";
import AM from "./alleymap_data.js";
import { LOOK } from "./look.js"; // 가게 사진은 같은 메뉴 예시 사진(새 가게 id로 된 사진 파일은 없음)
import { nvUnder, xyOf } from "./nvbase.js";

const $app = document.getElementById("app"), $layer = document.getElementById("layer");
const DOT = { 여유: "var(--k1)", 보통: "var(--k2)", 만석: "var(--k4)" };
// 18시 = 사장님 준비 때(사장님 앱에 12시 예보·18시 할인 제안, 시계는 19시), 22시로 넘기면 영업 중
const CLOCKS = [[18, "18시 · 사장님 준비"], [22, "22시"], [0, "0시 · 막차 전"], [1, "1시 · 막차 뒤"]];
const PLAN = { y: "할인 등록", n: "오늘은 안 함" };
const S = { snap: null, busy: false, err: "", V: null, rec: false, ai: false, crowd: null, set: false, own: false, pres: false };
const mine = ROOM ? store.get("demo." + ROOM) : null;
const recent = (store.get("demo.list") || []).filter((r) => Date.now() - r.at < 24 * 3600e3);
if (ROOM) S.pres = store.get("demo.pres") === ROOM; // 발표 중 새로 고쳐도 발표 화면 그대로
const md = (id) => { const [, m, dd] = id.split("-").map(Number); return `${m}월 ${dd}일`; };
const rt = (d) => d.fc.src === "rt";
const NB = (V) => V && V.새붐빔 && (V.새붐빔.전체 || V.새붐빔.겨울봄); // 새로 붐빈 동·시간(12/15부터 「전체」 48주, 옛 판 「겨울봄」)
// 장면 셋: 좋은 점은 숫자 하나(n)와 그 뜻(t), 덧붙임(s), 숫자는 검증 숫자(verify.json)와 오늘 밤 방 기록에서만
const SCENES = [
  // 시안 B(12/14 기획자 지시): 제목·세 칸으로 「큰길 붐빔 → 골목 빈자리 → 나눠 보냄」이 3초에 읽히게, 좋은 점 숫자는 검증 숫자 파일(verify.json)에서
  //   제목은 기능을 말함(1시간 뒤 큰길 붐빔 예보와 골목 가게 빈자리), 예보가 붐빔(+10% 넘게)이 아니면 「큰길 붐빔」이 거짓이 되므로 「붐빔 예보」로
  { t: (d) => { const { lvl } = nextFc(d); return `${md(d.fc.night)} 밤, 1시간 뒤 ${lvl.lv >= 3 ? "큰길 붐빔 예보" : "붐빔 예보"}와 골목 가게 빈자리`; },
    see: "서울시 화면 「오늘 밤」: 큰길 붐빔 예보와 골목 가게 빈자리",
    // 실시간 밤(지금 실제·어젯밤) 예보는 AI 모델이 아님(1시간 뒤 = 실시간 도시데이터 인구 예측, 12/15 결과16 · 낮 12시 = 지난 4주 같은 요일 변화), 발표자가 「AI가 한 일」로 잘못 말하지 않게(#38)
    ai: (d) => rt(d) ? "실시간 밤 1시간 뒤 예보는 실시간 도시데이터 인구 예측을 받아 씀(낮 12시 예보는 지난 4주 같은 요일 변화로 계산) · AI 모델 예보와 경보 정확도는 9월 11일 다시 보기" : "낮 12시·저녁 6시에 오늘 밤 붐빌 시간을 미리 예보, 밤에는 1시간마다 다시",
    // 큰 숫자는 AI와 같은 크기의 비교 상대(AI 없이 흐름만 따라가기)를 나란히(시안 심사: 「10번 중 7번」만 두면 「70%면 보통」으로 읽힘)
    good: () => { const V = S.V, R = V && V.저녁6시 && V.저녁6시.줄, a = R && R.find((r) => r.종류 === "ai"), fl = R && R.find((r) => r.이름 === "흐름 따라가기");
      // 12/16 기획자 지시(④): 큰 숫자는 서울시 혼잡도 예측과 비교한 잘못된 경보(실시간 다섯 밤), 63%는 받침 줄로
      const D = V?.서울시예측?.단계, A = D?.AI, Sx = D?.서울시표시;
      // 대표 성적 한 벌(score.js top, 첫 화면·서울시 화면과 같은 말): 1시간 전 붐빔 예보 경보 정확도(지난주 그대로 예측) · 잘못된 경보 비율 배수, 지난주 그대로 예측의 뜻은 /ai에만
      //   「서울 생활인구만 볼 때」와 견주던 옛 분기는 뺌(같은 AI를 화면마다 다른 상대와 견주면 36%냐 79%냐 헷갈림)
      const T = SC.top(V);
      if (T) return { n: `경보 정확도 ${T.acc}%`, t: `1시간 전 붐빔 예보 · ${SC.CMP} ${T.accOld}% · 잘못된 경보 비율 ${T.far}%(${SC.CMP} ${T.farOld}%)`, bars: [["밤예보 AI", T.far, `${T.far}%`], [SC.CMP, T.farOld, `${T.farOld}%`]], bt: `잘못된 경보 비율(붐빈다 했는데 붐비지 않은 비율) · ${SC.TESTED}` };
      if (A && Sx && Sx.헛경보 > A.헛경보) return { n: `잘못된 경보 ${num(Sx.헛경보)} : ${num(A.헛경보)}`, t: `서울시 혼잡도 예측 ${num(Sx.헛경보)}번, 밤예보 AI ${num(A.헛경보)}번 · 실시간 ${D.시험밤}밤 · 혼잡 단계 맞힘 서울시 ${Math.round(Sx.같음)}%, 밤예보 AI ${Math.round(A.같음)}%`, bars: [["밤예보 AI", A.헛경보, `${num(A.헛경보)}번`], ["서울시 혼잡도 예측", Sx.헛경보, `${num(Sx.헛경보)}번`]], bt: `잘못된 경보(붐빈다 했는데 붐비지 않음) · 서울시 실시간 도시데이터 ${D.시험밤}밤` }; // 받침 근거(48주 검증 틀린 예보 63% 적음)는 AI 검증 결과 페이지에
      return a && fl ? { n: `${Math.round(a.맞음 / 10)}번 대 ${Math.round(fl.맞음 / 10)}번`, t: "저녁 6시 「오늘 밤 붐빔」 예보 10번 중 맞은 수, AI 대 AI 없이 흐름만 따라가기", s: `잘못된 경보 ${num(a.헛경보)}번 대 ${num(fl.헛경보)}번${NB(V) ? ` · 새로 붐빌 곳을 저녁 6시에 미리 잡음 ${num(NB(V).ai)}개 대 ${num(NB(V).흐름)}개(${NB(V).이름 || "겨울·봄 24주"})` : ""} · 학습에 안 쓴 ${V.가을.이름}` } : null; },
    acts: () => [`<a class="act" href="/city?r=${esc(ROOM)}#today" target="_blank" rel="noopener">서울시 화면 「오늘 밤」 열기</a>`, scanBox()] },
  // 장면 2(#63 점검 13): 볼 것은 한 줄, 좋은 점은 할인 규칙이 아니라 「자리만큼 나눔」과 방 기록의 매출·중개 수수료(할인 규칙은 발표자 말로)
  { t: () => "직접 써 보기", see: "내 폰으로 코스 받고 계산대 QR 찍기 → 사장님 앱·서울시 화면이 바로 바뀜",
    ai: (d) => rt(d) ? "외국어 손님 앱은 AI 번역(태국어로 바꾸기), 첫 화면 1시간 뒤 예보는 실시간 밤이라 실시간 도시데이터 인구 예측을 받아 씀" : "첫 화면 맨 위에 1시간 뒤 붐빔 예보, 외국어 손님 앱은 AI 번역(태국어로 바꾸기)",
    // #64: 큰 숫자 옆 제목이 숫자 이름이 아니라 방법 문장이라 따로 놂 → 장면 1·3처럼 제목은 숫자 이름, 방법은 아래 작은 줄
    good: (d) => ({ n: won(d.cp.amount), t: `골목 가게 매출 · 쿠폰 사용 ${d.cp.used}건`, s: `앞 팀이 자리를 채운 가게는 빠지고 다음 팀은 빈 골목 가게로, 중개 수수료 ${won(d.cp.fee)}` }),
    acts: (d) => [crowdBox(d), `<p class="act tx">오른쪽 QR을 내 폰으로 찍기 → 코스 받고 계산대 QR</p>`,
      `<button class="act" data-act="sclock" data-h="0" aria-pressed="${!d.prep && d.clock === 0}" ${S.busy || (d.modes && d.modes.lock) ? "disabled" : ""}>0시로 · 막차 전 택시 합승</button>`] },
  // 장면 3: 서울시 화면 「일·월·년 통계」(발달상권 10곳 밤 인구 2017~2026년), 점 있는 밤은 눌러서 그 밤 AI 예보와 실제
  { t: () => "일·월·년 통계", see: "서울시 화면 「일·월·년 통계」: 발달상권 10곳 밤 인구를 일별·월별·연도별로, 아래 서울시 건의",
    ai: () => "점 있는 밤을 누르면 그 밤 시각마다 AI 예보와 실제를 견줌, 서울시 건의 칸의 올빼미버스 제안은 귀가 예보 AI로 만듦",
    good: (d) => { const w = wentOf(d.cp); return { n: w == null ? "–" : `${w}%`, t: "골목 가게로 간 비율", s: d.cp.tickets ? `코스 받은 ${d.cp.tickets}팀 중 ${d.cp.went}팀이 골목 가게에서 계산` : "코스 받은 팀 없음" }; },
    acts: () => [`<a class="act" href="/city?r=${esc(ROOM)}#stats" target="_blank" rel="noopener">서울시 화면 「일·월·년 통계」 열기</a>`] },
];

const head = () => `<header class="dh"><h1><a class="hm" href="/" target="_top" title="처음 화면"><i aria-hidden="true"></i>밤예보 AI</a> · 시연 관리자 화면</h1><p>방마다 따로 판 · 24시간 뒤 자동 삭제</p>${ROOM && S.snap && !S.snap.noroom ? `<button class="pbtn" data-act="pres" aria-pressed="${S.pres}">발표 화면 <kbd>F</kbd></button>` : ""}</header>`;
const visitorUrl = () => `${location.origin}/?r=${ROOM}`;
const ownerUrl = (id, k) => `${location.origin}/shop?r=${ROOM}&s=${id}&k=${k}`;

function toast(t) { $layer.innerHTML = `<div class="toast" role="status">${esc(t)}</div>`; setTimeout(() => ($layer.innerHTML = ""), 1800); }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("주소 복사함"); } catch { toast("복사가 안 돼요, 주소를 길게 눌러 복사해 주세요"); } }

// 골목 가게 수(가게를 넓힐 때마다 글이 낡지 않게 shops.json에서 셈)
let NALLEY = 0;
fetch("/shops.json").then((r) => r.json()).then((j) => { NALLEY = j.shops.filter((x) => x.street === "골목").length; if (document.querySelector(".open h2")) openPage(); }).catch(() => {});
function openPage() {
  $app.innerHTML = `${head()}
  <section class="open"><h2>새 시연 방</h2><p>종로·을지로 · 손님 주소 1개${NALLEY ? ` · 골목 가게 ${NALLEY}곳` : ""} · 처음 22시</p>
    ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
    <button class="cta" data-act="open" ${S.busy ? "disabled" : ""}>${S.busy ? "여는 중" : "방 열기"}</button>
    ${recent.length ? `<p class="recent">이 기기에서 연 방 ${recent.map((r) => `<a href="/demo?r=${esc(r.room)}">${esc(r.room)}</a>`).join("")}</p>` : ""}</section>`;
}

function roomPage() {
  const d = S.snap;
  document.body.classList.toggle("pres", !!(S.pres && d && !d.noroom));
  if (d && d.noroom) {
    $app.innerHTML = `${head()}<section class="open"><h2>없는 방이에요</h2><p>${esc(ROOM)}번 방은 지워졌거나 열린 적이 없어요</p><a class="cta" href="/demo" style="display:flex;align-items:center;justify-content:center;max-width:360px;margin:28px auto 0;text-decoration:none">새 방 열기</a></section>`;
    return;
  }
  const cp = d ? d.cp : null, shops = d ? d.shops : [];
  const n = (k) => (cp ? cp[k] : 0);
  $app.innerHTML = `${head()}
  <section class="room">
    <div class="lc">
      <div class="rhead"><p class="rno">참여 코드<b>${esc(ROOM)}</b></p>
        <p class="rmeta">${d ? `시연 시각 ${d.prep ? "18시 사장님 준비" : d.clock + "시"} · 가게마다 쿠폰 ${d.quota}장 · 할인은 결제 금액의 ${d.rate}%(1인 최대 금액은 가게마다)` : "불러오는 중"}</p>
        <div class="rbtn"><a href="/city?r=${esc(ROOM)}#today" target="_blank" rel="noopener">서울시 화면</a>${mine && d ? langBtn(d) : ""}${S.rec ? `<button data-act="rec">녹화본 틀기</button>` : `<span class="norec">녹화본 없음</span>`}</div></div>
      ${S.err ? `<p class="err">${esc(S.err)}</p>` : ""}
      ${d ? scenes(d) : ""}
      <p class="numh">오늘 밤 지금까지${d ? ` · ${d.prep ? "18시 사장님 준비, 손님 전" : `19시~${d.clock}시`}` : ""}</p>
      <div class="nums">
        <div><p class="l">쿠폰 받은 팀</p><p class="v">${n("tickets")}<small>팀${n("fake") ? ` · 가상 ${n("fake")}팀 포함` : ""}</small></p></div>
        <div><p class="l">손님</p><p class="v">${n("people")}<small>명</small></p></div>
        <div><p class="l">사용한 쿠폰</p><p class="v">${n("used")}<small>장 · 받아 간 ${n("issued")}장</small></p></div>
        <div><p class="l">할인</p><p class="v">${num(n("off"))}<small>원</small></p></div>
        <div><p class="l">중개 수수료</p><p class="v">${num(n("fee"))}<small>원</small></p></div>
      </div>
      ${mine && d ? clockRow(d) : ""}
      ${mine && d ? modeBox(d) : ""}
      ${d ? rideList(d) : ""}
      <details class="own"${S.own ? " open" : ""}><summary>사장님 앱 연결(발표 전) · 골목 가게 ${shops.length || 8}곳</summary>
        ${mine ? `<div class="shops">${shops.map((s) => shopRow(s, cp)).join("")}</div>` : `<p class="nokey">사장님 주소는 이 방을 연 기기에서만 보여요</p>`}</details>
      ${mine ? `<div class="tail"><button class="warn" data-act="reset" ${S.busy ? "disabled" : ""}>처음 상태로</button><button data-act="newroom">새 방</button></div>` : ""}
    </div>
    <aside class="qrp" aria-label="직접 써 보기">
      <h3>직접 써 보기 · 내 폰으로 찍기</h3>
      <div class="qrb">${qrSvg(visitorUrl(), 320, "손님 주소 QR")}</div>
      <a class="url" href="${esc(visitorUrl())}" target="_blank" rel="noopener">${esc(location.host)}/?r=${esc(ROOM)}</a>
      <button class="copy" data-act="copy" data-u="${esc(visitorUrl())}">주소 복사</button>
    </aside>
  </section>
  ${S.pres ? `<button class="pexit" data-act="pres">발표 화면 끄기 · Esc</button>` : ""}`;
  // 장면 1 지도: 그림 밑에 네이버 지도를 깖(https에서만, 12/17 기획자 지시)
  const mp = $app.querySelector(".s1m .mp");
  // 핀(사진·인원·이름)은 지도 단계와 상관없이 그림 지도일 때와 같은 픽셀 크기로(그림 1칸 약 1.2픽셀일 때 1.7배)
  if (mp) pinFlip(mp);
  if (mp && S1V) nvUnder(mp, mp.querySelector("svg"), S1V, "s1", (k) => { mp.querySelectorAll(".pin").forEach((g) => g.setAttribute("transform", g.getAttribute("transform").replace(/scale\([^)]*\)/, `scale(${(2 / k).toFixed(3)})`))); pinFlip(mp); });
}
// 시각: 장면 단추와 다른 네모 칸 모양(#63 점검 14, 검은 알약 줄 셋이 같아 헷갈림), 장면 1·2를 고르면 22시로 저절로
function clockRow(d) {
  return `<div class="clkw"><span class="cl">시각</span><div class="clk" role="group" aria-label="시연 시각">${CLOCKS.map(([h, t]) => `<button data-act="clock" data-h="${h}" aria-pressed="${h === 18 ? d.prep : !d.prep && d.clock === h}" ${S.busy || (d.modes && d.modes.lock) ? "disabled" : ""}>${t}</button>`).join("")}</div></div>`;
}
// 밤 시계 셋(설계서 13장): 9월 11일 다시 보기(생활인구, 기본이자 자료·와이파이가 안 될 때 대본 몫) · 어젯밤 다시 보기 · 지금 실제(실시간 도시데이터 인구)
//   발표 중에는 바꿀 일이 드물어 「설정」 접힘 안에(#63 점검 14), 접혀 있어도 지금 고른 밤과 경고는 제목 줄에 보임
const dayW = (id) => { const [, m, dd] = id.split("-").map(Number); return `${m}월 ${dd}일(${"일월화수목금토"[new Date(id + "T00:00:00Z").getUTCDay()]})`; };
function modeBox(d) {
  const M = d.modes, f = d.fc;
  if (!M) return "";
  const opts = [["replay", `${dayW(M.replay)} 다시 보기`], ["yday", `어젯밤 ${dayW(M.yday)}`], ["live", `지금 실제 ${dayW(M.live)}`]];
  const say = f.short ? `실시간 자료 모자람(${f.short}), 손님·사장님·서울시 화면은 ${dayW(M.replay)} 밤으로 보임`
    : f.src === "rt" ? `실시간 도시데이터 인구 · 마지막으로 받은 시각 ${f.got || "없음"} · 평소 = 지난 ${f.days}밤 같은 시각 평균${f.mode !== "live" ? "" : M.lock ? " · 19~3시라 시연 시각이 실제 시각을 따라감" : " · 19시 전이라 시각 단추로 오늘 밤을 미리 봄"}`
    : "서울 생활인구로 지난 밤을 다시 봄 · 시각 단추로 장면을 넘김";
  const curT = (opts.find(([k]) => k === f.mode) || opts[0])[1];
  return `<details class="set"${S.set ? " open" : ""}><summary>설정 · 보여 줄 밤 <b>${esc(curT)}</b>${f.short ? `<em>실시간 자료 모자람</em>` : ""}</summary>
    <div class="mode"><div class="clk" role="group" aria-label="보여 줄 밤">${opts.map(([k, t]) => `<button data-act="mode" data-m="${k}" aria-pressed="${f.mode === k}" ${S.busy ? "disabled" : ""}>${esc(t)}</button>`).join("")}</div>
    <p class="msay${f.short ? " warn" : ""}" role="status">${esc(say)}</p></div></details>`;
}
function langBtn(d) {
  const on = d.stage && d.stage.lang === "th";
  return `<button data-act="lang" aria-pressed="${on}" ${S.busy ? "disabled" : ""}>${on ? "원래 언어로" : "태국어로 바꾸기"}</button>`;
}
// 다음 시각 동네 예보(손님 첫 화면 nextFc와 같은 규칙: 1시간 전 다시 예보, 없으면 낮 12시 예보)
function nextFc(d) {
  const fc = d.fc, nx = nextHour(fc, d.clock), i = fc.h.indexOf(nx);
  const p = i < 0 ? null : (fc.r && fc.r[i] != null ? fc.r[i] : fc.n[i]), n = i < 0 ? null : fc.n[i];
  return { nx, p, n, lvl: p == null ? { lv: 0, name: "–" } : level(p) };
}
const sign = (x) => (x > 0 ? "+" : "") + x;
// 장면 1 그림(12/16 #101 기획자 지시):
//   흰 상자 세 칸(큰길·골목 점·나눠 보냄 글)을 첫 화면 1분 소개 영상 장면 2·4와 같은 그림으로 바꿈
//   왼쪽: 그 밤 시각마다 평소보다 몇 %(막대, 다음 시각 막대에 예보 이름표), 오른쪽: 을지로3가 실제 지도(© OpenStreetMap 기여자, ODbL)에 큰길 붐빔 띠와 골목 가게 셋, 역에서 걷는 길에 4·3·2명
//   글은 옛 세 칸 글 그대로(새 문구 없음), 숫자는 방 스냅샷(d.fc·d.shops)에서만
let S1V = null;
const LVC = ["var(--c2)", "var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)"];
function stage1(d) {
  const fc = d.fc, { nx, p, n, lvl } = nextFc(d);
  const vals = fc.h.map((h, k) => (fc.r && fc.r[k] != null ? fc.r[k] : fc.n && fc.n[k] != null ? fc.n[k] : 0)), mx = Math.max(...vals, 10), ni = fc.h.indexOf(nx);
  const dw = "일월화수목금토"[new Date(fc.night + "T00:00:00Z").getUTCDay()];
  const chg = p != null && n != null && Math.abs(p - n) >= 3, who = rt(d) ? "낮 12시 예보" : "낮 12시 AI 예보";
  const why = n == null ? "" : chg ? `${who} ${sign(n)}%에서 ${p > n ? "올림" : "내림"}` : `${who} ${sign(n)}% 그대로`;
  const top = vals.indexOf(Math.max(...vals)), say = (k) => k === 0 || k === top || k === ni || k === vals.length - 1;
  const bars = fc.h.map((h, k) => `<div class="b l${level(vals[k]).lv}${k === ni ? " pk" : ""}"><u>${say(k) ? esc(sign(vals[k])) + "%" : ""}</u><i style="height:${Math.max(4, Math.round((Math.max(vals[k], 0) / mx) * 100))}%"></i><s>${h}시</s></div>`).join("");
  const open = d.shops.filter((s) => s.status !== "만석" && !closedNow(d, s)).map((s) => ({ s, f: freeSeats(d, s) })).filter((x) => x.f > 0), seats = open.reduce((a, x) => a + x.f, 0);
  // 세 가게는 서로 100m(그림 56칸) 넘게 떨어진 곳을 먼저(12/17 가게를 넓힌 뒤 역 옆 세 집이 붙어 이름표가 겹침, 「흩어지는 느낌」)
  // 가게 자리는 실제 좌표(ll)로(12/17 기획자 지시), 없으면 그림 지도 자리
  const XY = (s) => (Array.isArray(s.ll) && s.ll.length === 2 ? xyOf(s.ll) : AM.shops[s.id] ? [AM.shops[s.id].x, AM.shops[s.id].y] : null);
  const used = new Set(), can = (o, k) => o.f >= k && !used.has(o.s.id) && AM.shops[o.s.id] && !AM.shops[o.s.id].out;
  const far = (o) => [...used].every((u) => { const a = XY(d.shops.find((x) => x.id === u)), b = XY(o.s); return Math.hypot(a[0] - b[0], a[1] - b[1]) >= 56; });
  // 그리고 역에서 동서 170m·남북 100m 안(네이버 지도 17단계 한 칸에 셋이 다 들어와 핀이 작아지지 않게)
  const near = (o) => { const q = XY(o.s); return Math.abs(q[0] - AM.sta[0]) <= 95 && Math.abs(q[1] - AM.sta[1]) <= 56; };
  const teams = [4, 3, 2].map((k) => { const x = open.find((o) => can(o, k) && far(o) && near(o)) || open.find((o) => can(o, k) && far(o)) || open.find((o) => can(o, k)); if (x) used.add(x.s.id); return { k, x }; });
  const shown = teams.filter((t) => t.x); // 제목 숫자는 지도에 그린 가게만(12/16 심사 「7곳·45석인데 지도엔 3곳」)
  // 걷는 길은 길 그물 끝까지, 거기서 실제 가게 자리까지는 점선으로 이음
  const routes = teams.filter((t) => t.x && AM.path["@>" + t.x.s.id]).map((t) => { const P = AM.path["@>" + t.x.s.id], e = P.match(/[-\d.]+[ ,][-\d.]+\s*$/), q = XY(t.x.s); const lk = e && q ? `<path class="rt lk" d="M${e[0].trim().replace(",", " ")}L${q[0].toFixed(1)} ${q[1].toFixed(1)}"/>` : ""; return `<path class="rt" d="${P}"/>${lk}`; }).join("");
  // 가게 표 두 갈래(12/17 기획자 지시): 골목은 청록 「빈자리 n석」, 큰길 참여 가게는 분홍 「웨이팅 n팀」
  //   글씨는 1440 폭에서 15px 넘게(px 2 → 1.7, 서울시63 화면시험 「지도 표 13.7px」)
  const seatTx = (t) => `빈자리 ${t.x.f}석`, vmax = teams.filter((t) => t.x).map(seatTx).sort((a, b) => b.length - a.length)[0] || "";
  const pins = teams.filter((t) => t.x).map((t) => { const q = XY(t.x.s); return `<g class="pin" transform="translate(${q[0].toFixed(1)},${q[1].toFixed(1)}) scale(1.7)">${pinTag(t.x.s.name, seatTx(t), vmax, 1.7)}</g>`; }).join("");
  // 보기: 역과 고른 가게 셋(이름표 폭 포함)이 모두 들어오게, 남는 쪽은 바탕 지도가 채움(meet)
  const pts = [AM.sta, ...teams.filter((t) => t.x).map((t) => XY(t.x.s))];
  const vx0 = Math.min(...pts.map((q) => q[0])) - 140, vx1 = Math.max(...pts.map((q) => q[0])) + 140, vy0 = Math.min(...pts.map((q) => q[1])) - 46, vy1 = Math.max(...pts.map((q) => q[1])) + 30;
  // 길 이름: 가게 핀·인원 표지·가게 이름·역 둘레와 보기 가장자리는 건너뜀(겹치거나 잘리지 않게)
  const box = [[AM.sta[0] - 20, AM.sta[1] - 40, AM.sta[0] + 130, AM.sta[1] + 15], ...teams.filter((t) => t.x).map((t) => { const [x, y] = XY(t.x.s); return x > 300 ? [x - 170, y - 50, x + 30, y + 30] : [x - 30, y - 50, x + 170, y + 30]; })];
  // 큰길 웨이팅 가게는 이 보기 안에 들어오는 곳만(보기를 넓히면 골목 핀이 작아짐), 이름은 첫 낱말(청와옥 등)
  const wl = d.wait || {};
  const wxy = []; // 큰길 웨이팅 핀 자리(역 이름표가 핀 이름표와 겹치면 역 이름은 뺌)
  const wpins = (d.main || []).filter((s) => s.join && wl[s.id] && (AM.main[s.name] || Array.isArray(s.ll))).map((s) => { const [x, y] = Array.isArray(s.ll) && s.ll.length === 2 ? xyOf(s.ll) : AM.main[s.name]; if (x < vx0 + 70 || x > vx1 - 70 || y < vy0 + 34 || y > vy1 - 4) return ""; const tx = `웨이팅 ${wl[s.id].n}팀`; wxy.push([x, y]); return `<g class="pin jam" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(1.7)">${pinTag(s.name.split(" ")[0], tx, tx, 1.7)}</g>`; }).join("");
  const ok = (q) => q[0] > vx0 + 50 && q[0] < vx1 - 50 && q[1] > vy0 + 18 && q[1] < vy1 - 8 && box.every(([a, b, c, e]) => q[0] < a || q[0] > c || q[1] < b || q[1] > e);
  const lab = AM.labels.map((l) => { const c = l.c.find(ok); if (!c) return ""; return `<text class="rl" x="${c[0]}" y="${c[1]}"${c[2] ? ` transform="rotate(${c[2]} ${c[0]} ${c[1]})"` : ""} text-anchor="${c[3]}">${esc(l.n[0])}</text>`; }).join("");
  // 네이버 지도 바탕을 깔 때 꼭 보일 범위: 역·가게 둘레(이름표는 핀 크기 맞춤으로 늘 같은 픽셀이라 넓게 잡지 않음)
  S1V = [Math.min(...pts.map((q) => q[0])) - 40, Math.min(...pts.map((q) => q[1])) - 30, Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0])) + 80, Math.max(...pts.map((q) => q[1])) - Math.min(...pts.map((q) => q[1])) + 50];
  const map = `<svg viewBox="${Math.round(vx0)} ${Math.round(vy0)} ${Math.round(vx1 - vx0)} ${Math.round(vy1 - vy0)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="을지로3가역 둘레 지도: 큰길 붐빔, 골목 가게 셋으로 나눠 보냄"><defs><clipPath id="s1c"><circle r="9.5"/></clipPath><filter id="s1g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
    <rect class="mbg" x="-400" y="-400" width="1200" height="1200" fill="#0F1528"/><path class="bld" d="${AM.bld}"/><path class="al" d="${AM.alley}"/><path class="big" d="${AM.big}"/>
    <path class="heat g" d="${AM.band}" style="stroke:${LVC[lvl.lv] || LVC[0]}"/><path class="heat" d="${AM.band}" style="stroke:${LVC[lvl.lv] || LVC[0]}"/>${lab}${routes}
    <g class="sta" transform="translate(${AM.sta[0]},${AM.sta[1]})"><circle r="5"/>${wxy.some(([x, y]) => x > AM.sta[0] - 60 && x < AM.sta[0] + 150 && y > AM.sta[1] - 60 && y < AM.sta[1] + 5) ? "" : `<text x="9" y="-9">을지로3가역</text>`}</g>${wpins}${pins}</svg>`;
  return `<div class="st1">
    <figure class="s1c"><figcaption><b>${esc(md(fc.night))}(${dw}) 밤 ${esc(d.area || "종로·을지로")}</b><span>평소 ${dw}요일보다</span></figcaption>
      ${ni >= 0 ? `<p class="call"><b>큰길 · ${esc(hr(nx))} ${esc(lvl.name)} 예상</b><em>${p == null ? "–" : esc(sign(p)) + "%"}</em>${why ? `<small>${esc(why)}</small>` : ""}</p>` : ""}
      <div class="bars">${bars}</div><p class="lg" aria-label="막대 색">${[[2, "보통"], [3, "약간 붐빔"], [4, "붐빔"]].map(([v, t]) => `<span class="l${v}"><i></i>${t}</span>`).join("")}</p></figure>
    <figure class="s1m"><figcaption><b>골목 가게 ${shown.length}곳 · 빈자리 ${num(shown.reduce((a, t) => a + t.x.f, 0))}석</b><span>자리만큼 나눠 보냄 · 한 가게로 몰리지 않게</span></figcaption>
      <div class="mp">${map}</div><p class="mpn"><span class="osm">© OpenStreetMap</span><span>실제 가게 자리</span></p></figure></div>`;
}
// 장면 셋: 방을 연 기기는 장면을 누를 수 있음(서울시 화면이 따라옴), 지금 장면의 세 줄과 그 장면에서 누를 것만 순서대로
function scenes(d) {
  const cur = (d.stage && d.stage.scene) || 1, sc = SCENES[cur - 1];
  const step = (x, i) => mine
    ? `<button data-act="scene" data-n="${i + 1}" aria-pressed="${cur === i + 1}" ${S.busy ? "disabled" : ""}><i>${i + 1}</i>${esc(x.t(d))}</button>`
    : `<span ${cur === i + 1 ? 'aria-current="step"' : ""}><i>${i + 1}</i>${esc(x.t(d))}</span>`;
  const g = sc.good(d), acts = mine ? sc.acts(d) : [];
  return `<div class="scn"><div class="steps" role="group" aria-label="장면">${SCENES.map(step).join("")}</div>
    <h2 class="sct"><i>${cur}</i>${esc(sc.t(d))}</h2>
    ${cur === 1 ? stage1(d) : ""}
    <dl class="say"><dt>볼 것</dt><dd>${esc(sc.see)}</dd><dt>AI가 한 일</dt><dd>${esc(sc.ai(d))}</dd>
      <dt>좋은 점</dt><dd class="good">${g ? `<b class="big">${esc(g.n)}</b><span class="gt">${esc(g.t)}${g.s && !g.bars ? `<small>${esc(g.s)}</small>` : ""}</span>${g.bars ? `<div class="gb"><p>${esc(g.bt)}</p>${g.bars.map(([k, v, tx], i, A) => `<div class="${i ? "" : "me"}"><span>${esc(k)}</span><i><b style="width:${Math.max(2, Math.round((v / Math.max(...A.map((x) => x[1]), 1)) * 100))}%"></b></i><em>${esc(tx)}</em></div>`).join("")}</div>` : ""}` : "불러오는 중"}</dd></dl>
    ${acts.length ? `<ol class="acts" aria-label="이 장면에서 누를 것">${acts.map((a, i) => `<li><i>${"①②③④"[i]}</i>${a}</li>`).join("")}</ol>` : ""}</div>`;
}
// 22시 손님 몰림 장면(처음 보는 발표자 「단추가 없어서 무대에서 제일 불안」): 가상 손님 3팀(4·3·2명, 1차는 손님 앱과 같은 AI 추천 종류)이 차례로 지금 코스를 받음,
//   손님 앱과 같은 규칙이라 앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로, 내 폰 코스에서도 자리 찬 가게가 빠짐(장면 2의 첫 단추)
function crowdBox(d) {
  const r = S.crowd;
  const team = (x) => `<li><b>${x.people}명</b><span>${x.stops.length ? esc(x.stops.join(" → ")) : "자리 없음, 못 보냄"}</span>${x.full.length ? `<em>${esc(x.full.join("·"))} 빈자리 모자람${x.menu ? "" : ", 그 종류 자리가 없어 다른 메뉴로"}</em>` : ""}${(x.full2 || []).length ? `<em>2차 ${esc(x.full2.join("·"))} 빈자리 모자람</em>` : ""}</li>`;
  return `<div class="crowd"><div class="ch"><button data-act="crowd" ${S.busy || d.prep ? "disabled" : ""}>가상 손님 3팀 보내기</button>
    <p>${d.prep ? "18시 준비 때는 영업 전, 22시로 넘긴 뒤 눌러요" : "4·3·2명 팀이 AI 추천 코스를 차례로 받음, 앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로"}</p></div>
    ${r ? `<ol aria-label="방금 보낸 가상 손님">${r.map(team).join("")}</ol>` : ""}</div>`;
}
// AI 오늘 밤 조사 「지금 찾기」(#98): 관제판(12/16 다시, 조사 `검사/실시간분석_조사_1216.md` 추천안 A)
//   위 4단계 진행 줄 + 숫자 넷(웹 검색·출처·오늘 밤 행사·걸린 시간), 왼쪽 검색 기록(검색어와 받은 출처 칩), 오른쪽 서울 지도(검색 중인 번화가 둥근 표시, 끝나면 행사 핀)
//   모든 방이 함께 10분에 한 번만 새로 찾고, 그 안에 누르면 마지막 조사를 같은 순서로 다시 보여 줌(서버 /api/scan-now)
//   움직임은 처음 나타날 때 한 번만(R.shown), 시간은 1초마다 글자만 바꿈(화면 전체를 다시 그리지 않음)
const SAK = { "홍대·합정": ["홍대", "합정", "마포", "상수"], 신촌: ["신촌", "이대", "연세"], "종로·을지로": ["종로", "을지로", "광화문", "명동", "청계", "중구", "세종문화"], 이태원: ["이태원", "용산", "한남"],
  성수: ["성수", "서울숲"], 건대입구: ["건대", "광진", "어린이대공원"], 강남역: ["강남", "서초", "코엑스", "삼성동"], 잠실: ["잠실", "송파", "올림픽", "롯데"], 사당: ["사당", "동작"], 신림: ["신림", "관악"] };
const areasOf = (q) => Object.keys(SAK).filter((a) => SAK[a].some((k) => String(q || "").includes(k)));
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
// 조사한 날(서버 기록 시각, 없으면 지금 한국 날짜): 「오늘(12월 16일) 밤」, 위 장면(9월 11일 다시 보기)과 헷갈리지 않게
//   조사한 날이 오늘이 아니면 「오늘」을 붙이지 않음(이틀 전 조사가 「오늘(12월 16일) 밤」으로 읽히던 것)
const scanDay = (t) => { const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); const m = /^(\d{4}-(\d\d)-(\d\d))/.exec(String(t || "")) || /^(\d{4}-(\d\d)-(\d\d))/.exec(today); return m[1] === today ? `오늘(${+m[2]}월 ${+m[3]}일) 밤` : `${+m[2]}월 ${+m[3]}일 밤 조사`; };
const hm10 = (t) => { const m = /(\d\d):(\d\d)$/.exec(String(t || "")); if (!m) return ""; const x = (+m[1] * 60 + +m[2] + 10) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
const SM = { w: 440, h: 300 };
// 행사 크기(서버 src/scan.js 큰·중간·작은)는 화면에 대규모·중규모·소규모로(「중간 행사」는 진행 중으로 읽힘)
const SZN = { 큰: "대규모", 중간: "중규모", 작은: "소규모" };
function scanGeo() {
  if (S.sgeo || S.sgeoGet) return S.sgeo;
  S.sgeoGet = true;
  fetch("/data.json").then((r) => r.json()).then((D) => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const v of Object.values(D.dongs)) { const n = v.d.match(/-?\d+\.?\d*/g).map(Number); for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); } }
    const pad = 10, k = Math.min((SM.w - 2 * pad) / (x1 - x0), (SM.h - 2 * pad) / (y1 - y0)), ox = (SM.w - (x1 - x0) * k) / 2 - x0 * k, oy = (SM.h - (y1 - y0) * k) / 2 - y0 * k;
    const at = Object.fromEntries(Object.entries(D.org).map(([a, o]) => [a, [o.c[0] * k + ox, o.c[1] * k + oy]]));
    S.sgeo = { g: `<g transform="translate(${ox.toFixed(1)},${oy.toFixed(1)}) scale(${k.toFixed(4)})" stroke-width="${(0.6 / k).toFixed(3)}">${Object.values(D.dongs).map((v) => `<path d="${v.d}"/>`).join("")}</g>`, at };
    render();
  }).catch(() => { /* 지도 없이 기록만 */ });
  return null;
}
function scanMap(R) {
  const G = scanGeo();
  if (!G) return `<div class="cx-map"></div>`;
  const last = [...R.steps].reverse().find((x) => x.e === "search"), now = R.run && last ? areasOf(last.d.q) : [];
  const seen = new Set(R.steps.filter((x) => x.e === "search").flatMap((x) => areasOf(x.d.q)));
  const ev = R.done && !R.done.why ? R.done.today || [] : [], drop = !R.pins;
  const SL = { "홍대·합정": [-10, 4, "end"], 신촌: [0, -10, "middle"], "종로·을지로": [0, -10, "middle"], 이태원: [-9, 13, "end"], 성수: [-6, -10, "end"],
    건대입구: [9, -7, "start"], 강남역: [10, 4, "start"], 잠실: [10, 4, "start"], 사당: [0, 17, "middle"], 신림: [-10, 4, "end"] };
  const dots = Object.entries(G.at).map(([a, [x, y]]) => { const [dx, dy, an] = SL[a] || [0, 16, "middle"];
    return `<g class="ar${seen.has(a) ? " sn" : ""}">${now.includes(a) ? `<circle class="ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16"/>` : ""}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/><text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${an}">${esc(a)}</text></g>`; }).join("");
  // 찾은 행사: 번화가 점 위에 번호 동그라미(아래 행사 카드 번호와 같음), 큰 행사는 주황
  const by = {};
  const pins = ev.map((e, i) => { const p = G.at[e.area]; if (!p) return ""; const j = (by[e.area] = (by[e.area] || 0) + 1) - 1, x = (p[0] + j * 16).toFixed(1), y = p[1].toFixed(1);
    return `<g class="pin${e.size === "큰" ? " big" : ""}${drop ? " nw" : ""}" style="animation-delay:${i * 300}ms"><circle cx="${x}" cy="${y}" r="9.5"/><text x="${x}" y="${(p[1] + 4).toFixed(1)}">${i + 1}</text></g>`; }).join("");
  if (ev.length) R.pins = true;
  const live = R.run && !R.replay && !now.length && last ? `<p class="cx-mt">서울 전체에서 찾는 중</p>` : now.length ? `<p class="cx-mt">${now.map(esc).join(" · ")} 근처 찾는 중</p>` : "";
  return `<div class="cx-map"><svg viewBox="0 0 ${SM.w} ${SM.h}" role="img" aria-label="서울 번화가 10곳 지도, 찾은 행사 위치">${G.g}${dots}${pins}</svg>${live}</div>`;
}
function scanLog(R) {
  const qs = [];
  R.steps.forEach((x, i) => { if (x.e === "search") qs.push({ q: x.d.q, i, f: null }); else if (x.e === "found" && qs.length) { qs[qs.length - 1].f = x.d; qs[qs.length - 1].fi = i; } });
  const fresh = (i) => i >= (R.shown || 0);
  const row = (o, n) => {
    const nowQ = R.run && n === qs.length - 1 && !o.f;
    const chips = o.f ? (o.f.top || []).map((t, k) => `<span class="chip${fresh(o.fi) ? " nw" : ""}" style="animation-delay:${k * 80}ms" title="${esc(t.title)}"><i>${esc((t.host || "?").replace(/^www\./, "").slice(0, 1).toUpperCase())}</i>${esc((t.host || "검색 결과").replace(/^www\./, ""))}</span>`).join("") + (o.f.n > (o.f.top || []).length ? `<span class="more">외 ${o.f.n - (o.f.top || []).length}곳</span>` : "") : "";
    return `<li class="${fresh(o.i) ? "nw" : ""}${nowQ ? " now" : ""}"><p class="qq"><i aria-hidden="true">${n + 1}</i><span>「${esc(o.q)}」</span></p>
      <p class="qs">${o.f ? `<b>출처 ${o.f.n}곳</b>${chips}` : `<b class="shim">검색 결과 받는 중</b>`}</p></li>`;
  };
  const tail = R.run && !R.replay && (!qs.length || qs[qs.length - 1].f) ? `<li class="now wt"><p class="qq"><i aria-hidden="true">${qs.length + 1}</i><span class="shim">${qs.length ? "AI가 다음 검색어 고르는 중" : "AI가 검색어 고르는 중"}</span></p></li>` : "";
  return `<ol class="cx-log" aria-live="polite">${qs.map(row).join("")}${tail}</ol>`;
}
function scanBox() {
  const R = S.scan, L = S.scanLast;
  if (!R) {
    const last = L && L.src === "server" ? `마지막 조사 ${esc(String(L.t || "").slice(11))} · 웹 검색 ${L.searches}번` : "웹 검색으로 오늘 밤 서울 행사를 찾아 예보에 반영";
    return `<div class="cx idle"><div class="cx-h"><p><b>AI 오늘 밤 조사</b><span class="dt">${esc(scanDay(L && L.t))}</span><span>${last}</span></p><button data-act="scan">지금 찾기</button></div></div>`;
  }
  const D = R.done && !R.done.why ? R.done : null, nq = R.steps.filter((x) => x.e === "search").length, ns = R.steps.filter((x) => x.e === "found").reduce((a, x) => a + (x.d.n || 0), 0);
  // 단계는 앞으로만 감: 검색과 출처 읽기는 되풀이라 한 칸에 몇 번째인지 셈(심사 넷 지적 「단계가 뒤로 감」)
  const stage = D ? 5 : !nq ? 1 : 2;
  const ST = ["검색어 정하기", `웹 검색·출처 읽기${nq && !D ? ` ${nq}번째` : ""}`, "행사 정리", "예보 반영"];
  const steps = ST.map((t, i) => `<li class="${stage > i + 1 ? "ok" : stage === i + 1 ? "on" : ""}" style="${D && i > 1 ? `animation-delay:${(i - 1) * 350}ms` : ""}"><i aria-hidden="true">${stage > i + 1 ? "✓" : i + 1}</i><span>${t}</span></li>`).join("");
  const sec = D && D.ms ? Math.round(D.ms / 1000) : R.sec || 0;
  const big = D ? (D.today || []).filter((e) => e.size === "큰") : [];
  const res = D ? `<em class="res">오늘 밤 행사 ${(D.today || []).length}건${big.length && D.chg ? ` · ${esc(big.map((e) => e.area).filter((a, i, x) => x.indexOf(a) === i).join("·"))} 오늘 밤 예보 +${D.chg}%` : ""}</em>` : "";
  const head = R.replay ? `${res}다시 보기 · ${esc(String(R.t || "").slice(11))}에 찾은 기록${!R.run ? ` · 새로 찾기는 ${hm10(R.t)}부터` : ""}`
    : R.run ? `<span class="live">찾는 중</span>` : D ? `${res}조사 끝 · ${esc(String(R.t || "").slice(11))}` : "";
  const num = (v, t, cls = "") => `<div class="${cls}"><b>${v}</b><span>${t}</span></div>`;
  const tm = R.replay ? (D && D.ms ? `${sec}초` : "다시 보기") : mmss(sec);
  const nums = num(nq, "웹 검색") + num(ns, "출처") + num(D ? (D.today || []).length : "–", "오늘 밤 행사") + num(tm, R.replay ? "실제 걸린 시간" : "걸린 시간", "tmw");
  const cards = D ? ((D.today || []).length ? `<ul class="cx-ev">${D.today.map((e, i) => `<li class="${e.size === "큰" ? "big" : ""}"><p class="sa"><i aria-hidden="true">${i + 1}</i><b>${esc(e.area)}</b>${e.start ? ` · ${esc(e.start)}` : ""} · ${esc(SZN[e.size] || e.size)} 행사</p><p class="sn">${esc(e.name)}</p>
      <p class="ss">출처 ${esc(e.host || "검색 결과")}</p>${e.size === "큰" && D.chg ? `<p class="se"><span class="bar"><span${R.pins2 ? "" : ' class="nw"'}></span></span>오늘 밤 예보 +${D.chg}% 반영</p><p class="sw">지난 대규모 행사 밤에 잰 값</p>` : `<p class="sx">대규모 행사만 예보에 반영</p>`}</li>`).join("")}</ul>`
      : `<p class="cx-no">오늘 밤 행사 없음, 예보는 그대로</p>`) + (D.n > (D.today || []).length ? `<p class="cx-more">사흘 동안 찾은 행사 ${D.n}건은 사장님 준비 화면 내일·모레 예보에 씀</p>` : "") : "";
  if (D) R.pins2 = true;
  const err = R.done && R.done.why ? `찾지 못했어요(${esc(R.done.why)})` : R.err ? esc(R.err) : "";
  const html = `<div class="cx${R.run ? " run" : ""}"><div class="cx-h"><p><b>AI 오늘 밤 조사</b><span class="dt">${esc(scanDay(R.t))}</span><span>${head}</span></p>${R.run ? "" : `<button data-act="scan">지금 찾기</button>`}</div>
    <ol class="cx-st">${steps}</ol><div class="cx-num">${nums}</div>
    <div class="cx-bd">${scanLog(R)}${scanMap(R)}</div>${cards}${err ? `<p class="cx-err">${err}</p>` : ""}</div>`;
  R.shown = R.steps.length;
  return html;
}
async function scanGo() {
  if (!mine || (S.scan && S.scan.run)) return;
  S.scan = { run: true, steps: [], done: null, err: "", sec: 0, shown: 0 }; render();
  const t0 = Date.now(), tick = setInterval(() => { if (S.scan && S.scan.run && !S.scan.replay) { S.scan.sec = Math.round((Date.now() - t0) / 1000); document.querySelectorAll(".cx .tmw b").forEach((b) => { b.textContent = mmss(S.scan.sec); }); } }, 1000);
  try {
    const res = await fetch("/api/scan-now?r=" + encodeURIComponent(ROOM), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ admin: mine.admin }) });
    if (!res.ok || !/event-stream/.test(res.headers.get("content-type") || "")) { const j = await res.json().catch(() => ({})); throw new Error(j.error || "잠시 뒤 다시 눌러 주세요"); }
    const rd = res.body.getReader(), dec = new TextDecoder();
    let buf = "";
    const eat = () => { let i; while ((i = buf.indexOf("\n\n")) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = (blk.match(/^event: (.*)$/m) || [])[1], dm = blk.match(/^data: (.*)$/m); let x = {}; try { x = dm ? JSON.parse(dm[1]) : {}; } catch { x = {}; }
      if (ev === "start") { S.scan.replay = !!x.replay; S.scan.t = x.t || ""; render(); }
      else if (ev === "search" || ev === "found") { S.scan.steps.push({ e: ev, d: x }); render(); } else if (ev === "done") { S.scan.done = x; } } };
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); eat(); }
    buf += "\n\n"; eat();
    if (!S.scan.done) throw new Error("연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요");
  } catch (e) { S.scan.err = e.name === "TypeError" ? "연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요" : e.message; }
  clearInterval(tick);
  S.scan.run = false;
  scanLast();
  render();
}
async function scanLast() { try { const r = await fetch("/api/live/scan", { cache: "no-store" }); if (r.ok) { S.scanLast = await r.json(); render(); } } catch { /* 없으면 줄만 비움 */ } }
function playRec() {
  $layer.innerHTML = `<div class="vid" role="dialog" aria-label="녹화본"><video src="/rec/demo.mp4" controls autoplay playsinline></video><button data-act="vclose">닫기</button></div>`;
}
// 택시 합승(성별은 안 보임): 방향 · 출발편 · 몇 명, 3명 안 찬 합승에 가상 손님 넣기
function rideList(d) {
  const g = d.rides.groups;
  return `<div class="rides"><div class="rh"><h3>택시 합승</h3><p>신청 ${d.rides.people}명 · 매칭 ${d.rides.matched}건 · 매칭 기다림 ${d.rides.waiting}명 · 본인 인증한 같은 성별끼리만 매칭(성별은 안 보임)</p></div>
    ${g.length ? `<ul>${g.map((x) => `<li><b>${esc(x.dir)} · ${esc(x.slot)}</b><span>${x.n}명${x.fake ? `(가상 손님 ${x.fake}명 포함)` : ""} · ${x.n >= 2 ? "매칭 완료" : "기다림"} · ${esc(x.t)} 신청</span>
      ${mine && x.n < 3 && x.n > x.fake ? `<button data-act="fake" data-g="${esc(x.g)}" ${S.busy ? "disabled" : ""}>가상 손님 한 명</button>` : ""}</li>`).join("")}</ul>`
      : `<p class="none">아직 신청 없음, 손님 앱 첫 화면 막차 띠나 내 코스의 「귀가」 줄에서 택시 합승을 눌러 보세요</p>`}</div>`;
}
function shopRow(s, cp) {
  const k = mine.keys[s.id];
  if (!k) return "";
  const u = ownerUrl(s.id, k), p = cp && cp.per[s.id], fb = !("plan" in s) && cp && fullBy({ cp }, s); // 오는 손님으로 빈자리 다 참(#43)
  return `<div class="shop"><div class="qrb">${qrSvg(u, 96, s.name + " 사장님 주소 QR")}</div>
    <div><b>${esc(s.name)}</b><p class="st"><i style="background:${fb ? DOT.만석 : DOT[s.status] || "var(--l3)"}"></i>${fb ? `방문 예정 손님으로 곧 만석 · 사장님이 누른 것 ${esc(stName(s.status))}` : esc(stName(s.status))}${"plan" in s ? ` · ${s.plan ? PLAN[s.plan] : "아직 안 고름"}` : p ? ` · 받은 쿠폰 ${p.issued}장 중 ${p.used}장 씀 · 남은 ${p.left}장` : ""}</p>
    ${p && p.coming.people && !("plan" in s) ? `<p class="cm ${p.coming.people >= (s.seats || 0) ? "full" : ""}">방문 예정 ${p.coming.people}명 · ${p.coming.people >= (s.seats || 0) ? `빈자리 ${s.seats || 0}석 만석` : `빈자리 ${s.seats}석 중 ${s.seats - p.coming.people}석 남음`}</p>` : ""}${p && p.later && p.later.people && !("plan" in s) ? `<p class="cm">2차 방문 예정 ${p.later.people}명</p>` : ""}
    <a href="${esc(u)}" target="_blank" rel="noopener">사장님 앱 열기</a></div></div>`;
}

const render = () => (ROOM ? roomPage() : openPage());
if (ROOM) {
  connect({ onSnap: (d) => { S.snap = d; render(); } });
  fetch("/verify.json").then((r) => r.json()).then((V) => { S.V = V; render(); }).catch(() => {});
  fetch("/api/status").then((r) => r.json()).then((j) => { S.rec = !!j.rec; S.ai = !!j.ai; render(); }).catch(() => {});
  if (mine) scanLast();
}
render();

// 발표 화면(#63 점검 3): 켜면 장면 제목·세 줄·좋은 점 숫자·손님 QR만 크게, F로 켜고 끄기, Esc로 끄기, 1·2·3으로 장면(방을 연 기기만)
function pres(on) {
  S.pres = on;
  store.set("demo.pres", on ? ROOM : null);
  render();
}
async function scene(n) {
  if (!mine || S.busy) return;
  S.busy = true; S.err = ""; render();
  const r = await api("stage", { admin: mine.admin, scene: n });
  // 장면 1·2는 22시 장면이라 시각을 저절로 맞춤(실제 시각을 따라가는 밤이면 그대로)
  const d = S.snap;
  if (r.ok && (n === 1 || n === 2) && d && !(d.modes && d.modes.lock) && (d.prep || d.clock !== 22)) {
    const c = await api("clock", { h: 22, admin: mine.admin });
    if (!c.ok) S.err = c.data.error || "시각을 못 바꿨어요, 시각에서 22시를 눌러 주세요";
  }
  S.busy = false;
  if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
  render();
}
document.addEventListener("keydown", (e) => {
  if (!ROOM || !S.snap || S.snap.noroom || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === "f" || e.key === "F" || e.code === "KeyF") { e.preventDefault(); pres(!S.pres); } // 한글 입력 상태면 「ㄹ」로 와서 자리(code)도 봄
  else if (e.key === "Escape" && S.pres) pres(false);
  else if (S.pres && /^[123]$/.test(e.key)) scene(+e.key);
  // #64 발표 리모컨(클리커)은 →·PageDown·Space로 다음, ←·PageUp으로 앞 장면
  else if (S.pres && /^(ArrowRight|PageDown| |ArrowLeft|PageUp)$/.test(e.key)) {
    e.preventDefault();
    const cur = (S.snap.stage && S.snap.stage.scene) || 1, n = cur + (/^(ArrowLeft|PageUp)$/.test(e.key) ? -1 : 1);
    if (n >= 1 && n <= SCENES.length && n !== cur) scene(n);
  }
});
// 접힘 칸(설정·사장님 앱)은 판을 다시 그려도 열고 닫은 그대로
document.addEventListener("toggle", (e) => { if (e.target.matches?.("details.set")) S.set = e.target.open; if (e.target.matches?.("details.own")) S.own = e.target.open; }, true);

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "copy") return copy(b.dataset.u);
  if (a === "rec") return playRec();
  if (a === "vclose") { $layer.innerHTML = ""; return; }
  if (a === "pres") return pres(!S.pres);
  if (a === "scene") return scene(+b.dataset.n);
  if (a === "scan") return scanGo();
  if (a === "lang") {
    S.busy = true; S.err = ""; render();
    const body = { admin: mine.admin, lang: S.snap.stage && S.snap.stage.lang === "th" ? "" : "th" };
    const r = await api("stage", body);
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast(body.lang ? "손님 앱 태국어로" : "손님 앱 원래 언어로");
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
  if (a === "clock" || a === "sclock" || a === "fake") {
    S.busy = true; S.err = ""; render();
    const r = a === "fake" ? await api("fake", { g: b.dataset.g, admin: mine.admin }) : await api("clock", { h: +b.dataset.h, admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else toast(a === "fake" ? "가상 손님 넣음" : "시연 시각 바꿈");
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
    if (!confirm(`새 방을 열면 ${ROOM}번 방에 들어온 손님·사장님 앱과 끊겨요, 새 방으로 갈까요?`)) return;
    location.href = "/demo";
    return;
  }
  if (a === "reset") {
    if (!confirm(`${ROOM}번 방을 처음 상태로 되돌릴까요? 쿠폰 기록이 지워져요`)) return;
    S.busy = true; S.err = ""; render();
    const r = await api("reset", { admin: mine.admin });
    S.busy = false;
    if (!r.ok) S.err = r.data.error || "다시 눌러 주세요";
    else { S.crowd = null; toast("처음 상태로 되돌림"); }
    render();
  }
});
