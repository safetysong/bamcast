// 코스 고르기 규칙: 손님 앱(visitor.js)과 서버 말로 찾기(src/index.js /api/ask)가 같은 규칙을 씀
// 만석 빼고 남은 빈자리(오는 중 인원을 뺀 값)가 인원 이상·1인 가격이 예산 안, 사장님이 「여유」를 누른 골목 가게 먼저, 그다음 지금 할인되는 곳, 가까운 곳(광고비로 순서를 바꾸지 않음)
// d = /api/live 스냅샷(shops·clock·fc·cp), 조건 = { people 인원, menu "" 아무거나(업종 menu나 세부 종류 kinds 하나), budget 1인 가격대 원(0 = 상관없음, 양수 = 그 값까지(모든 차), 음수 = 그 값 이상(1차만)),
//   menu2·menu3 2·3차 음식 종류("" = 앞 차와 다른 업종), quiet 붐비지 않는 곳 = 사장님이 「여유」를 누른 곳만(1·2차 모두), mild 안 매운 = 매운 정도 0만(1·2차 모두), soup 국물 = 1차만(메뉴처럼) }
export const nextHour = (fc, h) => fc.h[(fc.h.indexOf(h) + 1) % fc.h.length];
// 닫는 시각(shops.json close, 「22:30」, 새벽 0~5시는 24시를 넘긴 값으로 셈): 지금 시각(정시)부터 need분 넘게 남아야 연 가게로 봄
//   1차는 60분, 2차는 1차를 먹고 가니 90분, 3차는 150분(#118, 22시에 닫는 가게가 22시 코스에 들던 것, #120 12/17 기획자 지시: 1차도 닫기 1시간 넘게 남은 곳만, 22:30에 닫는 가게가 22시 1차로 들던 것), close가 없거나 시각을 모르면 연 것으로 봄
const mins = (t) => { const [a, b] = String(t).split(":").map(Number); return (a < 6 ? a + 24 : a) * 60 + (b || 0); };
export const openFor = (s, h, need = 30) => !s?.close || !Number.isFinite(h) ? true : mins(s.close) - (h < 6 ? h + 24 : h) * 60 >= need;
// 지금 영업이 끝난 가게(닫는 시각이 지금 시각 이전이거나 같음), 손님 가게 목록에서 「영업 종료」로 맨 뒤
export const closedNow = (d, s) => !openFor(s, d?.clock, 1);

export function couponNow(d, s) {
  const left = d.cp?.per?.[s.id]?.left ?? 0;
  return s.offer > 0 && s.status !== "만석" && (s.hours.includes(d.clock) || s.hours.includes(nextHour(d.fc, d.clock))) && left > 0;
}
export const score = (d, s) => (s.status === "여유" ? 0 : 100) + (couponNow(d, s) ? 0 : 50) + s.walk;

// 남은 빈자리 = 사장님이 올린 빈자리 − 이미 티켓을 받고 오는 중인 인원(그 티켓의 다음 가게, 2시간 안), 자리가 차면 다음 팀은 다른 골목 가게로(자리만큼 나눠 보냄)
export const freeSeats = (d, s) => Math.max(0, (s.seats || 0) - (d?.cp?.per?.[s.id]?.coming?.people || 0));
// 2차 빈자리 = 사장님이 올린 빈자리 − 다른 티켓이 2차로 고른 인원(앞 가게 쿠폰을 아직 안 써서 아직 안 온 팀, 2시간 안)
//   2차도 자리만큼 나눠 보냄(#41, 3회차 심사 「가상 손님이 모두 2차 골목 떡볶이로 가서 나눔이 깨짐」), 지금 오는 중인 1차 손님이 2차 때 아직 있을 수 있어 그 인원도 뺌
export const laterSeats = (d, s) => Math.max(0, freeSeats(d, s) - (d?.cp?.per?.[s.id]?.later?.people || 0));
// 오는 손님으로 빈자리가 다 참(#43, 3회차 심사 「여유가 켜진 채 빈자리 6석 참」): 만석은 아니고 사장님이 올린 빈자리가 있는데 오는 중 인원이 그만큼 참
//   사장님 상태 단추(여유·보통·만석)는 그대로 두고, 손님·사장님·서울시 화면·시연 관리자 화면은 이것을 상태보다 앞에 보임
export const fullBy = (d, s) => s.status !== "만석" && (s.seats || 0) > 0 && freeSeats(d, s) === 0;
// 가격대: 양수는 그 값까지(모든 차), 음수는 그 값 이상(「5만 원 이상」, 1차 밥집에만, 2·3차 술집·카페까지 막으면 코스가 비어서)
export const budUp = (s, budget) => !(budget > 0) || s.price <= budget;
export const budMin = (s, budget) => !(budget < 0) || s.price >= -budget;
// d(스냅샷)를 주면 남은 빈자리로(second면 2·3차 빈자리로, 3이면 3차라 닫는 시각을 150분 남김), 안 주면 사장님이 올린 빈자리로 봄
export const fits = (s, { people = 2, budget = 0, quiet = false, mild = false } = {}, d = null, second = false) =>
  s.status !== "만석" && (!d || openFor(s, d.clock, second === 3 ? 150 : second ? 90 : 60)) && (d ? (second ? laterSeats(d, s) : freeSeats(d, s)) : s.seats || 0) >= people && budUp(s, budget) && (!quiet || s.status === "여유") && (!mild || !s.spicy);
