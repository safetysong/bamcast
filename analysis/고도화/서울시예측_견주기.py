# 서울시 자체 인구 예측과 우리 예보를 같은 밤·같은 시각으로 견줌(12/14 갈래 ①)
# - 자료: 배포 서버가 10분마다 모은 서울 실시간 인구(citydata_ppltn) 한 밤치들, /api/live/rt?night= 로 받은 JSON
#   한 줄 = 장소·받은 시각 t·인구 범위(mn~mx)·혼잡 단계·서울시 예측 fc(3시간 앞까지 [시각, 최소, 최대, 단계])
# - 견주는 것: 정각 I에 낸 k시간 앞(k=1,2,3) 예보로 정각 T=I+k의 실제 인구(범위 가운데)를 맞힘, T는 밤 18~02시
#   ㄱ 서울시: I 줄의 fc에서 T 칸 가운데
#   ㄴ 흐름 따라가기(지금 서비스 실시간 밤 예보): I의 실제 × 지난 4주 같은 요일 시각별 변화 비율(src/shape.json)을 k번 곱함
#   ㄷ 그대로: I의 실제
#   ㄹ 섞기: w×서울시 + (1-w)×흐름, w는 앞 밤들(고르기)에서만 고르고 뒤 밤들(시험)에서 잼
# - 잣대: WAPE(틀린 사람 수 합 ÷ 실제 사람 수 합), 낮을수록 좋음, 밤마다 이긴 쪽, 혼잡 단계 맞힘
# 쓰는 법: python3 -I 서울시예측_견주기.py <rt 폴더> <shape.json> [고르기 마지막 밤 YYYY-MM-DD]
import json, sys, glob, os
from datetime import datetime, timedelta
from collections import defaultdict

RT, SHAPE = sys.argv[1], sys.argv[2]
PICK_END = sys.argv[3] if len(sys.argv) > 3 else "2026-12-10"
PLACES = {  # 시연판 src/seoul.js PLACES와 같음
    "홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], "강남역": ["강남역"], "잠실": ["잠실 관광특구"],
    "신림": ["신림역"], "종로·을지로": ["종로·청계 관광특구"], "사당": ["사당역"], "이태원": ["이태원 관광특구"],
    "성수": ["성수카페거리"], "신촌": ["신촌·이대역"], "건대입구": ["건대입구역"],
}
AREA = {p: a for a, ps in PLACES.items() for p in ps}
NIGHT_H = [18, 19, 20, 21, 22, 23, 0, 1, 2]
LV = ["여유", "보통", "약간 붐빔", "붐빔"]

shape = json.load(open(SHAPE, encoding="utf-8"))["r"]
snap = {}  # (장소, 시각) → 줄
nights = []
for f in sorted(glob.glob(os.path.join(RT, "*.json"))):
    d = json.load(open(f, encoding="utf-8"))
    nights.append(d["night"])
    for r in d["rows"]:
        snap[(r["place"], r["t"])] = r
F = "%Y-%m-%d %H:%M"
mid = lambda a, b: (a + b) / 2


def night_of(t):  # 새벽 0~5시는 전날 밤
    return (t - timedelta(hours=6)).strftime("%Y-%m-%d")


def dow(night):  # 0=일요일(자바스크립트 getUTCDay와 같음)
    return (datetime.strptime(night, "%Y-%m-%d").weekday() + 1) % 7


cases = []  # 한 건 = 장소·k·T의 실제와 예보 셋
for (place, ts), row in snap.items():
    I = datetime.strptime(ts, F)
    if I.minute != 0:
        continue
    now = mid(row["mn"], row["mx"])
    fc = {x[0]: x for x in row["fc"] or []}
    for k in (1, 2, 3):
        T = I + timedelta(hours=k)
        if T.hour not in NIGHT_H:
            continue
        act = snap.get((place, T.strftime(F)))
        s = fc.get(T.strftime(F))
        if not act or not s:
            continue
        n = night_of(T)
        rr = shape.get(AREA[place], {}).get(str(dow(n)), {})
        flow = now
        for j in range(k):
            q = rr.get(str((I.hour + j) % 24))
            if q is None:
                flow = None
                break
            flow *= q
        if flow is None:
            continue
        cases.append(dict(place=place, k=k, T=T, night=n, a=mid(act["mn"], act["mx"]), alv=act["lvl"],
                          seoul=mid(s[1], s[2]), slv=s[3], flow=flow, keep=now, nowlv=row["lvl"]))


def wape(xs, key):
    den = sum(c["a"] for c in xs)
    return 100 * sum(abs(c[key] - c["a"]) for c in xs) / den if den else float("nan")


for c in cases:
    c["blend"] = None
pick = [c for c in cases if c["night"] <= PICK_END]
test = [c for c in cases if c["night"] > PICK_END]

