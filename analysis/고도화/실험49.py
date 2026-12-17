# 실험49(12/15): 실험48에 옛 생활인구(2017~2022)를 넣을 수 있게 2017~2022 공휴일·명절·개강·큰 행사 밤을 더하고, nocovid(코로나 영업 제한 2020.2~2022.4 밤은 배우지 않음) 선택지를 더함
#   2017~2022 공휴일: holidays 0.110 꾸러미 KR 목록(대체·임시 공휴일·선거일 포함)을 옮김, 2023년 뒤는 실험48과 같음
# 47개월 긴 학습 시험 2단계(12/14 밤, 실험47.py를 복사해 고침, 실험47.py는 그대로 둠)
# 2단계에서 더한 것
#   - 옵션 fromYYYYMMDD: 그날 이후 밤만 배움(예: from20250930 = 12/08 판의 14개월 창), sixonly·「저녁/낮12시/저녁6시」 세 칸 설정: 저녁 6시 모델 따로
#   - 옵션 h1only: 1시간 앞만 맡는 모델, hsplit: 맞힐 시각 저녁·늦은 밤 모델 따로, noonpool·sixpool: 낮 12시·저녁 6시 모델이 서로의 줄도 함께 배움, hpIxLRxLV: 나무 수·학습률·잎 수 바꾸기(예 hp600x0.03x31), ens3: 설정이 다른 HGR 셋(학습률·잎 수·random_state)을 따로 배워 평균, cls: 붐빔 여부를 바로 맞히는 분류 모델도 함께 배워 「확률」 칸을 남김(경보 문턱은 문턱47.py로 고름)
#   - 변수 묶음 evt(analysis/추가자료/밤달력_추가.csv·행사_동.csv, 환경 변수 EVT_DIR), wx2(날씨 넓게 json, 환경 변수 WX2)
# 실행은 실험47.py와 같고 날씨는 weather_yr_1130.json(2026.11.30까지, 고르기 기간 값은 옛 파일과 같음)을 씀
# (아래는 실험47.py 머리말)
# 바뀐 것
#   - 주 나누기를 날짜로 박음: 고르기 기간 2024.01.01~2025.11.30(100주, 월요일 시작), 2023년은 배움 자료로만
#   - 최종 시험 기간 2025.12.29~2026.11.29(48주)는 환경 변수 FINAL_TEST=open_stage2 일 때만 예보를 만듦(1단계에서는 만들지도 채점하지도 않음)
#   - 공휴일·명절 목록을 2023~2026 모두로 늘림(실험.py는 2025.10~2026.12만 있었음)
#   - 새 변수 묶음: lvl(최근 며칠 수준 변화), cal2(명절·개강·방학·기준 4주 속 쉬는 날), yoy(작년 같은 때)
#   - 옵션: winNN(최근 NN달만 배움), kN(N주마다 다시 배움, 기본 1), hlNN(NN달 지난 자료는 무게 절반), nostep(2024.7~9월 자료 계단 낀 밤을 배움에서 뺌), noononly(낮 12시 모델만 배움, 시간 아낌)
#   - 채점용 칸을 예보 파일에 함께 남김: 그대로비(지금 값 ÷ 지난 4주 평균), 흐름비(흐름 따라가기), 수준 변화 신호
# 실행: OMP_NUM_THREADS=3 python3 -I -u analysis/고도화/실험47.py <cache.pkl> <weather_yr.json> <출력 폴더> <설정> [<설정> ...]
#   설정 = 변수묶음(+로 이음, 저녁/낮12시로 따로 줄 수 있음):모델[:옵션,옵션]  예) base:num  base+flow+shape+clean:chg:near  base+flow+shape+clean+lvl:chg:near,win24,k2
#   변수묶음: base flow shape clean lvl cal2 yoy age space rnd1
#   모델: num(인구 ÷ 지난 4주 가운데값을 바로 배움, 기획안 방식) chg(지금 대비 변화 목표, 12/08 최종)
import sys, os, json, time, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGR, HistGradientBoostingClassifier as HGC

CACHE, WJ, OUT = sys.argv[1:4]
CFGS = sys.argv[4:]
FINAL = os.environ.get('FINAL_TEST') == 'open_stage2'  # 2단계에서만: FINAL_TEST=open_stage2
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
FIN0, FIN1 = pd.Timestamp('2025-12-29'), pd.Timestamp('2026-11-29')
P0, P1 = (FIN0, FIN1) if FINAL else (SEL0, SEL1)
os.makedirs(OUT, exist_ok=True)
C = pd.read_pickle(CACHE)
code2org = C['code2org']
DONGS = sorted(code2org)
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}
K18 = KI[18]

def night_of(df):
    return df['날'] - pd.to_timedelta((df['시'] < 6).astype(int), unit='D')

G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = night_of(G)
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D')
NI = {n: i for i, n in enumerate(NIGHTS)}
NN, ND, NK = len(NIGHTS), len(DONGS), len(HRS)
DI = {c: i for i, c in enumerate(DONGS)}

