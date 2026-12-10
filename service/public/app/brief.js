// 아침 보고서 판단 문장: 서울시 판(city.js)과 서버(src/index.js /api/brief)가 같은 사실 칸·같은 정해진 문장을 씀
// d = /api/live 방 스냅샷, 사실은 같은 밤 예보·실제(fc)와 이 방 기록(티켓·계산·할인·같이 타기·구청 제안)만, 지어낸 비교(지난주 대비 등) 없음
// AI는 이 사실 칸으로 첫 줄 판단·잘된 곳·걱정되는 곳 세 문장을 쓰고, 문장 속 숫자가 사실 칸에 없으면 서버가 버리고 아래 정해진 문장을 씀
export const AREA = "종로·을지로"; // 서버 src/live.js AREA와 같게(12/10 바꿈)
const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const lv = (p) => (p > 30 ? "매우 붐빔" : p > 10 ? "붐빔" : p >= -10 ? "평소 수준" : "한산"); // 화면(ui.js level)과 같은 기준
const won = (x) => Math.round(x).toLocaleString("ko-KR") + "원";
export const dayOf = (id, w) => { const [, m, d] = id.split("-").map(Number); return `${m}월 ${d}일(${w})`; };
// 실제가 있는 시각만(지금 실제 밤은 아직 안 온 시각이 빈 칸), 가장 많았던 시각이 없으면 -1
const seen = (fc) => fc.h.map((_, j) => j).filter((j) => fc.a[j] != null);
const peak = (fc) => seen(fc).reduce((i, j) => (i < 0 || fc.a[j] > fc.a[i] ? j : i), -1);
const gap = (fc, k) => { const js = seen(fc).filter((j) => fc[k][j] != null); return js.length ? (js.reduce((t, j) => t + Math.abs(fc.a[j] - fc[k][j]), 0) / js.length).toFixed(1) : "–"; };
const sg = (p) => (p == null ? "아직 없음" : sign(p));
// 평소가 무엇인지: 9월 11일은 생활인구 같은 요일 4주, 실시간 밤은 실시간 인구 지난 밤들(금·토 밤끼리 또는 일~목 밤끼리, 모자라면 모든 밤)
export const usualOf = (fc) => fc.src !== "rt" ? `평소 ${fc.w}요일` : fc.same ? (fc.w === "금" || fc.w === "토" ? "평소 금·토 밤" : "평소 일~목 밤") : `지난 ${fc.days}밤 평균`;
const rows = (d) => d.shops.map((s) => ({ s, p: d.cp.per[s.id] })).filter((x) => x.p);
// 쿠폰 받고 2시간 넘게 안 쓴 팀: 안 쓴 쿠폰에서 지금 오는 중·2차로 올 팀(2시간 안에 받은 것, src/live.js cpStats)을 뺌, 막 티켓 받은 팀은 걱정이 아님(5회차 대역 20)
export const staleOf = (p) => Math.max(0, p.issued - p.used - (p.coming?.teams || 0) - (p.later?.teams || 0));

