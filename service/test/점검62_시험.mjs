// #62 시스템 심층 점검에서 고친 것 시험(12/10): 서버 검토·보안 검토가 찾은 것이 다시 생기지 않게
//   새 티켓이 옛 쿠폰을 지움, 같은 티켓 두 폰, 결제 다시 보냄, 틀린 번호 10분, 귀가(다시 누름·지울 때·취소 뒤 묶기·기록 줄), 지금 실제 시각·새벽 4시,
//   AI 하루 상한, 공용 저장소(엉뚱한 방 번호·안 연 방·기본 판 지우기 지킴이), 입구(옛 쓰기 셋·비밀번호·IPv6 묶음)
// Cloudflare 없이 node:sqlite로, 실제 API·배포한 곳은 부르지 않음. 실행: node test/점검62_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const J = (p) => `import ${p[0]} from "${p[1]}" with { type: "json" };`;
const liveSrc = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops.json";', J(["SHOPDATA", "../public/shops.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', J(["SHAPE", "../src/shape.json"]))
  .replace('import AHEAD from "./ahead.json";', J(["AHEAD", "../src/ahead.json"]));
const tl = path.join(dir, ".점검62_live.mjs"); fs.writeFileSync(tl, liveSrc);
const doSrc = fs.readFileSync(path.join(dir, "../src/do.js"), "utf8")
  .replace('import { DurableObject } from "cloudflare:workers";', "class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }")
  .replace('import { LiveCore } from "./live.js";', 'import { LiveCore } from "./.점검62_live.mjs";');
const td = path.join(dir, ".점검62_do.mjs"); fs.writeFileSync(td, doSrc);
const idxSrc = fs.readFileSync(path.join(dir, "../src/index.js"), "utf8")
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = class {};")
  .replace('import AI from "./ai.json";', J(["AI", "../src/ai.json"]))
  .replace('import SHOPDATA from "../public/shops_before.json";', J(["SHOPDATA", "../public/shops_before.json"]))
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('from "./scan.js";', 'from "../src/scan.js";')
  .replace('from "./spop.js";', 'from "../src/spop.js";')
  .replace('from "./live.js";', 'from "./.점검62_live.mjs";');
const ti = path.join(dir, ".점검62_index.mjs"); fs.writeFileSync(ti, idxSrc);
globalThis.WebSocketRequestResponsePair = class { constructor(a, b) { this.a = a; this.b = b; } };
let M, D, W;
try {
  M = await import(tl + "?" + Date.now()); D = await import(td + "?" + Date.now()); W = await import(ti + "?" + Date.now());
} finally { for (const f of [tl, td, ti]) fs.unlinkSync(f); }
const { LiveCore, rideExp } = M;

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };
const room = () => { const R = new LiveCore(mk(), () => t); const c = R.call("claim", "a", { rm: true }); return { R, K: c.keys, A: c.admin }; };

// 1 새 티켓(prev): 옛 티켓의 안 쓴 쿠폰을 지움 → 10장 한도·오는 중 인원을 헛되이 잡지 않음, 한 팀 두 번 할인 없음
{
  const { R } = room();
  let prev = null; const ids = [];
  for (let i = 0; i < 10; i++) { prev = R.call("ticket", "v", { rm: true, people: 4, stops: ["na"], prev: prev || undefined }).ticket.id; ids.push(prev); }
  const per = R.cpStats().na;
  ok("한 폰이 새 티켓 10번: 을지정육 쿠폰 1장만 잡힘(9장 남음)", per.issued === 1 && per.left === 9, per);
  ok("오는 중 4명(8명·12명으로 불지 않음)", per.coming.people === 4, per.coming);
  const other = R.call("ticket", "w", { rm: true, people: 2, stops: ["na"] }).ticket;
  ok("다른 팀도 쿠폰 받음", !!other.stops[0].coupon, other.stops[0]);
  ok("옛 티켓은 없어짐(쓴 쿠폰이 없으면 티켓도 지움)", ids.slice(0, 9).every((id) => R.ticketView(id).gone) && !R.ticketView(ids[9]).gone, ids.map((id) => !!R.ticketView(id).gone));
}
{
  const { R, K } = room();
  const a = R.call("ticket", "v", { rm: true, people: 2, stops: ["na", "aa"] }).ticket;
  const ch = R.call("check", "v", { rm: true, ticket: a.id, code: R.ownerView("na", K.na).code });
  R.call("pay", "v", { rm: true, ticket: a.id, hold: ch.hold, amount: 30000 });
  const b = R.call("ticket", "v", { rm: true, people: 2, stops: ["da"], prev: a.id }).ticket;
  const av = R.ticketView(a.id);
  ok("쓴 쿠폰이 있는 옛 티켓은 남고 쓴 쿠폰만 남음(2차 이자카야 쿠폰은 지움)", !av.gone && av.stops[0].coupon?.used && !av.stops[1].coupon, av.stops);
  ok("성과 지표: 계산한 팀 1 그대로", R.cpView().went === 1 && !!b.id);
}