def cube(df, col):
    X = np.full((NN, ND, NK), np.nan)
    g = df.groupby(['밤', '행정동코드', '시'], as_index=False)[col].sum()
    X[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g[col].values
    return X
POP = cube(G, '생활인구합계'); A20 = cube(G, '20대'); F2034 = cube(G, '여20_34')
# 서울 전체·자치구 합계(캐시47.py가 미리 더해 둠)
s = C['seoul']; s = s[s['시'].isin(HRS)].copy(); s['밤'] = night_of(s); s = s.groupby(['밤', '시'], as_index=False)['생활인구합계'].sum()
SEO = np.full((NN, NK), np.nan); ok = s['밤'].isin(NI)
SEO[s.loc[ok, '밤'].map(NI).values, s.loc[ok, '시'].map(KI).values] = s.loc[ok, '생활인구합계'].values
gus = sorted({c[:5] for c in DONGS}); GI = {g: i for i, g in enumerate(gus)}
s = C['gu']; s = s[s['시'].isin(HRS) & s['구'].isin(GI)].copy(); s['밤'] = night_of(s); s = s[s['밤'].isin(NI)]
GUC = np.full((NN, len(gus), NK), np.nan); GUC[s['밤'].map(NI).values, s['구'].map(GI).values, s['시'].map(KI).values] = s['생활인구합계'].values
GU = GUC[:, [GI[c[:5]] for c in DONGS], :]
del C

def shift(X, k):
    Y = np.full_like(X, np.nan)
    if k > 0: Y[k:] = X[:-k]
    else: Y[:k] = X[-k:]
    return Y
def lags(X, ks): return np.stack([shift(X, k) for k in ks])
L4 = lambda X: lags(X, (7, 14, 21, 28))
def med4(X): return np.nanmedian(L4(X), axis=0)
def mean4(X): return np.nanmean(L4(X), axis=0)

# 한국 공휴일(대체·임시 공휴일, 선거일 포함), 출처: 인사혁신처 「관공서의 공휴일에 관한 규정」에 따른 해마다의 월력요항을 손으로 옮김(2026은 실험.py 목록 그대로)
HOL_OLD = [(2017, 1, 1), (2017, 1, 27), (2017, 1, 28), (2017, 1, 29), (2017, 1, 30), (2017, 3, 1), (2017, 5, 3), (2017, 5, 5), (2017, 5, 9), (2017, 6, 6),
    (2017, 8, 15), (2017, 10, 2), (2017, 10, 3), (2017, 10, 4), (2017, 10, 5), (2017, 10, 6), (2017, 10, 9), (2017, 12, 25),
    (2018, 1, 1), (2018, 2, 15), (2018, 2, 16), (2018, 2, 17), (2018, 3, 1), (2018, 5, 5), (2018, 5, 7), (2018, 5, 22), (2018, 6, 6), (2018, 6, 13),
    (2018, 8, 15), (2018, 9, 23), (2018, 9, 24), (2018, 9, 25), (2018, 9, 26), (2018, 10, 3), (2018, 10, 9), (2018, 12, 25),
    (2019, 1, 1), (2019, 2, 4), (2019, 2, 5), (2019, 2, 6), (2019, 3, 1), (2019, 5, 5), (2019, 5, 6), (2019, 5, 12), (2019, 6, 6), (2019, 8, 15),
    (2019, 9, 12), (2019, 9, 13), (2019, 9, 14), (2019, 10, 3), (2019, 10, 9), (2019, 12, 25),
    (2020, 1, 1), (2020, 1, 24), (2020, 1, 25), (2020, 1, 26), (2020, 1, 27), (2020, 3, 1), (2020, 4, 15), (2020, 4, 30), (2020, 5, 5), (2020, 6, 6),
    (2020, 8, 15), (2020, 8, 17), (2020, 9, 30), (2020, 10, 1), (2020, 10, 2), (2020, 10, 3), (2020, 10, 9), (2020, 12, 25),
    (2021, 1, 1), (2021, 2, 11), (2021, 2, 12), (2021, 2, 13), (2021, 3, 1), (2021, 5, 5), (2021, 5, 19), (2021, 6, 6), (2021, 8, 15), (2021, 8, 16),
    (2021, 9, 20), (2021, 9, 21), (2021, 9, 22), (2021, 10, 3), (2021, 10, 4), (2021, 10, 9), (2021, 10, 11), (2021, 12, 25),
    (2022, 1, 1), (2022, 1, 31), (2022, 2, 1), (2022, 2, 2), (2022, 3, 1), (2022, 3, 9), (2022, 5, 5), (2022, 5, 8), (2022, 6, 1), (2022, 6, 6),
    (2022, 8, 15), (2022, 9, 9), (2022, 9, 10), (2022, 9, 11), (2022, 9, 12), (2022, 10, 3), (2022, 10, 9), (2022, 10, 10), (2022, 12, 25)]
HOL = {dt.date(*x) for x in HOL_OLD + [
    (2023, 1, 1), (2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 3, 1), (2023, 5, 5), (2023, 5, 27), (2023, 5, 29), (2023, 6, 6),
    (2023, 8, 15), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30), (2023, 10, 2), (2023, 10, 3), (2023, 10, 9), (2023, 12, 25),
    (2024, 1, 1), (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 3, 1), (2024, 4, 10), (2024, 5, 5), (2024, 5, 6), (2024, 5, 15),
    (2024, 6, 6), (2024, 8, 15), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18), (2024, 10, 1), (2024, 10, 3), (2024, 10, 9), (2024, 12, 25),
    (2025, 1, 1), (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 3, 1), (2025, 3, 3), (2025, 5, 5), (2025, 5, 6), (2025, 6, 3),
    (2025, 6, 6), (2025, 8, 15), (2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 5, 1), (2026, 7, 17),  # 2단계에서 더함: 노동절·제헌절(2026년 공휴일, 인사혁신처 2026.4.29 보도자료(4.28 국무회의 의결), 자료 일꾼 공휴일_고친목록.csv·공휴일_대조.md), 최종 시험 기간에만 영향
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25)]}
# 설·추석 연휴(대체·임시 공휴일 포함)
MJ_BLOCKS = [((2017, 1, 27), (2017, 1, 30)), ((2017, 9, 30), (2017, 10, 9)), ((2018, 2, 15), (2018, 2, 18)), ((2018, 9, 22), (2018, 9, 26)),
             ((2019, 2, 2), (2019, 2, 6)), ((2019, 9, 12), (2019, 9, 15)), ((2020, 1, 24), (2020, 1, 27)), ((2020, 9, 30), (2020, 10, 4)),
             ((2021, 2, 11), (2021, 2, 14)), ((2021, 9, 18), (2021, 9, 22)), ((2022, 1, 29), (2022, 2, 2)), ((2022, 9, 9), (2022, 9, 12)),
             ((2023, 1, 21), (2023, 1, 24)), ((2023, 9, 28), (2023, 10, 3)), ((2024, 2, 9), (2024, 2, 12)), ((2024, 9, 14), (2024, 9, 18)),
             ((2025, 1, 25), (2025, 1, 30)), ((2025, 10, 3), (2025, 10, 9)), ((2026, 2, 14), (2026, 2, 18)), ((2026, 9, 24), (2026, 9, 27))]
