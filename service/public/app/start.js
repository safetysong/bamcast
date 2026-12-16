// 서비스 첫 화면(start.html). 12/15 15시 18분 기획자 지시로 다시 만듦
// 고용24 일터 미리보기 소개와 같은 방식: 물체마다 「언제 어디로」를 적어 두고 시각 t의 모습을 계산해 그림,
// 화면 안에서 일이 차례로 일어나고(자료가 AI로 날아가 앉음, 막대가 차오름, 마우스가 단추를 누름, 손님 점이 골목 빈자리로 감), 아래에 영상 조작 줄(재생·멈춤, 5초 뒤로, 장면 이름, 장면마다 나뉜 위치 막대, 크게 보기)
// 이야기는 시간 순서: 낮 12시 데이터 읽기 → 예보 → 사장님 할인 → 밤 9시 40분 손님 골목으로 → 묻고 방문 예약 → 아침 7시 서울시 보고서
// 숫자는 손으로 쓰지 않음: 기본 판 스냅샷(GET /api/live, 9월 11일 밤 다시 보기)과 verify.json(score.js와 같은 말)
// 폰(640 아래)은 무대를 숨기고 멈춘 칸(.pflow)을 보임, 같은 숫자를 data-k로 함께 채움
import { esc, level, num } from "./ui.js";
import { freeSeats, nextHour } from "./course.js";
import * as SC from "./score.js";
import AM from "./alleymap_data.js";

const $ = (id) => document.getElementById(id);
const all = (k) => document.querySelectorAll(`[data-k="${k}"]`);
const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const md = (s) => { const [, m, d] = String(s).split("-").map(Number); return `${m}월 ${d}일`; };
const DOW = "일월화수목금토";
const hrT = (h) => (h === 0 ? "밤 12시" : h < 6 ? `새벽 ${h}시` : `${h}시`);
const hrsT = (hs) => `${hrT(hs[0])}~${hrT((hs[hs.length - 1] + 1) % 24)}`;
const won = (n) => n.toLocaleString("ko-KR") + "원";

