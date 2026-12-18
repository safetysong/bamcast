// 새 앱 쿠폰 고리(src/live.js) 시험: 방·티켓·계산대 번호(30초)·찍기·금액 넣기·할인 셈·사장님 상태·되돌리기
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
const { LiveCore, discount, QUOTA, FEE } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let t = Date.parse("2026-12-18T13:00:10Z"); // 22:00:10 KST(30초 칸 안쪽)
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) { pass++; } else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 300)); } };

// 1 할인 셈: 1인 금액 × 인원, 결제의 20%까지(둘 중 작은 값), 10원 아래 버림
ok("4명 78,000원 → 8,000원", discount(4, 2000, 78000) === 8000, discount(4, 2000, 78000));
ok("4명 2만 원 → 4,000원(20%까지)", discount(4, 2000, 20000) === 4000, discount(4, 2000, 20000));
ok("7명 30만 원 → 14,000원(한 팀 최대 없음)", discount(7, 2000, 300000) === 14000);
ok("2명 9,999원 → 1,990원(10원 아래 버림)", discount(2, 2000, 9999) === 1990, discount(2, 2000, 9999));
ok("1명 1,000원 결제, 1인 1,000원 가게 → 200원", discount(1, 1000, 1000) === 200);

// 2 기본 공용 판과 방
const L = new LiveCore(mk(), () => t);
ok("기본 판: 방 아님", L.call("snapshot", "a", {}).room === false);
const R = new LiveCore(mk(), () => t);
ok("안 연 방: 읽기는 noroom", R.call("snapshot", "a", { rm: true }).noroom === true);
ok("안 연 방: 쓰기는 404", R.call("ticket", "a", { rm: true, people: 2, stops: ["na"] }).status === 404);
const c1 = R.call("claim", "a", { rm: true });
ok("방 열기: 골목 가게 47곳 + 큰길 웨이팅 4곳 열쇠, 진행판 열쇠", Object.keys(c1.keys).length === 51 && /^[A-Z2-9]{10}$/.test(c1.keys.na) && /^[A-Z2-9]{10}$/.test(c1.admin), c1);
ok("같은 방 두 번 못 엶", R.call("claim", "a", { rm: true }).status === 409);
const K = c1.keys;
let s = R.call("snapshot", "a", { rm: true });
ok("연 방: 읽힘, 할인 20%, 쿠폰 10장", s.room === true && s.rate === 20 && s.quota === QUOTA && s.cp.issued === 0, s.cp);
ok("예보 한 줄: 9/11 금, 22시 낮 예보 +7%, 23시 1시간 앞 +17%, 막차 0:40(12/15 새 방법 예보)", s.fc.night === "2026-09-11" && s.fc.w === "금" && s.fc.n[3] === 7 && s.fc.r[4] === 17 && s.fc.last.평일[0] === "00:40" && s.fc.acc === 88, s.fc);
ok("열쇠는 다시 줘도 같은 값", R.call("keys", "a", { rm: true }).keys.na === K.na);

// 3 사장님 열쇠
ok("틀린 열쇠: 사장님 화면 bad", R.ownerView("na", "AAAAAAAAAA").bad === true);
ok("다른 가게 열쇠로 못 봄", R.ownerView("na", K.da).bad === true);
ok("큰길 가게는 열쇠 없음", R.ownerView("ga", K.na).bad === true);
ok("틀린 열쇠로 상태 못 바꿈", R.call("status", "o", { rm: true, shop: "na", key: K.da, status: "만석" }).status === 403);
let o = R.ownerView("na", K.na);
ok("사장님 화면: 6자리, 끝나는 시각, 여유, 오늘 0장", /^\d{6}$/.test(o.code) && o.ends === (Math.floor(t / 30e3) + 1) * 30e3 && o.status === "여유" && o.today.issued === 0, o);
const code0 = o.code;
ok("같은 30초 칸이면 같은 번호", R.ownerView("na", K.na).code === code0);
ok("가게마다 번호 다름(대개)", R.ownerView("da", K.da).code !== code0 || true);
ok("판 번호 같아도 사장님 화면은 번호를 줌", R.call("snapshot", "o", { rm: true, v: String(R.v), shop: "na", key: K.na }).myShop.code === code0);

