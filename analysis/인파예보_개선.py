# 밤 예보 엔진 시험 ⑨: 예보 방식을 바꿔 붐빈 시간 적중률을 올릴 수 있나(원본 인파예보시험.py는 그대로 둠)
# 바꿔 본 것
#   1) 저녁 6시까지의 정보를 더 씀: 그날 낮 12~18시 흐름, 6시의 20·30대 인구, 서울 전체·자치구·번화가 전체의 6시 변화, 지난주 6시와 견준 값, 지난 5~8주 값
#   2) 붐빔을 직접 맞히는 분류 모델(「붐빌 확률」)을 따로 둠, 인구 숫자 예보는 지금 AI 그대로
#   3) 「붐빔」으로 알리는 확률 기준값을 지난 8주 예보 성적으로 주마다 다시 정함(그 주 앞 자료만 씀)
# 시험 조건은 원본과 같음: SIX=1(저녁 6시 실제 인구를 보고 19~3시 예보), 마지막 16주 112밤, 주마다 그 앞 밤으로만 다시 배움,
#   붐빔 = 같은 동·시각의 같은 요일 지난 4주 평균보다 10% 넘게
# 고르기와 확인: 시험 전 8주(6.15~8.9)와 시험 앞 8주(8.10~10.4)로 방법을 고르고, 뒤 8주(10.5~11.29)는 확인에만 씀
# 실행: OMP_NUM_THREADS=4 python3 -I -u analysis/인파예보_개선.py <OA-23016 zip 폴더> service/public/data.json <weather.json> <출력 폴더>
#   CACHE=<파일>: 읽은 생활인구를 pickle로 두고 다시 씀(zip 읽기 1분 30초를 아낌)
#   RUN=이름,이름: 돌릴 방법(아래 METHODS), 비우면 모두
import sys, os, glob, zipfile, json, datetime as dt, warnings
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, HistGradientBoostingClassifier
warnings.filterwarnings('ignore')
ZD, DJ, WJ, OUTD = sys.argv[1:5]
os.makedirs(OUTD, exist_ok=True)
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}
HOURS = [18, 19, 20, 21, 22, 23, 0, 1, 2, 3]

# ---- 생활인구 읽기: 서울 모든 동·모든 시각(주변·서울 전체 변수에 씀), 나이대 묶음 ----
CACHE = os.environ.get('CACHE')
if CACHE and os.path.exists(CACHE):
    a = pd.read_pickle(CACHE)
else:
    parts = []
    for Z in sorted(glob.glob(os.path.join(ZD, '*.zip'))):
        z = zipfile.ZipFile(Z)
        for nm in z.namelist():
            raw = z.read(nm)
            try: txt = raw.decode('cp949')
            except UnicodeDecodeError: txt = raw.decode('utf-8-sig')
            rows = [ln.replace('"', '').replace(';', ',').split(',')[:32] for ln in txt.splitlines()[1:] if ln.strip()]
            x = np.array(rows, dtype=object)
            d = pd.DataFrame({'일자': x[:, 0], '시': x[:, 1].astype(int), '동': [s.strip() for s in x[:, 2]]})
            v = pd.DataFrame(x[:, 3:]).apply(pd.to_numeric, errors='coerce').values
            d['인구'] = v[:, 0]
            # 열 순서: 0 합계, 남자 1~14(0~9세, 10~14, 15~19, 20~24, 25~29, 30~34, 35~39 …), 여자 15~28
            d['p20'] = v[:, 4] + v[:, 5] + v[:, 18] + v[:, 19]
            d['p30'] = v[:, 6] + v[:, 7] + v[:, 20] + v[:, 21]
            d['f2034'] = v[:, 18] + v[:, 19] + v[:, 20]
            parts.append(d)
    a = pd.concat(parts, ignore_index=True).groupby(['일자', '시', '동'], as_index=False).sum()
    if CACHE: a.to_pickle(CACHE)
a['날'] = pd.to_datetime(a['일자'], format='%Y%m%d')

