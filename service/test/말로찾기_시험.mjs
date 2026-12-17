// 말로 찾기(/api/ask) 시험: 실제 Claude API를 부르지 않고 가짜 모델과 node:sqlite 저장소로 돌림(기획자 12/02 지시)
//   AI가 find_course 도구로 인원·메뉴·예산을 뽑음 → 코스는 서버 규칙(public/app/course.js) → AI가 고른 까닭 한 줄(숫자는 사실 칸에 있는 것만)
//   AI 꺼짐·거절·오류·도구 안 부름이면 규칙으로 뽑고 까닭은 비움(화면은 정해진 문장)
// 실행: node test/말로찾기_시험.mjs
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
const tl = path.join(dir, ".말로찾기_live.mjs"), ti = path.join(dir, ".말로찾기_index.mjs");
fs.writeFileSync(tl, liveSrc); fs.writeFileSync(ti, idxSrc);

const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
const log = []; let mode = "ok", fakeIn = null, fakeWhy = null;
globalThis.__FakeAnthropic = class { constructor(o) { this.key = o.apiKey; this.beta = { messages: { create: async (req) => {
  log.push(JSON.parse(JSON.stringify(req)));
  if (mode === "error") throw new Error("가짜 오류");
  if (mode === "refusal") return { stop_reason: "refusal", content: [] };
  const last = req.messages[req.messages.length - 1];
  if (typeof last.content === "string") {
    if (mode === "notool") return { stop_reason: "end_turn", content: [{ type: "text", text: "도구 없이 답함" }] };
    return { stop_reason: "tool_use", content: [{ type: "tool_use", id: "a1", name: "find_course", input: fakeIn }] };
  }
  const facts = JSON.parse(last.content[0].content);
  return { stop_reason: "end_turn", content: [{ type: "text", text: fakeWhy ? fakeWhy(facts) : "가짜 까닭" }] };
} } }; } };

const { LiveCore } = await import(tl);
const M = await import(ti), W = M.default;
fs.unlinkSync(tl); fs.unlinkSync(ti);
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z");
const cores = { live: new LiveCore(mk(), () => t) };
const LIVE = { getByName: (n) => { if (!cores[n]) cores[n] = new LiveCore(mk(), () => t); const c = cores[n]; return { call: async (name, ip, b) => c.call(name, ip, b), gate: async () => true, aiTake: async (...a) => c.aiTake(...a) }; } };
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", LIVE, ASSETS: { fetch: () => new Response("x") } };
const off = { ...env, AI_OFF: "1" };
let ipN = 0;
const ask = (b, e = env, room = "") => W.fetch(new Request("https://x/api/ask" + (room ? "?r=" + room : ""), { method: "POST", body: JSON.stringify(b), headers: { "cf-connecting-ip": "7.7.7." + (ipN++ % 200) } }), e)
  .then(async (r) => ({ status: r.status, ...(await r.json()) }));
let fail = 0, pass = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log("실패 " + n + " → " + JSON.stringify(d).slice(0, 400)); } };

