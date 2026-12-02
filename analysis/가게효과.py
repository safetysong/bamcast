# 번화가 19곳(10권역)에서 막차 무렵 얼마나 빠져나가는지: 행정동 생활인구(OA-23016, 2026년 10월) 시간별 평균
# 실행: python3 -I analysis/가게효과.py <OA-23016 zip> service/public/data.json analysis/13_번화가_시간별_생활인구.csv
import sys, zipfile, json, pandas as pd
Z, DJ, OUT = sys.argv[1:4]
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}
z = zipfile.ZipFile(Z); parts = []
for nm in z.namelist():
    rows = [ln.replace('"', '').replace(';', ',').split(',')[:4] for ln in z.read(nm).decode('cp949').splitlines()[1:] if ln.strip()]
    d = pd.DataFrame(rows, columns=['일자', '시간', '동', '인구']); d['동'] = d['동'].str.strip()
    parts.append(d[d['동'].isin(code2org)])
p = pd.concat(parts); p['인구'] = pd.to_numeric(p['인구'], errors='coerce'); p['시'] = p['시간'].astype(int)
p['날'] = pd.to_datetime(p['일자'], format='%Y%m%d')
# 밤 기준: 0~5시는 앞날 밤에 붙임
p['밤'] = p['날'] - pd.to_timedelta((p['시'] < 6).astype(int), unit='D')
p['요일'] = p['밤'].dt.dayofweek  # 4=금요일 밤, 5=토요일 밤
p = p[(p['시'] >= 21) | (p['시'] <= 3)]
p['권역'] = p['동'].map(code2org)
g = p.groupby(['밤', '요일', '권역', '시'])['인구'].sum().reset_index()
kind = {4: '금', 5: '토'}
g['밤종류'] = g['요일'].map(lambda x: kind.get(x, '일~목'))
t = g.groupby(['밤종류', '권역', '시'])['인구'].mean().unstack('시')[[21, 22, 23, 0, 1, 2, 3]].round(0)
t.to_csv(OUT, encoding='utf-8-sig')
tot = g.groupby(['밤종류', '시'])['인구'].mean().unstack('시').groupby(level=0).sum() if False else g.groupby(['밤', '밤종류', '시'])['인구'].sum().groupby(['밤종류', '시']).mean().unstack('시')[[21, 22, 23, 0, 1, 2, 3]].round(0)
print('번화가 19곳 합계, 밤 종류별 평균 생활인구(명)'); print(tot.to_string())
for k in tot.index:
    r = tot.loc[k]
    print(f'{k}: 23시→1시 {int(r[23]-r[1]):,}명 빠짐({(r[23]-r[1])/r[23]*100:.0f}%), 0시→1시 {int(r[0]-r[1]):,}명, 23시→0시 {int(r[23]-r[0]):,}명')
print('밤 수', g.groupby('밤종류')['밤'].nunique().to_dict())
