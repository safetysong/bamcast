# 시각 둘로 나눈 경보 문턱 배수(저녁 19~23시 c1, 새벽 0~3시 c2)를 2024에서 고르고 2025에서 확인(고르기 기간 예보 pkl만)
import sys, numpy as np, pandas as pd
for p in sys.argv[1:]:
    R = pd.read_pickle(p)
    assert R['밤'].max() <= pd.Timestamp('2025-11-30') and R['밤'].min() >= pd.Timestamp('2024-01-01')
    R = R[np.isfinite(R['예보']) & R['인구'].notna() & R['평균4'].notna()]
    R = R[~((R['밤'] >= '2024-07-01') & (R['밤'] <= '2024-09-29'))]
    late = (R['kh'].values >= 12)
    A = (R['밤'] <= '2024-12-29').values; B = ~A
    b = R['붐빔'].values; r = (R['예보'] / (R['문턱기준'] * 1.1)).values
    def f1(m, c1, c2):
        f = r > np.where(late, c2, c1); tp = (b & f & m).sum(); return 200 * tp / max((b & m).sum() + (f & m).sum(), 1)
    g = np.round(np.arange(0.85, 1.2001, 0.01), 2)
    best1 = max(g, key=lambda c: (round(f1(A, c, c), 6), -abs(c - 1)))
    best2 = max(((c1, c2) for c1 in g for c2 in g), key=lambda t: (round(f1(A, *t), 6), -abs(t[0] - 1) - abs(t[1] - 1)))
    al = np.ones(len(R), bool)
    print(p.split('/')[-1][:70], f'한c {best1} → 87주 {f1(al, best1, best1):.1f} (2024 {f1(A, best1, best1):.1f} / 2025 {f1(B, best1, best1):.1f}) | 두c {best2} → 87주 {f1(al, *best2):.1f} (2024 {f1(A, *best2):.1f} / 2025 {f1(B, *best2):.1f})')
