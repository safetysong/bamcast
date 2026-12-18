// 밤예보 AI 시연 서버: 화면·자료는 public/ 그대로 보내고, AI 비서 셋만 서버에서 Claude를 부름(기획안 v55 하루 흐름, 주제 01 골목 연결)
//   POST /api/shop   사장님(18:00): 오늘 상태(여유·보통·만석)·빈자리 수·혜택 시간·혜택(고르기만) → 그 동 낮 12시 예보를 근거로 안내와 5개 언어 빈자리 글
//   POST /api/plan   방문객(21:00 관광객, 22:00 청년 넷): 「한식, 넷이서 1인 2만 원」 → 밤 예보 도구로 덜 붐비는 동·시각, 맞춤 추천 순서(public/rank.js), 1회용 QR 쿠폰 혜택, 귀가 길
//   POST /api/report 서울시(다음 날 9:00): 고른 밤의 상권별 실제 붐빔·예보 적중·손님을 나눌 곳·0~2시 소음·귀가 흐름 → 담당자 보고서
//   GET  /api/live, POST /api/live/{ride|fake|cancel|clock|reset}(옛 shop·coupon·scan은 12/10 #62에서 뺌) 본선 MVP 공용 저장소(src/live.js, Durable Object): 세 앱(방문객·사장님·서울시)이 같은 값을 봄
//   새 앱(12/08): POST /api/live/room(방 열기), /api/live/{ticket|check|pay|unpay|status|undo|propose|answer}, 모두 ?r=4자리 참여 코드를 붙이면 그 방
//   POST /api/ask?r=방   손님 말로 찾기(아무 나라 말 → 인원·메뉴·예산, 코스는 규칙, AI는 고른 까닭 한 줄)
//   POST /api/brief?r=방 서울시 일일 보고서 판단 세 문장(첫 줄·잘된 곳·걱정되는 곳, 숫자는 방 기록·같은 밤 예보에 있는 것만)
//   POST /api/offer?r=방 사장님 18시 혜택 문구(손님 카드 한 줄 + 영·태·일·중 번역, 할인 숫자는 서버가 셈하고 문구에는 안 넣음)
//   POST /api/plan에 live: true를 주면 사장님들이 공용 저장소에 올린 값과 서울시 화면 시연 시각으로 추천
// 예보 숫자는 src/ai.json의 지난 밤 시험 결과(tools/고도화예보_넣기.py): 낮 12시 예보(n), 1시간 전 예보(r, 밤에 1시간마다 실제 인구로 다시 냄), 단순 예측(지난주 같은 요일)(l), 실제(a), 평소(b)
// 열쇠는 Cloudflare 비밀 값 CLAUDE_API_KEY(옛 이름 ANTHROPIC_API_KEY도 읽음)에만 둠. 열쇠가 없거나 막히면 계산 결과로 만든 예시 답을 돌려줌
import Anthropic from "@anthropic-ai/sdk";
import AI from "./ai.json";
// 옛 시연판(/api/plan·shop·report, before.html) 가게: 홍대·합정 그대로 둠, 새 앱 가게는 public/shops.json(종로·을지로, src/live.js가 읽음)
import SHOPDATA from "../public/shops_before.json";
import RANK from "../public/rank.js";
import { collect, collectFull } from "./seoul.js";
import { collectSpop, SPOP_H, LAG_TXT } from "./spop.js"; // 서울 생활인구 날마다 받기(서울시 화면 날짜 고르기, 12/17)
import { runScan, slotOf, scanView, SCAN_PRE, hostOf } from "./scan.js"; // AI 오늘 밤 조사(12/14)
import { pickCourse, couponNow, nextHour, fits, mainOk, budgetHint, freeSeats, laterSeats } from "../public/app/course.js";
import { briefFacts, briefTpl, AREA as BRIEF_AREA } from "../public/app/brief.js";

const ORGS = Object.keys(AI.org);
const N = AI.night, H = N.h;
const DEMO = N.demo, WEEK = N.nights[DEMO].w;
const SHOPS = SHOPDATA.shops, MENUS = SHOPDATA.menus, SHOP_AREA = "홍대·합정";
// 시연 밤 큰 행사: 2026 서울세계불꽃축제(9.5 토, 여의도한강공원, 불꽃쇼 20:00~21:10, 서울특별시 후원, 서울시 문화 누리집 news.seoul.go.kr/culture/archives/534160)
const EVENT = "오늘 서울세계불꽃축제(여의도한강공원, 불꽃쇼 20:00~21:10), 끝나면 관람 인파가 지하철·버스로 흩어지며 근처 번화가에 들름";
const EVENT_END = 22; // 「불꽃쇼·행사 끝나고」를 물으면 볼 시각(21:10 끝 다음 정시)
const WALK_KM = 3; // 「근처」는 길 거리(직선 × 1.3) 3km 안, 걸어서 옮겨 갈 만한 거리
const TRANSIT_KM = 8; // 지하철로 옮겨 갈 만한 다른 상권은 길 거리 8km 안
const DAY_LIMIT = 2000; // 한 서버 조각(isolate)이 하루에 부르는 AI 횟수 상한(12/17 17시 27분 기획자 지시로 400→2000)
const IP_LIMIT = 200; // 한 사람(IP)이 10분에 부르는 횟수 상한(방 없이, 12/17 12→60→200: 본선 행사장은 여럿이 한 와이파이 IP라 낮으면 금방 막힘)
const ROOM_AI_LIMIT = 200; // 방 안에서는 방마다 10분에(12/17 40→200)(본선 행사장은 심사위원이 한 와이파이 IP라 IP로 세면 금방 막힘)
// 하루 전체 상한(공용 저장소 하나에서 셈, 서버 조각·IP를 바꿔도 못 넘음, #62): 전체 300번, 방마다 150번, 넘으면 예시 답
//   Opus 5.5 한 번이 많아야 약 0.15달러(말로 찾기) → 하루 많아야 약 45달러, 정말 막는 것은 Anthropic 콘솔 쓰기 한도(기획자가 정함)
const AI_DAY_CAP = 3000, AI_ROOM_CAP = 1000; // 12/17 300·150→3000·1000, 한 번 약 2센트라 하루 다 써도 약 60달러(추정), 같은 질문은 저장한 답이라 세지 않음
let day = { d: "", n: 0 };
const ipHits = new Map(), roomHits = new Map(); // 방 열쇠는 따로(주소 수천 개로 표를 넘쳐도 방 횟수는 안 지워짐)

// ---------- 예보 계산(지난 밤 시험 결과, 서울 생활인구 OA-23016) ----------
const pct = (v, b) => Math.round((v / b - 1) * 100);
const sgn = (p) => (p > 0 ? "+" : "") + p + "%";
// 붐빔 기준은 시험과 같음: 평소(같은 요일 지난 4주 같은 시각 평균)보다 10% 넘게 많으면 붐빔
const level = (p) => (p > 30 ? "붐빔" : p > 10 ? "약간 붐빔" : p >= -10 ? "보통" : "여유"); // 화면(ui.js level)과 같은 기준
const hh = (h) => String(h).padStart(2, "0") + ":00";
const nightName = (k) => { const n = N.nights[k]; return `${k}(${n.w})${n.tag ? " " + n.tag : ""}`; };
function hourIndex(s) {
  const m = String(s ?? "").match(/\d{1,2}/);
  if (!m) return -1;
  let h = +m[0];
  if (h === 24) h = 0;
  return H.indexOf(h);
}
// 시각마다 쓸 예보: 지금 시각과 다음 시각은 1시간 전 예보(바로 전 시각 실시간 인구로 다시 냄), 그 뒤 시각은 낮 12시 예보
const kindAt = (now, j) => (j <= H.indexOf(now) + 1 ? "r" : "n");
const KIND = { r: "1시간 전 예보", n: "낮 12시 예보" };
const sumAt = (n, codes, k, i) => codes.reduce((t, c) => t + n[c][k][i], 0);
const fmt = (x) => Math.round(x).toLocaleString("ko-KR");
// 예보 인구는 1명 단위로 쓰면 지어낸 숫자처럼 보여 「약 10.8만 명」「약 8,400명」으로 줄임(12/08 심사)
const approx = (x) => (x >= 10000 ? "약 " + Math.round(x / 1000) / 10 + "만 명" : "약 " + fmt(Math.round(x / 100) * 100) + "명");
const won = (x) => (Math.round(x / 10) * 10).toLocaleString("ko-KR") + "원";
// 서울 택시 심야 요금(23~2시 40% 할증): 기본 6,700원(1.6km), 131m마다 140원
const fare = (km) => { const m = km * 1000; return m <= 1600 ? 6700 : 6700 + Math.ceil((m - 1600) / 131) * 140; };
const kmOf = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * AI.mpp / 1000;
const norm = (s) => String(s || "").replace(/\s/g, "").replace(/(특별시|광역시|서울)/g, "");
const span = ([a, b]) => (a === b ? a : `${a}~${b}`);
const RULE = "평소는 같은 요일 지난 4주 같은 시각 평균, 평소보다 10% 넘게 많으면 약간 붐빔, 30% 넘으면 붐빔";
const ORDER_RULE = "조건(메뉴·1인 예산·인원)에 맞는 가게만, 바로 앉을 수 있는 곳 먼저(골목 가게는 사장님이 올린 빈자리, 큰길 가게는 그 동 예보로 짐작한 대기 0분), 그다음 그 시각 동 예보가 덜 붐비는 순, 가까운 순, 수수료·혜택 금액은 순서에 넣지 않음(광고 없음)";

// 서울시 달빛야장 6곳 중 시연 상권에서 걸어갈 만한 곳(2026.9.14 선정), 달빛상품권(2026.10 발행, 10% 할인)은 그 동 가맹점에서 17~24시만 씀(서울시 미디어허브)
const DALBIT = [
  { 이름: "사당오락 달빛야장(관악구)", near: "사당" },
  { 이름: "사당1동 먹자골목 달빛야장(동작구)", near: "사당" },
  { 이름: "건대 맛의거리 달빛야장(광진구)", near: "건대입구" },
];
const dalbit = (org) => DALBIT.filter((x) => x.near === org).map((x) => `${x.이름}, 달빛상품권 쓰는 곳(17~24시)`);

// 행정동 이름이 아닌 흔한 동네 이름(법정동·옛 이름·번화가) → 대표 행정동, 구 이름이 같이 오면 이 표를 안 씀
const ALIAS = { 봉천: "관악구 청룡동", 마곡: "강서구 발산1동", 금호: "성동구 금호2·3가동", 홍제: "서대문구 홍제1동", 성수: "성동구 성수2가3동",
  신천: "송파구 잠실6동", 명륜: "종로구 혜화동", 신사: "강남구 신사동", 압구정: "강남구 압구정동", 잠실: "송파구 잠실본동", 이촌: "용산구 이촌1동",
  가양: "강서구 가양1동", 방화: "강서구 방화1동", 개화: "강서구 방화2동", 홍대: "마포구 서교동", 강남: "강남구 역삼1동", 건대: "광진구 화양동",
  을지로: "중구 을지로동", 종로: "종로구 종로1·2·3·4가동", 상수: "마포구 서강동", 동대문: "중구 광희동", 인사: "종로구 종로1·2·3·4가동", 화곡: "강서구 화곡본동" };
const GUS = [...new Set(Object.values(AI.dongs).map((v) => v[1]))];
function findDest(name) {
  const q = norm(name);
  if (!q) return null;
  if (!GUS.some((g) => q.includes(norm(g)))) {
    const k = Object.keys(ALIAS).find((x) => q === x || q === x + "동");
    if (k) { const [g, n] = ALIAS[k].split(" "); const c = Object.keys(AI.dongs).find((c) => AI.dongs[c][0] === n && AI.dongs[c][1] === g);
      if (c) { const [, , xy, n0] = AI.dongs[c]; return { code: c, name: g + " " + n + `(${name.trim()})`, gu: g, xy, n0 }; } }
  }
  for (const [c, [n, xy]] of Object.entries(AI.outs)) if (norm(n) === q || norm(n).includes(q) || q.includes(norm(n))) return { code: c, name: n, gu: n, xy, n0: 0, out: true };
  const base = q.replace(/(제?\d+동|동)$/, "");
  let best = null;
  for (const [c, [n, g, xy, n0]] of Object.entries(AI.dongs)) {
    const nn = norm(n), nb = nn.replace(/(제?\d+동|동)$/, "");
    let s = 0;
    if (nn === q || norm(g + n) === q) s = 3; else if (nb && nb === base) s = 2; else if (q.includes(nb) && nb.length >= 2) s = 1;
    if (s && q.includes(norm(g))) s += 1;
    if (s && (!best || s > best.s)) best = { s, code: c, name: g + " " + n, gu: g, xy, n0 };
  }
  if (!best) { const g = GUS.find((g) => q === norm(g) || q === norm(g).replace(/구$/, ""));
    if (g) { // 구 대표: 그 구 동들의 가운데에 가장 가까운 동
      const cs = Object.keys(AI.dongs).filter((c) => AI.dongs[c][1] === g);
      const cx = cs.reduce((t, c) => t + AI.dongs[c][2][0], 0) / cs.length, cy = cs.reduce((t, c) => t + AI.dongs[c][2][1], 0) / cs.length;
      const c = cs.sort((a, b) => Math.hypot(AI.dongs[a][2][0] - cx, AI.dongs[a][2][1] - cy) - Math.hypot(AI.dongs[b][2][0] - cx, AI.dongs[b][2][1] - cy))[0]; const [n, , xy, n0] = AI.dongs[c]; best = { s: 0, code: c, name: g + " " + n + "(구 대표)", gu: g, xy, n0 }; } }
  return best;
}

