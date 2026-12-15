// 서비스 첫 화면(start.html, 12/15 기획자 지시): 일터 미리보기처럼 1280×720 무대를 줄여 넣고 장면 넷(예보 → 나눠 보내기 → 잇기 → 근거)을 7초씩 넘김
// 숫자는 손으로 쓰지 않음: 막대·손님·사장님·서울시 칸은 기본 판 스냅샷(GET /api/live, 9월 11일 밤 다시 보기), 성적은 verify.json(score.js와 같은 말)
// 폰(640 아래)은 무대가 너무 작아져 무대를 숨기고 멈춘 네 칸(.pflow)을 보임, 같은 숫자를 data-k로 함께 채움
// 사장님 화면은 가게 열쇠가 있어야 열려서, 누르면 시연 방을 새로 열고 첫 가게 열쇠로 들어감(진행판과 같은 방 열기, 열쇠는 이 기기에만)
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

// ---------- 무대 크기·장면 넘김 ----------
const st = $("st"), box = $("box");
const fit = () => { st.style.transform = `scale(${box.clientWidth / 1280})`; };
const ro = new ResizeObserver(fit);
ro.observe(box); fit();

const ORDER = [2, 3, 4, 1], DUR = 7000, btns = [...document.querySelectorAll(".bar [data-s]")];
let s = 2, t0 = performance.now(), paused = false, pausedAt = 0;
function show(n) {
  s = n; t0 = performance.now(); st.dataset.s = n;
  document.querySelectorAll(".sc").forEach((x) => x.classList.remove("on"));
  const cur = document.querySelector(".sc" + n);
  requestAnimationFrame(() => requestAnimationFrame(() => cur.classList.add("on")));
  const at = ORDER.indexOf(n);
  btns.forEach((b, i) => { b.classList.toggle("cur", i === at); b.classList.toggle("done", i < at); b.querySelector("b").style.width = i < at ? "100%" : "0"; });
}
function tick(now) {
  // 폰에서 무대를 숨기면 넘기지 않음(보이지 않는 무대를 계속 그리지 않게)
  if (!paused && box.offsetParent) {
    const at = ORDER.indexOf(s), p = Math.min(1, (now - t0) / DUR);
    btns[at].querySelector("b").style.width = (p * 100).toFixed(1) + "%";
    if (p >= 1) show(ORDER[(at + 1) % ORDER.length]);
  } else if (!paused) t0 = now;
  requestAnimationFrame(tick);
}
btns.forEach((b) => b.addEventListener("click", () => show(+b.dataset.s)));
const PLAY = '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M4 2l12 7-12 7z"/></svg>';
const PAUSE = '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><rect x="3" y="2" width="4" height="14" rx="1"/><rect x="11" y="2" width="4" height="14" rx="1"/></svg>';
function setPaused(v) {
  paused = v;
  if (paused) pausedAt = performance.now(); else t0 += performance.now() - pausedAt;
  $("pp").setAttribute("aria-label", paused ? "재생" : "멈춤");
  $("pp").innerHTML = paused ? PLAY : PAUSE;
}
$("pp").addEventListener("click", () => setPaused(!paused));
// ?s=1~4: 그 장면에서 멈춤(발표·그림 찍기용), 움직임을 줄인 기기는 처음부터 멈춤
const q = new URLSearchParams(location.search), qs = +q.get("s");
if (qs >= 1 && qs <= 4) { show(ORDER[qs - 1]); setPaused(true); }
else { show(ORDER[0]); if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true); }
requestAnimationFrame(tick);

