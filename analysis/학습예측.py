# ① 학습 귀가 수요 예측: 여러 해 밤(OA-22300 수도권 생활이동, 2023-01 ~ 2026-10)으로 출발편(권역 × 출발 시각 01~03 × 도착구) 귀가 수를 맞힘
# 비교: 「지난주 같은 요일 그대로」, 규칙(같은 요일 두 밤 평균 × 오늘 0시대 배율),
#       학습 모델(그래디언트 부스팅, 포아송)을 최근 64밤만으로 배운 것과 여러 해로 배운 것
# 시험: 마지막 8주(56밤), 주마다 그 앞 밤들로만 다시 배움(미래 자료 안 씀)
# 실행: python3 -I 학습예측.py 미리모아태우기_묶음분석.py <n_YYYYMMDD.csv 폴더> <weather.json> <출력폴더>
# 환경 변수 마지막밤=YYYY-MM-DD를 주면 그 밤의 칸별 예보를 14_학습예측_마지막밤.csv로 남김(없으면 시험 마지막 밤)
#   시연판 9/5 서울세계불꽃축제 밤: 마지막밤=2026-09-05 → 14_학습예측_0905밤.csv로 옮겨 둠(12/07)
#   시연판 시연 밤 9/11(금): 마지막밤=2026-09-11 → 14_학습예측_0911밤.csv로 옮겨 둠(12/10, 손님 같이 타기 귀가 방향)
import sys, os, glob, json, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
SRC, RAW, WJ, OUT = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
src = open(SRC, encoding='utf-8').read()
ns = {'__file__': os.path.abspath(SRC), 'pd': pd, 'os': os, 'GU': None}
# 이름표(GU·OUTSIDE·gu_name·ORIGIN)만 가져옴
a = src.index('GU = {') if 'GU = {' in src else src.index('GU={')
exec(src[a:src.index('# 행정동 이름, 심야버스')], ns)
gu_name, ORIGIN = ns['gu_name'], ns['ORIGIN']

# 1) 밤마다 권역 × 출발 시각 × 도착구 귀가 수(5km 넘게, 목적 귀가), 한 번 만든 것은 다시 읽지 않게 저장
cache = f'{OUT}/_학습자료.csv'
old = pd.read_csv(cache, dtype={'h': str}, parse_dates=['밤']) if os.path.exists(cache) else None
done = set(old['밤'].dt.strftime('%Y%m%d')) if old is not None else set()
fr = [old] if old is not None else []
for f in sorted(glob.glob(f'{RAW}/n_*.csv')):
    day = dt.datetime.strptime(os.path.basename(f)[2:10], '%Y%m%d') - dt.timedelta(days=1)  # 파일 날짜 0~4시 = 앞날 밤
    if day.strftime('%Y%m%d') in done: continue
    d = pd.read_csv(f, dtype=str, usecols=['o_admdong_cd', 'd_admdong_cd', 'st_time_cd', 'move_purpose', 'move_dist', 'cnt'])
    d = d[d.o_admdong_cd.isin(ORIGIN) & (d.move_purpose == '3') & (d.o_admdong_cd != d.d_admdong_cd)]
    d = d[pd.to_numeric(d.move_dist, errors='coerce') >= 5000]
    d['cnt'] = pd.to_numeric(d.cnt, errors='coerce').fillna(0)
    g = d.assign(권역=d.o_admdong_cd.map(lambda c: ORIGIN[c][1]), 도착구=d.d_admdong_cd.map(gu_name), h=d.st_time_cd) \
         .groupby(['권역', 'h', '도착구'])['cnt'].sum().reset_index()
    g['밤'] = pd.Timestamp(day); fr.append(g)
A = pd.concat(fr, ignore_index=True)
A.to_csv(cache, index=False, encoding='utf-8-sig')
A = A[A.h.isin(['00', '01', '02', '03'])]
nights = sorted(A['밤'].unique()); N = len(nights)
print('밤', N, str(nights[0])[:10], '~', str(nights[-1])[:10])

# 2) 칸: 시험 기간 앞 1년 밤 평균 1명 이상(10% 신청이면 0.1명) 나오는 권역×시각×도착구
P = A.pivot_table(index='밤', columns=['권역', 'h', '도착구'], values='cnt', aggfunc='sum', fill_value=0).reindex(nights, fill_value=0)
keep = P.columns[P.iloc[-56 - 365:-56].mean() >= 1]; P = P[keep]   # 시험 56밤 앞 1년으로만 고름
print('칸', len(keep), '전체 귀가 중 칸이 담는 몫', round(P.values.sum() / A.cnt.sum() * 100, 1), '%')
# 권역별 밤 귀가 합이 해마다 끊기지 않는지(행정동 코드 바뀜 점검)
yr = A.groupby([A['밤'].dt.year, '권역'])['cnt'].sum().unstack(0)
nyr = A.groupby(A['밤'].dt.year)['밤'].nunique()
print('\n권역별 한 밤 평균 귀가(해마다):'); print((yr / nyr).round(0).to_string())

