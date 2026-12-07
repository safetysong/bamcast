# 「1시간 전 그대로」에 실시간 자료 흔들림(줄마다 exp(N(0,σ)))을 넣고 고르기 기간 F1을 잼, AI 흔들림 시험(rt_noise10)과 같은 조건으로 견주기 위함
# 실행: python3 -I analysis/고도화/기준_흔들림.py <cache.pkl> <pred_*.pkl> [σ ...]   (확인 기간은 보지 않음)
import sys, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); R = pd.read_pickle(sys.argv[2]); SIG = [float(s) for s in sys.argv[3:]] or [0.0, 0.05, 0.1]
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
L4 = np.stack([shift(POP, k) for k in (7, 14, 21, 28)])
with np.errstate(all='ignore'): RT = POP / np.nanmean(L4, axis=0)
n = R['밤'].map(NI).values; R['그대로비'] = RT[n, R['d'].values, R['kt'].values]; R['앞'] = R['kh'] - R['kt']
def f1(b, f): tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1), 100 * tp / max(b.sum(), 1), 100 * tp / max(f.sum(), 1)
X = R[(R['앞'] == 1) & (R['kt'] >= K18) & (R['주'] >= 0) & (R['주'] < 16)]; b = X['붐빔'].values
for s in SIG:
    rs = [f1(b, X['그대로비'].values * np.exp(np.random.default_rng(k).normal(0, s, len(X))) > 1.1) for k in range(5)]
    m = np.mean(rs, axis=0); print(f"σ={s:.2f} 그대로 1시간 앞 고르기 F1 {m[0]:.1f}(적중 {m[1]:.1f} 맞음 {m[2]:.1f}), 다섯 번 폭 {min(r[0] for r in rs):.1f}~{max(r[0] for r in rs):.1f}")
