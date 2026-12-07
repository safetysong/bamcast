# 비교 기준 「1시간 전 그대로」(지금 평소보다 10% 넘게 많으면 1시간 뒤도 붐빈다고 봄), 실험.py와 같은 자료·같은 주 나누기
# 실행: python3 -I analysis/고도화/기준_그대로.py <cache.pkl> [봉인]   (봉인을 붙이면 확인 기간도 냄, 방법을 다 고른 뒤 한 번만)
import sys, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); SEAL = len(sys.argv) > 2 and sys.argv[2] == '봉인'
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
L4 = np.stack([shift(POP, k) for k in (7, 14, 21, 28)])
with np.errstate(all='ignore'): MEAN4 = np.nanmean(L4, axis=0); M4 = np.nanmedian(L4, axis=0)
ok = ~np.isnan(L4[0]) & ~np.isnan(L4[3]) & ~np.isnan(M4)
last = NIGHTS[np.where(~np.isnan(POP[:, :, NK - 1]).any(axis=1))[0].max()]
starts = [last - pd.Timedelta(days=7 * k - 1) for k in range(32, 0, -1)]
def week(n):
    for i, s0 in enumerate(starts):
        if s0 <= n < s0 + pd.Timedelta(days=7): return i - 8
    return -99
WK = np.array([week(n) for n in NIGHTS])
busy = POP > MEAN4 * 1.1
def score(ahead, wsel):
    b = []; f = []
    for t in range(K18, NK - ahead):
        h = t + ahead; m = wsel[:, None] & ok[:, :, h] & ~np.isnan(POP[:, :, h]) & ~np.isnan(POP[:, :, t])
        b.append(busy[:, :, h][m]); f.append(busy[:, :, t][m])
    b = np.concatenate(b); f = np.concatenate(f); tp = (b & f).sum()
    return f"적중 {100*tp/b.sum():.1f} 맞음 {100*tp/f.sum():.1f} F1 {200*tp/(b.sum()+f.sum()):.1f} 붐빈 {b.sum()}"
sel = (WK >= 0) & (WK < 16)
print('[고르기] 1시간 전 그대로 1h', score(1, sel), '| 2h', score(2, sel))
if SEAL: cf = (WK >= 16) & (WK < 24); print('[확인] 1시간 전 그대로 1h', score(1, cf), '| 2h', score(2, cf))
