// 서울시 아침 보고서 판단 세 문장(/api/brief) 시험: 실제 Claude API를 부르지 않고 가짜 모델과 node:sqlite 저장소로 돌림(기획자 지시)
//   사실 칸 = 같은 밤 예보·실제(fc)와 이 방 기록(public/app/brief.js briefFacts), AI는 첫 줄 판단·잘된 곳·걱정되는 곳 세 문장
//   문장 속 숫자가 사실 칸에 없으면 그 문장만 버리고 정해진 문장(briefTpl), AI 꺼짐·거절·오류·끊김·글 깨짐이면 셋 다 정해진 문장
// 실행: node test/보고서문장_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const J = (p) => `import ${p[0]} from "${p[1]}" with { type: "json" };`;
const liveSrc = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', J(["SHAPE", "../src/shape.json"]));
const idxSrc = fs.readFileSync(path.join(dir, "../src/index.js"), "utf8")
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = globalThis.__FakeAnthropic;")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";');
const tl = path.join(dir, ".보고서_live.mjs"), ti = path.join(dir, ".보고서_index.mjs");
fs.writeFileSync(tl, liveSrc); fs.writeFileSync(ti, idxSrc);

const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
const log = []; let mode = "ok", fakeOut = null;
globalThis.__FakeAnthropic = class { constructor(o) { this.key = o.apiKey; this.beta = { messages: { create: async (req) => {
  log.push(JSON.parse(JSON.stringify(req)));
  if (mode === "error") throw new Error("가짜 오류");
  if (mode === "refusal") return { stop_reason: "refusal", content: [] };
  if (mode === "cut") return { stop_reason: "max_tokens", content: [{ type: "text", text: '{"lead":"종로' }] };
  if (mode === "badjson") return { stop_reason: "end_turn", content: [{ type: "text", text: "판단: 붐빔" }] };
  const facts = JSON.parse(req.messages[0].content);
  return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(fakeOut(facts)) }] };
} } }; } };

const { LiveCore } = await import(tl);
const M = await import(ti), W = M.default;
fs.unlinkSync(tl); fs.unlinkSync(ti);
const { briefFacts, briefTpl, briefKey } = await import("../public/app/brief.js");
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST
const cores = {};
const core = (n) => (cores[n] ||= new LiveCore(mk(), () => t));
const LIVE = { getByName: (n) => { const c = core(n); return { call: async (name, ip, b) => c.call(name, ip, b), gate: async () => true, aiTake: async (...a) => c.aiTake(...a) }; } };
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", LIVE, ASSETS: { fetch: () => new Response("x") } };
const off = { ...env, AI_OFF: "1" };
let ipN = 0;
const brief = (room, e = env) => W.fetch(new Request("https://x/api/brief" + (room ? "?r=" + room : ""), { method: "POST", body: "{}", headers: { "cf-connecting-ip": "8.8.8." + (ipN++ % 200) } }), e)
  .then(async (r) => ({ status: r.status, ...(await r.json()) }));
let fail = 0, pass = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log("실패 " + n + " → " + JSON.stringify(d).slice(0, 400)); } };

// 0) 저장소 없음·안 연 방
ok("저장소 없음 → 503", (await brief("1234", { ...env, LIVE: undefined })).status === 503);
ok("안 연 방 → 404", (await brief("5555")).status === 404);

