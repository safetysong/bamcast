// 「AI가 방금 한 일」 띠(12/14 기획자 지시): 사장님 앱·서울시 화면 맨 위
//   이름은 셋만 씀: 붐빔 예보 AI · 귀가 예보 AI · Claude, 나눠 보냄·할인 셈은 규칙이라 넣지 않음
//   그 화면에서 실제로 돈 것만 넣고(실시간 밤 예보는 규칙이라 빠짐, Claude는 켜져서 문장을 썼을 때만), 하나도 없으면 띠를 안 그림
import { esc } from "./ui.js";

// 시각 이름: 0시는 「밤 12시」, 새벽은 「새벽 1시」(사장님 앱 hrT와 같은 말)
export const hr = (h) => (h === 0 ? "밤 12시" : h < 6 ? `새벽 ${h}시` : `${h}시`);

export const AI_NAME = { busy: "붐빔 예보 AI", home: "귀가 예보 AI", claude: "밤 비서 AI" };

// items: [{ k: "busy"|"home"|"claude", did: "한 일 한 줄" }], 빈 값은 건너뜀
export function aiStrip(items) {
  const xs = items.filter((x) => x && x.did && AI_NAME[x.k]);
  if (!xs.length) return "";
  return `<section class="aiband" aria-label="AI가 방금 한 일"><p class="aibh"><span class="aibm" aria-hidden="true">AI</span>방금 한 일</p><ul>${xs
    .map((x) => `<li><b>${esc(AI_NAME[x.k])}</b><span>${esc(x.did)}</span></li>`)
    .join("")}</ul></section>`;
}
