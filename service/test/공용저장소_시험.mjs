// 공용 저장소(src/live.js) 시험: Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 API·배포한 곳은 부르지 않음
// 실행: node test/공용저장소_시험.mjs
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
const tmp = path.join(dir, ".live_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore, DIRS, fare, each } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

const db = new DatabaseSync(":memory:");
const sql = { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } };
let t = Date.parse("2026-12-18T13:00:00Z"); // 22:00 KST
const L = new LiveCore(sql, () => t);
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

// 1 처음 상태
let s = L.call("snapshot", "a", {});
ok("처음: 골목 가게 47곳(#121 가게 넓히기), 시각 22시", s.shops.length === 47 && s.clock === 22, [s.shops.length, s.clock]);
ok("처음: 을지정육 여유 6자리", s.shops.find((x) => x.id === "na").seats === 6, s.shops[0]);
const G = DIRS[0].gu; // 첫 방향: 새벽 1시대 AI 예보가 가장 큰 구
ok("귀가 방향 4곳(새벽 1시대 AI 예보 큰 순), 거리 있음", DIRS.length === 4 && DIRS.every((d, i) => i === 0 || DIRS[i - 1].fc >= d.fc) && DIRS[0].km > 5, DIRS);
ok("같은 판 번호면 짧게", L.call("snapshot", "a", { v: String(s.v) }).same === true);

// 2 사장님: 값 올리기(고르기만)
let r = L.call("shop", "o", { id: "na", status: "여유", seats: 5, offer: 2000, hours: [22, 21, 23] });
ok("사장님 올림: 빈자리 5, 혜택 시간 순서대로", r.shop.seats === 5 && r.shop.hours.join() === "21,22,23", r);
ok("판 번호 올라감", r.v > s.v, r.v);
ok("사장님 틀린 값 막음(빈자리 99)", L.call("shop", "o", { id: "na", status: "여유", seats: 99, offer: 2000, hours: [22] }).status === 400);
ok("사장님 큰길 가게는 못 올림", L.call("shop", "o", { id: "ga", status: "여유", seats: 3, offer: 0, hours: [] }).status === 400);
ok("만석이면 빈자리 0", L.call("shop", "o", { id: "aa", status: "만석", seats: 4, offer: 2000, hours: [22] }).shop.seats === 0);

// 3 방문객: 쿠폰 받기 → 자리 잡아 둠
r = L.call("coupon", "v1", { shop: "na", people: 4, lang: "en" });
const code = r.coupon?.code;
ok("쿠폰 발급: 글자 6개, 2,000원, 4명", /^[A-Z2-9]{6}$/.test(code) && r.coupon.off === 2000 && r.coupon.people === 4, r);
ok("쿠폰 받자마자 빈자리 5 → 1", L.shopRow("na").seats === 1, L.shopRow("na"));
ok("빈자리 모자라면 막음(1자리에 2명)", L.call("coupon", "v2", { shop: "na", people: 2 }).status === 409);
ok("만석 가게 쿠폰 막음", L.call("coupon", "v2", { shop: "aa", people: 1 }).status === 409);
ok("혜택 없는 가게 쿠폰 막음(사랑방칼국수)", L.call("coupon", "v2", { shop: "ka", people: 1 }).status === 409);
ok("큰길 가게 쿠폰 막음", L.call("coupon", "v2", { shop: "ga", people: 1 }).status === 400);
r = L.call("coupon", "v2", { shop: "na", people: 1 });
ok("마지막 1자리 쿠폰 → 만석으로 바뀜", r.coupon && L.shopRow("na").status === "만석" && L.shopRow("na").seats === 0, L.shopRow("na"));

// 4 사장님: QR 찍기
ok("다른 가게에서 찍으면 막음", L.call("scan", "o", { shop: "da", code: "BAMCAST:" + code }).why?.includes("다른 가게"));
r = L.call("scan", "o", { shop: "na", code: "BAMCAST:" + code });
ok("우리 가게에서 찍으면 사용 완료, 청구 1,000원", r.ok === true && r.shopBill === 1000 && r.coupon.used, r);
r = L.call("scan", "o", { shop: "na", code: code.toLowerCase() });
ok("같은 쿠폰 다시 찍으면(글자로 넣어도) 이미 사용", r.ok === false && r.why.includes("이미"), r);
ok("없는 쿠폰", L.call("scan", "o", { shop: "na", code: "ZZZZZZ" }).why?.includes("없는"));
ok("다른 QR(인터넷 주소)", L.call("scan", "o", { shop: "na", code: "https://example.com" }).why?.includes("아니에요"));
s = L.call("snapshot", "a", { coupon: code });
ok("서울시 판: 발급 2, 사용 1, 청구 1,000원", s.coupons.issued === 2 && s.coupons.used === 1 && s.coupons.bill === 1000, s.coupons);
ok("방문객 폰: 내 쿠폰 사용 완료로 보임", s.myCoupon.used === "22:00", s.myCoupon);
ok("판에는 쿠폰 글자가 안 보임", !JSON.stringify(s.coupons).includes(code));
ok("기록 흐름에 쿠폰 사용이 위에", s.events[0].k === "scan", s.events[0]);

