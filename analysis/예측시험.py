# 출발편 수요 예측 시험: 지난 금요일(10/24) 자료만으로 다음 금요일(10/31) 출발편을 미리 열면 얼마나 맞나
# 실행: python3 예측시험.py 미리모아태우기_묶음분석.py <night_data2 폴더> <출력폴더>
import sys, os, math
SRC=sys.argv[1]; src=open(SRC,encoding='utf-8').read()
cut=src.index('rows = []; tops = []')
sys.argv=['x',sys.argv[2],'',sys.argv[3]]
__file__=os.path.abspath(SRC)
exec(src[:cut]+"\nM = H[H['st_time_cd'].isin(MAIN_HOURS)]\n")
import numpy as np
df=M[(M['move_purpose']=='3')&(M['move_dist']>=5000)]
b=bundles(df,'권역','도착구')
K=['권역','st_time_cd','도착구']
def night(n): return b[b['밤']==n].set_index(K)['인원']
for tr,te in [('금요일 밤(금→토)','금요일 밤·핼러윈(금→토)'),('금요일 밤(금→토)','토요일 밤(토→일)')]:
  a=night(tr); c=night(te); idx=a.index.union(c.index)
  a=a.reindex(idx,fill_value=0); c=c.reindex(idx,fill_value=0)
  scale=c.sum()/a.sum()
  r=np.corrcoef(a,c)[0,1]
  print(f'\n[{tr} → {te}] 전체 {a.sum():.0f} → {c.sum():.0f}명(배율 {scale:.2f}), 칸 {len(idx)}개, 상관 {r:.2f}')
  for rate in [0.10]:
    pa=a*rate; pc=c*rate
    opened=pa>=3                       # 지난주 기준 3명 이상 모일 칸만 출발편을 엶
    ok=(pc>=3)
    print(f' 참여 {int(rate*100)}%: 지난주 기준으로 연 출발편 {opened.sum()}개 중 이번 주에도 3명 이상 {(opened&ok).sum()}개({(opened&ok).sum()/opened.sum()*100:.0f}%)')
    print(f'  이번 주 3명 이상 칸 {ok.sum()}개 중 미리 열어 둔 칸 {(opened&ok).sum()}개({(opened&ok).sum()/ok.sum()*100:.0f}%)')
    cov=pc[opened].sum()/pc.sum()
    print(f'  이번 주 신청자 중 열린 출발편에 들어간 비율 {cov*100:.0f}%')
    # 묶일 확률 예측: 칸마다 지난주 값으로 p=floor(λ/3)*3/λ, 실제 이번 주 값과 비교(신청자 가중)
    def p(x): return np.where(x>0,np.floor(x/3)*3/np.maximum(x,1e-9),0)
    pred=p(pa*scale); act=p(pc)
    w=pc
    mae=(np.abs(pred-act)*w).sum()/w.sum()
    print(f'  묶일 확률 예측 평균 오차(신청자 가중) {mae*100:.1f}%p, 예측 전체 {np.average(pred,weights=w)*100:.0f}% · 실제 {np.average(act,weights=w)*100:.0f}%')
