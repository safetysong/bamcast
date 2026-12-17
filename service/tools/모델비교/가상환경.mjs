// Claude 모델·노력도 비교용 가상 환경(12/16 기획자 지시)
//   실제 서버 코드(src/index.js의 askAI·offerAI·briefAI, src/live.js 저장소)를 그대로 돌리고, Claude를 부르는 자리만 「답 파일」로 바꿈
//   답 파일에 아직 없는 차례가 오면 그 요청(system·tools·messages)을 pending.json에 적고 멈춤 → 일꾼(모델)이 답을 쓰고 다시 돌림
//   실제 Claude API는 부르지 않음(열쇠 자리에 가짜 글자)
// 쓰는 법
//   node tools/모델비교/가상환경.mjs next  <폴더>   남은 요청을 <폴더>/pending.json에 씀(답은 <폴더>/answers.json)
//   node tools/모델비교/가상환경.mjs score <폴더>   답으로 끝까지 돌려 채점, <폴더>/score.json
// 답 파일 모양: { "<사례 id>": [ {"tool": {...도구 입력}} 또는 {"text": "..."} , ... 차례대로 ] }
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const here = path.dirname(url.fileURLToPath(import.meta.url)), root = path.join(here, "../.."), tdir = path.join(root, "test");
const [cmd, outArg] = process.argv.slice(2);
if (!["next", "score"].includes(cmd) || !outArg) { console.log("쓰는 법: node tools/모델비교/가상환경.mjs next|score <폴더>"); process.exit(1); }
const out = path.resolve(outArg); fs.mkdirSync(out, { recursive: true });
const ansFile = path.join(out, "answers.json");
const answers = fs.existsSync(ansFile) ? JSON.parse(fs.readFileSync(ansFile, "utf8")) : {};

// 서버 코드 옮기기(시험과 같은 방식, 끝에 askAI 등을 꺼내는 줄만 더함)
const J = (p) => `import ${p[0]} from "${p[1]}" with { type: "json" };`;
const fix = (s) => s.replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', J(["SHAPE", "../src/shape.json"]))
  .replace('import AHEAD from "./ahead.json";', J(["AHEAD", "../src/ahead.json"]))
  .replace('from "./scan.js";', 'from "../src/scan.js";');
const liveSrc = fix(fs.readFileSync(path.join(root, "src/live.js"), "utf8"));
const idxSrc = fix(fs.readFileSync(path.join(root, "src/index.js"), "utf8"))
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = globalThis.__FakeAnthropic;")
  + "\nexport { askAI as __askAI, offerAI as __offerAI, briefAI as __briefAI, askMenus as __askMenus };\n";
const tl = path.join(tdir, ".모델비교_live.mjs"), ti = path.join(tdir, ".모델비교_index.mjs");
fs.writeFileSync(tl, liveSrc); fs.writeFileSync(ti, idxSrc);

// 가짜 Anthropic: 지금 사례의 답을 차례로 돌려주고, 없으면 요청을 남기고 멈춤
class Need extends Error {}
let cur = null; // { id, turn, reqs: [] }
globalThis.__FakeAnthropic = class { constructor() { this.beta = { messages: { create: async (req) => {
  const turn = cur.turn++, a = (answers[cur.id] || [])[turn];
  cur.reqs.push(req);
  if (!a) throw new Need(JSON.stringify({ id: cur.id, turn, request: { system: req.system, tools: req.tools, messages: req.messages, output_format: req.output_config?.format || null, max_tokens: req.max_tokens } }));
  if (a.tool) return { stop_reason: "tool_use", content: [...(a.pre ? [{ type: "text", text: a.pre }] : []), { type: "tool_use", id: "t" + turn, name: a.name || "find_course", input: a.tool }] };
  if (a.refusal) return { stop_reason: "refusal", content: [] };
  return { stop_reason: "end_turn", content: [{ type: "text", text: typeof a.text === "string" ? a.text : JSON.stringify(a.text) }] };
} } }; } };