// 1-2 티켓 다시 누름(rq): 답이 끊겨 다시 눌러도 티켓 한 장, 같이 가는 사람 폰은 새 티켓으로 따라감(next)
{
  const { R } = room();
  const a1 = R.call("ticket", "v", { rm: true, people: 2, stops: ["na"], rq: "AB23CD45" }).ticket;
  const a2 = R.call("ticket", "v", { rm: true, people: 2, stops: ["na"], rq: "AB23CD45" });
  ok("같은 다시 누름 번호로 두 번 보내도 티켓 한 장·쿠폰 한 장", a1.id === "AB23CD45" && a2.again && a2.ticket.id === a1.id && R.cpStats().na.issued === 1, [a1.id, a2.ticket?.id, R.cpStats().na.issued]);
  const b = R.call("ticket", "v", { rm: true, people: 2, stops: ["da"], prev: a1.id, rq: "EF67GH89" }).ticket;
  const f = R.call("snapshot", "w", { rm: true, ticket: a1.id }).myTicket;
  ok("옛 티켓을 연 친구 폰: 사라짐 + 새 티켓 번호(따라감)", f.gone === true && f.next === b.id, f);
  const c = R.call("ticket", "v", { rm: true, people: 2, stops: ["ra"], prev: b.id }).ticket;
  ok("두 번 바꿔도 한 칸씩 따라가 새 티켓에 닿음", R.ticketView(b.id).next === c.id && !R.ticketView(c.id).gone);
  ok("그냥 없는 번호는 따라갈 곳 없음", R.ticketView("ZZZZ9999").next === undefined);
  ok("가상 손님 티켓은 다시 누름 번호를 안 씀", R.ticket({ people: 2, stops: ["ka"], rq: "AB23CD45" }, true).ticket.id !== "AB23CD45");
}

// 2 같은 티켓 두 폰이 잇달아 찍음 → 같은 표, 앞 폰 결제도 됨, 뒤 폰이 다시 내면 처음 결과
{
  const { R, K } = room();
  const tk = R.call("ticket", "v", { rm: true, people: 3, stops: ["na"] }).ticket;
  const code = R.ownerView("na", K.na).code;
  const p1 = R.call("check", "v", { rm: true, ticket: tk.id, code }), p2 = R.call("check", "w", { rm: true, ticket: tk.id, code });
  ok("두 폰이 같은 표를 받음", p1.kind === "ready" && p1.hold === p2.hold, [p1.hold, p2.hold]);
  const r1 = R.call("pay", "v", { rm: true, ticket: tk.id, hold: p1.hold, amount: 50000 });
  const r2 = R.call("pay", "w", { rm: true, ticket: tk.id, hold: p2.hold, amount: 70000 });
  ok("앞 폰 결제 됨(6,000원)", r1.ok && r1.off === 6000, r1);
  ok("뒤 폰(다른 금액)은 「이미 쓴 쿠폰」, 앞 폰 금액의 성공 화면 아님, 두 번 할인 없음(#64)", !r2.ok && r2.kind === "used" && r2.amount === undefined && R.cpStats().na.used === 1 && R.cpStats().na.off === 6000, r2);
  t += 6 * 60e3;
  ok("5분이 지나도 같은 표로 다시 내면 처음 결과(답이 늦게 닿은 폰)", R.call("pay", "v", { rm: true, ticket: tk.id, hold: p1.hold, amount: 50000 }).again === true);
  ok("다시 찍으면 「이미 씀」", R.call("check", "v", { rm: true, ticket: tk.id, code: R.ownerView("na", K.na).code }).kind === "used");
}

