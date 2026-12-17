// 구청 제안(src/live.js propose·answer) 시험: 진행판만 보냄, 1시간 뒤 혜택을 안 연 가게 중 그 시각에 문 연 가게만(#118), 사장님 받기·안 받기 한 번, 받으면 그 시각 혜택 열림, 시각 넘기면 지난 제안, 처음 상태로 지움
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/제안_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', 'import AI from "../src/ai.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops.json";', 'import SHOPDATA from "../public/shops.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops_before.json";', 'import SHOPDATA from "../public/shops_before.json" with { type: "json" };')
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', 'import SHAPE from "../src/shape.json" with { type: "json" };')
  .replace('import AHEAD from "./ahead.json";', 'import AHEAD from "../src/ahead.json" with { type: "json" };');
const tmp = path.join(dir, ".제안_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);
const { openFor } = await import("../public/app/course.js");

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

const R = new LiveCore(mk(), () => t);
const c = R.call("claim", "a", { rm: true }), A = c.admin, K = c.keys;
const snap = () => R.call("snapshot", "v", { rm: true });
const own = (id) => R.call("snapshot", "v", { rm: true, shop: id, key: K[id] }).myShop;
ok("처음엔 제안 없음", snap().prop === null && own("ba").prop === null);

// 1 막기
ok("열쇠 없으면 403", R.call("propose", "v", { rm: true }).status === 403);
ok("틀린 열쇠 403", R.call("propose", "v", { rm: true, admin: "XXXXXXXXXX" }).status === 403);
const P = new LiveCore(mk(), () => t);
ok("기본 공용 판은 제안 못 보냄", P.call("propose", "a", { admin: "x" }).status === 403);

// 2 22시 → 23시 제안: 23시 혜택을 안 연 가게 중 23시에 문 연 곳만(#118), 만석(칼국수)·이미 23시 연 가게(토리카미)·23시 전에 닫는 가게(을지정육 22:30) 뺌
//   #121 골목 가게 47곳이라 받을 가게 수는 서버와 같은 규칙으로 셈(우기식당 02:00·만선호프 24:00은 들어감)
const want = (h) => snap().shops.filter((s) => s.status !== "만석" && s.offer > 0 && !s.hours.includes(h) && openFor(s, h)).map((s) => s.id);
const w23 = want(23);
const p1 = R.call("propose", "a", { rm: true, admin: A });
ok("22시 제안: 23시, 규칙에 맞는 곳 모두(우기식당·만선호프 포함)", p1.prop && p1.prop.h === 23 && p1.prop.n === w23.length && w23.length > 2 && w23.includes("ba") && w23.includes("cha") && p1.prop.yes === 0 && p1.prop.live === true, { p1, w23 });
ok("예보 %는 서버 예보 줄과 같음", p1.prop.pct === snap().fc.r[snap().fc.h.indexOf(23)], p1.prop);
ok("우기식당 폰에 제안 뜸", own("ba").prop && own("ba").prop.h === 23 && own("ba").prop.ans === null, own("ba").prop);
ok("만선호프 폰에 제안 뜸", own("cha").prop && own("cha").prop.h === 23 && own("cha").prop.ans === null, own("cha").prop);
ok("이미 23시 연 가게(토리카미)엔 안 뜸", own("aa").prop === null);
ok("만석 가게(칼국수)엔 안 뜸", own("ka").prop === null);
ok("23시 전에 닫는 가게(을지정육 22:30)엔 안 뜸", own("na").prop === null, own("na").prop);
ok("판 기록에 「구청 제안 보냄」", snap().events.some((e) => e.k === "prop" && e.text.includes("23:00") && e.text.includes(`${w23.length}곳`)), snap().events[0]);

// 3 사장님 답
ok("다른 가게 열쇠 403", R.call("answer", "v", { rm: true, shop: "ba", key: K.na, yes: true }).status === 403);
ok("받기·안 받기 안 고르면 400", R.call("answer", "v", { rm: true, shop: "ba", key: K.ba }).status === 400);
ok("제안 안 받은 가게(을지정육) 404", R.call("answer", "v", { rm: true, shop: "na", key: K.na, yes: true }).status === 404);
const a1 = R.call("answer", "v", { rm: true, shop: "ba", key: K.ba, yes: true });
ok("받기: 23시가 혜택 시간에 더해짐", a1.myShop && a1.myShop.hours.join() === "21,22,23" && a1.myShop.prop.ans === "y", a1);
ok("두 번 답 409", R.call("answer", "v", { rm: true, shop: "ba", key: K.ba, yes: false }).status === 409);
ok("서울시 판: N곳 중 1곳 받음", snap().prop.yes === 1 && snap().prop.n === w23.length, snap().prop);
ok("손님 판 가게 목록에도 23시", snap().shops.find((s) => s.id === "ba").hours.includes(23));

// 4 다 열면 더 보낼 곳 없음(나머지 가게도 모두 받음)
for (const id of w23.filter((x) => x !== "ba")) R.call("answer", "v", { rm: true, shop: id, key: K[id], yes: true });
ok("서울시 판: N곳 중 N곳 받음", snap().prop.yes === w23.length && snap().prop.n === w23.length, snap().prop);
ok("23시 다 열림 → 409", R.call("propose", "a", { rm: true, admin: A }).status === 409);

// 5 23시 → 0시 제안: 0시에 문 연 가게만(우기식당 포함, 만선호프·토리카미는 24시에 닫음), 답은 안 함
R.call("clock", "a", { rm: true, h: 23, admin: A });
ok("시각을 넘기면 지난 제안은 사장님 폰에서 답한 것만 남음", own("ba").prop && own("ba").prop.ans === "y" && snap().prop.live === false, own("ba").prop);
const w0 = want(0);
const p2 = R.call("propose", "a", { rm: true, admin: A });
ok("23시 제안: 0시, 0시에 문 연 곳만(우기식당 포함)", p2.prop && p2.prop.h === 0 && p2.prop.n === w0.length && w0.includes("ba") && p2.prop.yes === 0, { p: p2.prop, w0 });
ok("새 제안이면 지난 답은 지워짐", own("ba").prop && own("ba").prop.ans === null && own("ba").prop.h === 0, own("ba").prop);
ok("0시 전에 닫는 가게(만선호프 24:00)엔 안 뜸", own("cha").prop === null, own("cha").prop);

// 6 시각 넘긴 뒤 답은 409, 답 안 한 가게 폰에선 제안이 사라짐
R.call("clock", "a", { rm: true, h: 0, admin: A });
ok("지난 제안 답 409", R.call("answer", "v", { rm: true, shop: "ba", key: K.ba, yes: true }).status === 409);
ok("답 안 한 가게 폰에선 사라짐", own("ba").prop === null);

// 7 0시 → 1시 제안: 1시에 문 연 가게(우기식당 포함), 우기식당 안 받기
const w1 = want(1);
const p3 = R.call("propose", "a", { rm: true, admin: A });
ok("0시 제안: 1시, 1시에 문 연 곳만(우기식당 포함)", p3.prop && p3.prop.h === 1 && p3.prop.n === w1.length && w1.includes("ba") && p3.prop.yes === 0, { p: p3.prop, w1 });
const a2 = R.call("answer", "v", { rm: true, shop: "ba", key: K.ba, yes: false });
ok("안 받기: 혜택 시간 그대로", a2.myShop && !a2.myShop.hours.includes(1) && a2.myShop.prop.ans === "n", a2);
ok("N곳 중 받음 0·안 받음 1", snap().prop.n === w1.length && snap().prop.yes === 0 && snap().prop.no === 1, snap().prop);

// 8 03시엔 다음 시각 없음
R.call("clock", "a", { rm: true, h: 3, admin: A });
ok("03시 제안 409", R.call("propose", "a", { rm: true, admin: A }).status === 409);

// 9 처음 상태로: 제안·답 모두 지움, 가게 혜택 시간도 기본값(우기식당 23시 받은 것도 21·22시로)
R.call("reset", "a", { rm: true, admin: A });
ok("처음 상태로: 제안 없음", snap().prop === null && own("ba").prop === null && own("ba").hours.join() === "21,22", own("ba"));
ok("판에 성별·열쇠 없음", !JSON.stringify(snap()).includes(A) && !Object.values(K).some((k) => JSON.stringify(snap()).includes(k)));

console.log(`구청 제안 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