// 1) 태국어, AI가 4명·한식·1인 3만 원을 뽑음 → 규칙 코스 → 까닭(사실 칸 숫자만)
fakeIn = { people: 4, menu: "한식", budget: 30000 };
fakeWhy = (f) => `ร้านที่ 1 มีส่วนลด ${f.코스[0].지금_할인.match(/\d+/g)[2]} วอน เดิน ${parseInt(f.코스[0].역에서_걸어서)} นาที`;
let r = await ask({ q: "4 คน อาหารเกาหลี ไม่เกินคนละ 30,000 วอน", lang: "th", people: 2 });
ok("태국어: 4명·한식·3만 원", r.status === 200 && r.people === 4 && r.menu === "한식" && r.budget === 30000 && r.ai === true && !r.fallback, r);
ok("태국어: 코스 1차 한식·빈자리 4 이상·3만 원 안, 2차 다른 메뉴", r.pick.length === 2 && ["da", "ra", "ba"].includes(r.pick[0]) && !["da", "ra", "ba", "ka"].includes(r.pick[1]), r.pick);
ok("태국어: 1차는 여유·할인 중·가까운 우기식당(ba)", r.pick[0] === "ba", r.pick);
ok("태국어: 까닭이 그대로 옴(숫자 2000·3은 사실 칸에 있음)", r.why === "ร้านที่ 1 มีส่วนลด 2000 วอน เดิน 3 นาที", r.why);
const req0 = log[0], tool = req0.tools[0];
ok("부름: 도구 strict·여섯 칸 필수·추가 칸 없음", tool.name === "find_course" && tool.strict === true && tool.input_schema.required.join() === "people,menu,budget,quiet,soup,mild" && tool.input_schema.additionalProperties === false, tool.input_schema);
ok("부름: 메뉴 목록은 골목 가게 메뉴만(큰길에만 있는 중식 없음)", tool.input_schema.properties.menu.enum.join() === ",고기·구이,한식,이자카야,치킨·호프,카페,양식,분식", tool.input_schema.properties.menu.enum);
ok("부름: 시스템 글에 손님 언어 태국어·지금 22:00·인원 칸 2명", /손님 언어: ภาษาไทย/.test(req0.system) && /지금 22:00, 손님 앱 인원 칸 2명/.test(req0.system), req0.system.slice(-120));
ok("부름: 모델·노력 설정 그대로", req0.model === "claude-opus-5-5" && req0.output_config.effort === "low", req0.model);
const res1 = JSON.parse(log[1].messages[2].content[0].content);
// 대표 메뉴(숙성회 모둠 등)는 넣되 가게 이름(우기식당 을지로점 등)은 없음
const NAMES = JSON.parse(fs.readFileSync(path.join(dir, "../public/shops.json"), "utf8")).shops.map((s) => s.name);
ok("사실 칸: 가게 이름 없음", !NAMES.some((n) => JSON.stringify(res1).includes(n)), res1.코스);
ok("사실 칸: 대표 메뉴·국물·매운 정도", res1.코스[0].대표_메뉴 === "숙성회 모둠" && res1.코스[0].국물 === "없음" && res1.코스[0].매운_정도 === "안 매움", res1.코스[0]);
ok("알아들은 것: AI가 뽑은 인원·메뉴·예산", JSON.stringify(r.heard) === JSON.stringify(["people", "menu", "budget"]), r.heard);
// 맞는 가게 수: 22시에 1시간 넘게 여는 골목 한식집은 우기식당·대동옥 을지로본점(#121 가게 넓히기, 명품 을지순대국·충무로뚝배기 22:00 닫음)
ok("사실 칸: 다음 시각 23:00 동네 예보·맞는 가게 수 2곳", /^23:00 평소보다 [+-]?\d+%/.test(res1.다음_시각_동네_예보) && res1.조건에_맞는_가게 === "2곳", res1);
ok("사실 칸: 1차 할인 「결제 금액의 20% 할인(1인 최대 2000원)」", res1.코스[0].지금_할인 === "결제 금액의 20% 할인(1인 최대 2000원)", res1.코스[0]);

// 2) 같은 말·같은 상태는 저장해 둔 답(모델을 다시 안 부름)
let n0 = log.length;
r = await ask({ q: "4 คน อาหารเกาหลี ไม่เกินคนละ 30,000 วอน", lang: "th", people: 2 });
ok("저장: 같은 말은 모델을 안 부르고 같은 답", log.length === n0 && r.cached === true && r.why && r.pick[0] === "ba", r);
r = await ask({ q: "4 คน อาหารเกาหลี ไม่เกินคนละ 30,000 วอน", lang: "en", people: 2 });
ok("저장: 언어가 다르면 새로 부름", log.length === n0 + 2 && !r.cached, r);

