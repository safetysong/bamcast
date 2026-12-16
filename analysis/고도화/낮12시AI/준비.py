# 낮 12시 AI 예보 실험(결과17) 자료 표 만들기
# - 생활인구(OA-23016) 번화가 10곳(동 합) 시각별 값으로, 밤마다·번화가마다·맞힐 시각(19~03시)마다 한 줄
# - 지금 서비스 규칙(rtPack의 낮 12시 예보)을 생활인구로 똑같이 흉내 낸 값(rule)과, AI가 쓸 특징값을 함께 만듦
# - 날 T 12시에 아는 것만: 그날 0~12시 값(서비스에서는 실시간 도시데이터로 바꿔 넣음), 생활인구 지난 밤은 T−6일 밤까지(공개 지연 5일),
#   달력·공휴일, 행사(서비스에서는 AI 오늘 밤 조사), 평소(b)는 서비스처럼 그 밤 앞 28일 같은 요일 묶음 평균(서비스는 실시간 자료로 셈)
# 실행: python3 -I 준비.py <age.pkl> <추가 rows.json들(쉼표)> <밤달력_추가.csv> <행사_동.csv> <ai.json> <출력.pkl>
import sys, json, numpy as np, pandas as pd

AGE, ROWS, CAL, EVT, AIJ, OUT = sys.argv[1:7]
org = json.load(open(AIJ, encoding="utf-8"))["orgCodes"]
AREAS = list(org)  # 순서 = 모델의 번화가 번호
code2a = {c: i for i, (a, cs) in enumerate(org.items()) for c in cs}
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
SEQ = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
PAST = 28

G = pd.read_pickle(AGE)
G = G[G["행정동코드"].isin(code2a)].copy()
G["d"] = G["날"].dt.strftime("%Y%m%d")
ex = []
for f in ROWS.split(","):
    for d, h, c, v in json.load(open(f)):
        if c in code2a: ex.append((d, int(h), c, float(v)))
E = pd.DataFrame(ex, columns=["d", "시", "행정동코드", "생활인구합계"])
A = pd.concat([G[["d", "시", "행정동코드", "생활인구합계"]], E]).drop_duplicates(["d", "시", "행정동코드"], keep="first")
A["a"] = A["행정동코드"].map(code2a)
days = pd.date_range("2023-01-01", "2026-12-12")
di = {d.strftime("%Y%m%d"): i for i, d in enumerate(days)}
ND = len(days)
X = np.full((len(AREAS), ND, 24), np.nan)
cnt = np.zeros((len(AREAS), ND, 24))
for (d, h, a), v in A.groupby(["d", "시", "a"])["생활인구합계"].agg(["sum", "count"]).iterrows():
    if d in di: X[a, di[d], h] = v["sum"]; cnt[a, di[d], h] = v["count"]
need = np.array([len(cs) for cs in org.values()])[:, None, None]
X[cnt < need] = np.nan  # 동 하나라도 빠진 칸은 비움
print("날", ND, "빈 칸 비율", np.isnan(X).mean().round(4), "마지막 날", days[-1].date())

# 밤 i의 16시각 값(12~23시는 그날, 0~3시는 다음 날)
def nightv(i):
    out = np.full((len(AREAS), len(SEQ)), np.nan)
    for j, h in enumerate(SEQ):
        k = i if h >= 6 else i + 1
        if k < ND: out[:, j] = X[:, k, h]
    return out
NV = np.stack([nightv(i) for i in range(ND)], 1)  # (area, night, 16)
HJ = [SEQ.index(h) for h in H]
dow = np.array([(d.weekday() + 1) % 7 for d in days])  # 0=일(getUTCDay)
wk = ((dow == 5) | (dow == 6)).astype(int)

# 평소 b: 그 밤 앞 28일 같은 요일 묶음(금·토 / 그 밖) 평균(그 묶음이 2밤 넘으면, 생활인구는 늘 넘음), 시각마다
def base(i, j):
    xs = [k for k in range(i - PAST, i) if k >= 0 and wk[k] == wk[i]]
    v = NV[:, xs, j]
    return np.nanmean(v, axis=1) if len(xs) else np.full(len(AREAS), np.nan)
# 아침 시각(8·10시)은 그날 값 X[:, i, h], 평소도 같은 묶음 그 시각
def mbase(i, h):
    xs = [k for k in range(i - PAST, i) if k >= 0 and wk[k] == wk[i]]
    return np.nanmean(X[:, xs, h], axis=1)
