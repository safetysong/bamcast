// 18시 사장님 준비(설계서 8-1·8-2·11장) 시험: 실제 Claude API를 부르지 않고 가짜 모델과 node:sqlite 저장소로 돌림(기획자 지시)
//   서버가 셈: 빈 시각(가게 평소 비는 시각 중 낮 12시 예보가 평소 이상, 이어진 첫 묶음), 1인 금액(1인 가격의 20%가 2,000원 이상이면 2,000원 아니면 1,000원), 10장, 결제의 20%까지
//   사장님: 올리기(고치기로 1인 1,000·2,000·3,000원, 결제의 10·20·30%) 또는 오늘은 안 함, 문구는 서버가 AI로 만든 초안만 옮김
//   AI(/api/offer): 손님 카드 할인 줄 아래 한 줄 + 영·태·일·중, 언어마다 숫자 지킴이·길이, 꺼짐·오류면 문구 없음(앞 초안을 지우지 않음)
// 실행: node test/사장님준비_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const J = (p) => `import ${p[0]} from "${p[1]}" with { type: "json" };`;
const liveSrc = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', J(["SHAPE", "../src/shape.json"]))
  .replace('import AHEAD from "./ahead.json";', J(["AHEAD", "../src/ahead.json"]));
const idxSrc = fs.readFileSync(path.join(dir, "../src/index.js"), "utf8")
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = globalThis.__FakeAnthropic;")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('from "./spop.js";', 'from "../src/spop.js";').replace('from "./scan.js";', 'from "../src/scan.js";');
const tl = path.join(dir, ".준비_live.mjs"), ti = path.join(dir, ".준비_index.mjs");
fs.writeFileSync(tl, liveSrc); fs.writeFileSync(ti, idxSrc);

const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
const log = []; let mode = "ok", fakeOut = null;
globalThis.__FakeAnthropic = class { constructor(o) { this.key = o.apiKey; this.beta = { messages: { create: async (req) => {
  log.push(JSON.parse(JSON.stringify(req)));
  if (mode === "error") throw new Error("가짜 오류");
  if (mode === "refusal") return { stop_reason: "refusal", content: [] };
  if (mode === "badjson") return { stop_reason: "end_turn", content: [{ type: "text", text: "문구: 골목 고기" }] };
  const facts = JSON.parse(req.messages[0].content);
  return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(fakeOut(facts)) }] };
} } }; } };

const L = await import(tl);
const { LiveCore, PREP_H, PLAN_PER, PLAN_RATE, RATE, QUOTA } = L;
const M = await import(ti), W = M.default;
fs.unlinkSync(tl); fs.unlinkSync(ti);
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T09:00:10Z"); // 18:00:10 KST
const cores = {};
const core = (n) => (cores[n] ||= new LiveCore(mk(), () => t));
const LIVE = { getByName: (n) => { const c = core(n); return { call: async (name, ip, b) => c.call(name, ip, b), gate: async () => true, aiTake: async (...a) => c.aiTake(...a) }; } };
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", LIVE, ASSETS: { fetch: () => new Response("x") } };
const off = { ...env, AI_OFF: "1" };
let ipN = 0;
const post = (p, room, b, e = env) => W.fetch(new Request(`https://x${p}${room ? "?r=" + room : ""}`, { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b), headers: { "cf-connecting-ip": "9.9.9." + (ipN++ % 200) } }), e)
  .then(async (r) => ({ status: r.status, ...(await r.json()) }));
const offer = (room, b, e = env) => post("/api/offer", room, b, e);
let fail = 0, pass = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log("실패 " + n + " → " + JSON.stringify(d).slice(0, 400)); } };

ok("값: 18시·1인 1,000·2,000·3,000·결제 10·20·30%·기본 20%·10장", PREP_H === 18 && PLAN_PER.join() === "1000,2000,3000" && PLAN_RATE.join() === "10,20,30" && RATE === 20 && QUOTA === 10);

// 0) 방 열기, 준비 전에는 준비 칸 없음
const R = core("r1234");
const C = R.call("claim", "a", { rm: true }), K = C.keys, A = C.admin;
ok("준비 전: 사장님 화면 prep 없음", R.ownerView("na", K.na).prep === null);
ok("준비 전: 가게 줄에 plan 칸 없음", !("plan" in R.shopRow("na")));
ok("준비 전: plan → 409", R.call("plan", "o", { rm: true, shop: "na", key: K.na, yes: true, per: 2000, rate: 20 }).status === 409);
ok("준비 전: offerFacts → 409", R.call("offerFacts", "o", { rm: true, shop: "na", key: K.na }).status === 409);

