// 공용 저장소(본선 MVP, 12/08): 방문객 폰·사장님 앱·서울시 PC가 같은 값을 봄, Cloudflare Durable Object 하나(이름 "live") 안의 SQLite
//   가게 상태: 골목 참여 가게(shops.json street 골목)마다 사장님 앱이 올린 여유·보통·만석, 빈자리, 혜택, 혜택 시간
//   쿠폰: 방문객이 받으면 그 가게 빈자리를 인원만큼 잡아 둠, 사장님 앱이 QR(또는 글자 6개)을 찍으면 사용 완료와 청구 1,000원
//   귀가: 같은 방향·출발편·성별 신청을 2~3명씩 묶음(본인 인증한 폰만, 성별은 인증 결과로만, 6시간 지나면 지움, 서울시 화면에는 성별 안 보임)
//   시연 시각: 서울시 화면에서 바꾸면 모든 폰의 추천·혜택 시간이 그 시각 기준으로 바뀜
// 모든 쓰기는 고를 수 있는 값만 받음(자유 글 없음), 한 사람(IP)이 5분에 40번 넘게 쓰면 막음
// 이 파일은 Cloudflare 전용 기능을 쓰지 않음: sql.exec(쿼리, ...값) → 행 배열만 받으면 돌아가서 node 시험(node:sqlite)에서도 그대로 씀
import AI from "./ai.json";
import SHOPDATA from "../public/shops.json";
import { PLACES, HOME, nightOf, lvAt } from "./seoul.js";
import { pickCourse, filledBy, openFor, aiMenus } from "../public/app/course.js"; // 가상 손님 팀도 손님 앱과 같은 코스 규칙
import { RATIO, ratioOf, usualMix } from "../src/usualfill.js"; // 평소 채움: 같은 요일 묶음 밤이 2밤 안 될 때 서울 생활인구 금·토 비율로 채움(analysis/고도화/결과18)
import SHAPE from "./shape.json"; // 번화가·요일·시각별 1시간 변화 비율(생활인구 지난 4주 같은 요일 중앙값, analysis/고도화/실시간모양.py)
import AHEAD from "./ahead.json"; // 앞으로 사흘 AI 예보: 시연 밤마다 그날 낮 12시에 1·2·3일 뒤 밤을 예보한 것(tools/앞으로사흘_넣기.py, 학습에 안 쓴 밤)
import { scanView, SCAN_PRE, SCAN_0911, evBoost, boostPct } from "../src/scan.js"; // AI 오늘 밤 조사로 찾은 행사를 실시간 밤 낮 12시 예보에 반영(12/16)
import { QIDS, HOLD_MIN, HOLD_ANS, sugA, dmText } from "../public/app/dm.js"; // 손님·사장님 묻기·방문 예약(A안, 12/15): 정해진 틀만 주고받음
const LANG_KO = { ko: "", en: "영어 ", th: "태국어 ", ja: "일본어 ", zh: "중국어 " };

const H = AI.night.h; // 19~03시
const LANGS = ["ko", "en", "ja", "zh", "es", "th"]; // 쿠폰·티켓이 같은 목록을 씀
const SHOW = ["th", "en", "ja", "zh"], SHOW_NAME = { th: "태국어", en: "영어", ja: "일본어", zh: "중국어" }; // 시연 관리자 화면이 손님 앱을 바꿀 수 있는 언어
export const STATUS = ["여유", "보통", "만석"];
export const OFFER = [2000, 1000, 0];
export const SLOTS = ["1:00", "1:30", "2:00"];
export const GENDERS = ["여", "남"];
// 합승 성별은 손님이 고르지 않고 휴대폰 본인 인증 결과로만 정함(고르게 두면 다른 성별로 속여 들어올 수 있음, 12/18)
//   실제 서비스는 통신사 본인확인 결과의 성별, 시연판은 통신사 연결이 없어 대역: 누가 인증해도 시연 계정(여성)
export const ID_DEMO_GENDER = "여";
export const AREA = "종로·을지로"; // 시연 상권(기획안 시범 1순위, 밤 외국인 14.4%), 기획자 12/10 지시로 홍대·합정에서 바꿈
export const FEE = 1000; // 사용 완료 1건 청구
// 새 앱(12/08 처음부터 설계): 손님이 계산대 폰의 QR(30초마다 바뀜)을 찍고 결제 금액을 넣으면 할인을 셈
//   할인 = 1인 금액 × 인원, 단 결제의 20%까지(둘 중 작은 값), 한 팀 최대는 없음(기획자 12/08 19시 24분), 쿠폰 1장 = 한 팀 한 번 계산
export const RATE = 20;
export const QUOTA = 10; // 가게마다 오늘 쿠폰 10장(10팀)
// 18시 사장님 준비: 시연 관리자 화면이 시각 18을 보내면 준비 때(영업 전), 사장님이 고칠 수 있는 1인 금액·결제 %
// 시연 관리자 화면 「가상 손님 3팀 보내기」: 한식 4·3·2명 팀이 지금 코스를 차례로 받음(앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로)
export const CROWD = [4, 3, 2], CROWD_MENU = "한식";
export const PREP_H = 18, PLAN_PER = [1000, 2000, 3000], PLAN_RATE = [10, 20, 30];
export const discount = (people, per, amount, rate = RATE) => Math.min(people * per, Math.floor((amount * rate) / 1000) * 10);
const WIN = 30e3; // 계산대 번호가 바뀌는 간격
const HOLD = 5 * 60e3; // 번호를 찍은 뒤 금액을 넣는 데 줄 시간
const FULL_ASK = 30; // 만석을 누르고 몇 분(방 시계) 뒤에 「아직 만석인가요?」를 물을지(설계 8-3)
const UNDO_KEEP = 10 * 60e3, TICKET_KEEP = 12 * 3600e3, MAX_TICKET = 3000, MAX_BAD = 12, BAD_WAIT = 10 * 60e3; // 12번 틀리면 마지막으로 틀린 때부터 10분 막음
const ALLEY = SHOPDATA.shops.filter((s) => s.street === "골목");
// 역 앞 큰길 가게(참여 안 함, 빈자리를 올리지 않음): 손님 코스 위 「큰길 N곳은 뺐어요」 한 줄에만 씀
const MAIN = SHOPDATA.shops.filter((s) => s.street === "큰길").map((s) => ({ id: s.id, name: s.name, menu: s.menu, kinds: s.kinds || [], price: s.price, walk: s.walk, join: !!s.join, ll: s.ll || null }));
// 원격 줄서기(12/17 기획자 지시): 큰길 참여 가게(join)가 웨이팅을 받음
//   말은 테이블링·캐치테이블 도움말에서 씀(원격 줄서기·호출·착석·순서 미루기 최대 2회·노쇼 취소)
export const WAITS = SHOPDATA.shops.filter((s) => s.street === "큰길" && s.join);
const WAIT_SEED = [6, 4, 8, 5]; // 시연 처음 상태의 가상 웨이팅 팀 수(가게 차례대로), 화면에 「가상 N팀 포함」으로 밝힘
export const TEAM_MIN = 5; // 한 팀이 빠지는 데 걸리는 시간 예상(시연 가정, 화면에 「예상」으로)
export const WAIT_TICK = 3 * 60e3; // 시연: 3분마다 맨 앞 가상 팀이 들어감(맨 앞이 손님이면 가게가 호출), 가상 팀은 뒤에 한 팀 새로 붙어 줄 길이가 그대로
export const CALL_MIN = 10, MAX_PUSH = 2, MAX_WAIT = 60;
// 방문객 첫 화면 예보 한 줄: 시연 상권 동들을 합친 밤 예보(평소 같은 요일 대비 %), 기본은 금요일 밤 9/11 다시 보기
//   (처음엔 행사 없는 보통 금요일로 골랐으나 12/16 다시 찾아보니 서울라이트 DDP 가을(큰)·종로한복축제 개막이 있던 밤, scan.js SCAN_0911)
//   (21~23시 실제 +17·+18·+17%, 1시간 전 예보 +15·+19·+17%로 맞힘, 낮 12시 예보 +8·+9·+7%와 지난주 그대로는 평소로 놓침)
export const FC_NIGHT = "2026-09-11";
const pctRow = (v, key) => AI.night.h.map((_, i) => {
  const codes = AI.orgCodes[AREA], b = codes.reduce((t, c) => t + v[c].b[i], 0);
  return Math.round((codes.reduce((t, c) => t + v[c][key][i], 0) / b - 1) * 100);
});
// 다시 보기 밤에 그날 큰 행사가 있었으면(SCAN_0911): 낮 12시 예보에 큰 행사 효과를 씌웠을 때 19~3시 평균 오차(평소 대비 %p, 반올림 전 사람 수로 셈)
//   화면 예보선(n)은 그대로 두고 견줌만 줌: { short, names, chg, e0(반영 전), e1(반영 뒤) }
function evReplay(id, v) {
  const ev = evBoost(SCAN_0911, SCAN_PRE.effect, id, AREA);
  if (!ev) return null;
  const codes = AI.orgCodes[AREA], H9 = AI.night.h.map((_, i) => i), sum = (k, i) => codes.reduce((t, c) => t + v[c][k][i], 0);
  const err = (f) => Math.round((H9.reduce((t, i) => t + Math.abs(sum("n", i) * f - sum("a", i)) / sum("b", i), 0) / H9.length) * 1000) / 10;
  const top = SCAN_0911.find((e) => e.date === id && e.area === AREA && e.size === ev.size);
  return { short: top ? top.short : ev.names[0], names: ev.names, chg: ev.chg, e0: err(1), e1: err(1 + ev.chg / 100) };
}
function areaFc(night) {
  const id = AI.night.nights[night] ? night : FC_NIGHT, v = AI.night.nights[id];
  // n: 낮 12시 예보, r: 1시간 전 다시 예보, a: 실제(지난 밤이라 있음)
  return { night: id, w: v.w, tag: v.tag || "", h: AI.night.h, n: pctRow(v, "n"), r: pctRow(v, "r"), a: pctRow(v, "a"), last: AI.last[AREA], acc: AI.night.all.한시간앞.맞은비율, evr: evReplay(id, v) };
}
// 앞으로 사흘(사장님 준비 화면): 저장된 AI 예보가 있는 시연 밤만, 실시간 밤은 생활인구 공개가 며칠 늦어 아직 없음(null)
//   그 밤 뒤의 실제 값은 보내지 않음(준비 때는 아직 오지 않은 밤)
function aheadOf(fc) {
  const xs = fc.src === "rt" ? null : AHEAD.by[fc.night];
  if (!xs || !xs.length) return null;
  return { from: fc.night, acc: AHEAD.acc || null, d: xs.map((x) => ({ night: x.night, w: x.w, k: x.k, n: x.n[AREA] })) };
}
const BASE = Object.fromEntries(ALLEY.map((s) => [s.id, { status: s.status, seats: s.seats || 0, offer: s.offer || 0, hours: s.hours || [] }]));
// 밤 시계 셋(#25, 설계서 「밤 시계 셋」, 시연 관리자 화면에서 고름): replay = 9월 11일 다시 보기(생활인구, 기본이자 자료·와이파이가 안 될 때 대본 몫),
//   yday = 어젯밤 다시 보기, live = 지금 실제(둘 다 실시간 도시데이터 인구 rt로 셈)
export const MODES = ["replay", "yday", "live"];
const SEQ = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]; // 낮 12시 예보를 1시간씩 이어 계산
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const SCAN_GAP = 10 * 60e3; // 진행판 「지금 찾기」는 10분에 한 번(그 안에 누르면 마지막 기록을 다시 보임)
const PAST = 28; // 평소 = 그 밤 앞 4주 안의 밤들
const kstT = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const addDay = (night, d) => new Date(Date.parse(night + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);

// 귀가 방향: 시연 상권에서 새벽 1시대 떠난 사람이 많은 도착 구 4곳(수도권 생활이동 예보 data.json home), 거리는 구 안 동들의 가운데까지 길 거리(직선 × 1.3)
const km = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * AI.mpp / 1000 * 1.3;
function center(gu) {
  const xs = Object.values(AI.dongs).filter((d) => d[1] === gu).map((d) => d[2]);
  if (xs.length) return [xs.reduce((t, x) => t + x[0], 0) / xs.length, xs.reduce((t, x) => t + x[1], 0) / xs.length];
  const o = Object.values(AI.outs).find((x) => x[0] === gu);
  return o ? o[1] : null;
}
const SEOUL_GU = new Set(Object.values(AI.dongs).map((d) => d[1]));
// 서울 택시 심야 요금(23~2시 40% 할증): 기본 6,700원(1.6km), 131m마다 140원, 시계 밖은 20% 더함
export const fare = (k, out = false) => { const m = k * 1000; return Math.round((m <= 1600 ? 6700 : 6700 + Math.ceil((m - 1600) / 131) * 140) * (out ? 1.2 : 1)); };
// 묶어 타면 1인: 미터 요금을 사람 수로 나눈 몫 + 1인 3,000원(호출료 2,000원은 기사, 1,000원은 플랫폼), 둘러보기·AI 도구와 같은 셈
export const each = (top, n) => Math.round(top / n / 10) * 10 + 3000;
// 방향마다 손님 앱이 바로 쓰는 값: 혼자 택시(alone), 2명·3명이 나눌 때 1인(two·three), 새벽 1시대 그 구로 간 사람 예보(fc, 생활이동 예보 시험 밤 HOME_NIGHT)
export const HOME_NIGHT = AI.home?.night || null;
export const DIRS = (AI.home?.g?.[AREA]?.["1"] || [["강서구"], ["은평구"], ["관악구"], ["고양 덕양구"]]).slice(0, 4).map(([gu, , f]) => {
  const xy = center(gu), k = xy ? Math.round(km(AI.org[AREA], xy) * 10) / 10 : 8, out = !SEOUL_GU.has(gu), top = fare(k, out);
  return { gu, km: k, out, alone: top, two: each(top, 2), three: each(top, 3), fc: Number.isFinite(f) ? Math.round(f) : null };
});
// 묶인 차 번호는 시연용 예시(묶음 번호에서 늘 같은 값이 나옴, 영업용 「바」)
const carOf = (g) => { let h = 7; for (const c of String(g)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `서울 ${10 + (h % 90)}바 ${String(1000 + ((h >>> 7) % 9000))}`; };

const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 0·O·1·I 뺌
const rnd = (n) => { const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map((x) => CODE[x % 32]).join(""); };
const six = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 1e6).padStart(6, "0"); };
const kst = (t) => new Date(t + 9 * 3600e3).toISOString().slice(11, 16);
const hh = (h) => String(h).padStart(2, "0") + ":00";
const won = (x) => Math.round(x).toLocaleString("ko-KR") + "원";
const RIDE_KEEP = 6 * 3600e3, RIDE_AFTER = 3600e3, RIDE_MAX = 10 * 3600e3, MAX_COUPON = 3000, MAX_RIDE = 600, MAX_EVENT = 200;
const VRF_KEEP = 12 * 3600e3, MAX_VRF = 600; // 본인 인증 기록: 12시간 지나면 다시 인증
const RT_KEEP = 60 * 864e5;
// 본선 행사장은 심사위원·팀이 같은 와이파이(한 IP)일 수 있어 넉넉히, 막는 것은 한 곳에서 몰아 누르기만
const WRITE_LIMIT = 300, WRITE_WINDOW = 300e3;

// 귀가 신청을 지울 때: 신청한 뒤 처음 오는 그 출발 시각(한국 시각) + 1시간(타고 난 뒤 지움, 출발 전에 지워지던 것 #62)
export const rideExp = (t, slot) => {
  const [h, m] = String(slot).split(":").map(Number), k = new Date(t + 9 * 3600e3);
  let at = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), h, m) - 9 * 3600e3;
  if (at < t - RIDE_AFTER) at += 864e5; // 오늘 그 시각이 한 시간 넘게 지났으면 다음 날 새벽
  return at + RIDE_AFTER;
};
const RID = /^[A-HJ-NP-Z2-9]{10}$/; // 귀가 신청 번호 모양(rnd 글자)

