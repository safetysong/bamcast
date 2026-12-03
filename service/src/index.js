// 모아타 시연 서버: 화면·자료는 public/ 그대로 보내고, AI 두 가지만 서버에서 Claude를 부름
//   POST /api/plan   AI 밤 귀가 비서: 「홍대에서 2시까지 놀고 화정 가고 싶어」 → 막차·출발편·묶일 확률·요금·가게 할인 계획
//   POST /api/report 서울시 보고서 AI: 못 묶인 귀가(도착 동별 숫자) → 주간 심야버스 증차·임시 승차대 제안서
// 열쇠는 Cloudflare 비밀 값 CLAUDE_API_KEY(옛 이름 ANTHROPIC_API_KEY도 읽음)에만 둠(화면·저장소에 없음). 열쇠가 없거나 막히면 계산 결과로 만든 예시 답을 돌려줌
import Anthropic from "@anthropic-ai/sdk";
import AI from "./ai.json";

const ORGS = Object.keys(AI.org);
// 서울시 달빛야장(경향신문 2026-09-14 「대상지 6곳 선정」, 뉴스핌 2026-12-02 사당 「달빛예고편」), 출발 권역에서 걸어갈 만한 곳만 near에 둠
const DALBIT = [
  { 이름: "사당오락 달빛야장(관악구, 사당역 5번 출구 앞 남현1길 일대)", near: "사당", 상태: "2027년 5월 정식 개장 예정", 행사: [{ 이름: "사전 행사 「달빛예고편」(야외 360석, 공연·경품)", 때: "12/4(금) 18~22시, 12/5(토) 17~22시", 끝: "2026-12-05T22:00:00+09:00" }] },
  { 이름: "사당1동먹자골목(동작구)", near: "사당", 상태: "2026년 9월 선정, 조성 중" },
  { 이름: "건대맛의거리(광진구)", near: "건대입구", 상태: "2026년 9월 선정, 조성 중" },
  { 이름: "세로수길(강남구 신사동)", near: null, 상태: "2026년 9월 선정, 조성 중" },
  { 이름: "창동역 상점가(도봉구)", near: null, 상태: "2026년 9월 선정, 조성 중" },
  { 이름: "상봉먹자골목(중랑구)", near: null, 상태: "2026년 9월 선정, 조성 중" },
];
function nightEvents(org, now = Date.now()) {
  const near = DALBIT.filter((x) => x.near === org).map((x) => ({
    곳: x.이름, 상태: x.상태,
    ...(x.행사 ? { 행사: x.행사.filter((e) => Date.parse(e.끝) > now).map((e) => `${e.이름} ${e.때}`) } : {}),
  }));
  return {
    근처_달빛야장: near.length ? near : "이 권역 근처에는 아직 없음",
    안내: "서울시 달빛야장(밤에 골목에서 야외 장사하는 야간 명소) 6곳 2026년 9월 선정, 2028년까지 25곳으로 늘림, 영업 끝나는 시각은 상권마다 상인·주민 협약으로 정함",
  };
}
// 아직 안 끝난 달빛야장 행사 표시, 답 보관 열쇠에 넣어 행사가 끝나면 보관된 답 대신 새 답을 만듦
function eventTag(now = Date.now()) {
  return DALBIT.flatMap((x) => (x.행사 || []).filter((e) => Date.parse(e.끝) > now).map((e) => e.끝)).join(",") || "none";
}
const SLOTS = ["01", "02", "03"];
const ROAD = 1.3;
const DAY_LIMIT = 400; // 한 서버 조각(isolate)이 하루에 부르는 AI 횟수 상한
const IP_LIMIT = 12; // 한 사람(IP)이 10분에 부르는 횟수 상한
let day = { d: "", n: 0 };
const ipHits = new Map();

