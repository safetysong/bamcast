import sys
SRC=sys.argv[1]
src=open(sys.argv[1],encoding='utf-8').read()
cut=src.index('rows = []; tops = []')
sys.argv=['x',sys.argv[2],'',sys.argv[3]]
__file__=sys.argv[0] if False else __import__("os").path.abspath(SRC)
exec(src[:cut]+"\nM = H[H['st_time_cd'].isin(MAIN_HOURS)]\n")
import math
df=M[(M['move_purpose']=='3')&(M['move_dist']>=5000)]
for NIGHT in ['금요일 밤(금→토)','토요일 밤(토→일)']:
 for okey in ['권역']:
  b=bundles(df,okey,'도착구'); b=b[b['밤']==NIGHT]
  print(okey,'전체',round(b['인원'].sum()))
  for rate in [0.05,0.10,0.15]:
    n=b['인원']*rate
    matched=sum(math.floor(x/3)*3 for x in n)
    print(f' 참여{int(rate*100)}% 신청 {n.sum():.0f}명, 3명씩 묶인 인원 {matched}, 택시 {matched//3}대, 비율 {matched/n.sum()*100:.0f}%')
