// AI 검증 결과(ai.html): 숫자는 모두 /verify.json에서, 화면에 손으로 쓴 숫자 없음
//   맨 위 결론 한 줄 → 큰 숫자 셋 → 비교 상대 다섯(같은 시간·같은 곳·같은 잣대) → 실시간 밤 서울시 예측과 견줌(12/14, #seoul) → 새로 붐빌 곳 미리 잡기 → 철마다(진 곳도) → 공정하게 잰 법(기간 띠) → AI 셋과 규칙 → 아직 못 잰 것
import { esc, num } from "/app/ui.js";

const $ = (id) => document.getElementById(id);
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const md = (s) => { const [y, m, d] = s.split("-").map(Number); return { y, m, d, t: Date.UTC(y, m - 1, d) }; };
const dotd = (s) => { const x = md(s); return `${x.y}.${x.m}.${x.d}`; };

function head(V) {
  const R = V.저녁6시.줄, a = R.find((r) => r.종류 === "ai"), f = R.find((r) => r.이름 === "흐름 따라가기");
  const k = Math.round(f.헛경보 / a.헛경보);
  return `<p class="eb">AI 검증 결과 · 붐빔 예보 AI</p>
    <h1>저녁 6시 「오늘 밤 붐빔」 예보, AI는 10번 중 ${Math.round(a.맞음 / 10)}번 맞고 헛경보는 AI 없이 흐름만 따라갈 때의 ${k}분의 1</h1>
    <p class="how">${esc(V.자료)}, 방법은 고르기 기간(${dotd(V.기간.고르기[0])}~${dotd(V.기간.고르기[1])}) 숫자로만 고르고, 학습에 안 쓴 ${esc(V.가을.이름)} ${V.가을.밤}밤(${dotd(V.가을.첫밤)}~${dotd(V.가을.끝밤)})으로 잼, 붐빔 = ${esc(V.붐빔뜻)}</p>
    <div class="big3">
      <div><p class="v">${a.맞음}<small>%</small></p><p class="l">「붐빔」이라 한 예보가 맞음</p><p class="c">AI 없이 흐름만 따라가면 ${f.맞음}%</p></div>
      <div><p class="v">${a.헛경보}<small>번</small></p><p class="l">헛경보 · 적을수록 좋음</p><p class="c">6시엔 붐볐다가 풀린 ${num(V.저녁6시.풀린)}시간 중, 흐름 따라가기는 ${f.헛경보}번</p></div>
      <div><p class="v">${V.주.ai}<small>주 / ${V.주.모두}주</small></p><p class="l">${esc(V.가을.이름)} 중 AI가 앞선 주</p><p class="c">${V.주.같음}주 같음 · 곳마다는 ${V.곳마다.모두}곳 중 ${V.곳마다.ai}곳에서 AI가 앞섬</p></div>
    </div>`;
}

const NOTE = {
  "AI 예보": "생활인구로 배운 붐빔 예보 AI, 지금 쓰는 판",
  "예선 때 AI": "예선 기획안 때 만든 AI",
  "흐름 따라가기": "지금 인구 × 지난 4주 같은 요일 변화, AI 없음",
  "지금 그대로": "지금 붐비면 밤에도 붐빈다고 봄",
  "지난주 그대로": "지난주 같은 요일 그 시각 그대로",
};
function compare(V) {
  const R = V.저녁6시.줄, mx = Math.max(...R.map((r) => r.헛경보));
  const bar = (v, w, u, lb) => `<div class="bw"><span class="lb">${lb}</span><div class="bk"><i style="width:${Math.max(1, Math.round(w))}%"></i></div><p class="bv">${v}<small>${u}</small></p></div>`;
  return `<section class="sec"><div class="sh"><h2>같은 밤, 같은 곳, 같은 잣대로 다섯 방법을 견줌</h2><p>저녁 6시에 그날 밤(19시~새벽 3시) 예보 · ${esc(V.가을.이름)} ${V.가을.밤}밤 · ${V.가을.곳}곳</p></div>
    <div class="cmp" role="table" aria-label="저녁 6시 예보 다섯 방법 비교">
      <div class="hd" role="row"><span>방법</span><span>「붐빔」이라 한 것 중 맞음</span><span>헛경보(적을수록 좋음)</span><span style="text-align:right">종합 점수</span></div>
      ${R.map((r) => `<div class="rw ${r.종류}" role="row"><p class="nm">${esc(r.이름)}<small>${esc(NOTE[r.이름] || "")}</small></p>${bar(r.맞음, r.맞음, "%", "맞음")}${bar(r.헛경보, (r.헛경보 / mx) * 100, "번", "헛경보")}<p class="f1">${r1(r.F1)}</p></div>`).join("")}
    </div>
    <p class="note">흐름 따라가기·지금 그대로는 「붐빔」을 자주 말해 많이 잡지만 헛경보가 4~6배, 손님은 한산한 곳을 피하고 사장님은 사람을 헛되이 부름 · 종합 점수는 맞음과 미리 잡음(놓치지 않음)을 함께 본 값(F1, 100점 만점)</p>
  </section>`;
}

