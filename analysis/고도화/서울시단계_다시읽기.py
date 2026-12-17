# 서울시 예측 숫자를 입력으로 받아 1~3시간 뒤 서울시 실제 혼잡 단계를 AI가 다시 판단(12/14 갈래 ①·④)
# - 까닭: 서울시 예측 숫자는 정확하지만(1시간 앞 WAPE 약 5%), 예측 칸의 단계 이름은 실제 단계보다 낮은 기준을 써서
#   「약간 붐빔 이상」 헛경보가 많음(서울시예측_견주기.py 결과)
# - 같은 잣대: 맞힐 것은 서울시가 그 시각에 실제로 낸 단계(여유·보통·약간 붐빔·붐빔), 쓰는 정보는 예보 내는 시각에 있던 것만
# - 공정하게: 앞 밤들로만 배우고 그다음 밤 하나로 시험, 밤을 하나씩 늘려 가며 되풀이(앞으로만 가는 시험)
# 쓰는 법: python3 -I 서울시단계_다시읽기.py <rt 폴더> [결과 json] [모델 json]
import json, sys, glob, os, math
from datetime import datetime, timedelta
from collections import defaultdict
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import time
T0 = time.time()
from sklearn.ensemble import HistGradientBoostingClassifier

RT = sys.argv[1]
LV = ["여유", "보통", "약간 붐빔", "붐빔"]
F = "%Y-%m-%d %H:%M"
snap, nights = {}, []
for f in sorted(glob.glob(os.path.join(RT, "*.json"))):
    d = json.load(open(f, encoding="utf-8"))
    nights.append(d["night"])
    for r in d["rows"]:
        snap[(r["place"], r["t"])] = r
places = sorted({p for p, _ in snap})
mid = lambda a, b: (a + b) / 2
night_of = lambda t: (t - timedelta(hours=6)).strftime("%Y-%m-%d")

# 장소마다 크기(배우는 밤의 실제 인구 가운데값)로 나눠 장소끼리 같은 잣대로
cases = []
for (place, ts), row in snap.items():
    I = datetime.strptime(ts, F)
    if I.minute not in (0, 30):
        continue
    fc = {x[0]: x for x in row["fc"] or []}
    for T_s, s in fc.items():
        T = datetime.strptime(T_s, F)
        if T.minute != 0 or T.hour not in (18, 19, 20, 21, 22, 23, 0, 1, 2):
            continue
        act = snap.get((place, T_s))
        if not act:
            continue
        k = (T - I).total_seconds() / 3600
        cases.append(dict(place=place, I=I, T=T, k=k, night=night_of(T), y=LV.index(act["lvl"]),
                          s=mid(s[1], s[2]), slv=LV.index(s[3]), now=mid(row["mn"], row["mx"]), nlv=LV.index(row["lvl"]),
                          raw={k: row[k] for k in ("place", "t", "mn", "mx", "lvl")}, f=s))


def feats(c, scale):
    sc = scale[c["place"]]
    h = c["T"].hour + c["T"].minute / 60
    oh = [1.0 if c["place"] == p else 0.0 for p in places]
    return [math.log(c["s"] / sc), math.log(c["now"] / sc), c["nlv"], c["slv"], c["k"], math.sin(2 * math.pi * h / 24), math.cos(2 * math.pi * h / 24)] + \
           [o * math.log(c["s"] / sc) for o in oh] + oh


def score(ys, ps):
    ys, ps = np.array(ys), np.array(ps)
    hot_y, hot_p = ys >= 2, ps >= 2
    tp, fp, fn = int((hot_y & hot_p).sum()), int((~hot_y & hot_p).sum()), int((hot_y & ~hot_p).sum())
    return dict(같음=round(100 * float((ys == ps).mean()), 1), F1=round(100 * 2 * tp / (2 * tp + fp + fn), 1) if tp else 0.0, 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(ys))


