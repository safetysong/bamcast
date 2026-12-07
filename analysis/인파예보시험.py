# 밤 예보 엔진 시험 ①: 번화가 19개 동의 밤 시간(18시~새벽 3시) 1시간 인파를 처음 보는 밤에 얼마나 맞히나
# 자료: 행정동 생활인구 OA-23016(서울특별시·KT) 여러 달, 날씨 Open-Meteo 시간별
# 비교: 「지난주 같은 요일 그대로」, 「지난 4주 같은 요일 가운데값」 vs 학습 모델(그래디언트 부스팅, 요일·시각·공휴일·명절·날씨·지난 같은 요일 값)
# 시험: 마지막 TEST_WEEKS주(기본 8주), 주마다 그 앞 밤들로만 다시 배움(미래 자료 안 씀), 공개 자료가 늦게 올라와 「어제」 값은 기본으로 안 씀
# 실행: [TEST_WEEKS=16] [SIX=1] python3 -I analysis/인파예보시험.py <OA-23016 zip 폴더> service/public/data.json <weather.json> <출력 csv>
# SIX=1: 저녁 6시 실제 인구를 보고 19시~새벽 3시를 예보(운영 때 6시 값은 실시간 도시데이터·통신 자료로 받음)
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
if os.environ.get('SIX', '0') == '1':
    F.append('오늘18시비')
    df = df[df['시'] != 18]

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
R['오차_모델'] = (R['예보'] - R['인구']).abs() / R['인구']
R['오차_지난주'] = (R['지난주'] - R['인구']).abs() / R['인구']
R['오차_가운데4'] = (R['가운데4'] - R['인구']).abs() / R['인구']
R['연휴무렵'] = (R['명절'] + R['평일쉼앞'] + R['지난주쉼']) > 0
# 붐빔 판정: 그 동·시각의 바로 앞 8밤(8일) 평균보다 10% 넘게 많으면 「붐빔」, 예보가 그 판정을 맞혔나
base = P.rolling(8, min_periods=4).mean().shift(1).stack(['동', '시'], future_stack=True).rename('평소').reset_index()
R = R.merge(base, on=['밤', '동', '시'], how='left')
R['실제붐빔'] = R['인구'] > R['평소'] * 1.1
R['모델붐빔'] = R['예보'] > R['평소'] * 1.1
R['지난주붐빔'] = R['지난주'] > R['평소'] * 1.1
R['가운데4붐빔'] = R['가운데4'] > R['평소'] * 1.1
tp = lambda a, b: (R[a] & R[b]).sum() / max(R[b].sum(), 1)
# 엄격한 붐빔(12/07 기획안에 쓰는 기준): 같은 동·시각의 같은 요일 지난 4주 평균보다 10% 넘게 많을 때(앞 8일 평균은 금요일이 늘 붐빔으로 잡혀 쉬움)
R['같은요일평소'] = R[['지난주', '2주전', '3주전', '4주전']].mean(axis=1)
for c, v in [('실제붐빔2', '인구'), ('모델붐빔2', '예보'), ('지난주붐빔2', '지난주')]:
    R[c] = R[v] > R['같은요일평소'] * 1.1
print(f"시험 {R['밤'].nunique()}밤 × {R['동'].nunique()}동 × {R['시'].nunique()}시각 = {len(R)}칸")
for nm, sub in [('모든 밤', R), ('보통 밤', R[~R['연휴무렵']]), ('연휴 무렵 밤', R[R['연휴무렵']])]:
    print(f"[{nm} {sub['밤'].nunique()}밤] 1시간 인파 평균 오차: 지난주 그대로 {sub['오차_지난주'].mean()*100:.1f}%, 4주 가운데값 {sub['오차_가운데4'].mean()*100:.1f}%, 학습 모델 {sub['오차_모델'].mean()*100:.1f}%")
print(f"오차 5% 넘는 칸: 지난주 {(R['오차_지난주']>0.05).mean()*100:.1f}%, 모델 {(R['오차_모델']>0.05).mean()*100:.1f}%")
print(f"실제 붐빈 칸 {R['실제붐빔'].sum()}개 중 미리 맞힘: 지난주 {tp('지난주붐빔','실제붐빔')*100:.0f}%, 4주 가운데값 {tp('가운데4붐빔','실제붐빔')*100:.0f}%, 모델 {tp('모델붐빔','실제붐빔')*100:.0f}%")
print(f"붐빔 예보가 맞은 비율: 지난주 {tp('실제붐빔','지난주붐빔')*100:.0f}%, 4주 가운데값 {tp('실제붐빔','가운데4붐빔')*100:.0f}%, 모델 {tp('실제붐빔','모델붐빔')*100:.0f}%")
print(f"[같은 요일 기준] 실제 붐빈 칸 {R['실제붐빔2'].sum()}개 중 미리 맞힘: 지난주 {tp('지난주붐빔2','실제붐빔2')*100:.0f}%, 모델 {tp('모델붐빔2','실제붐빔2')*100:.0f}%, 붐빔 예보가 맞은 비율: 지난주 {tp('실제붐빔2','지난주붐빔2')*100:.0f}%, 모델 {tp('실제붐빔2','모델붐빔2')*100:.0f}%")
by = R.groupby(R['밤'].dt.dayofweek)[['오차_지난주', '오차_가운데4', '오차_모델']].mean().mul(100).round(1)
print('요일별(0=월 … 4=금, 5=토):'); print(by.to_string())
R.to_csv(OUT, index=False, encoding='utf-8-sig')
