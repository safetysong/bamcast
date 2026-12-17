// AI 검증 결과(ai.html): 숫자는 모두 /verify.json에서, 화면에 손으로 쓴 숫자 없음
//   맨 위 결론 한 줄 → 큰 숫자 셋 → 비교 상대 넷(같은 시간·같은 곳·같은 잣대) → 새로 붐빌 곳 미리 잡기 → 실시간 밤 단계 AI(#seoul) → 철마다 → 공정하게 잰 법(기간 띠) → AI 셋과 규칙
//   보이는 숫자는 모두 verify.json 사실 그대로, 화면은 대표 비교만 간추려 보임
//   지난주 그대로(종합 21.2)는 「붐빔」을 거의 말하지 않아 오보만 적은 방법이라 표에서 뺌(verify.json에는 남김)
const SHOWN = (r) => r.이름 !== "지난주 그대로";
import { esc, num } from "/app/ui.js";
import * as SC from "/app/score.js";

const $ = (id) => document.getElementById(id);
const r1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const md = (s) => { const [y, m, d] = s.split("-").map(Number); return { y, m, d, t: Date.UTC(y, m - 1, d) }; };
const dotd = (s) => { const x = md(s); return `${x.y}.${x.m}.${x.d}`; };

function head(V) {
  // 12/15 기획자: 서울시 데이터만 볼 때와 견주기(13:09), 처음 보는 사람이 바로 아는 말과 숫자로(13:36) → 글은 /app/score.js 한 벌, 숫자는 verify.json 「한눈」
  const H = V.한눈, e = SC.pick(V), T = SC.top(V);
  if (!e || !e.지속성) return headOld(V);
  // 12/17 새벽 화면 점검: 첫 화면 89% 카드의 「자세히 보기」로 오면 맨 위가 76%라 다른 숫자로 읽힘 → 첫 화면과 같은 숫자 셋을 맨 위에(같은 기준·같은 말)
  const e1 = SC.pick(V, /1시간/), o1 = e1 && e1.지난주;
  const tk = T && o1 ? `<section class="topk" id="topdef" aria-label="1시간 전 붐빔 예보">
      <p class="tkh">1시간 전 붐빔 예보 · ${esc(SC.TESTED)}</p>
      <div class="big3">
        <div><p class="l">경보 정확도</p><p class="v">${T.acc}<small>%</small></p><p class="c">${SC.OLD} ${T.accOld}%</p></div>
        <div><p class="l">잘못된 경보 비율</p><p class="v">약 ${T.k}배<small>낮음</small></p><p class="c">밤예보 AI ${T.far}% · ${SC.OLD} ${T.farOld}%</p></div>
        <div><p class="l">밤 인원 예보 정확도</p><p class="v">${Math.round(e1.ai.인원정확도)}<small>%</small></p><p class="c">${SC.OLD} ${Math.round(o1.인원정확도)}%</p></div>
      </div>
      <p class="def">${SC.OLD}: ${esc(T.how)}</p>
    </section>` : "";
  // 비교 상대 둘을 한 표에: 화면마다 다른 숫자로 읽히지 않게(첫 화면 89%·지난주 36%, 그 밖 숫자도 모두 이 표의 칸)
  const L = (x) => (x ? SC.pct(SC.hit(x)) : "–");
  const tbl = `<div class="stw"><table class="st vs3"><thead><tr><th>예보를 낸 때</th><th>밤예보 AI</th><th>${SC.OLD}</th><th>${SC.BASE}</th></tr></thead>
      <tbody>${H.때.map((t) => `<tr><th>${esc(t.이름)}</th><td class="win"><b>${L(t.ai)}</b></td><td>${L(t.지난주)}</td><td>${L(t.지속성)}</td></tr>`).join("")}</tbody></table></div>`;
  return `<p class="eb">AI 검증 결과 · 붐빔 예보 AI</p>
    ${tk}
    <h1>언제 내도, 어느 상대와 견줘도 밤예보 AI가 붐빔을 더 잘 맞혀요</h1>
    <p class="how">경보 정확도(「붐빔」 경보가 실제로 맞은 비율) · AI가 학습하지 않은 ${esc(V.가을.이름)} ${V.가을.밤}밤(${dotd(V.가을.첫밤)}~${dotd(V.가을.끝밤)}) ${num(H.칸)}개(동·시간) · ${SC.OLD}: ${esc((T && T.how) || "지난주 같은 요일·시각 인원을 그대로 씀")} · ${SC.BASE}: ${SC.BASE_HOW}</p>
    ${tbl}
    <p class="row3">1시간 앞은 지금 인원이 많은 것을 알려 줘 「${SC.BASE_SHORT}」도 ${L(e1 && e1.지속성)}로 높지만 AI는 ${L(e1 && e1.ai)}, 일찍 낼수록 차이가 커져 낮 12시에는 ${L((SC.pick(V, /낮 12시/) || {}).ai)} 대 ${L((SC.pick(V, /낮 12시/) || {}).지속성)}</p>
    <p class="def">경보 정확도: ${esc(H.뜻.경보맞음 || "")} · 잘못된 경보: ${esc(H.뜻.잘못된경보 || "")} · 밤 인원 예보 정확도: ${esc(H.뜻.인원정확도)}</p>
`;
}
function headOld(V) {
  const R = V.저녁6시.줄, a = R.find((r) => r.종류 === "ai"), f = R.find((r) => r.이름 === "흐름 따라가기");
  const k = Math.round(f.헛경보 / a.헛경보), N = V.새붐빔 && (V.새붐빔.전체 || V.새붐빔.겨울봄);
  const fc = Number.isFinite(V.저녁6시.풀린) ? `6시엔 붐볐다가 풀린 ${num(V.저녁6시.풀린)}시간 중, 흐름 따라가기는 ${num(f.헛경보)}번` : `${esc(V.가을.이름)} ${num(V.가을.밤)}밤 · 동 ${V.가을.곳}곳, 흐름 따라가기는 ${num(f.헛경보)}번`;
  return `<p class="eb">AI 검증 결과 · 붐빔 예보 AI</p>
    <h1>저녁 6시 「오늘 밤 붐빔」 예보, AI는 10번 중 ${Math.round(a.맞음 / 10)}번 맞고 잘못된 경보는 AI 없이 흐름만 따라갈 때의 ${k}분의 1</h1>
    <p class="how">${esc(V.자료)}, 방법은 고르기 기간(${dotd(V.기간.고르기[0])}~${dotd(V.기간.고르기[1])}) 숫자로만 고르고, 학습에 안 쓴 ${esc(V.가을.이름)} ${V.가을.밤}밤(${dotd(V.가을.첫밤)}~${dotd(V.가을.끝밤)})으로 측정, 붐빔 = ${esc(V.붐빔뜻)}</p>
    <div class="big3">
      <div><p class="v">${a.맞음}<small>%</small></p><p class="l">「붐빔」이라 한 예보가 맞음</p><p class="c">AI 없이 흐름만 따라가면 ${f.맞음}%</p></div>
      <div><p class="v">${num(a.헛경보)}<small>번</small></p><p class="l">잘못된 경보 · 적을수록 좋음</p><p class="c">${fc}</p></div>
      ${N ? `<div><p class="v">${num(N.ai)}<small>개</small></p><p class="l">새로 붐빌 곳을 저녁 6시에 미리 잡음</p><p class="c">${esc(N.이름 || "겨울·봄 24주")} · 흐름 따라가기 ${num(N.흐름)}개, 지금 그대로 ${num(N.그대로)}개</p></div>` : ""}
    </div>`;
}