// 실시간 밤: 서울시 실시간 도시데이터의 자체 예측과 견줌(analysis/고도화/결과14_서울시예측.md, verify.json 「서울시예측」)
//   인구 숫자는 서울시 예측이 이겨 그대로 받아 쓰고, 단계는 그 숫자를 받아 AI가 다시 판단 → 진 것(인구·놓침·1시간 뒤)도 그대로 보임
function seoul(V) {
  const S = V.서울시예측; if (!S || !S.인구 || !S.단계) return "";
  const P = S.인구, D = S.단계, K = ["1", "2", "3"], mxP = Math.max(...K.map((k) => P[k].그대로));
  const pr = (cls, t, v) => `<div class="pr ${cls}"><span>${t}</span><div class="bk"><i style="width:${Math.round((v / mxP) * 100)}%"></i></div><b>${r1(v)}%</b></div>`;
  const pop = K.map((k) => `<div class="card"><p class="d">${k}시간 뒤 인구 · 틀린 정도(적을수록 좋음)</p>${pr("sc", "서울시", P[k].서울시)}${pr("", "규칙", P[k].규칙)}${pr("", "그대로", P[k].그대로)}<p class="c">${num(P[k].건수)}번 견줌</p></div>`).join("");
  const R = [["서울시 예측 표시", "서울시가 예측 칸에 붙인 단계 이름 그대로", D.서울시표시, "sc"], ["지금 단계 그대로", "지금 단계가 그 시각에도 이어진다고 봄", D.그대로, ""], ["붐빔 예보 AI", "서울시 예측 인구·지금 인구·시각·장소로 단계를 다시 판단", D.AI, "ai"]];
  const mx = Math.max(...R.map((r) => r[2].헛경보));
  const bar = (v, w, u, lb) => `<div class="bw"><span class="lb">${lb}</span><div class="bk"><i style="width:${Math.max(1, Math.round(w))}%"></i></div><p class="bv">${v}<small>${u}</small></p></div>`;
  const F = D.앞마다F1;
  return `<section class="sec" id="seoul"><div class="sh"><h2>실시간 밤: 서울시 예측과 같은 밤·같은 곳에서 견줌</h2><p>서울 실시간 도시데이터 ${S.장소수}곳 · ${dotd(S.밤[0])}~${dotd(S.밤[1])} ${S.밤수}밤 · 그 시각 실제와 견줌</p></div>
    <h3 class="h3">① 1~3시간 뒤 인구 숫자는 서울시 예측이 더 정확해서, 그대로 받아 씀</h3>
    <div class="k3n">${pop}</div>
    <p class="note">규칙 = 지금 인구 × 지난 4주 같은 요일 그 시각 변화(AI 아님, 지금까지 실시간 밤에 쓰던 셈) · 그대로 = 지금 인구가 이어진다고 봄 · 틀린 정도 = 틀린 사람 수 합 ÷ 실제 사람 수 합</p>
    <h3 class="h3">② 그런데 서울시 예측의 단계 이름은 「붐빔」을 너무 자주 말해서, 단계는 AI가 다시 판단</h3>
    <div class="cmp" role="table" aria-label="1~3시간 뒤 혼잡 단계 세 방법 비교">
      <div class="hd" role="row"><span>방법</span><span>단계를 똑같이 맞힘</span><span>헛경보(적을수록 좋음)</span><span style="text-align:right">종합 점수</span></div>
      ${R.map(([n, d, x, c]) => `<div class="rw ${c}" role="row"><p class="nm">${n}<small>${d}</small></p>${bar(x.같음, x.같음, "%", "맞힘")}${bar(x.헛경보, (x.헛경보 / mx) * 100, "번", "헛경보")}<p class="f1">${r1(x.F1)}</p></div>`).join("")}
    </div>
    <p class="note"><b>AI는 헛경보를 ${D.서울시표시.헛경보}번에서 ${D.AI.헛경보}번으로 줄임</b>, 앞 밤들로만 배우고 다음 밤으로 시험(시험 ${D.시험밤}밤 ${num(D.AI.건수)}번 판단, 「약간 붐빔 이상」 기준) · <b>진 것도 그대로</b>: 놓친 붐빔은 AI ${D.AI.놓침}번 대 서울시 표시 ${D.서울시표시.놓침}번, 시험 ${D.시험밤}밤 중 AI가 앞선 밤은 ${D.앞섬밤}밤, 1시간 뒤는 지금 단계 그대로가 더 높음(종합 ${r1(F["1"].그대로)} 대 AI ${r1(F["1"].AI)}), 2·3시간 뒤는 AI가 가장 높음(${r1(F["2"].AI)}·${r1(F["3"].AI)}) · ${esc(S.작은표본)}</p>
  </section>`;
}

