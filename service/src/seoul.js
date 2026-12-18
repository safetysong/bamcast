// 실시간 도시데이터 인구(서울 열린데이터광장 「서울시 실시간 인구데이터」 citydata_ppltn, 실시간 도시데이터 OA-21285의 인구 칸)
// - 지난 자료를 주지 않아(데이터셋 안내) 10분마다 받아 공용 저장소에 쌓고, 「평소」(같은 시각 지난 날들 평균)는 우리가 만듦
// - 인증키는 Cloudflare 비밀 값 SEOUL_API_KEY에만 둠(없으면 아무것도 안 함), 키는 어디에도 찍지 않음
// - 응답 모양은 12/08 샘플 키(광화문·덕수궁)로 Cloudflare에서 실제로 받은 것(test/서울실시간_샘플.json)
// - 장소 이름은 「서울시 실시간 도시데이터 매뉴얼」 표 2-2 주요장소 목록 그대로, 번화가 이름은 시연판(ai.json org)과 같음

// 실시간 도시데이터 인구 예측을 받아 혼잡 단계를 다시 판단하는 AI(src/lvai.js)도 여기서 함께 내보냄(서버·시험이 한 길로 부르게)
export { lvAI, lvAt, LV_MODEL } from "./lvai.js";

export const PLACES = {
  "홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"],
  "강남역": ["강남역"],
  "잠실": ["잠실 관광특구"],
  "신림": ["신림역"],
  "종로·을지로": ["종로·청계 관광특구"],
  "사당": ["사당역"],
  "이태원": ["이태원 관광특구"],
  "성수": ["성수카페거리"],
  "신촌": ["신촌·이대역"],
  "건대입구": ["건대입구역"],
};
export const HOME = "종로·을지로"; // 새 앱 시연 상권(12/10 홍대·합정에서 바꿈)

// 하루 받는 횟수: 시연 상권(종로·청계 관광특구 1곳)은 10분마다(144번), 나머지 11곳은 30분마다(528번), 합 672번(하루 1,000번 아래로 잡음, 한도 공지는 못 찾음)
export function placesAt(minuteUtc) {
  const out = [...PLACES[HOME]];
  if (minuteUtc % 30 < 10) for (const [a, ps] of Object.entries(PLACES)) if (a !== HOME) out.push(...ps);
  return out;
}

const TIME = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/;
const num = (x) => { const v = Number(x); return Number.isFinite(v) && v >= 0 && v < 5e6 ? Math.round(v) : null; };
const LVL = ["여유", "보통", "약간 붐빔", "붐빔"];

// 응답 하나 → {place, t, mn, mx, lvl, fc:[[시각, 최소, 최대, 단계] 서울시가 주는 12시간까지]}, 모양이 다르면 null
//   12시간 모두 저장(12/14, 전엔 3시간): 서울시 자체 예측과 우리 낮 12시·저녁 6시 예보를 같은 밤으로 견주려고
export function parse(j, place) {
  const code = j && j.RESULT && j.RESULT["RESULT.CODE"];
  const r = j && Array.isArray(j["SeoulRtd.citydata_ppltn"]) ? j["SeoulRtd.citydata_ppltn"][0] : null;
  if (!r || (code && code !== "INFO-000")) return null;
  if (place && r.AREA_NM !== place) return null; // 샘플 키는 다른 장소를 물어도 광화문·덕수궁을 줌
  const mn = num(r.AREA_PPLTN_MIN), mx = num(r.AREA_PPLTN_MAX);
  if (mn == null || mx == null || mx < mn || !TIME.test(String(r.PPLTN_TIME))) return null;
  const fc = (Array.isArray(r.FCST_PPLTN) ? r.FCST_PPLTN : []).slice(0, 12)
    .map((f) => [String(f.FCST_TIME), num(f.FCST_PPLTN_MIN), num(f.FCST_PPLTN_MAX), LVL.includes(f.FCST_CONGEST_LVL) ? f.FCST_CONGEST_LVL : null])
    .filter((f) => TIME.test(f[0]) && f[1] != null && f[2] != null);
  return { place: r.AREA_NM, t: r.PPLTN_TIME, mn, mx, lvl: LVL.includes(r.AREA_CONGEST_LVL) ? r.AREA_CONGEST_LVL : null, fc };
}

// 「YYYY-MM-DD HH:MM」(한국 시각) → 밤 날짜(새벽 0~5시는 전날 밤), 시, 요일 묶음(금·토 밤 / 그 밖)
export function nightOf(t) {
  const m = TIME.exec(t);
  if (!m) return null;
  const h = +m[4], d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - (h < 6 ? 864e5 : 0));
  const dow = d.getUTCDay();
  return { night: d.toISOString().slice(0, 10), h, min: +m[5], weekend: dow === 5 || dow === 6 };
}

