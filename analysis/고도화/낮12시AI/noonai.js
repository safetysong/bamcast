// 밤예보 낮 12시 AI(결과17): 학습한 그래디언트 부스팅 나무 300개로 오늘 밤 19~03시 「평소보다 몇 %」를 냄
// - 의존성 없음(Cloudflare Workers·Node 모두), 모델은 noonai_model.json(analysis/고도화/낮12시AI/내보내기.py가 만듦)
// - 지금 규칙(12시 실제 × SHAPE, 큰 행사 +9.9%)을 바꿀 자리: live.js rtPack의 n(낮 12시 예보)
//   AI 예보 사람 수 n(h) = 평소 b(h) × exp(모델) ÷ c, 화면 % = round((n ÷ b − 1) × 100)
// - 모델은 「평소 대비」만 배워서 실시간 장소 인구와 생활인구(행정동)의 크기 차이와 상관없음(지금 규칙은 이 차이 때문에 실시간에서 늦은 밤이 크게 치우침, 결과17)
// - 특징값 17개(model.feats 순서), 빈 값은 null(나무가 배운 쪽으로 감)
//   a 번화가 번호(model.areas 순서), hi 맞힐 시각 번호(model.hours 순서), dow 요일(0=일, 밤 날짜), wk 금·토 밤 1
//   hol 그날 공휴일, nxhol 다음 날 쉼(주말·공휴일)
//   lv12·lv10·lv8 그날 12·10·8시 실제 ÷ 평소의 log(실시간 도시데이터)
//   lw1·lw2 1·2주 전 같은 요일 밤 그 시각 실제 ÷ 그 밤 평소의 log, lwm1·lwm2 그 밤 9시각 평균
//   rec 6~12일 전 밤들의 평소 대비 log 평균(시각 9개 모두)
//   ev_big 큰 행사(AI 오늘 밤 조사 size 「큰」), ev_mid 중간 축제(size 「중간」·kind 「축제」), bb 잠실 야구
// 모든 「평소」는 rtPack과 같은 셈: 그 밤 앞 28일 실시간 밤들의 같은 시각 평균, 같은 요일 묶음(금·토 / 그 밖)이 2밤 넘으면 그것만

export const NOON_H = [19, 20, 21, 22, 23, 0, 1, 2, 3];
const SEQ_REC = [6, 7, 8, 9, 10, 11, 12];

// ---------- 1. 나무 계산(파이썬 sklearn HistGradientBoostingRegressor.predict와 같은 셈) ----------
export function predictLog(model, x) {
  let s = model.base;
  for (const t of model.trees) {
    let i = 0;
    while (!t.leaf[i]) {
      const v = x[t.f[i]];
      if (v == null || Number.isNaN(v)) i = t.m[i] ? t.l[i] : t.r[i];
      else i = v <= t.t[i] ? t.l[i] : t.r[i];
    }
    s += t.v[i];
  }
  return s;
}
export const featVec = (model, f) => model.feats.map((k) => (f[k] == null || Number.isNaN(f[k]) ? null : f[k]));
// 평소 b와 특징값 → 예보 사람 수·평소 대비 %(경보 문턱 c를 넣은 값, 화면 붐빔 규칙 round(%) > 10 그대로 씀)
export function noonForecast(model, f, b) {
  const r = Math.exp(predictLog(model, featVec(model, f))) / model.c;
  return { v: b ? b * r : null, pct: Math.round((r - 1) * 100) };
}

