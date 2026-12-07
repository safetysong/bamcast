// 맞춤 추천 순서 규칙(화면과 서버 AI 도구가 이 파일 하나를 같이 씀, 화면은 type=module로 읽고 서버는 import)
// 1) 조건(메뉴·1인 예산·인원)에 맞는 가게만 남김, 골목 참여 가게는 사장님이 올린 빈자리가 인원보다 적으면 뺌
// 1-1) 안전: 그 시각 동 예보가 평소보다 30% 넘게 많은(매우 붐빔) 동의 가게로는 안내하지 않음
// 2) 바로 앉을 수 있는 가게 먼저(골목 참여 가게는 올린 빈자리, 큰길 가게는 그 동 예보로 짐작한 대기 시간 0분)
// 3) 그다음 그 시각 동 예보가 덜 붐비는 순, 그다음 가까운 순
// 수수료·혜택 금액은 순서에 넣지 않음(광고 없는 추천)
const RANK = (function () {
  // 큰길 가게 대기 시간 짐작: 그 동 예보가 평소보다 10% 넘게 많으면 15분(30% 넘는 매우 붐빈 동 가게는 아래에서 먼저 빼므로 여기 오지 않음)
  var BUSY = 30; // 매우 붐빔 기준(화면 색 기준과 같음)
  function waitOf(p) { return p > 10 ? 15 : 0; }
  function rank(shops, cond, pctOf) {
    var ok = [], out = { 메뉴: 0, 예산: 0, 자리: 0, 붐빔: 0 };
    shops.forEach(function (s) {
      if (cond.menu && s.menu !== cond.menu) { out.메뉴++; return; }
      if (cond.budget && s.price > cond.budget) { out.예산++; return; }
      if (s.street === "골목" && (s.seats || 0) < (cond.people || 1)) { out.자리++; return; }
      var p = pctOf(s.dong);
      if (p > BUSY) { out.붐빔++; return; }
      var wait = s.street === "골목" ? 0 : waitOf(p);
      ok.push(Object.assign({}, s, { p: p, wait: wait }));
    });
    ok.sort(function (a, b) { return ((a.wait > 0) - (b.wait > 0)) || (a.p - b.p) || (a.walk - b.walk); });
    return { list: ok, out: out, outN: out.메뉴 + out.예산 + out.자리 + out.붐빔 };
  }
  return { rank: rank, waitOf: waitOf, BUSY: BUSY };
})();
export default RANK;