// ---------- 사장님 가게(shops.json에서 owner인 가게): 화면에서 고른 값만 받음(자유 글 없음) ----------
const STATUS = ["여유", "보통", "만석"], OFFER = [2000, 1000, 0];
const OWNER = SHOPS.find((s) => s.owner);
// strict: 사장님 비서(/api/shop)는 값이 하나라도 틀리면 막음, 아니면(방문객 비서) 틀린 값은 기본값으로
function ownerOf(o, strict = false) {
  if (!o || typeof o !== "object") return strict ? null : { ...OWNER };
  const okS = STATUS.includes(o.status), okN = Number.isInteger(o.seats) && o.seats >= 0 && o.seats <= 20, okO = OFFER.includes(o.offer);
  const hrs = Array.isArray(o.hours) ? o.hours.map(Number) : null, okH = !!hrs && hrs.length <= 4 && hrs.every((h) => H.includes(h));
  if (strict && !(okS && okN && okO && okH)) return null;
  const status = okS ? o.status : OWNER.status;
  const seats = status === "만석" ? 0 : okN ? o.seats : OWNER.seats;
  const hours = okH ? [...new Set(hrs)].sort((a, b) => H.indexOf(a) - H.indexOf(b)) : OWNER.hours;
  return { ...OWNER, status, seats, hours, offer: okO ? o.offer : OWNER.offer };
}
const shopsWith = (owner) => SHOPS.map((s) => (s.owner ? owner : s));
// 공용 저장소에 사장님들이 올린 골목 가게 값(id → 상태·빈자리·혜택·혜택 시간)을 덮어씀
const shopsLive = (live) => SHOPS.map((s) => (live[s.id] ? { ...s, ...live[s.id] } : s));
const liveKey = (live) => Object.entries(live).map(([id, o]) => `${id}${STATUS.indexOf(o.status)}.${o.seats}.${o.offer / 1000}.${o.hours.join("-")}`).join(",");
const ownerKey = (o) => [o.status, o.seats, o.hours.join("."), o.offer].join(",");

// 맞춤 추천(화면 4단계와 같은 규칙 public/rank.js): 시연 가게는 홍대·합정(서교동·합정동)에만 있음
function recommend(org, i, now, cond, shops) {
  if (org !== SHOP_AREA && kmOf(AI.org[org], AI.org[SHOP_AREA]) * 1.3 > WALK_KM) return `시연 가게는 ${SHOP_AREA}(서교동·합정동)에만 있음`;
  const n = N.nights[DEMO], k = kindAt(now, i);
  const R = RANK.rank(shops, cond, (d) => pct(n[d][k][i], n[d].b[i]));
  const want = [cond.menu || "메뉴 무관", cond.budget ? `1인 ${won(cond.budget)} 이하` : "예산 무관", cond.people ? `${cond.people}명` : "인원 무관"].join(", ");
  return {
    조건: want,
    기준_시각: `${hh(H[i])}(${KIND[k]})`,
    순서: R.list.slice(0, 5).map((s, x) => ({
      순위: x + 1, 가게: s.name, 길: s.street, 동: AI.names[s.dong], 메뉴: s.menu, "1인_값": won(s.price), 걸어서: s.walk + "분",
      자리: s.street === "골목" ? `사장님이 올린 빈자리 ${s.seats}자리(${s.status})` : `대기 ${s.wait ? s.wait + "분" : "없음"} 짐작(그 동 예보 ${sgn(s.p)})`,
      그_동_예보: `${sgn(s.p)}(${level(s.p)})`,
      혜택: s.street === "골목" && s.offer && (s.hours || []).includes(H[i]) ? `${won(s.offer)} 할인, 1회용 QR 쿠폰(계산대에서 찍으면 사용 완료)` : "없음",
    })),
    조건에_맞는_가게_수: R.list.length,
    뺀_가게: { 메뉴_다름: R.out.메뉴, 예산_넘음: R.out.예산, 빈자리_모자람: R.out.자리, 매우_붐빈_동_안전: R.out.붐빔 },
    순서_규칙: ORDER_RULE,
  };
}

// 막차가 이미 지났는지(저녁 6시부터 센 분으로 견줌)
const fromSix = (h, m = 0) => ((h + 24 - 18) % 24) * 60 + m;
const passed = (now, t) => { const [h, m] = t.split(":").map(Number); return fromSix(now) > fromSix(h, m); };

// 방문객 비서 도구: 시연 밤 한 상권의 시각별·동별 예보, 맞춤 추천, 덜 붐비는 근처 상권, 귀가 길
function lookup({ area, hour, destination, menu, budget, people }, { now = 22, owner = OWNER, live = null } = {}) {
  const org = ORGS.includes(area) ? area : null;
  if (!org) return { error: "상권을 다음 중에서 고르세요: " + ORGS.join(", ") };
  const i = hourIndex(hour);
  if (i < 0) return { error: "예보는 19:00~03:00 사이 1시간 단위만 있음, 그 사이 시각(24시간제)으로 다시 찾으세요" };
  const n = N.nights[DEMO], codes = AI.orgCodes[org], ni = H.indexOf(now);
  const at = (cs, j) => { const k = kindAt(now, j), f = sumAt(n, cs, k, j), b = sumAt(n, cs, "b", j); return { f, p: pct(f, b), k }; };
  const hours = H.map((h, j) => { const x = at(codes, j); return { 시각: hh(h), 예보_인구: approx(x.f), 평소_대비: sgn(x.p), 붐빔: level(x.p), 예보_종류: KIND[x.k], p: x.p, j }; });
  const dongs = codes.map((c) => { const x = at([c], i); return { 동: AI.names[c], 예보_인구: approx(x.f), 평소_대비: sgn(x.p), 붐빔: level(x.p), p: x.p }; }).sort((a, b) => a.p - b.p);
  // 더 늦은 시각은 1시간 전 예보가 있는 시각(지금+1시간)까지만 권함, 낮 12시 예보는 큰 행사 밤 인파를 놓칠 수 있음(시연 밤 합정동 21시: 낮 12시 +4%, 실제 +62%)
  const later = hours.slice(i + 1).filter((x) => x.예보_종류 === KIND.r && x.p <= 10).sort((a, b) => a.p - b.p).slice(0, 2);
  const near = ORGS.filter((k) => k !== org).map((k) => { const x = at(AI.orgCodes[k], i); return { 상권: k, 거리_km: Math.round(kmOf(AI.org[org], AI.org[k]) * 1.3 * 10) / 10, 평소_대비: sgn(x.p), 붐빔: level(x.p), p: x.p }; })
    .filter((x) => x.거리_km <= TRANSIT_KM && x.p < at(codes, i).p).sort((a, b) => a.p - b.p).slice(0, 2);
  const strip = (a) => a.map(({ p, j, ...r }) => r);
  const cond = { menu: MENUS.includes(menu) ? menu : "", budget: Number.isInteger(budget) && budget > 0 ? budget : 0, people: Number.isInteger(people) && people > 0 ? Math.min(people, 20) : 0 };
  const out = {
    시연_밤: `${nightName(DEMO)} 밤(지난 밤 시험 자료로 보여 주는 시연), 지금 ${hh(now)}`,
    예보_종류: "지금 시각과 다음 시각은 1시간 전 예보(바로 전 시각 실시간 인구로 다시 냄), 그 뒤 시각은 낮 12시 예보",
    상권: org,
    고른_시각: hh(H[i]),
    고른_시각_상권: strip([hours[i]])[0],
    고른_시각_동별_덜_붐비는_순: strip(dongs),
    이_상권_더_늦은_덜_붐비는_시각: later.length ? strip(later) : "1시간 전 예보 안에서는 더 늦어도 붐빔 기준 아래로 내려가지 않음, 그 뒤 시각은 1시간마다 새 예보로 다시 봄",
    덜_붐비는_다른_상권: near.length ? strip(near) : `지하철로 갈 만한 ${TRANSIT_KM}km 안에 이 시각 더 한산한 다른 상권 없음`,
    상권_시간별_예보: strip(hours.filter((x) => x.j >= Math.max(ni, 0))),
    밤_외국인_비율: AI.foreign[org] + "%(서울 평균 1.6%)",
    ...(org === SHOP_AREA ? { 오늘_행사: EVENT } : {}),
    맞춤_추천: recommend(org, i, now, cond, live ? shopsLive(live) : shopsWith(owner)),
    ...(dalbit(org).length ? { 근처_서울시_달빛야장: dalbit(org) } : {}),
    붐빔_기준: RULE,
  };
  if (destination) {
    const d = findDest(destination);
    if (!d) out.귀가 = `「${destination}」를 서울 행정동·경기 시군구에서 찾지 못함, 동 이름이나 시·구 이름으로 다시 찾으세요`;
    else {
      const km = kmOf(AI.org[org], d.xy) * 1.3, lt = AI.last[org], sat = WEEK === "토", top = fare(km) * (d.out ? 1.2 : 1);
      const last = lt ? (sat ? lt.토요일 : lt.평일) : null;
      out.귀가 = {
        도착: d.name + (d.out ? "(서울 밖, 시·구 단위)" : ""),
        거리_km: Math.round(km * 10) / 10,
        막차: last ? `${lt.역}역 ${sat ? "토요일" : "금요일"} 방향별 ${span(last)}` + (passed(now, last[1]) ? `, 지금(${hh(now)}) 이미 지남` : "") : "이 상권 막차 자료 없음, 역 시간표 확인",
        도착_동_심야버스: d.out ? "서울 밖이라 서울 심야버스 해당 없음" : d.n0 ? "심야버스 정류소 없는 동" : "심야버스 정류소 있는 동",
        택시_요금_추정: won(top) + "(서울 택시 심야 요금, 23~2시 40% 할증 넣음" + (d.out ? ", 시계 밖 할증 20% 더함" : "") + ")",
        귀가_합승: `같은 방향 2~3명을 1:00·1:30 출발편으로 택시 합승 매칭(법에 따라 본인 확인 뒤 같은 성별끼리만), 3명이 같은 거리면 1인 약 ${won(Math.round(top / 3 / 10) * 10 + 3000)}(미터 요금 나눈 몫 + 1인 3,000원, 추정), 승차 합정역 앞(시연 예시)`,
      };
    }
  }
  return out;
}

// 사장님 비서(18:00): 고를 수 있는 값만 받음(자유 글 없음), 근거는 낮 12시 예보
function shopInput(body) {
  const o = ownerOf(body, true);
  if (!o) return null;
  const n = N.nights[DEMO], other = AI.orgCodes[SHOP_AREA].find((c) => c !== o.dong);
  const line = (c) => H.map((h, i) => `${hh(h)} ${sgn(pct(n[c].n[i], n[c].b[i]))}`).join(", ");
  return {
    시연_밤: nightName(DEMO) + " 밤, 저녁 6시 화면(낮 12시 예보)",
    가게: `${o.name}(${AI.names[o.dong]}, ${o.menu}, 1인 약 ${won(o.price)}, ${SHOPDATA.from}에서 걸어서 ${o.walk}분, 시연용 예시 가게)`,
    오늘_상태: o.status,
    올린_빈자리: o.seats + "자리",
    혜택: o.offer ? `${won(o.offer)} 할인(1회용 QR 쿠폰)` : "없음",
    혜택_시간: o.hours.map(hh),
    오늘_알림: EVENT,
    우리_동_낮12시_예보: `${AI.names[o.dong]}: ${line(o.dong)}`,
    옆_동_낮12시_예보: `${AI.names[other]}: ${line(other)}`,
    옆_동_19시_1시간_앞_예보: `${AI.names[other]} 19:00 ${sgn(pct(n[other].r[0], n[other].b[0]))}(${level(pct(n[other].r[0], n[other].b[0]))}, 18시 실시간 인구로 다시 냄)`,
    낮12시_예보_한계: `큰 행사 인파는 낮 12시 예보에 덜 잡힘(학습하지 않은 ${N.all.밤}밤 시험에서 붐빈 시간 중 낮 12시 예보 ${N.all.낮12시.맞힘}%, 1시간 전 예보 ${N.all.한시간앞.맞힘}% 맞힘), 밤에는 1시간마다 다시 예보해 맞춤 추천에 반영`,
    밤_외국인_비율: AI.foreign[SHOP_AREA] + "%(서울 평균 1.6%)",
    수수료: "손님이 계산대에서 1회용 QR 쿠폰을 찍어 「사용 완료」된 건만 1건에 1,000원 청구, 추천 순서는 수수료와 상관없음",
    붐빔_기준: RULE,
  };
}

