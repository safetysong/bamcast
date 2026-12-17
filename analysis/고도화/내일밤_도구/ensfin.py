# 예보 pkl 둘(같은 칸, 같은 순서)의 「예보」를 평균해 새 pkl로 저장: k = 1 최종 = 기본 모델 + 규제 모델 섞기
# 실행: python3 -I ensfin.py <출력.pkl> <pkl1> <pkl2>
import sys, numpy as np, pandas as pd
OUT, A, B = sys.argv[1:4]
a = pd.read_pickle(A); b = pd.read_pickle(B)
assert len(a) == len(b), (len(a), len(b))
for c in ['밤', 'd', 'kh', 'k']:
    assert (a[c].values == b[c].values).all(), c
for c in ['인구', '평균4', '문턱기준']:
    assert np.allclose(a[c].values, b[c].values, equal_nan=True), c
R = a.copy(); R['예보'] = (a['예보'].values + b['예보'].values) / 2
R.to_pickle(OUT); print('섞음', len(R), '줄 →', OUT, '밤', R['밤'].min().date(), '~', R['밤'].max().date())
