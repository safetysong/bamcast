// 예보 성적 글 한 벌: 첫 화면·AI 검증·서울시 판·둘러보기·진행판이 같은 말을 씀, 숫자는 verify.json 「한눈」(analysis/고도화/한눈숫자.py)
// 12/15 13:23 기획자 지시
//   지표 이름: 기상청 예보평가 안내서(세계기상기구 권고 강수예보 평가) 정확도·임계성공지수, 오보율(FAR)
//   견줄 상대: 지속성 예보(미국기상학회 용어집 persistence forecast, 지금 상태가 그대로 간다고 보는 예보)
export const BASE = "서울시 생활인구만 볼 때";
export const BASE_SHORT = "생활인구만";
export const BASE_TERM = "지속성 예보";
export const SRC = "지표 이름과 셈은 기상청 예보평가 안내서(세계기상기구 권고 예보 평가)를 따름";
export const pick = (V, re = /저녁 6시/) => (V && V.한눈 && V.한눈.때 ? V.한눈.때.find((x) => re.test(x.이름)) : null);
export const csi = (v) => (v / 100).toFixed(2);
export const cut = (e) => Math.round((1 - e.ai.틀린예보 / e.지속성.틀린예보) * 100);
export const times = (a, b) => (b > 0 ? (Math.round((a / b) * 10) / 10).toFixed(1) : "–");
// 맨 위 한 줄(첫 화면·검증·서울시 판)
export const title = (e) => `밤 붐빔 예보, ${BASE}보다 틀린 예보 ${cut(e)}% 적음`;
