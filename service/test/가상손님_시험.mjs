// 진행판 「가상 손님 3팀 보내기」(src/live.js crowd)와 남은 빈자리(course.js freeSeats) 시험: 앞 팀이 자리를 채우면 다음 팀·손님 폰 코스는 다른 골목 가게로
//   한식 4·3·2명이 차례로 코스를 받음, 오는 중 인원을 빈자리에서 뺌, 가상 표시(숫자·사장님 화면), 손님 티켓은 가상 아님, 계산·2시간 뒤 다시 남음, 처음 상태로 지움
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/가상손님_시험.mjs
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
const tmp = path.join(dir, ".가상손님_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore, CROWD } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);
const { pickCourse, filledBy, freeSeats, courseOptions, mainOk } = await import("../public/app/course.js");

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 400)); } };

const R = new LiveCore(mk(), () => t);
const A = R.call("claim", "a", { rm: true }).admin;
const snap = () => R.call("snapshot", "v", { rm: true });
ok("팀 크기 4·3·2", JSON.stringify(CROWD) === "[4,3,2]", CROWD);

// 1 막기
ok("열쇠 없으면 403", R.call("crowd", "a", { rm: true }).status === 403);
ok("틀린 열쇠 403", R.call("crowd", "a", { rm: true, admin: "XXXXXXXXXX" }).status === 403);
const P = new LiveCore(mk(), () => t);
ok("기본 공용 판은 못 보냄", P.call("crowd", "a", { admin: "x" }).status === 403);
R.call("clock", "a", { rm: true, admin: A, h: 18 });
const pr = R.call("crowd", "a", { rm: true, admin: A, menu: "한식" });
ok("18시 준비 때는 409", pr.status === 409 && /22시/.test(pr.error), pr);
ok("준비 때 막히면 티켓 0", snap().cp.tickets === 0);
R.call("clock", "a", { rm: true, admin: A, h: 22 });

// 2 처음 코스(아무도 안 옴): 우기식당 을지로점 → 참프루(#121 가게 넓히기: 1차는 밥집, 2차는 술집이 먼저)
const d0 = snap();
ok("처음 2명 코스 우기식당 을지로점 → 참프루", pickCourse(d0, { people: 2 }).map((s) => s.name).join() === "우기식당 을지로점,참프루", pickCourse(d0, { people: 2 }).map((s) => s.name));
ok("처음엔 자리 찬 곳 없음", filledBy(d0, { people: 2 }).length === 0);

// 3 가상 손님 3팀(한식): 4명 우기식당(6석 → 2석), 3명 대동옥 을지로본점(우기식당 2석이라 못 앉아 다음 한식집으로), 2명 우기식당(2석 → 0석)
//   2차는 22시에 90분 넘게 여는 술집: 참프루 7석에 4+3명이 차서 2명 팀은 만선호프로
const c1 = R.call("crowd", "a", { rm: true, admin: A, menu: "한식" });
const T = c1.teams || [];
ok("3팀 보냄", T.length === 3 && T.every((x) => x.stops.length), c1);
ok("1팀 4명 → 우기식당 을지로점", T[0]?.people === 4 && T[0].stops[0] === "우기식당 을지로점" && !T[0].full.length, T[0]);
ok("2팀 3명 → 대동옥 을지로본점(우기식당 자리 참, 한식 그대로)", T[1]?.people === 3 && T[1].stops[0] === "대동옥 을지로본점" && T[1].full.join() === "우기식당 을지로점" && T[1].menu === "한식", T[1]);
ok("3팀 2명 → 우기식당 을지로점(남은 2석)", T[2]?.people === 2 && T[2].stops[0] === "우기식당 을지로점", T[2]);
const d1 = snap();
ok("티켓 3팀 9명 · 가상 3팀", d1.cp.tickets === 3 && d1.cp.people === 9 && d1.cp.fake === 3, d1.cp);
ok("우기식당 오는 중 2팀 6명(가상 2)", d1.cp.per.ba.coming.teams === 2 && d1.cp.per.ba.coming.people === 6 && d1.cp.per.ba.coming.fake === 2, d1.cp.per.ba.coming);
ok("대동옥 오는 중 1팀 3명", d1.cp.per.xar.coming.people === 3 && d1.cp.per.xar.coming.fake === 1, d1.cp.per.xar.coming);
ok("둘째 가게(참프루)는 아직 오는 중 아님", d1.cp.per.xbc.coming.teams === 0, d1.cp.per.xbc.coming);
const ba = d1.shops.find((s) => s.id === "ba");
ok("우기식당 남은 빈자리 0(사장님이 올린 6석 − 오는 6명)", freeSeats(d1, ba) === 0 && ba.seats === 6 && ba.status === "여유", { f: freeSeats(d1, ba), ba });
ok("손님 폰 2명 코스에서 우기식당 빠짐", !pickCourse(d1, { people: 2 }).some((s) => s.id === "ba"), pickCourse(d1, { people: 2 }).map((s) => s.name));
ok("손님 폰 한식 2명은 대동옥 을지로본점(우기식당 자리 참)", pickCourse(d1, { people: 2, menu: "한식" })[0]?.id === "xar", pickCourse(d1, { people: 2, menu: "한식" }).map((s) => s.name));
ok("자리 찬 곳 = 우기식당 을지로점", filledBy(d1, { people: 2 }).map((s) => s.name).join() === "우기식당 을지로점", filledBy(d1, { people: 2 }).map((s) => s.name));
ok("1명이면 우기식당도 아직 못 앉음(0석)", filledBy(d1, { people: 1 }).map((s) => s.id).includes("ba"));
const ev = d1.events[0];
ok("일어난 일 한 줄: 가상 손님 3팀, 1·2차 빈자리 모자람", ev.k === "ticket" && ev.text === "가상 손님 3팀: 4명 우기식당 을지로점 → 참프루 · 3명 대동옥 을지로본점 → 참프루(우기식당 을지로점 빈자리 모자람) · 2명 우기식당 을지로점 → 만선호프(2차 참프루 빈자리 모자람)", ev);
// 2차도 자리만큼 나눔(#41): 참프루 7석에 4+3명 → 2명 팀은 만선호프
ok("2차: 참프루·참프루·만선호프", T.map((x) => x.stops[1]).join() === "참프루,참프루,만선호프" && T[2].full2.join() === "참프루", T);
ok("2차로 올 예정: 참프루 2팀 7명, 만선호프 1팀 2명", d1.cp.per.xbc.later.people === 7 && d1.cp.per.xbc.later.teams === 2 && d1.cp.per.cha.later.people === 2, { xbc: d1.cp.per.xbc.later, cha: d1.cp.per.cha.later });
ok("2차 나눔: 참프루 2차 자리 참, 손님 폰 2명 코스 2차는 참프루 아님", !pickCourse(d1, { people: 2 }).slice(1).some((s) => s.id === "xbc"), pickCourse(d1, { people: 2 }).map((s) => s.name));
ok("가상 티켓마다 따로 적지 않음(한 줄만)", d1.events.filter((e) => /^티켓/.test(e.text)).length === 0, d1.events.map((e) => e.text));
const key = R.keys().ba;
const ow = R.ownerView("ba", key);
ok("사장님 화면: 빈자리 6, 오는 중 6명 가상 2팀", ow.seats === 6 && ow.coming.people === 6 && ow.coming.fake === 2, { seats: ow.seats, c: ow.coming });