// 1) 방 열고 아무 기록 없음, AI 꺼짐 → 정해진 문장 셋, 모델 안 부름
const R = core("r1234"); const K = R.call("claim", "a", { rm: true }).keys;
let r = await brief("1234", off);
ok("꺼짐: 200·정해진 문장·AI 표시 없음", r.status === 200 && r.fallback === true && r.reason === "AI 연결 전" && Array.isArray(r.ai) && r.ai.length === 0, r);
ok("꺼짐: 첫 줄 「종로·을지로는 실제 인구가 평소 금요일보다 최대」(예보 +19%와 헷갈리지 않게 실제라고 밝힘)", /^종로·을지로는 실제 인구가 평소 금요일보다 최대 \+\d+%\(\d+시\)로 (매우 붐빔|붐빔|평소 수준|한산), 예보가 빗나간 폭은 낮 12시 예보 평균 [\d.]+% · 1시간 앞 예보 [\d.]+%$/.test(r.lead), r.lead);
ok("꺼짐: 잘된 곳 「아직 이 방 기록 없음」", r.good === "아직 이 방 기록 없음", r.good);
ok("꺼짐: 걱정되는 곳은 규칙 문장", r.worry === "걱정할 것 없음" || /매우 붐빔, 손님을 더 보내지 않고 안전 관리$/.test(r.worry) || /붐빔, 골목 가게로 나눠 보낼 시각\(\+30% 넘으면 안전 관리\)$/.test(r.worry), r.worry);
ok("꺼짐: 모델 0번", log.length === 0, log.length);

// 2) 티켓 4명(솥밥·이자카야) → 솥밥 계산 78,000원 → 정해진 문장이 기록을 따라감
const T = R.call("ticket", "v", { rm: true, people: 4, stops: ["na", "aa"] }).ticket;
const o = R.ownerView("na", K.na);
const hold = R.call("check", "v", { rm: true, ticket: T.id, code: "na." + o.code }).hold;
const paid = R.call("pay", "v", { rm: true, ticket: T.id, hold, amount: 78000 });
ok("준비: 4명 78,000원 → 8,000원 할인", paid.ok && paid.off === 8000, paid);
r = await brief("1234", off);
ok("기록 뒤: 잘된 곳 = 솥밥 계산 1건·결제 78,000원", r.good === "솥밥 골목집: 쿠폰 계산 1건, 결제 78,000원", r.good);
// 이자카야 쿠폰은 지금 오는 중(막 받음)이라 걱정이 아님(5회차 대역 20), 2시간 넘게 안 쓰면 걱정
ok("기록 뒤: 오는 중인 이자카야는 걱정되는 곳이 아님", !/이자카야/.test(r.worry) && (r.worry === "걱정할 것 없음" || /안전 관리\)?$/.test(r.worry)), r.worry);
ok("기록 뒤: 사실 칸에 오는 중 1팀·2시간 넘게 안 씀 0팀", briefFacts(R.call("snapshot", "v", { rm: true })).가게마다.find((x) => x.가게 === "골목 이자카야")?.안_쓴_쿠폰 === "지금 오는 중 1팀, 받고 2시간 넘게 안 씀 0팀");
{ const t0 = t; t += 2 * 3600e3 + 60e3;
  const r2 = await brief("1234", off);
  ok("2시간 1분 뒤: 걱정되는 곳 = 이자카야 2시간 넘게 안 쓴 팀 1팀", r2.worry === "골목 이자카야: 쿠폰 받고 2시간 넘게 안 쓴 팀 1팀", r2.worry);
  t = t0; }

