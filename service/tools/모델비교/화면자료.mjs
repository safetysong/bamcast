// /ai 화면 「AI 종류별 비교·비용」 자료 만들기 → public/aimodels.json
// 12/16 22시 23분 기획자 지시
//   비교: 결과_1216/<조합>/score.json(가상 환경 채점, Claude API 안 부름) 그대로
//   값: src/index.js PRICE(공개 단가, 100만 토큰당 달러) 그대로
//   실측: 배포 서비스 GET /api/ai-use(12/16 22시 55분 읽음) 그대로 적음, 화면은 열 때 /api/ai-use를 다시 읽어 지난 7일 합을 따로 보임
// 쓰는 법: node tools/모델비교/화면자료.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const src = fs.readFileSync(path.join(ROOT, "src/index.js"), "utf8");
const m = src.match(/const PRICE = (\{[^\n]+\});/);
if (!m) throw new Error("src/index.js에서 PRICE를 못 찾음");
const PRICE = JSON.parse(m[1].replace(/([{,]\s*)(web)(\s*:)/, '$1"$2"$3'));

const CO = [["haiku", "claude-haiku-5-5", "Haiku 5.5"], ["sonnet", "claude-sonnet-5-5", "Sonnet 5.5"], ["opus", "claude-opus-5-5", "Opus 5.5"]];
const frac = (s) => { const [a, b] = String(s).split("/").map(Number); return { a, b }; };
const rows = [];
for (const [k, id, name] of CO) for (const e of ["low", "medium"]) {
  const f = path.join(HERE, "결과_1216", `${k}_${e}`, "score.json");
  const s = JSON.parse(fs.readFileSync(f, "utf8")).sum;
  if (s.pending) throw new Error(`${k}_${e}: 채점 덜 됨`);
  rows.push({ 모델: name, id, 노력도: e, 조건: frac(s.말로찾기_조건_모두_맞음), 어려운말: frac(s.말로찾기_어려운말_조건_모두_맞음), 까닭: frac(s.말로찾기_까닭_통과),
    혜택: s.혜택문구_통과율, 혜택길이: s.혜택문구_길이지킴, 보고서: s.보고서문장_통과율, 값: PRICE[id].slice(0, 2) });
}
const all = (r) => r.조건.a === r.조건.b && r.어려운말.a === r.어려운말.b && r.까닭.a === r.까닭.b && r.혜택 === 100 && r.혜택길이 === 100 && r.보고서 === 100;
const pass = rows.filter(all).sort((a, b) => a.값[1] - b.값[1] || (a.노력도 === "low" ? -1 : 1));
const pick = pass[0];

// 배포 서비스 실측(12/16, GET /api/ai-use): 기능별 횟수·토큰·웹 검색 수, 값은 PRICE로 다시 셈
const USE = [
  { kind: "보고서 문장", n: 4, in: 10584, out: 835, web: 0 },
  { kind: "오늘 밤 조사", n: 2, in: 338937, out: 11668, web: 16 },
  { kind: "혜택 문구", n: 1, in: 968, out: 177, web: 0 },
];
const P = PRICE["claude-opus-5-5"];
const usd = (u) => (u.in * P[0] + u.out * P[1]) / 1e6 + (u.web * PRICE.web) / 1000;
const out = {
  만든날: "2026-12-16",
  방법: "실제 서버 코드에 모델 6조합의 답을 넣고 서버 검사 그대로 채점, 말로 찾기 28문장(어려운 말 14)·혜택 문구 가게 7곳·보고서 3밤, 조합마다 66번",
  고름: { 모델: pick.모델, 노력도: pick.노력도 },
  조합: rows.map((r) => ({ ...r, 모두: all(r), 고름: r === pick })),
  값단가: { 웹검색_1000번: PRICE.web },
  실측: { 날: "2026-12-16", 줄: USE.map((u) => ({ ...u, usd: +usd(u).toFixed(4), 한번: +(usd(u) / u.n).toFixed(4) })) },
};
fs.writeFileSync(path.join(ROOT, "public/aimodels.json"), JSON.stringify(out, null, 1) + "\n");
console.log("고름:", pick.모델, pick.노력도, "| 모두 통과:", pass.map((r) => r.모델 + " " + r.노력도).join(", "));
console.log(out.실측.줄.map((u) => `${u.kind} ${u.n}번 한 번 ${u.한번}달러`).join(" / "));
