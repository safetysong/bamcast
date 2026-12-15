// 서비스 첫 화면(start.html). 12/15 15시 18분 기획자 지시로 다시 만듦
// 고용24 일터 미리보기 소개와 같은 방식: 물체마다 「언제 어디로」를 적어 두고 시각 t의 모습을 계산해 그림,
// 화면 안에서 일이 차례로 일어나고(자료가 AI로 날아가 앉음, 막대가 차오름, 마우스가 단추를 누름, 손님 점이 골목 빈자리로 감), 아래에 영상 조작 줄(재생·멈춤, 5초 뒤로, 장면 이름, 장면마다 나뉜 위치 막대, 크게 보기)
// 이야기는 시간 순서: 낮 12시 데이터 읽기 → 예보 → 사장님 할인 → 밤 9시 40분 손님 골목으로 → 묻고 자리 잡기 → 아침 7시 서울시 보고서
// 숫자는 손으로 쓰지 않음: 기본 판 스냅샷(GET /api/live, 9월 11일 밤 다시 보기)과 verify.json(score.js와 같은 말)
// 폰(640 아래)은 무대를 숨기고 멈춘 칸(.pflow)을 보임, 같은 숫자를 data-k로 함께 채움
import { esc, store, api, level } from "./ui.js";
import { freeSeats, nextHour } from "./course.js";
import * as SC from "./score.js";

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
  $("callT").textContent = `${hrT(fc.h[pk])} 붐빔 ${sign(vals[pk])}`;
  all("mini").forEach((el) => { el.innerHTML = vals.map((v) => `<i class="l${level(v).lv}" style="height:${Math.max(6, Math.round((Math.max(v, 0) / mx) * 100))}%"></i>`).join(""); });
  all("hrs").forEach((el) => { el.innerHTML = fc.h.map((h) => `<span>${h}</span>`).join(""); });

  // 빈자리 있는 골목 가게
  OPEN = (d.shops || []).filter((x) => x.status !== "만석").map((x) => ({ x, f: freeSeats(d, x) })).filter((o) => o.f > 0);
  const seats = OPEN.reduce((t, o) => t + o.f, 0);

  // 장면 3 사장님 폰: 낮 12시 예보를 같은 붐빔끼리 묶은 시간표, 가게 할인 시각은 따로 한 줄(사장님 화면 ttRows와 같은 규칙)
  const shop = OPEN[0] && OPEN[0].x;
  if (shop && Array.isArray(fc.n)) {
    const on = (h) => (shop.hours || []).includes(h), rows = [];
    fc.h.forEach((h, j) => {
      const lv = fc.n[j] == null ? 2 : level(fc.n[j]).lv, last = rows[rows.length - 1];
      if (last && last.on === on(h) && (last.lv === lv || last.on)) { last.hs.push(h); last.lv = Math.max(last.lv, lv); }
      else rows.push({ lv, on: on(h), hs: [h] });
    });
    const W = { 1: "한산해요", 2: "평소만큼", 3: "붐벼요", 4: "많이 붐벼요" }, DO = { 1: "재료·일손 줄여도 돼요", 2: "재료·일손 평소대로", 3: "재료 넉넉히", 4: "재료 넉넉히, 일손 한 명 더" };
    $("oK").textContent = `낮 12시 AI 예보 · ${shop.name}`;
    $("oT").innerHTML = rows.slice(0, 3).map((r) => `<div class="o${r.on ? " on2" : ""}"><b>${esc(hrsT(r.hs))} · ${r.on ? "한가한 때" : W[r.lv]}</b><span>${r.on ? "할인으로 손님 모으기" : DO[r.lv]}</span></div>`).join("");
    if (shop.hours && shop.hours.length) {
      $("oB").textContent = `${hrT(shop.hours[0])}부터 할인 켜기`;
      $("oB").dataset.done = `할인 켜짐 · ${hrT(shop.hours[0])}부터`;
      $("s3bK").textContent = `할인 켜짐 · ${hrT(shop.hours[0])}부터`;
      $("pvN").textContent = shop.name;
      $("pvC").textContent = shop.offer ? `1인 ${won(shop.offer)} 할인 · ${hrT(shop.hours[0])}부터` : `${hrT(shop.hours[0])}부터 할인`;
    }
  }

  // 장면 4 손님 폰: 다음 시각 예보와 빈자리 있는 골목 가게 둘, 골목 그림은 빈자리 많은 셋
  const nx = nextHour(fc, d.clock), i = fc.h.indexOf(nx), p = i >= 0 ? (fc.r?.[i] ?? fc.n?.[i]) : null;
  if (p != null) {
    $("gH").textContent = `${hrT(nx)} 큰길이 ${level(p).lv >= 3 ? "붐벼요" : "평소 수준이에요"}(평소보다 ${sign(p)}), 골목 가게로 가요`;
    $("roadT").textContent = `${hrT(nx)} ${level(p).lv >= 3 ? "붐빔" : "평소 수준"} ${sign(p)}`;
  }
  $("gC").innerHTML = OPEN.slice(0, 2).map((o) => `<div class="crd o"><b>${esc(o.x.name)}</b><span>빈자리 ${o.f}석 · 걸어서 ${o.x.walk}분</span>${o.x.offer ? `<span class="cp">1인 ${won(o.x.offer)} 할인</span>` : ""}</div>`).join("");
  const three = OPEN.slice(0, 3);
  $("mapS").innerHTML = three.map((o) => `<div class="shp"><b>${esc(o.x.name)}</b><div class="seat">${'<i></i>'.repeat(Math.min(o.f, 8))}</div><span><em>0명</em> / 빈자리 ${o.f}석</span></div>`).join("");

  // 장면 5 잇기: 가게 이름·빈자리·다음 붐빔 예보
  const qShop = OPEN.find((o) => o.f >= 4) || OPEN[0];
  if (qShop) { $("qS").textContent = `빈자리 ${qShop.f}석`; $("qN").textContent = qShop.x.name; }
  const busy = fc.h.map((h, k) => ({ h, v: fc.r?.[k] ?? fc.n?.[k] })).find((x) => x.h !== nx && fc.h.indexOf(x.h) > i && x.v != null && x.v > 10);
  if (busy) $("qA").innerHTML = `${esc(hrT(busy.h))} 전에 오시면 안 기다려요<small>AI 예보 ${esc(hrT(busy.h))} 평소보다 ${esc(sign(busy.v))}</small>`;

  // 장면 6 서울시: 같은 밤 AI 예보와 실제(서울 생활인구), 골목 빈자리 합, 막차, 아침 보고서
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
  const busyL = (v) => v != null && level(v).lv >= 3;
  const pred = fc.h.filter((h, k) => busyL(fc.r?.[k] ?? fc.n?.[k])), hits = pred.filter((h) => busyL(fc.a?.[fc.h.indexOf(h)]));
  const lines = [];
  const av = fc.h.map((h, k) => fc.a?.[k] ?? -1e9), apk = av.indexOf(Math.max(...av));
  if (fc.a?.[pk] != null) lines.push(apk === pk ? `<b>가장 붐빌 시각 ${esc(hrT(fc.h[pk]))}, 맞힘</b><span>예보 ${esc(sign(vals[pk]))}, 실제 ${esc(sign(fc.a[pk]))}</span>` : `<b>${esc(hrT(fc.h[pk]))} 붐빔 예보</b><span>예보 ${esc(sign(vals[pk]))}, 실제 ${esc(sign(fc.a[pk]))}</span>`);
  if (pred.length && hits.length === pred.length) lines.push(`<b>「붐빔」 예보한 ${pred.length}시간 모두 실제로 붐빔</b><span>서울 생활인구로 확인</span>`);
  if (OPEN.length) lines.push(`<b>골목 가게 빈자리 ${seats}석</b><span>${OPEN.length}곳이 손님 앱에 알림</span>`);
  $("rL").innerHTML = lines.map((x) => `<li class="o">${x}</li>`).join("");
}

