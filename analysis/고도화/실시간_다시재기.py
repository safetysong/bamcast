# R1: 모은 밤을 늘려 결과14의 표 셋을 다시 냄(12/15 새벽, 실시간 일꾼), 방법은 결과14와 같음(서울시예측_견주기.py, 서울시단계_다시읽기.py)
# 바뀐 것: 12/14 밤 끝까지 받은 자료, 서울시 예측 칸은 3시간 30분 앞까지만(12/14 21시 25분 뒤 12시간치를 저장하게 바뀌어 그냥 두면 먼 칸이 섞임, 서비스 lvai.js와 같은 범위)
#          섞기 비율도 앞으로만 가는 시험으로(시험 밤마다 그 앞 밤들로 고름)
# 표 1: 인구 숫자 1~3시간 앞 WAPE(서울시 예측, 흐름 따라가기, 지금 그대로, 섞기), 정각에 내서 정각을 맞힘, 대상 18~02시
# 표 2: 혼잡 단계, 서울시 예측 단계 표시 대 지금 단계 그대로(같은 칸)
# 표 3: 서울시 예측 숫자를 받아 AI(로지스틱)가 단계를 다시 판단, 앞으로만 가는 시험(12/14 서비스에 넣은 방법 그대로)
# 쓰는 법: OMP_NUM_THREADS=1 python3 -I 실시간_다시재기.py <rt 폴더> <shape.json> <결과 json>
import json, sys, os, math, time
from collections import defaultdict
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, hour_cases, stage_cases, wape, LV, AREA
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

RT, SHAPE, OUT = sys.argv[1:4]
T0 = time.time()
snap, nights = load_rt(RT)
shape = json.load(open(SHAPE, encoding="utf-8"))["r"]
out = {"nights": nights, "rows": len(snap)}
print(f"밤 {len(nights)}개 {nights[0]}~{nights[-1]}, 줄 {len(snap)}")

# ---------- 표 1: 인구 숫자 ----------
cases = hour_cases(snap, shape)
TEST = nights[2:]  # 앞 밤 둘 이상으로 고른 뒤부터 시험(표 3과 같은 시험 밤)
for n in nights:
    prev = [c for c in cases if c["night"] < n]
    for k in (1, 2, 3):
        xs = [c for c in prev if c["k"] == k]
        if len({c["night"] for c in xs}) < 2:
            w = None
        else:
            sc = []
            for i in range(11):
                ww = i / 10
                for c in xs:
                    c["_b"] = ww * c["seoul"] + (1 - ww) * c["flow"]
                sc.append((wape(xs, "_b"), ww))
            w = min(sc)[1]
        for c in cases:
            if c["night"] == n and c["k"] == k:
                c["blend"] = None if w is None else w * c["seoul"] + (1 - w) * c["flow"]
                c["w"] = w
KEYS = [("seoul", "서울시 예측"), ("flow", "흐름 따라가기"), ("keep", "지금 그대로"), ("blend", "섞기(앞 밤에서 고른 비율)")]
t1 = {}
for name, xs in (("전체", cases), ("시험 밤", [c for c in cases if c["night"] in TEST])):
    print(f"\n[표 1 {name}] WAPE %")
    for k in (1, 2, 3):
        ys = [c for c in xs if c["k"] == k]
        row = {"건수": len(ys), "밤": len({c["night"] for c in ys})}
        for key, lab in KEYS:
            zs = [c for c in ys if c.get(key) is not None]
            row[key] = round(wape(zs, key), 2) if zs and len(zs) == len(ys) else None
        t1.setdefault(name, {})[k] = row
        print(k, row)
# 밤마다·장소마다 이긴 쪽
win = defaultdict(int); per_night = {}
for n in nights:
    for k in (1, 2, 3):
        ys = [c for c in cases if c["night"] == n and c["k"] == k]
        if not ys:
            continue
        s, f = wape(ys, "seoul"), wape(ys, "flow")
        win[f"{k}|{'흐름' if f < s else '서울시'}"] += 1
        per_night.setdefault(n, {})[k] = {"서울시": round(s, 2), "흐름": round(f, 2), "그대로": round(wape(ys, "keep"), 2), "건수": len(ys)}
pw = defaultdict(int); per_place = {}
for p in sorted(AREA):
    ys = [c for c in cases if c["place"] == p and c["k"] == 1]
    if ys:
        s, f = wape(ys, "seoul"), wape(ys, "flow")
        pw["흐름" if f < s else "서울시"] += 1
        per_place[p] = {"서울시": round(s, 2), "흐름": round(f, 2), "건수": len(ys)}
print("밤마다 이긴 수", dict(win), "\n장소마다 이긴 수(1시간 앞)", dict(pw))
out["표1"] = {"WAPE": t1, "밤마다": per_night, "밤승": dict(win), "장소마다": per_place, "장소승": dict(pw),
             "섞기비율": {n: {k: next((c["w"] for c in cases if c["night"] == n and c["k"] == k), None) for k in (1, 2, 3)} for n in nights}}

