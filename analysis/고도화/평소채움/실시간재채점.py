# 실제 서비스 실시간 밤을 「바뀐 평소」로 다시 채점(결과18), 낮12시AI/실시간확인.py(결과17)를 고친 판
# - 바뀐 곳은 평소 b(h) 셈 하나: PING=OLD(지금 서비스, 결과17과 같은 숫자가 나와야 함), FILL, MIX2(고른 것), HIND(사후 참고: 그 밤을 뺀 12/8~ 모든 같은 묶음 실시간 밤 평균)
#   FILL·MIX2의 비율 R은 TBL=honest면 밤마다 그 밤 −6일 밤까지의 생활인구 최근 4주로(그때 알 수 있는 것만), TBL=now면 지금 만든 고정 표(평소비율표.json)
#   평소는 정답 쪽(붐빔 정답)과 예보 쪽(AI의 b, 12·10·8시 수준 특징값 lv)에 똑같이 씀, 규칙(12시 × SHAPE)은 평소를 쓰지 않음
# - 평소는 장소·시각마다 셈해 번화가로 더함(서버 rtPack에 넣을 셈과 같음), 지난 밤은 그 밤 앞 28일
# 실행: PING=MIX2 TBL=honest python3 -I 실시간재채점.py <tab.pkl> <실시간 폴더> <shape.json> <밤달력.csv> <행사_동.csv> <변형> <c> <출력.json> [평소비율표.json]
import sys, os, glob, json, numpy as np, pandas as pd
from collections import defaultdict
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '낮12시AI')); sys.path.insert(0, HERE)
import 채움
from 실험 import FEATS, model
from 채점 import score, hot

TAB, RT, SHP, CAL, EVT, VAR, C, OUT = sys.argv[1:9]
PING = os.environ.get('PING', 'MIX2'); TBLM = os.environ.get('TBL', 'honest')
TBLJ = sys.argv[9] if len(sys.argv) > 9 else None
C = float(C)
T = pd.read_pickle(TAB); D, AREAS, days, NV, B = T["D"], T["AREAS"], T["days"], T["NV"], T["B"]
SHAPE = json.load(open(SHP, encoding="utf-8"))["r"]
PLACES = {"홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], "강남역": ["강남역"], "잠실": ["잠실 관광특구"], "신림": ["신림역"], "종로·을지로": ["종로·청계 관광특구"],
          "사당": ["사당역"], "이태원": ["이태원 관광특구"], "성수": ["성수카페거리"], "신촌": ["신촌·이대역"], "건대입구": ["건대입구역"]}
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
SEQ = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
HJ = [SEQ.index(h) for h in H]
# 실시간 줄: (장소, 밤, 시) → 값들
acc = defaultdict(list); nights = set()
for f in sorted(glob.glob(os.path.join(RT, "2026-12-*.json"))):
    d = json.load(open(f, encoding="utf-8"))
    for r in d["rows"]:
        acc[(r["place"], d["night"], r["h"])].append((r["mn"] + r["mx"]) / 2); nights.add(d["night"])
nights = sorted(nights)
wkof = lambda n: 1 if pd.Timestamp(n).dayofweek in (4, 5) else 0  # 금·토 밤
def dowj(n): return (pd.Timestamp(n).dayofweek + 1) % 7
def A(area, n, h):
    t = 0
    for p in PLACES[area]:
        v = acc.get((p, n, h))
        if not v: return None
        t += np.mean(v)
    return t
_Rc = {}
def Rof(n):
    if TBLM == "now":
        t = json.load(open(TBLJ, encoding="utf-8"))
        return np.array([[t["r"][a][str(w)] for w in (0, 1)] for a in AREAS], dtype=float)
    if n not in _Rc: _Rc[n] = 채움.ratio_table(T["X"], days, str((pd.Timestamp(n) - pd.Timedelta(days=6)).date()), 4)
    return _Rc[n]
def Bv(area, n, h):
    w = wkof(n)
    if PING == "HIND":  # 사후 참고: 그 밤을 뺀 모든 같은 묶음 실시간 밤(앞뒤 모두)
        use = [m for m in nights if m != n and wkof(m) == w]
        t = 0
        for p in PLACES[area]:
            xs = [np.mean(acc[(p, m, h)]) for m in use if acc.get((p, m, h))]
            if not xs: return None
            t += np.mean(xs)
        return t
    past = [m for m in nights if m < n and m >= str((pd.Timestamp(n) - pd.Timedelta(days=28)).date())]
    if PING == "OLD":  # 결과17 셈 그대로
        have = [m for m in past if any(acc.get((p, m, hh)) for p in PLACES[area] for hh in range(24))]
        same = [m for m in have if wkof(m) == w]
        use = same if len(same) >= 2 else have
        t = 0
        for p in PLACES[area]:
            xs = [np.mean(acc[(p, m, h)]) for m in use if acc.get((p, m, h))]
            if not xs: return None
            t += np.mean(xs)
        return t
    R = Rof(n)[AREAS.index(area), w, h]
    t = 0
    for p in PLACES[area]:
        v = 채움.usual([(wkof(m), np.mean(acc[(p, m, h)])) for m in past if acc.get((p, m, h))], w, R, PING)
        if v is None: return None
        t += v
    return t
