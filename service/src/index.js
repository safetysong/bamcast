// 밤예보 AI 시연 서버: 화면·자료는 public/ 그대로 보내고, AI 비서 셋만 서버에서 Claude를 부름(기획안 4-3 핵심 기능, 주제 01 골목 연결)
//   POST /api/shop   사장님 비서: 상권·동·업종·빈 시간·혜택(고르기만) → 그 동 인파 예보를 근거로 빈자리 혜택 글 5개 언어
//   POST /api/plan   방문객 비서(5개 언어): 「Hongdae 11pm is packed」 → 밤 예보 도구로 덜 붐비는 동·시각, 화면에서 사장님이 올린 빈자리 가게와 혜택, 귀가 길
//   POST /api/report 서울시·자치구 비서: 고른 밤의 상권별 붐빔·예보 적중·붐빈 곳 주변 덜 붐비는 동·0~2시 소음 주의 → 다음 같은 밤 할 일 보고서
// 예보 숫자는 src/ai.json의 지난 밤 시험 결과(tools/밤예보_넣기.py), 시연 밤은 2026-10-02(금) 개천절 앞
// 열쇠는 Cloudflare 비밀 값 CLAUDE_API_KEY(옛 이름 ANTHROPIC_API_KEY도 읽음)에만 둠. 열쇠가 없거나 막히면 계산 결과로 만든 예시 답을 돌려줌
import Anthropic from "@anthropic-ai/sdk";
import AI from "./ai.json";

const ORGS = Object.keys(AI.org);
const N = AI.night, H = N.h;
const DEMO = N.demo;
const DAY_LIMIT = 400; // 한 서버 조각(isolate)이 하루에 부르는 AI 횟수 상한
const IP_LIMIT = 12; // 한 사람(IP)이 10분에 부르는 횟수 상한
let day = { d: "", n: 0 };
const ipHits = new Map();

// ---------- 예보 계산(지난 밤 시험 결과, 서울 생활인구 OA-23016) ----------
const pct = (v, b) => Math.round((v / b - 1) * 100);
const sgn = (p) => (p > 0 ? "+" : "") + p + "%";
// 붐빔 기준은 시험과 같음: 평소(그 동·시각의 바로 앞 8밤 평균)보다 10% 넘게 많으면 붐빔
const level = (p) => (p > 30 ? "매우 붐빔" : p > 10 ? "붐빔" : p > 0 ? "평소 수준" : "한산");
const hh = (h) => String(h).padStart(2, "0") + ":00";
const nightName = (k) => { const n = N.nights[k]; return `${k}(${n.w})${n.tag ? " " + n.tag : ""}`; };
function hourIndex(s) {
  const m = String(s ?? "").match(/\d{1,2}/);
  if (!m) return -1;
  let h = +m[0];
  if (h === 24) h = 0;
  return H.indexOf(h);
}
const sumAt = (n, codes, k, i) => codes.reduce((t, c) => t + n[c][k][i], 0);
const fmt = (x) => Math.round(x).toLocaleString("ko-KR");
const won = (x) => (Math.round(x / 100) * 100).toLocaleString("ko-KR") + "원";
const fare = (km) => { const m = km * 1000; return m <= 1600 ? 6700 : 6700 + Math.ceil((m - 1600) / 131) * 140; };
const kmOf = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * AI.mpp / 1000;
const norm = (s) => String(s || "").replace(/\s/g, "").replace(/(특별시|광역시|서울)/g, "");
const span = ([a, b]) => (a === b ? a : `${a}~${b}`);
const PERK = "빈자리를 올린 골목 가게에서 가게 QR을 찍고 결제하면 가게가 바로 깎아 줌(할인 금액은 사장님이 정함, 시연 예시)";
const RULE = "평소는 그 동·시각의 바로 앞 8밤 평균, 평소보다 10% 넘게 많으면 붐빔, 30% 넘으면 매우 붐빔";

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
  을지로: "중구 을지로동", 종로: "종로구 종로1·2·3·4가동", 상수: "마포구 서강동", 동대문: "중구 광희동", 인사: "종로구 종로1·2·3·4가동" };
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

