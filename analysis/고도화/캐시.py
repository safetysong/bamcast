# 고도화 시험용 자료 캐시: 생활인구(OA-23016) 14개월 zip을 한 번만 읽어 pickle로 둠
# 모든 동은 시간별 합계만, 번화가 19개 동은 나이·성별 묶음(20대, 30대, 20~34세 여성)도 함께
# 실행: python3 -I analysis/고도화/캐시.py <zip 폴더> <data.json> <출력 pkl>
import sys, os, glob, zipfile, json, io
import numpy as np, pandas as pd
ZD, DJ, OUT = sys.argv[1:4]
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}
allp, agep = [], []
for Z in sorted(glob.glob(os.path.join(ZD, '*.zip'))):
    z = zipfile.ZipFile(Z)
    for nm in z.namelist():
        raw = z.read(nm)
        try: txt = raw.decode('cp949')
        except UnicodeDecodeError: txt = raw.decode('utf-8-sig')
        d = pd.read_csv(io.StringIO(txt.replace(';', ',')), dtype={'일자': str, '시간': str, '행정동코드': str})
        d.columns = [c.strip().replace('"', '') for c in d.columns]
        d['행정동코드'] = d['행정동코드'].str.strip()
        d['시'] = d['시간'].astype(int)
        for c in d.columns[3:-1]: d[c] = pd.to_numeric(d[c], errors='coerce')
        allp.append(d[['일자', '시', '행정동코드', '생활인구합계']].copy())
        s = d[d['행정동코드'].isin(code2org)].copy()
        s['20대'] = s[[c for c in s.columns if ('20~24' in c or '25~29' in c)]].sum(axis=1)
        s['30대'] = s[[c for c in s.columns if ('30~34' in c or '35~39' in c)]].sum(axis=1)
        s['여20_34'] = s[['여자 20~24세', '여자 25~29세', '여자 30~34세']].sum(axis=1)
        s['10대후반'] = s[['남자 15~19세', '여자 15~19세']].sum(axis=1)
        s['40_50대'] = s[[c for c in s.columns if any(k in c for k in ('40~44', '45~49', '50~54', '55~59'))]].sum(axis=1)
        agep.append(s[['일자', '시', '행정동코드', '생활인구합계', '20대', '30대', '여20_34', '10대후반', '40_50대']].copy())
        print(nm, len(d), flush=True)
A = pd.concat(allp, ignore_index=True); G = pd.concat(agep, ignore_index=True)
for X in (A, G):
    X['날'] = pd.to_datetime(X['일자'], format='%Y%m%d'); X.drop(columns='일자', inplace=True)
pd.to_pickle({'all': A, 'age': G, 'code2org': code2org}, OUT)
print('끝', len(A), len(G))
