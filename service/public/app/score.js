// 예보 성적 글 한 벌: 첫 화면·AI 검증·서울시 화면·둘러보기·시연 관리자 화면이 같은 말을 씀, 숫자는 verify.json 「한눈」(analysis/고도화/한눈숫자.py)
// 12/15 13:36 기획자 지시
//   큰 숫자는 「4번 중 3번」 「5분의 1」처럼 바로 읽히는 꼴로, 셈은 verify.json 숫자 그대로(내림해서 부풀리지 않음)
//   견줄 상대: 서울 생활인구만 볼 때(지금 붐비면 밤에도 붐빈다고 보는 방법, AI 없음)
export const BASE = "서울 생활인구만 볼 때";
export const BASE_SHORT = "생활인구만";
export const BASE_HOW = "지금 붐비면 밤에도 붐빈다고 보는 방법, AI 없음";
// 12/15 16:49 기획자 #94 15·16 지시(맞음, 둘 다 서울 생활인구로 셈) · 17 기획자 지시: verify.json 안 방법 이름은 그대로 두고 화면에만 이 이름
export const MNAME = { "흐름 따라가기": "서울 생활인구 흐름만 볼 때(지난 4주 같은 요일)", "지금 그대로": BASE, "지난주 그대로": "지난주 그대로 예측(같은 요일·시각)", "지난주 같은 요일 그대로": "지난주 같은 요일 그대로 예측" };
export const mname = (n) => MNAME[n] || n;
export const TESTED = "AI가 학습하지 않은 48주로 검증";
export const pick = (V, re = /저녁 6시/) => (V && V.한눈 && V.한눈.때 ? V.한눈.때.find((x) => re.test(x.이름)) : null);
// 「붐빔」 경보가 맞은 비율(옛 파일에 경보맞음 칸이 없으면 100 − 오보율)
export const hit = (x) => (Number.isFinite(x.경보맞음) ? x.경보맞음 : 100 - x.오보율);
const FR = [[9, 10], [4, 5], [3, 4], [2, 3], [3, 5], [1, 2], [2, 5], [1, 3], [1, 4], [1, 5]];
// 비율(%)을 「N번 중 M번」으로, 그 비율을 넘지 않는 가장 가까운 꼴(76.4% → 4번 중 3번)
export const nOf = (p) => { const f = FR.find(([m, n]) => p + 1e-9 >= (m / n) * 100) || [1, 10]; return `${f[1]}번 중 ${f[0]}번`; };
// 잘못된 경보가 몇 분의 1인지(629 대 3,283 → 5분의 1), 3분의 1보다 많으면 「절반 아래」나 「N% 적음」
export const part = (a, b) => { if (!(b > 0)) return "–"; const r = a / b; for (const n of [10, 5, 4, 3]) if (r <= 1 / n) return `${n}분의 1`; return r <= 0.5 ? "절반 아래" : `${Math.round((1 - r) * 100)}% 적음`; };
export const cut = (e) => Math.round((1 - e.ai.틀린예보 / e.지속성.틀린예보) * 100);
export const times = (a, b) => (b > 0 ? (Math.round((a / b) * 10) / 10).toFixed(1) : "–");
export const pct = (x) => `${Math.round(x)}%`;
// 12/16 첫 판은 지난주 그대로 예측과 견줌, 12/18 밤 발표 PDF와 같게 생활인구만 볼 때와 견줌(아래 CMP)
//   첫 화면·진행판 큰 숫자: 1시간 앞 붐빔 예보의 경보 정확도(경보맞음)와 잘못된 경보 비율(오보율) 배수, 견줄 상대는 verify.json 「한눈.때[].지속성」(생활인구만 볼 때)
//   값이 모자라거나 배수가 1.5배 아래면 null(옛 판 숫자로 돌아감)
// 견줄 상대 이름: 무엇과 견줬는지 이름만 보고 알게(지난주 같은 요일·같은 시각 인원을 그대로 쓰는 예측, verify.json 한눈.뜻.지난주)
export const OLD = "지난주 그대로 예측";
// 12/18 밤: 대표 숫자의 견줄 상대를 발표 PDF와 같게(서울 생활인구만 볼 때, 89% 대 79%, 잘못된 경보 비율 11% 대 21%), 지난주 그대로 예측은 AI 검증 표에만
export const CMP = "생활인구만 볼 때";
export const top = (V) => { const e = pick(V, /1시간/), a = e && e.ai, b = e && e.지속성;
  if (!a || !b || !(a.오보율 > 0) || !(b.오보율 >= a.오보율 * 1.5) || !(hit(a) > hit(b))) return null;
  return { acc: Math.round(hit(a)), accOld: Math.round(hit(b)), far: Math.round(a.오보율), farOld: Math.round(b.오보율), k: Math.round(b.오보율 / a.오보율), how: (V.한눈.뜻 && V.한눈.뜻.지속성) || BASE_HOW }; };
// 맨 위 한 줄(첫 화면·검증·서울시 화면)
export const title = (e) => `저녁 6시에 낸 그날 밤 예보, 더 까다로운 상대 「${BASE}」와 견줘도 틀린 예보 ${cut(e)}% 적음`;
// 대표 숫자 한 줄(첫 화면·서울시·둘러보기·시연 관리자 화면이 같은 말): 1시간 전 붐빔 예보, 생활인구만 볼 때와 견줌
export const topLine = (V) => { const T = top(V); return T ? `1시간 전 붐빔 예보 경보 정확도 ${T.acc}%(${CMP} ${T.accOld}%) · 잘못된 경보 비율 ${T.far}%(${CMP} ${T.farOld}%)` : ""; };
// 한 줄 요약(첫 화면·시연 관리자 화면·둘러보기)
export const line = (e) => `경보 정확도 ${pct(hit(e.ai))}(${BASE} ${pct(hit(e.지속성))}) · 잘못된 경보 ${part(e.ai.오보, e.지속성.오보)}`;
// 큰 숫자 셋(서울시 화면·AI 검증 같은 칸): [큰 글, 작은 단위, 이름표, 아래 비교 줄]
export const big3 = (e, num) => [
  [String(Math.round(hit(e.ai))), "%", "경보 정확도(「붐빔」 경보가 실제로 맞은 비율)", `${BASE} ${pct(hit(e.지속성))} · ${times(hit(e.ai), hit(e.지속성))}배`],
  [part(e.ai.오보, e.지속성.오보), "", "잘못된 경보(붐빈다 했는데 붐비지 않음)", `${num(e.ai.오보)}번, ${BASE} ${num(e.지속성.오보)}번`],
  [String(Math.round(e.ai.인원정확도)), "%", "밤 인원 예보 정확도(실제 인원과 맞은 정도)", `${BASE} ${Math.round(e.지속성.인원정확도)}%`],
];
// 때마다 표의 줄: [이름, 작은 설명, 값 꼴, 값, 낮을수록 좋음]
export const ROWS = (num) => [
  ["경보 정확도", "높을수록 좋음", (x) => pct(hit(x)), hit, false],
  ["잘못된 경보", "붐빈다 했는데 붐비지 않음", (x) => `${num(x.오보)}번`, (x) => x.오보, true],
  ["틀린 예보", "잘못된 경보 + 놓친 붐빔", (x) => `${num(x.틀린예보)}번`, (x) => x.틀린예보, true],
  ["밤 인원 예보 정확도", "실제 인원과 맞은 정도", (x) => `${(Math.round(x.인원정확도 * 10) / 10).toFixed(1)}%`, (x) => x.인원정확도, false],
];