MJ_CORE = {dt.date(*x) for x in [(2017, 1, 27), (2017, 1, 28), (2017, 1, 29), (2017, 1, 30), (2017, 10, 3), (2017, 10, 4), (2017, 10, 5), (2017, 10, 6),
    (2018, 2, 15), (2018, 2, 16), (2018, 2, 17), (2018, 9, 23), (2018, 9, 24), (2018, 9, 25), (2018, 9, 26),
    (2019, 2, 4), (2019, 2, 5), (2019, 2, 6), (2019, 9, 12), (2019, 9, 13), (2019, 9, 14),
    (2020, 1, 24), (2020, 1, 25), (2020, 1, 26), (2020, 1, 27), (2020, 9, 30), (2020, 10, 1), (2020, 10, 2),
    (2021, 2, 11), (2021, 2, 12), (2021, 2, 13), (2021, 9, 20), (2021, 9, 21), (2021, 9, 22),
    (2022, 1, 31), (2022, 2, 1), (2022, 2, 2), (2022, 9, 9), (2022, 9, 10), (2022, 9, 11), (2022, 9, 12), (2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30),
    (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18),
    (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8),
    (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
MJ = MJ_CORE
# 대학 개강(대부분 3월·9월 첫 평일, 공휴일이면 다음 평일, 학교마다 하루 이틀 다를 수 있음, 추정)
GAE = [dt.date(*x) for x in [(2017, 3, 2), (2017, 9, 1), (2018, 3, 2), (2018, 9, 3), (2019, 3, 4), (2019, 9, 2), (2020, 3, 16), (2020, 9, 1), (2021, 3, 2), (2021, 9, 1), (2022, 3, 2), (2022, 9, 1), (2023, 3, 2), (2023, 9, 1), (2024, 3, 4), (2024, 9, 2), (2025, 3, 4), (2025, 9, 1), (2026, 3, 3), (2026, 9, 1), (2027, 3, 2)]]
# 큰 행사 밤(깨끗한 기준선에서 빼는 데만 씀): 실험.py 목록 + 2023·2024 핼러윈 주말, 서울세계불꽃축제(여의도, 합정 쪽 인파) 2023·2024·2025(기억에 기댄 날짜)
HAND_OLD = [(d, o) for d in ('2017-10-27', '2017-10-28', '2018-10-26', '2018-10-27', '2019-10-25', '2019-10-26', '2022-10-28', '2022-10-29') for o in ('이태원', '홍대·합정')] + \
    [('2017-09-30', '홍대·합정'), ('2018-10-06', '홍대·합정'), ('2019-10-05', '홍대·합정'), ('2022-10-08', '홍대·합정')]  # 핼러윈 금·토, 불꽃축제(기억에 기댄 날짜)
HAND = HAND_OLD + [('2025-10-31', '이태원'), ('2025-10-31', '홍대·합정'), ('2025-11-01', '이태원'), ('2025-11-01', '홍대·합정'),
        ('2026-10-30', '이태원'), ('2026-10-30', '홍대·합정'), ('2026-10-31', '이태원'), ('2026-10-31', '홍대·합정'), ('2026-09-05', '홍대·합정'),
        ('2023-10-27', '이태원'), ('2023-10-27', '홍대·합정'), ('2023-10-28', '이태원'), ('2023-10-28', '홍대·합정'),
        ('2024-10-25', '이태원'), ('2024-10-25', '홍대·합정'), ('2024-10-26', '이태원'), ('2024-10-26', '홍대·합정'),
        ('2023-10-07', '홍대·합정'), ('2024-10-05', '홍대·합정'), ('2025-09-27', '홍대·합정')]
HS = {(pd.Timestamp(a), b) for a, b in HAND}
D1 = pd.Timedelta(days=1)
평일쉼 = lambda d: int(d in HOL and d.weekday() < 5)
명절 = lambda n: int(any((n + pd.Timedelta(days=k)).date() in MJ for k in (0, 1)))
cal = pd.DataFrame({'밤': NIGHTS})
cal['요일'] = cal['밤'].dt.dayofweek
cal['다음날쉼'] = [int((n + D1).date() in HOL or (n + D1).dayofweek >= 5) for n in NIGHTS]
cal['오늘쉼'] = [int(n.date() in HOL or n.dayofweek >= 5) for n in NIGHTS]
cal['명절'] = [명절(n) for n in NIGHTS]
cal['평일쉼앞'] = [int(평일쉼((n + D1).date()) or 평일쉼(n.date())) for n in NIGHTS]
cal['지난주쉼'] = [int(평일쉼((n - pd.Timedelta(days=6)).date()) or 평일쉼((n - pd.Timedelta(days=7)).date()) or 명절(n - pd.Timedelta(days=7))) for n in NIGHTS]
def since25(n):
    d = n.date()
    return d.day - 25 if d.day >= 25 else (d - (d.replace(day=1) - dt.timedelta(days=1)).replace(day=25)).days
cal['월급뒤날수'] = [since25(n) for n in NIGHTS]
ODD = np.array([bool(r.평일쉼앞 or r.명절) for r in cal.itertuples()])
# 새 달력(cal2)
mj_first = [dt.date(*a) for a, b in MJ_BLOCKS]; mj_last = [dt.date(*b) for a, b in MJ_BLOCKS]
def days_to(d, L, cap):
    f = [(x - d).days for x in L if (x - d).days >= 0]; return min(min(f) if f else cap, cap)
def days_since(d, L, cap):
    f = [(d - x).days for x in L if (d - x).days >= 0]; return min(min(f) if f else cap, cap)
cal['명절까지'] = [days_to(n.date(), mj_first, 30) for n in NIGHTS]
cal['명절뒤'] = [days_since(n.date(), mj_last, 42) for n in NIGHTS]
cal['개강까지'] = [days_to(n.date(), GAE, 30) for n in NIGHTS]
cal['개강뒤'] = [days_since(n.date(), GAE, 120) for n in NIGHTS]
cal['방학'] = [int((n.month == 12 and n.day >= 21) or n.month in (1, 2) or (n.month == 6 and n.day >= 21) or n.month in (7, 8)) for n in NIGHTS]
cal['연말'] = [int((n.month == 12 and n.day >= 18) or (n.month == 1 and n.day <= 2)) for n in NIGHTS]
oddf = ODD.astype(float); holn = cal['오늘쉼'].values.astype(float) * (cal['요일'].values < 5)
cal['기준속쉼'] = sum(shift(oddf, k) for k in (7, 14, 21, 28))
cal['기준속평일쉼'] = sum(shift(holn, k) for k in (7, 14, 21, 28))

def clean4(X):
    L = lags(X, (7, 14, 21, 28, 35, 42, 49, 56))
    oddL = np.stack([shift(ODD.astype(float), k) for k in (7, 14, 21, 28, 35, 42, 49, 56)]) > 0
    ev = np.zeros((NN, ND), bool)
    for (n, a) in HS:
        if n in NI:
            for c in DONGS:
                if code2org[c] == a: ev[NI[n], DI[c]] = True
    evL = np.stack([shift(ev.astype(float), k) for k in (7, 14, 21, 28, 35, 42, 49, 56)]) > 0
    bad = oddL[:, :, None, None] | evL[:, :, :, None]
    L = np.where(bad, np.nan, L)
    cnt = np.cumsum(~np.isnan(L), axis=0)
    L = np.where(cnt <= 4, L, np.nan)
    with np.errstate(all='ignore'): out = np.nanmedian(L, axis=0)
    return out

M4 = med4(POP); MEAN4 = mean4(POP)
with np.errstate(all='ignore'):
    RAT = POP / M4
    RTM = POP / MEAN4  # 붐빔 기준과 같은 평균 기준 비율(「1시간 전 그대로」가 쓰는 값)
    M8 = np.nanmedian(lags(POP, (7, 14, 21, 28, 35, 42, 49, 56)), axis=0)
    CL4 = clean4(POP)
    R20 = A20 / med4(A20); RF = F2034 / med4(F2034)
    SH20 = A20 / POP; SH20d = SH20 - med4(SH20)
    SEOR = SEO / med4(SEO); GUR = GU / med4(GU)
    SEOM = SEO / mean4(SEO)
LAGP = L4(POP)
# 흐름 따라가기용: 지난 4주 같은 요일 밤마다 h → h+1 비율의 가운데값
with np.errstate(all='ignore'):
    STEP = LAGP[:, :, :, 1:] / LAGP[:, :, :, :-1]
    MEDSTEP = np.nanmedian(STEP, axis=0)  # (밤, 동, 15)
# 밤 수준(저녁 6시~새벽 3시 평균 비율)
with np.errstate(all='ignore'):
    NLV = np.nanmean(RTM[:, :, K18:], axis=2)  # (밤, 동)
    SEONLV = np.nanmean(SEOM[:, K18:], axis=1)  # (밤,)
    NLV3 = np.nanmean(np.stack([shift(NLV, k) for k in (1, 2, 3)]), axis=0)
    NLV7 = np.nanmean(np.stack([shift(NLV, k) for k in range(1, 8)]), axis=0)
    NLVY = np.nanmean(np.stack([shift(NLV, k) for k in range(361, 368)]), axis=0)  # 작년 이맘때(364일 전 앞뒤 사흘)

w = json.load(open(WJ))['hourly']
W = pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')

pairs = [(t, h) for t in range(K18, NK - 1) for h in range(t + 1, NK)]
pairs += [(0, h) for h in range(KI[19], NK)]  # 낮 12시 예보(실험.py의 NOON=1과 같음)
n_ = np.repeat(np.arange(NN), ND * len(pairs)); d_ = np.tile(np.repeat(np.arange(ND), len(pairs)), NN)
t_ = np.tile(np.array([p[0] for p in pairs]), NN * ND); h_ = np.tile(np.array([p[1] for p in pairs]), NN * ND)
D = pd.DataFrame({'n': n_, 'd': d_, 'kt': t_, 'kh': h_})
D['밤'] = NIGHTS[D['n'].values]
D['인구'] = POP[n_, d_, h_]; D['가운데4'] = M4[n_, d_, h_]; D['평균4'] = MEAN4[n_, d_, h_]
D['지난주'] = LAGP[0, n_, d_, h_]; D['4주전'] = LAGP[3, n_, d_, h_]
D = D[D['지난주'].notna() & D['4주전'].notna() & D['가운데4'].notna()].reset_index(drop=True)
n_, d_, t_, h_ = (D[c].values for c in ('n', 'd', 'kt', 'kh'))
X = {}
X['동번호'] = d_; X['시'] = np.array(HRS)[h_]
for c in ['요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼']: X[c] = cal[c].values[n_]
ts = D['밤'] + pd.to_timedelta(X['시'] + (X['시'] < 6) * 24, unit='h')
X['비'] = W['비'].reindex(ts).values; X['기온'] = W['기온'].reindex(ts).values
for i, nm in enumerate(['지난주', '2주전', '3주전', '4주전']):
    X[nm] = LAGP[i, n_, d_, h_]; X[nm + '비'] = X[nm] / D['가운데4'].values
X['가운데4'] = D['가운데4'].values
X['오늘18시비'] = RAT[n_, d_, K18]; X['최근시비'] = RAT[n_, d_, t_]; X['몇시간앞'] = h_ - t_
BASE = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '가운데4',
        '지난주비', '2주전비', '3주전비', '4주전비', '오늘18시비', '최근시비', '몇시간앞']
X['앞시비1'] = RAT[n_, d_, t_ - 1]; X['앞시비2'] = RAT[n_, d_, t_ - 2]; X['기울기'] = X['최근시비'] - X['앞시비1']
X['낮12비'] = RAT[n_, d_, KI[12]]; X['낮15비'] = RAT[n_, d_, KI[15]]; X['낮17비'] = RAT[n_, d_, KI[17]]
FLOW = ['앞시비1', '앞시비2', '기울기', '낮12비', '낮15비', '낮17비']
noon_ = t_ == 0
for c in ['오늘18시비', '앞시비1', '앞시비2', '기울기', '낮15비', '낮17비']: X[c] = np.where(noon_, np.nan, X[c])
with np.errstate(all='ignore'):
    sh = np.nanmedian(LAGP[:, n_, d_, h_] / LAGP[:, n_, d_, t_], axis=0)
    X['모양투영'] = POP[n_, d_, t_] * sh / D['가운데4'].values
    X['지난주모양'] = LAGP[0, n_, d_, h_] / LAGP[0, n_, d_, t_]
SHAPE = ['모양투영', '지난주모양']
X['이십대비'] = R20[n_, d_, t_]; X['여성2034비'] = RF[n_, d_, t_]; X['이십대비중차'] = SH20d[n_, d_, t_]
AGE = ['이십대비', '여성2034비', '이십대비중차']
X['서울비'] = SEOR[n_, t_]; X['구비'] = GUR[n_, d_, t_]
with np.errstate(all='ignore'):
    tot = np.nansum(RAT, axis=1); cnt = np.sum(~np.isnan(RAT), axis=1)
    X['번화가비'] = (tot[n_, t_] - np.nan_to_num(RAT[n_, d_, t_])) / (cnt[n_, t_] - (~np.isnan(RAT[n_, d_, t_])))
SPACE = ['서울비', '구비', '번화가비']
with np.errstate(all='ignore'):
    X['기준선눌림'] = CL4[n_, d_, h_] / D['가운데4'].values
    X['깨끗최근시비'] = POP[n_, d_, t_] / CL4[n_, d_, t_]
    X['8주배'] = M8[n_, d_, h_] / D['가운데4'].values
CLEAN = ['기준선눌림', '깨끗최근시비', '8주배']
# lvl: 최근 며칠 수준 변화(어제·사흘·이레 밤 평균이 지난 4주 평균보다 얼마나 높은지, 서울 전체 수준)
with np.errstate(all='ignore'):
    X['어제같은시비'] = shift(RTM, 1)[n_, d_, h_]
    X['어제밤비'] = shift(NLV, 1)[n_, d_]
    X['사흘밤비'] = NLV3[n_, d_]
    X['이레밤비'] = NLV7[n_, d_]
    X['서울지금비'] = SEOM[n_, t_]
    X['서울어제밤비'] = shift(SEONLV, 1)[n_]
LVL = ['어제같은시비', '어제밤비', '사흘밤비', '이레밤비', '서울지금비', '서울어제밤비']
CAL2 = ['명절까지', '명절뒤', '개강까지', '개강뒤', '방학', '연말', '기준속쉼', '기준속평일쉼']
for c in CAL2: X[c] = cal[c].values[n_]
with np.errstate(all='ignore'):
    X['작년같은시비'] = shift(RTM, 364)[n_, d_, h_]
    X['작년밤비'] = NLVY[n_, d_]
    X['작년다음주밤비'] = np.nanmean(np.stack([shift(NLV, k) for k in range(357, 364)]), axis=0)[n_, d_]  # 작년 이맘때 다음 이레(지금 기준으로는 이미 지난 날)
YOY = ['작년같은시비', '작년밤비', '작년다음주밤비']
# ── 2단계 새 변수 묶음 ──
EVT, WX2F, EVTD, SUBF = [], [], [], []
EVT_DIR, WX2, SUB = os.environ.get('EVT_DIR'), os.environ.get('WX2'), os.environ.get('SUB')
if EVT_DIR or WX2 or SUB:  # 새변수48.py 가 EVT·WX2F 목록과 X 칸을 채움
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '새변수48.py'), encoding='utf-8').read())
rng = np.random.default_rng(7)
X['무작위1'] = rng.normal(size=len(D))
GROUPS = {'base': BASE, 'flow': FLOW, 'shape': SHAPE, 'clean': CLEAN, 'lvl': LVL, 'cal2': CAL2, 'yoy': YOY, 'age': AGE, 'space': SPACE, 'rnd1': ['무작위1'], 'evt': EVT, 'wx2': WX2F, 'evtd': EVTD, 'sub': SUBF}
X = pd.DataFrame(X)
D['y'] = D['인구'] / D['가운데4']
D['붐빔'] = D['인구'] > D['평균4'] * 1.1
# 채점용 칸: 그대로비, 흐름비, 신호
D['그대로비'] = RTM[n_, d_, t_]
cum = np.ones(len(D))
for j in range(NK - 1):
    use = (t_ <= j) & (j < h_)
    cum = np.where(use, cum * MEDSTEP[n_, d_, j], cum)
