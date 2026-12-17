// 실행(낮12시AI 폴더에서): node 확인.mjs noonai_model.json <시험줄.json> <실시간 밤 json 폴더> <live_feats.json>  (시험줄·live_feats는 내보내기.py·실시간확인.py가 임시 폴더에 만듦)
// noonai.js 확인: ① 시험 줄 전부에서 파이썬 예측과 차이, ② 실시간 표로 만든 특징값(lv12·lv10·lv8)·평소가 파이썬(실시간확인.py)과 같은지
import fs from "node:fs";
import { predictLog, makeAccess, areaHourly, noonFeatures, noonAI } from "./noonai.js";
const [MJ, TJ, RTDIR, LF] = process.argv.slice(2);
const model = JSON.parse(fs.readFileSync(MJ, "utf8"));
const T = JSON.parse(fs.readFileSync(TJ, "utf8"));
let mx = 0, n = 0, t0 = performance.now();
for (const r of T.rows) { const d = Math.abs(predictLog(model, r.x) - r.p); if (d > mx) mx = d; n++; }
console.log("① 시험 줄", n, "최대 차이", mx, "한 줄 평균", ((performance.now() - t0) / n).toFixed(4), "ms");
// 가짜 sql: rt 표 대신 서버에서 받은 밤 JSON
const rows = [];
for (const f of fs.readdirSync(RTDIR).filter((f) => /^2026-12-\d\d\.json$/.test(f))) { const d = JSON.parse(fs.readFileSync(RTDIR + "/" + f, "utf8")); for (const r of d.rows) rows.push({ ...r, night: d.night }); }
const sql = { exec(q, from, night, ...places) {
  const g = {};
  for (const r of rows) if (r.night >= from && r.night <= night && places.includes(r.place)) { const k = r.place + "|" + r.night + "|" + r.h; (g[k] ||= []).push((r.mn + r.mx) / 2); }
  return Object.entries(g).map(([k, v]) => { const [place, nt, h] = k.split("|"); return { place, night: nt, h: +h, m: v.reduce((s, x) => s + x, 0) / v.length }; });
} };
const PLACES = { "홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], "강남역": ["강남역"], "잠실": ["잠실 관광특구"], "신림": ["신림역"], "종로·을지로": ["종로·청계 관광특구"], "사당": ["사당역"], "이태원": ["이태원 관광특구"], "성수": ["성수카페거리"], "신촌": ["신촌·이대역"], "건대입구": ["건대입구역"] };
const L = JSON.parse(fs.readFileSync(LF, "utf8"));
let dm = 0, db = 0, cnt = 0, miss = 0;
for (const r of L) {
  const acc = makeAccess(PLACES[r.area], areaHourly(sql, PLACES[r.area], r.night));
  const f = noonFeatures(model, r.area, r.night, acc)[0];
  for (const k of ["lv12", "lv10", "lv8"]) { if ((f[k] == null) !== (r[k] == null)) miss++; else if (f[k] != null) dm = Math.max(dm, Math.abs(f[k] - r[k])); }
  const b = acc.base(r.night, r.h); if ((b == null) !== (r.b == null)) miss++; else if (b != null) db = Math.max(db, Math.abs(b - r.b) / r.b);
  cnt++;
}
console.log("② 실시간 특징값 줄", cnt, "lv 최대 차이", dm, "평소 상대 차이", db, "빈 값 어긋남", miss);
// 오늘 밤(가장 최근 밤) 시연 번화가 예보 한 번
const last = rows.map((r) => r.night).sort().at(-1);
const t1 = performance.now();
const out = noonAI(model, sql, PLACES["종로·을지로"], "종로·을지로", last, []);
console.log("③", last, "종로·을지로", out ? out.map((x) => x.h + "시 " + x.pct + "%").join(", ") : "12시 실제 없음", (performance.now() - t1).toFixed(1), "ms");
const f15 = noonFeatures(model, "종로·을지로", "2026-12-15", makeAccess(PLACES["종로·을지로"], areaHourly(sql, PLACES["종로·을지로"], "2026-12-15")))[0];
console.log("   12/15 종로·을지로 특징값(19시 줄)", JSON.stringify(f15));