// 1) 18시: 진행판만, 시계는 19시, 가게 줄은 아직 안 고름이라 할인 없음
ok("18시: 손님 폰(진행판 열쇠 없음) → 403", R.call("clock", "v", { rm: true, h: 18 }).status === 403);
let r = R.call("clock", "p", { rm: true, h: 18, admin: A });
ok("18시: 진행판 → clock 18", r.clock === 18 && !r.error, r);
let snap = R.call("snapshot", "v", { rm: true });
ok("18시: 판 prep 켜짐·시계 19시", snap.prep && snap.clock === 19, { prep: snap.prep, clock: snap.clock });
const na0 = snap.shops.find((s) => s.id === "na");
ok("18시: 안 고른 가게는 할인 0·시각 없음·plan null", na0.offer === 0 && na0.hours.length === 0 && na0.plan === null, na0);
ok("18시: 저장된 값은 기본값 그대로(가리기만)", R.rawShop("na").offer === 2000 && R.rawShop("na").hours.join() === "21,22", R.rawShop("na"));

// 2) 서버가 셈한 18시 제안
const pv = R.ownerView("na", K.na).prep;
ok("예보 줄: 9/11 금요일 종로·을지로 낮 12시 예보 9칸(12/15 새 방법)", pv.night === "2026-09-11" && pv.w === "금" && pv.area === "종로·을지로" && pv.h.length === 9 && pv.n.join() === "7,8,8,7,8,7,7,6,7", pv);
ok("예보 줄: 가장 많은 시각 20시 +8%(같은 값이면 이른 시각, 12/15 낮 12시 110달+행사 판 예보)", pv.max.h === 20 && pv.max.p === 8, pv.max);
ok("을지정육(1인 18,000원): 21·22시·1인 2,000원·20%·10장", JSON.stringify(R.offerFor("na")) === JSON.stringify({ hours: [21, 22], per: 2000, rate: 20, n: 10, fc: [8, 7] }), R.offerFor("na"));
ok("우기식당: 21·22시(이어진 첫 묶음, 23시는 구청 제안을 받아야 열림 #118)", R.offerFor("ba").hours.join() === "21,22", R.offerFor("ba"));
ok("명품 을지순대국: 21시 한 칸", R.offerFor("da").hours.join() === "21", R.offerFor("da"));
ok("만선호프(9,500원): 1인 1,000원", R.offerFor("cha").per === 1000, R.offerFor("cha"));
ok("섹터커피(6,000원): 1인 1,000원", R.offerFor("ta").per === 1000, R.offerFor("ta"));
ok("칼국수(평소 할인 없음·만석): 제안 없음", R.offerFor("ka") === null);
// 빈 시각 규칙: 예보가 평소 아래(-)인 시각은 빼고 이어진 첫 묶음만
{
  const AI = JSON.parse(fs.readFileSync(path.join(dir, "../src/ai.json"), "utf8"));
  const nights = Object.keys(AI.night.nights), HH = AI.night.h;
  const NA_H = JSON.parse(fs.readFileSync(path.join(dir, "../public/shops.json"), "utf8")).shops.find((s) => s.id === "na").hours; // 을지정육 평소 할인 시각(가게 기본값)
  let seen = false;
  for (const nt of nights) {
    R.set("night", nt);
    const fc = R.prepView("na").n, o = R.offerFor("na");
    const want = []; for (const h of NA_H) { const p = fc[HH.indexOf(h)]; if (p >= 0 && (!want.length || HH.indexOf(h) === HH.indexOf(want.at(-1)) + 1)) want.push(h); else if (want.length) break; }
    if (want.length < NA_H.length) seen = true;
    if (!(want.length ? o && o.hours.join() === want.join() : o === null)) { ok(`밤 ${nt}: 빈 시각 규칙`, false, { fc, o, want }); break; }
  }
  R.sql.exec("DELETE FROM meta WHERE k='night'");
  ok(`빈 시각 규칙: 밤 ${nights.length}개 모두 맞음${seen ? "(평소 아래 시각이 빠지는 밤 있음)" : ""}`, true);
}