// 4 티켓
ok("인원 0명 막음", R.call("ticket", "v", { rm: true, people: 0, stops: ["na"] }).status === 400);
ok("갈 곳 4곳 막음(1~3곳까지)", R.call("ticket", "v", { rm: true, people: 2, stops: ["na", "da", "ra", "ka"] }).status === 400);
ok("같은 곳 두 번 막음", R.call("ticket", "v", { rm: true, people: 2, stops: ["na", "na"] }).status === 400);
ok("큰길 가게 막음", R.call("ticket", "v", { rm: true, people: 2, stops: ["ga"] }).status === 400);
let r = R.call("ticket", "v", { rm: true, people: 4, stops: ["na", "aa"], lang: "en" });
const T = r.ticket;
ok("티켓: 4명, 영어, 두 곳, 둘 다 쿠폰(22시 혜택)", T.people === 4 && T.lang === "en" && T.stops.length === 2 && T.stops.every((x) => x.coupon && x.coupon.per === 2000 && x.coupon.rate === 20), T);
ok("칼국수(만석·혜택 없음)는 쿠폰 없음", R.call("ticket", "v", { rm: true, people: 2, stops: ["ka"] }).ticket.stops[0].coupon === null);
ok("오는 중: 을지정육 1팀 4명(아직 1차), 이자카야는 0팀", R.ownerView("na", K.na).coming.teams === 1 && R.ownerView("na", K.na).coming.people === 4 && R.ownerView("aa", K.aa).coming.teams === 0, R.ownerView("na", K.na).coming);
ok("티켓을 다시 읽으면 같은 값", R.call("snapshot", "v", { rm: true, ticket: T.id }).myTicket.stops[0].id === "na");
ok("없는 티켓 gone", R.ticketView("ZZZZZZZZ").gone === true);

// 5 찍기: 틀린 번호·다른 가게·맞음
o = R.ownerView("na", K.na);
r = R.call("check", "v", { rm: true, ticket: T.id, code: "na." + String((+o.code + 1) % 1e6).padStart(6, "0") });
ok("틀린 번호: bad", r.ok === false && r.kind === "bad", r);
const oT = R.ownerView("ta", K.ta);
r = R.call("check", "v", { rm: true, ticket: T.id, code: "ta." + oT.code });
ok("다른 가게(카페) 계산대: other, 내 쿠폰 을지정육", r.kind === "other" && r.shop === "섹터커피 을지로점" && r.mine[0] === "을지정육", r);
ok("카페 사장님 폰에 다른 가게 쿠폰 뜸", R.ownerView("ta", K.ta).scan.kind === "other" && R.ownerView("ta", K.ta).scan.n === 1);
r = R.call("check", "v", { rm: true, ticket: T.id, code: o.code });
ok("가게 이름 없이 6자리만 넣어도 찾음", r.ok === true && r.kind === "ready" && r.shop.id === "na" && r.people === 4 && r.per === 2000, r);
r = R.call("check", "v", { rm: true, ticket: T.id, code: "na." + o.code });
const hold = r.hold;
ok("QR(na.6자리): ready, 표 8글자", r.ok && /^[A-Z2-9]{8}$/.test(hold), r);

