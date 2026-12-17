// 실제 Claude API를 부르지 않고 서비스 흐름을 시험(기획자 12/02 지시)
// Anthropic SDK 자리에 가짜 모델을 끼워: 방문객 비서는 1번째 부름에 night_lookup 도구 호출, 2번째에 도구 결과로 답 → 서버가 도구를 제대로 돌리는지, 오류·거절·열쇠 없음 때 예시 답으로 가는지 봄
// 시연 밤 2026-09-05(토 서울세계불꽃축제, 합정동 매우 붐빔·서교동 평소), 사장님 가게 솥밥 골목집(서교동)·맞춤 추천(public/rank.js, 매우 붐빈 동 가게는 뺌)·1회용 QR 쿠폰 혜택·귀가·서울시 보고서
// 실행: node test/가짜AI_시험.mjs
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
let src = fs.readFileSync(path.join(dir, "../src/index.js"), "utf8")
  .replace('import Anthropic from "@anthropic-ai/sdk";', "const Anthropic = globalThis.__FakeAnthropic;")
  .replace('import AI from "./ai.json";', 'import AI from "../src/ai.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops.json";', 'import SHOPDATA from "../public/shops.json" with { type: "json" };')
  .replace('import SHOPDATA from "../public/shops_before.json";', 'import SHOPDATA from "../public/shops_before.json" with { type: "json" };')
  .replace('from "./seoul.js";', 'from "../src/seoul.js";')
  .replace('from "./spop.js";', 'from "../src/spop.js";').replace('from "./scan.js";', 'from "../src/scan.js";');
const tmp = path.join(dir, ".index_가짜.mjs"); fs.writeFileSync(tmp, src);
const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => store.set(k.url, r) } };
const log = []; let mode = "ok";
// 가짜 모델의 도구 입력: 질문 글에서 짐작(진짜 모델처럼 strict 6칸을 모두 채움)
const fakeInput = (q) => ({
  area: q.includes("강남") ? "강남역" : "홍대·합정",
  hour: /หลังงาน|หลังดอกไม้ไฟ|행사 끝|불꽃 끝/.test(q) ? "22:00" : /1시|1am/.test(q) ? "01:00" : "22:00",
  destination: /เมียงดง|Myeongdong|명동/.test(q) ? "명동" : /화곡/.test(q) ? "화곡" : "",
  menu: /한식/.test(q) ? "한식" : "",
  budget: /2만/.test(q) ? 20000 : 0,
  people: /넷이/.test(q) ? 4 : /2 คน/.test(q) ? 2 : 0,
});
globalThis.__FakeAnthropic = class { constructor(o) { this.key = o.apiKey; this.beta = { messages: { create: async (req) => {
  log.push(req);
  if (mode === "error") throw new Error("가짜 오류");
  if (mode === "refusal") return { stop_reason: "refusal", content: [] };
  const last = req.messages[req.messages.length - 1];
  if (req.tools && typeof last.content === "string") return { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "night_lookup", input: fakeInput(last.content) }] };
  if (req.tools) { const r = JSON.parse(last.content[0].content); const rc = r.맞춤_추천;
    return { stop_reason: "end_turn", content: [{ type: "text", text: "가짜 답: " + (r.error || r.상권 + " " + r.고른_시각 + (typeof rc === "object" ? " 1위 " + rc.순서[0]?.가게 : " 추천 없음")) }] }; }
  const x = JSON.parse(last.content);
  return { stop_reason: "end_turn", content: [{ type: "text", text: x.상권별 ? "## 가짜 보고서 " + x.상권별.length + "줄" : "## 가짜 빈자리 글 " + x.오늘_상태 + " " + x.올린_빈자리 }] };
} } }; } };
const M = await import(tmp), W = M.default;
const env = { CLAUDE_API_KEY: "가짜", MODEL: "claude-opus-5-5", EFFORT: "low", OLD_AI: "1", ASSETS: { fetch: () => new Response("x") } };
const noKey = { ...env, CLAUDE_API_KEY: undefined };
const post = (p, b, e = env, ip = "1.1.1.1") => W.fetch(new Request("https://x" + p, { method: "POST", body: JSON.stringify(b), headers: { "cf-connecting-ip": ip } }), e).then((r) => r.json());
let fail = 0; const ok = (n, c, d) => { console.log((c ? "통과 " : "실패 ") + n + (c ? "" : " → " + JSON.stringify(d).slice(0, 500))); if (!c) fail++; };
const OWNER = { status: "여유", seats: 6, hours: [21, 22, 23], offer: 2000 };
const YOUTH = "한식, 넷이서 1인 2만 원";
const THAI = "หลังดอกไม้ไฟจบไปไหนต่อดี พักที่เมียงดง 2 คน"; // 화면(public/index.html)과 같은 질문

