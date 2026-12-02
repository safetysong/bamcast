# 시연 페이지 자료 만들기: 행정동 지도(단순화), 번화가 권역별 01~03시 귀가(5km 이상) 도착동 인원, 출발편 예보(기준선·모아타·실제)
# 실행: python3 -I tools/시연자료.py <분석/미리모아태우기_묶음분석.py> <night_data2> <night_data/dong_x> public/data.json
import sys, os, json, math
SRC, RAW2, DONG, OUTF = sys.argv[1:5]
src=open(SRC,encoding='utf-8').read(); cut=src.index('rows = []; tops = []')
sys.argv=['x',RAW2,'','/tmp']; __file__=os.path.abspath(SRC)
exec(src[:cut])
import shapefile
from shapely.geometry import shape
from pyproj import Transformer
r=shapefile.Reader(os.path.join(DONG,'dong'))
X0,Y0,X1,Y1=r.bbox
OX,OY=X0-22000,Y1+16000          # 지도 왼쪽 위(서울 밖 경기 도시도 들어오게 둘레를 넓힘)
S=1/60.0                          # 60m = 1px
def P(x,y): return round((x-OX)*S,1), round((OY-y)*S,1)
dongs={}
for sr in r.iterShapeRecords():
    code,name=sr.record[0],sr.record[1]
    g=shape(sr.shape.__geo_interface__).simplify(120)
    polys=[g] if g.geom_type=='Polygon' else list(g.geoms)
    d=''
    for pg in polys:
        pts=[P(x,y) for x,y in pg.exterior.coords]
        d+='M'+'L'.join(f'{a},{b}' for a,b in pts)+'Z'
    c=g.representative_point()
    dongs[code]=dict(n=name,g=gu_name(code),d=d,c=P(c.x,c.y),n0=code in NO_N)
# 서울 밖 도착(시군구 단위)은 시청 근처 대략 위치(위도, 경도)
OUTLL={'41281':(37.653,126.832),'41285':(37.658,126.774),'41287':(37.675,126.75),'41570':(37.615,126.716),'41192':(37.504,126.766),
 '41194':(37.483,126.795),'41196':(37.523,126.787),'41210':(37.479,126.865),'41171':(37.399,126.923),'41173':(37.394,126.957),
 '41290':(37.429,126.988),'41131':(37.45,127.146),'41133':(37.43,127.177),'41135':(37.383,127.119),'41450':(37.539,127.215),
 '41360':(37.636,127.216),'41310':(37.594,127.13),'41150':(37.738,127.034),'41463':(37.28,127.115),'41465':(37.322,127.098),
 '41410':(37.362,126.935),'41430':(37.345,126.968),'41390':(37.38,126.803),'41480':(37.76,126.78),'41630':(37.785,127.046),
 '28237':(37.507,126.722),'28245':(37.538,126.738),'28200':(37.447,126.731),'28185':(37.41,126.678),'28177':(37.464,126.65)}
tr=Transformer.from_crs('EPSG:4326','EPSG:5181',always_xy=True)
outs={}
for c,(la,lo) in OUTLL.items():
    x,y=tr.transform(lo,la); outs[c+'000']=dict(n=gu_name(c),c=P(x,y))
M=H[(H['move_purpose']=='3')&(H['move_dist']>=5000)&(H['st_time_cd'].isin(['00','01','02','03']))]
NIGHT={'금요일 밤·핼러윈(금→토)':'fri','토요일 밤(토→일)':'sat','평일 밤(수→목)':'wed','금요일 밤(금→토)':'fri0'}
od={}
for (n,k,h,d),v in M.groupby(['밤','권역','st_time_cd','d_admdong_cd'])['cnt'].sum().items():
    if d not in dongs and d not in outs: continue
    od.setdefault(NIGHT[n],{}).setdefault(k,{}).setdefault(h,[]).append([d,round(v,1)])
# 출발편 예보(권역 × 시각 × 도착구, 신청 10% 가정): 기준선 = 지난 금요일 그대로, 모아타 = 금·토 평균 × 오늘 0시대 실적 배율
K=['권역','st_time_cd','도착구']
T=M.groupby(['밤']+K)['cnt'].sum()
nt=lambda n: T.xs(n,level='밤')
F1,SA,HW='금요일 밤(금→토)','토요일 밤(토→일)','금요일 밤·핼러윈(금→토)'
avg=(nt(F1).add(nt(SA),fill_value=0))/2; te=nt(HW)
r0a=avg.xs('00',level='st_time_cd').groupby('권역').sum(); r0t=te.xs('00',level='st_time_cd').groupby('권역').sum()
sc=(r0t/r0a).fillna(1).clip(0.3,3)
fc={}
idx=avg.index.union(te.index).union(nt(F1).index)
for (k,h,g) in idx:
    if h=='00': continue
    b=nt(F1).get((k,h,g),0)*0.1; m=avg.get((k,h,g),0)*0.1*sc.get(k,1); a=te.get((k,h,g),0)*0.1
    if max(b,m,a)<2: continue
    fc.setdefault(k,[]).append(dict(h=h,g=g,b=round(b,1),m=round(m,1),a=round(a,1)))
for k in fc: fc[k].sort(key=lambda x:-x['m'])
ORG={k:[c for c,v in ORIGIN.items() if v[1]==k] for k in set(v[1] for v in ORIGIN.values())}
org={k:dict(codes=v,c=[round(sum(dongs[c]['c'][0] for c in v)/len(v),1),round(sum(dongs[c]['c'][1] for c in v)/len(v),1)]) for k,v in ORG.items()}
W,Hh=P(X1+26000,Y0-14000)
json.dump(dict(size=[W,Hh],mpp=60,dongs=dongs,outs=outs,od=od,fc=fc,org=org,scale={k:round(v,2) for k,v in sc.items()}),
          open(OUTF,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('크기',W,Hh,'파일',os.path.getsize(OUTF)//1024,'KB', '권역',list(org))
