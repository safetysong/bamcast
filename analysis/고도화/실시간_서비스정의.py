# 서비스 정의 그대로 잰 「몇 시간 전 예보」(12/15 새벽, 실시간 일꾼, 관제 부탁 두 번)
# 시연판 src/live.js rtPack(커밋 f9653ffd → ba8b02f1)을 파이썬으로 옮겨 그대로 셈(서비스 파일은 읽기만 함)
#   - 실제 A(h) = 그 밤 h시에 받은 줄 전부의 (mn+mx)/2 평균, 번화가 = 장소 합(한 곳이라도 없으면 칸 없음)
#   - 전(흐름 규칙) = A(h−k) × SHAPE 비율을 h−k시부터 h−1시까지 차례로 곱함(1시간 앞은 서비스 rtPack R의 옛 규칙과 같음)
#   - 정각 칸(f9653ffd) = h−k시에 받은 줄 중 fc에 h:00 칸이 있는 줄들의 (min+max)/2 평균(장소 합)
#   - 3:1 이음(ba8b02f1, 지금 서비스) = 같은 줄들마다 h:00 칸 × 0.75 + h+1:00 칸 × 0.25(그 줄에 h+1 칸이 없으면 h 칸만) 평균
#     서비스의 1시간 앞은 서울시 칸이 없으면 흐름 규칙으로 메움(「후」 열), 2·3시간 앞은 서비스에 없어 서울시 칸이 있는 칸만 견줌
#   - 덧붙임 후2(내 첫 제안): h:00 칸 평균과 h+1:00 칸 평균(그 시에 받은 모든 줄)을 받는 분에 맞춰 이음(30분마다 15/60, 종로 10분마다 25/60)
#   - 평소 B(h) = 그 밤 앞 28일 안의 밤들 같은 시각 평균(밤마다 평균 뒤 다시 평균), 같은 요일 묶음(금·토 밤 / 그 밖)이 2밤 넘으면 그것만
#   - 붐빔 = round((값/평소 − 1) × 100) > 10(서비스 index.js level 「붐빔」 이상, 값·평소는 rtPack처럼 정수로 반올림한 뒤)
#   - 시각 = 서비스 화면 19~03시(AI.night.h), 칸 = 번화가 10곳 × 시각, 시험 밤 = 결과16 R1과 같은 12/10~
#   - 가중치 0.75·0.25와 15/60·25/60은 「받는 분 평균」에서 나온 값이라 자료로 고르지 않음(배우는 것 없음)
# 쓰는 법: python3 -I 실시간_서비스정의.py <rt 폴더> <shape.json> <결과 json>
import sys, os, json, math
from datetime import datetime, timedelta
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, PLACES, F, f1_hot

RT, SHAPE, OUTJ = sys.argv[1:4]
snap, nights = load_rt(RT)
shape = json.load(open(SHAPE, encoding="utf-8"))["r"]
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
SEQ = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
PAST = 28
TEST = nights[2:]
jsround = lambda v: None if v is None else math.floor(v + 0.5)  # 자바스크립트 Math.round


def night_key(t):  # seoul.js nightOf: 0~5시는 전날 밤
    d = datetime.strptime(t, F)
    n = (d - timedelta(days=1) if d.hour < 6 else d).strftime("%Y-%m-%d")
    dw = (datetime.strptime(n, "%Y-%m-%d").weekday() + 1) % 7
    return n, d.hour, 1 if dw in (5, 6) else 0


ROWS = []
for (p, t), r in snap.items():
    n, h, wk = night_key(t)
    ROWS.append(dict(place=p, t=t, night=n, h=h, wk=wk, m=(r["mn"] + r["mx"]) / 2, fc=r.get("fc") or []))