// ---------- 2. 달력 ----------
// 공휴일(밤 날짜 기준), 2027년 설·추석·대체공휴일은 한국천문연구원 월력요항으로 꼭 채울 것(아직 안 넣음)
export const HOLI = new Set(["2026-12-25", "2027-01-01"]);
const addDay = (night, d) => new Date(Date.parse(night + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
const dowOf = (night) => new Date(night + "T00:00:00Z").getUTCDay();
const wkOf = (night) => (dowOf(night) === 5 || dowOf(night) === 6 ? 1 : 0);
export function calFeats(night, holi = HOLI) {
  const nx = addDay(night, 1), nd = dowOf(nx);
  return { dow: dowOf(night), wk: wkOf(night), hol: holi.has(night) ? 1 : 0, nxhol: nd === 0 || nd === 6 || holi.has(nx) ? 1 : 0 };
}

// ---------- 3. 실시간 표에서 특징값 만들기(서버 12시, live.js의 rt 표: place·t·night·h·wk·mn·mx) ----------
// 한 번의 읽기로 그 번화가 장소들의 밤×시 평균을 모음(평소·2주 전 밤의 평소까지 보려면 night−42일부터)
export function areaHourly(sql, places, night) {
  const from = addDay(night, -42), q = places.map(() => "?").join(",");
  const m = {};
  for (const r of sql.exec(`SELECT place, night, h, avg((mn + mx) / 2.0) AS m FROM rt WHERE night >= ? AND night <= ? AND place IN (${q}) GROUP BY place, night, h`, from, night, ...places))
    m[r.place + "|" + r.night + "|" + r.h] = r.m;
  return m;
}
// 그 밤의 시각 값(장소 합, 한 곳이라도 없으면 null)과 평소(rtPack B와 같은 셈)
export function makeAccess(places, m) {
  const nightsOf = new Set(Object.keys(m).map((k) => k.split("|")[1]));
  const val = (night, h) => { let t = 0; for (const p of places) { const v = m[p + "|" + night + "|" + h]; if (v == null) return null; t += v; } return t; };
  const base = (night, h) => {
    const past = [...nightsOf].filter((n) => n < night && n >= addDay(night, -28));
    const same = past.filter((n) => wkOf(n) === wkOf(night)), use = same.length >= 2 ? same : past;
    let t = 0;
    for (const p of places) {
      const xs = use.map((n) => m[p + "|" + n + "|" + h]).filter((v) => v != null);
      if (!xs.length) return null;
      t += xs.reduce((s, v) => s + v, 0) / xs.length;
    }
    return t;
  };
  return { val, base };
}
const lg = (x, y) => (x && y ? Math.log(x / y) : null);
const mean = (xs) => { const ys = xs.filter((v) => v != null && !Number.isNaN(v)); return ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : null; };
// 오늘 밤 이 번화가의 9시각 특징값(배열), ev = { big, mid, bb } (0/1)
export function noonFeatures(model, area, night, acc, ev = {}, holi = HOLI) {
  const { val, base } = acc;
  const pct = (n, h) => lg(val(n, h), base(n, h));
  const lw = (k) => NOON_H.map((h) => pct(addDay(night, -k), h));
  const w1 = lw(7), w2 = lw(14);
  const rec = mean(SEQ_REC.flatMap((k) => NOON_H.map((h) => pct(addDay(night, -k), h))));
  const c = calFeats(night, holi);
  const common = { a: model.areas.indexOf(area), ...c, lv12: pct(night, 12), lv10: pct(night, 10), lv8: pct(night, 8),
    lwm1: mean(w1), lwm2: mean(w2), rec, ev_big: ev.big ? 1 : 0, ev_mid: ev.mid ? 1 : 0, bb: ev.bb ? 1 : 0 };
  return NOON_H.map((h, hi) => ({ ...common, hi, lw1: w1[hi], lw2: w2[hi] }));
}
// AI 오늘 밤 조사(scan.js) 행사 목록 → 이 번화가·밤의 ev(학습 때 큰 = 불꽃·타종·핼러윈 금토·잠실 큰 공연·거리축제, 중간 = 빛초롱·대학축제, bb = 잠실 야구)
export function evFlags(events, night, area) {
  const xs = (Array.isArray(events) ? events : []).filter((e) => e && e.area === area && e.date === night);
  return { big: xs.some((e) => e.size === "큰"), mid: xs.some((e) => e.size === "중간" && e.kind === "축제"), bb: area === "잠실" && xs.some((e) => e.kind === "스포츠" && /야구/.test(String(e.name || ""))) };
}
// 한 번에: 번화가 하나 오늘 밤 낮 12시 AI 예보(9시각), 12시 실제가 없으면 null(지금 규칙과 같이 「오늘 낮 12시 실시간 인구가 없음」)
export function noonAI(model, sql, places, area, night, events) {
  const acc = makeAccess(places, areaHourly(sql, places, night));
  if (acc.val(night, 12) == null) return null;
  const fs = noonFeatures(model, area, night, acc, evFlags(events, night, area));
  return NOON_H.map((h, i) => ({ h, b: acc.base(night, h), ...noonForecast(model, fs[i], acc.base(night, h)) }));
}
