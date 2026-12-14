# 실시간 밤 예보 실험(12/15 새벽, 실시간 일꾼)이 함께 쓰는 것: 서울 실시간 인구 한 밤치 읽기, 장소·번화가 목록, 견줄 칸 만들기
# - 자료: 배포 서버 /api/live/rt?night= 로 받은 JSON(한 밤 = 그날 06시 ~ 다음 날 05시 59분)
#   한 줄 = 장소·받은 시각 t·인구 범위(mn~mx)·혼잡 단계·서울시 예측 fc([시각, 최소, 최대, 단계], 12/14 21시 25분쯤까지 3시간치, 그 뒤 12시간치)
# - 다른 스크립트(실시간_다시재기.py, 실시간47.py, 실시간섞기.py)가 import 해서 씀(혼자 돌리는 파일 아님)
import json, glob, os, math
import numpy as np
from datetime import datetime, timedelta

PLACES = {  # 시연판 src/seoul.js PLACES와 같음
    "홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], "강남역": ["강남역"], "잠실": ["잠실 관광특구"],
    "신림": ["신림역"], "종로·을지로": ["종로·청계 관광특구"], "사당": ["사당역"], "이태원": ["이태원 관광특구"],
    "성수": ["성수카페거리"], "신촌": ["신촌·이대역"], "건대입구": ["건대입구역"],
}
AREA = {p: a for a, ps in PLACES.items() for p in ps}
NIGHT_H = [18, 19, 20, 21, 22, 23, 0, 1, 2]
LV = ["여유", "보통", "약간 붐빔", "붐빔"]
F = "%Y-%m-%d %H:%M"
mid = lambda a, b: (a + b) / 2


def night_of(t):  # 새벽 0~5시는 전날 밤
    return (t - timedelta(hours=6)).strftime("%Y-%m-%d")


def dow(night):  # 0=일요일(자바스크립트 getUTCDay와 같음)
    return (datetime.strptime(night, "%Y-%m-%d").weekday() + 1) % 7


def load_rt(folder):
    """폴더의 밤 JSON을 모두 읽어 (장소, 시각) → 줄, 밤 목록"""
    snap, nights = {}, []
    for f in sorted(glob.glob(os.path.join(folder, "*.json"))):
        d = json.load(open(f, encoding="utf-8"))
        if not d.get("rows"):
            continue
        nights.append(d["night"])
        for r in d["rows"]:
            snap[(r["place"], r["t"])] = r
    return snap, nights


def hour_cases(snap, shape, ks=(1, 2, 3), hours=NIGHT_H):
    """정각 I에 낸 k시간 앞 예보로 정각 T=I+k의 실제를 맞히는 칸(결과14 1·2번 표와 같은 칸)
    한 칸 = 장소·k·I·T·밤, 실제 a(범위 가운데)·실제 단계, 서울시 예측(seoul, 단계 slv), 흐름 따라가기(flow), 지금 그대로(keep, 지금 단계 nowlv)"""
    cases = []
    for (place, ts), row in snap.items():
        I = datetime.strptime(ts, F)
        if I.minute != 0:
            continue
        now = mid(row["mn"], row["mx"])
        fc = {x[0]: x for x in row["fc"] or []}
        for k in ks:
            T = I + timedelta(hours=k)
            if T.hour not in hours:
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
            cases.append(dict(place=place, area=AREA[place], k=k, I=I, T=T, night=n, a=mid(act["mn"], act["mx"]), alv=act["lvl"],
                              seoul=mid(s[1], s[2]), slv=s[3], flow=flow, keep=now, nowlv=row["lvl"]))
    return cases


def wape(xs, key, act="a"):
    den = sum(c[act] for c in xs)
    return 100 * sum(abs(c[key] - c[act]) for c in xs) / den if den else float("nan")


def f1_hot(pairs):
    """(실제 붐빔?, 예보 붐빔?) 쌍들 → F1·맞음·헛경보·놓침"""
    tp = sum(1 for y, p in pairs if y and p)
    fp = sum(1 for y, p in pairs if (not y) and p)
    fn = sum(1 for y, p in pairs if y and not p)
    return dict(F1=round(100 * 2 * tp / (2 * tp + fp + fn), 1) if tp else 0.0, 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(pairs))


