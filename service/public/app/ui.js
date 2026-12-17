// 밤예보 새 앱 공통 도구(손님 index.html·사장님 shop.html·시연 관리자 화면 demo.html이 같이 씀)
// - 방: 주소의 ?r=4자리면 그 방(시연 관리자 화면이 연 방), 없으면 기본 공용 판
// - 바뀜 알림: 웹소켓으로 판 번호(v)만 받고, 바뀌면 GET /api/live 로 새 판을 읽음, 끊기면 10초마다 읽기
// - 로그인 없음, 위치는 보내지 않음, 티켓 번호는 이 폰에만 둠
// 둘러보기(/tour) 안 화면은 2초마다 새로 받음(웹소켓이 끊겨도 단계가 빨리 넘어가게, 12/16 #101)
const IN_TOUR = (() => { try { return window.top !== window && window.top.location.pathname === "/tour"; } catch { return false; } })();
const PING_MS = 25e3, POLL_MS = IN_TOUR ? 2e3 : 10e3, WAIT_MAX = 30e3, DEBOUNCE_MS = 120, TIMEOUT_MS = 10e3, AWAY_MS = 10e3;
// 요청마다 10초 시계: 답이 안 오면 끊어 「확인 중」에 멈춰 있지 않게(와이파이가 잠깐 끊긴 폰, 12/10 #62 폰 검토)
const timed = (o = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), TIMEOUT_MS); return [{ ...o, signal: c.signal }, () => clearTimeout(t)]; };

export const Q = new URLSearchParams(location.search);
export const ROOM = /^\d{4}$/.test(Q.get("r") || "") ? Q.get("r") : null;
const withRoom = (p = new URLSearchParams()) => { if (ROOM) p.set("r", ROOM); const s = p.toString(); return s ? "?" + s : ""; };

// ---------- 이 폰 안에만 두는 값 ----------
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("bamcast." + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem("bamcast." + k) : localStorage.setItem("bamcast." + k, JSON.stringify(v)); } catch { /* 저장 안 되는 창 */ } },
};

// ---------- 글·숫자 ----------
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const won = (x) => Math.round(x).toLocaleString("ko-KR") + "원";
export const num = (x) => Math.round(x).toLocaleString("ko-KR");
// 할인 = 1인 금액 × 인원, 단 결제의 20%까지(10원 단위 내림), 서버(src/live.js discount)와 같은 셈, 화면은 미리 보기만
export const discount = (people, per, amount, rate = 20) => Math.min(people * per, Math.floor((amount * rate) / 1000) * 10);
const two = (n) => String(n).padStart(2, "0");
export const hm = (h) => two(((h % 24) + 24) % 24) + ":00";
// 혜택 시간 [21,22,23] → "21시~0시"
export const hoursLabel = (hs) => (hs && hs.length ? `${hs[0]}시~${(hs[hs.length - 1] + 1) % 24}시` : "");
// 한국 시각 HH:MM:SS(결과 화면에서 초가 흘러 캡처 화면이 아님을 보임)
// 확인 화면 시계: 초까지 움직여 캡처가 아님을 보임, h(방 시연 시계)가 있으면 시는 시연 시계·분초는 실제(서버 dt와 같은 규칙)
export const kstClock = (h, t = Date.now()) => { const s = new Date(t + 9 * 3600e3).toISOString().slice(11, 19); return Number.isInteger(h) ? String(h).padStart(2, "0") + s.slice(2) : s; };

// ---------- 붐빔 단계(평소 같은 요일 대비 %), 옛 시연판과 같은 기준 ----------
// 붐빔 단계(평소 같은 요일 대비): ±10% 안은 평소 수준(「+6%인데 한산·평소보다 많아요」처럼 말과 단계가 어긋나지 않게), 기준 숫자는 범례에 그대로 보임
export const LV_CUT = [-10, 10, 30];
export function level(p) {
  if (p > 30) return { lv: 4, name: "붐빔" };
  if (p > 10) return { lv: 3, name: "약간 붐빔" };
  if (p >= -10) return { lv: 2, name: "보통" };
  return { lv: 1, name: "여유" };
}
export const STATUS_LV = { 여유: 1, 보통: 2, 만석: 4 };
// 가게 자리 상태: 저장 값은 여유·보통·만석 그대로, 화면 말은 빈자리 많음·빈자리 조금·만석(서울시 혼잡 단계 「여유·보통」과 헷갈리지 않게, 12/15 기획자 승인 22번)
export const ST_SHOW = { 여유: "빈자리 많음", 보통: "빈자리 조금", 만석: "만석" };
export const stName = (s) => ST_SHOW[s] || s;
export const bars = () => `<span class="bar" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`;
export const lvTag = (lv, text) => `<span class="cw lv${lv}">${bars()}<span class="t">${esc(text)}</span></span>`;