// 5 귀가 묶기(본인 인증한 폰만, 성별은 인증 결과로만, 남성 폰은 시험에서만 표를 고쳐 흉내 냄)
const V = (g = "여") => { const v = L.call("verify", "r0", {}).verify.id; if (g !== "여") L.sql.exec("UPDATE vrf SET gender=? WHERE id=?", g, v); return v; };
ok("동의 없으면 막음", L.call("ride", "r1", { dir: G, slot: "1:00", vid: V() }).status === 400);
const a1 = L.call("ride", "r1", { dir: G, slot: "1:00", vid: V(), consent: true }).ride;
ok("혼자: 기다림, 혼자 요금만", a1.n === 1 && a1.each === null && a1.alone === fare(DIRS[0].km), a1);
const b1 = L.call("ride", "r2", { dir: G, slot: "1:00", vid: V("남"), consent: true }).ride;
ok("성별 다르면 다른 묶음", b1.n === 1, b1);
const a2 = L.call("ride", "r3", { dir: G, slot: "1:00", vid: V(), consent: true }).ride;
ok("같은 방향·출발편·성별이면 2명 묶임, 1인 = 미터/2 + 3,000원", a2.n === 2 && a2.each === each(a2.alone, 2), a2);
ok("앞 사람 화면도 2명으로", L.rideView(a1.id).n === 2);
const a3 = L.call("fake", "r1", { id: a1.id }).ride;
ok("가상 신청자로 3명, 다 참", a3.n === 3 && a3.full && a3.fake === 1, a3);
ok("다 찬 묶음에 가상 더 못 넣음", L.call("fake", "r1", { id: a1.id }).status === 409);
const a4 = L.call("ride", "r4", { dir: G, slot: "1:00", vid: V(), consent: true }).ride;
ok("4번째 사람은 새 묶음", a4.n === 1, a4);
ok("다른 출발편은 다른 묶음", L.call("ride", "r5", { dir: G, slot: "1:30", vid: V(), consent: true }).ride.n === 1);
ok("없는 방향 막음", L.call("ride", "r5", { dir: "부산", slot: "1:00", vid: V(), consent: true }).status === 400);
s = L.call("snapshot", "a", {});
ok("서울시 판: 묶음 수·사람 수, 성별은 안 보임", s.rides.matched === 1 && s.rides.people === 6 && !JSON.stringify(s.rides).match(/"(여|남)"/), s.rides);
const c = L.call("cancel", "r2", { id: b1.id });
ok("취소하면 지워짐", c.ride.gone && L.rideView(b1.id).gone);
t += 7 * 3600e3; L.call("snapshot", "a", {});
ok("6시간 지난 귀가 신청은 지움", L.rideView(a1.id).gone);
ok("본인 인증 없으면 막음", L.call("ride", "r6", { dir: G, slot: "2:00", consent: true }).status === 403);
const vf = L.call("verify", "r6", {}).verify;
const x1 = L.call("ride", "r6", { dir: G, slot: "2:00", vid: vf.id, gender: "남", consent: true }).ride;
ok("폰이 성별을 보내도 인증한 성별(시연 계정 여성)로", x1.gender === "여" && vf.gender === "여", x1);
L.call("cancel", "r6", { id: x1.id });
L.sql.exec("UPDATE vrf SET t=? WHERE id=?", t - 13 * 3600e3, vf.id);
ok("12시간 지난 인증은 다시", L.call("ride", "r7", { dir: G, slot: "2:00", vid: vf.id, consent: true }).status === 403);

// 6 시연 시각·지킴이·처음으로
ok("시각 1시로", L.call("clock", "s", { h: 1 }).clock === 1 && L.call("snapshot", "a", {}).clock === 1);
ok("없는 시각 막음", L.call("clock", "s", { h: 15 }).status === 400);
ok("1시엔 을지정육 혜택 시간 아님", L.call("shop", "o", { id: "na", status: "여유", seats: 3, offer: 2000, hours: [21] }).shop && L.call("coupon", "v9", { shop: "na", people: 1 }).status === 409);
let blocked = 0; for (let i = 0; i < 305; i++) if (L.call("clock", "spam", { h: 22 }).status === 429) blocked++;
ok("한 곳(IP)에서 5분 300번 넘으면 막음", blocked === 5, blocked);
ok("읽기는 막지 않음", !L.call("snapshot", "spam", {}).error);
ok("없는 요청", L.call("drop", "x", {}).status === 404);
r = L.call("reset", "s", {});
s = L.call("snapshot", "a", {});
ok("처음으로: 쿠폰·귀가 0, 22시, 기본 빈자리", s.coupons.issued === 0 && s.rides.people === 0 && s.clock === 22 && s.shops.find((x) => x.id === "na").seats === 6, s);
ok("shopMap: 시각과 골목 가게 47곳", Object.keys(L.call("shopMap", "x", {}).shops).length === 47);

console.log(fail ? `실패 ${fail}건, 통과 ${pass}건` : `모두 통과 ${pass}건(실제 API·배포한 곳 부름 0번)`);
process.exit(fail ? 1 : 0);
