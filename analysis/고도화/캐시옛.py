# 옛 방식 생활인구(OA-14991, 행정동 단위 서울 생활인구(내국인), 2017.01~2026.07) 달 캐시(12/15)
# 반년 zip(그 안에 달 csv 6개)과 달 zip을 모두 읽어 <출력 폴더>/달/YYYYMM.pkl 로 둠, 캐시47.py의 달 파일과 같은 모양('all'·'age'·'chk')
# 옛 칸 이름(총생활인구수, 남자20세부터24세생활인구수 …)을 새 칸 이름(생활인구합계, 20대 …)으로 바꿔 둠
# 실행: python3 -I analysis/고도화/캐시옛.py <zip 폴더> <data.json> <출력 폴더> [지우기]
#   지우기를 붙이면 다 읽은 zip은 지움(자리 아끼기)
import sys, os, glob, zipfile, json, io, csv, re
import numpy as np, pandas as pd
ZD, DJ, OD = sys.argv[1:4]
DEL = '지우기' in sys.argv[4:]
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}
os.makedirs(os.path.join(OD, '달'), exist_ok=True)


def age_cols(cols, keys, sex=('남자', '여자')):
    return [c for c in cols if any(c.startswith(s) for s in sex) and any(k in c for k in keys)]


def read1(raw):
    try: txt = raw.decode('utf-8-sig')
    except UnicodeDecodeError: txt = raw.decode('cp949')
    # 같은 파일 안에서도 줄 끝 빈 칸 수가 중간에 바뀜(2018-11: 32칸 → 38칸), 머리 칸 수만큼만 읽음
    head = next(csv.reader(io.StringIO(txt.split('\n', 1)[0])))
    head = [re.sub(r'^[^0-9A-Za-z가-힣]+', '', c.strip().replace('"', '')) for c in head]  # 2025-09 파일은 맨 앞에 「?」가 붙음
    head = [c for c in head if c]
    n = len(head)
    K = max(l.count(',') for l in txt.split('\n')) + 1  # 값 안에 쉼표 없음(숫자·코드뿐)
    d = pd.read_csv(io.StringIO(txt), dtype=str, low_memory=False, header=None, skiprows=1,
                    names=list(range(max(n, K))), usecols=list(range(n)), index_col=False)
    d.columns = head
    for c in head[:3]:  # 기준일ID·시간대구분·행정동코드: 2018-11 한 줄은 따옴표가 값 안에 남음(「20181130"」)
        d[c] = d[c].str.replace('"', '', regex=False).str.strip()
    return d


def one_csv(raws, ym):
    out = os.path.join(OD, '달', ym + '.pkl')
    if os.path.exists(out): return False
    nfiles = len(raws)
    d = pd.concat([read1(r) for r in raws], ignore_index=True)
    d = d.rename(columns={'기준일ID': '일자', '총생활인구수': '생활인구합계'})
    d['행정동코드'] = d['행정동코드'].str.strip()
    d['시'] = d['시간대구분'].astype(int)
    num = [c for c in d.columns if c.endswith('생활인구수') or c == '생활인구합계']
    for c in num: d[c] = pd.to_numeric(d[c], errors='coerce')
    n0 = len(d)
    d = d.drop_duplicates(['일자', '시', '행정동코드'], keep='last').reset_index(drop=True)
    A = d[['일자', '시', '행정동코드', '생활인구합계']].copy()
    s = d[d['행정동코드'].isin(code2org)].copy()
    cols = list(s.columns)
    s['20대'] = s[age_cols(cols, ('20세부터24세', '25세부터29세'))].sum(axis=1)
    s['30대'] = s[age_cols(cols, ('30세부터34세', '35세부터39세'))].sum(axis=1)
    s['여20_34'] = s[age_cols(cols, ('20세부터24세', '25세부터29세', '30세부터34세'), ('여자',))].sum(axis=1)
    s['10대후반'] = s[age_cols(cols, ('15세부터19세',))].sum(axis=1)
    s['40_50대'] = s[age_cols(cols, ('40세부터44세', '45세부터49세', '50세부터54세', '55세부터59세'))].sum(axis=1)
    G = s[['일자', '시', '행정동코드', '생활인구합계', '20대', '30대', '여20_34', '10대후반', '40_50대']].copy()
    days = A['일자'].nunique()
    chk = {'달': ym, '파일수': nfiles, '겹쳐뺀줄': n0 - len(d), '날수': days, '서울동수': A['행정동코드'].nunique(), '줄': len(A),
           '빈값': int(A['생활인구합계'].isna().sum()), '코드목록': sorted(A['행정동코드'].unique())}
    for c in code2org:
        x = A[A['행정동코드'] == c]
        chk[c + '_줄'] = len(x); chk[c + '_날'] = x['일자'].nunique()
        chk[c + '_20시'] = float(x.loc[x['시'] == 20, '생활인구합계'].mean()) if len(x) else np.nan
    pd.to_pickle({'all': A, 'age': G, 'chk': chk}, out)
    print(ym, len(A), len(G), days, '일', '대상동', G['행정동코드'].nunique(), flush=True)
    return True


def walk(z, depth=0):
    # zip 안에 csv 또는 zip이 들어 있음, 같은 달 csv가 여럿이면(하루 파일 등) 합쳐 읽음
    bym = {}
    for info in sorted(z.infolist(), key=lambda i: (i.date_time, i.filename)):
        nm = info.filename
        low = nm.lower()
        if low.endswith('.zip') and depth < 2:
            walk(zipfile.ZipFile(io.BytesIO(z.read(nm))), depth + 1)
        elif low.endswith('.csv'):
            digits = ''.join(ch for ch in os.path.basename(nm) if ch.isdigit())
            ym = digits[:6]
            if len(ym) != 6 or not ym.startswith('20'):
                print('달을 모름, 건너뜀', nm, flush=True); continue
            bym.setdefault(ym, []).append(nm)
    for ym, nms in sorted(bym.items()):
        if os.path.exists(os.path.join(OD, '달', ym + '.pkl')): continue
        try:
            one_csv([z.read(n) for n in nms], ym)
        except Exception as e:
            global BAD
            BAD += 1
            print('실패한 달', ym, type(e).__name__, str(e)[:200], flush=True)


BAD = 0
for Z in sorted(glob.glob(os.path.join(ZD, '*.zip'))):
    try:
        z = zipfile.ZipFile(Z)
    except Exception as e:
        print('건너뜀(깨짐)', Z, e, flush=True); continue
    b0 = BAD
    walk(z)
    if DEL and BAD == b0:
        os.remove(Z); print('지움', Z, flush=True)
