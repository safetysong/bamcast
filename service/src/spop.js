// 서울 생활인구(행정동 단위 서울 생활인구(내국인), 서울 열린데이터광장 OA-23016, OpenAPI 서비스 Spop250mLocalResdDong) 날마다 받기
// - 서울시 화면 「서울 야간경제 데이터」 날짜 고르기가 city_days.json(만들 때까지의 날) 뒤의 밤을 이 자료로 채움
// - 공개가 늦음: 하루 자료가 4~5일 뒤에 올라옴(12/14 확인 12/09까지, 12/17 확인 12/13까지, analysis/고도화/결과15_내일밤.md 「공개 지연」)
//   밤 하나는 다음 날 새벽 3시까지라 그 밤의 마지막 시각 자료(다음 날)가 올라와야 받음
// - 인증키는 Cloudflare 비밀 값 SEOUL_API_KEY에만 둠(없으면 아무것도 안 함), 키는 어디에도 찍지 않음, 까닭만 남김
// - 요청: /KEY/json/Spop250mLocalResdDong/1/1000/YMD/TT (요청인자 YMD 일자·TT 시간·H_DNG_CD 행정동코드, 누리집 OpenAPI 안내 표 그대로)
//   한 날·한 시각에 행정동 약 424줄이라 1000줄 한 번이면 다 옴, 출력 칸 YMD·TT·H_DNG_CD·SPOP(생활인구합계)