res = defaultdict(lambda: defaultdict(lambda: ([], [])))
THR = {}
PN = {}
VAL = []  # 밤마다 떼어 둔 마지막 배우는 밤의 (붐빔 확률, 실제 붐빔) → 서비스 문턱 고르기
for i, n in enumerate(nights):
    if i < 2:  # 앞 밤 둘 이상으로 배운 뒤부터 시험
        continue
    tr = [c for c in cases if c["night"] < n]
    te = [c for c in cases if c["night"] == n]
    if not te:
        continue
    scale = {p: float(np.median([c["now"] for c in tr if c["place"] == p] or [1])) for p in places}
    X, y = np.array([feats(c, scale) for c in tr]), np.array([c["y"] for c in tr])
    Xt = np.array([feats(c, scale) for c in te])
    lr = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0)).fit(X, y)
    hgb = HistGradientBoostingClassifier(max_iter=100, learning_rate=0.1, max_leaf_nodes=15, random_state=0).fit(X, y)
    # 문턱: 배우는 밤 중 마지막 밤을 떼고 나머지로 배워 그 밤에서 F1이 가장 높은 문턱을 고름(시험 밤은 안 봄)
    last = max(c["night"] for c in tr)
    tr0, va = [c for c in tr if c["night"] < last], [c for c in tr if c["night"] == last]
    thr = 0.5
    if tr0 and va and len({c["y"] for c in tr0}) > 1:
        sc0 = {p: float(np.median([c["now"] for c in tr0 if c["place"] == p] or [1])) for p in places}
        m0 = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0)).fit(np.array([feats(c, sc0) for c in tr0]), np.array([c["y"] for c in tr0]))
        P0 = m0.predict_proba(np.array([feats(c, sc0) for c in va]))
        hot0 = P0[:, [i for i, k in enumerate(m0.classes_) if k >= 2]].sum(1)
        yv = np.array([c["y"] >= 2 for c in va])
        best = (-1, 0.5)
        for t in np.arange(0.1, 0.71, 0.05):
            pr = hot0 >= t
            tp, fp, fn = int((pr & yv).sum()), int((pr & ~yv).sum()), int((~pr & yv).sum())
            f = 2 * tp / (2 * tp + fp + fn) if tp else 0
            best = max(best, (f, round(float(t), 2)))
        thr = best[1]
        VAL.extend(zip(hot0.tolist(), yv.tolist()))
    P = lr.predict_proba(Xt)
    hotp = P[:, [i for i, k in enumerate(lr.classes_) if k >= 2]].sum(1)
    base = lr.predict(Xt)
    # 문턱을 넘으면 「약간 붐빔」 이상으로 올리고(이미 그 이상이면 그대로), 못 넘으면 「보통」 이하로 내림
    tuned = [int(max(b_, 2)) if h >= thr else int(min(b_, 1)) for b_, h in zip(base, hotp)]
    THR[n] = thr
    preds = {"서울시 예측 단계": [c["slv"] for c in te], "지금 단계 그대로": [c["nlv"] for c in te],
             "AI(로지스틱)": list(base), "AI(로지스틱+문턱)": tuned, "AI(HGB)": list(hgb.predict(Xt))}
    for c_i, c in enumerate(te):
        kk = 1 if c["k"] <= 1 else (2 if c["k"] <= 2 else 3)
        for m, ps in preds.items():
            res[m][kk][0].append(c["y"]); res[m][kk][1].append(int(ps[c_i]))
            res[m]["all"][0].append(c["y"]); res[m]["all"][1].append(int(ps[c_i]))
    ys_ = [c["y"] for c in te]
    PN[n] = {m: score(ys_, [int(x) for x in ps])["F1"] for m, ps in preds.items()} | {"헛경보": {m: score(ys_, [int(x) for x in ps])["헛경보"] for m, ps in preds.items()}}
    print(f"시험 밤 {n}: 배운 건 {len(tr)}, 시험 건 {len(te)}, 문턱 {thr}, F1 서울시 {PN[n]['서울시 예측 단계']} · 그대로 {PN[n]['지금 단계 그대로']} · AI {PN[n]['AI(로지스틱+문턱)']}, 헛경보 서울시 {PN[n]['헛경보']['서울시 예측 단계']} · AI {PN[n]['헛경보']['AI(로지스틱+문턱)']}, {time.time() - T0:.0f}초", flush=True)