export function briefFacts(d) {
  const fc = d.fc, cp = d.cp, rd = d.rides, pr = d.prop, i = peak(fc);
  return {
    동네: AREA, 밤: dayOf(fc.night, fc.w),
    자료: fc.src === "rt" ? "서울 실시간 도시데이터 인구" : "서울 생활인구",
    평소: `${fc.src === "rt" ? `서울 실시간 인구 지난 ${fc.days}밤 같은 시각 평균(${usualOf(fc)})` : "같은 요일 지난 4주 같은 시각 평균"}, 평소보다 10% 넘게 많으면 붐빔, 30% 넘으면 매우 붐빔`,
    시각별_평소대비: fc.h.map((h, j) => ({ 시각: h + "시", 실제: sg(fc.a[j]), 낮12시_예보: sg(fc.n[j]), 한시간앞_예보: sg(fc.r[j]) })),
    가장_많았던_시각: i < 0 ? "실제 아직 없음" : { 시각: fc.h[i] + "시", 실제: sign(fc.a[i]), 단계: lv(fc.a[i]) },
    예보가_빗나간_평균_폭_평소대비_퍼센트차이: { 낮12시_예보: gap(fc, "n") + "%", 한시간앞_예보: gap(fc, "r") + "%" },
    이_방_기록: { 티켓: `${cp.tickets}팀 ${cp.people}명${cp.fake ? `(진행판 가상 손님 ${cp.fake}팀 포함)` : ""}`, 골목_가게_쿠폰_계산: cp.used + "건", 결제: won(cp.amount), 할인: won(cp.off), 수수료: won(cp.fee), 쿠폰_한도: `가게마다 ${d.quota}장` },
    가게마다: rows(d).map(({ s, p }) => ({ 가게: s.name, 지금_자리: s.status, 쿠폰_받음: p.issued + "장", 쿠폰_씀: p.used + "장", 안_쓴_쿠폰: `지금 오는 중 ${p.coming?.teams || 0}팀, 받고 2시간 넘게 안 씀 ${staleOf(p)}팀`, 남은_쿠폰: p.left + "장", 결제: won(p.amount), 할인: won(p.off) })),
    같이_타기: { 신청: rd.people + "명", 묶음: rd.matched + "개", 혼자_기다림: rd.waiting + "건" },
    구청_제안: pr ? { 할인_시각: pr.h + "시", 보낸_가게: pr.n + "곳", 받음: pr.yes + "곳", 안_받음: pr.no + "곳" } : "없음",
  };
}

// 정해진 문장(AI 꺼짐·기다리는 중·숫자가 안 맞을 때): 같은 사실 칸으로 규칙대로
export function briefTpl(d) {
  const fc = d.fc, cp = d.cp, rd = d.rides, i = peak(fc), list = rows(d);
  const lead = i < 0 ? `${AREA} 이 밤 실제 인구는 19시부터 들어옴, 지금은 낮 12시 예보만 있음`
    : `${AREA}는 실제 인구가 ${usualOf(fc)}보다 최대 ${sign(fc.a[i])}(${fc.h[i]}시)로 ${lv(fc.a[i])}, 예보가 빗나간 폭은 낮 12시 예보 평균 ${gap(fc, "n")}% · 1시간 앞 예보 ${gap(fc, "r")}%`;
  const best = list.filter(({ p }) => p.used > 0).sort((a, b) => b.p.used - a.p.used || b.p.amount - a.p.amount)[0];
  const good = best ? `${best.s.name}: 쿠폰 계산 ${best.p.used}건, 결제 ${won(best.p.amount)}`
    : d.prop?.yes ? `구청 제안을 가게 ${d.prop.yes}곳이 받음`
    : cp.tickets ? `티켓 ${cp.tickets}팀 ${cp.people}명이 골목 코스를 받음${cp.fake ? `(가상 ${cp.fake}팀 포함)` : ""}` : "아직 이 방 기록 없음";
  const out = list.find(({ p }) => p.left === 0), miss = list.filter(({ p }) => staleOf(p) > 0).sort((a, b) => staleOf(b.p) - staleOf(a.p))[0];
  const worry = out ? `${out.s.name}: 쿠폰 ${d.quota}장 다 씀, 뒤에 온 팀은 할인 없음`
    : miss ? `${miss.s.name}: 쿠폰 받고 2시간 넘게 안 쓴 팀 ${staleOf(miss.p)}팀`
    : rd.waiting ? `같이 타기 혼자 기다림 ${rd.waiting}건`
    : i >= 0 && fc.a[i] > 30 ? `${fc.h[i]}시 평소보다 ${sign(fc.a[i])}로 매우 붐빔, 손님을 더 보내지 않고 안전 관리`
    // 붐빔(+10~30%)인데 「걱정할 것 없음」은 거꾸로 읽힘(구청 주무관 대역 12/10): 골목으로 나눌 시각이라고 밝힘
    : i >= 0 && fc.a[i] > 10 ? `${fc.h[i]}시 평소보다 ${sign(fc.a[i])}로 붐빔, 골목 가게로 나눠 보낼 시각(+30% 넘으면 안전 관리)` : "걱정할 것 없음";
  return { lead, good, worry };
}
// 같은 사실이면 같은 열쇠(서버 캐시·화면이 다시 부를지 정할 때)
export const briefKey = (d) => JSON.stringify(briefFacts(d));