# 3) 달력·날씨
HOL = {dt.date(*x) for x in [
    (2023, 1, 1), (2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 3, 1), (2023, 5, 5), (2023, 5, 27), (2023, 5, 29),
    (2023, 6, 6), (2023, 8, 15), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30), (2023, 10, 2), (2023, 10, 3), (2023, 10, 9), (2023, 12, 25),
    (2024, 1, 1), (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 3, 1), (2024, 4, 10), (2024, 5, 5), (2024, 5, 6),
    (2024, 5, 15), (2024, 6, 6), (2024, 8, 15), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18), (2024, 10, 1), (2024, 10, 3), (2024, 10, 9),
    (2024, 12, 25),
    (2025, 1, 1), (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 3, 1), (2025, 3, 3), (2025, 5, 5), (2025, 5, 6),
    (2025, 6, 3), (2025, 6, 6), (2025, 8, 15), (2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9),
    (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
def off(d): return d.weekday() >= 5 or d in HOL
W = json.load(open(WJ)); wt = pd.DataFrame({'t': pd.to_datetime(W['hourly']['time']), 'rain': W['hourly']['precipitation'], 'temp': W['hourly']['temperature_2m']}).set_index('t')
def cal(n):
    d = pd.Timestamp(n).date(); nx = d + dt.timedelta(days=1)
    s = pd.Timestamp(d) + pd.Timedelta(hours=20); e = s + pd.Timedelta(hours=8)
    w = wt.loc[s:e]
    return dict(요일=d.weekday(), 다음날쉼=int(off(nx)), 오늘쉼=int(off(d)), 월=d.month,
                비=float(w.rain.sum()) if len(w) else np.nan, 기온=float(w.temp.iloc[4]) if len(w) > 4 else np.nan)
C = pd.DataFrame([cal(n) for n in nights], index=nights)

# 4) 특징을 한꺼번에 계산(밤 i의 특징은 i보다 앞 밤만 씀)
cols = [c for c in keep if c[1] != '00']
K = len(cols)
Pv = P[cols].to_numpy(float)                                   # N × K, 맞힐 값
z_idx = np.array([P.columns.get_loc((c[0], '00', c[2])) if (c[0], '00', c[2]) in P.columns else -1 for c in cols])
P00 = P.to_numpy(float)
Z = np.where(z_idx >= 0, P00[:, np.clip(z_idx, 0, None)], 0.0)  # 같은 권역·도착구의 0시대 귀가(그날 밤 0시대는 신청 마감 무렵 보임)
orgs = sorted(set(c[0] for c in keep)); oi = np.array([orgs.index(c[0]) for c in cols])
zero_cols = [j for j, c in enumerate(keep) if c[1] == '00']
R00 = np.zeros((N, len(orgs)))
for j in zero_cols: R00[:, orgs.index(keep[j][0])] += P00[:, j]
wd = C['요일'].to_numpy(); offn = C['다음날쉼'].to_numpy()
pos = {pd.Timestamp(n): i for i, n in enumerate(nights)}
def nanmean_rows(idx):
    return Pv[idx].mean(axis=0) if len(idx) else np.full(K, np.nan)
feats = {}
for i in range(N):
    if i < 28: continue
    prev = np.arange(i)
    same = prev[wd[:i] == wd[i]]; typ = prev[offn[:i] == offn[i]]
    if len(same) < 2 or len(typ) < 4: continue
    r00 = R00[i]; r00h = R00[typ[-4:]].mean(axis=0)
    ratio = np.where(r00h[oi] > 0, r00[oi] / np.where(r00h[oi] > 0, r00h[oi], 1), np.nan)
    j364 = pos.get(pd.Timestamp(nights[i]) - pd.Timedelta(days=364), -1)
    f = dict(
        h=np.array([int(c[1]) for c in cols]), 권역c=oi,
        lag7=Pv[same[-1]], same2=nanmean_rows(same[-2:]), same4=nanmean_rows(same[-4:]), typ4=nanmean_rows(typ[-4:]),
        mean365=nanmean_rows(prev[-365:]), lag364=Pv[j364] if j364 >= 0 else np.full(K, np.nan),
        now00=Z[i], hist00=Z[typ[-4:]].mean(axis=0), org00_ratio=ratio, y=Pv[i])
    for k in ['요일', '다음날쉼', '오늘쉼', '월', '비', '기온']: f[k] = np.full(K, C.iloc[i][k])
    df = pd.DataFrame(f); df['칸'] = np.arange(K); df['i'] = i
    feats[i] = df
ALL = pd.concat(feats.values(), ignore_index=True)
FEAT = ['h', '권역c', 'lag7', 'same2', 'same4', 'typ4', 'mean365', 'lag364', 'now00', 'hist00', 'org00_ratio',
        '요일', '다음날쉼', '오늘쉼', '월', '비', '기온']
print('학습 줄', len(ALL))

# 5) 시험: 마지막 8주, 주마다 다시 배움
RATE = 0.10
def score(p, a, th=3):
    p = np.asarray(p) * RATE; a = np.asarray(a) * RATE
    op, ok = p >= th, a >= 3
    return dict(칸오차=(abs(p - a)).sum() / a.sum() * 100, 연편=op.sum(), 맞은편=(op & ok).sum(), 실제편=ok.sum())
def model():
    return HistGradientBoostingRegressor(loss='poisson', max_iter=400, learning_rate=0.05, max_leaf_nodes=31, min_samples_leaf=60,
                                         categorical_features=[FEAT.index('권역c')], random_state=0)
def fit(tr):
    X = tr[FEAT].copy()
    for c in FEAT:   # 학습 자료에서 통째로 빈 특징(예: 1년 전 자료가 없는 짧은 학습)은 상수로 채워 학습기가 멈추지 않게 함
        if X[c].isna().all(): X[c] = -1.0
    return model().fit(X, tr.y)
TEST = list(range(N - 56, N))
res = []; last = None
for w0 in range(0, 56, 7):
    wk = TEST[w0:w0 + 7]; first = wk[0]
    tr_all = ALL[ALL.i < first]
    tr_short = tr_all[tr_all.i >= first - 64]                    # 예전처럼 최근 64밤만
    m_all = fit(tr_all); m_short = fit(tr_short)
    for i in wk:
        te = ALL[ALL.i == i]
        rule = (te.same2 * te.org00_ratio.clip(0.3, 3).fillna(1)).fillna(0)
        pa = m_all.predict(te[FEAT]); ps = m_short.predict(te[FEAT])
        for name, p in [('지난주 같은 요일 그대로', te.lag7.fillna(0)), ('규칙(같은 요일 두 밤 × 0시대 배율)', rule),
                        ('학습 모델, 최근 64밤만', ps), ('학습 모델, 여러 해', pa)]:
            res.append(dict(밤=str(nights[i])[:10], 요일='월화수목금토일'[wd[i]], 다음날쉼=offn[i], 방법=name, **score(p, te.y)))
        if (str(nights[i])[:10] == os.environ['마지막밤']) if os.environ.get('마지막밤') else (i == N - 1):
            last = pd.DataFrame({'권역': [cols[k][0] for k in te.칸], 'h': [int(cols[k][1]) for k in te.칸],
                                 '도착구': [cols[k][2] for k in te.칸], 'y': te.y.to_numpy(), '예보': pa.round(2)})
    print('주', str(nights[first])[:10], '학습 밤', tr_all.i.nunique(), flush=True)
R = pd.DataFrame(res)
# 시연 2단계 표: 마지막 시험 밤(그 앞 밤으로만 배운 모델)의 칸별 예보, service/tools/학습예보_넣기.py가 읽음
last.to_csv(f'{OUT}/14_학습예측_마지막밤.csv', index=False, encoding='utf-8-sig')
R.to_csv(f'{OUT}/14_학습예측_밤별.csv', index=False, encoding='utf-8-sig')
def summ(df):
    g = df.groupby('방법', sort=False).agg(칸오차=('칸오차', 'mean'), 연편=('연편', 'sum'), 맞은편=('맞은편', 'sum'), 실제편=('실제편', 'sum'))
    g['놓친편%'] = (1 - g.맞은편 / g.실제편) * 100; g['헛연편%'] = (1 - g.맞은편 / g.연편) * 100
    g['적중%'] = g.맞은편 / g.연편 * 100
    return g.round(1)
span = f'{str(nights[TEST[0]])[:10]} ~ {str(nights[TEST[-1]])[:10]}'
print(f'\n[시험 56밤 {span}, 신청 10% 가정, 출발편 = 3명 이상 예보]'); S1 = summ(R); print(S1.to_string())
print('\n[다음날 쉬는 밤(금·토·연휴 앞)]'); print(summ(R[R.다음날쉼 == 1]).to_string())
print('\n[평일 밤]'); print(summ(R[R.다음날쉼 == 0]).to_string())
S1.to_csv(f'{OUT}/14_학습예측_요약.csv', encoding='utf-8-sig')
with open(f'{OUT}/14_학습예측_기간.txt', 'w', encoding='utf-8') as fo:
    fo.write(f'학습 밤 {N}개 {str(nights[0])[:10]} ~ {str(nights[-1])[:10]}\n시험 {span}\n')
try:
    from sklearn.inspection import permutation_importance
    te = ALL[ALL.i >= N - 7]
    pi = permutation_importance(m_all, te[FEAT], te.y, n_repeats=3, random_state=0)
    print('\n특징 중요도(마지막 주):', ', '.join(f'{f} {v:.2f}' for f, v in sorted(zip(FEAT, pi.importances_mean), key=lambda x: -x[1])[:8]))
except Exception as e: print(e)