# ---------- 표 2: 단계 표시 ----------
hot = lambda lv: lv in LV and LV.index(lv) >= 2
t2 = {}
for k in (1, 2, 3):
    ys = [c for c in cases if c["k"] == k]
    def f1(pred):
        tp = sum(hot(pred(c)) and hot(c["alv"]) for c in ys)
        fp = sum(hot(pred(c)) and not hot(c["alv"]) for c in ys)
        fn = sum(not hot(pred(c)) and hot(c["alv"]) for c in ys)
        return dict(F1=round(100 * 2 * tp / (2 * tp + fp + fn), 1) if tp else 0.0, 맞음=tp, 헛경보=fp, 놓침=fn)
    t2[k] = {"건수": len(ys), "같음_서울시": round(100 * sum(c["slv"] == c["alv"] for c in ys) / len(ys), 1),
             "같음_그대로": round(100 * sum(c["nowlv"] == c["alv"] for c in ys) / len(ys), 1),
             "서울시": f1(lambda c: c["slv"]), "그대로": f1(lambda c: c["nowlv"])}
    print(f"[표 2] k={k}", t2[k])
out["표2"] = t2

# ---------- 표 3: AI가 단계 다시 판단(서울시단계_다시읽기.py와 같은 변수·모델·문턱 고르기) ----------
sc_ = stage_cases(snap)
places = sorted({c["place"] for c in sc_})


def feats(c, scale):
    sc = scale[c["place"]]
    h = c["T"].hour + c["T"].minute / 60
    oh = [1.0 if c["place"] == p else 0.0 for p in places]
    return [math.log(c["s"] / sc), math.log(c["now"] / sc), c["nlv"], c["slv"], c["k"], math.sin(2 * math.pi * h / 24), math.cos(2 * math.pi * h / 24)] + \
           [o * math.log(c["s"] / sc) for o in oh] + oh


def score(ys, ps):
    ys, ps = np.array(ys), np.array(ps)
    hy, hp = ys >= 2, ps >= 2
    tp, fp, fn = int((hy & hp).sum()), int((~hy & hp).sum()), int((hy & ~hp).sum())
    return dict(같음=round(100 * float((ys == ps).mean()), 1), F1=round(100 * 2 * tp / (2 * tp + fp + fn), 1) if tp else 0.0, 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(ys))


mk = lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0))
res = defaultdict(lambda: defaultdict(lambda: ([], [])))
THR, PN, VAL = {}, {}, []
for n in TEST:
    tr = [c for c in sc_ if c["night"] < n]
    te = [c for c in sc_ if c["night"] == n]
    if not te:
        continue
    scale = {p: float(np.median([c["now"] for c in tr if c["place"] == p] or [1])) for p in places}
    lr = mk().fit(np.array([feats(c, scale) for c in tr]), np.array([c["y"] for c in tr]))
    last = max(c["night"] for c in tr)
    tr0, va = [c for c in tr if c["night"] < last], [c for c in tr if c["night"] == last]
    thr = 0.5
    if tr0 and va and len({c["y"] for c in tr0}) > 1:
        sc0 = {p: float(np.median([c["now"] for c in tr0 if c["place"] == p] or [1])) for p in places}
        m0 = mk().fit(np.array([feats(c, sc0) for c in tr0]), np.array([c["y"] for c in tr0]))
        P0 = m0.predict_proba(np.array([feats(c, sc0) for c in va]))
        h0 = P0[:, [i for i, q in enumerate(m0.classes_) if q >= 2]].sum(1)
        yv = np.array([c["y"] >= 2 for c in va])
        best = (-1, 0.5)
        for t in np.arange(0.1, 0.71, 0.05):
            pr = h0 >= t
            tp, fp, fn = int((pr & yv).sum()), int((pr & ~yv).sum()), int((~pr & yv).sum())
            best = max(best, (2 * tp / (2 * tp + fp + fn) if tp else 0, round(float(t), 2)))
        thr = best[1]
        VAL.extend(zip(h0.tolist(), yv.tolist()))
    Xt = np.array([feats(c, scale) for c in te])
    P = lr.predict_proba(Xt)
    hp = P[:, [i for i, q in enumerate(lr.classes_) if q >= 2]].sum(1)
    base = lr.predict(Xt)
    tuned = [int(max(b, 2)) if h >= thr else int(min(b, 1)) for b, h in zip(base, hp)]
    THR[n] = thr
    preds = {"서울시 예측 단계": [c["slv"] for c in te], "지금 단계 그대로": [c["nlv"] for c in te], "AI(로지스틱+문턱)": tuned}
    for i, c in enumerate(te):
        kk = 1 if c["k"] <= 1 else (2 if c["k"] <= 2 else 3)
        for m, ps in preds.items():
            for key in (kk, "all"):
                res[m][key][0].append(c["y"]); res[m][key][1].append(int(ps[i]))
    ys_ = [c["y"] for c in te]
    PN[n] = {m: score(ys_, [int(x) for x in ps]) for m, ps in preds.items()}
    print(f"시험 밤 {n}: 배운 {len(tr)} 시험 {len(te)} 문턱 {thr} F1 서울시 {PN[n]['서울시 예측 단계']['F1']} 그대로 {PN[n]['지금 단계 그대로']['F1']} AI {PN[n]['AI(로지스틱+문턱)']['F1']}", flush=True)
t3 = {m: {str(k): score(*res[m][k]) for k in (1, 2, 3, "all")} for m in res}
for m in t3:
    print(m, t3[m]["all"], {k: t3[m][k]["F1"] for k in ("1", "2", "3")})
out["표3"] = {"시험밤": TEST, "문턱": THR, "결과": t3, "밤마다": PN}
json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=str)
print(f"저장 {OUT}, {time.time() - T0:.0f}초")