// ---------- 계산(모두 서울 열린데이터로 만든 시연 자료) ----------
const fare = (km) => { const m = km * 1000; return m <= 1600 ? 6700 : 6700 + Math.ceil((m - 1600) / 131) * 140; };
const won = (n) => (Math.round(n / 100) * 100).toLocaleString("ko-KR") + "원";
const norm = (s) => String(s || "").replace(/\s/g, "").replace(/(특별시|광역시|서울)/g, "");

// 행정동 이름이 아닌 흔한 동네 이름(법정동·옛 이름) → 대표 행정동, 구 이름이 같이 오면 이 표를 안 씀
const ALIAS = { 봉천: "관악구 청룡동", 마곡: "강서구 발산1동", 금호: "성동구 금호2·3가동", 홍제: "서대문구 홍제1동", 성수: "성동구 성수2가3동",
  신천: "송파구 잠실6동", 자곡: "강남구 세곡동", 율현: "강남구 세곡동", 명륜: "종로구 혜화동", 동빙고: "용산구 서빙고동", 신사: "강남구 신사동",
  압구정: "강남구 압구정동", 잠실: "송파구 잠실본동", 이촌: "용산구 이촌1동", 가양: "강서구 가양1동", 방화: "강서구 방화1동",
  개화: "강서구 방화2동", 과해: "강서구 공항동", 오곡: "강서구 공항동", 오쇠: "강서구 공항동",
  // 번화가 이름을 도착지로 쓸 때
  홍대: "마포구 서교동", 강남: "강남구 역삼1동", 건대: "광진구 화양동", 을지로: "중구 을지로동", 종로: "종로구 종로1·2·3·4가동", 상수: "마포구 서강동", 신논현: "강남구 논현1동" };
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

const span = ([a, b]) => (a === b ? a : `${a}~${b}`);

function lookup({ origin_area, destination, leave_after, party }) {
  const org = ORGS.includes(origin_area) ? origin_area : null;
  if (!org) return { error: "출발 권역을 다음 중에서 고르세요: " + ORGS.join(", ") };
  const d = findDest(destination);
  if (!d) return { error: `「${destination}」를 시연 자료의 서울 행정동·경기 시군구에서 찾지 못함, 동 이름이나 시·구 이름으로 다시 찾으세요` };
  const o = AI.org[org];
  const km = Math.hypot(o[0] - d.xy[0], o[1] - d.xy[1]) * AI.mpp / 1000 * ROAD;
  const out = d.out ? 1.2 : 1; // 서울 밖으로 나가면 시계 밖 할증 20%
  const solo = fare(km) * out, share = (n) => fare(km * 1.15) * out / n + 3000;
  const fc = AI.fc[org] || [];
  const hh = String((String(leave_after || "01:00").match(/\d{1,2}/) || ["01"])[0]).padStart(2, "0");
  const late = (h) => !(hh >= "01" && hh <= "03") || h >= hh;
  const slot = (h) => {
    const r = fc.find((x) => x[0] === h && x[1] === d.gu);
    const lam = r ? r[2] : 0;
    const p = lam >= 3 ? Math.floor(lam / 3) * 3 / lam : lam >= 2 ? 0.5 : 0;
    return { 출발편: `${+h}시대(${+h}:00·${+h}:30)`, 같은_방향_예보_신청: Math.round(lam) + "명 안팎", 묶일_확률: Math.round(p * 100) + "%" };
  };
  const slots = SLOTS.filter(late).map(slot), early = SLOTS.filter((h) => !late(h)).map(slot);
  const n = Math.max(1, Math.min(8, parseInt(party) || 1));
  const lt = AI.last[org];
  return {
    출발_권역: org,
    도착: d.name + (d.out ? "(서울 밖, 시·구 단위)" : ""),
    도착_방향: d.gu,
    도착_동_심야버스: d.out ? "서울 밖이라 서울 심야버스 해당 없음" : d.n0 ? "심야버스 정류소 없는 동" : "심야버스 정류소 있음",
    거리_km: Math.round(km * 10) / 10,
    막차: lt ? { 역: lt.역, 평일_방향별: span(lt.평일), 토요일_방향별: span(lt.토요일), 신청_마감: "그 방향 막차 30분 전", 어느_칸: "금요일 밤까지는 평일 칸, 토요일 밤만 토요일 칸(00:00은 그날 밤 자정)" } : "이 권역 막차 자료 없음, 역 시간표 확인",
    출발편_예보: slots,
    ...(early.length ? { 더_이른_출발편: early } : {}),
    요금: { 혼자_심야택시: won(solo), "3명_묶음_1인": won(share(3)), "2명_묶음_1인": won(share(2)), ...(n > 1 ? { [`일행_${n}명_한_대_나눠_1인`]: won(solo / n) } : {}), 근거: "서울 택시 미터 요금(심야 할증 전)으로 낸 추정" + (d.out ? ", 서울 밖이라 시계 밖 할증 20% 넣음" : "") + ", 묶음은 돌아가는 길 15% 더한 미터 요금을 나누고 1인 호출료 3,000원을 더함" },
    가게_할인: "제휴 가게에서 3만 원 결제마다 귀가비 할인권 2,000원(일행에게 나눠 보낼 수 있음), 모아타 규칙 예시",
    서울시_밤_행사: nightEvents(org),
    인원: n,
    기준_밤: "2026-10-30(금) 밤 예보, 서울 열린데이터 수도권 생활이동(OA-22300), 신청 10% 가정",
  };
}

