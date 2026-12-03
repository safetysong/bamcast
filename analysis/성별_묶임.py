# 성별까지 나눈 묶임 비율(추정): 경형·소형·중형 택시 합승은 같은 성별끼리만 되므로
#   묶음칸(밤·출발권역·출발시각·도착구)마다 신청을 남녀로 나눠 3명씩, 또는 2~3명씩 묶는다(참여율 5·10·20%).
#   금요일 참여 10%에 못 묶인 신청은 도착지별로 따로 셈(귀가 실패 지도 예시).
#   시범(홍대·합정, 강남역 두 권역)만 따로 참여율 5~30%로 셈(17번 파일, 시범 목표 근거).
#   이동 자료(OA-22300)에는 성별이 없어서, 출발동의 같은 시각 생활인구(OA-23016) 15~59세 남녀 비율로 나눔(추정).
# 실행: python3 -I 성별_묶임.py <미리모아태우기_묶음분석.py> <night_data2 폴더> <결과폴더> <OA-23016 zip>
import sys, os, math, zipfile, io
import pandas as pd
SRC, RAW2, OUT, POPZ = sys.argv[1:5]
src = open(SRC, encoding='utf-8').read()
cut = src.index('rows = []; tops = []')
sys.argv = ['x', RAW2, '', OUT]
__file__ = os.path.abspath(SRC)
exec(src[:cut])

# 1) 출발동·날짜·시각별 여자 비율(15~59세)
zf = zipfile.ZipFile(POPZ)
ages = ['15~19세','20~24세','25~29세','30~34세','35~39세','40~44세','45~49세','50~54세','55~59세']
need = set(A['o_admdong_cd'])
fr = []
for ymd in NIGHTS:
    name = f'250_LOCAL_RESD_ADMDONG_{ymd}.csv'
    if name not in zf.namelist(): continue
    f = io.TextIOWrapper(zf.open(name), encoding='cp949')
    cols = [c.strip().strip('"') for c in f.readline().split(',')]   # 머리줄은 쉼표, 본문은 세미콜론
    p = pd.read_csv(f, dtype=str, sep=';', header=None, names=cols)
    p['행정동코드'] = p['행정동코드'].str.strip()
    p = p[p['시간'].isin(MAIN_HOURS) & p['행정동코드'].isin(need)]
    m = sum(p[f'남자 {a}'].astype(float) for a in ages); w = sum(p[f'여자 {a}'].astype(float) for a in ages)
    fr.append(pd.DataFrame({'날짜': ymd, 'st_time_cd': p['시간'], 'o_admdong_cd': p['행정동코드'], '여비율': (w / (m + w)).values}))
F = pd.concat(fr)
print('여자 비율(15~59세, 번화가 출발동, 0~3시):', round(F[F['o_admdong_cd'].isin(ORIGIN)]['여비율'].mean(), 3))

A['권역'] = A['o_admdong_cd']
rows = []
for name, D in [('번화가', H), ('서울전체 출발동', A)]:
    M = D[D['st_time_cd'].isin(MAIN_HOURS) & (D['move_purpose'] == '3') & (D['move_dist'] >= 5000)]
    M = M.merge(F, on=['날짜', 'st_time_cd', 'o_admdong_cd'], how='left')
    M['여비율'] = M['여비율'].fillna(0.5)
    M['여'] = M['cnt'] * M['여비율']; M['남'] = M['cnt'] - M['여']
    g0 = M.groupby(['밤', '권역', 'st_time_cd', '도착구'])[['cnt', '여', '남']].sum().reset_index()
    for night, g in g0.groupby('밤', sort=False):
        for r in [0.05, 0.10, 0.20]:
            n = g['cnt'] * r
            any_ = sum(math.floor(x / 3) * 3 for x in n)
            sex = sum(math.floor(x * r / 3) * 3 for x in g['여']) + sum(math.floor(x * r / 3) * 3 for x in g['남'])
            # 2~3명 묶음 허용: 같은 성별 칸에 2명 이상이면 모두 태움(2명·3명 차로 나눔), 줄어드는 운행 = 태운 사람 - 차 수
            def two3(x):
                k = math.floor(x); return (k, math.ceil(k / 3)) if k >= 2 else (0, 0)
            t = [two3(x * r) for x in list(g['여']) + list(g['남'])]
            sex23 = sum(a for a, b in t); cars23 = sum(b for a, b in t)
            rows.append({'묶임_같은성별2to3명': sex23, '비율_같은성별2to3명': round(sex23 / n.sum() * 100, 1),
                         '줄어든운행_3명같은성별': sex - sex // 3, '줄어든운행_2to3명': sex23 - cars23,
                         '출발': name, '밤': night, '참여율': f'{int(r*100)}%', '귀가5km이상': round(g['cnt'].sum()),
                         '신청': round(n.sum()), '묶임_성별안나눔': any_, '비율_안나눔': round(any_ / n.sum() * 100, 1),
                         '묶임_같은성별': sex, '비율_같은성별': round(sex / n.sum() * 100, 1)})
        if name == '번화가' and night.startswith('금요일 밤(') :
            # 서울시에 드릴 귀가 실패 지도 예시: 참여 10%, 같은 성별 2~3명으로도 못 묶인 신청을 도착지별로
            r = 0.10
            g = g.assign(못묶임=[sum((x * r) - (math.floor(x * r) if math.floor(x * r) >= 2 else 0) for x in (a, b))
                              for a, b in zip(g['여'], g['남'])])
            fail = g.groupby('도착구')['못묶임'].sum().sort_values(ascending=False)
            fail.round(1).to_csv(f'{OUT}/16_못묶인신청_도착지_금요일10.csv', encoding='utf-8-sig')
# 시범 권역만: 홍대·합정, 강남역(잠실 구장은 경기 날만이라 이 자료로 못 셈)
PILOT = ['홍대·합정', '강남역']
P = H[H['권역'].isin(PILOT) & H['st_time_cd'].isin(MAIN_HOURS) & (H['move_purpose'] == '3') & (H['move_dist'] >= 5000)]
P = P.merge(F, on=['날짜', 'st_time_cd', 'o_admdong_cd'], how='left')
P['여비율'] = P['여비율'].fillna(0.5)
P['여'] = P['cnt'] * P['여비율']; P['남'] = P['cnt'] - P['여']
gp = P.groupby(['밤', '권역', 'st_time_cd', '도착구'])[['cnt', '여', '남']].sum().reset_index()
prow = []
for night, g in gp.groupby('밤', sort=False):
    for r in [0.05, 0.10, 0.15, 0.20, 0.30]:
        ks = [math.floor(x * r) for x in list(g['여']) + list(g['남'])]
        got = sum(k for k in ks if k >= 2)
        prow.append({'밤': night, '참여율': f'{int(r*100)}%', '귀가5km이상': round(g['cnt'].sum()),
                     '신청': round(g['cnt'].sum() * r), '묶임_같은성별2to3명': got,
                     '비율': round(got / (g['cnt'].sum() * r) * 100, 1)})
PR = pd.DataFrame(prow)
PR.to_csv(f'{OUT}/17_시범권역_묶임_참여율별.csv', index=False, encoding='utf-8-sig')
print(PR.to_string(index=False))
R = pd.DataFrame(rows)
R.to_csv(f'{OUT}/15_성별_묶임_참여율별.csv', index=False, encoding='utf-8-sig')
print(R.to_string(index=False))
