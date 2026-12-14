"""AI 오늘 밤 조사 미리 찾아 둔 판 넣기(12/14)

Claude Code 웹 검색 도구로 찾은 행사(analysis/추가자료/AI조사_*.json) → 시연판 src/scan_pre.js
서버가 Claude로 찾은 판이 없을 때(AI_OFF, 12시 전) 실시간 보기 화면이 이 판을 보여 줌

규칙은 src/scan.js cleanEvents와 같음: 번화가 10곳 이름, 날짜 모양, https 출처, 이름 2~60자, 같은 행사 한 번
실행: python3 -I tools/AI조사_넣기.py <조사.json> src/scan_pre.js
"""
import json
import re
import sys

AREAS = ["홍대·합정", "강남역", "잠실", "신림", "종로·을지로", "사당", "이태원", "성수", "신촌", "건대입구"]
KINDS = ["공연", "축제", "스포츠", "전시", "모임", "기타"]
SIZES = ["큰", "중간", "작은"]
DAY = re.compile(r"^\d{4}-\d\d-\d\d$")
HM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
URL = re.compile(r"^https://[^\s\"'<>]{4,300}$")
T = re.compile(r"^\d{4}-\d\d-\d\d \d\d:\d\d$")


def plain(s, n):
    return re.sub(r"[<>\x00-\x1f]", "", str(s or "")).strip()[:n]


def clean(raw):
    out, keys, drop = [], set(), []
    for e in raw.get("events") or []:
        if not isinstance(e, dict):
            continue
        area, date, url = str(e.get("area", "")), str(e.get("date", "")), str(e.get("url", ""))
        name = plain(e.get("name"), 60)
        why = None
        if area not in AREAS:
            why = "번화가 이름"
        elif not DAY.match(date):
            why = "날짜 모양"
        elif not URL.match(url):
            why = "출처 주소"
        elif len(name) < 2:
            why = "이름"
        if why:
            drop.append((why, name or str(e)[:40]))
            continue
        key = (area, date, name)
        if key in keys:
            continue
        keys.add(key)
        out.append({
            "area": area, "date": date, "name": name, "url": url, "checked": False,
            "start": str(e.get("start")) if HM.match(str(e.get("start", ""))) else "",
            "venue": plain(e.get("venue"), 40),
            "kind": e.get("kind") if e.get("kind") in KINDS else "기타",
            "size": e.get("size") if e.get("size") in SIZES else "작은",
        })
    out.sort(key=lambda e: (e["date"] + e["start"], e["area"]))
    return out, drop


def effect_of(raw):
    ef = raw.get("effect")
    if not isinstance(ef, dict):
        return None
    out = {}
    for k in SIZES:
        v = ef.get(k)
        if isinstance(v, dict) and isinstance(v.get("chg"), (int, float)):
            out[k] = {"chg": round(float(v["chg"]), 1), "n": int(v.get("n") or 0), "how": plain(v.get("how"), 120)}
    return out or None


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    raw = json.load(open(sys.argv[1], encoding="utf-8"))
    t = str(raw.get("t", ""))
    if not T.match(t):
        sys.exit("찾은 때(t)가 「YYYY-MM-DD HH:MM」 모양이 아님")
    ev, drop = clean(raw)
    pre = {"t": t, "by": plain(raw.get("by") or "Claude Code 웹 검색 도구", 40),
           "from": str(raw.get("from", "")), "to": str(raw.get("to", "")), "events": ev, "effect": effect_of(raw)}
    body = json.dumps(pre, ensure_ascii=False, indent=1)
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        f.write("// AI 오늘 밤 조사 미리 찾아 둔 판(src/scan.js 설명): 서버가 Claude로 찾은 판이 없을 때 보임\n")
        f.write(f"// 만든 것: python3 -I tools/AI조사_넣기.py {sys.argv[1].split('/')[-1]} (행사 {len(ev)}건, 뺀 것 {len(drop)}건)\n")
        f.write("export default " + body + ";\n")
    print(f"행사 {len(ev)}건 넣음, 뺀 것 {len(drop)}건")
    for why, name in drop[:20]:
        print("  뺌:", why, name)
    by = {}
    for e in ev:
        by.setdefault(e["date"], []).append(e["area"])
    for d in sorted(by):
        print(" ", d, len(by[d]), "건:", ", ".join(sorted(set(by[d]))))


if __name__ == "__main__":
    main()