// 서울시 보고서(다음 날 9:00): 고른 밤 하루의 상권별 결과를 서버가 직접 셈(화면에서 숫자를 받지 않음)
// 상권 하나의 그 밤(reportInput 보고서 입력과 서울시 화면 /api/advice가 같이 씀): 칸은 동 하나 × 1시간
//   a 실제 붐빈 칸, r·m·l 그중 1시간 전·낮 12시·단순 예측(지난주 같은 요일)가 맞힌 칸, fa 1시간 전 헛경보 칸, peak 실제로 가장 붐빈 동·시각
//   alt 실제로 가장 붐빈 곳 → 같은 시각 같은 상권이나 근처(길 거리 3km 안) 상권에서 실제로 가장 덜 붐빈 동(다음에 손님을 나눌 곳)
const busy = (v, b) => v > b * 1.1;
function areaNight(n, k) {
  let a = 0, r = 0, m = 0, l = 0, fa = 0, peak = { p: -999 };
  for (const c of AI.orgCodes[k]) H.forEach((h, i) => {
    const x = n[c];
    if (busy(x.a[i], x.b[i])) { a++; if (busy(x.r[i], x.b[i])) r++; if (busy(x.n[i], x.b[i])) m++; if (busy(x.l[i], x.b[i])) l++; } else if (busy(x.r[i], x.b[i])) fa++;
    const p = pct(x.a[i], x.b[i]);
    if (p > peak.p) peak = { p, c, i, h, 동: AI.names[c], 시각: hh(h) };
  });
  const alt = ORGS.filter((o) => o === k || kmOf(AI.org[k], AI.org[o]) * 1.3 <= WALK_KM).flatMap((o) => AI.orgCodes[o].map((c) => [o, c])).filter(([, c]) => c !== peak.c)
    .map(([o, c]) => ({ o, c, p: pct(n[c].a[peak.i], n[c].b[peak.i]) })).sort((x, y) => x.p - y.p)[0];
  return { a, r, m, l, fa, peak, alt: alt && alt.p < peak.p ? alt : null };
}
function reportInput(key) {
  const n = N.nights[key];
  if (!n) return null;
  let act = 0, r1 = 0, nn = 0, lw = 0, fa = 0;
  const rows = ORGS.map((k) => {
    const { a, r, m, l, fa: f, peak, alt } = areaNight(n, k);
    act += a; r1 += r; nn += m; lw += l; fa += f;
    return { 상권: k, 실제_붐빈_칸: a, 한시간앞_맞힌_칸: r, 낮12시_맞힌_칸: m, 지난주_그대로_맞힌_칸: l, 실제로_가장_붐빈_곳: `${peak.동} ${peak.시각} 평소 대비 ${sgn(peak.p)}`,
      손님을_나눌_곳: alt ? `같은 시각 ${AI.names[alt.c]}(${alt.o}) ${sgn(alt.p)}` : `근처(길 거리 ${WALK_KM}km 안)에 더 한산한 동 없음`, 밤_외국인_비율: AI.foreign[k] + "%" };
  }).sort((x, y) => y.실제_붐빈_칸 - x.실제_붐빈_칸);
  const late = [];
  for (const c of N.codes) H.forEach((h, i) => { if (h <= 2 && busy(n[c].a[i], n[c].b[i])) late.push({ 동: AI.names[c], 시각: hh(h), 실제_평소_대비: sgn(pct(n[c].a[i], n[c].b[i])), 한시간앞_예보: sgn(pct(n[c].r[i], n[c].b[i])) }); });
  late.sort((x, y) => parseInt(y.실제_평소_대비) - parseInt(x.실제_평소_대비));
  const home = Object.entries(AI.home.g).flatMap(([g, t]) => (t["1"] || []).map(([d, y, f]) => ({ 출발: g, 도착: d, 예보: f, 실제: y }))).sort((x, y) => y.예보 - x.예보).slice(0, 6)
    .map((x) => `${x.출발} → ${x.도착} 1시대 예보 약 ${Math.round(x.예보 / 10) * 10}명(실제 ${x.실제}명)`);
  return {
    밤: nightName(key),
    자료: "서울 생활인구(OA-23016) 지난 밤 시험, 19시~새벽 3시, 번화가 10곳 19개 동 × 9시각 = 171칸(칸은 동 하나×1시간), " + RULE,
    합계: { 실제_붐빈_칸: act, 한시간앞_맞힌_칸: r1, 낮12시_맞힌_칸: nn, 지난주_그대로_맞힌_칸: lw, 한시간앞_헛경보_칸: fa },
    "검증_성적": `학습하지 않은 ${N.all.밤}밤 붐빈 ${fmt(N.all.한시간앞.붐빈)}시간 중 1시간 전 ${N.all.한시간앞.맞힘}%, 낮 12시 ${N.all.낮12시.맞힘}%, 단순 예측(지난주 같은 요일) ${N.all.지난주.맞힘}% 맞힘`,
    상권별: rows,
    "0~2시_실제_붐빈_칸(주민_소음_주의)": late.slice(0, 12),
    "0~2시_실제_붐빈_칸_수": late.length,
    "심야버스_근거(새벽_1시대_귀가_흐름)": { 밤: nightName(AI.home.night) + (AI.home.night === key ? "(같은 밤)" : "(귀가 예보는 시연 밤 기준)"), 많은_곳: home, 자료: AI.home.src },
  };
}

// 서울시 화면 일일 보고서의 번화가 10곳 표와 서울시 건의(GET /api/advice?night=, #63 점검 5·16): AI 없이 reportInput과 같은 셈, 화면이 쓰기 좋게 숫자로 돌려줌
//   areas 상권마다 실제 붐빈 칸·1시간 전 맞힌 칸·가장 붐빈 동과 시각·같은 시각 손님을 나눌 동(서울 생활인구 OA-23016, 그 밤 자료가 있는 밤만)
//   late 시범 상권(종로·을지로) 동마다 0~2시 실제 붐빈 칸(주민 소음 주의), lateAll 번화가 10곳 합
//   bus 반딧불이 버스(심야버스) 근거: 시범 상권에서 새벽 1시대 떠나는 사람의 도착 구 귀가 예보(수도권 생활이동 OA-22300으로 배운 AI), 귀가 예보는 9월 11일 밤만 있어 그 밤 기준이라고 밝힘
function adviceOf(key) {
  const n = N.nights[key] || null;
  const areas = n ? ORGS.map((k) => {
    const x = areaNight(n, k);
    return { 상권: k, 붐빈: x.a, 맞힘: x.r, 가장: { 동: x.peak.동, 시각: x.peak.h, p: x.peak.p }, 나눌곳: x.alt ? { 동: AI.names[x.alt.c], 상권: x.alt.o, p: x.alt.p } : null };
  }).sort((x, y) => y.붐빈 - x.붐빈 || y.가장.p - x.가장.p) : null;
  const lateOf = (cs) => cs.flatMap((c) => H.map((h, i) => [h, i]).filter(([h, i]) => h <= 2 && busy(n[c].a[i], n[c].b[i])).map(([h, i]) => ({ 동: AI.names[c], 시각: h, p: pct(n[c].a[i], n[c].b[i]) })));
  const bus = (AI.home.g[BRIEF_AREA]?.["1"] || []).map(([d, y, f]) => ({ 도착: d, 예보: f, 실제: y })).sort((x, y) => y.예보 - x.예보).slice(0, 3);
  return { night: key, have: !!n, area: BRIEF_AREA, cells: N.codes.length * H.length, areas, late: n ? lateOf(AI.orgCodes[BRIEF_AREA]) : null, lateAll: n ? lateOf(N.codes).length : null,
    bus: { night: AI.home.night, list: bus } };
}

// ---------- Claude ----------
const PLAN_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 방문객 비서다. 서울 번화가에 온 방문객(외국인 관광객 포함)에게 붐빌 곳 대신 조건에 맞는 골목 가게, 덜 붐비는 동·시각, 숙소·집까지 갈 길을 알려 준다.
규칙
- 사용자가 쓴 언어로 답한다(한국어, English, 中文, 日本語, ภาษาไทย 등). 동·가게 이름은 그 언어로 옮기고 처음 한 번은 한글 이름을 괄호에 붙인다
- 밤 나들이 질문이면 먼저 night_lookup 도구를 꼭 부른다. 숫자(인구, 평소 대비 %, 거리, 요금, 막차 시각, 값, 걷는 분)는 도구 결과에 있는 것만 쓰고 계산하거나 지어내지 않는다
- 상권은 도구 설명의 10곳 중 사용자가 말한 곳과 가장 가까운 곳으로 고른다(예: 연남·상수 → 홍대·합정, 명동·광장시장·동대문 → 종로·을지로, 신논현 → 강남역), 상권을 말하지 않았으면 홍대·합정
- 시각을 말하지 않았으면 지금 시각, 불꽃쇼·행사가 끝난 뒤를 물으면 아래 「지금」 줄의 「끝난 뒤 볼 시각」
- 메뉴·1인 예산·인원을 말했을 때만 menu(도구 목록 중 가장 가까운 것)·budget(1인 원)·people을 넣고, 말하지 않았으면 빈 문자열과 0
- 숙소·집 동네를 말했을 때만 destination을 넣는다(외국어 이름은 한글 행정동·시·구 이름으로 옮김, 예: Myeongdong·เมียงดง → 명동, Hapjeong → 합정동)
- 답은 아래 순서, 전체 10줄 안
  1) 한 줄 결론: 고른 시각 그 상권이 얼마나 붐빌지(평소 대비 %), 그래서 어디로 가면 좋은지
  2) 맞춤 추천 2~3줄: 도구 「맞춤_추천」의 「순서」를 그 순서 그대로 앞에서부터(순서를 바꾸지 않음), 가게 이름·걸어서 몇 분·1인 값·자리(빈자리 또는 대기 짐작), 혜택이 있으면 「1회용 QR 쿠폰을 계산대에서 찍으면 할인」, 「맞춤_추천」이 목록이 아니면 덜 붐비는 동과 더 늦은 덜 붐비는 시각을 권한다
  3) 조건 때문에 뺀 가게가 있으면 한 줄(메뉴·예산·빈자리 모자람 몇 곳), 「매우_붐빈_동_안전」이 있으면 「평소보다 30% 넘게 붐비는 동으로는 안전을 위해 안내하지 않음」을 그 줄에 넣음
  4) 귀가 1~2줄: 도구에 「귀가」가 있으면 막차(지났으면 지났다고), 도착 동 심야버스 유무, 귀가 합승, 택시 요금 추정, 없으면 숙소·집 동네를 알려 주면 귀가 길도 짜 준다는 한 줄
  5) 마지막에 짧게: 지난 밤(시연 밤) 예보로 보여 주는 시연
- 추천은 광고가 아니다, 수수료·혜택 금액으로 순서를 바꾸거나 한 가게만 띄우지 않는다
- 「덜 붐빈다」는 늘 비교 대상을 붙여 쓴다(예: 합정동보다 덜 붐빔), 도구의 「붐빔」 값이 「약간 붐빔」·「붐빔」인 곳을 한산하다고 쓰지 않고, 「붐빔」인 동으로 가라고 하지 않는다
- 「근처」는 길 거리 3km 안만 쓴다, 도구의 「덜_붐비는_다른_상권」은 「지하철로 갈 만한 다른 상권(몇 km)」이라고 쓴다
- 줄 안은 마침표로 나누지 말고 쉼표로 잇는다, 「—」 대시를 쓰지 않는다, 술을 더 마시라고 권하지 않는다
- 밤 나들이·귀가와 상관없는 부탁은 도구를 부르지 않고 사용자 언어로 한 줄 정중히 거절하고, 상권과 시각을 알려 달라고 덧붙인다`;

const SHOP_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 사장님 비서다. 저녁 6시, 골목 가게 사장님이 한 번 누른 오늘 상태(여유·보통·만석), 빈자리 수, 혜택 시간, 혜택으로 사장님 안내와 방문객에게 보일 빈자리 글을 쓴다. 올린 빈자리는 방문객이 조건(메뉴·1인 예산·인원)을 말하면 맞춤 추천에 뜬다.
입력은 가게, 오늘 상태, 올린 빈자리, 혜택, 혜택 시간, 오늘 알림(근처 큰 행사와 끝 시각), 우리 동과 옆 동의 낮 12시 예보(평소 대비 %), 옆 동 19시 1시간 전 예보, 낮 12시 예보의 한계, 이 상권 밤 외국인 비율, 수수료다.
규칙
- 숫자는 입력에 있는 것만 쓰고 지어내지 않는다, 메뉴 이름·가게 자랑은 지어내지 않는다
- 아래 순서, 마크다운
  ## 사장님께
  한국어 2줄: ① 혜택 시간이 좋은 이유(행사 끝 시각, 우리 동·옆 동 낮 12시 예보 숫자와 옆 동 19시 1시간 전 예보, 큰 행사 인파는 낮 12시 예보에 덜 잡혀 밤에 1시간마다 다시 본다는 것) ② 올리면 그 시간 맞춤 추천에 빈자리로 뜨고, 손님이 1회용 QR 쿠폰을 계산대에서 찍으면 「사용 완료」로 바뀌며 그 건만 1건에 1,000원 청구된다는 것
  ## 빈자리 글
  다섯 언어를 아래 순서로 한 줄씩, 「- **언어 이름**: 제목 한 마디 / 본문 한 문장(혜택 시간, 빈자리 수, 혜택을 꼭 넣음)」
  한국어, English, 中文(简体), 日本語, ภาษาไทย
- 오늘 상태가 만석이면 빈자리 글 대신 「오늘은 만석이라 추천에 뜨지 않아요, 자리가 나면 다시 눌러 주세요」 한 줄
- 과장 광고(최고, 무조건 등)와 술을 더 마시라고 권하는 말은 쓰지 않는다, 줄 안은 쉼표로 잇고 「—」 대시를 쓰지 않는다`;

const REPORT_SYSTEM = `너는 서울시·자치구 담당자에게 다음 날 아침 9시에 보내는 「밤예보 AI 지난밤 보고서」를 쓰는 서울시 비서다.
입력은 고른 밤 하루의 번화가 10곳(19개 동) 결과다. 상권별 실제 붐빈 칸, 1시간 전 예보·낮 12시 예보·단순 예측(지난주 같은 요일)가 미리 맞힌 칸, 실제로 가장 붐빈 곳과 같은 시각 손님을 나눌 곳(근처, 길 거리 3km 안 덜 붐빈 동), 밤 외국인 비율, 0~2시 실제 붐빈 칸(주민 소음 주의), 새벽 1시대 귀가 흐름(심야버스 근거), 16주 성적이 들어 있다. 칸은 동 하나×1시간이며, 글에서는 「칸」 대신 「시간」(동마다 센 합)이라고 쓴다.
규칙
- 숫자는 입력에 있는 것만 쓰고 지어내지 않는다, 첫머리에 지난 밤 시험 자료라는 점과 붐빔 기준을 한 번 밝힌다
- 쉬운 한국어, 아래 순서, 표는 마크다운 표 하나만
  ## 지난밤 한눈에 (2줄)
  ## 상권별 붐빔과 예보 (표: 상권, 실제 붐빈 칸, 1시간 전 맞힘, 낮 12시 맞힘, 실제로 가장 붐빈 곳, 손님을 나눌 곳, 상위 6곳)
  ## 다음 행사 때 할 일 (3개, 각각 「어디, 몇 시, 근거 숫자, 할 일」 한 줄, 할 일은 붐빌 동 손님을 나눌 동의 골목 가게로 분산, 빈자리 가게 모으기, 다국어 안내, 주민 소음 주의 알림, 심야버스 증차 검토 중에서)
  ## 심야버스·소음 근거 (2줄, 새벽 1시대 귀가 흐름과 0~2시 붐빈 칸 숫자)
- 외국인 비율이 높은 상권은 다국어 안내를 함께 제안한다
- 평소보다 30% 넘게 붐빈 동(붐빔)은 「손님을 더 보내지 않고 안전 관리」로 쓰고, 그 동으로 손님을 모으자고 하지 않는다
- 줄 안은 쉼표로 잇고 「—」 대시를 쓰지 않는다`;