def pack(night):
    dw = (datetime.strptime(night, "%Y-%m-%d").weekday() + 1) % 7
    wk = 1 if dw in (5, 6) else 0
    cur = defaultdict(list)
    for r in ROWS:
        if r["night"] == night: cur[(r["place"], r["h"])].append(r["m"])
    cur = {k: sum(v) / len(v) for k, v in cur.items()}
    lo = (datetime.strptime(night, "%Y-%m-%d") - timedelta(days=PAST)).strftime("%Y-%m-%d")
    pn = defaultdict(list)
    for r in ROWS:
        if lo <= r["night"] < night: pn[(r["place"], r["h"], r["night"], r["wk"])].append(r["m"])
    past = defaultdict(list)
    for (p, h, n, w), v in pn.items(): past[(p, h)].append(dict(night=n, wk=w, m=sum(v) / len(v)))
    # k시간 앞: h−k시에 받은 줄의 h:00 칸(s0), 같은 줄 3:1 이음(s3), 그 시 모든 줄의 h+1:00 칸(s1, 후2용)
    s0, s3, s1 = defaultdict(list), defaultdict(list), defaultdict(list)
    short = set()  # 3시간치 fc(12/14 21시쯤 앞)를 쓴 칸
    for r in ROWS:
        if r["night"] != night or not r["fc"]: continue
        hr = datetime.strptime(r["t"], F).replace(minute=0)
        pick = lambda w: next((f for f in r["fc"] if isinstance(f, list) and f[0] == w and f[1] is not None and f[2] is not None), None)
        for k in (1, 2, 3):
            w0 = hr + timedelta(hours=k)
            x, y = pick(w0.strftime(F)), pick((w0 + timedelta(hours=1)).strftime(F))
            key = (r["place"], w0.hour, k)
            if x:
                if len(r["fc"]) <= 3: short.add(key)
                s0[key].append((x[1] + x[2]) / 2)
                s3[key].append(0.75 * (x[1] + x[2]) / 2 + 0.25 * (y[1] + y[2]) / 2 if y else (x[1] + x[2]) / 2)
            if y: s1[key].append((y[1] + y[2]) / 2)
    out = {}
    mean = lambda xs: sum(xs) / len(xs) if xs else None
    W = lambda p: 25 / 60 if p == "종로·청계 관광특구" else 15 / 60
    for area, ps in PLACES.items():
        rows = [x for p in ps for (pp, _), xs in past.items() if pp == p for x in xs]
        alln = {x["night"] for x in rows}; same = {x["night"] for x in rows if x["wk"] == wk}
        use = same if len(same) >= 2 else alln

        def sm(f):
            t = 0
            for p in ps:
                v = f(p)
                if v is None: return None
                t += v
            return t
        A = lambda h: sm(lambda p: cur.get((p, h)))
        B = lambda h: sm(lambda p: mean([x["m"] for x in past.get((p, h), []) if x["night"] in use]))
        q = lambda h: shape.get(area, {}).get(str(dw), {}).get(str(h))

        def FL(h, k):
            i = SEQ.index(h)
            if i - k < 0: return None
            v = A(SEQ[i - k])
            for j in SEQ[i - k:i]:
                if v is None or q(j) is None: return None
                v *= q(j)
            return v
        S0 = lambda h, k: sm(lambda p: mean(s0.get((p, h, k))))
        S3 = lambda h, k: sm(lambda p: mean(s3.get((p, h, k))))
        S2 = lambda h, k: sm(lambda p: None if not s0.get((p, h, k)) else ((1 - W(p)) * mean(s0[(p, h, k)]) + W(p) * mean(s1[(p, h, k)]) if s1.get((p, h, k)) else mean(s0[(p, h, k)])))
        fill = lambda v, h, k: v if v is not None else FL(h, k)
        out[area] = {(h, k): dict(a=jsround(A(h)), b=jsround(B(h)), fl=jsround(FL(h, k)), s0=jsround(S0(h, k)), s3=jsround(S3(h, k)), s2=jsround(S2(h, k)),
                                  r=jsround(fill(S0(h, k), h, k)), r3=jsround(fill(S3(h, k), h, k)), r2=jsround(fill(S2(h, k), h, k)), rs=S0(h, k) is not None,
                                  fc12=S0(h, k) is not None and not any((p, h, k) in short for p in ps))
                     for h in H for k in (1, 2, 3)}
    return out


