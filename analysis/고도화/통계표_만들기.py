# 서울시 화면 「일별·월별·연도별 통계」 자료(service/public/stats.json) 만들기(12/17)
# 긴 캐시(캐시옛합치기.py 출력 cache.pkl: 2017.01~2026.11, 2017~2022년은 옛 방식 OA-14991을 동·시각·주말별 비율로 새 방식 OA-23016에 맞춘 값)에서
#   발달상권 10곳(data.json org의 동 코드 합)마다 밤마다 두 값을 셈
#   밤 = 그날 19~23시 + 다음 날 0~3시(서비스 밤 시각표 19시~3시와 같음), 9시각이 다 있을 때만
#   n: 밤 평균 인구(9시각 평균), l: 늦은 밤 평균 인구(0~3시 4시각 평균), 10명 단위 정수로
# 실행: python3 -I analysis/고도화/통계표_만들기.py <cache.pkl> <data.json> <stats.json>
import sys, json, datetime as dt
import numpy as np, pandas as pd

CP, DJ, OUT = sys.argv[1:4]
D = json.load(open(DJ, encoding='utf-8'))
org = D['org']
code2org = {c: a for a, v in org.items() for c in v['codes']}
m = pd.read_pickle(CP)
A = m['all']
A = A[A['행정동코드'].astype(str).isin(code2org)].copy()
A['동네'] = A['행정동코드'].astype(str).map(code2org)
miss = sorted(set(code2org) - set(A['행정동코드'].astype(str).unique()))
assert not miss, f'캐시에 없는 동 코드: {miss}'
A = A[(A['시'] >= 19) | (A['시'] <= 3)]
A['밤'] = A['날'] - pd.to_timedelta((A['시'] <= 3).astype(int), unit='D')
G = A.groupby(['동네', '밤', '시'], as_index=False)['생활인구합계'].sum()
# 동마다 빠진 시각이 있으면 동네 합이 작게 나옴: 동 수 × 시각을 세어 다 있는 칸만
cnt = A.groupby(['동네', '밤', '시'])['행정동코드'].nunique().rename('동수').reset_index()
G = G.merge(cnt, on=['동네', '밤', '시'])
need = {a: len(v['codes']) for a, v in org.items()}
G = G[G['동수'] == G['동네'].map(need)]

first, last = pd.Timestamp('2017-01-01'), m['all']['날'].max()
days = pd.date_range(first, last, freq='D')
out = {}
for a in org:
    g = G[G['동네'] == a]
    P = g.pivot_table(index='밤', columns='시', values='생활인구합계').reindex(days)
    full = P[[19, 20, 21, 22, 23, 0, 1, 2, 3]]
    n = full.mean(axis=1).where(full.notna().all(axis=1))
    l = full[[0, 1, 2, 3]].mean(axis=1).where(full[[0, 1, 2, 3]].notna().all(axis=1))
    out[a] = {'n': [None if np.isnan(x) else int(round(x / 10)) for x in n], 'l': [None if np.isnan(x) else int(round(x / 10)) for x in l]}

# 맞춰 보기: 화면 자료(data.json 밤마다 동·시각 실제 a)와 같은 밤·같은 시각 값이 같은지
N = D['night']
chk = []
for k in ('2026-09-11', '2026-10-31', '2026-08-14'):
    if k not in N['nights']: continue
    for a in ('종로·을지로', '성수', '강남역'):
        i = N['h'].index(22)
        web = sum(N['nights'][k][c]['a'][i] for c in org[a]['codes'])
        cc = G[(G['동네'] == a) & (G['밤'] == pd.Timestamp(k)) & (G['시'] == 22)]['생활인구합계'].sum()
        chk.append((k, a, round(web), round(cc), round((cc / web - 1) * 100, 2) if web else None))
for r in chk: print('맞춰 보기 22시', r)

old = [d for d in m.get('옛표시', [])]
old_to = max(old).isoformat() if old else None
J = {'from': first.date().isoformat(), 'to': last.date().isoformat(), 'old_to': old_to, 'unit': 10, 'areas': out,
     'src': '서울 열린데이터광장 서울 생활인구(OA-23016) 행정동 단위, 2017~2022년은 옛 생활인구(OA-14991)를 동·시각마다 겹친 기간(2023.01~2026.07) 비율로 맞춘 값'}
s = json.dumps(J, ensure_ascii=False, separators=(',', ':'))
open(OUT, 'w', encoding='utf-8').write(s)
print('밤 수', len(days), '파일', OUT, len(s.encode()) // 1024, 'KB', '옛 방식 끝', old_to)
for a in org:
    x = [v for v in out[a]['n'] if v is not None]
    print(a, '빈 밤', sum(v is None for v in out[a]['n']), '평균', round(np.mean(x) * 10))
