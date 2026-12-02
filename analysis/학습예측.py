# ① 학습 귀가 수요 예측: 64밤(2026-08-28~10-30 밤, OA-22300)으로 출발편(권역 × 출발 시각 01~03 × 도착구) 귀가 수를 맞힘
# 비교: 「지난주 같은 요일 그대로」, 지금 규칙(같은 요일 두 밤 평균 × 오늘 0시대 배율), 학습 모델(그래디언트 부스팅, 포아송)
# 시험: 마지막 14밤(10/17~10/30), 밤마다 그 앞 밤들로만 학습(미래 자료 안 씀)
# 실행: python3 -I 학습예측.py 미리모아태우기_묶음분석.py <n_YYYYMMDD.csv 폴더> <weather.json> <출력폴더>
import sys, os, glob, json, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
SRC, RAW, WJ, OUT = sys.argv[1:5]
src = open(SRC, encoding='utf-8').read()
ns = {'__file__': os.path.abspath(SRC), 'pd': pd, 'os': os, 'GU': None}
# 이름표(GU·OUTSIDE·gu_name·ORIGIN)만 가져옴
a = src.index('GU = {') if 'GU = {' in src else src.index('GU={')
exec(src[a:src.index('# 행정동 이름, 심야버스')], ns)
gu_name, ORIGIN = ns['gu_name'], ns['ORIGIN']
cache = f'{OUT}/_학습자료.csv'
if os.path.exists(cache):
    A = pd.read_csv(cache, dtype={'h': str}, parse_dates=['밤'])
else:
    fr = []
    for f in sorted(glob.glob(f'{RAW}/n_*.csv')):
        d = pd.read_csv(f, dtype=str, usecols=['o_admdong_cd', 'd_admdong_cd', 'st_time_cd', 'move_purpose', 'move_dist', 'cnt'])
        d = d[d.o_admdong_cd.isin(ORIGIN) & (d.move_purpose == '3') & (d.o_admdong_cd != d.d_admdong_cd)]
        d = d[d.move_dist.astype(float) >= 5000]
        d['cnt'] = d.cnt.astype(float)
        day = dt.datetime.strptime(os.path.basename(f)[2:10], '%Y%m%d') - dt.timedelta(days=1)  # 파일 날짜 0~4시 = 앞날 밤
        g = d.assign(권역=d.o_admdong_cd.map(lambda c: ORIGIN[c][1]), 도착구=d.d_admdong_cd.map(gu_name), h=d.st_time_cd) \
             .groupby(['권역', 'h', '도착구'])['cnt'].sum().reset_index()
        g['밤'] = pd.Timestamp(day); fr.append(g)
    A = pd.concat(fr); A.to_csv(cache, index=False, encoding='utf-8-sig')
A = A[A.h.isin(['00', '01', '02', '03'])]
nights = sorted(A['밤'].unique()); print('밤', len(nights), str(nights[0])[:10], '~', str(nights[-1])[:10])
# 칸: 밤 평균 1명 이상(10% 신청이면 0.1명) 나오는 권역×시각×도착구
P = A.pivot_table(index='밤', columns=['권역', 'h', '도착구'], values='cnt', aggfunc='sum', fill_value=0).reindex(nights, fill_value=0)
keep = P.columns[P.mean() >= 1]; P = P[keep]
print('칸', len(keep), '전체 귀가 중 칸이 담는 몫', round(P.values.sum() / A.cnt.sum() * 100, 1), '%')
# 달력·날씨
HOL = {dt.date(2026, 9, 24), dt.date(2026, 9, 25), dt.date(2026, 9, 26), dt.date(2026, 10, 3), dt.date(2026, 10, 5), dt.date(2026, 10, 9)}
def off(d): return d.weekday() >= 5 or d in HOL
W = json.load(open(WJ)); wt = pd.DataFrame({'t': pd.to_datetime(W['hourly']['time']), 'rain': W['hourly']['precipitation'], 'temp': W['hourly']['temperature_2m']}).set_index('t')
def cal(n):
    d = pd.Timestamp(n).date(); nx = d + dt.timedelta(days=1)
    s = pd.Timestamp(d) + pd.Timedelta(hours=20); e = s + pd.Timedelta(hours=8)
    w = wt.loc[s:e]
    return dict(요일=d.weekday(), 다음날쉼=int(off(nx)), 오늘쉼=int(off(d)), 비=float(w.rain.sum()), 기온=float(w.temp.iloc[4]) if len(w) > 4 else np.nan)