import warnings; warnings.filterwarnings("ignore")
B = np.full((len(AREAS), ND, len(SEQ)), np.nan)
BM = np.full((len(AREAS), ND, 2), np.nan)
B4 = np.full((len(AREAS), ND, len(SEQ)), np.nan)  # 같은 요일 지난 4주 평균(결과13 붐빔 기준, 참고 채점용)
for i in range(PAST, ND):
    for j in range(len(SEQ)): B[:, i, j] = base(i, j)
    BM[:, i, 0] = mbase(i, 8); BM[:, i, 1] = mbase(i, 10)
    B4[:, i, :] = np.nanmean(NV[:, [i - 7, i - 14, i - 21, i - 28], :], axis=1)
# SHAPE: 같은 요일 가장 최근 4밤(공개 지연 5일이면 i−7, i−14, i−21, i−28 밤이 다 있음)의 h→h+1 비율 가운데값
SH = np.full((len(AREAS), ND, len(SEQ) - 1), np.nan)
for i in range(PAST, ND):
    R = NV[:, [i - 7, i - 14, i - 21, i - 28], :]
    SH[:, i, :] = np.nanmedian(R[:, :, 1:] / R[:, :, :-1], axis=1)

cal = pd.read_csv(CAL).set_index("밤")
ev = pd.read_csv(EVT); ev["a"] = ev["행정동코드"].astype(str).map(code2a); ev = ev.dropna(subset=["a"])
BIG = {"불꽃축제", "연말타종", "핼러윈주말", "공연", "거리축제"}  # scan_pre.js effect 「큰」과 같은 종류
MID = {"빛초롱", "대학축제"}
evs = {}
for r in ev.itertuples():
    k = (r.밤, int(r.a)); e = evs.setdefault(k, [0, 0, 0])
    if r.종류 in BIG: e[0] = 1
    elif r.종류 in MID: e[1] = 1
    elif r.종류 == "야구": e[2] = 1

rows = []
for i in range(PAST + 14, ND):
    night = days[i].strftime("%Y-%m-%d")
    c = cal.loc[night] if night in cal.index else None
    g = lambda k: (float(c[k]) if c is not None and pd.notna(c[k]) else np.nan)
    for a in range(len(AREAS)):
        p12 = NV[a, i, 0]
        if not (p12 > 0) or not (B[a, i, 0] > 0): continue
        # 규칙: 12시 실제 × SHAPE 차례로 곱함
        n = p12; rule = {}
        for j in range(1, len(SEQ)):
            n = n * SH[a, i, j - 1]
            rule[SEQ[j]] = n
        lw = lambda k, j: np.log(NV[a, k, j] / B[a, k, j])
        lwm1 = np.nanmean([lw(i - 7, j) for j in HJ]); lwm2 = np.nanmean([lw(i - 14, j) for j in HJ])
        rec = np.nanmean([lw(k, j) for k in range(i - 12, i - 5) for j in HJ])  # T−12 ~ T−6 밤 평소 대비 수준
        yd = np.nanmean([lw(i - 1, j) for j in HJ])  # 어젯밤(실시간에서만 앎, 참고 변형)
        e = evs.get((night, a), [0, 0, 0])
        for hi, h in enumerate(H):
            j = SEQ.index(h)
            rows.append(dict(i=i, night=night, a=a, area=AREAS[a], hi=hi, h=h, dow=dow[i], wk=wk[i],
                y=NV[a, i, j], b=B[a, i, j], b4=B4[a, i, j], rule=rule[h], p12=p12,
                lv12=np.log(p12 / B[a, i, 0]), lv10=np.log(X[a, i, 10] / BM[a, i, 1]), lv8=np.log(X[a, i, 8] / BM[a, i, 0]),
                lw1=lw(i - 7, j), lw2=lw(i - 14, j), lwm1=lwm1, lwm2=lwm2, rec=rec, yd=yd,
                hol=g("공휴일_고친목록"), nxhol=g("다음날쉼_고친목록"), ev_big=e[0], ev_mid=e[1], bb=e[2],
                mon=days[i].month, temp=g("기온_저녁평균"), rain=g("비_저녁합"), pay=g("월급날근처"),
                xmas=g("크리스마스이브") + g("크리스마스") if c is not None else np.nan, suneung=g("수능날")))
D = pd.DataFrame(rows)
D["d"] = pd.to_datetime(D["night"])
pd.to_pickle({"D": D, "AREAS": AREAS, "H": H, "days": days, "X": X, "B": B, "BM": BM, "SH": SH, "NV": NV}, OUT)
print("줄", len(D), D["night"].min(), "~", D["night"].max(), "y 빈 줄", D["y"].isna().sum())
