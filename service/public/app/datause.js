// 서울 열린데이터광장 데이터 활용(/data): 핵심 4종은 한 줄씩(성적은 /verify.json, AI 검증 결과·첫 화면과 같은 계산 score.js), 나머지 10종은 카드
// 카드 숫자는 분석 결과 파일 값 그대로(analysis/결과.md·결과4·결과5·결과6·결과8, 시연판 src/ai.json)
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
      big: "약 10년치", sub: `2017.1~${ym(V.기간 ? V.기간.자료[1] : "2026-11")}, 발달상권 10곳(19개 동) · 낮 12시 예보는 10년치, 저녁 6시·1시간 전 예보는 ${V.기간 ? V.기간.자료[0].slice(0, 4) : "2023"}년부터 학습`,
      tg: ["lrn", "학습"], how: "밤 인원과 붐빔을 배움, 매주 그 앞 밤까지만 다시 배움",
      ai: ["ai1", "붐빔 예보 AI"],
      an: T ? `${T.acc}%<small>경보 정확도</small>` : "–",
      as: T ? `1시간 전 붐빔 예보, ${SC.CMP} ${T.accOld}% · 잘못된 경보 비율 ${T.far}%(${SC.CMP} ${T.farOld}%) · ${SC.TESTED}` : "",
      sc: [["/guest", "손님 앱", "1시간 뒤 붐빔"], ["/owner", "사장님 앱", "낮 12시 예보"], ["/city", "서울시 화면", "일·월·년 통계"]],
    },
    {
      n: "서울시 실시간 도시데이터", c: "OA-21285 · 서울시", w: "장소마다 지금 인구와 서울시 12시간 예측",
      big: "10분마다", sub: "서버가 받아 쌓음, 발달상권 10곳 · 종로·청계는 지하철·버스·결제·날씨·행사까지",
      tg: ["rt", "실시간"], how: "서울시 예측 인구를 받아 1~3시간 뒤 혼잡 단계를 AI가 다시 판단",
      ai: ["ai1", "붐빔 예보 AI"],
      an: D ? `${D.서울시표시.헛경보}→${D.AI.헛경보}<small>잘못된 경보(번)</small>` : "–",
      as: D ? `서울시 혼잡도 예측과 비교, 정확도 ${r0(D.서울시표시.같음)}% → ${r0(D.AI.같음)}% · 12월 둘째 주 시험 ${D.시험밤 || 5}밤` : "",
      sc: [["/now", "실시간 예보 현황", "발달상권 10곳 지금"], ["/guest", "손님 앱", "지금 붐빔"]],
    },
    {
      n: "수도권 생활이동", c: "OA-22300 · 서울시·KT", w: "어디서 와서 어디로 가는지",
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
      as: "발달상권이 골목상권의 14배, 상권 수 16%(249곳)인 발달상권이 밤 매출의 63% · 골목상권도 상위 10%가 골목 밤 매출의 46%",
      sc: [["/", "첫 화면", "해결하려는 문제"], ["/guest", "손님 앱", "골목으로 나눠 보냄"]],
    },
  ];
  return R.map((r) => `<div class="fr" role="row">
    <div class="cl" role="cell"><p class="dn">${esc(r.n)}</p><span class="dc">${esc(r.c)}</span><p class="dw">${esc(r.w)}</p><p class="dbig">${esc(r.big)}</p><p class="dsub">${esc(r.sub)}</p></div><i class="ar" aria-hidden="true"></i>
    <div class="cl" role="cell"><span class="tg ${r.tg[0]}">${r.tg[1]}</span><p class="hw">${esc(r.how)}</p></div><i class="ar" aria-hidden="true"></i>
    <div class="cl ai" role="cell"><span class="bd ${r.ai[0]}">${r.ai[1]}</span><p class="an">${r.an}</p><p class="as">${r.as}</p></div><i class="ar" aria-hidden="true"></i>
    <div class="sc" role="cell">${r.sc.map(([h, a, b]) => `<a href="${h}">${esc(a)}<small>${esc(b)}</small></a>`).join("")}</div>
  </div>`).join("");
}

