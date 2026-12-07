# 밤 예보 엔진 시험 ⑪(PAY=1이면 월급날 뒤 날수도 더함, 결과8과 같은 정의): 시험 ⑩(매시간 1시간 앞)에 결과8의 「큰 행사 달력」(손으로 만든 9줄, 그대로)만 더함, 12/07 기획자 지시
# 원본 ⑩: 매시간 다시 예보(12/07 기획자 지시), 원본 인파예보시험.py는 그대로 둠
# 원본(SIX=1)은 저녁 6시 실제 인구 한 번만 보고 19시~새벽 3시를 예보, 여기서는 매시 정각에 그 시각까지의 실제 인구를 보고 남은 시간을 다시 예보
#   예보 낸 시각 t(18~2시)와 맞힐 시각 h(t보다 뒤) 짝마다 한 줄, 변수 = 원본 변수 + 오늘18시비 + 최근시비(t시 실제 ÷ t시 지난 4주 가운데값) + 몇시간앞(h-t)
#   운영 때 t시 실제 인구는 서울시 실시간 도시데이터·통신사 실시간 유동인구로 받음(시험은 생활인구 실제값으로 대신함)
# 채점: 맞힐 시각마다 「가장 최근에 낸 예보」(1시간 앞)와 「저녁 6시 예보」를 같은 칸에서 견줌, 붐빔 기준은 원본과 같음(같은 요일 지난 4주 평균 × 1.1)
# 실행: TEST_WEEKS=16 OMP_NUM_THREADS=2 python3 -I -u analysis/인파예보_매시간.py <OA-23016 zip 폴더> service/public/data.json <weather.json> <출력 csv>
import sys, os, glob, zipfile, json, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
ZD, DJ, WJ, OUT = sys.argv[1:5]
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}
HOURS = [18, 19, 20, 21, 22, 23, 0, 1, 2, 3]

parts = []
for Z in sorted(glob.glob(os.path.join(ZD, '*.zip'))):
    z = zipfile.ZipFile(Z)
    for nm in z.namelist():
        raw = z.read(nm)
        try: txt = raw.decode('cp949')
        except UnicodeDecodeError: txt = raw.decode('utf-8-sig')
        rows = [ln.replace('"', '').replace(';', ',').split(',')[:4] for ln in txt.splitlines()[1:] if ln.strip()]
        d = pd.DataFrame(rows, columns=['일자', '시간', '동', '인구']); d['동'] = d['동'].str.strip()
        parts.append(d[d['동'].isin(code2org)])
p = pd.concat(parts, ignore_index=True)
p['인구'] = pd.to_numeric(p['인구'], errors='coerce'); p['시'] = p['시간'].astype(int)
p = p[p['시'].isin(HOURS)]
p['날'] = pd.to_datetime(p['일자'], format='%Y%m%d')
p['밤'] = p['날'] - pd.to_timedelta((p['시'] < 6).astype(int), unit='D')
p = p.groupby(['밤', '동', '시'], as_index=False)['인구'].sum()
nights = sorted(p['밤'].unique())
# 밤마다 18~3시가 다 있는 밤만(달 경계에서 반쪽 밤 빼기)
full = p.groupby('밤')['시'].nunique(); nights = [n for n in nights if full[n] == len(HOURS)]
p = p[p['밤'].isin(nights)]
print('밤', len(nights), str(nights[0])[:10], '~', str(nights[-1])[:10], '동', p['동'].nunique())