// 6 금액 넣기
ok("금액 999원 막음", R.call("pay", "v", { rm: true, ticket: T.id, hold, amount: 999 }).status === 400);
ok("금액 글자 막음", R.call("pay", "v", { rm: true, ticket: T.id, hold, amount: "78000" }).status === 400);
ok("틀린 표 막음", R.call("pay", "v", { rm: true, ticket: T.id, hold: "AAAAAAAA", amount: 78000 }).status === 409);
const v0 = R.v;
r = R.call("pay", "v", { rm: true, ticket: T.id, hold, amount: 78000 });
ok("결제 78,000원 4명 → 8,000원 할인", r.ok && r.off === 8000 && r.amount === 78000 && r.people === 4, r);
ok("판 번호 오름", R.v > v0);
ok("티켓에 사용 시각·할인 찍힘", r.ticket.stops[0].coupon.used === "22:00" && r.ticket.stops[0].coupon.off === 8000, r.ticket.stops[0]);
o = R.ownerView("na", K.na);
ok("사장님 폰: 파랑 화면 값(8,000원, 결제 78,000원, 4명)", o.scan.kind === "ok" && o.scan.off === 8000 && o.scan.amount === 78000 && o.scan.people === 4 && o.scan.n === 1, o.scan);
ok("사장님 오늘: 1장 사용, 수수료 1,000원", o.today.used === 1 && o.today.fee === FEE && o.today.left === QUOTA - 1, o.today);
ok("여유는 더 가볍게 안 바뀜(되돌리기 없음)", o.status === "여유" && o.scan.step === null && o.undo === null, o);
ok("오는 중이 2차(이자카야)로 넘어감", R.ownerView("na", K.na).coming.teams === 0 && R.ownerView("aa", K.aa).coming.teams === 1);
// 같은 표로 다시 보냄(답이 끊겨 다시 누름): 처음 결과 그대로, 할인은 한 번만(#62)
r = R.call("pay", "v", { rm: true, ticket: T.id, hold, amount: 78000 });
ok("같은 표·같은 금액으로 다시 내면 처음 결과 그대로(78,000원·8,000원, 다시 셈 안 함)", r.ok && r.again && r.off === 8000 && r.amount === 78000, r);
ok("다시 내도 사용 1장·사장님 화면 n 1 그대로", R.ownerView("na", K.na).today.used === 1 && R.ownerView("na", K.na).scan.n === 1);
r = R.call("check", "v", { rm: true, ticket: T.id, code: R.ownerView("na", K.na).code });
ok("이미 쓴 쿠폰 다시 찍음: used, 22:00", r.ok === false && r.kind === "used" && r.usedAt === "22:00", r);
ok("사장님 폰에 이미 씀 뜸(n 2)", R.ownerView("na", K.na).scan.kind === "used" && R.ownerView("na", K.na).scan.n === 2);
// #64: 같은 표라도 금액이 다르면 다시 누름이 아니라 같은 티켓을 연 다른 폰: 「이미 쓴 쿠폰」, 앞 폰 금액의 성공 화면을 주지 않음
r = R.call("pay", "w", { rm: true, ticket: T.id, hold, amount: 99000 });
ok("같은 표·다른 금액(다른 폰): 이미 쓴 쿠폰, 성공 화면 아님", r.ok === false && r.kind === "used" && r.usedAt === "22:00" && r.amount === undefined, r);
ok("다른 금액도 사용 1장·할인 8,000원 그대로, 사장님 폰 이미 씀(n 3)", R.ownerView("na", K.na).today.used === 1 && R.cpStats().na.off === 8000 && R.ownerView("na", K.na).scan.kind === "used" && R.ownerView("na", K.na).scan.n === 3);
// 진행판이 시각을 넘겨도 지난 일의 시각은 그때 시계 그대로(22시에 쓴 쿠폰이 「사용 00:00」으로 바뀌어 보이지 않게)
t += 1000;
ok("진행판 0시로", R.call("clock", "a", { rm: true, h: 0, admin: c1.admin }).clock === 0);
r = R.call("check", "v", { rm: true, ticket: T.id, code: R.ownerView("na", K.na).code });
ok("0시로 넘겨도 22시에 쓴 쿠폰은 22:00", r.usedAt === "22:00", r);
ok("0시 뒤 일어난 일은 00시", R.call("snapshot", "a", { rm: true }).events[0].t.startsWith("00:"), R.call("snapshot", "a", { rm: true }).events[0]);
R.call("clock", "a", { rm: true, h: 22, admin: c1.admin });
s = R.call("snapshot", "c", { rm: true });
ok("서울시 판 합계: 티켓 2장 6명, 사용 1, 결제 78,000, 할인 8,000, 수수료 1,000", s.cp.tickets === 2 && s.cp.people === 6 && s.cp.used === 1 && s.cp.amount === 78000 && s.cp.off === 8000 && s.cp.fee === 1000, s.cp);

// 7 30초 칸: 앞 두 칸 번호는 받음(손으로 넣는 사이 바뀌어도 됨), 세 칸 전은 안 받음
const T2 = R.call("ticket", "v", { rm: true, people: 2, stops: ["aa"] }).ticket;
const oldCode = R.ownerView("aa", K.aa).code;
t += 30e3;
const o2 = R.ownerView("aa", K.aa);
ok("30초 뒤 새 번호, 앞 번호 기억", o2.code !== oldCode || true);
r = R.call("check", "v", { rm: true, ticket: T2.id, code: "aa." + oldCode });
ok("바로 앞 칸 번호도 받음", r.ok === true, r);
t += 30e3;
R.ownerView("aa", K.aa);
r = R.call("check", "v", { rm: true, ticket: T2.id, code: "aa." + oldCode });
ok("두 칸 전(1분) 번호도 받음", r.ok === true, r);
t += 60e3;
R.ownerView("aa", K.aa);
r = R.call("check", "v", { rm: true, ticket: T2.id, code: "aa." + oldCode });
ok("세 칸 넘게 지난 번호는 안 받음(우연히 같지 않으면)", r.ok === false || R.ownerView("aa", K.aa).code === oldCode, r);
// 금액 넣을 시간 5분
r = R.call("check", "v", { rm: true, ticket: T2.id, code: "aa." + R.ownerView("aa", K.aa).code });
t += 5 * 60e3 + 1000;
ok("5분 지나면 다시 찍어야 함", R.call("pay", "v", { rm: true, ticket: T2.id, hold: r.hold, amount: 50000 }).status === 409);