// 3) AI 켬: 사실 칸 숫자만 쓴 세 문장 → 셋 다 AI 표시
const snap = R.call("snapshot", "v", { rm: true }), F = briefFacts(snap);
fakeOut = (f) => ({
  lead: `${f.동네}는 ${f.가장_많았던_시각.시각}에 평소보다 ${f.가장_많았던_시각.실제}로 가장 많았고, 1시간 앞 예보는 평균 ${f.예보가_빗나간_평균_폭_평소대비_퍼센트차이.한시간앞_예보}만 빗나감`,
  good: `${f.가게마다[0].가게}: 쿠폰 계산 ${f.이_방_기록.골목_가게_쿠폰_계산}, 결제 ${f.이_방_기록.결제}`,
  worry: "골목 이자카야: 쿠폰을 받은 1팀이 아직 오지 않음",
});
r = await brief("1234");
ok("켬: 세 문장 모두 AI", r.status === 200 && !r.fallback && r.ai.join() === "lead,good,worry", r);
ok("켬: 첫 줄은 AI 글 그대로", r.lead.startsWith("종로·을지로는 ") && r.lead.includes(F.가장_많았던_시각.실제) && r.lead !== briefTpl(snap).lead, r.lead);
ok("켬: 잘된 곳 숫자 1건·78,000원 그대로", r.good === `${F.가게마다[0].가게}: 쿠폰 계산 1건, 결제 78,000원`, r.good);
const q = log[log.length - 1];
ok("부름: json_schema 형식·세 칸 필수·추가 칸 없음", q.output_config.format.type === "json_schema" && q.output_config.format.schema.required.join() === "lead,good,worry" && q.output_config.format.schema.additionalProperties === false, q.output_config);
ok("부름: 도구·강제 도구 고르기 없음(Opus 5.5는 강제 도구 400)", !q.tools && !q.tool_choice, Object.keys(q));
ok("부름: 모델·노력 그대로·시스템 글에 안전 관리 규칙", q.model === "claude-opus-5-5" && q.output_config.effort === "low" && /30% 넘게 붐빈 시각/.test(q.system), q.system.slice(0, 80));
ok("부름: 보낸 사실 칸 = 화면이 쓰는 사실 칸", JSON.stringify(JSON.parse(q.messages[0].content)) === JSON.stringify(F), q.messages[0].content.slice(0, 200));
ok("사실 칸: 가게 8곳·지어낸 비교 없음", F.가게마다.length === 8 && !/지난주|지난달|지난 금요일/.test(JSON.stringify(F)), F.가게마다.length);

// 4) 같은 사실 → 캐시, 모델 다시 안 부름
let n0 = log.length;
r = await brief("1234");
ok("같은 사실: 캐시에서 옴", r.cached === true && log.length === n0 && r.ai.length === 3, { cached: r.cached, n: log.length - n0 });

// 5) 지어낸 숫자 → 그 문장만 정해진 문장, AI 표시 빠짐
R.call("ticket", "v", { rm: true, people: 2, stops: ["da"] }); // 사실이 바뀌어 캐시를 지나감
fakeOut = (f) => ({ lead: `${f.동네}는 지난밤 평소 수준`, good: "솥밥 골목집: 결제 99,000원으로 가장 많음", worry: "걱정할 것 없음" });
r = await brief("1234");
const tpl2 = briefTpl(R.call("snapshot", "v", { rm: true }));
ok("지어낸 숫자: 잘된 곳만 정해진 문장", r.good === tpl2.good && !r.ai.includes("good") && r.ai.includes("lead") && r.ai.includes("worry"), r);
ok("지어낸 숫자: 다른 두 문장은 AI 글", r.lead === "종로·을지로는 지난밤 평소 수준" && r.worry === "걱정할 것 없음", r);
ok("지어낸 숫자: 섞인 답은 fallback 아님(캐시함)", !r.fallback, r);

// 6) 너무 긴 문장·두 줄 → 첫 줄만, 200자 넘으면 버림
R.call("ticket", "v", { rm: true, people: 3, stops: ["ra"] });
fakeOut = () => ({ lead: "가".repeat(201), good: "솥밥 골목집: 쿠폰 계산 1건\n둘째 줄 99,999원", worry: "「걱정할 것 없음」" });
r = await brief("1234");
ok("200자 넘는 첫 줄은 버림", r.lead === briefTpl(R.call("snapshot", "v", { rm: true })).lead && !r.ai.includes("lead"), r.lead.slice(0, 40));
ok("두 줄이면 첫 줄만(둘째 줄 숫자는 안 봄)", r.good === "솥밥 골목집: 쿠폰 계산 1건" && r.ai.includes("good"), r.good);
ok("따옴표 벗김", r.worry === "걱정할 것 없음", r.worry);

// 7) 거절·오류·끊김·글 깨짐 → 셋 다 정해진 문장, 캐시 안 함
for (const m of ["refusal", "error", "cut", "badjson"]) {
  mode = m; R.call("ticket", "v", { rm: true, people: 1, stops: ["ta"] });
  const before = log.length;
  r = await brief("1234");
  const tp = briefTpl(R.call("snapshot", "v", { rm: true }));
  ok(m + ": 정해진 문장 셋·AI 표시 없음", r.status === 200 && r.fallback === true && r.ai.length === 0 && r.lead === tp.lead && r.good === tp.good && r.worry === tp.worry, r);
  r = await brief("1234");
  ok(m + ": 캐시 안 해서 다시 부름", log.length === before + 2 && !r.cached, log.length - before);
}
mode = "ok";

