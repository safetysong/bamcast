# 낮 12시 AI 예보 실험(결과17): 앞으로만 가는 시험(매주 월요일 낮 12시에 그때 아는 밤으로만 다시 배움)
# - 배움: 밤 N ≤ 월요일 − 6일(공개 지연 5일, 생활인구 실제가 다 있는 마지막 밤)
# - 모델: sklearn HistGradientBoosting(나무 300, 학습률 0.05, 잎 31, 일찍 멈춤 없음), 목표 = log(실제 ÷ 평소)
# 실행: python3 -I 실험.py <tab.pkl> <변형 이름> <기간: 고르기|최종> <출력.pkl>
import sys, os, numpy as np, pandas as pd, time
from sklearn.ensemble import HistGradientBoostingRegressor

TAB, VAR, PER, OUT = sys.argv[1:5]
FEATS = {
    "A": ["a", "hi", "dow", "wk", "hol", "nxhol", "lv12", "lv10", "lv8", "lw1", "lw2", "lwm1", "lwm2", "rec", "ev_big", "ev_mid", "bb"],
}
FEATS["B"] = FEATS["A"] + ["mon", "temp", "rain", "pay", "xmas", "suneung"]
FEATS["C"] = FEATS["A"] + ["yd"]
FEATS["D"] = [f for f in FEATS["A"] if f not in ("lv10", "lv8")]
FEATS["E"] = FEATS["B"] + ["yd"]
FEATS["F"] = [f for f in FEATS["B"] if f not in ("temp", "rain")]  # 날씨 가정 없이
FEATS["G"] = [f for f in FEATS["F"] if f not in ("lv10", "lv8")]


def model():
    return HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, early_stopping=False, random_state=0)


def weeks(per):
    if per == "고르기": s, n = pd.Timestamp("2024-07-01"), 78
    elif per == "최종": s, n = pd.Timestamp("2025-12-29"), 48
    else: raise SystemExit(per)
    return [s + pd.Timedelta(days=7 * k) for k in range(n)]


if __name__ == "__main__":
    T = pd.read_pickle(TAB); D = T["D"]
    F = FEATS[VAR]
    D = D.assign(t=np.log(D["y"] / D["b"]))
    # 실시간으로 바꿔 넣을 때 오차 흉내(겹침.py가 잰 날마다 흔들림): NOISE=lv:σ,yd:σ(log), 번화가·밤마다 하나(아침 셋은 같은 쏠림), NOISE_TRAIN=1이면 배울 때도 넣음
    NZ = dict(kv.split(":") for kv in os.environ.get("NOISE", "").split(",") if kv)
    rng = np.random.default_rng(int(os.environ.get("SEED", "1")))
    keys = D[["night", "a"]].drop_duplicates()
    e_lv = pd.Series(rng.normal(0, float(NZ.get("lv", 0)), len(keys)), index=pd.MultiIndex.from_frame(keys))
    e_yd = pd.Series(rng.normal(0, float(NZ.get("yd", 0)), len(keys)), index=pd.MultiIndex.from_frame(keys))
    idx = pd.MultiIndex.from_frame(D[["night", "a"]])
    D["e_lv"] = e_lv.reindex(idx).values; D["e_yd"] = e_yd.reindex(idx).values
    Dn = D.copy()
    for k in ("lv12", "lv10", "lv8"): Dn[k] = D[k] + D["e_lv"]
    Dn["yd"] = D["yd"] + D["e_yd"]
    # lw:σ = 지난 밤 특징(lw1·lw2·lwm1·lwm2·rec)도 서버에서 실시간 자료로 셀 때: 그 밤(번화가·밤마다 하나)의 쏠림을 그대로 받음
    if float(NZ.get("lw", 0)) > 0:
        na = int(D["a"].max()) + 1; ni = int(D["i"].max()) + 1
        E = rng.normal(0, float(NZ["lw"]), (na, ni))
        a_, i_ = D["a"].values.astype(int), D["i"].values.astype(int)
        Dn["lw1"] = D["lw1"] + E[a_, i_ - 7]; Dn["lwm1"] = D["lwm1"] + E[a_, i_ - 7]
        Dn["lw2"] = D["lw2"] + E[a_, i_ - 14]; Dn["lwm2"] = D["lwm2"] + E[a_, i_ - 14]
        Dn["rec"] = D["rec"] + np.mean([E[a_, i_ - k] for k in range(6, 13)], axis=0)
    TRN = Dn if os.environ.get("NOISE_TRAIN") else D
    # DROP=칸,칸: 시험 때만 그 특징값을 비움(서버에 실시간 자료가 2주치 안 쌓였을 때 흉내)
    if os.environ.get("DROP"): Dn = Dn.copy()
    for k in [x for x in os.environ.get("DROP", "").split(",") if x]: Dn[k] = np.nan
    out = []; t0 = time.time()
    K = int(os.environ.get("RETRAIN", "1"))  # 몇 주마다 다시 배우나(48이면 처음 한 번만)
    for wi, M in enumerate(weeks(PER)):
        if wi % K:
            te = Dn[(Dn["d"] >= M) & (Dn["d"] < M + pd.Timedelta(days=7))].copy()
            te["ai"] = te["b"] * np.exp(m.predict(te[F].values.astype(float))); te["wi"] = wi; out.append(te); continue
        tr = TRN[(TRN["d"] <= M - pd.Timedelta(days=6)) & TRN["t"].notna() & np.isfinite(TRN["t"])]
        te = Dn[(Dn["d"] >= M) & (Dn["d"] < M + pd.Timedelta(days=7))].copy()
        m = model().fit(tr[F].values.astype(float), tr["t"].values)
        te["ai"] = te["b"] * np.exp(m.predict(te[F].values.astype(float)))
        te["wi"] = wi
        out.append(te)
    P = pd.concat(out)
    pd.to_pickle(P, OUT)
    print(VAR, PER, "줄", len(P), "초", round(time.time() - t0))
