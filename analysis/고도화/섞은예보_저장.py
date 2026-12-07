# 최종 방법의 1시간 앞 예보를 「AI × w + 1시간 전 그대로 × (1−w)」로 바꾼 예보 파일을 만듦(시연판 넣기 도구가 그대로 읽게)
# 실행: python3 -I analysis/고도화/섞은예보_저장.py <cache.pkl> <pred_*.pkl> <w> <새 pred.pkl>
# 1시간 앞 줄(앞 1칸, 저녁 6시 뒤)만 바꾸고 견줄 값 「그대로」 칸도 더함, 2시간 앞·저녁 6시·낮 12시 줄은 AI만 그대로 둠, 붐빔 판정은 평소의 1.10배(붐빔 정의와 같음)
import sys, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); P, W, OUT = sys.argv[2], float(sys.argv[3]), sys.argv[4]
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
with np.errstate(all='ignore'): RT = POP / np.nanmean(np.stack([shift(POP, k) for k in (7, 14, 21, 28)]), axis=0)
R = pd.read_pickle(P)
m = ((R['kh'] - R['kt']) == 1) & (R['kt'] >= KI[18])
rt = RT[R.loc[m, '밤'].map(NI).values, R.loc[m, 'd'].values, R.loc[m, 'kt'].values]
ai = (R.loc[m, '예보'] / R.loc[m, '평균4']).values; nan_rt = int(np.isnan(rt).sum()); rt = np.where(np.isnan(rt), ai, rt)  # 그대로 값이 빈 칸이면 AI 값만 씀(빈 예보·빠진 경보 막기)
mix = W * R.loc[m, '예보'] / R.loc[m, '평균4'] + (1 - W) * rt
R.loc[m, '예보'] = mix * R.loc[m, '평균4']; R.loc[m, '경보'] = mix > 1.1
R['그대로'] = np.nan; R.loc[m, '그대로'] = np.where(np.isnan(RT[R.loc[m, '밤'].map(NI).values, R.loc[m, 'd'].values, R.loc[m, 'kt'].values]), np.nan, rt) * R.loc[m, '평균4']  # 견줄 「1시간 전 그대로」 값(1시간 앞 줄만)
R.to_pickle(OUT)
print('바꾼 1시간 앞 줄', int(m.sum()), '그대로 값 빈 칸(AI로 채움)', nan_rt)