// 3) offerFacts·planDraft는 손님 폰이 못 부름(입구 /api/live 목록에 없음)
r = await post("/api/live/offerFacts", "1234", { shop: "na", key: K.na });
ok("손님 폰 /api/live/offerFacts → 404", r.status === 404, r);
r = await post("/api/live/planDraft", "1234", { shop: "na", key: K.na, pitch: { ko: "가짜 문구" } });
ok("손님 폰 /api/live/planDraft → 404", r.status === 404, r);
ok("planDraft 안 들어감", R.get("pd:na") === null);

// 4) 사실 칸(할인 숫자 없음)
const F = R.call("offerFacts", "o", { rm: true, shop: "na", key: K.na });
ok("사실 칸: 가게·메뉴·1인 가격·걸어서·빈 시각·예보", F.facts && F.facts.가게 === "을지정육" && F.facts.일인_가격 === "1인 18,000원" && F.facts.빈_시각 === "21시~23시" && F.facts.그_시각_이_동네_낮12시_예보.length === 2, F);
ok("사실 칸: 할인 금액·%·장수 없음", !/2,000|2000|20%|10장/.test(JSON.stringify(F.facts)), F.facts);
ok("사실 칸: 열쇠 틀리면 403", R.call("offerFacts", "o", { rm: true, shop: "na", key: "xxxxxxxxxx" }).status === 403);
ok("사실 칸: 칼국수(제안 없음) 409", R.call("offerFacts", "o", { rm: true, shop: "ka", key: K.ka }).status === 409);

// 5) /api/offer: AI 꺼짐 → 문구 없음·모델 안 부름·캐시 안 함
r = await offer("1234", { shop: "na", key: K.na }, off);
ok("꺼짐: 200·pitch null·정해진 답", r.status === 200 && r.pitch === null && r.fallback === true && r.reason === "AI 연결 전" && r.ai.length === 0, r);
ok("꺼짐: 모델 0번·캐시 0", log.length === 0 && store.size === 0, { log: log.length, store: store.size });
ok("꺼짐: 초안 없음", R.get("pd:na") === null);
r = await offer("1234", { shop: "na", key: "xxxxxxxxxx" });
ok("열쇠 틀림 → 403", r.status === 403, r);
r = await offer("9999", { shop: "na", key: K.na });
ok("안 연 방 → 404", r.status === 404, r);
r = await offer("1234", "[1]");
ok("글 아닌 몸통 → 400", r.status === 400, r);
ok("저장소 없음 → 503", (await offer("1234", { shop: "na", key: K.na }, { ...env, LIVE: undefined })).status === 503);

// 6) AI 켬: 숫자는 사실 칸 것만, 태국어 줄에 지어낸 숫자 → 그 줄만 버림
fakeOut = (f) => ({
  ko: `역에서 걸어서 ${f.역에서_걸어서}, 골목 안쪽에서 굽는 깍둑삼겹`,
  en: `Grilled pork belly in a quiet alley, ${f.역에서_걸어서.replace("분", "")} min walk from the station`,
  th: "หมูย่าง 99 บาท",
  ja: "駅から近い路地の焼肉",
  zh: "离车站很近的小巷烤肉",
});
r = await offer("1234", { shop: "na", key: K.na });
ok("켬: pitch ko·en·ja·zh, 태국어는 숫자 지킴이로 빠짐", r.status === 200 && r.pitch && r.pitch.ko && r.pitch.en && !r.pitch.th && r.ai.join() === "ko,en,ja,zh", r);
ok("켬: 모델 1번·json_schema 형식·사실 칸만 보냄", log.length === 1 && log[0].output_config?.format?.type === "json_schema" && JSON.parse(log[0].messages[0].content).가게 === "을지정육" && !log[0].tool_choice, log[0] && { oc: log[0].output_config, tc: log[0].tool_choice });
ok("켬: 초안(pd)에 저장, 아직 손님 화면엔 없음", JSON.parse(R.get("pd:na")).ko === r.pitch.ko && R.shopRow("na").pitch === null, R.get("pd:na"));
ok("켬: 사장님 미리 보기 = 초안", R.ownerView("na", K.na).prep.pitch?.ko === r.pitch.ko);
r = await offer("1234", { shop: "na", key: K.na });
ok("같은 사실 → 캐시(모델 그대로 1번)", r.cached === true && log.length === 1, { cached: r.cached, n: log.length });