// 나머지 10종: [이름, 코드, 갈래들, 어떻게 썼나, 큰 숫자, 숫자 설명, [주소, 보이는 곳]]
const TAG = { svc: "서비스 화면", anl: "분석", tst: "AI 학습 시험" };
const TEN = [
  ["단기체류 외국인", "OA-23018", ["svc", "anl"], "밤 외국인 비율로 시범 상권을 고르고 손님 앱 언어 5개를 정함, AI 비서 답에도 씀", "14.4%", "종로·을지로 밤 외국인 비율, 서울 평균 1.6%의 9배 · 고른 5개 언어가 국적의 약 77%", ["/guest", "손님 앱 5개 언어"]],
  ["지하철 첫차·막차", "OA-15492", ["svc"], "번화가 10곳 역의 평일·토요일 막차 시각을 넣어 손님 앱이 막차까지 남은 시간을 알려 줌", "00:40", "종로·을지로 평일 막차부터(토요일 23:45) · 45분 안이면 맨 위 띠", ["/guest", "막차 띠 · 택시 합승"]],
  ["지하철 역 위치", "OA-21232", ["svc", "anl"], "역 좌표로 번화가 19개 동을 확인하고 역 앞 심야버스 정류장까지 거리를 셈", "73m", "을지로3가역 앞 심야버스 정류장 · 상위 15역 중 14곳은 500m 안에 정류소 4~14개", ["/guest", "숙소·다른 동네 귀가"]],
  ["버스 정류장별 승하차", "OA-12913", ["svc", "anl"], "심야버스 시간대 승차로 막차 뒤 귀가 수요를 재고 손님 앱에 심야버스 노선을 안내", "1.9배", "심야버스 승차 0시대 3,684명 → 1시대 6,901명 · 노선 7개 안내(N15·N26 등)", ["/guest", "심야버스 노선"]],
  ["버스 정류소 위치", "OA-15067", ["svc", "anl"], "심야버스 정류소 1,491곳 위치로 정류소가 없는 동을 찾아 택시 합승으로 이어 줌", "93개 동", "심야버스 정류소 0곳, 이 동들 새벽 1~4시 생활인구 약 193만 명(서울의 19%)", ["/guest", "AI 비서 귀가 답"]],
  ["상권 영역(행정동)", "OA-22160", ["svc"], "425개 동 경계로 서울 동네별 예보 지도를 그리고, 동 중심 거리로 택시 합승 요금을 셈", "425개 동", "손님 앱·서울시 화면·실시간 현황 지도 · 택시 합승 1인 요금", ["/now", "서울 지도 예보"]],
  ["지하철 시간대 승하차", "OA-12252", ["anl", "tst"], "2015~2026년 143달 승하차로 막차 뒤 귀가 공백을 찾고, 붐빔 예보 AI에 넣어 시험", "143달", "86,702줄 · 자정~1시 승차 홍대입구 하루 414명, 1~2시는 서울 전체 3명", ["/guest", "택시 합승이 필요한 까닭"]],
  ["상권분석서비스 추정매출(행정동)", "OA-22175", ["anl"], "425개 동·100개 업종 밤 매출로 시장 크기를 재고 시범 동네를 고름", "11.1조 원", "서울 밤(21~06시) 가게 매출, 전체의 10.7% · 서교동 3,090억 원 서울 2위", ["/biz", "사업화 계획 시장 크기"]],
  ["S-DoT 소음", "OA-15969", ["anl"], "번화가 19개 동 센서 65대로 사람이 몰리면 소음이 얼마나 커지는지 잼", "+1.9dB", "붐빈 시간이 한산한 시간보다 · 을지로동 +5.6dB, 맞춘 칸 2,812개", ["/city", "서울시 화면 소음 건의"]],
  ["문화행사 정보", "OA-15486", ["anl", "tst"], "행사 19,821건을 날짜·장소로 붙여 행사 밤 붐빔을 재고, 붐빔 예보 AI에 넣어 시험", "2.1배", "반경 1km 안에 축제가 있는 칸 붐빔 10.6%, 없는 칸 5.0%", ["/now", "AI 오늘 밤 행사 조사"]],
];
const card = ([n, c, tg, how, big, bs, [h, a]]) => `<article class="dk">
  <p class="dn">${esc(n)}</p><span class="dc">${esc(c)}</span>
  <p class="tgs">${tg.map((t) => `<span class="tg ${t}">${TAG[t]}</span>`).join("")}</p>
  <p class="hw">${esc(how)}</p>
  <p class="kb">${esc(big)}</p><p class="dsub">${esc(bs)}</p>
  <a class="go" href="${h}">${esc(a)}</a>
</article>`;
document.getElementById("tenS").innerHTML = TEN.slice(0, 6).map(card).join("");
document.getElementById("tenA").innerHTML = TEN.slice(6).map(card).join("");

try {
  const V = await (await fetch("/verify.json", { cache: "no-cache" })).json();
  document.getElementById("rows").innerHTML = rows(V);
} catch (e) {
  document.getElementById("rows").innerHTML = `<p class="how">성적 숫자를 불러오지 못했어요, 새로고침해 주세요</p>`;
}
