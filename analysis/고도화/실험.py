# 밤 예보 고도화 시험(12/07 기획자 지시)
# 출발점은 시험 ⑩(analysis/인파예보_매시간.py): 매시 정각 t에 그 시각 실제 인구를 보고 남은 시간 h를 다시 예보, 동 19곳, 붐빔 = 같은 요일 지난 4주 평균 × 1.1
# 고르기 기간 2026.6.15~10.4(16주)만 화면에 냄, 확인 기간 10.5~11.29(8주)는 봉인 파일에만 적음(방법을 다 고른 뒤 한 번 엶)
# 실행: OMP_NUM_THREADS=2 python3 -I -u analysis/고도화/실험.py <cache.pkl> <weather_yr.json> <출력 폴더> <설정> [<설정> ...]
#   설정 = 변수묶음(+로 이음):모델[:옵션,옵션]  예) base:num  base+flow+shape:num  base+flow:cls  base:num:rt_bin4
#   변수묶음: base flow shape age space clean cal rnd1 rnd2 rnd3
#   모델: num(지금 방식) numk(경보 기준 주마다 맞춤) cls(붐빔 분류) log(로그 목표) chg(지금 대비 변화 목표) ens(부스팅 셋 평균) ensrf(부스팅+랜덤포레스트) ensc(부스팅 셋을 변화 목표로)
#   옵션: near(3시간 앞까지와 6시 짝만 배움) rt_bin4(실시간 자료 4단계) rt_noiseNN(실시간 자료 ±NN% 흔들림, 예 rt_noise10) lr03 it600 leaf63 l2
import sys, os, json, time, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGR, HistGradientBoostingClassifier as HGC, RandomForestRegressor

CACHE, WJ, OUT = sys.argv[1:4]
CFGS = sys.argv[4:]
os.makedirs(OUT, exist_ok=True)
C = pd.read_pickle(CACHE)
code2org = C['code2org']
DONGS = sorted(code2org)
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}
K18 = KI[18]

def night_of(df):
    return df['날'] - pd.to_timedelta((df['시'] < 6).astype(int), unit='D')

G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = night_of(G)
A = C['all'][['시', '행정동코드', '생활인구합계', '날']]; A = A[A['시'].isin(HRS)].copy(); A['밤'] = night_of(A)
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D')
NI = {n: i for i, n in enumerate(NIGHTS)}
NN, ND, NK = len(NIGHTS), len(DONGS), len(HRS)
DI = {c: i for i, c in enumerate(DONGS)}