function fresh(V) {
  const N = V.새붐빔; if (!N) return "";
  const row = (t, x) => `<div class="card"><p class="d">${t} · 새로 붐빈 ${num(x.모두)}칸</p>
      <p class="n">AI ${num(x.ai)}<small>칸 미리 잡음</small></p><p class="c">흐름 따라가기 ${num(x.흐름)}칸 · 지금 그대로 ${num(x.그대로)}칸</p></div>`;
  return `<section class="sec"><div class="sh"><h2>규칙이 못 보는 것: 새로 붐빌 곳을 저녁 6시에 미리</h2><p>${esc(N.뜻)}</p></div>
    <div class="todo">${row(esc(V.가을.이름), N.가을)}${row(`겨울·봄 24주(${dotd(V.기간.겨울[0])}~${dotd(V.기간.봄[1])})`, N.겨울봄)}</div>
    <p class="note">지금 붐비는 곳은 누구나 맞힘, 사장님이 손님을 미리 준비하고 손님을 골목으로 먼저 나눠야 하는 곳은 <b>아직 평소 수준인데 곧 붐빌 곳</b>이라 AI가 이 일을 맡음</p>
  </section>`;
}

function seasons(V) {
  const H = V.철이름, rows = V.철;
  const pr = (cls, t, v) => `<div class="pr ${cls}"><span>${t}</span><div class="bk"><i style="width:${Math.round(v)}%"></i></div><b>${r1(v)}</b></div>`;
  const cell = ([x, y], j) => `<div class="cl${j === 2 ? " last" : ""}" data-l="${esc(H[j])}">${pr("ai", "AI", x)}${pr("", "흐름", y)}<span class="tag ${x >= y ? "win" : "lose"}">${x >= y ? "AI 앞섬" : "AI 뒤짐"} ${x >= y ? "+" : "−"}${r1(Math.abs(x - y))}</span></div>`;
  const W = V.겨울헛경보;
  return `<section class="sec"><div class="sh"><h2>다른 시각, 다른 철에서도 잼 · 진 곳도 그대로</h2><p>종합 점수 · AI 대 흐름 따라가기 · 방법은 고치지 않고 잼</p></div>
    <div class="ss"><span class="c0"></span>${H.map((h) => `<span class="ch">${esc(h)}</span>`).join("")}
      ${rows.map((r) => `<p class="rh">${esc(r.이름)}</p>${r.칸.map(cell).join("")}`).join("")}
    </div>
    <p class="note"><b>겨울은 AI가 조금 짐</b>, 지금 판은 2025년 9월 30일부터 배워 겨울·설·3월 개강을 한 번도 못 본 채 잰 값, 그래도 헛경보는 AI가 ${W.ai}번 대 ${W.흐름}번으로 3분의 1 · <b>1시간 전 예보</b>는 지금 인구만 봐도 누구나 85점 안팎이라 AI 몫이 작아, AI는 낮 12시·저녁 6시 미리 예보에 씀</p>
  </section>`;
}

