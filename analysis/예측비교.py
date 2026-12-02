# 출발편 수요 예측 비교: 「지난 같은 요일 그대로」(기준선) vs 모아타 예측(두 밤 모양 + 당일 0시대 실적으로 배율 보정)
# 시험: 01~03시 출발편(권역 × 출발 시각 × 도착구)을 맞히는지, 시험 밤은 학습에 쓰지 않음
# 실행: python3 -I 예측비교.py 미리모아태우기_묶음분석.py <night_data2 폴더> <출력폴더>
import sys, os
SRC=sys.argv[1]; src=open(SRC,encoding='utf-8').read()
cut=src.index('rows = []; tops = []')
sys.argv=['x',sys.argv[2],'',sys.argv[3]]
__file__=os.path.abspath(SRC)
exec(src[:cut])
import numpy as np, pandas as pd
M=H[(H['move_purpose']=='3')&(H['move_dist']>=5000)]
K=['권역','st_time_cd','도착구']
T=M.groupby(['밤']+K)['cnt'].sum()
F1,SA,WD,HW='금요일 밤(금→토)','토요일 밤(토→일)','평일 밤(수→목)','금요일 밤·핼러윈(금→토)'
def night(n): return T.xs(n,level='밤')
RATE=0.10
def evaluate(name, pred, act):
    idx=pred.index.union(act.index); p=pred.reindex(idx,fill_value=0)*RATE; a=act.reindex(idx,fill_value=0)*RATE
    h=idx.get_level_values('st_time_cd'); sel=np.isin(h,['01','02','03']); p=p[sel]; a=a[sel]
    mae=(p-a).abs().sum()/a.sum()*100                     # 신청자 수 대비 칸별 오차 합(%)
    op=p>=3; ok=a>=3
    prec=(op&ok).sum()/max(op.sum(),1)*100; rec=(op&ok).sum()/max(ok.sum(),1)*100
    cov=a[op].sum()/a.sum()*100
    return dict(방법=name,칸오차=round(mae,1),연출발편=int(op.sum()),적중=round(prec),놓친편없음=round(rec),신청자수용=round(cov))
def model(train_nights, test):
    # 두 밤을 평균해 칸 모양을 만들고, 시험 밤 0시대(이미 지난 시각) 권역별 실적 / 학습 0시대 실적으로 권역마다 배율을 곱함
    tr=sum(night(n) for n in train_nights)/len(train_nights)
    te=night(test)
    r0_tr=tr.xs('00',level='st_time_cd').groupby('권역').sum()
    r0_te=te.xs('00',level='st_time_cd').groupby('권역').sum()
    sc=(r0_te/r0_tr).fillna(1.0).clip(0.3,3)
    return tr*tr.index.get_level_values('권역').map(sc).values
rows=[]
for test,base_n,trains in [(HW,F1,[F1,SA]),(SA,F1,[F1,WD]),(WD,F1,[F1,SA])]:
    act=night(test)
    rows.append(dict(시험밤=test,**evaluate('지난 밤 그대로('+base_n+')',night(base_n),act)))
    rows.append(dict(시험밤=test,**evaluate('모아타(두 밤 평균+0시대 보정)',model(trains,test),act)))
R=pd.DataFrame(rows); print(R.to_string(index=False))
R.to_csv(f'{sys.argv[3]}/13_예측비교.csv',index=False,encoding='utf-8-sig')
