// 서비스 첫 화면(start.html). 12/15 15시 18분 기획자 지시로 다시 만듦
// 고용24 일터 미리보기 소개와 같은 방식: 물체마다 「언제 어디로」를 적어 두고 시각 t의 모습을 계산해 그림,
// 화면 안에서 일이 차례로 일어나고(자료가 AI로 날아가 앉음, 막대가 차오름, 마우스가 단추를 누름, 손님 점이 골목 빈자리로 감), 아래에 영상 조작 줄(재생·멈춤, 5초 뒤로, 장면 이름, 장면마다 나뉜 위치 막대, 크게 보기)
// 이야기는 시간 순서: 데이터 읽기 → 예보 → 저녁 6시 사장님 할인 → 밤 10시 손님 골목으로 → 묻고 방문 예약 → 같은 밤 서울시 결과(그림 속 「오늘 밤 지금까지」와 같은 밤)
// #117(12/17 기획자 지시): 장면 1·3·4·5·6의 화면은 실제 서비스를 찍은 그림(tools/영상화면_찍기.mjs → public/img/v)
// 숫자는 손으로 쓰지 않음: 기본 판 스냅샷(GET /api/live, 9월 11일 밤 다시 보기)과 verify.json(score.js와 같은 말)
// 폰(640 아래)은 무대를 숨기고 멈춘 칸(.pflow)을 보임, 같은 숫자를 data-k로 함께 채움
import { esc, level, num } from "./ui.js";
import { freeSeats, nextHour, closedNow } from "./course.js";
import * as SC from "./score.js";
import AM from "./alleymap_data.js";
import { shopPic } from "./look.js";
import { pinTag, pinFlip } from "./pintag.js";
import { nvUnder, xyOf } from "./nvbase.js";
// 가게 자리: 실제 좌표(ll)가 있으면 그것(12/17 기획자 지시), 없으면 그림 지도 자리
const XY = (x) => (Array.isArray(x.ll) && x.ll.length === 2 ? xyOf(x.ll) : AM.shops[x.id] ? [AM.shops[x.id].x, AM.shops[x.id].y] : null);
// #114 실제 가게: 사진은 look.js shopPic(그 가게 사진 → 같은 메뉴 예시 사진, 없는 가게는 빈 동그라미)
const picOf = (id) => shopPic(id)?.pic || "";

const $ = (id) => document.getElementById(id);
const all = (k) => document.querySelectorAll(`[data-k="${k}"]`);
const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const md = (s) => { const [, m, d] = String(s).split("-").map(Number); return `${m}월 ${d}일`; };
const DOW = "일월화수목금토";
const hrT = (h) => (h === 0 ? "밤 12시" : h < 6 ? `새벽 ${h}시` : `${h}시`);

async function getJson(u) {
  try { const r = await fetch(u, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; }
}


/* ---------- 장면 4 지도(을지로3가역 둘레 실제 길·건물, © OpenStreetMap 기여자, ODbL) ---------- */
let MAPV = null;
const ptsOf = (d) => (d.match(/[ML][^ML]+/g) || []).map((seg) => seg.slice(1).trim().split(/\s+/).map(Number));
function mapDraw(three) {
  const sv = $("msv"); if (!sv) return;
  const lab = AM.labels.map((l) => { const c = l.c.find((q) => q[0] > 122 && q[0] < 330 && q[1] > 14 && q[1] < 244) || l.c[0]; return `<text class="rl" x="${c[0]}" y="${c[1]}"${c[2] ? ` transform="rotate(${c[2]} ${c[0]} ${c[1]})"` : ""} text-anchor="${c[3]}">${esc(l.n[0])}</text>`; }).join("");
  const pins = three.map((o, k) => { const s = XY(o.x); if (!s) return ""; return `<g class="pin" transform="translate(${s[0].toFixed(1)},${s[1].toFixed(1)})">${pinTag(o.x.name, `빈자리 ${Math.min(o.f, 8)}석`, "빈자리 8석", 1.6)}</g>`; }).join("");
  sv.innerHTML = `<defs><clipPath id="pc"><circle r="8"/></clipPath><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
    <rect class="mbg" x="-400" y="-400" width="1200" height="1200" fill="#0F1528"/><path class="bld" d="${AM.bld}"/><path class="al" d="${AM.alley}"/><path class="big" d="${AM.big}"/>
    <path class="heat" id="heat" d="${AM.band}"/>${lab}
    <g class="sta" transform="translate(${AM.sta[0]},${AM.sta[1]})"><circle r="5"/><text x="7" y="-6">을지로3가역</text></g>
    <g class="ppl" id="ppl"></g>${pins}`;
  // 큰길 손님 자리: 붐빔 띠 위 고르게(보기 안쪽만)
  const hp = $("heat"), Lh = hp.getTotalLength(), band = [];
  for (let d = 0; d < Lh; d += 15) { const q = hp.getPointAtLength(d); if (q.x > 124 && q.x < 368 && q.y > 12 && q.y < 244) band.push([q.x, q.y]); }
  const paths = three.map((o) => { const P = ptsOf(AM.path["@>" + o.x.id] || ""), e = XY(o.x); if (P.length && e) P.push(e); return P; }); // 길 그물 끝에서 실제 가게 자리까지 이어 걸음
  MAPV = { band, paths, ppl: $("ppl"), heat: hp, pins: [...sv.querySelectorAll(".pin")] };
  // 네이버 지도 바탕(12/17 기획자 지시): 지도판 밑에 깔고 그림 바탕은 숨김(https에서만, 그 밖은 그림 지도 그대로)
  //   네이버는 정수 확대 단계만 돼서 그림 1칸이 처음 설계(약 2.1픽셀)보다 작아질 수 있음 → 가게 핀은 같은 픽셀 크기로 맞춤
  nvUnder($("map"), sv, [116, 4, 266, 252], "s4", (k) => { MAPV.pins.forEach((g) => g.setAttribute("transform", g.getAttribute("transform").replace(/\s*scale\([^)]*\)/, "") + ` scale(${(2.1 / k).toFixed(3)})`)); pinFlip($("map")); });
  pinFlip($("map"));
}