// ---------- 쓰기 ----------
// keepalive: 화면을 닫는 순간 보내는 요청도 끝까지 가게(사장님 3초 되돌리기 중 닫기)
export async function api(name, body = {}, keepalive = false) {
  const [o, done] = timed({ method: "POST", keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  try {
    const r = await fetch("/api/live/" + name + withRoom(), o);
    const data = await r.json().catch(() => null);
    // 답을 다 못 읽음(10초에 끊김 등): 성공으로 보지 않음(빈 답을 성공으로 받아 화면이 멈추지 않게)
    if (!data) return { ok: false, status: r.ok ? 0 : r.status, data: { error: "연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요" } };
    return { ok: r.ok && !data.error, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요" } };
  } finally { done(); }
}

// ---------- 같이 보기 ----------
// opts.params(): 판과 함께 받을 내 값 {t: 티켓, s: 가게, k: 가게 열쇠}, opts.onSnap(판), opts.onLink("live"|"poll"|"off")
export function connect(opts) {
  let snap = null, lastKey = "", ws = null, pollT = 0, retryT = 0, wait = 1e3, timer = 0, busy = false, again = false, closed = false, hiddenAt = 0;
  const link = (s) => opts.onLink && opts.onLink(s);
  const params = () => { const p = (opts.params && opts.params()) || {}; return { t: p.t || "", s: p.s || "", k: p.k || "", ride: p.ride || "", w: p.w || "" }; };

  async function load(force) {
    if (busy) { again = true; return; }
    busy = true;
    try {
      const p = params(), key = p.t + "|" + p.s + "|" + p.k + "|" + p.ride + "|" + p.w;
      const q = new URLSearchParams();
      if (snap && !force && key === lastKey && !snap.noroom) q.set("v", snap.v);
      for (const k of ["t", "s", "k", "ride", "w"]) if (p[k]) q.set(k, p[k]);
      const [o, done] = timed({ cache: "no-store" });
      try {
        const r = await fetch("/api/live" + withRoom(q), o);
        if (r.ok) {
          const d = await r.json();
          if (d.same) { if (d.myShop && snap) { snap = { ...snap, myShop: d.myShop }; opts.onSnap(snap); } }
          else { snap = d; lastKey = key; opts.onSnap(d); }
        }
      } finally { done(); }
    } catch { /* 다음 알림이나 읽기에서 다시 */ }
    busy = false;
    if (again) { again = false; load(); }
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(load, DEBOUNCE_MS); };

  function startPoll() {
    if (pollT || document.hidden || closed) return;
    link("poll");
    pollT = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
  }
  function stopPoll() { clearInterval(pollT); pollT = 0; }

  // 열려 있다고 나오지만 답이 없는 연결(아이폰 잠금 뒤 등): 닫고 바로 새로 엶, 그사이는 10초 읽기
  function drop(s) {
    if (ws !== s) return;
    ws = null; clearInterval(s._ping);
    try { s.close(); } catch { /* 이미 닫힘 */ }
    startPoll(); wait = 1e3; open();
  }
  function open() {
    if (closed || document.hidden || (ws && ws.readyState <= 1)) return;
    clearTimeout(retryT);
    let s;
    try { s = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/api/live/ws" + withRoom()); } catch { startPoll(); return; }
    ws = s;
    s.onopen = () => {
      wait = 1e3; stopPoll(); link("live"); load(); s._last = Date.now();
      clearInterval(s._ping);
      // 25초마다 ping, 서버가 바로 pong으로 답함(do.js), 두 번 넘게 아무 답이 없으면 죽은 연결로 보고 새로 엶
      s._ping = setInterval(() => {
        if (s.readyState !== 1) return;
        if (Date.now() - s._last > PING_MS * 2 + 5e3) return drop(s);
        s.send("ping");
      }, PING_MS);
    };
    s.onmessage = (e) => {
      s._last = Date.now();
      if (e.data === "pong") return;
      try { const m = JSON.parse(e.data); if (!snap || m.v !== snap.v) soon(); } catch { /* 모르는 알림 */ }
    };
    s.onclose = () => {
      clearInterval(s._ping);
      if (ws !== s || closed) return;
      ws = null; startPoll();
      if (!document.hidden) { retryT = setTimeout(open, wait); wait = Math.min(wait * 2, WAIT_MAX); }
    };
    s.onerror = () => { try { s.close(); } catch { /* 이미 닫힘 */ } };
  }

  function onVis() {
    if (document.hidden) { hiddenAt = Date.now(); stopPoll(); clearTimeout(retryT); return; }
    load();
    // 10초 넘게 숨어 있었으면(잠금·다른 앱) 열려 있다고 나와도 새로 엶(그사이 놓친 알림이 없게)
    if (ws && ws.readyState === 1 && hiddenAt && Date.now() - hiddenAt > AWAY_MS) return drop(ws);
    if (!ws || ws.readyState > 1) { startPoll(); wait = 1e3; open(); }
  }
  document.addEventListener("visibilitychange", onVis);

  load(true);
  open();
  if (!ws) startPoll();
  // 실시간 밤(어젯밤·지금 실제): 1분마다 한 번 물어 서버가 새 실시간 인구·다음 시를 알아채게 함(바뀌었으면 서버가 모든 화면에 알림)
  const rtT = setInterval(() => { if (snap && snap.fc && snap.fc.mode && snap.fc.mode !== "replay" && !document.hidden) load(); }, 60e3);

  return {
    get snap() { return snap; },
    refresh: (force) => load(force),
    async post(name, body) { const r = await api(name, body); load(); return r; },
    close() {
      closed = true; link("off"); clearInterval(rtT);
      document.removeEventListener("visibilitychange", onVis);
      stopPoll(); clearTimeout(retryT); clearTimeout(timer);
      if (ws) { const s = ws; ws = null; clearInterval(s._ping); try { s.close(); } catch { /* 이미 닫힘 */ } }
    },
  };
}

// ---------- QR 그림(/lib/qrcode.js를 먼저 <script>로 실어야 함), 흰 바탕·둘레 4칸 ----------
export function qrSvg(text, px = 240, label = "QR") {
  if (typeof qrcode !== "function") throw new Error("qrcode.js가 안 실림");
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), m = 4, size = n + m * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m},${r + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
// 계산대 QR 글자: 손님 앱 주소 + #pay=가게.6자리(폰 기본 카메라로 찍어도 손님 앱이 열려 바로 금액 칸으로)
export const payUrl = (shop, code) => `${location.origin}/${withRoom()}#pay=${shop}.${code}`;
// 찍은 글자에서 계산대 번호를 꺼냄: {code: "na.123456", room} 또는 null
export function readPay(text) {
  const t = String(text || "").trim();
  if (/^\d{6}$/.test(t)) return { code: t, room: ROOM };
  const m = t.match(/#pay=([a-z]{2,3}\.\d{6})/);
  if (!m) return null;
  let room = null;
  try { room = new URL(t).searchParams.get("r"); } catch { /* 주소 아님 */ }
  return { code: m[1], room: /^\d{4}$/.test(room || "") ? room : null };
}

// ---------- 카메라 QR 읽기 ----------
// 아이폰 사파리처럼 기본 QR 읽기가 없는 곳은 라이브러리 일꾼이 읽음, 카메라는 https(또는 내 컴퓨터)에서만 됨
export async function scanner(video, onCode, onError) {
  if (!navigator.mediaDevices || !window.isSecureContext) { onError("이 화면에서는 카메라를 쓸 수 없어요, 번호 6자리로 넣어 주세요"); return null; }
  let QrScanner;
  try { QrScanner = (await import("/lib/qr-scanner.min.js")).default; } catch { onError("카메라 읽기 도구를 못 불렀어요, 번호 6자리로 넣어 주세요"); return null; }
  let last = "", lastT = 0;
  const qs = new QrScanner(video, (res) => {
    const t = res && res.data ? res.data : "";
    const now = Date.now();
    if (!t || (t === last && now - lastT < 3000)) return;
    last = t; lastT = now;
    onCode(t);
  }, { preferredCamera: "environment", maxScansPerSecond: 10, highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true, onDecodeError: () => {} });
  try { await qs.start(); }
  catch (e) {
    const why = String(e && (e.name || e.message || e));
    onError(/NotAllowed|Permission|denied/i.test(why) ? "카메라 허락이 꺼져 있어요, 주소창 옆 설정에서 켜거나 번호 6자리로 넣어 주세요" : "카메라를 못 켰어요, 번호 6자리로 넣어 주세요");
    qs.destroy();
    return null;
  }
  return { stop: () => qs.stop(), destroy: () => qs.destroy() };
}