function proof(v) {
  const e = SC.pick(v);
  if (!e || !e.ai) return;
  const n1 = SC.nOf(SC.hit(e.ai));
  $("n1").innerHTML = `${esc(n1)}<small>맞음</small>`;
  if (e.지속성) $("n1s").textContent = `${SC.BASE} ${SC.nOf(SC.hit(e.지속성))}`;
  if (e.지속성) $("n2").textContent = SC.part(e.ai.오보, e.지속성.오보);
  $("n3").textContent = SC.pct(e.ai.인원정확도);
  all("n1").forEach((el) => { el.textContent = `${n1} 맞음`; });
  if (e.지속성) all("n1s").forEach((el) => { el.textContent = `${SC.BASE} ${SC.nOf(SC.hit(e.지속성))}`; });
  all("n3").forEach((el) => { el.textContent = SC.pct(e.ai.인원정확도); });
}

/* ---------- 사장님 화면 열기(시연 방을 새로 열고 첫 가게 열쇠로 들어감) ---------- */
async function openOwner() {
  const t = $("ownerTxt"), err = $("err"), was = t ? t.textContent : "";
  if (t) t.textContent = "가게 여는 중";
  err.hidden = true;
  const r = await api("room", {});
  if (!r.ok || !r.data.room) { if (t) t.textContent = was; err.textContent = r.data.error || "가게를 못 열었어요, 다시 눌러 주세요"; err.hidden = false; return; }
  store.set("demo." + r.data.room, { keys: r.data.keys, admin: r.data.admin, at: Date.now() });
  const recent = (store.get("demo.list") || []).filter((x) => Date.now() - x.at < 24 * 3600e3);
  store.set("demo.list", [{ room: r.data.room, at: Date.now() }, ...recent].slice(0, 5));
  const [id, k] = Object.entries(r.data.keys)[0];
  location.href = `/shop?r=${r.data.room}&s=${encodeURIComponent(id)}&k=${encodeURIComponent(k)}`;
}
let opening = false;
document.addEventListener("click", async (e) => {
  const b = e.target.closest('[data-act="owner"]');
  if (!b) return;
  e.preventDefault();
  if (opening) return;
  opening = true;
  try { await openOwner(); } finally { opening = false; }
});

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

