# R2: 47개월 생활인구로 배운 1시간 앞 AI를 실시간 밤에 씀(12/15 새벽, 실시간 일꾼)
# 생각
#   - 생활인구(행정동, OA-23016)는 공개가 5일쯤 늦어 그날 밤 값이 없음 → 그날 밤 값 자리에 서울 실시간 인구(장소)를 행정동 크기로 옮겨 넣음
#   - 옮기는 비율 C(번화가, 시) = 실시간 장소 합 ÷ 생활인구 동 합, 같은 시각이 겹치는 때(12/8 16시~12/9 23시, 생활인구 시트 미리보기)로 정함
#     (실시간 장소 구역과 행정동 구역이 달라 시각마다 비율이 다름, 예: 잠실 낮 0.8·새벽 0.25)
#     다른 길 「us」: 시험 밤 앞의 실시간 밤들 ÷ 그 밤들의 생활인구 평균4(같은 요일 지난 4주 평균)로 정함(공개 지연과 상관없이 앞으로만 감)
#   - 번화가 값을 동마다 나눌 때는 그 밤 기준(가운데4)의 동 몫대로 나눔
#   - AI = 실험47.py 1시간 앞 설정(저녁 모델 base+flow+shape+clean, chg, near, HGB 나무 300·학습률 0.05·잎 31), 배움은 2026-11-30까지 자료로 한 번
#     실험47.py는 고치지 않고 변수 만드는 코드를 그대로 옮겨 씀(같은 계산), 1시간 앞 섞기도 그대로(AI 0.6 + 평소 대비 그대로 0.4)
#   - 예보: 생활인구 크기 예보를 C(맞힐 시각)로 다시 실시간 크기로 옮기고, 번화가 배수(맞힐 때 ÷ 지금)를 장소마다 곱함
# 견줌(같은 칸): 정각 I(18~01시)에 낸 k = 1~3시간 앞, 맞힐 시각 T 19~02시, 장소 12곳
#   서울시 예측, 흐름 따라가기(지금 서비스), 지금 그대로, 평소 대비 그대로, AI47, AI47 섞기
#   「평소보다 10% 넘게 붐빔」: 번화가 실제 > 1.1 × 평소, 평소 = 생활인구 평균4(그 밤 기준 같은 요일 지난 4주, 공개된 자료) × C_ov(번화가, 시)
# 쓰는 법: OMP_NUM_THREADS=1 python3 -I 실시간47.py <cubes47_live.npz> <weather_yr_1130.json> <날씨_넓게.json> <rt 폴더> <shape.json> <출력 폴더>
import sys, os, json, time, pickle, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGR
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, hour_cases, wape, PLACES, AREA, F

CUBE, WJ, WJ2, RT, SHAPEJ, OUT = sys.argv[1:7]
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
TRAIN_END = pd.Timestamp('2026-11-30')
Z = np.load(CUBE)
POP0 = Z['POP'].copy(); NIGHTS = pd.to_datetime(Z['NIGHTS'].astype('datetime64[D]'))
DONGS = [str(x) for x in Z['DONGS']]; ORGS = [str(x) for x in Z['ORG']]
code2org = dict(zip(DONGS, ORGS))
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]
NI = {n: i for i, n in enumerate(NIGHTS)}
NN, ND, NK = POP0.shape
DI = {c: i for i, c in enumerate(DONGS)}
AREAS = list(PLACES)
ADI = {a: [DI[c] for c in DONGS if code2org[c] == a] for a in AREAS}

# ---------- 실시간 자료: 장소·밤·시(정각 값) ----------
snap, rt_nights = load_rt(RT)
RTN = [pd.Timestamp(n) for n in rt_nights]
import bisect
SER = {}
for (p_, t_), r_ in snap.items(): SER.setdefault(p_, []).append((pd.Timestamp(t_), (r_['mn'] + r_['mx']) / 2))
for p_ in SER: SER[p_].sort()
STALE = pd.Timedelta(minutes=40)
def rt_at(place, n, h):  # 밤 n의 h시 정각 값(새벽은 다음 날), 정각 값이 빠졌으면 그 앞 40분 안의 마지막 값(그 시각에 이미 알던 값)
    tau = n + pd.Timedelta(days=int(h < 6)) + pd.Timedelta(hours=h)
    xs = SER.get(place, []); i = bisect.bisect_right(xs, (tau, float('inf'))) - 1
    return xs[i][1] if i >= 0 and tau - xs[i][0] < STALE else None
