# AI 예보와 「1시간 전 그대로」를 붐빔이 바뀌는 시각(새로 붐빔·붐빔 끝)과 앞 시간별로 나눠 비교, 고르기 기간만(봉인을 붙이면 확인 기간도)
# 실행: python3 -I analysis/고도화/비교_전환.py <cache.pkl> <pred_*.pkl> [<pred_*.pkl> ...] [봉인]
import sys, numpy as np, pandas as pd
args = [a for a in sys.argv[1:] if a != '봉인']; SEAL = '봉인' in sys.argv
C = pd.read_pickle(args[0])
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
L4 = np.stack([shift(POP, k) for k in (7, 14, 21, 28)])
with np.errstate(all='ignore'): MEAN4 = np.nanmean(L4, axis=0)
BUSY = POP > MEAN4 * 1.1
def f1(b, f):
    tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1)
def rep(R, lab):
    n = R['밤'].map(NI).values; d = R['d'].values; t = R['kt'].values
    R = R.assign(지금붐빔=BUSY[n, d, t], 앞=R['kh'] - R['kt'])
    out = []
    for nm, m in (('1h', (R['앞'] == 1) & (R['kt'] >= K18)), ('2h', (R['앞'] == 2) & (R['kt'] >= K18)), ('6시', R['kt'] == K18)):
        X = R[m]; b = X['붐빔'].values; a = X['경보'].values; p = X['지금붐빔'].values
        on = b & ~p; off = ~b & p  # 새로 붐빔, 붐빔 끝
        out.append(f"{nm} F1 AI {f1(b, a):.1f} / 그대로 {f1(b, p):.1f} · 새로 붐빔 {on.sum()}칸 중 AI {(a & on).sum()} / 그대로 0 · 붐빔 끝 {off.sum()}칸 중 AI 헛경보 {(a & off).sum()} / 그대로 {off.sum()}")
    print(f"[{lab}]", *out, sep='\n  ')
for p in args[1:]:
    R = pd.read_pickle(p); nm = p.split('pred_')[-1][:-4]
    rep(R[(R['주'] >= 0) & (R['주'] < 16)], '고르기 ' + nm)
    if SEAL: rep(R[R['주'] >= 16], '확인 ' + nm)
