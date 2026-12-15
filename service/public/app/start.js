// 서비스 첫 화면(start.html): 세 장면 그림 숫자는 기본 판 스냅샷(GET /api/live, 9월 11일 밤 다시 보기 등)에서, 성적 한 줄은 verify.json에서(손으로 쓰지 않음)
// 사장님 화면은 가게 열쇠가 있어야 열려서, 누르면 시연 방을 새로 열고 첫 가게 열쇠로 들어감(진행판과 같은 방 열기, 열쇠는 이 기기에만)
import { esc, store, api, level } from "./ui.js";
import { freeSeats, nextHour } from "./course.js";

const $ = (id) => document.getElementById(id);
const sign = (p) => (p > 0 ? "+" : "") + p + "%";
const md = (s) => { const [, m, d] = String(s).split("-").map(Number); return `${m}월 ${d}일`; };
const DOW = "일월화수목금토";

async function getJson(u) {
  try { const r = await fetch(u, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; }
}

function picture(d) {
  const fc = d && d.fc;
  if (!fc || !Array.isArray(fc.h)) return;
  const nx = nextHour(fc, d.clock), i = fc.h.indexOf(nx), p = fc.r?.[i] ?? fc.n?.[i];
  const dw = DOW[new Date(fc.night + "T00:00:00Z").getUTCDay()];
  $("pt").textContent = `${md(fc.night)}(${dw}) 밤 종로·을지로`;
  $("ps").textContent = fc.src === "replay" ? "서울 생활인구로 다시 보는 밤, 지금 " + d.clock + "시" : "서울 실시간 인구, 지금 " + d.clock + "시";
  if (p != null) {
    $("b1").innerHTML = `${nx}시 ${esc(sign(p))}<small>평소보다</small>`;
    const n = fc.n?.[i];
    if (n != null && fc.r?.[i] != null && n !== fc.r[i]) $("m1").textContent = `낮 12시 AI 예보 ${sign(n)}에서 밤에 다시 예보해 ${fc.r[i] > n ? "올림" : "내림"}`;
  }
  const vals = fc.h.map((h, k) => fc.r?.[k] ?? fc.n?.[k] ?? 0), mx = Math.max(...vals.map((v) => Math.abs(v)), 10);
  $("hb").innerHTML = fc.h.map((h, k) => `<span class="l${level(vals[k]).lv}${h === nx ? " on" : ""}"><i style="height:${Math.max(8, Math.round((Math.max(vals[k], 0) / mx) * 100))}%"></i>${h}</span>`).join("");
  const open = (d.shops || []).filter((s) => s.status !== "만석").map((s) => ({ s, f: freeSeats(d, s) })).filter((x) => x.f > 0);
  const seats = open.reduce((a, x) => a + x.f, 0);
  $("h2").textContent = `골목 가게 ${open.length}곳에 빈자리 ${seats}석`;
  $("dots").innerHTML = open.slice(0, 4).map((x) => `<span>${"<i></i>".repeat(Math.min(x.f, 12))}<em>${esc(x.s.name)}</em></span>`).join("");
  // 나눠 보냄 예: 4·3·2명 팀을 자리가 되는 서로 다른 가게로(진행판 「가상 손님 3팀 보내기」와 같은 팀)
  const used = new Set();
  const teams = [4, 3, 2].map((n) => { const x = open.find((o) => o.f >= n && !used.has(o.s.id)); if (x) used.add(x.s.id); return { n, nm: x ? x.s.name : "자리 없음" }; });
  $("tm").innerHTML = teams.map((t) => `<li><em>${t.n}명</em><span>${esc(t.nm)}</span></li>`).join("");
}

function proof(v) {
  // 12/15 기획자 지시: verify.json 「한눈」 저녁 6시 줄
  const e = v && v.한눈 && v.한눈.때.find((x) => /저녁 6시/.test(x.이름));
  if (e) {
    const k = Math.round(e.서울시만.헛경보 / Math.max(e.ai.헛경보, 1));
    $("proof").innerHTML = `밤 붐빔 예보 정확도 <b>${e.ai.정확도}%</b>, 서울시 인구 데이터만 볼 때(${e.서울시만.정확도}%)보다 헛경보 <b>${k}분의 1</b> · 학습에 안 쓴 ${esc(v.가을.이름)}`;
    return;
  }
  const rows = v && v.저녁6시 && v.저녁6시.줄;
  const ai = rows && rows.find((r) => r.종류 === "ai"), fl = rows && rows.find((r) => r.이름 === "흐름 따라가기");
  if (!ai || !fl) { $("proof").textContent = "학습에 안 쓴 밤으로 잰 예보 성적은 AI 검증 결과에서 봐요"; return; }
  const ten = Math.round(ai.맞음 / 10), times = Math.round(fl.헛경보 / Math.max(ai.헛경보, 1));
  $("proof").innerHTML = `저녁 6시 「오늘 밤 붐빔」 예보 <b>10번 중 ${ten}번 맞음</b>, 헛경보는 AI 없이 흐름만 따라갈 때의 <b>${times}분의 1</b>(${ai.헛경보}번 대 ${fl.헛경보}번) · 학습에 안 쓴 ${esc(v.가을.이름)}`;
}

async function openOwner() {
  const t = $("ownerTxt"), err = $("err");
  if (t) t.textContent = "가게 여는 중";
  err.hidden = true;
  const r = await api("room", {});
  if (!r.ok || !r.data.room) { if (t) t.textContent = "사장님 화면 열기 →"; err.textContent = r.data.error || "가게를 못 열었어요, 다시 눌러 주세요"; err.hidden = false; return; }
  store.set("demo." + r.data.room, { keys: r.data.keys, admin: r.data.admin, at: Date.now() });
  const recent = (store.get("demo.list") || []).filter((x) => Date.now() - x.at < 24 * 3600e3);
  store.set("demo.list", [{ room: r.data.room, at: Date.now() }, ...recent].slice(0, 5));
  const [id, k] = Object.entries(r.data.keys)[0];
  location.href = `/shop?r=${r.data.room}&s=${encodeURIComponent(id)}&k=${encodeURIComponent(k)}`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest('[data-act="owner"]');
  if (!b) return;
  e.preventDefault();
  openOwner();
});

const [d, v] = await Promise.all([getJson("/api/live"), getJson("/verify.json")]);
picture(d);
proof(v);
