# 서울 밤 매출은 얼마나, 어디에 쏠려 있나
# 자료: 서울시 상권분석서비스 추정매출 2025년(행정동 OA-22175, 상권 OA-15572), 4개 분기, 카드 등 결제로 추정한 100개 생활 업종 매출
# 밤: 21~24시 + 0~6시(원자료 시간대 칸 그대로), 저녁: 17~21시
# 실행: python3 -I analysis/밤매출.py <OA-22175 zip> <OA-15572 zip> service/public/data.json <출력 md>
import sys, zipfile, json, io
import pandas as pd
DZ, SZ, DJ, OUT = sys.argv[1:5]
d = json.load(open(DJ, encoding='utf-8'))
code2org = {c: k for k, v in d['org'].items() for c in v['codes']}


def read(Z):
    z = zipfile.ZipFile(Z)
    n = z.namelist()[0]
    raw = z.read(n)
    try: t = raw.decode('utf-8-sig')
    except UnicodeDecodeError: t = raw.decode('cp949')
    return pd.read_csv(io.StringIO(t), dtype=str)


A = read(DZ)
M = ['당월_매출_금액', '시간대_00~06_매출_금액', '시간대_06~11_매출_금액', '시간대_11~14_매출_금액', '시간대_14~17_매출_금액',
     '시간대_17~21_매출_금액', '시간대_21~24_매출_금액', '금요일_매출_금액', '토요일_매출_금액', '연령대_20_매출_금액', '연령대_30_매출_금액']
for c in M: A[c] = pd.to_numeric(A[c], errors='coerce').fillna(0)
A['밤'] = A['시간대_21~24_매출_금액'] + A['시간대_00~06_매출_금액']
A['저녁'] = A['시간대_17~21_매출_금액']
L = []
q = sorted(A['기준_년분기_코드'].unique())
L.append(f'# 서울 밤 매출 (상권분석서비스 추정매출 2025년 {len(q)}개 분기 {q[0]}~{q[-1]}, 100개 생활 업종)\n')
tot = A['당월_매출_금액'].sum(); night = A['밤'].sum(); eve = A['저녁'].sum()
L.append(f'- 4개 분기 「당월_매출_금액」 합: {tot/1e12:,.1f}조 원, 그중 밤(21~06시) {night/1e12:,.2f}조 원({night/tot*100:.1f}%), 저녁(17~21시) {eve/1e12:,.2f}조 원({eve/tot*100:.1f}%)')
L.append(f'- 분기별 밤 매출: ' + ' / '.join(f"{k} {v/1e12:,.2f}조" for k, v in A.groupby('기준_년분기_코드')['밤'].sum().items()))
L.append(f'- 밤 매출 중 0~6시: {A["시간대_00~06_매출_금액"].sum()/night*100:.1f}%, 21~24시: {A["시간대_21~24_매출_금액"].sum()/night*100:.1f}%')
# 동별 쏠림
byd = A.groupby('행정동_코드')[['밤', '당월_매출_금액', '저녁']].sum()
byd['밤비중'] = byd['밤'] / byd['당월_매출_금액']
top = byd['밤'].sort_values(ascending=False)
L.append(f'\n## 동별 쏠림 ({len(byd)}개 동)\n')
for k in (5, 10, 20, 43):
    L.append(f'- 밤 매출 상위 {k}개 동에 {top.head(k).sum()/night*100:.1f}% (하루 전체 매출 상위 {k}개 동 비율은 {byd["당월_매출_금액"].sort_values(ascending=False).head(k).sum()/tot*100:.1f}%)')
org = byd[byd.index.isin(code2org)]
L.append(f'- 번화가 19개 동(시연판 묶음 10곳)에 밤 매출 {org["밤"].sum()/night*100:.1f}%, 하루 전체 매출 {org["당월_매출_금액"].sum()/tot*100:.1f}%')
half = (top.cumsum() / night <= 0.5).sum() + 1
L.append(f'- 서울 밤 매출 절반이 {half}개 동({half/len(byd)*100:.1f}%)에서 나옴')
nm = A.drop_duplicates('행정동_코드').set_index('행정동_코드')['행정동_코드_명']
L.append('\n| 순위 | 동 | 밤 매출(4분기 합) | 서울 밤 중 | 그 동 매출 중 밤 | 번화가 묶음 |')
L.append('|---|---|---|---|---|---|')
for i, (c, v) in enumerate(top.head(15).items(), 1):
    L.append(f'| {i} | {nm[c]} | {v/1e8:,.0f}억 원 | {v/night*100:.1f}% | {byd.loc[c, "밤비중"]*100:.0f}% | {code2org.get(c, "")} |')
# 업종
L.append('\n## 업종별 밤 매출(상위 10)\n')
bu = A.groupby('서비스_업종_코드_명')[['밤', '당월_매출_금액']].sum()
bu['밤비중'] = bu['밤'] / bu['당월_매출_금액']
L.append('| 업종 | 밤 매출 | 서울 밤 중 | 그 업종 매출 중 밤 |')
L.append('|---|---|---|---|')
for k, r in bu.sort_values('밤', ascending=False).head(10).iterrows():
    L.append(f'| {k} | {r["밤"]/1e12:,.2f}조 원 | {r["밤"]/night*100:.1f}% | {r["밤비중"]*100:.0f}% |')
# 상권 구분
B = read(SZ)
for c in M: B[c] = pd.to_numeric(B[c], errors='coerce').fillna(0)
B['밤'] = B['시간대_21~24_매출_금액'] + B['시간대_00~06_매출_금액']
L.append('\n## 상권 구분별(상권 자료 OA-15572)\n')
g = B.groupby('상권_구분_코드_명').agg(상권수=('상권_코드', 'nunique'), 밤=('밤', 'sum'), 전체=('당월_매출_금액', 'sum'))
g['밤비중'] = g['밤'] / g['전체']; g['상권당밤'] = g['밤'] / g['상권수']
bt = B['밤'].sum()
L.append('| 구분 | 상권 수 | 밤 매출 | 상권 전체 밤 중 | 그 구분 매출 중 밤 | 상권 하나당 밤 매출 |')
L.append('|---|---|---|---|---|---|')
for k, r in g.sort_values('밤', ascending=False).iterrows():
    L.append(f'| {k} | {r["상권수"]:,} | {r["밤"]/1e12:,.2f}조 원 | {r["밤"]/bt*100:.1f}% | {r["밤비중"]*100:.1f}% | {r["상권당밤"]/1e8:,.1f}억 원 |')
# 골목상권 안 쏠림
gs = B[B['상권_구분_코드_명'] == '골목상권'].groupby('상권_코드')['밤'].sum().sort_values(ascending=False)
L.append(f'\n- 골목상권 {len(gs):,}곳 중 밤 매출 상위 10%({len(gs)//10}곳)가 골목상권 밤 매출의 {gs.head(len(gs)//10).sum()/gs.sum()*100:.1f}%, 하위 절반은 {gs.tail(len(gs)//2).sum()/gs.sum()*100:.1f}%')
ds = B[B['상권_구분_코드_명'] == '발달상권'].groupby('상권_코드')['밤'].sum()
L.append(f'- 상권 하나 밤 매출 가운데값: 발달상권 {ds.median()/1e8:,.1f}억 원, 골목상권 {gs.median()/1e8:,.1f}억 원 ({ds.median()/max(gs.median(),1):.0f}배)')
# 금·토 밤 비율은 요일×시간 교차가 없어 못 셈
L.append('\n- 참고: 원자료는 요일과 시간대가 따로 있고 「금요일 밤」 같은 교차 값은 없음')
open(OUT, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L))