export class LiveCore {
  // sql: { exec(q, ...v) → 행 배열 }, now: 시계(시험에서 바꿔 끼움)
  constructor(sql, now = () => Date.now()) {
    this.sql = sql; this.now = now; this.hits = new Map();
    const q = (s) => sql.exec(s);
    q("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)");
    q("CREATE TABLE IF NOT EXISTS shop (id TEXT PRIMARY KEY, status TEXT, seats INTEGER, offer INTEGER, hours TEXT, t INTEGER)");
    q("CREATE TABLE IF NOT EXISTS coupon (code TEXT PRIMARY KEY, shop TEXT, people INTEGER, off INTEGER, lang TEXT, hour INTEGER, t INTEGER, used INTEGER)");
    q("CREATE TABLE IF NOT EXISTS ride (id TEXT PRIMARY KEY, dir TEXT, slot TEXT, gender TEXT, grp TEXT, fake INTEGER, t INTEGER, exp INTEGER)");
    // 본인 인증 기록: 폰에는 인증 번호만 주고 성별은 이 표에만 둠(합승 신청 때 서버가 꺼내 씀)
    q("CREATE TABLE IF NOT EXISTS vrf (id TEXT PRIMARY KEY, gender TEXT, t INTEGER)");
    // 옛 방(exp 칸이 없던 때 만든 표)에 칸을 더함, 이미 있으면 그냥 넘어감
    try { q("ALTER TABLE ride ADD COLUMN exp INTEGER"); } catch { /* 이미 있음 */ }
    q("CREATE TABLE IF NOT EXISTS ev (n INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER, k TEXT, text TEXT)");
    // 실시간 도시데이터 인구(10분마다 쌓음, 처음으로 되돌리기에도 지우지 않음, 60일 지나면 지움)
    q("CREATE TABLE IF NOT EXISTS rt (place TEXT, t TEXT, night TEXT, h INTEGER, wk INTEGER, mn INTEGER, mx INTEGER, lvl TEXT, fc TEXT, PRIMARY KEY (place, t))");
    q("CREATE INDEX IF NOT EXISTS rt_ph ON rt (place, h)");
    // 밤으로 찾기(rtPack)·60일 지난 것 지우기(rtSave)가 표 전체를 훑지 않게(무료 읽기 한도, #62)
    q("CREATE INDEX IF NOT EXISTS rt_n ON rt (night)");
    q("CREATE INDEX IF NOT EXISTS rt_t ON rt (t)");
    // 시연 상권 자세히(실시간 도시데이터 인구 밖 칸, 12/14): 줄인 응답 글(js) 그대로, 분석용
    q("CREATE TABLE IF NOT EXISTS rtx (place TEXT, t TEXT, night TEXT, h INTEGER, js TEXT, PRIMARY KEY (place, t))");
    q("CREATE INDEX IF NOT EXISTS rtx_n ON rtx (night)");
    // AI 오늘 밤 조사(12/14, src/scan.js): 날짜·칸(12·17시)마다 Claude가 웹 검색으로 찾은 행사 한 판
    q("CREATE TABLE IF NOT EXISTS scan (day TEXT, slot TEXT, t TEXT, js TEXT, PRIMARY KEY (day, slot))");
    // 서울 생활인구 날마다(12/17, src/spop.js): 밤 하나 = 19개 동 × 19~3시 사람 수, 못 받은 밤은 js 없이 까닭·때만(다시 물을 때를 셈)
    q("CREATE TABLE IF NOT EXISTS spop (night TEXT PRIMARY KEY, js TEXT, why TEXT, t INTEGER)");
    // 새 앱: 티켓(한 팀의 하룻밤, 단톡방 링크로 같은 티켓을 봄)과 그 티켓의 가게별 쿠폰
    q("CREATE TABLE IF NOT EXISTS tk (id TEXT PRIMARY KEY, people INTEGER, lang TEXT, stops TEXT, t INTEGER, bad INTEGER DEFAULT 0)");
    q("CREATE TABLE IF NOT EXISTS cp (code TEXT PRIMARY KEY, ticket TEXT, shop TEXT, ord INTEGER, people INTEGER, per INTEGER, rate INTEGER, t INTEGER, used INTEGER, amount INTEGER, off INTEGER, hold TEXT, holdT INTEGER)");
    q("CREATE INDEX IF NOT EXISTS cp_tk ON cp (ticket)");
    try { q("ALTER TABLE tk ADD COLUMN badT INTEGER"); } catch { /* 이미 있음 */ } // 마지막으로 틀린 때(옛 방 표에 칸 더함)
    try { q("ALTER TABLE tk ADD COLUMN prev TEXT"); } catch { /* 이미 있음 */ } // 이 티켓이 바꾼 옛 티켓(같이 가는 사람 폰이 새 티켓으로 따라옴)
    // 사장님 「금액이 달라요」(#63): step = 이 계산으로 자리 상태가 한 칸 가벼워졌으면 [전, 뒤](취소 때 되돌림), vd = 마지막으로 취소한 때, vamt = 그때 잘못 넣은 금액
    for (const c of ["step TEXT", "vd INTEGER", "vamt INTEGER"]) { try { q("ALTER TABLE cp ADD COLUMN " + c); } catch { /* 이미 있음 */ } }
    // 시연 관리자 화면이 보낸 가상 손님 티켓 번호(숫자 칸마다 「가상 N팀 포함」으로 밝힘, 옛 방의 tk 표를 고치지 않으려고 따로 둠)
    q("CREATE TABLE IF NOT EXISTS tkfake (id TEXT PRIMARY KEY)");
    // 손님·사장님 대화(A안): 티켓(한 팀)과 가게 사이, who g 손님·o 사장님, k 질문·답 틀 키, p 숫자 값(JSON), re 답한 질문 번호
    q("CREATE TABLE IF NOT EXISTS dm (n INTEGER PRIMARY KEY AUTOINCREMENT, ticket TEXT, shop TEXT, who TEXT, k TEXT, p TEXT, re INTEGER, t INTEGER)");
    // 오늘 밤 미리 잡기: 티켓 하나에 한 줄(가게·시각·인원), 새 밤(18시 준비)·처음 상태로 되돌리면 지움
    q("CREATE TABLE IF NOT EXISTS bk (n INTEGER PRIMARY KEY AUTOINCREMENT, ticket TEXT, shop TEXT, hour INTEGER, people INTEGER, lang TEXT, t INTEGER)");
    q("CREATE INDEX IF NOT EXISTS dm_ts ON dm (ticket, shop)");
    // 원격 줄서기: st w 기다림·c 호출됨·s 착석·x 취소(why: me 손님 취소·no 노쇼), ord 줄 차례(미루면 맨 뒤 값), no 대기 번호(가게마다 늘어남)
    q("CREATE TABLE IF NOT EXISTS wt (id TEXT PRIMARY KEY, shop TEXT, people INTEGER, no INTEGER, ord REAL, st TEXT, why TEXT, t INTEGER, ct INTEGER, et INTEGER, fake INTEGER, push INTEGER DEFAULT 0, lang TEXT)");
    q("CREATE INDEX IF NOT EXISTS wt_s ON wt (shop, st)");
    if (!this.get("v")) this.reset(true);
    else if (!this.get("wseed")) this.waitSeed();
  }
  get(k) { const r = this.sql.exec("SELECT v FROM meta WHERE k=?", k)[0]; return r ? r.v : null; }
  set(k, v) { this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", k, String(v)); }
  get v() { return +this.get("v") || 0; }
  // 지금 실제(밤 시계 live): 19~3시에는 시연 시각이 실제 시각을 따라감(시연 관리자 화면 시각 단추는 막힘), 낮에는 시연 관리자 화면이 고른 시각
  get liveH() { if (this.mode !== "live") return null; const h = +kstT(this.now()).slice(11, 13); return H.includes(h) ? h : null; }
  get clock() { const l = this.liveH; if (l != null) return l; const c = +this.get("clock"); return H.includes(c) ? c : 22; }
  // 실제 시각이 다음 시로 넘어가면 판 번호를 올려 모든 화면이 새로 읽게 함(준비 때였으면 영업 중으로)
  liveTick() {
    const l = this.liveH;
    if (l == null) { if (this.get("lclock") == null) return false; this.sql.exec("DELETE FROM meta WHERE k='lclock'"); return true; } // 밤이 끝남(4시): 시연 관리자 화면이 고른 시각으로, 화면도 새로
    if (String(l) === this.get("lclock")) return false;
    this.set("lclock", l);
    this.sql.exec("DELETE FROM meta WHERE k='prep'");
    this.log("clock", `지금 실제 ${hh(l)}`);
    return true;
  }
  // 화면에 보이는 시각(쿠폰 쓴 때·확인 시각·일어난 일): 시는 시연 시계, 분은 실제(두 폰이 같은 방이면 같은 시각, 「22시인데 23:39에 씀」 어긋남 막음), 서울 실시간 자료 받은 시각만 실제 그대로
  // 시는 그 일이 일어난 때의 시연 시계(시연 관리자 화면이 22시 → 0시로 넘겨도 22시에 쓴 쿠폰은 22시로 남음), 지금 실제 밤은 시계가 실제 시각
  dt(t) {
    if (this.liveH != null) return kst(t); // 지금 실제 밤은 시계가 실제 시각이라 그때 실제 시각(22:50에 쓴 쿠폰이 23시에 「23:50」으로 보이던 것, #62)
    const hs = this.clockHist(); for (let i = hs.length - 1; i >= 0; i--) if (hs[i][0] <= t) return String(hs[i][1]).padStart(2, "0") + kst(t).slice(2);
    return String(this.clock).padStart(2, "0") + kst(t).slice(2);
  }
  clockHist() { try { const a = JSON.parse(this.get("clkh") || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } }
  putClock(h) { this.set("clock", h); this.set("clkh", JSON.stringify([...this.clockHist(), [this.now(), h]].slice(-40))); }
  bump() { this.set("v", this.v + 1); }
  // AI 부르기 하루 상한(입구 index.js run이 기본 "live"에서 부름): 전체 cap, 방(없으면 기본 판)마다 roomCap, 넘으면 false(그때는 예시 답, #62)
  //   열쇠 = 한국 날짜, 그날 처음 부를 때 지난 날 것은 지움
  aiTake(day, room, cap, roomCap) {
    const all = "ai:" + day, one = all + ":" + (room || "live"), n = +this.get(all) || 0, m = +this.get(one) || 0;
    if (n >= cap || m >= roomCap) return false;
    if (!n) this.sql.exec("DELETE FROM meta WHERE k LIKE 'ai:%' AND k NOT LIKE ?", all + "%");
    this.set(all, n + 1); this.set(one, m + 1);
    return true;
  }
  // AI 쓰임 더하기(입구 index.js useLog가 기본 "live"에서 부름): 날·기능·모델마다 횟수와 토큰, 7일 지난 것은 지움
  aiUse(day, kind, model, u) {
    const k = `use:${day}:${String(kind).slice(0, 20)}:${String(model).slice(0, 40)}`;
    let o = {};
    try { o = JSON.parse(this.get(k) || "{}"); } catch { o = {}; }
    const n = (x) => (Number.isFinite(+x) && +x >= 0 ? +x : 0);
    for (const f of ["in", "out", "cr", "cw", "web"]) o[f] = (o[f] || 0) + n(u?.[f]);
    o.n = (o.n || 0) + 1;
    this.set(k, JSON.stringify(o));
    const old = new Date(Date.parse(day) - 7 * 864e5).toISOString().slice(0, 10);
    this.sql.exec("DELETE FROM meta WHERE k LIKE 'use:%' AND substr(k, 5, 10) < ?", old);
    return true;
  }
  aiUseGet() {
    const by = {};
    for (const r of this.sql.exec("SELECT k, v FROM meta WHERE k LIKE 'use:%' ORDER BY k")) {
      const [, day, kind, ...m] = r.k.split(":");
      let o = {};
      try { o = JSON.parse(r.v); } catch { continue; }
      (by[day] ||= []).push({ kind, model: m.join(":"), n: o.n || 0, in: o.in || 0, out: o.out || 0, cr: o.cr || 0, cw: o.cw || 0, web: o.web || 0 });
    }
    return Object.keys(by).sort().reverse().map((day) => ({ day, kinds: by[day] }));
  }
  log(k, text) {
    this.sql.exec("INSERT INTO ev (t, k, text) VALUES (?, ?, ?)", this.now(), k, text);
    this.sql.exec("DELETE FROM ev WHERE n <= (SELECT max(n) FROM ev) - ?", MAX_EVENT);
  }
  allow(ip, limit = WRITE_LIMIT) {
    const t = this.now(), h = (this.hits.get(ip) || []).filter((x) => t - x < WRITE_WINDOW);
    if (h.length >= limit) return false;
    h.push(t); this.hits.set(ip, h);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }
  shopRow(id) {
    const s = ALLEY.find((x) => x.id === id);
    if (!s) return null;
    const r = this.sql.exec("SELECT * FROM shop WHERE id=?", id)[0];
    const st = r ? { status: r.status, seats: r.seats, offer: r.offer, hours: JSON.parse(r.hours), t: r.t } : { ...BASE[id], t: 0 };
    // 18시 준비 때: 사장님이 아직 안 고른 가게는 오늘 할인 없음(고르면 그 값, 22시로 넘기면 안 고른 가게는 기본값)
    if (this.get("prep") && !this.get("plan:" + id)) { st.offer = 0; st.hours = []; }
    return { id, name: s.name, dong: s.dong, menu: s.menu, kinds: s.kinds || [], sig: s.sig || "", soup: !!s.soup, spicy: s.spicy || 0, price: s.price, walk: s.walk, close: s.close || null, street: "골목", ll: s.ll || null, ...st,
      rate: +this.get("rate:" + id) || RATE, pitch: JSON.parse(this.get("pitch:" + id) || "null"),
      ...(this.get("prep") ? { plan: this.get("plan:" + id) || null } : {}) };
  }
  shops() { return ALLEY.map((s) => this.shopRow(s.id)); }
  // 저장된 값 그대로(준비 때 가리기 전), 쓰기는 바꾼 칸만 받아 나머지는 이것으로 채움
  rawShop(id) {
    const r = this.sql.exec("SELECT * FROM shop WHERE id=?", id)[0];
    return r ? { status: r.status, seats: r.seats, offer: r.offer, hours: JSON.parse(r.hours) } : { ...BASE[id] };
  }
  putShop(id, part) {
    const st = { ...this.rawShop(id), ...part };
    this.sql.exec("INSERT INTO shop (id, status, seats, offer, hours, t) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, seats=excluded.seats, offer=excluded.offer, hours=excluded.hours, t=excluded.t",
      id, st.status, st.seats, st.offer, JSON.stringify(st.hours), this.now());
  }

  // ---------- 서버 안에서 부름(맞춤 추천이 사장님들이 올린 값으로 순서를 냄) ----------
  shopMap() { return { clock: this.clock, shops: Object.fromEntries(this.shops().map((s) => [s.id, { status: s.status, seats: s.seats, offer: s.offer, hours: s.hours }])) }; }

  // ---------- 실시간 도시데이터 인구: 예약 실행이 넣고(rtSave), 판에 번화가마다 지금·평소·평소 대비를 냄(rtView) ----------
  // 모은 실시간 도시데이터 인구 한 밤치(분석용 읽기 전용, 공개 자료): 장소·시각·실제 최소~최대·붐빔 단계·서울시 12시간 예측(fc), 모은 밤 목록
  rtDump({ night, x } = {}) {
    const fcOf = (x) => { try { return JSON.parse(x || "[]"); } catch { return []; } };
    const rows = this.sql.exec("SELECT place, t, h, mn, mx, lvl, fc FROM rt WHERE night=? ORDER BY place, t", String(night || "")).map((r) => ({ ...r, fc: fcOf(r.fc) }));
    const nights = this.sql.exec("SELECT night, count(*) AS n FROM rt GROUP BY night ORDER BY night").map((r) => [r.night, r.n]);
    if (!x) return { night, rows, nights };
    // x=1: 시연 상권 자세히(인구 밖 칸) 그 밤 줄과 마지막 받은 때·실패 까닭
    const jsOf = (v) => { try { return JSON.parse(v || "null"); } catch { return null; } };
    const xrows = this.sql.exec("SELECT place, t, h, js FROM rtx WHERE night=? ORDER BY t", String(night || "")).map((r) => ({ place: r.place, t: r.t, h: r.h, d: jsOf(r.js) }));
    const xnights = this.sql.exec("SELECT night, count(*) AS n FROM rtx GROUP BY night ORDER BY night").map((r) => [r.night, r.n]);
    return { night, rows, nights, xrows, xnights, xgot: this.get("rtxGot") || null, xbad: this.get("rtxBad") || "" };
  }
  // AI 오늘 밤 조사 읽기: 그 날 마지막 칸(17시가 있으면 17시) 한 판, 없으면 null
  scanGet({ day } = {}) {
    const r = this.sql.exec("SELECT slot, t, js FROM scan WHERE day=? ORDER BY slot DESC LIMIT 1", String(day || ""));
    if (!r.length) return { saved: null };
    try { return { saved: { ...JSON.parse(r[0].js), t: r[0].t, slot: r[0].slot } }; } catch { return { saved: null }; }
  }
  // AI 오늘 밤 조사 넣기(예약 실행만 부름): x = runScan 결과({events, searches} 또는 {why}), 30일 지난 것 지움
  scanSave(day, slot, t, x) {
    // slot: 예약 실행은 "12"·"17", 진행판 「지금 찾기」는 누른 때 「HHMM」(글자 차례로 "12" < "1205" < "17" < "1705"라 scanGet이 그날 마지막 조사를 고름)
    if (!/^\d{4}-\d\d-\d\d$/.test(String(day || "")) || !/^(12|17|([01]\d|2[0-3])[0-5]\d)$/.test(String(slot)) || !x) return 0;
    if (!Array.isArray(x.events)) { this.set("scanBad", `${t} ${String(x.why || "").slice(0, 40)}`); return 0; }
    const js = JSON.stringify({ events: x.events.slice(0, 30), searches: x.searches || 0 });
    if (js.length > 20000) return 0;
    this.sql.exec("INSERT OR REPLACE INTO scan (day, slot, t, js) VALUES (?, ?, ?, ?)", day, String(slot), String(t || ""), js);
    const cut = new Date(this.now() + 9 * 3600e3 - 30 * 864e5).toISOString().slice(0, 10);
    this.sql.exec("DELETE FROM scan WHERE day < ?", cut);
    return 1;
  }
  // 진행판 「지금 찾기」(#98, 12/16 기획자 지시): 모든 방이 함께 10분에 한 번만 Claude를 부름
  //   10분 안에 다시 누르면 마지막 조사 기록(단계 줄)을 다시 보여 줌, 찾는 중(기록 전 5분 안)이면 busy, 실패한 조사는 1분 뒤 다시 찾을 수 있음
  scanNowTake(now, ai) {
    let last = null;
    try { last = JSON.parse(this.get("scanNow") || "null"); } catch { last = null; }
    const age = last && Number.isFinite(last.at) ? now - last.at : Infinity;
    if (last && last.steps && age < SCAN_GAP && !(last.why && age >= 60e3)) return { replay: last };
    if (last && !last.steps && age < 5 * 60e3) return { busy: true };
    if (!ai) return last && last.steps && !last.why ? { replay: last } : { off: true };
    this.set("scanNow", JSON.stringify({ at: now }));
    return { go: true };
  }
  scanNowPut(run) {
    if (!run || !Number.isFinite(run.at) || !Array.isArray(run.steps)) return 0;
    const js = JSON.stringify({ ...run, steps: run.steps.slice(0, 40) });
    if (js.length > 16000) return 0;
    this.set("scanNow", js);
    return 1;
  }
  // 서울 생활인구 날마다(src/spop.js): 받은 밤 목록과 못 받은 밤의 마지막 물은 때
  spopState() {
    const rows = this.sql.exec("SELECT night, js, t FROM spop");
    return { have: rows.filter((r) => r.js).map((r) => r.night), tried: Object.fromEntries(rows.filter((r) => !r.js).map((r) => [r.night, r.t])) };
  }
  // 넣기: c = {코드: [9시각]} 또는 null(못 받음, 까닭만), 120일 넘은 밤은 지움
  spopSave(night, c, why, t) {
    if (!/^\d{4}-\d\d-\d\d$/.test(String(night))) return 0;
    const ok = c && typeof c === "object" && Object.values(c).every((v) => Array.isArray(v) && v.length === 9 && v.every((x) => Number.isFinite(x)));
    const old = this.sql.exec("SELECT js FROM spop WHERE night=?", night)[0];
    if (!ok && old && old.js) return 0; // 받은 밤을 실패로 덮지 않음
    this.sql.exec("INSERT INTO spop (night, js, why, t) VALUES (?, ?, ?, ?) ON CONFLICT(night) DO UPDATE SET js=excluded.js, why=excluded.why, t=excluded.t",
      night, ok ? JSON.stringify(c) : null, String(why || "").slice(0, 60), +t || this.now());
    this.sql.exec("DELETE FROM spop WHERE night < ?", new Date(this.now() - 120 * 864e5).toISOString().slice(0, 10));
    return ok ? 1 : 0;
  }
  // 읽기(공개 자료): from보다 뒤의 받은 밤 전부 + 마지막으로 못 받은 까닭
  spopGet(from) {
    const rows = this.sql.exec("SELECT night, js, why, t FROM spop WHERE night > ? ORDER BY night", String(from || ""));
    const nights = {};
    for (const r of rows) if (r.js) { try { nights[r.night] = JSON.parse(r.js); } catch { /* 넘김 */ } }
    const bad = rows.filter((r) => !r.js).sort((x, y) => y.t - x.t)[0];
    return { nights, wait: bad ? { night: bad.night, why: bad.why } : null };
  }
  scanHas(day, slot) { return this.sql.exec("SELECT 1 FROM scan WHERE day=? AND slot=?", String(day), String(slot)).length > 0; }
  // 시연 상권 자세히 넣기: x = {place, js} 또는 {place, why}, t = 받은 때(한국 시각 「YYYY-MM-DD HH:MM」)
  rtxSave(x, t) {
    const k = nightOf(String(t || ""));
    if (!x || !k) return 0;
    if (!x.js) { this.set("rtxBad", `${t} ${String(x.why || "").slice(0, 40)}`); return 0; }
    if (!Object.values(PLACES).some((ps) => ps.includes(x.place)) || typeof x.js !== "string" || x.js.length > 12000) return 0;
    const n = this.sql.exec("SELECT 1 FROM rtx WHERE place=? AND t=?", x.place, t).length ? 0 : 1;
    if (n) this.sql.exec("INSERT INTO rtx (place, t, night, h, js) VALUES (?, ?, ?, ?, ?)", x.place, t, k.night, k.h, x.js);
    const cut = new Date(this.now() + 9 * 3600e3 - RT_KEEP).toISOString().slice(0, 16).replace("T", " ");
    this.sql.exec("DELETE FROM rtx WHERE t < ?", cut);
    this.set("rtxGot", t);
    return n;
  }
  rtSave(rows = [], bad = []) {
    let n = 0;
    for (const r of rows) {
      const k = nightOf(r.t);
      if (!k || !Object.values(PLACES).some((ps) => ps.includes(r.place))) continue;
      const before = this.sql.exec("SELECT 1 FROM rt WHERE place=? AND t=?", r.place, r.t).length;
      if (before) continue;
      this.sql.exec("INSERT INTO rt (place, t, night, h, wk, mn, mx, lvl, fc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", r.place, r.t, k.night, k.h, k.weekend ? 1 : 0, r.mn, r.mx, r.lvl, JSON.stringify(r.fc || []));
      n++;
    }
    const cut = new Date(this.now() + 9 * 3600e3 - RT_KEEP).toISOString().slice(0, 16).replace("T", " ");
    this.sql.exec("DELETE FROM rt WHERE t < ?", cut);
    this.set("rtGot", this.now());
    this.set("rtBad", bad.slice(0, 12).join(", "));
    if (n) this.set("rtv", (+this.get("rtv") || 0) + 1);
    return n;
  }
  rtView() {
    const rtv = +this.get("rtv") || 0;
    if (!this.rtCache || this.rtCache.rtv !== rtv) this.rtCache = { rtv, areas: rtv ? this.rtAreas() : [] };
    const got = +this.get("rtGot") || 0;
    return { areas: this.rtCache.areas, got: got ? kst(got) : null, bad: this.get("rtBad") || "", home: HOME };
  }
  rtAreas() {
    const mid = (r) => (r.mn + r.mx) / 2;
    const place = (p, area) => {
      const cur = this.sql.exec("SELECT * FROM rt WHERE place=? ORDER BY t DESC LIMIT 1", p)[0];
      if (!cur) return null;
      // 평소: 같은 시(時)의 지난 밤들 평균, 같은 요일 묶음(금·토 밤 / 그 밖)이 2밤 넘으면 그것만,
      //   모자라면 다른 묶음 평균 × 서울 생활인구 금·토 비율로 채움(usualMix, 결과18)
      const rows = this.sql.exec("SELECT night, max(wk) AS wk, avg((mn + mx) / 2.0) AS m FROM rt WHERE place=? AND h=? AND night<>? GROUP BY night", p, cur.h, cur.night);
      const u = usualMix(rows, cur.wk, ratioOf(RATIO, area, cur.wk, cur.h)), same = u.ns >= 2;
      let fcs = [];
      try { fcs = JSON.parse(cur.fc || "[]"); } catch { fcs = []; }
      const fc = fcs[0];
      // 2시간 뒤 단계: 붐빔 예보 AI가 실시간 도시데이터 인구 예측을 받아 서울시 실제 단계 기준으로 다시 판단(src/lvai.js, 결과14)
      const ai = lvAt(cur, fcs, 2);
      return { place: p, t: cur.t, now: mid(cur), lvl: cur.lvl, usual: u.v, days: same ? u.ns : u.ns + u.no, same, fill: u.fill, next: fc ? { t: fc[0].slice(11), v: (fc[1] + fc[2]) / 2, lvl: fc[3] } : null,
        ai: ai ? { t: ai.t.slice(11), lvl: ai.lvl, seoul: ai.seoul, hot: ai.hot } : null };
    };
    return Object.entries(PLACES).map(([area, ps]) => {
      const xs = ps.map((p) => place(p, area)).filter(Boolean);
      if (!xs.length) return { area, none: true };
      const all = xs.length === ps.length && xs.every((x) => x.usual);
      const now = xs.reduce((s, x) => s + x.now, 0), usual = all ? xs.reduce((s, x) => s + x.usual, 0) : null;
      const t = xs.map((x) => x.t).sort().at(-1);
      // 1시간 뒤 = 지금 × 지난 4주 같은 요일 그 시각 변화 비율(처음 보는 8주 붐빔 F1 85.3, 1시간 전 그대로 84.5)
      const k = nightOf(t), r = k && SHAPE.r[area]?.[new Date(k.night + "T00:00:00Z").getUTCDay()]?.[k.h];
      const two = (n) => String(n).padStart(2, "0");
      return {
        area, t, now: Math.round(now), usual: usual && Math.round(usual), pct: usual ? Math.round((now / usual - 1) * 100) : null,
        days: Math.min(...xs.map((x) => x.days)), same: xs.every((x) => x.same), lvl: xs[0].lvl,
        ahead: r ? { t: two((k.h + 1) % 24) + ":" + two(k.min), v: Math.round(now * r), chg: Math.round((r - 1) * 100) } : null,
        seoulNext: xs.every((x) => x.next) ? { t: xs[0].next.t, v: Math.round(xs.reduce((s, x) => s + x.next.v, 0)), lvl: xs[0].next.lvl } : null,
        // 단계는 번화가 첫 장소 기준(lvl·seoulNext.lvl과 같음)
        aiLv: xs[0].ai,
        places: xs.map((x) => ({ place: x.place, t: x.t, now: Math.round(x.now), lvl: x.lvl })),
      };
    });
  }

  // ---------- 밤 시계 셋: 실시간 도시데이터 인구로 센 한 밤(rtPack), 지금 쓰는 밤 예보(fc) ----------
  get mode() { const m = this.get("mode"); return MODES.includes(m) ? m : "replay"; }
  // 지금 실제 = 지금 한국 시각의 밤(새벽 0~5시는 전날 밤), 어젯밤 = 그 하루 전
  rtNight(m = this.mode) { const k = nightOf(kstT(this.now())); return m === "live" ? k.night : addDay(k.night, -1); }
  // 번화가마다 19~3시 사람 수(만 명 아닌 명): a 실제(그 시 받은 값들 평균), b 평소, n 낮 12시 예보, r 1시간 전 예보
  //   여러 장소인 번화가(홍대·합정 3곳)는 장소마다 셈해 더함, 한 곳이라도 없는 시각은 null
  //   평소 = 그 밤 앞 4주 안의 밤들 같은 시각 평균, 같은 요일 묶음(금·토 밤 / 그 밖)이 2밤 넘으면 그것만(rtAreas와 같은 규칙)
  //   1시간 전 = 한 시각 앞 실제 × 지난 4주 같은 요일 그 시각 변화 비율(SHAPE), 낮 12시 예보 = 12시 실제 × 12시부터 비율을 차례로 곱함
  rtPack(night) {
    if (!/^\d{4}-\d\d-\d\d$/.test(String(night))) return null;
    const key = night + "|" + (+this.get("rtv") || 0);
    const hit = this.packCache && this.packCache.get(key);
    if (hit) return hit;
    const dow = new Date(night + "T00:00:00Z").getUTCDay(), wk = dow === 5 || dow === 6 ? 1 : 0;
    const cur = {}, past = {};
    for (const r of this.sql.exec("SELECT place, h, avg((mn + mx) / 2.0) AS m FROM rt WHERE night=? GROUP BY place, h", night)) cur[r.place + "|" + r.h] = r.m;
    for (const r of this.sql.exec("SELECT place, h, night, wk, avg((mn + mx) / 2.0) AS m FROM rt WHERE night < ? AND night >= ? GROUP BY place, h, night", night, addDay(night, -PAST))) (past[r.place + "|" + r.h] ||= []).push(r);
    const got = this.sql.exec("SELECT max(t) AS t FROM rt WHERE night=?", night)[0];
    // 장소마다 이 밤 마지막으로 받은 서울시 혼잡도(여유·보통·약간 붐빔·붐빔), 방은 rt가 비어 있어 여기서 같이 넘김(서울시 화면 참고 한 줄, 12/11)
    const lastLv = {};
    for (const r of this.sql.exec("SELECT place, t, lvl FROM rt WHERE night=? AND lvl IS NOT NULL ORDER BY t DESC", night)) lastLv[r.place] ||= { t: r.t, lvl: r.lvl };
    // 1시간 전 예보(12/15 결과16): 그 시각 한 시간 앞에 받은 줄에 실린 실시간 도시데이터 인구 예측(FCST_PPLTN)
    //   실제 a는 그 시(時)에 받은 값들 평균이고 서울시는 정각·30분에 새로 내므로 그 시 평균 ≈ 15분쯤 값
    //   → 그 정각 칸과 다음 정각 칸을 3:1로 이음(다음 칸이 없으면 정각 칸만), 그 칸이 없을 때만 흐름 규칙(SHAPE)
    //   실제 모인 밤 5개(12/10~14, 번화가 10곳 344칸, 이 함수로 셈) 1시간 전 오차: 흐름 규칙 7.35% → 3:1 이음 5.25%, 다섯 밤 모두 줄어듦(정각 칸만 쓰면 12/11은 흐름보다 큼)
    const sfc = {};
    for (const r of this.sql.exec("SELECT place, t, fc FROM rt WHERE night=? AND fc IS NOT NULL AND fc <> '[]'", night)) {
      const ms = Date.parse(String(r.t).replace(" ", "T") + ":00Z");
      if (!Number.isFinite(ms)) continue;
      const at = (k) => new Date((Math.floor(ms / 3600e3) + k) * 3600e3).toISOString().slice(0, 16).replace("T", " ");
      const want = at(1), next = at(2);
      let xs = [];
      try { xs = JSON.parse(r.fc); } catch { xs = []; }
      const pick = (t) => (Array.isArray(xs) ? xs.find((f) => Array.isArray(f) && f[0] === t && Number.isFinite(f[1]) && Number.isFinite(f[2])) : null);
      const x = pick(want), y = pick(next);
      if (x) (sfc[r.place + "|" + +want.slice(11, 13)] ||= []).push(y ? 0.75 * ((x[1] + x[2]) / 2) + 0.25 * ((y[1] + y[2]) / 2) : (x[1] + x[2]) / 2);
    }
    const rd = (v) => (v == null ? null : Math.round(v));
    const areas = {};
    for (const [area, ps] of Object.entries(PLACES)) {
      const rows = ps.flatMap((p) => Object.entries(past).filter(([k]) => k.startsWith(p + "|")).flatMap(([, xs]) => xs));
      const all = new Set(rows.map((x) => x.night)), same = new Set(rows.filter((x) => x.wk === wk).map((x) => x.night)), use = same.size >= 2 ? same : all;
      const sum = (f) => { let t = 0; for (const p of ps) { const v = f(p); if (v == null) return null; t += v; } return t; };
      const A = (h) => sum((p) => cur[p + "|" + h] ?? null);
      // 평소: 같은 요일 묶음 2밤 이상이면 그것만, 모자라면 다른 묶음 × 생활인구 금·토 비율로 채움(usualMix, 결과18)
      const B = (h) => sum((p) => usualMix(past[p + "|" + h] || [], wk, ratioOf(RATIO, area, wk, h)).v);
      const q = (h) => SHAPE.r[area]?.[dow]?.[h] ?? null;
      const a12 = A(12);
      const N = (h) => { if (a12 == null) return null; let v = a12; for (const k of SEQ.slice(0, SEQ.indexOf(h))) { if (q(k) == null) return null; v *= q(k); } return v; };
      const RS = (h) => sum((p) => { const xs = sfc[p + "|" + h]; return xs && xs.length ? xs.reduce((t, v) => t + v, 0) / xs.length : null; });
      const R = (h) => { const s = RS(h); if (s != null) return s; const p = SEQ[SEQ.indexOf(h) - 1], v = A(p); return v == null || q(p) == null ? null : v * q(p); };
      // rs: 시각마다 1시간 전 예보가 서울시 예측이면 1, 흐름 규칙이면 0(화면 출처 줄)
      areas[area] = { a: H.map((h) => rd(A(h))), b: H.map((h) => rd(B(h))), n: H.map((h) => rd(N(h))), r: H.map((h) => rd(R(h))), rs: H.map((h) => (RS(h) != null ? 1 : 0)), days: use.size, same: same.size >= 2, lv: lastLv[ps[0]] || null };
    }
    const p = { night, w: WD[dow], got: got && got.t ? got.t.slice(11) : null, areas };
    (this.packCache ||= new Map()).set(key, p);
    if (this.packCache.size > 4) this.packCache.delete(this.packCache.keys().next().value);
    return p;
  }
  // 지금 쓰는 밤 예보(손님 예보 줄·사장님 12시 예보·구청 제안·서울시 화면·보고서가 모두 이것):
  //   n·r·a = 시연 상권(AREA) 시각마다 평소 대비 %, 실시간 밤은 abs에 번화가 10곳 사람 수도 같이(서울시 화면 지도·그림)
  //   실시간 자료가 모자라면(평소와 견줄 지난 밤이 없음 등) 9월 11일 다시 보기로 보이고 까닭(short)을 시연 관리자 화면에 보임
  fc() {
    const m = this.mode;
    if (m === "replay") return { ...areaFc(this.get("night")), src: "replay", mode: m };
    const want = this.rtNight(m), p = this.ext && this.ext.night === want ? this.ext : this.rtPack(want), z = p && p.areas[AREA];
    const pct = (k) => z[k].map((v, i) => (v == null || !z.b[i] ? null : Math.round((v / z.b[i] - 1) * 100)));
    // AI 오늘 밤 조사(src/scan.js)로 그 밤 이 번화가에 효과를 잰 크기의 행사가 있으면 낮 12시 예보(n)에만 잰 효과를 씌움, 1시간 전(r)·실제(a)는 그대로
    const SV = p ? scanView(p.night, this.scanGet({ day: p.night }).saved, SCAN_PRE) : null;
    const boost = (area) => (SV ? evBoost(SV.events, SV.effect, p.night, area) : null);
    const ev = z ? boost(AREA) : null;
    const f = z ? { n: pct("n").map((x) => (ev ? boostPct(x, ev.chg) : x)), r: pct("r"), a: pct("a") } : null;
    const have = f ? f.a.filter((x) => x != null).length : 0;
    // 어젯밤은 실제가 4시각 넘게 있어야, 지금 실제는 낮 12시 예보가 있어야 보임
    const ok = f && (m === "yday" ? have >= 4 : f.n.some((x) => x != null));
    if (!ok) {
      const short = !z || !z.a.concat(z.n).some((x) => x != null) ? `${want.slice(5).replace("-", "/")} 밤 실시간 인구를 아직 못 받음` : !z.days ? "평소와 견줄 지난 밤 실시간 자료가 아직 없음" : m === "live" ? "오늘 낮 12시 실시간 인구가 없음" : "실제 자료가 4시각이 안 됨";
      return { ...areaFc(null), src: "replay", mode: m, want, short };
    }
    return { night: p.night, w: p.w, tag: "", h: H, ...f, last: AI.last[AREA], acc: AI.night.all.한시간앞.맞은비율, src: "rt", mode: m, days: z.days, same: z.same, got: p.got, have, rs: z.rs || null, ev,
      abs: Object.fromEntries(Object.entries(p.areas).map(([k, v]) => { const e = boost(k); return [k, { a: v.a, b: v.b, n: e ? v.n.map((x) => (x == null ? x : Math.round(x * (1 + e.chg / 100)))) : v.n, r: v.r, rs: v.rs || null, lv: v.lv || null, ev: e, at: (PLACES[k] || []).join(", ") }]; })) };
  }
  // 시연 관리자 화면: 밤 시계 고르기(그 방을 연 시연 관리자 화면만, 기본 공용 판은 늘 9월 11일), 지금 실제는 19~3시에 시연 시각이 실제 시각을 따라감
  setMode({ admin, mode }) {
    if (!this.get("room") || !admin || admin !== this.get("admin")) return { error: "시연 관리자 화면에서만 바꿔요", status: 403 };
    if (!MODES.includes(mode)) return { error: "밤 시계를 골라 주세요", status: 400 };
    this.set("mode", mode); this.sql.exec("DELETE FROM meta WHERE k='lclock'");
    if (this.liveH != null) this.sql.exec("DELETE FROM meta WHERE k='prep'");
    const [, mo, d] = (mode === "replay" ? FC_NIGHT : this.rtNight(mode)).split("-").map(Number);
    this.log("clock", `밤 시계: ${mode === "replay" ? "" : mode === "live" ? "지금 실제 " : "어젯밤 다시 보기 "}${mo}월 ${d}일 밤${mode === "replay" ? " 다시 보기" : ""}`);
    return { mode };
  }

  // ---------- 읽기(모든 앱이 2~3초마다): v가 같으면 짧게 ----------
  snapshot({ v, coupon, ride, ticket, shop, key, wait } = {}) {
    const cur = this.v;
    // 사장님 앱은 계산대 번호가 30초마다 바뀌므로 판 번호가 같아도 번호를 줌
    if (v !== undefined && +v === cur) return shop ? { v: cur, same: true, myShop: this.boardOf(shop, key) } : { v: cur, same: true };
    const all = this.sql.exec("SELECT shop, count(*) AS n, sum(CASE WHEN used IS NOT NULL THEN 1 ELSE 0 END) AS u FROM coupon GROUP BY shop");
    const per = Object.fromEntries(all.map((r) => [r.shop, { issued: r.n, used: r.u || 0 }]));
    const shops = this.shops().map((s) => ({ ...s, issued: per[s.id]?.issued || 0, used: per[s.id]?.used || 0, bill: (per[s.id]?.used || 0) * FEE }));
    const issued = shops.reduce((t, s) => t + s.issued, 0), used = shops.reduce((t, s) => t + s.used, 0);
    this.rideGc();
    const groups = this.sql.exec("SELECT grp, dir, slot, count(*) AS n, sum(fake) AS f, min(t) AS t FROM ride GROUP BY grp ORDER BY t DESC LIMIT 30")
      .map((g) => ({ g: g.grp, dir: g.dir, slot: g.slot, n: g.n, fake: g.f || 0, t: this.dt(g.t) }));
    const out = {
      v: cur, clock: this.clock, area: AREA, fee: FEE, dirs: DIRS, slots: SLOTS, homeNight: HOME_NIGHT,
      shops,
      coupons: { issued, used, bill: used * FEE, recent: this.sql.exec("SELECT shop, people, off, lang, t, used FROM coupon ORDER BY t DESC LIMIT 12").map((c) => ({ shop: this.shopRow(c.shop)?.name || c.shop, people: c.people, off: c.off, lang: c.lang, t: this.dt(c.t), used: c.used ? this.dt(c.used) : null })) },
      rides: { people: groups.reduce((t, g) => t + g.n, 0), matched: groups.filter((g) => g.n >= 2).length, waiting: groups.filter((g) => g.n === 1).length, groups },
      events: this.sql.exec("SELECT t, k, text FROM ev ORDER BY n DESC LIMIT 15").map((e) => ({ t: this.dt(e.t), at: e.t, k: e.k, text: e.text })),
      live: this.rtView(),
      // 새 앱: 가게마다 오늘 쿠폰(남은 장 수·사용·수수료)과 오는 중, 전체 합
      room: !!this.get("room"), prep: !!this.get("prep"), rate: RATE, quota: QUOTA, now: this.now(), night: this.get("night") || null, fc: this.fc(), main: MAIN,
      cp: this.cpView(), prop: this.propView(), stage: this.stageView(), dm: this.dmStats(), wait: this.waitAll(), book: this.bookView(),
      modes: { replay: FC_NIGHT, yday: this.rtNight("yday"), live: this.rtNight("live"), lock: this.liveH != null }, // 시연 관리자 화면 밤 시계 단추
    };
    if (coupon) out.myCoupon = this.couponView(coupon);
    if (ticket) out.myTicket = this.ticketView(ticket);
    if (shop) out.myShop = this.boardOf(shop, key);
    if (wait) out.myWait = this.waitMine(wait);
    if (ride) out.myRide = this.rideView(ride);
    return out;
  }
  rideGc() { this.sql.exec("DELETE FROM ride WHERE coalesce(exp, t + ?) < ?", RIDE_KEEP, this.now()); }
  couponView(code) {
    const c = this.sql.exec("SELECT * FROM coupon WHERE code=?", String(code).toUpperCase())[0];
    if (!c) return { gone: true };
    return { code: c.code, shop: this.shopRow(c.shop)?.name, shopId: c.shop, people: c.people, off: c.off, hour: c.hour, t: this.dt(c.t), used: c.used ? this.dt(c.used) : null };
  }
  rideView(id) {
    const r = this.sql.exec("SELECT * FROM ride WHERE id=?", String(id))[0];
    if (!r) return { gone: true };
    const n = this.sql.exec("SELECT count(*) AS n, sum(fake) AS f FROM ride WHERE grp=?", r.grp)[0];
    const d = DIRS.find((x) => x.gu === r.dir), top = fare(d.km, d.out);
    return { id: r.id, dir: r.dir, slot: r.slot, gender: r.gender, n: n.n, fake: n.f || 0, km: d.km, alone: top, each: n.n >= 2 ? each(top, n.n) : null, full: n.n >= 3, car: n.n >= 2 ? carOf(r.grp) : null };
  }

  // ---------- 쓰기 ----------
  // 어떤 쓰기든 이 문으로: 지킴이(횟수) → 처리 → 판 번호 올림
  call(name, ip, body = {}) {
    if (!body || typeof body !== "object") return { error: "잘못된 요청", status: 400 };
    // 방(4자리): 시연 관리자 화면이 연 방만 씀, 안 연 번호·끝난 방은 「없는 방」(rm은 입구 index.js가 주소의 r을 보고 넣음)
    if (body.rm && !this.get("room") && name !== "claim") return name === "snapshot" ? { noroom: true } : { error: "없는 방이에요(참여 코드를 다시 확인해 주세요)", status: 404 };
    if (this.liveTick()) this.bump();
    if (this.waitTick()) this.bump();
    if (this.dmAuto()) this.bump();
    if (name === "snapshot") return this.snapshot(body);
    if (name === "shopMap") return this.shopMap();
    if (name === "rtDump") return this.rtDump(body);
    if (name === "scanGet") return this.scanGet(body);
    // 진행판 「지금 찾기」(#98): 그 방을 연 시연 관리자 화면 열쇠인지만 봄(입구 index.js가 부름)
    if (name === "adminOk") return { ok: !!(this.get("room") && body.admin && body.admin === this.get("admin")) };
    if (name === "keys") return { keys: this.keys() }; // 입구가 운영 비밀번호를 확인한 뒤에만 부름
    // 18시 혜택 문구: 입구(/api/offer)만 부름(LIVE_POST에 없어 손님 앱이 직접 못 부름), 문구는 서버가 AI로 만든 것만 저장
    if (name === "offerFacts") return this.offerFacts(body);
    if (name === "planDraft") return this.planDraft(body);
    const fn = { wait: this.waitJoin, waitPush: this.waitPush, waitOut: this.waitOut, waitCall: this.waitCall, waitSeat: this.waitSeat, waitNo: this.waitNo, shop: this.setShop, coupon: this.issue, scan: this.scan, verify: this.verify, ride: this.ride, fake: this.fake, cancel: this.cancel, clock: this.setClock, mode: this.setMode, stage: this.setStage, reset: (b) => this.reset(false, b),
      claim: this.claim, ticket: (b) => this.ticket(b), crowd: this.crowd, crowdPay: this.crowdPay, check: this.check, pay: this.pay, unpay: this.unpay, status: this.ownerStatus, undo: this.undo, propose: this.propose, answer: this.answer, plan: this.plan, pause: this.pause, dm: this.dmAsk, dmr: this.dmReply, book: this.book }[name];
    if (!fn) return { error: "없는 요청", status: 404 };
    if (!this.allow(ip || "x")) return { error: "잠시 뒤에 다시 눌러 주세요", status: 429 };
    const r = fn.call(this, body);
    if (!r.error) this.bump();
    return { ...r, v: this.v };
  }

  // 사장님: 오늘 상태·빈자리·혜택·혜택 시간(고르기만)
  setShop({ id, status, seats, offer, hours }) {
    const s = this.shopRow(id);
    if (!s) return { error: "골목 참여 가게를 골라 주세요", status: 400 };
    const hrs = Array.isArray(hours) ? [...new Set(hours.map(Number))] : null;
    if (!STATUS.includes(status) || !Number.isInteger(seats) || seats < 0 || seats > 30 || !OFFER.includes(offer) || !hrs || hrs.length > 9 || !hrs.every((h) => H.includes(h)))
      return { error: "오늘 상태·빈자리 수(0~30)·혜택·혜택 시간을 골라 주세요", status: 400 };
    const st = { status, seats: status === "만석" ? 0 : seats, offer, hours: hrs.sort((a, b) => H.indexOf(a) - H.indexOf(b)) };
    this.putShop(id, st);
    this.log("shop", `${s.name} ${st.status}, 빈자리 ${st.seats}${st.offer ? `, 할인 ${won(st.offer)}` : ""}`);
    return { shop: this.shopRow(id) };
  }

  // 방문객: 추천받은 골목 가게 쿠폰 받기, 받자마자 그 가게 빈자리를 인원만큼 잡아 둠
  issue({ shop, people, lang }) {
    const s = this.shopRow(shop);
    if (!s) return { error: "쿠폰은 골목 참여 가게만 있어요", status: 400 };
    if (!Number.isInteger(people) || people < 1 || people > 10) return { error: "인원(1~10명)을 골라 주세요", status: 400 };
    const hour = this.clock;
    if (!s.offer || !s.hours.includes(hour)) return { error: `${s.name}은(는) 지금(${hh(hour)}) 할인이 없어요`, status: 409 };
    if (s.status === "만석" || s.seats < people) return { error: `${s.name} 빈자리가 ${s.seats}자리라 ${people}명은 못 받아요`, status: 409 };
    const code = rnd(6), seats = s.seats - people;
    this.sql.exec("INSERT INTO coupon (code, shop, people, off, lang, hour, t, used) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)", code, s.id, people, s.offer, LANGS.includes(lang) ? lang : "ko", hour, this.now());
    this.sql.exec("DELETE FROM coupon WHERE code IN (SELECT code FROM coupon ORDER BY t DESC LIMIT -1 OFFSET ?)", MAX_COUPON);
    this.putShop(s.id, { status: seats === 0 ? "만석" : s.status, seats });
    this.log("coupon", `${s.name} 쿠폰 발급 ${people}명, 빈자리 ${s.seats} → ${seats}`);
    return { coupon: this.couponView(code) };
  }

  // 사장님: 손님 쿠폰 QR(또는 글자 6개)을 찍음 → 사용 완료, 청구 1,000원, 한 번만
  scan({ shop, code }) {
    const s = this.shopRow(shop);
    if (!s) return { error: "먼저 내 가게를 골라 주세요", status: 400 };
    const m = String(code || "").toUpperCase().match(/BAMCAST:([A-Z0-9]{6})|^\s*([A-Z0-9]{6})\s*$/);
    if (!m) return { ok: false, why: "밤예보 쿠폰이 아니에요" };
    const c = this.sql.exec("SELECT * FROM coupon WHERE code=?", m[1] || m[2])[0];
    if (!c) return { ok: false, why: "없는 쿠폰이에요(글자를 다시 확인해 주세요)" };
    if (c.shop !== s.id) return { ok: false, why: `다른 가게(${this.shopRow(c.shop)?.name}) 쿠폰이에요` };
    if (c.used) return { ok: false, why: `이미 ${this.dt(c.used)}에 사용한 쿠폰이에요, 다시 쓸 수 없어요` };
    this.sql.exec("UPDATE coupon SET used=? WHERE code=?", this.now(), c.code);
    const u = this.sql.exec("SELECT count(*) AS n FROM coupon WHERE shop=? AND used IS NOT NULL", s.id)[0].n;
    this.log("scan", `${s.name} 쿠폰 사용 완료(${c.people}명, ${won(c.off)} 할인), 청구 ${won(FEE)}`);
    return { ok: true, coupon: this.couponView(c.code), shopUsed: u, shopBill: u * FEE };
  }

  // 방문객: 휴대폰 본인 인증(합승 전 한 번), 택시발전법 시행규칙 제11조의2(본인 여부 확인, 경형·소형·중형은 같은 성별끼리)
  //   성별은 인증 결과로만 정함(손님이 고르는 칸 없음), 시연판은 통신사 본인확인 대신 시연 계정(여성)으로 인증
  verify() {
    this.sql.exec("DELETE FROM vrf WHERE t < ?", this.now() - VRF_KEEP);
    const id = rnd(10);
    this.sql.exec("INSERT INTO vrf (id, gender, t) VALUES (?, ?, ?)", id, ID_DEMO_GENDER, this.now());
    this.sql.exec("DELETE FROM vrf WHERE id IN (SELECT id FROM vrf ORDER BY t DESC LIMIT -1 OFFSET ?)", MAX_VRF);
    this.log("ride", "합승 본인 인증(시연 계정)");
    return { verify: { id, gender: ID_DEMO_GENDER, demo: true } };
  }
  // 방문객: 귀가 묶기 신청(동의하고 본인 인증한 폰만), 같은 방향·출발편·인증된 성별의 덜 찬 묶음에 먼저 들어감
  //   폰이 성별을 보내도 쓰지 않고 인증 번호(vid)로 서버 표의 성별만 씀
  //   rq: 폰이 만든 신청 번호(답이 끊겨 다시 눌러도 같은 번호라 나와 나를 묶지 않음, #62), 기록 줄에는 방향을 남기지 않음(귀가 줄을 지운 뒤에도 남는 기록)
  ride({ dir, slot, vid, consent, rq }) {
    if (consent !== true) return { error: "방향·인증한 성별을 합승 매칭에만 쓰는 데 동의해 주세요", status: 400 };
    if (!DIRS.some((d) => d.gu === dir) || !SLOTS.includes(slot)) return { error: "방향·출발 시각을 골라 주세요", status: 400 };
    const key = typeof rq === "string" && RID.test(rq) ? rq : null;
    if (key) { const was = this.rideView(key); if (!was.gone) return { ride: was }; }
    const me = typeof vid === "string" && RID.test(vid) ? this.sql.exec("SELECT gender FROM vrf WHERE id=? AND t >= ?", vid, this.now() - VRF_KEEP)[0] : null;
    if (!me || !GENDERS.includes(me.gender)) return { error: "휴대폰 본인 인증을 먼저 해 주세요", status: 403 };
    const id = this.join(dir, slot, me.gender, 0, key || undefined);
    const r = this.rideView(id);
    this.log("ride", r.n >= 2 ? `귀가 ${slot} 출발 합승 매칭 ${r.n}명` : `귀가 ${slot} 출발 신청(같은 방향 기다림)`);
    return { ride: r };
  }
  join(dir, slot, gender, fake, id = rnd(10)) {
    this.rideGc();
    const g = this.sql.exec("SELECT grp, count(*) AS n FROM ride WHERE dir=? AND slot=? AND gender=? GROUP BY grp HAVING n < 3 ORDER BY n DESC, min(t) LIMIT 1", dir, slot, gender)[0];
    this.sql.exec("INSERT INTO ride (id, dir, slot, gender, grp, fake, t, exp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, dir, slot, gender, g ? g.grp : rnd(8), fake, this.now(), Math.min(rideExp(this.now(), slot), this.now() + RIDE_MAX));
    this.sql.exec("DELETE FROM ride WHERE id IN (SELECT id FROM ride ORDER BY t DESC LIMIT -1 OFFSET ?)", MAX_RIDE);
    return id;
  }
  // 혼자 시험할 때: 내 묶음에 같은 방향·출발편·성별 가상 신청자 한 명(묶음이 다 차면 안 됨)
  //   시험용 방 시연 관리자 화면은 방 열쇠(admin)와 묶음 번호(g)로 아무 묶음에나 넣음(손님 신청 번호를 몰라도 됨)
  fake({ id, admin, g }) {
    if (g !== undefined) {
      if (!this.get("room") || !admin || admin !== this.get("admin")) return { error: "시연 관리자 화면에서만 넣어요", status: 403 };
      const m = this.sql.exec("SELECT id FROM ride WHERE grp=? AND fake=0 LIMIT 1", String(g))[0];
      if (!m) return { error: "없는 합승이에요", status: 404 };
      id = m.id;
    }
    const me = this.rideView(id);
    if (me.gone) return { error: "귀가 신청을 먼저 해 주세요", status: 400 };
    if (me.full) return { error: "이미 3명이 모두 모였어요", status: 409 };
    const r = this.sql.exec("SELECT grp FROM ride WHERE id=?", id)[0];
    this.sql.exec("INSERT INTO ride (id, dir, slot, gender, grp, fake, t, exp) VALUES (?, ?, ?, ?, ?, 1, ?, ?)", rnd(10), me.dir, me.slot, me.gender, r.grp, this.now(), Math.min(rideExp(this.now(), me.slot), this.now() + RIDE_MAX));
    const v = this.rideView(id);
    this.log("ride", `귀가 ${v.slot} 출발 합승 매칭 ${v.n}명(가상 신청자 포함)`);
    // 시연 관리자 화면에는 손님 신청 번호를 돌려주지 않음(그 번호로 손님 신청을 지울 수 있어서)
    return g !== undefined ? { group: { g: String(g), n: v.n, full: v.full } } : { ride: v };
  }
  cancel({ id }) {
    const me = this.rideView(id);
    if (me.gone) return { error: "없는 신청이에요", status: 404 };
    const r = this.sql.exec("SELECT grp FROM ride WHERE id=?", id)[0];
    this.sql.exec("DELETE FROM ride WHERE id=?", id);
    this.sql.exec("DELETE FROM ride WHERE grp=? AND fake=1 AND NOT EXISTS (SELECT 1 FROM ride WHERE grp=? AND fake=0)", r.grp, r.grp);
    // 남은 사람이 혼자가 되면 같은 방향·출발편·성별의 덜 찬 다른 묶음으로(취소 뒤 둘이 따로 혼자 기다리던 것, #62)
    const left = this.sql.exec("SELECT id FROM ride WHERE grp=?", r.grp);
    if (left.length === 1) {
      const g = this.sql.exec("SELECT grp, count(*) AS n FROM ride WHERE dir=? AND slot=? AND gender=? AND grp<>? GROUP BY grp HAVING n < 3 ORDER BY n DESC, min(t) LIMIT 1", me.dir, me.slot, me.gender, r.grp)[0];
      if (g) this.sql.exec("UPDATE ride SET grp=? WHERE id=?", g.grp, left[0].id);
    }
    this.log("ride", `귀가 ${me.slot} 출발 신청 취소`);
    return { ride: { gone: true } };
  }

  // 서울시 화면: 시연 시각(19~03시) 바꾸기
  setClock({ h, admin }) {
    // 시험용 방은 그 방을 연 시연 관리자 화면만 시각을 바꿈(손님 앱이 바꾸면 모두의 화면이 바뀜)
    if (this.get("room") && (!admin || admin !== this.get("admin"))) return { error: "시연 관리자 화면에서만 시각을 바꿔요", status: 403 };
    if (this.liveH != null) return { error: "지금 실제는 19~3시에 시각이 저절로 가요", status: 409 };
    // 18시 = 사장님 준비 때: 영업 전이라 시계는 19시, 가게 할인은 기본값으로 돌리고 사장님이 오늘 할인을 새로 고름(자리 상태는 그대로)
    if (h === PREP_H) {
      this.sql.exec("DELETE FROM meta WHERE k LIKE 'plan:%' OR k LIKE 'rate:%' OR k LIKE 'pitch:%' OR k LIKE 'pd:%' OR k LIKE 'pause:%'");
      for (const s of ALLEY) this.putShop(s.id, { offer: BASE[s.id].offer, hours: BASE[s.id].hours });
      this.sql.exec("DELETE FROM bk"); // 새 밤 준비: 지난 밤 미리 잡은 자리는 지움
      this.set("prep", String(this.now())); this.putClock(H[0]); // 값 = 준비를 시작한 때(18시를 다시 누르면 사장님 앱이 새 준비로 알아봄)
      this.log("clock", "18:00 사장님 준비(오늘 할인 고르기)");
      return { clock: PREP_H };
    }
    if (!H.includes(h)) return { error: "19:00~03:00 사이 시각을 골라 주세요", status: 400 };
    this.sql.exec("DELETE FROM meta WHERE k='prep'");
    this.putClock(h);
    this.log("clock", `시연 시각 ${hh(h)}`);
    return { clock: h };
  }

  // 시연 관리자 화면: 지금 장면(1~3, 서울시 화면이 그 탭으로 넘어감)과 손님 앱 언어(태국어로 바꾸기 → 이 방 손님 앱이 모두 그 언어로, ""는 각자 원래 언어로)
  setStage({ admin, scene, lang }) {
    if (!this.get("room") || !admin || admin !== this.get("admin")) return { error: "시연 관리자 화면에서만 바꿔요", status: 403 };
    if (scene !== undefined) {
      if (![1, 2, 3].includes(scene)) return { error: "장면 1~3을 골라 주세요", status: 400 };
      this.set("scene", scene); this.set("scn", (+this.get("scn") || 0) + 1); // 같은 장면을 다시 눌러도 서울시 화면이 그 탭으로
      this.log("stage", `장면 ${scene}`);
    }
    if (lang !== undefined) {
      if (!["", ...SHOW].includes(lang)) return { error: "언어를 골라 주세요", status: 400 };
      this.set("slang", lang); this.set("sn", (+this.get("sn") || 0) + 1);
      this.log("stage", lang ? `손님 앱 ${SHOW_NAME[lang]}로` : "손님 앱 원래 언어로");
    }
    return { stage: this.stageView() };
  }
  stageView() { return { scene: +this.get("scene") || 1, sc: +this.get("scn") || 0, lang: this.get("slang") || "", n: +this.get("sn") || 0 }; }

  // 처음 상태로(가게 기본값, 쿠폰·귀가·기록 지움, 시각 22:00)
  reset(first = false, body = {}) {
    // 방은 그 방을 연 시연 관리자 화면(admin)만, 기본 공용 판은 입구가 운영 비밀번호를 확인함
    if (!first && this.get("room") && (!body || body.admin !== this.get("admin"))) return { error: "시연 관리자 화면에서만 처음으로 되돌려요", status: 403 };
    this.sql.exec("DELETE FROM shop"); this.sql.exec("DELETE FROM coupon"); this.sql.exec("DELETE FROM ride"); this.sql.exec("DELETE FROM ev");
    this.sql.exec("DELETE FROM tk"); this.sql.exec("DELETE FROM cp"); this.sql.exec("DELETE FROM tkfake"); this.sql.exec("DELETE FROM dm"); this.sql.exec("DELETE FROM bk"); this.waitSeed();
    this.sql.exec("DELETE FROM meta WHERE k LIKE 'cc:%' OR k LIKE 'scan:%' OR k LIKE 'undo:%' OR k = 'prop' OR k LIKE 'propr:%' OR k = 'prep' OR k LIKE 'plan:%' OR k LIKE 'rate:%' OR k LIKE 'pitch:%' OR k LIKE 'pd:%' OR k LIKE 'pause:%' OR k LIKE 'full:%' OR k LIKE 'stt:%'");
    this.set("clkh", "[]"); this.putClock(22); this.set("scene", 1);
    if (this.get("slang")) { this.set("slang", ""); this.set("sn", (+this.get("sn") || 0) + 1); } // 손님 앱도 원래 언어로
    this.set("v", (first ? 0 : this.v) + 1);
    this.log("reset", "시연 처음 상태(가게 기본값, 22:00)");
    return { ok: true, v: this.v };
  }
  // ================= 새 앱(12/08): 방·티켓·계산대 QR·결제 금액 할인·사장님 상태 =================
  // 방 열기(입구가 빈 번호를 골라 부름): 사장님 열쇠(가게마다 비밀 주소)와 시연 관리자 화면 열쇠를 돌려줌
  claim() {
    if (this.get("room")) return { error: "이미 쓰는 방", status: 409 };
    this.set("room", this.now());
    const admin = rnd(10);
    this.set("admin", admin);
    this.log("room", "방 열림");
    return { keys: this.keys(), admin };
  }
  keys() {
    return Object.fromEntries([...ALLEY, ...WAITS].map((s) => {
      let k = this.get("key:" + s.id);
      if (!k) { k = rnd(10); this.set("key:" + s.id, k); }
      return [s.id, k];
    }));
  }
  ownerOk(shop, key) { return !!BASE[shop] && typeof key === "string" && key.length >= 8 && this.get("key:" + shop) === key; }

  // 계산대 번호: 30초 칸마다 새 6자리, 앞 두 칸 번호도 받음(6자리를 손으로 넣는 사이 번호가 바뀌어도 됨, 최대 1분 30초), 부를 때 만듦
  codeOf(shop) {
    const w = Math.floor(this.now() / WIN);
    let c = JSON.parse(this.get("cc:" + shop) || "null");
    if (!c || c.w !== w) {
      const old = c ? [{ w: c.w, code: c.code }, ...(c.old || [])].filter((o) => o.w >= w - 2) : [];
      c = { w, code: six(), old };
      this.set("cc:" + shop, JSON.stringify(c));
    }
    return c;
  }
  matchCode(d, hint) {
    const ids = hint ? (BASE[hint] ? [hint] : []) : ALLEY.map((s) => s.id);
    return ids.find((id) => { const c = this.codeOf(id); return c.code === d || (c.old || []).some((o) => o.code === d); }) || null;
  }

  cpStats() {
    const rows = this.sql.exec("SELECT shop, count(*) AS n, sum(CASE WHEN used IS NOT NULL THEN 1 ELSE 0 END) AS u, sum(coalesce(amount, 0)) AS a, sum(coalesce(off, 0)) AS o FROM cp GROUP BY shop");
    // 오는 중: 아직 안 쓴 쿠폰 중 그 티켓에서 가장 앞 가게(2시간 안에 받은 것)
    //   사장님이 취소한 쿠폰(vd)은 그 팀이 이미 가게 계산대에 있으니 오는 중도 아니고, 그 티켓의 다음 가게를 막지도 않음(#63 검토)
    const com = this.sql.exec("SELECT c.shop, count(*) AS teams, sum(c.people) AS people, max(c.t) AS t, sum(CASE WHEN c.ticket IN (SELECT id FROM tkfake) THEN 1 ELSE 0 END) AS fake FROM cp c WHERE c.used IS NULL AND c.vd IS NULL AND c.t > ? AND NOT EXISTS (SELECT 1 FROM cp d WHERE d.ticket = c.ticket AND d.used IS NULL AND d.vd IS NULL AND d.ord < c.ord) GROUP BY c.shop", this.now() - 2 * 3600e3);
    // 2차로 올 예정: 아직 안 쓴 쿠폰 중 그 티켓에 더 앞 가게(안 쓴 쿠폰)가 있는 것(2시간 안), 2차 코스 고르기가 이만큼 빈자리에서 뺌(#41)
    const lat = this.sql.exec("SELECT c.shop, count(*) AS teams, sum(c.people) AS people FROM cp c WHERE c.used IS NULL AND c.vd IS NULL AND c.t > ? AND EXISTS (SELECT 1 FROM cp d WHERE d.ticket = c.ticket AND d.used IS NULL AND d.vd IS NULL AND d.ord < c.ord) GROUP BY c.shop", this.now() - 2 * 3600e3);
    const out = {};
    for (const s of ALLEY) out[s.id] = { issued: 0, used: 0, fee: 0, amount: 0, off: 0, left: QUOTA, coming: { teams: 0, people: 0, fake: 0, t: null }, later: { teams: 0, people: 0 } };
    for (const r of rows) Object.assign(out[r.shop], { issued: r.n, used: r.u || 0, fee: (r.u || 0) * FEE, amount: r.a || 0, off: r.o || 0, left: Math.max(0, QUOTA - r.n) });
    for (const r of com) out[r.shop].coming = { teams: r.teams, people: r.people, fake: r.fake || 0, t: this.dt(r.t), at: r.t };
    for (const r of lat) out[r.shop].later = { teams: r.teams, people: r.people };
    return out;
  }
  cpView() {
    const per = this.cpStats(), all = Object.values(per);
    const sum = (k) => all.reduce((t, x) => t + x[k], 0);
    const tk = this.sql.exec("SELECT count(*) AS n, sum(people) AS p, sum(CASE WHEN id IN (SELECT id FROM tkfake) THEN 1 ELSE 0 END) AS f, sum(CASE WHEN lang <> 'ko' THEN 1 ELSE 0 END) AS fl FROM tk")[0];
    // 성과 지표(기획안 8장): 티켓 받고 골목 가게에서 한 번 이상 계산한 팀(손님 나눔), 외국어 티켓(외국인 이용)
    const went = this.sql.exec("SELECT count(DISTINCT ticket) AS w FROM cp WHERE used IS NOT NULL AND ticket IN (SELECT id FROM tk)")[0];
    return { per, tickets: tk.n, people: tk.p || 0, fake: tk.f || 0, foreign: tk.fl || 0, went: went.w || 0, issued: sum("issued"), used: sum("used"), fee: sum("fee"), amount: sum("amount"), off: sum("off") };
  }

  // 방문객: 코스(골목 가게 1~3곳)로 티켓 받기, 지금이나 다음 시각에 혜택이 있고 쿠폰이 남은 가게만 쿠폰이 붙음
  // fake: 시연 관리자 화면 가상 손님(call 문으로는 못 넘김, crowd만 넘김), 일어난 일은 crowd가 한 줄로 적음
  //   prev: 이 폰이 전에 받은 티켓, 새 티켓을 받으면 그 티켓의 안 쓴 쿠폰은 지움(쓴 쿠폰은 기록으로 남김, #62)
  // rq: 폰이 만든 다시 누름 번호(답이 끊겨 다시 눌러도 티켓 한 장), prev: 이 폰이 받은 옛 티켓(안 쓴 쿠폰을 돌려놓고, 같이 가는 사람 폰은 새 티켓으로 따라옴)
  // nocp: 쿠폰 없이 코스만 담음(손님이 쿠폰 없이 가게에 문의·방문 예약만 할 때), 쿠폰이 없어 「오는 중」에도 안 셈
  ticket({ people, stops, lang, prev, rq, nocp }, fake = false) {
    if (!Number.isInteger(people) || people < 1 || people > 10) return { error: "인원(1~10명)을 골라 주세요", status: 400 };
    if (!Array.isArray(stops) || stops.length < 1 || stops.length > 3 || new Set(stops).size !== stops.length) return { error: "갈 곳을 1~3곳 골라 주세요", status: 400 };
    const ss = stops.map((id) => this.shopRow(id));
    if (ss.some((s) => !s)) return { error: "골목 참여 가게만 담을 수 있어요", status: 400 };
    const rqOk = !fake && typeof rq === "string" && /^[A-Z0-9]{8}$/.test(rq);
    if (rqOk && this.sql.exec("SELECT 1 FROM tk WHERE id=?", rq).length) return { ticket: this.ticketView(rq), again: true };
    const pv = typeof prev === "string" && /^[A-Z0-9]{8}$/.test(prev) ? prev : null;
    if (pv) {
      this.sql.exec("DELETE FROM cp WHERE ticket=? AND used IS NULL", prev);
      if (!this.sql.exec("SELECT 1 FROM cp WHERE ticket=? LIMIT 1", prev).length) { this.sql.exec("DELETE FROM tk WHERE id=?", prev); this.sql.exec("DELETE FROM tkfake WHERE id=?", prev); }
    }
    const id = rqOk ? rq : rnd(8), now = this.now(), h = this.clock, next = H.indexOf(h) + 1 < H.length ? H[H.indexOf(h) + 1] : null; // 03시 다음은 없음(19시로 돌지 않음)
    this.sql.exec("DELETE FROM cp WHERE ticket IN (SELECT id FROM tk WHERE t < ?)", now - TICKET_KEEP);
    this.sql.exec("DELETE FROM tk WHERE t < ?", now - TICKET_KEEP);
    this.sql.exec("INSERT INTO tk (id, people, lang, stops, t, bad, prev) VALUES (?, ?, ?, ?, ?, 0, ?)", id, people, LANGS.includes(lang) ? lang : "ko", JSON.stringify(stops), now, pv);
    if (fake) this.sql.exec("INSERT INTO tkfake (id) VALUES (?)", id);
    if (pv) this.sql.exec("UPDATE dm SET ticket=? WHERE ticket=?", id, pv); // 옛 티켓에서 나눈 문의는 새 티켓으로 옮겨 이어 봄
    const per = this.cpStats();
    let got = 0;
    ss.forEach((s, i) => {
      if (nocp === true || !s.offer || s.status === "만석" || !(s.hours.includes(h) || s.hours.includes(next)) || per[s.id].issued >= QUOTA) return;
      this.sql.exec("INSERT INTO cp (code, ticket, shop, ord, people, per, rate, t) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", rnd(8), id, s.id, i, people, s.offer, s.rate, now);
      got++;
    });
    if (this.sql.exec("SELECT count(*) AS n FROM tk")[0].n > MAX_TICKET) {
      const old = this.sql.exec("SELECT id FROM tk ORDER BY t LIMIT 100").map((r) => r.id);
      for (const o of old) { this.sql.exec("DELETE FROM cp WHERE ticket=?", o); this.sql.exec("DELETE FROM tk WHERE id=?", o); }
    }
    this.sql.exec("DELETE FROM tkfake WHERE id NOT IN (SELECT id FROM tk)");
    this.sql.exec("DELETE FROM dm WHERE ticket NOT IN (SELECT id FROM tk)");
    this.sql.exec("DELETE FROM bk WHERE ticket NOT IN (SELECT id FROM tk)");
    if (!fake && nocp !== true) this.log("ticket", `쿠폰 받음 ${people}명: ${ss.map((s) => s.name).join(" → ")}${got ? `, 쿠폰 ${got}장` : ""}`);
    return { ticket: this.ticketView(id) };
  }
  // 시연 관리자 화면: 가상 손님 3팀(4·3·2명, 1차는 AI 추천 종류)이 차례로 지금 코스를 받음, 손님 앱과 같은 규칙(course.js)이라 앞 팀이 자리를 채우면 다음 팀은 다른 골목 가게로
  //   그 종류 가게가 모두 차면 그 팀은 아무 메뉴로, 그래도 없으면 못 보냄, 숫자 칸마다 「가상 N팀 포함」
  crowd({ admin, menu }) {
    if (!this.get("room") || !admin || admin !== this.get("admin")) return { error: "시연 관리자 화면에서만 보내요", status: 403 };
    if (this.get("prep")) return { error: "18시 준비 때는 영업 전이에요, 22시로 넘긴 뒤 보내 주세요", status: 409 };
    const teams = [];
    for (const people of CROWD) {
      const d = { shops: this.shops(), clock: this.clock, fc: { h: H }, cp: { per: this.cpStats() } };
      // 12/18 손님 앱 기본이 AI 추천이라 가상 손님도 같은 AI 추천 1차 종류(직장인 설문 순서)로, 고를 게 없으면 한식
      let cond = { people, menu: (typeof menu === "string" && menu) || aiMenus(d, { people }, 2)?.menus?.[0] || CROWD_MENU }, cs = pickCourse(d, cond); // menu는 시험에서 고정할 때만
      const full = filledBy(d, cond).map((s) => s.name);
      if (!cs.length) { cond = { people, menu: "" }; cs = pickCourse(d, cond); }
      // 2차 자리 모자람: 2차 예정 인원을 안 뺐다면 갔을 2차 가게가 지금 2차와 다르면 그 이름(#41)
      const plain = pickCourse({ ...d, cp: { per: Object.fromEntries(Object.entries(d.cp.per).map(([k, v]) => [k, { ...v, later: { teams: 0, people: 0 } }])) } }, cond);
      const full2 = cs[0] && plain[1] && plain[0]?.id === cs[0].id && plain[1].id !== cs[1]?.id ? [plain[1].name] : [];
      if (cs.length) this.ticket({ people, stops: cs.map((s) => s.id), lang: "ko" }, true);
      teams.push({ people, menu: cond.menu, stops: cs.map((s) => s.name), full, full2 });
    }
    const line = (x) => `${x.people}명 ${x.stops.length ? x.stops.join(" → ") : "자리 없음"}${x.full.length || x.full2.length ? `(${[...x.full.map((n) => n + " 빈자리 모자람"), ...x.full2.map((n) => "2차 " + n + " 빈자리 모자람")].join(", ")})` : ""}`;
    this.log("ticket", `가상 손님 ${teams.filter((x) => x.stops.length).length}팀: ${teams.map(line).join(" · ")}`);
    return { teams };
  }
  // 시연 관리자 화면(1분 둘러보기): 가상 손님 팀이 1차 가게에서 계산함, 금액은 인원 × 그 가게 1인 가격, 서울시 화면 숫자에는 「가상 N팀 포함」으로 보임
  //   손님 앱·사장님 앱에는 안 띄우고(계산대 화면 소리·색 없음), 가게 빈자리 단계도 안 바꿈
  crowdPay({ admin }) {
    if (!this.get("room") || !admin || admin !== this.get("admin")) return { error: "시연 관리자 화면에서만 보내요", status: 403 };
    const rows = this.sql.exec("SELECT c.code, c.shop, c.people, c.per, c.rate FROM cp c JOIN tkfake f ON f.id = c.ticket WHERE c.used IS NULL AND c.vd IS NULL AND NOT EXISTS (SELECT 1 FROM cp d WHERE d.ticket = c.ticket AND d.used IS NOT NULL) AND c.ord = (SELECT min(ord) FROM cp e WHERE e.ticket = c.ticket)");
    const paid = [];
    for (const c of rows) {
      const s = this.shopRow(c.shop), amount = c.people * (s.price || 0);
      if (amount < 1000) continue;
      this.sql.exec("UPDATE cp SET used=?, amount=?, off=? WHERE code=?", this.now(), amount, discount(c.people, c.per, amount, c.rate), c.code);
      paid.push(`${s.name} ${c.people}명 ${won(amount)}`);
    }
    if (paid.length) this.log("pay", `가상 손님 ${paid.length}팀 계산: ${paid.join(" · ")}`);
    return { paid: paid.length };
  }
  ticketView(id) {
    const k = this.sql.exec("SELECT * FROM tk WHERE id=?", String(id))[0];
    if (!k) { const n = this.sql.exec("SELECT id FROM tk WHERE prev=? ORDER BY t DESC LIMIT 1", String(id))[0]; return n ? { gone: true, next: n.id } : { gone: true }; }
    const cps = this.sql.exec("SELECT * FROM cp WHERE ticket=?", k.id);
    const stops = JSON.parse(k.stops).map((sid) => {
      const s = this.shopRow(sid), c = cps.find((x) => x.shop === sid);
      return { id: sid, name: s.name, menu: s.menu, price: s.price, walk: s.walk, dong: s.dong, status: s.status, statusT: s.t,
        // voided: 사장님이 「금액이 달라요」로 취소한 뒤 아직 다시 계산 안 함(at 취소 시각, ms, amount 잘못 넣은 금액), 같은 표(hold)로 5분 안 다시 넣을 수 있음(#63)
        coupon: c ? { per: c.per, rate: c.rate, used: c.used ? this.dt(c.used) : null, amount: c.amount, off: c.off, voided: !c.used && c.vd ? { at: this.dt(c.vd), ms: c.vd, amount: c.vamt } : null } : null };
    });
    // 문의는 코스 가게 말고 다른 골목 가게에도 함(쿠폰 없이 문의하기), 그 가게 대화도 함께
    const dmIds = [...new Set([...stops.map((x) => x.id), ...this.sql.exec("SELECT DISTINCT shop FROM dm WHERE ticket=?", k.id).map((r) => r.shop)])];
    const b = this.sql.exec("SELECT shop, hour, people FROM bk WHERE ticket=? ORDER BY n DESC LIMIT 1", k.id)[0];
    return { id: k.id, people: k.people, lang: k.lang, t: this.dt(k.t), ms: k.t, stops, dm: Object.fromEntries(dmIds.map((x) => [x, this.dmThread(k.id, x)])), book: b ? { shop: b.shop, hour: b.hour, people: b.people } : null };
  }

  // 방문객: 계산대 QR(가게.6자리) 또는 6자리 번호를 찍음 → 맞으면 금액 넣을 5분 표(hold), 이미 씀·다른 가게는 사장님 앱에도 띄움
  check({ ticket, code, demo }) {
    const k = this.sql.exec("SELECT * FROM tk WHERE id=?", String(ticket || ""))[0];
    if (!k) return { error: "받은 쿠폰이 없어요", status: 404 };
    // 시연: 사장님 폰 없이 혼자 둘러보는 사람이 「번호 없이 넘어가기」를 누르면, 이 티켓의 아직 안 쓴 첫 쿠폰 가게의 지금 번호로 확인
    if (demo && !code) {
      const c0 = this.sql.exec("SELECT shop FROM cp WHERE ticket=? AND used IS NULL ORDER BY ord", k.id)[0];
      if (!c0) return { error: "받은 쿠폰이 없어요", status: 404 };
      const cd = this.codeOf(c0.shop).code;
      code = /^[a-z]{2,3}$/.test(c0.shop) ? `${c0.shop}.${cd}` : cd;
    }
    // 틀린 횟수는 마지막으로 틀린 뒤 10분이 지나면 다시 셈(한 번 12번 틀리면 밤새 막히던 것, #62)
    const late = this.now() - (k.badT || 0) > BAD_WAIT;
    if (k.bad >= MAX_BAD && !late) return { error: "번호를 여러 번 틀렸어요, 10분 뒤에 다시 찍어 주세요", status: 429 };
    const m = String(code || "").trim().match(/^(?:([a-z]{2,3})\.)?(\d{6})$/);
    const shop = m && this.matchCode(m[2], m[1]);
    if (!shop) {
      this.sql.exec("UPDATE tk SET bad=?, badT=? WHERE id=?", late ? 1 : k.bad + 1, this.now(), k.id);
      return { ok: false, kind: "bad" };
    }
    if (k.bad) this.sql.exec("UPDATE tk SET bad=0 WHERE id=?", k.id); // 맞게 찍으면 틀린 횟수를 지움(한 번 12번 틀리면 밤새 막히던 것, #62)
    const s = this.shopRow(shop);
    const c = this.sql.exec("SELECT * FROM cp WHERE ticket=? AND shop=?", k.id, shop)[0];
    if (!c) {
      const mine = this.sql.exec("SELECT shop FROM cp WHERE ticket=? AND used IS NULL ORDER BY ord", k.id).map((x) => this.shopRow(x.shop).name);
      this.scanned(shop, { kind: "other", shop: s.name, mine: mine[0] || null });
      this.log("check", `${s.name}에서 다른 가게 쿠폰을 찍음(할인 안 함)`);
      return { ok: false, kind: "other", shop: s.name, mine };
    }
    if (c.used) {
      this.scanned(shop, { kind: "used", shop: s.name, usedAt: this.dt(c.used), people: c.people });
      this.log("check", `${s.name}에서 이미 쓴 쿠폰을 찍음(할인 안 함)`);
      return { ok: false, kind: "used", shop: s.name, usedAt: this.dt(c.used), off: c.off };
    }
    // 같은 티켓을 연 두 폰이 잇달아 찍으면 살아 있는 표를 같이 씀(뒤 폰이 앞 폰의 표를 지우던 것, #62)
    const hold = c.hold && this.now() - c.holdT < HOLD ? c.hold : rnd(8);
    this.sql.exec("UPDATE cp SET hold=?, holdT=? WHERE code=?", hold, this.now(), c.code);
    return { ok: true, kind: "ready", hold, shop: { id: shop, name: s.name }, people: c.people, per: c.per, rate: c.rate };
  }
  // 방문객: 결제 금액을 넣음 → 할인 셈, 사용 완료, 사장님 앱 파랑 화면, 자리 상태 한 칸 가볍게(되돌리기 있음)
  pay({ ticket, hold, amount }) {
    if (!Number.isInteger(amount) || amount < 1000 || amount > 3000000) return { error: "결제 금액(1,000원~300만 원)을 넣어 주세요", status: 400 };
    const c = this.sql.exec("SELECT * FROM cp WHERE ticket=? AND hold=? AND hold IS NOT NULL", String(ticket || ""), String(hold || ""))[0];
    if (!c) return { error: "QR을 다시 찍어 주세요", status: 409 };
    // 이 표로 이미 계산됨: 답이 끊겨 다시 누른 것이라 처음 결과 그대로(된 결제가 「QR 다시」로 보이던 것, #62), 표는 쓴 뒤에도 남겨 둠
    if (c.used) {
      const s0 = this.shopRow(c.shop), st0 = this.cpStats()[c.shop];
      // 금액이 다르면 다시 누른 것이 아니라 같은 티켓을 연 다른 폰이 뒤늦게 낸 것: 「이미 쓴 쿠폰」(뒤 폰에 앞 폰 금액의 성공 화면이 뜨던 것, #64)
      if (amount !== c.amount) {
        this.scanned(c.shop, { kind: "used", shop: s0.name, usedAt: this.dt(c.used), people: c.people });
        this.log("check", `${s0.name}에서 이미 쓴 쿠폰으로 다른 폰이 계산하려 함(할인 안 함)`);
        return { ok: false, kind: "used", shop: s0.name, usedAt: this.dt(c.used), off: c.off };
      }
      return { ok: true, kind: "ok", again: true, shop: s0.name, people: c.people, per: c.per, rate: c.rate, amount: c.amount, off: c.off, at: this.dt(c.used), ms: c.used, step: null, used: st0.used, fee: st0.fee, ticket: this.ticketView(c.ticket) };
    }
    if (this.now() - c.holdT > HOLD) return { error: "시간이 지났어요, QR을 다시 찍어 주세요", status: 409 };
    const now = this.now(), off = discount(c.people, c.per, amount, c.rate);
    const s = this.shopRow(c.shop), lighter = { 만석: "보통", 보통: "여유" }[s.status] || null;
    this.sql.exec("UPDATE cp SET used=?, amount=?, off=?, step=? WHERE code=?", now, amount, off, lighter ? JSON.stringify([s.status, lighter]) : null, c.code);
    if (lighter) {
      this.set("undo:" + s.id, JSON.stringify({ status: s.status, at: now }));
      this.putShop(s.id, { status: lighter, seats: s.seats || BASE[s.id].seats });
      this.statusMark(s.id, lighter);
    }
    const st = this.cpStats()[s.id];
    const r = { kind: "ok", shop: s.name, people: c.people, per: c.per, rate: c.rate, amount, off, at: this.dt(now), ms: now, step: lighter ? [s.status, lighter] : null, used: st.used, fee: st.fee };
    this.scanned(s.id, { ...r, cp: c.code }); // cp: 사장님 「금액이 달라요」가 어느 계산인지(사장님 열쇠로만 보임, 손님 답에는 안 넣음)
    this.log("pay", `${s.name} 쿠폰 사용 ${c.people}명, 결제 ${won(amount)}, ${won(off)} 할인, 중개 수수료 ${won(FEE)}`);
    return { ok: true, ...r, ticket: this.ticketView(c.ticket) };
  }
  scanned(shop, r) {
    const p = JSON.parse(this.get("scan:" + shop) || "null");
    this.set("scan:" + shop, JSON.stringify({ ...r, n: (p?.n || 0) + 1, ms: this.now() }));
  }

  // 사장님: 여유·보통·만석 세 단추, 바꾸기 전 상태는 10분 동안 되돌릴 수 있음
  ownerStatus({ shop, key, status }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (!STATUS.includes(status)) return { error: "빈자리 많음·빈자리 조금·만석 중에 골라 주세요", status: 400 };
    const s = this.shopRow(shop);
    // 「아직 만석」(만석 30분 뒤 다시 물음에 답함, #63): 상태·되돌리기 기록은 그대로, 다시 물을 때만 새로 셈
    if (status === "만석" && s.status === "만석") {
      this.set("full:" + shop, JSON.stringify({ at: this.now(), h: this.clock }));
      this.log("shop", `${s.name} 아직 만석`);
      return { myShop: this.ownerView(shop, key) };
    }
    this.set("undo:" + shop, JSON.stringify({ status: s.status, at: this.now() }));
    this.putShop(shop, { status, seats: status === "만석" ? 0 : s.seats || BASE[shop].seats });
    this.statusMark(shop, status);
    this.log("shop", `${s.name} ${s.status} → ${status}`);
    return { myShop: this.ownerView(shop, key) };
  }
  // 자리 상태를 바꾼 때(사장님 단추·되돌리기·계산 뒤 한 칸·계산 취소): 「N분 전 바꿈」 시각, 만석이면 다시 물을 때를 세기 시작(#63)
  //   가게 줄 t는 할인 멈추기·구청 제안 답에도 바뀌어 「방금 바꿈」이 자리와 상관없이 뜨던 것을 나눔
  statusMark(shop, status) {
    this.set("stt:" + shop, this.now());
    if (status === "만석") this.set("full:" + shop, JSON.stringify({ at: this.now(), h: this.clock }));
    else this.sql.exec("DELETE FROM meta WHERE k=?", "full:" + shop);
  }
  // 만석 다시 묻기(설계 8-3 「30분 뒤 「아직 만석인가요?」 한 번 물음」, #63): 30분은 방 시계로 셈(시는 시연 시계, 분은 실제, dt와 같은 규칙)
  //   실제 시간으로만 세면 10분 남짓한 시연에서 다시 묻는 모습이 안 보임, 시연 관리자 화면이 22시 → 23시로 넘기면 그만큼 지난 것으로 봄
  //   지금 실제 밤(밤 시계 live)은 시계가 실제 시각이라 실제 30분과 같음, ask = 다시 물을 방 시각(「23:17에 다시 물음」)
  fullView(shop, status) {
    if (status !== "만석") return null;
    const f = JSON.parse(this.get("full:" + shop) || "null");
    if (!f) return null;
    const now = this.now(), mi = (t) => +kst(t).slice(3, 5), dh = H.indexOf(this.clock) - H.indexOf(f.h);
    const real = (now - f.at) / 60e3, room = dh >= 1 ? dh * 60 + mi(now) - mi(f.at) : real;
    const m = mi(f.at) + FULL_ASK, ah = H[H.indexOf(f.h) + Math.floor(m / 60)] ?? (f.h + Math.floor(m / 60)) % 24;
    return { at: this.dt(f.at), ask: String(ah).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"), due: Math.max(real, room) >= FULL_ASK };
  }
  // 사장님 「금액이 달라요」(#63): 손님이 금액을 잘못 넣은 계산을 10분 안에 취소, 쿠폰은 다시 안 쓴 것으로(손님은 같은 표로 5분 안에 금액을 다시 넣음)
  //   할인·수수료·매출 합계는 cp 표에서 세므로 저절로 빠짐(사장님 앱·서울시 화면·시연 관리자 화면·보고서 모두), 이 계산으로 한 칸 가벼워진 자리는 그대로면 되돌림
  unpay({ shop, key, code }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    const c = /^[A-Z0-9]{8}$/.test(String(code || "")) && this.sql.exec("SELECT * FROM cp WHERE code=? AND shop=?", code, shop)[0];
    if (!c || !c.used) return { error: "취소할 계산이 없어요", status: 404 };
    const now = this.now();
    if (now - c.used > UNDO_KEEP) return { error: "10분이 지난 계산은 취소할 수 없어요", status: 409 };
    this.sql.exec("UPDATE cp SET used=NULL, amount=NULL, off=NULL, step=NULL, vd=?, vamt=?, holdT=? WHERE code=?", now, c.amount, now, c.code);
    const s = this.shopRow(shop), step = JSON.parse(c.step || "null");
    if (step && s.status === step[1]) {
      this.putShop(shop, { status: step[0], seats: step[0] === "만석" ? 0 : s.seats || BASE[shop].seats });
      this.statusMark(shop, step[0]);
      const u = JSON.parse(this.get("undo:" + shop) || "null");
      if (u && u.at === c.used) this.sql.exec("DELETE FROM meta WHERE k=?", "undo:" + shop); // 이 계산이 남긴 「자리 되돌리기」는 방금 되돌렸으니 지움
    }
    // 찍힌 결과는 찍힌 때(ms)를 그대로 둬 파랑 화면이 다시 뜨지 않음, 취소한 것만 적어 둠
    const sc = JSON.parse(this.get("scan:" + shop) || "null");
    if (sc && sc.cp === c.code) this.set("scan:" + shop, JSON.stringify({ ...sc, voided: this.dt(now) }));
    this.log("pay", `${s.name} 계산 취소(금액이 달라요): 결제 ${won(c.amount)}, 할인 ${won(c.off)}, 중개 수수료 ${won(FEE)} 빠짐`);
    return { myShop: this.ownerView(shop, key), voided: { at: this.dt(now), people: c.people, amount: c.amount, off: c.off } };
  }
  // 밤 화면: 오늘 할인 멈추기·다시 열기(멈춰도 손님 티켓에 이미 담긴 쿠폰은 그대로 쓰고, 새 티켓에만 안 담김)
  pause({ shop, key, on }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (typeof on !== "boolean") return { error: "할인 잠시 중지·다시 시작 중에 골라 주세요", status: 400 };
    if (this.get("prep")) return { error: "18시 준비 때는 위 제안에서 골라요", status: 409 };
    const s = this.shopRow(shop), p = JSON.parse(this.get("pause:" + shop) || "null");
    if (on) {
      if (p) return { myShop: this.ownerView(shop, key) };
      if (!s.offer) return { error: "중지할 할인이 없어요", status: 409 };
      this.set("pause:" + shop, JSON.stringify({ offer: s.offer, hours: s.hours }));
      this.putShop(shop, { offer: 0, hours: [] });
      this.log("shop", `${s.name} 오늘 할인 멈춤`);
    } else {
      if (!p) return { myShop: this.ownerView(shop, key) };
      this.putShop(shop, p);
      this.sql.exec("DELETE FROM meta WHERE k=?", "pause:" + shop);
      this.log("shop", `${s.name} 할인 다시 엶`);
    }
    return { myShop: this.ownerView(shop, key) };
  }
  undo({ shop, key }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    const u = JSON.parse(this.get("undo:" + shop) || "null");
    if (!u || this.now() - u.at > UNDO_KEEP) return { error: "되돌릴 것이 없어요", status: 409 };
    const s = this.shopRow(shop);
    this.putShop(shop, { status: u.status, seats: u.status === "만석" ? 0 : s.seats || BASE[shop].seats });
    this.statusMark(shop, u.status);
    this.sql.exec("DELETE FROM meta WHERE k=?", "undo:" + shop);
    this.log("shop", `${s.name} 되돌림 → ${u.status}`);
    return { myShop: this.ownerView(shop, key) };
  }
  // 사장님 앱: 계산대 번호(이번 30초 칸, 끝나는 시각), 가게 상태, 오는 중, 오늘 쿠폰·수수료, 마지막으로 찍힌 결과
  //   #63: paid = 오늘 계산 목록(새것 먼저, fix = 10분 안이라 「금액이 달라요」로 취소할 수 있음), voided = 취소하고 아직 다시 계산 안 한 것,
  //   full = 만석 다시 묻기, statusT = 자리 상태를 바꾼 때(없으면 null), 가게 열쇠가 맞는 사장님에게만
  // ================= 손님·사장님 묻기·방문 예약(A안, 12/15) =================
  // 손님: 티켓에 담은 가게에만 묻고 방문 예약(인원은 티켓 인원), 질문은 정해진 틀(QIDS)만, 답을 기다리는 방문 예약이 있으면 또 못 보냄
  dmAsk({ ticket, shop, q, m }) {
    const k = this.sql.exec("SELECT * FROM tk WHERE id=?", String(ticket || ""))[0];
    if (!k) return { error: "받은 쿠폰이 없어요", status: 404 };
    if (!this.shopRow(shop)) return { error: "골목 참여 가게에만 문의해요", status: 400 };
    const hold = q === "hold";
    if (!hold && !QIDS.includes(q)) return { error: "없는 질문이에요", status: 400 };
    if (hold && !HOLD_MIN.includes(m)) return { error: "도착 시간을 골라 주세요", status: 400 };
    const th = this.sql.exec("SELECT * FROM dm WHERE ticket=? AND shop=? ORDER BY n", k.id, shop);
    if (th.length >= 30) return { error: "이 가게에는 질문을 더 못 보내요", status: 429 };
    if (hold && th.some((x) => x.who === "g" && x.k === "hold" && !th.some((y) => y.re === x.n))) return { error: "방문 예약 답을 기다리는 중이에요", status: 409 };
    const p = hold ? { n: k.people, m } : { n: k.people };
    this.sql.exec("INSERT INTO dm (ticket, shop, who, k, p, re, t) VALUES (?, ?, 'g', ?, ?, NULL, ?)", k.id, shop, q, JSON.stringify(p), this.now());
    this.log(hold ? "hold" : "dm", hold ? `방문 예약 요청: ${LANG_KO[k.lang] || ""}손님 ${k.people}명 → ${this.shopRow(shop).name}, ${m}분 안에 도착` : `${LANG_KO[k.lang] || ""}손님 ${k.people}명 → ${this.shopRow(shop).name}: ${dmText("ko", q, p)}`);
    return { ticket: this.ticketView(k.id) };
  }
  // 사장님: 가장 오래 기다린 질문(또는 고른 티켓의 질문)에 추천 답변 i번째(0~2)를 보냄, 추천 답변은 서버가 다시 셈(화면이 보낸 글은 받지 않음)
  dmReply({ shop, key, ticket, i }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (![0, 1, 2].includes(i)) return { error: "답을 골라 주세요", status: 400 };
    const w = this.dmInbox(shop).find((x) => x.ticket === ticket && x.wait);
    if (!w) return { error: "이미 답한 질문이에요", status: 409, myShop: this.ownerView(shop, key) };
    const a = w.sug[i];
    this.sql.exec("INSERT INTO dm (ticket, shop, who, k, p, re, t) VALUES (?, ?, 'o', ?, ?, ?, ?)", ticket, shop, a.k, JSON.stringify(a.p), w.wait.n, this.now());
    const s = this.shopRow(shop);
    const hk = HOLD_ANS[a.k];
    this.log(hk ? "hold" : "dm", hk ? `${s.name} 방문 예약 답: ${hk === "ok" ? `${w.people}명 예약 확정` : hk === "later" ? `${a.p.m}분 뒤 자리` : "오늘은 어려움, 근처 가게 안내"}${w.lang === "ko" ? "" : `(${LANG_KO[w.lang].trim()}로 보냄)`}` : `${s.name} 사장님 답${w.lang === "ko" ? "" : `(${LANG_KO[w.lang].trim()}로 보냄)`}: ${dmText("ko", a.k, a.p)}`);
    return { myShop: this.ownerView(shop, key) };
  }
  // 공개 방(방 번호 없이 연 손님 앱)은 답해 줄 사장님 화면이 없음: 문의가 4초 넘게 답이 없으면 추천 답변 첫째를 대신 보냄(시연 방은 사장님이 직접 답함)
  dmAuto() {
    if (this.get("room")) return false;
    const now = this.now();
    const waiting = this.sql.exec("SELECT g.* FROM dm g WHERE g.who='g' AND g.t < ? AND g.t > ? AND NOT EXISTS (SELECT 1 FROM dm o WHERE o.ticket=g.ticket AND o.shop=g.shop AND o.re=g.n) ORDER BY g.n LIMIT 5", now - 4000, now - 30 * 60e3);
    let done = false;
    for (const g of waiting) {
      const tk = this.sql.exec("SELECT * FROM tk WHERE id=?", g.ticket)[0];
      if (!tk || !this.shopRow(g.shop)) continue;
      const p = JSON.parse(g.p || "{}"), a = sugA(g.k, { ...this.dmCtx(g.shop, tk), m: p.m })[0];
      if (!a) continue;
      this.sql.exec("INSERT INTO dm (ticket, shop, who, k, p, re, t) VALUES (?, ?, 'o', ?, ?, ?, ?)", g.ticket, g.shop, a.k, JSON.stringify({ ...a.p, auto: 1 }), g.n, now);
      this.log(HOLD_ANS[a.k] ? "hold" : "dm", `${this.shopRow(g.shop).name} 추천 답 자동(공개 방): ${dmText("ko", a.k, a.p)}`);
      done = true;
    }
    return done;
  }
  dmThread(ticket, shop) {
    return this.sql.exec("SELECT n, who, k, p, re, t FROM dm WHERE ticket=? AND shop=? ORDER BY n", ticket, shop)
      .map((x) => ({ n: x.n, who: x.who, k: x.k, p: JSON.parse(x.p || "{}"), re: x.re, at: this.dt(x.t), ms: x.t }));
  }
  // 추천 답변에 쓰는 값: 지금 빈자리(사장님이 올린 빈자리 − 이 팀 말고 오는 손님), 다음 붐빌 시각(붐빔 예보 AI, 평소보다 +10% 넘는 첫 시각), 근처 여유 가게(빈자리 가장 많은 골목 가게)
  dmCtx(shop, tk) {
    const s = this.shopRow(shop), per = this.cpStats(), st = per[shop];
    const mine = this.sql.exec("SELECT c.shop FROM cp c WHERE c.ticket=? AND c.used IS NULL AND c.vd IS NULL AND c.t > ? ORDER BY c.ord LIMIT 1", tk.id, this.now() - 2 * 3600e3)[0];
    const others = Math.max(0, (st.coming.people || 0) - (mine && mine.shop === shop ? tk.people : 0));
    const free = s.status === "만석" ? 0 : Math.max(0, (s.seats || 0) - others);
    const fc = this.fc(), i0 = fc.h.indexOf(this.clock);
    let busyH = null, busyP = null;
    for (let i = i0 + 1; i > 0 && i < fc.h.length; i++) { const p = fc.r[i] ?? fc.n[i]; if (p != null && p >= 10) { busyH = fc.h[i]; busyP = p; break; } }
    const alt = this.shops().filter((x) => x.id !== shop && x.status !== "만석").map((x) => ({ x, f: Math.max(0, (x.seats || 0) - (per[x.id].coming.people || 0)) }))
      .filter((y) => y.f >= tk.people).sort((a, b) => b.f - a.f)[0];
    return { n: tk.people, free, busyH, busyP, sig: s.sig || s.menu, price: s.price, offer: s.offer || 0, hs: s.hours || [], alt: alt ? alt.x.name : null, altFree: alt ? alt.f : 0 };
  }
  // 사장님 받은 질문함: 3시간 안 대화, 답을 기다리는 것 먼저(그 질문의 추천 답변 3개를 함께), 그다음 최근 대화
  dmInbox(shop) {
    const ids = this.sql.exec("SELECT ticket, max(n) AS last FROM dm WHERE shop=? AND t > ? GROUP BY ticket ORDER BY last DESC LIMIT 8", shop, this.now() - 3 * 3600e3);
    return ids.map(({ ticket }) => {
      const tk = this.sql.exec("SELECT * FROM tk WHERE id=?", ticket)[0];
      if (!tk) return null;
      const msgs = this.dmThread(ticket, shop), w = msgs.find((x) => x.who === "g" && !msgs.some((y) => y.re === x.n));
      return { ticket, people: tk.people, lang: tk.lang, msgs, wait: w ? { n: w.n, k: w.k, ms: w.ms } : null, sug: w ? sugA(w.k, { ...this.dmCtx(shop, tk), m: w.p.m }) : null };
    }).filter(Boolean).sort((a, b) => (a.wait ? 0 : 1) - (b.wait ? 0 : 1) || (a.wait && b.wait ? a.wait.ms - b.wait.ms : 0));
  }
  // 서울시 화면: 오늘 밤 묻기·방문 예약 수, 사장님이 답한 수와 걸린 시간(초, 중앙값), 외국어 손님 질문 수
  dmStats() {
    const g = this.sql.exec("SELECT d.n, d.k, d.t, t.lang FROM dm d LEFT JOIN tk t ON t.id = d.ticket WHERE d.who='g'");
    const o = this.sql.exec("SELECT re, k, t FROM dm WHERE who='o'"), by = new Map(o.map((x) => [x.re, x]));
    const secs = g.filter((x) => by.has(x.n)).map((x) => Math.round((by.get(x.n).t - x.t) / 1000)).sort((a, b) => a - b);
    const holds = g.filter((x) => x.k === "hold");
    return { q: g.length - holds.length, hold: holds.length, held: holds.filter((x) => HOLD_ANS[by.get(x.n)?.k] === "ok").length, ans: secs.length, sec: secs.length ? secs[Math.floor(secs.length / 2)] : null, foreign: g.filter((x) => x.lang && x.lang !== "ko").length };
  }
  ownerView(shop, key) {
    if (!this.ownerOk(shop, key)) return { bad: true };
    const s = this.shopRow(shop), c = this.codeOf(shop), st = this.cpStats()[shop], now = this.now();
    const u = JSON.parse(this.get("undo:" + shop) || "null");
    const paid = this.sql.exec("SELECT code, people, per, rate, amount, off, used FROM cp WHERE shop=? AND used IS NOT NULL ORDER BY used DESC LIMIT 40", shop)
      .map((x) => ({ code: x.code, at: this.dt(x.used), ms: x.used, people: x.people, per: x.per, rate: x.rate, amount: x.amount, off: x.off, fix: now - x.used <= UNDO_KEEP }));
    const voided = this.sql.exec("SELECT people, vd, vamt FROM cp WHERE shop=? AND used IS NULL AND vd IS NOT NULL ORDER BY vd DESC LIMIT 10", shop)
      .map((x) => ({ at: this.dt(x.vd), ms: x.vd, people: x.people, amount: x.vamt }));
    return { id: s.id, name: s.name, price: s.price, status: s.status, statusT: +this.get("stt:" + shop) || null, seats: s.seats || 0, offer: s.offer, rate: s.rate, hours: s.hours, quota: QUOTA, fee: FEE, paused: !!this.get("pause:" + shop), prep: this.prepView(shop),
      code: c.code, ends: (c.w + 1) * WIN, now, clock: this.clock, today: st, coming: st.coming, paid, voided, fixMs: UNDO_KEEP, full: this.fullView(shop, s.status),
      scan: JSON.parse(this.get("scan:" + shop) || "null"), undo: u && now - u.at <= UNDO_KEEP ? u.status : null, prop: this.propFor(shop), dm: this.dmInbox(shop),
      books: this.sql.exec("SELECT hour, people, lang, t FROM bk WHERE shop=? ORDER BY hour, t", shop).map((x) => ({ h: x.hour, people: x.people, lang: x.lang, at: this.dt(x.t) })), bookCap: this.bookCap(shop) };
  }

  // ================= 구청 제안(서울시 화면 → 사장님 앱) =================
  // 서울시 화면의 「지금 할 일」 단추: 1시간 뒤 시각에 골목 혜택을 아직 안 연 가게(만석·혜택 없음 빼고)에 「그 시각 혜택 열기」 제안을 보냄
  // 방은 그 방을 연 시연 관리자 화면 열쇠(admin)만, 기본 공용 판은 보내지 않음(심사위원 누구나 누르면 모든 화면이 바뀜)
  propose({ admin }) {
    if (!this.get("room") || !admin || admin !== this.get("admin")) return { error: "시연 관리자 화면에서만 제안을 보내요", status: 403 };
    const h = H[H.indexOf(this.clock) + 1];
    if (h === undefined) return { error: "03시 다음 시각이 없어요", status: 409 };
    const shops = this.shops().filter((s) => s.status !== "만석" && s.offer > 0 && !s.hours.includes(h) && openFor(s, h)).map((s) => s.id); // #118 그 시각에 문 연 가게만(닫는 시각 30분 넘게 남음)
    if (!shops.length) return { error: this.shops().some((s) => openFor(s, h)) ? `${hh(h)} 할인은 골목 가게가 이미 모두 열었어요` : `${hh(h)}에는 골목 가게가 모두 영업 종료예요`, status: 409 }; // #118 닫아서 없는 것과 이미 연 것을 나눔
    const fc = this.fc(), pct = fc.r[H.indexOf(h)] ?? fc.n[H.indexOf(h)];
    this.set("prop", JSON.stringify({ at: this.now(), h, pct, shops }));
    this.sql.exec("DELETE FROM meta WHERE k LIKE 'propr:%'");
    this.log("prop", `구청 제안 보냄: ${hh(h)} 골목 할인 열기, ${shops.length}곳`);
    return { prop: this.propView() };
  }
  // 사장님: 받기(그 시각을 혜택 시간에 더함) 또는 안 받기, 한 번만
  answer({ shop, key, yes }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (typeof yes !== "boolean") return { error: "받기·안 받기 중에 골라 주세요", status: 400 };
    const p = this.propRaw();
    if (!p || !p.shops.includes(shop)) return { error: "받은 제안이 없어요", status: 404 };
    if (!this.propLive(p)) return { error: "지난 제안이에요", status: 409 };
    if (this.get("propr:" + shop)) return { error: "이미 답했어요", status: 409 };
    const s = this.shopRow(shop);
    this.set("propr:" + shop, yes ? "y" : "n");
    if (yes && !s.hours.includes(p.h)) this.putShop(shop, { hours: [...this.rawShop(shop).hours, p.h].sort((a, b) => H.indexOf(a) - H.indexOf(b)) });
    this.log("prop", `${s.name} 구청 제안 ${yes ? "받음" : "안 받음"}(${hh(p.h)} 할인)`);
    return { myShop: this.ownerView(shop, key) };
  }
  propRaw() { return JSON.parse(this.get("prop") || "null"); }
  // 제안한 시각이 지금 시연 시각보다 뒤일 때만 살아 있음(시각을 넘기면 지난 제안)
  propLive(p) { return H.indexOf(p.h) > H.indexOf(this.clock); }
  propView() {
    const p = this.propRaw();
    if (!p) return null;
    const ans = p.shops.map((id) => this.get("propr:" + id));
    return { t: this.dt(p.at), h: p.h, pct: p.pct, n: p.shops.length, yes: ans.filter((x) => x === "y").length, no: ans.filter((x) => x === "n").length, live: this.propLive(p) };
  }
  propFor(shop) {
    const p = this.propRaw();
    if (!p || !p.shops.includes(shop)) return null;
    const a = this.get("propr:" + shop);
    if (!a && !this.propLive(p)) return null;
    return { t: this.dt(p.at), at: p.at, h: p.h, pct: p.pct, offer: this.shopRow(shop).offer, ans: a || null };
  }

  // ================= 18시 사장님 준비(설계서 8-1·8-2·11장) =================
  // 제안 숫자는 서버가 셈(AI는 숫자를 정하지 않음):
  //   빈 시각 = 가게가 평소 비는 시각(가게 기본값) 중 이 동네 낮 12시 예보가 평소 이상인 시각(골목으로 나눌 손님이 있을 때), 이어진 첫 묶음만
  //   1인 금액 = 1인 가격의 20%가 2,000원 이상이면 2,000원, 아니면 1,000원(할인이 결제의 20%를 넘지 않게), 10장, 결제의 20%까지
  offerFor(id) {
    const b = BASE[id], s = ALLEY.find((x) => x.id === id), fc = this.fc();
    if (!b || !b.offer) return null; // 평소 할인을 하지 않는 가게(늘 만석인 곳 등)
    const ok = b.hours.filter((h) => fc.n[H.indexOf(h)] != null && fc.n[H.indexOf(h)] >= 0).sort((x, y) => H.indexOf(x) - H.indexOf(y)), hours = [];
    for (const h of ok) { if (hours.length && H.indexOf(h) !== H.indexOf(hours.at(-1)) + 1) break; hours.push(h); }
    if (!hours.length) return null;
    return { hours, per: (s.price * RATE) / 100 >= 2000 ? 2000 : 1000, rate: RATE, n: QUOTA, fc: hours.map((h) => fc.n[H.indexOf(h)]) };
  }
  // 사장님 준비 칸: 낮 12시 예보 줄(시각마다 평소 대비 %, 가장 많은 시각), 18시 제안, 고른 것, 손님에게 보일 혜택 문구
  prepView(id) {
    if (!this.get("prep")) return null;
    const fc = this.fc(), i = fc.n.reduce((k, x, j) => (x != null && (fc.n[k] == null || x > fc.n[k]) ? j : k), 0), plan = this.get("plan:" + id) || null, raw = this.rawShop(id);
    return { at: +this.get("prep"), night: fc.night, w: fc.w, src: fc.src, same: fc.same, days: fc.days, area: AREA, h: fc.h, n: fc.n, max: { h: fc.h[i], p: fc.n[i] }, offer: this.offerFor(id), plan,
      now: plan === "y" ? { per: raw.offer, rate: +this.get("rate:" + id) || RATE, hours: raw.hours, n: QUOTA } : null,
      pitch: JSON.parse(this.get((plan === "y" ? "pitch:" : "pd:") + id) || "null"), ahead: aheadOf(fc), cap: this.bookCap(id) };
  }
  // ================= 오늘 밤 미리 잡기(12/18) =================
  // 낮 12시 예보로 고른 「오늘 밤 한가할 시간」(사장님이 할인을 올린 시각)의 자리를 손님이 미리 잡음
  //   자리 수 = 평소 그 시간 빈자리(가게 기본값, 시연용 예시), 잡은 인원만큼 줄어듦, 사장님이 연 자리라 바로 확정, 결제 할인 쿠폰이 붙음
  //   지금 시각 이후의 할인 시각만, 닫기 30분 전까지, 만석·할인 멈춤 가게는 뺌
  bookCap(id) { return BASE[id]?.seats || 0; }
  bookView() {
    const hi = H.indexOf(this.clock), got = {};
    for (const r of this.sql.exec("SELECT shop, hour, sum(people) AS p, count(*) AS n FROM bk GROUP BY shop, hour")) got[r.shop + ":" + r.hour] = r;
    const out = {};
    for (const s of this.shops()) {
      const cap = this.bookCap(s.id);
      if (!s.offer || !cap || s.status === "만석" || this.get("pause:" + s.id)) continue;
      const hrs = s.hours.filter((x) => H.indexOf(x) >= hi && openFor(s, x)).sort((x, y) => H.indexOf(x) - H.indexOf(y))
        .map((x) => { const g = got[s.id + ":" + x]; return { h: x, cap, left: Math.max(0, cap - (g?.p || 0)), teams: g?.n || 0 }; });
      if (hrs.length) out[s.id] = hrs;
    }
    return out;
  }
  // 손님: 가게·시각·인원으로 미리 잡기 → 그 가게 한 곳 티켓(쿠폰이 남았으면 쿠폰), prev·rq는 코스 티켓과 같은 규칙
  book({ shop, hour, people, lang, prev, rq }) {
    const s = this.shopRow(shop);
    if (!s) return { error: "참여 가게를 골라 주세요", status: 400 };
    if (!Number.isInteger(people) || people < 1 || people > 10) return { error: "인원(1~10명)을 골라 주세요", status: 400 };
    if (typeof rq === "string" && /^[A-Z0-9]{8}$/.test(rq) && this.sql.exec("SELECT 1 FROM tk WHERE id=?", rq).length) return { ticket: this.ticketView(rq), again: true };
    const slot = (this.bookView()[shop] || []).find((x) => x.h === hour);
    if (!slot) return { error: "그 시간은 미리 잡을 수 없어요", status: 409 };
    if (slot.left < people) return { error: `그 시간 남은 자리는 ${slot.left}석이에요`, status: 409, left: slot.left };
    const r = this.ticket({ people, stops: [shop], lang, prev, rq, nocp: true });
    if (r.error) return r;
    const id = r.ticket.id, lg = LANGS.includes(lang) ? lang : "ko", cp = this.cpStats()[shop].issued < QUOTA;
    if (cp) this.sql.exec("INSERT INTO cp (code, ticket, shop, ord, people, per, rate, t) VALUES (?, ?, ?, 0, ?, ?, ?, ?)", rnd(8), id, shop, people, s.offer, s.rate, this.now());
    this.sql.exec("INSERT INTO bk (ticket, shop, hour, people, lang, t) VALUES (?, ?, ?, ?, ?, ?)", id, shop, hour, people, lg, this.now());
    this.log("hold", `미리 잡기: ${LANG_KO[lg] || ""}손님 ${people}명 → ${s.name} ${hh(hour)}(남은 자리 ${slot.left - people}석)${cp ? ", 할인 쿠폰 붙음" : ""}`);
    return { ticket: this.ticketView(id) };
  }
  // 사장님: 올리기(1인 금액·결제 %는 고치기로 바꾼 값) 또는 오늘은 안 함, 준비 때는 몇 번이든 다시 고름
  //   손님에게 보일 문구는 요청에서 받지 않고 서버가 만든 초안(pd)만 옮김
  plan({ shop, key, yes, per, rate }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (!this.get("prep")) return { error: "오늘 할인은 18시 준비 때 골라요", status: 409 };
    if (typeof yes !== "boolean") return { error: "할인 등록·오늘은 안 함 중에 골라 주세요", status: 400 };
    const s = this.shopRow(shop);
    if (!yes) {
      this.putShop(shop, { offer: 0, hours: [] });
      this.set("plan:" + shop, "n");
      this.sql.exec("DELETE FROM meta WHERE k=? OR k=?", "rate:" + shop, "pitch:" + shop);
      this.log("plan", `${s.name} 오늘 할인 안 함`);
      return { myShop: this.ownerView(shop, key) };
    }
    const o = this.offerFor(shop);
    if (!o) return { error: "오늘은 할인할 한산한 시간대가 없어요", status: 409 };
    if (!PLAN_PER.includes(per) || !PLAN_RATE.includes(rate)) return { error: "할인율(10·20·30%)과 1인 최대 할인(1,000·2,000·3,000원)을 골라 주세요", status: 400 };
    this.putShop(shop, { offer: per, hours: o.hours });
    this.set("rate:" + shop, rate); this.set("plan:" + shop, "y");
    const pd = this.get("pd:" + shop);
    if (pd) this.set("pitch:" + shop, pd); else this.sql.exec("DELETE FROM meta WHERE k=?", "pitch:" + shop);
    this.log("plan", `${s.name} 오늘 할인 등록: 결제 금액의 ${rate}%(1인 최대 ${won(per)}), ${hh(o.hours[0])}부터 ${o.hours.length}시간, ${QUOTA}장`);
    return { myShop: this.ownerView(shop, key) };
  }
  // 입구(/api/offer)만: AI가 혜택 문구를 쓸 사실 칸(할인 숫자는 넣지 않음, 고치기로 바뀌어도 문구가 맞게)
  offerFacts({ shop, key }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (!this.get("prep")) return { error: "18시 준비 때만 만들어요", status: 409 };
    const o = this.offerFor(shop);
    if (!o) return { error: "오늘은 할인할 한산한 시간대가 없어요", status: 409 };
    const s = ALLEY.find((x) => x.id === shop), sg = (p) => (p > 0 ? "+" : "") + p + "%";
    return { facts: {
      가게: s.name, 메뉴: s.menu, 일인_가격: "1인 " + won(s.price), // 「1인」의 1도 사실 칸에 있어야 숫자 지킴이가 문구를 살림(12/16 모델 비교 가상 환경에서 찾음)
      역에서_걸어서: s.walk + "분", 골목: "큰길에서 한 블록 안쪽 골목",
      빈_시각: `${o.hours[0]}시~${(o.hours.at(-1) + 1) % 24}시`,
      그_시각_이_동네_낮12시_예보: o.hours.map((h, j) => ({ 시각: h + "시", 평소_같은_요일보다: sg(o.fc[j]) })),
    } };
  }
  // 입구(/api/offer)만: 숫자 지킴이를 통과한 문구 초안을 둠(올리기를 누르면 손님 앱으로)
  planDraft({ shop, key, pitch }) {
    if (!this.ownerOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    if (!pitch || typeof pitch !== "object" || typeof pitch.ko !== "string") { this.sql.exec("DELETE FROM meta WHERE k=?", "pd:" + shop); return { ok: true }; }
    const clean = Object.fromEntries(LANGS.filter((l) => typeof pitch[l] === "string" && pitch[l]).map((l) => [l, pitch[l].slice(0, 160)]));
    this.set("pd:" + shop, JSON.stringify(clean));
    return { ok: true };
  }

  // ================= 원격 줄서기(큰길 참여 가게) =================
  waitShop(id) { return WAITS.find((s) => s.id === id) || null; }
  waitOk(shop, key) { return !!this.waitShop(shop) && typeof key === "string" && key.length >= 8 && this.get("key:" + shop) === key; }
  // 사장님 주소: 골목 가게는 사장님 앱 판, 큰길 웨이팅 가게는 웨이팅 관리판
  boardOf(shop, key) { return this.waitShop(shop) ? this.waitBoard(shop, key) : this.ownerView(shop, key); }
  waitSeed() {
    this.sql.exec("DELETE FROM wt");
    WAITS.forEach((s, i) => { for (let k = 0; k < (WAIT_SEED[i] || 3); k++) this.waitAdd(s.id, 2 + ((i + k) % 3), true, "ko", this.now() - (WAIT_SEED[i] - k) * TEAM_MIN * 60e3); });
    this.set("wseed", 1); this.set("wtick", this.now());
  }
  waitAdd(shop, people, fake, lang, t = this.now()) {
    const id = rnd(8), last = this.sql.exec("SELECT max(no) AS n, max(ord) AS o FROM wt WHERE shop=?", shop)[0] || {};
    const no = (last.n || 100) + 1; // 대기 번호는 101번부터(가게 앞 번호표처럼)
    this.sql.exec("INSERT INTO wt (id, shop, people, no, ord, st, t, fake, lang) VALUES (?, ?, ?, ?, ?, 'w', ?, ?, ?)", id, shop, people, no, (last.o || 0) + 1, t, fake ? 1 : 0, lang || "ko");
    return id;
  }
  // 줄에 남은 팀(기다림·호출됨) 차례대로
  waitLine(shop) { return this.sql.exec("SELECT * FROM wt WHERE shop=? AND st IN ('w','c') ORDER BY ord", shop); }
  waitAll() {
    return Object.fromEntries(WAITS.map((s) => {
      const l = this.waitLine(s.id);
      return [s.id, { name: s.name, n: l.length, fake: l.filter((x) => x.fake).length, min: l.length * TEAM_MIN, people: l.reduce((a, x) => a + x.people, 0) }];
    }));
  }
  // 시연 흐름: 3분마다 가게마다 맨 앞 팀 하나(가상이면 착석하고 뒤에 가상 한 팀, 손님이면 가게가 호출), 판이 바뀌었으면 true
  waitTick() {
    const last = +this.get("wtick") || this.now(), steps = Math.min(5, Math.floor((this.now() - last) / WAIT_TICK));
    if (steps < 1) return false;
    this.set("wtick", last + steps * WAIT_TICK);
    let ch = false;
    for (let k = 0; k < steps; k++) for (const s of WAITS) {
      const f = this.waitLine(s.id)[0];
      if (!f) continue;
      if (f.fake) { this.sql.exec("UPDATE wt SET st='s', et=? WHERE id=?", this.now(), f.id); this.waitAdd(s.id, 2 + (f.people % 3), true, "ko"); ch = true; }
      else if (f.st === "w") { this.sql.exec("UPDATE wt SET st='c', ct=? WHERE id=?", this.now(), f.id); this.log("wait", `${s.name} ${f.no}번 호출`); ch = true; }
    }
    return ch;
  }
  waitMine(id) {
    const r = this.sql.exec("SELECT * FROM wt WHERE id=?", String(id))[0];
    if (!r) return { gone: true };
    const s = this.waitShop(r.shop), l = this.waitLine(r.shop), ahead = l.findIndex((x) => x.id === r.id);
    return { id: r.id, shop: r.shop, name: s ? s.name : r.shop, walk: s ? s.walk : null, no: r.no, people: r.people, st: r.st, why: r.why || null,
      ahead: ahead < 0 ? 0 : ahead, min: (ahead < 0 ? 0 : ahead) * TEAM_MIN, push: r.push || 0, maxPush: MAX_PUSH, callMin: CALL_MIN,
      t: this.dt(r.t), called: r.ct ? this.dt(r.ct) : null, calledMs: r.ct || null, now: this.now() };
  }
  // 손님: 원격 줄서기(인원 1~10), 같은 가게에 이미 서 있으면 그 줄을 돌려줌
  waitJoin({ shop, people, lang, prev }) {
    const s = this.waitShop(shop);
    if (!s) return { error: "웨이팅을 받는 가게가 아니에요", status: 400 };
    if (!Number.isInteger(people) || people < 1 || people > 10) return { error: "인원을 골라 주세요(1~10명)", status: 400 };
    if (prev) { const p = this.sql.exec("SELECT id, shop, st FROM wt WHERE id=?", String(prev))[0]; if (p && p.shop === shop && ["w", "c"].includes(p.st)) return { wait: this.waitMine(p.id) }; }
    if (this.waitLine(shop).length >= MAX_WAIT) return { error: "지금은 웨이팅이 너무 많아요", status: 409 };
    const id = this.waitAdd(shop, people, false, typeof lang === "string" ? lang.slice(0, 5) : "ko");
    const me = this.waitMine(id);
    this.log("wait", `${s.name} 웨이팅 ${people}명 (${me.no}번, 앞 ${me.ahead}팀)`);
    return { wait: me };
  }
  // 손님: 순서 미루기(맨 뒤로, 최대 2번, 호출 전만)
  waitPush({ id }) {
    const r = this.sql.exec("SELECT * FROM wt WHERE id=?", String(id))[0];
    if (!r || r.st !== "w") return { error: "미룰 수 있는 웨이팅이 없어요", status: 400 };
    if ((r.push || 0) >= MAX_PUSH) return { error: `순서 미루기는 ${MAX_PUSH}번까지예요`, status: 409 };
    const o = this.sql.exec("SELECT max(ord) AS o FROM wt WHERE shop=?", r.shop)[0].o || 0;
    this.sql.exec("UPDATE wt SET ord=?, push=? WHERE id=?", o + 1, (r.push || 0) + 1, r.id);
    this.log("wait", `${this.waitShop(r.shop)?.name} ${r.no}번 순서 미룸`);
    return { wait: this.waitMine(r.id) };
  }
  // 손님: 웨이팅 취소
  waitOut({ id }) {
    const r = this.sql.exec("SELECT * FROM wt WHERE id=?", String(id))[0];
    if (!r || !["w", "c"].includes(r.st)) return { error: "취소할 웨이팅이 없어요", status: 400 };
    this.sql.exec("UPDATE wt SET st='x', why='me', et=? WHERE id=?", this.now(), r.id);
    this.log("wait", `${this.waitShop(r.shop)?.name} ${r.no}번 손님이 취소`);
    return { ok: true };
  }
  // 사장님(웨이팅 관리판): 호출·착석·노쇼 취소, id가 없으면 맨 앞 기다리는 팀
  waitPick(shop, key, id, sts) {
    if (!this.waitOk(shop, key)) return { error: "가게 주소가 맞지 않아요", status: 403 };
    const r = id ? this.sql.exec("SELECT * FROM wt WHERE id=? AND shop=?", String(id), shop)[0] : this.waitLine(shop).find((x) => x.st === "w");
    if (!r || !sts.includes(r.st)) return { error: "이미 처리한 웨이팅이에요", status: 409 };
    return { r };
  }
  waitCall({ shop, key, id }) {
    const p = this.waitPick(shop, key, id, ["w", "c"]); if (p.error) return p;
    this.sql.exec("UPDATE wt SET st='c', ct=? WHERE id=?", this.now(), p.r.id);
    this.log("wait", `${this.waitShop(shop).name} ${p.r.no}번 호출`);
    return { board: this.waitBoard(shop, key) };
  }
  waitSeat({ shop, key, id }) {
    const p = this.waitPick(shop, key, id, ["w", "c"]); if (p.error) return p;
    this.sql.exec("UPDATE wt SET st='s', et=? WHERE id=?", this.now(), p.r.id);
    this.log("wait", `${this.waitShop(shop).name} ${p.r.no}번 착석`);
    return { board: this.waitBoard(shop, key) };
  }
  waitNo({ shop, key, id }) {
    const p = this.waitPick(shop, key, id, ["c"]); if (p.error) return p;
    this.sql.exec("UPDATE wt SET st='x', why='no', et=? WHERE id=?", this.now(), p.r.id);
    this.log("wait", `${this.waitShop(shop).name} ${p.r.no}번 노쇼 취소`);
    return { board: this.waitBoard(shop, key) };
  }
  waitBoard(shop, key) {
    if (!this.waitOk(shop, key)) return { bad: true };
    const s = this.waitShop(shop), now = this.now();
    const line = this.waitLine(shop).map((r) => ({ id: r.id, no: r.no, people: r.people, st: r.st, fake: !!r.fake, push: r.push || 0, lang: r.lang, t: this.dt(r.t), ms: r.t, ct: r.ct || null }));
    const today = this.sql.exec("SELECT st, why, count(*) AS n, sum(people) AS p FROM wt WHERE shop=? AND st IN ('s','x') GROUP BY st, why", shop);
    const cnt = (st, why) => today.filter((x) => x.st === st && (why === undefined || x.why === why)).reduce((a, x) => a + x.n, 0);
    return { wait: true, id: s.id, name: s.name, menu: s.menu, price: s.price, now, clock: this.clock, teamMin: TEAM_MIN, callMin: CALL_MIN, line,
      seated: cnt("s"), noShow: cnt("x", "no"), out: cnt("x", "me") };
  }
}
