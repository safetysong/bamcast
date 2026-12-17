// AI 오늘 밤 조사(12/14 22시 56분 기획자 지시)
// 서울 열린데이터에 아직 없는 「오늘부터 사흘 밤 행사(공연·축제·경기·큰 모임)」를 Claude가 웹 검색으로 찾아 번화가 10곳마다 정리
// - 서버가 하루 두 번(한국 시각 12시·17시) 부름(src/index.js scheduled), AI_OFF이거나 열쇠가 없으면 부르지 않음
// - 부르지 않을 때는 미리 찾아 둔 판(src/scan_pre.js: Claude Code 웹 검색 도구로 찾음, 찾은 때를 함께 보임)
// - AI가 하지 않는 일: 붐빔 숫자 만들기(행사 효과는 지난 47개월 자료에서 잰 값만, scan_pre.js effect), 검색 결과에 없던 출처 넣기
import { PLACES } from "./seoul.js";
import PRE from "./scan_pre.js"; // 미리 찾아 둔 판(Claude Code 웹 검색 도구, 찾은 때를 함께 보임)
export const SCAN_PRE = PRE;

export const AREAS = Object.keys(PLACES);
export const KINDS = ["공연", "축제", "스포츠", "전시", "모임", "기타"];
export const SIZES = ["큰", "중간", "작은"];
export const MAX_SEARCH = 8;
const DAYS = 4; // 오늘 + 사흘

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const DAY = /^(\d{4})-(\d\d)-(\d\d)$/;
export function dayPlus(d, n) {
  const m = DAY.exec(String(d || ""));
  if (!m) return null;
  const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
  return t.toISOString().slice(0, 10);
}
const wdOf = (d) => WD[new Date(d + "T00:00:00Z").getUTCDay()];

// 서버 시각(UTC ms) → 한국 날짜와 조사 칸(12시·17시 칸의 첫 10분만, 아니면 null)
export function slotOf(ms) {
  const k = new Date(ms + 9 * 3600e3);
  const h = k.getUTCHours();
  if ((h !== 12 && h !== 17) || k.getUTCMinutes() >= 10) return null;
  return { day: k.toISOString().slice(0, 10), slot: String(h), t: k.toISOString().slice(0, 16).replace("T", " ") };
}

export const SAVE_TOOL = {
  name: "save_events",
  description: "웹 검색으로 찾은 행사를 저장한다. 검색을 마친 뒤 한 번만 부른다. 찾은 것이 없으면 빈 목록으로 부른다.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      events: {
        type: "array",
        items: {
          type: "object",
          properties: {
            area: { type: "string", enum: AREAS, description: "행사 장소에서 걸어서 15분 안의 번화가 하나" },
            date: { type: "string", description: "행사 날짜 YYYY-MM-DD" },
            start: { type: "string", description: "시작 시각 HH:MM(24시간제), 페이지에 없으면 빈 문자열" },
            name: { type: "string", description: "행사 이름(60자 안)" },
            venue: { type: "string", description: "장소 이름(40자 안)" },
            kind: { type: "string", enum: KINDS },
            size: { type: "string", enum: SIZES, description: "큰: 1만 명 넘게, 중간: 1천~1만 명, 작은: 그 아래" },
            url: { type: "string", description: "이 행사를 확인한 검색 결과 페이지 주소(https)" },
          },
          required: ["area", "date", "start", "name", "venue", "kind", "size", "url"],
          additionalProperties: false,
        },
      },
    },
    required: ["events"],
    additionalProperties: false,
  },
};

export const SCAN_SYSTEM = `너는 서울 야간경제 서비스 「밤예보 AI」의 행사 조사 담당이다. 서울 열린데이터에는 아직 없는 오늘부터 사흘 밤의 행사를 웹 검색으로 찾아, 번화가마다 붐빔 예보를 손볼 수 있게 정리한다.
찾을 것
- 저녁 6시 이후에 시작하거나 저녁까지 이어지는 행사: 공연·콘서트, 축제·불꽃놀이·빛 축제, 프로 경기, 대학 축제, 연말 행사, 사람이 많이 모이는 행진·모임
- 번화가: ${AREAS.join(", ")}
규칙
- 검색 결과 페이지에 적힌 것만 쓴다. 날짜·시각·장소가 페이지와 다르거나 확인이 안 되면 넣지 않는다
- url은 그 행사를 확인한 검색 결과의 주소 그대로 쓴다
- area는 행사 장소에서 걸어서 15분 안의 번화가 하나, 해당이 없으면 넣지 않는다
- 검색은 ${MAX_SEARCH}번 안에서 하고, 마치면 save_events를 한 번 부른다`;

export function scanPrompt(from) {
  const to = dayPlus(from, DAYS - 1);
  return `오늘은 ${from}(${wdOf(from)}요일)이다. ${from}부터 ${to}까지 밤에 위 번화가 근처에서 열리는 행사를 찾아 save_events로 저장해라.`;
}