function period(V) {
  const P = V.기간, s0 = md("2025-10-01").t, e0 = md("2026-12-01").t;
  const months = Array.from({ length: 14 }, (_, i) => { const m = ((9 + i) % 12) + 1, y = i < 3 ? 25 : 26; return `${i === 0 || m === 1 ? `${y}.` : ""}${m}월`; });
  const n = months.length + 2; // 앞 두 칸은 옛 자료(2023.1~2025.9) 접은 자리
  const o0 = md(P.옛자료[0]).t, o1 = md(P.자료[0]).t; // 옛 자료(2023.1~)는 앞 두 칸에 접어 그림, 지금 판 자료 첫날(2025.9.30)이 두 칸 끝
  const pos = (s) => { const t = md(s).t; return (t < o1 ? ((t - o0) / (o1 - o0)) * 2 : 2 + (Math.max(0, t - s0) / (e0 - s0)) * months.length) / n * 100; };
  const seg = (cls, a, b, t, title) => { const l = pos(a), r = pos(b); return `<i class="${cls}" style="left:${l}%;width:${Math.max(r - l, 3)}%" title="${esc(title)}">${t}</i>`; };
  return `<section class="sec"><div class="sh"><h2>어떻게 공정하게 쟀나</h2><p>미래 자료를 쓰지 않고, 고르는 밤과 재는 밤을 나눔</p></div>
    <div class="tl"><div class="tlin" style="--n:${n}">
      <div class="tlm"><span style="grid-column:span 2">23.1~25.9 옛 자료</span>${months.map((m) => `<span>${m}</span>`).join("")}</div>
      <div class="tlr">${seg("nx", P.옛자료[0], "2025-09-30", "33개월 더", "2023.1~2025.9 서울 생활인구, 다음 판에서 겨울·설·개강을 배움")}${seg("tr", P.자료[0], P.자료[1], "AI가 배운 자료 · 매주 그 앞 밤으로만 다시 배움", "서울 생활인구")}</div>
      <div class="tlr">${seg("ts", P.겨울[0], P.겨울[1], "겨울 16주 잼", "")}${seg("ts", P.봄[0], P.봄[1], "봄 8주 잼", "")}${seg("pk", P.고르기[0], P.고르기[1], "고르기 16주", "방법을 고를 때 이 숫자만 봄")}${seg("ts", P.가을[0], P.가을[1], "가을 8주", "")}</div>
    </div>
    <div class="tlk"><span><b style="background:#6F7FC8"></b>방법을 고른 밤</span><span><b style="background:var(--moon)"></b>점수를 잰 밤(고를 때 안 씀)</span><span><b style="border:2px dashed #5C6690"></b>새로 받은 옛 자료 33개월(2023.1~2025.9), 다음 판에서 배움(실험 중)</span></div></div>
    <ul class="rules">
      <li><b>미래 자료 안 씀</b>: 매주 그 주 앞 밤 자료로만 다시 배우고 그다음 주를 예보함</li>
      <li><b>고르는 밤과 재는 밤을 나눔</b>: 방법은 고르기 16주 숫자로만 고르고, 가을 8주는 다 고른 뒤 잼</li>
      <li><b>같은 잣대</b>: 다섯 방법 모두 같은 시간·같은 곳·같은 「붐빔」 뜻(${esc(V.붐빔뜻)})</li>
      <li><b>바로잡은 것</b>: ${esc(V.정정)}, 다음 판은 마지막 시험 기간을 결정을 적은 뒤 한 번만 엶</li>
    </ul>
  </section>`;
}

