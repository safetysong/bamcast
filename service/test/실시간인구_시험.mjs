// 실시간 도시데이터 인구(src/seoul.js)와 공용 저장소 쌓기·보기(rtSave·rtView) 시험
// 실제 서울 API·배포한 곳은 부르지 않음: 응답은 12/08 샘플 키로 받은 test/서울실시간_샘플.json을 고쳐 씀
// 실행: node test/실시간인구_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const { parse, nightOf, placesAt, collect, fetchPlace, PLACES } = await import("../src/seoul.js");
const { parseFull, slimFit, fetchFull, collectFull, FULL_PLACE } = await import("../src/seoul.js");
const src = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', 'import AI from "../src/ai.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops.json";', 'import SHOPDATA from "../public/shops.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops_before.json";', 'import SHOPDATA from "../public/shops_before.json" with { type: "json" };')
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', 'import SHAPE from "../src/shape.json" with { type: "json" };')
  .replace('import AHEAD from "./ahead.json";', 'import AHEAD from "../src/ahead.json" with { type: "json" };');
const tmp = path.join(dir, ".live_실시간_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };
const SAMPLE = JSON.parse(fs.readFileSync(path.join(dir, "서울실시간_샘플.json"), "utf8"));
const like = (place, t, mn, mx) => { const j = structuredClone(SAMPLE); Object.assign(j["SeoulRtd.citydata_ppltn"][0], { AREA_NM: place, PPLTN_TIME: t, AREA_PPLTN_MIN: String(mn), AREA_PPLTN_MAX: String(mx) }); return j; };

// 1 응답 읽기
let p = parse(SAMPLE);
ok("샘플: 광화문·덕수궁 48,000~50,000, 보통, 15:35", p && p.place === "광화문·덕수궁" && p.mn === 48000 && p.mx === 50000 && p.lvl === "보통" && p.t === "2026-12-08 15:35", p);
ok("샘플: 서울시 예측 12시간(17시부터)", p.fc.length === 12 && p.fc[0][0] === "2026-12-08 17:00" && p.fc[0][3] === "붐빔", p.fc);
ok("물은 장소와 다른 답(샘플 키)은 버림", parse(SAMPLE, "홍대 관광특구") === null);
ok("오류 답은 버림", parse({ RESULT: { "RESULT.CODE": "INFO-200", "RESULT.MESSAGE": "해당하는 데이터가 없습니다." } }) === null);
ok("이상한 숫자는 버림", parse(like("합정역", "2026-12-18 22:00", "많음", 3)) === null);
ok("최대가 최소보다 작으면 버림", parse(like("합정역", "2026-12-18 22:00", 5000, 3000)) === null);
ok("빈 값·글자는 버림", parse(null) === null && parse("x") === null && parse({}) === null);

// 2 밤 날짜·요일 묶음
let k = nightOf("2026-12-19 01:10");
ok("새벽 1시는 전날(12/18 금) 밤", k.night === "2026-12-18" && k.h === 1 && k.weekend === true, k);
k = nightOf("2026-12-08 15:35");
ok("12/08 화 오후는 주중", k.night === "2026-12-08" && !k.weekend, k);
ok("시각 모양이 다르면 null", nightOf("2026-12-08T15:35") === null);

// 3 받을 장소(하루 672번)
ok("정각·30분: 12곳", placesAt(0).length === 12 && placesAt(30).length === 12 && placesAt(35).length === 12);
ok("그 밖 10분: 시연 상권 종로·을지로 1곳만", placesAt(10).length === 1 && placesAt(50).join() === PLACES["종로·을지로"].join());
let day = 0; for (let m = 0; m < 1440; m += 10) day += placesAt(m % 60).length;
ok("하루 672번(1,000번 아래)", day === 672, day);

// 4 받기(가짜 fetch)
ok("인증키 없으면 안 받음", (await collect({}, 0, () => { throw new Error("불리면 안 됨"); })).skip === "인증키 없음");
const seen = [];
const fakeFetch = async (u) => {
  seen.push(u);
  const place = decodeURIComponent(u.split("/").pop());
  if (place === "합정역") throw Object.assign(new Error("t"), { name: "TimeoutError" });
  if (place === "홍대입구역(2호선)") return { ok: false, status: 500 };
  return { ok: true, json: async () => like(place, "2026-12-18 22:10", 40000, 42000) };
};
const c = await collect({ SEOUL_API_KEY: "키 시험" }, 0, fakeFetch);
ok("정각: 12곳 물음 + 못 받은 2곳만 한 번 더, 시연 상권(종로·청계 관광특구) 먼저, 주소 모양", seen.length === 14 && seen.slice(12).map((u) => decodeURIComponent(u.split("/").pop())).sort().join() === "합정역,홍대입구역(2호선)" && seen[0] === "http://openapi.seoul.go.kr:8088/%ED%82%A4%20%EC%8B%9C%ED%97%98/json/citydata_ppltn/1/5/" + encodeURIComponent("종로·청계 관광특구"), seen[0]);
ok("받은 10곳, 못 받은 2곳(까닭)", c.rows.length === 10 && c.bad.join() === "홍대입구역(2호선) 응답 500,합정역 8초 넘음", c);
ok("돌려준 값에 인증키 없음", !JSON.stringify(c).includes("키 시험"));
{ // 처음엔 못 받고 다시 물으면 받는 곳: 받은 것으로 침, 다 받으면 더 묻지 않음
  const n = {};
  const flaky = async (u) => { const p = decodeURIComponent(u.split("/").pop()); n[p] = (n[p] || 0) + 1; if (p === "강남역" && n[p] === 1) return { ok: false, status: 503 }; return { ok: true, json: async () => like(p, "2026-12-18 22:10", 40000, 42000) }; };
  const c2 = await collect({ SEOUL_API_KEY: "k" }, 0, flaky);
  ok("한 번 더 물어 받으면 빠지지 않음", c2.rows.length === 12 && c2.bad.length === 0 && n["강남역"] === 2 && Object.values(n).reduce((a, b) => a + b, 0) === 13, n);
  const m = {}; await collect({ SEOUL_API_KEY: "k" }, 10, async (u) => { const p = decodeURIComponent(u.split("/").pop()); m[p] = (m[p] || 0) + 1; return { ok: true, json: async () => like(p, "2026-12-18 22:10", 40000, 42000) }; });
  ok("모두 받으면 한 번씩만", Object.values(m).every((v) => v === 1) && Object.keys(m).length === 1, m);
}
ok("연결 실패도 까닭만", (await fetchPlace("k", "강남역", async () => { throw new Error("x"); })).why === "연결 실패");

// 5 공용 저장소에 쌓기·보기
const db = new DatabaseSync(":memory:");
const sql = { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } };
let now = Date.parse("2026-12-18T13:20:00Z"); // 22:20 KST
const L = new LiveCore(sql, () => now);
let s = L.call("snapshot", "a", {});
ok("쌓인 것 없으면 빈 칸", s.live && s.live.areas.length === 0 && s.live.got === null, s.live);
const H3 = PLACES["홍대·합정"];
const row = (place, t, m) => parse(like(place, t, m - 1000, m + 1000), place);
// 지난 밤들 22시: 금·토(12/11·12/12)는 3곳 합 12만, 주중(12/14~17)은 9만
const past = { "2026-12-11": 40000, "2026-12-12": 40000, "2026-12-14": 30000, "2026-12-15": 30000, "2026-12-16": 30000, "2026-12-17": 30000 };
for (const [d, m] of Object.entries(past)) {
  ok("지난 밤 넣기 " + d, L.rtSave(H3.map((p) => row(p, d + " 22:00", m)).concat(H3.map((p) => row(p, d + " 22:10", m)))) === 6);
}
ok("같은 것 다시 넣으면 0", L.rtSave(H3.map((p) => row(p, "2026-12-17 22:00", 30000))) === 0);
ok("모르는 장소는 안 넣음", L.rtSave([row("광화문·덕수궁", "2026-12-18 22:10", 50000)]) === 0);
// 오늘(12/18 금) 22:10: 3곳 합 15.6만 → 금·토 평소 12만보다 +30%
L.rtSave(H3.map((p) => row(p, "2026-12-18 22:10", 52000)), ["합정역 8초 넘음"]);
s = L.call("snapshot", "a", {});
let a = s.live.areas.find((x) => x.area === "홍대·합정");
ok("홍대·합정 지금 15.6만, 평소 12만(금·토 2밤), +30%", a.now === 156000 && a.usual === 120000 && a.pct === 30 && a.days === 2 && a.same === true, a);
const SHAPE = JSON.parse(fs.readFileSync(path.join(dir, "../src/shape.json"), "utf8"));
ok("1시간 뒤 23:10 = 지금 × 금요일 22→23시 비율", a.ahead && a.ahead.t === "23:10" && a.ahead.v === Math.round(156000 * SHAPE.r["홍대·합정"][5]["22"]) && a.ahead.chg === Math.round((SHAPE.r["홍대·합정"][5]["22"] - 1) * 100), a.ahead);
ok("모양 표: 번화가 10곳 × 7요일 × 15시각", Object.keys(SHAPE.r).length === 10 && Object.values(SHAPE.r).every((d) => Object.keys(d).length === 7 && Object.values(d).every((x) => Object.keys(x).length === 15 && Object.values(x).every((v) => v > 0.3 && v < 3))));
ok("서울시 예측 다음 시각 같이", a.seoulNext && a.seoulNext.t === "17:00", a.seoulNext);
ok("장소별 값", a.places.length === 3 && a.places[0].now === 52000, a.places);
ok("다른 번화가는 아직 없음", s.live.areas.find((x) => x.area === "강남역").none === true);
ok("받은 시각·못 받은 곳", s.live.got === "22:20" && s.live.bad === "합정역 8초 넘음", s.live);
// 금·토가 1밤뿐이면 모든 밤 평균으로(같은 요일 묶음 아님 표시)
L.rtSave([row("강남역", "2026-12-11 23:00", 60000), row("강남역", "2026-12-18 23:00", 66000)]);
a = L.call("snapshot", "a", {}).live.areas.find((x) => x.area === "강남역");
ok("강남역: 지난 밤 1밤이면 그 밤과 비교, 같은 요일 묶음 아님", a.pct === 10 && a.days === 1 && a.same === false, a);
L.rtSave([row("사당역", "2026-12-19 03:10", 20000)]);
ok("새벽 3시 뒤는 1시간 뒤 없음", L.call("snapshot", "a", {}).live.areas.find((x) => x.area === "사당").ahead === null);
// 붐빔 예보 AI · 실시간 밤(src/lvai.js): 서울시 예측 인구로 2시간 뒤 단계를 다시 판단
const { lvAI, lvAt, LV_MODEL } = await import("../src/seoul.js");
const LVM = (await import("../src/lvmodel.js")).default;
let diff = 0;
for (const c of LVM.check) { const r = lvAI(c.row, c.f); if (!r || r.lvl !== c.lvl || Math.abs(r.hot - c.hot) > 0.2) diff++; }
ok(`단계 AI: 파이썬이 배울 때 낸 판단 ${LVM.check.length}건과 같음(확률 차이 0.2%p 안)`, LVM.check.length >= 20 && diff === 0, diff);
ok("단계 AI: 문턱·배운 밤", LV_MODEL.thr > 0 && LV_MODEL.thr < 1 && LV_MODEL.nights.length >= 3, LV_MODEL);
const JR = { place: "종로·청계 관광특구", t: "2026-12-18 22:00", mn: 30000, mx: 32000, lvl: "보통" };
const JF = [["2026-12-18 23:00", 31000, 33000, "보통"], ["2026-12-19 00:00", 26000, 28000, "약간 붐빔"], ["2026-12-19 01:00", 20000, 22000, "여유"], ["2026-12-19 02:00", 15000, 17000, "여유"]];
const j2 = lvAt(JR, JF, 2);
ok("단계 AI: 2시간 뒤 칸(00:00)을 골라 판단, 서울시 표시는 따로", j2 && j2.t === "2026-12-19 00:00" && ["여유", "보통", "약간 붐빔", "붐빔"].includes(j2.lvl) && j2.seoul === "약간 붐빔" && j2.v === 27000 && j2.hot >= 0 && j2.hot <= 100, j2);
ok("단계 AI: 모르는 장소·3시간 30분 넘게 앞·지난 칸·이상한 단계는 판단 안 함",
  lvAI({ ...JR, place: "광화문·덕수궁" }, JF[0]) === null && lvAI(JR, JF[3]) === null && lvAI(JR, ["2026-12-18 21:00", 1, 2, "보통"]) === null && lvAI(JR, ["2026-12-18 23:00", 1, 2, "많음"]) === null && lvAt(JR, [JF[3]]) === null && lvAt(JR, []) === null);
