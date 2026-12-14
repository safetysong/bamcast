# 내일 밤·사흘 앞 예보 시험(12/14 밤, 실험47.py를 복사해 고침, 실험47.py는 그대로 둠)
# 예보하는 때 = 목표 밤보다 k일 앞의 낮 12시(k = 1 내일, 2 모레, 3 사흘 앞, 0은 지금 낮 12시 모델과 맞춰 보는 대조용, 7·14는 공개 지연을 생각한 확인용)
# 그때 알 수 있는 자료만 씀
#   - 목표 시각의 지난 같은 요일 값 4개: k ≤ 6이면 1~4주 전(그때 모두 이미 지난 밤), k = 7~13이면 2~5주 전, k = 14~20이면 3~6주 전
#   - 「최근」 변수는 예보하는 날 기준: 어제밤비 → k+1일 전 밤, 사흘·이레 밤비도 k만큼 옛날로, 최근시비 = 예보하는 날 낮 12시 값, 서울 전체 수준도 같게
#   - 달력(요일·공휴일·명절·cal2)과 작년 같은 때(yoy)는 미리 아는 값
#   - 날씨(비·기온)는 목표 시각의 실제 관측 = 「날씨 예보가 맞았다고 가정」, 옵션 nowx는 날씨 없이, wxf는 전날 만든 날씨 예보 기록(있을 때)
# 배우는 자료도 예보하는 때 이미 끝난 밤만: 주(또는 4주) 첫날 s0의 예보에 쓰는 모델은 s0 − k일 앞 밤까지로 배움
# 시험 기간: 고르기 2024.01.01~2025.11.30, 최종 2025.12.29~2026.11.29는 FINAL_TEST=open_stage2 일 때만 예보를 만듦(그 전에는 만들지도 보지도 않음)
# 실행: OMP_NUM_THREADS=2 python3 -I -u analysis/고도화/내일밤47.py <cache.pkl> <weather.json> <출력 폴더> <설정> [<설정> ...]
#   설정 = k:변수묶음(+로 이음):목표[:옵션,옵션]  예) 1:base+clean+lvl+cal2+yoy:num:r4  0:base+flow+shape+clean+lvl+cal2+yoy:chg
#   변수묶음: base flow shape clean lvl cal2 yoy evt evt2 wx2 mon rnd1(evt2 = evt + 그 동·그 밤 행사 있음·큰 행사·종류별 칸)
#   목표: num(인구 ÷ 가운데4를 바로 배움) chg(예보하는 날 낮 12시 수준 대비 변화) chgw(지난주 같은 시각 대비 변화) cls(num + 붐빔 확률을 바로 배우는 분류 모델)
#   옵션: r4(4주마다 다시 배움, 기본 매주) nowx(날씨 빼기) wxf(전날 만든 날씨 예보, 밤달력_추가.csv) nostep(자료 계단 밤을 배움에서 뺌) fill5(메운 k = 1, k = 1만) mlnN·mslN·l2xV(모델 손잡이)
#   evt: 자료 일꾼의 밤달력_추가.csv(미리 아는 칸만)·행사_동.csv, wx2: 같은 파일의 관측 날씨·미세먼지(예보가 맞았다고 가정)
# 큰 결과(예보 pkl)는 <출력 폴더>에, 자료 큐브는 <출력 폴더>/../cubes47.npz에 한 번 만들어 둠
import sys, os, json, time, math, datetime as dt
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGR

CACHE, WJ, OUT = sys.argv[1:4]
CFGS = sys.argv[4:]
FINAL = os.environ.get('FINAL_TEST') == 'open_stage2'  # 2단계에서만: FINAL_TEST=open_stage2
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
FIN0, FIN1 = pd.Timestamp('2025-12-29'), pd.Timestamp('2026-11-29')
P0, P1 = (FIN0, FIN1) if FINAL else (SEL0, SEL1)
os.makedirs(OUT, exist_ok=True)
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}
K18 = KI[18]
TH = list(range(KI[19], len(HRS)))  # 맞힐 시각 19~03시(9칸)

def night_of(df):
    return df['날'] - pd.to_timedelta((df['시'] < 6).astype(int), unit='D')