// 사장님 비서에서 고를 수 있는 값(자유 글 없음)
const KINDS = ["술집·포차", "식당", "카페·디저트", "노래방", "공연·바"];
const OFFERS = ["결제 때 2,000원 할인", "결제 때 10% 할인", "음료 하나 서비스"];
const hourIdx = (a) => [...new Set((Array.isArray(a) ? a : []).map(hourIndex).filter((i) => i >= 0))].sort((x, y) => x - y).slice(0, 3);
function shopOf(p) {
  if (!p || typeof p !== "object") return null;
  const area = ORGS.includes(p.area) ? p.area : null;
  if (!area) return null;
  const codes = AI.orgCodes[area], dong = codes.includes(String(p.dong)) ? String(p.dong) : codes[0];
  const kind = KINDS.includes(p.kind) ? p.kind : null, offer = OFFERS.includes(p.offer) ? p.offer : null, idx = hourIdx(p.hours);
  if (!kind || !offer || !idx.length) return null;
  return { area, dong, kind, offer, idx };
}
const postsOf = (a) => (Array.isArray(a) ? a.slice(0, 3).map(shopOf).filter(Boolean) : []);

// 방문객 비서 도구: 시연 밤 한 상권의 시각별·동별 예보, 덜 붐비는 근처 상권, 빈자리 올린 가게와 혜택, 귀가 길
function lookup({ area, hour, destination }, posts = []) {
  const org = ORGS.includes(area) ? area : null;
  if (!org) return { error: "상권을 다음 중에서 고르세요: " + ORGS.join(", ") };
  const i = hourIndex(hour);
  if (i < 0) return { error: "예보는 19:00~03:00 사이 1시간 단위만 있음, 그 사이 시각(24시간제)으로 다시 찾으세요" };
  const n = N.nights[DEMO], codes = AI.orgCodes[org];
  const at = (cs, j) => { const f = sumAt(n, cs, "f", j), b = sumAt(n, cs, "b", j); return { f, p: pct(f, b) }; };
  const hours = H.map((h, j) => { const x = at(codes, j); return { 시각: hh(h), 예보_인구: fmt(x.f) + "명", 평소_대비: sgn(x.p), 붐빔: level(x.p), p: x.p }; });
  const dongs = codes.map((c) => { const x = at([c], i); return { 동: AI.names[c], 예보_인구: fmt(x.f) + "명", 평소_대비: sgn(x.p), 붐빔: level(x.p), p: x.p }; }).sort((a, b) => a.p - b.p);
  const later = hours.slice(i + 1).sort((a, b) => a.p - b.p).slice(0, 2);
  const near = ORGS.filter((k) => k !== org).map((k) => { const x = at(AI.orgCodes[k], i); return { 상권: k, 거리_km: Math.round(kmOf(AI.org[org], AI.org[k]) * 1.3 * 10) / 10, 평소_대비: sgn(x.p), 붐빔: level(x.p), p: x.p }; })
    .filter((x) => x.거리_km <= 8 && x.p < at(codes, i).p).sort((a, b) => a.p - b.p).slice(0, 2);
  const strip = (a) => a.map(({ p, ...r }) => r);
  const out = {
    시연_밤: nightName(DEMO) + " 밤, 저녁 6시 AI 예보(지난 밤 시험 자료로 보여 주는 시연)",
    상권: org,
    고른_시각: hh(H[i]),
    고른_시각_상권: strip([hours[i]])[0],
    고른_시각_동별_덜_붐비는_순: strip(dongs),
    이_상권_더_늦은_덜_붐비는_시각: strip(later),
    덜_붐비는_근처_상권: near.length ? strip(near) : "8km 안에 이 시각 더 한산한 상권 없음",
    상권_시간별_예보: strip(hours),
    밤_외국인_비율: AI.foreign[org] + "%(서울 평균 1.6%)",
    빈자리_올린_골목_가게: shopsNear(org, i, posts),
    가게_혜택: PERK,
    ...(dalbit(org).length ? { 근처_서울시_달빛야장: dalbit(org) } : {}),
    붐빔_기준: RULE,
  };
  if (destination) {
    const d = findDest(destination);
    if (!d) out.귀가 = `「${destination}」를 서울 행정동·경기 시군구에서 찾지 못함, 동 이름이나 시·구 이름으로 다시 찾으세요`;
    else {
      const km = kmOf(AI.org[org], d.xy) * 1.3, lt = AI.last[org];
      out.귀가 = {
        도착: d.name + (d.out ? "(서울 밖, 시·구 단위)" : ""),
        거리_km: Math.round(km * 10) / 10,
        막차: lt ? `${lt.역}역 금요일 방향별 ${span(lt.평일)}` : "이 상권 막차 자료 없음, 역 시간표 확인",
        도착_동_심야버스: d.out ? "서울 밖이라 서울 심야버스 해당 없음" : d.n0 ? "심야버스 정류소 없는 동" : "심야버스 정류소 있는 동",
        택시_요금_추정: won(fare(km) * (d.out ? 1.2 : 1)) + "(서울 택시 미터 요금, 심야 할증 전" + (d.out ? ", 시계 밖 할증 20% 넣음" : "") + ")",
      };
    }
  }
  return out;
}

