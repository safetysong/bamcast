// 귀가 묶기(src/live.js) 시험: 방향 넷 요금·예보, 같은 방향·출발편·성별 묶기, 차 번호, 가상 손님(진행판 열쇠), 취소, 시연 시각(진행판만)
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/귀가_시험.mjs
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
const tmp = path.join(dir, ".귀가_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore, DIRS, SLOTS, HOME_NIGHT, fare, each } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T15:00:10Z"); // 0:00:10 KST
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

// 1 요금 셈: 심야 기본 6,700원(1.6km), 131m마다 140원, 시계 밖 20% 더함, 나누면 1인 몫 + 3,000원
ok("1.6km 6,700원", fare(1.6) === 6700, fare(1.6));
ok("1.7km 6,840원(131m 한 칸)", fare(1.7) === 6840, fare(1.7));
ok("시계 밖 1.6km 8,040원", fare(1.6, true) === 8040, fare(1.6, true));
ok("2명 나누기: 20,000원 → 13,000원", each(20000, 2) === 13000, each(20000, 2));
ok("3명 나누기: 20,000원 → 9,670원", each(20000, 3) === 9670, each(20000, 3));

// 2 방향 넷: 화면이 바로 쓰는 값
ok("방향 4곳", DIRS.length === 4, DIRS);
for (const d of DIRS) {
  ok(`${d.gu}: 거리 1~40km`, d.km > 1 && d.km < 40, d);
  ok(`${d.gu}: 혼자 = 요금 셈`, d.alone === fare(d.km, d.out), d);
  ok(`${d.gu}: 2명·3명 1인`, d.two === each(d.alone, 2) && d.three === each(d.alone, 3) && d.three < d.two && d.two < d.alone, d);
  ok(`${d.gu}: 예보 숫자 또는 없음`, d.fc === null || (Number.isInteger(d.fc) && d.fc >= 0), d);
}
ok("시계 밖 방향(고양)은 out", DIRS.filter((d) => d.gu.startsWith("고양")).every((d) => d.out === true), DIRS);
ok("예보 밤 날짜", HOME_NIGHT === null || /^\d{4}-\d{2}-\d{2}$/.test(HOME_NIGHT), HOME_NIGHT);
ok("출발편 셋", SLOTS.join() === "1:00,1:30,2:00", SLOTS);

// 3 방 열기와 신청 거절
const R = new LiveCore(mk(), () => t);
const c1 = R.call("claim", "a", { rm: true }), A = c1.admin;
const D = DIRS[0].gu, D2 = DIRS[1].gu;
// 본인 인증(12/18): 성별은 인증 결과로만, 시연 인증은 늘 시연 계정(여성), 남성 폰은 시험에서만 표를 고쳐 흉내 냄(실제는 통신사 본인확인 결과)
const vidOf = (g, X = R) => { const v = X.call("verify", "v", { rm: true }).verify.id; if (g !== "여") X.sql.exec("UPDATE vrf SET gender=? WHERE id=?", g, v); return v; };
const go = (b, ip = "v") => { const { gender, ...o } = b; return R.call("ride", ip, { rm: true, consent: true, ...(gender ? { vid: vidOf(gender) } : {}), ...o }); };
ok("동의 없으면 거절", R.call("ride", "v", { rm: true, dir: D, slot: "1:30", gender: "여" }).status === 400);
ok("없는 방향 거절", go({ dir: "부산", slot: "1:30", gender: "여" }).status === 400);
ok("없는 출발편 거절", go({ dir: D, slot: "3:00", gender: "여" }).status === 400);
ok("본인 인증 안 하면 거절", go({ dir: D, slot: "1:30", gender: "" }).status === 403);
ok("모르는 인증 번호 거절", R.call("ride", "v", { rm: true, consent: true, dir: D, slot: "1:30", vid: "ABCDEFGHJK" }).status === 403);
const vf = R.call("verify", "v", { rm: true }).verify;
ok("시연 인증은 시연 계정 여성, 폰에는 인증 번호만", vf.gender === "여" && vf.demo === true && /^[A-HJ-NP-Z2-9]{10}$/.test(vf.id), vf);

// 4 묶기: 같은 방향·출발편·성별끼리, 3명까지
const a = go({ dir: D, slot: "1:30", gender: "여" }).ride;
ok("첫 신청: 찾는 중 1명, 차 번호·1인 요금 없음", a.n === 1 && a.car === null && a.each === null && a.full === false && a.alone === DIRS[0].alone, a);
const b = go({ dir: D, slot: "1:30", gender: "여" }, "w").ride;
ok("같은 조건 둘째: 2명 묶임, 1인 = 2명 몫", b.n === 2 && b.each === DIRS[0].two && !b.full, b);
ok("묶이면 차 번호(시연 예시)", /^서울 \d{2}바 \d{4}$/.test(b.car), b.car);
const a2 = R.call("snapshot", "v", { rm: true, ride: a.id }).myRide;
ok("먼저 신청한 사람 화면도 2명·같은 차", a2.n === 2 && a2.car === b.car && a2.each === b.each, a2);
const m = go({ dir: D, slot: "1:30", gender: "남" }, "x").ride;
ok("성별 다르면 따로", m.n === 1, m);
const o = go({ dir: D, slot: "2:00", gender: "여" }, "y").ride;
ok("출발편 다르면 따로", o.n === 1, o);
const q = go({ dir: D2, slot: "1:30", gender: "여" }, "z").ride;
ok("방향 다르면 따로", q.n === 1 && q.alone === DIRS[1].alone, q);
const c = go({ dir: D, slot: "1:30", gender: "여" }, "u").ride;
ok("셋째: 3명 다 참, 1인 = 3명 몫", c.n === 3 && c.full && c.each === DIRS[0].three, c);
const e = go({ dir: D, slot: "1:30", gender: "여" }, "s").ride;
ok("넷째: 새 묶음", e.n === 1 && e.car === null, e);