const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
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

// 장면: [시작 초, 이름, 무대 제목, 이야기 속 시각, 밤이면 1]
const CH = [
  [0, "데이터 읽기", "AI가 서울시 데이터 110달 치를 읽어요", "낮 12:00", 0],
  [9, "오늘 밤 예보", "오늘 밤 붐빌 시간을 미리 알려요", "낮 12:00", 0],
  [19, "사장님 할인", "사장님은 예보를 보고 한가한 시간에만 할인해요", "낮 12:10", 0],
  [27, "손님 골목으로", "붐비기 전에 손님을 골목 빈자리로 나눠 보내요", "밤 9:40", 1],
  [37, "묻고 자리 잡기", "외국인 손님도 가게에 묻고 자리를 잡아요", "밤 9:50", 1],
  [47, "서울시 보고", "서울시는 예보와 실제를 아침 보고서로 받아요", "아침 7:00", 0],
];
const END = 56;
const STARTS = CH.map((c) => c[0]);
const chAt = (t) => { let i = 0; for (let k = 0; k < STARTS.length; k++) if (t >= STARTS[k]) i = k; return i; };

function build() {
  // 장면 묶음: 앞 장면이 지며 다음 장면이 켜짐
  CH.forEach((c, i) => {
    const g = $("g" + (i + 1)), s = c[0], e = CH[i + 1] ? CH[i + 1][0] : END;
    base(g, { o: i === 0 ? 1 : 0 });
    if (i > 0) T(g, s, 0.45, { o: 1 });
    if (i < CH.length - 1) T(g, e - 0.4, 0.4, { o: 0 });
  });
  // 장면 제목·시각: 장면 처음에 살짝 올라오며 켜짐
  const capK = $("capK"), capH = $("capH"), cap = $("cap"), clk = $("clk"), clkT = $("clkT");
  FN.push((t) => {
    const i = chAt(t), s = CH[i][0], e = CH[i + 1] ? CH[i + 1][0] : 1e9;
    const k = i === 0 && t < 0.5 ? 1 : Math.min(P(t, s, 0.45), 1 - P(t, e - 0.35, 0.35));
    cap.style.opacity = k; cap.style.transform = `translateY(${(1 - eo(k)) * 14}px)`;
    const kk = `${i + 1} · ${CH[i][1]}`;
    if (capK.textContent !== kk) { capK.textContent = kk; capH.textContent = CH[i][2]; }
    if (clkT.textContent !== CH[i][3]) { clkT.textContent = CH[i][3]; clk.classList.toggle("nt", !!CH[i][4]); }
  });

  const exm = document.querySelector(".exm");
  if (exm) FN.push((t) => { exm.style.opacity = win(t, 19, 47, 0.4); });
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
    const s = t >= DONE ? "오늘 밤 예보를 만들었어요 ✓" : `서울시 데이터를 읽는 중${".".repeat(1 + (Math.floor(t * 3) % 3))}`;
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

  /* 장면 4 (27~37초): 손님 폰에 알림, 큰길 손님 점이 골목 빈자리 비율대로 나뉘어 감 */
  inn($("g4p"), 27.3, { dy: 24 });
  inn($("map"), 27.6, { dx: 30, dy: 0 });
  base($("noti"), { o: 0, y: -24 }); T($("noti"), 28.1, 0.5, { o: 1, y: 0 });
  [...$("gC").children].forEach((c, j) => inn(c, 28.8 + j * 0.4, { dy: 12, b: 0 }));
  inn($("mnote"), 33.8, { dy: 10, b: 0 });
  const map = $("map"), dotL = $("dotL");
  const mpos = (el) => { let x = 0, y = 0, e = el; while (e && e !== map) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return [x + el.offsetWidth / 2, y + el.offsetHeight / 2]; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const crowd = Array.from({ length: 34 }, () => ({ x: 40 + rnd() * 690, y: 70 + rnd() * 44, p: rnd() * 6.28 }));
  // 빈자리 비율대로(모든 가게 같은 비율, 절반): 채운 비율이 가장 낮은 가게부터 한 명씩
  const shopsEl = [...$("mapS").children], cnt = shopsEl.map(() => 0);
  const want = shopsEl.map((s) => Math.round(s.querySelectorAll(".seat i").length / 2));
  const guests = [];
  for (let n = want.reduce((a, b) => a + b, 0); n > 0; n--) {
    let best = -1, br = 9;
    shopsEl.forEach((s, k) => { const r = cnt[k] / Math.max(1, want[k]); if (cnt[k] < want[k] && r < br) { br = r; best = k; } });
    if (best < 0) break;
    const cell = shopsEl[best].querySelectorAll(".seat i")[cnt[best]];
    guests.push({ k: best, cell, from: [60 + rnd() * 650, 72 + rnd() * 40], t0: 29.6 + guests.length * 0.34 });
    cnt[best]++;
  }
  dotL.innerHTML = crowd.map(() => "<i></i>").join("") + guests.map(() => '<i class="gs"></i>').join("");
  const dEls = [...dotL.children], ems = shopsEl.map((s) => s.querySelector("em"));
  FN.push((t) => {
    if (t < 26 || t > 38) return;
    crowd.forEach((c, j) => { dEls[j].style.transform = `translate(${c.x + 7 * Math.sin(t * 1.4 + c.p)}px,${c.y + 3 * Math.cos(t * 1.1 + c.p)}px)`; });
    const got = shopsEl.map(() => 0);
    guests.forEach((g, j) => {
      const el = dEls[crowd.length + j], to = mpos(g.cell), u = P(t, g.t0, 1.3), e = eio(u);
      const x = g.from[0] + (to[0] - g.from[0]) * e, y = g.from[1] + (to[1] - g.from[1]) * e + 30 * Math.sin(Math.PI * u);
      el.style.transform = `translate(${x}px,${y}px)`;
      el.style.opacity = t < g.t0 - 0.4 ? 0 : u >= 1 ? 0 : P(t, g.t0 - 0.4, 0.3);
      const inn2 = t >= g.t0 + 1.25; g.cell.classList.toggle("in", inn2); if (inn2) got[g.k]++;
    });
    ems.forEach((em, k) => { const s = `${got[k]}명`; if (em && em.textContent !== s) em.textContent = s; });
  });

  /* 장면 5 (37~47초): 손님 질문 → 사장님 폰에 한국어로 → AI 추천 답 누름 → 손님 폰에 영어로 */
  inn($("q1"), 37.3, { dy: 24 }); inn($("q2"), 37.5, { dy: 24 });
  inn($("ar"), 37.9, { dy: 10, b: 0 });
  inn($("b1"), 38.1, { dy: 10, b: 0 });
  inn($("oq"), 39.4, { dy: 10, b: 0 });
  inn($("aiR"), 40.0, { dy: 10, b: 0 });
  inn($("b2"), 42.4, { dy: 10, b: 0 });
  inn($("sec"), 42.6, { s: 0.8, dy: 0, b: 0 });
  inn($("b3"), 43.4, { dy: 10, b: 0 });
  inn($("oo"), 44.3, { dy: 10, b: 0 });
  inn($("b4"), 45.0, { dy: 10, b: 0 });
  const r1 = $("r1");
  FN.push((t) => {
    fly($("kq"), pos($("b1"), t), pos($("oq"), t), t, 38.6, 0.9, 80);
    fly($("ka"), pos(r1, t), pos($("b2"), t), t, 41.6, 0.9, 80);
    r1.classList.toggle("pick", t >= 41.45 && t < 47);
  });

  /* 장면 6 (47~56초): 예보와 실제 막대, 빈자리·막차, 아침 보고서, 둘러보기 단추 */
  inn($("city"), 47.3, { dy: 20 });
  [...$("vs").children].forEach((row, k) => {
    row.querySelectorAll(".bx").forEach((bx, j) => {
      const i = bx.querySelector("i"), em = bx.querySelector("em"), w = +bx.dataset.w, t0 = 47.9 + k * 0.3 + j * 0.12;
      FN.push((t) => { const v = w * eo(P(t, t0, 0.7)); i.style.width = `${v}%`; em.style.left = `calc(${v}% + 10px)`; em.style.opacity = P(t, t0 + 0.4, 0.3); });
    });
  });
  inn($("t1"), 49.3, { dy: 10, b: 0 }); inn($("t2"), 49.6, { dy: 10, b: 0 });
  inn($("rep"), 50.2, { dx: 30, dy: 0 });
  [...$("rL").children].forEach((li, j) => inn(li, 50.8 + j * 0.4, { dy: 8, b: 0 }));
  inn($("goS"), 52.4, { s: 0.9, dy: 0, b: 0 });

  /* 마우스(장면 3·5): 갈 곳을 시각마다 적고, 누를 때 고리 */
  const MV = [[21.5, 0, [1010, 700]], [21.7, 1.0, oB], [40.2, 0, [660, 700]], [40.4, 1.0, r1]], CK = [22.9, 41.4], SHOW = [[21.4, 24.0], [40.1, 42.2]];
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
const fmt = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
let lastSec = -1, lastCh = -1;
function render(t) {
  for (const [el, rec] of TW) draw(el, state(rec, t));
  for (const f of FN) f(t);
  STARTS.forEach((s, i) => { const e = STARTS[i + 1] ?? END; fills[i].style.width = `${clamp((t - s) / (e - s)) * 100}%`; });
  const r = clamp(t / END) * 100;
  kn.style.left = `${r}%`; thinb.style.width = `${r}%`;
  const ch = chAt(t), sec = Math.floor(t);
  if (sec !== lastSec || ch !== lastCh) {
    lastSec = sec; lastCh = ch;
    ptime.innerHTML = `${fmt(t)} / ${fmt(END)}<b>· ${esc(CH[ch][1])}</b>`;
    seekEl.setAttribute("aria-valuenow", String(sec)); seekEl.setAttribute("aria-valuetext", `${fmt(t)}, ${CH[ch][1]} 장면`);
  }
}
let t = 0, last = performance.now(), playing = false, raf = 0;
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
function seek(to, play = playing) { t = clamp(to, 0, END); render(t); setPlay(play && t < END); }
const toggle = () => { if (t >= END) seek(0, true); else setPlay(!playing); };
playB.onclick = toggle;
$("back").onclick = () => seek(t - 5, playing || t >= END);
const ratioAt = (e) => { const r = seekEl.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
const scrub = (e) => { t = clamp(ratioAt(e)) * END; render(t); };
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
  if (d != null) seek(t + d); else if (e.key === "Home") seek(0); else if (e.key === "End") seek(END); else if (e.key === " " || e.key === "Enter") toggle(); else return;
  e.preventDefault();
});
// 영상 틀을 누르면 재생·멈춤(조작 줄과 끝 장면 단추는 빼고)
box.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") wake(); });
box.addEventListener("pointerleave", () => { if (playing && !dragging) wake(700); });
box.addEventListener("click", (e) => {
  const path = e.composedPath();
  if (path.includes(pl) || path.includes($("goS"))) return;
  toggle();
});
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
$("full").onclick = () => { setFull(true); if (t >= END) seek(0, true); else setPlay(true); };
$("close").onclick = () => setFull(false);
addEventListener("keydown", (e) => { if (full && e.key === "Escape") setFull(false); });

/* ---------- 시작 ---------- */
const [d, v] = await Promise.all([getJson("/api/live"), getJson("/verify.json")]);
try { picture(d); } catch (x) { console.error(x); }
try { proof(v); } catch (x) { console.error(x); }
try { build(); } catch (x) { console.error(x); }
st.classList.add("ready");
window.__render = (x) => { t = x; render(x); paintPlay(); };   // 시험용: 원하는 시각의 모습
// ?s=1~6: 그 장면이 다 그려진 때에서 멈춤, ?t=초: 그 시각에서 멈춤(그림 찍기·발표용), 움직임을 줄인 기기는 끝 장면 앞에서 멈춘 채로
const q = new URLSearchParams(location.search), qs = +q.get("s"), qt = q.get("t");
if (qs >= 1 && qs <= CH.length) seek((CH[qs] ? CH[qs][0] : END) - 0.6, false);
else if (qt != null && qt !== "" && Number.isFinite(+qt)) seek(+qt, false);
else if (RM) seek(54, false);
else { render(0); setPlay(true); }
paintPlay(); wake(3500);