// 8) 정해진 문장 규칙: 쿠폰 다 씀·매우 붐빔
const fake = (over) => ({ ...snap, ...over });
const fc30 = { ...snap.fc, a: snap.fc.a.map((x, j) => (j === 2 ? 42 : x)) };
const noRec = { tickets: 0, people: 0, used: 0, amount: 0, off: 0, fee: 0, per: Object.fromEntries(Object.keys(snap.cp.per).map((k) => [k, { issued: 0, used: 0, fee: 0, amount: 0, off: 0, left: 10 }])) };
let tp = briefTpl(fake({ fc: fc30, cp: noRec, prop: null, rides: { people: 0, matched: 0, waiting: 0 } }));
ok("규칙: 평소보다 +42%면 걱정 = 안전 관리", tp.worry === `${snap.fc.h[2]}시 평소보다 +42%로 매우 붐빔, 손님을 더 보내지 않고 안전 관리`, tp.worry);
ok("규칙: 첫 줄 최대 +42% 매우 붐빔", tp.lead.includes("최대 +42%(" + snap.fc.h[2] + "시)로 매우 붐빔"), tp.lead);
const full = { ...noRec, tickets: 10, people: 30, per: { ...noRec.per, na: { issued: 10, used: 7, fee: 7000, amount: 420000, off: 50000, left: 0 } } };
tp = briefTpl(fake({ cp: full, prop: null, rides: { people: 0, matched: 0, waiting: 0 } }));
ok("규칙: 10장 다 쓴 가게가 먼저", tp.worry === "솥밥 골목집: 쿠폰 10장 다 씀, 뒤에 온 팀은 할인 없음", tp.worry);
ok("규칙: 잘된 곳 = 계산 많은 가게·결제 420,000원", tp.good === "솥밥 골목집: 쿠폰 계산 7건, 결제 420,000원", tp.good);
tp = briefTpl(fake({ cp: noRec, prop: { h: 23, n: 3, yes: 2, no: 1 }, rides: { people: 1, matched: 0, waiting: 1 } }));
ok("규칙: 계산 없고 구청 제안 받음 → 잘된 곳", tp.good === "구청 제안을 가게 2곳이 받음", tp.good);
ok("규칙: 같이 타기 혼자 기다림 → 걱정", tp.worry === "같이 타기 혼자 기다림 1건", tp.worry);
const ff = briefFacts(fake({ prop: { h: 23, n: 3, yes: 2, no: 1 } }));
ok("사실 칸: 구청 제안 23시·3곳·2곳·1곳", ff.구청_제안.할인_시각 === "23시" && ff.구청_제안.받음 === "2곳", ff.구청_제안);
ok("사실 칸: 제안 없으면 「없음」", briefFacts(fake({ prop: null })).구청_제안 === "없음");

// 9) 열쇠: 같은 스냅샷이면 같은 열쇠, 시각(now·v)만 바뀌면 그대로, 기록이 바뀌면 달라짐
const s1 = R.call("snapshot", "v", { rm: true }); t += 60e3;
const s2 = R.call("snapshot", "v", { rm: true });
ok("열쇠: 1분 지나도 기록이 같으면 같음", briefKey(s1) === briefKey(s2));
R.call("ticket", "v", { rm: true, people: 2, stops: ["na"] });
ok("열쇠: 티켓이 늘면 달라짐", briefKey(s2) !== briefKey(R.call("snapshot", "v", { rm: true })));

// 10) 방 없이(공용 판) 불러도 됨
r = await brief("", off);
ok("공용 판: 200·정해진 문장", r.status === 200 && r.fallback === true && /^종로·을지로는/.test(r.lead), r);

console.log(`보고서 문장 시험: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