pct = lambda v, b: None if v is None or not b else math.floor((v / b - 1) * 100 + 0.5)
OUT = {"설명": "서비스 정의(src/live.js rtPack, 커밋 f9653ffd·ba8b02f1) 그대로 잰 몇 시간 전 예보, 같은 칸끼리 견줌",
       "정의": {"실제": "h시에 받은 줄 전부의 (mn+mx)/2 평균, 번화가는 장소 합", "전": "A(h−k) × SHAPE 비율 차례로 곱함",
                "정각 칸(f9653ffd)": "h−k시에 받은 줄 중 fc에 h:00 칸이 있는 줄들의 (min+max)/2 평균",
                "3:1 이음(ba8b02f1, 지금 서비스)": "같은 줄마다 h:00 칸 0.75 + h+1:00 칸 0.25(그 줄에 h+1 칸이 없으면 h 칸만) 평균",
                "후2(첫 제안)": "h:00 칸 평균과 그 시 모든 줄의 h+1:00 칸 평균을 받는 분에 맞춰 이음(30분마다 15/60, 종로 10분마다 25/60)",
                "1시간 앞 「후」 열": "서울시 칸이 없으면 흐름 규칙(서비스와 같음)",
                "붐빔": "round((값/평소 − 1)×100) > 10, 평소 = 앞 28일 같은 시각(같은 요일 묶음 2밤 넘으면 그것만)", "시각": H, "시험밤": TEST}}
cells = []
for n in TEST:
    P = pack(n)
    for area, d in P.items():
        for (h, k), c in d.items():
            if c["a"] is None: continue
            cells.append(dict(night=n, area=area, h=h, k=k, **c))


def wp(xs, k):
    den = sum(c["a"] for c in xs)
    return round(100 * sum(abs(c[k] - c["a"]) for c in xs) / den, 2) if den else None


def summ(xs, KS):
    hb = [c for c in xs if c["b"]]
    den = sum(c["a"] for c in xs)
    return {"칸": len(xs), "서울시 칸": sum(c["rs"] for c in xs), "WAPE": {k: wp(xs, kk) for k, kk in KS},
            "치우침%": {k: round(100 * sum(c[kk] - c["a"] for c in xs) / den, 2) if den else None for k, kk in KS},
            "붐빔 칸": len(hb), "실제 붐빔": sum(pct(c["a"], c["b"]) > 10 for c in hb),
            "붐빔F1": {k: f1_hot([(pct(c["a"], c["b"]) > 10, pct(c[kk], c["b"]) > 10) for c in hb]) for k, kk in KS}}


# ① 1시간 앞, 서비스 그대로(서울시 칸 없으면 흐름 규칙): 전 = 흐름 규칙, 정각 칸(f9653ffd), 3:1 이음(ba8b02f1), 후2
K1 = (("전", "fl"), ("정각 칸", "r"), ("3:1 이음", "r3"), ("후2", "r2"))
c1 = [c for c in cells if c["k"] == 1 and c["fl"] is not None and c["r3"] is not None]
OUT["1시간"] = {"전체": summ(c1, K1), "서울시 칸만": summ([c for c in c1 if c["rs"]], K1),
               "밤마다": {n: summ([c for c in c1 if c["night"] == n], K1) for n in TEST},
               "시각마다": {str(h): summ([c for c in c1 if c["h"] == h], K1) for h in H},
               "번화가마다": {a: summ([c for c in c1 if c["area"] == a], K1) for a in PLACES}}
# ② 1·2·3시간 앞, 서울시 칸이 있고 흐름 규칙도 있는 같은 칸: 흐름 규칙 대 정각 칸만 대 3:1 이음
K3 = (("흐름 규칙", "fl"), ("정각 칸만", "s0"), ("3:1 이음", "s3"), ("후2", "s2"))
OUT["몇시간앞"] = {}
for k in (1, 2, 3):
    ck = [c for c in cells if c["k"] == k and c["fl"] is not None and c["s0"] is not None]
    OUT["몇시간앞"][str(k)] = {"전체": summ(ck, K3), "밤마다": {n: summ([c for c in ck if c["night"] == n], K3) for n in TEST}}