// ---------- Claude ----------
const PLAN_SYSTEM = `너는 서울 심야 귀가 서비스 「모아타」의 AI 밤 귀가 비서다. 번화가에서 더 놀다가 막차 뒤에도 안전하고 싸게 집에 가는 계획을 짜 준다.
규칙
- 귀가 질문이면 먼저 lookup_route 도구를 꼭 불러 사실을 받는다. 숫자(막차·묶일 확률·요금·거리)는 도구 결과에 있는 것만 쓰고 계산하거나 지어내지 않는다. 도구에 없는 시각(도착 시각, 신청 마감 시각)은 쓰지 않고 도구의 문구(예: 그 방향 막차 30분 전)를 그대로 쓴다
- 출발 권역은 도구 설명의 10곳 중 사용자가 말한 곳과 가장 가까운 곳으로 고른다(예: 홍대·연남·상수 → 홍대·합정, 을지로·광장시장 → 종로·을지로)
- 도착은 서울이면 행정동 이름(예: 화곡1동), 경기·인천이면 시·구 이름(예: 화정 → 고양 덕양구, 일산 → 고양 일산동구, 이때 답에 「일산서구면 알려 주세요」를 붙임). 도구가 동 이름을 바꿔 찾았으면(예: 청룡동(봉천동)) 사용자가 말한 이름을 먼저 쓴다. 이름 하나에 동이 여럿이면(예: 화곡 → 화곡1~8동) 도구가 고른 동을 밝히고 「다른 동이면 알려 주세요」를 붙인다
- 막차는 도구의 「어느_칸」대로 고른다
- 답은 쉬운 한국어로, 아래 순서, 전체 12줄 안
  1) 한 줄 결론(언제까지 놀고 무엇을 타는지)
  2) 오늘 밤 계획 3~5줄(막차와 신청 마감, 출발편, 도착 거리, 가게 할인), 신청 마감 줄에는 「늦게 타도 신청은 막차 전에 미리」를 꼭 넣음, 도구의 「서울시_밤_행사」에 근처 달빛야장이 있으면 가게 할인 줄에 그곳 이름과 행사(있을 때만)를 붙이고, 없으면 달빛야장은 쓰지 않음
  3) 대안 1줄: 원하는 시각 편이 50% 이상이면 결론은 그 편, 50% 아래면 결론은 「더_이른_출발편」 중 50% 이상이면서 묶일 확률이 가장 높은 편이나 막차로 하고 대안 줄에 「그때 못 나서면」 방법을 적음. 쓸 편이 하나도 없으면 심야버스(정류소가 있을 때)나 택시(일행이 있으면 한 대로 나눠 타기)를 권함
  4) 요금 1줄(혼자 타면 얼마, 3명 묶이면 1인 얼마, 심야 할증 전 추정이라고 밝힘). 일행이 2명 이상이면 「일행_n명_한_대_나눠_1인」과 묶음 요금을 견줘 싼 쪽을 권함, 결론으로 권한 편의 묶일 확률이 0%면 묶음 요금은 뺌
- 줄 안은 마침표로 나누지 말고 쉼표로 잇는다, 「—」 대시를 쓰지 않는다
- 귀가·밤 이동과 상관없는 부탁은 도구를 부르지 않고 한 줄로 정중히 거절하며, 출발지와 도착지를 알려 달라고 덧붙인다`;

