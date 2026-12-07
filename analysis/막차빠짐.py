# 번화가 19개 동(시연판 묶음 10곳) 금요일 밤 시각별 생활인구 평균, 막차 무렵(23시→0시) 빠지는 사람 수
# 자료: 행정동 생활인구 OA-23016 2025-10~2026-11, 실행: python3 -I analysis/막차빠짐.py <OA-23016 zip 폴더> service/public/data.json
import sys, glob, os, zipfile, json
import pandas as pd
ZD, DJ = sys.argv[1:3]
org = json.load(open(DJ, encoding='utf-8'))['org']
c2o = {c: k for k, v in org.items() for c in v['codes']}
H=[21,22,23,0,1,2,3]
parts=[]
for Z in sorted(glob.glob(os.path.join(ZD,'*.zip'))):
    z=zipfile.ZipFile(Z)
    for nm in z.namelist():
        raw=z.read(nm)
        try: t=raw.decode('cp949')
        except UnicodeDecodeError: t=raw.decode('utf-8-sig')
        rows=[ln.replace('"','').replace(';',',').split(',')[:4] for ln in t.splitlines()[1:] if ln.strip()]
        d=pd.DataFrame(rows,columns=['일자','시간','동','인구']); d['동']=d['동'].str.strip()
        parts.append(d[d['동'].isin(c2o)])
p=pd.concat(parts); p['인구']=pd.to_numeric(p['인구'],errors='coerce'); p['시']=p['시간'].astype(int)
p=p[p['시'].isin(H)]; p['날']=pd.to_datetime(p['일자'],format='%Y%m%d')
p['밤']=p['날']-pd.to_timedelta((p['시']<6).astype(int),unit='D')
p['권역']=p['동'].map(c2o)
g=p.groupby(['밤','권역','시'])['인구'].sum().reset_index()
full=g.groupby('밤')['시'].nunique(); ok=full[full==len(H)].index
g=g[g['밤'].isin(ok)]
g['요일']=g['밤'].dt.dayofweek
print('밤수',g['밤'].nunique(),str(g['밤'].min())[:10],str(g['밤'].max())[:10])
fri=g[g['요일']==4]; print('금요일 밤 수', fri['밤'].nunique())
t=fri.groupby(['권역','시'])['인구'].mean().unstack()[H]
print(t.round(0).to_string())
s=t.sum(); print('합', s.round(0).to_dict())
print('23->0 빠짐', round(s[23]-s[0]), ' 0->1', round(s[0]-s[1]), ' 21->23', round(s[21]-s[23]))
for k in ['종로·을지로','홍대·합정']:
    print(k, '23시',round(t.loc[k,23]),'0시',round(t.loc[k,0]),'빠짐',round(t.loc[k,23]-t.loc[k,0]), f"{(t.loc[k,23]-t.loc[k,0])/t.loc[k,23]*100:.1f}%")
two=t.loc[['종로·을지로','홍대·합정']].sum(); print('두곳 빠짐', round(two[23]-two[0]), f"{(two[23]-two[0])/two[23]*100:.1f}%", '19곳 빠짐 중', f"{(two[23]-two[0])/(s[23]-s[0])*100:.1f}%")
sat=g[g['요일']==5].groupby(['권역','시'])['인구'].mean().unstack()[H].sum(); wk=g[g['요일']<=3].groupby(['권역','시'])['인구'].mean().unstack()[H].sum()
print('토 23->0', round(sat[23]-sat[0]), '일~목(월~목) 23->0', round(wk[23]-wk[0]))