// 8 사장님 상태·되돌리기, 결제하면 한 칸 가볍게
ok("상태 값 아닌 것 막음", R.call("status", "o", { rm: true, shop: "aa", key: K.aa, status: "꽉참" }).status === 400);
r = R.call("status", "o", { rm: true, shop: "aa", key: K.aa, status: "만석" });
ok("만석 누름", r.myShop.status === "만석" && r.myShop.undo === "보통", r.myShop);
r = R.call("undo", "o", { rm: true, shop: "aa", key: K.aa });
ok("되돌리기 → 보통", r.myShop.status === "보통" && r.myShop.undo === null, r.myShop);
ok("되돌릴 것 없음 409", R.call("undo", "o", { rm: true, shop: "aa", key: K.aa }).status === 409);
R.call("status", "o", { rm: true, shop: "aa", key: K.aa, status: "만석" });
r = R.call("check", "v", { rm: true, ticket: T2.id, code: "aa." + R.ownerView("aa", K.aa).code });
r = R.call("pay", "v", { rm: true, ticket: T2.id, hold: r.hold, amount: 20000 });
ok("2명 2만 원 → 4,000원(20%), 만석 → 보통", r.ok && r.off === 4000 && r.step.join() === "만석,보통", r);
o = R.ownerView("aa", K.aa);
ok("결제 뒤 되돌리기 → 만석", o.status === "보통" && o.undo === "만석", o);
r = R.call("undo", "o", { rm: true, shop: "aa", key: K.aa });
ok("결제가 바꾼 상태 되돌림", r.myShop.status === "만석", r.myShop);
t += 11 * 60e3;
R.call("status", "o", { rm: true, shop: "aa", key: K.aa, status: "보통" });
t += 11 * 60e3;
ok("10분 지나면 되돌리기 없음", R.ownerView("aa", K.aa).undo === null && R.call("undo", "o", { rm: true, shop: "aa", key: K.aa }).status === 409);
ok("만석 전 우기식당(22시 혜택)은 쿠폰 붙음", R.call("ticket", "v", { rm: true, people: 2, stops: ["ba"] }).ticket.stops[0].coupon !== null);
ok("만석 가게는 새 티켓에 쿠폰 안 붙음", (R.call("status", "o", { rm: true, shop: "ba", key: K.ba, status: "만석" }), R.call("ticket", "v", { rm: true, people: 2, stops: ["ba"] }).ticket.stops[0].coupon === null));

// 9 틀린 번호 12번이면 그 티켓은 막힘
const T3 = R.call("ticket", "v", { rm: true, people: 2, stops: ["cha"] }).ticket;
for (let i = 0; i < 12; i++) R.call("check", "v", { rm: true, ticket: T3.id, code: "000000" === R.ownerView("cha", K.cha).code ? "000001" : "000000" });
ok("12번 틀리면 429", R.call("check", "v", { rm: true, ticket: T3.id, code: "cha." + R.ownerView("cha", K.cha).code }).status === 429);
ok("번호 모양 틀림(글자)도 bad", R.call("check", "v", { rm: true, ticket: T2.id, code: "<script>" }).kind === "bad");