// 오는 손님으로 자리가 찬 골목 가게(만석은 아니고 올린 빈자리는 넉넉했는데 오는 중 인원 때문에 빠진 곳), 손님 앱 「자리 찬 곳은 뺐어요」 한 줄과 가상 손님 설명에 씀
export const filledBy = (d, cond = {}) => d.shops.filter((s) => s.status !== "만석" && openFor(s, d.clock) && (s.seats || 0) >= (cond.people || 2) && freeSeats(d, s) < (cond.people || 2) && mainOk(s, cond)
  && budUp(s, cond.budget) && (!cond.quiet || s.status === "여유") && (!cond.mild || !s.spicy));
// 1차(밥집) 조건: 음식 종류(업종이나 세부 종류)·국물·가격대 하한
export const menuOk = (s, menu) => !menu || s.menu === menu || (s.kinds || []).includes(menu);
export const mainOk = (s, { menu = "", soup = false, budget = 0 } = {}) => menuOk(s, menu) && (!soup || !!s.soup) && budMin(s, budget);
// 2·3차 음식 종류(menu2·menu3): 고르면 그 종류만(앞 차와 같은 업종이어도 됨), 안 고르면 앞 차와 다른 업종
const nextOk = (s, prev, menu) => (menu ? menuOk(s, menu) : s.menu !== prev.menu);

// 1차는 밥집, 2차는 술집·카페가 먼저(같은 「여유」·할인 안에서만 앞서고 여유·할인 순서는 그대로, #121 가게 넓히기 뒤 칵테일바가 1차로 오던 것)
const DRINK = new Set(["이자카야", "치킨·호프", "카페"]);
// n: 몇 차까지(1~3), 서버 말로 찾기·가상 손님은 기본 2
//   3차는 1·2차와 업종이 다른 술집·카페 먼저(없으면 2차와만 다른 곳), 2차와 같은 규칙으로 자리만큼 나눠 보냄
export function pickCourse(d, cond = {}, n = 2) {
  const ok = d.shops.filter((s) => fits(s, cond, d));
  const by1 = (a, b) => score(d, a) + (DRINK.has(a.menu) ? 30 : 0) - score(d, b) - (DRINK.has(b.menu) ? 30 : 0);
  const by2 = (a, b) => score(d, a) + (DRINK.has(a.menu) ? 0 : 30) - score(d, b) - (DRINK.has(b.menu) ? 0 : 30);
  const first = ok.filter((s) => mainOk(s, cond)).sort(by1)[0];
  if (!first) return [];
  if (n < 2) return [first];
  const second = d.shops.filter((s) => s.id !== first.id && nextOk(s, first, cond.menu2) && fits(s, cond, d, true)).sort(by2)[0];
  if (!second) return [first];
  const third = n > 2 ? thirdOf(d, cond, first, second) : null;
  return third ? [first, second, third] : [first, second];
}
const pen2 = (d, s) => score(d, s) + (DRINK.has(s.menu) ? 0 : 30);
function thirdsOf(d, cond, a, b) {
  const ok = d.shops.filter((s) => s.id !== a.id && s.id !== b.id && nextOk(s, b, cond.menu3) && fits(s, cond, d, 3)).sort((x, y) => pen2(d, x) + (x.menu === a.menu ? 40 : 0) - pen2(d, y) - (y.menu === a.menu ? 40 : 0));
  return ok;
}
const thirdOf = (d, cond, a, b) => thirdsOf(d, cond, a, b)[0] || null;

// 「다른 코스 추천」 후보: 첫째는 늘 pickCourse와 같고(서버 말로 찾기·가상 손님과 같은 답), 그 뒤는 같은 점수 규칙으로 고른 다른 묶음
//   n=1이면 1차 한 곳씩, n=2면 1차+2차 묶음, n=3이면 1차+2차+3차 묶음, 앞에서 보인 가게가 덜 겹치는 묶음을 먼저(같은 가게만 돌지 않게), 많아야 max개
export function courseOptions(d, cond = {}, n = 2, max = 6) {
  const base = pickCourse(d, cond, n);
  if (!base.length) return [];
  const pen1 = (s) => score(d, s) + (DRINK.has(s.menu) ? 30 : 0), pen2 = (s) => score(d, s) + (DRINK.has(s.menu) ? 0 : 30);
  const firsts = d.shops.filter((s) => fits(s, cond, d) && mainOk(s, cond)).sort((a, b) => pen1(a) - pen1(b)).slice(0, 8);
  let cands;
  if (n < 2) cands = firsts.map((f) => ({ c: [f], v: pen1(f) }));
  else {
    cands = [];
    for (const f of firsts) {
      const sec = d.shops.filter((s) => s.id !== f.id && nextOk(s, f, cond.menu2) && fits(s, cond, d, true)).sort((a, b) => pen2(a) - pen2(b)).slice(0, 4);
      if (!sec.length) cands.push({ c: [f], v: pen1(f) + 200 });
      for (const s of sec) {
        if (n < 3) { cands.push({ c: [f, s], v: pen1(f) + pen2(s) }); continue; }
        const th = thirdsOf(d, cond, f, s).slice(0, 2);
        if (!th.length) cands.push({ c: [f, s], v: pen1(f) + pen2(s) + 200 });
        for (const x of th) cands.push({ c: [f, s, x], v: pen1(f) + pen2(s) + pen2(x) });
      }
    }
    cands.sort((a, b) => a.v - b.v);
  }
  const key = (c) => c.map((s) => s.id).join();
  const out = [base], seen = new Set([key(base)]), used = new Set(base.map((s) => s.id));
  let rest = cands.filter((x) => !seen.has(key(x.c)));
  while (out.length < max && rest.length) {
    const i = Math.max(0, rest.findIndex((x) => x.c.every((s) => !used.has(s.id))));
    const nx = rest.splice(i, 1)[0];
    out.push(nx.c); nx.c.forEach((s) => used.add(s.id));
    rest = rest.filter((x) => key(x.c) !== key(nx.c));
  }
  return out;
}