// 응답 블록 어디에 있든 url 칸을 모음(검색 결과에 실제로 있던 주소인지 확인용)
export function urlsIn(blocks) {
  const out = new Set();
  const walk = (o, d) => {
    if (!o || d > 6) return;
    if (Array.isArray(o)) { for (const v of o) walk(v, d + 1); return; }
    if (typeof o !== "object") return;
    if (typeof o.url === "string" && o.type !== "tool_use") out.add(o.url);
    for (const [k, v] of Object.entries(o)) if (k !== "input" && v && typeof v === "object") walk(v, d + 1);
  };
  walk(blocks, 0);
  return out;
}

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const URL_OK = /^https:\/\/[^\s"'<>]{4,300}$/;
const plain = (s, n) => String(s || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, n);
// AI가 낸 행사 목록 → 규칙에 맞는 것만(번화가·날짜 범위·시각 모양·https 출처·검색 결과에 있던 주소), 같은 행사는 한 번
//   seen이 비어 있으면(응답 모양을 못 읽음) 주소 대조는 건너뛰고 checked:false로 표시
export function cleanEvents(list, from, seen) {
  const to = dayPlus(from, DAYS - 1);
  const out = [];
  const keys = new Set();
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || typeof e !== "object") continue;
    const area = String(e.area || ""), date = String(e.date || ""), url = String(e.url || "");
    if (!AREAS.includes(area) || !DAY.test(date) || !to || date < from || date > to) continue;
    if (!URL_OK.test(url)) continue;
    const checked = !!(seen && seen.size);
    if (checked && !seen.has(url)) continue;
    const name = plain(e.name, 60);
    if (name.length < 2) continue;
    const key = `${area}|${date}|${name}`;
    if (keys.has(key)) continue;
    keys.add(key);
    out.push({
      area, date, name, url, checked,
      start: HM.test(String(e.start || "")) ? String(e.start) : "",
      venue: plain(e.venue, 40),
      kind: KINDS.includes(e.kind) ? e.kind : "기타",
      size: SIZES.includes(e.size) ? e.size : "작은",
    });
    if (out.length >= 30) break;
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start) || a.area.localeCompare(b.area));
}

// 조사 단계 한 줄(진행판 「지금 찾기」가 흘려 보임, #98): 응답 블록 하나 → emit(이름, 값)
//   search = Claude가 고른 검색어, found = 그 검색으로 받은 페이지 수와 앞 3개 제목·사이트(주소 전체는 안 보냄)
export const hostOf = (x) => { try { return new URL(String(x)).hostname.replace(/^www\./, "").slice(0, 40); } catch { return ""; } };
export function stepOf(b, emit) {
  if (!b || typeof b !== "object" || typeof emit !== "function") return;
  if (b.type === "server_tool_use" && b.name === "web_search") {
    const q = plain(b.input && b.input.query, 80);
    if (q) emit("search", { q });
  } else if (b.type === "web_search_tool_result") {
    const xs = Array.isArray(b.content) ? b.content.filter((x) => x && x.type === "web_search_result") : [];
    emit("found", { n: xs.length, top: xs.slice(0, 3).map((x) => ({ title: plain(x.title, 70), host: hostOf(x.url) })) });
  }
}

// Claude 한 번(웹 검색은 서버 도구라 Anthropic 쪽에서 돎) → {events, searches} 또는 {why}
//   c: Anthropic 클라이언트(시험은 가짜), opts: 모델·토큰 등 기본값
//   emit(있으면): 단계마다 한 줄(stepOf), 클라이언트에 stream이 있으면 블록이 끝나는 순간마다, 없으면 응답마다 모아서
export async function runScan(c, opts, from, emit) {
  const user = { role: "user", content: scanPrompt(from) };
  const tools = [{ type: "web_search_20260209", name: "web_search", max_uses: MAX_SEARCH }, SAVE_TOOL];
  const live = typeof emit === "function" && typeof c.beta.messages.stream === "function";
  let acc = [];
  for (let turn = 0; turn < 4; turn++) {
    const messages = acc.length ? [user, { role: "assistant", content: acc }] : [user];
    const req = { ...opts, system: SCAN_SYSTEM, tools, tool_choice: { type: "auto" }, messages };
    let r;
    if (live) {
      const s = c.beta.messages.stream(req);
      s.on("contentBlock", (b) => { try { stepOf(b, emit); } catch { /* 한 줄 못 보여도 조사는 계속 */ } });
      r = await s.finalMessage();
    } else {
      r = await c.beta.messages.create(req);
      if (emit) for (const b of r.content || []) stepOf(b, emit);
    }
    acc = acc.concat(r.content || []);
    if (r.stop_reason === "refusal") return { why: "조사를 거절함" };
    const call = (r.content || []).find((b) => b.type === "tool_use" && b.name === "save_events");
    const searches = acc.filter((b) => b.type === "server_tool_use").length;
    if (call) {
      if (r.stop_reason === "max_tokens") return { why: "답이 잘림" };
      return { events: cleanEvents(call.input && call.input.events, from, urlsIn(acc)), searches, from };
    }
    if (r.stop_reason !== "pause_turn") return { why: "저장 도구를 부르지 않음", searches };
  }
  return { why: "조사가 끝나지 않음" };
}