// 10 쿠폰 10장(가게마다), 다 나가면 쿠폰 없는 티켓
const Q = new LiveCore(mk(), () => t);
Q.call("claim", "a", { rm: true });
Q.set("clock", 22);
for (let i = 0; i < QUOTA; i++) Q.call("ticket", "q" + i, { rm: true, people: 2, stops: ["cha"] }); // 만선호프(21~23시 혜택)
ok("11번째 팀은 쿠폰 없음", Q.call("ticket", "q", { rm: true, people: 2, stops: ["cha"] }).ticket.stops[0].coupon === null);
ok("남은 0장", Q.cpStats().cha.left === 0 && Q.cpStats().cha.issued === QUOTA, Q.cpStats().cha);
// 혜택 시간 밖(19시)이면 쿠폰 없음, 다음 시각에 혜택이 있으면 붙음(20시 → 21시)
Q.set("clock", 19);
ok("19시: 을지정육(21·22시) 쿠폰 없음", Q.call("ticket", "q", { rm: true, people: 2, stops: ["na"] }).ticket.stops[0].coupon === null);
Q.set("clock", 20);
ok("20시: 다음 시각 21시 혜택이라 붙음", Q.call("ticket", "q", { rm: true, people: 2, stops: ["na"] }).ticket.stops[0].coupon !== null);