// 방문객 근처(같은 상권이나 3km 안 상권)에서 고른 시각 뒤로 빈자리를 올린 가게, 덜 붐비는 동 순
function shopsNear(org, i, posts) {
  const n = N.nights[DEMO];
  const out = posts.filter((p) => (p.area === org || kmOf(AI.org[org], AI.org[p.area]) * 1.3 <= 3) && p.idx.some((j) => j >= i)).map((p) => {
    const j = p.idx.find((j) => j >= i), x = n[p.dong], q = pct(x.f[j], x.b[j]);
    return { 가게: `시연 가게(${AI.names[p.dong]} ${p.kind})`, 상권: p.area, 동: AI.names[p.dong], 빈자리_시각: p.idx.map((k) => hh(H[k])).join("·"), 혜택: p.offer + "(가게 QR 결제 때 바로)", 그_동_빈자리_시각_예보: `${hh(H[j])} 평소 대비 ${sgn(q)}, ${level(q)}`, q };
  }).sort((a, b) => a.q - b.q).map(({ q, ...r }) => r);
  return out.length ? out : "이 근처에 빈자리를 올린 가게 없음(시연에서는 2단계 사장님 비서에서 올림)";
}

// 사장님 비서: 고를 수 있는 값만 받음(자유 글 없음)
function shopInput(body) {
  const s = shopOf(body);
  if (!s) return null;
  const n = N.nights[DEMO], codes = AI.orgCodes[s.area], x = n[s.dong];
  return {
    시연_밤: nightName(DEMO) + " 밤, 저녁 6시 AI 예보",
    상권: s.area, 가게_동: AI.names[s.dong], 업종: s.kind, 혜택: s.offer,
    빈자리_시각: s.idx.map((i) => hh(H[i])),
    가게_동_시간별_예보: H.map((h, i) => `${hh(h)} ${sgn(pct(x.f[i], x.b[i]))}`).join(", "),
    빈자리_시각_동별_예보: s.idx.map((i) => ({ 시각: hh(H[i]), 동: codes.map((c) => `${AI.names[c]} ${sgn(pct(n[c].f[i], n[c].b[i]))}(${level(pct(n[c].f[i], n[c].b[i]))})`).join(", ") })),
    밤_외국인_비율: AI.foreign[s.area] + "%(서울 평균 1.6%)",
    붐빔_기준: RULE,
  };
}

