// 서울시 데이터 활용(/data): 데이터마다 한 줄, 성적은 /verify.json에서 읽음(AI 검증 결과·첫 화면과 같은 계산 score.js)
import * as SC from "/app/score.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const r0 = (x) => Math.round(x);
const ym = (d) => { const [y, m] = String(d).split("-"); return `${y}.${Number(m)}`; };

function rows(V) {
  const T = SC.top(V), G = V.귀가, S = V.서울시예측;
  const ga = G && G.줄.find((r) => r.종류 === "ai"), gb = G && G.줄.find((r) => r.이름.startsWith("지난주"));
  const D = S && S.단계;
  const R = [
    {
      n: "서울 생활인구", c: "OA-23016 · 서울시·KT", w: "동마다 1시간마다 사람 수",
      big: "약 10년치", sub: `2017.1~${ym(V.기간 ? V.기간.자료[1] : "2026-11")}, 발달상권 10곳(19개 동)`,
      tg: ["lrn", "학습"], how: "밤 인원과 붐빔을 배움, 매주 그 앞 밤까지만 다시 배움",
      ai: ["ai1", "붐빔 예보 AI"],
      an: T ? `${T.acc}%<small>경보 정확도</small>` : "–",
      as: T ? `1시간 뒤 붐빔 예보, ${SC.OLD} ${T.accOld}% · 잘못된 경보 약 ${T.k}배 낮음 · ${SC.TESTED}` : "",
      sc: [["/guest", "손님 앱", "1시간 뒤 붐빔"], ["/owner", "사장님 앱", "낮 12시 예보"], ["/city", "서울시 화면", "일·월·년 통계"]],
    },
    {
      n: "서울 실시간 도시데이터", c: "OA-21285 · 서울시", w: "장소마다 지금 인구와 서울시 12시간 예측",
      big: "10분마다", sub: "서버가 받아 쌓음, 발달상권 10곳",
      tg: ["rt", "실시간"], how: "서울시 예측 인구를 받아 1~3시간 뒤 혼잡 단계를 AI가 다시 판단",
      ai: ["ai1", "붐빔 예보 AI"],
      an: D ? `${D.서울시표시.헛경보}→${D.AI.헛경보}<small>잘못된 경보(번)</small>` : "–",
      as: D ? `서울시 혼잡도 예측과 비교, 정확도 ${r0(D.서울시표시.같음)}% → ${r0(D.AI.같음)}% · 12월 둘째 주 시험 ${D.시험밤 || 5}밤` : "",
      sc: [["/now", "실시간 예보 현황", "발달상권 10곳 지금"], ["/guest", "손님 앱", "지금 붐빔"]],
    },
    {
      n: "서울 생활이동", c: "OA-22300 · 서울시·KT", w: "어디서 와서 어디로 가는지",
      big: G ? String(G.배운밤).replace(/\(.*$/, "") : "–", sub: G ? `${String(G.배운밤).replace(/^[^(]*\(|\)$/g, "")}, 발달상권에서 5km 넘는 귀가` : "",
      tg: ["lrn", "학습"], how: "새벽 1시쯤 발달상권에서 구마다 귀가할 사람 수를 배움",
      ai: ["ai2", "귀가 예보 AI"],
      an: ga ? `${r0(ga.맞음)}%<small>3명 이상 모임</small>` : "–",
      as: ga && gb ? `AI가 연 택시 합승 출발편 중 실제로 모인 비율, ${esc(SC.mname(gb.이름))}이면 ${r0(gb.맞음)}%` : "",
      sc: [["/guest", "손님 앱", "택시 합승"], ["/city", "서울시 화면", "심야버스 제안"]],
    },
    {
      n: "서울시 상권분석서비스 추정매출", c: "OA-15572 · 서울시", w: "상권마다 시간대 매출",
      big: "1,577곳", sub: "서울 상권 전체, 2025년 4개 분기, 밤 9시~새벽 6시",
      tg: ["anl", "분석"], how: "발달상권과 골목상권의 밤 매출을 견주어 해결할 문제를 찾음",
      ai: ["no", "문제 찾기"],
      an: "14배<small>상권 하나 밤 매출</small>",
      as: "발달상권이 골목상권의 14배, 상권 수 16%인 발달상권이 밤 매출의 63% · 서울 야간 가게 매출 연 11.1조 원",
      sc: [["/", "첫 화면", "해결하려는 문제"], ["/biz", "사업화 계획", "시장 크기"]],
    },
  ];
  return R.map((r) => `<div class="fr" role="row">
    <div class="cl" role="cell"><p class="dn">${esc(r.n)}</p><span class="dc">${esc(r.c)}</span><p class="dw">${esc(r.w)}</p><p class="dbig">${esc(r.big)}</p><p class="dsub">${esc(r.sub)}</p></div><i class="ar" aria-hidden="true"></i>
    <div class="cl" role="cell"><span class="tg ${r.tg[0]}">${r.tg[1]}</span><p class="hw">${esc(r.how)}</p></div><i class="ar" aria-hidden="true"></i>
    <div class="cl ai" role="cell"><span class="bd ${r.ai[0]}">${r.ai[1]}</span><p class="an">${r.an}</p><p class="as">${r.as}</p></div><i class="ar" aria-hidden="true"></i>
    <div class="sc" role="cell">${r.sc.map(([h, a, b]) => `<a href="${h}">${esc(a)}<small>${esc(b)}</small></a>`).join("")}</div>
  </div>`).join("");
}

try {
  const V = await (await fetch("/verify.json", { cache: "no-cache" })).json();
  document.getElementById("rows").innerHTML = rows(V);
} catch (e) {
  document.getElementById("rows").innerHTML = `<p class="how">성적 숫자를 불러오지 못했어요, 새로고침해 주세요</p>`;
}
