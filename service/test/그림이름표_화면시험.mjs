// 서울시 판 「밤 사람 수」 그림: 동네 10곳 × 진행판 시각(22·0·1시) × 화면 폭 2개(PC 1440·폰 390)에서
// 「22시 실제·23시 예보·평소」 이름표와 그림 위 한 줄(22시 예보 · 실제)에 선이 지나가거나 이름표끼리 닿거나 그림 밖으로 나가는지 셈
// 쓰는 법: 내 컴퓨터 서버(wrangler dev)를 띄운 뒤 node test/그림이름표_화면시험.mjs [주소] [그림 폴더](겹친 그림 다섯 장까지 저장, 또는 BASE=주소로)
// 배포된 주소에는 돌리지 않음(방을 여는 쓰기 요청을 보냄)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
// 주소는 다른 화면 시험처럼 첫 인자로도 받음(node test/이 파일 http://127.0.0.1:8788 [그림 폴더]), 예전처럼 BASE=주소 + 첫 인자 그림 폴더도 됨
//   (주소를 첫 인자로 주면 그 주소를 그림 폴더로 여겨 「http:」 빈 폴더를 만들고 8787에 붙다 멈추던 것)
const URLARG = /^https?:\/\//.test(process.argv[2] || "");
const BASE = process.env.BASE || (URLARG ? process.argv[2] : "http://127.0.0.1:8787"), OUT = (URLARG ? process.argv[3] : process.argv[2]) || ""; // BASE=주소로 다른 내 서버(예: worktree 8788)
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const args = ["--no-sandbox"];
const CA = (process.env.EXTRA_CA_FILE || "");
if (fs.existsSync(CA)) args.push("--ignore-certificate-errors-spki-list=" + execSync(`openssl x509 -in ${CA} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`).toString().trim());
const browser = await chromium.launch({ args });
const pc = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await pc.goto(BASE + "/demo");
await pc.waitForSelector('[data-act="open"]');
await pc.click('[data-act="open"]');
await pc.waitForURL(/\/demo\?r=\d{4}$/);
await pc.waitForSelector(".shop .qrb svg", { state: "attached" }); // #63 사장님 QR은 접힌 칸 안
const ROOM = new URL(pc.url()).searchParams.get("r");
let bad = 0, total = 0;
const HOURS = (await pc.$$eval('[data-act="clock"]', (bs) => bs.map((b) => +b.dataset.h))).filter((h) => h !== 18);
console.log("시각", HOURS.join(","));
for (const W of [1440, 390]) {
  const city = await (await browser.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 1 })).newPage();
  await city.goto(`${BASE}/city?r=${ROOM}#today`);
  await city.waitForSelector(".band h2");
  for (const h of HOURS) {
    await pc.click(`[data-act="clock"][data-h="${h}"]`);
    await city.waitForFunction((hh) => document.querySelector(".band h2")?.innerText.includes(`, ${(hh + 1) % 24}시`) || document.querySelector(".band h2")?.innerText.includes(`, ${hh}시`), h, { timeout: 8000 }).catch(() => {});
    await city.waitForTimeout(400);
    const areas = await city.$$eval('.rank [data-act="area"]', (bs) => bs.map((b) => b.dataset.a));
    for (const a of areas) {
      await city.click(`.rank [data-act="area"][data-a="${a}"]`);
      await city.waitForTimeout(60);
      const res = await city.evaluate(() => {
        const svgs = [...document.querySelectorAll("svg")].filter((s) => /사람 수/.test(s.getAttribute("aria-label") || ""));
        const svg = svgs[0]; if (!svg) return { err: "그림 없음" };
        const texts = [...svg.querySelectorAll("text")].filter((t) => /^(\d+시 실제|\d+시 예보|낮 12시 예보|평소)/.test(t.textContent)); // #63 시각 붙은 이름표 + 그림 위 한 줄(.ann)
        const paths = [...svg.querySelectorAll("path, line")].filter((p) => p.getAttribute("stroke") && !["#E3E5EA", "var(--lln)"].includes(p.getAttribute("stroke"))); // 눈금선은 뺌(12/16 #101 색을 변수로)
        const out = [];
        for (const t of texts) {
          const b = t.getBBox();
          for (const p of paths) {
            const L = p.getTotalLength ? p.getTotalLength() : 0;
            for (let d = 0; d <= L; d += 2) { const q = p.getPointAtLength(d); if (q.x > b.x + 1 && q.x < b.x + b.width - 1 && q.y > b.y + 2 && q.y < b.y + b.height - 2) { out.push(t.textContent); break; } }
          }
          for (const u of texts) if (u !== t) { const c = u.getBBox(); if (c.x < b.x + b.width && b.x < c.x + c.width && c.y < b.y + b.height && b.y < c.y + c.height) out.push(t.textContent + "↔" + u.textContent); }
          const vb = svg.viewBox.baseVal; if (b.x < 0 || b.x + b.width > vb.width) out.push(t.textContent + " 그림 밖");
        }
        return { out: [...new Set(out)] };
      });
      total++;
      if (res.err || res.out.length) { bad++; console.log(W, h + "시", a, res.err || res.out.join(", ")); if (OUT && bad < 6) await (await city.$("svg[aria-label*='사람 수']")).screenshot({ path: `${OUT}/bad_${W}_${h}_${a}.png` }); }
    }
  }
}
console.log(`그림 ${total}장 중 겹침 ${bad}장`);
await browser.close();
process.exit(bad ? 1 : 0);