def stage_cases(snap, kmax=3.5, hours=(18, 19, 20, 21, 22, 23, 0, 1, 2)):
    """정각·30분에 낸 서울시 예측 칸 중 정각 T(밤 18~02시), 3시간 30분 앞까지(서비스 lvai.js와 같은 범위)
    한 칸 = 장소·I·T·k·밤, 맞힐 것 y(그 시각 서울시 실제 단계 번호), s(서울시 예측 인구)·slv(서울시 예측 단계)·now·nlv(지금 인구·단계)"""
    cases = []
    for (place, ts), row in snap.items():
        I = datetime.strptime(ts, F)
        if I.minute not in (0, 30) or row.get("lvl") not in LV:
            continue
        for s in row["fc"] or []:
            T = datetime.strptime(s[0], F)
            if T.minute != 0 or T.hour not in hours or s[3] not in LV:
                continue
            k = (T - I).total_seconds() / 3600
            if not (0 < k <= kmax):
                continue
            act = snap.get((place, s[0]))
            if not act or act.get("lvl") not in LV:
                continue
            cases.append(dict(place=place, area=AREA[place], I=I, T=T, k=k, night=night_of(T), y=LV.index(act["lvl"]), a=mid(act["mn"], act["mx"]),
                              s=mid(s[1], s[2]), slv=LV.index(s[3]), now=mid(row["mn"], row["mx"]), nlv=LV.index(row["lvl"]),
                              raw={q: row[q] for q in ("place", "t", "mn", "mx", "lvl")}, f=s))
    return cases


# ---------- 두 단계 규칙의 장소별 단계 경계(실시간섞기.py·실시간_밤늘면.py·실시간_오차잇기.py가 함께 씀) ----------
def stump(v, yy):
    """틀린 줄 수가 가장 적은 경계(log 인구): 경계 이상이면 그 단계 이상이라고 봄, 같은 수면 가운데 경계들의 가운데"""
    o = np.argsort(v); vs, ys_ = v[o], yy[o].astype(int)
    # 경계를 i번째 값 앞에 둘 때 틀린 수 = 앞쪽의 1 개수 + 뒤쪽의 0 개수
    ones_before = np.concatenate([[0], np.cumsum(ys_)]); zeros_after = (len(ys_) - np.arange(len(ys_) + 1)) - (ys_.sum() - ones_before)
    err = ones_before + zeros_after
    cand = [i for i in range(1, len(vs)) if vs[i] > vs[i - 1]]
    if not cand: return float(vs[0])
    best = min(err[i] for i in cand); js = [i for i in cand if err[i] == best]; i = js[len(js) // 2]
    return float((vs[i - 1] + vs[i]) / 2)


def bounds(tr_rows, places, kind='logit'):
    """장소마다 단계 경계 인구(log): 실제 단계 줄(낮 포함)로 장소마다 로지스틱(kind='stump'면 틀린 줄이 가장 적은 선), 그 단계를 두 번 넘게 못 봤으면 서울시 예측 칸 단계 경계로 대신"""
    from sklearn.linear_model import LogisticRegression
    B = {}
    for p in places:
        xs = [r for r in tr_rows if r['place'] == p]
        v = np.array([math.log((r['mn'] + r['mx']) / 2) for r in xs]); yl = np.array([LV.index(r['lvl']) for r in xs])
        fv = np.array([math.log((f[1] + f[2]) / 2) for r in xs for f in (r['fc'] or [])[:3] if f[3] in LV])
        fl = np.array([LV.index(f[3]) for r in xs for f in (r['fc'] or [])[:3] if f[3] in LV])
        B[p] = {}
        for l in (1, 2, 3):
            src = None
            for vv, yy, nm in ((v, yl >= l, '실제'), (fv, fl >= l, '예측칸')):
                if len(vv) and yy.sum() >= 2 and (~yy).sum() >= 2:
                    if kind == 'stump': B[p][l] = stump(vv, yy)
                    else: m = LogisticRegression(C=100).fit(vv[:, None], yy); B[p][l] = float(-m.intercept_[0] / m.coef_[0][0])
                    src = nm; break
            if src is None: B[p][l] = float(v.max() + math.log(1.15)) if len(v) else 0.0; src = '본 것 최대×1.15'
            B[p]['src%d' % l] = src
        for l in (2, 3): B[p][l] = max(B[p][l], B[p][l - 1])
        if B[p]['src3'] != '실제':  # 「붐빔」을 실제로 못 본 장소: 약간 붐빔 경계 위로 (보통→약간 붐빔 간격, 적어도 10%)만큼 띄움
            B[p][3] = max(B[p][3], B[p][2] + max(B[p][2] - B[p][1], math.log(1.1))); B[p]['src3'] = '간격으로 띄움'
    return B