export const SPOP_H = [19, 20, 21, 22, 23, 0, 1, 2, 3];
// 동 코드는 부르는 쪽이 넘김(index.js: ai.json orgCodes 19개 동), 이 파일은 node 시험에서 그대로 불러지게 JSON을 부르지 않음
export const LAG_TXT = "서울 생활인구는 4~5일 늦게 공개돼요";
const BACK = 28; // 이만큼 지난 밤까지 거슬러 채움(평소 = 같은 요일 지난 4주 평균이라 4주)
const PER_RUN = 2; // 한 번 예약 실행에 받는 밤 수(밤 하나 = 9번 요청, 다른 받기와 합쳐 요청 수 한도 안쪽)
const two = (n) => String(n).padStart(2, "0");
export const addDay = (k, d) => new Date(Date.parse(k + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
const ymd = (k) => k.replace(/-/g, "");

// 응답 하나 → {코드: 생활인구} (우리 19개 동만), 모양이 다르거나 자료가 없으면 null
export function parseSpop(j, codes) {
  const b = j && j.Spop250mLocalResdDong;
  const rows = b && Array.isArray(b.row) ? b.row : null;
  if (!rows || !rows.length) return null;
  const want = new Set(codes), out = {};
  for (const r of rows) {
    const c = dongOf(r.H_DNG_CD), v = numOf(r.SPOP);
    if (want.has(c) && Number.isFinite(v) && v >= 0 && v < 1e7) out[c] = v;
  }
  return Object.keys(out).length === want.size ? out : null;
}
// 동 코드: 미리보기는 8자리, 10자리(끝 00)로 오면 앞 8자리, 숫자로 와도 같게
const dongOf = (x) => { const c = String(x == null ? "" : x).trim(); return /^\d{8}00$/.test(c) ? c.slice(0, 8) : c; };
// 사람 수: 숫자·글자 모두, 쉼표는 뺌
const numOf = (x) => (typeof x === "number" ? x : Number(String(x == null ? "" : x).replace(/,/g, "").trim() || NaN));
// 받은 줄이 왜 안 맞는지 짧게(까닭 칸 60자 안): 맞은 동 수, 첫 줄 코드와 사람 수 모양
export function spopDiag(j, codes) {
  const b = j && j.Spop250mLocalResdDong, rows = b && Array.isArray(b.row) ? b.row : [];
  const want = new Set(codes), hit = new Set();
  for (const r of rows) { const c = dongOf(r.H_DNG_CD); if (want.has(c) && Number.isFinite(numOf(r.SPOP))) hit.add(c); }
  const r0 = rows[0] || {};
  return `줄 ${rows.length} 동 ${hit.size}/${want.size} 예 ${String(r0.H_DNG_CD).slice(0, 10)}·${typeof r0.SPOP}`.slice(0, 40);
}

// 밤 하나(19시~다음 날 새벽 3시) 받기 → {c: {코드: [9시각 사람 수]}} 또는 {why}
export async function fetchNight(key, night, codes, f = fetch) {
  const c = Object.fromEntries(codes.map((x) => [x, []]));
  for (const h of SPOP_H) {
    const day = h < 6 ? addDay(night, 1) : night;
    const url = `http://openapi.seoul.go.kr:8088/${encodeURIComponent(key)}/json/Spop250mLocalResdDong/1/1000/${ymd(day)}/${two(h)}`;
    let got = null;
    try {
      const r = await f(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) return { why: "응답 " + r.status };
      const j = await r.json();
      // 결과 번호: 자료가 있으면 서비스 이름 칸 안에, 없거나 요청이 틀리면(INFO-200·INFO-100·ERROR-…) 맨 위 RESULT에 옴
      const b = j && j.Spop250mLocalResdDong;
      const res = (b && b.RESULT) || (j && j.RESULT) || null;
      const code = res && res.CODE ? String(res.CODE).slice(0, 12) : "";
      got = parseSpop(j, codes);
      if (!got) {
        const tag = `${ymd(day)}/${two(h)}`;
        if (code === "INFO-200") return { why: `공개 전(${code} ${tag})` };
        if (code && code !== "INFO-000") return { why: `서울시 답 ${code} ${tag}` };
        return { why: `모양이 다름(${spopDiag(j, codes)}) ${tag}` };
      }
    } catch (e) {
      return { why: e && e.name === "TimeoutError" ? "10초 넘음" : "연결 실패" };
    }
    for (const x of codes) c[x].push(Math.round(got[x]));
  }
  return { c };
}

// 받을 밤 고르기: 오늘(한국 날짜)에서 5일 앞 밤부터 BACK일 앞 밤까지 중 아직 없는 밤, 최근 밤 먼저
//   from: 이 날보다 뒤의 밤만(그 앞은 city_days.json에 있음)
export function nightsToFetch(today, have, from, n = PER_RUN, tried = {}, now = Date.now()) {
  const out = [];
  for (let d = 5; d <= BACK && out.length < n; d++) {
    const k = addDay(today, -d);
    if (from && k <= from) break;
    if (have.has(k)) continue;
    // 공개 전이라 못 받은 밤은 3시간 뒤에 다시(하루 한 번 올라오므로 자주 물을 까닭 없음)
    if (tried[k] && now - tried[k] < 3 * 3600e3) continue;
    out.push(k);
  }
  return out;
}

// 예약 실행(10분마다 부르지만 매시 40~49분 칸에서만 일함): 빠진 밤을 받아 저장소에 넣음
export async function collectSpop(env, stub, scheduledTime, codes, from, f = fetch) {
  if (!env.SEOUL_API_KEY) return { skip: "인증키 없음" };
  const mi = new Date(scheduledTime).getUTCMinutes();
  if (mi < 40 || mi >= 50) return { skip: "이 칸 아님" };
  const today = new Date(scheduledTime + 9 * 3600e3).toISOString().slice(0, 10);
  const st = await stub.spopState();
  const ks = nightsToFetch(today, new Set(st.have), from, PER_RUN, st.tried, scheduledTime);
  const done = [];
  for (const k of ks) {
    const r = await fetchNight(env.SEOUL_API_KEY, k, codes, f);
    await stub.spopSave(k, r.c || null, r.why || "", scheduledTime);
    done.push([k, r.why || "받음"]);
  }
  return { done };
}