let M, LiveCore, brief;
try {
  ({ LiveCore } = await import(tl));
  M = await import(ti);
  brief = await import(path.join(root, "public/app/brief.js"));
} finally { fs.unlinkSync(tl); fs.unlinkSync(ti); }
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST, 본선 밤
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low" };
const CASES = JSON.parse(fs.readFileSync(path.join(here, "사례.json"), "utf8"));
const NAMES = JSON.parse(fs.readFileSync(path.join(root, "public/shops.json"), "utf8")).shops.map((s) => s.name);

// 방 하나: 손님 말로 찾기용(22시), 혜택 문구용(18시 준비), 보고서용(기록 쌓인 밤)
function room() { return new LiveCore(mk(), () => t); }
const R1 = room(); R1.call("claim", "a", { rm: true });
const dAsk = R1.call("snapshot", "v", { rm: true });
const R2 = room(); const C2 = R2.call("claim", "a", { rm: true }); R2.call("clock", "p", { rm: true, h: 18, admin: C2.admin });
const R3 = room(); const K3 = R3.call("claim", "a", { rm: true }).keys;
const briefStates = { 빈밤: brief.briefFacts(R3.call("snapshot", "v", { rm: true })) };
{
  const T = R3.call("ticket", "v", { rm: true, people: 4, stops: ["na", "aa"] }).ticket;
  const o = R3.ownerView("na", K3.na);
  const hold = R3.call("check", "v", { rm: true, ticket: T.id, code: "na." + o.code }).hold;
  R3.call("pay", "v", { rm: true, ticket: T.id, hold, amount: 78000 });
  R3.call("ticket", "v", { rm: true, people: 2, stops: ["da"] });
  briefStates.기록밤 = brief.briefFacts(R3.call("snapshot", "v", { rm: true }));
  t += 150 * 60e3; // 2시간 반 뒤: 받고 안 쓴 쿠폰이 걱정으로
  briefStates.안쓴쿠폰밤 = brief.briefFacts(R3.call("snapshot", "v", { rm: true }));
}

const pending = [], results = [];
async function runCase(id, fn) {
  cur = { id, turn: 0, reqs: [] };
  try { const r = await fn(); results.push({ id, ok: true, r, reqs: cur.reqs }); }
  catch (e) { if (e instanceof Need) pending.push(JSON.parse(e.message)); else results.push({ id, ok: false, err: String(e.message || e), reqs: cur.reqs }); }
}
for (const c of CASES.ask) await runCase(c.id, () => M.__askAI(env, c.q, c.lang, dAsk, c.dflt ?? 2));
for (const s of CASES.offer) {
  const f = R2.call("offerFacts", "o", { rm: true, shop: s, key: C2.keys[s] });
  if (f.error) { console.log("혜택 사실 칸 없음 " + s + " " + f.error); continue; }
  await runCase("offer_" + s, async () => ({ pitch: await M.__offerAI(env, f.facts), facts: f.facts }));
}
for (const [k, f] of Object.entries(briefStates)) await runCase("brief_" + k, async () => ({ b: await M.__briefAI(env, f), facts: f }));

if (cmd === "next") {
  fs.writeFileSync(path.join(out, "pending.json"), JSON.stringify(pending, null, 1));
  console.log(`남은 요청 ${pending.length}개 → ${path.join(out, "pending.json")}` + (pending.length ? "" : " (모두 답함, score로 채점)"));
  process.exit(0);
}