C = pd.DataFrame([cal(n) for n in nights], index=nights)
cols = [c for c in keep if c[1] != '00']
zero = {c: (c[0], '00', c[2]) for c in cols}
def kind(n): return (C.loc[n, '다음날쉼'], C.loc[n, '요일'] == 6)
def rows_for(n, hist):
    # n 밤의 칸별 특징(hist = n보다 앞 밤들만)
    same = [m for m in hist if C.loc[m, '요일'] == C.loc[n, '요일']]
    typ = [m for m in hist if C.loc[m, '다음날쉼'] == C.loc[n, '다음날쉼']]
    r00 = P.loc[n].xs('00', level='h').groupby(level='권역').sum()
    r00h = P.loc[typ[-4:]].T.xs('00', level='h').groupby(level='권역').sum().mean(axis=1) if typ else r00
    out = []
    for c in cols:
        z = zero.get(c)
        out.append(dict(권역=c[0], h=int(c[1]), 도착구=c[2],
            lag7=P.loc[same[-1], c] if same else np.nan,
            same2=P.loc[same[-2:], c].mean() if same else np.nan,
            typ4=P.loc[typ[-4:], c].mean() if typ else np.nan,
            all_mean=P.loc[hist, c].mean() if hist else np.nan,
            now00=P.loc[n, z] if z in P.columns else 0.0,
            hist00=P.loc[typ[-4:], z].mean() if (z in P.columns and typ) else np.nan,
            org00_ratio=(r00.get(c[0], 0) / r00h.get(c[0], np.nan)) if typ else np.nan,
            **C.loc[n].to_dict(), y=P.loc[n, c]))
    return pd.DataFrame(out)
FEAT = ['h', 'lag7', 'same2', 'typ4', 'all_mean', 'now00', 'hist00', 'org00_ratio', '요일', '다음날쉼', '오늘쉼', '비', '기온', '권역c']
orgs = sorted(set(c[0] for c in cols))
TEST = nights[-14:]
allrows = {}
for i, n in enumerate(nights):
    if i < 7: continue
    df = rows_for(n, nights[:i]); df['밤'] = n; df['권역c'] = df['권역'].map(orgs.index); allrows[n] = df
RATE = 0.10
def score(p, a, th=3):
    p = np.asarray(p) * RATE; a = np.asarray(a) * RATE
    op, ok = p >= th, a >= 3
    return dict(칸오차=(abs(p - a)).sum() / a.sum() * 100, 연편=op.sum(), 맞은편=(op & ok).sum(), 실제편=ok.sum())
res = []
for n in TEST:
    tr = pd.concat([allrows[m] for m in nights if m in allrows and m < n])
    te = allrows[n]
    mdl = HistGradientBoostingRegressor(loss='poisson', max_iter=300, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=40,
                                        categorical_features=[FEAT.index('권역c')], random_state=0)
    mdl.fit(tr[FEAT], tr.y)
    rule = (te.same2 * te.org00_ratio.clip(0.3, 3).fillna(1)).fillna(0)
    pm = mdl.predict(te[FEAT])
    for name, p, th in [('지난주 같은 요일 그대로', te.lag7.fillna(0), 3), ('지금 규칙(같은 요일 두 밤 × 0시대 배율)', rule, 3),
                        ('학습 모델(AI), 3명 예보면 엶', pm, 3), ('학습 모델(AI), 2.5명 예보면 엶', pm, 2.5)]:
        res.append(dict(밤=str(n)[:10], 요일='월화수목금토일'[C.loc[n, '요일']], 다음날쉼=C.loc[n, '다음날쉼'], 방법=name, **score(p, te.y, th)))
R = pd.DataFrame(res)
# 시연 2단계 표: 마지막 시험 밤(그 앞 밤으로만 배운 모델)의 칸별 예보, service/tools/시연자료.py가 읽음
last = te[['권역', 'h', '도착구', 'y']].assign(예보=pm.round(2))
last.to_csv(f'{OUT}/14_학습예측_마지막밤.csv', index=False, encoding='utf-8-sig')
R.to_csv(f'{OUT}/14_학습예측_밤별.csv', index=False, encoding='utf-8-sig')
def summ(df):
    g = df.groupby('방법', sort=False).agg(칸오차=('칸오차', 'mean'), 연편=('연편', 'sum'), 맞은편=('맞은편', 'sum'), 실제편=('실제편', 'sum'))
    g['놓친편%'] = (1 - g.맞은편 / g.실제편) * 100; g['헛연편%'] = (1 - g.맞은편 / g.연편) * 100
    return g.round(1)
print('\n[시험 14밤 전체, 신청 10% 가정, 출발편 = 3명 이상 예보]'); S1 = summ(R); print(S1.to_string())
print('\n[다음날 쉬는 밤(금·토·연휴 앞)]'); print(summ(R[R.다음날쉼 == 1]).to_string())
print('\n[평일 밤]'); print(summ(R[R.다음날쉼 == 0]).to_string())
S1.to_csv(f'{OUT}/14_학습예측_요약.csv', encoding='utf-8-sig')
imp_m = mdl
try:
    from sklearn.inspection import permutation_importance
    pi = permutation_importance(mdl, te[FEAT], te.y, n_repeats=5, random_state=0)
    print('\n특징 중요도(마지막 밤):', ', '.join(f'{f} {v:.2f}' for f, v in sorted(zip(FEAT, pi.importances_mean), key=lambda x: -x[1])[:8]))
except Exception as e: print(e)