RTA = np.full((NN, len(AREAS), NK), np.nan)  # 번화가 실시간 합(장소가 모두 있을 때만)
for n in RTN:
    for ai, a in enumerate(AREAS):
        for h in HRS:
            vs = [rt_at(p, n, h) for p in PLACES[a]]
            if all(v is not None for v in vs): RTA[NI[n], ai, KI[h]] = sum(vs)
# 겹치는 생활인구(시트 미리보기로 채운 칸) → C_ov
LIV = np.stack([np.nansum(POP0[:, ADI[a], :], axis=1) * np.where(np.isnan(POP0[:, ADI[a], :]).any(axis=1), np.nan, 1) for a in AREAS], axis=1)  # (밤, 번화가, 시)
with np.errstate(all='ignore'):
    RAT_OV = RTA / LIV
C_OV = np.nanmean(RAT_OV, axis=0)  # (번화가, 시), 겹친 칸이 있는 시만
ov_n = np.sum(np.isfinite(RAT_OV), axis=0)
print('겹친 칸(번화가×시) 수', int(np.isfinite(RAT_OV).sum()), '겹친 밤', sorted({str(NIGHTS[i].date()) for i in np.where(np.isfinite(RAT_OV).any(axis=(1, 2)))[0]}), flush=True)
print('C_ov(밤 18~02시 평균)', {a: round(float(np.nanmean(C_OV[i, K18:15])), 3) for i, a in enumerate(AREAS)}, flush=True)

# ---------- 생활인구 큐브에서 실시간 밤 값 지우고 실시간 추정으로 바꿈(그 밤 생활인구는 실시간 때 모름) ----------
def med4c(X):
    L = np.stack([np.roll(X, k, axis=0) for k in (7, 14, 21, 28)]); L[:, :28] = np.nan
    return np.nanmedian(L, axis=0)
with np.errstate(all='ignore'):
    M4_0 = med4c(POP0)
def est_cube(C):
    """C(밤, 번화가, 시)로 실시간 밤 값을 동 크기로 옮긴 큐브"""
    P = POP0.copy()
    for n in RTN:
        i = NI[n]
        for ai, a in enumerate(AREAS):
            ds = ADI[a]
            with np.errstate(all='ignore'):
                share = M4_0[i, ds, :] / np.nansum(M4_0[i, ds, :], axis=0)
                P[i, ds, :] = RTA[i, ai, :] / C[i, ai, :] * share
    return P
CAL = {}
CAL['ov'] = np.broadcast_to(C_OV, (NN,) + C_OV.shape).copy()
# us: 시험 밤 앞 실시간 밤들의 (실시간 합 ÷ 생활인구 평균4 합)
L4m = np.stack([np.roll(POP0, k, axis=0) for k in (7, 14, 21, 28)]); L4m[:, :28] = np.nan
with np.errstate(all='ignore'):
    MEAN4_0 = np.nanmean(L4m, axis=0)
MEAN4A = np.stack([np.nansum(MEAN4_0[:, ADI[a], :], axis=1) for a in AREAS], axis=1)
CUS = np.full((NN, len(AREAS), NK), np.nan)
for n in RTN:
    prev = [NI[m] for m in RTN if m < n]
    if prev:
        with np.errstate(all='ignore'):
            CUS[NI[n]] = np.nansum(np.where(np.isfinite(RTA[prev]), RTA[prev], 0), axis=0) / np.nansum(np.where(np.isfinite(RTA[prev]), MEAN4A[prev], 0), axis=0)
CUS[~np.isfinite(CUS)] = np.nan
CAL['us'] = CUS