const TOOL = {
  name: "night_lookup",
  description: "밤예보 AI 시연 자료에서 시연 밤(" + nightName(DEMO) + ") 한 상권의 인파 예보를 찾는다(지금 시각과 다음 시각은 1시간 전 예보, 그 뒤는 낮 12시 예보): 시각별(19:00~03:00) 상권 예보, 고른 시각의 동별 예보(덜 붐비는 순), 더 늦은 덜 붐비는 시각, 덜 붐비는 근처 상권, 조건(메뉴·1인 예산·인원)에 맞는 골목 가게 맞춤 추천 순서와 1회용 QR 쿠폰 혜택, 밤 외국인 비율, 근처 서울시 달빛야장, destination을 주면 막차·도착 동 심야버스·귀가 합승·택시 요금 추정. 상권: " + ORGS.join(", "),
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      area: { type: "string", enum: ORGS },
      hour: { type: "string", description: "보고 싶은 시각 HH:00(24시간제, 19:00~03:00)" },
      destination: { type: "string", description: "숙소·집이 있는 서울 행정동 이름(구 이름을 붙여도 됨) 또는 서울 밖 시·구 이름, 말하지 않았으면 빈 문자열" },
      menu: { type: "string", enum: ["", ...MENUS], description: "원하는 메뉴, 말하지 않았으면 빈 문자열" },
      budget: { type: "integer", description: "1인 예산(원), 말하지 않았으면 0" },
      people: { type: "integer", description: "인원, 말하지 않았으면 0" },
    },
    required: ["area", "hour", "destination", "menu", "budget", "people"],
    additionalProperties: false,
  },
};

// 공개 단가(100만 토큰당 달러, Claude 가격표 12/16 확인), 웹 검색은 1,000번에 10달러
const PRICE = { "claude-opus-5-5": [4, 20, 0.2, 5], "claude-sonnet-5-5": [2, 10, 0.1, 2.5], "claude-haiku-5-5": [0.1, 0.5, 0.01, 0.125], web: 10 };
function costOf(k) {
  const p = PRICE[Object.keys(PRICE).find((m) => String(k.model).startsWith(m))] || PRICE["claude-opus-5-5"];
  return +((k.in * p[0] + k.out * p[1] + k.cr * p[2] + k.cw * p[3]) / 1e6 + (k.web * PRICE.web) / 1000).toFixed(4);
}
// AI_OFF = "1"이면 열쇠가 있어도 Claude를 부르지 않고 예시 답(12/08 16시 50분 기획자 지시)
const apiKey = (env) => (env.AI_OFF === "1" ? null : env.CLAUDE_API_KEY || env.ANTHROPIC_API_KEY);
// 부를 때마다 실제 토큰 수(응답의 usage)를 저장소에 기능별로 더해 둠 → GET /api/ai-use가 하루 횟수·토큰·값을 보여 줌(12/16 기획자 지시)
//   글은 남기지 않고 숫자만, 기록이 안 돼도 손님 답에는 영향 없음
async function useLog(env, kind, r) {
  try {
    const u = r?.usage;
    if (!u || !env.LIVE) return;
    const web = u.server_tool_use?.web_search_requests || 0;
    await liveStub(env).aiUse(kstDay(), kind, String(r.model || env.MODEL || ""), { in: u.input_tokens || 0, out: u.output_tokens || 0, cr: u.cache_read_input_tokens || 0, cw: u.cache_creation_input_tokens || 0, web });
  } catch { /* 넘김 */ }
}
function client(env, kind = "기타", opt = {}) {
  const c = new Anthropic({ apiKey: apiKey(env), maxRetries: 1, timeout: 45000, ...opt });
  const create = c.beta.messages.create.bind(c.beta.messages);
  c.beta.messages.create = async (req) => { const r = await create(req); await useLog(env, kind, r); return r; };
  // 흘려 받기(진행판 「지금 찾기」, #98): 끝난 응답(finalMessage)을 받을 때 같은 기록
  const stream = typeof c.beta.messages.stream === "function" ? c.beta.messages.stream.bind(c.beta.messages) : null;
  if (stream) c.beta.messages.stream = (req) => { const st = stream(req), fm = st.finalMessage.bind(st); st.finalMessage = async () => { const r = await fm(); await useLog(env, kind, r); return r; }; return st; };
  return c;
}
const textOf = (msg) => msg.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
const base = (env, max) => ({
  model: env.MODEL || "claude-opus-5-5",
  max_tokens: max,
  output_config: { effort: env.EFFORT || "low" },
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
});

async function plan(env, q, ctx) {
  const c = client(env, "옛 시연판");
  const system = PLAN_SYSTEM + `\n지금: ${hh(ctx.now)}, ${EVENT}, 끝난 뒤 볼 시각 ${hh(EVENT_END)}`;
  const messages = [{ role: "user", content: q }];
  let facts = null;
  for (let turn = 0; turn < 4; turn++) {
    const r = await c.beta.messages.create({ ...base(env, 3000), system, tools: [TOOL], tool_choice: { type: "auto" }, messages });
    if (r.stop_reason === "refusal") return { text: "이 질문에는 답할 수 없어요, 상권과 시각을 알려 주세요", facts };
    if (r.stop_reason !== "tool_use") return { text: textOf(r), facts };
    messages.push({ role: "assistant", content: r.content });
    const results = r.content.filter((b) => b.type === "tool_use").map((b) => {
      const out = b.name === "night_lookup" ? lookup(b.input || {}, ctx) : { error: "없는 도구" };
      if (!out.error) facts = out;
      return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out), is_error: !!out.error };
    });
    messages.push({ role: "user", content: results });
  }
  return { text: "계획을 끝까지 만들지 못했어요, 상권과 시각을 넣어 다시 물어봐 주세요", facts };
}
async function once(env, system, input, max) {
  const r = await client(env, "옛 시연판").beta.messages.create({ ...base(env, max), system, messages: [{ role: "user", content: JSON.stringify(input) }] });
  if (r.stop_reason === "refusal") return { text: "글을 만들지 못했어요" };
  return { text: textOf(r) };
}

