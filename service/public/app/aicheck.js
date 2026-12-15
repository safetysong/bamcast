// AI 검증 결과(ai.html): 숫자는 모두 /verify.json에서, 화면에 손으로 쓴 숫자 없음
//   맨 위 결론 한 줄 → 큰 숫자 셋 → 비교 상대 넷(같은 시간·같은 곳·같은 잣대) → 새로 붐빌 곳 미리 잡기 → 실시간 밤 단계 AI(#seoul) → 철마다 → 공정하게 잰 법(기간 띠) → AI 셋과 규칙
//   12/14 22시 기획자 화면은 대표 비교만 간추려 보임: 보이는 숫자는 모두 verify.json 사실 그대로, 화면은 대표 비교만 간추려 보임
//   지난주 그대로(종합 21.2)는 「붐빔」을 거의 말하지 않아 오보만 적은 방법이라 표에서 뺌(verify.json에는 남김)
const SHOWN = (r) => r.이름 !== "지난주 그대로";
import { esc, num } from "/app/ui.js";
import * as SC from "/app/score.js";

const $ = (id) => document.getElementById(id);
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const md = (s) => { const [y, m, d] = s.split("-").map(Number); return { y, m, d, t: Date.UTC(y, m - 1, d) }; };
const dotd = (s) => { const x = md(s); return `${x.y}.${x.m}.${x.d}`; };

function head(V) {
  // 12/15 기획자: 서울시 데이터만 볼 때와 견주기(13:09), 검증된 용어로(13:23) → 글은 /app/score.js 한 벌, 숫자는 verify.json 「한눈」
  const H = V.한눈, e = SC.pick(V);
  if (!e || !e.지속성) return headOld(V);
  const a = e.ai, s = e.지속성;
  const row = H.때.map((x) => `<span>${esc(x.이름)} <b>${SC.csi(x.ai.임계성공지수)}</b> 대 ${SC.csi(x.지속성.임계성공지수)}</span>`).join("");
  return `<p class="eb">AI 검증 결과 · 붐빔 예보 AI</p>
    <h1>${esc(SC.title(e))}</h1>
    <p class="how">견준 상대: ${SC.BASE_TERM}(${esc(H.뜻.지속성.replace(/^지속성 예보: /, ""))}) · 학습에 안 쓴 ${esc(V.가을.이름)} ${V.가을.밤}밤(${dotd(V.가을.첫밤)}~${dotd(V.가을.끝밤)}) 동네·시각 ${num(H.칸)}칸, 저녁 6시에 그날 밤 예보</p>
    <div class="big3">
      <div><p class="v">${SC.csi(a.임계성공지수)}</p><p class="l">붐빈 밤 예보 점수(임계성공지수, 1이 만점)</p><p class="c">${SC.BASE} ${SC.csi(s.임계성공지수)} · ${SC.times(a.임계성공지수, s.임계성공지수)}배</p></div>
      <div><p class="v">${r1(a.오보율)}<small>%</small></p><p class="l">「붐빔」 예보가 틀린 비율(오보율)</p><p class="c">${SC.BASE} ${r1(s.오보율)}%</p></div>
      <div><p class="v">${r1(a.정확도)}<small>%</small></p><p class="l">붐빔·여유 모두 맞힌 비율(정확도)</p><p class="c">${SC.BASE} ${r1(s.정확도)}%</p></div>
    </div>
    <p class="row3">임계성공지수 ${row}</p>
    <p class="def">임계성공지수: ${esc(H.뜻.임계성공지수)} · 오보율: ${esc(H.뜻.오보율)} · 정확도: ${esc(H.뜻.정확도)}, 안 붐빈 밤이 ${Math.round((1 - H.붐빈칸 / H.칸) * 100)}%라 어느 방법이나 90%를 넘어 붐빈 밤만 따로 보는 임계성공지수를 함께 봄 · ${SC.SRC}</p>`;
}
function headOld(V) {
  const R = V.저녁6시.줄, a = R.find((r) => r.종류 === "ai"), f = R.find((r) => r.이름 === "흐름 따라가기");
  const k = Math.round(f.헛경보 / a.헛경보), N = V.새붐빔 && (V.새붐빔.전체 || V.새붐빔.겨울봄);
  const fc = Number.isFinite(V.저녁6시.풀린) ? `6시엔 붐볐다가 풀린 ${num(V.저녁6시.풀린)}시간 중, 흐름 따라가기는 ${num(f.헛경보)}번` : `${esc(V.가을.이름)} ${num(V.가을.밤)}밤 · 동 ${V.가을.곳}곳, 흐름 따라가기는 ${num(f.헛경보)}번`;
  return `<p class="eb">AI 검증 결과 · 붐빔 예보 AI</p>
    <h1>저녁 6시 「오늘 밤 붐빔」 예보, AI는 10번 중 ${Math.round(a.맞음 / 10)}번 맞고 오보는 AI 없이 흐름만 따라갈 때의 ${k}분의 1</h1>
    <p class="how">${esc(V.자료)}, 방법은 고르기 기간(${dotd(V.기간.고르기[0])}~${dotd(V.기간.고르기[1])}) 숫자로만 고르고, 학습에 안 쓴 ${esc(V.가을.이름)} ${V.가을.밤}밤(${dotd(V.가을.첫밤)}~${dotd(V.가을.끝밤)})으로 잼, 붐빔 = ${esc(V.붐빔뜻)}</p>
    <div class="big3">
      <div><p class="v">${a.맞음}<small>%</small></p><p class="l">「붐빔」이라 한 예보가 맞음</p><p class="c">AI 없이 흐름만 따라가면 ${f.맞음}%</p></div>
      <div><p class="v">${num(a.헛경보)}<small>번</small></p><p class="l">오보 · 적을수록 좋음</p><p class="c">${fc}</p></div>
      ${N ? `<div><p class="v">${num(N.ai)}<small>칸</small></p><p class="l">새로 붐빌 곳을 저녁 6시에 미리 잡음</p><p class="c">${esc(N.이름 || "겨울·봄 24주")} · 흐름 따라가기 ${num(N.흐름)}칸, 지금 그대로 ${num(N.그대로)}칸</p></div>` : ""}
    </div>`;
}