# ---------- 날씨: 배움 기간은 실험47과 같은 파일, 12월은 날씨_넓게(좌표가 조금 달라 11/2~11/30 겹친 때 기온 차를 더함) ----------
w = json.load(open(WJ))['hourly']
W = pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')
w2 = json.load(open(WJ2, encoding='utf-8'))['hourly']
W2 = pd.DataFrame({'t': pd.to_datetime(w2['time']), '비': w2['precipitation'], '기온': w2['temperature_2m']}).set_index('t')
j = W.loc['2026-11-02':'2026-11-30'].join(W2, rsuffix='2').dropna()
off = float((j['기온'] - j['기온2']).mean())
W2 = W2.loc[W.index.max() + pd.Timedelta(hours=1):].copy(); W2['기온'] += off
W = pd.concat([W, W2])
print(f'날씨 이음: 12월은 날씨_넓게, 기온 {off:+.2f}도 더함, 끝 {W.index.max()}', flush=True)

# ---------- 달력(실험47.py 그대로 옮김) ----------
HOL = {dt.date(*x) for x in [
    (2023, 1, 1), (2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 3, 1), (2023, 5, 5), (2023, 5, 27), (2023, 5, 29), (2023, 6, 6),
    (2023, 8, 15), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30), (2023, 10, 2), (2023, 10, 3), (2023, 10, 9), (2023, 12, 25),
    (2024, 1, 1), (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 3, 1), (2024, 4, 10), (2024, 5, 5), (2024, 5, 6), (2024, 5, 15),
    (2024, 6, 6), (2024, 8, 15), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18), (2024, 10, 1), (2024, 10, 3), (2024, 10, 9), (2024, 12, 25),
    (2025, 1, 1), (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 3, 1), (2025, 3, 3), (2025, 5, 5), (2025, 5, 6), (2025, 6, 3),
    (2025, 6, 6), (2025, 8, 15), (2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
MJ = {dt.date(*x) for x in [(2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30),
    (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18),
    (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8),
    (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
HAND = [('2025-10-31', '이태원'), ('2025-10-31', '홍대·합정'), ('2025-11-01', '이태원'), ('2025-11-01', '홍대·합정'),
        ('2026-10-30', '이태원'), ('2026-10-30', '홍대·합정'), ('2026-10-31', '이태원'), ('2026-10-31', '홍대·합정'), ('2026-09-05', '홍대·합정'),
        ('2023-10-27', '이태원'), ('2023-10-27', '홍대·합정'), ('2023-10-28', '이태원'), ('2023-10-28', '홍대·합정'),
        ('2024-10-25', '이태원'), ('2024-10-25', '홍대·합정'), ('2024-10-26', '이태원'), ('2024-10-26', '홍대·합정'),
        ('2023-10-07', '홍대·합정'), ('2024-10-05', '홍대·합정'), ('2025-09-27', '홍대·합정')]
HS = {(pd.Timestamp(a), b) for a, b in HAND}
D1 = pd.Timedelta(days=1)
평일쉼 = lambda d: int(d in HOL and d.weekday() < 5)
명절 = lambda n: int(any((n + pd.Timedelta(days=k)).date() in MJ for k in (0, 1)))
cal = pd.DataFrame({'밤': NIGHTS})
cal['요일'] = cal['밤'].dt.dayofweek
cal['다음날쉼'] = [int((n + D1).date() in HOL or (n + D1).dayofweek >= 5) for n in NIGHTS]
cal['오늘쉼'] = [int(n.date() in HOL or n.dayofweek >= 5) for n in NIGHTS]
cal['명절'] = [명절(n) for n in NIGHTS]
cal['평일쉼앞'] = [int(평일쉼((n + D1).date()) or 평일쉼(n.date())) for n in NIGHTS]
cal['지난주쉼'] = [int(평일쉼((n - pd.Timedelta(days=6)).date()) or 평일쉼((n - pd.Timedelta(days=7)).date()) or 명절(n - pd.Timedelta(days=7))) for n in NIGHTS]
ODD = np.array([bool(r.평일쉼앞 or r.명절) for r in cal.itertuples()])

def shift(X, k):
    Y = np.full_like(X, np.nan)
    if k > 0: Y[k:] = X[:-k]
    else: Y[:k] = X[-k:]
    return Y
def lags(X, ks): return np.stack([shift(X, k) for k in ks])

def build(POP, rows_mask_fn):
    """실험47.py의 base+flow+shape+clean 변수를 같은 식으로 만듦(저녁 모델 칸만), rows_mask_fn(D)로 줄을 고름"""
    L4P = lags(POP, (7, 14, 21, 28))
    with np.errstate(all='ignore'):
        M4 = np.nanmedian(L4P, axis=0); MEAN4 = np.nanmean(L4P, axis=0)
        RAT = POP / M4; RTM = POP / MEAN4
        M8 = np.nanmedian(lags(POP, (7, 14, 21, 28, 35, 42, 49, 56)), axis=0)
        L8 = lags(POP, (7, 14, 21, 28, 35, 42, 49, 56))
        oddL = np.stack([shift(ODD.astype(float), k) for k in (7, 14, 21, 28, 35, 42, 49, 56)]) > 0
        ev = np.zeros((NN, ND), bool)
        for (n, a) in HS:
            if n in NI:
                for c in DONGS:
                    if code2org[c] == a: ev[NI[n], DI[c]] = True
        evL = np.stack([shift(ev.astype(float), k) for k in (7, 14, 21, 28, 35, 42, 49, 56)]) > 0
        bad = oddL[:, :, None, None] | evL[:, :, :, None]
        L8 = np.where(bad, np.nan, L8)
        cnt = np.cumsum(~np.isnan(L8), axis=0)
        L8 = np.where(cnt <= 4, L8, np.nan)
        CL4 = np.nanmedian(L8, axis=0)
        STEP = L4P[:, :, :, 1:] / L4P[:, :, :, :-1]
        MEDSTEP = np.nanmedian(STEP, axis=0)
    pairs = [(t, h) for t in range(K18, NK - 1) for h in range(t + 1, NK) if (h - t <= 3 or t == K18)]  # 저녁 모델 + near
    n_ = np.repeat(np.arange(NN), ND * len(pairs)); d_ = np.tile(np.repeat(np.arange(ND), len(pairs)), NN)
    t_ = np.tile(np.array([p[0] for p in pairs]), NN * ND); h_ = np.tile(np.array([p[1] for p in pairs]), NN * ND)
    D = pd.DataFrame({'n': n_, 'd': d_, 'kt': t_, 'kh': h_}); D['밤'] = NIGHTS[D['n'].values]
    D = D[rows_mask_fn(D)].reset_index(drop=True)
    n_, d_, t_, h_ = (D[c].values for c in ('n', 'd', 'kt', 'kh'))
    D['인구'] = POP[n_, d_, h_]; D['가운데4'] = M4[n_, d_, h_]; D['평균4'] = MEAN4[n_, d_, h_]
    D['지난주'] = L4P[0, n_, d_, h_]; D['4주전'] = L4P[3, n_, d_, h_]
    X = {}
    X['동번호'] = d_; X['시'] = np.array(HRS)[h_]
    for c in ['요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼']: X[c] = cal[c].values[n_]
    ts = D['밤'] + pd.to_timedelta(X['시'] + (X['시'] < 6) * 24, unit='h')
    X['비'] = W['비'].reindex(ts).values; X['기온'] = W['기온'].reindex(ts).values
    for i, nm in enumerate(['지난주', '2주전', '3주전', '4주전']):
        X[nm] = L4P[i, n_, d_, h_]; X[nm + '비'] = X[nm] / D['가운데4'].values
    X['가운데4'] = D['가운데4'].values
    X['오늘18시비'] = RAT[n_, d_, K18]; X['최근시비'] = RAT[n_, d_, t_]; X['몇시간앞'] = h_ - t_
    X['앞시비1'] = RAT[n_, d_, t_ - 1]; X['앞시비2'] = RAT[n_, d_, t_ - 2]; X['기울기'] = X['최근시비'] - X['앞시비1']
    X['낮12비'] = RAT[n_, d_, KI[12]]; X['낮15비'] = RAT[n_, d_, KI[15]]; X['낮17비'] = RAT[n_, d_, KI[17]]
    with np.errstate(all='ignore'):
        sh = np.nanmedian(L4P[:, n_, d_, h_] / L4P[:, n_, d_, t_], axis=0)
        X['모양투영'] = POP[n_, d_, t_] * sh / D['가운데4'].values
        X['지난주모양'] = L4P[0, n_, d_, h_] / L4P[0, n_, d_, t_]
        X['기준선눌림'] = CL4[n_, d_, h_] / D['가운데4'].values
        X['깨끗최근시비'] = POP[n_, d_, t_] / CL4[n_, d_, t_]
        X['8주배'] = M8[n_, d_, h_] / D['가운데4'].values
    X = pd.DataFrame(X)
    D['y'] = D['인구'] / D['가운데4']
    D['그대로비'] = RTM[n_, d_, t_]
    D['지금'] = POP[n_, d_, t_]; D['지금평균4'] = MEAN4[n_, d_, t_]
    cum = np.ones(len(D))
    for jj in range(NK - 1):
        use = (t_ <= jj) & (jj < h_)
        cum = np.where(use, cum * MEDSTEP[n_, d_, jj], cum)
    with np.errstate(all='ignore'): D['흐름비'] = POP[n_, d_, t_] * cum / D['평균4'].values
    return D, X

FEATS = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '가운데4',
         '지난주비', '2주전비', '3주전비', '4주전비', '오늘18시비', '최근시비', '몇시간앞',
         '앞시비1', '앞시비2', '기울기', '낮12비', '낮15비', '낮17비', '모양투영', '지난주모양', '기준선눌림', '깨끗최근시비', '8주배']

# ---------- 배움(한 번, 2026-11-30까지 자료) ----------
MP = os.path.join(OUT, 'ai47_1h_model.pkl')
if os.path.exists(MP):
    model = pickle.load(open(MP, 'rb')); print('배운 모델 다시 씀', MP, flush=True)
else:
    def trmask(D):
        tdate = D['밤'] + pd.to_timedelta((np.array(HRS)[D['kh'].values] < 6).astype(int), unit='D')
        return (tdate <= TRAIN_END).values
    Dtr, Xtr = build(POP0, trmask)
    ok = Dtr['y'].notna().values & np.isfinite(Dtr['y'].values) & Dtr['지난주'].notna().values & Dtr['4주전'].notna().values & Dtr['가운데4'].notna().values
    Xtr = Xtr[ok]; ytr = Dtr['y'].values[ok]
    base = Xtr['최근시비'].values; okb = np.isfinite(base) & (base > 0)
    keep = [c for c in FEATS if Xtr[c].nunique() >= 2]
    assert keep == FEATS, set(FEATS) - set(keep)
    print(f'배움 줄 {okb.sum()} ({Dtr["밤"][ok].min().date()} ~ {Dtr["밤"][ok].max().date()}), {time.time() - T0:.0f}초', flush=True)
    model = HGR(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, l2_regularization=0.0, categorical_features=np.array([f == '동번호' for f in FEATS]), random_state=0)
    model.fit(Xtr[okb][FEATS], ytr[okb] / base[okb])
    pickle.dump(model, open(MP, 'wb'))
    print(f'배움 끝 {time.time() - T0:.0f}초', flush=True)
    del Dtr, Xtr

# ---------- 실시간 밤 예보 ----------
shape = json.load(open(SHAPEJ, encoding='utf-8'))['r']
cases = [c for c in hour_cases(snap, shape) if c['I'].hour >= 18 or c['I'].hour <= 1]
rtmask = lambda D: D['밤'].isin(RTN).values
res = {}
for cname, C in CAL.items():
    P = est_cube(C)
    D, X = build(P, rtmask)
    m = D['최근시비'].notna().values if '최근시비' in D else None
    base = X['최근시비'].values
    pred = np.full(len(D), np.nan); ok = np.isfinite(base) & (base > 0)
    pred[ok] = model.predict(X[ok][FEATS]) * base[ok]
    D['AI'] = pred * D['가운데4']                      # 동 크기 예보
    D['비율그대로'] = D['그대로비'] * D['평균4']        # 평소 대비 그대로(실험47의 1시간 전 그대로)
    D['섞기'] = np.where(D['kh'] - D['kt'] == 1, 0.6 * D['AI'] + 0.4 * D['비율그대로'], D['AI'])
    D['area'] = [code2org[DONGS[i]] for i in D['d']]
    G = D.groupby(['밤', 'area', 'kt', 'kh'])[['AI', '비율그대로', '섞기', '지금', '평균4']].sum(min_count=1).reset_index()
    cnt = D.groupby(['밤', 'area', 'kt', 'kh'])['AI'].count().values
    G.loc[cnt < np.array([len(ADI[a]) for a in G['area']]), ['AI', '비율그대로', '섞기']] = np.nan
    look = {(r.밤, r.area, r.kt, r.kh): r for r in G.itertuples()}
    out = []
    for c in cases:
        n = pd.Timestamp(c['night']); t, h = KI[c['I'].hour], KI[c['T'].hour]
        r = look.get((n, c['area'], t, h))
        ai_ = list(AREAS).index(c['area'])
        if r is None: continue
        Ch, Ct = C[NI[n], ai_, h], C[NI[n], ai_, t]
        now_a = RTA[NI[n], ai_, t]
        if not (np.isfinite(Ch) and np.isfinite(Ct) and np.isfinite(now_a) and np.isfinite(r.AI)): continue
        mult = {k: getattr(r, k) * Ch / now_a for k in ('AI', '비율그대로', '섞기')}
        usual = MEAN4A[NI[n], ai_, h] * C_OV[ai_, h]  # 평소(정의는 C_ov로 고정)
        act_a = RTA[NI[n], ai_, h]
        out.append({**{k: c[k] for k in ('place', 'area', 'k', 'night', 'a', 'alv', 'seoul', 'slv', 'flow', 'keep', 'nowlv')}, 'I': str(c['I']), 'T': str(c['T']),
                    'ai47': c['keep'] * mult['AI'], 'ratiokeep': c['keep'] * mult['비율그대로'], 'ai47b': c['keep'] * mult['섞기'],
                    'area_now': now_a, 'area_act': act_a, 'area_usual': usual, 'area_mult_ai': mult['AI'], 'area_mult_b': mult['섞기'], 'area_mult_rk': mult['비율그대로']})
    res[cname] = out
    print(f'[{cname}] 칸 {len(out)} / {len(cases)}, {time.time() - T0:.0f}초', flush=True)
json.dump({'C_ov': {a: [None if not np.isfinite(v) else round(float(v), 4) for v in C_OV[i]] for i, a in enumerate(AREAS)}, 'HRS': HRS, 'cases': res},
          open(os.path.join(OUT, 'ai47_rt_cases.json'), 'w', encoding='utf-8'), ensure_ascii=False, default=str)

# ---------- 채점(시험 밤 = 셋째 밤부터, 다른 표와 같음) ----------
TEST = rt_nights[2:]
for cname, out in res.items():
    xs = [c for c in out if c['night'] in TEST]
    print(f'\n=== 옮기는 비율 {cname}, 시험 밤 {TEST[0]}~{TEST[-1]} (장소 칸, 정각 18~01시에 냄)')
    for k in (1, 2, 3):
        ys = [c for c in xs if c['k'] == k]
        print(k, len(ys), ' '.join(f"{key} {wape(ys, key):.2f}" for key in ('seoul', 'flow', 'keep', 'ratiokeep', 'ai47', 'ai47b')))
print(f'끝 {time.time() - T0:.0f}초')
