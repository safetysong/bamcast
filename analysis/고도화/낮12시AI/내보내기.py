# 서비스용 낮 12시 AI 모델을 배워 JSON(나무 구조)으로 꺼냄 + 자바스크립트 확인용 시험 줄(특징값·파이썬 예측)
# - 설정은 결과17에서 고른 그대로: 특징 묶음 A, HistGradientBoosting(나무 300·학습률 0.05·잎 31), 배울 때 실시간 오차 흉내(lv 0.055, lw 0.087, 시드 1), 경보 문턱 c 0.97
# - 배우는 밤: 생활인구 실제가 다 있는 모든 밤(지금은 2026-12-08 밤까지)
# 실행: python3 -I 내보내기.py <tab.pkl> <최종 시험 예보 pkl(시험 줄)> <실시간 확인 pkl(시험 줄)> <모델.json> <시험줄.json>
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실험 import FEATS, model

TAB, FIN, LIVE, MJ, TJ = sys.argv[1:6]
SIG_LV, SIG_LW, C = 0.055, 0.087, 0.97
T = pd.read_pickle(TAB); D = T["D"].copy()
F = FEATS["A"]
D["t"] = np.log(D["y"] / D["b"])
rng = np.random.default_rng(1)
keys = D[["night", "a"]].drop_duplicates()
e = pd.Series(rng.normal(0, SIG_LV, len(keys)), index=pd.MultiIndex.from_frame(keys)).reindex(pd.MultiIndex.from_frame(D[["night", "a"]])).values
_ = rng.normal(0, 0, len(keys))  # 실험.py와 같은 순서(yd 칸 자리)
na, ni = int(D["a"].max()) + 1, int(D["i"].max()) + 1
E = rng.normal(0, SIG_LW, (na, ni)); a_, i_ = D["a"].values.astype(int), D["i"].values.astype(int)
Dn = D.copy()
for k in ("lv12", "lv10", "lv8"): Dn[k] = D[k] + e
Dn["lw1"] = D["lw1"] + E[a_, i_ - 7]; Dn["lwm1"] = D["lwm1"] + E[a_, i_ - 7]
Dn["lw2"] = D["lw2"] + E[a_, i_ - 14]; Dn["lwm2"] = D["lwm2"] + E[a_, i_ - 14]
Dn["rec"] = D["rec"] + np.mean([E[a_, i_ - k] for k in range(6, 13)], axis=0)
tr = Dn[Dn["t"].notna() & np.isfinite(Dn["t"])]
m = model().fit(tr[F].values.astype(float), tr["t"].values)
print("배운 줄", len(tr), "마지막 밤", tr["night"].max())

trees = []
for (p,) in m._predictors:
    n = p.nodes
    assert not n["is_categorical"].any()
    trees.append({"f": n["feature_idx"].tolist(), "t": [float(x) for x in n["num_threshold"]], "m": n["missing_go_to_left"].tolist(),
                  "l": n["left"].tolist(), "r": n["right"].tolist(), "leaf": n["is_leaf"].tolist(), "v": [float(x) for x in n["value"]]})
out = {"이름": "밤예보 낮 12시 AI(결과17)", "배운밤": f'{tr["night"].min()} ~ {tr["night"].max()}', "줄": int(len(tr)),
       "목표": "log(그 시각 사람 수 ÷ 평소), 평소 = 그 밤 앞 28일 같은 요일 묶음(금·토 / 그 밖) 같은 시각 평균",
       "feats": F, "areas": T["AREAS"], "hours": T["H"], "c": C, "base": float(np.asarray(m._baseline_prediction).ravel()[0]), "trees": trees}
json.dump(out, open(MJ, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("모델 JSON", MJ, round(os.path.getsize(MJ) / 1e6, 2), "MB, 나무", len(trees))

# 시험 줄: 최종 48주 줄 전부(실시간 오차 흉내 특징값 그대로, 빈 값 포함) + 실시간 확인 줄 전부
rows = []
for f in (FIN, LIVE):
    P = pd.read_pickle(f)
    X = P[F].values.astype(float)
    pr = m.predict(X)
    for x, y in zip(X.tolist(), pr.tolist()):
        rows.append({"x": [None if (v != v) else v for v in x], "p": y})
json.dump({"feats": F, "rows": rows}, open(TJ, "w"))
print("시험 줄", len(rows), "빈 값 있는 줄", sum(any(v is None for v in r["x"]) for r in rows))
