# AI 예보 비율과 「지금 비율 그대로」를 섞고(w) 경보 기준(θ)을 고르기 기간에서 고름, 확인 기간은 봉인을 붙일 때만 그 고른 값 하나로 잼
# 실행: python3 -I analysis/고도화/섞기_기준.py <cache.pkl> <pred_*.pkl> [봉인 w θ]
import sys, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); P = sys.argv[2]; SEAL = len(sys.argv) > 3 and sys.argv[3] == '봉인'
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
L4 = np.stack([shift(POP, k) for k in (7, 14, 21, 28)])
with np.errstate(all='ignore'): MEAN4 = np.nanmean(L4, axis=0); RT = POP / MEAN4
R = pd.read_pickle(P); n = R['밤'].map(NI).values
R['그대로비'] = RT[n, R['d'].values, R['kt'].values]; R['AI비'] = R['예보'] / R['평균4']; R['앞'] = R['kh'] - R['kt']
def f1(b, f): tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1), 100 * tp / max(b.sum(), 1), 100 * tp / max(f.sum(), 1)
for nm, m in (('1h', (R['앞'] == 1) & (R['kt'] >= K18)), ('2h', (R['앞'] == 2) & (R['kt'] >= K18)), ('6시', R['kt'] == K18)):
    X = R[m & (R['주'] >= 0) & (R['주'] < 16)]; b = X['붐빔'].values
    best = max(((f1(b, (w * X['AI비'] + (1 - w) * X['그대로비']).values > th), w, th) for w in np.arange(0, 1.01, 0.1) for th in np.arange(1.04, 1.141, 0.01)), key=lambda z: z[0][0])
    ai = f1(b, X['경보'].values); pe = f1(b, X['그대로비'].values > 1.1)
    print(f"{nm} 고르기: AI만 F1 {ai[0]:.1f}, 그대로 {pe[0]:.1f}, 섞기 최고 F1 {best[0][0]:.1f}(적중 {best[0][1]:.1f} 맞음 {best[0][2]:.1f}) w={best[1]:.1f} θ={best[2]:.2f}")
    if SEAL:
        w, th = float(sys.argv[4]), float(sys.argv[5]); Y = R[m & (R['주'] >= 16)]; b = Y['붐빔'].values
        s = f1(b, (w * Y['AI비'] + (1 - w) * Y['그대로비']).values > th); print(f"   확인(w={w}, θ={th}): 섞기 F1 {s[0]:.1f}, AI만 {f1(b, Y['경보'].values)[0]:.1f}, 그대로 {f1(b, Y['그대로비'].values > 1.1)[0]:.1f}")
