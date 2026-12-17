// 원격 줄서기(src/live.js, 12/17) 시험: 큰길 참여 가게 웨이팅 등록·내 순서·순서 미루기·호출·착석·노쇼·취소·시연 흐름(3분)·사장님 관리판
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/웨이팅_시험.mjs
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
const tmp = path.join(dir, ".웨이팅_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore, WAITS, TEAM_MIN, WAIT_TICK, MAX_PUSH } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);
const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z");
let fail = 0, pass = 0, r;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

ok("웨이팅 가게: 큰길 참여 4곳(청와옥·한국관·조선옥·평래옥)", WAITS.map((s) => s.id).join() === "ga,sa,xce,xch", WAITS.map((s) => s.id));
const R = new LiveCore(mk(), () => t);
const K = R.call("claim", "a", { rm: true }).keys;
ok("방 열기: 골목 47곳 + 웨이팅 4곳 열쇠", Object.keys(K).length === 51 && /^[A-Z2-9]{10}$/.test(K.ga), Object.keys(K).length);
let s = R.call("snapshot", "a", { rm: true });
ok("처음: 가상 웨이팅 6·4·8·5팀, 분은 팀 × 5", s.wait.ga.n === 6 && s.wait.sa.n === 4 && s.wait.xce.n === 8 && s.wait.xch.n === 5 && s.wait.ga.fake === 6 && s.wait.ga.min === 6 * TEAM_MIN, s.wait);
ok("골목 가게는 웨이팅 칸 없음", !s.wait.na, Object.keys(s.wait));

// 손님 줄서기
ok("웨이팅 안 받는 가게(골목)는 막음", R.call("wait", "g", { rm: true, shop: "na", people: 2 }).status === 400);
ok("비참여 큰길 가게도 막음", R.call("wait", "g", { rm: true, shop: "ma", people: 2 }).status === 400);
ok("인원 0명은 막음", R.call("wait", "g", { rm: true, shop: "ga", people: 0 }).status === 400);
r = R.call("wait", "g", { rm: true, shop: "ga", people: 3, lang: "ko" });
const me = r.wait;
ok("청와옥 3명 줄서기: 107번, 앞 6팀, 약 30분", me.no === 107 && me.ahead === 6 && me.min === 30 && me.st === "w" && me.people === 3, me);
ok("같은 가게 다시 누르면 같은 줄", R.call("wait", "g", { rm: true, shop: "ga", people: 3, prev: me.id }).wait.id === me.id);
s = R.call("snapshot", "a", { rm: true, wait: me.id });
ok("판: 청와옥 7팀(가상 6), 내 웨이팅 앞 6팀", s.wait.ga.n === 7 && s.wait.ga.fake === 6 && s.myWait.ahead === 6, s.myWait);

// 순서 미루기
const r2 = R.call("wait", "h", { rm: true, shop: "ga", people: 2 }).wait;
ok("두 번째 손님 108번 앞 7팀", r2.no === 108 && r2.ahead === 7, r2);
r = R.call("waitPush", "g", { rm: true, id: me.id });
ok("미루기 1번: 맨 뒤(앞 7팀)", r.wait.ahead === 7 && r.wait.push === 1, r.wait);
r = R.call("waitPush", "g", { rm: true, id: me.id });
ok("미루기 2번", r.wait.push === 2, r.wait);
ok(`미루기 ${MAX_PUSH + 1}번째는 막음`, R.call("waitPush", "g", { rm: true, id: me.id }).status === 409);

// 시연 흐름: 3분마다 맨 앞 가상 팀 착석 + 가상 한 팀 뒤에
t += WAIT_TICK + 1000;
s = R.call("snapshot", "a", { rm: true, wait: r2.id });
ok("3분 뒤: 줄 길이 그대로(8팀), 108번 앞 5팀", s.wait.ga.n === 8 && s.myWait.ahead === 5, [s.wait.ga, s.myWait]);
t += WAIT_TICK * 5;
s = R.call("snapshot", "a", { rm: true, wait: r2.id });
ok("18분 뒤: 108번이 맨 앞(아직 기다림)", s.myWait.ahead === 0 && s.myWait.st === "w", s.myWait);
t += WAIT_TICK;
s = R.call("snapshot", "a", { rm: true, wait: r2.id });
ok("다음 3분 칸: 가게가 108번 호출", s.myWait.st === "c" && s.myWait.calledMs, s.myWait);
t += WAIT_TICK;
s = R.call("snapshot", "a", { rm: true, wait: r2.id });
ok("호출된 손님은 저절로 지우지 않음(사장님이 착석·노쇼)", s.myWait.st === "c", s.myWait);

// 손님 취소
r = R.call("waitOut", "g", { rm: true, id: me.id });
ok("손님 취소", r.ok === true);
s = R.call("snapshot", "a", { rm: true, wait: me.id });
ok("취소 뒤 내 웨이팅: 취소(me)", s.myWait.st === "x" && s.myWait.why === "me", s.myWait);
ok("취소한 걸 또 취소 막음", R.call("waitOut", "g", { rm: true, id: me.id }).status === 400);
ok("없는 웨이팅 번호", R.call("snapshot", "a", { rm: true, wait: "ZZZZZZZZ" }).myWait.gone === true);

// 사장님 관리판
ok("열쇠 틀리면 막음", R.call("waitSeat", "o", { rm: true, shop: "ga", key: "XXXXXXXXXX" }).status === 403);
ok("다른 가게 열쇠로 막음", R.call("waitSeat", "o", { rm: true, shop: "ga", key: K.sa }).status === 403);
let b = R.call("snapshot", "o", { rm: true, shop: "ga", key: K.ga }).myShop;
ok("관리판: 웨이팅 판, 맨 앞 108번 호출됨", b.wait === true && b.line[0].no === 108 && b.line[0].st === "c" && b.name === "청와옥 을지로3가직영점", b.line?.slice(0, 2));
ok("호출 안 한 팀은 노쇼 못 함", R.call("waitNo", "o", { rm: true, shop: "ga", key: K.ga, id: b.line[1].id }).status === 409);
r = R.call("waitSeat", "o", { rm: true, shop: "ga", key: K.ga, id: r2.id });
ok("108번 착석", r.board.seated >= 1 && r.board.line[0].id !== r2.id, r.board);
s = R.call("snapshot", "a", { rm: true, wait: r2.id });
ok("손님 화면: 착석", s.myWait.st === "s", s.myWait);
ok("착석한 뒤 다시 처리 막음", R.call("waitSeat", "o", { rm: true, shop: "ga", key: K.ga, id: r2.id }).status === 409);
r = R.call("waitCall", "o", { rm: true, shop: "ga", key: K.ga });
ok("id 없이 호출 = 맨 앞 기다리는 팀", r.board.line.find((x) => x.st === "c"), r.board.line.slice(0, 2));
const cid = r.board.line.find((x) => x.st === "c").id;
r = R.call("waitNo", "o", { rm: true, shop: "ga", key: K.ga, id: cid });
ok("노쇼 취소", r.board.noShow === 1, r.board);

// 처음으로 되돌리기: 다시 가상 6·4·8·5
const admin = R.get("admin");
R.call("reset", "a", { rm: true, admin });
s = R.call("snapshot", "a", { rm: true });
ok("처음으로: 다시 6·4·8·5팀", [s.wait.ga.n, s.wait.sa.n, s.wait.xce.n, s.wait.xch.n].join() === "6,4,8,5", s.wait);

// 옛 저장소(표가 이미 있고 웨이팅 씨앗 없음)에도 씨앗이 들어감
const db2 = mk(); const A = new LiveCore(db2, () => t); A.sql.exec("DELETE FROM wt"); A.sql.exec("DELETE FROM meta WHERE k='wseed'");
const B = new LiveCore(db2, () => t);
ok("옛 저장소 다시 열면 씨앗", B.call("snapshot", "a", {}).wait.ga.n === 6);

console.log(`웨이팅 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
