// 밤 시계 셋(src/live.js rtPack·fc·setMode·liveTick) 시험: 9월 11일 다시 보기(기본) · 어젯밤 다시 보기 · 지금 실제
//   실시간 도시데이터 인구(rt)로 센 시각별 실제·평소·낮 12시 예보·1시간 앞 예보가 손으로 셈한 값과 같은지, 자료가 모자라면 9월 11일로 보이는지,
//   지금 실제는 19~3시에 시연 시각이 실제 시각을 따라가는지, 방은 기본 판이 센 것(ext)을 받아 쓰는지
// Cloudflare 없이 node:sqlite로 같은 코드를 돌림, 실제 서울 API·배포한 곳은 부르지 않음(자료는 지어낸 숫자)
// 실행: node test/밤시계_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { DatabaseSync } from "node:sqlite";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(dir, "../src/live.js"), "utf8")
  .replace('import AI from "./ai.json";', 'import AI from "../src/ai.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops.json";', 'import SHOPDATA from "../public/shops.json" with { type: "json" };')
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('import SHAPE from "./shape.json";', 'import SHAPE from "../src/shape.json" with { type: "json" };')
  .replace('import AHEAD from "./ahead.json";', 'import AHEAD from "../src/ahead.json" with { type: "json" };');
const tmp = path.join(dir, ".밤시계_시험.mjs"); fs.writeFileSync(tmp, src);
const { LiveCore, FC_NIGHT } = await import(tmp + "?" + Date.now());
fs.unlinkSync(tmp);
const { PLACES } = await import("../src/seoul.js");
const SHAPE = JSON.parse(fs.readFileSync(path.join(dir, "../src/shape.json"), "utf8"));

const mk = () => { const db = new DatabaseSync(":memory:"); return { exec: (q, ...v) => { const st = db.prepare(q); return st.columns().length ? st.all(...v) : (st.run(...v), []); } }; };
let fail = 0, pass = 0;
const ok = (name, c, got) => { if (c) pass++; else { fail++; console.log("실패:", name, JSON.stringify(got)?.slice(0, 400)); } };
const kst = (s) => Date.parse(s.replace(" ", "T") + ":00+09:00");
const H = [19, 20, 21, 22, 23, 0, 1, 2, 3];
const HOUR12 = [12, 13, 14, 15, 16, 17, 18, ...H];
const day = (night, h) => (h < 6 ? new Date(Date.parse(night + "T00:00:00Z") + 864e5).toISOString().slice(0, 10) : night);
const two = (n) => String(n).padStart(2, "0");
// 한 장소 한 시: :00과 :30 두 번 받음(m, m + 2000 → 그 시 평균 m + 1000)
const rows = (place, night, hours, val) => hours.flatMap((h) => [0, 30].map((mi, k) => { const m = val(h) + k * 2000; return { place, t: `${day(night, h)} ${two(h)}:${two(mi)}`, mn: m, mx: m, lvl: "보통", fc: [] }; }));

