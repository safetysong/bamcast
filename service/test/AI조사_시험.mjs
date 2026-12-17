// AI 오늘 밤 조사(src/scan.js)와 공용 저장소 넣기·읽기(scanSave·scanGet) 시험
// 실제 Claude API는 부르지 않음(기획자 지시): 웹 검색 응답 모양을 흉내 낸 가짜 클라이언트를 끼움
// 실행: node test/AI조사_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const S = await import("../src/scan.js");
const J = (p) => `import ${p[0]} from "${p[1]}" with { type: "json" };`;
const src = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', J(["SHAPE", "../src/shape.json"]))
  .replace('import AHEAD from "./ahead.json";', J(["AHEAD", "../src/ahead.json"]));
const tmp = path.join(dir, ".live_AI조사_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 400)); } };

// 1 조사 칸(한국 시각 12시·17시 첫 10분만)
const kst = (s) => Date.parse(s + ":00+09:00");
let sl = S.slotOf(kst("2026-12-15T12:03"));
ok("12시 3분은 12시 칸", sl && sl.day === "2026-12-15" && sl.slot === "12" && sl.t === "2026-12-15 12:03", sl);
ok("17시 9분은 17시 칸", S.slotOf(kst("2026-12-15T17:09"))?.slot === "17");
ok("12시 10분·16시 59분·새벽은 칸 아님", S.slotOf(kst("2026-12-15T12:10")) === null && S.slotOf(kst("2026-12-15T16:59")) === null && S.slotOf(kst("2026-12-16T03:00")) === null);
ok("달·해 넘김", S.dayPlus("2026-12-30", 3) === "2027-01-02" && S.dayPlus("x", 1) === null);
ok("번화가 10곳", S.AREAS.length === 10 && S.AREAS.includes("종로·을지로"));
ok("지시문에 날짜 범위·요일", S.scanPrompt("2026-12-18").includes("2026-12-18(금요일)") && S.scanPrompt("2026-12-18").includes("2026-12-21"));
ok("저장 도구는 엄격 모양", S.SAVE_TOOL.strict === true && S.SAVE_TOOL.input_schema.properties.events.items.additionalProperties === false);

// 2 행사 고르기(규칙에 맞는 것만)
const good = { area: "종로·을지로", date: "2026-12-18", start: "19:30", name: "을지로 연말 골목 축제", venue: "을지로3가", kind: "축제", size: "중간", url: "https://news.example.kr/a1" };
const seen = new Set(["https://news.example.kr/a1", "https://ticket.example.kr/b2"]);
let ev = S.cleanEvents([
  good,
  { ...good }, // 같은 행사 두 번
  { ...good, area: "부산 서면" }, // 없는 번화가
  { ...good, date: "2026-12-14" }, // 범위 앞
  { ...good, date: "2026-12-22", name: "범위 뒤" },
  { ...good, url: "http://news.example.kr/a1", name: "http 출처" },
  { ...good, url: "https://made.up/zz", name: "검색 결과에 없던 주소" },
  { area: "잠실", date: "2026-12-19", start: "25:00", name: "<b>잠실 콘서트</b>", venue: "잠실 실내체육관", kind: "엉뚱", size: "아주 큰", url: "https://ticket.example.kr/b2" },
  null, "x",
], "2026-12-18", seen);
ok("규칙에 맞는 두 건만", ev.length === 2, ev);
ok("검색 결과 주소 대조 표시", ev.every((e) => e.checked === true), ev);
ok("이상한 시각은 빈칸, 꺾쇠 지움, 종류·크기는 정한 값으로", ev[1].start === "" && ev[1].name === "b잠실 콘서트/b" && ev[1].kind === "기타" && ev[1].size === "작은", ev[1]);
ok("날짜·시각 순", ev[0].date === "2026-12-18" && ev[1].date === "2026-12-19");
let ev2 = S.cleanEvents([{ ...good, url: "https://made.up/zz" }], "2026-12-18", new Set());
ok("검색 결과 모양을 못 읽으면 대조 없이 넣되 checked:false", ev2.length === 1 && ev2[0].checked === false, ev2);
ok("목록이 아니면 빈 목록", S.cleanEvents(null, "2026-12-18", seen).length === 0 && S.cleanEvents({}, "2026-12-18", seen).length === 0);

// 3 Claude 한 번(가짜): 검색 → 잠시 멈춤(pause_turn) → 이어서 저장 도구
const SEARCH = [
  { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "을지로 12월 18일 행사" } },
  { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://news.example.kr/a1", title: "을지로 축제" }, { type: "web_search_result", url: "https://ticket.example.kr/b2", title: "잠실 공연" }] },
];
const SAVE = (events) => ({ type: "tool_use", id: "u1", name: "save_events", input: { events } });
const fake = (answers) => { const log = []; return { log, beta: { messages: { create: async (req) => { log.push(structuredClone(req)); const a = answers.shift(); if (a instanceof Error) throw a; return a; } } } }; };
let c = fake([
  { stop_reason: "pause_turn", content: SEARCH },
  { stop_reason: "tool_use", content: [{ type: "text", text: "찾았어요" }, SAVE([good, { ...good, name: "지어낸 행사", url: "https://made.up/zz" }])] },
]);
let r = await S.runScan(c, { model: "claude-opus-5-5", max_tokens: 6000 }, "2026-12-18");
ok("멈춤 뒤 이어서 저장, 지어낸 주소는 뺌", r.events && r.events.length === 1 && r.events[0].name === good.name && r.searches === 1, r);
ok("도구 둘(웹 검색 서버 도구 + 저장 도구)", c.log[0].tools.length === 2 && c.log[0].tools[0].type === "web_search_20260209" && c.log[0].tools[0].max_uses === S.MAX_SEARCH && c.log[0].tools[1].name === "save_events", c.log[0].tools);
ok("이어 부를 때 앞 답을 assistant로 붙임(새 user 말 없음)", c.log[1].messages.length === 2 && c.log[1].messages[1].role === "assistant" && c.log[1].messages[1].content.length === 2, c.log[1].messages);
ok("시스템 글에 번화가·출처 규칙", c.log[0].system.includes("종로·을지로") && c.log[0].system.includes("url"));
c = fake([{ stop_reason: "refusal", content: [] }]);
ok("거절이면 까닭만", (await S.runScan(c, {}, "2026-12-18")).why === "조사를 거절함");
c = fake([{ stop_reason: "end_turn", content: [{ type: "text", text: "없어요" }] }]);
ok("저장 도구를 안 부르면 까닭만", (await S.runScan(c, {}, "2026-12-18")).why === "저장 도구를 부르지 않음");
c = fake([{ stop_reason: "max_tokens", content: [SAVE([good])] }]);
ok("잘린 답은 넣지 않음", (await S.runScan(c, {}, "2026-12-18")).why === "답이 잘림");
c = fake([{ stop_reason: "pause_turn", content: [] }, { stop_reason: "pause_turn", content: [] }, { stop_reason: "pause_turn", content: [] }, { stop_reason: "pause_turn", content: [] }]);
ok("멈춤이 4번 넘게 이어지면 그만", (await S.runScan(c, {}, "2026-12-18")).why === "조사가 끝나지 않음" && c.log.length === 4);
c = fake([{ stop_reason: "tool_use", content: [SAVE([])] }]);
r = await S.runScan(c, {}, "2026-12-18");
ok("찾은 게 없으면 빈 목록(실패 아님)", Array.isArray(r.events) && r.events.length === 0, r);

// 4 공용 저장소 넣기·읽기
const db = new DatabaseSync(":memory:");
const sql = { exec: (q, ...v) => { const st = db.prepare(q); return /^\s*(SELECT|PRAGMA)/i.test(q) ? st.all(...v) : (st.run(...v), []); } };
let now = kst("2026-12-18T12:05");
const core = new LiveCore(sql, () => now);
ok("처음엔 없음", core.scanHas("2026-12-18", "12") === false && core.scanGet({ day: "2026-12-18" }).saved === null);
ok("12시 칸 넣기", core.scanSave("2026-12-18", "12", "2026-12-18 12:05", { events: [ev[0]], searches: 3 }) === 1 && core.scanHas("2026-12-18", "12"));
let g = core.scanGet({ day: "2026-12-18" });
ok("12시 칸 읽기", g.saved && g.saved.slot === "12" && g.saved.events.length === 1 && g.saved.searches === 3 && g.saved.t === "2026-12-18 12:05", g);
core.scanSave("2026-12-18", "17", "2026-12-18 17:04", { events: ev, searches: 5 });
g = core.scanGet({ day: "2026-12-18" });
ok("17시 칸이 있으면 17시를 읽음", g.saved.slot === "17" && g.saved.events.length === 2, g);
ok("실패는 넣지 않고 까닭만", core.scanSave("2026-12-19", "12", "2026-12-19 12:01", { why: "AI 조사 실패" }) === 0 && core.get("scanBad").includes("AI 조사 실패") && !core.scanHas("2026-12-19", "12"));
ok("이상한 칸·날짜는 안 넣음", core.scanSave("2026-12-19", "13", "t", { events: [] }) === 0 && core.scanSave("12/19", "12", "t", { events: [] }) === 0);
ok("읽기 길로 부름(scanGet)", core.call("scanGet", "1.1.1.1", { day: "2026-12-18" }).saved?.slot === "17");
ok("밖에서 넣는 길 없음(scanSave는 call로 못 부름)", core.call("scanSave", "1.1.1.1", { day: "2026-12-18" }).status === 404);
now = kst("2027-01-20T12:00");
core.scanSave("2027-01-20", "12", "2027-01-20 12:00", { events: [] });
ok("30일 지난 것 지움", core.scanGet({ day: "2026-12-18" }).saved === null && core.scanHas("2027-01-20", "12"));

// 5 화면에 줄 판
const pre = { t: "2026-12-14 23:40", by: "Claude Code 웹 검색 도구", events: [{ ...good, date: "2026-12-16" }, { ...good, date: "2026-12-20", name: "멀리" }], effect: { 큰: { chg: 12, n: 30 } } };
let v = S.scanView("2026-12-15", null, pre);
ok("서버 판이 없으면 미리 찾아 둔 판에서 그 날부터 사흘", v.src === "pre" && v.events.filter((e) => !e.here).length === 1 && v.events.some((e) => e.here && e.date === "2026-12-18") && v.to === "2026-12-18" && v.by && v.effect.큰.chg === 12, v);
v = S.scanView("2026-12-15", { t: "2026-12-15 12:04", events: [], searches: 4 }, pre);
ok("서버 판이 있으면 그것(빈 목록이어도)", v.src === "server" && v.events.filter((e) => !e.here).length === 0 && v.searches === 4, v);
ok("둘 다 없으면 none", S.scanView("2027-03-01", null, pre).src === "none" && S.scanView("2027-03-01", null, null).events.length === 0);
ok("미리 찾아 둔 판 모양", S.SCAN_PRE && Array.isArray(S.SCAN_PRE.events));

// 6 진행판 「지금 찾기」(#98): 단계 줄·흘려 받기·누른 때 칸·10분 잠금
const steps = [];
S.stepOf({ type: "server_tool_use", name: "web_search", input: { query: "을지로 <b>연말</b> 행사" } }, (e, d) => steps.push([e, d]));
S.stepOf({ type: "web_search_tool_result", content: [1, 2, 3, 4].map((i) => ({ type: "web_search_result", title: "기사 " + i, url: `https://www.news${i}.example.kr/x` })) }, (e, d) => steps.push([e, d]));
S.stepOf({ type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "unavailable" } }, (e, d) => steps.push([e, d]));
S.stepOf({ type: "text", text: "x" }, (e, d) => steps.push([e, d]));
ok("검색어 줄(꺾쇠 뺌)", steps[0][0] === "search" && steps[0][1].q === "을지로 b연말/b 행사", steps[0]);
ok("출처 줄: 수·앞 3개·사이트만(www 뺌)", steps[1][0] === "found" && steps[1][1].n === 4 && steps[1][1].top.length === 3 && steps[1][1].top[0].host === "news1.example.kr" && !JSON.stringify(steps[1]).includes("https"), steps[1]);
ok("검색 오류는 출처 0곳, 글 블록은 줄 없음", steps[2][1].n === 0 && steps.length === 3, steps);
// 흘려 받기 가짜: 블록마다 contentBlock, 끝에 finalMessage
const blocks = [{ type: "server_tool_use", id: "s1", name: "web_search", input: { query: "성수 공연" } }, { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", title: "성수 공연", url: "https://news.example.kr/a1" }] }, { type: "tool_use", id: "t1", name: "save_events", input: { events: [{ ...good, date: "2026-12-18", area: "성수" }] } }];
const fakeStream = { beta: { messages: { create: async () => { throw new Error("흘려 받기가 있으면 create를 안 씀"); }, stream: () => { const on = {}; const fin = (async () => { await null; for (const b of blocks) for (const f of on.contentBlock || []) f(b); return { stop_reason: "tool_use", content: blocks }; })(); return { on(e, f) { (on[e] ||= []).push(f); return this; }, finalMessage: () => fin }; } } } };
const got = [];
const rs = await S.runScan(fakeStream, {}, "2026-12-18", (e, d) => got.push(e));
ok("흘려 받으며 조사: 검색·출처 줄, 행사 저장", got.join() === "search,found" && rs.events && rs.events.length === 1 && rs.searches === 1, { got, rs });
const rs2 = await S.runScan({ beta: { messages: { create: async () => ({ stop_reason: "tool_use", content: blocks }) } } }, {}, "2026-12-18", (e) => got.push("c:" + e));
ok("흘려 받기가 없으면 응답마다 모아서 줄", got.slice(2).join() === "c:search,c:found" && rs2.events.length === 1, got);
const db2 = new DatabaseSync(":memory:");
const c2 = new LiveCore({ exec: (q, ...v) => { const st = db2.prepare(q); return /^\s*(SELECT|PRAGMA)/i.test(q) ? st.all(...v) : (st.run(...v), []); } }, () => now);
now = kst("2026-12-18T09:05");
c2.scanSave("2026-12-18", "17", "2026-12-17 17:00", { events: [], searches: 1 });
ok("누른 때 칸 HHMM 넣기", c2.scanSave("2026-12-18", "0905", "2026-12-18 09:05", { events: [ev[0]], searches: 2 }) === 1);
c2.scanSave("2026-12-18", "12", "2026-12-18 12:03", { events: ev, searches: 4 });
ok("「12」가 「0905」보다 뒤", c2.scanGet({ day: "2026-12-18" }).saved.slot === "17");
const c3 = new LiveCore({ exec: (q, ...v) => { const st = db2.prepare(q); return /^\s*(SELECT|PRAGMA)/i.test(q) ? st.all(...v) : (st.run(...v), []); } }, () => now);
db2.exec("DELETE FROM scan");
c3.scanSave("2026-12-18", "12", "x", { events: [], searches: 1 }); c3.scanSave("2026-12-18", "1205", "y", { events: ev, searches: 2 });
ok("1205가 12보다 뒤, 1705가 17보다 뒤", c3.scanGet({ day: "2026-12-18" }).saved.slot === "1205" && (c3.scanSave("2026-12-18", "17", "z", { events: [] }), c3.scanSave("2026-12-18", "1705", "w", { events: [] }), c3.scanGet({ day: "2026-12-18" }).saved.slot === "1705"));
ok("이상한 HHMM은 안 넣음", c3.scanSave("2026-12-18", "2460", "t", { events: [] }) === 0 && c3.scanSave("2026-12-18", "9:05", "t", { events: [] }) === 0);
const T0 = Date.parse("2026-12-18T00:00:00Z");
ok("AI 꺼짐·기록 없음이면 off", c3.scanNowTake(T0, false).off === true);
ok("처음 누름은 go", c3.scanNowTake(T0, true).go === true);
ok("찾는 중 다른 방이 누르면 busy", c3.scanNowTake(T0 + 30e3, true).busy === true);
ok("기록 넣기", c3.scanNowPut({ at: T0, t: "09:00", steps: [{ e: "search", d: { q: "a" } }], done: { n: 1 } }) === 1);
ok("10분 안은 다시 보기", c3.scanNowTake(T0 + 9 * 60e3, true).replay?.done.n === 1);
ok("AI가 꺼져도 기록이 있으면 다시 보기", c3.scanNowTake(T0 + 60e3, false).replay?.t === "09:00");
ok("10분 지나면 다시 go", c3.scanNowTake(T0 + 10 * 60e3 + 1, true).go === true);
c3.scanNowPut({ at: T0 + 20 * 60e3, t: "09:20", steps: [], done: { why: "AI 조사 실패" }, why: "AI 조사 실패" });
ok("실패 기록은 1분 안엔 다시 보기, 1분 뒤엔 새로 찾기", c3.scanNowTake(T0 + 20 * 60e3 + 30e3, true).replay && c3.scanNowTake(T0 + 21 * 60e3 + 1, true).go === true);
ok("관리자 열쇠 확인: 방이 아니면 거짓", c3.call("adminOk", "1.1.1.1", { admin: "x" }).ok === false);
ok("밖에서 기록 넣는 길 없음", c3.call("scanNowPut", "1.1.1.1", {}).status === 404 && c3.call("scanNowTake", "1.1.1.1", {}).status === 404);

console.log(fail ? `AI 조사 시험: 통과 ${pass}, 실패 ${fail}` : `모두 통과(${pass}개, 실제 Claude API 부름 0번)`);
process.exit(fail ? 1 : 0);