# ---- 여기부터 「지금 AI」 변수: 원본과 같은 계산 ----
p = a[a['동'].isin(code2org) & a['시'].isin(HOURS)].copy()
p['밤'] = p['날'] - pd.to_timedelta((p['시'] < 6).astype(int), unit='D')
p = p.groupby(['밤', '동', '시'], as_index=False)['인구'].sum()
nights = sorted(p['밤'].unique())
full = p.groupby('밤')['시'].nunique(); nights = [n for n in nights if full[n] == len(HOURS)]
p = p[p['밤'].isin(nights)]
print('밤', len(nights), str(nights[0])[:10], '~', str(nights[-1])[:10], '동', p['동'].nunique())
HOL = {dt.date(*x) for x in [(2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
MJ = {dt.date(*x) for x in [(2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18),
    (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
w = json.load(open(WJ))['hourly']
W = pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')
P = p.pivot_table(index='밤', columns=['동', '시'], values='인구').sort_index()
df = p.copy()
df['요일'] = df['밤'].dt.dayofweek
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
LAGS = [(7, '지난주'), (14, '2주전'), (21, '3주전'), (28, '4주전'), (35, '5주전'), (42, '6주전'), (49, '7주전'), (56, '8주전')]
for k, nm in LAGS: df[nm] = lag(k)
L4 = ['지난주', '2주전', '3주전', '4주전']
df['가운데4'] = df[L4].median(axis=1)
df['평균4'] = df[L4].mean(axis=1)                      # 붐빔 기준선 = 이 값 × 1.1
six = df[df['시'] == 18].set_index(['밤', '동'])
df['오늘18시비'] = (six['인구'] / six['가운데4']).reindex(pd.MultiIndex.from_frame(df[['밤', '동']])).values
df['동번호'] = df['동'].astype('category').cat.codes
for c in L4: df[c + '비'] = df[c] / df['가운데4']
BASE = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '가운데4',
        '지난주비', '2주전비', '3주전비', '4주전비', '오늘18시비']
df['y'] = df['인구'] / df['가운데4']
df['붐빔'] = (df['인구'] > df['평균4'] * 1.1).astype(int)

# ---- 새 변수: 모두 그날 저녁 6시 버킷(원본 SIX=1이 쓰는 것과 같은 시점)까지와 7일 넘게 지난 값만 ----
days = pd.date_range(nights[0], nights[-1] + pd.Timedelta(days=1))
hot = a[a['동'].isin(code2org) & a['시'].between(6, 18)]
def panel(col): return hot.pivot_table(index='날', columns=['동', '시'], values=col, aggfunc='sum').reindex(days)
def med4(X): return np.nanmedian(np.stack([X.shift(k).values for k in (7, 14, 21, 28)]), axis=0)
def ratio4(X): return pd.DataFrame(X.values / med4(X), index=X.index, columns=X.columns)
T = panel('인구'); RT = ratio4(T); T20 = panel('p20')
key = pd.MultiIndex.from_frame(df[['밤', '동']])
def put(name, R, h): df[name] = R.xs(h, axis=1, level='시').stack(future_stack=True).reindex(key).values
# 낮 흐름: 그날 12·15·16·17시 인구가 지난 4주 같은 요일 가운데값의 몇 배인가, 6시까지 오르는 기울기
for h in (12, 15, 16, 17): put(f'r{h}', RT, h)
df['기울기'] = df['오늘18시비'] - df['r15']; df['기울기2'] = df['오늘18시비'] - df['r17']
AFT = ['r12', 'r15', 'r16', 'r17', '기울기', '기울기2']
# 나이대: 6시의 20대·30대·20~34세 여성 인구 배수, 20대 비중이 평소보다 얼마나 높은가
put('r18_20', ratio4(T20), 18); put('r18_30', ratio4(panel('p30')), 18); put('r18_f', ratio4(panel('f2034')), 18)
SH = T20 / T; put('d20s18', SH - pd.DataFrame(med4(SH), index=SH.index, columns=SH.columns), 18)
df['r18_20차'] = df['r18_20'] - df['오늘18시비']
AGE = ['r18_20', 'r18_30', 'r18_f', 'd20s18', 'r18_20차']
# 주변: 서울 전체·자치구 전체·번화가 19동 평균의 6시 배수
seoul = a[a['시'] == 18].groupby('날')['인구'].sum().reindex(days)
df['서울18'] = (seoul / np.nanmedian(np.stack([seoul.shift(k).values for k in (7, 14, 21, 28)]), axis=0)).reindex(df['밤']).values
r18w = RT.xs(18, axis=1, level='시')
df['번화가18'] = r18w.mean(axis=1).reindex(df['밤']).values
gu = a[a['시'] == 18].assign(구=lambda d: d['동'].str[:5]).groupby(['날', '구'])['인구'].sum().unstack().reindex(days)
RG = pd.DataFrame(gu.values / med4(gu), index=days, columns=gu.columns)
df['구18'] = RG.stack(future_stack=True).reindex(pd.MultiIndex.from_arrays([df['밤'], df['동'].str[:5]])).values
df['내18빼기서울'] = df['오늘18시비'] - df['서울18']
NB = ['서울18', '번화가18', '구18', '내18빼기서울']
# 지난주와 견줌: 오늘 6시 / 지난주 6시, 지난주 6시가 튀었던가, 6시 인구 / 지난 4주 평균
T18 = T.xs(18, axis=1, level='시')
df['r18지난주'] = (T18 / T18.shift(7)).stack(future_stack=True).reindex(key).values
df['지난주r18'] = r18w.shift(7).stack(future_stack=True).reindex(key).values
m4 = np.nanmean(np.stack([T18.shift(k).values for k in (7, 14, 21, 28)]), axis=0)
df['r18m'] = pd.DataFrame(T18.values / m4, index=T18.index, columns=T18.columns).stack(future_stack=True).reindex(key).values
LW = ['r18지난주', '지난주r18', 'r18m']
# 지난 값의 모양: 기준선(평균)이 가운데값보다 얼마나 높은가, 지난 4주가 얼마나 흩어졌나, 지난 5~8주
df['평균4비'] = df['평균4'] / df['가운데4']; df['흩어짐4'] = df[L4].std(axis=1) / df['가운데4']
df['가운데8비'] = df[[nm for _, nm in LAGS]].median(axis=1) / df['가운데4']
df['5주전비'] = df['5주전'] / df['가운데4']; df['6주전비'] = df['6주전'] / df['가운데4']
HIST = ['평균4비', '흩어짐4', '가운데8비', '5주전비', '6주전비']
NEW = AFT + AGE + NB + LW + HIST
# 핼러윈 주말 달력(결과8에서 효과를 본 것, 해마다 같은 규칙): 10월 31일이 든 주의 금·토 밤, 이태원·홍대
def hw(n): return int(n.dayofweek in (4, 5) and (n - pd.Timedelta(days=n.dayofweek)) <= pd.Timestamp(n.year - (n.month < 6), 10, 31) <= (n - pd.Timedelta(days=n.dayofweek) + pd.Timedelta(days=6)))
권역 = df['동'].map(code2org).isin(['이태원', '홍대·합정'])
df['핼러윈'] = df['밤'].map(hw) * 권역; df['지난주핼러윈'] = df['밤'].map(lambda n: hw(n - pd.Timedelta(days=7))) * 권역
HWF = ['핼러윈', '지난주핼러윈']
rng = np.random.default_rng(1)
for i in (1, 2, 3): df[f'무작위{i}'] = rng.random(len(df))   # 대조군: 아무 뜻 없는 숫자

df = df.dropna(subset=['지난주', '4주전'])
df = df[df['시'] != 18]

# ---- 주마다 다시 배우며 예보: 시험 전 8주(기준값 정하는 데만 씀) + 시험 16주 ----
alln = pd.date_range(nights[0], nights[-1]); test_n = list(alln[-112:])
starts = [alln[-168 + 7 * i] for i in range(24)]            # 앞 8개는 시험 전(6.15~8.9), 뒤 16개가 시험
KW = dict(max_iter=300, learning_rate=0.05, categorical_features=[0], random_state=0)   # 원본과 같은 설정, 고르지 않음
def walk(F, kind):
    out = []
    for s0 in starts:
        tr = df[df['밤'] < s0]; te = df[(df['밤'] >= s0) & (df['밤'] < s0 + pd.Timedelta(days=7))]
        if kind == 'reg':
            m = HistGradientBoostingRegressor(**KW).fit(tr[F], tr['y']); out.append(pd.Series(m.predict(te[F]) * te['가운데4'].values, index=te.index))
        else:
            m = HistGradientBoostingClassifier(**KW).fit(tr[F], tr['붐빔']); out.append(pd.Series(m.predict_proba(te[F])[:, 1], index=te.index))
    return pd.concat(out)
def roll_thr(R, target, weeks=8):
    # 주마다: 바로 앞 8주의 (그때 낸 확률, 실제 붐빔)에서 「붐빔 예보가 맞은 비율」이 target 이상이 되는 가장 낮은 확률 기준값
    thr = pd.Series(np.nan, index=R.index)
    for i, s0 in enumerate(starts):
        if i < weeks: continue
        h = R[(R['밤'] >= starts[i - weeks]) & (R['밤'] < s0)]
        s = np.sort(h['확률'].values)[::-1]; hit = h['붐빔'].values[np.argsort(-h['확률'].values)]
        prec = np.cumsum(hit) / np.arange(1, len(s) + 1)
        ok = np.where((prec >= target) & (np.arange(1, len(s) + 1) >= 20))[0]
        t = s[ok[-1]] if len(ok) else 0.5
        thr[(R['밤'] >= s0) & (R['밤'] < s0 + pd.Timedelta(days=7))] = t
    return thr

# 방법: (숫자 예보 변수, 붐빔 판정 방식, 분류 변수, 기준값)  기준값 'r0.72' = 지난 8주 정밀도 72%가 되게 주마다 정함, 숫자면 고정
METHODS = {
    '지금AI': (BASE, 'num', None, None),
    '숫자예보+새변수': (BASE + NEW, 'num', None, None),
    '숫자예보+낮흐름·나이대': (BASE + AFT + AGE, 'num', None, None),
    '분류_지금변수_0.5': (BASE, 'cls', BASE, 0.5),
    '분류_새변수_0.5': (BASE, 'cls', BASE + NEW, 0.5),
    '분류_새변수_r70': (BASE, 'cls', BASE + NEW, 'r0.70'),
    '분류_새변수_r72': (BASE, 'cls', BASE + NEW, 'r0.72'),
    '분류_새변수_r75': (BASE, 'cls', BASE + NEW, 'r0.75'),
    '분류_새변수_r72+숫자(낮흐름·나이대)': (BASE + AFT + AGE, 'cls', BASE + NEW, 'r0.72'),
    '지금AI+핼러윈달력': (BASE + HWF, 'num', None, None),
    '분류_새변수_r72+핼러윈달력': (BASE + HWF, 'cls', BASE + NEW + HWF, 'r0.72'),
    '분류_지금변수_r72': (BASE, 'cls', BASE, 'r0.72'),
    '대조_무작위1_r72': (BASE, 'cls', BASE + NEW + ['무작위1'], 'r0.72'),
    '대조_무작위2_r72': (BASE, 'cls', BASE + NEW + ['무작위2'], 'r0.72'),
    '대조_무작위3_r72': (BASE, 'cls', BASE + NEW + ['무작위3'], 'r0.72'),
    '숫자예보+낮흐름·나이대+핼러윈달력': (BASE + AFT + AGE + HWF, 'num', None, None),
    '대조_숫자(낮흐름·나이대)+무작위1': (BASE + AFT + AGE + ['무작위1'], 'num', None, None),
    '대조_숫자(낮흐름·나이대)+무작위2': (BASE + AFT + AGE + ['무작위2'], 'num', None, None),
    '대조_숫자(낮흐름·나이대)+무작위3': (BASE + AFT + AGE + ['무작위3'], 'num', None, None),
    '대조_지금변수+무작위1_r72': (BASE, 'cls', BASE + ['무작위1'], 'r0.72'),
    '대조_지금변수+무작위2_r72': (BASE, 'cls', BASE + ['무작위2'], 'r0.72'),
    '대조_지금변수+무작위3_r72': (BASE, 'cls', BASE + ['무작위3'], 'r0.72'),
}
RUN = [x for x in os.environ.get('RUN', '').split(',') if x] or list(METHODS)
PART = os.environ.get('PART', 'all')     # front: 고르는 동안 뒤 8주 숫자를 안 보려고 앞 8주만 찍음
memo = {}
def cached(F, kind):
    k = (tuple(F), kind)
    if k not in memo: memo[k] = walk(F, kind)
    return memo[k]
cut = test_n[56]
EVN = [(pd.Timestamp('2026-09-05'), ['11440680']), (pd.Timestamp('2026-10-04'), ['11170650'])]                       # 행사 밤 15시간(결과3과 같은 칸)
HWN = [(pd.Timestamp('2026-10-30'), ['11170650', '11440660', '11440680']), (pd.Timestamp('2026-10-31'), ['11170650', '11440660', '11440680'])]  # 핼러윈 밤 33시간
def score(sub):
    x, mo = sub['붐빔'] == 1, sub['경보']
    return x.sum(), (x & mo).sum() / max(x.sum(), 1) * 100, (x & mo).sum() / max(mo.sum(), 1) * 100, ((sub['예보'] - sub['인구']).abs() / sub['인구']).mean() * 100
def cells(R, L): return pd.concat([R[(R['밤'] == n) & R['동'].isin(c)] for n, c in L])
summary = []
for nm in RUN:
    Fn, how, Fc, thr = METHODS[nm]
    R = df[df['밤'] >= starts[0]][['밤', '동', '시', '인구', '평균4', '가운데4', '지난주', '붐빔']].copy()
    R['예보'] = cached(Fn, 'reg')
    if how == 'num':
        R['경보'] = R['예보'] > R['평균4'] * 1.1
    else:
        R['확률'] = cached(Fc, 'cls')
        R['기준값'] = roll_thr(R, float(thr[1:])) if isinstance(thr, str) else thr
        R['경보'] = R['확률'] > R['기준값']
    R = R[R['밤'] >= test_n[0]]
    row = dict(방법=nm)
    for lab, sub in [('16주', R), ('앞8주', R[R['밤'] < cut]), ('뒤8주', R[R['밤'] >= cut])]:
        if PART == 'front' and lab != '앞8주': continue
        n, rc, pc, er = score(sub); row.update({lab + '_재현': rc, lab + '_정밀': pc, lab + '_오차': er})
    if PART != 'front':
        for lab, L in [('행사밤15', EVN), ('핼러윈33', HWN)]:
            c = cells(R, L); row[lab] = f"{int(((c['붐빔'] == 1) & c['경보']).sum())}/{int(c['붐빔'].sum())}"
        d26 = R[R['밤'] == pd.Timestamp('2026-10-26')]; row['10/26'] = f"{int(((d26['붐빔'] == 1) & d26['경보']).sum())}/{int(d26['붐빔'].sum())}"
    summary.append(row)
    print(' | '.join(f"{k} {v:.1f}" if isinstance(v, float) and '오차' not in k else (f"{k} {v:.2f}" if isinstance(v, float) else f"{k} {v}") for k, v in row.items()), flush=True)
    R.to_csv(os.path.join(OUTD, f'r_{nm}.csv'), index=False, encoding='utf-8-sig')
# 기존 방식(지난주 같은 요일 그대로)
R0 = df[df['밤'] >= test_n[0]].copy(); R0['예보'] = R0['지난주']; R0['경보'] = R0['지난주'] > R0['평균4'] * 1.1
if PART != 'front':
    n, rc, pc, er = score(R0); n2, rc2, pc2, er2 = score(R0[R0['밤'] >= cut])
    print(f"기존 방식(지난주 같은 요일): 붐빈 {n}칸, 16주 재현 {rc:.1f} 정밀 {pc:.1f} 오차 {er:.2f}, 뒤 8주 재현 {rc2:.1f} 정밀 {pc2:.1f}")
pd.DataFrame(summary).to_csv(os.path.join(OUTD, '요약.csv'), index=False, encoding='utf-8-sig')
