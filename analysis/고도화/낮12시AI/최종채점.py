# 결과17 최종 시험(48주) 채점: 지금 규칙 대 AI, 생활인구 그대로(깨끗) / 실시간 오차 흉내(시드 여럿 평균)
# 실행: python3 -I 최종채점.py <c> <출력.json> 깨끗=<pkl> 흉내=<pkl>,<pkl>,...
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 채점 import score, prep, SEASONS, hot

C = float(sys.argv[1]); OUT = sys.argv[2]
runs = {k: v.split(",") for k, v in (a.split("=", 1) for a in sys.argv[3:])}


def one(P, base="b"):
    P = prep(P, base=base)
    y, b = P["y"].values, P["b"].values
    r = {"전체": {"규칙": score(y, b, P["rulep"].values), "AI": score(y, b, P["ai"].values / C)}}
    for nm, s, e in SEASONS:
        m = ((P["wi"] >= s) & (P["wi"] < e)).values
        r[nm] = {"규칙": score(y, b, P["rulep"].values, m), "AI": score(y, b, P["ai"].values / C, m)}
    m = (P["ev_big"] > 0).values
    r["큰 행사 밤"] = {"규칙": score(y, b, P["rulep"].values, m), "AI": score(y, b, P["ai"].values / C, m)}
    # 밤마다(그날 10곳×9시각 90칸): 틀린 칸(헛경보+놓침) 수로 이기고 짐
    P["t"] = hot(P["y"], P["b"]); P["qr"] = hot(P["rulep"], P["b"]); P["qa"] = hot(P["ai"] / C, P["b"])
    g = P.groupby("night").apply(lambda g: pd.Series({"r": (g["t"] != g["qr"]).sum(), "a": (g["t"] != g["qa"]).sum(),
                                                         "re": np.abs(g["rulep"] / g["b"] - g["y"] / g["b"]).mean(), "ae": np.abs(g["ai"] / C / g["b"] - g["y"] / g["b"]).mean()}))
    r["밤마다_틀린칸"] = {"AI가 적음": int((g["a"] < g["r"]).sum()), "같음": int((g["a"] == g["r"]).sum()), "규칙이 적음": int((g["a"] > g["r"]).sum()), "밤": len(g)}
    r["밤마다_퍼센트오차"] = {"AI가 작음": int((g["ae"] < g["re"]).sum()), "규칙이 작음": int((g["ae"] > g["re"]).sum()), "밤": len(g)}
    # 주마다 F1(붐빈 칸이 있는 주만)
    w = []
    for wi, q in P.groupby("wi"):
        if q["t"].sum() == 0: continue
        w.append((score(q["y"].values, q["b"].values, q["ai"].values / C)["F1"], score(q["y"].values, q["b"].values, q["rulep"].values)["F1"]))
    r["주마다_F1"] = {"AI가 높음": sum(a > b for a, b in w), "같음": sum(a == b for a, b in w), "규칙이 높음": sum(a < b for a, b in w), "주": len(w)}
    r["번화가마다_F1"] = {a: {"규칙": score(q["y"].values, q["b"].values, q["rulep"].values)["F1"], "AI": score(q["y"].values, q["b"].values, q["ai"].values / C)["F1"]} for a, q in P.groupby("area")}
    r["시각마다_퍼센트오차"] = {str(h): {"규칙": score(q["y"].values, q["b"].values, q["rulep"].values)["퍼센트오차"], "AI": score(q["y"].values, q["b"].values, q["ai"].values / C)["퍼센트오차"]} for h, q in P.groupby("h", sort=False)}
    worst = g.assign(d=g["a"] - g["r"]).sort_values("d", ascending=False).head(8)
    r["AI가 가장 크게 진 밤(틀린칸 AI·규칙)"] = {n: [int(x.a), int(x.r)] for n, x in worst.iterrows()}
    return r


def avg(rs):
    # 시드 여럿: 숫자 칸은 평균(소수 한 자리), 그 밖은 첫 시드
    def m(xs):
        if isinstance(xs[0], dict): return {k: m([x[k] for x in xs]) for k in xs[0]} if all(set(x) == set(xs[0]) for x in xs) else xs[0]
        if isinstance(xs[0], (int, float, np.integer, np.floating)): return round(float(np.mean(xs)), 2)
        return xs[0]
    return m(rs)


res = {"c": C}
for k, fs in runs.items():
    Ps = [pd.read_pickle(f) for f in fs]
    res[k] = avg([one(P) for P in Ps])
    res[k + "_평균4기준"] = avg([one(P, base="b4") for P in Ps])
    if len(fs) > 1: res[k + "_시드마다_전체F1"] = [{"규칙": one(P)["전체"]["규칙"]["F1"], "AI": one(P)["전체"]["AI"]["F1"]} for P in Ps]
json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=float)
for k in runs:
    print("==", k)
    for s in ["전체"] + [x[0] for x in SEASONS] + ["큰 행사 밤"]:
        print(s, "규칙", res[k][s]["규칙"], "\n   AI", res[k][s]["AI"])
    for s in ("밤마다_틀린칸", "밤마다_퍼센트오차", "주마다_F1"): print(s, res[k][s])
    print("평균4 기준 전체", res[k + "_평균4기준"]["전체"])
    print("번화가", res[k]["번화가마다_F1"])
    print("시각", res[k]["시각마다_퍼센트오차"])
    print("진 밤", res[k]["AI가 가장 크게 진 밤(틀린칸 AI·규칙)"])
    if k + "_시드마다_전체F1" in res: print(res[k + "_시드마다_전체F1"])