ok("단계 AI: 붐빔 확률이 높을수록 「약간 붐빔 이상」", (() => { const lo = lvAI(JR, ["2026-12-19 00:00", 3000, 4000, "여유"]), hi = lvAI({ ...JR, mn: 90000, mx: 95000, lvl: "붐빔" }, ["2026-12-19 00:00", 90000, 95000, "붐빔"]); return lo && hi && lo.hot < hi.hot && ["여유", "보통"].includes(lo.lvl) && ["약간 붐빔", "붐빔"].includes(hi.lvl); })());
L.rtSave([{ ...JR, fc: JF }]);
const jz = L.call("snapshot", "a", {}).live.areas.find((x) => x.area === "종로·을지로");
ok("번화가 보기: 2시간 뒤 단계 AI(aiLv) 함께", jz.aiLv && jz.aiLv.t === "00:00" && jz.aiLv.lvl === j2.lvl && jz.aiLv.seoul === "약간 붐빔" && jz.aiLv.hot === j2.hot, jz.aiLv);
ok("번화가 보기: 서울시 예측 없으면 단계 AI 없음", s.live.areas.find((x) => x.area === "홍대·합정").aiLv === null, s.live.areas.find((x) => x.area === "홍대·합정").aiLv);
// 처음으로 되돌려도 쌓인 것은 남음
L.call("reset", "a", {});
ok("처음으로 해도 실시간 인구는 남음", L.call("snapshot", "a", {}).live.areas.find((x) => x.area === "홍대·합정").pct === 30);
// 한 밤치 읽기(분석용, 12/14 ①): 그 밤 줄과 서울시 예측(fc)을 배열로, 모은 밤 목록
L.rtSave([{ place: "강남역", t: "2026-12-20 18:00", mn: 40000, mx: 42000, lvl: "보통", fc: [["2026-12-20 19:00", 43000, 45000, "약간 붐빔"]] }]);
const dump = L.rtDump({ night: "2026-12-20" }), d18 = dump.rows.find((r) => r.t === "2026-12-20 18:00");
ok("한 밤치 읽기: 그 밤 줄·서울시 예측 배열", dump.night === "2026-12-20" && d18 && d18.mn === 40000 && Array.isArray(d18.fc) && d18.fc[0][3] === "약간 붐빔" && dump.rows.every((r) => r.t >= "2026-12-20 12" && r.t < "2026-12-21 06") && dump.nights.some(([n]) => n === "2026-12-20"), d18);
ok("한 밤치 읽기: 없는 밤은 빈 줄", L.rtDump({ night: "1999-01-01" }).rows.length === 0);
// 60일 지난 것은 지움
now = Date.parse("2027-02-20T13:00:00Z");
L.rtSave([row("강남역", "2027-02-19 22:00", 50000)]);
ok("60일 지난 줄 지움", sql.exec("SELECT count(*) AS n FROM rt WHERE t < '2026-12-22'")[0].n === 0, sql.exec("SELECT count(*) AS n FROM rt")[0]);