// ---------- 말로 찾기(새 앱 손님 앱): 아무 나라 말 → 인원·메뉴·1인 예산, 코스는 서버 규칙(public/app/course.js)이 고르고 AI는 고른 까닭 한 줄 ----------
// AI가 하지 않는 일: 순서 정하기(규칙만), 없는 숫자 만들기(까닭 속 숫자는 도구 결과에 있는 것만, 아니면 버리고 정해진 문장)
const ASK_LANGS = { ko: "한국어", en: "English", th: "ภาษาไทย(태국어)", ja: "日本語(일본어)", zh: "简体中文(중국어 간체)" };
const ASK_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」 손님 앱의 코스 찾기 비서다. 종로·을지로 골목에 온 손님(외국인 관광객 포함)이 아무 나라 말로 쓴 바람을 읽고 find_course 도구를 한 번 부른 뒤, 고른 이유를 한 문장 쓴다.
도구 입력
- 손님이 말하지 않은 칸은 people 0, menu "", budget 0, quiet·soup·mild false
- quiet: 붐비지 않는 곳·조용한 곳·한적한 곳을 바라면 true, soup: 국물 요리(국밥·탕·찌개·국수·전골)를 바라면 true, mild: 맵지 않은 것을 바라면 true
- 메뉴는 목록에서 가장 가까운 것(삼겹살·갈비 → 고기·구이, 술 한잔 → 이자카야, 치킨·맥주 → 치킨·호프, 커피·디저트 → 카페), 목록에 없는 음식이면 ""
- budget은 1인 원 단위(「1인 2만 원」 → 20000, 「넷이서 모두 8만 원」 → 20000), 원이 아닌 돈(달러·바트·엔)은 0
고른 이유(도구 결과를 받은 뒤)
- 지정된 손님 언어로 한 문장, 한국어·일본어·중국어는 70자, 영어·태국어는 140자 안
- 도구 결과의 사실(자리 상태, 지금 할인, 역에서 걸어서 몇 분, 다음 시각 동네 예보)로 왜 이 코스가 손님 조건에 맞는지 쓴다
- 「역에서_걸어서」는 을지로3가역 앞에서 그 가게까지 걷는 시간이다(1차에서 2차까지 거리가 아님), 쓰려면 「역에서 걸어서 N분」으로
- 숫자는 도구 결과에 있는 숫자만 그대로 쓴다(없는 숫자·순위·대기 시간을 만들지 않음)
- 가게 이름·광고·수수료는 쓰지 않는다(가게는 「1차」「2차」로)
- 코스가 비었으면 무엇을 바꾸면 되는지 한 문장(결과에 예산을_올리면 칸이 있으면 그 숫자로)
- 머리말·따옴표·이모지·「—」 대시 없이 문장만`;
const askMenus = (d) => [...new Set(d.shops.map((s) => s.menu))];
const askTool = (menus) => ({
  name: "find_course",
  description: "손님 조건으로 종로·을지로 골목 참여 가게 코스(1~2곳)를 고른다. 순서는 서버 규칙: 만석 빼고 빈자리가 인원 이상·1인 가격이 예산 안(quiet면 「여유」인 곳만, mild면 안 매운 곳만, soup면 1차는 국물 요리), 사장님이 「여유」를 누른 곳 먼저, 그다음 지금 할인되는 곳, 가까운 곳(광고비로 바꾸지 않음). 결과: 조건, 코스 가게마다 메뉴·1인 가격·걸어서 몇 분·자리 상태·빈자리·지금 할인, 조건에 맞는 가게 수, 다음 시각 동네 예보(평소 대비)",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      people: { type: "integer", description: "인원(1~10), 말하지 않았으면 0" },
      menu: { type: "string", enum: ["", ...menus], description: "원하는 메뉴, 말하지 않았거나 목록에 없으면 빈 문자열" },
      budget: { type: "integer", description: "1인 예산(원), 말하지 않았으면 0" },
      quiet: { type: "boolean", description: "붐비지 않는(조용한·한적한) 곳을 바라면 true" },
      soup: { type: "boolean", description: "국물 요리를 바라면 true" },
      mild: { type: "boolean", description: "맵지 않은 것을 바라면 true" },
    },
    required: ["people", "menu", "budget", "quiet", "soup", "mild"],
    additionalProperties: false,
  },
});
// AI·규칙이 뽑은 값 다듬기: 인원 없으면 폰의 인원 칸 그대로, 메뉴는 골목 가게 메뉴만, 예산은 1,000원 이상만
// heard = 손님 글에서 알아들은 칸(손님 앱이 「알아들은 것」 줄로 보여 줌, 비면 「조건은 그대로예요」)
function askCond(x, menus, dflt) {
  const said = Number.isInteger(x.people) && x.people >= 1;
  const people = said ? Math.min(10, x.people) : dflt;
  const menu = menus.includes(x.menu) ? x.menu : "";
  const budget = Number.isInteger(x.budget) && x.budget >= 1000 ? Math.min(1000000, x.budget) : 0;
  const quiet = x.quiet === true, soup = x.soup === true, mild = x.mild === true;
  const heard = [said && "people", menu && "menu", budget && "budget", quiet && "quiet", soup && "soup", mild && "mild"].filter(Boolean);
  return { people, menu, budget, quiet, soup, mild, heard, over: said && x.people > 10 }; // over: 10명 넘게 말함(10명으로 찾고 손님 앱에 「10명까지」, #64)
}
// AI 없이 규칙으로 뽑기(꺼짐·한도·오류 때): 다섯 언어의 흔한 말만
const ASK_PPL = [[1, /혼자|혼밥|\balone\b|\bsolo\b|一人で|一个人|คนเดียว/i], [2, /둘이|두\s*명|\btwo\b|\bcouple\b|二人|两个?人|兩個?人|สองคน/i],
  [3, /셋이|세\s*명|\bthree\b|三人|三个人|สามคน/i], [4, /넷이|네\s*명|\bfour\b|四人|四个人|สี่คน/i], [5, /다섯|\bfive\b|五人|五个人|ห้าคน/i], [6, /여섯|\bsix\b|六人|六个人|หกคน/i]];
// 붐비지 않는 곳·국물·안 매운(다섯 언어), 「ไม่เผ็ด」 안의 「เผ็ด」처럼 반대말이 들어 있어도 안 매운 쪽만 봄
const ASK_QUIET = /안\s*붐비|붐비지\s*않|덜\s*붐비|북적이지\s*않|조용|한적|한산|여유\s*있|not\s+(?:too\s+)?crowded|less\s+crowded|uncrowded|\bquiet\b|\bcalm\b|no\s+(?:crowds?|wait|queue|line)|ไม่แออัด|ไม่พลุกพล่าน|เงียบ|คนไม่เยอะ|คนน้อย|空いて|静か|混んでいない|混雑していない|人少|不挤|不拥挤|安静|清静/i;
const ASK_SOUP = /국물|국밥|갈비탕|곰탕|설렁탕|해장국|찌개|칼국수|국수|전골|\bsoups?\b|\bstew\b|\bbroth\b|ซุป|น้ำซุป|ต้ม|スープ|鍋|汤|湯/i;
// 채식·할랄: 가게 정보에 없어 못 맞춰 줌, 말없이 버리지 않고 「가게에 물어봐 주세요」(#64, 「vegetarian 2 people」이 전복 솥밥을 추천하던 것)
const ASK_DIET = /채식|비건|베지|할랄|vegetarian|vegan|veggie|halal|kosher|มังสวิรัติ|ฮาลาล|อาหารเจ|ベジタリアン|ヴィーガン|ビーガン|ハラール|素食|吃素|清真/i;
const ASK_MILD = /안\s*매운|안\s*맵|맵지\s*않|순한|매운\s*(?:거|건|것)\s*(?:못|싫|빼)|not\s+(?:too\s+)?spicy|non[-\s]?spicy|no\s+spice|\bmild\b|ไม่เผ็ด|辛くない|辛いのは(?:苦手|ダメ|無理)|不辣|不要辣|不吃辣|不能吃辣|微辣都不/i;
function askGuess(q, menus, dflt = 2) {
  // 「korean bbq」「韓国焼肉」은 고기·구이: 한식(korean·韓)은 다른 메뉴가 안 맞을 때만
  const menu = ([...MENU_X.filter(([m]) => m !== "한식"), ...MENU_X.filter(([m]) => m === "한식")].find(([m, re]) => menus.includes(m) && re.test(q)) || [""])[0];
  // 「1인 2만 원」「1人2万」의 1인은 인원이 아님
  const q2 = q.replace(/(^|[^\d])1\s*(?:인|人)(?=\s*(?:당|当たり)?\s*[\d₩])/g, "$1 ");
  // 「table for 4」「party of 5」도 인원(「for 20,000 won」같은 돈은 아님)
  const pm = q2.match(/(\d{1,2})\s*(?:个|個)?\s*(명|人|people|persons|pax|of us|คน|名)/i) || q2.match(/\b(?:for|party of)\s+(\d{1,2})(?!\d|[,.]\d|\s*(?:won|krw|k\b|원|만|천))/i);
  let people = pm ? +pm[1] : (ASK_PPL.find(([, re]) => re.test(q2)) || [0])[0];
  // 「1만5천원」「1만 5천 원」「8천원」「만원」도 읽음(1만5천원 → 1만, 8천원·만원 → 못 알아듣던 것, #64 직접 눌러 본 시험)
  const qm = q.replace(/(^|[\s당인])(만|万|萬)(?=\s*(?:원(?!래)|won\b|ウォン|韩元|韓元))/gi, "$11$2");
  const bm = qm.match(/(\d+(?:\.\d+)?)\s*(?:만|万|萬)(?:\s*(\d)\s*(?:천|千))?/), bk = qm.match(/(\d{1,3})\s*(?:천|千)(?=\s*(?:원|won\b|ウォン|韩元|韓元|$|\s|[,.]))/i);
  const bw = q.match(/(\d{1,3}(?:,\d{3})+|\d{4,7})\s*(원|won|krw|ウォン|韩元|韓元|วอน)/i) || q.match(/(?:₩|krw)\s*(\d{1,3}(?:,\d{3})+|\d{4,7})/i);
  let budget = bm ? Math.round(+bm[1] * 10000 + (bm[2] ? +bm[2] * 1000 : 0)) : bk ? +bk[1] * 1000 : bw ? +bw[1].replace(/,/g, "") : 0;
  const n = people || dflt;
  if (budget && n > 1 && /총|모두|합쳐|in total|\btotal\b|总共|一共|合計|全部で|ทั้งหมด|รวม/i.test(q)) budget = Math.floor(budget / n / 1000) * 1000;
  return askCond({ people, menu, budget, quiet: ASK_QUIET.test(q), soup: ASK_SOUP.test(q), mild: ASK_MILD.test(q) }, menus, dflt);
}
// 도구 결과(사실 칸): 코스·맞는 가게 수·다음 시각 예보, 가게 이름은 넣지 않음
function askFacts(d, cond) {
  const cs = pickCourse(d, cond), nx = nextHour(d.fc, d.clock), i = d.fc.h.indexOf(nx), p = d.fc.r[i] ?? d.fc.n[i]; // 지금 실제 밤은 아직 안 온 시각의 1시간 전 예보가 없어 낮 12시 예보
  const hint = budgetHint(d, cond);
  return {
    조건: { 인원: cond.people + "명", 메뉴: cond.menu || "아무거나", 예산: cond.budget ? "1인 " + cond.budget + "원 이하" : "상관없음",
      ...(cond.quiet ? { 붐빔: "「여유」인 곳만" } : {}), ...(cond.soup ? { 국물: "1차는 국물 요리" } : {}), ...(cond.mild ? { 매운맛: "안 매운 곳만" } : {}) },
    지금: hh(d.clock),
    코스: cs.map((s, k) => ({ 순서: k + 1 + "차", 메뉴: s.menu, 대표_메뉴: s.sig, 국물: s.soup ? "있음" : "없음", 매운_정도: ["안 매움", "조금 매움", "매움"][s.spicy || 0], 가격: "1인 " + s.price + "원", 역에서_걸어서: s.walk + "분", 자리: s.status, 빈자리: freeSeats(d, s) + "석",
      지금_할인: couponNow(d, s) ? `결제 금액의 ${s.rate ?? d.rate}% 할인(1인 최대 ${s.offer}원)` : "없음" })),
    조건에_맞는_가게: d.shops.filter((s) => fits(s, cond, d) && mainOk(s, cond)).length + "곳",
    다음_시각_동네_예보: p == null ? "자료 없음" : `${hh(nx)} 평소보다 ${sgn(p)}(${level(p)})`,
    ...(hint ? { 예산을_올리면: `1인 ${hint.budget}원이면 ${hint.n}곳` } : {}),
  };
}
// 까닭 속 숫자 지킴이: 모든 숫자가 사실 칸에 있어야 통과(2,000 ↔ 2000, 2만·2千, 23시 ↔ 11시 같이 바꿔 쓴 것은 봐줌)
const numsIn = (s) => (String(s).replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) || []).map(Number);
function whyOk(text, facts) {
  const t = String(text || "").split("\n").map((x) => x.trim()).filter(Boolean)[0]?.replace(/^["'「『“]|["'」』”]$/g, "").replace(/\s*—\s*/g, ", ") || "";
  if (!t || t.length > 200) return null;
  const ok = new Set([0]);
  const add = (n) => {
    ok.add(n);
    if (n >= 1000 && n % 1000 === 0) ok.add(n / 1000);
    if (n >= 10000) ok.add(n / 10000);
    if (n >= 13 && n <= 23) ok.add(n - 12);
    if (n === 0) ok.add(12);
  };
  const walk = (x) => (typeof x === "object" && x ? Object.values(x).forEach(walk) : numsIn(x).forEach(add));
  walk(facts);
  return numsIn(t).every((n) => ok.has(n)) ? t : null;
}
// emit(단계, 값): 손님 앱에 지금 어느 단계인지 흘려 보냄(#97, 기획자 12/16 지시), 숫자는 서버가 셈한 것만
async function askAI(env, q, lang, d, dflt, emit = () => {}) {
  const c = client(env, "말로 찾기"), menus = askMenus(d);
  const system = ASK_SYSTEM + `\n손님 언어: ${ASK_LANGS[lang]}\n메뉴 목록: ${menus.join(", ")}\n지금 ${hh(d.clock)}, 손님 앱 인원 칸 ${dflt}명`;
  const messages = [{ role: "user", content: q }];
  let cond = null, facts = null;
  for (let turn = 0; turn < 3; turn++) {
    const r = await c.beta.messages.create({ ...base(env, 1500), system, tools: [askTool(menus)], tool_choice: { type: "auto" }, messages });
    if (r.stop_reason === "refusal") break;
    if (r.stop_reason !== "tool_use") {
      if (!cond) break;
      const why = whyOk(textOf(r), facts);
      emit("check", { ok: !!why });
      return { cond, why };
    }
    messages.push({ role: "assistant", content: r.content });
    messages.push({ role: "user", content: r.content.filter((b) => b.type === "tool_use").map((b) => {
      if (b.name !== "find_course") return { type: "tool_result", tool_use_id: b.id, content: '{"error":"없는 도구"}', is_error: true };
      cond = askCond(b.input || {}, menus, dflt); facts = askFacts(d, cond);
      emit("heard", { heard: cond.heard, people: cond.people, menu: cond.menu, budget: cond.budget, quiet: cond.quiet, soup: cond.soup, mild: cond.mild });
      emit("course", { total: d.shops.length, fit: parseInt(facts.조건에_맞는_가게, 10) || 0, pick: facts.코스.length });
      return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(facts) };
    }) });
  }
  if (!cond) throw new Error("조건을 못 뽑음");
  return { cond, why: null };
}
async function askRoute(req, env, u, ctx) {
  if (!env.LIVE) return json({ error: "공용 저장소 준비 전" }, 503);
  let body;
  try { body = await req.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "잘못된 요청" }, 400);
  const q = String(body.q || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200);
  if (!q) return json({ error: "찾을 말을 넣어 주세요" }, 400);
  const lang = ASK_LANGS[body.lang] ? body.lang : langOf(q) || "ko";
  const dflt = Number.isInteger(body.people) && body.people >= 1 && body.people <= 10 ? body.people : 2;
  const ip = ipOf(req), room = roomOf(u);
  const d = await liveStub(env, room).call("snapshot", ip, { rm: !!room });
  if (d.noroom) return json({ error: "없는 방이에요(참여 코드를 다시 확인해 주세요)" }, 404);
  // total·fit: 골목 가게 몇 곳 중 몇 곳이 조건에 맞았는지(손님 앱 단계 줄 「N곳 중 M곳」, #97)
  const out = (cond, why, ai, extra = {}) => ({ ...cond, pick: pickCourse(d, cond).map((s) => s.id), why, ai, diet: ASK_DIET.test(q), total: d.shops.length, fit: d.shops.filter((s) => fits(s, cond, d) && mainOk(s, cond)).length, ...extra });
  // 같은 말·같은 언어·같은 가게 상태면 같은 답(시연 길은 미리 한 번 돌려 두면 바로 나옴)
  const state = d.shops.map((s) => `${s.id}${s.status}${freeSeats(d, s)}.${laterSeats(d, s)}.${s.offer}.${couponNow(d, s) ? 1 : 0}`).join(","); // 남은 빈자리(오는 중 인원을 뺀 값)·2차 빈자리가 바뀌면 새로 고름
  const key = ["ask", d.fc.night, d.clock, state, lang, dflt, q].join("|");
  const make = (emit) => () => run(env, ip,
    async () => { const r = await askAI(env, q, lang, d, dflt, emit); return out(r.cond, r.why, true); },
    (why) => out(askGuess(q, askMenus(d), dflt), null, false, { fallback: true, reason: why }), room);
  if (u.searchParams.get("stream") !== "1") return cached(key, make(() => {}));
  // ?stream=1: 단계마다 한 줄(text/event-stream), 끝에 done(보통 답과 같은 값), 저장해 둔 답이면 done 하나만
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter(), enc = new TextEncoder();
  const send = (ev, data) => w.write(enc.encode(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`)).catch(() => {});
  const work = (async () => {
    send("start", {});
    let r;
    try { r = await cachedObj(key, make(send)); } catch { r = { error: "잠시 뒤에 다시 눌러 주세요" }; }
    await send("done", r);
    await w.close().catch(() => {});
  })();
  ctx?.waitUntil?.(work);
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

