# 밤 예보 엔진 시험 ⑧: 인파예보시험.py를 복사해 「미리 아는 변수」를 더해 보는 판(원본은 그대로 둠)
# 더하는 변수(EXTRA에 쉼표로)
#   ev   = 문화행사 정보 OA-15486: 번화가 반경 EV_R km 안에서 그 밤 열리는 단기 축제(7일 이하)·저녁 행사 수, 행사 끝 시각, 끝난 뒤 지난 시간, 지난주 같은 요일의 행사
#   hol  = 연휴 길이(내일부터 이어 쉬는 날 수), 연휴 마지막 밤
#   pay  = 월급날(25일) 뒤 지난 날수
#   wxfc = 날씨를 실제값 대신 그날 예보값(Open-Meteo 지난 예보 기록)으로
#   hand = 손으로 만든 큰 행사 달력(핼러윈 주말 이태원·홍대, 불꽃축제 합정·홍대), 공개 자료가 아니라 따로 시험
# 고르기와 확인을 나눔: 시험 16주 중 앞 8주(8.10~10.4)로 변수를 고르고, 뒤 8주(10.5~11.29)는 확인에만 씀
# 실행: [EXTRA=ev,hol] [EV_R=1.0] TEST_WEEKS=16 SIX=1 python3 -I analysis/인파예보_행사변수.py <OA-23016 zip 폴더> service/public/data.json <weather.json> <출력 csv> <OA-15486 csv(utf-8)> <예보 weather.json>
import sys, os, re, glob, zipfile, json, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
ZD, DJ, WJ, OUT = sys.argv[1:5]
EVF = sys.argv[5] if len(sys.argv) > 5 else None
WFC = sys.argv[6] if len(sys.argv) > 6 else None
EXTRA = [x for x in os.environ.get('EXTRA', '').split(',') if x]
EV_R = float(os.environ.get('EV_R', '1.0'))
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
full = p.groupby('밤')['시'].nunique(); nights = [n for n in nights if full[n] == len(HOURS)]
p = p[p['밤'].isin(nights)]
print('밤', len(nights), str(nights[0])[:10], '~', str(nights[-1])[:10], '동', p['동'].nunique(), '더한 변수', EXTRA or '없음')

