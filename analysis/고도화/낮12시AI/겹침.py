# 실시간 도시데이터(서비스가 모은 줄) 대 생활인구(번화가 동 합): 같은 날·같은 시각에 얼마나 맞나(결과17)
# - 실시간 값 = 서비스 rtPack과 같게 그 시(時)에 받은 줄들의 (mn+mx)/2 평균, 번화가는 장소 합(한 곳이라도 없으면 비움)
# - 비율 C(번화가, 날, 시) = 실시간 ÷ 생활인구
#   ① 날마다 흔들림: 같은 번화가·같은 시각에서 날 사이 log C 차이 → 「평소 대비」 특징값(12시 수준 등)에 들어가는 오차
#   ② 시각마다 치우침: log C(12시) − log C(h시)의 날 평균 → 지금 규칙(실시간 12시 × 생활인구 SHAPE)이 실시간에서 받는 고정 치우침
# 실행: python3 -I 겹침.py <tab.pkl> <실시간 밤 json 폴더> <출력.json>
import sys, os, glob, json, numpy as np, pandas as pd
from collections import defaultdict

TAB, RT, OUT = sys.argv[1:4]
T = pd.read_pickle(TAB); X, days, AREAS = T["X"], T["days"], T["AREAS"]
di = {d.strftime("%Y-%m-%d"): i for i, d in enumerate(days)}
PLACES = {"홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], "강남역": ["강남역"], "잠실": ["잠실 관광특구"], "신림": ["신림역"], "종로·을지로": ["종로·청계 관광특구"],
          "사당": ["사당역"], "이태원": ["이태원 관광특구"], "성수": ["성수카페거리"], "신촌": ["신촌·이대역"], "건대입구": ["건대입구역"]}
acc = defaultdict(list)
for f in sorted(glob.glob(os.path.join(RT, "2026-12-*.json"))):
    for r in json.load(open(f, encoding="utf-8"))["rows"]:
        d, hh = r["t"][:10], int(r["t"][11:13])
        acc[(r["place"], d, hh)].append((r["mn"] + r["mx"]) / 2)
rt = {}
for a, ps in PLACES.items():
    for (p, d, hh) in [k for k in acc if k[0] == ps[0]]:
        vs = [acc.get((q, d, hh)) for q in ps]
        if all(vs): rt[(a, d, hh)] = sum(np.mean(v) for v in vs)
rows = []
for (a, d, hh), v in rt.items():
    if d not in di: continue
    g = X[AREAS.index(a), di[d], hh]
    if np.isfinite(g) and g > 0: rows.append(dict(area=a, d=d, h=hh, rt=v, oa=g, lc=np.log(v / g)))
C = pd.DataFrame(rows)
print("겹친 칸", len(C), "날", sorted(C["d"].unique()))
# ① 같은 번화가·시각, 두 날의 log C 차이 ÷ √2 = 한 날의 흔들림(표준편차) 추정
def daysd(sub):
    piv = sub.pivot_table(index=["area", "h"], columns="d", values="lc")
    dev = piv.sub(piv.mean(axis=1), axis=0)
    n = piv.notna().sum(axis=1)
    ok = n >= 2
    # 표본 표준편차(자유도 n−1)로 모음
    ss = (dev[ok] ** 2).sum(axis=1); df = n[ok] - 1
    return float(np.sqrt(ss.sum() / df.sum())), int(ok.sum())
res = {"겹친칸": len(C), "날": sorted(C["d"].unique().tolist())}
for nm, hs in [("아침 8~12시", range(8, 13)), ("12시", [12]), ("저녁 19~23시", range(19, 24)), ("새벽 0~3시", range(0, 4)), ("모든 시각", range(24))]:
    sd, k = daysd(C[C["h"].isin(hs)])
    res["날흔들림_" + nm] = {"log표준편차": round(sd, 4), "약 %": round(100 * (np.exp(sd) - 1), 1), "번화가×시각": k}
    print("① 날마다 흔들림", nm, round(100 * (np.exp(sd) - 1), 1), "%", k)
per_area = {}
for a in AREAS:
    sd, k = daysd(C[(C["area"] == a) & C["h"].isin(range(8, 24))])
    per_area[a] = round(100 * (np.exp(sd) - 1), 1)
res["날흔들림_번화가마다_8~23시_%"] = per_area
print("번화가마다", per_area)
# ② 12시 대비 시각 치우침(날 평균)
m = C.groupby(["area", "h"])["lc"].mean().unstack("h")
bias = {}
for a in AREAS:
    if 12 not in m.columns or pd.isna(m.loc[a, 12]): continue
    bias[a] = {str(h): round(100 * (np.exp(m.loc[a, 12] - m.loc[a, h]) - 1), 1) for h in [19, 20, 21, 22, 23, 0, 1, 2, 3] if h in m.columns and pd.notna(m.loc[a, h])}
res["규칙치우침_%"] = bias
ab = [abs(v) for a in bias.values() for v in a.values()]
res["규칙치우침_절대평균_%"] = round(float(np.mean(ab)), 1)
print("② 규칙 치우침(실시간에서 규칙 예보가 몇 % 크게 나오나, 번화가×시각 절대 평균)", res["규칙치우침_절대평균_%"])
for a, v in bias.items(): print(" ", a, v)
res["log_치우침"] = {a: {str(h): float(m.loc[a, 12] - m.loc[a, h]) for h in [19, 20, 21, 22, 23, 0, 1, 2, 3] if h in m.columns and pd.notna(m.loc[a, h])} for a in bias}
json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