def cube(df, col):
    X = np.full((NN, ND, NK), np.nan)
    g = df.groupby(['밤', '행정동코드', '시'], as_index=False)[col].sum()
    X[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g[col].values
    return X
POP = cube(G, '생활인구합계'); A20 = cube(G, '20대'); F2034 = cube(G, '여20_34')
# 서울 전체, 자치구 전체
s = A.groupby(['밤', '시'], as_index=False)['생활인구합계'].sum()
SEO = np.full((NN, NK), np.nan); SEO[s['밤'].map(NI).values, s['시'].map(KI).values] = s['생활인구합계'].values
A['구'] = A['행정동코드'].str[:5]
gus = sorted({c[:5] for c in DONGS}); GI = {g: i for i, g in enumerate(gus)}
s = A[A['구'].isin(GI)].groupby(['밤', '구', '시'], as_index=False)['생활인구합계'].sum()
GUC = np.full((NN, len(gus), NK), np.nan); GUC[s['밤'].map(NI).values, s['구'].map(GI).values, s['시'].map(KI).values] = s['생활인구합계'].values
GU = GUC[:, [GI[c[:5]] for c in DONGS], :]
del A

def shift(X, k):
    Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
def lags(X, ks): return np.stack([shift(X, k) for k in ks])
L4 = lambda X: lags(X, (7, 14, 21, 28))
def med4(X): return np.nanmedian(L4(X), axis=0)
def mean4(X): return np.nanmean(L4(X), axis=0)

HOL = {dt.date(*x) for x in [(2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
MJ = {dt.date(*x) for x in [(2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18),
    (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
HAND = [('2025-10-31', '이태원'), ('2025-10-31', '홍대·합정'), ('2025-11-01', '이태원'), ('2025-11-01', '홍대·합정'),
        ('2026-10-30', '이태원'), ('2026-10-30', '홍대·합정'), ('2026-10-31', '이태원'), ('2026-10-31', '홍대·합정'), ('2026-09-05', '홍대·합정')]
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
def since25(n):
    d = n.date()
    return d.day - 25 if d.day >= 25 else (d - (d.replace(day=1) - dt.timedelta(days=1)).replace(day=25)).days
cal['월급뒤날수'] = [since25(n) for n in NIGHTS]
# 평소와 다른 밤(평일 공휴일 앞뒤·명절): 깨끗한 기준선에서 뺌
ODD = np.array([bool(r.평일쉼앞 or r.명절) for r in cal.itertuples()])

# 깨끗한 지난 4주: 7~56일 전 같은 요일 가운데 평소와 다른 밤·큰 행사 밤을 빼고 가까운 4개의 가운데값
def clean4(X):
    L = lags(X, (7, 14, 21, 28, 35, 42, 49, 56))
    oddL = np.stack([shift(ODD.astype(float), k) for k in (7, 14, 21, 28, 35, 42, 49, 56)]) > 0
    ev = np.zeros((NN, ND), bool)
    for (n, a) in HS:
        if n in NI:
            for c in DONGS:
                if code2org[c] == a: ev[NI[n], DI[c]] = True
    evL = np.stack([shift(ev.astype(float), k) for k in (7, 14, 21, 28, 35, 42, 49, 56)]) > 0
    bad = oddL[:, :, None, None] | evL[:, :, :, None]
    L = np.where(bad, np.nan, L)
    out = np.full(X.shape, np.nan)
    # 앞에서부터 깨끗한 값 4개만
    cnt = np.cumsum(~np.isnan(L), axis=0)
    L = np.where(cnt <= 4, L, np.nan)
    with np.errstate(all='ignore'): out = np.nanmedian(L, axis=0)
    return out

M4 = med4(POP); MEAN4 = mean4(POP)
with np.errstate(all='ignore'):
    RAT = POP / M4
    M8 = np.nanmedian(lags(POP, (7, 14, 21, 28, 35, 42, 49, 56)), axis=0)
    CL4 = clean4(POP)
    R20 = A20 / med4(A20); RF = F2034 / med4(F2034)
    SH20 = A20 / POP; SH20d = SH20 - med4(SH20)
    SEOR = SEO / med4(SEO); GUR = GU / med4(GU)
LAGP = L4(POP)  # (4, NN, ND, NK)

# 날씨(맞힐 시각의 비·기온, 운영 때는 기상청 예보)
w = json.load(open(WJ))['hourly']
W = pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')

# (밤, 동, 예보 시각 t, 맞힐 시각 h) 줄 만들기, t = 18~2시, h = t 다음~3시
pairs = [(t, h) for t in range(K18, NK - 1) for h in range(t + 1, NK)]
# NOON=1이면 낮 12시 미리 예보 줄(12시 → 19~3시)도 넣음
NOON = os.environ.get('NOON') == '1'
if NOON: pairs += [(0, h) for h in range(KI[19], NK)]

n_ = np.repeat(np.arange(NN), ND * len(pairs)); d_ = np.tile(np.repeat(np.arange(ND), len(pairs)), NN)
t_ = np.tile(np.array([p[0] for p in pairs]), NN * ND); h_ = np.tile(np.array([p[1] for p in pairs]), NN * ND)
D = pd.DataFrame({'n': n_, 'd': d_, 'kt': t_, 'kh': h_})
D['밤'] = NIGHTS[D['n'].values]
D['인구'] = POP[n_, d_, h_]; D['가운데4'] = M4[n_, d_, h_]; D['평균4'] = MEAN4[n_, d_, h_]
D['지난주'] = LAGP[0, n_, d_, h_]; D['4주전'] = LAGP[3, n_, d_, h_]
D = D[D['지난주'].notna() & D['4주전'].notna() & D['가운데4'].notna()].reset_index(drop=True)
n_, d_, t_, h_ = (D[c].values for c in ('n', 'd', 'kt', 'kh'))
X = {}
X['동번호'] = d_; X['시'] = np.array(HRS)[h_]
for c in ['요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼']: X[c] = cal[c].values[n_]
ts = D['밤'] + pd.to_timedelta(X['시'] + (X['시'] < 6) * 24, unit='h')
X['비'] = W['비'].reindex(ts).values; X['기온'] = W['기온'].reindex(ts).values
for i, nm in enumerate(['지난주', '2주전', '3주전', '4주전']):
    X[nm] = LAGP[i, n_, d_, h_]; X[nm + '비'] = X[nm] / D['가운데4'].values
X['가운데4'] = D['가운데4'].values
X['오늘18시비'] = RAT[n_, d_, K18]; X['최근시비'] = RAT[n_, d_, t_]; X['몇시간앞'] = h_ - t_
BASE = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '가운데4',
        '지난주비', '2주전비', '3주전비', '4주전비', '오늘18시비', '최근시비', '몇시간앞']
# 하루 흐름
X['앞시비1'] = RAT[n_, d_, t_ - 1]; X['앞시비2'] = RAT[n_, d_, t_ - 2]; X['기울기'] = X['최근시비'] - X['앞시비1']
X['낮12비'] = RAT[n_, d_, KI[12]]; X['낮15비'] = RAT[n_, d_, KI[15]]; X['낮17비'] = RAT[n_, d_, KI[17]]
FLOW = ['앞시비1', '앞시비2', '기울기', '낮12비', '낮15비', '낮17비']
# 낮 12시 예보 줄은 그때 모르는 값(18시·15시·17시, 12시 앞 시각)을 비움
noon_ = t_ == 0
for c in ['오늘18시비', '앞시비1', '앞시비2', '기울기', '낮15비', '낮17비']: X[c] = np.where(noon_, np.nan, X[c])
# 모양 따라가기: 지금 인구 × 지난 4주 그 시각→맞힐 시각 변화의 가운데값 ÷ 기준선
with np.errstate(all='ignore'):
    sh = np.nanmedian(LAGP[:, n_, d_, h_] / LAGP[:, n_, d_, t_], axis=0)
    X['모양투영'] = POP[n_, d_, t_] * sh / D['가운데4'].values
    X['지난주모양'] = LAGP[0, n_, d_, h_] / LAGP[0, n_, d_, t_]
SHAPE = ['모양투영', '지난주모양']
X['이십대비'] = R20[n_, d_, t_]; X['여성2034비'] = RF[n_, d_, t_]; X['이십대비중차'] = SH20d[n_, d_, t_]
AGE = ['이십대비', '여성2034비', '이십대비중차']
X['서울비'] = SEOR[n_, t_]; X['구비'] = GUR[n_, d_, t_]
with np.errstate(all='ignore'):
    allr = RAT[:, :, :]  # (NN, ND, NK)
    tot = np.nansum(allr, axis=1); cnt = np.sum(~np.isnan(allr), axis=1)
    X['번화가비'] = (tot[n_, t_] - np.nan_to_num(RAT[n_, d_, t_])) / (cnt[n_, t_] - (~np.isnan(RAT[n_, d_, t_])))
    orgs = [code2org[c] for c in DONGS]
    mates = [[j for j in range(ND) if orgs[j] == orgs[i] and j != i] for i in range(ND)]
    mr = np.full((NN, ND, NK), np.nan)
    for i in range(ND):
        if mates[i]: mr[:, i, :] = np.nanmean(RAT[:, mates[i], :], axis=1)
    X['권역짝비'] = mr[n_, d_, t_]
SPACE = ['서울비', '구비', '번화가비', '권역짝비']
with np.errstate(all='ignore'):
    X['기준선눌림'] = CL4[n_, d_, h_] / D['가운데4'].values
    X['깨끗최근시비'] = POP[n_, d_, t_] / CL4[n_, d_, t_]
    X['8주배'] = M8[n_, d_, h_] / D['가운데4'].values
CLEAN = ['기준선눌림', '깨끗최근시비', '8주배']
ORG = np.array([code2org[c] for c in DONGS])
X['큰행사'] = np.array([int((NIGHTS[a], ORG[b]) in HS) for a, b in zip(n_, d_)])
X['지난주큰행사'] = np.array([int((NIGHTS[a] - pd.Timedelta(days=7), ORG[b]) in HS) for a, b in zip(n_, d_)])
X['월급뒤날수'] = cal['월급뒤날수'].values[n_]
CAL = ['큰행사', '지난주큰행사', '월급뒤날수']
rng = np.random.default_rng(7)
for i in (1, 2, 3): X[f'무작위{i}'] = rng.normal(size=len(D))
GROUPS = {'base': BASE, 'flow': FLOW, 'shape': SHAPE, 'age': AGE, 'space': SPACE, 'clean': CLEAN, 'cal': CAL,
          'rnd1': ['무작위1'], 'rnd2': ['무작위2'], 'rnd3': ['무작위3']}
X = pd.DataFrame(X)
D['y'] = D['인구'] / D['가운데4']
D['붐빔'] = D['인구'] > D['평균4'] * 1.1
RTF = ['최근시비', '오늘18시비', '앞시비1', '앞시비2', '기울기', '모양투영', '이십대비', '여성2034비', '이십대비중차', '번화가비', '권역짝비', '깨끗최근시비']

# 주 나누기: 시험 마지막 밤 11.29, 24주 = 고르기 16주 + 확인 8주, 앞에 기준값 맞춤용 8주 더
last = D.loc[D['인구'].notna() & D['kh'].eq(NK - 1), '밤'].max()
if os.environ.get('LAST'): last = pd.Timestamp(os.environ['LAST'])  # 다른 철 확인용(12/08): 시험 마지막 밤을 앞당겨 같은 방법을 아직 점수 안 잰 기간에서 잼, 이때 고르기·확인 이름은 그 창 안의 순서일 뿐
starts = [last - pd.Timedelta(days=7 * k - 1) for k in range(32, 0, -1)]
WEEK = np.full(len(D), -99)
for i, s0 in enumerate(starts):
    m = (D['밤'] >= s0) & (D['밤'] < s0 + pd.Timedelta(days=7)); WEEK[m.values] = i - 8
D['주'] = WEEK  # -8~-1 맞춤용, 0~15 고르기, 16~23 확인
print('밤', NIGHTS[0].date(), '~', last.date(), '줄', len(D), '고르기 시작', starts[8].date(), '확인 시작', starts[24].date(), flush=True)

def f1(b, f):
    tp = (b & f).sum(); return 2 * tp / max(b.sum() + f.sum(), 1)
def best_thr(score, b, grid):
    if len(b) == 0 or b.sum() == 0: return None
    return max(grid, key=lambda g: f1(b, score > g))

def run(cfg):
    parts = cfg.split(':'); groups = parts[0].split('+'); kind = parts[1]; opts = parts[2].split(',') if len(parts) > 2 else []
    F = [f for g in groups for f in GROUPS[g]]
    Xc = X[F].copy()
    rng2 = np.random.default_rng(11)
    for o in opts:
        rt = [f for f in RTF if f in Xc]
        if o == 'rt_bin4':
            for f in rt:
                if f in ('기울기', '이십대비중차'): continue
                Xc[f] = np.select([Xc[f] < 0.9, Xc[f] < 1.0, Xc[f] < 1.1], [0.85, 0.95, 1.05], 1.15).astype(float)
            if '기울기' in Xc: Xc['기울기'] = Xc['최근시비'] - Xc['앞시비1']
        if o.startswith('rt_noise'):
            sg = int(o[8:]) / 100
            for f in rt:
                if f in ('기울기', '이십대비중차'): continue
                Xc[f] = Xc[f] * np.exp(rng2.normal(0, sg, len(Xc)))
            if '기울기' in Xc: Xc['기울기'] = Xc['최근시비'] - Xc['앞시비1']
    near = 'near' in opts
    lr = 0.03 if 'lr03' in opts else 0.05; it = 600 if 'it600' in opts else 300
    leaf = 63 if 'leaf63' in opts else 31; l2 = 1.0 if 'l2' in opts else 0.0
    cat = np.array([f == '동번호' for f in F])
    tuned = kind in ('numk', 'cls')
    weeks = range(-8 if tuned else 0, 24)
    out = []
    t0 = time.time()
    for wk in weeks:
        s0 = starts[wk + 8]
        tr = (D['밤'] < s0) & D['y'].notna() & np.isfinite(D['y'])
        # near: 저녁 모델은 3시간 앞까지와 6시 짝만 배움, 낮 12시 줄(kt=0)은 따로 배우는 낮 모델 몫이라 남김(12/08 00시 27분 고침, 전엔 NOON=1일 때 낮 12시 예보가 비었음)
        if near: tr &= (D['kh'] - D['kt']).le(3) | D['kt'].eq(K18) | D['kt'].eq(0)
        te = D['주'].eq(wk) & D['인구'].notna() & ((D['kh'] - D['kt']).isin([1, 2]) | (D['kt'] == K18) | (D['kt'] == 0))
        Xtr, Xte = Xc[tr.values], Xc[te.values]
        y = D.loc[tr, 'y'].values
        R = D.loc[te, ['밤', 'd', 'kt', 'kh', '인구', '가운데4', '평균4', '붐빔', '주']].copy(); R['지난주'] = Xte['지난주'].values if '지난주' in Xte else np.nan
        mk = lambda **k: HGR(max_iter=it, learning_rate=lr, max_leaf_nodes=leaf, l2_regularization=l2, categorical_features=cat, random_state=0, **k)
        def fp(Xtr, y, Xte, lab):
            # 낮 12시 학습 자료처럼 값이 한 가지뿐(모두 빈칸 포함)인 칸은 빼고 배움(sklearn이 그런 칸에서 멈춤)
            keep = np.array([Xtr[c].nunique() >= 2 for c in Xtr.columns])
            Xtr = Xtr.loc[:, keep]; Xte = Xte.loc[:, keep]; ck = cat[keep]
            mk = lambda **k: HGR(max_iter=it, learning_rate=lr, max_leaf_nodes=leaf, l2_regularization=l2, categorical_features=ck, random_state=0, **k)
            kd = ('num' if kind == 'chg' else 'ens' if kind == 'ensc' else kind) if kind in ('chg', 'ensc') and '최근시비' not in Xtr else kind
            pr = None
            if kd in ('num', 'numk'):
                m = mk(); m.fit(Xtr, y); p = m.predict(Xte)
            elif kd == 'log':
                m = mk(); m.fit(Xtr, np.log(np.clip(y, 0.05, None))); p = np.exp(m.predict(Xte))
            elif kd == 'chg':
                base = Xtr['최근시비'].values; ok = np.isfinite(base) & (base > 0)
                m = mk(); m.fit(Xtr[ok], y[ok] / base[ok]); p = m.predict(Xte) * Xte['최근시비'].values
            elif kd in ('ens', 'ensrf', 'ensc'):
                ps = []
                # ensc: 부스팅 셋을 「지금 대비 변화」 목표로 배운 뒤 지금 값에 곱함(chg와 같은 목표, ens와 같은 셋)
                if kd == 'ensc':
                    base = Xtr['최근시비'].values; okc = np.isfinite(base) & (base > 0); Xtr, y, mul = Xtr[okc], y[okc] / base[okc], Xte['최근시비'].values
                else: mul = 1.0
                for kw in (dict(max_iter=300, learning_rate=0.05, max_leaf_nodes=31), dict(max_iter=200, learning_rate=0.1, max_leaf_nodes=63, l2_regularization=1.0),
                           dict(max_iter=400, learning_rate=0.05, max_leaf_nodes=15, loss='absolute_error')):
                    m = HGR(categorical_features=ck, random_state=0, **kw); m.fit(Xtr, y); ps.append(m.predict(Xte))
                if kd == 'ensrf':
                    rf = RandomForestRegressor(n_estimators=80, min_samples_leaf=30, max_samples=0.25, max_features=0.5, n_jobs=2, random_state=0)
                    rf.fit(Xtr.fillna(-1), y); ps.append(rf.predict(Xte.fillna(-1)))
                p = np.mean(ps, axis=0) * mul
            elif kd == 'cls':
                m = HGC(max_iter=it, learning_rate=lr, max_leaf_nodes=leaf, categorical_features=ck, random_state=0); m.fit(Xtr, lab)
                pr = m.predict_proba(Xte)[:, 1]
                r2 = HGR(max_iter=it, learning_rate=lr, categorical_features=ck, random_state=0); r2.fit(Xtr, y); p = r2.predict(Xte)
            return p, pr
        # 낮 12시 예보(kt=0)는 저녁 모델과 따로 배움(한데 섞으면 1시간 앞 F1이 78.5→77.4로 떨어짐, r1 첫 시험)
        noon_te = R['kt'].values == 0
        pred = np.full(len(R), np.nan); prob = np.full(len(R), np.nan)
        for trm, tem in ((tr & D['kt'].ne(0), ~noon_te), (tr & D['kt'].eq(0), noon_te)):
            if tem.sum() == 0 or trm.sum() == 0: continue
            p, pr = fp(Xc[trm.values], D.loc[trm, 'y'].values, Xte[tem], D.loc[trm, '붐빔'].values)
            pred[tem] = p
            if pr is not None: prob[tem] = pr
        R['예보배'] = pred
        if kind == 'cls': R['확률'] = prob
        R['예보'] = R['예보배'] * R['가운데4']
        out.append(R)
    R = pd.concat(out, ignore_index=True)
    R['몇시간앞'] = R['kh'] - R['kt']
    # 경보 판정: 기본은 예보 > 평균4 × 1.1, numk·cls는 바로 앞 8주(그때 낸 예보)로 주마다 기준을 맞춤(1시간 앞·6시 따로)
    R['경보'] = R['예보'] > R['평균4'] * 1.1
    if tuned:
        for typ, sel in (('1h', R['몇시간앞'].eq(1) & R['kt'].ge(K18)), ('2h', R['몇시간앞'].eq(2) & R['kt'].ge(K18)), ('6', R['kt'].eq(K18)), ('12', R['kt'].eq(0))):
            sc = (R['확률'] if kind == 'cls' else R['예보'] / R['평균4'])
            grid = np.arange(0.2, 0.81, 0.02) if kind == 'cls' else np.arange(1.04, 1.161, 0.005)
            for wk in range(0, 24):
                hist = sel & R['주'].between(wk - 8, wk - 1)
                g = best_thr(sc[hist].values, R.loc[hist, '붐빔'].values, grid)
                cur = sel & R['주'].eq(wk)
                R.loc[cur, '경보'] = sc[cur] > (g if g is not None else (0.5 if kind == 'cls' else 1.1))
                R.loc[cur, '기준'] = g
    R = R[R['주'] >= 0]
    R['오차'] = (R['예보'] - R['인구']).abs() / R['인구']
    R.to_pickle(os.path.join(OUT, 'pred_' + cfg.replace(':', '_').replace('+', '-').replace(',', '-') + '.pkl'))
    return R, time.time() - t0

def sc(X):
    b = X['붐빔'].values; f = X['경보'].values; tp = (b & f).sum()
    return dict(적중률=round(tp / max(b.sum(), 1) * 100, 1), 맞은비율=round(tp / max(f.sum(), 1) * 100, 1), F1=round(2 * tp / max(b.sum() + f.sum(), 1) * 100, 1),
                평균오차=round(X['오차'].mean() * 100, 2), 크게빗나감=round((X['오차'] > 0.1).mean() * 100, 1), 붐빈=int(b.sum()))
EV = [('2026-09-05', '11440680'), ('2026-10-04', '11170650')]
HW = [('2026-10-30', c) for c in ('11170650', '11440660', '11440680')] + [('2026-10-31', c) for c in ('11170650', '11440660', '11440680')]
def evhit(X, L):
    m = np.zeros(len(X), bool)
    for a, c in L: m |= (X['밤'] == pd.Timestamp(a)).values & (X['d'] == DI[c]).values
    Y = X[m & X['붐빔'].values]; return f"{int((Y['경보']).sum())}/{len(Y)}"

for cfg in CFGS:
    R, sec = run(cfg)
    one = R[(R['몇시간앞'] == 1) & (R['kt'] >= K18)]; six = R[R['kt'] == K18]; two = R[(R['몇시간앞'] == 2) & (R['kt'] >= K18)]; noon = R[R['kt'] == 0]
    rows = {}
    for win, wm in (('고르기', lambda X: X[X['주'] < 16]), ('확인', lambda X: X[X['주'] >= 16]), ('16주', lambda X: X[X['주'] >= 8])):
        a = sc(wm(one)); b = sc(wm(six)); c2 = sc(wm(two)); c12 = sc(wm(noon)) if len(noon) else {}
        rows[win] = {'설정': cfg, '창': win, **{'1h_' + k: v for k, v in a.items()}, **{'6시_' + k: v for k, v in b.items()},
                     '행사밤(1h)': evhit(wm(one), EV), '핼러윈(1h)': evhit(wm(one), HW), '초': round(sec), **{'2h_' + k: v for k, v in c2.items()}, **{'12시_' + k: v for k, v in c12.items()}}
    pd.DataFrame([rows['고르기']]).to_csv(os.path.join(OUT, '결과_고르기.csv'), mode='a', index=False, header=not os.path.exists(os.path.join(OUT, '결과_고르기.csv')), encoding='utf-8-sig')
    pd.DataFrame([rows['확인'], rows['16주']]).to_csv(os.path.join(OUT, '결과_확인_봉인.csv'), mode='a', index=False, header=not os.path.exists(os.path.join(OUT, '결과_확인_봉인.csv')), encoding='utf-8-sig')
    r = rows['고르기']
    print(f"[고르기] {cfg:40s} 1h 적중 {r['1h_적중률']} 맞음 {r['1h_맞은비율']} F1 {r['1h_F1']} 오차 {r['1h_평균오차']} 크게 {r['1h_크게빗나감']} | 6시 적중 {r['6시_적중률']} 맞음 {r['6시_맞은비율']} F1 {r['6시_F1']} 오차 {r['6시_평균오차']} | 행사 {r['행사밤(1h)']} | {sec:.0f}초", flush=True)