print("밤마다 고른 문턱:", THR)
# 서비스에 넣을 문턱: 떼어 둔 배우는 밤들(시험 밤 아님)을 모두 모아 F1이 가장 높은 문턱
vh, vy = np.array([h for h, _ in VAL]), np.array([y for _, y in VAL])
SERVE = max((2 * int((p_ & vy).sum()) / max(1, 2 * int((p_ & vy).sum()) + int((p_ & ~vy).sum()) + int((~p_ & vy).sum())), round(float(t), 2))
            for t in np.arange(0.1, 0.71, 0.05) for p_ in [vh >= t])[1]
print("서비스 문턱(떼어 둔 배우는 밤 모아 고름):", SERVE, "건수", len(VAL))
out = {"nights": nights, "test_from": nights[2], "문턱": THR, "밤마다": PN, "결과": {}}
print("\n앞으로만 가는 시험(시험 밤 " + ", ".join(nights[2:]) + "), 「약간 붐빔 이상」 맞힘")
print(f"{'방법':14s} {'앞':>4s} {'같음%':>6s} {'F1':>6s} {'맞음':>5s} {'헛경보':>5s} {'놓침':>5s} {'건수':>5s}")
for m in res:
    for kk in (1, 2, 3, "all"):
        s = score(*res[m][kk])
        out["결과"].setdefault(m, {})[str(kk)] = s
        print(f"{m:14s} {str(kk):>4s} {s['같음']:6.1f} {s['F1']:6.1f} {s['맞음']:5d} {s['헛경보']:5d} {s['놓침']:5d} {s['건수']:5d}")

if len(sys.argv) > 2:
    json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
# 서비스에 넣을 모델(모든 밤으로 배운 로지스틱 계수, 자바스크립트로 옮기기 쉬움)
if len(sys.argv) > 3:
    scale = {p: float(np.median([c["now"] for c in cases if c["place"] == p])) for p in places}
    pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0)).fit(np.array([feats(c, scale) for c in cases]), np.array([c["y"] for c in cases]))
    sd, lr = pipe[0], pipe[1]
    MODEL = {"places": places, "scale": scale, "mean": sd.mean_.round(6).tolist(), "sd": sd.scale_.round(6).tolist(),
               "classes": [LV[int(x)] for x in lr.classes_], "coef": lr.coef_.round(5).tolist(),
               "intercept": lr.intercept_.round(5).tolist(), "thr": SERVE, "nights": nights,
               # 서버(자바스크립트) 셈이 이 모델과 같은지 보는 시험 자료: 고르게 뽑은 40건의 붐빔 확률(%)·판단 단계
               "check": [dict(row=c["raw"], f=c["f"], hot=round(100 * float(h), 3),
                              lvl=LV[int(max(b_, 2) if h >= SERVE else min(b_, 1))])
                         for c, h, b_ in ((c, pipe.predict_proba(np.array([feats(c, scale)]))[0][[i for i, k in enumerate(lr.classes_) if k >= 2]].sum(),
                                           pipe.predict(np.array([feats(c, scale)]))[0]) for c in cases[::max(1, len(cases) // 40)][:40])], "feats": "log(서울시예측/크기), log(지금/크기), 지금단계, 서울시예측단계, 앞선시간, sin시, cos시, 장소별 log(서울시예측/크기), 장소 표시"}
    txt = json.dumps(MODEL, ensure_ascii=False)
    with open(sys.argv[3], "w", encoding="utf-8") as fo:  # .js면 서버가 바로 부르는 모듈로(service/src/lvmodel.js)
        fo.write("// 자동으로 만든 파일: analysis/고도화/서울시단계_다시읽기.py가 배운 붐빔 예보 AI(실시간 밤) 계수, 손으로 고치지 않음\nexport default " + txt + ";\n" if sys.argv[3].endswith(".js") else txt)