// 7) 꺼진 뒤·오류여도 앞서 만든 초안은 지우지 않음
store.clear();
r = await offer("1234", { shop: "na", key: K.na }, off);
ok("꺼짐 다시: pitch null인데 초안 그대로", r.pitch === null && JSON.parse(R.get("pd:na") || "{}").ko, R.get("pd:na"));
for (const m of ["error", "refusal", "badjson"]) {
  mode = m; const n0 = log.length;
  r = await offer("1234", { shop: "na", key: K.na });
  ok(`${m}: 문구 없음·초안 그대로·캐시 안 함`, r.pitch === null && r.fallback && log.length === n0 + 1 && JSON.parse(R.get("pd:na") || "{}").ko && store.size === 0, { r, store: store.size });
}
mode = "ok";
// 한국어 줄이 숫자 지킴이에 걸리면 문구 전체 없음(사장님은 한국어를 보고 올림)
fakeOut = () => ({ ko: "오늘만 50% 할인", en: "Fried chicken", th: "ไก่ทอด", ja: "フライドチキン", zh: "炸鸡" });
r = await offer("1234", { shop: "cha", key: K.cha });
ok("한국어 줄 숫자 지어냄 → 문구 없음", r.pitch === null && r.reason === "숫자 지킴이" && R.get("pd:cha") === null, r);
// 길이: 한국어 40자 넘으면 버림
fakeOut = () => ({ ko: "가".repeat(41), en: "Short", th: "สั้น", ja: "短い", zh: "短" });
r = await offer("1234", { shop: "ta", key: K.ta });
ok("한국어 41자 → 문구 없음", r.pitch === null, r);
ok("길이 상한: ko 40·en 90·th 90·ja 40·zh 40", JSON.stringify(M.OFFER_MAX) === JSON.stringify({ ko: 40, en: 90, th: 90, ja: 40, zh: 40 }));

// 8) 올리기·오늘은 안 함 확인
const plan = (shop, b, key = K[shop]) => R.call("plan", "o", { rm: true, shop, key, ...b });
ok("plan 열쇠 틀림 → 403", plan("na", { yes: true, per: 2000, rate: 20 }, "xxxxxxxxxx").status === 403);
ok("plan yes 빠짐 → 400", plan("na", { per: 2000, rate: 20 }).status === 400);
ok("plan 1인 2,500원 → 400", plan("na", { yes: true, per: 2500, rate: 20 }).status === 400);
ok("plan 결제 25% → 400", plan("na", { yes: true, per: 2000, rate: 25 }).status === 400);
ok("plan 칼국수(제안 없음) 올리기 → 409", plan("ka", { yes: true, per: 2000, rate: 20 }).status === 409);
// 몸통에 문구를 넣어도 무시(서버가 만든 초안만)
r = plan("na", { yes: true, per: 3000, rate: 30, pitch: { ko: "손님 폰이 보낸 가짜 문구" } });
ok("올리기: 1인 3,000원·결제 30%·21·22시", r.myShop && r.myShop.prep.plan === "y" && r.myShop.prep.now.per === 3000 && r.myShop.prep.now.rate === 30 && r.myShop.prep.now.hours.join() === "21,22", r.myShop?.prep);
let na = R.shopRow("na");
ok("올리기: 손님 가게 줄 할인 3,000원·30%·plan y", na.offer === 3000 && na.rate === 30 && na.plan === "y" && na.hours.join() === "21,22", na);
ok("올리기: 문구 = 서버 초안(보낸 글 무시)", na.pitch?.ko && na.pitch.ko === JSON.parse(R.get("pd:na")).ko && !/가짜/.test(JSON.stringify(na.pitch)), na.pitch);
ok("올리기: 기록 한 줄", R.call("snapshot", "v", { rm: true }).events.some((e) => e.k === "plan" && /을지정육 오늘 할인 등록: 결제 금액의 30%\(1인 최대 3,000원\), 21:00부터 2시간, 10장/.test(e.text)), R.call("snapshot", "v", { rm: true }).events.slice(0, 3));
// 준비 때 자리 상태를 바꿔도 할인이 덮이지 않음(바꾼 칸만 씀)
r = R.call("status", "o", { rm: true, shop: "na", key: K.na, status: "보통" });
na = R.shopRow("na");
ok("준비 중 상태 바꿈: 할인·시각 그대로", !r.error && na.status === "보통" && na.offer === 3000 && na.hours.join() === "21,22", { r: r.error, na });
// 안 고른 가게의 상태를 바꿔도 가린 값(0)이 저장되지 않음
R.call("status", "o", { rm: true, shop: "da", key: K.da, status: "보통" });
ok("안 고른 가게 상태 바꿈: 저장값 기본 할인 그대로", R.rawShop("da").offer === 2000 && R.rawShop("da").hours.join() === "21", R.rawShop("da"));
// 오늘은 안 함
await offer("1234", { shop: "ba", key: K.ba }); // 우기식당 초안
fakeOut = (f) => ({ ko: `${f.메뉴} 골목 안쪽 자리`, en: "Korean dining in the alley", th: "อาหารเกาหลีในซอย", ja: "路地の韓国料理", zh: "小巷韩餐" });
store.clear(); await offer("1234", { shop: "ba", key: K.ba });
ok("우기식당 초안 생김", JSON.parse(R.get("pd:ba") || "{}").ko === "한식 골목 안쪽 자리", R.get("pd:ba"));
plan("ba", { yes: true, per: 2000, rate: 20 });
r = plan("ba", { yes: false });
const ba = R.shopRow("ba");
ok("오늘은 안 함: 할인 0·시각 없음·plan n·문구 지움", ba.offer === 0 && ba.hours.length === 0 && ba.plan === "n" && ba.pitch === null && ba.rate === RATE, ba);
ok("오늘은 안 함: 미리 보기에는 초안(다시 고를 때 보임)", r.myShop.prep.plan === "n" && r.myShop.prep.pitch?.ko === "한식 골목 안쪽 자리" && r.myShop.prep.now === null, r.myShop.prep);
// 다시 올리기(준비 때는 몇 번이든)
r = plan("ba", { yes: true, per: 1000, rate: 10 });
ok("다시 올리기: 1인 1,000원·10%·문구 다시 옮김", r.myShop.prep.plan === "y" && R.shopRow("ba").offer === 1000 && R.shopRow("ba").rate === 10 && R.shopRow("ba").pitch?.ko === "한식 골목 안쪽 자리", R.shopRow("ba"));
// 초안 없이 올리면 문구 없음
r = plan("ra", { yes: true, per: 2000, rate: 20 });
ok("초안 없이 올리기: 할인은 열리고 문구 없음", R.shopRow("ra").offer === 2000 && R.shopRow("ra").pitch === null, R.shopRow("ra"));
// 준비 판 가게 줄 plan 칸
snap = R.call("snapshot", "v", { rm: true });
const pl = Object.fromEntries(snap.shops.map((s) => [s.id, s.plan]));
ok("준비 판: plan 칸(올림 y·안 함 n·안 고름 null)", pl.na === "y" && pl.ba === "y" && pl.ra === "y" && pl.da === null && pl.cha === null, pl);