# ---------- 자료 큐브(밤 × 동 × 시): 캐시에서 한 번 만들어 npz로 둠(450MB 캐시를 매번 읽지 않으려고) ----------
CUBE = os.path.join(os.path.dirname(os.path.abspath(OUT.rstrip('/'))), 'cubes47.npz')
LIVE = os.environ.get('LIVE_CUBE')  # 실시간 예보: 12월 자료를 더한 큐브(내일밤_실시간.py가 만듦), 최종 시험을 연 뒤에만 씀
if LIVE: CUBE = LIVE
if not os.path.exists(CUBE):
    C = pd.read_pickle(CACHE)
    code2org = C['code2org']; DONGS = sorted(code2org)
    G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = night_of(G)
    NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D')
    NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
    NN, ND, NK = len(NIGHTS), len(DONGS), len(HRS)
    def cube(df, col):
        X = np.full((NN, ND, NK), np.nan)
        g = df.groupby(['밤', '행정동코드', '시'], as_index=False)[col].sum()
        X[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g[col].values
        return X
    POP = cube(G, '생활인구합계')
    s = C['seoul']; s = s[s['시'].isin(HRS)].copy(); s['밤'] = night_of(s); s = s.groupby(['밤', '시'], as_index=False)['생활인구합계'].sum()
    SEO = np.full((NN, NK), np.nan); ok = s['밤'].isin(NI)
    SEO[s.loc[ok, '밤'].map(NI).values, s.loc[ok, '시'].map(KI).values] = s.loc[ok, '생활인구합계'].values
    del C
    np.savez(CUBE, POP=POP, SEO=SEO, NIGHTS=NIGHTS.values.astype('datetime64[D]').astype('int64'), DONGS=np.array(DONGS),
             ORG=np.array([code2org[c] for c in DONGS]))
    print('큐브 만듦', CUBE, flush=True)
Z = np.load(CUBE)
POP, SEO = Z['POP'], Z['SEO']
NIGHTS = pd.to_datetime(Z['NIGHTS'].astype('datetime64[D]'))
DONGS = [str(x) for x in Z['DONGS']]; code2org = dict(zip(DONGS, [str(x) for x in Z['ORG']]))
NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
NN, ND, NK = len(NIGHTS), len(DONGS), len(HRS)

def shift(X, k):
    Y = np.full_like(X, np.nan)
    if k > 0: Y[k:] = X[:-k]
    elif k < 0: Y[:k] = X[-k:]
    else: Y[:] = X
    return Y
def lags(X, ks): return np.stack([shift(X, k) for k in ks])
L4 = lambda X: lags(X, (7, 14, 21, 28))
def med4(X): return np.nanmedian(L4(X), axis=0)
def mean4(X): return np.nanmean(L4(X), axis=0)

# ---------- 달력(실험47.py와 같음) ----------
HOL = {dt.date(*x) for x in [
    (2023, 1, 1), (2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 3, 1), (2023, 5, 5), (2023, 5, 27), (2023, 5, 29), (2023, 6, 6),
    (2023, 8, 15), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30), (2023, 10, 2), (2023, 10, 3), (2023, 10, 9), (2023, 12, 25),
    (2024, 1, 1), (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 3, 1), (2024, 4, 10), (2024, 5, 5), (2024, 5, 6), (2024, 5, 15),
    (2024, 6, 6), (2024, 8, 15), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18), (2024, 10, 1), (2024, 10, 3), (2024, 10, 9), (2024, 12, 25),
    (2025, 1, 1), (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 3, 1), (2025, 3, 3), (2025, 5, 5), (2025, 5, 6), (2025, 6, 3),
    (2025, 6, 6), (2025, 8, 15), (2025, 10, 3), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8), (2025, 10, 9), (2025, 12, 25),
    (2026, 1, 1), (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 3, 1), (2026, 3, 2), (2026, 5, 5), (2026, 5, 24), (2026, 5, 25),
    (2026, 6, 3), (2026, 6, 6), (2026, 8, 15), (2026, 8, 17), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26), (2026, 10, 3), (2026, 10, 5),
    (2026, 10, 9), (2026, 12, 25),
    (2026, 5, 1), (2026, 7, 17)]}  # 12/14 밤 자료 일꾼 대조(추가자료/공휴일_대조.md)로 더함: 2026.4.28 국무회의 의결 노동절·제헌절 공휴일(고르기 기간 2023~2025에는 영향 없음)
MJ_BLOCKS = [((2023, 1, 21), (2023, 1, 24)), ((2023, 9, 28), (2023, 10, 3)), ((2024, 2, 9), (2024, 2, 12)), ((2024, 9, 14), (2024, 9, 18)),
             ((2025, 1, 25), (2025, 1, 30)), ((2025, 10, 3), (2025, 10, 9)), ((2026, 2, 14), (2026, 2, 18)), ((2026, 9, 24), (2026, 9, 27))]
MJ = {dt.date(*x) for x in [(2023, 1, 21), (2023, 1, 22), (2023, 1, 23), (2023, 1, 24), (2023, 9, 28), (2023, 9, 29), (2023, 9, 30),
    (2024, 2, 9), (2024, 2, 10), (2024, 2, 11), (2024, 2, 12), (2024, 9, 16), (2024, 9, 17), (2024, 9, 18),
    (2025, 1, 27), (2025, 1, 28), (2025, 1, 29), (2025, 1, 30), (2025, 10, 5), (2025, 10, 6), (2025, 10, 7), (2025, 10, 8),
    (2026, 2, 16), (2026, 2, 17), (2026, 2, 18), (2026, 9, 24), (2026, 9, 25), (2026, 9, 26)]}