const REPORT_SYSTEM = `너는 서울시 교통 담당자에게 보내는 「모아타 주간 귀가 실패 보고서」를 쓰는 AI다.
입력은 모아타가 번화가 19곳 귀가 신청을 묶고도 못 묶인 사람(5km 넘는 귀가)을 도착 동별로 센 시연 계산 결과다. apply는 신청 수, unbundled는 못 묶인 수, rows는 도착 동별 못 묶인 수(많은 순)다.
규칙
- 숫자는 입력에 있는 것만 쓰고 지어내지 않는다, 시연 계산(가상 신청자, 참여 10% 가정)이라는 점을 첫머리에 한 번 밝힌다
- 쉬운 한국어, 아래 순서, 표는 마크다운 표 하나만
  ## 이번 주 한눈에 (2줄)
  ## 증차·노선 제안 (3개, 각각 「어디 → 어디, 몇 시대, 근거 숫자, 할 일」 한 줄)
  ## 임시 승차대 후보 (2개)
  ## 다음 주 확인할 것 (2줄)
- 심야버스 정류소가 없는 동을 앞에 둔다, 서울 밖 도착은 경기도·인천 협의 대상으로 따로 적는다
- 줄 안은 쉼표로 잇고 「—」 대시를 쓰지 않는다`;

const TOOL = {
  name: "lookup_route",
  description: "모아타 시연 자료에서 출발 권역·도착지의 막차, 출발편 예보(같은 방향 신청 수·묶일 확률), 요금, 가게 할인 규칙, 출발 권역 근처 서울시 달빛야장(밤 골목 야장)을 찾는다. 출발 권역: " + ORGS.join(", ") + ". 서울 밖 도착 이름: " + Object.values(AI.outs).map((x) => x[0]).join(", "),
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      origin_area: { type: "string", enum: ORGS },
      destination: { type: "string", description: "서울 행정동 이름(구 이름을 붙여도 됨) 또는 서울 밖 시·구 이름" },
      leave_after: { type: "string", description: "몇 시 이후 출발을 원하는지 HH:MM, 모르면 01:00" },
      party: { type: "integer", description: "같이 가는 일행 수(본인 포함), 모르면 1" },
    },
    required: ["origin_area", "destination", "leave_after", "party"],
    additionalProperties: false,
  },
};

const apiKey = (env) => env.CLAUDE_API_KEY || env.ANTHROPIC_API_KEY;

function client(env) {
  return new Anthropic({ apiKey: apiKey(env), maxRetries: 1, timeout: 45000 });
}
const textOf = (msg) => msg.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
const base = (env, max) => ({
  model: env.MODEL || "claude-opus-5-5",
  max_tokens: max,
  output_config: { effort: env.EFFORT || "low" },
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
});

