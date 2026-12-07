// 실제 Claude API를 부르지 않고 서비스 흐름을 시험(기획자 12/02 지시)
// Anthropic SDK 자리에 가짜 모델을 끼워: 방문객 비서는 1번째 부름에 night_lookup 도구 호출, 2번째에 도구 결과로 답 → 서버가 도구를 제대로 돌리는지, 오류·거절·열쇠 없음 때 예시 답으로 가는지 봄
// 실행: node test/가짜AI_시험.mjs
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
    return { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "night_lookup", input: { area: q.includes("강남") ? "강남역" : "홍대·합정", hour: "23:00", destination: q.includes("Myeongdong") ? "명동" : "" } }] };
  }
  if (req.tools) { const r = JSON.parse(last.content[0].content); const sh = r.빈자리_올린_골목_가게;
    return { stop_reason: "end_turn", content: [{ type: "text", text: "가짜 답: " + (r.error || r.상권 + " " + r.고른_시각 + (Array.isArray(sh) ? " 빈자리 " + sh[0].동 : " 빈자리 없음")) }] }; }
  const x = JSON.parse(last.content);
  return { stop_reason: "end_turn", content: [{ type: "text", text: x.상권별 ? "## 가짜 보고서 " + x.상권별.length + "줄" : "## 가짜 빈자리 글 " + x.가게_동 }] };
} } }; } };
const M = await import(tmp), W = M.default;
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", ASSETS: { fetch: () => new Response("x") } };
const noKey = { ...env, CLAUDE_API_KEY: undefined };
const post = (p, b, e = env, ip = "1.1.1.1") => W.fetch(new Request("https://x" + p, { method: "POST", body: JSON.stringify(b), headers: { "cf-connecting-ip": ip } }), e).then((r) => r.json());
let fail = 0; const ok = (n, c, d) => { console.log((c ? "통과 " : "실패 ") + n + (c ? "" : " → " + JSON.stringify(d).slice(0, 400))); if (!c) fail++; };
const SHOP = { area: "홍대·합정", dong: "11440680", kind: "술집·포차", offer: "결제 때 2,000원 할인", hours: ["00:00", "01:00"] };

