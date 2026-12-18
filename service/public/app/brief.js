// 일일 보고서 판단 문장: 서울시 화면(city.js)과 서버(src/index.js /api/brief)가 같은 사실 칸·같은 정해진 문장을 씀
// d = /api/live 방 스냅샷, 사실은 같은 밤 예보·실제(fc)와 이 방 기록(티켓·계산·할인·택시 합승·구청 제안)만, 지어낸 비교(지난주 대비 등) 없음
// AI는 이 사실 칸으로 첫 줄 판단·잘된 곳·걱정되는 곳 세 문장을 쓰고, 문장 속 숫자가 사실 칸에 없으면 서버가 버리고 아래 정해진 문장을 씀
export const AREA = "종로·을지로"; // 서버 src/live.js AREA와 같게(12/10 바꿈)
const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const lv = (p) => (p > 30 ? "붐빔" : p > 10 ? "약간 붐빔" : p >= -10 ? "보통" : "여유"); // 화면(ui.js level)과 같은 기준
const won = (x) => Math.round(x).toLocaleString("ko-KR") + "원";
export const dayOf = (id, w) => { const [, m, d] = id.split("-").map(Number); return `${m}월 ${d}일(${w})`; };
// 실제가 있는 시각만(지금 실제 밤은 아직 안 온 시각이 빈 칸), 가장 많았던 시각이 없으면 -1
const seen = (fc) => fc.h.map((_, j) => j).filter((j) => fc.a[j] != null);
const peak = (fc) => seen(fc).reduce((i, j) => (i < 0 || fc.a[j] > fc.a[i] ? j : i), -1);
export const gapOf = (fc, k) => { const js = seen(fc).filter((j) => fc[k][j] != null); return js.length ? (js.reduce((t, j) => t + Math.abs(fc.a[j] - fc[k][j]), 0) / js.length).toFixed(1) : "–"; };
const sg = (p) => (p == null ? "아직 없음" : sign(p));
// 평소가 무엇인지: 9월 11일은 생활인구 같은 요일 4주, 실시간 밤은 실시간 인구 지난 밤들(금·토 밤끼리 또는 일~목 밤끼리, 모자라면 모든 밤)
export const usualOf = (fc) => fc.src !== "rt" ? `평소 ${fc.w}요일` : fc.same ? (fc.w === "금" || fc.w === "토" ? "평소 금·토 밤" : "평소 일~목 밤") : `지난 ${fc.days}밤 평균`;
// 골목으로 간 비율(기획안 4-3 서울시용 「안내받고 골목 가게로 간 비율」): 코스(티켓)를 받은 팀 중 골목 가게에서 쿠폰으로 계산한 팀(src/live.js cpView went), 티켓이 없으면 null
export const wentOf = (cp) => (cp.tickets ? Math.round((cp.went / cp.tickets) * 100) : null);
// 가장 많았던 시각의 예보: 1시간 전 예보, 없으면(지금 실제 밤에 아직 안 옴) 낮 12시 예보
const fcAt = (fc, j) => (fc.r[j] != null ? ["1시간 전 예보", fc.r[j]] : fc.n[j] != null ? ["낮 12시 예보", fc.n[j]] : null);
const rows = (d) => d.shops.map((s) => ({ s, p: d.cp.per[s.id] })).filter((x) => x.p);
// 사실 칸 가게마다는 쿠폰 기록(받음·씀)이 있는 가게만(#121 골목 가게 47곳을 다 넣으면 AI에 보내는 글이 길어짐), 전체 수는 골목_가게 한 줄
// 쿠폰 받고 2시간 넘게 안 쓴 팀: 안 쓴 쿠폰에서 방문 예정·2차 방문 예정 팀(2시간 안에 받은 것, src/live.js cpStats)을 뺌, 막 티켓 받은 팀은 걱정이 아님(5회차 대역 20)
export const staleOf = (p) => Math.max(0, p.issued - p.used - (p.coming?.teams || 0) - (p.later?.teams || 0));

