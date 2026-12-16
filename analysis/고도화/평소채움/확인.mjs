// 평소채움.js 확인(결과18): 실시간 밤 파일로 rtPack과 같은 셈(그 밤 앞 28일, 장소·시각마다 밤별 평균)을 해서
// 파이썬 실시간재채점.py(PING=MIX2_4 TBL=now)의 평소 b와 같은지 봄
// 실행: node 확인.mjs <평소비율표.json> <실시간 폴더> <파이썬 b.json> [같은 묶음 몇 밤부터 안 채움, 기본 MIX_UPTO]
import fs from "node:fs";
import path from "node:path";
import { ratioOf, usualMix, baseFill, MIX_M, MIX_UPTO } from "./평소채움.js";

const [TBLF, RT, EXP, UP] = process.argv.slice(2);
const UPTO = UP ? +UP : MIX_UPTO;
const T = JSON.parse(fs.readFileSync(TBLF, "utf8"));
const exp = JSON.parse(fs.readFileSync(EXP, "utf8"));
const PLACES = { "홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], 강남역: ["강남역"], 잠실: ["잠실 관광특구"], 신림: ["신림역"], "종로·을지로": ["종로·청계 관광특구"],
  사당: ["사당역"], 이태원: ["이태원 관광특구"], 성수: ["성수카페거리"], 신촌: ["신촌·이대역"], 건대입구: ["건대입구역"] };
const addDay = (n, d) => new Date(Date.parse(n + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
const wkOf = (n) => { const d = new Date(n + "T00:00:00Z").getUTCDay(); return d === 5 || d === 6 ? 1 : 0; };
// rt 표처럼: (장소, 밤, 시) → 값들
const acc = new Map();
for (const f of fs.readdirSync(RT).filter((x) => x.endsWith(".json")).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(RT, f), "utf8"));
  for (const r of d.rows) { const k = `${r.place}|${d.night}|${r.h}`; (acc.get(k) || acc.set(k, []).get(k)).push((r.mn + r.mx) / 2); }
}
const nights = [...new Set([...acc.keys()].map((k) => k.split("|")[1]))].sort();
let n = 0, worst = 0, fills = 0;
for (const e of exp) {
  const wk = wkOf(e.night), lo = addDay(e.night, -28);
  let t = 0;
  for (const p of PLACES[e.area]) {
    // rtPack의 past[place|h] = [{night, wk, m}], 밤마다 한 줄
    const xs = nights.filter((m) => m < e.night && m >= lo && acc.has(`${p}|${m}|${e.h}`)).map((m) => { const v = acc.get(`${p}|${m}|${e.h}`); return { night: m, wk: wkOf(m), m: v.reduce((a, b) => a + b, 0) / v.length }; });
    const u = usualMix(xs, wk, ratioOf(T, e.area, wk, e.h), MIX_M, UPTO);
    if (u.v == null) { t = null; break; }
    t += u.v; if (u.fill) fills++;
  }
  if (t == null || e.b == null) { if ((t == null) !== (e.b == null)) worst = Infinity; continue; }
  worst = Math.max(worst, Math.abs(t / e.b - 1)); n++;
}
console.log(`같은 묶음 ${UPTO}밤부터 안 채움, 칸 ${n}, 파이썬과 상대 차이 최대 ${worst.toExponential(2)}, 비율로 채운 장소·칸 ${fills}`);
// 작은 손 시험
const R = 1.3;
const c1 = usualMix([{ wk: 0, m: 100 }, { wk: 0, m: 110 }], 1, R); // 금·토 밤인데 같은 묶음 없음 → 105 × 1.3
const c2 = usualMix([{ wk: 0, m: 100 }, { wk: 1, m: 150 }], 1, R); // 같은 묶음 1밤 → (150 + 2 × 130) ÷ 3
const c3 = usualMix([1, 2, 3, 4].map((i) => ({ wk: 1, m: 100 + i })).concat([{ wk: 0, m: 50 }]), 1, R, 2, 4); // 4밤 → 같은 묶음만
const c4 = usualMix([{ wk: 0, m: 100 }], 1, null); // 표 없음 → 지금 규칙(모든 밤 평균)
const ok = Math.abs(c1.v - 136.5) < 1e-9 && Math.abs(c2.v - 410 / 3) < 1e-9 && Math.abs(c3.v - 102.5) < 1e-9 && c4.v === 100 && c1.fill && !c3.fill;
console.log("손 시험", ok ? "통과" : "실패", c1.v, c2.v, c3.v, c4.v);
if (!ok || !(worst < 1e-9)) process.exit(1);
// baseFill(noonai makeAccess에 끼울 판)도 같은 숫자인지
let w2 = 0, n2 = 0;
for (const e of exp) {
  if (e.b == null) continue;
  const ps = PLACES[e.area], m = {};
  for (const [k, v] of acc) { const [p, nt, h] = k.split("|"); if (ps.includes(p)) m[`${p}|${nt}|${h}`] = v.reduce((a, b) => a + b, 0) / v.length; }
  const b = baseFill(ps, m, e.area, T, UPTO)(e.night, e.h);
  w2 = Math.max(w2, Math.abs(b / e.b - 1)); n2++;
}
console.log(`baseFill 칸 ${n2}, 파이썬과 상대 차이 최대 ${w2.toExponential(2)}`);
if (!(w2 < 1e-9)) process.exit(1);