/* ---------- 기본 판 자료로 채우기 ---------- */
let OPEN = [], PEAK = -1;
function picture(d, V) {
  const fc = d && d.fc;
  if (!fc || !Array.isArray(fc.h)) return;
  const area = d.area || "종로·을지로";
  const vals = fc.h.map((h, k) => fc.r?.[k] ?? fc.n?.[k] ?? 0), mx = Math.max(...vals, 10);
  const pk = vals.indexOf(Math.max(...vals)); PEAK = pk;
  const dw = DOW[new Date(fc.night + "T00:00:00Z").getUTCDay()];

  // 장면 2 예보 막대(밤에 다시 올린 예보), 폰 칸 작은 막대
  $("cT").textContent = `${md(fc.night)}(${dw}) 밤 ${area}`;
  $("bars").innerHTML = fc.h.map((h, k) => `<div class="l${level(vals[k]).lv}${k === pk ? " pk" : ""}" data-h="${Math.max(4, Math.round((Math.max(vals[k], 0) / mx) * 64))}"><u>${esc(sign(vals[k]))}</u><i></i><s>${h}시</s></div>`).join("");
  $("callT").textContent = `${hrT(fc.h[pk])} ${level(vals[pk]).name} ${sign(vals[pk])}`;   // 범례(여유·보통·약간 붐빔·붐빔)와 같은 이름
  all("mini").forEach((el) => { el.innerHTML = vals.map((v) => `<i class="l${level(v).lv}" style="height:${Math.max(6, Math.round((Math.max(v, 0) / mx) * 100))}%"></i>`).join(""); });
  all("hrs").forEach((el) => { el.innerHTML = fc.h.map((h) => `<span>${h}</span>`).join(""); });

  // 빈자리 있는 골목 가게
  OPEN = (d.shops || []).filter((x) => x.status !== "만석" && !closedNow(d, x)).map((x) => ({ x, f: freeSeats(d, x) })).filter((o) => o.f > 0);

  // 폰 이름표는 그 장면 그림을 찍은 가게(tools/영상화면_찍기.mjs의 o.shop·dm.shop), 장면 3 말·미리 보기는 장면 3 가게, 할인 말은 앱 i18n deal과 같은 문구
  const shopOf = (id) => (d.shops || []).find((x) => x.id === id);
  const shopO = shopOf(V?.o?.shop || "na") || OPEN[0]?.x, shopD = shopOf(V?.dm?.shop) || shopO;
  document.querySelectorAll(".vn").forEach((el) => { const sh = el.dataset.s === "o" ? shopO : shopD; if (sh) el.textContent = sh.name; });
  if (shopO) {
    if (shopO.hours && shopO.hours.length) $("s3bK").textContent = `할인 켜짐 · ${hrT(shopO.hours[0])}부터`;
    $("pvN").textContent = shopO.name;
    $("pvC").textContent = `결제 금액의 ${d.rate ?? 20}% 할인`;
  }

  // 장면 4 지도: 다음 시각 예보와 빈자리 많은 골목 가게 셋
  const nx = fc.h.includes(22) ? 22 : nextHour(fc, d.clock), i = fc.h.indexOf(nx), p = i >= 0 ? (fc.r?.[i] ?? fc.n?.[i]) : null;   // 장면 2 정점과 같은 밤 10시
  if (p != null) $("roadT").textContent = `${hrT(nx)} ${level(p).name} ${sign(p)}`;
  // 지도판 안(가장자리 빼고)에서 서로 100m(그림 56칸) 넘게 떨어진 세 가게를 먼저(12/17 가게를 넓힌 뒤 역 옆 세 집이 붙어 겹침, 「흩어지는 느낌」)
  const q = (o) => { const p = XY(o.x); return p && { x: p[0], y: p[1], out: AM.shops[o.x.id] && AM.shops[o.x.id].out }; }, inV = (o) => q(o) && !q(o).out && q(o).x > 150 && q(o).x < 350 && q(o).y > 34 && q(o).y < 226;
  const three = [];
  for (const o of OPEN) if (three.length < 3 && inV(o) && three.every((t) => Math.hypot(q(t).x - q(o).x, q(t).y - q(o).y) >= 56)) three.push(o);
  for (const o of OPEN) if (three.length < 3 && !three.includes(o)) three.push(o);
  // 손님 폰(그림 g1)이 보이는 코스 두 집을 지도의 「나눠 보낸」 두 집으로(폰과 지도가 같은 가게를 가리키게, v.json g.course)
  // 몰리는 집(맨 앞 = jamK, 끝에 「만석」)은 그 두 집, 장면 3 사장님 가게, 장면 5·6 가게, 장면 8 서울시 기록(c.rec)에 나오는 가게가 아닌 집으로: 만석인 가게로 손님이 간 기록처럼 보이지 않게
  const crs = (V?.g?.course || []).map((id) => OPEN.find((o) => o.x.id === id)).filter((o) => o && inV(o));
  const keep = new Set([shopO?.id, V?.wa?.shop, V?.dm?.shop, ...(V?.g?.course || []), ...(V?.c?.rec || [])].filter(Boolean));
  //   두 집과 100m(그림 56칸) 넘게 떨어진 집을 먼저, 없으면 80m(44칸) 넘게(이름표가 겹치지 않을 만큼)
  const far = (o, list, m) => list.every((t) => Math.hypot(q(t).x - q(o).x, q(t).y - q(o).y) >= m);
  const jam = crs.length === 2 && [56, 44, 0].reduce((got, m) => got || OPEN.find((o) => !keep.has(o.x.id) && inV(o) && far(o, crs, m)), null);
  if (jam) three.splice(0, 3, jam, ...crs);
  else { const jx = three.findIndex((o) => !keep.has(o.x.id)); if (jx > 0) three.unshift(three.splice(jx, 1)[0]); }
  $("mapS").innerHTML = three.map((o) => `<div class="shp" data-id="${esc(o.x.id)}">${picOf(o.x.id) ? `<img src="/img/${esc(picOf(o.x.id))}.jpg" alt="">` : `<span class="nopic"></span>`}<b>${esc(o.x.name)}</b><div class="seat">${'<i></i>'.repeat(Math.min(o.f, 8))}</div><span><em>0명</em> / 빈자리 <u class="fr">${o.f}</u>석<b class="wt"></b></span><div class="que"></div></div>`).join("");
  mapDraw(three);
}

/* ---------- 실제 서비스 화면 그림(tools/영상화면_찍기.mjs가 찍은 public/img/v/*.jpg, 자리는 v.json) ---------- */
// 장면 1의 실시간 예보 현황 그림 칸을 만들고, 모든 [data-v] 그림을 장면 순서(문서 순서)대로 두 장씩 이어 받음
function loadV(V) {
  const nwv = $("nwv");
  if (nwv && V.now) nwv.innerHTML = Array.from({ length: V.now.n }, (_, j) => `<img alt="" data-v="n${j}">`).join("");
  if (V.now?.at) $("nowAt").textContent = String(V.now.at).replace(/:\d\d$/, "");
  // 폰(영상 무대를 숨기는 좁은 화면)에서는 받지 않고, 넓어져 무대가 보일 때 받음(그림 합 약 1.7MB)
  const key = encodeURIComponent(V.now?.at || ""), els = [...document.querySelectorAll("#st img[data-v]")];
  let i = 0, on = false;
  const next = () => { const el = els[i++]; if (!el) return; el.onload = el.onerror = next; el.src = `/img/v/${el.dataset.v}.jpg?k=${key}`; };
  const go = () => { if (on || !box.offsetParent) return; on = true; removeEventListener("resize", go); next(); next(); };
  go(); if (!on) addEventListener("resize", go);
}
// 찍은 시각(24시간 「HH:MM」)을 영상 시계 말로: 아침·오전·낮·저녁·밤·새벽 + 12시간
const clockT = (hm) => {
  const [h, m] = String(hm).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
  const w = h < 5 ? "새벽" : h < 9 ? "아침" : h < 12 ? "오전" : h < 18 ? "낮" : h < 21 ? "저녁" : "밤";
  return `${w} ${h % 12 || 12}:${String(m).padStart(2, "0")}`;
};

function proof(v) {
  // 12/16 23시 기획자 지시: 장면 2 숫자 칸을 첫 화면 큰 숫자 카드와 같은 말·숫자로(SC.top, 1시간 뒤 붐빔 예보, 견줄 상대 기존 방식)
  // 12/18 밤: 발표 5·11쪽과 같은 말·숫자로(1시간 앞 경보 정확도와 잘못된 경보 비율은 생활인구만 볼 때와 견줌, 셋째 칸은 6시 뒤 갑자기 붐빈 곳 미리 잡음, verify.json 새붐빔)
  const e1 = SC.pick(v, /1시간/), NB = v && v.새붐빔 && v.새붐빔.전체, BS = `${SC.BASE_SHORT} 볼 때`;
  if (e1 && e1.ai && e1.지속성) {
    $("n1k").textContent = "경보 정확도"; $("n1").textContent = SC.pct(SC.hit(e1.ai)); $("n1s").textContent = `${BS} ${SC.pct(SC.hit(e1.지속성))}`;
    $("n2k").textContent = "잘못된 경보 비율"; $("n2").textContent = SC.pct(e1.ai.오보율); $("n2s").textContent = `${BS} ${SC.pct(e1.지속성.오보율)}`;
    all("n1k").forEach((el) => { el.textContent = "경보 정확도"; });
    all("n1").forEach((el) => { el.textContent = SC.pct(SC.hit(e1.ai)); });
    all("n1s").forEach((el) => { el.textContent = `${BS} ${SC.pct(SC.hit(e1.지속성))}`; });
    if (NB && NB.모두 > 0) {
      $("n3").innerHTML = `${esc(num(NB.ai))}<small>개 / ${esc(num(NB.모두))}개 중</small>`; $("n3s").textContent = `${BS} ${num(NB.그대로 ?? 0)}개`;
      all("n3").forEach((el) => { el.textContent = `${num(NB.모두)}개 중 ${num(NB.ai)}개`; });
      all("n3s").forEach((el) => { el.textContent = `${BS} ${num(NB.그대로 ?? 0)}개`; });
    }
    return;
  }
  const e = SC.pick(v);
  if (!e || !e.ai) return;
  const n1 = SC.pct(SC.hit(e.ai));
  $("n1").innerHTML = `${esc(n1)}`;
  if (e.지속성) $("n1s").textContent = `${SC.BASE} ${SC.pct(SC.hit(e.지속성))}`;
  if (e.지속성) $("n2").textContent = SC.part(e.ai.오보, e.지속성.오보);
  all("n1").forEach((el) => { el.textContent = n1; });
  if (e.지속성) all("n1s").forEach((el) => { el.textContent = `${SC.BASE} ${SC.pct(SC.hit(e.지속성))}`; });
}