// 3 틀린 번호: 12번이면 막고, 마지막으로 틀린 뒤 10분이 지나면 다시 셈, 맞게 찍으면 0으로
{
  const { R, K } = room();
  const tk = R.call("ticket", "v", { rm: true, people: 2, stops: ["na"] }).ticket;
  for (let i = 0; i < 12; i++) R.call("check", "v", { rm: true, ticket: tk.id, code: "000000" });
  const lock = R.call("check", "v", { rm: true, ticket: tk.id, code: R.ownerView("na", K.na).code });
  ok("12번 틀리면 막음(10분 뒤에 다시)", lock.status === 429 && /10분/.test(lock.error), lock);
  t += 11 * 60e3;
  const again = R.call("check", "v", { rm: true, ticket: tk.id, code: R.ownerView("na", K.na).code });
  ok("10분 지나면 맞는 번호로 찍힘", again.kind === "ready", again);
  ok("맞게 찍으면 틀린 횟수 0", R.sql.exec("SELECT bad FROM tk WHERE id=?", tk.id)[0].bad === 0);
}

// 4 귀가: 다시 누름(rq)·지울 때(출발 + 1시간)·취소 뒤 묶기·기록 줄에 방향 없음
{
  // 본인 인증(12/18): 인증 번호로만 성별을 정함, 남성 폰은 시험에서만 표를 고쳐 흉내 냄
  const VID = (X, g = "여") => { const v = X.call("verify", "v", { rm: true }).verify.id; if (g !== "여") X.sql.exec("UPDATE vrf SET gender=? WHERE id=?", g, v); return v; };
  const { R } = room();
  const rq = "ABCDEFGHJK";
  const a = R.call("ride", "v", { rm: true, dir: "은평구", slot: "1:30", vid: VID(R, "여"), consent: true, rq }).ride;
  const b = R.call("ride", "v", { rm: true, dir: "은평구", slot: "1:30", vid: VID(R, "여"), consent: true, rq }).ride;
  ok("답이 끊겨 다시 눌러도 같은 신청(나와 나를 묶지 않음, 1명)", a.id === rq && b.id === rq && b.n === 1, b);
  ok("기록 줄에 방향(구 이름) 없음", R.call("snapshot", "v", { rm: true }).events.filter((e) => e.k === "ride").every((e) => !/은평구|동대문구|강북구|광진구/.test(e.text)));
  // 19:30에 2:00 출발 신청 → 01:31에도 남고, 03:01에는 지움
  const t0 = Date.parse("2026-12-18T10:30:00Z"); // 19:30 KST
  ok("지울 때 = 그 출발 + 1시간(19:30 신청, 2:00 출발 → 3:00)", rideExp(t0, "2:00") === Date.parse("2026-12-18T18:00:00Z"), new Date(rideExp(t0, "2:00")).toISOString());
  ok("낮에 신청하면 다음 새벽 출발 + 1시간", rideExp(Date.parse("2026-12-18T06:00:00Z"), "1:00") === Date.parse("2026-12-18T17:00:00Z"));
  ok("출발 직후(1:20)에 1:00 신청은 오늘 1:00 + 1시간", rideExp(Date.parse("2026-12-18T16:20:00Z"), "1:00") === Date.parse("2026-12-18T17:00:00Z"));
  {
    t = Date.parse("2026-12-18T18:10:00Z"); // 03:10에 이미 지난 2:00 신청(화면엔 안 나오지만 직접 보냄)
    const R4 = new LiveCore(mk(), () => t); R4.call("claim", "a", { rm: true });
    const x = R4.call("ride", "v", { rm: true, dir: "광진구", slot: "2:00", vid: VID(R4, "남"), consent: true }).ride;
    const e = R4.sql.exec("SELECT exp FROM ride WHERE id=?", x.id)[0].exp;
    ok("귀가 신청은 아무리 길어도 10시간 안에 지움(다음 날 밤까지 안 남김)", e <= t + 10 * 3600e3, (e - t) / 3600e3);
  }
  const R2 = new LiveCore(mk(), () => t); R2.call("claim", "a", { rm: true });
  t = t0;
  const me = R2.call("ride", "v", { rm: true, dir: "동대문구", slot: "2:00", vid: VID(R2, "남"), consent: true }).ride;
  t = Date.parse("2026-12-18T16:31:00Z"); // 01:31
  ok("01:31(출발 전)에는 내 신청이 남음", !R2.call("snapshot", "v", { rm: true, ride: me.id }).myRide.gone);
  t = Date.parse("2026-12-18T18:01:00Z"); // 03:01
  ok("03:01(출발 + 1시간 지남)에는 지움", R2.call("snapshot", "v", { rm: true, ride: me.id }).myRide.gone === true);
  // 다섯 명이 같은 방향 → A·B·D 취소 → C·E가 한 묶음
  t = Date.parse("2026-12-18T14:00:00Z");
  const R3 = new LiveCore(mk(), () => t); R3.call("claim", "a", { rm: true });
  const ids = ["A", "B", "C", "D", "E"].map(() => { t += 1000; return R3.call("ride", "v", { rm: true, dir: "강북구", slot: "2:00", vid: VID(R3, "여"), consent: true }).ride.id; });
  for (const i of [0, 1, 3]) R3.call("cancel", "v", { rm: true, id: ids[i] });
  const c = R3.rideView(ids[2]), e = R3.rideView(ids[4]);
  ok("취소 뒤 남은 둘(C·E)이 한 묶음", c.n === 2 && e.n === 2 && c.car === e.car, [c, e]);
  ok("판에 혼자 기다림 0", R3.call("snapshot", "v", { rm: true }).rides.waiting === 0);
}

