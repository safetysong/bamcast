// 네이버 지도 불러오기와 「그림 지도 밑에 네이버 지도 깔기」(12/17 기획자 지시)
//   손님 앱 코스 지도(alleymap.js)·진행판 장면 1 지도(demo.js)·소개 영상 장면 4 지도(start.js)가 함께 씀
//   https이고 등록한 주소일 때만 네이버 지도가 열림, 아니면(시험 서버·인증 실패) 그림 지도(오픈스트리트맵 바탕) 그대로
import AM from "./alleymap_data.js";

export const NV_ID = "vr4jg4tz89"; // 네이버 클라우드 Maps Client ID(웹 페이지에 드러나는 공개용, 등록한 주소에서만 통함)
let P = null;
export const NVS = { bad: false };
const BAD = new Set();
// 인증이 안 되면 부를 일(지도를 걷고 그림 지도로 되돌림)
export const onNvBad = (f) => BAD.add(f);
export function nvLoad() {
  if (P) return P;
  P = new Promise((ok, no) => {
    if (location.protocol !== "https:") return no(new Error("https 아님"));
    window.navermap_authFailure = () => { NVS.bad = true; BAD.forEach((f) => { try { f(); } catch {} }); };
    const s = document.createElement("script");
    s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NV_ID}`;
    s.onload = () => (window.naver && window.naver.maps ? ok(window.naver.maps) : no(new Error("지도 없음")));
    s.onerror = () => no(new Error("못 받음"));
    document.head.appendChild(s);
  });
  P.catch(() => {});
  return P;
}

// 그림 좌표(alleymap_data.js, 가로 AM.w칸 = 640m) → 위도·경도(tools/골목지도_넣기.py와 같은 값)
const LAT0 = 37.5665, LON0 = 126.9918, WM = 640, MLAT = 111000, MLON = 111000 * Math.cos((LAT0 * Math.PI) / 180), H0 = AM.h0 || AM.h;
const ll = (x, y) => [LAT0 - ((y - H0 / 2) * WM) / AM.w / MLAT, LON0 + ((x - AM.w / 2) * WM) / AM.w / MLON];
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
      el.className = "nvu"; el.setAttribute("aria-hidden", "true");
      holder.prepend(el);
      const map = new nm.Map(el, { center: new nm.LatLng(LAT0, LON0), zoom: 17, draggable: false, pinchZoom: false, scrollWheel: false, keyboardShortcuts: false,
        disableDoubleTapZoom: true, disableDoubleClickZoom: true, disableTwoFingerTapZoom: true, disableKineticPan: true, zoomControl: false, mapTypeControl: false, scaleControl: false, logoControl: true, mapDataControl: true });
      k = { el, map };
      KEEP.set(key, k);
    } else if (k.el.parentNode !== holder) holder.prepend(k.el);
    holder.classList.add("nvon");
    ON.add(holder);
    const [x0, y0, w, h] = view, [la, lo] = ll(x0 + w / 2, y0 + h / 2);
    // 1픽셀이 몇 m인지(웹 메르카토르 256칸 타일) → 범위가 들어오는 확대 단계, 범위의 15%쯤 잘리는 것까지는 한 단계 크게
    const m = Math.max((w * WM) / AM.w / W, (h * WM) / AM.w / H), zf = Math.log2((156543.03392 * Math.cos((la * Math.PI) / 180)) / m);
    const z = Math.max(15, Math.min(19, Math.floor(zf + 0.2)));
    if (k.W !== W || k.H !== H) { k.map.setSize(new nm.Size(W, H)); k.W = W; k.H = H; }
    if (k.z !== z) { k.map.setZoom(z, false); k.z = z; }
    const c = la.toFixed(6) + "," + lo.toFixed(6);
    if (k.c !== c) { k.map.setCenter(new nm.LatLng(la, lo)); k.c = c; }
    // 그림 좌표 → 지도 칸 픽셀: 두 점을 지도 투영으로 재서 비율·자리를 구함
    const pj = k.map.getProjection(), at = (x, y) => pj.fromCoordToOffset(new nm.LatLng(...ll(x, y)));
    const o0 = at(x0, y0), o1 = at(x0 + 100, y0 + 100), oc = pj.fromCoordToOffset(k.map.getCenter());
    const sx = (o1.x - o0.x) / 100, sy = (o1.y - o0.y) / 100;
    const vx = x0 - (W / 2 + o0.x - oc.x) / sx, vy = y0 - (H / 2 + o0.y - oc.y) / sy;
    if (!svg.dataset.vb0) svg.dataset.vb0 = svg.getAttribute("viewBox") || "";
    SV.add(svg);
    svg.setAttribute("viewBox", `${vx.toFixed(2)} ${vy.toFixed(2)} ${(W / sx).toFixed(2)} ${(H / sy).toFixed(2)}`);
    svg.setAttribute("preserveAspectRatio", "none");
    if (onFit) onFit(sx); // 그림 1칸이 몇 픽셀인지(핀·글씨를 늘 같은 픽셀 크기로 맞출 때)
  }, () => {});
}
