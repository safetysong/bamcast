// 세 앱(방문객 /v, 사장님 /o, 서울시 /s)이 같이 쓰는 연결 도구
// - 바뀜 알림: 웹소켓으로 판 번호(v)만 받고, 바뀌면 GET /api/live 로 새 판을 읽음(하루 10만 번 무료 한도 안)
// - 웹소켓이 끊기면 10초마다 읽기(화면을 안 보고 있으면 멈춤), 다시 붙으면 읽기 멈춤
// - 쓰기(POST /api/live/<이름>), 쿠폰 QR 그림, 카메라 QR 읽기, 이 폰에 둔 내 쿠폰·귀가 번호
// 로그인 없음, 위치는 보내지 않음

const PING_MS = 25e3, POLL_MS = 10e3, WAIT_MAX = 30e3, DEBOUNCE_MS = 120;

// ---------- 이 폰 안에만 두는 값(내 쿠폰 번호·귀가 신청 번호) ----------
export const mine = {
  get(k) { try { return JSON.parse(localStorage.getItem("bamcast." + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem("bamcast." + k) : localStorage.setItem("bamcast." + k, JSON.stringify(v)); } catch {} },
};

// ---------- 쓰기 ----------
export async function post(name, body = {}) {
  try {
    const r = await fetch("/api/live/" + name, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok && !data.error, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "연결이 끊겼어요, 잠시 뒤 다시 눌러 주세요" } };
  }
}

// ---------- 같이 보기 ----------
// opts.params(): 판과 함께 받을 내 값 {coupon, ride}, opts.onSnap(판), opts.onLink(상태: "live"|"poll"|"off")
export function connect(opts) {
  let snap = null, lastKey = "", ws = null, pingT = 0, pollT = 0, retryT = 0, wait = 1e3, timer = 0, busy = false, again = false, closed = false;
  const link = (s) => opts.onLink && opts.onLink(s);
  const params = () => { const p = (opts.params && opts.params()) || {}; return { coupon: p.coupon || "", ride: p.ride || "" }; };

  async function load(force) {
    if (busy) { again = true; return; }
    busy = true;
    try {
      const p = params(), key = p.coupon + "|" + p.ride;
      const q = new URLSearchParams();
      // 내 값이 바뀌었으면 같은 판이라도 새로 다 받음
      if (snap && !force && key === lastKey) q.set("v", snap.v);
      if (p.coupon) q.set("coupon", p.coupon);
      if (p.ride) q.set("ride", p.ride);
      const r = await fetch("/api/live?" + q, { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        if (!d.same) { snap = d; lastKey = key; opts.onSnap(d); }
      }
    } catch {}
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

  function open() {
    if (closed || document.hidden || (ws && ws.readyState <= 1)) return;
    clearTimeout(retryT);
    let s;
    try { s = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/api/live/ws"); } catch { startPoll(); return; }
    ws = s;
    s.onopen = () => {
      wait = 1e3; stopPoll(); link("live"); load();
      clearInterval(pingT);
      pingT = setInterval(() => { if (s.readyState === 1) s.send("ping"); }, PING_MS);
    };
    s.onmessage = (e) => {
      if (e.data === "pong") return;
      try { const m = JSON.parse(e.data); if (!snap || m.v !== snap.v) soon(); } catch {}
    };
    s.onclose = () => {
      clearInterval(pingT);
      if (ws !== s || closed) return;
      ws = null; startPoll();
      if (!document.hidden) { retryT = setTimeout(open, wait); wait = Math.min(wait * 2, WAIT_MAX); }
    };
    s.onerror = () => { try { s.close(); } catch {} };
  }

  function onVis() {
    if (document.hidden) { stopPoll(); clearTimeout(retryT); return; }
    load();
    if (!ws || ws.readyState > 1) { startPoll(); wait = 1e3; open(); }
  }
  document.addEventListener("visibilitychange", onVis);

  load(true);
  open();
  if (!ws) startPoll();

  return {
    get snap() { return snap; },
    refresh: (force) => load(force),
    // 쓰고 나면 내 화면은 바로 다시 읽음(다른 폰은 웹소켓 알림으로)
    async post(name, body) { const r = await post(name, body); load(); return r; },
    close() {
      closed = true; link("off");
      document.removeEventListener("visibilitychange", onVis);
      stopPoll(); clearInterval(pingT); clearTimeout(retryT); clearTimeout(timer);
      if (ws) { const s = ws; ws = null; try { s.close(); } catch {} }
    },
  };
}

// ---------- 쿠폰 QR 그림 ----------
// 글자: "BAMCAST:코드6자"(사장님 카메라가 읽는 것, 다른 주소로 가지 않음)
export const couponText = (code) => "BAMCAST:" + String(code || "").toUpperCase();
// /lib/qrcode.js(전역 qrcode)를 먼저 <script>로 실어야 함, 흰 바탕·둘레 4칸
export function qrSvg(text, px = 240, label = "쿠폰 QR") {
  if (typeof qrcode !== "function") throw new Error("qrcode.js가 안 실림");
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), m = 4, size = n + m * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m},${r + m}h1v1h-1z`;
  const esc = String(label).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="${esc}"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

// ---------- 손으로 넣는 쿠폰 글자 ----------
// 쿠폰 글자에는 0·O·1·I가 없음(헷갈림), 소문자·띄어쓰기는 고쳐 받음
export function cleanCode(s) {
  const t = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{6}$/.test(t) ? t : null;
}

// ---------- 카메라 QR 읽기(사장님) ----------
// 아이폰 사파리처럼 기본 QR 읽기가 없는 곳은 라이브러리 일꾼이 읽음, 카메라는 https(또는 내 컴퓨터)에서만 됨
// onCode(글자), onError(까닭 한국어) → {stop(), start()}
export async function scanner(video, onCode, onError) {
  if (!navigator.mediaDevices || !window.isSecureContext) { onError("이 화면에서는 카메라를 쓸 수 없어요, 글자 6개로 넣어 주세요"); return null; }
  let QrScanner;
  try { QrScanner = (await import("/lib/qr-scanner.min.js")).default; } catch { onError("카메라 읽기 도구를 못 불렀어요, 글자 6개로 넣어 주세요"); return null; }
  let last = "", lastT = 0;
  const qs = new QrScanner(video, (res) => {
    const t = res && res.data ? res.data : "";
    const now = Date.now();
    if (!t || (t === last && now - lastT < 3000)) return; // 같은 QR을 3초 안에 또 찍지 않음
    last = t; lastT = now;
    onCode(t);
  }, { preferredCamera: "environment", maxScansPerSecond: 10, highlightScanRegion: true, highlightCodeOutline: true, returnDetailedScanResult: true, onDecodeError: () => {} });
  try { await qs.start(); }
  catch (e) {
    const why = String(e && (e.name || e.message || e));
    onError(/NotAllowed|Permission|denied/i.test(why) ? "카메라 허락이 꺼져 있어요, 주소창 옆 설정에서 켜거나 글자 6개로 넣어 주세요" : "카메라를 못 켰어요, 글자 6개로 넣어 주세요");
    qs.destroy();
    return null;
  }
  return { stop: () => qs.stop(), start: () => qs.start(), destroy: () => qs.destroy() };
}