// 서울시 보고서: 고른 밤 하루의 상권별 결과를 서버가 직접 셈(화면에서 숫자를 받지 않음)
function reportInput(key) {
  const n = N.nights[key];
  if (!n) return null;
  const busy = (v, b) => v > b * 1.1;
  let act = 0, ai = 0, lw = 0, fa = 0;
  const rows = ORGS.map((k) => {
    const cs = AI.orgCodes[k];
    let a = 0, m = 0, l = 0, peak = { p: -999 };
    for (const c of cs) H.forEach((h, i) => {
      const x = n[c];
      if (busy(x.a[i], x.b[i])) { a++; if (busy(x.f[i], x.b[i])) m++; if (busy(x.l[i], x.b[i])) l++; } else if (busy(x.f[i], x.b[i])) fa++;
      const p = pct(x.f[i], x.b[i]);
      if (p > peak.p) peak = { p, c, i, 동: AI.names[c], 시각: hh(h) };
    });
    act += a; ai += m; lw += l;
    // 예보로 가장 붐빌 곳 → 같은 시각 같은 상권이나 3km 안 상권에서 예보가 가장 덜 붐비는 동(손님을 나눌 곳)
    const alt = ORGS.filter((o) => o === k || kmOf(AI.org[k], AI.org[o]) * 1.3 <= 3).flatMap((o) => AI.orgCodes[o].map((c) => [o, c])).filter(([, c]) => c !== peak.c)
      .map(([o, c]) => ({ o, c, p: pct(n[c].f[peak.i], n[c].b[peak.i]) })).sort((x, y) => x.p - y.p)[0];
    return { 상권: k, 실제_붐빈_칸: a, AI_맞힌_칸: m, 지난주_그대로_맞힌_칸: l, 예보로_가장_붐빌_곳: `${peak.동} ${peak.시각} 평소 대비 ${sgn(peak.p)}`,
      손님을_나눌_곳: alt && alt.p < peak.p ? `같은 시각 ${AI.names[alt.c]}(${alt.o}) ${sgn(alt.p)}` : "3km 안에 더 한산한 동 없음", 밤_외국인_비율: AI.foreign[k] + "%" };
  }).sort((x, y) => y.실제_붐빈_칸 - x.실제_붐빈_칸);
  const late = [];
  for (const c of N.codes) H.forEach((h, i) => { if (h <= 2 && busy(n[c].f[i], n[c].b[i])) late.push({ 동: AI.names[c], 시각: hh(h), AI_예보_평소_대비: sgn(pct(n[c].f[i], n[c].b[i])), 실제_평소_대비: sgn(pct(n[c].a[i], n[c].b[i])) }); });
  return {
    밤: nightName(key),
    자료: "서울 생활인구(OA-23016) 지난 밤 시험, 19시~새벽 3시, 번화가 10곳 19개 동 × 9시각 = 171칸(칸은 동 하나×1시간), " + RULE,
    합계: { 실제_붐빈_칸: act, AI_맞힌_칸: ai, 지난주_그대로_맞힌_칸: lw, AI_헛경보_칸: fa },
    상권별: rows,
    "0~2시_붐빔_예보(주민_소음_주의_알림)": late.slice(0, 12),
    "0~2시_붐빔_예보_칸_수": late.length,
  };
}

// ---------- Claude ----------
const PLAN_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 방문객 비서다. 서울 번화가에 온 방문객(외국인 관광객 포함)에게 오늘 밤 붐빌 곳 대신 빈자리가 난 골목 가게와 혜택, 덜 붐비는 시각, 막차 뒤 숙소·집까지 갈 길을 알려 준다.
규칙
- 사용자가 쓴 언어로 답한다(한국어, English, 中文, 日本語, ภาษาไทย 등). 동 이름은 그 언어로 옮기고 처음 한 번은 한글 이름을 괄호에 붙인다
- 밤 나들이 질문이면 먼저 night_lookup 도구를 꼭 부른다. 숫자(인구, 평소 대비 %, 거리, 요금, 막차 시각)는 도구 결과에 있는 것만 쓰고 계산하거나 지어내지 않는다
- 상권은 도구 설명의 10곳 중 사용자가 말한 곳과 가장 가까운 곳으로 고른다(예: 연남·상수 → 홍대·합정, 명동·광장시장·동대문 → 종로·을지로, 신논현 → 강남역), 시각을 말하지 않았으면 22:00
- 숙소·집 동네를 말했을 때만 destination을 넣는다(외국어 이름은 한글 행정동·시·구 이름으로 옮김, 예: Myeongdong → 명동, Hapjeong → 합정동)
- 답은 아래 순서, 전체 10줄 안
  1) 한 줄 결론: 그 시각 사용자가 있는 곳이 얼마나 붐빌지(평소 대비 %), 그래서 어디로 가면 좋은지
  2) 빈자리 가게 1~2줄: 도구의 「빈자리_올린_골목_가게」가 목록이면 그 가게를 먼저, 동·빈자리 시각·그 동 예보 %·혜택을 넣고 「가게 QR을 찍고 결제하면 바로 할인」이라고 쓴다, 목록이 아니면 덜 붐비는 동과 더 늦은 덜 붐비는 시각을 권한다
  3) 다른 선택 1줄: 같은 상권의 덜 붐비는 동, 더 늦은 시각, 가까운 덜 붐비는 상권 중 도구 결과에 있는 것, 「근처_서울시_달빛야장」이 있을 때만 그 이름을 붙임
  4) 귀가 1~2줄: 도구에 「귀가」가 있으면 막차와 막차 뒤 방법(도착 동 심야버스 유무, 택시 요금 추정), 없으면 숙소·집 동네를 알려 주면 귀가 길도 짜 준다는 한 줄
  5) 마지막에 짧게: 지난 밤(시연 밤) 예보로 보여 주는 시연
