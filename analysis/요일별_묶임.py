import sys,os,math
SRC=sys.argv[1]; src=open(SRC,encoding='utf-8').read()
cut=src.index('rows = []; tops = []')
sys.argv=['x',sys.argv[2],'',sys.argv[3]]
__file__=os.path.abspath(SRC)
exec(src[:cut])
A['권역']=A['o_admdong_cd']
for name,D in [('번화가',H),('서울전체 출발동',A)]:
  M=D[D['st_time_cd'].isin(MAIN_HOURS)&(D['move_purpose']=='3')&(D['move_dist']>=5000)]
  g0=M.groupby(['밤','권역','st_time_cd','도착구'])['cnt'].sum().reset_index()
  for night,g in g0.groupby('밤'):
    tot=g['cnt'].sum()
    for r in [0.10,0.20]:
      n=g['cnt']*r; m=sum(math.floor(x/3)*3 for x in n)
      print(name,night,'귀가',round(tot),f'참여{int(r*100)}% 신청',round(n.sum()),'묶임',m,f'{m/n.sum()*100:.0f}%')