// 4 진짜 손님 티켓은 가상이 아님(몸에 fake를 넣어도 무시), 가상 3명 팀이 간 대동옥(22시 할인 있음)으로
const rt = R.call("ticket", "b", { rm: true, people: 2, stops: ["xar"], lang: "ko", fake: true });
ok("손님 티켓 받음", rt.ticket && rt.ticket.stops[0].id === "xar", rt);
const d2 = snap();
ok("티켓 4팀 · 가상은 그대로 3팀", d2.cp.tickets === 4 && d2.cp.fake === 3, d2.cp);
ok("손님 티켓은 일어난 일에 적힘", /^쿠폰 받음 2명: 대동옥 을지로본점/.test(d2.events[0].text), d2.events[0]);
ok("대동옥 남은 빈자리 8 − 3 − 2 = 3", freeSeats(d2, d2.shops.find((s) => s.id === "xar")) === 3, freeSeats(d2, d2.shops.find((s) => s.id === "xar")));

// 5 계산하면 오는 중에서 빠짐(자리가 다시 남음): 손님 티켓으로 대동옥 계산
const tk = rt.ticket.id, code = R.codeOf("xar").code;
const ck = R.call("check", "b", { rm: true, ticket: tk, code: "xar." + code });
R.call("pay", "b", { rm: true, ticket: tk, hold: ck.hold, amount: 40000 });
ok("계산한 팀은 오는 중에서 빠짐", snap().cp.per.xar.coming.people === 3, snap().cp.per.xar.coming);

// 6 두 번 더 보내면 한식이 다 차고 다른 메뉴로, 2차도 자리가 차면 나눔(#41), 골목 가게 47곳이라 9팀 모두 자리 받음(#121)
const c2 = R.call("crowd", "a", { rm: true, admin: A, menu: "한식" });
ok("다음 3팀: 2차 자리 찬 곳은 그 팀 2차에서 빠짐", c2.teams.some((x) => x.full2.length) && c2.teams.every((x) => !x.full2.includes(x.stops[1])), c2.teams);
const c3 = R.call("crowd", "a", { rm: true, admin: A, menu: "한식" });
ok("한식 다 차면 다른 메뉴로 보냄", c3.teams.some((x) => x.menu === "" && x.stops.length && x.full.length), c3.teams);
ok("다른 메뉴로 간 팀 설명에 한식 자리 참", c3.teams.filter((x) => x.menu === "").every((x) => x.full.length > 0), c3.teams);
const d3 = snap();
ok("가상 9팀 모두 자리 받음(1차 가게 4곳 넘게 나뉨)", d3.cp.fake === 9 && d3.cp.tickets === 10 && [...c1.teams, ...c2.teams, ...c3.teams].every((x) => x.stops.length) && new Set([...c1.teams, ...c2.teams, ...c3.teams].map((x) => x.stops[0])).size >= 4, { cp: d3.cp, first: [...c1.teams, ...c2.teams, ...c3.teams].map((x) => x.stops[0]) });
ok("빈자리가 음수로 안 감", d3.shops.every((s) => freeSeats(d3, s) >= 0));