// 장소 하나 받기(8초 안에), 실패하면 null(까닭만 돌려줌, 키는 안 돌려줌)
export async function fetchPlace(key, place, f = fetch) {
  const url = `http://openapi.seoul.go.kr:8088/${encodeURIComponent(key)}/json/citydata_ppltn/1/5/${encodeURIComponent(place)}`;
  try {
    const r = await f(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { place, why: "응답 " + r.status };
    const row = parse(await r.json(), place);
    return row || { place, why: "모양이 다름" };
  } catch (e) {
    return { place, why: e && e.name === "TimeoutError" ? "8초 넘음" : "연결 실패" };
  }
}

// 예약 실행(10분마다): 받을 장소를 한꺼번에 받아 저장소에 넣음
export async function collect(env, minuteUtc, f = fetch) {
  if (!env.SEOUL_API_KEY) return { skip: "인증키 없음" };
  let got = await Promise.all(placesAt(minuteUtc).map((p) => fetchPlace(env.SEOUL_API_KEY, p, f)));
  // 못 받은 곳만 한 번 더(12/14 밤 21:00·23:30·00:30 칸이 빠졌음, 결과16 실시간 일꾼), 실패할 때만 부르는 수가 늘어남
  if (got.some((x) => x.why)) got = await Promise.all(got.map((x) => (x.why ? fetchPlace(env.SEOUL_API_KEY, x.place, f) : x)));
  const rows = got.filter((x) => !x.why), bad = got.filter((x) => x.why).map((x) => x.place + " " + x.why);
  return { rows, bad };
}

// ---------- 시연 상권 자세히: 실시간 도시데이터 전체(citydata)의 인구 밖 칸 ----------
// 12/14 22시 56분 기획자 지시: 지하철·버스 승하차, 카드 결제(실시간 상권), 도로 속도, 날씨·24시간 예보, 문화행사를
//   시연 상권 1곳만 10분마다 더 받아 쌓음(하루 144번 더, 인구와 합쳐 816번), 다음 예보 AI의 입력 후보
// - 응답 모양을 아직 실제로 못 봐서(인증키는 배포에만 있음) 칸 이름을 골라 꺼내지 않고, 큰 목록(주차장·따릉이·충전소)과 이미 받는 인구 예측을 빼고
//   목록 길이를 줄여 통째로 저장(한 줄 9,000자 안), 분석에서 칸을 고름
// - 실패해도 인구 쌓기(collect)와 따로라 영향 없음, 까닭만 남김, 인증키는 어디에도 안 남김
export const FULL_PLACE = PLACES[HOME][0];
const SKIP = new Set(["PRK_STTS", "SBIKE_STTS", "CHARGER_STTS", "FCST_PPLTN"]);
function slim(x, n, d = 0) {
  if (x == null) return null;
  if (typeof x === "number" || typeof x === "boolean") return x;
  if (typeof x === "string") return x.length > 120 ? x.slice(0, 120) : x;
  if (d > 4 || typeof x !== "object") return null;
  if (Array.isArray(x)) return x.slice(0, n).map((y) => slim(y, n, d + 1));
  const o = {};
  for (const [k, v] of Object.entries(x)) {
    if (SKIP.has(k)) { if (Array.isArray(v)) o[k + "_n"] = v.length; continue; }
    if (Array.isArray(v) && v.length > n) o[k + "_n"] = v.length;
    o[k] = slim(v, n, d + 1);
  }
  return o;
}
// 줄인 글(JSON): 목록을 24 → 12 → 6 → 3 → 1개로 줄여 가며 cap 안에 맞춤, 그래도 크면 칸 이름만
export function slimFit(c, cap = 9000) {
  for (const n of [24, 12, 6, 3, 1]) { const s = JSON.stringify(slim(c, n)); if (s.length <= cap) return s; }
  return JSON.stringify({ keys: Object.keys(c).slice(0, 40), cut: true });
}
// 응답 하나 → 줄인 글, 모양이 다르거나 오류·다른 장소면 null
export function parseFull(j, place) {
  const c = j && typeof j === "object" ? j.CITYDATA : null;
  const code = j && j.RESULT && j.RESULT["RESULT.CODE"];
  if (!c || typeof c !== "object" || Array.isArray(c) || (code && code !== "INFO-000")) return null;
  if (place && c.AREA_NM !== place) return null;
  return slimFit(c);
}
export async function fetchFull(key, place = FULL_PLACE, f = fetch) {
  const url = `http://openapi.seoul.go.kr:8088/${encodeURIComponent(key)}/json/citydata/1/5/${encodeURIComponent(place)}`;
  try {
    const r = await f(url, { signal: AbortSignal.timeout(9000) });
    if (!r.ok) return { place, why: "응답 " + r.status };
    const js = parseFull(await r.json(), place);
    return js ? { place, js } : { place, why: "모양이 다름" };
  } catch (e) {
    return { place, why: e && e.name === "TimeoutError" ? "9초 넘음" : "연결 실패" };
  }
}
export async function collectFull(env, f = fetch) {
  if (!env.SEOUL_API_KEY) return { skip: "인증키 없음" };
  return fetchFull(env.SEOUL_API_KEY, FULL_PLACE, f);
}