// 3) 숫자 지킴이: 사실 칸에 없는 숫자(대기 7분)가 있으면 까닭을 버림
fakeWhy = () => "1차는 대기 9분이라 빨리 앉아요"; // 사실 칸에 없는 숫자(#121 뒤 2차 빈자리 7석이 생겨 7은 있음)
r = await ask({ q: "한식 넷이서 숫자시험", lang: "ko", people: 2 });
ok("지킴이: 없는 숫자면 까닭 null, 조건·코스는 그대로", r.why === null && r.ai === true && r.people === 4 && r.pick[0] === "ba", r);
fakeWhy = () => "「1차는 사장님이 여유를 눌렀고 지금 1인 2,000원 할인 — 걸어서 3분이에요」";
r = await ask({ q: "한식 넷이서 쉼표시험", lang: "ko", people: 2 });
ok("지킴이: 2,000은 2000으로 봄, 따옴표 떼고 대시는 쉼표로", r.why === "1차는 사장님이 여유를 눌렀고 지금 1인 2,000원 할인, 걸어서 3분이에요", r.why);
fakeWhy = () => "다음 시각 11시에도 동네가 평소 수준이고 1차는 1인 2천 원 할인이에요";
r = await ask({ q: "한식 넷이서 시각시험", lang: "ko", people: 2 });
ok("지킴이: 23시를 11시로, 2000을 2천으로 쓴 것은 통과", typeof r.why === "string" && r.why.startsWith("다음 시각 11시"), r.why);
fakeWhy = () => "첫째 줄\n둘째 줄 99";
r = await ask({ q: "한식 넷이서 줄시험", lang: "ko", people: 2 });
ok("지킴이: 첫 줄만 씀", r.why === "첫째 줄", r.why);

// 4) 모델이 이상한 값을 줘도 다듬음: 인원 0 → 폰 인원 칸, 예산 500 → 없음, 인원 30 → 10
fakeIn = { people: 0, menu: "카페", budget: 500 }; fakeWhy = () => "카페 시험";
r = await ask({ q: "커피 한잔 다듬기", lang: "ko", people: 3 });
ok("다듬기: 인원 0이면 폰 인원 칸(3), 예산 500은 없음(카페 섹터커피는 22:00에 닫아 코스 없음)", r.people === 3 && r.menu === "카페" && r.budget === 0 && r.pick.length === 0, r);
fakeIn = { people: 30, menu: "중식", budget: 20000 };
r = await ask({ q: "짜장면 30명 다듬기", lang: "ko", people: 2 });
ok("다듬기: 인원 30은 10, 목록 밖 메뉴는 아무거나", r.people === 10 && r.menu === "" && r.budget === 20000, r);
ok("다듬기: 10명 앉을 1차는 만선호프(빈자리 10, 여유), 2차는 무무", r.pick.join() === "cha,xad", r.pick);

// 5) 예산 때문에 빈 코스: 사실 칸에 「예산을 올리면」
fakeIn = { people: 2, menu: "한식", budget: 10000 }; fakeWhy = (f) => f.예산을_올리면 || "없음";
r = await ask({ q: "한식 1인 1만 원 힌트", lang: "ko", people: 2 });
ok("빈 코스: 코스 없음·예산 올리면 1인 20000원이면 1곳(22시 1차 한식집은 대동옥 14,000원·우기식당 23,000원)", r.pick.length === 0 && r.why === "1인 20000원이면 1곳", r);

// 6) 거절·오류·도구 안 부름 → 규칙으로 뽑기, 까닭 null, 저장 안 함
fakeIn = { people: 4, menu: "한식", budget: 30000 };
for (const m of ["refusal", "error", "notool"]) {
  mode = m;
  r = await ask({ q: "2 คน อาหารเกาหลี " + m, lang: "th", people: 4 });
  ok(m + ": 규칙으로 2명·한식, 까닭 null, ai false", r.fallback === true && r.ai === false && r.people === 2 && r.menu === "한식" && r.why === null && r.pick[0] === "ba", r);
}
mode = "ok";