async function plan(env, q) {
  const c = client(env);
  const messages = [{ role: "user", content: q }];
  let facts = null;
  for (let turn = 0; turn < 4; turn++) {
    const r = await c.beta.messages.create({ ...base(env, 3000), system: PLAN_SYSTEM, tools: [TOOL], tool_choice: { type: "auto" }, messages });
    if (r.stop_reason === "refusal") return { text: "이 질문에는 답할 수 없어요, 귀가 계획을 물어봐 주세요", facts };
    if (r.stop_reason !== "tool_use") return { text: textOf(r), facts };
    messages.push({ role: "assistant", content: r.content });
    const results = r.content.filter((b) => b.type === "tool_use").map((b) => {
      const out = b.name === "lookup_route" ? lookup(b.input || {}) : { error: "없는 도구" };
      if (!out.error) facts = out;
      return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out), is_error: !!out.error };
    });
    messages.push({ role: "user", content: results });
  }
  return { text: "계획을 끝까지 만들지 못했어요, 출발지와 도착지를 넣어 다시 물어봐 주세요", facts };
}

async function report(env, input) {
  const r = await client(env).beta.messages.create({ ...base(env, 4000), system: REPORT_SYSTEM, messages: [{ role: "user", content: JSON.stringify(input) }] });
  if (r.stop_reason === "refusal") return { text: "보고서를 만들지 못했어요" };
  return { text: textOf(r) };
}