/* ---------- 소개 영상 ---------- */
const st = $("st"), box = $("box");
let full = false;
const fit = () => {
  if (full) {
    const k = Math.min(innerWidth / 1280, innerHeight / 720);
    st.style.transform = `scale(${k})`; st.style.left = `${(innerWidth - 1280 * k) / 2}px`; st.style.top = `${(innerHeight - 720 * k) / 2}px`;
  } else { st.style.transform = `scale(${box.clientWidth / 1280})`; st.style.left = "0"; st.style.top = "0"; }
};
const ro = new ResizeObserver(fit); ro.observe(box); fit();
addEventListener("resize", fit);

// 12/16 20:47 기획자 지시: PC의 「애니메이션 효과」를 끈 기기(움직임 줄이기)에서는 끝 장면에 멈춘 채 열리고 재생해도 2초 만에 끝났음
//   → 이 영상은 멈춤·되감기·크게 보기 조작이 있는 본문 영상이라 움직임 줄이기와 상관없이 처음부터 재생(꾸밈 움직임은 CSS에서 그대로 줄임)
const RM = false;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const eo = (x) => 1 - Math.pow(1 - x, 4);                                   // 빠르게 나가 부드럽게 멈춤
const eio = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2);
const P = (t, t0, d) => clamp((t - t0) / d);
const win = (t, a, b, d = 0.4) => clamp(P(t, a, d) * (1 - P(t, b, d)));   // a에 켜져 b에 꺼짐