async function getJson(u) {
  try { const r = await fetch(u, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; }
}


/* ---------- 장면 4 지도(을지로3가역 둘레 실제 길·건물, © OpenStreetMap 기여자, ODbL) ---------- */
let MAPV = null;
const ptsOf = (d) => (d.match(/[ML][^ML]+/g) || []).map((seg) => seg.slice(1).trim().split(/\s+/).map(Number));
function mapDraw(three) {
  const sv = $("msv"); if (!sv) return;
  const lab = AM.labels.map((l) => { const c = l.c.find((q) => q[0] > 122 && q[0] < 330 && q[1] > 14 && q[1] < 244) || l.c[0]; return `<text class="rl" x="${c[0]}" y="${c[1]}"${c[2] ? ` transform="rotate(${c[2]} ${c[0]} ${c[1]})"` : ""} text-anchor="${c[3]}">${esc(l.n[0])}</text>`; }).join("");
  const pins = three.map((o, k) => { const s = AM.shops[o.x.id]; if (!s) return ""; const left = s.x > 330; return `<g class="pin" transform="translate(${s.x},${s.y})"><circle r="9.5" fill="#0F1528"/><image href="/img/${esc(o.x.id)}.jpg" x="-8" y="-8" width="16" height="16" clip-path="url(#pc)" preserveAspectRatio="xMidYMid slice"/><circle class="ring" r="8.6"/><rect class="bd" x="4" y="-13" width="15" height="8" rx="4"/><text class="bt" x="11.5" y="-7.2" text-anchor="middle">0/${Math.min(o.f, 8)}</text><text class="nm" x="${left ? -12 : 12}" y="3" text-anchor="${left ? "end" : "start"}">${esc(o.x.name)}</text></g>`; }).join("");
  sv.innerHTML = `<defs><clipPath id="pc"><circle r="8"/></clipPath><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
    <rect x="-400" y="-400" width="1200" height="1200" fill="#0F1528"/><path class="bld" d="${AM.bld}"/><path class="al" d="${AM.alley}"/><path class="big" d="${AM.big}"/>
    <path class="heat" id="heat" d="${AM.band}"/>${lab}
    <g class="sta" transform="translate(${AM.sta[0]},${AM.sta[1]})"><circle r="5"/><text x="7" y="-6">을지로3가역</text></g>
    <g class="ppl" id="ppl"></g>${pins}`;
  // 큰길 손님 자리: 붐빔 띠 위 고르게(보기 안쪽만)
  const hp = $("heat"), Lh = hp.getTotalLength(), band = [];
  for (let d = 0; d < Lh; d += 15) { const q = hp.getPointAtLength(d); if (q.x > 124 && q.x < 368 && q.y > 12 && q.y < 244) band.push([q.x, q.y]); }
  const paths = three.map((o) => ptsOf(AM.path["@>" + o.x.id] || ""));
  MAPV = { band, paths, ppl: $("ppl"), heat: hp, pins: [...sv.querySelectorAll(".pin")] };
}

/* ---------- 기본 판 자료로 채우기 ---------- */
let OPEN = [], PEAK = -1;
function picture(d) {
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
  OPEN = (d.shops || []).filter((x) => x.status !== "만석").map((x) => ({ x, f: freeSeats(d, x) })).filter((o) => o.f > 0);
  const seats = OPEN.reduce((t, o) => t + o.f, 0);

  // 장면 3 사장님 앱: 낮 12시 예보를 같은 붐빔끼리 묶은 시간표, 가게 할인 시각은 따로 한 줄(사장님 앱 ttRows와 같은 규칙)
  const shop = OPEN[0] && OPEN[0].x;
  if (shop && Array.isArray(fc.n)) {
    const on = (h) => (shop.hours || []).includes(h), rows = [];
    fc.h.forEach((h, j) => {
      const lv = fc.n[j] == null ? 2 : level(fc.n[j]).lv, last = rows[rows.length - 1];
      if (last && last.on === on(h) && (last.lv === lv || last.on)) { last.hs.push(h); last.lv = Math.max(last.lv, lv); }
      else rows.push({ lv, on: on(h), hs: [h] });
    });
    const W = { 1: "여유 있어요", 2: "보통이에요", 3: "약간 붐벼요", 4: "붐벼요" }, DO = { 1: "재료·일손 줄여도 돼요", 2: "재료·일손 평소대로", 3: "재료 넉넉히", 4: "재료 넉넉히, 일손 한 명 더" };
    $("oK").textContent = `낮 12시 AI 예보 · ${shop.name}`;
    $("oT").innerHTML = rows.slice(0, 3).map((r) => `<div class="o${r.on ? " on2" : ""}"><b>${esc(hrsT(r.hs))} · ${r.on ? "우리 가게 한산한 시간대" : W[r.lv]}</b><span>${r.on ? "큰길 붐빌 때, 할인으로 손님 받기" : DO[r.lv]}</span></div>`).join("");
    if (shop.hours && shop.hours.length) {
      $("oB").textContent = `${hrT(shop.hours[0])}부터 할인 켜기`;
      $("oB").dataset.done = `할인 켜짐 · ${hrT(shop.hours[0])}부터`;
      $("s3bK").textContent = `할인 켜짐 · ${hrT(shop.hours[0])}부터`;
      $("pvN").textContent = shop.name;
      $("pvC").textContent = shop.offer ? `1인 ${won(shop.offer)} 할인 · ${hrT(shop.hours[0])}부터` : `${hrT(shop.hours[0])}부터 할인`;
    }
  }

  // 장면 4 손님 앱: 다음 시각 예보와 빈자리 있는 골목 가게 둘, 골목 그림은 빈자리 많은 셋
  const nx = fc.h.includes(22) ? 22 : nextHour(fc, d.clock), i = fc.h.indexOf(nx), p = i >= 0 ? (fc.r?.[i] ?? fc.n?.[i]) : null;   // 장면 2 정점과 같은 밤 10시
  if (p != null) {
    $("gH").textContent = `${hrT(nx)} 큰길이 ${level(p).lv >= 3 ? "붐벼요" : "보통이에요"}(평소보다 ${sign(p)}), 골목 가게로 가요`;
    $("roadT").textContent = `${hrT(nx)} ${level(p).name} ${sign(p)}`;
  }
  if ($("gC")) $("gC").innerHTML = OPEN.slice(0, 2).map((o) => `<div class="crd o"><b>${esc(o.x.name)}</b><span>빈자리 ${o.f}석 · 걸어서 ${o.x.walk}분</span>${o.x.offer ? `<span class="cp">1인 ${won(o.x.offer)} 할인</span>` : ""}</div>`).join("");
  const three = OPEN.slice(0, 3);
  $("mapS").innerHTML = three.map((o) => `<div class="shp" data-id="${esc(o.x.id)}"><img src="/img/${esc(o.x.id)}.jpg" alt=""><b>${esc(o.x.name)}</b><div class="seat">${'<i></i>'.repeat(Math.min(o.f, 8))}</div><span><em>0명</em> / 빈자리 <u class="fr">${o.f}</u>석<b class="wt"></b></span><div class="que"></div></div>`).join("");
  mapDraw(three);

  // 장면 5 잇기: 가게 이름·빈자리·다음 붐빔 예보
  const left = (o) => o.f - Math.round(Math.min(o.f, 8) / 2);   // 장면 4에서 빈자리 절반을 채운 뒤 남은 자리
  const qShop = OPEN.slice(0, 3).find((o) => left(o) >= 4) || OPEN.find((o) => o.f >= 4) || OPEN[0];
  if (qShop) { $("qS").textContent = `빈자리 ${OPEN.slice(0, 3).includes(qShop) ? left(qShop) : qShop.f}석`; $("qN").textContent = qShop.x.name; }
  const busy = fc.h.map((h, k) => ({ h, v: fc.r?.[k] ?? fc.n?.[k] })).find((x) => x.h !== nx && fc.h.indexOf(x.h) > i && x.v != null && x.v > 10);
  if (busy) $("qA").innerHTML = `${esc(hrT(busy.h))} 전에 오시면 안 기다려요<small>AI 예보 ${esc(hrT(busy.h))} 평소보다 ${esc(sign(busy.v))}</small>`;

  // 장면 6 서울시: 같은 밤 AI 예보와 실제(서울 생활인구), 골목 빈자리 합, 막차, 일일 보고서
  const hs = fc.h.slice(1, 5);
  const vmx = Math.max(...hs.flatMap((h) => { const k = fc.h.indexOf(h); return [Math.abs(fc.r?.[k] ?? 0), Math.abs(fc.a?.[k] ?? 0)]; }), 10);
  $("cK").textContent = `${area} · AI 예보와 실제`;
  $("vs").innerHTML = hs.map((h) => {
    const k = fc.h.indexOf(h), r = fc.r?.[k] ?? fc.n?.[k], a = fc.a?.[k];
    if (a == null || r == null) return "";
    const w = (v) => Math.max(3, Math.round((Math.max(v, 0) / vmx) * 72));
    return `<div><span>${esc(hrT(h))}</span><div class="bx f" data-w="${w(r)}"><i></i><em>예보 ${esc(sign(r))}</em></div><div class="bx a" data-w="${w(a)}"><i></i><em>실제 ${esc(sign(a))}</em></div></div>`;
  }).join("");
  $("cS").innerHTML = `${seats}<small>석 · ${OPEN.length}곳</small>`;
  const last = fc.last && fc.last.평일;
  if (last) { const [hh, mm] = String(last[0]).split(":").map(Number); $("cL").innerHTML = `${esc(hrT(hh))} <small>${mm}분</small>`; }
  $("rT").textContent = `${md(fc.night)}(${dw}) 밤 ${area}`;
  const lines = [];
  const av = fc.h.map((h, k) => fc.a?.[k] ?? -1e9), apk = av.indexOf(Math.max(...av));
  if (fc.a?.[pk] != null) lines.push(apk === pk ? `<b>가장 붐빌 시각 ${esc(hrT(fc.h[pk]))}, 맞힘</b><span>예보 ${esc(sign(vals[pk]))}, 실제 ${esc(sign(fc.a[pk]))}</span>` : `<b>${esc(hrT(fc.h[pk]))} 붐빔 예보</b><span>예보 ${esc(sign(vals[pk]))}, 실제 ${esc(sign(fc.a[pk]))}</span>`);
  if (OPEN.length) lines.push(`<b>골목 가게 빈자리 ${seats}석</b><span>${OPEN.length}곳이 손님 앱에 알림</span>`);
  $("rL").innerHTML = lines.map((x) => `<li class="o">${x}</li>`).join("");
}

function proof(v) {
  // 12/16 23시 기획자 지시: 장면 2 숫자 칸을 첫 화면 큰 숫자 카드와 같은 말·숫자로(SC.top, 1시간 뒤 붐빔 예보, 견줄 상대 기존 방식)
  const T = SC.top(v), e1 = SC.pick(v, /1시간/);
  if (T && e1 && e1.ai) {
    $("n1k").textContent = "경보 정확도"; $("n1").textContent = `${T.acc}%`; $("n1s").textContent = `${SC.OLD} ${T.accOld}%`;
    $("n2k").textContent = "잘못된 경보 비율"; $("n2").textContent = `약 ${T.k}배 낮음`; $("n2s").textContent = `밤예보 AI ${T.far}%, ${SC.OLD} ${T.farOld}%`;
    $("n3").textContent = SC.pct(e1.ai.인원정확도);
    all("n1k").forEach((el) => { el.textContent = "경보 정확도"; });
    all("n1").forEach((el) => { el.textContent = `${T.acc}%`; });
    all("n1s").forEach((el) => { el.textContent = `${SC.OLD} ${T.accOld}%`; });
    all("n3").forEach((el) => { el.textContent = SC.pct(e1.ai.인원정확도); });
    return;
  }
  const e = SC.pick(v);
  if (!e || !e.ai) return;
  const n1 = SC.pct(SC.hit(e.ai));
  $("n1").innerHTML = `${esc(n1)}`;
  if (e.지속성) $("n1s").textContent = `${SC.BASE} ${SC.pct(SC.hit(e.지속성))}`;
  if (e.지속성) $("n2").textContent = SC.part(e.ai.오보, e.지속성.오보);
  $("n3").textContent = SC.pct(e.ai.인원정확도);
  all("n1").forEach((el) => { el.textContent = n1; });
  if (e.지속성) all("n1s").forEach((el) => { el.textContent = `${SC.BASE} ${SC.pct(SC.hit(e.지속성))}`; });
  all("n3").forEach((el) => { el.textContent = SC.pct(e.ai.인원정확도); });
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
const T0 = -6.5;
const CH = [
  [T0, "해결하려는 문제", "큰길은 붐비고 골목은 비어요", "", 1],
  [0, "데이터 읽기", "10년치 데이터가 알려주는 오늘 밤", "낮 12:00", 0],
  [9, "오늘 밤 예보", "오늘 밤 종로·을지로, 10시에 약간 붐벼요", "", 1],   // 12/17 새벽 점검: 막대는 밤에 1시간 앞 예보(fc.r)라 「낮 12:00」 시계와 안 맞음(앱 낮 12시 예보는 +8%) → 시계 없이, 말풍선에 「1시간 앞 AI 예보」
  [19, "사장님 할인", "밤 9시 할인, 버튼 하나로 끝", "낮 12:10", 0],
  [27, "손님 골목으로", "줄 서지 말고 바로 앉으세요", "밤 9:40", 1],
  [39, "문의하고 방문 예약", "외국인 손님도 번역기 없이 소통이 가능해요", "밤 9:50", 1],
  [49, "서울시 보고", "어젯밤 예보, 얼마나 맞았을까?", "아침 7:00", 0],
  [58, "사업화", "2028년 흑자 전환, 2031년 매출 연 70.6억 원", "", 1],   // 12/17 제안 4: 1분 안에 「돈이 되는 서비스」까지(글은 첫 화면 사업화 칸 그대로)
];
const END = 65;
const STARTS = CH.map((c) => c[0]);
const LEN = END - T0;
const chAt = (t) => { let i = 0; for (let k = 0; k < STARTS.length; k++) if (t >= STARTS[k]) i = k; return i; };

function build() {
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
    if (capK.textContent !== kk) { capK.textContent = kk; capH.textContent = CH[i][2]; }
    if (clkT.textContent !== CH[i][3]) { clkT.textContent = CH[i][3]; clk.classList.toggle("nt", !!CH[i][4]); clk.classList.toggle("am", i === CH.length - 1); }
    clk.style.opacity = CH[i][3] ? k : 0;
  });

  // 하늘: 낮(0~27초) → 밤(27~49초) → 아침(49초~), 장면이 바뀔 때 0.9초 동안 섞임
  const skyD = $("skyD"), skyN = $("skyN"), skyM = $("skyM");
  FN.push((t) => {
    const n = Math.max(1 - P(t, -0.9, 0.9), P(t, 26.6, 0.9) * (1 - P(t, 48.6, 0.9))), m = P(t, 48.6, 0.9);   // 장면 0은 밤
    skyN.style.opacity = n; skyM.style.opacity = m; skyD.style.opacity = 1 - Math.max(n, m);
  });
  const exm = document.querySelector(".exm");
  if (exm) FN.push((t) => { exm.style.opacity = win(t, 19, 49, 0.4); });
  /* 장면 0 (−6.5~0초): 상권 수 막대가 차고, 밤 매출 막대가 차며 발달상권 칸이 16%에서 63%로 넓어짐, 14배 */
  inn($("r0a"), T0 + 0.3, { dx: -24, dy: 0, b: 0 });
  inn($("r0b"), T0 + 1.6, { dx: -24, dy: 0, b: 0 });
  base($("fl0"), { o: 0 }); T($("fl0"), T0 + 2.7, 0.5, { o: 1 });
  inn($("k14"), T0 + 3.4, { dy: 14 });
  inn($("src0"), T0 + 3.8, { dy: 0, b: 0 });
  [["b0a", T0 + 0.5], ["b0b", T0 + 1.8]].forEach(([id, t0]) => {
    const segs = [...$(id).children];
    FN.push((t) => segs.forEach((sg, j) => { const u = eo(P(t, t0 + j * 0.18, 0.7)); sg.style.transform = `scaleX(${u})`; sg.style.opacity = P(t, t0 + j * 0.18, 0.2); }));
  });
  const fl0 = $("fl0");
  FN.push((t) => { const g = Math.sin(Math.PI * P(t, T0 + 2.7, 1.6)); fl0.style.filter = g > 0.02 ? `drop-shadow(0 0 ${14 * g}px rgba(244,114,182,.7))` : "none"; });

  /* 장면 1 (0~9초): 자료 넷이 들어오고, 하나씩 AI로 날아가 앉음 */
  ["s1", "s2", "s3", "s4"].forEach((id, i) => inn($(id), 0.15 + i * 0.3, { dx: -30, dy: 0 }));
  inn($("core"), 0.6, { dy: 0, s: 0.94, b: 8 });
  const K = [["k1", "s1", 2.0], ["k2", "s2", 3.2], ["k3", "s3", 4.4], ["k4", "s4", 5.6]], FD = 1.0, DONE = 6.9;
  const core = $("core"), coreS = $("coreS"), coreM = $("coreM"), coreN = $("coreN");
  FN.push((t) => {
    const cp = pos(core, t);
    let n = 0, glow = 0;
    for (const [k, src, t0] of K) {
      const li = $(src), a = pos(li, t); a[0] += li.offsetWidth / 2 - 70;
      const got = fly($(k), a, cp, t, t0, FD);
      if (got >= 1) n++;
      glow = Math.max(glow, Math.sin(Math.PI * P(t, t0 + FD - 0.05, 0.8)));
      li.classList.toggle("rd", t >= t0 - 0.4 && t < t0 + FD);
    }
    coreM.style.width = `${(n / K.length) * 100}%`;
    const nTxt = `읽은 자료 ${n} / ${K.length}`; if (coreN.textContent !== nTxt) coreN.textContent = nTxt;
    const s = t >= DONE ? "오늘 밤 예보를 만들었어요 ✓" : `서울시 데이터를 읽는 중${".".repeat(1 + (((Math.floor(t * 3) % 3) + 3) % 3))}`;
    if (coreS.textContent !== s) coreS.textContent = s;
    core.style.boxShadow = glow > 0.01 ? `0 0 ${60 * glow}px ${10 * glow}px rgba(157,178,255,${0.35 * glow})` : (t >= DONE ? "0 0 0 3px rgba(45,212,191,.7)" : "");
  });

  /* 장면 2 (9~19초): 막대가 시각마다 차오르고, 가장 붐빌 때를 짚은 뒤 성적 */
  inn($("chart"), 9.3, { dy: 20 });
  const bars = [...$("bars").children];
  bars.forEach((bd, k) => {
    const i = bd.querySelector("i"), u = bd.querySelector("u"), h = +bd.dataset.h, t0 = 9.9 + k * 0.28;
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
    inn(call, 12.9, { dy: 10, s: 0.9, b: 0 });
    const pi = pkb.querySelector("i");
    FN.push((t) => { const r = win(t, 12.9, 19, 0.3); pi.style.boxShadow = r > 0.01 ? `0 0 0 ${3 * r}px #fff, 0 0 ${26 * r}px ${4 * r}px rgba(244,114,182,.6)` : ""; });
  } else base(call, { o: 0 });
  ["m1", "m2", "m3"].forEach((id, i) => inn($(id), 14.0 + i * 0.9, { dx: 30, dy: 0 }));

  /* 장면 3 (19~27초): 사장님 시간표, 마우스가 「할인 켜기」를 누름 */
  inn($("o3"), 19.3, { dy: 24 });
  [...$("oT").children].forEach((r, j) => inn(r, 19.9 + j * 0.35, { dy: 10, b: 0 }));
  inn($("s3a"), 20.4, { dx: 30, dy: 0 });
  const oB = $("oB"), onTxt = oB.textContent;
  FN.push((t) => {
    const on = t >= 23.0;
    oB.classList.toggle("done", on);
    const s = on ? (oB.dataset.done || "할인 켜짐") : onTxt;
    if (oB.textContent !== s) oB.textContent = s;
    oB.style.transform = `scale(${1 - 0.05 * Math.sin(Math.PI * P(t, 22.85, 0.3))})`;
  });
  inn($("s3b"), 23.5, { dx: 30, dy: 0 });
  inn($("prev"), 24.3, { dy: 12, s: 0.96 });

  /* 장면 4 (27~39초) 반전, 실제 을지로3가 지도 위: ① 한 가게만 알려 주면 큰길 손님이 한 집으로 몰려 가게 앞 대기 줄 ② 빈자리만큼 나눠 알려 주면 세 집에 나뉘어 모두 앉음
     손님은 큰길(붐빔 띠) 위 사람 모양, 떠나면 큰길에서 빠지고 역 앞을 지나 실제 골목길(오픈스트리트맵 길 위 걷는 길)을 따라 걸어감 */
  inn($("map"), 27.3, { dy: 24 });
  inn($("ph1"), 27.9, { dx: -20, dy: 0, b: 0 });
  base($("ph2"), { o: 0, x: -20 }); T($("ph2"), 33.0, 0.45, { o: 1, x: 0 });
  T($("ph1"), 32.6, 0.35, { o: 0 });
  base($("noti"), { o: 0, y: -20 }); T($("noti"), 33.1, 0.5, { o: 1, y: 0 }); T($("noti"), 37.0, 0.5, { o: 0, y: -20 });
  base($("mnote"), { o: 0 });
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
    const one = Array.from({ length: N }, (_, j) => { const q = j - jamN; return Object.assign(mk(pick(j), jamK, 28.2 + j * 0.16, q >= 0 ? 9 + q * 6.5 : 0), { q: q >= 0, cell: q >= 0 ? null : seatsOf(jamK)[j] }); });
    const T1 = Math.max(...one.map((g) => g.t0 + g.dur));
    // ② 줄 선 손님이 알림을 받고 옆 골목 두 집으로 걸어가 바로 앉음, 큰길 손님도 더 빠짐(한 번에 이어지는 이야기, 사람 수가 맞음)
    const others = shopsEl.map((_, k) => k).filter((k) => k !== jamK), cnt = shopsEl.map(() => 0);
    const mk2 = (c, pts, k, t0) => { const L = lenOf(pts), end = L[L.length - 1]; return { c, k, t0, pts, L, end, dur: 0.5 + end / 150, cell: seatsOf(k)[cnt[k]++] }; };
    const two = [];
    one.filter((g) => g.q).forEach((g, i) => {
      let idx = 1; while (idx < g.L.length - 1 && g.L[idx] < g.end) idx++;
      const back = g.pts.slice(1, idx).reverse(), k = others[i % others.length];
      g.mv = two.length; two.push(mk2(g.c, [at(g.pts, g.L, g.end), ...back, ...MAP.paths[k]], k, 33.5 + i * 0.25));
    });
    const T2 = 33.5;
    [0, 0, 0, 1].forEach((o, n) => { const k = others[o % others.length], c = pick(N + n); two.push(mk2(c, route(c, k), k, 34.0 + n * 0.3)); });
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
      if (t < 26 || t > 40) return;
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
      pins.forEach((pn, k) => { pn.classList.toggle("jam", k === jamK && jam); const bt = pn.querySelector(".bt"); const s = `${got[k]}/${seatsOf(k).length}`; if (bt.textContent !== s) bt.textContent = s; });
    });
  }

  /* 장면 5 (39~49초): 손님 질문 → 사장님 앱에 한국어로 → AI 추천 답변 누름 → 손님 앱에 영어로 */
  inn($("q1"), 39.3, { dy: 24 }); inn($("q2"), 39.5, { dy: 24 });
  inn($("ar"), 39.9, { dy: 10, b: 0 });
  inn($("b1"), 40.1, { dy: 10, b: 0 });
  inn($("oq"), 41.4, { dy: 10, b: 0 });
  inn($("aiR"), 42, { dy: 10, b: 0 });
  inn($("b2"), 44.4, { dy: 10, b: 0 });
  inn($("sec"), 44.6, { s: 0.8, dy: 0, b: 0 });
  inn($("b3"), 45.4, { dy: 10, b: 0 });
  inn($("oo"), 46.3, { dy: 10, b: 0 });
  inn($("b4"), 47, { dy: 10, b: 0 });
  const r1 = $("r1");
  FN.push((t) => {
    fly($("kq"), pos($("b1"), t), pos($("oq"), t), t, 40.6, 0.9, 80);
    fly($("ka"), pos(r1, t), pos($("b2"), t), t, 43.6, 0.9, 80);
    r1.classList.toggle("pick", t >= 43.45 && t < 49);
  });

  /* 장면 6 (49~58초): 예보와 실제 막대, 빈자리·막차, 일일 보고서, 둘러보기 단추 */
  inn($("city"), 49.3, { dy: 20 });
  [...$("vs").children].forEach((row, k) => {
    row.querySelectorAll(".bx").forEach((bx, j) => {
      const i = bx.querySelector("i"), em = bx.querySelector("em"), w = +bx.dataset.w, t0 = 49.9 + k * 0.3 + j * 0.12;
      FN.push((t) => { const v = w * eo(P(t, t0, 0.7)); i.style.width = `${v}%`; em.style.left = `calc(${v}% + 10px)`; em.style.opacity = P(t, t0 + 0.4, 0.3); });
    });
  });
  inn($("t1"), 51.3, { dy: 10, b: 0 }); inn($("t2"), 51.6, { dy: 10, b: 0 });
  inn($("rep"), 52.2, { dx: 30, dy: 0 });
  [...$("rL").children].forEach((li, j) => inn(li, 52.8 + j * 0.4, { dy: 8, b: 0 }));

  /* 장면 7 (58~65초): 5년 매출·비용 막대가 자라고, 돈 내는 곳 둘·서울시 목표, 둘러보기 단추 */
  inn($("b7c"), 58.3, { dy: 20 });
  [...$("b7y").querySelectorAll(".yr > i")].forEach((bar, k) => {
    const h = +bar.dataset.h, t0 = 58.8 + Math.floor(k / 2) * 0.22 + (k % 2) * 0.08, em = bar.querySelector("em");
    FN.push((t) => { bar.style.height = `${h * eo(P(t, t0, 0.7))}%`; em.style.opacity = P(t, t0 + 0.4, 0.3); });
  });
  inn($("b7t"), 60.2, { dy: 8, b: 0 });
  inn($("b7a"), 59.4, { dx: 30, dy: 0 }); inn($("b7b"), 59.9, { dx: 30, dy: 0 }); inn($("b7d"), 60.4, { dx: 30, dy: 0 });
  inn($("goS"), 61.4, { s: 0.9, dy: 0, b: 0 });

  /* 마우스(장면 3·5): 갈 곳을 시각마다 적고, 누를 때 고리 */
  const MV = [[21.5, 0, [1010, 700]], [21.7, 1.0, oB], [42.2, 0, [660, 700]], [42.4, 1.0, r1]], CK = [22.9, 43.4], SHOW = [[21.4, 24.0], [42.1, 44.2]];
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
  const r = clamp((t - T0) / LEN) * 100;
  kn.style.left = `${r}%`; thinb.style.width = `${r}%`;
  const ch = chAt(t), sec = Math.floor(t);
  if (sec !== lastSec || ch !== lastCh) {
    lastSec = sec; lastCh = ch;
    ptime.innerHTML = `${fmt(t - T0)} / ${fmt(LEN)}<b>· ${esc(CH[ch][1])}</b>`;
    seekEl.setAttribute("aria-valuenow", String(Math.floor(t - T0))); seekEl.setAttribute("aria-valuetext", `${fmt(t - T0)}, ${CH[ch][1]} 장면`);
  }
}
let t = T0, last = performance.now(), playing = false, raf = 0;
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
  if (seen) { t = Math.min(END, t + Math.min(60, now - last) / 1000); render(t); if (t >= END) { setPlay(false); return; } }
  last = now; raf = requestAnimationFrame(frame);
}
const setPlay = (p) => { playing = p; paintPlay(); wake(); last = performance.now(); if (p && !raf) raf = requestAnimationFrame(frame); };
function seek(to, play = playing) { t = clamp(to, T0, END); render(t); setPlay(play && t < END); }
const toggle = () => { if (t >= END) seek(T0, true); else setPlay(!playing); };
playB.onclick = toggle;
$("back").onclick = () => seek(t - 5, playing || t >= END);
const ratioAt = (e) => { const r = seekEl.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
const scrub = (e) => { t = T0 + clamp(ratioAt(e)) * LEN; render(t); };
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
  if (d != null) seek(t + d); else if (e.key === "Home") seek(T0); else if (e.key === "End") seek(END); else if (e.key === " " || e.key === "Enter") toggle(); else return;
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
new IntersectionObserver((es) => { vis = es[0].isIntersecting; }, { threshold: 0.25 }).observe(box);
// 크게 보기: 화면 전체에 띄움(발표 때), Esc로 돌아옴
const setFull = (on) => {
  full = on; box.classList.toggle("full", on);
  document.documentElement.style.overflow = on ? "hidden" : "";
  fit(); (on ? $("close") : $("full")).focus();
};
$("full").onclick = () => { setFull(true); if (t >= END) seek(T0, true); else setPlay(true); };
$("close").onclick = () => setFull(false);
addEventListener("keydown", (e) => { if (full && e.key === "Escape") setFull(false); });

/* ---------- 시작 ---------- */
const [d, v] = await Promise.all([getJson("/api/live"), getJson("/verify.json")]);
try { picture(d); } catch (x) { console.error(x); }
try { proof(v); } catch (x) { console.error(x); }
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
try { build(); } catch (x) { console.error(x); }
st.classList.add("ready");
window.__render = (x) => { t = x; render(x); paintPlay(); };   // 시험용: 원하는 시각의 모습
// ?s=0~6: 그 장면이 다 그려진 때에서 멈춤(0은 해결하려는 문제), ?t=초: 그 시각에서 멈춤(장면 1 시작이 0초, 장면 0은 음수), 그림 찍기·발표용
const q = new URLSearchParams(location.search), qs0 = q.get("s"), qs = +qs0, qt = q.get("t");
if (qs0 != null && qs0 !== "" && qs >= 0 && qs < CH.length) seek((CH[qs + 1] ? CH[qs + 1][0] : END) - 0.6, false);
else if (qt != null && qt !== "" && Number.isFinite(+qt)) seek(+qt, false);
else { render(T0); setPlay(true); }
paintPlay(); wake(3500);