// ---------- AI 없이 돌려줄 예시 답(열쇠 없음·한도 넘음·오류 때) ----------
function guessPlanInput(q) {
  const A = { "홍대": "홍대·합정", "합정": "홍대·합정", "연남": "홍대·합정", "상수": "홍대·합정", "강남": "강남역", "신논현": "강남역", "을지로": "종로·을지로", "종로": "종로·을지로",
    "사당": "사당", "잠실": "잠실", "신촌": "신촌", "건대": "건대입구", "신림": "신림", "이태원": "이태원", "성수": "성수" };
  // 「X에서 Y」면 앞이 출발·뒤가 도착, 「에서」가 없으면 처음 나온 번화가가 출발이고 그 뒤가 도착
  const first = (txt, keys) => keys.map((x) => [x, txt.indexOf(x)]).filter((p) => p[1] >= 0).sort((a, b) => a[1] - b[1] || b[0].length - a[0].length)[0];
  const cut = q.indexOf("에서");
  let pre = cut >= 0 ? q.slice(0, cut) : q, post = cut >= 0 ? q.slice(cut + 2) : "";
  const o = first(pre, Object.keys(A));
  if (cut < 0) post = o ? q.slice(o[1] + o[0].length) : q;
  const OUT = { "화정": "고양 덕양구", "일산": "고양 일산동구", "김포": "김포시", "부천": "부천 원미구", "분당": "성남 분당구", "수원": "수원 영통구" };
  const body = post.replace(/\d{1,2}\s*시(\s*반)?|\d{1,2}:\d{2}/g, " ");
  const cands = [first(body, Object.keys(OUT)), (() => { const m = body.match(/[가-힣]{1,6}\d{0,2}(가)?\d?동/); return m ? [m[0], m.index] : null; })(), first(body, Object.keys(ALIAS)), first(body, Object.keys(A))].filter(Boolean).sort((a, b) => a[1] - b[1]);
  let d = cands[0] ? cands[0][0] : "";
  if (!d) {
    // 그 밖의 낱말(「화곡 가고 싶어」의 화곡)을 하나씩 동·시 이름으로 찾아봄, 출발 번화가 이름은 뺌
    const rest = (cut >= 0 ? pre + " " + post : q).replace(/\d{1,2}\s*시(\s*반)?|\d{1,2}:\d{2}/g, " ");
    const words = rest.split(/[^가-힣0-9·]+/).map((w) => w.replace(/(으로|까지|에서|로|에|가|는|은|을|를)$/, "")).filter((w) => w.length >= 2 && !(o && w === o[0]));
    d = words.find((w) => findDest(w)) || "";
  }
  const dest = OUT[d] || d;
  const t = q.match(/(\d{1,2})\s*(시|:)/);
  return { origin_area: o ? A[o[0]] : "홍대·합정", destination: dest, leave_after: t ? String(t[1]).padStart(2, "0") + ":00" : "01:00", party: guessParty(q) };
}
// 「둘이」「친구랑 셋이」「3명」 같은 말에서 일행 수(본인 포함)
function guessParty(q) {
  const m = q.match(/(?<!\d)([2-8])\s*명/);
  if (m) return +m[1];
  const w = { 둘: 2, 셋: 3, 넷: 4 };
  const k = Object.keys(w).find((x) => q.includes(x + "이"));
  return k ? w[k] : 1;
}
function dalbitLine(f) {
  const n = f.서울시_밤_행사 && f.서울시_밤_행사.근처_달빛야장;
  if (!Array.isArray(n) || !n.length) return "";
  const ev = n.flatMap((x) => x.행사 || []);
  return `, 근처 서울시 달빛야장 ${n.map((x) => x.곳.replace(/\(.*\)/, "")).join("·")}` + (ev.length ? `(${ev.join(", ")})` : "");
}
function planFallback(q, why) {
  const f = lookup(guessPlanInput(q));
  if (f.error) return { text: f.error, facts: null, fallback: why };
  // 원하는 시각에 가장 가까운(앞선) 출발편 중 묶일 확률 50% 이상을 먼저, 없으면 가장 높은 것
  const best = f.출발편_예보.find((x) => parseInt(x.묶일_확률) >= 50) || f.출발편_예보.slice().sort((a, b) => parseInt(b.묶일_확률) - parseInt(a.묶일_확률))[0];
  const lt = typeof f.막차 === "string" ? f.막차 : `막차 ${f.막차.평일_방향별}${f.막차.평일_방향별.includes("~") ? "(방향마다 다름)" : ""}, 모아타 신청 마감은 그 방향 막차 30분 전`;
  const low = !best || parseInt(best.묶일_확률) < 30;
  const alt = (f.더_이른_출발편 || []).filter((x) => parseInt(x.묶일_확률) >= 50).sort((a, b) => parseInt(b.묶일_확률) - parseInt(a.묶일_확률))[0];
  const text = [
    `${f.출발_권역}에서 ${f.도착}까지 약 ${f.거리_km}km, ` + (low ? `이 시간대는 같은 방향 신청이 적어 묶이기 어려워요(가장 높은 ${best ? best.출발편 + " " + best.묶일_확률 : "예보 없음"}), ${alt ? `더 이른 ${alt.출발편} 출발편(묶일 확률 ${alt.묶일_확률})이나 막차를 권해요` : "막차나 더 이른 출발편을 권해요"}` : `${best.출발편} 출발편(묶일 확률 ${best.묶일_확률})을 권해요`),
    `- ${lt}`,
    `- 노는 동안: ${f.가게_할인}` + dalbitLine(f),
    `- 요금: 혼자 ${f.요금.혼자_심야택시}, 3명 묶이면 1인 ${f.요금["3명_묶음_1인"]}` + (f.인원 > 1 ? `, 일행 ${f.인원}명이 한 대로 나누면 1인 ${f.요금[`일행_${f.인원}명_한_대_나눠_1인`]}` : "") + "(심야 할증 전 추정)",
    `- 도착 동: ${f.도착_동_심야버스}`,
  ].join("\n");
  return { text, facts: f, fallback: why };
}
function reportFallback(input, why) {
  const rows = (input.rows || []).slice().sort((a, b) => (b.bus === "심야버스 정류소 없음") - (a.bus === "심야버스 정류소 없음") || b.cnt - a.cnt).slice(0, 5);
  const text = [
    "## 이번 주 한눈에",
    `시연 계산(참여 10% 가정), ${input.night || ""} 번화가 19곳 신청 ${(input.apply || 0).toLocaleString("ko-KR")}명 중 5km 넘는데 못 묶인 사람 ${(input.unbundled || 0).toLocaleString("ko-KR")}명`,
    "## 증차·노선 제안(예시 답, AI 연결 전)",
    ...rows.map((r) => `- ${r.name}: 못 묶인 ${r.cnt}명, ${r.bus}, ${r.top_hour || "1~2시대"} 증차 검토`),
  ].join("\n");
  return { text, fallback: why };
}