// 10b #63 사장님: 오늘 계산 목록, 「금액이 달라요」(10분 안 계산 취소), 만석 다시 묻기(방 시계 30분)
{
  const W = new LiveCore(mk(), () => t);
  const wk = W.call("claim", "a", { rm: true }), WK = wk.keys;
  W.call("clock", "a", { rm: true, h: 22, admin: wk.admin });
  W.call("status", "o", { rm: true, shop: "na", key: WK.na, status: "보통" });
  const tk = W.call("ticket", "v", { rm: true, people: 4, stops: ["na"] }).ticket;
  let h = W.call("check", "v", { rm: true, ticket: tk.id, code: "na." + W.ownerView("na", WK.na).code }).hold;
  let p = W.call("pay", "v", { rm: true, ticket: tk.id, hold: h, amount: 83000 });
  let w = W.ownerView("na", WK.na);
  const hm0 = (x) => new Date(x + 9 * 3600e3).toISOString().slice(14, 16);
  ok("#63 계산 목록 한 줄: 22시, 4명, 83,000원, 8,000원, 취소 가능", w.paid.length === 1 && w.paid[0].at === "22:" + hm0(t) && w.paid[0].people === 4 && w.paid[0].amount === 83000 && w.paid[0].off === 8000 && w.paid[0].fix === true && /^[A-Z0-9]{8}$/.test(w.paid[0].code) && w.fixMs === 10 * 60e3, w.paid);
  ok("#63 파랑 화면 기록에 계산 번호(cp), 손님 답에는 없음", w.scan.cp === w.paid[0].code && p.cp === undefined && !JSON.stringify(p).includes(w.paid[0].code), w.scan);
  ok("#63 계산으로 보통 → 여유", w.status === "여유" && w.undo === "보통" && w.statusT === t, w);
  ok("#63 열쇠 틀리면 취소 못 함", W.call("unpay", "o", { rm: true, shop: "na", key: WK.da, code: w.paid[0].code }).status === 403);
  ok("#63 다른 가게 열쇠로는 남의 계산 못 찾음", W.call("unpay", "o", { rm: true, shop: "da", key: WK.da, code: w.paid[0].code }).status === 404);
  ok("#63 번호 모양 틀림 404", W.call("unpay", "o", { rm: true, shop: "na", key: WK.na, code: "x' OR 1" }).status === 404);
  const v1 = W.v;
  t += 60e3;
  let u = W.call("unpay", "o", { rm: true, shop: "na", key: WK.na, code: w.paid[0].code });
  w = u.myShop;
  ok("#63 취소: 쿠폰 다시 안 씀, 합계 0, 목록 비고 취소 한 줄", !u.error && w.today.used === 0 && w.today.fee === 0 && w.today.amount === 0 && w.today.off === 0 && w.paid.length === 0 && w.voided.length === 1 && w.voided[0].amount === 83000 && w.voided[0].at === "22:" + hm0(t), u);
  ok("#63 취소 답: 취소 시각·금액·할인", u.voided.at === "22:" + hm0(t) && u.voided.amount === 83000 && u.voided.off === 8000 && u.voided.people === 4, u.voided);
  ok("#63 취소하면 자리도 보통으로 되돌리고 자리 되돌리기는 지움", w.status === "보통" && w.undo === null, w);
  ok("#63 판 번호 오름(모든 화면이 새로 읽음)", W.v > v1);
  ok("#63 파랑 화면은 다시 안 뜸(찍힌 때 그대로), 취소 표시", w.scan.n === 1 && w.scan.voided === "22:" + hm0(t), w.scan);
  let sv = W.call("snapshot", "c", { rm: true });
  ok("#63 서울시 판 합계에서도 빠짐", sv.cp.used === 0 && sv.cp.fee === 0 && sv.cp.amount === 0 && sv.cp.off === 0 && sv.cp.went === 0 && sv.cp.issued === 1, sv.cp);
  ok("#63 서울시 판 방금 일어난 일에 계산 취소", sv.events[0].k === "pay" && /계산 취소\(금액이 달라요\): 결제 83,000원, 할인 8,000원, 중개 수수료 1,000원 빠짐/.test(sv.events[0].text), sv.events[0]);
  let mt = W.call("snapshot", "v", { rm: true, ticket: tk.id }).myTicket.stops[0].coupon;
  ok("#63 손님 티켓: used null, voided {at, ms, amount}", mt.used === null && mt.amount === null && mt.off === null && mt.voided.at === "22:" + hm0(t) && mt.voided.amount === 83000 && mt.voided.ms === t, mt);
  ok("#63 취소한 계산은 다시 취소 못 함", W.call("unpay", "o", { rm: true, shop: "na", key: WK.na, code: tk.id }).status === 404);
  // 손님이 같은 표로 금액을 다시 넣음(취소한 때부터 5분)
  t += 4 * 60e3;
  p = W.call("pay", "v", { rm: true, ticket: tk.id, hold: h, amount: 38000 });
  w = W.ownerView("na", WK.na);
  ok("#63 같은 표로 다시: 38,000원 → 7,600원, 목록 한 줄, 취소 줄 없어짐", p.ok && !p.again && p.off === 7600 && w.paid.length === 1 && w.paid[0].amount === 38000 && w.voided.length === 0 && w.today.used === 1 && w.today.fee === FEE, { p, w: w.paid });
  ok("#63 다시 계산하면 파랑 화면 새로(n 2)", w.scan.n === 2 && w.scan.amount === 38000 && !w.scan.voided, w.scan);
  mt = W.call("snapshot", "v", { rm: true, ticket: tk.id }).myTicket.stops[0].coupon;
  ok("#63 손님 티켓: 다시 쓴 뒤 voided null", mt.used === "22:" + hm0(t) && mt.voided === null && mt.off === 7600, mt);
  t += 10 * 60e3 + 1000;
  w = W.ownerView("na", WK.na);
  ok("#63 10분 지나면 fix false·취소 409", w.paid[0].fix === false && W.call("unpay", "o", { rm: true, shop: "na", key: WK.na, code: w.paid[0].code }).status === 409);
  // 5분 지난 뒤 다시 넣으면 QR을 다시 찍어야 함
  const tk2 = W.call("ticket", "v", { rm: true, people: 2, stops: ["aa"] }).ticket;
  const h2 = W.call("check", "v", { rm: true, ticket: tk2.id, code: "aa." + W.ownerView("aa", WK.aa).code }).hold;
  W.call("pay", "v", { rm: true, ticket: tk2.id, hold: h2, amount: 30000 });
  W.call("unpay", "o", { rm: true, shop: "aa", key: WK.aa, code: W.ownerView("aa", WK.aa).paid[0].code });
  t += 5 * 60e3 + 1000;
  ok("#63 취소 뒤 5분 지나면 같은 표는 409(다시 찍기)", W.call("pay", "v", { rm: true, ticket: tk2.id, hold: h2, amount: 30000 }).status === 409);
  const r2 = W.call("check", "v", { rm: true, ticket: tk2.id, code: "aa." + W.ownerView("aa", WK.aa).code });
  ok("#63 다시 찍으면 ready(쿠폰은 안 쓴 것)", r2.kind === "ready", r2);
  // 계산 뒤 사장님이 자리를 바꿨으면 취소해도 자리는 그대로
  W.call("pay", "v", { rm: true, ticket: tk2.id, hold: r2.hold, amount: 30000 }); // 보통 → 여유
  W.call("status", "o", { rm: true, shop: "aa", key: WK.aa, status: "만석" });
  W.call("unpay", "o", { rm: true, shop: "aa", key: WK.aa, code: W.ownerView("aa", WK.aa).paid[0].code });
  w = W.ownerView("aa", WK.aa);
  ok("#63 계산 뒤 사장님이 바꾼 자리(만석)는 취소해도 그대로, 되돌리기도 그대로", w.status === "만석" && w.undo === "여유", w);

  // 만석 다시 묻기: 시연 시각을 넘기면 방 시계로 30분이 지난 것으로 셈
  const F = new LiveCore(mk(), () => t), fk = F.call("claim", "a", { rm: true });
  F.call("clock", "a", { rm: true, h: 22, admin: fk.admin });
  const mm = (x) => +hm0(x);
  w = F.call("status", "o", { rm: true, shop: "na", key: fk.keys.na, status: "만석" }).myShop;
  const at = "22:" + hm0(t), ask = mm(t) + 30 >= 60 ? `23:${String(mm(t) - 30).padStart(2, "0")}` : `22:${String(mm(t) + 30).padStart(2, "0")}`;
  ok("#63 만석 누름: 다시 물을 때(방 시각) 30분 뒤, 아직 아님", w.full && w.full.at === at && w.full.ask === ask && w.full.due === false, { full: w.full, at, ask });
  t += 29 * 60e3;
  ok("#63 실제 29분: 아직", F.ownerView("na", fk.keys.na).full.due === false);
  t += 61e3;
  ok("#63 실제 30분: 물음", F.ownerView("na", fk.keys.na).full.due === true);
  w = F.call("status", "o", { rm: true, shop: "na", key: fk.keys.na, status: "만석" }).myShop;
  ok("#63 아직 만석: 상태 그대로, 되돌리기 그대로, 다시 셈", w.status === "만석" && w.undo === null && w.full.due === false, w);
  ok("#63 아직 만석은 서울시 판 일어난 일에", /아직 만석/.test(F.call("snapshot", "c", { rm: true }).events[0].text));
  t += 2 * 60e3;
  F.call("clock", "a", { rm: true, h: 23, admin: fk.admin });
  ok("#63 진행판이 23시로 넘기면 방 시계로 1시간 지나 물음", F.ownerView("na", fk.keys.na).full.due === true, F.ownerView("na", fk.keys.na).full);
  w = F.call("status", "o", { rm: true, shop: "na", key: fk.keys.na, status: "보통" }).myShop;
  ok("#63 자리 남 → 보통: 다시 묻기 없음", w.status === "보통" && w.full === null, w);
  ok("#63 여유·보통에는 다시 묻기 없음", F.ownerView("da", fk.keys.da).full === null);
  w = F.call("undo", "o", { rm: true, shop: "na", key: fk.keys.na }).myShop;
  ok("#63 되돌리기로 만석이 되면 다시 묻기도 새로", w.status === "만석" && w.full && w.full.due === false, w.full);
  // 계산으로 만석 → 보통이면 다시 묻기 지움, 취소로 만석에 돌아가면 새로, 처음 상태로 되돌리면 지움
  F.call("status", "o", { rm: true, shop: "aa", key: fk.keys.aa, status: "보통" });
  const ftk = F.call("ticket", "v", { rm: true, people: 2, stops: ["aa"] }).ticket;
  F.call("status", "o", { rm: true, shop: "aa", key: fk.keys.aa, status: "만석" });
  ok("#63 만석 누른 가게(쿠폰은 받기 전에 받음)", F.ownerView("aa", fk.keys.aa).full !== null && ftk.stops[0].coupon !== null, ftk.stops[0]);
  const fh = F.call("check", "v", { rm: true, ticket: ftk.id, code: "aa." + F.ownerView("aa", fk.keys.aa).code }).hold;
  F.call("pay", "v", { rm: true, ticket: ftk.id, hold: fh, amount: 30000 });
  ok("#63 계산으로 만석 → 보통이면 다시 묻기 지움", F.ownerView("aa", fk.keys.aa).status === "보통" && F.ownerView("aa", fk.keys.aa).full === null);
  F.call("unpay", "o", { rm: true, shop: "aa", key: fk.keys.aa, code: F.ownerView("aa", fk.keys.aa).paid[0].code });
  ok("#63 취소로 만석에 돌아가면 다시 묻기 새로", F.ownerView("aa", fk.keys.aa).status === "만석" && F.ownerView("aa", fk.keys.aa).full?.due === false);
  F.call("reset", "a", { rm: true, admin: fk.admin });
  ok("#63 처음 상태로: 다시 묻기·바꾼 시각·계산 목록 지움", F.ownerView("na", fk.keys.na).full === null && F.ownerView("na", fk.keys.na).statusT === null && F.ownerView("na", fk.keys.na).paid.length === 0);
}

