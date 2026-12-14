# 47개월(2023.01~2026.11) 생활인구 캐시(12/14 긴 학습 시험용, 캐시.py와 같은 내용을 달마다 나눠 만든 뒤 합침)
# 달마다 따로 읽어 <출력 폴더>/달/YYYYMM.pkl 로 두므로 받는 중에도 먼저 받은 달부터 돌릴 수 있음, 이미 만든 달은 건너뜀
# 행정동 코드 점검용 숫자(달마다 동 수, 대상 동의 줄 수·날 수·저녁 8시 평균 인구)도 함께 남김
# 실행: python3 -I analysis/고도화/캐시47.py <zip 폴더> <data.json> <출력 폴더> [합치기]
#   합치기를 붙이면 달 파일을 모두 합쳐 <출력 폴더>/cache.pkl(캐시.py와 같은 'all'·'age'·'code2org'에 서울·자치구 합계 'seoul'·'gu'를 더함)과 동코드_점검.csv를 만듦
import sys, os, glob, zipfile, json, io, re
import numpy as np, pandas as pd
ZD, DJ, OD = sys.argv[1:4]
MERGE = '합치기' in sys.argv[4:]
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}
os.makedirs(os.path.join(OD, '달'), exist_ok=True)

def one_month(Z):
    ym = re.search(r'(\d{6})\.zip$', Z).group(1)
    out = os.path.join(OD, '달', ym + '.pkl')
    if os.path.exists(out): return ym, False
    z = zipfile.ZipFile(Z)
    allp, agep = [], []
    # 한 zip에 달 파일과 하루 파일이 함께 든 달이 있음(2025.11: 달 파일 + 나중에 다시 낸 11/28 파일, 캐시.py는 둘을 더해 11/28 인구가 두 배였음)
    # 그래서 파일을 만든 때 순서로 읽고, 같은 날·시·동이 겹치면 나중 파일 값만 남김
    infos = sorted(z.infolist(), key=lambda i: (i.date_time, i.filename))
    for info in infos:
        nm = info.filename
        raw = z.read(nm)
        try: txt = raw.decode('cp949')
        except UnicodeDecodeError: txt = raw.decode('utf-8-sig')
        d = pd.read_csv(io.StringIO(txt.replace(';', ',')), dtype={'일자': str, '시간': str, '행정동코드': str}, low_memory=False)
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
    A = pd.concat(allp, ignore_index=True); G = pd.concat(agep, ignore_index=True)
    n0 = len(A)
    A = A.drop_duplicates(['일자', '시', '행정동코드'], keep='last').reset_index(drop=True)
    G = G.drop_duplicates(['일자', '시', '행정동코드'], keep='last').reset_index(drop=True)
    # 점검 숫자
    days = A['일자'].nunique()
    chk = {'달': ym, '파일수': len(infos), '겹쳐뺀줄': n0 - len(A), '날수': days, '서울동수': A['행정동코드'].nunique(), '줄': len(A), '빈값': int(A['생활인구합계'].isna().sum()),
           '코드목록': sorted(A['행정동코드'].unique())}
    for c in code2org:
        x = A[A['행정동코드'] == c]
        chk[c + '_줄'] = len(x); chk[c + '_날'] = x['일자'].nunique()
        chk[c + '_20시'] = float(x.loc[x['시'] == 20, '생활인구합계'].mean()) if len(x) else np.nan
    pd.to_pickle({'all': A, 'age': G, 'chk': chk}, out)
    print(ym, len(A), len(G), days, '일', flush=True)
    return ym, True

for Z in sorted(glob.glob(os.path.join(ZD, '*.zip'))):
    try: zipfile.ZipFile(Z).testzip()
    except Exception as e: print('건너뜀(아직 받는 중이거나 깨짐)', Z, e, flush=True); continue
    one_month(Z)

if MERGE:
    fs = sorted(glob.glob(os.path.join(OD, '달', '*.pkl')))
    allp, agep, chks = [], [], []
    for f in fs:
        m = pd.read_pickle(f); allp.append(m['all']); agep.append(m['age']); chks.append(m['chk'])
    A = pd.concat(allp, ignore_index=True); G = pd.concat(agep, ignore_index=True)
    for X in (A, G):
        X['날'] = pd.to_datetime(X['일자'], format='%Y%m%d'); X.drop(columns='일자', inplace=True)
    seoul = A.groupby(['날', '시'], as_index=False)['생활인구합계'].sum()
    A['구'] = A['행정동코드'].str[:5]
    gu = A.groupby(['날', '시', '구'], as_index=False)['생활인구합계'].sum()
    A = A.drop(columns='구'); A['행정동코드'] = A['행정동코드'].astype('category')
    pd.to_pickle({'all': A, 'age': G, 'code2org': code2org, 'seoul': seoul, 'gu': gu}, os.path.join(OD, 'cache.pkl'))
    # 동 코드 점검표: 달마다 대상 동의 줄·날·저녁 8시 평균, 서울 동 수, 앞 달과 견줘 새로 생기거나 없어진 코드
    rows, prev = [], None
    for c in chks:
        cur = set(c['코드목록'])
        r = {k: v for k, v in c.items() if k != '코드목록'}
        r['새코드'] = ' '.join(sorted(cur - prev)) if prev is not None else ''
        r['없어진코드'] = ' '.join(sorted(prev - cur)) if prev is not None else ''
        rows.append(r); prev = cur
    pd.DataFrame(rows).to_csv(os.path.join(OD, '동코드_점검.csv'), index=False, encoding='utf-8-sig')
    print('합침', len(fs), '달', len(A), len(G), G['날'].min().date(), '~', G['날'].max().date(), flush=True)
