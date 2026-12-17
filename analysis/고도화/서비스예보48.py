# 2단계 「AI 새 방법」 최종 시험 48주 예보를 서비스 넣기 도구(service/tools/고도화예보_넣기.py)가 그대로 읽는 한 파일로 합침(12/15 새벽)
# 실행: python3 -I analysis/고도화/서비스예보48.py <fin 폴더> <출력 pkl> [그대로칸]
#   <fin 폴더>: runFIN.sh가 만든 최종_pred_*.pkl 이 있는 곳($H/fin)
# 줄마다 쓰는 예보(채점48.py의 --새 설정과 같음)
#   낮 12시(kt=0) 줄: 낮 모델(noononly) 예보 ÷ 0.99
#   저녁 6시(kt=6) 줄: 6시 모델(sixonly) 예보 ÷ 0.995, 다만 6시 → 7시 칸은 1시간 앞 값(넣기 도구가 그 칸을 1시간 앞으로 읽음), 6시 모델 값은 「저녁6시예보」 칸에 따로 둠
#   1시간 앞(kh−kt=1, kt≥6) 줄: 1시간 앞 모델(h1only) 예보 비율 × 0.8 + 1시간 전 그대로 비율 × 0.2, 문턱 c=1.00이라 나누지 않음
#   나머지 저녁 줄(2시간 앞 등): 12/08 방법 + 47개월(base+flow+shape+clean:chg:near) 그대로
# 문턱 c를 예보에 넣었으므로(예보 ÷ c) 화면 규칙 「예보 > 평균4 × 1.10」만으로 채점 때와 같은 붐빔 판정이 나옴
# 「그대로」 칸(끝에 그대로칸을 붙일 때만): 1시간 앞 줄의 1시간 전 그대로 값(그대로비 × 평균4), 섞은예보_저장.py와 같은 뜻, 이 칸이 있으면 넣기 도구가 성적에 「한시간전」 줄을 더함(지금 화면 data.json에는 없는 줄)
import sys, os, numpy as np, pandas as pd
FIN, OUT = sys.argv[1], sys.argv[2]
P = lambda n: pd.read_pickle(os.path.join(FIN, '최종_pred_' + n + '.pkl'))
base = P('base-flow-shape-clean_chg_near')
noon = P('base-flow-shape-clean-lvl-cal2-yoy_chg_near-noononly')
six = P('base-flow-shape-clean_낮12_base-flow-shape-clean_낮12_base-flow-shape-clean-lvl-cal2-yoy_chg_near-sixonly')
h1 = P('base-flow-shape-clean-lvl_chg_near-h1only')
K18, W1, C12, C6, C1 = 6, 0.8, 0.99, 0.995, 1.00
key = ['밤', 'd', 'kt', 'kh']
for X in (noon, six, h1):  # 네 파일의 줄 순서가 같아야 함
    assert len(X) == len(base) and (X[key].values == base[key].values).all()
R = base.copy()
m12 = R['kt'].eq(0)
m6 = R['kt'].eq(K18)
m1 = (R['kh'] - R['kt']).eq(1) & R['kt'].ge(K18)
R.loc[m12, '예보'] = noon.loc[m12, '예보'] / C12
R['저녁6시예보'] = np.nan
R.loc[m6, '저녁6시예보'] = six.loc[m6, '예보'] / C6
R.loc[m6, '예보'] = R.loc[m6, '저녁6시예보']
ai = h1.loc[m1, '예보'] / R.loc[m1, '평균4']
rt = R.loc[m1, '그대로비']
nan_rt = int(rt.isna().sum())
rt = rt.where(rt.notna(), ai)  # 그대로 값이 빈 칸이면 AI 값만 씀(섞은예보_저장.py와 같음)
R.loc[m1, '예보'] = (W1 * ai + (1 - W1) * rt) * R.loc[m1, '평균4'] / C1
if len(sys.argv) > 3 and sys.argv[3] == '그대로칸':
    R['그대로'] = np.nan
    R.loc[m1, '그대로'] = R.loc[m1, '그대로비'] * R.loc[m1, '평균4']
R['경보'] = R['예보'] > R['평균4'] * 1.1
R['오차'] = (R['예보'] - R['인구']).abs() / R['인구']
R.to_pickle(OUT)
print('씀', OUT, len(R), '줄 | 낮 12시', int(m12.sum()), '저녁 6시', int(m6.sum()), '1시간 앞', int(m1.sum()), '(6시 → 7시 겹친 칸', int((m6 & m1).sum()), ') 그대로 빈 칸', nan_rt)