// 7 시연 상권 자세히(실시간 도시데이터 전체 citydata, 인구 밖 칸, 12/14): 큰 목록 빼고 줄여 통째로 저장, 인구 쌓기와 따로
//   아래 응답은 서울시 실시간 도시데이터 안내서의 칸 이름으로 만든 가짜(실제 응답은 배포 뒤 /api/live/rt?x=1로 확인)
const FULL = { CITYDATA: { AREA_NM: FULL_PLACE, AREA_CD: "POI0", LIVE_PPLTN_STTS: [{ AREA_CONGEST_LVL: "보통", AREA_PPLTN_MIN: "40000", AREA_PPLTN_MAX: "42000", PPLTN_TIME: "2026-12-18 22:10", FCST_PPLTN: Array.from({ length: 12 }, (_, i) => ({ FCST_TIME: "x" + i })) }],
  LIVE_CMRCL_STTS: { AREA_CMRCL_LVL: "분주한", AREA_SH_PAYMENT_CNT: "1200", AREA_SH_PAYMENT_AMT_MIN: "30000000", CMRCL_RSB: Array.from({ length: 30 }, (_, i) => ({ RSB_LRG_CTGR: "음식", RSB_MID_CTGR: "업종" + i, RSB_SH_PAYMENT_CNT: String(i) })) },
  ROAD_TRAFFIC_STTS: { AVG_ROAD_DATA: { ROAD_TRAFFIC_IDX: "서행", ROAD_TRAFFIC_SPD: 17 }, ROAD_TRAFFIC_STTS: Array.from({ length: 200 }, (_, i) => ({ LINK_ID: "L" + i, ROAD_NM: "종로".repeat(30), SPD: i })) },
  PRK_STTS: Array.from({ length: 50 }, () => ({ PRK_NM: "주차장" })), SBIKE_STTS: [{ SBIKE_SPOT_NM: "따릉이" }], CHARGER_STTS: [],
  LIVE_SUB_PPLTN: [{ SUB_STN_NM: "종각", SUB_ACML_GTON_PPLTN_MIN: "9000", SUB_30WTHN_GTON_PPLTN_MAX: "800" }],
  WEATHER_STTS: [{ TEMP: "-2.1", PRECIPITATION: "-", PM10: "35", FCST24HOURS: Array.from({ length: 24 }, (_, i) => ({ FCST_DT: "2026121823" + i, TEMP: "-3", RAIN_CHANCE: "10" })) }],
  EVENT_STTS: [{ EVENT_NM: "연말 빛 축제", EVENT_PERIOD: "2026-12-12~2027-01-04", EVENT_PLACE: "청계천" }] }, RESULT: { "RESULT.CODE": "INFO-000" } };
