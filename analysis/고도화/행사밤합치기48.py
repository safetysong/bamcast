# 행사 밤만 다른 예보로 바꾸기(12/15 새벽, 기획자 지시): 그 동에 큰 행사(불꽃·제야 타종·핼러윈 금토·잠실 큰 공연·거리 축제·대학 축제)나
# 잠실 야구가 있는 밤의 칸은 행사 자료로 배운 예보를 쓰고, 나머지 칸은 바탕 예보를 그대로 씀(행사 일정은 미리 알려진 값)
# 실행: python3 -I analysis/고도화/행사밤합치기48.py <출력.pkl> <바탕 예보.pkl> <행사 예보.pkl> <행사_동.csv> <code2org.json> [kt,kt...(바꿀 예보 시각, 기본 모두)]
import sys, json, numpy as np, pandas as pd
out, pb, pe, ev, org = sys.argv[1:6]
KT = None if len(sys.argv) < 7 else {int(x) for x in sys.argv[6].split(',')}
o = json.load(open(org, encoding='utf-8')); c2d = {v[0]: int(k) for k, v in o.items()}
B = pd.read_csv(ev, encoding='utf-8-sig', dtype=str); B['밤'] = pd.to_datetime(B['밤']); B['d'] = B['행정동코드'].map(c2d)
BIG = {'불꽃축제', '연말타종', '핼러윈주말', '공연', '거리축제', '대학축제', '야구'}
S = set(zip(B.loc[B['종류'].isin(BIG), '밤'], B.loc[B['종류'].isin(BIG), 'd']))
key = ['밤', 'd', 'kt', 'kh']
R = pd.read_pickle(pb).sort_values(key).reset_index(drop=True); E = pd.read_pickle(pe).sort_values(key).reset_index(drop=True)
assert len(R) == len(E) and (R[key].values == E[key].values).all() and (R['인구'].fillna(-1).values == E['인구'].fillna(-1).values).all()
m = np.array([(a, b) in S for a, b in zip(R['밤'], R['d'])])
if KT is not None: m &= R['kt'].isin(KT).values
R.loc[m, '예보'] = E.loc[m, '예보'].values
R['경보'] = R['예보'] > R['평균4'] * 1.1
R.to_pickle(out); print(f'행사 밤 칸 {int(m.sum())}줄을 {pe} 에서 가져옴 → {out}')