cal = pd.read_csv(CAL).set_index("밤")
ev = pd.read_csv(EVT)
code = json.load(open(os.path.join(os.path.dirname(SHP), "ai.json"), encoding="utf-8"))["orgCodes"]
c2a = {c: a for a, cs in code.items() for c in cs}
evs = defaultdict(lambda: [0, 0, 0])
for r in ev.itertuples():
    a = c2a.get(str(r.행정동코드))
    if not a: continue
    if r.종류 in {"불꽃축제", "연말타종", "핼러윈주말", "공연", "거리축제"}: evs[(r.밤, a)][0] = 1
    elif r.종류 in {"빛초롱", "대학축제"}: evs[(r.밤, a)][1] = 1
    elif r.종류 == "야구": evs[(r.밤, a)][2] = 1
di = {d.strftime("%Y-%m-%d"): i for i, d in enumerate(days)}
D0 = D.assign(t=np.log(D["y"] / D["b"]))
# 서비스 모델과 같게 배울 때 실시간 오차 흉내(lv 0.055, lw 0.087, 시드 1, 내보내기.py와 같은 셈)
rng = np.random.default_rng(1)
keys = D0[["night", "a"]].drop_duplicates()
e = pd.Series(rng.normal(0, 0.055, len(keys)), index=pd.MultiIndex.from_frame(keys)).reindex(pd.MultiIndex.from_frame(D0[["night", "a"]])).values
_ = rng.normal(0, 0, len(keys))
E = rng.normal(0, 0.087, (int(D0["a"].max()) + 1, int(D0["i"].max()) + 1)); a_, i_ = D0["a"].values.astype(int), D0["i"].values.astype(int)
for k in ("lv12", "lv10", "lv8"): D0[k] = D0[k] + e
D0["lw1"] = D0["lw1"] + E[a_, i_ - 7]; D0["lwm1"] = D0["lwm1"] + E[a_, i_ - 7]
D0["lw2"] = D0["lw2"] + E[a_, i_ - 14]; D0["lwm2"] = D0["lwm2"] + E[a_, i_ - 14]
D0["rec"] = D0["rec"] + np.mean([E[a_, i_ - k] for k in range(6, 13)], axis=0)
F = FEATS[VAR]
rows = []
for n in nights:
    if n < "2026-12-10": continue
    i = (pd.Timestamp(n) - days[0]).days  # 생활인구 배열의 밤 번호(배열 밖이면 지난 밤만 씀)
    cut = pd.Timestamp(n) - pd.Timedelta(days=6)
    tr = D0[(D0["d"] <= cut) & D0["t"].notna() & np.isfinite(D0["t"])]
    m = model().fit(tr[F].values.astype(float), tr["t"].values)
    c = cal.loc[n]
    for ai, area in enumerate(AREAS):
        a12 = A(area, n, 12); b12 = Bv(area, n, 12)
        if a12 is None or not b12: continue
        a10, b10, a8, b8 = A(area, n, 10), Bv(area, n, 10), A(area, n, 8), Bv(area, n, 8)
        lg = lambda x, y: np.log(x / y) if x and y else np.nan
        def lw(k, j):
            if k >= NV.shape[1]: return np.nan
            return np.log(NV[ai, k, j] / B[ai, k, j])
        lwm1 = np.nanmean([lw(i - 7, j) for j in HJ]); lwm2 = np.nanmean([lw(i - 14, j) for j in HJ])
        rec = np.nanmean([lw(k, j) for k in range(i - 12, i - 5) for j in HJ])
        e = evs[(n, area)]
        q = SHAPE[area][str(dowj(n))]
        v = a12; rule = {}
        for j in range(1, len(SEQ)):
            v = v * q[str(SEQ[j - 1])]; rule[SEQ[j]] = v
        for hi, h in enumerate(H):
            j = SEQ.index(h)
            f = dict(a=ai, hi=hi, dow=dowj(n), wk=wkof(n), hol=c["공휴일_고친목록"], nxhol=c["다음날쉼_고친목록"], lv12=lg(a12, b12), lv10=lg(a10, b10), lv8=lg(a8, b8),
                     lw1=lw(i - 7, j), lw2=lw(i - 14, j), lwm1=lwm1, lwm2=lwm2, rec=rec, ev_big=e[0], ev_mid=e[1], bb=e[2], mon=12,
                     temp=c["기온_저녁평균"], rain=c["비_저녁합"], pay=c["월급날근처"], xmas=c["크리스마스이브"] + c["크리스마스"], suneung=c["수능날"], yd=np.nan)
            b = Bv(area, n if h >= 6 else n, h)
            yv = A(area, n, h)
            p = m.predict(np.array([[f[k] for k in F]], dtype=float))[0]
            rows.append(dict(night=n, area=area, h=h, y=yv, b=b, rule=rule[h] * (1.099 if e[0] else 1), ai=(b * np.exp(p) / C) if b else None, **{k: f[k] for k in F}))