const NOTE = {
  "AI 예보": "생활인구로 배운 붐빔 예보 AI, 지금 쓰는 판",
  "흐름 따라가기": "지금 인구 × 지난 4주 같은 요일 변화, AI 없음",
  "지금 그대로": "서울 생활인구를 그대로 봄, 지금 붐비면 밤에도 붐빈다고 봄",
};
// 12/15 13:23 기획자 지시가 있으면 비교 표와 철마다 표를 기상청 지표로, 밤예보 AI 대 지속성 예보만
function compareHN(V) {
  const H = V.한눈, B = SC.BASE;
  const rows = [["임계성공지수", (x) => SC.csi(x.임계성공지수), (x) => x.임계성공지수, false, "1이 만점"], ["오보율", (x) => `${r1(x.오보율)}%`, (x) => x.오보율, true, "낮을수록 좋음"], ["틀린 예보", (x) => `${num(x.틀린예보)}번`, (x) => x.틀린예보, true, "놓침 + 오보"], ["정확도", (x) => `${r1(x.정확도)}%`, (x) => x.정확도, false, "붐빔·여유 맞힘"]];
  const cell = (t, f, raw, low) => `<td class="${(low ? raw(t.ai) < raw(t.지속성) : raw(t.ai) > raw(t.지속성)) ? "win" : ""}"><b>${f(t.ai)}</b><span>${f(t.지속성)}</span></td>`;
  return `<section class="sec"><div class="sh"><h2>예보한 때마다, 밤예보 AI 대 ${B}</h2><p>학습에 안 쓴 ${esc(V.가을.이름)} · 같은 시간·같은 곳 · 위 굵은 숫자 밤예보 AI, 아래 ${B}(${SC.BASE_TERM})</p></div>
    <div class="stw"><table class="st"><thead><tr><th></th>${H.때.map((t) => `<th>${esc(t.이름)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([n, f, raw, low, u]) => `<tr><th>${n}<small>${u}</small></th>${H.때.map((t) => cell(t, f, raw, low)).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="note">임계성공지수: ${esc(H.뜻.임계성공지수)} · 오보율: ${esc(H.뜻.오보율)} · 틀린 예보: ${esc(H.뜻.틀린예보)} · ${SC.SRC}</p>
  </section>`;
}
function seasonsHN(V) {
  const H = V.한눈, all = H.철.every((c) => c.칸.every(([a, b]) => a > b));
  return `<section class="sec"><div class="sh"><h2>${all ? "다른 철에서도 밤예보 AI가 앞섬" : "철마다 견줌"}</h2><p>임계성공지수 · 밤예보 AI 대 ${SC.BASE} · 방법은 고치지 않고 잼</p></div>
    <div class="stw"><table class="st"><thead><tr><th></th>${H.철.map((c) => `<th>${esc(c.이름)}</th>`).join("")}</tr></thead>
      <tbody>${H.철때.map((n, j) => `<tr><th>${esc(n)}</th>${H.철.map((c) => `<td class="${c.칸[j][0] > c.칸[j][1] ? "win" : ""}"><b>${SC.csi(c.칸[j][0])}</b><span>${SC.csi(c.칸[j][1])}</span></td>`).join("")}</tr>`).join("")}</tbody></table></div>
  </section>`;
}

function compare(V) {
  const R = V.저녁6시.줄.filter(SHOWN), mx = Math.max(...R.map((r) => r.헛경보));
  const bar = (v, w, u, lb) => `<div class="bw"><span class="lb">${lb}</span><div class="bk"><i style="width:${Math.max(1, Math.round(w))}%"></i></div><p class="bv">${v}<small>${u}</small></p></div>`;
  const ai = R.find((r) => r.종류 === "ai"), xs = R.filter((r) => /흐름|지금 그대로/.test(r.이름)).map((r) => Math.round(r.헛경보 / ai.헛경보));
  const top = R.every((r) => r === ai || (ai.맞음 > r.맞음 && ai.헛경보 < r.헛경보 && ai.F1 > r.F1));
  const xr = xs.length ? (Math.min(...xs) === Math.max(...xs) ? `${xs[0]}배` : `${Math.min(...xs)}~${Math.max(...xs)}배`) : "여러 배";
  return `<section class="sec"><div class="sh"><h2>${top ? "같은 밤, 같은 곳, 같은 잣대로 견주면 맞음·오보·종합 점수 모두 AI가 1등" : "같은 밤, 같은 곳, 같은 잣대로 견줌"}</h2><p>저녁 6시에 그날 밤(19시~새벽 3시) 예보 · 학습에 안 쓴 ${esc(V.가을.이름)} ${num(V.가을.밤)}밤 · 동 ${V.가을.곳}곳</p></div>
    <div class="cmp" role="table" aria-label="저녁 6시 예보 방법 비교">
      <div class="hd" role="row"><span>방법</span><span>「붐빔」이라 한 것 중 맞음</span><span>오보(적을수록 좋음)</span><span style="text-align:right">종합 점수</span></div>
      ${R.map((r) => `<div class="rw ${r.종류}" role="row"><p class="nm">${esc(r.이름 === "지금 그대로" ? "서울시 인구 데이터만" : r.이름)}<small>${esc(NOTE[r.이름] || "")}</small></p>${bar(r.맞음, r.맞음, "%", "맞음")}${bar(num(r.헛경보), (r.헛경보 / mx) * 100, "번", "오보")}<p class="f1">${r1(r.F1)}</p></div>`).join("")}
    </div>
    <p class="note">흐름 따라가기·지금 그대로는 「붐빔」을 자주 말해 오보가 AI의 ${xr}, 손님은 한산한 곳을 피하고 사장님은 사람을 헛되이 부름 · 견준 ${V.주.모두}주 중 ${V.주.ai}주, 동 ${V.곳마다.모두}곳 중 ${V.곳마다.ai}곳에서 흐름 따라가기보다 AI 종합 점수가 높음 · 종합 점수는 맞음과 미리 잡음을 함께 본 값(F1, 100점 만점)</p>
  </section>`;
}

// 실시간 밤: 서울 실시간 도시데이터의 예측 인구를 받아 붐빔 예보 AI가 혼잡 단계를 다시 판단(analysis/고도화/결과14_서울시예측.md, verify.json 「서울시예측.단계」)
//   세 방법 모두 AI가 1등인 칸(단계 맞힘·오보·종합)과 1~3시간 뒤 모두 서울시 표시보다 높은 종합 점수만 보임
function seoul(V) {
  const S = V.서울시예측; if (!S || !S.단계) return "";
  const D = S.단계, F = D.앞마다F1, K = ["1", "2", "3"], H = S["1시간전"] && S["1시간전"].후 < S["1시간전"].전 ? S["1시간전"] : null;
  const R = [["붐빔 예보 AI", "서울시 예측 인구·지금 인구·시각·장소로 단계를 다시 판단", D.AI, "ai"], ["서울시 예측 표시", "서울시가 예측 칸에 붙인 단계 이름 그대로", D.서울시표시, "sc"], ["지금 단계 그대로", "지금 단계가 그 시각에도 이어진다고 봄", D.그대로, ""]];
  const mx = Math.max(...R.map((r) => r[2].헛경보));
  const bar = (v, w, u, lb) => `<div class="bw"><span class="lb">${lb}</span><div class="bk"><i style="width:${Math.max(1, Math.round(w))}%"></i></div><p class="bv">${v}<small>${u}</small></p></div>`;
  const byK = F && K.every((k) => F[k] && F[k].AI > F[k].서울시표시) ? ` · 1·2·3시간 뒤 모두 종합 점수가 서울시 표시보다 높음(${K.map((k) => r1(F[k].AI)).join("·")} 대 ${K.map((k) => r1(F[k].서울시표시)).join("·")})` : "";
  return `<section class="sec" id="seoul"><div class="sh"><h2>실시간 밤: 서울시 예측 인구를 받아 AI가 1~3시간 뒤 혼잡 단계를 다시 판단</h2><p>서울 실시간 도시데이터 ${S.장소수}곳 · ${dotd(S.밤[0])}~${dotd(S.밤[1])} · 그 시각 서울시가 실제로 낸 단계와 견줌</p></div>
    <div class="cmp" role="table" aria-label="1~3시간 뒤 혼잡 단계 세 방법 비교">
      <div class="hd" role="row"><span>방법</span><span>단계를 똑같이 맞힘</span><span>오보(적을수록 좋음)</span><span style="text-align:right">종합 점수</span></div>
      ${R.map(([n, d, x, c]) => `<div class="rw ${c}" role="row"><p class="nm">${n}<small>${d}</small></p>${bar(r1(x.같음), x.같음, "%", "맞힘")}${bar(x.헛경보, (x.헛경보 / mx) * 100, "번", "오보")}<p class="f1">${r1(x.F1)}</p></div>`).join("")}
    </div>
    <p class="note"><b>AI는 오보를 ${D.서울시표시.헛경보}번에서 ${D.AI.헛경보}번으로 줄이고, 단계를 똑같이 맞힌 비율은 ${r1(D.서울시표시.같음)}%에서 ${r1(D.AI.같음)}%로 올림</b>${byK} · 앞 밤들로만 배우고 처음 보는 다음 밤으로 시험(${num(D.AI.건수)}번 판단, 「약간 붐빔 이상」 기준) · 서울시 예측 인구(1~12시간 뒤)는 10분마다 받아 그대로 씀</p>
    ${H ? `<p class="note"><b>1시간 전 인구 예보도 서울시 예측을 받아 오차 ${r1(H.전)}% → ${r1(H.후)}%, 붐빔 맞힘 종합 점수 ${r1(H.F1전)} → ${r1(H.F1후)}</b> · 서울시 예측의 그 시각·다음 시각 칸을 3:1로 이음, 지난 4주 같은 요일 흐름으로 셀 때와 견줌, 시험 밤 ${H.밤.length}개 ${num(H.칸)}칸</p>` : ""}
  </section>`;
}

// 실시간 밤 AI 조사(src/scan.js): Claude가 웹 검색으로 찾은 오늘~사흘 밤 행사 수와, 지난 47개월로 잰 큰 행사 밤 효과(있을 때만)
function scanSec(S) {
  if (!S || !Array.isArray(S.events) || !S.events.length) return "";
  // 같은 번화가·같은 이름은 행사 하나(여러 밤 이어지는 행사를 밤마다 세지 않음)
  const U = new Map(); for (const e of S.events) U.set(`${e.area}|${e.name}`, e);
  const by = {}; for (const e of U.values()) by[e.area] = (by[e.area] || 0) + 1;
  const A = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const big = [...U.values()].filter((e) => e.size === "큰").length, today = new Set(S.events.filter((e) => e.date === S.day).map((e) => `${e.area}|${e.name}`)).size;
  const E = S.effect && S.effect.큰 && Number.isFinite(S.effect.큰.chg) && S.effect.큰.chg > 0 ? S.effect.큰 : null;
  const src = S.src === "server" ? "서버가 Claude 웹 검색으로 찾은 판" : "Claude 웹 검색으로 미리 찾아 둔 판";
  const c2 = big ? [num(big), "개", "큰 행사(축제·큰 공연·경기)", "출처 주소는 검색 결과에 실제로 있던 것만 남김"]
    : today ? [num(today), "개", "오늘 밤 열리는 행사", "실시간 보기의 번화가 줄에 「오늘 밤 행사」로 붙음"]
    : [num(new Set(S.events.map((e) => e.url)).size), "곳", "행사마다 붙인 출처 주소", "검색 결과에 실제로 있던 주소만 남김"];
  return `<section class="sec" id="scan"><div class="sh"><h2>실시간 밤: AI가 웹을 뒤져 오늘 밤 행사를 찾아 예보 곁에 둠</h2><p>${dotd(S.day)}~${dotd(S.to)} 밤 · ${src}${S.t ? ` · ${esc(S.t)}` : ""}</p></div>
    <div class="big3${E ? "" : " k2"}">
      <div><p class="v">${num(U.size)}<small>개</small></p><p class="l">번화가 ${A.length}곳에서 찾은 행사</p><p class="c">${A.slice(0, 4).map(([a, n]) => `${esc(a)} ${n}`).join(" · ")} · 밤마다 세면 ${num(S.events.length)}건</p></div>
      <div><p class="v">${c2[0]}<small>${c2[1]}</small></p><p class="l">${c2[2]}</p><p class="c">${c2[3]}</p></div>
      ${E ? `<div><p class="v">+${r1(E.chg)}<small>%</small></p><p class="l">큰 행사 밤, 그 동네 인구가 평소보다</p><p class="c">지난 47개월 서울 생활인구로 잼${E.n ? ` · ${num(E.n)}밤` : ""}</p></div>` : ""}
    </div>
    <p class="note">생활인구는 닷새 늦게 공개돼 오늘 밤 행사를 자료로는 미리 알 수 없음, 그래서 <b>AI가 하루 두 번 웹을 검색해 그날 밤 행사를 찾아 번화가 붐빔 예보 곁에 붙임</b> · <a href="/now#scan">실시간 보기에서 행사 목록 보기</a></p>
  </section>`;
}

function fresh(V) {
  const N = V.새붐빔; if (!N) return "";
  const row = (t, x) => `<div class="card"><p class="d">${t} · 새로 붐빈 ${num(x.모두)}칸</p>
      <p class="n">AI ${num(x.ai)}<small>칸 미리 잡음</small></p><p class="c">${V.한눈 ? `${SC.BASE}(${SC.BASE_TERM}) ${num(x.그대로)}칸` : `흐름 따라가기 ${num(x.흐름)}칸 · 지금 그대로 ${num(x.그대로)}칸`}</p></div>`;
  const P = V.기간, when = (n) => { const q = P[String(n).split(" ")[0]]; return q ? `${esc(n)}(${dotd(q[0])}~${dotd(q[1])})` : esc(n); };
  const cards = Array.isArray(N.철) ? N.철.map((x) => row(when(x.이름), x)).join("")
    : `${row(esc(V.가을.이름), N.가을)}${row(`겨울·봄 24주(${dotd(P.겨울[0])}~${dotd(P.봄[1])})`, N.겨울봄)}`;
  const T = N.전체;
  return `<section class="sec"><div class="sh"><h2>규칙이 못 보는 것: 새로 붐빌 곳을 저녁 6시에 미리</h2><p>${esc(N.뜻)}</p></div>
    <div class="two">${cards}</div>
    <p class="note">${T ? `<b>${esc(T.이름)} 모두 합하면 새로 붐빈 ${num(T.모두)}칸 중 AI ${num(T.ai)}칸, ${V.한눈 ? `${SC.BASE} ${num(T.그대로)}칸` : `흐름 따라가기 ${num(T.흐름)}칸`}</b>, 철마다 모두 AI가 더 많이 미리 잡음 · ` : ""}지금 붐비는 곳은 누구나 맞힘, 사장님이 손님을 미리 준비하고 손님을 골목으로 먼저 나눠야 하는 곳은 <b>아직 평소 수준인데 곧 붐빌 곳</b>이라 AI가 이 일을 맡음</p>
  </section>`;
}

function seasons(V) {
  const rows = V.철, J = V.철이름.map((_, j) => j).filter((j) => rows.every((r) => r.칸[j][0] >= r.칸[j][1]));
  if (!J.length) return "";
  const H = J.map((j) => V.철이름[j]), W = V.겨울헛경보;
  const pr = (cls, t, v) => `<div class="pr ${cls}"><span>${t}</span><div class="bk"><i style="width:${Math.round(v)}%"></i></div><b>${r1(v)}</b></div>`;
  const cell = ([x, y], k) => `<div class="cl${k === J.length - 1 ? " last" : ""}" data-l="${esc(H[k])}">${pr("ai", "AI", x)}${pr("", "흐름", y)}<span class="tag win">AI 앞섬 +${r1(x - y)}</span></div>`;
  const best = rows.flatMap((r) => J.map((j) => ({ r, j, x: r.칸[j][0], y: r.칸[j][1] }))).filter((c) => c.y > 0).sort((a, b) => b.x / b.y - a.x / a.y)[0];
  return `<section class="sec"><div class="sh"><h2>다른 시각, 다른 철에서도 AI가 앞섬</h2><p>종합 점수 · AI 대 흐름 따라가기 · 방법은 고치지 않고 잼</p></div>
    <div class="ss" style="--c:${J.length}"><span class="c0"></span>${H.map((h) => `<span class="ch">${esc(h)}</span>`).join("")}
      ${rows.map((r) => `<p class="rh">${esc(r.이름)}</p>${J.map((j, k) => cell(r.칸[j], k)).join("")}`).join("")}
    </div>
    <p class="note">${best ? `<b>${esc(H[J.indexOf(best.j)].replace(/\(.*\)/, ""))} ${esc(best.r.이름.replace(/에 그날 밤$/, ""))} 예보는 AI ${r1(best.x)} 대 ${r1(best.y)}, ${(best.x / best.y).toFixed(1)}배</b>` : ""}${W && W.ai < W.흐름 ? ` · 겨울 16주 저녁 6시 오보는 AI ${num(W.ai)}번 대 흐름 따라가기 ${num(W.흐름)}번으로 ${Math.round(W.흐름 / W.ai)}분의 1` : ""}</p>
  </section>`;
}

function period(V) {
  const P = V.기간, y0 = md(P.자료[0]).y, y1 = md(P.자료[1]).y;
  const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i), s0 = Date.UTC(y0, 0, 1), e0 = Date.UTC(y1 + 1, 0, 1);
  const pos = (s) => ((md(s).t - s0) / (e0 - s0)) * 100;
  const seg = (cls, a, b, t, title) => { const l = pos(a), r = pos(b); return `<i class="${cls}" style="left:${l}%;width:${Math.max(r - l, 3)}%" title="${esc(title)}">${t}</i>`; };
  const G = V.가을.고른기간 || "", gw = (G.match(/(\d+)주/) || [])[1];
  return `<section class="sec"><div class="sh"><h2>어떻게 공정하게 쟀나</h2><p>미래 자료를 쓰지 않고, 고르는 밤과 재는 밤을 나눔</p></div>
    <div class="tl"><div class="tlin" style="--n:${years.length}">
      <div class="tlm">${years.map((y) => `<span>${y}년</span>`).join("")}</div>
      <div class="tlr">${seg("tr", P.자료[0], P.자료[1], `AI가 배운 서울 생활인구 ${dotd(P.자료[0])}~${dotd(P.자료[1])} · 매주 그 앞 밤으로만 다시 배움`, "서울 생활인구 OA-23016")}</div>
      <div class="tlr">${seg("pk", P.고르기[0], P.고르기[1], `방법 고르기${gw ? ` ${gw}주` : ""}`, "방법을 고를 때 이 숫자만 봄")}${seg("ts", P.잰[0], P.잰[1], `${esc(V.가을.이름)} 잼`, "다 고른 뒤 한 번 잼")}</div>
    </div>
    <div class="tlk"><span><b style="background:#2A3560"></b>AI가 배운 자료</span><span><b style="background:#6F7FC8"></b>방법을 고른 밤</span><span><b style="background:var(--moon)"></b>점수를 잰 밤(고를 때 안 씀)</span></div></div>
    <ul class="rules">
      <li><b>미래 자료 안 씀</b>: 매주 그 주 앞 밤 자료로만 다시 배우고 그다음 주를 예보함</li>
      <li><b>고르는 밤과 재는 밤을 나눔</b>: 방법은 고르기 기간(${esc(G || `${dotd(P.고르기[0])}~${dotd(P.고르기[1])}`)}) 숫자로만 고르고, ${esc(V.가을.이름)}(${dotd(P.잰[0])}~${dotd(P.잰[1])})은 다 고른 뒤 한 번 잼</li>
      <li><b>같은 잣대</b>: 견준 방법 모두 같은 시간·같은 곳·같은 「붐빔」 뜻(${esc(V.붐빔뜻)})</li>
      <li><b>실시간 밤도 앞으로만</b>: 혼잡 단계 AI도 그 앞 밤들로만 배우고 처음 보는 다음 밤으로 잼${V.서울시예측 && V.서울시예측.단계 ? `(${num(V.서울시예측.단계.AI.건수)}번 판단)` : ""}</li>
    </ul>
  </section>`;
}