HOL = {dt.date(*x) for x in [(2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
MJ = {dt.date(*x) for x in [(2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18),
    (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
def load_w(f):
    w = json.load(open(f))['hourly']
    return pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')
W = load_w(WFC) if 'wxfc' in EXTRA else load_w(WJ)

P = p.pivot_table(index='밤', columns=['동', '시'], values='인구').sort_index()
df = p.copy()
df['요일'] = df['밤'].dt.dayofweek
쉼 = lambda d: d in HOL or d.weekday() >= 5
df['다음날쉼'] = df['밤'].map(lambda n: int((n + pd.Timedelta(days=1)).date() in HOL or (n + pd.Timedelta(days=1)).dayofweek >= 5))
df['오늘쉼'] = df['밤'].map(lambda n: int(n.date() in HOL or n.dayofweek >= 5))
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
six = df[df['시'] == 18].set_index(['밤', '동'])
df['오늘18시비'] = (six['인구'] / six['가운데4']).reindex(pd.MultiIndex.from_frame(df[['밤', '동']])).values

NEWF = []
# ---- hol: 연휴 길이, 연휴 마지막 밤(내일 출근) ----
if 'hol' in EXTRA:
    def run_len(n):
        k, d = 0, (n + pd.Timedelta(days=1)).date()
        while 쉼(d) and k < 10: k += 1; d += dt.timedelta(days=1)
        return k
    df['연휴길이'] = df['밤'].map(run_len)
    df['연휴마지막'] = df['밤'].map(lambda n: int(쉼(n.date()) and not 쉼((n + pd.Timedelta(days=1)).date())))
    NEWF += ['연휴길이', '연휴마지막']
# ---- pay: 월급날(25일) 뒤 지난 날수 ----
if 'pay' in EXTRA:
    def since25(n):
        d = n.date()
        return d.day - 25 if d.day >= 25 else (d - (d.replace(day=1) - dt.timedelta(days=1)).replace(day=25)).days
    df['월급뒤날수'] = df['밤'].map(since25)
    NEWF += ['월급뒤날수']
# ---- ev: 문화행사 정보 OA-15486 ----
# 번화가 대표 지점(역 좌표, 손으로 적은 근삿값 WGS84)
AREA = {'잠실': (37.5133, 127.1001), '강남역': (37.4979, 127.0276), '신림': (37.4842, 126.9297), '종로·을지로': (37.5680, 126.9860),
        '사당': (37.4765, 126.9816), '이태원': (37.5345, 126.9946), '성수': (37.5446, 127.0557), '신촌': (37.5552, 126.9369),
        '건대입구': (37.5404, 127.0692), '홍대·합정': (37.5535, 126.9200)}
def end_hour(s):
    # 행사시간 글에서 시각을 모두 뽑아 가장 늦은 시각(시작 시각 하나뿐이면 +2시간), 못 읽으면 None
    if not isinstance(s, str): return None
    hs = []
    for m in re.finditer(r'(오후|오전)?\s*(\d{1,2})\s*(?::|시)\s*(\d{0,2})', s):
        h = int(m.group(2))
        if h > 30: continue
        if m.group(1) == '오후' and h < 12: h += 12
        hs.append(h + (int(m.group(3)) / 60 if m.group(3) else 0))
    if not hs: return None
    return max(hs) + (2 if len(hs) == 1 else 0)
if ('ev' in EXTRA or 'evinfo' in EXTRA) and EVF:
    ev = pd.read_csv(EVF)
    ev['s'] = pd.to_datetime(ev['시작일'], errors='coerce').dt.normalize(); ev['e'] = pd.to_datetime(ev['종료일'], errors='coerce').dt.normalize()
    x = pd.to_numeric(ev['경도(X좌표)'], errors='coerce'); y = pd.to_numeric(ev['위도(Y좌표)'], errors='coerce')
    sw = x < 90; ev['lon'] = np.where(sw, y, x); ev['lat'] = np.where(sw, x, y)   # 위도·경도가 뒤바뀐 줄 바로잡기
    ev['끝시'] = ev['행사시간'].map(end_hour)
    ev['축제'] = ev['분류'].fillna('').str.startswith('축제')
    ev = ev.dropna(subset=['s', 'e', 'lat', 'lon'])
    ev = ev[(ev['e'] - ev['s']).dt.days <= 6]                      # 7일 넘게 이어지는 전시·상설 행사는 평소 인구에 이미 들어 있음
    ev = ev[ev['끝시'].isna() & ev['축제'] | (ev['끝시'] >= 18)]    # 저녁까지 이어지는 행사만(시각 못 읽은 축제는 넣음)
    def km(a, b, c, d): return 6371 * 2 * np.arcsin(np.sqrt(np.sin(np.radians(c - a) / 2) ** 2 + np.cos(np.radians(a)) * np.cos(np.radians(c)) * np.sin(np.radians(d - b) / 2) ** 2))
    recs = []
    for n in nights:
        on = ev[(ev['s'] <= n) & (ev['e'] >= n)]
        for area, (la, lo) in AREA.items():
            near = on[km(la, lo, on['lat'].values, on['lon'].values) <= EV_R] if len(on) else on
            fest = near[near['축제']]
            recs.append(dict(밤=n, 권역=area, 행사수=len(near), 축제수=len(fest),
                             행사끝시=near['끝시'].max() if len(near) and near['끝시'].notna().any() else np.nan))
    E = pd.DataFrame(recs)
    df['권역'] = df['동'].map(code2org)
    df = df.merge(E, on=['밤', '권역'], how='left')
    E7 = E.assign(밤=E['밤'] + pd.Timedelta(days=7)).rename(columns={'행사수': '지난주행사수', '축제수': '지난주축제수', '행사끝시': '_x'}).drop(columns='_x')
    df = df.merge(E7, on=['밤', '권역'], how='left')
    시24 = df['시'] + (df['시'] < 6) * 24
    df['행사끝뒤'] = 시24 - df['행사끝시']
    NEWF += ['행사수', '축제수', '행사끝뒤', '지난주행사수', '지난주축제수']
    print('행사 붙은 동·밤(시험 앞 학습 기간/전체):', int((df.drop_duplicates(['밤', '동'])['축제수'] > 0).sum()), '동·밤에 단기 축제,',
          int((df.drop_duplicates(['밤', '동'])['행사수'] > 0).sum()), '동·밤에 저녁 행사')
# ---- hand: 손으로 만든 큰 행사 달력(공개 보도 기준, 공개 자료 아님) ----
if 'hand' in EXTRA:
    HAND = [('2025-10-31', '이태원'), ('2025-10-31', '홍대·합정'), ('2025-11-01', '이태원'), ('2025-11-01', '홍대·합정'),   # 핼러윈 주말 2025
            ('2026-10-30', '이태원'), ('2026-10-30', '홍대·합정'), ('2026-10-31', '이태원'), ('2026-10-31', '홍대·합정'),   # 핼러윈 주말 2026
            ('2026-09-05', '홍대·합정')]                                                                                  # 서울세계불꽃축제(여의도, 합정·망원 한강 쪽 관람)
    hs = {(pd.Timestamp(a), b) for a, b in HAND}
    if '권역' not in df: df['권역'] = df['동'].map(code2org)
    df['큰행사'] = [int((n, a) in hs) for n, a in zip(df['밤'], df['권역'])]
    df['지난주큰행사'] = [int((n - pd.Timedelta(days=7), a) in hs) for n, a in zip(df['밤'], df['권역'])]
    NEWF += ['큰행사', '지난주큰행사']

# ---- noise: 아무 뜻 없는 무작위 숫자(변수 하나 더할 때 우연히 움직이는 폭을 재는 대조군) ----
if 'noise' in EXTRA:
    rng = np.random.default_rng(int(os.environ.get('NOISE_SEED', '1')))
    df['무작위'] = rng.random(len(df))
    NEWF += ['무작위']

df['동번호'] = df['동'].astype('category').cat.codes
df = df.dropna(subset=['지난주', '4주전'])
F = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '어제', '가운데4']
for c in ['지난주', '2주전', '3주전', '4주전', '어제']:
    df[c + '비'] = df[c] / df['가운데4']
F += ['지난주비', '2주전비', '3주전비', '4주전비', '어제비']
if os.environ.get('NO_YESTERDAY', '1') == '1':
    F = [f for f in F if not f.startswith('어제')]
df['y'] = df['인구'] / df['가운데4']
if os.environ.get('SIX', '0') == '1':
    F.append('오늘18시비')
    df = df[df['시'] != 18]
F += [f for f in NEWF if f in df]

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
R['같은요일평소'] = R[['지난주', '2주전', '3주전', '4주전']].mean(axis=1)
for c, v in [('실제붐빔2', '인구'), ('모델붐빔2', '예보'), ('지난주붐빔2', '지난주')]:
    R[c] = R[v] > R['같은요일평소'] * 1.1
def score(sub):
    a, mo, la = sub['실제붐빔2'], sub['모델붐빔2'], sub['지난주붐빔2']
    return dict(칸=len(sub), 붐빔=int(a.sum()), 재현_AI=(a & mo).sum() / max(a.sum(), 1), 정밀_AI=(a & mo).sum() / max(mo.sum(), 1),
                재현_기존=(a & la).sum() / max(a.sum(), 1), 정밀_기존=(a & la).sum() / max(la.sum(), 1),
                오차_AI=sub['오차_모델'].mean(), 오차_기존=sub['오차_지난주'].mean())
cut = test_n[8 * 7] if TW == 16 else test_n[-1] + pd.Timedelta(days=1)
EVN = [(pd.Timestamp('2026-09-05'), ['11440660', '11440680'], '합정동 9.5', '11440680'), (pd.Timestamp('2026-10-04'), ['11170650'], '이태원 10.4', '11170650')]
out = {}
for nm, sub in [('16주', R), ('앞8주(고르기)', R[R['밤'] < cut]), ('뒤8주(확인)', R[R['밤'] >= cut])]:
    out[nm] = score(sub)
    s = out[nm]
    print(f"[{nm}] 붐빈 {s['붐빔']}칸 재현율 AI {s['재현_AI']*100:.1f}% (기존 {s['재현_기존']*100:.1f}%), 정밀도 AI {s['정밀_AI']*100:.1f}% (기존 {s['정밀_기존']*100:.1f}%), 평균 오차 AI {s['오차_AI']*100:.2f}% (기존 {s['오차_기존']*100:.2f}%)")
# 행사 밤: 결과3과 같은 칸(합정동 11440680 9.5, 이태원 11170650 10.4)
tot = [0, 0, 0]
for n, _, nm, code in EVN:
    sub = R[(R['밤'] == n) & (R['동'] == code)]
    a = sub['실제붐빔2']; tot[0] += a.sum(); tot[1] += (a & sub['모델붐빔2']).sum(); tot[2] += (a & sub['지난주붐빔2']).sum()
    print(f"  행사 밤 {nm}: 붐빈 {a.sum()}시간 중 AI {(a & sub['모델붐빔2']).sum()}, 기존 {(a & sub['지난주붐빔2']).sum()}, 시간별 실제/AI(천 명) "
          + ' '.join(f"{int(h)}시 {r/1000:.1f}/{e/1000:.1f}" for h, r, e in zip(sub['시'], sub['인구'], sub['예보'])))
print(f"  행사 밤 합: 붐빈 {tot[0]}시간 중 AI {tot[1]}, 기존 {tot[2]}")
d26 = R[R['밤'] == pd.Timestamp('2026-10-26')]
print(f"  10/26(월): 붐빈 {d26['실제붐빔2'].sum()}칸 중 AI {(d26['실제붐빔2'] & d26['모델붐빔2']).sum()}")
R.to_csv(OUT, index=False, encoding='utf-8-sig')
json.dump({k: {a: float(b) for a, b in v.items()} for k, v in out.items()}, open(OUT + '.json', 'w'), ensure_ascii=False)
