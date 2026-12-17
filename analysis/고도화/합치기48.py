# 예보 파일 이어 붙이기(12/15 새벽, 낮저녁합치기47.py를 넓힘): 바탕 예보에서 예보 시각(kt)이 같은 줄만 다른 예보로 바꿈, 새로 배우지 않으므로 고르기 때 시간을 아낌
# kt: 0 = 낮 12시 예보, 6 = 저녁 6시 예보
# 실행: python3 -I analysis/고도화/합치기48.py <출력.pkl> <바탕 예보.pkl> <kt>:<예보.pkl> [<kt>:<예보.pkl> ...]
import sys, numpy as np, pandas as pd
out, base = sys.argv[1:3]
E = pd.read_pickle(base); key = ['밤', 'd', 'kt', 'kh']
for a in sys.argv[3:]:
    kt, p = a.split(':', 1); kt = int(kt); N = pd.read_pickle(p)
    b = N[N['kt'] == kt]
    assert b['예보'].notna().all() and len(b) == (E['kt'] == kt).sum(), f'{p}: kt {kt} 줄 수나 빈 예보가 맞지 않음'
    m = E[E['kt'] == kt][key + ['인구', '평균4', '붐빔']].merge(b[key + ['인구', '평균4', '붐빔']], on=key)
    for c in ['인구', '평균4', '붐빔']:
        assert len(m) == len(b) and (m[c + '_x'].fillna(-1) == m[c + '_y'].fillna(-1)).all(), f'{c} 이 두 파일에서 다름'
    cols = [c for c in E.columns if c in b.columns]
    E = pd.concat([E[E['kt'] != kt], b[cols]], ignore_index=True)
    print(f'kt {kt}: {len(b)}줄을 {p} 에서 가져옴')
E = E.sort_values(key).reset_index(drop=True); E.to_pickle(out); print('씀', out, len(E))
