// 새 앱 대화(src/live.js) 시험: 방·티켓·계산대 번호(30초)·찍기·금액 넣기·할인 셈·사장님 상태·되돌리기
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/쿠폰고리_시험.mjs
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
const tmp = path.join(dir, ".쿠폰고리_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
import { dmText, sugQ, sugA, QIDS } from "../public/app/dm.js";
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 400)); } };

// 1 글 틀(5개 언어)
ok("한국어 질문", dmText("ko", "seat", { n: 2 }) === "2명인데 지금 들어갈 수 있어요?", dmText("ko", "seat", { n: 2 }));
ok("영어 자리 잡기", /2/.test(dmText("en", "hold", { n: 2, m: 10 })) && /10/.test(dmText("en", "hold", { n: 2, m: 10 })), dmText("en", "hold", { n: 2, m: 10 }));
for (const l of ["ko", "en", "th", "ja", "zh"]) for (const k of [...QIDS, "hold"]) ok(`${l} ${k} 글 있음, 빈 자리표 없음`, dmText(l, k, { n: 3, m: 20 }).length > 3 && !/[{}]/.test(dmText(l, k, { n: 3, m: 20 })), dmText(l, k, { n: 3, m: 20 }));
ok("추천 질문 3개, 겹치지 않음", new Set(sugQ({ lang: "ja", free: 3, people: 2, deal: true })).size === 3);
ok("물은 것은 추천에서 빠짐", !sugQ({ lang: "ko", free: 3, people: 2, deal: true }, ["seat"]).includes("seat"));

// 2 방 열기, 티켓
const R = new LiveCore(mk(), () => t);
const K = R.call("claim", "a", { rm: true }).keys;
const T = R.call("ticket", "v", { rm: true, people: 2, stops: ["na", "aa"], lang: "th" }).ticket;
ok("티켓에 대화 칸(가게마다 빈 목록)", T.dm && Array.isArray(T.dm.na) && T.dm.na.length === 0 && Array.isArray(T.dm.aa), T.dm);

// 3 손님 묻기
ok("티켓 없으면 404", R.call("dm", "v", { rm: true, ticket: "ZZZZZZZZ", shop: "na", q: "seat" }).status === 404);
ok("골목 참여 가게가 아니면 막음", R.call("dm", "v", { rm: true, ticket: T.id, shop: "zz", q: "seat" }).status === 400);
ok("없는 질문 막음", R.call("dm", "v", { rm: true, ticket: T.id, shop: "na", q: "hello" }).status === 400);
ok("자유 글 못 넣음(q에 글)", R.call("dm", "v", { rm: true, ticket: T.id, shop: "na", q: "<b>hi</b>" }).status === 400);
ok("자리 잡기 분 틀림 막음", R.call("dm", "v", { rm: true, ticket: T.id, shop: "na", q: "hold", m: 7 }).status === 400);
let r = R.call("dm", "v", { rm: true, ticket: T.id, shop: "na", q: "seat" });
ok("질문 보냄 → 티켓 대화에 손님 말 1개", r.ticket.dm.na.length === 1 && r.ticket.dm.na[0].who === "g" && r.ticket.dm.na[0].k === "seat" && r.ticket.dm.na[0].p.n === 2, r);

// 4 사장님 받은 질문함
let o = R.ownerView("na", K.na);
ok("사장님: 질문 1개 기다림, 태국어 손님 2명", o.dm.length === 1 && o.dm[0].wait && o.dm[0].lang === "th" && o.dm[0].people === 2, o.dm);
ok("추천 답 3개, 틀 키와 까닭", o.dm[0].sug.length === 3 && o.dm[0].sug.every((a) => a.k && a.why), o.dm[0].sug);
ok("다른 가게 사장님 질문함은 비어 있음", R.ownerView("da", K.da).dm.length === 0);
ok("틀린 열쇠로 답 못 함", R.call("dmr", "o", { rm: true, shop: "na", key: K.da, ticket: T.id, i: 0 }).status === 403);
ok("답 번호 틀림 막음", R.call("dmr", "o", { rm: true, shop: "na", key: K.na, ticket: T.id, i: 5 }).status === 400);
t += 40e3;
const want = o.dm[0].sug[0].k;
r = R.call("dmr", "o", { rm: true, shop: "na", key: K.na, ticket: T.id, i: 0 });
ok("답 보냄 → 기다림 없음", r.myShop.dm[0].wait === null && r.myShop.dm[0].msgs.length === 2, r.myShop?.dm);
ok("같은 질문 두 번 답 못 함", R.call("dmr", "o", { rm: true, shop: "na", key: K.na, ticket: T.id, i: 1 }).status === 409);
let tv = R.call("snapshot", "v", { rm: true, ticket: T.id }).ticket || R.ticketView(T.id);
ok("손님 티켓에 사장님 답(고른 추천 답 그대로)", tv.dm.na[1].who === "o" && tv.dm.na[1].k === want && tv.dm.na[1].re === tv.dm.na[0].n, tv.dm.na);
ok("답은 태국어 글로 그려짐", /[฀-๿]/.test(dmText("th", tv.dm.na[1].k, tv.dm.na[1].p)), dmText("th", tv.dm.na[1].k, tv.dm.na[1].p));