- 「덜 붐빈다」는 늘 비교 대상을 붙여 쓴다(예: 서교동보다 덜 붐빔), 도구의 「붐빔」 값이 「붐빔」·「매우 붐빔」인 곳을 한산하다고 쓰지 않는다, 「평소 수준」·「한산」인 동·시각(빈자리 가게의 빈자리 시각 포함)이 있으면 그것을 먼저 권한다
- 줄 안은 마침표로 나누지 말고 쉼표로 잇는다, 「—」 대시를 쓰지 않는다, 술을 더 마시라고 권하지 않는다
- 밤 나들이·귀가와 상관없는 부탁은 도구를 부르지 않고 사용자 언어로 한 줄 정중히 거절하고, 상권과 시각을 알려 달라고 덧붙인다`;

const SHOP_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 사장님 비서다. 골목 가게 사장님이 고른 빈자리 시각과 혜택으로, 그 동 인파 예보를 근거로 방문객 비서에 올릴 빈자리 혜택 글을 쓴다. 올린 글은 근처 붐비는 곳에 있는 방문객에게 방문객 비서가 안내한다.
입력은 상권, 가게가 있는 동, 업종, 혜택, 빈자리 시각, 그 동의 시간별 예보(평소 대비 %), 빈자리 시각의 동별 예보, 이 상권 밤 외국인 비율이다.
규칙
- 숫자는 입력에 있는 것만 쓰고 지어내지 않는다, 가게 이름·메뉴·가격은 지어내지 않고 「우리 가게」로 쓴다
- 아래 순서, 마크다운
  ## 사장님께
  한국어 2줄: ① 가게 동이 빈자리 시각에 같은 상권의 다른 동보다 덜 붐비는지(근거 숫자) ② 그래서 그 시각에 글을 올리면 방문객 비서가 붐비는 동 손님에게 우리 가게를 안내한다는 것, 손님은 가게 QR을 찍고 결제하면 혜택을 바로 받는다는 것
  ## 빈자리 글
  다섯 언어를 아래 순서로 한 줄씩, 「- **언어 이름**: 제목 한 마디 / 본문 한 문장(빈자리 시각과 혜택을 꼭 넣음)」
  한국어, English, 中文(简体), 日本語, ภาษาไทย
- 과장 광고(최고, 무조건 등)와 술을 더 마시라고 권하는 말은 쓰지 않는다, 「—」 대시를 쓰지 않는다`;

const REPORT_SYSTEM = `너는 서울시·자치구 담당자에게 보내는 「밤예보 AI 지난밤 보고서」를 쓰는 서울시·자치구 비서다.
입력은 고른 밤 하루의 번화가 10곳(19개 동) 결과다. 상권별 실제 붐빈 칸, 저녁 6시 AI 예보가 미리 맞힌 칸, 지난주 그대로가 맞힌 칸, AI 헛경보 칸, 예보로 가장 붐빌 곳과 같은 시각 손님을 나눌 곳(3km 안 덜 붐비는 동), 밤 외국인 비율, 0~2시 붐빔 예보(주민 소음 주의 알림)가 들어 있다.
규칙
- 숫자는 입력에 있는 것만 쓰고 지어내지 않는다, 첫머리에 지난 밤 시험 자료라는 점과 붐빔 기준을 한 번 밝힌다
- 쉬운 한국어, 아래 순서, 표는 마크다운 표 하나만
  ## 지난밤 한눈에 (2줄)
  ## 상권별 붐빔과 예보 (표: 상권, 실제 붐빈 칸, AI 맞힘, 지난주 그대로 맞힘, 예보로 가장 붐빌 곳, 손님을 나눌 곳, 상위 6곳)
  ## 다음 같은 밤 할 일 (3개, 각각 「어디, 몇 시, 근거 숫자, 할 일」 한 줄, 할 일은 붐빌 동 손님을 나눌 동의 골목 가게로 안내, 빈자리 가게 모으기, 다국어 안내, 주민 소음 주의 알림, 대중교통 증편 검토 중에서)
  ## 다음 주 확인할 것 (2줄)
- 외국인 비율이 높은 상권은 다국어 안내를 함께 제안한다
- 줄 안은 쉼표로 잇고 「—」 대시를 쓰지 않는다`;