// ---------- 지킴이 ----------
function allow(ip) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (day.d !== today) day = { d: today, n: 0 };
  if (day.n >= DAY_LIMIT) return "오늘 AI 사용 한도를 넘었어요";
  const now = Date.now(), h = (ipHits.get(ip) || []).filter((t) => now - t < 600e3);
  if (h.length >= IP_LIMIT) return "잠시 뒤에 다시 눌러 주세요";
  h.push(now); ipHits.set(ip, h); day.n++;
  return null;
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function cached(req, keyText, make) {
  const key = new Request("https://cache.moata/" + encodeURIComponent(keyText).slice(0, 1500));
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const out = await make();
  const res = json(out);
  if (!out.fallback) {
    const store = new Response(JSON.stringify({ ...out, cached: true }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "max-age=86400" } });
    await caches.default.put(key, store);
  }
  return res;
}

async function handle(req, env, kind) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  const ip = req.headers.get("cf-connecting-ip") || "x";
  if (kind === "plan") {
    const q = String(body.q || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200);
    if (!q) return json({ error: "질문을 넣어 주세요" }, 400);
    return cached(req, "plan|" + eventTag() + "|" + q, async () => {
      if (!apiKey(env)) return planFallback(q, "AI 열쇠 연결 전이라 계산 결과로 만든 예시 답");
      const stop = allow(ip);
      if (stop) return planFallback(q, stop);
      try { return { ...(await plan(env, q)), model: env.MODEL || "claude-opus-5-5" }; } catch (e) { return planFallback(q, "AI 호출이 잠시 안 돼 계산 결과로 만든 답"); }
    });
  }
  const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 20).map((r) => {
    const code = String(r.code || "");
    const d = AI.dongs[code], o = AI.outs[code];
    if (!d && !o) return null;
    return { name: d ? d[1] + " " + d[0] : o[0] + "(서울 밖)", cnt: Math.max(0, Math.round(+r.cnt || 0)), bus: d ? (d[3] ? "심야버스 정류소 없음" : "심야버스 있음") : "서울 밖", top_hour: /^\d{2}$/.test(r.h || "") ? `${+r.h}시대` : undefined };
  }).filter(Boolean);
  const NIGHTS = { fri: "금요일 밤(10/30)", sat: "토요일 밤(10/24)", wed: "수요일 밤(10/28)" };
  const input = { night: NIGHTS[body.night] || "금요일 밤(10/30)", apply: Math.round(+body.apply || 0), unbundled: Math.round(+body.unbundled || 0), rows };
  if (!rows.length) return json({ error: "못 묶인 귀가 자료가 없어요" }, 400);
  return cached(req, "report|" + JSON.stringify(input), async () => {
    if (!apiKey(env)) return reportFallback(input, "AI 열쇠 연결 전이라 계산 결과로 만든 예시 답");
    const stop = allow(ip);
    if (stop) return reportFallback(input, stop);
    try { return { ...(await report(env, input)), model: env.MODEL || "claude-opus-5-5" }; } catch (e) { return reportFallback(input, "AI 호출이 잠시 안 돼 계산 결과로 만든 답"); }
  });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === "/api/plan" && req.method === "POST") return handle(req, env, "plan");
    if (u.pathname === "/api/report" && req.method === "POST") return handle(req, env, "report");
    if (u.pathname === "/api/status") return json({ ai: !!apiKey(env), model: env.MODEL || "claude-opus-5-5" });
    return env.ASSETS.fetch(req);
  },
};

export { lookup, findDest, guessPlanInput, planFallback, nightEvents, eventTag };