// 7 2시간 지나면 오는 중에서 빠짐
t += 2 * 3600e3 + 1000;
ok("2시간 뒤 우기식당 오는 중 없음", snap().cp.per.ba.coming.teams === 0);
ok("2시간 뒤 우기식당 다시 한식 코스 1차에", pickCourse(snap(), { people: 2, menu: "한식" })[0].id === "ba", pickCourse(snap(), { people: 2, menu: "한식" }).map((s) => s.name));

// 7b 가상 손님 계산(1분 둘러보기 서울시 단계, crowdPay): 열쇠 있어야, 1차 가게에서 인원 × 1인 가격, 두 번 불러도 한 번만, 손님 티켓은 안 건드림
ok("계산: 열쇠 없으면 403", R.call("crowdPay", "a", { rm: true }).status === 403);
const u0 = snap().cp.used;
const py = R.call("crowdPay", "a", { rm: true, admin: A });
const fk = R.sql.exec("SELECT id FROM tkfake").map((r) => r.id);
const withCp = fk.filter((id) => R.sql.exec("SELECT 1 FROM cp WHERE ticket=?", id).length);
ok("계산: 쿠폰 있는 가상 팀 모두 계산", py.paid > 0 && withCp.every((id) => R.sql.exec("SELECT 1 FROM cp WHERE ticket=? AND used IS NOT NULL", id).length), { py, n: withCp.length });
ok("계산: 쓴 쿠폰 수만큼 늘어남", snap().cp.used === u0 + py.paid, { u0, py, used: snap().cp.used });
const r1 = R.sql.exec("SELECT c.shop, c.people, c.amount, c.off, c.per, c.rate FROM cp c JOIN tkfake f ON f.id = c.ticket WHERE c.used IS NOT NULL LIMIT 1")[0];
const p1 = snap().shops.find((s) => s.id === r1.shop).price;
ok("계산: 금액 = 인원 × 1인 가격, 할인은 같은 셈", r1.amount === r1.people * p1 && r1.off === Math.min(r1.people * r1.per, Math.floor((r1.amount * r1.rate) / 1000) * 10), { r1, p1 });
ok("계산: 손님 티켓 쿠폰은 그대로(한 번만 쓴 것)", R.sql.exec("SELECT count(*) AS n FROM cp WHERE ticket=? AND used IS NOT NULL", tk)[0].n === 1);
ok("계산: 두 번째는 0팀", R.call("crowdPay", "a", { rm: true, admin: A }).paid === 0);
ok("계산: 일어난 일 한 줄", /^가상 손님 \d+팀 계산: /.test(snap().events.find((e) => e.k === "pay")?.text || ""), snap().events.slice(0, 3));

// 8 처음 상태로 → 가상 기록도 지움
R.call("reset", "a", { rm: true, admin: A });
const d4 = snap();
ok("처음 상태로: 티켓 0 · 가상 0", d4.cp.tickets === 0 && d4.cp.fake === 0, d4.cp);
ok("처음 상태로 뒤 표도 비었음", R.sql.exec("SELECT count(*) AS n FROM tkfake")[0].n === 0);

// 12/18 넓힘: 3차까지·세부 종류·가격대 하한(1차만)
{
  const d = snap();
  const c3 = pickCourse(d, { people: 2 }, 3), c2 = pickCourse(d, { people: 2 });
  ok("3차: 세 곳, 앞 두 곳은 2차 코스와 같음, 같은 가게 없음", c3.length === 3 && c3[0].id === c2[0].id && c3[1].id === c2[1].id && new Set(c3.map((s) => s.id)).size === 3, c3.map((s) => s.name));
  ok("3차는 2차와 업종이 다름", c3[2].menu !== c3[1].menu, c3.map((s) => s.menu));
  ok("다른 코스 후보도 세 곳씩", courseOptions(d, { people: 2 }, 3).every((c) => c.length === 3), courseOptions(d, { people: 2 }, 3).map((c) => c.length));
  const k = pickCourse(d, { people: 2, menu: "국밥·탕" }, 3);
  ok("세부 종류 국밥·탕: 1차가 그 종류", k[0] && (k[0].kinds || []).includes("국밥·탕"), k.map((s) => [s.name, s.kinds]));
  ok("가격대 하한은 1차만: 3만 원 이상이면 1차 가격 3만 원 넘음", mainOk({ menu: "한식", price: 30000 }, { budget: -30000 }) && !mainOk({ menu: "한식", price: 29000 }, { budget: -30000 }));
  const lo = pickCourse(d, { people: 2, budget: -20000 });
  ok("2만 원 이상: 1차는 2만 원 넘는 곳, 2차는 가격 상관없음", lo[0] && lo[0].price >= 20000, lo.map((s) => [s.name, s.price]));
}
console.log(`가상 손님 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