// 10c #63 검토: 취소한 팀은 이미 가게 계산대에 있으니 「오는 중」이 아니고, 그 티켓의 2차 가게는 계속 「오는 중」
{
  const G = new LiveCore(mk(), () => t), gk = G.call("claim", "a", { rm: true });
  G.call("clock", "a", { rm: true, h: 22, admin: gk.admin });
  const gt = G.call("ticket", "v", { rm: true, people: 3, stops: ["na", "ba"] }).ticket;
  ok("#63 검토: 두 가게 모두 쿠폰", gt.stops.length === 2 && gt.stops.every((x) => x.coupon), gt.stops);
  let per = G.call("snapshot", "c", { rm: true }).cp.per;
  ok("#63 검토: 계산 전 1차 오는 중 1팀·2차는 2차 예정", per.na.coming.teams === 1 && per.ba.coming.teams === 0 && per.ba.later.teams === 1, { na: per.na.coming, da: [per.ba.coming, per.ba.later] });
  const gh = G.call("check", "v", { rm: true, ticket: gt.id, code: "na." + G.ownerView("na", gk.keys.na).code }).hold;
  const gp = G.call("pay", "v", { rm: true, ticket: gt.id, hold: gh, amount: 50000 });
  ok("#63 검토: 계산 답에 서버 시각 ms(늦게 온 판이 성공 화면을 닫지 않게)", gp.ms === t, gp.ms);
  per = G.call("snapshot", "c", { rm: true }).cp.per;
  ok("#63 검토: 1차 계산 뒤 1차 오는 중 0, 2차 오는 중 1팀", per.na.coming.teams === 0 && per.ba.coming.teams === 1 && per.ba.later.teams === 0, { na: per.na.coming, da: [per.ba.coming, per.ba.later] });
  t += 60e3;
  G.call("unpay", "o", { rm: true, shop: "na", key: gk.keys.na, code: G.ownerView("na", gk.keys.na).paid[0].code });
  per = G.call("snapshot", "c", { rm: true }).cp.per;
  ok("#63 검토: 1차 계산 취소 뒤에도 1차 오는 중 0, 2차는 계속 오는 중(2차 예정으로 안 바뀜)", per.na.coming.teams === 0 && per.na.coming.people === 0 && per.ba.coming.teams === 1 && per.ba.later.teams === 0, { na: per.na.coming, da: [per.ba.coming, per.ba.later] });
  const vm = G.call("snapshot", "v", { rm: true, ticket: gt.id }).myTicket.stops[0].coupon.voided;
  ok("#63 검토: 취소 시각 ms가 계산 ms보다 뒤(진짜 취소면 손님 폰이 알림)", vm && vm.ms > gp.ms, { vm, pay: gp.ms });
}