// 5 시험용 방 진행판: 묶음 목록(성별·신청 번호 안 보임)
let s = R.call("snapshot", "a", { rm: true });
const G = s.rides.groups;
ok("묶음 5개, 신청 7명, 묶임 1, 기다림 4", G.length === 5 && s.rides.people === 7 && s.rides.matched === 1 && s.rides.waiting === 4, s.rides);
ok("묶음 줄: 묶음 번호·방향·출발편·몇 명·시각", G.every((g) => typeof g.g === "string" && g.dir && g.slot && g.n >= 1 && /^\d\d:\d\d$/.test(g.t)), G);
const raw = JSON.stringify(s.rides);
ok("목록에 성별 없음", !/"gender"|"여"|"남"/.test(raw), raw);
ok("목록에 손님 신청 번호 없음", ![a.id, b.id, c.id, m.id, e.id].some((id) => raw.includes(id)), raw);
ok("판 전체에도 손님 신청 번호 없음", ![a.id, b.id, c.id, m.id, e.id].some((id) => JSON.stringify(s).includes(id)));

// 6 가상 손님: 진행판 열쇠로 아무 묶음에나, 손님 신청 번호는 돌려주지 않음
const gfull = G.find((g) => g.n === 3);
const gOf = (id) => R.sql.exec("SELECT grp FROM ride WHERE id=?", id)[0].grp;
ok("열쇠 없으면 403", R.call("fake", "a", { rm: true, g: gOf(m.id) }).status === 403);
ok("틀린 열쇠 403", R.call("fake", "a", { rm: true, g: gOf(m.id), admin: "XXXXXXXXXX" }).status === 403);
ok("없는 묶음 404", R.call("fake", "a", { rm: true, g: "nope", admin: A }).status === 404);
ok("다 찬 묶음 409", R.call("fake", "a", { rm: true, g: gfull.g, admin: A }).status === 409);
const f1 = R.call("fake", "a", { rm: true, g: gOf(m.id), admin: A });
ok("가상 손님 넣음: 2명", f1.group && f1.group.n === 2 && f1.group.full === false, f1);
ok("돌려준 값에 손님 신청 번호 없음", !JSON.stringify(f1).includes(m.id) && !("ride" in f1), f1);
const m2 = R.call("snapshot", "v", { rm: true, ride: m.id }).myRide;
ok("그 손님 화면: 묶였어요 2명(가상 1)·차 번호", m2.n === 2 && m2.fake === 1 && m2.car && m2.gender === "남", m2);
ok("목록: 가상 1명 보임", R.call("snapshot", "a", { rm: true }).rides.groups.find((g) => g.g === gOf(m.id)).fake === 1);

// 7 손님 화면의 시험 단추(신청 번호로 내 묶음에만)
const f2 = R.call("fake", "v", { rm: true, id: e.id });
ok("내 묶음에 가상 손님: 2명", f2.ride && f2.ride.n === 2 && f2.ride.id === e.id, f2);
ok("없는 신청에 가상 손님 400", R.call("fake", "v", { rm: true, id: "nope" }).status === 400);

// 8 취소: 내 줄 지움, 가상만 남은 묶음은 같이 지움
const gE = gOf(e.id);
ok("취소", R.call("cancel", "s", { rm: true, id: e.id }).ride.gone === true);
ok("취소 뒤 내 화면은 지워짐", R.call("snapshot", "s", { rm: true, ride: e.id }).myRide.gone === true);
ok("가상만 남은 묶음도 사라짐", !R.call("snapshot", "a", { rm: true }).rides.groups.some((g) => g.g === gE) && R.sql.exec("SELECT count(*) AS n FROM ride WHERE grp=?", gE)[0].n === 0);
ok("없는 신청 취소 404", R.call("cancel", "s", { rm: true, id: e.id }).status === 404);
ok("셋 중 하나 취소하면 2명", (R.call("cancel", "u", { rm: true, id: c.id }), R.call("snapshot", "v", { rm: true, ride: a.id }).myRide.n === 2));

// 9 시연 시각: 방은 진행판만
ok("방: 열쇠 없이 시각 바꾸기 403", R.call("clock", "v", { rm: true, h: 0 }).status === 403);
ok("방: 틀린 열쇠 403", R.call("clock", "v", { rm: true, h: 0, admin: "XXXXXXXXXX" }).status === 403);
ok("방: 진행판 0시", R.call("clock", "a", { rm: true, h: 0, admin: A }).clock === 0 && R.call("snapshot", "a", { rm: true }).clock === 0);
ok("방: 없는 시각 400", R.call("clock", "a", { rm: true, h: 5, admin: A }).status === 400);
const P = new LiveCore(mk(), () => t);
ok("기본 공용 판: 시각 바꾸기는 그대로(입구가 운영 비밀번호 확인)", P.call("clock", "a", { h: 1 }).clock === 1);
ok("기본 공용 판: 묶음 번호 가상 손님은 막힘", P.call("fake", "a", { g: "x", admin: "y" }).status === 403);

// 10 오래된 신청은 6시간 뒤 지움, 처음 상태로 되돌리면 모두 지움
t += 6 * 3600e3 + 1000;
ok("6시간 지나면 지워짐", R.call("snapshot", "a", { rm: true }).rides.people === 0);
go({ dir: D, slot: "1:00", gender: "여" });
R.call("reset", "a", { rm: true, admin: A });
ok("처음 상태로: 신청 0, 시각 22시", R.call("snapshot", "a", { rm: true }).rides.people === 0 && R.call("snapshot", "a", { rm: true }).clock === 22);

console.log(`귀가 묶기 시험: 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