// 빈 코스일 때 예산을 얼마로 올리면 몇 곳이 더 맞는지(예산 때문에 빠진 것만, 없으면 null)
export function budgetHint(d, cond = {}) {
  if (!(cond.budget > 0)) return null;
  const more = d.shops.filter((s) => fits(s, { ...cond, budget: 0 }, d) && mainOk(s, cond) && s.price > cond.budget);
  if (!more.length) return null;
  const need = Math.ceil(Math.min(...more.map((s) => s.price)) / 10000) * 10000;
  return { budget: need, n: more.filter((s) => s.price <= need).length };
}

// AI 추천(12/18): 손님이 차마다 음식 종류를 안 고르면(「AI」) 사람들이 그 차에 많이 가는 종류 순서(PREF, 근거는 위 주석)로 고르고,
//   지금 빈자리·가격대·닫는 시각에 맞는 골목 가게가 있는 종류만 씀(없으면 다음 순위), 1·2·3차가 모두 차는 조합을 먼저
//   손님이 고른 차는 그대로 두고 나머지 차만 고름, 외국어 손님은 1차를 외국인 관광객이 많이 찾는 종류 순서로
export const AI = "AI";
// 순서 근거(조사 기록 ../../조사/AI추천_선호통계.md): 차수별 장소를 나눈 자료는 잡코리아 직장인 설문(2005, 414명) 하나
//   1차 고깃집 57.7% · 생선횟집 32.1%, 2차 호프·소주집 52.7%(노래방 37.4%), 3차 노래방 58.3% · 호프·소주집 13.7%, 노래방은 골목 가게 목록에 없어 뺌
//   회식 메뉴(커리어 2013, 825명) 삼겹살 30% · 치킨 11.7% · 회 9.8%, 외국인은 서울관광재단 2023 외래관광객 조사(1,600명) 가장 맛있었던 음식 치킨 29.5% · 삼겹살 25.7% · 비빔밥 24.3%, 외국인 카드 결제 카페 많음(한국관광공사 2025)
export const PREF = {
  ko: [["고기·구이", "해물·생선", "한식", "국밥·탕", "닭요리", "치킨·호프"],
       ["치킨·호프", "수제맥주", "이자카야", "곱창·대창", "와인바"],
       ["이자카야", "치킨·호프", "수제맥주", "와인바", "카페", "디저트"]],
  fx: [["고기·구이", "한식", "닭요리", "국밥·탕", "해물·생선"],
       ["치킨·호프", "수제맥주", "이자카야", "와인바"],
       ["카페", "디저트", "분식", "와인바", "이자카야"]],
};
const isAI = (m) => !m || m === AI;
export function aiMenus(d, cond = {}, n = 2, fx = false) {
  const own = [cond.menu, cond.menu2, cond.menu3].slice(0, n);
  const tab = PREF[fx ? "fx" : "ko"];
  const have = new Set(d.shops.flatMap((s) => [s.menu, ...(s.kinds || [])]));
  // 선호 순서로 다 안 되면 마지막에 「종류 상관없이」("")도 해 봄(차 수를 지키는 쪽이 먼저)
  const rank = (i) => (isAI(own[i]) ? [...tab[i].filter((m) => have.has(m)), ""] : [own[i]]);
  const r = [0, 1, 2].map((i) => (i < n ? rank(i) : [""]));
  let best = null;
  for (const a of r[0]) for (const b of r[1]) {
    if (b && b === a && isAI(own[1])) continue;
    for (const c of r[2]) {
      if (c && (c === b || c === a) && isAI(own[2])) continue;
      const cs = pickCourse(d, { ...cond, menu: a, menu2: b, menu3: c }, n);
      const menus = [a, b, c].slice(0, n).map((m, i) => m || cs[i]?.menu || "");
      if (cs.length === n) return { menus, cs };
      if (!best || cs.length > best.cs.length) best = { menus, cs };
    }
  }
  return best;
}
