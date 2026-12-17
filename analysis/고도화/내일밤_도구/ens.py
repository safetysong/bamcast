# 고르기 기간 예보 pkl 여럿의 평균(섞기)을 같은 칸에서 c고르기(2024)로 잼
import sys, numpy as np, pandas as pd
def load(p):
    R = pd.read_pickle(p); assert R['밤'].max() <= pd.Timestamp('2025-11-30'); return R
groups = [g.split('+') for g in sys.argv[1:]]
for g in groups:
    Rs = [load(p) for p in g]; key = ['밤', 'd', 'kh']
    M = Rs[0][key + ['인구', '평균4', '문턱기준', '붐빔']].copy(); M['예보'] = 0.0
    for i, R in enumerate(Rs):
        M = M.merge(R[key + ['예보']].rename(columns={'예보': f'p{i}'}), on=key)
    M['예보'] = M[[f'p{i}' for i in range(len(Rs))]].mean(axis=1)
    M = M[np.isfinite(M['예보']) & M['인구'].notna() & M['평균4'].notna()]
    M = M[~((M['밤'] >= '2024-07-01') & (M['밤'] <= '2024-09-29'))]
    A = (M['밤'] <= '2024-12-29').values; b = M['붐빔'].values; r = (M['예보'] / (M['문턱기준'] * 1.1)).values
    f1 = lambda m, c: 200 * (b & (r > c) & m).sum() / max((b & m).sum() + ((r > c) & m).sum(), 1)
    al = np.ones(len(M), bool); g2 = np.round(np.arange(0.85, 1.2001, 0.01), 2)
    c = max(g2, key=lambda c: (round(f1(A, c), 6), -abs(c - 1)))
    print(' + '.join(p.split('/')[-1].replace('pred_', '').replace('_r4.pkl', '') for p in g)[:90], f'c1 {f1(al,1):.1f} ({f1(A,1):.1f}/{f1(~A,1):.1f}) | c{c} {f1(al,c):.1f} ({f1(A,c):.1f}/{f1(~A,c):.1f})')