// 7) AI 끔(AI_OFF=1): 모델을 안 부르고 규칙으로, 다섯 언어 흔한 말
n0 = log.length;
const G = [
  ["2 คน อาหารเกาหลี", 2, "한식", 0],
  ["4 of us, korean bbq under ₩30,000 each", 4, "고기·구이", 30000],
  ["4人で韓国料理、1人2万ウォンまで", 4, "한식", 20000],
  ["两个人 想吃烤肉 人均3万韩元", 2, "고기·구이", 30000],
  ["넷이서 모두 8만 원 한식", 4, "한식", 20000],
  ["1인 2만 원 한식", 3, "한식", 20000],
  ["혼자 치킨", 1, "치킨·호프", 0],
  ["coffee for two", 2, "카페", 0],
  ["이자카야 세 명 20000원", 3, "이자카야", 20000],
  ["떡볶이 먹을래", 3, "분식", 0], // #121 골목에 분식집(이모분식)이 생겨 분식
  ["4个人吃韩餐，人均2万", 4, "한식", 20000],
  ["3 個人 韓餐", 3, "한식", 0],
  // #64 직접 눌러 본 시험: 「만·천」 금액(1만5천원 → 1만, 8천원·만원 → 못 알아듣던 것), 술집은 이자카야
  ["1인 1만5천원", 3, "", 15000], ["1인 1만 5천 원", 3, "", 15000], ["1인 8천원", 3, "", 8000], ["1인 만원", 3, "", 10000],
  ["혼자 국밥 1인 8천원", 1, "", 8000], ["1인 8000원", 3, "", 8000], ["3만원", 3, "", 30000], ["1인 2.5만", 3, "", 25000],
  ["二人 8千ウォン", 2, "", 8000], ["그만 원래 한식", 3, "한식", 0], ["천천히 한식", 3, "한식", 0],
  ["4명 조용한 술집 1인 3만원", 4, "이자카야", 30000], ["술 한잔 둘이", 2, "이자카야", 0], ["a bar for two", 2, "이자카야", 0],
];
// 손님 화면 말로 찾기 칸의 예시 글(i18n.js askPh) 다섯 언어도 AI 없이 4명·한식으로 알아들음
const ph = JSON.parse(fs.readFileSync(path.join(dir, "../public/app/i18n.js"), "utf8").match(/askPh: (\[.*\]),/)[1]);
ok("예시 글 다섯 언어 읽음", ph.length === 5, ph);
for (const q of ph) G.push([q, 4, "한식", /3만|30,000|3万/.test(q) ? 30000 : 0]); // th 예시도 「คนละ 30,000 วอน」(#64, #118 22시엔 2만 원 한식이 닫아 3만 원으로)
for (const [q, p, m, b] of G) {
  r = await ask({ q, lang: "ko", people: 3 }, off);
  ok(`꺼짐 「${q}」 → ${p}명·${m || "아무거나"}·${b}`, r.fallback && r.reason === "AI 연결 전" && r.people === p && r.menu === m && r.budget === b && r.why === null, r);
}
ok("꺼짐: 모델을 한 번도 안 부름", log.length === n0, log.length - n0);
// #64: 못 맞춰 주는 말은 말없이 버리지 않음(30명 → 10명으로 찾고 over, 채식·할랄 → diet)
r = await ask({ q: "30명 회식 고기", lang: "ko", people: 3 }, off);
ok("「30명 회식 고기」: 10명으로 찾고 over 표시", r.people === 10 && r.over === true && r.menu === "고기·구이", r);
for (const q of ["vegetarian 2 people", "채식 둘이서", "มังสวิรัติ 2 คน", "ハラール 2人", "素食 两个人"]) {
  r = await ask({ q, lang: "ko", people: 3 }, off);
  ok(`「${q}」: diet 표시(앱에 정보 없음을 알림)`, r.diet === true && r.people === 2, r);
}
r = await ask({ q: "넷이서 한식", lang: "ko", people: 3 }, off);
ok("보통 말은 over·diet 없음", r.over === false && r.diet === false, r);

