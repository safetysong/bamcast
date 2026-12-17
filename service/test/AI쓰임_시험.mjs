// AI 쓰임(토큰 기록) 시험: 응답의 usage를 기능별로 저장소에 더하고 GET /api/ai-use가 횟수·토큰·값을 보여 주는지, 실제 Claude API는 부르지 않음(가짜 모델)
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
const tl = path.join(dir, ".AI쓰임_live.mjs"), ti = path.join(dir, ".AI쓰임_index.mjs");
fs.writeFileSync(tl, liveSrc); fs.writeFileSync(ti, idxSrc);


const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
let usage = { input_tokens: 2000, output_tokens: 150, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
globalThis.__FakeAnthropic = class { constructor() { this.beta = { messages: { create: async (req) => {
  const last = req.messages[req.messages.length - 1];
  if (typeof last.content === "string") return { model: "claude-opus-5-5", usage, stop_reason: "tool_use", content: [{ type: "tool_use", id: "a1", name: "find_course", input: { people: 2, menu: "한식", budget: 0, quiet: false, soup: false, mild: false } }] };
  return { model: "claude-opus-5-5", usage, stop_reason: "end_turn", content: [{ type: "text", text: "가짜 까닭" }] };
} } }; } };
const { LiveCore } = await import(tl);
const M = await import(ti), W = M.default;
fs.unlinkSync(tl); fs.unlinkSync(ti);
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.now(); // 서버 kstDay()는 실제 시계를 씀
const kd = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const today = kd(t), old = kd(t - 10 * 86400e3);
const cores = {};
const core = (n) => (cores[n] ||= new LiveCore(mk(), () => t));
const LIVE = { getByName: (n) => { const c = core(n); return { call: async (name, ip, b) => c.call(name, ip, b), gate: async () => true, aiTake: async (...a) => c.aiTake(...a), aiUse: async (...a) => c.aiUse(...a), aiUseGet: async () => c.aiUseGet() }; } };
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", LIVE, ASSETS: { fetch: () => new Response("x") } };
let fail = 0, pass = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log("실패 " + n + " → " + JSON.stringify(d).slice(0, 400)); } };
const ask = (q) => W.fetch(new Request("https://x/api/ask", { method: "POST", body: JSON.stringify({ q, lang: "ko" }), headers: { "cf-connecting-ip": "7.7.7.7" } }), env).then((r) => r.json());
const use = () => W.fetch(new Request("https://x/api/ai-use"), env).then((r) => r.json());

let u = await use();
ok("처음: 기록 없음", Array.isArray(u.days) && u.days.length === 0 && u.price["claude-opus-5-5"][0] === 4, u);
await ask("둘이 한식");
u = await use();
const k0 = u.days[0]?.kinds.find((k) => k.kind === "말로 찾기");
ok("말로 찾기 한 번 = 부름 두 번(조건 뽑기·까닭), 토큰 그대로 더함", k0 && k0.n === 2 && k0.in === 4000 && k0.out === 300 && k0.model === "claude-opus-5-5", u);
ok("날짜는 한국 날짜", u.days[0].day === today, [u.days[0].day, today]);
ok("값 = 4000×4 + 300×20 (100만 토큰당 달러) = 0.022달러", k0.usd === 0.022, k0.usd);
await ask("둘이 한식"); // 같은 말·같은 판이면 저장해 둔 답(부르지 않음)
ok("같은 말은 다시 안 부름(횟수 그대로)", (await use()).days[0].kinds.find((k) => k.kind === "말로 찾기").n === 2);
usage = { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 500, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 3 } };
await ask("넷이 한식");
const k1 = (await use()).days[0].kinds.find((k) => k.kind === "말로 찾기");
ok("캐시 읽기·웹 검색 수도 더함", k1.n === 4 && k1.cr === 1000 && k1.web === 6, k1);
// 저장소: 7일 지난 날은 지움, 이상한 값은 0
const c = core("live");
c.aiUse(old, "말로 찾기", "claude-opus-5-5", { in: 10 });
c.aiUse(today, "혜택 문구", "claude-opus-5-5", { in: -5, out: "x", web: 2 });
const g = c.aiUseGet();
ok("7일 넘은 날(10일 전)은 지움", !g.some((d) => d.day === old), g.map((d) => d.day));
const off = g[0].kinds.find((k) => k.kind === "혜택 문구");
ok("음수·글자 값은 0으로", off.in === 0 && off.out === 0 && off.web === 2 && off.n === 1, off);
// usage가 없는 응답(옛 가짜 모델)이면 기록 안 함, 답은 그대로
usage = undefined;
const r = await ask("셋이 한식");
ok("usage 없어도 답은 나옴", r.ai === true && r.people === 2 && Array.isArray(r.pick), r);
// #97 단계 흘려 보내기(?stream=1): start → heard → course → check → done 차례, 끝 답은 보통 답과 같은 모양, 저장해 둔 답이면 start·done만
usage = { input_tokens: 10, output_tokens: 1 };
const sse = async (q) => { const res = await W.fetch(new Request("https://x/api/ask?stream=1", { method: "POST", body: JSON.stringify({ q, lang: "ko" }), headers: { "cf-connecting-ip": "7.7.7.8" } }), env); return { ct: res.headers.get("content-type"), txt: await res.text() }; };
const evs = (txt) => [...txt.matchAll(/^event: (.*)$/gm)].map((m) => m[1]);
const data = (txt, ev) => JSON.parse(txt.split("event: " + ev + "\ndata: ")[1].split("\n")[0]);
let s1 = await sse("다섯이 한식");
ok("흘려 보내기 형식", /event-stream/.test(s1.ct), s1.ct);
ok("단계 차례 start·heard·course·check·done", evs(s1.txt).join() === "start,heard,course,check,done", evs(s1.txt));
const dn = data(s1.txt, "done"), hd = data(s1.txt, "heard"), co = data(s1.txt, "course");
ok("알아들은 조건 칸", hd.people === 2 && hd.menu === "한식" && hd.heard.includes("menu"), hd);
ok("가게 수(서버 셈)", co.total > 0 && co.fit >= 0 && co.fit <= co.total && co.pick >= 0, co);
ok("끝 답에 total·fit·까닭", dn.ai === true && dn.total === co.total && dn.fit === co.fit && dn.why === "가짜 까닭" && Array.isArray(dn.pick), dn);
ok("숫자 대조 통과 알림", data(s1.txt, "check").ok === true);
s1 = await sse("다섯이 한식");
ok("저장해 둔 답은 start·done만", evs(s1.txt).join() === "start,done" && data(s1.txt, "done").cached === true, evs(s1.txt));
const plain = await W.fetch(new Request("https://x/api/ask", { method: "POST", body: JSON.stringify({ q: "여섯이 한식", lang: "ko" }), headers: { "cf-connecting-ip": "7.7.7.9" } }), env);
ok("stream 없으면 예전처럼 JSON", /json/.test(plain.headers.get("content-type")) && (await plain.json()).ai === true);
console.log(fail ? `AI 쓰임 시험: 통과 ${pass}, 실패 ${fail}` : `AI 쓰임 시험: 통과 ${pass}, 실패 0`);
process.exit(fail ? 1 : 0);