const TW = new Map(), FN = [];
const D0 = { x: 0, y: 0, s: 1, o: 1, b: 0 };
const base = (el, v) => { if (el) TW.set(el, { base: { ...D0, ...v }, list: [] }); };
const T = (el, t0, d, to, ease = eo) => { const r = el && TW.get(el); if (r) r.list.push({ t0, d: RM ? 0.01 : d, to, ease }); };
const state = (rec, t) => {
  let cur = { ...rec.base };
  for (const tw of rec.list) {
    if (t < tw.t0) break;
    const k = tw.ease(P(t, tw.t0, tw.d)), nx = { ...cur };
    for (const key in tw.to) nx[key] = cur[key] + (tw.to[key] - cur[key]) * k;
    cur = nx;
  }
  return cur;
};
const draw = (el, v) => {
  el.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.s})`;
  el.style.opacity = v.o; el.style.filter = v.b > 0.05 ? `blur(${v.b}px)` : "none";
  el.style.visibility = v.o < 0.01 ? "hidden" : "visible";
};
// 들어오기: 옅게·조금 밀린 자리에서 제자리로
const inn = (el, t0, o = {}) => { if (!el) return; base(el, { o: 0, x: o.dx || 0, y: o.dy ?? 16, s: o.s ?? 1, b: o.b ?? 6 }); T(el, t0, o.d || 0.6, { o: 1, x: 0, y: 0, s: 1, b: 0 }); };
// 무대 위 자리(물체 가운데, 움직이는 부모의 「언제 어디로」까지 더함)
const pos = (el, t) => {
  let x = 0, y = 0, e = el;
  while (e && e !== st) { x += e.offsetLeft; y += e.offsetTop; const r = TW.get(e); if (r) { const v = state(r, t); x += v.x; y += v.y; } e = e.offsetParent; }
  return [x + el.offsetWidth / 2, y + el.offsetHeight / 2];
};
// 말 조각 날리기: a에서 b로 위로 떠서 감, 돌려주는 값은 받는 쪽이 켜지는 정도(0~1)
const fly = (tok, a, b, t, t0, fd, lift = 60) => {
  const u = P(t, t0, fd), e = eio(u);
  const cx = a[0] + (b[0] - a[0]) * e, cy = a[1] + (b[1] - a[1]) * e - lift * Math.sin(Math.PI * u);
  tok.style.transform = `translate(${cx - tok.offsetWidth / 2}px,${cy - tok.offsetHeight / 2}px) scale(${0.9 + 0.1 * Math.min(1, u * 3)})`;
  tok.style.opacity = RM ? 0 : t < t0 ? 0 : P(t, t0, 0.12) * (1 - P(t, t0 + fd - 0.05, 0.15));
  return P(t, t0 + fd - 0.05, 0.2);
};

// 장면: [시작 초, 이름, 무대 제목, 이야기 속 시각, 밤이면 1, 장면 칸 id]
// 12/16 23시 장면 0(해결하려는 문제)을 맨 앞에 더함: 시각을 다시 매기지 않으려고 장면 0은 음수 시각(T0~0), 화면의 재생 시간은 t − T0
// #117(12/17): 장면 1·3~8은 실제 서비스 화면 그림, 시계는 그림 속 시각과 맞춤(장면 1은 찍은 시각으로 시작 때 바꿈)
// 12/17 밤 영상 계획(발표/소개영상_제작계획.md, 승인): 9장면 약 73초, 장면 제목은 「기능 + 장점」 한 줄, 웨이팅·질문하기·택시 합승을 넣고 서울시는 한 장
//   장면 안 움직임은 그 장면 시작(B(i))에서 몇 초 뒤로 적음(장면 길이를 바꿔도 안이 함께 옮겨짐)
const T0 = -7.5;   // 12/18 장면 0을 시안 A(지도 빛기둥, 7.5초)로 바꿈
const CH = [
  [T0, "해결하려는 문제", "밤 매출 63%가 번화가 상권 16%에 몰려요", "", 1],
  [0, "열린데이터광장", "서울 열린데이터광장 데이터 14종을 AI가 읽어요", "낮 12:00", 0],
  [6, "오늘 밤 예보", "오늘 밤 10시, 종로·을지로가 약간 붐벼요", "", 1],   // 12/17 새벽 점검: 막대는 밤에 1시간 앞 예보(fc.r)라 「낮 12:00」 시계와 안 맞음 → 시계 없이, 말풍선에 「1시간 앞 AI 예보」
  [15, "사장님 할인", "사장님은 예보 보고 할인 한 번", "저녁 6:00", 1],
  [23, "손님 골목으로", "AI가 고른 골목 빈자리 코스로", "밤 10:00", 1],
  [33.5, "미리 잡기", "할인 시간 빈자리는 미리 잡아요", "밤 10:00", 1],
  [40.5, "문의하고 예약", "가게에 바로 묻고 예약까지", "밤 10:06", 1],
  [52, "택시 합승", "막차 놓쳐도 같은 방향끼리 합승", "밤 12:00", 1],
  [60, "서울시 결과", "같은 밤, 서울시도 바로 결과를 봐요", "", 1],   // 12/18: 그림 속 서울시 화면이 「오늘 밤 지금까지」라 아침 시계를 빼고 같은 밤으로(장면 7 밤 12시보다 이른 시각을 적으면 거꾸로 가 보여 시계 없이)
];
const END = 66.5;
const B = (i) => CH[i][0];
const STARTS = CH.map((c) => c[0]);
// 보이는 영상의 시작: 장면 0 막대가 그려지기 시작하는 때(0:00), 12/17 밤 그려지는 모습을 다시 넣음
const T0V = T0;
STARTS[0] = T0V;
const LEN = END - T0V;
const chAt = (t) => { let i = 0; for (let k = 0; k < STARTS.length; k++) if (t >= STARTS[k]) i = k; return i; };

let GA = null;   // 귀가 예보 AI 성적(verify.json 귀가, 장면 7 「출발편 n%에 3명 이상 모임」)
function build(V) {
  // 장면 묶음: 앞 장면이 지며 다음 장면이 켜짐
  CH.forEach((c, i) => {
    const g = $("g" + i), s = c[0], e = CH[i + 1] ? CH[i + 1][0] : END;
    base(g, { o: i === 0 ? 1 : 0 });
    if (i > 0) T(g, s, 0.45, { o: 1 });
    if (i < CH.length - 1) T(g, e - 0.4, 0.4, { o: 0 });
  });
  // 장면 제목·시각: 장면 처음에 살짝 올라오며 켜짐
  const capK = $("capK"), capH = $("capH"), cap = $("cap"), clk = $("clk"), clkT = $("clkT");
  FN.push((t) => {
    const i = chAt(t), s = CH[i][0], e = CH[i + 1] ? CH[i + 1][0] : 1e9;
    const k = i === 0 && t < s + 0.5 ? 1 : Math.min(P(t, s, 0.45), 1 - P(t, e - 0.35, 0.35));
    cap.style.opacity = k; cap.style.transform = `translateY(${(1 - eo(k)) * 14}px)`;
    const kk = i ? `${i} · ${CH[i][1]}` : CH[i][1];
    const hh = i === 0 && t < T0 + 4.0 ? "서울 밤 매출은 어디로 몰릴까요?" : CH[i][2];   // 장면 0: 답을 먼저 말하지 않고 그림이 답을 보인 뒤 답 문장
    if (capK.textContent !== kk) capK.textContent = kk;
    if (capH.textContent !== hh) capH.textContent = hh;
    if (clkT.textContent !== CH[i][3]) { clkT.textContent = CH[i][3]; clk.classList.toggle("nt", !!CH[i][4]); }
    clk.style.opacity = CH[i][3] ? k : 0;
  });

  // 하늘: 낮(장면 1·2) → 저녁·밤(장면 3~8, 12월 저녁 6시는 이미 어두움), 장면이 바뀔 때 0.9초 동안 섞임
  const skyD = $("skyD"), skyN = $("skyN"), skyM = $("skyM"), nt1 = !!CH[1][4];
  FN.push((t) => {
    const n = Math.max(1 - P(t, -0.9, 0.9), nt1 ? 1 - P(t, B(2) - 0.4, 0.9) : 0, P(t, B(3) - 0.4, 0.9)), m = 0;   // 장면 0은 밤, 장면 1은 찍은 시각이 밤이면 밤, 장면 8도 같은 밤
    skyN.style.opacity = n; skyM.style.opacity = m; skyD.style.opacity = 1 - Math.max(n, m);
  });
  const exm = document.querySelector(".exm");
  if (exm) FN.push((t) => { exm.style.opacity = win(t, B(3), B(8), 0.4); });
  /* 장면 0 (−7.5~0초), 12/18 시안 A 지도 빛기둥: 서울 동 경계(비스듬히 본 지도) 위에 상권 1,577곳 점이 찍히고(0.4초~) →
     번화가 249곳 점이 주황으로 물듦(1.5초, 골목 등 나머지는 파랑, 발표 2쪽 지도와 같은 색) → 점마다 밤 매출 빛기둥이 솟음(1.9초~, 번화가 중앙값이 골목의 14배) →
     오른쪽에 63%(2.8초)와 14배(4.6초), 점 자리는 그림용(img/v/s0.json, 숫자는 서울시 상권분석서비스) */
  const cv0 = $("cv0"), S0 = window.__S0;
  if (cv0 && S0) {
    const [bx0, by0, bx1] = S0.bbox, MX = 84, MY = 240, MS = 700 / (bx1 - bx0), SQ = 0.6;
    const px = (x) => MX + (x - bx0) * MS, py = (y) => MY + (y - by0) * MS * SQ;
    const map = document.createElement("canvas"); map.width = 2560; map.height = 1440;   // 크게 보기(1920 폭)에서도 또렷하게 2배로 그림
    {
      const m = map.getContext("2d");
      m.setTransform(2 * MS, 0, 0, 2 * MS * SQ, 2 * (MX - bx0 * MS), 2 * (MY - by0 * MS * SQ));
      m.shadowColor = "rgba(157,178,255,.35)"; m.shadowBlur = 24;
      for (const d0 of S0.paths) { m.fillStyle = "#1A2446"; m.fill(new Path2D(d0)); }
      m.shadowBlur = 0; m.lineWidth = 0.7 / MS; m.strokeStyle = "rgba(157,178,255,.16)";
      for (const d0 of S0.paths) m.stroke(new Path2D(d0));
    }
    const pts = S0.pts.map((q) => ({ x: px(q[0]), y: py(q[1]), hot: q[2] === 1, v: q[3], r: 0, d: 0 }));
    S0.order.forEach((k, r) => { if (pts[k]) pts[k].r = r / pts.length; });
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    pts.forEach((q) => { q.d = rnd(); });
    const byY = pts.slice().sort((a, b) => a.y - b.y);
    const H0 = 78, g = cv0.getContext("2d"), lerp = (a, b, u) => a + (b - a) * u, ec = (u) => 1 - Math.pow(1 - u, 3);
    const n01 = $("n01"), n03 = $("n03");
    let last = null;
    FN.push((tt) => {
      const t = tt - T0;
      if (t > 8.5) return;                      // 장면 0이 끝난 뒤엔 다시 그리지 않음
      const key = Math.round(t * 60); if (key === last) return; last = key;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 2560, 1440);
      g.globalAlpha = ec(P(t, 0.2, 0.9)); g.drawImage(map, 0, 0); g.globalAlpha = 1; g.setTransform(2, 0, 0, 2, 0, 0);
      const col = ec(P(t, 1.5, 0.5)), dimA = 1 - 0.35 * col;
      for (const q of pts) {
        const a = P(t, 0.4 + 0.8 * q.r, 0.25); if (a <= 0) continue;
        if (q.hot) {
          g.fillStyle = `rgba(${Math.round(lerp(201, 255, col))},${Math.round(lerp(213, 181, col))},${Math.round(lerp(255, 71, col))},${a})`;
          g.beginPath(); g.arc(q.x, q.y, 2.2 + 1.3 * col, 0, 7); g.fill();
        } else {
          g.fillStyle = `rgba(${Math.round(lerp(201, 90, col))},${Math.round(lerp(213, 162, col))},${Math.round(lerp(255, 240, col))},${a * 0.75 * dimA})`;
          g.beginPath(); g.arc(q.x, q.y, 2, 0, 7); g.fill();
        }
      }
      g.globalCompositeOperation = "lighter";
      for (const q of byY) {
        const u = ec(P(t, 1.9 + 0.8 * q.d, 1.1)); if (u <= 0) continue;
        if (q.hot) {
          const h = Math.min(200, H0 * q.v) * u, w = 3.4, gr = g.createLinearGradient(0, q.y, 0, q.y - h);
          gr.addColorStop(0, "rgba(255,226,170,.62)"); gr.addColorStop(0.3, "rgba(255,181,71,.45)"); gr.addColorStop(1, "rgba(230,130,20,0)");
          g.fillStyle = gr; g.beginPath(); g.moveTo(q.x - w, q.y); g.lineTo(q.x + w, q.y); g.lineTo(q.x, q.y - h); g.closePath(); g.fill();
          const rg = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, 10);
          rg.addColorStop(0, `rgba(255,181,71,${0.18 * u})`); rg.addColorStop(1, "rgba(255,181,71,0)");
          g.fillStyle = rg; g.fillRect(q.x - 10, q.y - 10, 20, 20);
        } else {
          const h = Math.min(34, H0 * q.v) * u; if (h < 1) continue;
          g.fillStyle = "rgba(90,162,240,.38)"; g.fillRect(q.x - 0.75, q.y - h, 1.5, h);
        }
      }
      g.globalCompositeOperation = "source-over";
      const v1 = Math.round(1577 * ec(P(t, 0.4, 1.0))).toLocaleString("ko-KR"), v3 = String(Math.round(63 * ec(P(t, 2.8, 1.0))));
      if (n01.textContent !== v1) n01.textContent = v1;
      if (n03.textContent !== v3) n03.textContent = v3;
    });
  }
  inn($("r01"), T0 + 0.4, { dy: 14, d: 0.4, b: 0 });
  inn($("r02"), T0 + 1.6, { dy: 14, d: 0.5, b: 0 });
  inn($("r03"), T0 + 2.8, { dy: 14, d: 0.5, b: 0 });
  inn($("r04"), T0 + 4.6, { dy: 14, d: 0.5, b: 0 });
  inn($("lgm"), T0 + 1.7, { dy: 0, d: 0.5, b: 0 });   // 지도 아래 범례: 점이 주황·파랑으로 물들 때
  inn($("nt0"), T0 + 5.2, { dy: 0, d: 0.5, b: 0 });
  inn($("src0"), T0 + 0.4, { dy: 0, d: 0.5, b: 0 });

  /* 장면 1 (0~6초): 서울시 자료 14종(대표 셋 + 그 밖 11종)이 차례로 밝아지고, 오른쪽 실제 「실시간 예보 현황」 화면은 AI가 한 줄씩 채워 가는 모습(찍은 그림 n0~n8)
     12/17 밤: 날아가는 말 조각 넷은 뺌(설명이 길고 기능이 아님) */
  ["s1", "s2", "s3", "s4"].forEach((id, i) => inn($(id), 0.15 + i * 0.25, { dx: -30, dy: 0 }));
  inn($("core"), 0.5, { dy: 0, s: 0.94, b: 8 });
  const RD = [1.0, 1.9, 2.8, 3.7];
  const nwv = $("nwv"), nI = [...nwv.children], NT = [0, 1.0, 1.6, 2.2, 2.7, 3.2, 3.9, 4.6, 5.2];
  FN.push((t) => {
    nI.forEach((im, j) => { im.style.opacity = j ? P(t, NT[j] ?? 5.2 + (j - 8) * 0.5, 0.25) : 1; });
    let glow = 0;
    RD.forEach((t0, i) => { $("s" + (i + 1)).classList.toggle("rd", t >= t0 && t < t0 + 0.9); glow = Math.max(glow, Math.sin(Math.PI * P(t, t0 + 0.3, 0.8))); });
    nwv.style.boxShadow = glow > 0.01 ? `0 0 ${60 * glow}px ${10 * glow}px rgba(157,178,255,${0.35 * glow})` : "";
  });

  /* 장면 2 (6~15초): 막대가 시각마다 차오르고, 가장 붐빌 때를 짚은 뒤 성적 */
  inn($("chart"), B(2) + 0.3, { dy: 20 });
  const bars = [...$("bars").children];
  bars.forEach((bd, k) => {
    const i = bd.querySelector("i"), u = bd.querySelector("u"), h = +bd.dataset.h, t0 = B(2) + 0.9 + k * 0.28;
    FN.push((t) => {
      const v = h * eo(P(t, t0, 0.6));
      i.style.height = `${v}%`; u.style.bottom = `calc(${v}% + 8px)`; u.style.opacity = P(t, t0 + 0.35, 0.3);
    });
  });
  const call = $("call"), pkb = bars[PEAK];
  if (pkb) {
    const bx = $("bars");
    call.style.left = `${bx.offsetLeft + pkb.offsetLeft + pkb.offsetWidth / 2 - call.offsetWidth / 2}px`;
    call.style.top = `${bx.offsetTop + bx.offsetHeight * (1 - +pkb.dataset.h / 100) - call.offsetHeight - 44}px`;
    inn(call, B(2) + 3.9, { dy: 10, s: 0.9, b: 0 });
    const pi = pkb.querySelector("i");
    FN.push((t) => { const r = win(t, B(2) + 3.9, B(3), 0.3); pi.style.boxShadow = r > 0.01 ? `0 0 0 ${3 * r}px #fff, 0 0 ${26 * r}px ${4 * r}px rgba(244,114,182,.6)` : ""; });
  } else base(call, { o: 0 });
  ["m1", "m2", "m3"].forEach((id, i) => inn($(id), B(2) + 5.0 + i * 0.9, { dx: 30, dy: 0 }));
  inn($("m4"), B(2) + 7.0, { dy: 0, b: 0 });

  // 폰 그림 배율(폰 화면 폭 ÷ 찍은 폰 폭)과 누르는 곳 자리(v.json, 찍은 폰 기준 CSS px)
  const KP = ($("o3p").offsetWidth || 320) / (V.phone?.w || 390);
  const hot = (id, r) => {
    const el = $(id); if (!el || !r) return null;
    Object.assign(el.style, { left: `${r.x * KP}px`, top: `${r.y * KP}px`, width: `${r.w * KP}px`, height: `${r.h * KP}px`, borderRadius: `${14 * KP}px` });
    return el;
  };

  /* 장면 3 (15~23초): 실제 사장님 앱 「오늘 밤 제안」으로 내려가 마우스가 「할인 등록」을 누르면, 등록된 화면과 손님 앱 미리 보기가 나옴 */
  inn($("o3"), B(3) + 0.3, { dy: 24 });
  const o3p = $("o3p"), o3b = $("o3b"), o3h = hot("o3h", V.o?.btn);
  base(o3p, {});
  if (V.o) T(o3p, B(3) + 0.9, 1.3, { y: -V.o.scroll * KP }, eio);   // 등록한 뒤 그림(o2)도 같은 자리에서 「오늘 할인 등록함」과 「손님 앱 미리 보기」가 함께 보임
  base(o3b, { o: 0 }); T(o3b, B(3) + 3.95, 0.25, { o: 1 });
  inn($("s3a"), B(3) + 1.4, { dx: 30, dy: 0 });
  inn($("s3b"), B(3) + 4.5, { dx: 30, dy: 0 });
  inn($("prev"), B(3) + 5.3, { dy: 12, s: 0.96 });

  /* 장면 4 (23~33.5초) 반전, 실제 을지로3가 지도 위: ① 한 가게만 알려 주면 큰길 손님이 한 집으로 몰려 가게 앞 대기 줄 ② 빈자리만큼 나눠 알려 주면 세 집에 나뉘어 모두 앉음
     손님은 큰길(붐빔 띠) 위 사람 모양, 떠나면 큰길에서 빠지고 역 앞을 지나 실제 골목길(오픈스트리트맵 길 위 걷는 길)을 따라 걸어감
     오른쪽은 실제 손님 앱(밤 10시 예보 → 오늘 밤 코스)을 내려 봄 */
  inn($("map"), B(4) + 0.3, { dy: 24 });
  inn($("ph1"), B(4) + 0.9, { dx: -20, dy: 0, b: 0 });
  base($("ph2"), { o: 0, x: -20 }); T($("ph2"), B(4) + 6.0, 0.45, { o: 1, x: 0 });
  T($("ph1"), B(4) + 5.6, 0.35, { o: 0 });
  inn($("gp"), B(4) + 0.6, { dy: 24 });
  const gpp = $("gpp"), gMax = Math.max(0, (V.g?.h || 1150) - (gpp.parentNode.offsetHeight || 500) / KP);
  // 내려 보는 자리: 코스 카드 머리와 1차(y1 위 200), 2차(y2 위 40), 옛 v.json이면 예전 자리
  const gy1 = V.g?.y1 != null ? V.g.y1 - 200 : 360, gy2 = V.g?.y2 != null ? V.g.y2 - 40 : 530;
  base(gpp, {}); T(gpp, B(4) + 3.0, 1.4, { y: -Math.min(gy1, gMax) * KP }, eio); T(gpp, B(4) + 8.0, 1.4, { y: -Math.min(gy2, gMax) * KP }, eio);
  const MAP = MAPV;
  if (MAP) {
    const shopsEl = [...$("mapS").children];
    const seatsOf = (k) => [...shopsEl[k].querySelectorAll(".seat i")];
    const want = shopsEl.map((_, k) => Math.round(seatsOf(k).length / 2)), N = want.reduce((a, b) => a + b, 0);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // 큰길 손님: 붐빔 띠 위 고른 자리(역에 가까울수록 많이)
    const crowd = MAP.band.map((q) => ({ x: q[0] + (rnd() - 0.5) * 5, y: q[1] + (rnd() - 0.5) * 5, p: rnd() * 6.28 }));
    const near = crowd.map((c, j) => [Math.hypot(c.x - AM.sta[0], c.y - AM.sta[1]), j]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const pick = (j) => crowd[near[j % near.length]];
    // 걷는 길: 큰길 자리 → 역 앞 → 실제 길
    const route = (c, k) => [[c.x, c.y], ...MAP.paths[k]];
    const lenOf = (pts) => { let L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return L; };
    const at = (pts, L, d) => { d = Math.max(0, Math.min(L[L.length - 1], d)); let i = 1; while (i < L.length - 1 && L[i] < d) i++; const u = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]; };
    const mk = (c, k, t0, cut) => { const pts = route(c, k), L = lenOf(pts), tot = L[L.length - 1]; return { c, k, t0, pts, L, end: tot - cut, dur: 0.6 + (tot - cut) / 125 }; };
    // ① 모두 첫 가게로: 앞 자리 수만큼 들어가고 나머지는 가게 앞 길 위에 줄(6씩 떨어져)
    const jamK = 0, jamN = seatsOf(jamK).length;
    const one = Array.from({ length: N }, (_, j) => { const q = j - jamN; return Object.assign(mk(pick(j), jamK, B(4) + 1.2 + j * 0.16, q >= 0 ? 9 + q * 6.5 : 0), { q: q >= 0, cell: q >= 0 ? null : seatsOf(jamK)[j] }); });
    const T1 = Math.max(...one.map((g) => g.t0 + g.dur));
    // ② 줄 선 손님이 알림을 받고 옆 골목 두 집으로 걸어가 바로 앉음, 큰길 손님도 더 빠짐(한 번에 이어지는 이야기, 사람 수가 맞음)
    const others = shopsEl.map((_, k) => k).filter((k) => k !== jamK), cnt = shopsEl.map(() => 0);
    const mk2 = (c, pts, k, t0) => { const L = lenOf(pts), end = L[L.length - 1]; return { c, k, t0, pts, L, end, dur: 0.5 + end / 150, cell: seatsOf(k)[cnt[k]++] }; };
    const two = [];
    one.filter((g) => g.q).forEach((g, i) => {
      let idx = 1; while (idx < g.L.length - 1 && g.L[idx] < g.end) idx++;
      const back = g.pts.slice(1, idx).reverse(), k = others[i % others.length];
      g.mv = two.length; two.push(mk2(g.c, [at(g.pts, g.L, g.end), ...back, ...MAP.paths[k]], k, B(4) + 6.5 + i * 0.25));
    });
    const T2 = B(4) + 6.5;
    [0, 0, 0, 1].forEach((o, n) => { const k = others[o % others.length], c = pick(N + n); two.push(mk2(c, route(c, k), k, B(4) + 7.0 + n * 0.3)); });
    const ppl = MAP.ppl, heat = MAP.heat, pins = MAP.pins;
    const P1 = `<path d="M-2.9 3.2 C-2.9 -0.6 -1.6 -1.6 0 -1.6 C1.6 -1.6 2.9 -0.6 2.9 3.2Z"/><circle cy="-3.9" r="2"/>`;
    // 지나간 길 자국(멈춘 그림에서도 손님이 어디서 어디로 갔는지 보이게)
    const NS = "http://www.w3.org/2000/svg", trl = document.createElementNS(NS, "g");
    trl.setAttribute("class", "trl"); ppl.parentNode.insertBefore(trl, ppl);
    const dOf = (pts, upto) => pts.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
    const mkT = (g, cls) => { const e = document.createElementNS(NS, "path"); e.setAttribute("d", dOf(g.pts)); e.setAttribute("class", cls); e.style.strokeDasharray = `${g.L[g.L.length - 1]}`; trl.appendChild(e); return e; };
    const tr1 = one.map((g) => mkT(g, "t1")), tr2 = two.map((g) => mkT(g, "t2"));
    ppl.innerHTML = crowd.map(() => `<g class="cr">${P1}</g>`).join("") + one.map((g) => `<g class="${g.q ? "gw" : "gs"}">${P1}</g>`).join("") + two.map(() => `<g class="gs">${P1}</g>`).join("");
    const pe = [...ppl.children], ems = shopsEl.map((x) => x.querySelector("em")), frs = shopsEl.map((x) => x.querySelector(".fr")), wts = shopsEl.map((x) => x.querySelector(".wt")), ques = shopsEl.map((x) => x.querySelector(".que"));
    const allCells = shopsEl.flatMap((_, k) => seatsOf(k));
    const place = (el, x, y, o, sc = 1) => { el.setAttribute("transform", `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${sc})`); el.style.opacity = o; };
    const walk = (g, el, t, keep) => {
      if (t < g.t0) { el.style.opacity = 0; return 0; }
      const u = eio(P(t, g.t0, g.dur)), [x, y] = at(g.pts, g.L, g.end * u);
      const done = t >= g.t0 + g.dur, fade = keep ? 1 : 1 - P(t, g.t0 + g.dur - 0.15, 0.3);
      place(el, x, y - Math.abs(Math.sin(t * 9 + g.c.p)) * (done ? 0 : 0.8), fade, 1.35);
      return done ? 1 : 0;
    };
    const trace = (e, g, t, o) => { const L = g.L[g.L.length - 1], u = t < g.t0 ? 0 : eio(P(t, g.t0, g.dur)) * (g.end / L); e.style.strokeDashoffset = `${(L * (1 - u)).toFixed(1)}`; e.style.opacity = u > 0 ? o : 0; };
    FN.push((t) => {
      if (t < B(4) - 1 || t > B(5) + 0.5) return;
      const p2 = t >= T2;
      const gone = new Set([...one, ...two].filter((g) => t >= g.t0 && !(g.mv === undefined && two.includes(g) && false)).map((g) => g.c));
      crowd.forEach((c, j) => place(pe[j], c.x + 1.6 * Math.sin(t * 1.3 + c.p), c.y + 1.2 * Math.cos(t * 1.1 + c.p), gone.has(c) ? 0 : 0.95, 1.25));
      const left = gone.size / crowd.length;
      heat.style.opacity = (0.95 - 0.9 * left).toFixed(3);
      heat.style.stroke = p2 ? `color-mix(in srgb, #F0529C ${Math.round(100 - 100 * P(t, T2, 3.5))}%, #F5B942)` : "";
      allCells.forEach((c) => c.classList.remove("in"));
      const got = shopsEl.map(() => 0); let waiting = 0;
      one.forEach((g, j) => {
        const el = pe[crowd.length + j];
        trace(tr1[j], g, t, p2 ? 0.25 : 0.6);
        const moved = g.q && t >= two[g.mv].t0;
        if (moved) { el.style.opacity = 0; return; }
        if (walk(g, el, t, g.q)) { if (g.q) waiting++; else { got[g.k]++; g.cell && g.cell.classList.add("in"); } }
      });
      two.forEach((g, j) => { const el = pe[crowd.length + one.length + j]; trace(tr2[j], g, t, 0.7); if (walk(g, el, t, false)) { got[g.k]++; g.cell && g.cell.classList.add("in"); } });
      ems.forEach((em, k) => { const s = `${got[k]}명`; if (em && em.textContent !== s) em.textContent = s; });
      frs.forEach((f, k) => { const s = `${Math.max(0, seatsOf(k).length - got[k])}`; if (f && f.textContent !== s) f.textContent = s; });
      wts.forEach((w, k) => { const s = k === jamK && waiting ? `대기 ${waiting}명` : ""; if (w && w.textContent !== s) w.textContent = s; });
      ques.forEach((q, k) => { const n = k === jamK ? waiting : 0; if (q.childElementCount !== n) q.innerHTML = '<i class="w"></i>'.repeat(n); });
      const jam = waiting > 0 && t >= T1 - 0.6;
      if (shopsEl[jamK]) shopsEl[jamK].classList.toggle("jam", jam);
      pins.forEach((pn, k) => { pn.classList.toggle("jam", k === jamK && jam); const bt = pn.querySelector(".bt"); const left = seatsOf(k).length - got[k], s = left > 0 ? `빈자리 ${left}석` : k === jamK ? "만석" : "다 채움"; if (bt.textContent !== s) bt.textContent = s; });
    });
  }

  /* 장면 5 (33.5~40.5초) 미리 잡기(12/18 밤, 웨이팅에서 바꿈): 실제 손님 앱 「오늘 밤 자리 미리 잡기」 4명 → 사장님이 연 할인 시간 한 줄 → 미리 잡기 → 티켓에 확정 */
  inn($("wp"), B(5) + 0.3, { dy: 24 });
  const wa = V.wa || {}, hwj = hot("hwj", wa.j), hwg = hot("hwg", wa.g);
  const waI = [...$("wpp").querySelectorAll("img")], WAT = [0, B(5) + 2.3, B(5) + 4.0];
  if (wa.line) { $("s5aB").textContent = wa.line; if (wa.name) $("s5aK").textContent = wa.hr ? `${wa.hr} · ${wa.name}` : wa.name; }
  inn($("s5a"), B(5) + 1.0, { dx: 30, dy: 0 });
  inn($("s5b"), B(5) + 4.4, { dx: 30, dy: 0 });
  FN.push((t) => { waI.forEach((im, j) => { im.style.opacity = j ? P(t, WAT[j], 0.2) : 1; }); });

  /* 장면 6 (40.5~52초) 질문하기: 실제 손님 앱(영어, 쿠폰 없이 문의)과 사장님 앱 DM, 손님이 묻고 → 사장님 앱에 한국어로 → AI 추천 답변 누름 → 손님 앱에 영어로 → 4명 방문 예약 → 확정 */
  inn($("q1"), B(6) + 0.3, { dy: 24 }); inn($("q2"), B(6) + 0.5, { dy: 24 });
  const dm = V.dm || {};
  const hq = hot("hq", dm.q), hqb = hot("hqb", dm.qb), hab = hot("hab", dm.ab), hhb = hot("hhb", dm.hb), hok = hot("hok", dm.okb);
  const hoq = hot("hoq", dm.oq), hr1 = hot("hr1", dm.r1), hrq = hot("hrq", dm.rq), hr2 = hot("hr2", dm.r2);
  const eI = [...$("q1p").querySelectorAll("img")], wI = [...$("q2p").querySelectorAll("img")];
  const ET = [0, B(6) + 1.7, B(6) + 5.4, B(6) + 7.2, B(6) + 10.3], WT = [0, B(6) + 2.7, B(6) + 4.5, B(6) + 8.1, B(6) + 9.4];
  inn($("ar"), B(6) + 2.9, { dy: 10, b: 0 });
  inn($("sec"), B(6) + 5.8, { s: 0.8, dy: 0, b: 0 });
  const FLY = [["kq", hqb, hoq, B(6) + 1.9], ["ka", hr1, hab, B(6) + 4.6], ["kh", hhb, hrq, B(6) + 7.3], ["ko", hr2, hok, B(6) + 9.5]].filter((f) => f[1] && f[2]);
  FN.push((t) => {
    eI.forEach((im, j) => { im.style.opacity = j ? P(t, ET[j] ?? 99, 0.2) : 1; });
    wI.forEach((im, j) => { im.style.opacity = j ? P(t, WT[j] ?? 99, 0.2) : 1; });
    for (const [k, a, b, t0] of FLY) fly($(k), pos(a, t), pos(b, t), t, t0, 0.9, 80);
  });

  /* 장면 7 (52~60초) 택시 합승: 밤 12시 손님 첫 화면 「막차까지 40분 · 놓쳐도 택시 합승 1인 얼마~얼마」 띠를 누르고 → 집 방향 고르기·휴대폰 본인 인증(성별은 인증한 대로) → 합승 잡기 → 매칭 완료 */
  inn($("tp"), B(7) + 0.3, { dy: 24 });
  const rd = V.ride || {}, hbd = hot("hbd", rd.band), hgo = hot("hgo", rd.go);
  const rI = [...$("tpp").querySelectorAll("img")], RT = [0, B(7) + 1.9, B(7) + 4.0];
  const fare = String(rd.bandT || "").match(/1인\s*([\d,]+)\s*~\s*([\d,]+원)/);
  if (fare) { $("t7aB").textContent = `1인 ${fare[1]}~${fare[2]}`; all("fare").forEach((el) => { el.textContent = `1인 ${fare[1]}~${fare[2]}`; }); }
  if (GA) { $("t7bB").textContent = `AI가 고른 출발편 ${Math.round(GA.맞음)}%에 3명 이상 모여요`; all("gather").forEach((el) => { el.textContent = `AI가 고른 출발편 ${Math.round(GA.맞음)}%에 실제로 3명 이상 모였어요`; }); }
  inn($("t7a"), B(7) + 0.8, { dx: -30, dy: 0 });
  inn($("t7b"), B(7) + 4.4, { dx: -30, dy: 0 });
  FN.push((t) => { rI.forEach((im, j) => { im.style.opacity = j ? P(t, RT[j], 0.2) : 1; }); });

  /* 장면 8 (60~66.5초): 실제 서울시 화면, 머리줄은 그대로 두고 「오늘 밤 지금까지」 결과 칸(골목 가게로 간 비율·쿠폰·할인·택시 합승)부터 한 장, 둘러보기 단추
     (그림에 y0가 없던 옛 v.json이면 예보와 실제 그래프 칸 y1) */
  inn($("city"), B(8) + 0.3, { dy: 20 });
  const city = $("city"), cityp = $("cityp"), KC = (city.offsetWidth || 1152) / (V.c?.w || 1280);
  const vis = 720 - city.offsetTop - (city.querySelector(".vw")?.offsetTop ?? 54), yEnd = Math.max(0, (V.c?.h || 2400) - vis / KC);
  base(cityp, { y: -Math.min(V.c?.y0 ?? V.c?.y1 ?? 1130, yEnd) * KC });
  base($("endg"), { o: 0 }); T($("endg"), B(8) + 2.6, 0.6, { o: 1 });   // 끝 단추 밑은 어둡게 가려 서울시 화면 글과 겹쳐 보이지 않게
  inn($("goS"), B(8) + 3.0, { s: 0.9, dy: 0, b: 0 });

  /* 마우스(장면 3·5·6·7): 갈 곳을 시각마다 적고, 누를 때 고리와 누른 곳이 살짝 어두워짐 */
  const b3 = B(3), b5 = B(5), b6 = B(6), b7 = B(7);
  const MV = [[b3 + 2.3, 0, [1010, 700]], [b3 + 2.5, 1.0, o3h],
    [b5 + 0.8, 0, [1010, 700]], [b5 + 1.0, 0.9, hwj], [b5 + 2.6, 0.8, hwg],
    [b6 + 0.6, 0, [640, 700]], [b6 + 0.7, 0.8, hq], [b6 + 3.2, 1.0, hr1], [b6 + 6.0, 0.9, hhb], [b6 + 8.3, 0.8, hr2],
    [b7 + 0.6, 0, [640, 700]], [b7 + 0.7, 0.8, hbd], [b7 + 2.4, 0.9, hgo]].filter((m) => m[2]);
  const PRESS = [[o3h, b3 + 3.9], [hwj, b5 + 2.1], [hwg, b5 + 3.7], [hq, b6 + 1.6], [hr1, b6 + 4.4], [hhb, b6 + 7.1], [hr2, b6 + 9.3], [hbd, b7 + 1.7], [hgo, b7 + 3.6]].filter((x) => x[0]);
  const CK = PRESS.map((x) => x[1]), SHOW = [[b3 + 2.3, b3 + 5.0], [b5 + 0.8, b5 + 4.2], [b6 + 0.6, b6 + 10.6], [b7 + 0.6, b7 + 4.0]];
  const cur = $("cur"), ck = $("ck");
  FN.push((t) => {
    let p = [1010, 700];
    for (const [t0, d, to] of MV) {
      if (t < t0) break;
      const q = Array.isArray(to) ? to : pos(to, t);
      const k = d ? eio(P(t, t0, d)) : 1; p = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    }
    cur.style.transform = `translate(${p[0] - 4}px,${p[1] - 2}px)`;
    cur.style.opacity = Math.max(...SHOW.map(([a, b]) => win(t, a, b, 0.3)));
    let c = 0; for (const c0 of CK) { const u = P(t, c0, 0.45); if (u > 0 && u < 1) c = u; }
    ck.style.opacity = c ? 1 - c : 0; ck.style.transform = `scale(${0.5 + c * 1.1})`;
    for (const [el, c0] of PRESS) {
      const g = Math.sin(Math.PI * P(t, c0 - 0.05, 0.35));
      el.style.background = g > 0.01 ? (el.closest(".dk") ? `rgba(255,255,255,${(0.22 * g).toFixed(3)})` : `rgba(17,19,24,${(0.16 * g).toFixed(3)})`) : "";
    }
  });
  for (const rec of TW.values()) rec.list.sort((a, b) => a.t0 - b.t0);
}