# 섞는 비율은 k마다 고르기 밤에서만 고름
best_w = {}
for k in (1, 2, 3):
    xs = [c for c in pick if c["k"] == k]
    sc = []
    for i in range(11):
        w = i / 10
        for c in xs:
            c["_b"] = w * c["seoul"] + (1 - w) * c["flow"]
        sc.append((wape(xs, "_b"), w))
    best_w[k] = min(sc)[1]
for c in cases:
    w = best_w[c["k"]]
    c["blend"] = w * c["seoul"] + (1 - w) * c["flow"]

print(f"밤 {len(nights)}개 {nights[0]}~{nights[-1]}, 견준 건 {len(cases)}(고르기 {len(pick)} · 시험 {len(test)}), 고르기 마지막 밤 {PICK_END}")
print("섞는 비율(서울시 몫, 고르기 밤에서 고름):", best_w)
KEYS = [("seoul", "서울시 예측"), ("flow", "흐름 따라가기"), ("keep", "지금 그대로"), ("blend", "섞기")]
out = {"nights": nights, "pick_end": PICK_END, "w": best_w, "n": {"all": len(cases), "pick": len(pick), "test": len(test)}, "wape": {}}
for name, xs in (("전체", cases), ("고르기", pick), ("시험", test)):
    print(f"\n[{name}] WAPE %(낮을수록 좋음)")
    print("k  건수  " + "  ".join(f"{lab:>8}" for _, lab in KEYS))
    for k in (1, 2, 3):
        ys = [c for c in xs if c["k"] == k]
        vals = [wape(ys, key) for key, _ in KEYS]
        out["wape"].setdefault(name, {})[k] = {key: round(v, 2) for (key, _), v in zip(KEYS, vals)} | {"건수": len(ys)}
        print(f"{k}  {len(ys):4d}  " + "  ".join(f"{v:8.2f}" for v in vals))

print("\n[밤마다] k=1 WAPE 서울시 / 흐름 / 섞기, 이긴 쪽(서울시 대 흐름)")
win = defaultdict(int)
for n in nights:
    for k in (1, 2, 3):
        ys = [c for c in cases if c["night"] == n and c["k"] == k]
        if not ys:
            continue
        s, f, b = wape(ys, "seoul"), wape(ys, "flow"), wape(ys, "blend")
        win[(k, "흐름" if f < s else "서울시")] += 1
        if k == 1:
            print(f"{n} ({len(ys):3d}건) {s:6.2f} / {f:6.2f} / {b:6.2f}  {'흐름' if f < s else '서울시'}")
print("밤마다 이긴 횟수:", dict(win))
out["밤승"] = {f"{k}|{w}": v for (k, w), v in win.items()}

print("\n[장소마다] k=1 전체 밤, 서울시 / 흐름")
pw = defaultdict(int)
for p in sorted(AREA):
    ys = [c for c in cases if c["place"] == p and c["k"] == 1]
    if ys:
        s, f = wape(ys, "seoul"), wape(ys, "flow")
        pw["흐름" if f < s else "서울시"] += 1
        print(f"{p:12s} {s:6.2f} / {f:6.2f}")
print("장소마다 이긴 수:", dict(pw))
out["장소승"] = dict(pw)

# 혼잡 단계: 서울시 예측 단계가 실제 단계와 같은 비율, 「약간 붐빔 이상」 맞힘(F1)
print("\n[혼잡 단계] 서울시 예측 단계 = 실제 단계 비율, 「약간 붐빔 이상」 F1(서울시 예측 대 지금 단계 그대로)")
for k in (1, 2, 3):
    ys = [c for c in cases if c["k"] == k]
    same = 100 * sum(c["slv"] == c["alv"] for c in ys) / len(ys)
    same_keep = 100 * sum(c["nowlv"] == c["alv"] for c in ys) / len(ys)
    def f1(pred):
        hot = lambda lv: LV.index(lv) >= 2 if lv in LV else False
        tp = sum(hot(pred(c)) and hot(c["alv"]) for c in ys)
        fp = sum(hot(pred(c)) and not hot(c["alv"]) for c in ys)
        fn = sum(not hot(pred(c)) and hot(c["alv"]) for c in ys)
        return 100 * 2 * tp / (2 * tp + fp + fn) if tp else 0.0, tp, fp, fn
    fs, fk = f1(lambda c: c["slv"]), f1(lambda c: c["nowlv"])
    print(f"k={k} 단계 같음 서울시 {same:.1f}% / 그대로 {same_keep:.1f}%, F1 서울시 {fs[0]:.1f}(맞음 {fs[1]}·헛경보 {fs[2]}·놓침 {fs[3]}) / 그대로 {fk[0]:.1f}")
    out.setdefault("단계", {})[k] = {"같음_서울시": round(same, 1), "같음_그대로": round(same_keep, 1), "F1_서울시": round(fs[0], 1), "F1_그대로": round(fk[0], 1)}

if len(sys.argv) > 4:
    json.dump(out, open(sys.argv[4], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