// ---------- 채점 ----------
const LIM = { ko: 70, ja: 70, zh: 70, en: 140, th: 140 };
const SCRIPT = { ko: /[가-힣]/, ja: /[぀-ヿ]/, zh: /[一-鿿]/, th: /[฀-๿]/, en: /^[\x00-\x7f₩’‘“”…·]+$/ };
const chars = (o) => JSON.stringify(o).length;
const rows = [];
let inChars = 0, outChars = 0, calls = 0;
for (const x of results) {
  for (const q of x.reqs) { inChars += (q.system || "").length + chars(q.messages) + (q.tools ? chars(q.tools) : 0) + (q.output_config?.format ? chars(q.output_config.format) : 0); calls++; }
  for (const a of answers[x.id] || []) outChars += chars(a.tool || a.text || "");
  if (x.id.startsWith("offer_")) {
    const p = x.ok ? x.r.pitch : null, langs = p ? Object.keys(p) : [];
    const bad = p ? Object.values(p).filter((s) => /최고|가장|꼭|무조건|best|must|最高|最|一定/i.test(s) || /\d+\s*%|할인|discount|割引|折/i.test(s)).length : 0;
    const PL = { ko: 30, ja: 30, zh: 30, en: 70, th: 70 }; // 시스템 글이 정한 길이(서버는 그보다 넉넉한 OFFER_MAX로 거름)
    const fit = p ? Object.entries(p).filter(([l, s]) => s.length <= PL[l]).length : 0;
    rows.push({ id: x.id, kind: "offer", score: (langs.length - bad) / 5, langs: langs.length, bad, fit, text: p, err: x.err });
  } else if (x.id.startsWith("brief_")) {
    const b = x.ok ? x.r.b : null, MAX = { lead: 100, good: 70, worry: 70 };
    const kept = b ? Object.entries(b).filter(([k, v]) => v && v.length <= MAX[k] + 10 && !/—/.test(v)).length : 0;
    rows.push({ id: x.id, kind: "brief", score: kept / 3, kept, text: b, err: x.err });
  } else {
    const c = CASES.ask.find((y) => y.id === x.id), e = c.expect, got = x.ok ? x.r.cond : null;
    const f = got ? [
      got.people === e.people,
      (Array.isArray(e.menu) ? e.menu : [e.menu]).includes(got.menu),
      got.budget === e.budget,
      got.quiet === !!e.quiet, got.soup === !!e.soup, got.mild === !!e.mild,
    ] : [false, false, false, false, false, false];
    const why = x.ok ? x.r.why : null;
    const whyOk = !!why && why.length <= LIM[c.lang] && SCRIPT[c.lang].test(why) && !NAMES.some((n) => why.includes(n)) && !/—/.test(why);
    rows.push({ id: x.id, kind: "ask", lang: c.lang, fields: f.filter(Boolean).length, allFields: f.every(Boolean), whyOk, cond: got && { people: got.people, menu: got.menu, budget: got.budget, quiet: got.quiet, soup: got.soup, mild: got.mild }, expect: e, why, err: x.err });
  }
}
const ask = rows.filter((r) => r.kind === "ask"), off = rows.filter((r) => r.kind === "offer"), br = rows.filter((r) => r.kind === "brief");
const avg = (a, f) => (a.length ? a.reduce((s, r) => s + f(r), 0) / a.length : 0);
const sum = {
  pending: pending.length,
  말로찾기_조건_칸_정답률: +(avg(ask, (r) => r.fields / 6) * 100).toFixed(1),
  말로찾기_조건_모두_맞음: `${ask.filter((r) => r.allFields).length}/${ask.length}`,
  말로찾기_까닭_통과: `${ask.filter((r) => r.whyOk).length}/${ask.length}`,
  혜택문구_통과율: +(avg(off, (r) => r.score) * 100).toFixed(1),
  혜택문구_길이지킴: +(avg(off, (r) => r.fit / 5) * 100).toFixed(1),
  말로찾기_어려운말_조건_모두_맞음: `${ask.filter((r) => r.id.startsWith("h") && r.allFields).length}/${ask.filter((r) => r.id.startsWith("h")).length}`,
  보고서문장_통과율: +(avg(br, (r) => r.score) * 100).toFixed(1),
  부른_횟수: calls, 입력_글자: inChars, 출력_글자: outChars,
};
fs.writeFileSync(path.join(out, "score.json"), JSON.stringify({ sum, rows }, null, 1));
console.log(JSON.stringify(sum));