/* ---------- 조작 줄 ---------- */
const playB = $("play"), seekEl = $("seek"), trk = $("trk"), kn = $("kn"), thinb = $("thinb"), ptime = $("ptime"), pl = $("pl");
STARTS.forEach((s, i) => { const c = document.createElement("i"); c.style.flex = String((STARTS[i + 1] ?? END) - s); c.innerHTML = "<b></b>"; trk.appendChild(c); });
const fills = [...trk.querySelectorAll("b")];
seekEl.setAttribute("aria-valuemax", String(Math.ceil(LEN)));
const fmt = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
let lastSec = -1, lastCh = -1;
function render(t) {
  for (const [el, rec] of TW) draw(el, state(rec, t));
  for (const f of FN) f(t);
  STARTS.forEach((s, i) => { const e = STARTS[i + 1] ?? END; fills[i].style.width = `${clamp((t - s) / (e - s)) * 100}%`; });
  const r = clamp((t - T0V) / LEN) * 100;
  kn.style.left = `${r}%`; thinb.style.width = `${r}%`;
  const ch = chAt(t), sec = Math.floor(t);
  if (sec !== lastSec || ch !== lastCh) {
    lastSec = sec; lastCh = ch;
    ptime.innerHTML = `${fmt(Math.max(0, t - T0V))} / ${fmt(LEN)}<b>· ${esc(CH[ch][1])}</b>`;
    seekEl.setAttribute("aria-valuenow", String(Math.max(0, Math.floor(t - T0V)))); seekEl.setAttribute("aria-valuetext", `${fmt(Math.max(0, t - T0V))}, ${CH[ch][1]} 장면`);
  }
}
let t = T0, last = performance.now(), playing = false, raf = 0, hold = 0;   // hold: 처음 열 때 다 그려진 장면 0을 보여 주는 초
const ICON = {
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.8v14.4L19.5 12z" fill="currentColor"/></svg>',
  again: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
};
const paintPlay = () => {
  const k = playing ? "pause" : t >= END ? "again" : "play", name = { pause: "멈춤", play: "재생", again: "다시 보기" }[k];
  box.classList.toggle("ended", k === "again"); box.classList.toggle("paused", !playing);
  if (playB.dataset.k !== k) { playB.dataset.k = k; playB.innerHTML = ICON[k]; playB.setAttribute("aria-label", name); playB.title = name; }
};
// 재생 중 마우스가 가만히 있으면 조작 줄을 숨김(멈췄을 때·조작 줄에 초점이 있을 때·끄는 중에는 늘 보임)
let idleT = 0, dragging = false, resume = false;
const wake = (ms = 2800) => {
  box.classList.remove("idle"); clearTimeout(idleT);
  if (playing) idleT = setTimeout(() => { const f = document.activeElement; if (playing && !dragging && !(pl.contains(f) && f.matches(":focus-visible"))) box.classList.add("idle"); }, ms);
};
function frame(now) {
  raf = 0;
  if (!playing) return;
  const seen = vis && !document.hidden && box.offsetParent;
  if (seen) { const dt = Math.min(60, now - last) / 1000; if (hold > 0) hold -= dt; else { t = Math.min(END, t + dt); render(t); if (t >= END) { setPlay(false); return; } } }
  last = now; raf = requestAnimationFrame(frame);
}
const setPlay = (p) => { playing = p; paintPlay(); wake(); last = performance.now(); if (p && !raf) raf = requestAnimationFrame(frame); };
function seek(to, play = playing) { hold = 0; t = clamp(to, T0V, END); render(t); setPlay(play && t < END); }
const toggle = () => { if (t >= END) seek(T0V, true); else setPlay(!playing); };
playB.onclick = toggle;
$("back").onclick = () => seek(t - 5, playing || t >= END);
const ratioAt = (e) => { const r = seekEl.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
const scrub = (e) => { t = T0V + clamp(ratioAt(e)) * LEN; render(t); };
seekEl.addEventListener("pointerdown", (e) => {
  if (e.button > 0) return;
  e.preventDefault(); dragging = true; resume = playing; playing = false; seekEl.classList.add("drag");
  try { seekEl.setPointerCapture(e.pointerId); } catch { /* 잡기를 못 해도 누른 자리로는 옮김 */ }
  scrub(e); wake(); seekEl.focus({ focusVisible: false });
});
seekEl.addEventListener("pointermove", (e) => { if (dragging) scrub(e); });
const endDrag = () => { if (!dragging) return; dragging = false; seekEl.classList.remove("drag"); setPlay(resume && t < END); };
seekEl.addEventListener("pointerup", endDrag); seekEl.addEventListener("pointercancel", endDrag);
seekEl.addEventListener("keydown", (e) => {
  const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -10, PageUp: 10 }[e.key];
  if (d != null) seek(t + d); else if (e.key === "Home") seek(T0V); else if (e.key === "End") seek(END); else if (e.key === " " || e.key === "Enter") toggle(); else return;
  e.preventDefault();
});
// 영상 틀을 누르면 재생·멈춤(조작 줄과 끝 장면 단추는 빼고)
box.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") wake(); });
box.addEventListener("pointerleave", () => { if (playing && !dragging) wake(700); });
box.addEventListener("click", (e) => {
  const path = e.composedPath();
  if (path.includes(pl) || path.includes($("goS"))) return;
  toggle();
  const bp = box.querySelector(".bigp"); if (bp) bp.innerHTML = playing ? ICON.play : ICON.pause;
  box.classList.remove("flash"); void box.offsetWidth; box.classList.add("flash");
  clearTimeout(flashT); flashT = setTimeout(() => box.classList.remove("flash"), 650);
});
let flashT = 0;
pl.addEventListener("focusin", () => wake());
// 화면 밖에 있거나 탭이 가려지면 시간을 멈춤(돌아오면 이어서)
let vis = true;
new IntersectionObserver((es) => { vis = es[0].intersectionRatio >= 0.5; }, { threshold: [0, 0.5, 1] }).observe(box);   // 반 넘게 보일 때만 흐름
// 크게 보기: 화면 전체에 띄움(발표 때), Esc로 돌아옴
const setFull = (on) => {
  full = on; box.classList.toggle("full", on);
  document.documentElement.style.overflow = on ? "hidden" : "";
  fit(); (on ? $("close") : $("full")).focus();
};
$("full").onclick = () => { setFull(true); if (t >= END) seek(T0V, true); else setPlay(true); };
$("close").onclick = () => setFull(false);
addEventListener("keydown", (e) => { if (full && e.key === "Escape") setFull(false); });