export function briefFacts(d) {
  const fc = d.fc, cp = d.cp, rd = d.rides, pr = d.prop, i = peak(fc);
  return {
    동네: AREA, 밤: dayOf(fc.night, fc.w),
    자료: fc.src === "rt" ? "서울시 실시간 도시데이터 인구" : "서울 생활인구",
    평소: `${fc.src === "rt" ? `실시간 도시데이터 인구 지난 ${fc.days}밤 같은 시각 평균(${usualOf(fc)})` : "같은 요일 지난 4주 같은 시각 평균"}, 평소보다 10% 넘게 많으면 약간 붐빔, 30% 넘으면 붐빔`,
    시각별_평소대비: fc.h.map((h, j) => ({ 시각: h + "시", 실제: sg(fc.a[j]), 낮12시_예보: sg(fc.n[j]), 한시간앞_예보: sg(fc.r[j]) })),
    가장_많았던_시각: i < 0 ? "실제 아직 없음" : { 시각: fc.h[i] + "시", 실제: sign(fc.a[i]), 단계: lv(fc.a[i]), ...(fcAt(fc, i) ? { 예보: `${fcAt(fc, i)[0]} ${sign(fcAt(fc, i)[1])}`, 예보와_실제_차이: Math.abs(fcAt(fc, i)[1] - fc.a[i]) + "%p" } : {}) },
    예보가_빗나간_평균_폭_평소대비_퍼센트차이: { 낮12시_예보: gapOf(fc, "n") + "%p", 한시간앞_예보: gapOf(fc, "r") + "%p" },
    골목으로_간_비율: cp.tickets ? { 코스_받은_팀: cp.tickets + "팀", 골목_가게에서_계산한_팀: cp.went + "팀", 비율: wentOf(cp) + "%" } : "코스 받은 팀 없음",
    이_방_기록: { 티켓: `${cp.tickets}팀 ${cp.people}명${cp.fake ? `(시연용 예시 손님 ${cp.fake}팀 포함)` : ""}`, 골목_가게_쿠폰_사용: cp.used + "건", 결제: won(cp.amount), 할인: won(cp.off), 수수료: won(cp.fee), 쿠폰_한도: `가게마다 ${d.quota}장` },
    골목_가게: `${rows(d).length}곳 중 쿠폰 기록 있는 곳 ${rows(d).filter(({ p }) => p.issued > 0 || p.used > 0).length}곳(아래 가게마다는 기록 있는 곳만)`,
    가게마다: rows(d).filter(({ p }) => p.issued > 0 || p.used > 0).map(({ s, p }) => ({ 가게: s.name, 지금_자리: s.status, 쿠폰_받음: p.issued + "장", 쿠폰_씀: p.used + "장", 안_쓴_쿠폰: `방문 예정 ${p.coming?.teams || 0}팀, 받고 2시간 넘게 안 씀 ${staleOf(p)}팀`, 남은_쿠폰: p.left + "장", 결제: won(p.amount), 할인: won(p.off) })),
    택시_합승: { 신청: rd.people + "명", 매칭: rd.matched + "건", 매칭_기다림: rd.waiting + "건" },
    구청_제안: pr ? { 할인_시각: pr.h + "시", 보낸_가게: pr.n + "곳", 받음: pr.yes + "곳", 안_받음: pr.no + "곳" } : "없음",
  };
}

// 정해진 문장(AI 꺼짐·기다리는 중·숫자가 안 맞을 때): 같은 사실 칸으로 규칙대로
export function briefTpl(d) {
  const fc = d.fc, cp = d.cp, rd = d.rides, i = peak(fc), list = rows(d);
  // 첫 줄(두괄식, #63 점검 4): 붐빔(예보와 실제) → 행동(골목으로 간 팀) → 예보가 맞았는지, 셋을 한 줄로
  //   「빗나간 폭 5.7%」가 무엇의 %인지 몰라(평소 대비 %p 차이) 평소 대비 가장 높았던 시각 하나의 예보와 실제를 같이 적음, 여러 시각 평균은 아래 숫자 칸
  //   「실제 인구가 가장 많아」라고 쓰지 않음: 사람 수는 19시가 가장 많고, 가장 높은 것은 평소 대비 %
  const f = i < 0 ? null : fcAt(fc, i), w = wentOf(cp);
  const went = cp.tickets ? `코스를 받은 ${cp.tickets}팀 중 ${cp.went}팀(${w}%)이 골목 가게에서 계산` : "코스를 받은 팀은 아직 없음";
  const lead = i < 0 ? `${AREA} 이 밤 실제 인구는 19시부터 들어옴, 지금은 낮 12시 예보만 있음`
    : `${AREA} ${fc.h[i]}시 실제 인구 ${usualOf(fc)}보다 ${sign(fc.a[i])}(${lv(fc.a[i])}, 이 밤 가장 높음), ${went}${f ? `, ${fc.h[i]}시 ${f[0]}는 실제와 ${Math.abs(f[1] - fc.a[i])}%p 차이(예보 ${sign(f[1])}, 실제 ${sign(fc.a[i])})` : ""}`;
  const best = list.filter(({ p }) => p.used > 0).sort((a, b) => b.p.used - a.p.used || b.p.amount - a.p.amount)[0];
  const good = best ? `${best.s.name}: 쿠폰 사용 ${best.p.used}건, 결제 ${won(best.p.amount)}`
    : d.prop?.yes ? `구청 할인 제안을 가게 ${d.prop.yes}곳이 받음`
    : cp.tickets ? `${cp.tickets}팀 ${cp.people}명이 골목 코스 쿠폰을 받음${cp.fake ? `(시연용 예시 ${cp.fake}팀 포함)` : ""}` : "아직 쿠폰 기록 없음";
  const out = list.find(({ p }) => p.left === 0), miss = list.filter(({ p }) => staleOf(p) > 0).sort((a, b) => staleOf(b.p) - staleOf(a.p))[0];
  const worry = out ? `${out.s.name}: 쿠폰 ${d.quota}장 다 씀, 뒤에 온 팀은 할인 없음`
    : miss ? `${miss.s.name}: 쿠폰 받고 2시간 넘게 안 쓴 팀 ${staleOf(miss.p)}팀`
    : rd.waiting ? `택시 합승 매칭 기다림 ${rd.waiting}건`
    : i >= 0 && fc.a[i] > 30 ? `${fc.h[i]}시 평소보다 ${sign(fc.a[i])}로 붐빔, 손님을 더 보내지 않고 안전 관리`
    // 붐빔(+10~30%)인데 「걱정할 것 없음」은 거꾸로 읽힘(구청 주무관 대역 12/10): 골목으로 나눌 시각이라고 밝힘
    : i >= 0 && fc.a[i] > 10 ? `${fc.h[i]}시 평소보다 ${sign(fc.a[i])}로 약간 붐빔, 골목 가게로 나눠 보낼 시각(+30% 넘으면 안전 관리)` : "걱정할 곳 없음";
  return { lead, good, worry };
}
// 같은 사실이면 같은 열쇠(서버 캐시·화면이 다시 부를지 정할 때)
export const briefKey = (d) => JSON.stringify(briefFacts(d));
