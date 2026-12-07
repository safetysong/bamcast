# 1시간 앞 예보를 시각·동·요일로 나눠 AI와 「1시간 전 그대로」를 견줌(고르기 기간만, 확인 기간은 보지 않음)
# 실행: python3 -I analysis/고도화/나눠보기.py <cache.pkl> <pred_*.pkl> <시연판/public/data.json>
import sys, json, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); R = pd.read_pickle(sys.argv[2]); NM = {c: v['n'] for c, v in json.load(open(sys.argv[3], encoding='utf-8'))['dongs'].items()}
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
with np.errstate(all='ignore'): RT = POP / np.nanmean(np.stack([shift(POP, k) for k in (7, 14, 21, 28)]), axis=0)
n = R['밤'].map(NI).values; R['그대로'] = RT[n, R['d'].values, R['kt'].values] > 1.1; R['앞'] = R['kh'] - R['kt']
X = R[(R['앞'] == 1) & (R['kt'] >= K18) & (R['주'] >= 0) & (R['주'] < 16)].copy()
X['시'] = X['kh'].map(dict(enumerate(HRS))); X['동'] = X['d'].map(lambda i: NM.get(DONGS[i], DONGS[i])); X['요일'] = X['밤'].dt.dayofweek.map(dict(enumerate('월화수목금토일')))
def f1(b, f): tp = (b & f).sum(); return round(200 * tp / max(b.sum() + f.sum(), 1), 1)
def tab(key, order=None):
    rows = []
    for k, Y in X.groupby(key):
        rows.append((k, int(Y['붐빔'].sum()), f1(Y['붐빔'].values, Y['경보'].values), f1(Y['붐빔'].values, Y['그대로'].values)))
    T = pd.DataFrame(rows, columns=[key, '붐빈 시간', 'AI F1', '그대로 F1']); T['AI-그대로'] = (T['AI F1'] - T['그대로 F1']).round(1)
    if order: T = T.set_index(key).loc[[o for o in order if o in set(T[key])]].reset_index()
    return T
print('전체', int(X['붐빔'].sum()), f1(X['붐빔'].values, X['경보'].values), f1(X['붐빔'].values, X['그대로'].values))
print(tab('시', [19, 20, 21, 22, 23, 0, 1, 2, 3]).to_string(index=False))
print(tab('요일', list('월화수목금토일')).to_string(index=False))
print(tab('동').sort_values('AI-그대로').to_string(index=False))