HOL = {dt.date(*x) for x in [(2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
# 명절(설·추석) 쉬는 날
MJ = {dt.date(*x) for x in [(2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18),
    (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
w = json.load(open(WJ))['hourly']
W = pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')

P = p.pivot_table(index='밤', columns=['동', '시'], values='인구').sort_index()
df = p.copy()
df['요일'] = df['밤'].dt.dayofweek
df['다음날쉼'] = df['밤'].map(lambda n: int((n + pd.Timedelta(days=1)).date() in HOL or (n + pd.Timedelta(days=1)).dayofweek >= 5))
df['오늘쉼'] = df['밤'].map(lambda n: int(n.date() in HOL or n.dayofweek >= 5))
# 평일인데 쉬는 날이 끼었는지(지난주 값이 연휴 탓에 튀었는지 모델이 알게)
평일쉼 = lambda d: int(d in HOL and d.weekday() < 5)
명절 = lambda n: int(any((n + pd.Timedelta(days=k)).date() in MJ for k in (0, 1)))
df['명절'] = df['밤'].map(명절)
df['평일쉼앞'] = df['밤'].map(lambda n: 평일쉼((n + pd.Timedelta(days=1)).date()) or 평일쉼(n.date()))
df['지난주쉼'] = df['밤'].map(lambda n: 평일쉼((n - pd.Timedelta(days=6)).date()) or 평일쉼((n - pd.Timedelta(days=7)).date()) or 명절(n - pd.Timedelta(days=7)))
ts = df['밤'] + pd.to_timedelta(df['시'] + (df['시'] < 6) * 24, unit='h')
df['비'] = W['비'].reindex(ts).values; df['기온'] = W['기온'].reindex(ts).values
def lag(k):
    s = P.shift(k).stack(['동', '시'], future_stack=True).rename('v').reset_index()
    return df.merge(s, on=['밤', '동', '시'], how='left')['v'].values
df['지난주'] = lag(7); df['2주전'] = lag(14); df['3주전'] = lag(21); df['4주전'] = lag(28)
df['어제'] = lag(1)
df['가운데4'] = df[['지난주', '2주전', '3주전', '4주전']].median(axis=1)
# 저녁 6시 실제 인구(운영 때는 실시간 도시데이터로 받음)를 평소 6시와 견준 비율, SIX=1일 때만 씀
six = df[df['시'] == 18].set_index(['밤', '동'])
df['오늘18시비'] = (six['인구'] / six['가운데4']).reindex(pd.MultiIndex.from_frame(df[['밤', '동']])).values
df['동번호'] = df['동'].astype('category').cat.codes
# 큰 행사 달력(결과8과 같은 9줄, 미리 공지되는 행사만, 공개 보도 기준): 핼러윈 주말 이태원·홍대, 서울세계불꽃축제 홍대·합정
HAND = [('2025-10-31', '이태원'), ('2025-10-31', '홍대·합정'), ('2025-11-01', '이태원'), ('2025-11-01', '홍대·합정'),
        ('2026-10-30', '이태원'), ('2026-10-30', '홍대·합정'), ('2026-10-31', '이태원'), ('2026-10-31', '홍대·합정'), ('2026-09-05', '홍대·합정')]
hs = {(pd.Timestamp(a), b) for a, b in HAND}
df['권역'] = df['동'].map(code2org)
df['큰행사'] = [int((n, a) in hs) for n, a in zip(df['밤'], df['권역'])]
df['지난주큰행사'] = [int((n - pd.Timedelta(days=7), a) in hs) for n, a in zip(df['밤'], df['권역'])]
def since25(n):
    d = n.date()
    return d.day - 25 if d.day >= 25 else (d - (d.replace(day=1) - dt.timedelta(days=1)).replace(day=25)).days
df['월급뒤날수'] = df['밤'].map(since25)
df = df.dropna(subset=['지난주', '4주전'])
F = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '어제', '가운데4']
for c in ['지난주', '2주전', '3주전', '4주전', '어제']:
    df[c + '비'] = df[c] / df['가운데4']
F += ['지난주비', '2주전비', '3주전비', '4주전비', '어제비']
# 공개 자료는 며칠 늦게 올라오므로 「어제」 값은 빼고 재는 것이 기본(NO_YESTERDAY=0이면 넣음)
if os.environ.get('NO_YESTERDAY', '1') == '1':
    F = [f for f in F if not f.startswith('어제')]
# 목표는 지난 4주 가운데값 대비 비율(동마다 크기가 달라서)
df['y'] = df['인구'] / df['가운데4']
# 매시간 예보: (예보 낸 시각 t, 맞힐 시각 h) 짝으로 늘림
ORD = {h: i for i, h in enumerate(HOURS)}
df['순서'] = df['시'].map(ORD)
anc = df[['밤', '동', '순서', '인구', '가운데4']].rename(columns={'순서': 't순서'})
anc['최근시비'] = anc['인구'] / anc['가운데4']
anc = anc[['밤', '동', 't순서', '최근시비']]
df = df.merge(anc, on=['밤', '동'])
df = df[df['t순서'] < df['순서']].copy()
df['몇시간앞'] = df['순서'] - df['t순서']
F += ['오늘18시비', '최근시비', '몇시간앞', '큰행사', '지난주큰행사'] + (['월급뒤날수'] if os.environ.get('PAY') == '1' else [])
if os.environ.get('NOHAND') == '1': F = [f for f in F if f not in ('큰행사', '지난주큰행사')]

TW = int(os.environ.get("TEST_WEEKS", "8"))
test_n = nights[-TW * 7:]
res = []
for wk in range(TW):
    tn = test_n[wk * 7:(wk + 1) * 7]
    tr = df[df['밤'] < tn[0]]
    te = df[df['밤'].isin(tn)].copy()
    m = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, categorical_features=[0], random_state=0)
    m.fit(tr[F], tr['y'])
    te['예보'] = m.predict(te[F]) * te['가운데4']
    res.append(te)
R = pd.concat(res)
R['같은요일평소'] = R[['지난주', '2주전', '3주전', '4주전']].mean(axis=1)
R['실제붐빔2'] = R['인구'] > R['같은요일평소'] * 1.1
R['모델붐빔2'] = R['예보'] > R['같은요일평소'] * 1.1
R['오차'] = (R['예보'] - R['인구']).abs() / R['인구']
R.to_csv(OUT, index=False, encoding='utf-8-sig')
def sc(X):
    b = X['실제붐빔2']; f = X['모델붐빔2']
    return f"적중률 {(f&b).sum()/b.sum()*100:.1f}% 맞은비율 {(f&b).sum()/max(f.sum(),1)*100:.1f}% 평균오차 {X['오차'].mean()*100:.2f}% 10%넘게 {(X['오차']>0.1).mean()*100:.1f}% (칸 {len(X)}, 붐빈 {b.sum()})"
six_ = R[R['t순서'] == 0]; one = R[R['몇시간앞'] == 1]
print('저녁 6시 예보(원본과 같은 시점):', sc(six_))
print('매시간 갱신(1시간 앞):         ', sc(one))
for k in (2, 3): print(f'{k}시간 앞:', sc(R[R['몇시간앞'] == k]))
for h in [19, 20, 21, 22, 23, 0, 1, 2, 3]:
    print(f'{h}시  6시예보', sc(six_[six_['시'] == h])[:22], ' | 1시간앞', sc(one[one['시'] == h])[:22])