# ②-덧 fc가 12시간치인 칸만(그 칸을 낸 줄이 모두 12칸 fc, 12/14 21시 10분 줄부터): 3:1이 h+1 칸을 늘 쓰는 칸
OUT["fc12칸만"] = {}
for k in (1, 2, 3):
    ck = [c for c in cells if c["k"] == k and c["fl"] is not None and c["s0"] is not None and c["fc12"]]
    OUT["fc12칸만"][str(k)] = summ(ck, K3) if ck else {"칸": 0}
# ③ 시각별 치우침 고치기(앞으로만): 시험 밤마다 그 앞 밤들(12/8부터)의 같은 시각·같은 몇 시간 앞 칸에서 Σ실제/Σ3:1 이음을 구해 곱함
#    미리 정한 한 가지 셈(고르기 없음), 앞 밤 칸이 없으면 고치지 않음
ALLP = {n: pack(n) for n in nights}
allc = [dict(night=n, area=a, h=h, k=k, **c) for n in nights for a, d in ALLP[n].items() for (h, k), c in d.items() if c["a"] is not None and c["s3"] is not None]
OUT["시각별치우침고치기"] = {}
for k in (1, 2, 3):
    ck = []
    for c in cells:
        if c["k"] != k or c["fl"] is None or c["s0"] is None: continue
        tr = [x for x in allc if x["k"] == k and x["h"] == c["h"] and x["night"] < c["night"]]
        f = sum(x["a"] for x in tr) / sum(x["s3"] for x in tr) if tr else 1.0
        ck.append(dict(c, s3b=jsround(c["s3"] * f)))
    KB = (("3:1 이음", "s3"), ("3:1 이음 + 시각별 치우침 고침", "s3b"))
    OUT["시각별치우침고치기"][str(k)] = {"전체": summ(ck, KB), "밤마다": {n: summ([c for c in ck if c["night"] == n], KB)["WAPE"] for n in TEST}}
json.dump(OUT, open(OUTJ, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for k, d in OUT["시각별치우침고치기"].items():
    print("치우침 고침", k, d["전체"]["칸"], d["전체"]["WAPE"], {m: v["F1"] for m, v in d["전체"]["붐빔F1"].items()}, {n[5:]: w for n, w in d["밤마다"].items()})
s = OUT["1시간"]["전체"]
print("1시간 전체", s["칸"], "칸(서울시", s["서울시 칸"], ") WAPE", s["WAPE"], "치우침", s["치우침%"], "| 붐빔 칸", s["붐빔 칸"], "실제 붐빔", s["실제 붐빔"])
for k, v in s["붐빔F1"].items(): print("  F1", k, v)
s = OUT["1시간"]["서울시 칸만"]; print("서울시 칸만", s["칸"], s["WAPE"], {k: v["F1"] for k, v in s["붐빔F1"].items()})
for n, s in OUT["1시간"]["밤마다"].items(): print(n, s["칸"], s["서울시 칸"], s["WAPE"], {k: (v["F1"], v["맞음"], v["헛경보"], v["놓침"]) for k, v in s["붐빔F1"].items()})
for h, s in OUT["1시간"]["시각마다"].items(): print(h, s["칸"], s["서울시 칸"], s["WAPE"], s["치우침%"], {k: v["F1"] for k, v in s["붐빔F1"].items()})
for k, s in OUT["fc12칸만"].items(): print("fc12칸만", k, s["칸"], s.get("WAPE"))
print("--- 몇 시간 앞(서울시 칸 있는 같은 칸)")
for k, d in OUT["몇시간앞"].items():
    s = d["전체"]; print(k, s["칸"], s["WAPE"], s["치우침%"], {kk: (v["F1"], v["맞음"], v["헛경보"], v["놓침"]) for kk, v in s["붐빔F1"].items()}, "붐빔칸", s["실제 붐빔"])
    print("   밤마다", {n[5:]: x["WAPE"] for n, x in d["밤마다"].items()})