// ---------- 기본 판 자료로 채우기 ----------
function picture(d) {
  const fc = d && d.fc;
  if (!fc || !Array.isArray(fc.h)) return;
  const vals = fc.h.map((h, k) => fc.r?.[k] ?? fc.n?.[k] ?? 0), mx = Math.max(...vals, 10);
  const pk = vals.indexOf(Math.max(...vals));
  const dw = DOW[new Date(fc.night + "T00:00:00Z").getUTCDay()];
  // 장면 1 예보 막대(밤에 다시 올린 예보), 폰 칸 작은 막대
  $("cT").textContent = `${md(fc.night)}(${dw}) 밤 ${d.area || "종로·을지로"}`;
  $("bars").innerHTML = fc.h.map((h, k) => `<div class="l${level(vals[k]).lv}${k === pk ? " pk" : ""}" style="--h:${Math.max(4, Math.round((Math.max(vals[k], 0) / mx) * 88))}%;--d:${(0.3 + k * 0.08).toFixed(2)}s"><u>${esc(sign(vals[k]))}</u><i></i><s>${h}시</s></div>`).join("");
  all("mini").forEach((el) => { el.innerHTML = vals.map((v) => `<i class="l${level(v).lv}" style="height:${Math.max(6, Math.round((Math.max(v, 0) / mx) * 100))}%"></i>`).join(""); });

  // 장면 2 손님 폰: 다음 시각 예보와 빈자리 있는 골목 가게 둘
  const nx = nextHour(fc, d.clock), i = fc.h.indexOf(nx), p = i >= 0 ? (fc.r?.[i] ?? fc.n?.[i]) : null;
  const open = (d.shops || []).filter((x) => x.status !== "만석").map((x) => ({ x, f: freeSeats(d, x) })).filter((o) => o.f > 0);
  if (p != null) {
    const lv = level(p);
    $("gH").innerHTML = `${esc(hrT(nx))} 큰길은 ${lv.lv >= 3 ? "붐벼요" : "평소 수준"}<br>골목 가게로 가요`;
    $("gP").textContent = `${hrT(nx)} 평소보다 ${sign(p)}`;
  }
  $("gK").textContent = `오늘 밤 ${d.area || "종로·을지로"}`;
  $("gC").innerHTML = open.slice(0, 2).map((o) => `<div class="crd"><b>${esc(o.x.name)}</b><span>빈자리 ${o.f}석 · 걸어서 ${o.x.walk}분</span>${o.x.offer ? `<span class="cp">1인 ${won(o.x.offer)} 할인</span>` : ""}</div>`).join("");

  // 장면 2 사장님 폰: 낮 12시 예보를 같은 붐빔끼리 묶은 시간표, 가게 할인 시각은 따로 한 줄(사장님 화면 ttRows와 같은 규칙)
  const shop = open[0] && open[0].x;
  if (shop && Array.isArray(fc.n)) {
    const on = (h) => (shop.hours || []).includes(h), rows = [];
    fc.h.forEach((h, j) => {
      const lv = fc.n[j] == null ? 2 : level(fc.n[j]).lv, last = rows[rows.length - 1];
      if (last && last.on === on(h) && (last.lv === lv || last.on)) { last.hs.push(h); last.lv = Math.max(last.lv, lv); }
      else rows.push({ lv, on: on(h), hs: [h] });
    });
    const W = { 1: "한산해요", 2: "평소만큼", 3: "붐벼요", 4: "많이 붐벼요" }, DO = { 1: "재료·일손 줄여도 돼요", 2: "재료·일손 평소대로", 3: "재료 넉넉히", 4: "재료 넉넉히, 일손 한 명 더" };
    $("oK").textContent = `낮 12시 AI 예보 · ${shop.name}`;
    $("oT").innerHTML = rows.slice(0, 3).map((r) => `<div${r.on ? ' class="on2"' : ""}><b>${esc(hrsT(r.hs))} · ${r.on ? "한가한 때" : W[r.lv]}</b><span>${r.on ? "할인으로 손님 모으기" : DO[r.lv]}</span></div>`).join("");
    if (shop.hours && shop.hours.length) $("oB").textContent = `${hrT(shop.hours[0])}부터 할인 켜기`;
  }

  // 장면 2 서울시 판: 같은 밤 AI 예보와 실제(서울 생활인구), 골목 빈자리 합, 막차
  const hs = fc.h.slice(1, 5);
  const amx = Math.max(...hs.map((h) => Math.abs(fc.a?.[fc.h.indexOf(h)] ?? 0)), 10);
  $("cK").textContent = `${d.area || "종로·을지로"} · AI 예보와 실제`;
  $("cR").innerHTML = hs.map((h) => {
    const k = fc.h.indexOf(h), r = fc.r?.[k] ?? fc.n?.[k], a = fc.a?.[k];
    if (a == null) return "";
    const lv = level(a).lv;
    return `<div><span>${esc(hrT(h))}</span><i class="c${lv}" style="width:${Math.max(4, Math.round((Math.max(a, 0) / amx) * 100))}%"></i><em>${r != null ? `예보 ${esc(sign(r))} · ` : ""}실제 ${esc(sign(a))}</em></div>`;
  }).join("");
  const seats = open.reduce((t, o) => t + o.f, 0);
  $("cS").innerHTML = `${seats}<small>석 · ${open.length}곳</small>`;
  const last = fc.last && fc.last.평일;
  if (last) { const [hh, mm] = String(last[0]).split(":").map(Number); $("cL").innerHTML = `${esc(hrT(hh))} <small>${mm}분</small>`; }

  // 장면 3 잇기: 가게 이름·빈자리·다음 붐빔 예보
  const qShop = open.find((o) => o.f >= 4) || open[0];
  if (qShop) {
    $("qS").textContent = `빈자리 ${qShop.f}석`;
    $("qN").textContent = qShop.x.name;
  }
  const busy = fc.h.map((h, k) => ({ h, v: fc.r?.[k] ?? fc.n?.[k] })).find((x) => x.h !== nx && fc.h.indexOf(x.h) > i && x.v != null && x.v > 10);
  if (busy) $("qA").innerHTML = `${esc(hrT(busy.h))} 전에 오시면 안 기다려요<small>AI 예보 ${esc(hrT(busy.h))} 평소보다 ${esc(sign(busy.v))}</small>`;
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

const [d, v] = await Promise.all([getJson("/api/live"), getJson("/verify.json")]);
try { picture(d); } catch (x) { console.error(x); }
try { proof(v); } catch (x) { console.error(x); }
