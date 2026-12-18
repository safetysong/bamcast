// 네이버 지도 불러오기와 「그림 지도 밑에 네이버 지도 깔기」(12/17 기획자 지시)
//   손님 앱 코스 지도(alleymap.js)·진행판 장면 1 지도(demo.js)·소개 영상 장면 4 지도(start.js)가 함께 씀
//   https이고 등록한 주소일 때만 네이버 지도가 열림, 아니면(시험 서버·인증 실패) 그림 지도(오픈스트리트맵 바탕) 그대로
import AM from "./alleymap_data.js";

export const NV_ID = "vr4jg4tz89"; // 네이버 클라우드 Maps Client ID(웹 페이지에 드러나는 공개용, 등록한 주소에서만 통함)
// 다크 지도(12/17 기획자 지시): Style Editor에서 다크 테마로 만들어 발행한 스타일 「밤예보」의 My Style ID(공개 값)
//   벡터 지도(gl)로만 쓰임, 기기에서 WebGL이 안 되면 네이버가 알아서 밝은 그림 타일 지도로 보여 줌
export const NV_STYLE = "ca6b8c98-1d29-48ab-9037-eff24b2c2db0";
let P = null;
export const NVS = { bad: false };
const BAD = new Set();
// 인증이 안 되면 부를 일(지도를 걷고 그림 지도로 되돌림)
export const onNvBad = (f) => BAD.add(f);
// 기기가 벡터 지도를 못 쓰면(네이버가 막는 그래픽 장치, 하드웨어 가속 꺼짐) 밝은 그림 타일로 떨어짐 → 그 지도만 타일을 어둡게 거름
if (typeof document !== "undefined" && !document.getElementById("nvdark")) {
  const st = document.createElement("style"); st.id = "nvdark";
  // nvwait: 다크 스타일이 그려지기 전(밝은 기본 지도가 1~2초 보임, 12/18 지적)에는 지도를 감추고 어두운 바탕만 보임
//   칸을 만들 때부터 nvwait를 달고(지도를 만든 뒤에 달면 이미 한 번 밝게 그려진 칸이 0.3초 동안 사라지며 보였음), 감출 땐 바로, 보일 땐 0.3초에 걸쳐
  st.textContent = '.nvlite img[src*="pstatic.net"]{filter:invert(1) hue-rotate(180deg) brightness(.95) contrast(.9) saturate(.6)}.nvwait{opacity:0!important;transition:none!important}.nvshow{transition:opacity .3s}';
  document.head.appendChild(st);
}
// 지도를 만든 바로 뒤 부름: 다크 스타일(벡터 지도)이 그림을 다 그린 뒤(마지막 멈춤 idle + 0.7초)에 보이게, 벡터가 안 되면(그림 타일) 어둡게 거른 뒤 보이게, 늦어도 4.5초
export const nvDarkCheck = (map, el) => {
  if (!el) return;
  el.classList.add("nvwait", "nvshow");
  let shown = false;
  const show = () => { if (!shown) { shown = true; el.classList.remove("nvwait"); } };
  const nm = window.naver && window.naver.maps;
  // 벡터 지도: 멈춤(idle)마다 0.7초 뒤로 미룸(다크 스타일을 받아 다시 그리면 idle이 또 옴), 마지막 idle 뒤 0.7초에 보임
  let tm = 0;
  if (nm && nm.Event) { const h = nm.Event.addListener(map, "idle", () => { if (shown) return nm.Event.removeListener(h); if (el.querySelector("canvas")) { clearTimeout(tm); tm = setTimeout(show, 700); } }); }
  setTimeout(() => { if (!el.querySelector("canvas")) { el.classList.add("nvlite"); setTimeout(show, 300); } }, 2500);
  setTimeout(show, 4500);
};
export function nvLoad() {
  if (P) return P;
  P = new Promise((ok, no) => {
    if (location.protocol !== "https:") return no(new Error("https 아님"));
    window.navermap_authFailure = () => { NVS.bad = true; BAD.forEach((f) => { try { f(); } catch {} }); };
    const s = document.createElement("script");
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NV_ID}&submodules=gl`;
    // 벡터 지도 부속(gl)은 maps.js 뒤에 따로 받아짐 → 다 받은 뒤(jsContentLoaded)에 지도를 만들어야 다크 스타일이 켜짐(먼저 만들면 밝은 그림 지도로 떨어짐)
    s.onload = () => {
      const nm = window.naver && window.naver.maps;
      if (!nm) return no(new Error("지도 없음"));
      if (nm.jsContentLoaded) return ok(nm);
      let done = false; const go = () => { if (!done) { done = true; ok(nm); } };
      nm.onJSContentLoaded = go; setTimeout(go, 5000); // 부속을 못 받아도 5초 뒤엔 밝은 지도로라도 보여 줌
    };
    s.onerror = () => no(new Error("못 받음"));
    document.head.appendChild(s);
  });
  P.catch(() => {});
  return P;
}

// 그림 좌표(alleymap_data.js, 가로 AM.w칸 = 640m) → 위도·경도(tools/골목지도_넣기.py와 같은 값)
const LAT0 = 37.5665, LON0 = 126.9918, WM = 640, MLAT = 111000, MLON = 111000 * Math.cos((LAT0 * Math.PI) / 180), H0 = AM.h0 || AM.h;
const ll = (x, y) => [LAT0 - ((y - H0 / 2) * WM) / AM.w / MLAT, LON0 + ((x - AM.w / 2) * WM) / AM.w / MLON];
// 거꾸로: 실제 가게 좌표(shops.json ll [위도, 경도]) → 그림 좌표(12/17 기획자 지시)
//   그림 지도(alleymap_data.js)의 가게 자리는 이름표가 안 겹치게 좌우로 벌린 자리라 네이버 지도 위에서는 실제 자리를 씀
export const xyOf = (q) => [AM.w / 2 + ((q[1] - LON0) * MLON * AM.w) / WM, H0 / 2 - ((q[0] - LAT0) * MLAT * AM.w) / WM];
const KEEP = new Map(); // 칸 이름 → { el, map, z, c, W, H } (화면을 다시 그려도 지도는 하나를 옮겨 씀)
const ON = new Set(); // 네이버 지도를 깐 칸들(인증이 안 되면 그림 지도로 되돌림)
const SV = new Set(); // 보기(viewBox)를 바꾼 그림들(인증이 안 되면 원래 보기로)
onNvBad(() => {
  KEEP.forEach((k) => k.el.remove()); ON.forEach((h) => h.classList.remove("nvon"));
  SV.forEach((g) => { if (g.dataset.vb0) g.setAttribute("viewBox", g.dataset.vb0); g.removeAttribute("preserveAspectRatio"); });
});

// holder(위치 기준 칸) 안 svg 밑에 네이버 지도를 깔고, svg 보기(viewBox)를 네이버 지도 자리에 맞춤
//   onFit(그림 1칸의 픽셀 수): 맞춘 뒤 부름
//   view = 꼭 보일 그림 범위 [x, y, 폭, 높이](그림 좌표), 이 범위가 거의 다 들어오는 가장 큰 확대 단계를 고름(네이버는 정수 단계만 됨)
//   holder에 nvon이 붙으면 꾸밈(CSS)이 그림의 바탕(길·건물·길 이름)을 숨기고 위 그림(붐빔 띠·걷는 길·가게)만 남김
const LAST = new Map(); // 칸 이름 → 마지막 부른 값(창 크기가 바뀌면 다시 맞춤)
let rz = 0;
addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => LAST.forEach((a) => a[0].isConnected && nvUnder(...a)), 150); });
const merc = (la) => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360));
// 지도 칸(W×H) 안 픽셀 자리를 지금 경계로 셈하는 함수를 돌려줌
const pxOf = (map, W, H) => {
  const B = map.getBounds(), sw = B.getSW(), ne = B.getNE(), x0 = sw.lng(), x1 = ne.lng(), y0 = merc(ne.lat()), y1 = merc(sw.lat());
  return (la, lo) => [((lo - x0) / (x1 - x0)) * W, ((y0 - merc(la)) / (y0 - y1)) * H];
};
// 확대 단계 어긋남: 다크 부속(gl)을 불러오면 네이버 확대 단계가 웹 메르카토르 256칸 단계보다 한 칸 작게 셈(12/17 잼: 네이버 줌 17에서 1도 186,413픽셀 = 256칸 줌 18, 벡터·그림 타일 둘 다)
//   처음 만든 지도에서 바로 재면 벡터 지도는 아직 옛 값이 나와서 재지 않고 고정 값으로 둠(부속을 늘 불러오므로)
const ZOFF = 1;
function fitSvg(map, svg, view, W, H, onFit) {
  const [x0, y0] = view, at = pxOf(map, W, H), o0 = at(...ll(x0, y0)), o1 = at(...ll(x0 + 100, y0 + 100));
  const sx = (o1[0] - o0[0]) / 100, sy = (o1[1] - o0[1]) / 100;
  if (!(sx > 0) || !(sy > 0)) return;
  const vx = x0 - o0[0] / sx, vy = y0 - o0[1] / sy;
  if (!svg.dataset.vb0) svg.dataset.vb0 = svg.getAttribute("viewBox") || "";
  SV.add(svg);
  svg.setAttribute("viewBox", `${vx.toFixed(2)} ${vy.toFixed(2)} ${(W / sx).toFixed(2)} ${(H / sy).toFixed(2)}`);
  svg.setAttribute("preserveAspectRatio", "none");
  if (onFit) onFit(sx); // 그림 1칸이 몇 픽셀인지(핀·글씨를 늘 같은 픽셀 크기로 맞출 때)
}
export function nvUnder(holder, svg, view, key, onFit) {
  if (!holder || !svg || NVS.bad || location.protocol !== "https:") return;
  LAST.set(key, [holder, svg, view, key, onFit]);
  const W = holder.clientWidth, H = holder.clientHeight;
  if (!W || !H) return; // 숨은 칸(폰에서 숨긴 영상 무대 등)은 지도를 만들지 않음
  nvLoad().then((nm) => {
    if (NVS.bad || !holder.isConnected) return;
    let k = KEEP.get(key);
    if (!k) {
      const el = document.createElement("div");
      el.className = "nvu nvwait"; el.setAttribute("aria-hidden", "true");
      holder.prepend(el);
      const map = new nm.Map(el, { gl: true, customStyleId: NV_STYLE, center: new nm.LatLng(LAT0, LON0), zoom: 17, draggable: false, pinchZoom: false, scrollWheel: false, keyboardShortcuts: false,
        disableDoubleTapZoom: true, disableDoubleClickZoom: true, disableTwoFingerTapZoom: true, disableKineticPan: true, zoomControl: false, mapTypeControl: false, scaleControl: false, logoControl: true, mapDataControl: true });
      nvDarkCheck(map, el);
      k = { el, map };
      KEEP.set(key, k);
    } else if (k.el.parentNode !== holder) holder.prepend(k.el);
    holder.classList.add("nvon");
    ON.add(holder);
    const [x0, y0, w, h] = view, [la, lo] = ll(x0 + w / 2, y0 + h / 2);
    // 1픽셀이 몇 m인지(웹 메르카토르 256칸 타일) → 범위가 들어오는 확대 단계, 범위의 15%쯤 잘리는 것까지는 한 단계 크게
    const m = Math.max((w * WM) / AM.w / W, (h * WM) / AM.w / H), zf = Math.log2((156543.03392 * Math.cos((la * Math.PI) / 180)) / m);
    const z = Math.max(14, Math.min(19, Math.floor(zf + 0.2) - ZOFF));
    if (k.W !== W || k.H !== H) { k.map.setSize(new nm.Size(W, H)); k.W = W; k.H = H; }
    if (k.z !== z) { k.map.setZoom(z, false); k.z = z; }
    const c = la.toFixed(6) + "," + lo.toFixed(6);
    if (k.c !== c) { k.map.setCenter(new nm.LatLng(la, lo)); k.c = c; }
    // 그림 좌표 → 지도 칸 픽셀: 지금 보이는 지도 경계(남서·북동)로 셈(벡터 지도는 투영 픽셀이 화면 픽셀과 달라서 경계로 셈, 그림 타일 지도도 같은 값)
    // 벡터 지도는 크기·자리·확대를 한 박자 늦게 반영함 → 지금 한 번, 멈춘 뒤(idle)마다 다시 맞춤
    // 12/17: 막 만든 벡터 지도는 다 준비되기 전(약 2초)에 부른 확대·자리 바꾸기를 버림(진행판이 17단계에 머물러 가게 셋 중 둘이 밖으로)
    //   → 맞출 때마다 지금 확대·자리가 정한 값과 다르면 다시 넣음
    k.fit = () => {
      if (!svg.isConnected) return;
      if (k.map.getZoom() !== k.z) { k.map.setZoom(k.z, false); k.map.setCenter(new nm.LatLng(la, lo)); }
      fitSvg(k.map, svg, view, W, H, onFit);
    };
    k.fit();
    if (!k.idle) k.idle = nm.Event.addListener(k.map, "idle", () => k.fit && k.fit());
    [600, 1500, 3000].forEach((t) => setTimeout(() => k.fit && k.fit(), t)); // 이미 멈춰 있어 idle이 안 올 때, 준비가 늦을 때
  }, () => {});
}
