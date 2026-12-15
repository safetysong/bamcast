// 진행판(src/live.js setStage) 시험: 장면 1~3과 손님 폰 언어는 방을 연 진행판 열쇠만 바꿈, 같은 장면을 다시 눌러도 번호(sc)가 오름,
//   언어는 태·영·일·중과 ""(원래 언어)만, 바꿀 때마다 n이 오름, 처음 상태로는 장면 1·원래 언어, 기본 공용 판은 못 바꿈
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/진행판_시험.mjs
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
const tmp = path.join(dir, ".진행판_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

const R = new LiveCore(mk(), () => t);
const A = R.call("claim", "a", { rm: true }).admin;
const st = () => R.call("snapshot", "v", { rm: true }).stage;
ok("처음: 장면 1, 언어 없음, 번호 0", st().scene === 1 && st().sc === 0 && st().lang === "" && st().n === 0, st());

// 1 막기
ok("열쇠 없으면 403", R.call("stage", "v", { rm: true, scene: 2 }).status === 403);
ok("틀린 열쇠 403", R.call("stage", "v", { rm: true, admin: "XXXXXXXXXX", lang: "th" }).status === 403);
ok("막힌 뒤 그대로", st().scene === 1 && st().n === 0, st());
const P = new LiveCore(mk(), () => t);
ok("기본 공용 판은 못 바꿈", P.call("stage", "a", { admin: "x", scene: 2 }).status === 403);
ok("장면 4는 400", R.call("stage", "a", { rm: true, admin: A, scene: 4 }).status === 400);
ok("장면 글자는 400", R.call("stage", "a", { rm: true, admin: A, scene: "2" }).status === 400);
ok("스페인어는 400(손님 화면에 없는 언어)", R.call("stage", "a", { rm: true, admin: A, lang: "es" }).status === 400);
ok("한국어 지정은 400(원래 언어는 빈 값)", R.call("stage", "a", { rm: true, admin: A, lang: "ko" }).status === 400);

// 2 장면
const v0 = R.call("snapshot", "v", { rm: true }).v;
const s2 = R.call("stage", "a", { rm: true, admin: A, scene: 2 });
ok("장면 2", s2.stage && s2.stage.scene === 2 && s2.stage.sc === 1 && st().scene === 2, s2);
ok("판 번호 오름(모든 폰이 새로 읽음)", R.call("snapshot", "v", { rm: true }).v > v0);
R.call("stage", "a", { rm: true, admin: A, scene: 2 });
ok("같은 장면 다시 눌러도 sc 오름(서울시 판이 다시 그 탭으로)", st().scene === 2 && st().sc === 2, st());
ok("장면 바꿔도 언어 번호는 그대로", st().n === 0);
ok("판 기록에 「장면 2」", R.call("snapshot", "v", { rm: true }).events.some((e) => e.k === "stage" && e.text === "장면 2"));

// 3 손님 폰 언어
const l1 = R.call("stage", "a", { rm: true, admin: A, lang: "th" });
ok("태국어로: lang th, n 1", l1.stage.lang === "th" && l1.stage.n === 1 && st().lang === "th", l1);
ok("언어 바꿔도 장면은 그대로", st().scene === 2 && st().sc === 2);
ok("판 기록에 「손님 폰 태국어로」", R.call("snapshot", "v", { rm: true }).events.some((e) => e.text === "손님 앱 태국어로"));
R.call("stage", "a", { rm: true, admin: A, lang: "" });
ok("원래 언어로: lang 빈 값, n 2", st().lang === "" && st().n === 2, st());
R.call("stage", "a", { rm: true, admin: A, lang: "en" });
ok("영어도 됨", st().lang === "en" && st().n === 3, st());

// 4 처음 상태로
R.call("stage", "a", { rm: true, admin: A, scene: 3 });
R.call("reset", "a", { rm: true, admin: A });
ok("처음 상태로: 장면 1, 원래 언어로(n 오름)", st().scene === 1 && st().lang === "" && st().n === 4, st());
R.call("reset", "a", { rm: true, admin: A });
ok("언어가 이미 원래면 처음 상태로가 n을 안 올림", st().n === 4, st());
ok("판에 진행판 열쇠 없음", !JSON.stringify(R.call("snapshot", "v", { rm: true })).includes(A));

console.log(`진행판 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