const pf = parseFull(FULL, FULL_PLACE), pd = pf && JSON.parse(pf);
ok("자세히: 시연 상권 1곳(종로·청계 관광특구)", FULL_PLACE === "종로·청계 관광특구");
ok("자세히: 카드 결제·도로 평균·지하철·날씨 예보·행사 칸 남김", pd && pd.LIVE_CMRCL_STTS.AREA_CMRCL_LVL === "분주한" && pd.ROAD_TRAFFIC_STTS.AVG_ROAD_DATA.ROAD_TRAFFIC_SPD === 17 && pd.LIVE_SUB_PPLTN[0].SUB_ACML_GTON_PPLTN_MIN === "9000" && pd.WEATHER_STTS[0].FCST24HOURS.length >= 6 && pd.EVENT_STTS[0].EVENT_NM === "연말 빛 축제", pd && Object.keys(pd));
ok("자세히: 주차장·따릉이·충전소·인구 예측은 빼고 개수만", pd && !pd.PRK_STTS && pd.PRK_STTS_n === 50 && !pd.SBIKE_STTS && !pd.LIVE_PPLTN_STTS[0].FCST_PPLTN && pd.LIVE_PPLTN_STTS[0].FCST_PPLTN_n === 12, pd && pd.LIVE_PPLTN_STTS);
ok("자세히: 긴 목록은 줄이고 길이를 남김, 9,000자 안", pf.length <= 9000 && pd.ROAD_TRAFFIC_STTS.ROAD_TRAFFIC_STTS_n === 200 && pd.ROAD_TRAFFIC_STTS.ROAD_TRAFFIC_STTS.length < 200 && pd.LIVE_CMRCL_STTS.CMRCL_RSB_n === 30, pf.length);
ok("자세히: 아주 크면 칸 이름만", JSON.parse(slimFit({ A: "x".repeat(100), B: Array.from({ length: 5000 }, () => "y".repeat(100)) }, 150)).cut === true);
ok("자세히: 다른 장소·오류·빈 값은 null", parseFull(FULL, "강남역") === null && parseFull({ ...FULL, RESULT: { "RESULT.CODE": "ERROR-500" } }) === null && parseFull(null) === null && parseFull({ CITYDATA: [] }) === null);
const seenF = [];
const fx = await fetchFull("키 시험", undefined, async (u) => { seenF.push(u); return { ok: true, json: async () => FULL }; });
ok("자세히: 주소 모양(citydata), 돌려준 값에 인증키 없음", seenF[0] === "http://openapi.seoul.go.kr:8088/%ED%82%A4%20%EC%8B%9C%ED%97%98/json/citydata/1/5/" + encodeURIComponent(FULL_PLACE) && fx.js && !JSON.stringify(fx).includes("키 시험"), seenF[0]);
ok("자세히: 인증키 없으면 안 받음, 실패는 까닭만", (await collectFull({}, () => { throw new Error("불리면 안 됨"); })).skip === "인증키 없음" && (await fetchFull("k", undefined, async () => ({ ok: false, status: 500 }))).why === "응답 500" && (await fetchFull("k", undefined, async () => { throw new Error("x"); })).why === "연결 실패");
now = Date.parse("2026-12-18T13:20:00Z");
ok("자세히 넣기: 한 번 넣고 같은 때 다시 넣으면 0", L.rtxSave(fx, "2026-12-18 22:10") === 1 && L.rtxSave(fx, "2026-12-18 22:10") === 0);
ok("자세히 넣기: 모르는 장소·이상한 때는 안 넣음", L.rtxSave({ place: "광화문·덕수궁", js: "{}" }, "2026-12-18 22:20") === 0 && L.rtxSave(fx, "어제") === 0);
L.rtxSave({ place: FULL_PLACE, why: "9초 넘음" }, "2026-12-18 22:20");
const xd = L.rtDump({ night: "2026-12-18", x: true });
ok("자세히 읽기(x): 그 밤 줄·받은 때·실패 까닭", xd.xrows.length === 1 && xd.xrows[0].d.LIVE_CMRCL_STTS.AREA_SH_PAYMENT_CNT === "1200" && xd.xgot === "2026-12-18 22:10" && xd.xbad === "2026-12-18 22:20 9초 넘음" && xd.xnights.some(([n, c]) => n === "2026-12-18" && c === 1), { got: xd.xgot, bad: xd.xbad });
ok("자세히 읽기: x 없으면 안 줌(응답 작게)", !("xrows" in L.rtDump({ night: "2026-12-18" })));
ok("자세히 넣어도 화면 판 번호는 그대로", (() => { const v0 = L.v; L.rtxSave(fx, "2026-12-18 22:30"); return L.v === v0; })());

console.log(fail ? `실패 ${fail}개, 통과 ${pass}개` : `모두 통과(${pass}개, 실제 서울 API·배포한 곳 부름 0번)`);
process.exit(fail ? 1 : 0);