R = pd.DataFrame(rows)
R.to_pickle(OUT.replace(".json", ".pkl"))
ok = R[R["y"].notna() & R["b"].notna()]
res = {"밤": sorted(ok["night"].unique().tolist()), "칸": len(ok)}
for nm, col in [("지금 규칙", "rule"), ("AI", "ai")]:
    res[nm] = score(ok["y"].values.astype(float), ok["b"].values.astype(float), ok[col].values.astype(float))
    res[nm + "_밤마다"] = {n: score(g["y"].values.astype(float), g["b"].values.astype(float), g[col].values.astype(float)) for n, g in ok.groupby("night")}
    res[nm + "_번화가마다_퍼센트오차"] = {a: score(g["y"].values.astype(float), g["b"].values.astype(float), g[col].values.astype(float))["퍼센트오차"] for a, g in ok.groupby("area")}
# 서비스 평소(b)가 같은 요일 묶음 2밤 이상으로 셈해진 밤만(금·토 밤 12/11·12/12는 지난 금·토 실시간 밤이 없어 평일 밤과 견줌)
same = [n for n in res["밤"] if len([m for m in nights if m < n and wkof(m) == wkof(n)]) >= 2]
okS = ok[ok["night"].isin(same)]
res["같은묶음밤"] = same
for nm, col in [("지금 규칙", "rule"), ("AI", "ai")]:
    res[nm + "_같은묶음밤"] = score(okS["y"].values.astype(float), okS["b"].values.astype(float), okS[col].values.astype(float))
print("같은 묶음 밤", same, "규칙", res["지금 규칙_같은묶음밤"], "AI", res["AI_같은묶음밤"])
okF = ok[ok["night"].map(wkof) == 1]
for nm, col in [("지금 규칙", "rule"), ("AI", "ai")]:
    res[nm + "_금토밤"] = score(okF["y"].values.astype(float), okF["b"].values.astype(float), okF[col].values.astype(float))
    res[nm + "_금토아닌밤"] = score(ok[~ok.index.isin(okF.index)]["y"].values.astype(float), ok[~ok.index.isin(okF.index)]["b"].values.astype(float), ok[~ok.index.isin(okF.index)][col].values.astype(float))
res["평소"] = PING; res["비율표"] = TBLM
print("금토 밤 규칙", res["지금 규칙_금토밤"], "AI", res["AI_금토밤"])
# 오늘 밤(실제가 아직 없는 밤) 시연 번화가 예보
today = R[R["y"].isna()]
res["실제없는밤_종로을지로"] = {n: {"시각": g["h"].tolist(), "규칙_%": [round((r / b - 1) * 100) for r, b in zip(g["rule"], g["b"])], "AI_%": [round((x / b - 1) * 100) for x, b in zip(g["ai"], g["b"])]}
                         for n, g in today[today["area"] == "종로·을지로"].groupby("night")}
json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=float)
print(json.dumps({k: res[k] for k in ("밤", "칸", "지금 규칙", "AI")}, ensure_ascii=False, default=float))
for n in res["밤"]: print(n, "규칙", res["지금 규칙_밤마다"][n]["퍼센트오차"], res["지금 규칙_밤마다"][n]["F1"], "| AI", res["AI_밤마다"][n]["퍼센트오차"], res["AI_밤마다"][n]["F1"])
print("번화가 퍼센트오차 규칙", res["지금 규칙_번화가마다_퍼센트오차"]); print("AI", res["AI_번화가마다_퍼센트오차"])
print(json.dumps(res["실제없는밤_종로을지로"], ensure_ascii=False))