// 8) 대역 시험(12/08)에서 무시됐던 말: 안 붐비는·국물·안 매운, 알아들은 것(heard)
const SH = JSON.parse(fs.readFileSync(path.join(dir, "../public/shops.json"), "utf8")).shops, sh = (id) => SH.find((s) => s.id === id);
const H = [
  ["둘이 안 붐비는 한식집", { people: 2, menu: "한식", quiet: true, soup: false, mild: false }, "people,menu,quiet"],
  ["2 people hot soup not spicy", { people: 2, quiet: false, soup: true, mild: true }, "people,soup,mild"],
  ["ซุปร้อน ไม่เผ็ด", { people: 3, soup: true, mild: true, quiet: false }, "soup,mild"],
  ["ร้านไม่แออัด อาหารเกาหลี", { people: 3, menu: "한식", quiet: true }, "menu,quiet"],
  ["辛くないスープ、静かな店", { soup: true, mild: true, quiet: true }, "quiet,soup,mild"],
  ["不辣的汤 人少一点", { soup: true, mild: true, quiet: true }, "quiet,soup,mild"],
  ["quiet place for 4, not crowded", { people: 4, quiet: true }, "people,quiet"],
  ["table for 5 please", { people: 5 }, "people"],
  ["for 20,000 won each, korean", { people: 3, budget: 20000, menu: "한식" }, "menu,budget"],
  ["매운 거 좋아", { mild: false, soup: false, quiet: false }, ""],
  ["떡볶이 먹을래", { menu: "분식" }, "menu"],
];
for (const [q, want, hw] of H) {
  r = await ask({ q, lang: "ko", people: 3 }, off);
  const bad = Object.entries(want).filter(([k, x]) => r[k] !== x);
  ok(`조건 「${q}」 → ${JSON.stringify(want)}`, r.status === 200 && !bad.length, { bad, r });
  ok(`알아들은 것 「${q}」 → [${hw}]`, (r.heard || []).join() === hw, r.heard);
  // 22시 국물 1차는 새벽까지 여는 유메오뎅(오뎅, #121 가게 넓히기), 명품 을지순대국·충무로뚝배기(22:00)·사랑방칼국수(21:40)는 닫음
  if (r.quiet) ok(`안 붐비는 「${q}」: 고른 곳 모두 「여유」`, r.pick.length && r.pick.every((id) => sh(id).status === "여유"), r.pick);
  if (r.soup) ok(`국물 「${q}」: 1차는 국물 가게(국물 아닌 1차를 대신 넣지 않음)`, r.pick.length && sh(r.pick[0]).soup === true, r.pick);
  if (r.mild) ok(`안 매운 「${q}」: 고른 곳 모두 안 매움`, r.pick.every((id) => !sh(id).spicy), r.pick);
}
r = await ask({ q: "2 people hot soup not spicy", lang: "en", people: 2 }, off);
ok("태국 손님 목표: 국물·안 매운 2명 → 22시 1차 유메오뎅(오뎅, 명품 을지순대국은 22:00 닫음), 조금 매운 충무로뚝배기는 없음", r.pick[0] === "xat" && !r.pick.includes("ra"), r.pick);
r = await ask({ q: "둘이 안 붐비는 한식집", lang: "ko", people: 2 }, off);
ok("민지 목표: 안 붐비는 한식 2명 → 1차 여유 한식(보통인 충무로뚝배기 아님)", ["ba", "da"].includes(r.pick[0]) && r.pick[0] !== "ra", r.pick);