const st = await (await W.fetch(new Request("https://x/api/status"), env)).json();
ok("상태: CLAUDE_API_KEY를 읽고 시연 밤 9/5", st.night === "2026-09-05" && st.ai === true, st);
{ // AI_OFF="1"이면 열쇠가 있어도 꺼짐, 모델을 부르지 않고 예시 답
  const off = { ...env, AI_OFF: "1" }, n0 = log.length;
  const so = await (await W.fetch(new Request("https://x/api/status"), off)).json();
  ok("끄기: AI_OFF=1이면 상태 ai:false", so.ai === false, so);
  const ro = await (await W.fetch(new Request("https://x/api/plan", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "9.9.9.1" }, body: JSON.stringify({ q: "끄기 시험 질문", now: 21 }) }), off)).json();
  ok("끄기: AI_OFF=1이면 모델을 안 부르고 예시 답", log.length === n0 && ro.fallback, ro);
}
{ // 옛 시연판 세 주소는 OLD_AI 없으면(배포 그대로) 열쇠가 있어도 모델을 안 부르고 예시 답(#62)
  const dep = { ...env, OLD_AI: undefined }, n0 = log.length;
  const a = await post("/api/plan", { q: "옛 판 질문", now: 22 }, dep, "9.9.9.2");
  const b = await post("/api/shop", { status: "여유", seats: 3, hours: [22], offer: 2000 }, dep, "9.9.9.2");
  ok("옛 시연판: 배포 설정이면 AI 안 부름(plan·shop 예시 답 「옛 시연판」)", log.length === n0 && a.fallback === "옛 시연판" && (b.error || b.fallback === "옛 시연판"), { a: a.fallback, b });
}
// 방문객 비서(22:00 청년 넷)
let r = await post("/api/plan", { q: YOUTH, now: 22, owner: OWNER });
ok("청년: 도구를 불러 사실을 찾고 답함", r.text === "가짜 답: 홍대·합정 22:00 1위 솥밥 골목집" && r.facts && !r.fallback && log.length === 2, r);
ok("청년: 도구 결과를 모델에 돌려줌", log[1]?.messages?.[2]?.content?.[0]?.type === "tool_result", log[1]?.messages);
ok("청년: 모델·노력 설정, 시스템 글에 지금 22:00과 불꽃쇼 20:00~21:10, 끝난 뒤 22:00", log[0].model === "claude-opus-5-5" && log[0].output_config.effort === "low" && /지금: 22:00, 오늘 서울세계불꽃축제\(여의도한강공원, 불꽃쇼 20:00~21:10\).*끝난 뒤 볼 시각 22:00/.test(log[0].system), log[0].system?.slice(-80));
const T = log[0].tools?.[0];
ok("청년: 도구는 strict, 6칸 모두 필수, 메뉴는 목록에서만", T?.strict === true && T.input_schema.required.length === 6 && T.input_schema.properties.menu.enum.includes("한식") && T.input_schema.additionalProperties === false, T?.input_schema);
let rc = r.facts?.맞춤_추천;
ok("청년: 추천 순서 솥밥 골목집 → 서교 국밥(빈자리 먼저, 덜 붐비는 동, 가까운 순)", rc?.순서?.map((x) => x.가게).join(",") === "솥밥 골목집,서교 국밥", rc?.순서);
ok("청년: 뺀 가게 메뉴 5·예산 1·빈자리 1·매우 붐빈 합정동 3", rc?.뺀_가게?.메뉴_다름 === 5 && rc.뺀_가게.예산_넘음 === 1 && rc.뺀_가게.빈자리_모자람 === 1 && rc.뺀_가게.매우_붐빈_동_안전 === 3, rc?.뺀_가게);
ok("청년: 22시는 1시간 전 예보(합정동 +55% 매우 붐빔이라 가게 안 보냄, 서교동 +2%)", rc?.기준_시각 === "22:00(1시간 전 예보)" && rc.순서.every((x) => x.동 === "서교동" && x.그_동_예보 === "+2%(보통)") && r.facts.고른_시각_동별_덜_붐비는_순.some((x) => x.동 === "합정동" && x.붐빔 === "붐빔"), rc?.순서);
ok("청년: 혜택은 1회용 QR 쿠폰", /1회용 QR 쿠폰/.test(rc?.순서?.[0]?.혜택), rc?.순서);
// 12/15 새 방법 예보: 9/5 밤 합정 22시 다음 시각도 붐빔이면 더 늦은 시각을 권하지 않고 까닭 문장만(src/index.js later 없을 때)
ok("청년: 더 늦은 시각은 1시간 전 예보가 있는 다음 시각만(낮 12시 예보만 있는 시각은 권하지 않음)", Array.isArray(r.facts?.이_상권_더_늦은_덜_붐비는_시각) ? r.facts.이_상권_더_늦은_덜_붐비는_시각.every((x) => x.예보_종류 === "1시간 전 예보") : /^1시간 전 예보 안에서는 더 늦어도 붐빔 기준 아래로 내려가지 않음/.test(r.facts?.이_상권_더_늦은_덜_붐비는_시각 || ""), r.facts?.이_상권_더_늦은_덜_붐비는_시각);
let n = log.length; r = await post("/api/plan", { q: YOUTH, now: 22, owner: OWNER });
ok("청년: 같은 질문·같은 시각·같은 사장님 값은 저장한 답(다시 안 부름)", r.cached === true && log.length === n, r);
r = await post("/api/plan", { q: YOUTH, now: 22, owner: { ...OWNER, status: "만석" } });
ok("청년: 사장님이 만석으로 바꾸면 새로 부르고 솥밥 골목집이 빠짐", log.length === n + 2 && r.facts?.맞춤_추천?.순서?.[0]?.가게 === "서교 국밥" && r.facts.맞춤_추천.뺀_가게.빈자리_모자람 === 2, r.facts?.맞춤_추천);
r = await post("/api/plan", { q: YOUTH, now: 22, owner: { ...OWNER, hours: [23] } });
ok("청년: 혜택 시간이 아니면 솥밥 골목집 혜택 없음", r.facts?.맞춤_추천?.순서?.[0]?.가게 === "솥밥 골목집" && r.facts.맞춤_추천.순서[0].혜택 === "없음", r.facts?.맞춤_추천?.순서?.[0]);
r = await post("/api/plan", { q: YOUTH, now: 22, owner: { status: "<script>", seats: 99, hours: ["x"], offer: 5000 } });
ok("청년: 방문객 쪽은 틀린 사장님 값을 기본값으로", r.facts?.맞춤_추천?.순서?.[0]?.자리 === "사장님이 올린 빈자리 6자리(여유)", r.facts?.맞춤_추천?.순서?.[0]);
// 21:00 관광객(태국어)
r = await post("/api/plan", { q: THAI, now: 21, owner: OWNER });
ok("관광객: 21시에 22시를 물으면 1시간 전 예보, 명동 귀가", r.facts?.고른_시각_상권?.예보_종류 === "1시간 전 예보" && /명동/.test(r.facts?.귀가?.도착) && /40% 할증/.test(r.facts.귀가.택시_요금_추정), r.facts?.귀가);
ok("관광객: 토요일 막차 23:49~23:58, 21시엔 아직 안 지남", /토요일 방향별 23:49~23:58$/.test(r.facts?.귀가?.막차), r.facts?.귀가?.막차);
r = await post("/api/plan", { q: THAI, now: 19, owner: OWNER });
ok("관광객: 19시에 22시를 물으면 낮 12시 예보", r.facts?.고른_시각_상권?.예보_종류 === "낮 12시 예보", r.facts?.고른_시각_상권);
r = await post("/api/plan", { q: "화곡 가야 해, 1시", now: 0, owner: OWNER });
ok("귀가: 0시에는 막차 이미 지남, 합승 1:00·1:30, 심야 요금", /이미 지남/.test(r.facts?.귀가?.막차) && /1:00·1:30/.test(r.facts.귀가.귀가_합승) && /화곡/.test(r.facts.귀가.도착), r.facts?.귀가);
r = await post("/api/plan", { q: "강남 1시 어디", now: 22 });
ok("방문객: 강남 질문에는 홍대 가게를 안 보냄", typeof r.facts?.맞춤_추천 === "string", r.facts?.맞춤_추천);
r = await post("/api/plan", { q: YOUTH, now: 12 }); n = log.length;
ok("방문객: 예보 없는 now는 22시로", /지금 22:00/.test(r.facts?.시연_밤), r.facts?.시연_밤);
mode = "error"; r = await post("/api/plan", { q: "강남 1시 어디 가", now: 22 });
ok("방문객: AI 오류면 예시 답", !!r.fallback && !!r.text, r);
mode = "refusal"; r = await post("/api/plan", { q: "강남 1시 어디 가지", now: 22 });
ok("방문객: 거절이면 안내 문구", r.text?.includes("답할 수 없어요"), r);
mode = "ok"; r = await post("/api/plan", { q: YOUTH, now: 22, owner: { ...OWNER, seats: 7 } }, noKey); // 캐시와 다른 열쇠(사장님 값)로
ok("방문객: 열쇠 없으면 예시 답에 추천 순서·뺀 가게", !!r.fallback && /1\. 솥밥 골목집/.test(r.text) && /뺀 가게: 메뉴 다름 5곳/.test(r.text) && /매우 붐빈 동 안전 3곳/.test(r.text), r.text);
ok("방문객: 예시 답은 덜 붐빈 곳에 비교 대상과 붐빔 정도", /합정동 평소 대비 \+\d+%\(붐빔\), 서교동은 \+2%\(보통\)로 합정동보다 덜 붐벼요/.test(r.text), r.text);
r = await post("/api/plan", { q: THAI, now: 21, owner: { ...OWNER, seats: 7 } }, noKey);
ok("방문객: 태국어 질문 예시 답은 본문까지 태국어(추천 셋·명동 귀가), 한국어 문장 없음", /^ตอนนี้ AI ยังไม่เชื่อมต่อ/.test(r.text) && /1\. 솥밥 골목집: เดิน \d+ นาที/.test(r.text) && /กลับ 중구 명동: แท็กซี่ประมาณ ₩[\d,]+/.test(r.text) && !/귀가|평소 대비|걸어서/.test(r.text), r.text);
r = await post("/api/plan", { q: "" }); ok("방문객: 빈 질문 막음", r.error === "질문을 넣어 주세요", r);
// 짐작(예시 답용)
const g = (q, now) => M.guessPlanInput(q, now);
ok("짐작: 「한식, 넷이서 1인 2만 원」 → 한식·20,000·4명·지금 시각", JSON.stringify(g(YOUTH, 22)) === JSON.stringify({ area: "홍대·합정", hour: "22:00", destination: "", menu: "한식", budget: 20000, people: 4 }), g(YOUTH, 22));
ok("짐작: 태국어 불꽃 끝난 뒤·명동 숙소·2명 → 22:00", JSON.stringify(g(THAI, 21)) === JSON.stringify({ area: "홍대·합정", hour: "22:00", destination: "명동", menu: "", budget: 0, people: 2 }), g(THAI, 21));
ok("짐작: Hongdae 11pm → 홍대·합정 23:00", g("Hongdae 11pm").area === "홍대·합정" && g("Hongdae 11pm").hour === "23:00", g("Hongdae 11pm"));
ok("짐작: 홍대에 있고 숙소가 명동이면 명동이 도착", g("홍대 11시 너무 붐벼, 숙소는 명동").destination === "명동", g("홍대 11시 너무 붐벼, 숙소는 명동"));
ok("짐작: 강남에서 잠실 가면 잠실이 도착", g("강남에서 2시까지 놀고 잠실 가").destination === "잠실" && g("강남에서 2시까지 놀고 잠실 가").area === "강남역", g("강남에서 2시까지 놀고 잠실 가"));
ok("짐작: 영어 I stay in Myeongdong이면 명동이 도착", g("Hongdae 11pm is packed. Where can I go? I stay in Myeongdong").destination === "명동");
ok("짐작: 강남에 있으면 Gangnam은 도착으로 안 씀", g("Gangnam 1am where to go").destination === "");
ok("짐작: 밤 「12시」는 0시, 낮 5pm은 저녁 7시로", g("홍대 12시 어디").hour === "00:00" && g("Hongdae 5pm").hour === "19:00" && g("Hongdae 12:30").hour === "00:00" && g("Hongdae 12pm").hour === "19:00");
ok("짐작: 「2시간 안쪽」「2時間」은 시각이 아님(지금 22시 그대로)", g("4명 한식 2시간 안쪽", 22).hour === "22:00" && g("弘大 2時間くらい", 22).hour === "22:00", g("4명 한식 2시간 안쪽", 22));
ok("짐작: 태국어 ฮงแด 5 ทุ่ม → 23:00", g("ฮงแด 5 ทุ่ม คนเยอะ").hour === "23:00", g("ฮงแด 5 ทุ่ม คนเยอะ"));
ok("짐작: 1만5천 원·₩18,000 예산", g("1.5만 원 이하 고기").budget === 15000 && g("고기 ₩18,000").budget === 0 && g("고기 18,000원").budget === 18000 && g("고기 1.5만원").menu === "고기·구이");
r = await post("/api/plan", { q: "건대 10시 어디" }, noKey); ok("건대입구면 근처 달빛야장 건대 맛의거리", /건대 맛의거리/.test(r.text) && /17~24시/.test(r.facts?.근처_서울시_달빛야장?.[0]), r.text);
r = await post("/api/plan", { q: "홍대 10시 어디" }, noKey); ok("근처에 없으면 달빛야장 안 씀", !/달빛야장/.test(r.text) && !r.facts?.근처_서울시_달빛야장, r.text);
ok("옛 이름: 봉천 → 관악구 청룡동, 화곡 → 강서구 화곡본동", M.findDest("봉천")?.name.includes("청룡동") && M.findDest("화곡")?.name.includes("화곡본동"));
// 사장님 비서(18:00)
n = log.length; r = await post("/api/shop", OWNER);
ok("사장님: AI가 빈자리 글을 씀(서교동 낮 12시 예보, 옆 합정동 19시 1시간 전 예보, 불꽃쇼 시각 넣어 보냄)", r.text === "## 가짜 빈자리 글 여유 6자리" && log.length === n + 1 && /^서교동: 19:00 [+-]\d+%/.test(r.input?.우리_동_낮12시_예보) && /^합정동/.test(r.input?.옆_동_낮12시_예보) && /^합정동 19:00 \+\d+%\((약간 )?붐빔/.test(r.input?.옆_동_19시_1시간_앞_예보) && /불꽃쇼 20:00~21:10/.test(r.input?.오늘_알림), r);
ok("사장님: 수수료는 사용 완료 건만 1,000원", /사용 완료/.test(r.input?.수수료) && /1,000원/.test(r.input.수수료), r.input?.수수료);
r = await post("/api/shop", { ...OWNER, status: "만석", seats: 3 }, noKey);
ok("사장님: 만석이면 빈자리 0, 예시 답은 한 줄 안내", r.input?.올린_빈자리 === "0자리" && /만석이라 추천에 뜨지 않아요/.test(r.text), r);
r = await post("/api/shop", { ...OWNER, hours: [2] }, noKey); ok("사장님: 열쇠 없으면 예시 글도 다섯 언어", !!r.fallback && /## 빈자리 글/.test(r.text) && ["한국어", "English", "中文", "日本語", "ไทย"].every((l) => r.text.includes("**" + l + "**")) && !/없음 할인|쿠폰으로 없음/.test(r.text), r);
r = await post("/api/shop", { ...OWNER, offer: 5000 }); ok("사장님: 고를 수 없는 혜택은 막음", !!r.error, r);
r = await post("/api/shop", { ...OWNER, hours: [12] }); ok("사장님: 예보 없는 시각은 막음", !!r.error, r);
r = await post("/api/shop", { ...OWNER, seats: 2.5 }); ok("사장님: 빈자리 수가 정수가 아니면 막음", !!r.error, r);
r = await post("/api/shop", { ...OWNER, status: "아무거나" }); ok("사장님: 상태는 여유·보통·만석만", !!r.error, r);
// 서울시·자치구 비서(다음 날 9:00)
r = await post("/api/report", { night: "2026-09-05" });
ok("보고서: AI가 상권 표로 씀", /^## 가짜 보고서 \d+줄$/.test(r.text) && r.input?.상권별?.length >= 5, r);
const t = r.input?.합계;
ok("보고서: 9/5 1시간 전이 낮 12시·지난주보다 많이 맞힘(이 밤은 낮 12시가 지난주보다 적음, 하루짜리 행사 인파)", t?.실제_붐빈_칸 > 0 && t.한시간앞_맞힌_칸 > t.낮12시_맞힌_칸 && t.한시간앞_맞힌_칸 > t.지난주_그대로_맞힌_칸, t);
const hj = r.input?.상권별?.find((x) => x.상권 === "홍대·합정");
ok("보고서: 상권마다 손님을 나눌 곳, 홍대·합정 붐빈 6칸 중 1시간 전 6칸·낮 12시 0칸, 서교동으로 나눔", r.input?.상권별.every((x) => x.손님을_나눌_곳) && hj?.실제_붐빈_칸 === 6 && hj.한시간앞_맞힌_칸 === 6 && hj.낮12시_맞힌_칸 === 0 && /서교동/.test(hj.손님을_나눌_곳), hj);
ok("보고서: 처음 보는 56밤 성적 88%·63%·20%(12/15 낮 12시 110달+행사 판)", /학습하지 않은 56밤 .*1시간 전 88%, 낮 12시 63%, 단순 예측\(지난주 같은 요일\) 20%/.test(r.input?.["검증_성적"]), r.input?.["검증_성적"]);
ok("보고서: 심야버스 근거 6줄, 0~2시 붐빈 칸", r.input?.["심야버스_근거(새벽_1시대_귀가_흐름)"]?.많은_곳?.length === 6 && Array.isArray(r.input["0~2시_실제_붐빈_칸(주민_소음_주의)"]), r.input?.["심야버스_근거(새벽_1시대_귀가_흐름)"]);
r = await post("/api/report", { night: "2026-10-30" }, noKey); ok("보고서: 열쇠 없으면 예시 답", !!r.fallback && /## 지난밤 한눈에/.test(r.text), r.text);
r = await post("/api/report", { night: "2026-10-31" }); ok("보고서: 옛 시연 밤 10/31도 그대로 열림", r.input?.상권별?.[0]?.상권 === "홍대·합정", r.input?.상권별?.[0]);
r = await post("/api/report", { night: "fri" }); ok("보고서: 없는 밤은 막음", r.error === "그 밤 자료가 없어요", r);
// 지킴이
// 코드 기본은 한도 없음, AI_LIMITS="1"이면 한도(12/17부터 배포 설정에서 켬)
let lim = null; for (let i = 0; i < 14; i++) { const x = await post("/api/plan", { q: "홍대 11시 " + i }, env, "9.9.9.8"); if (x.fallback) { lim = i; break; } }
ok("지킴이: 기본은 횟수 한도 없음(14번 모두 AI)", lim === null, lim);
lim = null; for (let i = 0; i < 204; i++) { const x = await post("/api/plan", { q: "홍대 10시 " + i }, { ...env, AI_LIMITS: "1" }, "9.9.9.9"); if (x.fallback) { lim = i; break; } }
ok("지킴이: AI_LIMITS=1이면 한 사람 10분 200번 넘으면 예시 답", lim === 200, lim);
r = await W.fetch(new Request("https://x/api/plan", { method: "POST", body: "{x" }), env); ok("지킴이: 깨진 요청은 400", r.status === 400);
fs.unlinkSync(tmp);
console.log(fail ? `실패 ${fail}건` : "모두 통과(실제 API 부름 0번)"); process.exit(fail ? 1 : 0);
