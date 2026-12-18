// 붐빔 예보 AI · 실시간 밤: 실시간 도시데이터 인구 예측을 받아 그 시각 서울시 실제 혼잡 단계를 다시 판단(12/14 갈래 ①·④)
// - 까닭: 서울시 예측 숫자는 정확하지만(1시간 앞 틀린 정도 약 5%) 예측 칸의 단계 이름은 실제 단계보다 기준이 낮아 헛경보가 많음
// - 모델: 로지스틱 회귀(분류 AI), analysis/고도화/서울시단계_다시읽기.py가 모은 밤들로 배운 계수(lvmodel.js, 자동으로 만든 파일)
//   앞으로만 가는 시험(시험 밤마다 그 앞 밤으로만 배움) 결과는 analysis/고도화/결과14_서울시예측.md, 화면 숫자는 verify.json 「서울시예측」
// - 입력은 예보 내는 그 시각에 있는 것만: 실시간 도시데이터 인구 예측·지금 인구(장소 크기로 나눔)·지금 단계·서울시 예측 단계·몇 시간 앞·시각·장소
import M from "./lvmodel.js";

export const LV = ["여유", "보통", "약간 붐빔", "붐빔"];
const TIME = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/;
const ms = (t) => { const m = TIME.exec(String(t)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN; };
const CLS = M.classes.map((c) => LV.indexOf(c));

// row = 서울시 실시간 한 줄 {place, t, mn, mx, lvl}, f = 그 줄의 서울시 예측 한 칸 [시각, 최소, 최대, 단계]
// → { t, lvl(AI 판단), seoul(서울시 예측 칸 단계), v(실시간 도시데이터 인구 예측), hot(「약간 붐빔 이상」 확률 %) }
//   배운 적 없는 장소, 3시간 30분 넘게 앞인 칸(30분에 받은 줄의 서울시 예측은 1시간 30분~3시간 30분 앞, 배울 때도 여기까지만 씀), 값이 빠진 줄은 null
export function lvAI(row, f) {
  if (!row || !Array.isArray(f) || f.length < 4) return null;
  const sc = M.scale[row.place];
  if (!M.places.includes(row.place) || !(sc > 0)) return null;
  const s = (f[1] + f[2]) / 2, now = (row.mn + row.mx) / 2, nlv = LV.indexOf(row.lvl), slv = LV.indexOf(f[3]);
  const k = (ms(f[0]) - ms(row.t)) / 3600e3, m = TIME.exec(String(f[0]));
  if (!(s > 0) || !(now > 0) || nlv < 0 || slv < 0 || !(k > 0 && k <= 3.5) || !m) return null;
  const h = +m[4] + +m[5] / 60, ls = Math.log(s / sc);
  const x = [ls, Math.log(now / sc), nlv, slv, k, Math.sin((2 * Math.PI * h) / 24), Math.cos((2 * Math.PI * h) / 24),
    ...M.places.map((p) => (p === row.place ? ls : 0)), ...M.places.map((p) => (p === row.place ? 1 : 0))];
  if (x.length !== M.mean.length) return null;
  const z = x.map((v, j) => (v - M.mean[j]) / (M.sd[j] || 1));
  const g = M.coef.map((w, c) => M.intercept[c] + w.reduce((t, wj, j) => t + wj * z[j], 0));
  const top = Math.max(...g), e = g.map((v) => Math.exp(v - top)), S = e.reduce((a, b) => a + b, 0), P = e.map((v) => v / S);
  const hot = P.reduce((t, p, c) => t + (CLS[c] >= 2 ? p : 0), 0);
  // 가장 그럴듯한 단계를 고른 뒤, 「약간 붐빔 이상」 확률이 문턱을 넘으면 약간 붐빔 이상으로, 못 넘으면 보통 이하로
  const best = CLS[P.indexOf(Math.max(...P))], lvl = hot >= M.thr ? Math.max(best, 2) : Math.min(best, 1);
  return { t: String(f[0]), lvl: LV[lvl], seoul: f[3], v: Math.round(s), hot: Math.round(hot * 1000) / 10 };
}

// 한 줄의 서울시 예측 칸 중 몇 시간 앞(want)에 가장 가까운 칸 하나(3시간 30분 앞 안에서, 같으면 이른 칸)
export function lvAt(row, fcs, want = 2) {
  let pick = null, gap = Infinity;
  for (const f of fcs || []) {
    const k = (ms(f[0]) - ms(row.t)) / 3600e3;
    if (!(k > 0 && k <= 3.5)) continue;
    if (Math.abs(k - want) < gap) { gap = Math.abs(k - want); pick = f; }
  }
  return pick ? lvAI(row, pick) : null;
}

export const LV_MODEL = { nights: M.nights, thr: M.thr };