// 9) 22시로: 준비 끝, 안 고른 가게는 기본값, 고른 가게는 고른 값, 쿠폰 할인 = 고른 %
r = R.call("clock", "p", { rm: true, h: 22, admin: A });
snap = R.call("snapshot", "v", { rm: true });
const S = Object.fromEntries(snap.shops.map((s) => [s.id, s]));
ok("22시: prep 꺼짐·시계 22시", !snap.prep && snap.clock === 22, { prep: snap.prep, clock: snap.clock });
ok("22시: 가게 줄에 plan 칸 없음", !("plan" in S.na));
ok("22시: 안 고른 순대국집은 기본값(2,000원·21시)", S.da.offer === 2000 && S.da.hours.join() === "21" && S.da.rate === 20, S.da);
ok("22시: 을지정육은 고른 값(3,000원·30%·문구)", S.na.offer === 3000 && S.na.rate === 30 && S.na.pitch?.ko, S.na);
ok("22시: 사장님 화면 prep 없음", R.ownerView("na", K.na).prep === null);
ok("22시: plan → 409", plan("na", { yes: false }).status === 409);
// 4명 2만 원: 1인 3,000원 × 4 = 12,000원, 결제의 30% = 6,000원 → 6,000원
const T = R.call("ticket", "v", { rm: true, people: 4, stops: ["na"] }).ticket;
const code = R.ownerView("na", K.na).code;
const hold = R.call("check", "v", { rm: true, ticket: T.id, code: "na." + code }).hold;
const paid = R.call("pay", "v", { rm: true, ticket: T.id, hold, amount: 20000 });
ok("쿠폰: 4명 2만 원 → 6,000원(가게가 고른 30%)", paid.ok && paid.off === 6000 && paid.rate === 30 && paid.per === 3000, paid);
// 우기식당 1인 1,000원·10%: 2명 5만 원 → min(2,000, 5,000) = 2,000원
const T2 = R.call("ticket", "v", { rm: true, people: 2, stops: ["ba"] }).ticket;
const hold2 = R.call("check", "v", { rm: true, ticket: T2.id, code: "ba." + R.ownerView("ba", K.ba).code }).hold;
const paid2 = R.call("pay", "v", { rm: true, ticket: T2.id, hold: hold2, amount: 50000 });
ok("쿠폰: 우기식당 2명 5만 원 → 2,000원(1인 1,000원)", paid2.ok && paid2.off === 2000 && paid2.rate === 10, paid2);
// 토리카미(안 고름, 기본 할인 22·23시) 기본 20%: 3명 9만 원 → min(6,000, 18,000) = 6,000원
const T3 = R.call("ticket", "v", { rm: true, people: 3, stops: ["aa"] }).ticket;
const hold3 = R.call("check", "v", { rm: true, ticket: T3.id, code: "aa." + R.ownerView("aa", K.aa).code }).hold;
const paid3 = R.call("pay", "v", { rm: true, ticket: T3.id, hold: hold3, amount: 90000 });
ok("쿠폰: 안 고른 토리카미 3명 9만 원 → 6,000원(기본 20%)", paid3.ok && paid3.off === 6000 && paid3.rate === 20, paid3);

