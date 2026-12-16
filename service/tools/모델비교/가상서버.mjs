// 가상 서버: 실제 서버 코드(src/index.js·live.js)를 내 컴퓨터에서 띄우고 Claude 자리만 가짜 모델로 바꿈(12/16 기획자 지시)
// 실제 Claude API·서울 API·배포한 곳은 부르지 않음, 화면 확인·그림 찍기용
// 쓰는 법: node tools/모델비교/가상서버.mjs [포트=8799] [가짜 모델 걸리는 초=1.2] [off: 열쇠 없음(wrangler dev처럼 Claude 꺼짐)]
import fs from "node:fs"; import path from "node:path"; import url from "node:url"; import http from "node:http";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url)), app = path.join(dir, "../.."), pub = path.join(app, "public");
const PORT = +(process.argv[2] || 8799), WAIT = +(process.argv[3] || 1.2) * 1000;
const J = (p) => `import ${p[0]} from "${p[1]}" with { type: "json" };`;
const fix = (s) => s
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = globalThis.__FakeAnthropic;")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('from "./scan.js";', 'from "../src/scan.js";')
  .replace('import SHAPE from "./shape.json";', J(["SHAPE", "../src/shape.json"]))
  .replace('import AHEAD from "./ahead.json";', J(["AHEAD", "../src/ahead.json"]));
const tl = path.join(app, "test/.가상서버_live.mjs"), ti = path.join(app, "test/.가상서버_index.mjs");
fs.writeFileSync(tl, fix(fs.readFileSync(path.join(app, "src/live.js"), "utf8")));
fs.writeFileSync(ti, fix(fs.readFileSync(path.join(app, "src/index.js"), "utf8")));

const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 가짜 모델: 말로 찾기만 흉내(첫 번째는 조건 뽑기, 두 번째는 도구 결과의 숫자로 까닭 한 문장), 나머지는 오류 → 서버가 정해진 문장으로
// 가짜 오늘 밤 조사(#98): 검색 3번(검색어·출처 제목) 뒤 save_events, 블록마다 WAIT/2초 걸림, 주소는 모두 example.kr(가짜)
const kday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const scanBlocks = () => {
  const d = kday(), r = (id, xs) => ({ type: "web_search_tool_result", tool_use_id: id, content: xs.map(([title, u]) => ({ type: "web_search_result", title, url: "https://" + u })) });
  return [
    { type: "server_tool_use", id: "s1", name: "web_search", input: { query: `서울 ${d.slice(5).replace("-", "월 ")}일 저녁 공연 축제` } },
    r("s1", [["연말 서울 거리 행사 일정 모음", "news.example.kr/a1"], ["이번 주 서울 공연 안내", "ticket.example.kr/b2"], ["주말 축제 지도", "map.example.kr/c3"]]),
    { type: "server_tool_use", id: "s2", name: "web_search", input: { query: "을지로 연말 행사 이번 주" } },
    r("s2", [["을지로 골목 빛 축제 개막", "news.example.kr/a4"], ["중구 연말 문화 행사", "gu.example.kr/d5"]]),
    { type: "server_tool_use", id: "s3", name: "web_search", input: { query: "잠실 공연 이번 주 저녁" } },
    r("s3", [["잠실 실내 공연장 이번 주 일정", "ticket.example.kr/b6"]]),
    { type: "tool_use", id: "t9", name: "save_events", input: { events: [
      { area: "종로·을지로", date: d, start: "19:00", name: "을지로 골목 빛 축제(가상)", venue: "을지로3가", kind: "축제", size: "큰", url: "https://news.example.kr/a4" },
      { area: "잠실", date: d, start: "19:30", name: "잠실 실내 공연(가상)", venue: "잠실 실내체육관", kind: "공연", size: "중간", url: "https://ticket.example.kr/b6" },
    ] } },
  ];
};
const scanMsg = (content) => ({ model: "claude-opus-5-5", stop_reason: "tool_use", content, usage: { input_tokens: 60000, output_tokens: 1500, server_tool_use: { web_search_requests: 3 } } });
globalThis.__FakeAnthropic = class { constructor() { this.beta = { messages: { stream: (req) => {
  if (!req.tools || !req.tools.some((t) => t.name === "save_events")) throw new Error("가상 서버: 흘려 받기는 오늘 밤 조사만 흉내");
  const on = {}, bs = scanBlocks();
  const fin = (async () => { await sleep(200); for (const b of bs) { await sleep(WAIT / 2); for (const f of on.contentBlock || []) f(b); } return scanMsg(bs); })();
  return { on(ev, f) { (on[ev] ||= []).push(f); return this; }, finalMessage: () => fin };
}, create: async (req) => {
  if (req.tools && req.tools.some((t) => t.name === "save_events")) { await sleep(WAIT); return scanMsg(scanBlocks()); }
  await sleep(WAIT);
  const usage = { input_tokens: 2300, output_tokens: 120 };
  if (!req.tools || req.tools[0]?.name !== "find_course") throw new Error("가상 서버: 말로 찾기만 흉내");
  const last = req.messages[req.messages.length - 1];
  if (typeof last.content === "string") {
    const q = last.content, n = +(q.match(/(\d+)\s*명/) || [])[1] || (/넷/.test(q) ? 4 : /셋/.test(q) ? 3 : /둘/.test(q) ? 2 : 0);
    return { model: "claude-opus-5-5", usage, stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "find_course",
      input: { people: n, menu: /한식|국밥/.test(q) ? "한식" : "", budget: /2만/.test(q) ? 20000 : 0, quiet: /조용|안 붐/.test(q), soup: /국물|국밥/.test(q), mild: /안 매운/.test(q) } }] };
  }
  const f = JSON.parse(last.content[0].content), c = f.코스[0];
  const text = c ? `1차는 ${c.메뉴} ${c.가격}, 역에서 걸어서 ${c.역에서_걸어서}이고 빈자리가 ${c.빈자리}라 바로 앉을 수 있어요.` : "조건에 맞는 곳이 없어 예산을 조금 올려 보세요.";
  return { model: "claude-opus-5-5", usage, stop_reason: "end_turn", content: [{ type: "text", text }] };
} } }; } };