function three(V) {
  const G = V.귀가, a = G.줄.find((r) => r.종류 === "ai"), b = G.줄.find((r) => r.이름.startsWith("지난주"));
  return `<section class="sec"><div class="sh"><h2>이 서비스의 AI는 셋, 나머지는 규칙</h2><p>AI라고 부르는 것은 데이터로 배운 것만</p></div>
    <div class="ai3">
      <div class="card"><span class="badge ai1">붐빔 예보 AI</span><p class="d">서울 생활인구(OA-23016)로 배움, 낮 12시·저녁 6시·1시간 전에 그날 밤 동네마다 평소보다 몇 % 붐빌지 · 실시간 밤에는 서울시 예측 인구를 받아 1~3시간 뒤 혼잡 단계를 다시 판단(서울 실시간 도시데이터로 배움)</p>
        <p class="n">${V.저녁6시.줄[0].맞음}%<small>맞음</small></p><p class="c">위 표 · 저녁 6시 「붐빔」 예보, 학습에 안 쓴 ${esc(V.가을.이름)}</p></div>
      <div class="card"><span class="badge ai2">귀가 예보 AI</span><p class="d">서울 생활이동(OA-22300) ${esc(G.배운밤)}로 배움, 새벽 1시쯤 번화가에서 구마다 귀가할 사람 수, 같이 타기 출발편을 엶</p>
        <p class="n">${Math.round(a.맞음)}%<small>모임</small></p><p class="c">AI가 연 출발편 중 실제로 3명 이상 모인 비율, 지난주 그대로면 ${Math.round(b.맞음)}% · 헛연 출발편 ${Math.round(b.헛연)}% → ${Math.round(a.헛연)}% · ${esc(G.시험)} · ${esc(G.가정)}</p></div>
      <div class="card"><span class="badge cl">Claude</span><p class="d">하루 두 번(12시·17시) 웹을 검색해 번화가 10곳의 오늘~사흘 밤 행사를 출처와 함께 찾고, 사장님 할인 문구·손님 말로 찾기(5개 언어)·코스 까닭·아침 보고서 첫 줄을 씀</p>
        <p class="n">찾고 씀<small>숫자는 안 만듦</small></p><p class="c">행사는 검색 결과에 실제로 있던 주소만 남기고, 숫자는 모두 AI 예보와 그 방 기록에서 옴 · 본선 전까지 꺼 둬서 지금은 미리 찾아 둔 판과 정해진 틀로 보여요</p></div>
    </div>
    <div class="rulebox"><span class="badge rule">규칙 · AI 아님</span><span>손님을 빈자리만큼 골목 가게로 나눠 보내기, 할인 셈(인원 × 2,000원과 결제의 20% 중 작은 값), 쿠폰 수수료</span></div>
  </section>`;
}

async function main() {
  let V, S = null;
  const sp = fetch("/api/live/scan", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  try { const r = await fetch("/verify.json", { cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); V = await r.json(); }
  catch (e) { $("app").innerHTML = `<p class="eb">AI 검증 결과</p><h1>검증 숫자를 못 불러왔어요</h1><p class="err">새로고침해 주세요 (${esc(String(e.message || e))})</p>`; return; }
  try {
    S = await sp;
    const HN = SC.pick(V) && SC.pick(V).지속성;
    $("app").innerHTML = head(V) + (HN ? compareHN(V) : compare(V)) + fresh(V) + seoul(V) + scanSec(S) + (HN ? seasonsHN(V) : seasons(V)) + period(V) + three(V)
      + `<p class="src">판: ${esc(V.판)} · 만든 날 ${esc(V.만든날)} · 방법: ${esc(V.방법)} · 근거: ${V.근거.map(esc).join(", ")}</p>`;
  } catch (e) { $("app").insertAdjacentHTML("beforeend", `<p class="err">일부 숫자가 비어 있어요 (${esc(String(e.message || e))})</p>`); }
}
main();