with np.errstate(all='ignore'): D['흐름비'] = POP[n_, d_, t_] * cum / D['평균4'].values
for c in ['사흘밤비', '어제밤비', '서울지금비', '서울어제밤비']: D[c] = X[c].values
for c in ['명절까지', '명절뒤', '개강뒤', '기준속쉼']: D[c] = X[c].values

# 주 번호: 2024.01.01 월요일부터 0, 고르기 0~99주, 최종 시험 104~151주
D['주'] = ((D['밤'] - SEL0).dt.days // 7).astype(int)
D['기간'] = np.where((D['밤'] >= SEL0) & (D['밤'] <= SEL1), '고르기', np.where((D['밤'] >= FIN0) & (D['밤'] <= FIN1), '최종', '배움만'))
if os.environ.get('DRY') == '1':  # 변수만 만들어 보고 멈춤(새 변수 읽기 점검용)
    for g in ('evt', 'evtd', 'wx2', 'sub'):
        for f in GROUPS[g]:
            v = X[f]; sel = (D['밤'] >= SEL0) & (D['밤'] <= SEL1); fin = (D['밤'] >= FIN0) & (D['밤'] <= FIN1)
            print(f'  {g} {f}: 빈칸 {v.isna().mean():.3f}, 고르기 기간 평균 {v[sel.values].mean():.3f}, 최종 기간 평균 {v[fin.values].mean():.3f}, 0 아닌 줄 {(v.fillna(0) != 0).mean():.4f}')
    raise SystemExit('DRY 끝')
print('밤', NIGHTS[0].date(), '~', NIGHTS[-1].date(), '줄', len(D), '예보할 기간', P0.date(), '~', P1.date(), '(최종 시험 열림)' if FINAL else '(고르기 기간만)', flush=True)

def run(cfg):
    parts = cfg.split(':'); kind = parts[1]; opts = parts[2].split(',') if len(parts) > 2 else []
    # 변수묶음에 /가 있으면 앞은 저녁 모델(18시~), 뒤는 낮 12시 모델 몫(두 모델은 따로 배우므로 따로 고를 수 있음)
    # 셋째 칸을 주면(저녁/낮12시/저녁6시) 저녁 6시 예보만 맡는 모델을 따로 배움(2단계)
    gl = parts[0].split('/'); ge, gn = (gl + [parts[0]])[:2]; gs = gl[2] if len(gl) > 2 else None
    F = list(dict.fromkeys(f for g in (ge + '+' + gn + ('+' + gs if gs else '')).split('+') for f in GROUPS[g]))
    FE = [f for g in ge.split('+') for f in GROUPS[g]]; FN = [f for g in gn.split('+') for f in GROUPS[g]]
    FS = [f for g in gs.split('+') for f in GROUPS[g]] if gs else None
    Xc = X[F]
    near = 'near' in opts
    win = next((int(o[3:]) for o in opts if o.startswith('win')), None)
    K = next((int(o[1:]) for o in opts if o.startswith('k') and o[1:].isdigit()), 1)
    HL = next((float(o[2:]) for o in opts if o.startswith('hl')), None)
    frm = next((pd.Timestamp(o[4:]) for o in opts if o.startswith('from')), None)  # hlNN: NN달 지난 자료는 무게 절반(최근 자료를 더 믿음)
    hp = next((o[2:].split('x') for o in opts if o.startswith('hp')), None)  # hpIxLRxLV: 나무 수·학습률·잎 수를 바꿈(예 hp600x0.03x31), 없으면 300·0.05·31
    HPI, HPL, HPV = (int(hp[0]), float(hp[1]), int(hp[2])) if hp else (300, 0.05, 31)
    starts = pd.date_range(P0, P1, freq=f'{7 * K}D')
    out = []; t0 = time.time()
    for s0 in starts:
        s1 = min(s0 + pd.Timedelta(days=7 * K), P1 + D1)
        tr = (D['밤'] < s0) & D['y'].notna() & np.isfinite(D['y'])
        if win: tr &= D['밤'] >= s0 - pd.DateOffset(months=win)
        if 'nocovid' in opts: tr &= ~((D['밤'] >= '2020-02-01') & (D['밤'] <= '2022-04-30'))  # 코로나 영업 제한 기간 밤은 배우지 않음
        if frm is not None: tr &= D['밤'] >= frm  # fromYYYYMMDD: 그날 이후 밤만 배움(12/08 판이 실제로 쓰던 2025.9.30부터 자료를 흉내 냄)
        if 'nostep' in opts: tr &= ~((D['밤'] >= '2024-07-01') & (D['밤'] <= '2024-09-28'))  # 자료 계단 낀 밤(기준 4주가 7/1·8/1·9/1 경계를 건넘)은 배움에서 뺌
        if near: tr &= (D['kh'] - D['kt']).le(3) | D['kt'].eq(K18) | D['kt'].eq(0)
        te = (D['밤'] >= s0) & (D['밤'] < s1) & D['인구'].notna() & ((D['kh'] - D['kt']).isin([1, 2]) | (D['kt'] == K18) | (D['kt'] == 0))
        assert FINAL or not te.any() or D.loc[te, '밤'].max() <= SEL1, '최종 시험 기간 줄이 섞임'
        Xte = Xc[te.values]
        R = D.loc[te, ['밤', 'd', 'kt', 'kh', '인구', '가운데4', '평균4', '붐빔', '주', '기간', '지난주', '그대로비', '흐름비',
                       '사흘밤비', '어제밤비', '서울지금비', '서울어제밤비', '명절까지', '명절뒤', '개강뒤', '기준속쉼']].copy()
        def fp(Xtr, y, Xte, age, cat):
            sw = None if HL is None else 0.5 ** (age / (HL * 30.44))
            keep = np.array([Xtr[c].nunique() >= 2 for c in Xtr.columns])
            Xtr = Xtr.loc[:, keep]; Xte = Xte.loc[:, keep]; ck = cat[keep]
            mk = lambda lr=0.05, lv=31, rs=0: HGR(max_iter=HPI, learning_rate=lr, max_leaf_nodes=lv, l2_regularization=0.0, categorical_features=ck, random_state=rs)
            SETS = [(0.05, 31, 0), (0.1, 63, 1), (0.05, 15, 2)] if 'ens3' in opts else [(HPL, HPV, 0)]
            kd = 'num' if (kind == 'chg' and '최근시비' not in Xtr) else kind
            if kd == 'num':
                return np.mean([mk(*a).fit(Xtr, y, sample_weight=sw).predict(Xte) for a in SETS], axis=0)
            if kd == 'chg':
                base = Xtr['최근시비'].values; okb = np.isfinite(base) & (base > 0)
                return np.mean([mk(*a).fit(Xtr[okb], y[okb] / base[okb], sample_weight=None if sw is None else sw[okb]).predict(Xte) for a in SETS], axis=0) * Xte['최근시비'].values
            raise ValueError(kind)
        noon_te = R['kt'].values == 0
        pred = np.full(len(R), np.nan); prob = np.full(len(R), np.nan)
        # noonpool·sixpool: 낮 12시·저녁 6시 모델이 서로의 줄(멀리 앞서 낸 예보)까지 함께 배움(몇시간앞 칸으로 구별), 맞히는 줄은 그대로
        noon_tr = tr & (D['kt'].isin([0, K18]) if 'noonpool' in opts else D['kt'].eq(0))
        six_tr = tr & (D['kt'].isin([0, K18]) if 'sixpool' in opts else D['kt'].eq(K18))
        parts_ = [(tr & D['kt'].ne(0), ~noon_te, FE), (noon_tr, noon_te, FN)]
        if FS:
            six_te = R['kt'].values == K18
            parts_ = [(tr & ~D['kt'].isin([0, K18]), ~noon_te & ~six_te, FE), (noon_tr, noon_te, FN), (six_tr, six_te, FS)]
            if 'sixonly' in opts: parts_ = parts_[2:]  # 저녁 6시 모델만 배움(합치기48.py로 다른 예보와 이음)
        if 'noononly' in opts: parts_ = parts_[1:2]  # 낮 12시 모델만 배움(저녁 칸은 비움, 낮저녁합치기47.py로 다른 예보의 저녁 칸과 이음)
        if 'h1only' in opts:  # 1시간 앞 줄만 배우고 1시간 앞 줄만 예보하는 모델(저녁 모델 자료 묶음 FE), 다른 줄은 비움
            parts_ = [(tr & D['kt'].ne(0) & (D['kh'] - D['kt']).eq(1), (~noon_te) & ((R['kh'] - R['kt']).values == 1), FE)]
        if 'hsplit' in opts:  # 맞힐 시각을 저녁(18~23시)과 늦은 밤(0~3시)으로 나눠 모델을 따로 배움(HRS에서 0시가 12번째)
            parts_ = [(trm & (D['kh'].ge(12) if late else D['kh'].lt(12)), tem & ((R['kh'].values >= 12) if late else (R['kh'].values < 12)), FF)
                      for trm, tem, FF in parts_ for late in (False, True)]
        for trm, tem, FF in parts_:
            if tem.sum() == 0 or trm.sum() == 0: continue
            pred[tem] = fp(Xc.loc[trm.values, FF], D.loc[trm, 'y'].values, Xte.loc[tem, FF], (s0 - D.loc[trm, '밤']).dt.days.values.astype(float), np.array([f == '동번호' for f in FF]))
            if 'cls' in opts:  # 붐빔(실제 > 지난 4주 평균 × 1.1)인지를 바로 맞히는 분류 모델, 확률만 남김
                ok2 = trm.values & D['평균4'].notna().values
                Xa_ = Xc.loc[ok2, FF]; keep = np.array([Xa_[c].nunique() >= 2 for c in FF])
                FK = [f for f, k in zip(FF, keep) if k]
                mc = HGC(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, categorical_features=np.array([f == '동번호' for f in FK]), random_state=0)
                mc.fit(Xa_[FK], D.loc[ok2, '붐빔'].values.astype(int))
                prob[tem] = mc.predict_proba(Xte.loc[tem, FK])[:, 1]
        R['예보'] = pred * R['가운데4']
        if 'cls' in opts: R['확률'] = prob
        out.append(R)
        print(f'  {cfg} {s0.date()} 배움 {int(tr.sum())}줄 {time.time() - t0:.0f}초', flush=True)
    R = pd.concat(out, ignore_index=True)
    R['몇시간앞'] = R['kh'] - R['kt']
    R['경보'] = R['예보'] > R['평균4'] * 1.1
    tag = '최종_' if FINAL else ''
    R.to_pickle(os.path.join(OUT, tag + 'pred_' + cfg.replace(':', '_').replace('+', '-').replace(',', '-').replace('/', '_낮12_') + '.pkl'))
    return R, time.time() - t0

def sc(X):
    b = X['붐빔'].values; f = X['경보'].values; tp = (b & f).sum()
    wape = np.abs(X['예보'] - X['인구']).sum() / X['인구'].sum() * 100
    return f"적중 {tp / max(b.sum(), 1) * 100:.1f} 맞음 {tp / max(f.sum(), 1) * 100:.1f} F1 {2 * tp / max(b.sum() + f.sum(), 1) * 100:.1f} 인원오차 {wape:.2f}"

for cfg in CFGS:
    R, sec = run(cfg)
    if FINAL: print(f'[최종 시험 예보 저장] {cfg} {sec:.0f}초', flush=True); continue
    R = R[R['기간'] == '고르기']
    one = R[(R['몇시간앞'] == 1) & (R['kt'] >= K18)]; six = R[R['kt'] == K18]; noon = R[R['kt'] == 0]
    print(f"[고르기] {cfg:50s} 1h {sc(one)} | 6시 {sc(six)} | 12시 {sc(noon)} | {sec:.0f}초", flush=True)