const TOOL = {
  name: "night_lookup",
  description: "밤예보 AI 시연 자료에서 시연 밤(" + nightName(DEMO) + ") 한 상권의 저녁 6시 AI 인파 예보를 찾는다: 시각별(19:00~03:00) 상권 예보, 고른 시각의 동별 예보(덜 붐비는 순), 더 늦은 덜 붐비는 시각, 덜 붐비는 근처 상권, 근처에서 빈자리를 올린 골목 가게와 혜택, 밤 외국인 비율, 근처 서울시 달빛야장, destination을 주면 막차·도착 동 심야버스·택시 요금 추정. 상권: " + ORGS.join(", "),
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      area: { type: "string", enum: ORGS },
      hour: { type: "string", description: "보고 싶은 시각 HH:00(24시간제, 19:00~03:00), 모르면 22:00" },
      destination: { type: "string", description: "숙소·집이 있는 서울 행정동 이름(구 이름을 붙여도 됨) 또는 서울 밖 시·구 이름, 말하지 않았으면 빈 문자열" },
    },
    required: ["area", "hour", "destination"],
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

async function plan(env, q, posts) {
  const c = client(env);
  const messages = [{ role: "user", content: q }];
  let facts = null;
  for (let turn = 0; turn < 4; turn++) {
    const r = await c.beta.messages.create({ ...base(env, 3000), system: PLAN_SYSTEM, tools: [TOOL], tool_choice: { type: "auto" }, messages });
    if (r.stop_reason === "refusal") return { text: "이 질문에는 답할 수 없어요, 상권과 시각을 알려 주세요", facts };
    if (r.stop_reason !== "tool_use") return { text: textOf(r), facts };
    messages.push({ role: "assistant", content: r.content });
    const results = r.content.filter((b) => b.type === "tool_use").map((b) => {
      const out = b.name === "night_lookup" ? lookup(b.input || {}, posts) : { error: "없는 도구" };
      if (!out.error) facts = out;
      return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out), is_error: !!out.error };
    });
    messages.push({ role: "user", content: results });
  }
  return { text: "계획을 끝까지 만들지 못했어요, 상권과 시각을 넣어 다시 물어봐 주세요", facts };
}
async function once(env, system, input, max) {
  const r = await client(env).beta.messages.create({ ...base(env, max), system, messages: [{ role: "user", content: JSON.stringify(input) }] });
  if (r.stop_reason === "refusal") return { text: "글을 만들지 못했어요" };
  return { text: textOf(r) };
}

// ---------- AI 없이 돌려줄 예시 답(열쇠 없음·한도 넘음·오류 때) ----------
const AREA = { 홍대: "홍대·합정", 합정: "홍대·합정", 연남: "홍대·합정", 상수: "홍대·합정", hongdae: "홍대·합정", hapjeong: "홍대·합정", 弘大: "홍대·합정", 弘益: "홍대·합정", ฮงแด: "홍대·합정",
  강남: "강남역", 신논현: "강남역", gangnam: "강남역", 江南: "강남역", คังนัม: "강남역", 을지로: "종로·을지로", 종로: "종로·을지로", 명동: "종로·을지로", 동대문: "종로·을지로",
  euljiro: "종로·을지로", jongno: "종로·을지로", myeongdong: "종로·을지로", 明洞: "종로·을지로", 乙支路: "종로·을지로", 사당: "사당", 잠실: "잠실", jamsil: "잠실", 신촌: "신촌", sinchon: "신촌",
  건대: "건대입구", konkuk: "건대입구", 신림: "신림", 이태원: "이태원", itaewon: "이태원", 梨泰院: "이태원", อิแทวอน: "이태원", 성수: "성수", seongsu: "성수", 圣水: "성수", 聖水: "성수" };
// 외국어로 쓴 숙소 동네 → 한글 이름(예시 답에서만 씀, AI는 스스로 옮김)
const DEST_X = { myeongdong: "명동", 明洞: "명동", เมียงดง: "명동", hongdae: "홍대", 弘大: "홍대", ฮงแด: "홍대", hapjeong: "합정동", gangnam: "강남", 江南: "강남", คังนัม: "강남",
  itaewon: "이태원", 梨泰院: "이태원", อิแทวอน: "이태원", jamsil: "잠실", seongsu: "성수", sinchon: "신촌", euljiro: "을지로", jongno: "종로", dongdaemun: "동대문", 東大門: "동대문", 东大门: "동대문", insadong: "인사동", 仁寺洞: "인사동" };