// 5 지금 실제 밤: 일어난 때는 실제 한국 시각, 새벽 4시에 밤이 끝나면 판 번호를 올림
{
  t = Date.parse("2026-12-18T13:50:00Z"); // 22:50
  const { R, K, A } = room();
  R.call("mode", "v", { rm: true, admin: A, mode: "live" });
  const tk = R.call("ticket", "v", { rm: true, people: 2, stops: ["na"] }).ticket;
  const ch = R.call("check", "v", { rm: true, ticket: tk.id, code: R.ownerView("na", K.na).code });
  R.call("pay", "v", { rm: true, ticket: tk.id, hold: ch.hold, amount: 30000 });
  t = Date.parse("2026-12-18T14:10:00Z"); // 23:10
  const s = R.call("snapshot", "v", { rm: true, ticket: tk.id });
  ok("22:50에 쓴 쿠폰이 23:10에도 「22:50」(「23:50」 아님)", s.myTicket.stops[0].coupon.used === "22:50", s.myTicket.stops[0].coupon);
  t = Date.parse("2026-12-18T18:59:00Z"); // 03:59
  const v1 = R.call("snapshot", "v", { rm: true }).v;
  t = Date.parse("2026-12-18T19:00:30Z"); // 04:00
  const s2 = R.call("snapshot", "v", { rm: true, v: String(v1) });
  ok("새벽 4시: 판 번호가 올라 화면이 새로 읽음(03시에 멈춰 있지 않음)", !s2.same && s2.v > v1, { v1, v: s2.v, same: s2.same });
}

// 6 AI 하루 상한(전체·방마다·날 바뀜)
{
  const L = new LiveCore(mk(), () => t);
  ok("상한 안: 3번 됨", [1, 2, 3].every(() => L.aiTake("2026-12-17", "1234", 5, 3)));
  ok("방 상한 3 넘으면 막음", L.aiTake("2026-12-17", "1234", 5, 3) === false);
  ok("다른 방은 됨(전체 4)", L.aiTake("2026-12-17", "5678", 5, 3) === true && L.aiTake("2026-12-17", null, 5, 3) === true);
  ok("전체 상한 5 넘으면 어느 방이든 막음", L.aiTake("2026-12-17", "9999", 5, 3) === false);
  ok("다음 날은 다시 셈, 지난 날 열쇠는 지움", L.aiTake("2026-12-18", "1234", 5, 3) === true && !L.get("ai:2026-12-17") && !L.get("ai:2026-12-17:1234"));
}