// 10) 다시 18시: 고른 것·문구·초안 모두 지우고 기본값에서 새로, 준비 시작 때(at)가 바뀌어 사장님 폰이 새 준비로 알아봄
const at0 = pv.at; t += 60e3;
R.call("clock", "p", { rm: true, h: 18, admin: A });
ok("다시 18시: 준비 시작 때 바뀜", typeof at0 === "number" && at0 > 0 && R.prepView("na").at === at0 + 60e3, { at0, at: R.prepView("na").at });
ok("다시 18시: plan·rate·pitch·pd 지움", ["na", "ba", "ra"].every((id) => R.get("plan:" + id) === null && R.get("rate:" + id) === null && R.get("pitch:" + id) === null && R.get("pd:" + id) === null));
ok("다시 18시: 저장값 기본으로(을지정육 2,000원·21·22시·자리 상태는 그대로)", R.rawShop("na").offer === 2000 && R.rawShop("na").hours.join() === "21,22" && R.rawShop("na").status === R.shopRow("na").status, R.rawShop("na"));
// 앞으로 사흘 AI 예보(12/15): 저장된 예보가 있는 시연 밤만, 1·2·3일 뒤 차례, 시각 9칸, 그 밤 뒤 실제(a)는 보내지 않음, 자료가 없으면 null
{
  const AH = JSON.parse(fs.readFileSync(path.join(dir, "../src/ahead.json"), "utf8")), pv = R.prepView("na"), have = (AH.by[pv.night] || []).length > 0;
  ok("앞으로 사흘: 자료 있으면 붙고 없으면 null", have ? !!pv.ahead : pv.ahead === null, { have, ahead: pv.ahead && pv.ahead.d.length });
  if (pv.ahead) {
    ok("앞으로 사흘: k 1·2·3 차례, 9칸, 실제 값 안 보냄", pv.ahead.d.map((x) => x.k).join() === "1,2,3" && pv.ahead.d.every((x) => x.n.length === 9 && !("a" in x)) && pv.ahead.from === pv.night, pv.ahead.d.map((x) => [x.k, x.night]));
    ok("앞으로 사흘: 목표 밤 = 시연 밤 + k일", pv.ahead.d.every((x) => Date.parse(x.night) - Date.parse(pv.night) === x.k * 864e5));
  }
}
// 처음 상태로: 준비 끝
R.call("reset", "p", { rm: true, admin: A });
ok("처음 상태로: prep 지움·22시", !R.get("prep") && R.clock === 22);

// 11) 방 둘은 따로
const R2 = core("r5678"), C2 = R2.call("claim", "a", { rm: true });
R2.call("clock", "p", { rm: true, h: 18, admin: C2.admin });
ok("다른 방 준비는 이 방에 안 번짐", !R.get("prep") && R2.get("prep"));
ok("다른 방 열쇠로 이 방 plan → 403", R.call("plan", "o", { rm: true, shop: "na", key: C2.keys.na, yes: false }).status === 403);

console.log(`사장님 준비 시험: ${pass}건 통과, ${fail}건 실패`);
process.exit(fail ? 1 : 0);
