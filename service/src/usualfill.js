// 평소 채우기(결과18): 실시간 「같은 요일 묶음」(금·토 밤 / 그 밖) 밤이 모자랄 때
// 서울시 생활인구(행정동)로 잰 「금·토 ÷ 그 밖」 비율로 다른 묶음 실시간 평소를 옮겨 채움(의존성 없음)
//   평소 = (같은 묶음 밤 수 × 같은 묶음 평균 + 2 × 다른 묶음 평균 × R) ÷ (같은 묶음 밤 수 + 2)
//   같은 묶음 밤이 2밤 이상이면 같은 묶음 평균만(지금 규칙과 같음, MIX_UPTO), 다른 묶음 밤이 없으면 같은 묶음 평균
//   R = 평소비율표.json r[번화가]["1"|"0"][시], 생활인구 숫자를 그대로 넣지 않고 비율만 씀(장소 인구와 동 인구는 크기가 달라서)
//   표에 그 칸이 없으면 지금 규칙(같은 묶음 2밤 이상이면 그것만, 아니면 모든 밤 평균)

// MIX_UPTO: 같은 묶음 밤이 이만큼 쌓이면 채우지 않음, 2 = 지금 규칙이 같은 묶음만 쓰기 시작하는 때(권고), 4 = 흉내 시험에서 조금 더 나은 판(결과18)
import RATIO from "./usual_ratio.js";
export { RATIO };
export const MIX_M = 2, MIX_UPTO = 2;

// 비율 R: wk = 그 밤이 금·토 밤이면 1, 아니면 0, h = 0~23시(0~5시는 그 밤의 새벽)
export function ratioOf(T, area, wk, h) {
  const v = T?.r?.[area]?.[wk ? "1" : "0"]?.[h];
  return Number.isFinite(v) && v > 0 ? v : null;
}

// xs = 한 장소·한 시각의 지난 밤들 [{ wk, m }](밤마다 한 줄, m = 그 밤 그 시 평균), wk = 이 밤의 묶음
// 돌려줌 { v: 평소(없으면 null), ns: 같은 묶음 밤 수, no: 다른 묶음 밤 수, fill: 비율로 채운 몫이 있으면 true }
export function usualMix(xs, wk, R, m = MIX_M, upto = MIX_UPTO) {
  const s = [], o = [];
  for (const x of xs || []) if (x && Number.isFinite(x.m)) (+x.wk === +wk ? s : o).push(x.m);
  const avg = (a) => a.reduce((t, v) => t + v, 0) / a.length;
  const ns = s.length, no = o.length, sm = ns ? avg(s) : null;
  if (R == null) return { v: ns >= 2 ? sm : ns + no ? avg(s.concat(o)) : null, ns, no, fill: false };
  if (ns >= upto || !no) return { v: sm, ns, no, fill: false };
  return { v: (ns * (sm || 0) + m * avg(o) * R) / (ns + m), ns, no, fill: true };
}

// 낮12시AI noonai.js makeAccess의 base(night, h)를 바꿔 끼울 함수: m = areaHourly()가 준 {"장소|밤|시": 평균}
//   const acc = makeAccess(places, m); acc.base = baseFill(places, m, area, RATIO);
export function baseFill(places, m, area, T, upto = MIX_UPTO) {
  const nights = [...new Set(Object.keys(m).map((k) => k.split("|")[1]))].sort();
  const wkOf = (n) => { const d = new Date(n + "T00:00:00Z").getUTCDay(); return d === 5 || d === 6 ? 1 : 0; };
  const lo = (n) => new Date(Date.parse(n + "T00:00:00Z") - 28 * 864e5).toISOString().slice(0, 10);
  return (night, h) => {
    const wk = wkOf(night), R = ratioOf(T, area, wk, h), from = lo(night);
    let t = 0;
    for (const p of places) {
      const xs = nights.filter((n) => n < night && n >= from && m[p + "|" + n + "|" + h] != null).map((n) => ({ wk: wkOf(n), m: m[p + "|" + n + "|" + h] }));
      const u = usualMix(xs, wk, R, MIX_M, upto);
      if (u.v == null) return null;
      t += u.v;
    }
    return t;
  };
}