function guessPlanInput(q) {
  const low = q.toLowerCase();
  const hits = Object.keys(AREA).map((k) => [k, low.indexOf(k.toLowerCase())]).filter((p) => p[1] >= 0).sort((a, b) => a[1] - b[1]);
  const area = hits.length ? AREA[hits[0][0]] : "홍대·합정", areaWord = hits.length ? hits[0][0] : "";
  let h = 22;
  const m = low.match(/(\d{1,2})\s*(시|時|点|點|pm|am|:\d\d|\s*ทุ่ม)/);
  if (m) { h = +m[1]; if (/pm|ทุ่ม/.test(m[2]) && h < 12) h = /ทุ่ม/.test(m[2]) ? h + 18 : h + 12; if (/am/.test(m[2]) && h === 12) h = 0; if (h >= 4 && h <= 11 && !/am/.test(m[2])) h += 12; }
  if (h === 24 || (h === 12 && m && !/pm/.test(m[2]))) h = 0; // 밤 「12시」「12:30」은 자정(12pm만 낮)
  if (h > 3 && h < 19) h = 19; // 예보가 없는 낮 시각은 가장 이른 저녁 7시로
  // 도착: 한글 낱말을 동·시 이름으로 찾아봄(지금 있는 상권 이름은 뺌, 다른 번화가 이름(명동 등)은 숙소일 수 있어 둠)
  const words = q.split(/[^가-힣0-9·]+/).map((w) => w.replace(/(으로|까지|에서|로|에|가|는|은|을|를)$/, "")).filter((w) => w.length >= 2 && w !== areaWord && AREA[w] !== area && !/시$|밤|오늘|놀고|가려고|가고|싶어|어디|숙소|너무|붐벼/.test(w));
  let dest = words.find((w) => findDest(w)) || "";
  // 외국어 숙소 이름(I stay in Myeongdong 등): 지금 있는 상권 이름이 아닌 것 중 처음 나온 것
  if (!dest) { const x = Object.keys(DEST_X).map((k) => [k, low.indexOf(k.toLowerCase())]).filter((p) => p[1] >= 0 && p[0] !== areaWord && AREA[DEST_X[p[0]]] !== area).sort((a, b) => a[1] - b[1])[0];
    if (x && findDest(DEST_X[x[0]])) dest = DEST_X[x[0]]; }
  return { area, hour: hh(h === 24 ? 0 : h), destination: dest };
}
function planFallback(q, why, posts = []) {
  const f = lookup(guessPlanInput(q), posts);
  if (f.error) return { text: f.error, facts: null, fallback: why };
  const d = f.고른_시각_동별_덜_붐비는_순, top = d[0], hot = d[d.length - 1], sh = f.빈자리_올린_골목_가게;
  const later = f.이_상권_더_늦은_덜_붐비는_시각.filter((x) => x.붐빔 === "평소 수준" || x.붐빔 === "한산"); // 붐빔 기준 아래인 시각만 권함
  const lines = [
    `${f.상권} ${f.고른_시각}: ${hot.동} 평소 대비 ${hot.평소_대비}(${hot.붐빔})` + (d.length > 1 ? `, ${top.동}은 ${top.평소_대비}(${top.붐빔})로 ${hot.동}보다 덜 붐벼요` : ""),
    ...(Array.isArray(sh) ? sh.slice(0, 2).map((x) => `- 빈자리: ${x.가게} ${x.빈자리_시각}, ${x.그_동_빈자리_시각_예보}, ${x.혜택}`) : []),
    ...(Array.isArray(f.덜_붐비는_근처_상권) ? [`- ${f.상권}보다 덜 붐비는 근처 상권: ${f.덜_붐비는_근처_상권.map((x) => `${x.상권} ${x.평소_대비}(${x.붐빔}, ${x.거리_km}km)`).join(", ")}`] : []),
    ...(later.length ? [`- 더 늦게 오면: ${later.map((x) => `${x.시각} ${x.평소_대비}(${x.붐빔})`).join(", ")}`] : []),
    ...(f.근처_서울시_달빛야장 ? [`- 근처 달빛야장: ${f.근처_서울시_달빛야장.map((x) => x.replace(/\(.*/, "")).join("·")}`] : []),
    typeof f.귀가 === "object" ? `- 귀가: ${f.귀가.도착}까지 ${f.귀가.거리_km}km, ${f.귀가.막차}, ${f.귀가.도착_동_심야버스}, 택시 ${f.귀가.택시_요금_추정}` : "- 숙소·집 동네를 알려 주면 귀가 길도 짜 드려요",
    `(${f.시연_밤})`,
  ];
  // 한글이 없는 질문(외국어): 물은 말로 첫 줄을 붙임(AI가 끊겼을 때만 나오는 예시 답)
  if (!/[가-힣]/.test(q)) lines.unshift("AI reply in your language is reconnecting, here are the forecast numbers (in Korean) for now");
  return { text: lines.join("\n"), facts: f, fallback: why };
}
function shopFallback(x, why) {
  const text = [
    "## 사장님께",
    `${x.빈자리_시각_동별_예보.map((r) => `${r.시각} ${r.동}`).join(" / ")}(평소 대비 예보), 그 시각에 빈자리를 올리면 방문객 비서가 붐비는 동 손님에게 우리 가게를 안내해요`,
    "## 빈자리 글",
    `- **한국어**: 오늘 밤 ${x.빈자리_시각.join("·")} 빈자리 / 우리 가게 QR로 결제하면 ${x.혜택}`,
    `- **English**: Seats free tonight ${x.빈자리_시각.join(", ")} / pay with our QR code (AI 연결 뒤 다섯 언어로 씀)`,
  ].join("\n");
  return { text, fallback: why };
}
function reportFallback(x, why) {
  const t = x.합계;
  const text = [
    "## 지난밤 한눈에",
    `${x.밤} 번화가 10곳 실제 붐빈 칸 ${t.실제_붐빈_칸}개, 저녁 6시 AI 예보가 ${t.AI_맞힌_칸}개, 지난주 그대로가 ${t.지난주_그대로_맞힌_칸}개를 미리 맞힘(AI 헛경보 ${t.AI_헛경보_칸}칸)`,
    "## 상권별(예시 답, AI 연결 전)",
    ...x.상권별.slice(0, 5).map((r) => `- ${r.상권}: 붐빈 칸 ${r.실제_붐빈_칸}, AI ${r.AI_맞힌_칸}, 가장 붐빌 곳 ${r.예보로_가장_붐빌_곳}, 나눌 곳 ${r.손님을_나눌_곳}`),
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

async function cached(keyText, make) {
  const key = new Request("https://cache.bamyebo/" + encodeURIComponent(keyText).slice(0, 1500));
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
// AI를 부르거나(열쇠·한도·오류를 살펴) 예시 답으로 감
async function run(env, ip, call, fallback) {
  if (!apiKey(env)) return fallback("AI 열쇠 연결 전");
  const stop = allow(ip);
  if (stop) return fallback(stop);
  try { return { ...(await call()), model: env.MODEL || "claude-opus-5-5" }; } catch (e) { return fallback("AI 호출이 잠시 안 됨"); }
}

async function handle(req, env, kind) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  if (!body || typeof body !== "object") return json({ error: "잘못된 요청" }, 400);
  const ip = req.headers.get("cf-connecting-ip") || "x";
  if (kind === "plan") {
    const q = String(body.q || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200);
    if (!q) return json({ error: "질문을 넣어 주세요" }, 400);
    const posts = postsOf(body.posts);
    const pk = posts.map((p) => [p.area, p.dong, p.kind, p.offer, p.idx.join(".")].join(",")).join(";");
    return cached("plan|" + DEMO + "|" + pk + "|" + q, () => run(env, ip, () => plan(env, q, posts), (why) => planFallback(q, why, posts)));
  }
  if (kind === "shop") {
    const x = shopInput(body);
    if (!x) return json({ error: "상권·업종·빈 시간·혜택을 골라 주세요" }, 400);
    return cached("shop|" + JSON.stringify(x), async () => ({ ...(await run(env, ip, () => once(env, SHOP_SYSTEM, x, 2500), (why) => shopFallback(x, why))), input: x }));
  }
  const x = reportInput(String(body.night || ""));
  if (!x) return json({ error: "그 밤 자료가 없어요" }, 400);
  return cached("report|" + JSON.stringify(x), async () => ({ ...(await run(env, ip, () => once(env, REPORT_SYSTEM, x, 4000), (why) => reportFallback(x, why))), input: x }));
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === "POST" && u.pathname === "/api/plan") return handle(req, env, "plan");
    if (req.method === "POST" && u.pathname === "/api/shop") return handle(req, env, "shop");
    if (req.method === "POST" && u.pathname === "/api/report") return handle(req, env, "report");
    if (u.pathname === "/api/status") return json({ ai: !!apiKey(env), model: env.MODEL || "claude-opus-5-5", night: DEMO });
    return env.ASSETS.fetch(req);
  },
};

export { lookup, findDest, guessPlanInput, planFallback, shopInput, reportInput, postsOf, KINDS, OFFERS };