/* ---------- 시작 ---------- */
const [d, v, V0, S0] = await Promise.all([getJson("/api/live"), getJson("/verify.json"), getJson("/img/v/v.json"), getJson("/img/v/s0.json")]);
window.__S0 = S0;   // 장면 0 지도·상권 점
const V = V0 || {};
try { loadV(V); } catch (x) { console.error(x); }
// 장면 1 시계는 실시간 예보 현황을 찍은 시각(그림 속 「AI가 방금 한 일」 시각과 같음)
// 장면 6 시계와 두 폰 상태 줄은 DM 말풍선 아래 시각(찍을 때 시연 시계 22시 + 실제 분)
if (V.dm?.at && clockT(V.dm.at)) { CH[6][3] = clockT(V.dm.at); document.querySelectorAll("#g6 .sb").forEach((el) => { el.dataset.t = V.dm.at; }); }
// 장면 1은 시계를 두지 않음: 그림 속 실시간 시각(찍은 밤)이 다음 장면 「저녁 6:00」보다 늦어 시간이 거꾸로 가 보였음(그림 안 시각으로 충분)
CH[1][3] = "";
try { picture(d, V); } catch (x) { console.error(x); }
try { proof(v); } catch (x) { console.error(x); }
try { GA = v?.귀가?.줄?.find((r) => r.종류 === "ai") || null; } catch { GA = null; }
// 첫 화면 숫자 카드: 경보 정확도와 잘못된 경보 비율 배수(verify.json 「한눈」 1시간 앞, /app/score.js top, 손으로 쓴 숫자 없음)
// 12/16 20:36 기획자: 기존 방식이 무엇인지는 첫 화면에 쓰지 않고 AI 검증 결과(/ai)에만
try {
  const T = SC.top(v);
  if (T) {
    $("p1a").textContent = T.acc; $("p1b").textContent = `약 ${T.k}배`;
    $("p1av").textContent = `${SC.OLD} ${T.accOld}%`;
    const mx = Math.max(T.far, T.farOld, 1);
    $("p1b1").style.width = `${Math.max(3, (T.far / mx) * 100)}%`; $("p1b1t").textContent = `${T.far}%`;
    $("p1b2").style.width = `${Math.max(3, (T.farOld / mx) * 100)}%`; $("p1b2t").textContent = `${T.farOld}%`;
    $("p1c").textContent = SC.TESTED;
    $("proof1").hidden = false;
  }
} catch (x) { console.error(x); }
try { build(V); } catch (x) { console.error(x); }
st.classList.add("ready");
window.__render = (x) => { t = x; render(x); paintPlay(); };   // 시험용: 원하는 시각의 모습
// ?s=0~8: 그 장면이 다 그려진 때에서 멈춤(0은 해결하려는 문제), ?t=초: 그 시각에서 멈춤(장면 1 시작이 0초, 장면 0은 음수), 그림 찍기·발표용
const q = new URLSearchParams(location.search), qs0 = q.get("s"), qs = +qs0, qt = q.get("t");
if (qs0 != null && qs0 !== "" && qs >= 0 && qs < CH.length) seek((CH[qs + 1] ? CH[qs + 1][0] : END) - 0.6, false);
else if (qt != null && qt !== "" && Number.isFinite(+qt)) seek(+qt, false);
// 12/17 15:48 기획자 지시: 빈 상자에서 그려지는 중간 모습 대신 다 그려진 장면 0(해결하려는 문제)으로 열고 2.5초 보여 준 뒤 흐름
else { t = T0V; hold = 0.6; render(t); setPlay(true); }   // 12/17 22시 42분: 그래프 그려지는 모습부터, 첫 0.6초는 제목만
paintPlay(); wake(3500);
