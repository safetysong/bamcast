# 저녁 모델과 낮 12시 모델을 다른 설정으로 쓴 예보를, 이미 돌린 두 예보 파일을 이어 붙여 만듦(12/14 밤)
# 실험47.py 의 「저녁설정/낮설정」 따로 주기(예: A/B:chg:near)와 결과가 같음(작은 자료로 두 길이 똑같음을 확인함),
# 새로 배우지 않으므로 고르기 때 시간을 아낌, 낮 12시 칸 = kt 0
# 실행: python3 -I analysis/고도화/낮저녁합치기47.py <출력.pkl> <저녁 예보.pkl> <낮12시 예보.pkl>
import sys, pandas as pd
out, pe, pn = sys.argv[1:4]
E = pd.read_pickle(pe); N = pd.read_pickle(pn)
key = ['밤', 'd', 'kt', 'kh']
a = E[E['kt'] != 0]; b = N[N['kt'] == 0]
for c in ['인구', '평균4', '붐빔']:
    m = E[E['kt'] == 0][key + [c]].merge(b[key + [c]], on=key)
    assert len(m) == len(b) and (m[c + '_x'].fillna(-1) == m[c + '_y'].fillna(-1)).all(), f'{c} 이 두 파일에서 다름'
R = pd.concat([a, b], ignore_index=True).sort_values(key).reset_index(drop=True)
assert len(R) == len(E), (len(R), len(E))
R.to_pickle(out)
print(f'저녁 {len(a)}줄 + 낮12시 {len(b)}줄 → {out}')