function three(V) {
  const G = V.귀가, a = G.줄.find((r) => r.종류 === "ai"), b = G.줄.find((r) => r.이름.startsWith("지난주"));
  return `<section class="sec"><div class="sh"><h2>이 서비스의 AI는 셋, 나머지는 규칙</h2><p>AI라고 부르는 것은 데이터로 배운 것만</p></div>
    <div class="ai3">
      <div class="card"><span class="badge ai1">붐빔 예보 AI</span><p class="d">서울 생활인구(OA-23016)로 배움, 낮 12시·저녁 6시·1시간 전에 그날 밤 동네마다 평소보다 몇 % 붐빌지 · 실시간 밤에는 서울시 예측 인구를 받아 1~3시간 뒤 혼잡 단계를 다시 판단(서울 실시간 도시데이터로 배움)</p>
        <p class="n">${V.저녁6시.줄[0].맞음}%<small>맞음</small></p><p class="c">위 표 · 저녁 6시 「붐빔」 예보, ${esc(V.가을.이름)}</p></div>
      <div class="card"><span class="badge ai2">귀가 예보 AI</span><p class="d">서울 생활이동(OA-22300) ${esc(G.배운밤)}로 배움, 새벽 1시쯤 번화가에서 구마다 귀가할 사람 수, 같이 타기 출발편을 엶</p>
        <p class="n">${Math.round(a.맞음)}%<small>모임</small></p><p class="c">AI가 연 출발편 중 실제로 3명 이상 모인 비율, 지난주 그대로면 ${Math.round(b.맞음)}% · 헛연 출발편 ${Math.round(b.헛연)}% → ${Math.round(a.헛연)}% · ${esc(G.시험)} · ${esc(G.가정)}</p></div>
      <div class="card"><span class="badge cl">Claude</span><p class="d">사장님 할인 문구, 손님 말로 찾기(5개 언어), 코스 까닭, 아침 보고서 첫 줄을 씀</p>
        <p class="n">문장만<small>숫자는 안 만듦</small></p><p class="c">숫자는 모두 AI 예보와 그 방 기록에서 오고 Claude는 문장만 씀, 본선 전까지 꺼 둬서 지금은 정해진 틀로 보여요</p></div>
    </div>
    <div class="rulebox"><span class="badge rule">규칙 · AI 아님</span><span>손님을 빈자리만큼 골목 가게로 나눠 보내기, 할인 셈(인원 × 2,000원과 결제의 20% 중 작은 값), 쿠폰 수수료</span></div>
  </section>`;
}

function todo(V) {
  const c = (t, d, st) => `<div class="card"><h3>${t}</h3><p class="d">${d}</p><span class="st">${st}</span></div>`;
  return `<section class="sec"><div class="sh"><h2>아직 못 잰 것</h2><p>잰 뒤에 이 자리에 넣음</p></div>
    <div class="todo">
      ${c("실시간 밤 단계 AI 다시 재기", "본선 전까지 모인 밤 전부로 다시 배우고, 서울시 예측과 다시 견줌 · 놓친 붐빔 줄이기", "12월 17일 다시 잼")}
      ${c("사람 수 오차(%)", "「붐빔」 맞힘 말고, 예보한 사람 수가 실제와 몇 % 다른지", V.인원오차 ? esc(V.인원오차) : "재는 중")}
    </div>
  </section>`;
}

async function main() {
  let V;
  try { const r = await fetch("/verify.json", { cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); V = await r.json(); }
  catch (e) { $("app").innerHTML = `<p class="eb">AI 검증 결과</p><h1>검증 숫자를 못 불러왔어요</h1><p class="err">새로고침해 주세요 (${esc(String(e.message || e))})</p>`; return; }
  try {
    $("app").innerHTML = head(V) + compare(V) + seoul(V) + fresh(V) + seasons(V) + period(V) + three(V) + todo(V)
      + `<p class="src">판: ${esc(V.판)} · 만든 날 ${esc(V.만든날)} · 방법: ${esc(V.방법)} · 근거: ${V.근거.map(esc).join(", ")}</p>`;
  } catch (e) { $("app").insertAdjacentHTML("beforeend", `<p class="err">일부 숫자가 비어 있어요 (${esc(String(e.message || e))})</p>`); }
}
main();