// 9) AI가 quiet·soup·mild를 뽑으면 그대로, 옛 모양(세 칸만)이면 false
fakeIn = { people: 2, menu: "", budget: 0, quiet: true, soup: true, mild: true }; fakeWhy = (f) => JSON.stringify(f.조건);
r = await ask({ q: "two of us, calm place with warm soup, nothing spicy", lang: "en", people: 3 });
ok("AI 세 조건: heard·코스(22시 국물 1차는 유메오뎅)", r.ai === true && r.quiet && r.soup && r.mild && (r.heard || []).join() === "people,quiet,soup,mild" && r.pick[0] === "xat", r);
const lastFacts = JSON.parse(log[log.length - 1].messages[2].content[0].content);
ok("AI 세 조건: 사실 칸 조건에 붐빔·국물·매운맛", lastFacts.조건.붐빔 === "「여유」인 곳만" && lastFacts.조건.국물 === "1차는 국물 요리" && lastFacts.조건.매운맛 === "안 매운 곳만", lastFacts.조건);
fakeIn = { people: 2, menu: "한식", budget: 0 };
r = await ask({ q: "two korean old shape", lang: "en", people: 3 });
ok("AI 옛 모양: 세 조건 false", r.quiet === false && r.soup === false && r.mild === false && (r.heard || []).join() === "people,menu", r);

// 8) 막기: 빈 말 400, 안 연 방 404, 연 방은 그 방 판으로
ok("빈 말은 400", (await ask({ q: "  " })).status === 400);
ok("배열 몸은 400", (await W.fetch(new Request("https://x/api/ask", { method: "POST", body: "[1]" }), env)).status === 400);
ok("안 연 방은 404", (await ask({ q: "한식" }, off, "4321")).status === 404);
const room = cores.live && (await LIVE.getByName("r5555").call("claim", "a", { rm: true }));
const keyBa = room.keys.ba;
const st5 = await LIVE.getByName("r5555").call("shop", "a", { rm: true, id: "ba", key: keyBa, status: "만석", seats: 0, offer: 2000, hours: [21, 22, 23] });
ok("방: 우기식당 만석으로 바꿈", !st5.error, st5);
r = await ask({ q: "한식 둘이", lang: "ko", people: 2 }, off, "5555");
ok("방: 그 방에서 우기식당이 만석이면 한식 1차는 대동옥 을지로본점(그 방 판으로 고름)", r.status === 200 && r.pick[0] === "xar", r);
r = await ask({ q: "한식 둘이", lang: "ko", people: 2 }, off);
ok("기본 판은 그대로 우기식당(ba)", r.pick[0] === "ba", r);

// 9) 언어: 모르는 lang이면 말에서 짐작
fakeIn = { people: 2, menu: "", budget: 0 }; fakeWhy = () => "x";
await ask({ q: "二人で何でも", lang: "fr", people: 2 });
ok("언어: lang fr이면 말(일본어)에서 짐작", /손님 언어: 日本語/.test(log[log.length - 2].system), log[log.length - 2].system.slice(-80));

// 심사 고칠 것 4: 쿠폰이 다 떨어진 가게는 뒤로, 옆 골목 가게가 올라옴(손님 폰과 서버가 함께 쓰는 course.js)
{
  const { pickCourse } = await import("../public/app/course.js");
  const SHJ = JSON.parse(fs.readFileSync(path.join(dir, "../public/shops.json"), "utf8")).shops.filter((s) => s.street === "골목");
  const per = Object.fromEntries(SHJ.map((s) => [s.id, { left: 10 }]));
  // 22시엔 문 연 골목 한식집이 우기식당뿐이라(#118) 한식집이 여럿 연 21시로 봄(명품 을지순대국·충무로뚝배기 22:00 닫음)
  const dd = { clock: 21, fc: { h: [19, 20, 21, 22, 23, 0, 1, 2, 3] }, shops: SHJ, cp: { per } };
  const a = pickCourse(dd, { people: 4, menu: "한식" });
  per[a[0].id].left = 0;
  const b = pickCourse(dd, { people: 4, menu: "한식" });
  ok("쿠폰 0장 가게는 1차에서 빠지고 다른 골목 한식집이 올라옴", a[0] && b[0] && b[0].id !== a[0].id && b[0].menu === "한식" && b[0].street === "골목", [a.map((s) => s.name), b.map((s) => s.name)]);
}

console.log(`말로 찾기 시험: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