// 7 공용 저장소(do.js): 엉뚱한 방 번호 웹소켓은 기본 판을 지우지 않음, 안 연 방은 표를 만들지 않음, 기본 판 지우기 지킴이
const fakeCtx = () => {
  const sql = mk(), ctx = { alarm: null, sockets: [], deleted: 0,
    storage: { sql: { exec: (q, ...v) => ({ toArray: () => sql.exec(q, ...v) }) }, async getAlarm() { return ctx.alarm; }, async setAlarm(x) { ctx.alarm = x; },
      async deleteAll() { ctx.deleted++; for (const r of sql.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")) sql.exec(`DROP TABLE "${r.name}"`); } },
    setWebSocketAutoResponse() {}, getWebSockets() { return ctx.sockets; }, acceptWebSocket(s) { ctx.sockets.push(s); } };
  return { ctx, sql };
};
globalThis.WebSocketPair = class { constructor() { this[0] = {}; this[1] = {}; } };
{
  const { ctx, sql } = fakeCtx(), live = new D.Live(ctx, {});
  await live.saveRt([{ place: "종로·청계 관광특구", t: "2026-12-18 22:00", mn: 10000, mx: 12000, lvl: "보통", fc: [] }], []);
  for (const r of ["abc", "12345", "0"]) { try { await live.fetch(new Request("https://x/api/live/ws?r=" + r, { headers: { Upgrade: "websocket" } })); } catch { /* node는 101 응답을 못 만듦 */ } }
  ok("엉뚱한 r(abc·12345·0) 웹소켓: 기본 판에 지우기 예약 없음", ctx.alarm === null, ctx.alarm);
  ctx.alarm = Date.now(); await live.alarm();
  ok("기본 판에 어떤 까닭으로 예약이 걸려도 실시간 인구는 안 지움", ctx.deleted === 0 && sql.exec("SELECT count(*) AS n FROM rt")[0].n === 1);
}
{
  const { ctx, sql } = fakeCtx(), r = new D.Live(ctx, {});
  const s = await r.call("snapshot", "a", { rm: true }), w = await r.call("ticket", "a", { rm: true, people: 2, stops: ["na"] });
  let ws; try { ws = await r.fetch(new Request("https://x/api/live/ws?r=4821", { headers: { Upgrade: "websocket" } })); } catch (e) { ws = { status: "throw" }; }
  ok("안 연 방: 읽기 noroom·쓰기 404·웹소켓 404", s.noroom === true && w.status === 404 && ws.status === 404, [s, w.status, ws.status]);
  ok("안 연 방: 표를 만들지 않고 지우기 예약도 없음", sql.exec("SELECT count(*) AS n FROM sqlite_master WHERE type='table'")[0].n === 0 && ctx.alarm === null);
  const c = await r.call("claim", "a", { rm: true });
  ok("방을 열면 그대로 씀", !!c.admin && (await r.call("snapshot", "a", { rm: true })).room === true);
}

// 8 입구(index.js): 옛 쓰기 셋은 404, 기본 판 처음으로·시각은 비밀번호 없으면 막음, IPv6는 앞 64비트로 셈
{
  const cores = {};
  const LIVE = { getByName: (n) => { cores[n] ||= new LiveCore(mk(), () => t); const c = cores[n]; return { call: async (name, ip, b) => c.call(name, ip, b), gate: async () => true, aiTake: async (...a) => c.aiTake(...a) }; } };
  const env = { LIVE, ASSETS: { fetch: () => new Response("x") } };
  const post = (p, b, e = env) => W.default.fetch(new Request("https://x" + p, { method: "POST", body: JSON.stringify(b), headers: { "cf-connecting-ip": "1.2.3.4" } }), e);
  for (const n of ["shop", "coupon", "scan"]) ok(`옛 쓰기 /api/live/${n}는 없는 요청(404)`, (await post("/api/live/" + n, { id: "na", status: "만석", seats: 0, offer: 0, hours: [] })).status === 404);
  ok("기본 판 처음으로: 비밀번호 비밀 값이 없으면 막음(403)", (await post("/api/live/reset", {})).status === 403);
  ok("기본 판 시각 바꾸기: 비밀번호 없으면 막음(403)", (await post("/api/live/clock", { h: 18 })).status === 403);
  ok("기본 판 시각 바꾸기: 비밀번호가 맞으면 됨", (await post("/api/live/clock", { h: 23, pin: "p1" }, { ...env, ADMIN_PIN: "p1" })).status === 200);
  const bad = await W.default.fetch(new Request("https://x/api/live/ws?r=abc", { headers: { Upgrade: "websocket" } }), env);
  ok("입구: r가 4자리가 아닌 웹소켓은 404", bad.status === 404);
  const k = W.ipKey;
  ok("IPv6 끝자리만 바꿔도 같은 사람", k("2001:db8:1:2:3:4:5:6") === k("2001:db8:1:2::9") && k("2001:db8:1:2::9") === "2001:db8:1:2::/64", [k("2001:db8:1:2:3:4:5:6"), k("2001:db8:1:2::9")]);
  ok("IPv6 줄임(2001:db8::1) 앞 네 칸 채움", k("2001:db8::1") === "2001:db8:0:0::/64", k("2001:db8::1"));
  ok("IPv4는 그대로", k("1.2.3.4") === "1.2.3.4");
  ok("::ffff:1.2.3.4 꼴은 안의 IPv4(모든 IPv4가 한 사람으로 묶이지 않음)", k("::ffff:203.0.113.5") === "203.0.113.5" && k("::ffff:198.51.100.7") !== k("::ffff:203.0.113.5"));
}

console.log(`#62 점검 시험: 통과 ${pass}, 실패 ${fail}`);
if (fail) process.exit(1);