GAE = [dt.date(*x) for x in [(2023, 3, 2), (2023, 9, 1), (2024, 3, 4), (2024, 9, 2), (2025, 3, 4), (2025, 9, 1), (2026, 3, 3), (2026, 9, 1), (2027, 3, 2)]]
HAND = [('2025-10-31', '이태원'), ('2025-10-31', '홍대·합정'), ('2025-11-01', '이태원'), ('2025-11-01', '홍대·합정'),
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
ODD = np.array([bool(r.평일쉼앞 or r.명절) for r in cal.itertuples()])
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

EV = np.zeros((NN, ND), bool)
for (n, a) in HS:
    if n in NI:
        for c in DONGS:
            if code2org[c] == a: EV[NI[n], DI[c]] = True
def clean4(X, j0=1):
    ks = [7 * j for j in range(j0, j0 + 8)]
    L = lags(X, ks)
    oddL = np.stack([shift(oddf, k) for k in ks]) > 0
    evL = np.stack([shift(EV.astype(float), k) for k in ks]) > 0
    bad = oddL[:, :, None, None] | evL[:, :, :, None]
    L = np.where(bad, np.nan, L)
    cnt = np.cumsum(~np.isnan(L), axis=0)
    L = np.where(cnt <= 4, L, np.nan)
    with np.errstate(all='ignore'): return np.nanmedian(L, axis=0)

with np.errstate(all='ignore'):
    M4 = med4(POP); MEAN4 = mean4(POP)
    RAT = POP / M4; RTM = POP / MEAN4
    CL4 = clean4(POP)
    SEOM = SEO / mean4(SEO)
    NLV = np.nanmean(RTM[:, :, K18:], axis=2)  # 밤 수준(저녁 6시~새벽 3시 평균 비율)
    SEONLV = np.nanmean(SEOM[:, K18:], axis=1)
    NLVY = np.nanmean(np.stack([shift(NLV, k) for k in range(361, 368)]), axis=0)
    NLVY2 = np.nanmean(np.stack([shift(NLV, k) for k in range(357, 364)]), axis=0)
    RTM364 = shift(RTM, 364)

# ---------- 날씨 ----------
def load_wx(path):
    w = json.load(open(path))['hourly']
    return pd.DataFrame({'t': pd.to_datetime(w['time']), '비': w['precipitation'], '기온': w['temperature_2m']}).set_index('t')
W = load_wx(WJ)
WXF = None
WXF_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '추가자료', '날씨_전날예보.json')

# ---------- 행사 달력(evt, 자료 일꾼이 만든 밤달력_추가.csv·행사_동.csv가 있을 때) ----------
ADD = os.environ.get('EVT_DIR') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '추가자료')  # EVT_DIR: 행사 자료 다른 판(12/15 3판 시험)
EVT_NIGHT, EVT_DONG = None, None
EVT_TYPE = {}
EVT_BIG = ['연말타종', '핼러윈주말', '불꽃축제', '공연', '거리축제']  # 큰 행사(관제 부탁 정의)
EVT_KNOWN = ['공휴일_고친목록', '다음날쉼_고친목록', '수능날', '크리스마스이브', '크리스마스', '연말타종', '핼러윈주말', '불꽃축제', '빛초롱', '노동절', '제헌절',
             '근로자의날_민간', '야구_잠실', '야구_잠실_시작시', '야구_고척', '야구_고척_시작시', '큰공연수', '큰공연_잠실쪽', '대학축제수', '대학시험기간수', '대학방학',
             '월급날근처', '해짐시각_분']  # 예보하는 때 미리 아는 칸만(관측 날씨·미세먼지는 뺌)
WX2 = ['눈_저녁합', '체감온도_저녁평균', '바람_저녁평균', '습도_저녁평균', '구름_저녁평균', 'pm10_저녁평균', 'pm25_저녁평균']  # 관측값(예보가 맞았다고 가정)
WXF_COLS = ['전날예보_비_저녁합', '전날예보_눈_저녁합', '전날예보_기온_저녁평균', '전날예보_체감_저녁평균', '전날예보_강수확률_저녁최대']
def load_evt():
    global EVT_NIGHT, EVT_DONG
    if EVT_NIGHT is not None: return
    p1 = os.path.join(ADD, '밤달력_추가.csv'); p2 = os.path.join(ADD, '행사_동.csv')
    a = pd.read_csv(p1, encoding='utf-8-sig'); a.columns = [c.strip() for c in a.columns]
    a['밤'] = pd.to_datetime(a['밤'].astype(str)); a = a.drop_duplicates('밤', keep='last').set_index('밤')
    num = a.drop(columns=[c for c in ['요일'] if c in a.columns]).apply(pd.to_numeric, errors='coerce')
    EVT_NIGHT = num.reindex(NIGHTS)
    ed = np.zeros((NN, ND))
    if os.path.exists(p2):
        b = pd.read_csv(p2, encoding='utf-8-sig', dtype=str); b.columns = [c.strip() for c in b.columns]
        b['밤'] = pd.to_datetime(b['밤']); code = b['행정동코드'].str.strip()
        for n, c in set(zip(b['밤'], code)):
            if n in NI and c in DI: ed[NI[n], DI[c]] += 1
        for t, n, c in zip(b['종류'].str.strip(), b['밤'], code):  # evt2: 종류별 동·밤 칸(12/14 밤 관제 부탁)
            if n in NI and c in DI:
                EVT_TYPE.setdefault(t, np.zeros((NN, ND)))[NI[n], DI[c]] += 1
    EVT_DONG = ed