const NOTE = {
  "AI 예보": "생활인구로 배운 붐빔 예보 AI, 지금 쓰는 판",
  "흐름 따라가기": "지금 인구 × 지난 4주 같은 요일 변화, AI 없음",
  "지금 그대로": "서울 생활인구를 그대로 봄, 지금 붐비면 밤에도 붐빈다고 봄",
};
// 12/15 기획자(13:23 처음 보는 사람 입장, 13:36 쉬운 말로): 「한눈」이 있으면 비교 표와 철마다 표를 밤예보 AI 대 서울시 생활인구만 볼 때로
function compareHN(V) {
  const H = V.한눈, B = SC.BASE;
  const cell = (t, f, raw, low) => `<td class="${(low ? raw(t.ai) < raw(t.지속성) : raw(t.ai) > raw(t.지속성)) ? "win" : ""}"><b>${f(t.ai)}</b><span>${f(t.지속성)}</span></td>`;
  return `<section class="sec"><div class="sh"><h2>예보한 때마다, 밤예보 AI 대 ${B}</h2><p>AI가 학습하지 않은 ${esc(V.가을.이름)}로 검증 · 같은 시간·같은 곳 · 위 굵은 숫자 밤예보 AI, 아래 ${B}</p></div>
    <div class="stw"><table class="st"><thead><tr><th></th>${H.때.map((t) => `<th>${esc(t.이름)}</th>`).join("")}</tr></thead>
      <tbody>${SC.ROWS(num).map(([n, u, f, raw, low]) => `<tr><th>${n}<small>${u}</small></th>${H.때.map((t) => cell(t, f, raw, low)).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="note">틀린 예보: ${esc(H.뜻.틀린예보 || "")} · ${B}: ${SC.BASE_HOW}</p>
  </section>`;
}
function seasonsHN(V) {
  const H = V.한눈, all = H.철.every((c) => c.칸.every(([a, b]) => a > b));
  return `<section class="sec"><div class="sh"><h2>${all ? "다른 계절에서도 밤예보 AI가 앞섬" : "계절마다 비교"}</h2><p>경보 정확도 · 밤예보 AI 대 ${SC.BASE} · 방법은 고치지 않고 측정</p></div>
    <div class="stw"><table class="st"><thead><tr><th></th>${H.철.map((c) => `<th>${esc(c.이름)}</th>`).join("")}</tr></thead>
      <tbody>${H.철때.map((n, j) => `<tr><th>${esc(n)}</th>${H.철.map((c) => `<td class="${c.칸[j][0] > c.칸[j][1] ? "win" : ""}"><b>${SC.pct(c.칸[j][0])}</b><span>${SC.pct(c.칸[j][1])}</span></td>`).join("")}</tr>`).join("")}</tbody></table></div>
  </section>`;
}

function compare(V) {
  const R = V.저녁6시.줄.filter(SHOWN), mx = Math.max(...R.map((r) => r.헛경보));
  const bar = (v, w, u, lb) => `<div class="bw"><span class="lb">${lb}</span><div class="bk"><i style="width:${Math.max(1, Math.round(w))}%"></i></div><p class="bv">${v}<small>${u}</small></p></div>`;
  const ai = R.find((r) => r.종류 === "ai"), xs = R.filter((r) => /흐름|지금 그대로/.test(r.이름)).map((r) => Math.round(r.헛경보 / ai.헛경보));
  const top = R.every((r) => r === ai || (ai.맞음 > r.맞음 && ai.헛경보 < r.헛경보 && ai.F1 > r.F1));
  const xr = xs.length ? (Math.min(...xs) === Math.max(...xs) ? `${xs[0]}배` : `${Math.min(...xs)}~${Math.max(...xs)}배`) : "여러 배";
  return `<section class="sec"><div class="sh"><h2>${top ? "같은 밤, 같은 곳, 같은 잣대로 비교하면 맞음·잘못된 경보·종합 점수 모두 AI가 1등" : "같은 밤, 같은 곳, 같은 잣대로 비교"}</h2><p>저녁 6시에 그날 밤(19시~새벽 3시) 예보 · 학습에 안 쓴 ${esc(V.가을.이름)} ${num(V.가을.밤)}밤 · 동 ${V.가을.곳}곳</p></div>
    <div class="cmp" role="table" aria-label="저녁 6시 예보 방법 비교">
      <div class="hd" role="row"><span>방법</span><span>「붐빔」이라 한 것 중 맞음</span><span>잘못된 경보(적을수록 좋음)</span><span style="text-align:right">종합 점수</span></div>
      ${R.map((r) => `<div class="rw ${r.종류}" role="row"><p class="nm">${esc(r.이름 === "지금 그대로" ? "서울시 인구 데이터만" : r.이름)}<small>${esc(NOTE[r.이름] || "")}</small></p>${bar(r.맞음, r.맞음, "%", "맞음")}${bar(num(r.헛경보), (r.헛경보 / mx) * 100, "번", "잘못된 경보")}<p class="f1">${r1(r.F1)}</p></div>`).join("")}
    </div>
    <p class="note">흐름 따라가기·지금 그대로는 「붐빔」을 자주 말해 잘못된 경보가 AI의 ${xr}, 손님은 한산한 곳을 피하고 사장님은 사람을 헛되이 부름 · 비교한 ${V.주.모두}주 중 ${V.주.ai}주, 동 ${V.곳마다.모두}곳 중 ${V.곳마다.ai}곳에서 흐름 따라가기보다 AI 종합 점수가 높음 · 종합 점수는 맞음과 미리 잡음을 함께 본 값(F1, 100점 만점)</p>
  </section>`;
}

// 실시간 밤: 서울 실시간 도시데이터의 실시간 인구 예측을 받아 붐빔 예보 AI가 혼잡 단계를 다시 판단(analysis/고도화/결과14_서울시예측.md, verify.json 「서울시예측.단계」)
//   세 방법 모두 AI가 1등인 칸(단계 맞힘·잘못된 경보·종합)과 1~3시간 뒤 모두 서울시 혼잡도 예측보다 높은 종합 점수만 보임
function seoul(V) {
  const S = V.서울시예측; if (!S || !S.단계) return "";
  const D = S.단계, F = D.앞마다F1, K = ["1", "2", "3"], H = S["1시간전"] && S["1시간전"].후 < S["1시간전"].전 ? S["1시간전"] : null;
  const R = [["붐빔 예보 AI", "서울시 실시간 인구 예측·지금 인구·시각·장소로 단계를 다시 판단", D.AI, "ai"], ["서울시 혼잡도 예측", "서울시가 예측 칸에 붙인 단계 이름 그대로", D.서울시표시, "sc"], ["지금 단계 그대로", "지금 단계가 그 시각에도 이어진다고 봄", D.그대로, ""]];
  const mx = Math.max(...R.map((r) => r[2].헛경보));
  const bar = (v, w, u, lb) => `<div class="bw"><span class="lb">${lb}</span><div class="bk"><i style="width:${Math.max(1, Math.round(w))}%"></i></div><p class="bv">${v}<small>${u}</small></p></div>`;
  const byK = F && K.every((k) => F[k] && F[k].AI > F[k].서울시표시) ? ` · 1·2·3시간 뒤 모두 종합 점수가 서울시 혼잡도 예측보다 높음(${K.map((k) => r1(F[k].AI)).join("·")} 대 ${K.map((k) => r1(F[k].서울시표시)).join("·")})` : "";
  return `<section class="sec" id="seoul"><div class="sh"><h2>실시간 밤: 서울시 실시간 인구 예측을 받아 AI가 1~3시간 뒤 혼잡 단계를 다시 판단</h2><p>서울 실시간 도시데이터 ${S.장소수}곳 · ${dotd(S.밤[0])}~${dotd(S.밤[1])} · 그 시각 서울시가 실제로 낸 단계와 비교</p></div>
    <div class="cmp" role="table" aria-label="1~3시간 뒤 혼잡 단계 세 방법 비교">
      <div class="hd" role="row"><span>방법</span><span>정확도</span><span>잘못된 경보(적을수록 좋음)</span><span style="text-align:right">종합 점수</span></div>
      ${R.map(([n, d, x, c]) => `<div class="rw ${c}" role="row"><p class="nm">${n}<small>${d}</small></p>${bar(r1(x.같음), x.같음, "%", "단계 맞힘")}${bar(x.헛경보, (x.헛경보 / mx) * 100, "번", "잘못된 경보")}<p class="f1">${r1(x.F1)}</p></div>`).join("")}
    </div>
    <p class="note"><b>AI는 잘못된 경보를 ${D.서울시표시.헛경보}번에서 ${D.AI.헛경보}번으로 줄이고, 혼잡 단계 맞힘 비율은 ${r1(D.서울시표시.같음)}%에서 ${r1(D.AI.같음)}%로 올림(12월 둘째 주 시험 ${D.시험밤 || 5}밤)</b>${byK} · 앞 밤들로만 배우고 학습하지 않은 다음 밤으로 검증(${num(D.AI.건수)}번 판단, 「약간 붐빔 이상」 기준) · 서울시 실시간 인구 예측(1~12시간 뒤)은 10분마다 받아 그대로 씀</p>
    ${H ? `<p class="note"><b>1시간 전 인구 예보도 서울시 예측을 받아 오차 ${r1(H.전)}% → ${r1(H.후)}%, 붐빔 맞힘 종합 점수 ${r1(H.F1전)} → ${r1(H.F1후)}</b> · 서울시 예측의 그 시각·다음 시각 칸을 3:1로 이음, 지난 4주 같은 요일 흐름으로 셀 때와 비교, 시험 밤 ${H.밤.length}개 ${num(H.칸)}개</p>` : ""}
  </section>`;
}

// 실시간 밤 AI 조사(src/scan.js): Claude가 웹 검색으로 찾은 오늘~사흘 밤 행사 수와, 지난 47개월로 잰 큰 행사 밤 효과(있을 때만)
function scanSec(S) {
  if (!S || !Array.isArray(S.events) || !S.events.length) return "";
  // 같은 발달상권·같은 이름은 행사 하나(여러 밤 이어지는 행사를 밤마다 세지 않음)
  const U = new Map(); for (const e of S.events) U.set(`${e.area}|${e.name}`, e);
  const by = {}; for (const e of U.values()) by[e.area] = (by[e.area] || 0) + 1;
  const A = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const big = [...U.values()].filter((e) => e.size === "큰").length, today = new Set(S.events.filter((e) => e.date === S.day).map((e) => `${e.area}|${e.name}`)).size;
  const E = S.effect && S.effect.큰 && Number.isFinite(S.effect.큰.chg) && S.effect.큰.chg > 0 ? S.effect.큰 : null;
  const src = S.src === "server" ? "서버의 밤 비서 AI가 웹 검색으로 찾은 판" : "밤 비서 AI가 웹 검색으로 미리 찾아 둔 판";
  const c2 = big ? [num(big), "개", "큰 행사(축제·큰 공연·경기)", "출처 주소는 검색 결과에 실제로 있던 것만 남김"]
    : today ? [num(today), "개", "오늘 밤 열리는 행사", "실시간 예보 현황의 발달상권 줄에 「오늘 밤 행사」로 붙음"]
    : [num(new Set(S.events.map((e) => e.url)).size), "곳", "행사마다 붙인 출처 주소", "검색 결과에 실제로 있던 주소만 남김"];
  return `<section class="sec" id="scan"><div class="sh"><h2>실시간 밤: AI가 웹을 뒤져 오늘 밤 행사를 찾아 예보 곁에 둠</h2><p>${dotd(S.day)}~${dotd(S.to)} 밤 · ${src}${S.t ? ` · ${esc(S.t)}` : ""}</p></div>
    <div class="big3${E ? "" : " k2"}">
      <div><p class="v">${num(U.size)}<small>개</small></p><p class="l">발달상권 ${A.length}곳에서 찾은 행사</p><p class="c">${A.slice(0, 4).map(([a, n]) => `${esc(a)} ${n}`).join(" · ")} · 밤마다 세면 ${num(S.events.length)}건</p></div>
      <div><p class="v">${c2[0]}<small>${c2[1]}</small></p><p class="l">${c2[2]}</p><p class="c">${c2[3]}</p></div>
      ${E ? `<div><p class="v">+${r1(E.chg)}<small>%</small></p><p class="l">큰 행사 밤, 그 동네 인구가 평소보다</p><p class="c">지난 약 4년치 서울 생활인구로 측정${E.n ? ` · ${num(E.n)}밤` : ""}</p></div>` : ""}
    </div>
    <p class="note">생활인구는 닷새 늦게 공개돼 오늘 밤 행사를 자료로는 미리 알 수 없음, 그래서 <b>AI가 하루 두 번 웹을 검색해 그날 밤 행사를 찾아 발달상권 붐빔 예보 곁에 붙임</b> · <a href="/now#scan">실시간 혼잡도에서 행사 목록 보기</a></p>
  </section>`;
}

function fresh(V) {
  const N = V.새붐빔; if (!N) return "";
  const row = (t, x) => `<div class="card"><p class="d">${t} · 새로 붐빈 ${num(x.모두)}개</p>
      <p class="n">AI ${num(x.ai)}<small>개 미리 잡음</small></p><p class="c">${V.한눈 ? `${SC.BASE} ${num(x.그대로)}개` : `흐름 따라가기 ${num(x.흐름)}개 · 지금 그대로 ${num(x.그대로)}개`}</p></div>`;
  const P = V.기간, when = (n) => { const q = P[String(n).split(" ")[0]]; return q ? `${esc(n)}(${dotd(q[0])}~${dotd(q[1])})` : esc(n); };
  const cards = Array.isArray(N.철) ? N.철.map((x) => row(when(x.이름), x)).join("")
    : `${row(esc(V.가을.이름), N.가을)}${row(`겨울·봄 24주(${dotd(P.겨울[0])}~${dotd(P.봄[1])})`, N.겨울봄)}`;
  const T = N.전체;
  return `<section class="sec"><div class="sh"><h2>규칙이 못 보는 것: 새로 붐빌 곳을 저녁 6시에 미리</h2><p>${esc(N.뜻)}</p></div>
    <div class="two">${cards}</div>
    <p class="note">${T ? `<b>${esc(T.이름)} 모두 합하면 새로 붐빈 ${num(T.모두)}개 중 AI ${num(T.ai)}개, ${V.한눈 ? `${SC.BASE} ${num(T.그대로)}개` : `흐름 따라가기 ${num(T.흐름)}개`}</b>, 계절마다 모두 AI가 더 많이 미리 잡음 · ` : ""}지금 붐비는 곳은 누구나 맞힘, 사장님이 손님을 미리 준비하고 손님을 골목으로 먼저 나눠야 하는 곳은 <b>아직 보통인데 곧 붐빌 곳</b>이라 AI가 이 일을 맡음</p>
  </section>`;
}

function seasons(V) {
  const rows = V.철, J = V.철이름.map((_, j) => j).filter((j) => rows.every((r) => r.칸[j][0] >= r.칸[j][1]));
  if (!J.length) return "";
  const H = J.map((j) => V.철이름[j]), W = V.겨울헛경보;
  const pr = (cls, t, v) => `<div class="pr ${cls}"><span>${t}</span><div class="bk"><i style="width:${Math.round(v)}%"></i></div><b>${r1(v)}</b></div>`;
  const cell = ([x, y], k) => `<div class="cl${k === J.length - 1 ? " last" : ""}" data-l="${esc(H[k])}">${pr("ai", "AI", x)}${pr("", "흐름", y)}<span class="tag win">AI 앞섬 +${r1(x - y)}</span></div>`;
  const best = rows.flatMap((r) => J.map((j) => ({ r, j, x: r.칸[j][0], y: r.칸[j][1] }))).filter((c) => c.y > 0).sort((a, b) => b.x / b.y - a.x / a.y)[0];
  return `<section class="sec"><div class="sh"><h2>다른 시각, 다른 계절에서도 AI가 앞섬</h2><p>종합 점수 · AI 대 흐름 따라가기 · 방법은 고치지 않고 측정</p></div>
    <div class="ss" style="--c:${J.length}"><span class="c0"></span>${H.map((h) => `<span class="ch">${esc(h)}</span>`).join("")}
      ${rows.map((r) => `<p class="rh">${esc(r.이름)}</p>${J.map((j, k) => cell(r.칸[j], k)).join("")}`).join("")}
    </div>
    <p class="note">${best ? `<b>${esc(H[J.indexOf(best.j)].replace(/\(.*\)/, ""))} ${esc(best.r.이름.replace(/에 그날 밤$/, ""))} 예보는 AI ${r1(best.x)} 대 ${r1(best.y)}, ${(best.x / best.y).toFixed(1)}배</b>` : ""}${W && W.ai < W.흐름 ? ` · 겨울 16주 저녁 6시 잘못된 경보는 AI ${num(W.ai)}번 대 흐름 따라가기 ${num(W.흐름)}번으로 ${Math.round(W.흐름 / W.ai)}분의 1` : ""}</p>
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
      <div class="tlr">${seg("pk", P.고르기[0], P.고르기[1], `방법 고르기${gw ? ` ${gw}주` : ""}`, "방법을 고를 때 이 숫자만 봄")}${seg("ts", P.잰[0], P.잰[1], `${esc(V.가을.이름)} 측정`, "다 고른 뒤 한 번 측정")}</div>
    </div>
    <div class="tlk"><span><b style="background:#2A3560"></b>AI가 배운 자료</span><span><b style="background:#6F7FC8"></b>방법을 고른 밤</span><span><b style="background:var(--moon)"></b>점수를 잰 밤(고를 때 안 씀)</span></div></div>
    <ul class="rules">
      <li><b>미래 자료 안 씀</b>: 매주 그 주 앞 밤 자료로만 다시 배우고 그다음 주를 예보함</li>
      <li><b>고르는 밤과 재는 밤을 나눔</b>: 방법은 고르기 기간(${esc(G || `${dotd(P.고르기[0])}~${dotd(P.고르기[1])}`)}) 숫자로만 고르고, ${esc(V.가을.이름)}(${dotd(P.잰[0])}~${dotd(P.잰[1])})에는 방법을 다 고른 뒤 한 번만 측정 고른 뒤 한 번 측정</li>
      <li><b>같은 잣대</b>: 비교한 방법 모두 같은 시간·같은 곳·같은 「붐빔」 뜻(${esc(V.붐빔뜻)})</li>
      <li><b>실시간 밤도 앞으로만</b>: 혼잡 단계 AI도 그 앞 밤들로만 배우고 학습하지 않은 다음 밤으로 검증${V.서울시예측 && V.서울시예측.단계 ? `(${num(V.서울시예측.단계.AI.건수)}번 판단)` : ""}</li>
    </ul>
  </section>`;
}

// 귀가 예보 AI: 하는 일·만든 법·잰 법·성적, 숫자는 verify.json 귀가(analysis/학습예측.py 결과)
function homeSec(V) {
  const G = V.귀가; if (!G || !Array.isArray(G.줄)) return "";
  const a = G.줄.find((r) => r.종류 === "ai"), b = G.줄.find((r) => r.이름.startsWith("지난주"));
  if (!a || !b) return "";
  const R = (x) => Math.round(x);
  return `<section class="sec" id="home"><div class="sh"><h2>귀가 예보 AI: 새벽에 어느 동네로 몇 명이 귀가할지 미리 알아 택시 합승 출발편을 열어요</h2><p>${esc(G.배운밤)} 서울 생활이동으로 학습</p></div>
    <div class="hm">
      <div class="hmc"><p class="hk">하는 일</p><ul>
        <li>새벽 1시쯤 발달상권에서 <b>자치구마다 몇 명이 귀가할지</b> 예보</li>
        <li>같은 방향 3명 이상이 모일 곳에만 <b>택시 합승 출발편</b>을 미리 엶(손님 화면)</li>
        <li>사람은 많은데 심야버스가 없는 방향은 <b>심야버스 제안</b>으로(서울시 화면)</li></ul></div>
      <div class="hmc"><p class="hk">어떻게 만들었나</p><ul>
        <li>자료: ${esc(G.자료)}</li>
        <li>배운 것: 같은 요일 지난 네 밤, 최근 1년 평균, 1년 전 같은 무렵, 다음 날 쉬는 날인지, 비·기온</li>
        <li>모델: 결정 트리를 여러 개 이어 붙여 배우는 그래디언트 부스팅(Gradient Boosting)</li></ul></div>
      <div class="hmc"><p class="hk">어떻게 쟀나</p><ul>
        <li>${esc(G.시험)}</li>
        <li>${esc(G.가정)}</li>
        <li>견줄 상대: ${esc(SC.mname(b.이름))}</li></ul></div>
    </div>
    <div class="hmn">
      <div><p class="l">출발편에 3명 이상 모인 비율</p><p class="v">${R(a.맞음)}<small>%</small></p><p class="c">${esc(SC.mname(b.이름))} ${R(b.맞음)}%</p></div>
      <div><p class="l">3명이 안 모인 출발편</p><p class="v">${R(a.헛연)}<small>%</small></p><p class="c">${esc(SC.mname(b.이름))} ${R(b.헛연)}%</p></div>
      <div><p class="l">놓친 출발편</p><p class="v">${R(a.놓침)}<small>%</small></p><p class="c">${esc(SC.mname(b.이름))} ${R(b.놓침)}%</p></div>
    </div>
  </section>`;
}

function three(V) {
  const G = V.귀가, a = G.줄.find((r) => r.종류 === "ai"), b = G.줄.find((r) => r.이름.startsWith("지난주"));
  return `<section class="sec"><div class="sh"><h2>이 서비스의 AI 셋</h2><p>서울 데이터로 배운 예보 AI 둘, 행사를 찾고 안내 글을 쓰는 AI 하나</p></div>
    <div class="ai3">
      <div class="card"><span class="badge ai1">붐빔 예보 AI</span><p class="d">서울 생활인구(OA-23016)로 배움, 낮 12시·저녁 6시·1시간 전에 그날 밤 동네마다 평소보다 몇 % 붐빌지 · 실시간 밤에는 서울시 실시간 인구 예측을 받아 1~3시간 뒤 혼잡 단계를 다시 판단(서울 실시간 도시데이터로 배움)</p>
        ${(() => { const T = SC.top(V); return T ? `<p class="n">${T.acc}%<small>경보 정확도</small></p><p class="c">1시간 전 붐빔 예보, ${SC.OLD} ${T.accOld}% · 잘못된 경보 비율 약 ${T.k}배 낮음 · ${esc(SC.TESTED)}</p>` : `<p class="n">${V.저녁6시.줄[0].맞음}%<small>경보 정확도</small></p><p class="c">저녁 6시 붐빔 예보, AI가 학습하지 않은 ${esc(V.가을.이름)}로 검증</p>`; })()}</div>
      <div class="card"><span class="badge ai2">귀가 예보 AI</span><p class="d">서울 생활이동(OA-22300) ${esc(G.배운밤)}으로 학습, 새벽 1시쯤 발달상권에서 구마다 귀가할 사람 수, 택시 합승 출발편을 엶</p>
        <p class="n">${Math.round(a.맞음)}%<small>모임</small></p><p class="c">AI가 연 출발편 중 실제로 3명 이상 모인 비율, ${esc(SC.mname(b.이름))}이면 ${Math.round(b.맞음)}% · 3명이 안 모인 출발편 ${Math.round(b.헛연)}% → ${Math.round(a.헛연)}% · <a class="inl" href="#home">어떻게 만들었나 ↓</a></p></div>
      <div class="card"><span class="badge cl">밤 비서 AI</span><p class="d">하루 두 번(12시·17시) 웹을 검색해 발달상권 10곳의 오늘~사흘 밤 행사를 출처와 함께 찾고, 사장님 할인 문구·손님 말로 찾기(다국어 5개)·코스 이유를 씀</p>
        <p class="n">찾고 씀<small>숫자는 안 만듦</small></p><p class="c">행사는 검색 결과에 실제로 있던 주소만 남기고, 숫자는 모두 AI 예보와 그 방 기록에서 옴 · 모델·값은 아래 표</p></div>
    </div>
    <p class="rulebox">AI가 맡지 않은 기능(손님을 빈자리 있는 골목 가게로 안내, 할인 계산, 쿠폰 중개 수수료)은 정해진 규칙대로 셈하는 규칙 기반 프로그램이에요</p>
  </section>`;
}

// AI 종류별 비교·비용(12/16 22시 23분 기획자 지시)
//   M: /aimodels.json(tools/모델비교/화면자료.mjs가 가상 환경 채점·공개 단가·12/16 실측으로 만듦), U: /api/ai-use(서버가 응답마다 적은 실제 토큰, 지난 7일)
const usd = (x) => (x >= 0.1 ? x.toFixed(2) : x >= 0.01 ? x.toFixed(3) : x.toFixed(4)) + "달러";
function aiCost(M, U) {
  if (!M) return "";
  const G = M.고름, cl = `Claude ${esc(G.모델)} · effort ${esc(G.노력도)}`, R = Object.fromEntries(M.실측.줄.map((u) => [u.kind, u]));
  const one = (k, est) => (R[k] ? `<b>${usd(R[k].한번)}</b><span>실측 ${R[k].n}번${R[k].n > 1 ? " 평균" : ""}${R[k].web ? `, 웹 검색 ${Math.round(R[k].web / R[k].n)}번씩` : ""}</span>` : `<b>${est}</b><span>추정</span>`);
  const free = `<b>0달러</b><span>서버에서 바로 계산</span>`;
  const rows = [
    ["붐빔 예보", "낮 12시·저녁 6시·1시간 전, 동네마다", "붐빔 예보 AI", "서울 생활인구로 학습", "학습하지 않은 기간으로 검증(위 표)", free],
    ["실시간 혼잡 단계", "1~3시간 뒤, 발달상권 10곳", "붐빔 예보 AI", "서울 실시간 도시데이터로 학습", "서울시 실시간 예측을 받아 다시 판단", free],
    ["귀가 예보", "새벽 1시쯤, 구마다", "귀가 예보 AI", "서울 생활이동으로 학습", "택시 합승 출발편을 열 곳을 고름", free],
    ["손님 말로 찾기·코스 이유", "다국어 5개", "밤 비서 AI", cl, "아래 6조합 중 모든 검사를 통과한 가장 싼 조합", one("말로 찾기", "약 0.02달러")],
    ["사장님 혜택 문구", "가게마다", "밤 비서 AI", cl, "같은 비교", one("혜택 문구", "약 0.01달러")],
    ["오늘 밤 행사 조사", "하루 두 번(12시·17시), 웹 검색", "밤 비서 AI", `Claude ${esc(G.모델)} · effort medium`, "검색 결과에 실제로 있던 주소만 남기도록 깊게 찾음", one("오늘 밤 조사", "약 0.9달러")],
  ];
  const scan = R["오늘 밤 조사"];
  const week = U && Array.isArray(U.days) ? U.days.flatMap((d) => d.kinds || []) : [];
  const wn = week.reduce((a, k) => a + (k.n || 0), 0), wu = week.reduce((a, k) => a + (k.usd || 0), 0);
  const badge = (t) => (t === "밤 비서 AI" ? "cl" : t === "귀가 예보 AI" ? "ai2" : "ai1");
  const chk = (x) => (x.a === x.b ? `<b>${x.a}/${x.b}</b>` : `<b class="no">${x.a}/${x.b}</b>`);
  const pc = (v) => (v === 100 ? `<b>100%</b>` : `<b class="no">${r1(v)}%</b>`);
  return `<section class="sec" id="cost"><div class="sh"><h2>어디에 어떤 AI를 쓰고, 한 번에 얼마 드나</h2><p>값은 공개 단가(100만 토큰당)로 셈</p></div>
    <div class="stw"><table class="st ct"><thead><tr><th>하는 일</th><th>AI</th><th>고른 까닭</th><th>한 번 값</th></tr></thead><tbody>
    ${rows.map(([job, when, b, model, why, cost]) => `<tr><th>${esc(job)}<span class="w">${esc(when)}</span></th><td><span class="badge ${badge(b)}">${esc(b)}</span><span>${model}</span></td><td><span class="why">${esc(why)}</span></td><td class="cv">${cost}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="note">늘 드는 값은 하루 두 번 도는 오늘 밤 조사뿐, ${scan ? `하루 약 <b>${usd(scan.한번 * 2)}</b>(한 달 약 ${Math.round(scan.한번 * 2 * 30)}달러, 추정)` : "하루 약 1.8달러(추정)"} · 손님·사장님 화면은 누를 때만 한 번에 2센트 아래 · 같은 판은 저장해 둔 답을 다시 씀${wn ? ` · 서버 기록 지난 7일 <b>${num(wn)}번, ${usd(wu)}</b>` : ""}</p>
  </section>${yearCost(R)}
  <section class="sec" id="models"><div class="sh"><h2>밤 비서 AI: Claude 모델·effort(추론 노력) 6가지를 같은 시험으로 비교</h2><p>${esc(M.만든날.slice(5).replace("-", "/"))} · 같은 시험 문제를 모델마다 개발 도구 안에서 풀게 해 채점(서비스 API 값은 안 씀)</p></div>
    <p class="note">${esc(M.방법)}</p>
    <div class="stw"><table class="st mt"><thead><tr><th>조합</th><th>말로 찾기<br>조건 모두 맞음</th><th>어려운 말<br>(지시 무시·달러 등)</th><th>까닭 문장<br>서버 검사 통과</th><th>혜택 문구<br>길이 지킴</th><th>값(입력/출력)<br>100만 토큰당</th></tr></thead><tbody>
    ${M.조합.map((r) => `<tr class="${r.고름 ? "on" : ""}"><th>${esc(r.모델)} · ${esc(r.노력도)}${r.고름 ? `<span class="pk">지금 씀</span>` : ""}</th><td>${chk(r.조건)}</td><td>${chk(r.어려운말)}</td><td>${chk(r.까닭)}</td><td>${pc(r.혜택길이)}</td><td><b>${r.값[0]} / ${r.값[1]}달러</b></td></tr>`).join("")}
    </tbody></table></div>
    <p class="note"><b>${esc(G.모델)} · ${esc(G.노력도)}</b>를 고른 까닭: 모든 검사를 통과한 두 조합 가운데 생각에 쓰는 토큰이 적어 더 쌈 · 싼 모델은 까닭 문장이 길이를 넘거나 「라멘 = 국물 요리」를 놓쳐, 서버가 그 문장을 버리고 정해진 문장으로 바꿈</p>
  </section>`;
}

// 1년 AI 운영 비용(12/17 08시 28분 기획자 지시)
//   한 번 값: 위 실측(R), 말로 찾기는 실측 없어 추정 0.02달러(부르기 2번 어림)
//   규모: 제출한 기획안 7장(2028 가게 1,500곳·6개 구·매출 10.0억 원, 2029 가게 4,500곳·15개 구·29.4억 원)
//   손님: 가게마다 주 8팀 × 50주 = 연 400팀(기획안 7장 수수료 가정), 모든 팀이 말로 찾기를 한 번씩 쓴다고 크게 잡음
//   혜택 문구 가게마다 하루 한 번, 오늘 밤 조사는 번화가를 한 번에 찾아 규모와 관계없이 하루 두 번
//   환율: 1달러 = 1,322원(2026.12.14 서울 외환시장 마감 1,322.3원, SBS Biz)
const FX = 1322, VISITS = 400;
const YEAR_SCALE = [
  { 이름: "지금 시연", 설명: "종로·을지로 골목 가게 47곳", 가게: 47, 구: 1, 매출억: null }, // 할인 제안을 받는 골목 가게(shops.json street 골목), 큰길 8곳은 코스에 안 넣음
  { 이름: "2028년", 설명: "가게 1,500곳 · 6개 구", 가게: 1500, 구: 6, 매출억: 10.0 },
  { 이름: "2029년", 설명: "가게 4,500곳 · 15개 구", 가게: 4500, 구: 15, 매출억: 29.4 },
];
const man = (won) => `${num(Math.round(won / 1e4))}만 원`;
const cheon = (won) => { const k = Math.round(won / 1e3); return k % 10 ? `${Math.floor(k / 10)}만 ${k % 10}천 원` : `${k / 10}만 원`; };
const aboutMan = (won) => (won >= 1e7 ? `약 ${num(Math.round(won / 1e6) * 100)}만 원` : `약 ${num(Math.round(won / 1e5) * 10)}만 원`);
function yearCost(R) {
  const one = (k, est) => (R[k] ? R[k].한번 : est);
  const rows = YEAR_SCALE.map((s) => {
    const p = [one("오늘 밤 조사", 0.9) * 2 * 365, one("혜택 문구", 0.01) * s.가게 * 365, one("말로 찾기", 0.02) * s.가게 * VISITS].map((u) => u * FX);
    const tot = p.reduce((a, b) => a + b, 0);
    return { s, p, tot, pct: s.매출억 ? (tot / (s.매출억 * 1e8)) * 100 : null };
  });
  const y28 = rows[1], shop = (one("혜택 문구", 0.01) * 365 + one("말로 찾기", 0.02) * VISITS) * FX;
  return `<section class="sec" id="year"><div class="sh"><h2>1년 운영하면 AI 값은? ${y28.s.이름} ${aboutMan(y28.tot)}, 매출의 ${r1(y28.pct)}%</h2><p>추정 · 1달러 ${num(FX)}원으로 셈</p></div>
    <div class="stw"><table class="st yt"><thead><tr><th>규모</th><th>오늘 밤 조사</th><th>혜택 문구</th><th>말로 찾기</th><th>1년 합계</th><th>매출 대비</th></tr></thead><tbody>
    ${rows.map((r) => `<tr class="${r === y28 ? "on" : ""}"><th>${esc(r.s.이름)}<span class="w">${esc(r.s.설명)}</span></th>${r.p.map((w) => `<td>${man(w)}</td>`).join("")}<td><b>${aboutMan(r.tot)}</b></td><td>${r.pct == null ? "–" : `<b>${r1(r.pct)}%</b>`}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="note">가게 한 곳에 드는 AI 값 연 약 <b>${cheon(shop)}</b> · 가정: 손님은 사업화 계획대로 가게마다 주 8팀 × 50주, 모든 팀이 말로 찾기를 한 번씩 쓴다고 크게 잡음, 혜택 문구는 가게마다 하루 한 번 · 한 번 값은 위 표 · 1달러 ${num(FX)}원(12월 14일 서울 외환시장 마감)</p>
  </section>`;
}

async function main() {
  let V, S = null;
  const sp = fetch("/api/live/scan", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const get = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const mp = get("/aimodels.json"), up = get("/api/ai-use");
  try { const r = await fetch("/verify.json", { cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); V = await r.json(); }
  catch (e) { $("app").innerHTML = `<p class="eb">AI 검증 결과</p><h1>검증 숫자를 못 불러왔어요</h1><p class="err">새로고침해 주세요 (${esc(String(e.message || e))})</p>`; return; }
  try {
    S = await sp;
    const HN = SC.pick(V) && SC.pick(V).지속성;
    $("app").innerHTML = head(V) + (HN ? compareHN(V) : compare(V)) + fresh(V) + seoul(V) + scanSec(S) + (HN ? seasonsHN(V) : seasons(V)) + period(V) + three(V) + homeSec(V) + aiCost(await mp, await up)
      + `<p class="src">판: ${esc(V.판)} · 만든 날 ${esc(V.만든날)} · 방법: ${esc(V.방법)} · 근거: 코드 저장소 「분석」 폴더의 검증 기록 ${V.근거.length}건</p>`;
  } catch (e) { $("app").insertAdjacentHTML("beforeend", `<p class="err">일부 숫자가 비어 있어요 (${esc(String(e.message || e))})</p>`); }
  // #118: 내용을 불러온 뒤 그려서 브라우저가 처음에 #seoul 같은 자리로 못 내려감(서울시 화면 「예보 정확도는 AI 검증 결과에서」 단추), 그린 뒤 그 자리로 내림
  const go = () => { const id = decodeURIComponent(location.hash.slice(1)), el = id && document.getElementById(id); if (el) el.scrollIntoView({ block: "start" }); };
  if (location.hash) { go(); document.fonts?.ready?.then(go); }
}
main();
