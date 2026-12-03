// 실제 Claude API를 부르지 않고 서비스 흐름을 시험(기획자 12/02 지시)
// Anthropic SDK 자리에 가짜 모델을 끼워: 1번째 부름은 lookup_route 도구 호출, 2번째는 도구 결과로 답 → 서버가 도구를 제대로 돌리는지, 오류·거절·열쇠 없음 때 예시 답으로 가는지 봄
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
let src = fs.readFileSync(path.join(dir, "../src/index.js"), "utf8")
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = globalThis.__FakeAnthropic;")
  .replace('import AI from "./ai.json";', 'import AI from "../src/ai.json" with { type: "json" };');
const tmp = path.join(dir, ".index_가짜.mjs"); fs.writeFileSync(tmp, src);
const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
const log = []; let mode = "ok";
globalThis.__FakeAnthropic = class { constructor(o) { this.key = o.apiKey; this.beta = { messages: { create: async (req) => {
  log.push(req);
  if (mode === "error") throw new Error("가짜 오류");
  if (mode === "refusal") return { stop_reason: "refusal", content: [] };
  const last = req.messages[req.messages.length - 1];
  if (req.tools && typeof last.content === "string") {
    const q = last.content;
    return { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "lookup_route", input: { origin_area: q.includes("강남") ? "강남역" : "홍대·합정", destination: q.includes("화곡") ? "화곡1동" : "고양 덕양구", leave_after: "02:00", party: 1 } }] };
  }
  if (req.tools) { const r = JSON.parse(last.content[0].content); return { stop_reason: "end_turn", content: [{ type: "text", text: "가짜 답: " + (r.error || r.도착 + " " + r.거리_km + "km") }] }; }
  return { stop_reason: "end_turn", content: [{ type: "text", text: "## 가짜 보고서 " + JSON.parse(last.content).rows.length + "줄" }] };
} } }; } };
const W = (await import(tmp)).default;
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", ASSETS: { fetch: () => new Response("x") } };
const post = (p, b, e = env, ip = "1.1.1.1") => W.fetch(new Request("https://x" + p, { method: "POST", body: JSON.stringify(b), headers: { "cf-connecting-ip": ip } }), e).then((r) => r.json());
let fail = 0; const ok = (n, c, d) => { console.log((c ? "통과 " : "실패 ") + n + (c ? "" : " → " + JSON.stringify(d).slice(0, 300))); if (!c) fail++; };
const AIJ = JSON.parse(fs.readFileSync(path.join(dir, "../src/ai.json"), "utf8"));
ok("상태: 새 이름 CLAUDE_API_KEY를 읽음", (await (await W.fetch(new Request("https://x/api/status"), env)).json()).ai === true);
let r = await post("/api/plan", { q: "홍대에서 2시까지 놀고 화곡 가고 싶어" });
ok("비서: 도구를 불러 사실을 찾고 답함", r.text?.startsWith("가짜 답") && r.facts && !r.fallback && log.length === 2, r);
ok("비서: 도구 결과를 모델에 돌려줌", log[1]?.messages?.[2]?.content?.[0]?.type === "tool_result", log[1]?.messages);
ok("비서: 모델·노력 설정", log[0].model === "claude-opus-5-5" && log[0].output_config.effort === "low");
const n = log.length; r = await post("/api/plan", { q: "홍대에서 2시까지 놀고 화곡 가고 싶어" });
ok("비서: 같은 질문은 저장한 답(다시 안 부름)", r.cached === true && log.length === n, r);
mode = "error"; r = await post("/api/plan", { q: "강남에서 1시까지 화곡" });
ok("비서: AI 오류면 예시 답", !!r.fallback && !!r.text, r);
mode = "refusal"; r = await post("/api/plan", { q: "강남에서 3시 화곡 가" });
ok("비서: 거절이면 안내 문구", r.text?.includes("답할 수 없어요"), r);
mode = "ok"; r = await post("/api/plan", { q: "홍대 화곡" }, { ...env, CLAUDE_API_KEY: undefined });
ok("비서: 열쇠 없으면 예시 답", !!r.fallback, r);
r = await post("/api/plan", { q: "" }); ok("비서: 빈 질문 막음", r.error === "질문을 넣어 주세요", r);
const code = Object.keys(AIJ.dongs)[0];
r = await post("/api/report", { night: "fri", apply: 3000, unbundled: 500, rows: [{ code, cnt: 30, h: "02" }, { code: "없는코드", cnt: 5 }] });
ok("보고서: 모르는 코드 빼고 1줄로 AI에 보냄", r.text === "## 가짜 보고서 1줄", r);
r = await post("/api/report", { rows: [] }); ok("보고서: 자료 없으면 막음", r.error === "못 묶인 귀가 자료가 없어요", r);
let lim = null; for (let i = 0; i < 14; i++) { const x = await post("/api/plan", { q: "홍대 화곡 " + i }, env, "9.9.9.9"); if (x.fallback) { lim = i; break; } }
ok("지킴이: 한 사람 10분 12번 넘으면 예시 답", lim === 12, lim);
mode = "ok"; const noKey = { ...env, CLAUDE_API_KEY: undefined };
r = await post("/api/plan", { q: "사당 1시 반에 봉천동" }, noKey); ok("옛 이름: 봉천동 → 관악구 청룡동", r.facts?.도착?.includes("청룡동"), r);
r = await post("/api/plan", { q: "홍대 2시 신사동" }, noKey); ok("옛 이름: 신사동은 강남구로", r.facts?.도착?.startsWith("강남구"), r);
r = await post("/api/plan", { q: "이태원 1시 잠실3동" }, noKey); ok("번호 동은 그대로(잠실3동)", r.facts?.도착?.includes("잠실3동"), r);
ok("이태원 막차 자료 있음", typeof r.facts?.막차 === "object" && /\d\d:\d\d/.test(r.facts.막차.평일_방향별), r.facts?.막차);
r = await post("/api/plan", { q: "홍대에서 개화동" }, noKey); ok("개화동 → 방화2동", r.facts?.도착?.includes("방화2동"), r);
r = await post("/api/plan", { q: "강남에서 2시까지 놀고 잠실 가" }, noKey); ok("출발 강남·도착 잠실(번화가 이름이 도착)", r.facts?.출발_권역 === "강남역" && r.facts?.도착?.includes("잠실"), r.facts);
r = await post("/api/plan", { q: "이태원 2시 홍대" }, noKey); ok("「에서」 없어도 앞이 출발", r.facts?.출발_권역 === "이태원" && r.facts?.도착?.includes("서교동"), r.facts);
r = await post("/api/plan", { q: "화곡 가고 싶어 강남에서 2시까지" }, noKey); ok("도착이 앞에 와도 찾음", r.facts?.출발_권역 === "강남역" && r.facts?.도착?.includes("화곡"), r.facts);
r = await post("/api/plan", { q: "신림에서 1시까지 놀다 노원 갈래" }, noKey); ok("구 이름만: 가운데 동", r.facts?.도착?.includes("중계1동"), r.facts);
r = await post("/api/plan", { q: "을지로에서 3시쯤 일산 가" }, noKey); ok("낮은 확률이면 더 이른 편 권함", /더 이른 1시대/.test(r.text) && r.facts?.더_이른_출발편?.length === 2, r.text);
r = await post("/api/plan", { q: "사당에서 1시 반에 봉천동 둘이" }, noKey); ok("둘이면 한 대 나눠 요금", r.facts?.인원 === 2 && /일행 2명이 한 대로 나누면 1인 4,400원/.test(r.text), r.text);
r = await post("/api/plan", { q: "건대에서 2시까지 놀고 고덕 가려고" }, noKey); ok("건대입구면 근처 달빛야장 건대맛의거리", /달빛야장 건대맛의거리/.test(r.text) && r.facts?.서울시_밤_행사?.근처_달빛야장?.[0]?.곳?.startsWith("건대맛의거리"), r.text);
r = await post("/api/plan", { q: "홍대에서 2시까지 놀고 화곡 가고 싶어" }, noKey); ok("근처에 없으면 달빛야장 안 씀", !/달빛야장/.test(r.text) && typeof r.facts?.서울시_밤_행사?.근처_달빛야장 === "string", r.text);
{ const { nightEvents } = await import(tmp); const before = nightEvents("사당", Date.parse("2026-12-04T12:00:00+09:00")), after = nightEvents("사당", Date.parse("2026-12-06T00:00:00+09:00"));
  ok("사당 사전 행사는 끝나면 빠짐", before.근처_달빛야장[0].행사.length === 1 && after.근처_달빛야장[0].행사.length === 0 && before.근처_달빛야장.length === 2, [before, after]); }
{ const { eventTag } = await import(tmp); const b = eventTag(Date.parse("2026-12-05T21:00:00+09:00")), a = eventTag(Date.parse("2026-12-05T22:01:00+09:00"));
  ok("행사가 끝나면 답 보관 열쇠가 바뀜(끝난 행사가 든 보관 답을 안 씀)", b !== a && a === "none", [b, a]); }
fs.unlinkSync(tmp);
console.log(fail ? `실패 ${fail}건` : "모두 통과(실제 API 부름 0번)"); process.exit(fail ? 1 : 0);