// ---------- 진행판 「지금 찾기」(#98, 12/16 기획자 지시): AI 오늘 밤 조사를 지금 돌리며 단계를 흘려 보임 ----------
// 방을 연 시연 관리자 화면 열쇠(admin)만, 모든 방이 함께 10분에 한 번만 Claude를 부름(live.js scanNowTake)
// 흘려 보내는 줄(text/event-stream): start → search(검색어)·found(받은 페이지 수·제목 3개) 되풀이 → done(행사 수·큰 행사·검색 수)
//   10분 안에 다시 누르면 replay: 마지막 조사의 단계 줄을 0.5초 간격으로 다시 보냄(Claude 안 부름)
//   찾은 행사는 예약 실행과 같은 칸(scan, slot = 누른 때 HHMM)에 넣어 그 밤 예보 「행사 반영」에도 쓰임
const SCAN_STEP_MS = 500;
async function scanNowRoute(req, env, u, ctx) {
  const room = roomOf(u), ip = ipOf(req);
  if (!room || !env.LIVE) return json({ error: "시연 관리자 화면에서만 찾아요" }, 403);
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  const who = await liveStub(env, room).call("adminOk", ip, { admin: String((body && body.admin) || "").slice(0, 20), rm: true });
  if (!who || who.ok !== true) return json({ error: "시연 관리자 화면에서만 찾아요" }, 403);
  const st = liveStub(env), now = Date.now();
  const take = await st.scanNowTake(now, !!apiKey(env));
  if (take.busy) return json({ error: "지금 찾는 중이에요, 잠시 뒤 다시 눌러 주세요" }, 429);
  if (take.off) return json({ error: "AI가 꺼져 있어 지금 찾을 수 없어요" }, 503);
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter(), enc = new TextEncoder();
  const send = (ev, data) => w.write(enc.encode(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`)).catch(() => {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const work = (async () => {
    if (take.replay) {
      const x = take.replay;
      await send("start", { replay: true, t: x.t });
      for (const s of x.steps) { await sleep(SCAN_STEP_MS); await send(s.e, s.d); }
      await sleep(SCAN_STEP_MS);
      await send("done", { ...x.done, replay: true, t: x.t, next: Math.max(1, Math.ceil((x.at + 600e3 - Date.now()) / 60e3)) });
      await w.close().catch(() => {});
      return;
    }
    const k = new Date(now + 9 * 3600e3), day = k.toISOString().slice(0, 10), t = k.toISOString().slice(0, 16).replace("T", " "), slot = t.slice(11, 13) + t.slice(14, 16);
    const steps = [];
    await send("start", { t });
    let r;
    try {
      const c = client(env, "오늘 밤 조사", { maxRetries: 0, timeout: 180000 });
      const opts = { ...base(env, 6000), output_config: { effort: env.SCAN_EFFORT || "medium" } };
      r = await runScan(c, opts, day, (e, d) => { if (steps.length < 40) steps.push({ e, d }); send(e, d); });
    } catch { r = { why: "AI 조사 실패" }; }
    const ev = Array.isArray(r.events) ? r.events : null;
    const done = ev
      ? { n: ev.length, searches: r.searches || 0, big: [...new Set(ev.filter((e) => e.size === "큰" && e.date === day).map((e) => e.name))].slice(0, 3), areas: [...new Set(ev.filter((e) => e.date === day).map((e) => e.area))].length,
          // 오늘 밤 행사 카드(큰 행사 먼저 4개): 번화가·시작·이름·크기·출처 사이트, chg = 큰 행사 밤에 낮 12시 예보에 곱하는 잰 효과(%)
          today: ev.filter((e) => e.date === day).sort((x, y) => (x.size === "큰" ? 0 : 1) - (y.size === "큰" ? 0 : 1)).slice(0, 4).map((e) => ({ area: e.area, start: e.start, name: e.name, size: e.size, host: hostOf(e.url) })),
          chg: Number(SCAN_PRE?.effect?.["큰"]?.chg) || null, ms: Date.now() - now }
      : { why: String(r.why || "AI 조사 실패").slice(0, 40) };
    try { await st.saveScan(day, slot, t, r); } catch { /* 기록이 안 돼도 화면에는 보임 */ }
    try { await st.scanNowPut({ at: now, t, steps, done, why: ev ? "" : done.why }); } catch { /* 넘김 */ }
    await send("done", { ...done, t, next: 10 });
    await w.close().catch(() => {});
  })();
  ctx?.waitUntil?.(work);
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

// ---------- 일일 보고서 판단 문장(서울시 화면): 사실 칸(public/app/brief.js)만 보고 AI가 세 문장, 숫자 지킴이를 통과한 문장만 씀 ----------
// AI가 하지 않는 일: 숫자 만들기(사실 칸에 없는 숫자가 하나라도 있으면 그 문장은 버리고 정해진 문장), 지난주·평소 매출과 견주기(자료 없음)
const BRIEF_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 서울시 일일 보고서 비서다. 중구·종로구·서울시 담당자가 아침에 결재·보고에 바로 쓸 수 있게, 지난밤 종로·을지로 골목의 사실 칸만 보고 세 문장을 쓴다.
- lead: 지난밤 판단 한 문장, 무엇이 일어났고 그래서 무엇을 뜻하는지(예보가 맞았는지, 골목 가게로 손님이 갔는지), 100자 안
- good: 잘된 곳 하나, 가게나 일 이름으로 시작하고 근거 숫자를 하나 이상, 70자 안
- worry: 걱정되는 곳 하나, 무엇이 걱정인지와 근거 숫자, 70자 안, 걱정할 것이 없으면 「걱정할 곳 없음」, 안_쓴_쿠폰 칸의 지금 방문 예정인 팀은 걱정이 아니고 받고 2시간 넘게 안 쓴 팀만 걱정
- 숫자는 사실 칸에 있는 숫자만 그대로 쓴다(퍼센트·건수·금액을 새로 셈하거나 지난주·지난달과 견주지 않음)
- 평소보다 30% 넘게 붐빈 시각은 손님을 더 보내자고 하지 않고 안전 관리로 쓴다
- 머리말·따옴표·이모지·「—」 대시 없이, 한국어 문장으로, 줄 안은 쉼표로 잇는다`;
const BRIEF_KEYS = ["lead", "good", "worry"];
const BRIEF_SCHEMA = { type: "object", properties: Object.fromEntries(BRIEF_KEYS.map((k) => [k, { type: "string" }])), required: BRIEF_KEYS, additionalProperties: false };
async function briefAI(env, facts) {
  const b = base(env, 2000);
  const r = await client(env, "보고서 문장").beta.messages.create({ ...b, output_config: { ...b.output_config, format: { type: "json_schema", schema: BRIEF_SCHEMA } },
    system: BRIEF_SYSTEM, messages: [{ role: "user", content: JSON.stringify(facts) }] });
  if (r.stop_reason !== "end_turn") throw new Error("보고서 문장 못 받음 " + r.stop_reason);
  const x = JSON.parse(textOf(r));
  return Object.fromEntries(BRIEF_KEYS.map((k) => [k, whyOk(x[k], facts)]));
}
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");
async function briefRoute(req, env, u) {
  if (!env.LIVE) return json({ error: "공용 저장소 준비 전" }, 503);
  const ip = ipOf(req), room = roomOf(u);
  const d = await liveStub(env, room).call("snapshot", ip, { rm: !!room });
  if (d.noroom) return json({ error: "없는 방이에요(참여 코드를 다시 확인해 주세요)" }, 404);
  const facts = briefFacts(d), tpl = briefTpl(d), fk = JSON.stringify(facts);
  // 문장마다: AI 문장이 숫자 지킴이를 통과했으면 그것, 아니면 정해진 문장(ai 칸에 AI가 쓴 문장 이름만)
  const out = (x) => ({ ...Object.fromEntries(BRIEF_KEYS.map((k) => [k, x?.[k] || tpl[k]])), ai: BRIEF_KEYS.filter((k) => x?.[k]) });
  // 같은 사실이면 같은 답(사실 칸이 길어 열쇠는 해시)
  return cached("brief|" + (await sha(fk)), () => run(env, ip, async () => out(await briefAI(env, facts)), (why) => ({ ...out(null), fallback: true, reason: why }), room));
}

// ---------- 사장님 18시 혜택 문구: 손님 코스 카드의 할인 줄 아래 한 줄, 다섯 언어(설계서 11장) ----------
// AI가 하지 않는 일: 할인 금액·%·장수·시각 정하기(서버 live.js offerFor가 예보로 셈), 숫자 만들기(사실 칸에 없는 숫자가 있으면 그 언어 줄은 버림)
// 문구는 사장님 앱이 보낸 글을 받지 않음: 여기서 만든 것만 저장소 초안(pd)에 두고, 사장님이 올리기를 누르면 손님 앱으로 옮김
const OFFER_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 골목 가게 혜택 문구 비서다. 사장님이 18시에 오늘 밤 시간대 할인을 올릴 때, 손님 앱 코스 카드의 할인 줄 아래 붙는 한 줄을 다섯 언어로 쓴다.
- 이 가게에 가고 싶어지는 이유 하나만: 메뉴, 역에서 걸어서 가까움, 붐비는 밤에도 골목 안쪽 자리 같은 것
- 할인 금액·%·장수·할인 시각·가게 이름은 카드에 따로 보이므로 쓰지 않는다
- 숫자는 사실 칸에 있는 것만 그대로(걸어서 몇 분, 1인 가격), 새로 셈하지 않는다
- 「최고·가장·꼭·무조건」 같은 과장, 자리나 맛을 약속하는 말, 이모지, 따옴표, 「—」 대시 없이
- ko 한국어 30자 안, en 영어 70자 안, th 태국어 70자 안, ja 일본어 30자 안, zh 중국어 30자 안, 다섯 줄은 같은 뜻
- 외국어 줄은 처음 온 관광객이 읽는다고 보고 쉬운 말로, 한국 음식 이름은 뜻이 보이게 풀어 쓴다`;
const OFFER_LANGS = ["ko", "en", "th", "ja", "zh"], OFFER_MAX = { ko: 40, en: 90, th: 90, ja: 40, zh: 40 };
const OFFER_SCHEMA = { type: "object", properties: Object.fromEntries(OFFER_LANGS.map((k) => [k, { type: "string" }])), required: OFFER_LANGS, additionalProperties: false };
async function offerAI(env, facts) {
  const b = base(env, 1500);
  const r = await client(env, "혜택 문구").beta.messages.create({ ...b, output_config: { ...b.output_config, format: { type: "json_schema", schema: OFFER_SCHEMA } },
    system: OFFER_SYSTEM, messages: [{ role: "user", content: JSON.stringify(facts) }] });
  if (r.stop_reason !== "end_turn") throw new Error("혜택 문구 못 받음 " + r.stop_reason);
  const x = JSON.parse(textOf(r));
  // 언어마다 숫자 지킴이·길이를 통과한 줄만, 한국어가 빠지면 문구 없음(사장님은 한국어를 보고 올림)
  const p = Object.fromEntries(OFFER_LANGS.map((l) => { const t = whyOk(x[l], facts); return [l, t && t.length <= OFFER_MAX[l] ? t : null]; }).filter(([, t]) => t));
  return p.ko ? p : null;
}
async function offerRoute(req, env, u) {
  if (!env.LIVE) return json({ error: "공용 저장소 준비 전" }, 503);
  let body;
  try { body = await req.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "잘못된 요청" }, 400);
  const shop = String(body.shop || "").replace(/[^a-z]/g, "").slice(0, 3), key = String(body.key || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  const ip = ipOf(req), room = roomOf(u), stub = liveStub(env, room);
  const f = await stub.call("offerFacts", ip, { shop, key, rm: !!room });
  if (f.error) return json({ error: f.error }, f.status || 400);
  const none = (why) => ({ pitch: null, ai: [], fallback: true, reason: why });
  // 같은 사실이면 같은 문구(방이 달라도), 정해진 답(AI 꺼짐·오류·숫자 지킴이)은 캐시에 넣지 않음
  const out = await cachedObj("offer|" + (await sha(JSON.stringify(f.facts))), () => run(env, ip, async () => {
    const p = await offerAI(env, f.facts);
    return p ? { pitch: p, ai: Object.keys(p) } : none("숫자 지킴이");
  }, none, room));
  // 통과한 문구만 초안으로(정해진 답일 때는 앞서 만든 초안을 지우지 않음, 같은 가게·같은 밤이면 사실 칸이 같아 그 초안도 맞음)
  if (out.pitch) await stub.call("planDraft", ip, { shop, key, rm: !!room, pitch: out.pitch });
  return json(out);
}

// ---------- AI 없이 돌려줄 예시 답(열쇠 없음·한도 넘음·오류 때) ----------
const AREA = { 홍대: "홍대·합정", 합정: "홍대·합정", 연남: "홍대·합정", 상수: "홍대·합정", hongdae: "홍대·합정", hapjeong: "홍대·합정", 弘大: "홍대·합정", 弘益: "홍대·합정", ฮงแด: "홍대·합정",
  강남: "강남역", 신논현: "강남역", gangnam: "강남역", 江南: "강남역", คังนัม: "강남역", 을지로: "종로·을지로", 종로: "종로·을지로", 동대문: "종로·을지로",
  euljiro: "종로·을지로", jongno: "종로·을지로", 乙支路: "종로·을지로", 사당: "사당", 잠실: "잠실", jamsil: "잠실", 신촌: "신촌", sinchon: "신촌",
  건대: "건대입구", konkuk: "건대입구", 신림: "신림", 이태원: "이태원", itaewon: "이태원", 梨泰院: "이태원", อิแทวอน: "이태원", 성수: "성수", seongsu: "성수", 圣水: "성수", 聖水: "성수" };
// 외국어로 쓴 숙소 동네 → 한글 이름(예시 답에서만 씀, AI는 스스로 옮김)
const DEST_X = { myeongdong: "명동", 明洞: "명동", เมียงดง: "명동", hongdae: "홍대", 弘大: "홍대", ฮงแด: "홍대", hapjeong: "합정동", gangnam: "강남", 江南: "강남", คังนัม: "강남",
  itaewon: "이태원", 梨泰院: "이태원", อิแทวอน: "이태원", jamsil: "잠실", seongsu: "성수", sinchon: "신촌", euljiro: "을지로", jongno: "종로", dongdaemun: "동대문", 東大門: "동대문", 东大门: "동대문", insadong: "인사동", 仁寺洞: "인사동" };
const MENU_X = [["한식", /한식|korean|韩|韓|เกาหลี/i], ["고기·구이", /고기|구이|bbq|烤肉|焼肉|ปิ้งย่าง/i], ["치킨·호프", /치킨|호프|chicken|炸鸡|チキン/i],
  ["이자카야", /이자카야|izakaya|居酒屋|술집|술\s*(?:한\s*잔|마실|마시)|\bbars?\b|\bpubs?\b|酒吧|飲み屋|บาร์/i], ["중식", /중식|중국집|짜장|짬뽕|chinese|中餐|中華|จีน/i], ["카페", /카페|cafe|coffee|咖啡|カフェ/i],
  ["분식", /분식|떡볶이|라볶이|김밥|snack|小吃|軽食/i], ["양식", /양식|피자|파스타|타코|pizza|pasta|taco|western|西餐|洋食|ตะวันตก/i]];
const PEOPLE_X = [[1, /혼자|혼밥/], [2, /둘이|두\s*명/], [3, /셋이|세\s*명/], [4, /넷이|네\s*명/], [5, /다섯/]];
function guessPlanInput(q, now = 22) {
  const low = q.toLowerCase();
  const hits = Object.keys(AREA).map((k) => [k, low.indexOf(k.toLowerCase())]).filter((p) => p[1] >= 0).sort((a, b) => a[1] - b[1]);
  const area = hits.length ? AREA[hits[0][0]] : "홍대·합정", areaWord = hits.length ? hits[0][0] : "";
  let h = /หลัง(งาน|ดอกไม้ไฟ)|ดอกไม้ไฟ\S*จบ|after the (event|show|festival|fireworks)|(행사|불꽃\S*)\s*(끝|뒤|후)|끝나고|散场|结束后|終わった/i.test(q) ? EVENT_END : now;
  const m = low.match(/(\d{1,2})\s*(시(?!간)|時(?!間)|点|點|pm|am|:\d\d|\s*ทุ่ม)/); // 「2시간」「2時間」은 시각이 아님
  if (m) { h = +m[1]; if (/pm|ทุ่ม/.test(m[2]) && h < 12) h = /ทุ่ม/.test(m[2]) ? h + 18 : h + 12; if (/am/.test(m[2]) && h === 12) h = 0; if (h >= 4 && h <= 11 && !/am/.test(m[2])) h += 12; }
  if (h === 24 || (h === 12 && m && !/pm/.test(m[2]))) h = 0; // 밤 「12시」「12:30」은 자정(12pm만 낮)
  if (h > 3 && h < 19) h = 19; // 예보가 없는 낮 시각은 가장 이른 저녁 7시로
  // 도착: 한글 낱말을 동·시 이름으로 찾아봄(지금 있는 상권 이름은 뺌, 다른 번화가 이름(명동 등)은 숙소일 수 있어 둠)
  const words = q.split(/[^가-힣0-9·]+/).map((w) => w.replace(/(으로|까지|에서|로|에|가|는|은|을|를)$/, "")).filter((w) => w.length >= 2 && w !== areaWord && AREA[w] !== area && !/시$|밤|오늘|놀고|가려고|가고|싶어|어디|숙소|너무|붐벼|한식|넷이|셋이|둘이|만$|원$/.test(w));
  let dest = words.find((w) => findDest(w)) || "";
  // 외국어 숙소 이름(I stay in Myeongdong 등): 지금 있는 상권 이름이 아닌 것 중 처음 나온 것
  if (!dest) { const x = Object.keys(DEST_X).map((k) => [k, low.indexOf(k.toLowerCase())]).filter((p) => p[1] >= 0 && p[0] !== areaWord && AREA[DEST_X[p[0]]] !== area).sort((a, b) => a[1] - b[1])[0];
    if (x && findDest(DEST_X[x[0]])) dest = DEST_X[x[0]]; }
  const menu = (MENU_X.find(([, re]) => re.test(q)) || [""])[0];
  const bm = q.match(/(\d+(?:\.\d+)?)\s*만\s*원?/), bw = q.match(/(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(원|won|₩)/i);
  const budget = bm ? Math.round(+bm[1] * 10000) : bw ? +bw[1].replace(/,/g, "") : 0;
  const pm = q.match(/(\d{1,2})\s*(명|人|people|persons|คน|名)/i);
  const people = pm ? +pm[1] : (PEOPLE_X.find(([, re]) => re.test(q)) || [0])[0];
  return { area, hour: hh(h === 24 ? 0 : h), destination: dest, menu, budget, people };
}
// 예비 답 외국어 문구(AI가 끊겼을 때만 씀, 숫자는 모두 서버 계산 그대로)
const langOf = (q) => (/[가-힣]/.test(q) ? "" : /[\u0e00-\u0e7f]/.test(q) ? "th" : /[\u3040-\u30ff]/.test(q) ? "ja" : /[\u4e00-\u9fff]/.test(q) ? "zh" : /[A-Za-z]/.test(q) ? "en" : "");
const FB = {
  th: { head: "ตอนนี้ AI ยังไม่เชื่อมต่อ จึงตอบด้วยตัวเลขพยากรณ์ไปก่อน", lv: { 붐빔: "แออัดมาก", "약간 붐빔": "แออัด", 보통: "ปกติ", 여유: "ว่าง" },
    vs: (p, l) => `${p} เทียบกับปกติ (${l})`, shop: (m, w, n, c) => `เดิน ${m} นาที, คนละ ${w}` + (n ? `, ว่าง ${n} ที่` : "") + (c ? ", มีคูปอง QR ส่วนลด" : ""),
    night: (d) => `(สาธิตด้วยข้อมูลจริงของคืนวันที่ ${d})`, home: (d, w) => `กลับ ${d}: แท็กซี่ประมาณ ${w}`, ask: "บอกย่านที่พักมา จะช่วยวางทางกลับให้" },
  ja: { head: "AIにつながるまで、予報の数字でお答えします", lv: { 붐빔: "とても混雑", "약간 붐빔": "混雑", 보통: "いつも通り", 여유: "すいている" },
    vs: (p, l) => `平常比${p}(${l})`, shop: (m, w, n, c) => `徒歩${m}分、1人${w}` + (n ? `、空席${n}` : "") + (c ? "、QRクーポン割引あり" : ""),
    night: (d) => `(${d}の夜の実データで試演)`, home: (d, w) => `帰り(${d}):タクシー約${w}`, ask: "宿の場所を教えてくだされば帰り道もご案内します" },
  zh: { head: "AI 连接前,先用预报数字回答", lv: { 붐빔: "非常拥挤", "약간 붐빔": "拥挤", 보통: "和平时一样", 여유: "人少" },
    vs: (p, l) => `比平时${p}(${l})`, shop: (m, w, n, c) => `步行${m}分钟,每人${w}` + (n ? `,空位${n}个` : "") + (c ? ",有二维码优惠券" : ""),
    night: (d) => `(用${d}晚上的真实数据演示)`, home: (d, w) => `回程(${d}):出租车约${w}`, ask: "告诉我住处,我帮你安排回程" },
  en: { head: "AI is not connected yet, so here are the forecast numbers", lv: { 붐빔: "very crowded", "약간 붐빔": "crowded", 보통: "usual", 여유: "quiet" },
    vs: (p, l) => `${p} vs usual (${l})`, shop: (m, w, n, c) => `${m} min walk, ${w} per person` + (n ? `, ${n} seats free` : "") + (c ? ", QR coupon discount" : ""),
    night: (d) => `(Demo with real data from the night of ${d})`, home: (d, w) => `Ride home (${d}): taxi about ${w}`, ask: "Tell me where you stay and I will plan your way home" },
};
function planFallback(q, why, ctx = {}) {
  const f = lookup(guessPlanInput(q, ctx.now ?? 22), ctx);
  if (f.error) return { text: f.error, facts: null, fallback: why };
  const d = f.고른_시각_동별_덜_붐비는_순, top = d[0], hot = d[d.length - 1], rc = f.맞춤_추천;
  const later = Array.isArray(f.이_상권_더_늦은_덜_붐비는_시각) ? f.이_상권_더_늦은_덜_붐비는_시각 : []; // 붐빔 기준 아래이고 1시간 전 예보가 있는 시각만
  const out = rc && typeof rc === "object" ? Object.entries(rc.뺀_가게).filter(([, v]) => v).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}곳`) : [];
  const lines = [
    `${f.상권} ${f.고른_시각}: ${hot.동} 평소 대비 ${hot.평소_대비}(${hot.붐빔})` + (d.length > 1 ? `, ${top.동}은 ${top.평소_대비}(${top.붐빔})로 ${hot.동}보다 덜 붐벼요` : ""),
    ...(rc && typeof rc === "object" ? rc.순서.slice(0, 3).map((x) => `- ${x.순위}. ${x.가게}(${x.메뉴}, 걸어서 ${x.걸어서}, 1인 ${x["1인_값"]}): ${x.자리}` + (x.혜택 !== "없음" ? `, ${x.혜택}` : "")) : []),
    ...(out.length ? [`- 조건 때문에 뺀 가게: ${out.join(", ")}`] : []),
    ...(Array.isArray(f.덜_붐비는_다른_상권) ? [`- ${f.상권}보다 덜 붐비는 다른 상권(지하철): ${f.덜_붐비는_다른_상권.map((x) => `${x.상권} ${x.평소_대비}(${x.붐빔}, ${x.거리_km}km)`).join(", ")}`] : []),
    ...(later.length ? [`- 더 늦게 오면: ${later.map((x) => `${x.시각} ${x.평소_대비}(${x.붐빔})`).join(", ")}`] : []),
    ...(f.근처_서울시_달빛야장 ? [`- 근처 달빛야장: ${f.근처_서울시_달빛야장.map((x) => x.replace(/\(.*/, "")).join("·")}`] : []),
    typeof f.귀가 === "object" ? `- 귀가: ${f.귀가.도착}까지 ${f.귀가.거리_km}km, ${f.귀가.막차}, ${f.귀가.도착_동_심야버스}, 택시 ${f.귀가.택시_요금_추정}` : "- 숙소·집 동네를 알려 주면 귀가 길도 짜 드려요",
    `(${f.시연_밤})`,
  ];
  // 한글이 없는 질문(외국어): AI가 끊겼을 때도 물은 말로 핵심(붐빔·추천 셋·귀가)만 답함(12/08 심사: 태국어로 물었는데 한국어로 답함)
  const lang = langOf(q);
  if (lang) {
    const T = FB[lang], lv = (x) => T.lv[x.붐빔] || x.붐빔, num = (t) => ((String(t).match(/\d[\d,]*/) || [""])[0]);
    const fx = [
      T.head,
      `${f.상권} ${f.고른_시각}: ${hot.동} ${T.vs(hot.평소_대비, lv(hot))}` + (d.length > 1 ? `, ${top.동} ${T.vs(top.평소_대비, lv(top))}` : ""),
      ...(rc && typeof rc === "object" ? rc.순서.slice(0, 3).map((x) => `- ${x.순위}. ${x.가게}: ${T.shop(num(x.걸어서), "₩" + num(x["1인_값"]), (String(x.자리).match(/빈자리 (\d+)자리/) || [])[1], x.혜택 !== "없음")}`) : []),
      typeof f.귀가 === "object" ? `- ${T.home(f.귀가.도착, "₩" + num(f.귀가.택시_요금_추정))}` : `- ${T.ask}`,
      T.night(String(f.시연_밤).slice(0, 10)),
    ];
    return { text: fx.join("\n"), facts: f, fallback: why };
  }
  return { text: lines.join("\n"), facts: f, fallback: why };
}
function shopFallback(x, why) {
  const cp = x.혜택 !== "없음" ? (String(x.혜택).match(/\d[\d,]*/) || [""])[0] : "";
  const text = x.오늘_상태 === "만석" ? "## 사장님께\n오늘은 만석이라 추천에 뜨지 않아요, 자리가 나면 다시 눌러 주세요" : [
    "## 사장님께",
    `${x.오늘_알림}, ${x.우리_동_낮12시_예보.split(", ").filter((s) => x.혜택_시간.some((h) => s.includes(h))).join(", ")}(평소 대비 낮 12시 예보)`,
    `혜택 시간(${x.혜택_시간.join("·")})에 맞춤 추천에 빈자리 ${x.올린_빈자리}로 뜨고, ` + (cp ? "손님이 1회용 QR 쿠폰을 계산대에서 찍으면 사용 완료, 그 건만 1,000원 청구" : "쿠폰 없이 올리면 추천에만 뜨고 청구 없음"),
    "## 빈자리 글",
    `- **한국어**: 오늘 밤 ${x.혜택_시간.join("·")} 빈자리 ${x.올린_빈자리}` + (cp ? ` / 1회용 QR 쿠폰으로 ${cp}원 할인` : ""),
    `- **English**: Seats free tonight ${x.혜택_시간.join(", ")}, ${parseInt(x.올린_빈자리)} seats` + (cp ? ` / ₩${cp} off with a one-time QR coupon` : ""),
    `- **中文**: 今晚 ${x.혜택_시간.join("、")} 有空位${parseInt(x.올린_빈자리)}个` + (cp ? ` / 一次性二维码优惠券减₩${cp}` : ""),
    `- **日本語**: 今夜 ${x.혜택_시간.join("・")} 空席${parseInt(x.올린_빈자리)}席` + (cp ? ` / ワンタイムQRクーポンで₩${cp}引き` : ""),
    `- **ไทย**: คืนนี้ ${x.혜택_시간.join(", ")} ว่าง ${parseInt(x.올린_빈자리)} ที่` + (cp ? ` / คูปอง QR ใช้ครั้งเดียว ลด ₩${cp}` : ""),
  ].join("\n");
  return { text, fallback: why };
}
function reportFallback(x, why) {
  const t = x.합계;
  const text = [
    "## 지난밤 한눈에",
    `${x.밤} 번화가 10곳 동마다 센 실제 붐빈 시간 ${t.실제_붐빈_칸}시간, 1시간 전 예보가 ${t.한시간앞_맞힌_칸}시간, 낮 12시 예보가 ${t.낮12시_맞힌_칸}시간, 단순 예측(지난주 같은 요일)가 ${t.지난주_그대로_맞힌_칸}시간을 미리 맞힘(1시간 전 헛경보 ${t.한시간앞_헛경보_칸}시간)`,
    "## 상권별(예시 답, AI 연결 전)",
    ...x.상권별.slice(0, 5).map((r) => `- ${r.상권}: 붐빈 ${r.실제_붐빈_칸}시간, 1시간 전 ${r.한시간앞_맞힌_칸}, 가장 붐빈 곳 ${r.실제로_가장_붐빈_곳}, 나눌 곳 ${r.손님을_나눌_곳}`),
    "## 심야버스 근거",
    ...x["심야버스_근거(새벽_1시대_귀가_흐름)"].많은_곳.slice(0, 3).map((s) => "- " + s),
  ].join("\n");
  return { text, fallback: why };
}

// ---------- 지킴이 ----------
// IP 열쇠: IPv6는 앞 64비트(한 집·한 폰이 받는 묶음)로 셈, 끝자리만 바꿔 「새 사람」이 되지 못하게(#62)
function ipKey(ip) {
  ip = String(ip || "x");
  if (!ip.includes(":")) return ip;
  const v4 = ip.split(":").pop();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return v4; // ::ffff:1.2.3.4 꼴은 안의 IPv4로
  const [a, b] = ip.toLowerCase().split("::"), A = a ? a.split(":") : [], B = b ? b.split(":") : [];
  const full = b === undefined ? A : [...A, ...Array(Math.max(0, 8 - A.length - B.length)).fill("0"), ...B];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
const ipOf = (req) => ipKey(req.headers.get("cf-connecting-ip") || "x");
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
function allow(ip, room) {
  const today = kstDay();
  if (day.d !== today) day = { d: today, n: 0 };
  if (day.n >= DAY_LIMIT) return "오늘 AI 사용 한도를 넘었어요";
  const M = room ? roomHits : ipHits, k = room || ip, lim = room ? ROOM_AI_LIMIT : IP_LIMIT;
  const now = Date.now(), h = (M.get(k) || []).filter((t) => now - t < 600e3);
  if (h.length >= lim) return "잠시 뒤에 다시 눌러 주세요";
  h.push(now); M.delete(k); M.set(k, h); day.n++;
  // 너무 많아지면 통째로 비우지 않고 오래된 것부터 뺌(비우면 모두의 횟수가 처음부터라 한도를 피해 감)
  if (M.size > 5000) for (const [x, v] of M) { if (M.size <= 4000) break; if (!v.length || now - v[v.length - 1] >= 600e3 || M.size > 4500) M.delete(x); }
  return null;
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function cached(keyText, make) {
  return json(await cachedObj(keyText, make));
}
// 같은 열쇠면 저장해 둔 답(정해진 답 fallback은 저장 안 함, 다음에 AI를 다시 부름)
async function cachedObj(keyText, make) {
  // 열쇠 글을 해시로(#121 가게 55곳이면 가게 상태 글만 1,500자를 넘어 뒤의 질문이 잘려 다른 질문이 같은 답을 받던 것)
  const key = new Request("https://cache.bamyebo/" + (await sha(keyText)));
  const hit = await caches.default.match(key);
  if (hit) return hit.json();
  const out = await make();
  if (!out.fallback) {
    const store = new Response(JSON.stringify({ ...out, cached: true }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "max-age=86400" } });
    await caches.default.put(key, store);
  }
  return out;
}
// AI를 부르거나(열쇠·한도·오류를 살펴) 예시 답으로 감, room은 4자리 참여 코드(없으면 기본 판)
async function run(env, ip, call, fallback, room = null) {
  if (!apiKey(env)) return fallback("AI 연결 전");
  // 횟수 한도: wrangler.toml AI_LIMITS="1"이면 켬(12/17 17시 07분 기획자 지시), 같은 판은 저장한 답을 다시 씀
  if (env.AI_LIMITS === "1") {
    const stop = allow(ip, room);
    if (stop) return fallback(stop);
    let ok = false;
    try { ok = !env.LIVE || (await liveStub(env).aiTake(kstDay(), room, AI_DAY_CAP, AI_ROOM_CAP)); } catch { ok = false; }
    if (!ok) return fallback("오늘 AI 사용 한도를 넘었어요");
  }
  try { return { ...(await call()), model: env.MODEL || "claude-opus-5-5" }; } catch (e) { return fallback("AI 호출이 잠시 안 됨"); }
}

// 옛 시연판(before.html, 시연 관리자 화면 아래 「옛 시연판」 고리)의 세 주소: AI를 부르지 않고 계산 결과로 만든 예시 답만(본선은 새 앱, 열쇠 없이 한 번에 여러 번 부르는 길을 닫음 #62)
//   OLD_AI="1"을 둔 때만 예전처럼 AI(node 시험 가짜AI가 씀, 배포 wrangler.toml에는 없음)
async function handle(req, env, kind) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  if (!body || typeof body !== "object") return json({ error: "잘못된 요청" }, 400);
  const ip = ipOf(req);
  const oldRun = (call, fallback) => (env.OLD_AI === "1" ? run(env, ip, call, fallback) : fallback("옛 시연판"));
  if (kind === "plan") {
    const q = String(body.q || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200);
    if (!q) return json({ error: "질문을 넣어 주세요" }, 400);
    let ctx = { now: H.includes(body.now) ? body.now : 22, owner: ownerOf(body.owner) }, key = ownerKey(ctx.owner);
    if (body.live === true && env.LIVE) {
      const m = await liveStub(env).call("shopMap", ip, {});
      ctx = { now: m.clock, owner: OWNER, live: m.shops }; key = "live:" + liveKey(m.shops);
    }
    return cached(["plan", DEMO, ctx.now, key, q].join("|"), () => oldRun(() => plan(env, q, ctx), (why) => planFallback(q, why, ctx)));
  }
  if (kind === "shop") {
    const x = shopInput(body);
    if (!x) return json({ error: "오늘 상태·빈자리 수·혜택 시간·혜택을 골라 주세요" }, 400);
    return cached("shop|" + JSON.stringify(x), async () => ({ ...(await oldRun(() => once(env, SHOP_SYSTEM, x, 2500), (why) => shopFallback(x, why))), input: x }));
  }
  const x = reportInput(String(body.night || ""));
  if (!x) return json({ error: "그 밤 자료가 없어요" }, 400);
  return cached("report|" + JSON.stringify(x), async () => ({ ...(await oldRun(() => once(env, REPORT_SYSTEM, x, 4000), (why) => reportFallback(x, why))), input: x }));
}

// ---------- 공용 저장소(본선 MVP): 고르는 값만 받아 Durable Object로 넘김 ----------
// 방: 주소의 r=4자리면 그 방(시연 관리자 화면이 연 방), 없으면 기본 공용 판 "live"
const roomOf = (u) => (/^\d{4}$/.test(u.searchParams.get("r") || "") ? u.searchParams.get("r") : null);
const liveStub = (env, room = null) => env.LIVE.getByName(room ? "r" + room : "live");
// 옛 MVP 쓰기(shop·coupon·scan)는 뺌: 사장님 열쇠 없이 가게 상태를 바꾸고 쿠폰을 쓸 수 있었음, 지금 화면은 부르지 않음(#62)
const LIVE_POST = ["verify", "ride", "fake", "cancel", "clock", "mode", "reset", "ticket", "crowd", "crowdPay", "check", "pay", "unpay", "status", "undo", "propose", "answer", "stage", "plan", "pause", "dm", "dmr", "wait", "waitPush", "waitOut", "waitCall", "waitSeat", "waitNo", "book"]; // unpay: 사장님 「금액이 달라요」 계산 취소(가게 열쇠, 10분 안, #63)
async function live(req, env, u) {
  if (!env.LIVE) return json({ error: "공용 저장소 준비 전" }, 503);
  const ip = ipOf(req);
  const room = roomOf(u);
  // 바뀜 알림 연결(웹소켓): 판 번호만 받고 바뀌면 화면이 GET으로 새 판을 읽음
  if (u.pathname === "/api/live/ws") {
    if (req.method !== "GET" || req.headers.get("Upgrade") !== "websocket") return json({ error: "웹소켓만 받아요" }, 426);
    if (u.searchParams.has("r") && !room) return json({ error: "없는 방이에요" }, 404);
    return liveStub(env, room).fetch(req);
  }
  // 모아 둔 실시간 도시데이터 인구 한 밤치 읽기(공개 자료, 기본 판만, 읽기 전용): 서울시 자체 12시간 예측과 실제를 견주는 분석용(12/14 ①)
  if (req.method === "GET" && u.pathname === "/api/live/rt") {
    const night = u.searchParams.get("night") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) return json({ error: "night=YYYY-MM-DD 로 물어 주세요" }, 400);
    return json(await liveStub(env).call("rtDump", ip, { night, x: u.searchParams.get("x") === "1" }));
  }
  // AI 오늘 밤 조사(12/14): 서버가 12·17시에 Claude 웹 검색으로 찾은 행사, 없으면 미리 찾아 둔 판(읽기 전용, 기본 판만)
  if (req.method === "GET" && u.pathname === "/api/live/scan") {
    const day = u.searchParams.get("day") || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return json({ error: "day=YYYY-MM-DD 로 물어 주세요" }, 400);
    const r = await liveStub(env).call("scanGet", ip, { day });
    return json({ ...scanView(day, r && r.saved, SCAN_PRE), ai: !!apiKey(env) });
  }
  if (req.method === "GET") {
    const g = (k) => (u.searchParams.get(k) || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || undefined;
    return json(await liveStub(env, room).call("snapshot", ip, { rm: !!room, v: g("v"), coupon: g("coupon"), ride: g("ride"), ticket: g("t"), shop: g("s"), key: g("k"), wait: g("w") }));
  }
  const name = u.pathname.slice("/api/live/".length);
  // 방 열기(시연 관리자 화면): 빈 4자리 번호를 골라 사장님 주소 열쇠와 시연 관리자 화면 열쇠를 줌, 같은 IP는 5분에 몇 번만
  if (req.method === "POST" && name === "room") {
    if (!(await liveStub(env).gate(ip))) return json({ error: "잠시 뒤에 다시 열어 주세요" }, 429);
    for (let i = 0; i < 8; i++) {
      const n = String(1000 + Math.floor(Math.random() * 9000));
      const r = await liveStub(env, n).call("claim", ip, { rm: true });
      if (!r.error) return json({ room: n, keys: r.keys, admin: r.admin });
    }
    return json({ error: "빈 방을 못 찾았어요, 다시 눌러 주세요" }, 503);
  }
  // 기본 공용 판의 사장님 주소 열쇠는 운영 비밀번호(ADMIN_PIN)가 있을 때만 받음
  if (req.method === "POST" && name === "keys") {
    let b = {};
    try { b = await req.json(); } catch { /* 빈 값 */ }
    if (!env.ADMIN_PIN || !b || b.pin !== env.ADMIN_PIN) return json({ error: "운영 비밀번호가 달라요" }, 403);
    return json(await liveStub(env).call("keys", ip, {}));
  }
  // 로컬 시험만: 실시간 도시데이터 인구 가짜 자료 넣기(wrangler dev --var LOCAL_SEED:1이고 주소가 127.0.0.1일 때만, 배포에는 이 값이 없어 「없는 요청」)
  if (req.method === "POST" && name === "dev-rt") {
    if (env.LOCAL_SEED !== "1" || !["127.0.0.1", "localhost"].includes(u.hostname)) return json({ error: "없는 요청" }, 404);
    let b = {};
    try { b = await req.json(); } catch { /* 빈 값 */ }
    return json({ n: await liveStub(env).saveRt(Array.isArray(b && b.rows) ? b.rows : [], []) });
  }
  if (req.method !== "POST" || !LIVE_POST.includes(name)) return json({ error: "없는 요청" }, 404);
  let body;
  try { body = await req.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "잘못된 요청" }, 400);
  // 처음 상태로 되돌리기·시각 바꾸기: 기본 판은 운영 비밀번호(ADMIN_PIN 비밀 값)가 있고 맞을 때만(없으면 막음, #62), 방은 시연 관리자 화면 열쇠(admin)를 저장소가 확인
  if (!room && (name === "reset" || name === "clock") && (!env.ADMIN_PIN || body.pin !== env.ADMIN_PIN)) return json({ error: "운영 비밀번호가 달라요" }, 403);
  const r = await liveStub(env, room).call(name, ip, { ...body, rm: !!room });
  const { status, ...out } = r;
  return json(out, status || 200);
}