// ---------- 기본 판(실시간 인구가 쌓인 곳) ----------
let now = kst("2026-12-19 10:00");
const M = new LiveCore(mk(), () => now);
const P0 = PLACES["종로·을지로"][0];
// 지난 밤: 금·토(12/11·12/12)는 그 시 평균 3만, 주중(12/14~17)은 2만
for (const d of ["2026-12-11", "2026-12-12"]) M.rtSave(rows(P0, d, HOUR12, () => 29000));
for (const d of ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"]) M.rtSave(rows(P0, d, HOUR12, () => 19000));
// 12/18(금): 12시 2.5만, 18시 3.2만, 19~3시 3.4만(평균)
M.rtSave(rows(P0, "2026-12-18", HOUR12, (h) => (h === 12 ? 24000 : h === 18 ? 31000 : 33000)));
// 홍대·합정 3곳: 지난 밤은 주중만(같은 요일 묶음이 없어 전체 평균), 12/18 22시는 합정역이 없음
const HJ = PLACES["홍대·합정"];
for (const d of ["2026-12-15", "2026-12-16"]) for (const p of HJ) M.rtSave(rows(p, d, HOUR12, () => 9000));
for (const p of HJ) M.rtSave(rows(p, "2026-12-18", HOUR12.filter((h) => !(p === "합정역" && h === 22)), () => 11000));

// 1 한 밤 셈
const pk = M.rtPack("2026-12-18"), z = pk.areas["종로·을지로"], q = SHAPE.r["종로·을지로"][5];
ok("그 밤: 12/18 금, 받은 마지막 시각 03:30", pk.night === "2026-12-18" && pk.w === "금" && pk.got === "03:30", { night: pk.night, w: pk.w, got: pk.got });
ok("실제 = 그 시 평균 3.4만(19~3시)", z.a.every((v) => v === 34000), z.a);
ok("평소 = 같은 요일 묶음(금·토) 2밤 평균 3만", z.b.every((v) => v === 30000) && z.days === 2 && z.same === true, { b: z.b, days: z.days, same: z.same });
ok("1시간 앞 19시 = 18시 실제 3.2만 × 금 18→19 비율", z.r[0] === Math.round(32000 * q["18"]), [z.r[0], 32000 * q["18"]]);
ok("1시간 앞 0시 = 23시 실제 × 금 23→0 비율", z.r[5] === Math.round(34000 * q["23"]), [z.r[5], 34000 * q["23"]]);
let n19 = 25000; for (const h of [12, 13, 14, 15, 16, 17, 18]) n19 *= q[String(h)];
let n3 = n19; for (const h of [19, 20, 21, 22, 23, 0, 1, 2]) n3 *= q[String(h)];
ok("낮 12시 예보 19시 = 12시 2.5만 × 12→19 비율 곱", z.n[0] === Math.round(n19), [z.n[0], n19]);
ok("낮 12시 예보 3시 = 2→3까지 이어 곱", z.n[8] === Math.round(n3), [z.n[8], n3]);
const hz = pk.areas["홍대·합정"];
ok("홍대·합정: 3곳 더함 3.6만, 22시는 합정역이 없어 빈 칸", hz.a[0] === 36000 && hz.a[3] === null, hz.a);
// 평소 채움(결과18): 금·토 밤이 하나도 없으면 주중 평균 × 서울 생활인구 금·토 비율(홍대·합정 19시)
const { RATIO: RT } = await import("../src/usualfill.js");
const rh = RT.r["홍대·합정"]["1"]["19"];
ok("홍대·합정 평소: 같은 요일 묶음이 없어 주중 2밤 평균 3곳 3만 × 생활인구 금·토 비율", rh > 1 && hz.b[0] === Math.round(30000 * rh) && hz.days === 2 && hz.same === false, { b: hz.b[0], want: Math.round(30000 * rh), rh, days: hz.days, same: hz.same });
ok("홍대·합정 23시 1시간 앞도 빈 칸(22시 실제가 없음)", hz.r[4] === null && hz.r[3] !== null, hz.r);
ok("자료 없는 번화가는 모두 빈 칸", pk.areas["강남역"].a.every((v) => v === null) && pk.areas["강남역"].days === 0);
ok("번화가 10곳 모두", Object.keys(pk.areas).length === 10);
ok("같은 자료면 다시 셈하지 않음(같은 값)", M.rtPack("2026-12-18") === pk);
M.rtSave(rows(P0, "2026-12-13", [12], () => 1000));
ok("새 자료가 오면 다시 셈", M.rtPack("2026-12-18") !== pk);
ok("이상한 밤 이름은 null", M.rtPack("어젯밤") === null && M.rtPack(null) === null);
ok("평소는 그 밤 앞 밤만(뒤 밤 자료는 안 씀)", M.rtPack("2026-12-12").areas["종로·을지로"].b[0] === 29000 + 1000, M.rtPack("2026-12-12").areas["종로·을지로"].b[0]);

// 1-2 1시간 전 예보 = 한 시간 앞에 받은 줄에 실린 서울시 예측 인구(12/15 결과16), 그 정각 칸과 다음 정각 칸을 3:1로 이음
//     (실제는 그 시 평균이라), 다음 칸이 없으면 정각 칸만, 그 칸이 없는 시각은 흐름 규칙
const JP = PLACES["잠실"][0], kt = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
for (const d of ["2026-12-11", "2026-12-12"]) M.rtSave(rows(JP, d, HOUR12, () => 19000));
// 정각 줄에만 다음 정각 칸(26,000 = 25,000~27,000 가운데)과 그다음 칸(31,000), 0시 줄은 다음 칸만, 21시 줄에는 없음
// :30 줄은 그다음 정각부터라 1시간 앞 칸 없음(그다음 칸 9명은 쓰이면 안 됨)
M.rtSave(rows(JP, "2026-12-18", HOUR12, () => 21000).map((r) => {
  const ms = Date.parse(r.t.replace(" ", "T") + ":00Z"), mi = +r.t.slice(14, 16), hh = +r.t.slice(11, 13);
  if (hh === 21) return r;
  if (mi !== 0) return { ...r, fc: [[kt(ms + 5400e3), 9, 9, "여유"]] };
  return { ...r, fc: hh === 0 ? [[kt(ms + 3600e3), 25000, 27000, "보통"]] : [[kt(ms + 3600e3), 25000, 27000, "보통"], [kt(ms + 7200e3), 30000, 32000, "보통"]] };
}));
const jz = M.rtPack("2026-12-18").areas["잠실"], jq = SHAPE.r["잠실"][5];
ok("서울시 예측: 19시 1시간 전 = 18시 줄의 19:00 칸 26,000과 20:00 칸 31,000을 3:1 → 27,250", jz.r[0] === 27250 && jz.rs[0] === 1, { r: jz.r, rs: jz.rs });
ok("서울시 예측: 1시 1시간 전 = 0시 줄의 1:00 칸(날짜 넘어감, 다음 칸 없어 그 칸만 26,000)", jz.r[6] === 26000 && jz.rs[6] === 1, jz.r);
ok("서울시 예측: 0시 1시간 전 = 23시 줄의 0:00·1:00 칸(날짜 넘어감) 27,250", jz.r[5] === 27250 && jz.rs[5] === 1, jz.r);
ok("서울시 칸 없는 22시는 흐름 규칙(21시 실제 2.2만 × 금 21→22)", jz.r[3] === Math.round(22000 * jq["21"]) && jz.rs[3] === 0, [jz.r[3], 22000 * jq["21"]]);
ok("종로·을지로는 서울시 칸이 없어 모두 흐름 규칙(rs 0)", M.rtPack("2026-12-18").areas["종로·을지로"].rs.every((x) => x === 0));

// 2 기본 판은 늘 9월 11일, 밤 시계는 방의 진행판만
let s = M.call("snapshot", "a", {});
ok("기본: 9월 11일 다시 보기", s.fc.src === "replay" && s.fc.mode === "replay" && s.fc.night === FC_NIGHT && !s.fc.abs, { src: s.fc.src, night: s.fc.night });
ok("9월 11일: 그날 큰 행사 반영 견줌(서울라이트 DDP, 낮 12시 예보 오차 6.0→4.7%p)", s.fc.evr && s.fc.evr.short === "서울라이트 DDP" && s.fc.evr.chg === 9.9 && s.fc.evr.e0 === 6 && s.fc.evr.e1 === 4.7, s.fc.evr);
ok("기본 공용 판은 밤 시계 못 바꿈", M.call("mode", "a", { admin: "x", mode: "live" }).status === 403);

const R = new LiveCore(mk(), () => now);
const A = R.call("claim", "a", { rm: true }).admin;
ok("열쇠 없으면 403", R.call("mode", "a", { rm: true, mode: "yday" }).status === 403);
ok("없는 밤 시계 400", R.call("mode", "a", { rm: true, admin: A, mode: "tomorrow" }).status === 400);

// 3 어젯밤 다시 보기(12/19 낮 10시 → 12/18 밤)
let v0 = R.call("snapshot", "a", { rm: true }).v;
ok("어젯밤으로 바꿈", R.call("mode", "a", { rm: true, admin: A, mode: "yday" }).mode === "yday");
s = R.call("snapshot", "a", { rm: true });
ok("판 번호 오름", s.v > v0);
ok("방은 실시간 자료가 없어 받기 전에는 9월 11일 + 까닭", s.fc.src === "replay" && s.fc.mode === "yday" && s.fc.want === "2026-12-18" && /못 받음/.test(s.fc.short), { src: s.fc.src, short: s.fc.short });
ok("일어난 일: 밤 시계 바꿈", s.events.some((e) => e.text === "밤 시계: 어젯밤 다시 보기 12월 18일 밤"), s.events.slice(0, 3));
ok("방이 묻는 밤 = 12/18", R.rtNight() === "2026-12-18");
R.ext = M.rtPack(R.rtNight()); // do.js가 기본 판에서 받아 둔 것
s = R.call("snapshot", "a", { rm: true });
const f = s.fc;
ok("어젯밤: 실시간 인구로 셈", f.src === "rt" && f.mode === "yday" && f.night === "2026-12-18" && f.w === "금" && f.days === 2 && f.same === true && f.got === "03:30", { src: f.src, night: f.night, days: f.days });
ok("평소 대비 %: 실제 +13%", f.a.every((x) => x === 13), f.a);
ok("1시간 앞 19시 %", f.r[0] === Math.round((Math.round(32000 * q["18"]) / 30000 - 1) * 100), f.r);
// 12/18 종로·을지로는 미리 찾은 판에 중간 행사(서울빛초롱축제 등)만 있음, 반영은 큰 행사만이라 낮 12시 예보 그대로(12/16 기획자 지시)
ok("행사 반영: 중간 행사만인 밤은 반영 안 함", f.ev == null, f.ev);
ok("낮 12시 예보 19시 %", f.n[0] === Math.round((Math.round(n19) / 30000 - 1) * 100), f.n);
// 9월 11일 다시 보기: 그날 큰 행사(서울라이트 DDP)를 반영했을 때 낮 12시 예보 오차 견줌
{ const { evBoost, SCAN_0911, SCAN_PRE, BOOST_SIZES } = await import("../src/scan.js");
  ok("반영 크기는 큰 행사만", BOOST_SIZES.length === 1 && BOOST_SIZES[0] === "큰", BOOST_SIZES);
  ok("큰 행사 효과는 잰 값", evBoost(SCAN_0911, SCAN_PRE.effect, "2026-09-11", "종로·을지로")?.chg === SCAN_PRE.effect.큰.chg);
  ok("중간 행사만 있으면 반영 안 함", evBoost([{ area: "종로·을지로", date: "2026-12-18", size: "중간", name: "가" }], SCAN_PRE.effect, "2026-12-18", "종로·을지로") === null);
}
ok("서울시 판 지도용 10곳 사람 수", f.abs && Object.keys(f.abs).length === 10 && f.abs["종로·을지로"].a[0] === 34000 && f.abs["홍대·합정"].a[3] === null, f.abs && f.abs["종로·을지로"]);
ok("막차·정확도 칸 그대로", f.last && f.last.각역 && typeof f.acc === "number");
ok("판 크기 30KB 아래", JSON.stringify(s).length < 30e3, JSON.stringify(s).length);
// 어젯밤은 시각 단추 그대로
ok("어젯밤: 시각 단추 됨(0시)", R.call("clock", "a", { rm: true, admin: A, h: 0 }).clock === 0 && R.clock === 0);
// 구청 제안과 사장님 준비도 같은 밤
const p = R.call("propose", "a", { rm: true, admin: A });
ok("구청 제안 %: 1시 1시간 앞(실시간)", p.prop && p.prop.h === 1 && p.prop.pct === f.r[6], p.prop);
R.call("clock", "a", { rm: true, admin: A, h: 18 });
const K = R.keys(), pv = R.ownerView("na", K.na).prep;
ok("사장님 준비: 12/18 금 낮 12시 예보(실시간)", pv && pv.night === "2026-12-18" && pv.w === "금" && pv.n.join() === f.n.join() && pv.max.p === Math.max(...f.n), pv && { night: pv.night, n: pv.n, max: pv.max });

// 4 자료가 모자라면 9월 11일 + 까닭
const E = new LiveCore(mk(), () => now);
E.rtSave(rows(P0, "2026-12-18", HOUR12, () => 30000)); // 지난 밤 없음
R.ext = E.rtPack("2026-12-18");
s = R.call("snapshot", "a", { rm: true });
ok("평소와 견줄 지난 밤이 없으면 9월 11일 + 까닭", s.fc.src === "replay" && s.fc.short === "평소와 견줄 지난 밤 실시간 자료가 아직 없음", s.fc.short);
R.ext = null;
R.call("mode", "a", { rm: true, admin: A, mode: "replay" });
s = R.call("snapshot", "a", { rm: true });
ok("9월 11일로 되돌림", s.fc.src === "replay" && s.fc.mode === "replay" && !s.fc.short && s.fc.night === FC_NIGHT);

// 5 지금 실제(12/18 22:20): 시연 시각이 실제 시각을 따라감
now = kst("2026-12-18 22:20");
const L = new LiveCore(mk(), () => now);
const LA = L.call("claim", "a", { rm: true }).admin;
L.call("clock", "a", { rm: true, admin: LA, h: 18 }); // 준비 때였다가
v0 = L.call("snapshot", "a", { rm: true }).v;
L.call("mode", "a", { rm: true, admin: LA, mode: "live" });
// 지금까지 받은 것만(12시~22시 20분)
const part = new LiveCore(mk(), () => now);
for (const d of ["2026-12-11", "2026-12-12"]) part.rtSave(rows(P0, d, HOUR12, () => 29000));
part.rtSave(rows(P0, "2026-12-18", [12, 13, 14, 15, 16, 17, 18, 19, 20, 21], (h) => (h === 12 ? 24000 : 33000)));
part.rtSave([{ place: P0, t: "2026-12-18 22:00", mn: 36000, mx: 36000, lvl: "붐빔", fc: [] }, { place: P0, t: "2026-12-18 22:10", mn: 38000, mx: 38000, lvl: "붐빔", fc: [] }]);
L.ext = part.rtPack(L.rtNight());
s = L.call("snapshot", "a", { rm: true });
ok("지금 실제: 오늘 밤 12/18, 시연 시각 22시, 준비 끝", s.fc.src === "rt" && s.fc.mode === "live" && s.fc.night === "2026-12-18" && s.clock === 22 && !s.prep, { src: s.fc.src, night: s.fc.night, clock: s.clock, prep: s.prep, short: s.fc.short });
ok("지금 실제: 22시 실제 = 받은 두 번 평균 3.7만(+23%), 23시부터 빈 칸", s.fc.a[3] === 23 && s.fc.a.slice(4).every((x) => x === null), s.fc.a);
ok("지금 실제: 1시간 앞은 23시까지, 낮 12시 예보는 3시까지", s.fc.r[4] !== null && s.fc.r[5] === null && s.fc.n.every((x) => x !== null), { r: s.fc.r, n: s.fc.n });
ok("지금 실제: 받은 시각 22:10", s.fc.got === "22:10");
ok("지금 실제: 시각 단추 막힘", L.call("clock", "a", { rm: true, admin: LA, h: 0 }).status === 409 && L.clock === 22);
ok("지금 실제: 18시 준비도 막힘", L.call("clock", "a", { rm: true, admin: LA, h: 18 }).status === 409 && !L.get("prep"));
const v1 = L.call("snapshot", "a", { rm: true }).v;
ok("같은 시 안에서는 판 번호 그대로", L.call("snapshot", "a", { rm: true, v: v1 }).same === true);
now = kst("2026-12-18 23:01");
s = L.call("snapshot", "a", { rm: true, v: v1 });
ok("23시가 되면 판 번호 오름·시연 시각 23시", !s.same && s.v > v1 && s.clock === 23, { same: s.same, clock: s.clock });
ok("일어난 일: 지금 실제 23:00", s.events.some((e) => e.text === "지금 실제 23:00"));
ok("쿠폰 쓴 때 시각도 실제(23:01)", L.dt(now) === "23:01");
// 새벽 0~3시도 같은 밤
now = kst("2026-12-19 01:30");
ok("새벽 1시 반: 같은 밤 12/18, 1시", L.rtNight() === "2026-12-18" && L.clock === 1);
// 낮에는 시각 단추 다시 됨(오늘 밤 미리 보기)
now = kst("2026-12-19 15:00");
ok("낮 15시: 지금 실제 = 12/19 밤, 시각 단추 됨", L.rtNight() === "2026-12-19" && L.call("clock", "a", { rm: true, admin: LA, h: 22 }).clock === 22 && L.clock === 22);
ok("낮 15시: 12/18 자료로는 12/19 밤을 못 봄 → 9월 11일 + 까닭", L.call("snapshot", "a", { rm: true }).fc.short === "12/19 밤 실시간 인구를 아직 못 받음");

// 6 처음 상태로 해도 밤 시계는 그대로(진행판이 고른 것)
now = kst("2026-12-19 10:00");
R.call("mode", "a", { rm: true, admin: A, mode: "yday" });
R.call("reset", "a", { rm: true, admin: A });
ok("처음 상태로: 밤 시계 그대로", R.mode === "yday");

console.log(fail ? `밤 시계 시험: ${pass}개 통과, ${fail}개 실패` : `밤 시계 시험: ${pass}개 모두 통과`);
process.exit(fail ? 1 : 0);