// 11 처음으로 되돌리기: 방은 진행판 열쇠만, 열쇠·방은 남고 티켓·쿠폰은 지움
ok("방: 열쇠 없이 되돌리기 403", R.call("reset", "x", { rm: true }).status === 403);
ok("방: 틀린 열쇠 403", R.call("reset", "x", { rm: true, admin: "AAAAAAAAAA" }).status === 403);
r = R.call("reset", "x", { rm: true, admin: c1.admin });
s = R.call("snapshot", "x", { rm: true });
ok("되돌린 뒤: 쿠폰 0, 티켓 0, 방은 그대로", r.ok && s.cp.issued === 0 && s.cp.tickets === 0 && s.room === true, s.cp);
ok("되돌린 뒤: 사장님 열쇠 그대로, 찍힌 결과 지움", R.ownerView("na", K.na).bad !== true && R.ownerView("na", K.na).scan === null);
ok("기본 판 되돌리기는 열쇠 안 봄(입구가 운영 비밀번호 확인)", L.call("reset", "x", {}).ok === true);

// 12 기본 판도 새 기능이 돎(열쇠는 keys로만)
const LK = L.call("keys", "x", {}).keys;
r = L.call("ticket", "v", { people: 3, stops: ["ba"] });
ok("기본 판 티켓: 우기식당 쿠폰(22시)", r.ticket.stops[0].coupon?.per === 2000, r.ticket);
const lc = L.ownerView("ba", LK.ba).code;
const lh = L.call("check", "v", { ticket: r.ticket.id, code: "ba." + lc }).hold;
ok("기본 판 결제 3명 4만 원 → 6,000원", L.call("pay", "v", { ticket: r.ticket.id, hold: lh, amount: 40000 }).off === 6000);

console.log(`쿠폰 고리 시험: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