# ---------- k마다 표 만들기 ----------
BASE = ['동번호', '시', '요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼', '비', '기온', '지난주', '2주전', '3주전', '4주전', '가운데4',
        '지난주비', '2주전비', '3주전비', '4주전비', '오늘18시비', '최근시비', '몇시간앞']
FLOW = ['앞시비1', '앞시비2', '기울기', '낮12비', '낮15비', '낮17비']
SHAPE = ['모양투영', '지난주모양']
CLEAN = ['기준선눌림', '깨끗최근시비', '8주배']
LVL = ['어제같은시비', '어제밤비', '사흘밤비', '이레밤비', '서울지금비', '서울어제밤비']
CAL2 = ['명절까지', '명절뒤', '개강까지', '개강뒤', '방학', '연말', '기준속쉼', '기준속평일쉼']
YOY = ['작년같은시비', '작년밤비', '작년다음주밤비']
_cache = {}
def build(k):
    if k in _cache: return _cache[k]
    j0 = 1 if k <= 6 else math.ceil((k + 1) / 7)  # 예보하는 때 이미 끝난 가장 가까운 같은 요일(주 단위)
    LK = [7 * j for j in range(j0, j0 + 4)]
    with np.errstate(all='ignore'):
        LAGP = lags(POP, LK)
        M4k = M4 if j0 == 1 else np.nanmedian(LAGP, axis=0)
        T4k = MEAN4 if j0 == 1 else np.nanmean(LAGP, axis=0)  # 경보 문턱 기준(k ≤ 6이면 평균4 그대로)
        CL4k = CL4 if j0 == 1 else clean4(POP, j0)
        M8k = np.nanmedian(lags(POP, [7 * j for j in range(j0, j0 + 8)]), axis=0)
    nn = np.repeat(np.arange(NN), ND * len(TH)); dd = np.tile(np.repeat(np.arange(ND), len(TH)), NN); hh = np.tile(np.array(TH), NN * ND)
    nk = nn - k  # 예보하는 날(낮 12시)
    okn = nk >= 0
    D = pd.DataFrame({'n': nn, 'd': dd, 'kh': hh})
    D['밤'] = NIGHTS[nn]
    D['인구'] = POP[nn, dd, hh]; D['가운데4'] = M4k[nn, dd, hh]; D['평균4'] = MEAN4[nn, dd, hh]; D['문턱기준'] = T4k[nn, dd, hh]
    D['지난주'] = LAGP[0, nn, dd, hh]; D['4주전'] = LAGP[3, nn, dd, hh]
    sel = D['지난주'].notna() & D['4주전'].notna() & D['가운데4'].notna() & okn
    D = D[sel].reset_index(drop=True)
    n_, d_, h_ = D['n'].values, D['d'].values, D['kh'].values
    f_ = n_ - k
    t_ = np.zeros(len(D), int)  # 낮 12시 칸
    X = {}
    X['동번호'] = d_; X['시'] = np.array(HRS)[h_]
    for c in ['요일', '다음날쉼', '오늘쉼', '명절', '평일쉼앞', '지난주쉼']: X[c] = cal[c].values[n_]
    ts = D['밤'] + pd.to_timedelta(X['시'] + (X['시'] < 6) * 24, unit='h')
    X['비'] = W['비'].reindex(ts).values; X['기온'] = W['기온'].reindex(ts).values
    D['_ts'] = ts.values
    for i, nm in enumerate(['지난주', '2주전', '3주전', '4주전']):
        X[nm] = LAGP[i, n_, d_, h_]; X[nm + '비'] = X[nm] / D['가운데4'].values
    X['가운데4'] = D['가운데4'].values
    X['오늘18시비'] = np.full(len(D), np.nan)
    with np.errstate(all='ignore'):
        X['최근시비'] = RAT[f_, d_, 0]
    X['몇시간앞'] = h_ - t_
    for c in ['앞시비1', '앞시비2', '기울기', '낮15비', '낮17비']: X[c] = np.full(len(D), np.nan)
    X['낮12비'] = RAT[f_, d_, KI[12]]
    with np.errstate(all='ignore'):
        sh = np.nanmedian(LAGP[:, n_, d_, h_] / LAGP[:, n_, d_, 0], axis=0)
        # k = 0이면 실험47.py의 모양투영(지금 인구 × 지난 4주 낮→밤 비율 ÷ 가운데4)과 같음, k ≥ 1이면 예보하는 날 낮 수준을 목표 밤 낮 평소에 옮겨 씀
        X['모양투영'] = (POP[n_, d_, 0] if k == 0 else RAT[f_, d_, 0] * M4k[n_, d_, 0]) * sh / D['가운데4'].values
        D['_shm'] = M4k[n_, d_, 0] * sh / D['가운데4'].values  # fill5(메운 k=1)에서 모양투영을 다시 셈
        X['지난주모양'] = LAGP[0, n_, d_, h_] / LAGP[0, n_, d_, 0]
        X['기준선눌림'] = CL4k[n_, d_, h_] / D['가운데4'].values
        X['깨끗최근시비'] = POP[f_, d_, 0] / CL4[f_, d_, 0]
        X['8주배'] = M8k[n_, d_, h_] / D['가운데4'].values
        X['어제같은시비'] = shift(RTM, k + 1)[n_, d_, h_]
        X['어제밤비'] = shift(NLV, k + 1)[n_, d_]
        X['사흘밤비'] = np.nanmean(np.stack([shift(NLV, k + j) for j in (1, 2, 3)]), axis=0)[n_, d_]
        X['이레밤비'] = np.nanmean(np.stack([shift(NLV, k + j) for j in range(1, 8)]), axis=0)[n_, d_]
        X['서울지금비'] = SEOM[f_, 0]
        X['서울어제밤비'] = shift(SEONLV, k + 1)[n_]
    for c in ['명절까지', '명절뒤', '개강까지', '개강뒤', '방학', '연말']: X[c] = cal[c].values[n_]
    X['기준속쉼'] = sum(shift(oddf, kk) for kk in LK)[n_]
    X['기준속평일쉼'] = sum(shift(holn, kk) for kk in LK)[n_]
    X['작년같은시비'] = RTM364[n_, d_, h_]; X['작년밤비'] = NLVY[n_, d_]; X['작년다음주밤비'] = NLVY2[n_, d_]
    X['무작위1'] = np.random.default_rng(7).normal(size=len(D))
    X['월'] = D['밤'].dt.month.values; X['연중날'] = D['밤'].dt.dayofyear.values  # mon: 철(미리 아는 값)
    X = pd.DataFrame(X)
    D['y'] = D['인구'] / D['가운데4']
    D['붐빔'] = D['인구'] > D['평균4'] * 1.1
    # 비교 상대 칸: 지난주 그대로(예보하는 때 알 수 있는 가장 가까운 같은 요일 값), 작년 이맘때 비율(364일 전 같은 시각 ÷ 그때 평균4), 최근 수준(예보하는 날 알 수 있는 마지막 밤 수준 비)
    D['작년비'] = X['작년같은시비'].values
    D['최근수준비'] = X['어제밤비'].values
    D['주'] = ((D['밤'] - SEL0).dt.days // 7).astype(int)
    D['기간'] = np.where((D['밤'] >= SEL0) & (D['밤'] <= SEL1), '고르기', np.where((D['밤'] >= FIN0) & (D['밤'] <= FIN1), '최종', '배움만'))
    D['k'] = k
    _cache[k] = (D, X)
    return D, X

GROUPS = {'base': BASE, 'flow': FLOW, 'shape': SHAPE, 'clean': CLEAN, 'lvl': LVL, 'cal2': CAL2, 'yoy': YOY, 'rnd1': ['무작위1'], 'mon': ['월', '연중날']}
print('밤', NIGHTS[0].date(), '~', NIGHTS[-1].date(), '예보할 기간', P0.date(), '~', P1.date(), '(최종 시험 열림)' if FINAL else '(고르기 기간만)', flush=True)

def add_night_cols(D, X, names, pre):
    load_evt(); cols = []
    for c in names:
        if c in EVT_NIGHT.columns and EVT_NIGHT[c].notna().any():
            nm = pre + c; X[nm] = EVT_NIGHT[c].values[D['n'].values]; cols.append(nm)
    return cols
def add_evt(D, X):
    cols = add_night_cols(D, X, EVT_KNOWN, '행사_')
    X['행사_이동'] = EVT_DONG[D['n'].values, D['d'].values]; cols.append('행사_이동')
    return cols
def add_evt2(D, X):  # evt + 그 동·그 밤 「행사 있음」·「큰 행사」·종류별 칸
    cols = add_evt(D, X); n_, d_ = D['n'].values, D['d'].values
    X['행사동_있음'] = (EVT_DONG[n_, d_] > 0).astype(int); cols.append('행사동_있음')
    big = sum((EVT_TYPE[t] for t in EVT_BIG if t in EVT_TYPE), np.zeros((NN, ND)))
    X['행사동_큰'] = big[n_, d_]; cols.append('행사동_큰')
    for t in sorted(EVT_TYPE):
        nm = '행사동_' + t; X[nm] = EVT_TYPE[t][n_, d_]; cols.append(nm)
    return cols

# ---------- fill5: 「최근 5일을 실시간 장소 인구로 메운 k=1」 흉내(12/14 밤 관제 부탁) ----------
# 생활인구 공개가 5일 늦어서, 내일 밤(k=1)을 예보하는 낮 12시에 참값은 6일 전 낮까지만 있음(k=6과 같은 정보)
# 빈 5일 칸의 동 인구 = (그 동이 속한 번화가 생활인구 합계 × (1 + 잡음)) × 지난 4주 같은 요일·시각의 동/번화가 비율
# 번화가 합계는 서비스 서버가 모으는 실시간 장소 인구를 흉내 냄(잡음 = 실시간 장소 인구와 생활인구 번화가 합계의 비율 오차, 평균 절대 10%)
ORG_ID = {o: i for i, o in enumerate(sorted(set(code2org.values())))}
GID = np.array([ORG_ID[code2org[c]] for c in DONGS])
def fill_cube(noise, shared, seed):
    NG = len(ORG_ID)
    HOT = np.full((NN, NG, NK), np.nan)
    for g in range(NG): HOT[:, g] = POP[:, GID == g].sum(axis=1)  # 동 하나라도 비면 비움(nan 더하기)
    with np.errstate(all='ignore'):
        Wr = POP / HOT[:, GID]
        w = np.nanmean(lags(Wr, (7, 14, 21, 28)), axis=0)
    if noise > 0:
        rng = np.random.default_rng(seed); sd = noise * math.sqrt(math.pi / 2)  # 정규 잡음의 평균 절대값 = noise
        e = rng.normal(0, sd, (NN, NG, 1) if shared else (NN, NG, NK))
        HOT = HOT * np.clip(1 + e, 0.3, None)
    return HOT[:, GID] * w
def fill_feats(D, X, PA):
    n_, d_, h_ = D['n'].values, D['d'].values, D['kh'].values
    Y = X.copy()
    with np.errstate(all='ignore'):
        RTA = PA / MEAN4
        NLA = np.nanmean(RTA[:, :, K18:], axis=2)
        NLM = np.nanmean(np.concatenate([RTM[:, :, K18:KI[0]], RTA[:, :, KI[0]:]], axis=2), axis=2)  # 6일 전 밤: 저녁 6~11시 참값, 새벽은 메운 값
        m1 = np.clip(n_ - 1, 0, None)
        Y['최근시비'] = PA[m1, d_, 0] / M4[m1, d_, 0]; Y['낮12비'] = Y['최근시비'].values
        Y['깨끗최근시비'] = PA[m1, d_, 0] / CL4[m1, d_, 0]
        Y['모양투영'] = Y['최근시비'].values * D['_shm'].values
        Y['어제같은시비'] = shift(RTA, 2)[n_, d_, h_]
        Y['어제밤비'] = shift(NLA, 2)[n_, d_]
        Y['사흘밤비'] = np.nanmean(np.stack([shift(NLA, j) for j in (2, 3, 4)]), axis=0)[n_, d_]
        Y['이레밤비'] = np.nanmean(np.stack([shift(NLA, j) for j in (2, 3, 4, 5)] + [shift(NLM, 6), shift(NLV, 7), shift(NLV, 8)]), axis=0)[n_, d_]
        Y['서울지금비'] = shift(SEOM, 6)[n_, 0]  # 서울 전체는 실시간으로 못 메우니 6일 전 낮 12시 참값
        Y['서울어제밤비'] = shift(SEONLV, 7)[n_]
    return Y

def hp(opts):  # 모델 손잡이(옵션 mln31·msl20·l2x0, 기본은 실험47.py와 같음)
    h = dict(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, l2_regularization=0.0, min_samples_leaf=20)
    for o in opts:
        if o.startswith('mln'): h['max_leaf_nodes'] = int(o[3:])
        elif o.startswith('msl'): h['min_samples_leaf'] = int(o[3:])
        elif o.startswith('l2x'): h['l2_regularization'] = float(o[3:])
    return h

def run(cfg):
    parts = cfg.split(':'); k = int(parts[0]); gs = parts[1]; kind = parts[2]; opts = parts[3].split(',') if len(parts) > 3 and parts[3] else []
    D, X = build(k)
    X = X.copy()
    F = [f for g in gs.split('+') if g not in ('evt', 'evt2', 'wx2') for f in GROUPS[g]]
    if 'evt' in gs.split('+'): F += add_evt(D, X)
    if 'evt2' in gs.split('+'): F += add_evt2(D, X)
    if 'wx2' in gs.split('+'): F += add_night_cols(D, X, WX2, '관측_')
    if 'wxf' in opts:  # 전날 만든 날씨 예보(밤달력_추가.csv 전날예보 칸)로 바꿈: 시각별 관측 비·기온은 빼고 밤 요약 예보를 넣음
        F = [f for f in F if f not in ('비', '기온')] + add_night_cols(D, X, WXF_COLS, '')
    if 'nowx' in opts: F = [f for f in F if f not in ('비', '기온')]
    Xc = X[F]
    FILL = 'fill5' in opts
    if FILL:  # 배움은 참값(6일 전까지 끝난 밤), 예보 칸은 메운 값: 참값 그대로(배움 끊는 날만 바뀜) / 잡음 없음 / 잡음 10%(시각마다) / 잡음 10%(번화가·밤마다 같게) / 메운 값으로 배우기도
        assert k == 1 and kind == 'num'
        XV = {'true': Xc, 'a0': fill_feats(D, X, fill_cube(0, False, 0))[F], 'a10': fill_feats(D, X, fill_cube(0.10, False, 11))[F],
              'a10h': fill_feats(D, X, fill_cube(0.10, True, 12))[F]}
        outs = {v: [] for v in list(XV) + ['a10tr', 'a10htr']}
    R4 = 4 if 'r4' in opts else 1
    starts = pd.date_range(P0, P1, freq=f'{7 * R4}D')
    out = []; t0 = time.time(); cat = np.array([f == '동번호' for f in F])
    for s0 in starts:
        s1 = min(s0 + pd.Timedelta(days=7 * R4), P1 + D1)
        tr = (D['밤'] < s0 - pd.Timedelta(days=k + (5 if FILL else 0))) & D['y'].notna() & np.isfinite(D['y'])  # 예보하는 때(목표 밤 k일 앞 낮 12시) 이미 끝난 밤만(fill5는 공개 지연 5일)
        if 'nostep' in opts: tr &= ~((D['밤'] >= '2024-07-01') & (D['밤'] <= '2024-09-28'))
        te = (D['밤'] >= s0) & (D['밤'] < s1) & D['인구'].notna()
        assert FINAL or not te.any() or D.loc[te, '밤'].max() <= SEL1, '최종 시험 기간 줄이 섞임'
        assert FINAL or not te.any() or D.loc[te, '밤'].min() >= SEL0
        Xtr = Xc[tr.values]; y = D.loc[tr, 'y'].values; Xte = Xc[te.values]
        keep = np.array([Xtr[c].nunique() >= 2 for c in Xtr.columns])
        Xtr = Xtr.loc[:, keep]; Xte = Xte.loc[:, keep]; ck = cat[keep]
        m = HGR(**hp(opts), categorical_features=ck, random_state=0)
        prob = np.full(len(Xte), np.nan)
        if kind in ('num', 'cls'):
            m.fit(Xtr, y); pred = m.predict(Xte)
            if kind == 'cls':  # 붐빔 여부를 바로 배우는 분류 모델을 하나 더(경보는 확률 > τ, 인원은 num 그대로)
                from sklearn.ensemble import HistGradientBoostingClassifier as HGC
                mc = HGC(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, l2_regularization=0.0, categorical_features=ck, random_state=0)
                mc.fit(Xtr, D.loc[tr, '붐빔'].values.astype(int)); prob = mc.predict_proba(Xte)[:, 1]
        elif kind in ('chg', 'chgw'):
            bc = '최근시비' if kind == 'chg' else '지난주비'
            base = Xtr[bc].values; okb = np.isfinite(base) & (base > 0)
            m.fit(Xtr[okb], y[okb] / base[okb]); pred = m.predict(Xte) * Xte[bc].values
        else: raise ValueError(kind)
        R = D.loc[te, ['밤', 'n', 'd', 'kh', 'k', '인구', '가운데4', '평균4', '문턱기준', '붐빔', '주', '기간', '지난주', '작년비', '최근수준비']].copy()
        R['예보'] = pred * R['가운데4'].values; R['확률'] = prob
        out.append(R)
        if FILL:
            for v, Xv in XV.items():
                Rv = R.copy(); Rv['예보'] = m.predict(Xv[te.values].loc[:, keep]) * R['가운데4'].values; outs[v].append(Rv)
            m2 = HGR(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, l2_regularization=0.0, categorical_features=ck, random_state=0)
            m2.fit(XV['a10'][tr.values].loc[:, keep], y)
            Rv = R.copy(); Rv['예보'] = m2.predict(XV['a10'][te.values].loc[:, keep]) * R['가운데4'].values; outs['a10tr'].append(Rv)
            m3 = HGR(max_iter=300, learning_rate=0.05, max_leaf_nodes=31, l2_regularization=0.0, categorical_features=ck, random_state=0)
            m3.fit(XV['a10h'][tr.values].loc[:, keep], y)  # 번화가·밤마다 같은 잡음으로 메운 값으로 배움
            Rv = R.copy(); Rv['예보'] = m3.predict(XV['a10h'][te.values].loc[:, keep]) * R['가운데4'].values; outs['a10htr'].append(Rv)
        print(f'  {cfg} {s0.date()} 배움 {int(tr.sum())}줄 {time.time() - t0:.0f}초', flush=True)
    R = pd.concat(out, ignore_index=True)
    tag = '최종_' if FINAL else ''
    fn = os.path.join(OUT, tag + 'pred_' + cfg.replace(':', '_').replace('+', '-').replace(',', '-') + '.pkl')
    R.to_pickle(fn)
    if FILL:
        for v, L in outs.items():
            pd.concat(L, ignore_index=True).to_pickle(fn[:-4] + '-' + v + '.pkl')
    return R, time.time() - t0

def sc(X, c=1.0):
    b = X['붐빔'].values; f = (X['예보'] > X['문턱기준'] * 1.1 * c).values; tp = (b & f).sum()
    wape = np.abs(X['예보'] - X['인구']).sum() / X['인구'].sum() * 100
    return f"F1 {2 * tp / max(b.sum() + f.sum(), 1) * 100:.1f} 맞음 {tp / max(f.sum(), 1) * 100:.1f} 잡음 {tp / max(b.sum(), 1) * 100:.1f} 헛경보 {int((f & ~b).sum())} WAPE {wape:.2f}"

def run_live(cfg):
    # 실시간: 마지막으로 다 받은 밤(LIVE_LAST)까지 모두로 배우고, 그다음 날 낮 12시를 「예보하는 때」로 보고 목표 밤(LIVE_TARGETS 처음:끝)마다 k = 목표 밤 − 그날
    parts = cfg.split(':'); gs = parts[0]; kind = parts[1]; opts = parts[2].split(',') if len(parts) > 2 and parts[2] else []
    last = pd.Timestamp(os.environ['LIVE_LAST']); f0 = last + D1
    a, b = os.environ['LIVE_TARGETS'].split(':'); out = []
    for n in pd.date_range(a, b):
        k = (n - f0).days
        D, X = build(k); X = X.copy()
        F = [f for g in gs.split('+') if g not in ('evt', 'evt2', 'wx2') for f in GROUPS[g]]
        if 'evt' in gs.split('+'): F += add_evt(D, X)
        if 'evt2' in gs.split('+'): F += add_evt2(D, X)
        if 'nowx' in opts: F = [f for f in F if f not in ('비', '기온')]
        Xc = X[F]; cat = np.array([f == '동번호' for f in F])
        tr = (D['밤'] <= last) & D['y'].notna() & np.isfinite(D['y']); te = D['밤'] == n
        Xtr = Xc[tr.values]; y = D.loc[tr, 'y'].values; Xte = Xc[te.values]
        keep = np.array([Xtr[c].nunique() >= 2 for c in Xtr.columns]); Xtr = Xtr.loc[:, keep]; Xte = Xte.loc[:, keep]
        m = HGR(**hp(opts), categorical_features=cat[keep], random_state=0)
        if kind == 'num': m.fit(Xtr, y); pred = m.predict(Xte)
        else:
            bc = '최근시비' if kind == 'chg' else '지난주비'; base = Xtr[bc].values; okb = np.isfinite(base) & (base > 0)
            m.fit(Xtr[okb], y[okb] / base[okb]); pred = m.predict(Xte) * Xte[bc].values
        R = D.loc[te, ['밤', 'd', 'kh', 'k', '인구', '가운데4', '평균4', '문턱기준', '지난주']].copy()
        R['예보'] = pred * R['가운데4'].values; R['자료끝밤'] = last; R['예보하는때'] = f0
        out.append(R); print(f'  실시간 {n.date()} k={k} 배움 {int(tr.sum())}줄 예보 {int(te.sum())}칸', flush=True)
    R = pd.concat(out, ignore_index=True); R.to_pickle(os.path.join(OUT, 'live_pred.pkl')); return R

if LIVE:
    for cfg in CFGS: run_live(cfg)
    sys.exit(0)
for cfg in CFGS:
    R, sec = run(cfg)
    if FINAL: print(f'[최종 시험 예보 저장] {cfg} {sec:.0f}초', flush=True); continue
    R = R[(R['기간'] == '고르기') & ~((R['밤'] >= '2024-07-01') & (R['밤'] <= '2024-09-29'))]
    a = R[R['밤'] <= '2024-12-29']; b = R[R['밤'] >= '2024-12-30']
    print(f"[고르기] {cfg:50s} 87주 {sc(R)} | 2024 {sc(a)} | 2025 {sc(b)} | {sec:.0f}초", flush=True)