const { LiveCore } = await import(tl);
const W = (await import(ti)).default;
fs.unlinkSync(tl); fs.unlinkSync(ti);
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
const cores = {};
const core = (n) => (cores[n] ||= new LiveCore(mk(), () => Date.now()));
const LIVE = { getByName: (n) => { const c = core(n); return { call: async (name, ip, b) => c.call(name, ip, b), gate: async () => true, aiTake: async (...a) => c.aiTake(...a), aiUse: async (...a) => c.aiUse(...a), aiUseGet: async () => c.aiUseGet(),
  saveScan: async (...a) => c.scanSave(...a), scanHas: async (...a) => c.scanHas(...a), scanNowTake: async (...a) => c.scanNowTake(...a), scanNowPut: async (...a) => c.scanNowPut(...a) }; } };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4" };
// 정적 파일: Cloudflare 기본(html_handling auto-trailing-slash)처럼 /start → start.html, 폴더 → index.html
const ASSETS = { fetch: async (req) => {
  const p = decodeURIComponent(new URL(req.url).pathname);
  for (const c of [p, p + ".html", path.join(p, "index.html")]) {
    const f = path.join(pub, c);
    if (f.startsWith(pub) && fs.existsSync(f) && fs.statSync(f).isFile()) return new Response(req.method === "HEAD" ? null : fs.readFileSync(f), { headers: { "content-type": TYPES[path.extname(f)] || "application/octet-stream" } });
  }
  return new Response("없음", { status: 404 });
} };
const OFF = process.argv[4] === "off";
const env = { ...(OFF ? {} : { CLAUDE_API_KEY: "가짜" }), MODEL: "claude-opus-5-5", EFFORT: "low", AI_OFF: "0", LIVE, ASSETS };

http.createServer(async (rq, rs) => {
  const chunks = []; for await (const c of rq) chunks.push(c);
  const req = new Request(`http://127.0.0.1:${PORT}${rq.url}`, { method: rq.method, headers: { ...rq.headers, "cf-connecting-ip": "127.0.0.1" }, body: ["GET", "HEAD"].includes(rq.method) ? undefined : Buffer.concat(chunks) });
  let res;
  try { res = await W.fetch(req, env, { waitUntil: () => {} }); } catch (e) { res = new Response("서버 오류 " + e.message, { status: 500 }); }
  rs.writeHead(res.status, Object.fromEntries(res.headers));
  if (res.body) for await (const c of res.body) rs.write(c);
  rs.end();
}).listen(PORT, "127.0.0.1", () => console.log(`가상 서버: http://127.0.0.1:${PORT} (${OFF ? "Claude 꺼짐" : `가짜 모델 ${WAIT / 1000}초`}, 실제 API 부름 0번)`));