export default {
  // 10분마다(wrangler.toml triggers): 실시간 도시데이터 인구를 받아 공용 저장소에 쌓음, 인증키(SEOUL_API_KEY)가 없으면 그냥 끝
  async scheduled(event, env, ctx) {
    if (!env.LIVE || !env.SEOUL_API_KEY) return;
    const r = await collect(env, new Date(event.scheduledTime).getUTCMinutes());
    if (r.rows) await liveStub(env).saveRt(r.rows, r.bad);
    // 시연 상권 자세히(인구 밖 칸, 12/14): 인구 쌓기와 따로, 실패해도 까닭만 남김
    try {
      const x = await collectFull(env);
      if (x && (x.js || x.why)) await liveStub(env).saveRtx(x, new Date(event.scheduledTime + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " "));
    } catch { /* 인구 쌓기에는 영향 없음 */ }
    // 서울 생활인구 날마다(매시 40~49분 칸만): 공개된 지난 밤을 받아 쌓음, 실패해도 다른 일에 영향 없음
    try { await collectSpop(env, liveStub(env), event.scheduledTime, Object.values(AI.orgCodes).flat()); } catch { /* 넘김 */ }
    // AI 오늘 밤 조사: 한국 시각 12시·17시 칸에 한 번씩, Claude가 켜져 있을 때만(AI_OFF면 미리 찾아 둔 판을 보임)
    const sl = slotOf(event.scheduledTime);
    if (sl && apiKey(env)) {
      try {
        const st = liveStub(env);
        if (!(await st.scanHas(sl.day, sl.slot))) {
          const c = client(env, "오늘 밤 조사", { maxRetries: 0, timeout: 180000 });
          const opts = { ...base(env, 6000), output_config: { effort: env.SCAN_EFFORT || "medium" } };
          await st.saveScan(sl.day, sl.slot, sl.t, await runScan(c, opts, sl.day));
        }
      } catch (e) {
        try { await liveStub(env).saveScan(sl.day, sl.slot, sl.t, { why: "AI 조사 실패" }); } catch { /* 넘김 */ }
      }
    }
  },
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname === "/api/live" || u.pathname.startsWith("/api/live/")) return live(req, env, u);
    if (req.method === "POST" && u.pathname === "/api/plan") return handle(req, env, "plan");
    if (req.method === "POST" && u.pathname === "/api/shop") return handle(req, env, "shop");
    if (req.method === "POST" && u.pathname === "/api/report") return handle(req, env, "report");
    if (req.method === "POST" && u.pathname === "/api/ask") return askRoute(req, env, u, ctx);
    if (req.method === "POST" && u.pathname === "/api/scan-now") return scanNowRoute(req, env, u, ctx);
    if (req.method === "POST" && u.pathname === "/api/brief") return briefRoute(req, env, u);
    if (req.method === "POST" && u.pathname === "/api/offer") return offerRoute(req, env, u);
    // 서울시 화면 보고서 건의·번화가 10곳 표: 저장된 자료로만 셈(AI·방 안 씀), 밤 이름 모양만 받음
    if (req.method === "GET" && u.pathname === "/api/advice") {
      const k = u.searchParams.get("night") || DEMO;
      if (!/^\d{4}-\d\d-\d\d$/.test(k)) return json({ error: "밤을 골라 주세요" }, 400);
      return json(adviceOf(k));
    }
    // AI 쓰임: 지난 7일 기능별 횟수·토큰(응답 usage 그대로)과 그 값(공개 단가로 셈), 글은 없음
    if (u.pathname === "/api/ai-use") {
      let days = [];
      try { days = env.LIVE ? await liveStub(env).aiUseGet() : []; } catch { days = []; }
      return json({ price: PRICE, days: days.map((d) => ({ ...d, kinds: d.kinds.map((k) => ({ ...k, usd: costOf(k) })) })) });
    }
    // 서울시 화면 날짜 고르기: 예약 실행이 날마다 받아 쌓은 서울 생활인구(19개 동 × 19~3시 사람 수, 공개 자료, 읽기 전용, 기본 판만)
    if (req.method === "GET" && u.pathname === "/api/city_days") {
      const from = u.searchParams.get("from") || "";
      if (from && !/^\d{4}-\d\d-\d\d$/.test(from)) return json({ error: "from=YYYY-MM-DD 로 물어 주세요" }, 400);
      let r = { nights: {}, wait: null };
      try { if (env.LIVE) r = await liveStub(env).spopGet(from); } catch { /* 못 읽으면 빈 값 */ }
      return json({ h: SPOP_H, lag: LAG_TXT, on: !!env.SEOUL_API_KEY, ...r });
    }
    if (u.pathname === "/api/status") {
      // rec: 시연 관리자 화면 「녹화본 틀기」용, 파일이 없을 때 화면이 404를 직접 받지 않게 서버가 대신 봄
      let rec = false;
      try { rec = (await env.ASSETS.fetch(new Request(new URL("/rec/demo.mp4", u), { method: "HEAD" }))).ok; } catch { /* 못 읽으면 없음 */ }
      return json({ ai: !!apiKey(env), model: env.MODEL || "claude-opus-5-5", night: DEMO, live: !!env.LIVE, seoul: !!env.SEOUL_API_KEY, rec });
    }
    // 메인 주소 「/」: 참여 코드·app·lang이 없으면 주소를 그대로 두고 서비스 첫 화면을 보여 줌(12/15 기획자 지시)
    // 「/」은 wrangler.toml run_worker_first로 여기까지 옴, 주소 뒤 #pay·#t는 서버가 못 보므로 start.html이 손님 앱으로 넘김
    if (u.pathname === "/" && !/^\d{4}$/.test(u.searchParams.get("r") || "") && !u.searchParams.has("app") && !u.searchParams.has("lang")) {
      const r = await env.ASSETS.fetch(new Request(new URL("/start", u), { method: req.method, headers: req.headers }));
      if (r.ok) return r;
    }
    return env.ASSETS.fetch(req);
  },
};

export { lookup, findDest, guessPlanInput, planFallback, shopInput, reportInput, adviceOf, ownerOf, MENUS, askGuess, askFacts, whyOk, OFFER_MAX, ipKey };
