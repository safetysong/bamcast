# 실시간 밤 예보 실험(12/15 새벽, 실시간 일꾼)이 함께 쓰는 것: 서울 실시간 인구 한 밤치 읽기, 장소·번화가 목록, 견줄 칸 만들기
# - 자료: 배포 서버 /api/live/rt?night= 로 받은 JSON(한 밤 = 그날 06시 ~ 다음 날 05시 59분)
#   한 줄 = 장소·받은 시각 t·인구 범위(mn~mx)·혼잡 단계·서울시 예측 fc([시각, 최소, 최대, 단계], 12/14 21시 25분쯤까지 3시간치, 그 뒤 12시간치)
# - 다른 스크립트(실시간_다시재기.py, 실시간47.py, 실시간섞기.py)가 import 해서 씀(혼자 돌리는 파일 아님)
import json, glob, os, math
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
