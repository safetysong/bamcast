// 서울 생활인구 날마다 받기(src/spop.js)와 공용 저장소 넣기·읽기(spopSave·spopGet) 시험
// 실제 서울 API·배포한 곳은 부르지 않음: 응답은 누리집 OpenAPI 안내 표의 출력 칸(YMD·TT·H_DNG_CD·SPOP) 모양으로 만든 가짜
// 실행: node test/생활인구날마다_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const { parseSpop, fetchNight, nightsToFetch, collectSpop, SPOP_H, addDay } = await import("../src/spop.js");
const src = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', 'import AI from "../src/ai.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops.json";', 'import SHOPDATA from "../public/shops.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops_before.json";', 'import SHOPDATA from "../public/shops_before.json" with { type: "json" };')
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', 'import SHAPE from "../src/shape.json" with { type: "json" };')
  .replace('import AHEAD from "./ahead.json";', 'import AHEAD from "../src/ahead.json" with { type: "json" };');
const tmp = path.join(dir, ".live_생활인구_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);
const AI = JSON.parse(fs.readFileSync(path.join(dir, "../src/ai.json"), "utf8"));
const CODES = Object.values(AI.orgCodes).flat();

let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

// 가짜 서울 API: 공개된 날(last까지)만 답함, 값 = 동 순서 × 1000 + 시
const calls = [];
const fake = (last) => async (u) => {
  calls.push(u);
  const m = /Spop250mLocalResdDong\/1\/1000\/(\d{8})\/(\d\d)$/.exec(u);
  if (!m) return { ok: false, status: 400 };
  const ymd = m[1], tt = m[2];
  if (ymd > last.replace(/-/g, "")) return { ok: true, json: async () => ({ RESULT: { CODE: "INFO-200", MESSAGE: "해당하는 데이터가 없습니다." } }) };
  const row = [...CODES, "11110530"].map((c, i) => ({ YMD: ymd, TT: tt, H_DNG_CD: c, SPOP: String(i * 1000 + +tt + 0.4) }));
  return { ok: true, json: async () => ({ Spop250mLocalResdDong: { list_total_count: row.length, RESULT: { CODE: "INFO-000" }, row } }) };
};

// 1 응답 읽기
const one = { Spop250mLocalResdDong: { row: CODES.map((c, i) => ({ H_DNG_CD: c, SPOP: String(100 + i) })) } };
let p = parseSpop(one, CODES);
ok("19개 동을 모두 읽음", p && Object.keys(p).length === 19 && p[CODES[0]] === 100, p);
ok("10자리 동 코드·숫자·쉼표도 읽음", (() => { const x = parseSpop({ Spop250mLocalResdDong: { row: CODES.map((c, i) => ({ H_DNG_CD: i % 2 ? Number(c + "00") : c, SPOP: i % 3 ? 1234.5 : "1,234.5" })) } }, CODES); return x && Object.keys(x).length === new Set(CODES).size && x[CODES[0]] === 1234.5; })());
ok("동 하나라도 빠지면 null", parseSpop({ Spop250mLocalResdDong: { row: one.Spop250mLocalResdDong.row.slice(1) } }, CODES) === null);
ok("오류 답·빈 값은 null", parseSpop({ RESULT: { CODE: "INFO-200" } }, CODES) === null && parseSpop(null, CODES) === null && parseSpop({}, CODES) === null);
ok("이상한 숫자는 버림(그 동 빠짐 → null)", parseSpop({ Spop250mLocalResdDong: { row: CODES.map((c, i) => ({ H_DNG_CD: c, SPOP: i ? "10" : "많음" })) } }, CODES) === null);

// 2 밤 하나 받기: 19~23시는 그날, 0~3시는 다음 날
calls.length = 0;
let r = await fetchNight("키", "2026-12-11", CODES, fake("2026-12-13"));
ok("9번 물음", calls.length === 9, calls.length);
ok("19시는 그날, 새벽 0시는 다음 날", /20261211\/19$/.test(calls[0]) && /20261212\/00$/.test(calls[5]), calls);
ok("값 9개씩, 반올림", r.c && r.c[CODES[0]].length === 9 && r.c[CODES[0]][0] === 19 && r.c[CODES[1]][5] === 1000, r);
ok("키는 주소에만(인코딩), 결과에 없음", !JSON.stringify(r).includes("키"));
r = await fetchNight("키", "2026-12-13", CODES, fake("2026-12-13"));
ok("다음 날(새벽) 자료가 공개 전이면 못 받음 + 까닭", !r.c && /공개 전/.test(r.why), r);
ok("공개 전 까닭에 날·시각이 남음", /INFO-200 20261214\/00/.test(r.why), r);
r = await fetchNight("키", "2026-12-11", CODES, async () => ({ ok: true, json: async () => ({ RESULT: { CODE: "INFO-100", MESSAGE: "인증키가 유효하지 않습니다." } }) }));
ok("맨 위 오류 번호는 따로(공개 전과 섞지 않음)", !r.c && r.why === "서울시 답 INFO-100 20261211/19", r);
r = await fetchNight("키", "2026-12-11", CODES, async () => ({ ok: true, json: async () => ({ Spop250mLocalResdDong: { RESULT: { CODE: "INFO-000" }, row: [{ H_DNG_CD: "1", SPOP: "1" }] } }) }));
ok("모양이 다르면 줄 수·맞은 동 수가 남음", !r.c && /^모양이 다름\(줄 1 동 0\/\d+ 예 1·string/.test(r.why) && / 20261211\/19$/.test(r.why) && r.why.length <= 60, r);
r = await fetchNight("키", "2026-12-11", CODES, async () => ({ ok: false, status: 500 }));
ok("서버 오류는 까닭만", !r.c && r.why === "응답 500", r);
r = await fetchNight("키", "2026-12-11", CODES, async () => { throw new Error("x"); });
ok("연결 실패는 까닭만", !r.c && r.why === "연결 실패", r);

// 3 받을 밤 고르기
ok("오늘 12/17: 5일 앞 밤(12/12)부터 최근 먼저", nightsToFetch("2026-12-17", new Set(), null, 2).join() === "2026-12-12,2026-12-11");
ok("가진 밤은 건너뜀", nightsToFetch("2026-12-17", new Set(["2026-12-12"]), null, 2).join() === "2026-12-11,2026-12-10");
ok("from 앞(정적 파일에 있는 날)은 안 받음", nightsToFetch("2026-12-17", new Set(), "2026-12-11", 5).join() === "2026-12-12");
const t0 = Date.parse("2026-12-17T13:40:00Z");
ok("3시간 안에 못 받은 밤은 다시 안 물음", nightsToFetch("2026-12-17", new Set(), null, 1, { "2026-12-12": t0 - 3600e3 }, t0).join() === "2026-12-11");
ok("3시간 지나면 다시 물음", nightsToFetch("2026-12-17", new Set(), null, 1, { "2026-12-12": t0 - 4 * 3600e3 }, t0).join() === "2026-12-12");
ok("28일 넘게 지난 밤은 안 받음", nightsToFetch("2026-12-17", new Set(), null, 40).length === 24);

// 4 저장소 넣기·읽기
const db = new DatabaseSync(":memory:");
const sql = { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } };
let now = Date.parse("2026-12-17T13:40:00Z");
const L = new LiveCore(sql, () => now);
const c9 = Object.fromEntries(CODES.map((c) => [c, SPOP_H.map((h) => 1000 + h)]));
ok("받은 밤 넣기", L.spopSave("2026-12-11", c9, "", now) === 1);
ok("못 받은 밤은 까닭만", L.spopSave("2026-12-12", null, "공개 전", now) === 0);
ok("받은 밤을 실패로 덮지 않음", L.spopSave("2026-12-11", null, "연결 실패", now) === 0 && L.spopGet("").nights["2026-12-11"]);
ok("모양이 다른 값은 안 넣음", L.spopSave("2026-12-10", { a: [1, 2] }, "", now) === 0 && !L.spopGet("").nights["2026-12-10"]);
ok("날짜 모양이 아니면 안 넣음", L.spopSave("12/09", c9, "", now) === 0);
let st = L.spopState();
ok("상태: 가진 밤·물은 때", st.have.join() === "2026-12-11" && st.tried["2026-12-12"] === now && st.tried["2026-12-10"], st);
let g = L.spopGet("2026-11-29");
ok("읽기: 받은 밤과 마지막 못 받은 까닭", Object.keys(g.nights).join() === "2026-12-11" && g.nights["2026-12-11"][CODES[0]][0] === 1019 && g.wait && g.wait.night, g);
ok("from 뒤만", Object.keys(L.spopGet("2026-12-11").nights).length === 0);
ok("초기화(reset)해도 남음", (L.reset(false), L.spopGet("").nights["2026-12-11"]));

// 5 예약 실행: 매시 40~49분만, 키 없으면 아무것도 안 함, 한 번에 두 밤
const stub = { spopState: async () => L.spopState(), spopSave: async (...a) => L.spopSave(...a) };
calls.length = 0;
ok("키 없으면 안 함", (await collectSpop({}, stub, t0, CODES, "2026-11-29", fake("2026-12-13"))).skip === "인증키 없음" && !calls.length);
ok("40~49분 칸 밖이면 안 함", (await collectSpop({ SEOUL_API_KEY: "k" }, stub, Date.parse("2026-12-17T13:30:00Z"), CODES, "2026-11-29", fake("2026-12-13"))).skip === "이 칸 아님");
db.exec("DELETE FROM spop");
let x = await collectSpop({ SEOUL_API_KEY: "k" }, stub, t0, CODES, "2026-11-29", fake("2026-12-13"));
ok("한 번에 두 밤(12/12·12/11) 받음, 18번 물음", x.done && x.done.map((d) => d[0] + d[1]).join() === "2026-12-12받음,2026-12-11받음" && calls.length === 18, x);
x = await collectSpop({ SEOUL_API_KEY: "k" }, stub, t0 + 3600e3, CODES, "2026-11-29", fake("2026-12-13"));
ok("다음 시간엔 그 앞 두 밤", x.done.map((d) => d[0]).join() === "2026-12-10,2026-12-09", x);
ok("addDay", addDay("2026-12-31", 1) === "2027-01-01");

console.log(`생활인구 날마다 시험: 통과 ${pass} / 실패 ${fail}`);
process.exit(fail ? 1 : 0);