// 화면에 줄 한 판: 서버가 찾은 것(같은 날 마지막 칸)이 있으면 그것, 없으면 미리 찾아 둔 판에서 그 날부터 사흘
// 고정 행사: 대회 공고(aifactory 9320)에 날짜·장소가 나온 본선, 웹 검색 결과와 상관없이 늘 목록에 붙임(here = 지금 이 대회)
export const SCAN_FIXED = ["2026-12-18", "2026-12-19"].map((date) => ({
  area: "성수", date, name: "2026 서울 야간경제 활성화 해커톤 본선(무박 2일)", url: "https://aifactory.space/ko/competitions/9320",
  checked: true, start: date === "2026-12-18" ? "15:00" : "", venue: "KT&G 상상플래닛", kind: "모임", size: "작은", here: true,
}));
const withFixed = (ev, day, to) => [...SCAN_FIXED.filter((e) => e.date >= day && e.date <= to && !ev.some((x) => x && x.date === e.date && x.name === e.name)), ...ev];
export function scanView(day, saved, pre) {
  const to = dayPlus(day, DAYS - 1);
  const effect = pre && pre.effect && typeof pre.effect === "object" ? pre.effect : null;
  if (saved && Array.isArray(saved.events)) return { day, to, src: "server", t: saved.t, searches: saved.searches || 0, events: withFixed(saved.events, day, to), effect };
  const ev = pre && Array.isArray(pre.events) ? pre.events.filter((e) => e && e.date >= day && e.date <= to) : [];
  return { day, to, src: ev.length ? "pre" : "none", t: ev.length ? pre.t || "" : "", by: ev.length ? pre.by || "" : "", events: withFixed(ev, day, to), effect };
}

// 예보에 반영(12/16 기획자 지시로 큰 행사만): 그 밤·그 번화가에서 찾은 큰 행사(지난 약 4년 큰 행사 36밤으로 잰 +9.9%)
//   중간 행사(+0.9%)는 효과가 작아 반영하지 않음(목록에는 그대로 보임)
//   effect[크기].chg = 지난 약 4년치 생활인구로 잰 행사 밤 인구 변화 %(scan_pre.js effect), 잰 값이 없거나 0 아래면 반영 안 함
//   돌려줌: { size, chg, names(그 크기 행사 이름 3개까지) } 또는 null
export const BOOST_SIZES = ["큰"];
export function evBoost(events, effect, night, area) {
  if (!Array.isArray(events) || !effect || typeof effect !== "object") return null;
  for (const size of BOOST_SIZES) {
    const ef = effect[size], chg = ef && Number(ef.chg);
    if (!Number.isFinite(chg) || chg <= 0) continue;
    const names = [...new Set(events.filter((e) => e && e.area === area && e.date === night && e.size === size).map((e) => String(e.name || "")))].filter(Boolean);
    if (names.length) return { size, chg, names: names.slice(0, 3) };
  }
  return null;
}
// 평소 대비 % 하나에 행사 효과를 곱해 씌움(예: +10% 예보, 행사 +9.9% → +21%)
export const boostPct = (p, chg) => (p == null || !Number.isFinite(p) ? p : Math.round(((1 + p / 100) * (1 + chg / 100) - 1) * 100));
// 9월 11일 시연 밤(다시 보기)에 그날 열린 행사: 12/16 Claude Code 웹 검색으로 그날 행사를 뒤에 다시 찾음(analysis/추가자료/AI조사_0911_다시찾음.json, 종로·을지로 큰·중간만)
//   short = 화면 한 줄에 쓰는 짧은 이름
export const SCAN_0911 = [
  { area: "종로·을지로", date: "2026-09-11", start: "19:30", name: "서울라이트 DDP 2026 가을(미디어파사드·레이저쇼)", short: "서울라이트 DDP", venue: "동대문디자인플라자", kind: "축제", size: "큰", url: "https://www.fnnews.com/news/202609281807227451" },
  { area: "종로·을지로", date: "2026-09-11", start: "19:00", name: "2026 종로한복축제(개막식·퍼레이드)", short: "종로한복축제", venue: "광화문광장", kind: "축제", size: "중간", url: "https://view.asiae.co.kr/en/article/2026090708391900200" },
];