// 5 자리 잡기
r = R.call("dm", "v", { rm: true, ticket: T.id, shop: "na", q: "hold", m: 10 });
ok("자리 잡기 보냄", r.ticket.dm.na.at(-1).k === "hold" && r.ticket.dm.na.at(-1).p.m === 10, r);
ok("답 기다리는 자리 잡기 있으면 또 못 보냄", R.call("dm", "v", { rm: true, ticket: T.id, shop: "na", q: "hold", m: 20 }).status === 409);
o = R.ownerView("na", K.na);
ok("자리 잡기 추천 답: 잡힘·나중·어려움 중", o.dm[0].sug.every((a) => ["holdOk", "holdLater", "holdNo"].includes(a.k)), o.dm[0].sug);
const okI = o.dm[0].sug.findIndex((a) => a.k === "holdOk");
ok("빈자리 있으니 첫 추천은 잡힘", okI === 0, o.dm[0].sug);
R.call("dmr", "o", { rm: true, shop: "na", key: K.na, ticket: T.id, i: okI });
let st = R.call("snapshot", "a", { rm: true }).dm;
ok("서울시 판 통계: 질문 1·자리 잡기 1·잡힘 1·답 2·외국어 2", st.q === 1 && st.hold === 1 && st.held === 1 && st.ans === 2 && st.foreign === 2, st);
ok("답 걸린 시간 가운데값(초)", st.sec === 40, st);

// 6 만석 가게 추천
R.call("status", "o", { rm: true, shop: "aa", key: K.aa, status: "만석" });
R.call("dm", "v", { rm: true, ticket: T.id, shop: "aa", q: "seat" });
o = R.ownerView("aa", K.aa);
ok("만석이면 첫 추천은 「지금은 자리 없음」 쪽", o.dm[0].sug[0].k === "seatNo" || o.dm[0].sug[0].k === "seatSoon", o.dm[0].sug);

// 6-2 쿠폰 없이 문의·방문 예약(12/17): 쿠폰 없는 티켓(nocp)으로 아무 골목 가게에나 묻고, 나중에 쿠폰을 받으면 대화가 새 티켓으로 옮겨감
{
  const cp0 = R.call("snapshot", "a", { rm: true }).coupons?.issued;
  const N = R.call("ticket", "v", { rm: true, people: 3, stops: ["da"], lang: "ko", nocp: true }).ticket;
  ok("쿠폰 없는 티켓: 쿠폰 없음", N && N.stops.every((x) => !x.coupon), N?.stops);
  ok("쿠폰 없는 티켓: 쿠폰 받은 수 그대로", R.call("snapshot", "a", { rm: true }).coupons?.issued === cp0, [cp0, R.call("snapshot", "a", { rm: true }).coupons?.issued]);
  const d1 = R.call("dm", "v", { rm: true, ticket: N.id, shop: "ka", q: "seat" });
  ok("코스에 없는 골목 가게에도 문의", !d1.error && d1.ticket.dm.ka?.length === 1, d1);
  ok("그 가게 사장님 질문함에 보임", R.ownerView("ka", K.ka).dm.some((x) => x.ticket === N.id || x.people === 3), R.ownerView("ka", K.ka).dm);
  const N2 = R.call("ticket", "v", { rm: true, people: 3, stops: ["na", "aa"], lang: "ko", prev: N.id }).ticket;
  ok("쿠폰을 받으면 문의 대화가 새 티켓으로 옮겨감", R.ticketView(N2.id).dm.ka?.length === 1, R.ticketView(N2.id).dm);
}

// 7 처음 상태로 → 대화 지움
R.call("reset", "a", { rm: true, admin: R.get("admin") });
ok("처음 상태로 하면 대화 비움", R.call("snapshot", "a", { rm: true }).dm.q === 0, R.call("snapshot", "a", { rm: true }).dm);

// 8 공개 방(방 번호 없음): 답해 줄 사장님이 없어 4초 뒤 추천 답변 첫째가 자동으로 감, 시연 방은 자동 답 없음
{
  let t2 = Date.parse("2026-12-18T13:00:10Z");
  const P = new LiveCore(mk(), () => t2);
  const tk = P.call("ticket", "v", { people: 2, stops: ["na", "aa"], lang: "ko" }).ticket;
  ok("공개 방 티켓", tk && tk.id, tk);
  P.call("dm", "v", { ticket: tk.id, shop: "na", q: "seat" });
  P.call("snapshot", "v", {});
  ok("4초 전에는 아직 답 없음", P.ticketView(tk.id).dm.na.length === 1, P.ticketView(tk.id).dm.na);
  t2 += 5000; P.call("snapshot", "v", {});
  const th = P.ticketView(tk.id).dm.na;
  ok("공개 방 4초 뒤 자동 답", th.length === 2 && th[1].who === "o" && th[1].re === th[0].n, th);
  t2 += 5000; P.call("snapshot", "v", {});
  ok("자동 답은 한 번만", P.ticketView(tk.id).dm.na.length === 2, P.ticketView(tk.id).dm.na);
  const R2 = new LiveCore(mk(), () => t2);
  R2.call("claim", "a", { rm: true });
  const tk2 = R2.call("ticket", "v", { rm: true, people: 2, stops: ["na", "aa"], lang: "ko" }).ticket;
  R2.call("dm", "v", { rm: true, ticket: tk2.id, shop: "na", q: "seat" });
  t2 += 9000; R2.call("snapshot", "v", { rm: true });
  ok("시연 방은 자동 답 없음(사장님이 답함)", R2.ticketView(tk2.id).dm.na.length === 1, R2.ticketView(tk2.id).dm.na);
}

console.log(`대화 시험: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