ok("상태: CLAUDE_API_KEY를 읽고 시연 밤 10/2", (await (await W.fetch(new Request("https://x/api/status"), env)).json()).night === "2026-10-02");
// 방문객 비서
let r = await post("/api/plan", { q: "Hongdae 11pm is packed. Where can I go? I stay in Myeongdong", posts: [SHOP] });
ok("방문객: 도구를 불러 사실을 찾고 답함", r.text?.startsWith("가짜 답") && r.facts && !r.fallback && log.length === 2, r);
ok("방문객: 도구 결과를 모델에 돌려줌", log[1]?.messages?.[2]?.content?.[0]?.type === "tool_result", log[1]?.messages);
ok("방문객: 모델·노력 설정", log[0].model === "claude-opus-5-5" && log[0].output_config.effort === "low");
ok("방문객: 사장님이 올린 합정동 빈자리 가게가 도구 결과에 들어감", Array.isArray(r.facts?.빈자리_올린_골목_가게) && r.facts.빈자리_올린_골목_가게[0].동 === "합정동" && /2,000원/.test(r.facts.빈자리_올린_골목_가게[0].혜택), r.facts?.빈자리_올린_골목_가게);
ok("방문객: 명동 숙소면 귀가 길(막차·심야버스·택시)", typeof r.facts?.귀가 === "object" && /명동/.test(r.facts.귀가.도착) && /원/.test(r.facts.귀가.택시_요금_추정), r.facts?.귀가);
let n = log.length; r = await post("/api/plan", { q: "Hongdae 11pm is packed. Where can I go? I stay in Myeongdong", posts: [SHOP] });
ok("방문객: 같은 질문·같은 가게는 저장한 답(다시 안 부름)", r.cached === true && log.length === n, r);
r = await post("/api/plan", { q: "Hongdae 11pm is packed. Where can I go? I stay in Myeongdong" });
ok("방문객: 올린 가게가 없으면 새로 부르고 「없음」", log.length === n + 2 && typeof r.facts?.빈자리_올린_골목_가게 === "string", r.facts?.빈자리_올린_골목_가게);
r = await post("/api/plan", { q: "홍대 11시 어디 가?", posts: [{ ...SHOP, kind: "<script>" }, { ...SHOP, dong: "없는동" }] });
ok("방문객: 고를 수 없는 값은 버리고, 모르는 동은 상권 첫 동으로", Array.isArray(r.facts?.빈자리_올린_골목_가게) && r.facts.빈자리_올린_골목_가게.length === 1 && r.facts.빈자리_올린_골목_가게[0].동 === "서교동", r.facts?.빈자리_올린_골목_가게);
r = await post("/api/plan", { q: "강남 11시 어디 가?", posts: [SHOP] });
ok("방문객: 먼 상권(강남) 질문에는 홍대 가게를 안 보냄", typeof r.facts?.빈자리_올린_골목_가게 === "string", r.facts?.빈자리_올린_골목_가게);
mode = "error"; r = await post("/api/plan", { q: "강남 1시 어디" });
ok("방문객: AI 오류면 예시 답", !!r.fallback && !!r.text, r);
mode = "refusal"; r = await post("/api/plan", { q: "강남 3시 어디" });
ok("방문객: 거절이면 안내 문구", r.text?.includes("답할 수 없어요"), r);
mode = "ok"; r = await post("/api/plan", { q: "홍대 11시에 너무 붐벼, 숙소는 명동", posts: [SHOP] }, noKey);
ok("방문객: 열쇠 없으면 예시 답에 빈자리 가게·귀가", !!r.fallback && /빈자리: 시연 가게\(합정동/.test(r.text) && /귀가: 중구 명동/.test(r.text), r.text);
ok("방문객: 예시 답은 덜 붐빈 곳에 비교 대상과 붐빔 정도를 붙임", /합정동은 \+18%\(붐빔\)로 서교동보다 덜 붐벼요/.test(r.text) && !/덜 붐벼요$/m.test(r.text.split("\n")[0].replace(/서교동보다 덜 붐벼요$/, "")), r.text);
r = await post("/api/plan", { q: "Hongdae 11pm crowded, hotel in Myeongdong", posts: [SHOP] }, noKey);
ok("방문객: 외국어 질문 예시 답은 첫 줄을 영어로", /^AI reply in your language/.test(r.text) && /귀가: 중구 명동/.test(r.text), r.text);
r = await post("/api/plan", { q: "" }); ok("방문객: 빈 질문 막음", r.error === "질문을 넣어 주세요", r);
ok("짐작: Hongdae 11pm → 홍대·합정 23:00", JSON.stringify(M.guessPlanInput("Hongdae 11pm")) === JSON.stringify({ area: "홍대·합정", hour: "23:00", destination: "" }), M.guessPlanInput("Hongdae 11pm"));
ok("짐작: 홍대에 있고 숙소가 명동이면 명동이 도착", M.guessPlanInput("홍대 11시 너무 붐벼, 숙소는 명동").destination === "명동", M.guessPlanInput("홍대 11시 너무 붐벼, 숙소는 명동"));
ok("짐작: 강남에서 잠실 가면 잠실이 도착", M.guessPlanInput("강남에서 2시까지 놀고 잠실 가").destination === "잠실" && M.guessPlanInput("강남에서 2시까지 놀고 잠실 가").area === "강남역", M.guessPlanInput("강남에서 2시까지 놀고 잠실 가"));
ok("짐작: 영어 I stay in Myeongdong이면 명동이 도착", M.guessPlanInput("Hongdae 11pm is packed. Where can I go? I stay in Myeongdong").destination === "명동", M.guessPlanInput("Hongdae 11pm is packed. Where can I go? I stay in Myeongdong"));
r = await post("/api/plan", { q: "Hongdae 11pm is so packed, I stay in Myeongdong", posts: [SHOP] }, noKey);
ok("방문객: 열쇠 없어도 영어 질문에 빈자리 가게·명동 귀가", !!r.fallback && Array.isArray(r.facts?.빈자리_올린_골목_가게) && /귀가: 중구 명동/.test(r.text), r.text);
ok("짐작: 강남에 있으면 Gangnam은 도착으로 안 씀", M.guessPlanInput("Gangnam 1am where to go").destination === "", M.guessPlanInput("Gangnam 1am where to go"));
ok("짐작: 밤 「12시」는 0시, 낮 5pm은 저녁 7시로", M.guessPlanInput("홍대 12시 어디").hour === "00:00" && M.guessPlanInput("Hongdae 5pm").hour === "19:00" && M.guessPlanInput("Hongdae 12:30").hour === "00:00" && M.guessPlanInput("Hongdae 12pm").hour === "19:00", [M.guessPlanInput("홍대 12시 어디"), M.guessPlanInput("Hongdae 5pm")]);
ok("짐작: 태국어 ฮงแด 5 ทุ่ม → 23:00", M.guessPlanInput("ฮงแด 5 ทุ่ม คนเยอะ").hour === "23:00", M.guessPlanInput("ฮงแด 5 ทุ่ม คนเยอะ"));
r = await post("/api/plan", { q: "건대 10시 어디" }, noKey); ok("건대입구면 근처 달빛야장 건대 맛의거리", /건대 맛의거리/.test(r.text) && /17~24시/.test(r.facts?.근처_서울시_달빛야장?.[0]), r.text);
r = await post("/api/plan", { q: "홍대 10시 어디" }, noKey); ok("근처에 없으면 달빛야장 안 씀", !/달빛야장/.test(r.text) && !r.facts?.근처_서울시_달빛야장, r.text);
ok("옛 이름: 봉천 → 관악구 청룡동", M.findDest("봉천")?.name.includes("청룡동"));
// 사장님 비서
n = log.length; r = await post("/api/shop", SHOP);
ok("사장님: AI가 빈자리 글을 씀(합정동 예보 넣어 보냄)", r.text === "## 가짜 빈자리 글 합정동" && log.length === n + 1 && /00:00 \+\d+%/.test(r.input?.가게_동_시간별_예보), r);
r = await post("/api/shop", { ...SHOP, hours: ["02:00"] }, noKey); ok("사장님: 열쇠 없으면 예시 글", !!r.fallback && /## 빈자리 글/.test(r.text), r);
r = await post("/api/shop", { ...SHOP, offer: "아무거나" }); ok("사장님: 고를 수 없는 혜택은 막음", !!r.error, r);
r = await post("/api/shop", { ...SHOP, hours: ["12:00"] }); ok("사장님: 예보 없는 시각은 막음", !!r.error, r);
// 서울시·자치구 비서
r = await post("/api/report", { night: "2026-10-02" });
ok("보고서: AI가 10곳 표로 씀", r.text === "## 가짜 보고서 10줄", r);
const t = r.input?.합계; ok("보고서: 10/2 붐빈 91칸·AI 87·지난주 7·헛경보 7(기획안 2쪽과 같음)", t?.실제_붐빈_칸 === 91 && t.AI_맞힌_칸 === 87 && t.지난주_그대로_맞힌_칸 === 7 && t.AI_헛경보_칸 === 7, t);
ok("보고서: 가장 붐빌 곳마다 손님을 나눌 곳", r.input?.상권별.every((x) => x.손님을_나눌_곳), r.input?.상권별);
r = await post("/api/report", { night: "fri" }); ok("보고서: 없는 밤은 막음", r.error === "그 밤 자료가 없어요", r);
// 지킴이
let lim = null; for (let i = 0; i < 14; i++) { const x = await post("/api/plan", { q: "홍대 11시 " + i }, env, "9.9.9.9"); if (x.fallback) { lim = i; break; } }
ok("지킴이: 한 사람 10분 12번 넘으면 예시 답", lim === 12, lim);
fs.unlinkSync(tmp);
console.log(fail ? `실패 ${fail}건` : "모두 통과(실제 API 부름 0번)"); process.exit(fail ? 1 : 0);
