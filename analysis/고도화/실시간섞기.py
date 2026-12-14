# R3: 실시간 밤 섞기·다시 판단 고도화(12/15 새벽, 실시간 일꾼), 모두 앞으로만 가는 시험(시험 밤마다 그 앞 밤들로만 배우고 고름)
# A. 인구 숫자 1~3시간 앞: 서울시 예측 + 47개월 AI(실시간47.py) + 지금 값을 섞으면 서울시 예측 하나보다 나은가
#    칸: 정각 18~01시에 낸 예보(47개월 AI가 있는 칸), 장소 12곳, 맞힐 시각 19~02시
# B. 「평소보다 10% 넘게 붐빔」(번화가, 평소 = 생활인구 평균4 × 옮기는 비율, 실시간47.py)
# C. 혼잡 단계(여유·보통·약간 붐빔·붐빔) 다시 판단: 12/14 단계 AI(전) 대 고친 단계 AI들
#    칸: 정각·30분에 낸 서울시 예측 칸, 3시간 30분 앞까지, 맞힐 시각 18~02시(결과14 3번 표와 같은 칸)
#    고친 길: 장소 크기를 「그 장소가 약간 붐빔이 되는 인구(경계)」로 맞춤(실제 단계 줄 모두로 장소마다 구함, 낮 줄 포함),
#             장소마다 따로 배우는 칸을 빼고 함께 배움(장소 수가 많고 밤이 적어서), 경계 둘레 변수, 두 단계 규칙(서울시 예측 인구가 경계를 넘나)
#    어느 길을 쓸지는 시험 밤 성적이 아니라 「떼어 둔 배우는 밤」(시험 밤마다 배우는 밤 중 마지막 밤) 성적으로 고름
# 서비스에 넣을 것: 고른 단계 AI를 모든 밤으로 배운 계수(src/lvai.js LV_MODEL·lvmodel.js와 같은 모양 JSON, lvai.js 코드 그대로 돌아감)
# 쓰는 법: OMP_NUM_THREADS=1 python3 -I 실시간섞기.py <rt 폴더> <ai47_rt_cases.json> <결과 json> <서비스 모델 json>
import sys, os, json, math, time
from collections import defaultdict
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, stage_cases, night_of, wape, LV, bounds as _bounds
from datetime import datetime
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

RT, AIJ, OUTJ, MODJ = sys.argv[1:5]
T0 = time.time()
snap, nights = load_rt(RT)
TEST = nights[2:]
OUT = {'nights': nights, '시험밤': TEST}
J = json.load(open(AIJ, encoding='utf-8'))

# ================= A. 인구 숫자 =================
A = {}
for cal in ('us', 'ov'):
    for c in J['cases'][cal]:
        key = (c['place'], c['I'], c['k'])
        A.setdefault(key, dict(c))
        A[key]['ai47_' + cal] = c['ai47']; A[key]['ai47b_' + cal] = c['ai47b']; A[key]['rk_' + cal] = c['ratiokeep']
cells = [c for c in A.values() if all(c.get(k) is not None for k in ('ai47_us', 'ai47_ov'))]
for n in TEST:
    tr = [c for c in cells if c['night'] < n]
    for k in (1, 2, 3):
        trk = [c for c in tr if c['k'] == k]; tek = [c for c in cells if c['night'] == n and c['k'] == k]
        w = min((wape(trk, '_x') if [c.__setitem__('_x', ww * c['seoul'] + (1 - ww) * c['ai47_us']) for c in trk] else 0, ww) for ww in np.round(np.arange(0, 1.01, 0.1), 1))[1]
        X = lambda c: [1.0, math.log(c['seoul'] / c['keep']), math.log(c['ai47_us'] / c['keep']), math.log(c['flow'] / c['keep'])]
        Am = np.array([X(c) for c in trk]); y = np.array([math.log(c['a'] / c['keep']) for c in trk])
        beta = np.linalg.solve(Am.T @ Am + np.eye(4), Am.T @ y)
        for c in tek:
            c['섞기'] = w * c['seoul'] + (1 - w) * c['ai47_us']; c['섞기_w'] = w
            c['선형'] = c['keep'] * math.exp(float(np.array(X(c)) @ beta))
KEYS = [('seoul', '서울시 예측'), ('flow', '흐름 따라가기(지금 서비스)'), ('keep', '지금 그대로'), ('rk_us', '평소 대비 그대로'),
        ('ai47_ov', 'AI47(겹친 날 비율)'), ('ai47_us', 'AI47(앞 밤 비율)'), ('ai47b_us', 'AI47 섞기(1시간 앞 0.6+0.4)'), ('섞기', '서울시+AI47 섞기'), ('선형', '선형 쌓기')]
te = [c for c in cells if c['night'] in TEST]
OUT['A_인구'] = {'칸': '정각 18~01시에 낸 예보, 장소 12곳, 맞힐 시각 19~02시', '방법': dict(KEYS), 'WAPE': {}, '밤마다_1시간': {}, '밤승': {}}
print('\n[A] 인구 숫자 WAPE %, 시험 밤', TEST)
for k in (1, 2, 3):
    ys = [c for c in te if c['k'] == k]
    r = {key: round(wape(ys, key), 2) for key, _ in KEYS}; r['건수'] = len(ys); r['밤'] = len({c['night'] for c in ys})
    OUT['A_인구']['WAPE'][k] = r
    print(k, r)
    for n in TEST:
        zs = [c for c in ys if c['night'] == n]
        if zs:
            s, a, f = wape(zs, 'seoul'), wape(zs, 'ai47_us'), wape(zs, 'flow')
            OUT['A_인구']['밤승'].setdefault(k, defaultdict(int))
            OUT['A_인구']['밤승'][k]['AI47>흐름' if a < f else '흐름>=AI47'] += 1
            OUT['A_인구']['밤승'][k]['AI47>서울시' if a < s else '서울시>=AI47'] += 1
            if k == 1: OUT['A_인구']['밤마다_1시간'][n] = {'서울시': round(s, 2), 'AI47': round(a, 2), '흐름': round(f, 2), '건수': len(zs)}
print('밤승', {k: dict(v) for k, v in OUT['A_인구']['밤승'].items()})

# ================= B. 평소보다 10% 넘게 붐빔(번화가) =================
NP = {'홍대·합정': 3}
g = defaultdict(list)
for c in cells: g[(c['area'], c['I'], c['k'])].append(c)
AC = []
for (a, I, k), xs in g.items():
    if len(xs) != NP.get(a, 1): continue
    x0 = xs[0]
    cc = dict(area=a, I=I, k=k, night=x0['night'], usual=x0['area_usual'], act=sum(c['a'] for c in xs), now=sum(c['keep'] for c in xs))
    for key, _ in KEYS: cc[key] = sum(c[key] for c in xs if c.get(key) is not None) if all(c.get(key) is not None for c in xs) else None
    AC.append(cc)
def f1b(xs, key, cmul=None):
    tp = fp = fn = 0
    for c in xs:
        y = c['act'] > 1.1 * c['usual']; p = c[key] > 1.1 * (cmul if cmul else 1.0) * c['usual']
        tp += y and p; fp += (not y) and p; fn += y and not p
    return dict(F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 맞음=int(tp), 헛경보=int(fp), 놓침=int(fn), 건수=len(xs))
# 서울시 숫자 경보 문턱 배수 c(앞 밤에서 고름), 로지스틱 쌓기(앞 밤에서 배움)
for n in TEST:
    tr = [c for c in AC if c['night'] < n]; ten = [c for c in AC if c['night'] == n]
    best = max((f1b(tr, 'seoul', cm)['F1'], -abs(cm - 1), cm) for cm in np.round(np.arange(0.9, 1.101, 0.01), 2))[2]
    feats = lambda c: [math.log(c['seoul'] / c['usual']), math.log(c['ai47_us'] / c['usual']), math.log(c['now'] / c['usual']), c['k']]
    ytr = np.array([c['act'] > 1.1 * c['usual'] for c in tr])
    for c in ten: c['c_seoul'] = best
    if ytr.sum() >= 3 and (~ytr).sum() >= 3:
        m = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(np.array([feats(c) for c in tr]), ytr)
        pr = m.predict_proba(np.array([feats(c) for c in ten]))[:, 1]
        for c, p in zip(ten, pr): c['쌓기p'] = float(p)
    else:
        for c in ten: c['쌓기p'] = None
teB = [c for c in AC if c['night'] in TEST]
OUT['B_붐빔'] = {'정의': '번화가 실제 > 1.1 × 평소, 평소 = 생활인구 평균4(같은 요일 지난 4주) × 옮기는 비율 C_ov', '시각별': {}, '전체': {}}
print('\n[B] 평소보다 10% 넘게 붐빔 F1, 시험 밤 번화가 칸', len(teB), '붐빈 칸', sum(c['act'] > 1.1 * c['usual'] for c in teB))
for k in (1, 2, 3, 'all'):
    xs = [c for c in teB if k == 'all' or c['k'] == k]
    r = {key: f1b(xs, key) for key, _ in KEYS if key not in ('선형',)}
    # 서울시 숫자 + 앞 밤에서 고른 문턱 배수
    tp = fp = fn = 0
    for c in xs:
        y = c['act'] > 1.1 * c['usual']; p = c['seoul'] > 1.1 * c['c_seoul'] * c['usual']; tp += y and p; fp += (not y) and p; fn += y and not p
    r['서울시+문턱배수'] = dict(F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 맞음=int(tp), 헛경보=int(fp), 놓침=int(fn), 건수=len(xs))
    zs = [c for c in xs if c.get('쌓기p') is not None]
    tp = sum(1 for c in zs if c['act'] > 1.1 * c['usual'] and c['쌓기p'] >= 0.5); fp = sum(1 for c in zs if c['act'] <= 1.1 * c['usual'] and c['쌓기p'] >= 0.5); fn = sum(1 for c in zs if c['act'] > 1.1 * c['usual'] and c['쌓기p'] < 0.5)
    r['로지스틱 쌓기'] = dict(F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(zs))
    OUT['B_붐빔']['전체' if k == 'all' else '시각별'][str(k)] = r
    print(k, {m: v['F1'] for m, v in r.items()})
OUT['B_붐빔']['밤마다_붐빈칸'] = {n: [sum(c['act'] > 1.1 * c['usual'] for c in teB if c['night'] == n), sum(1 for c in teB if c['night'] == n)] for n in TEST}

# ================= C. 혼잡 단계 다시 판단 =================
rows = [r for r in snap.values() if r.get('lvl') in LV]
for r in rows: r['_n'] = night_of(datetime.strptime(r['t'], '%Y-%m-%d %H:%M'))
cs = stage_cases(snap)
places = sorted({c['place'] for c in cs})


def bounds(tr_rows, kind='logit'):  # 실시간_공통.bounds, 장소는 이 파일의 places
    return _bounds(tr_rows, places, kind)


def feats_old(c, scale):  # 12/14 서비스 모델(서울시단계_다시읽기.py)과 같은 변수, scale = 장소 크기
    sc = scale[c['place']]; h = c['T'].hour + c['T'].minute / 60
    oh = [1.0 if c['place'] == p else 0.0 for p in places]
    return [math.log(c['s'] / sc), math.log(c['now'] / sc), c['nlv'], c['slv'], c['k'], math.sin(2 * math.pi * h / 24), math.cos(2 * math.pi * h / 24)] + \
           [o * math.log(c['s'] / sc) for o in oh] + oh
NBASE = 7


def score(ys, ps):
    ys, ps = np.array(ys), np.array(ps); hy, hp = ys >= 2, ps >= 2
    tp, fp, fn = int((hy & hp).sum()), int((~hy & hp).sum()), int((hy & ~hp).sum())
    return dict(같음=round(100 * float((ys == ps).mean()), 1), F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(ys))


class LR:
    """변수 고르기(전부 / 앞 7개만 = 장소마다 따로 배우는 칸 뺌) + 표준화 + 로지스틱, 서비스 모양(31칸)으로 펼칠 수 있게"""
    def __init__(self, pooled, C=1.0): self.pooled, self.C = pooled, C
    def sel(self, X): return X[:, :NBASE] if self.pooled else X
    def fit(self, X, y): self.p = make_pipeline(StandardScaler(), LogisticRegression(max_iter=3000, C=self.C)).fit(self.sel(X), y); return self
    @property
    def classes_(self): return self.p[1].classes_
    def predict_proba(self, X): return self.p.predict_proba(self.sel(X))
    def predict(self, X): return self.p.predict(self.sel(X))
    def full(self, nfeat):
        sd, lr = self.p[0], self.p[1]
        if not self.pooled: return sd.mean_.tolist(), sd.scale_.tolist(), lr.coef_.tolist(), lr.intercept_.tolist()
        z = nfeat - NBASE
        return sd.mean_.tolist() + [0.0] * z, sd.scale_.tolist() + [1.0] * z, [list(r) + [0.0] * z for r in lr.coef_], lr.intercept_.tolist()


def scale_of(name, tr_cases, tr_rows):
    if name == '가운데':  # 12/14: 배우는 칸의 지금 인구 가운데값
        return {p: float(np.median([c['now'] for c in tr_cases if c['place'] == p] or [1])) for p in places}, None
    B = bounds(tr_rows)
    return {p: math.exp(B[p][2]) for p in places}, B


def hot_of(m, X):
    P = m.predict_proba(X); return P[:, [i for i, q in enumerate(m.classes_) if q >= 2]].sum(1), m.predict(X)


def tune(h0, yv):
    best = (-1, 0.5)
    for t in np.arange(0.1, 0.71, 0.05):
        pr = h0 >= t; tp, fp, fn = int((pr & yv).sum()), int((pr & ~yv).sum()), int((~pr & yv).sum())
        best = max(best, (2 * tp / (2 * tp + fp + fn) if tp else 0, round(float(t), 2)))
    return best[1]


VARIANTS = {  # 이름: (크기, 함께 배움?, 문턱 고르기)
    '전: 12/14 단계 AI': ('가운데', False, 'tune'),
    '경계 크기': ('경계', False, 'tune'),
    '경계 크기+함께 배움': ('경계', True, 'tune'),
    '경계 크기+함께 배움, 문턱 0.5': ('경계', True, 0.5),
    '가운데 크기+함께 배움': ('가운데', True, 'tune'),
}
res = {v: defaultdict(lambda: ([], [])) for v in list(VARIANTS) + ['서울시 예측 단계', '지금 단계 그대로', '두 단계 규칙(경계)', '두 단계 규칙(경계는 그 시각까지)', '참고: 두 단계 규칙(경계를 다 알 때)', '경계 크기+함께 배움(경계는 그 시각까지)', '두 단계 규칙+지금 섞기(경계는 그 시각까지)', '두 단계 규칙(경계는 하루 한 번, 그날 18시 앞까지)', '두 단계 규칙(문턱 나누기 경계, 그 시각까지)', '몇 시간 앞인지에 따라 고르기(규칙·지금 단계 그대로)', '두 단계 규칙 + 시각별 경계 옮김(저녁 18~21시·밤 22~02시)', '전 + 시각별 문턱(저녁 18~21시·밤 22~02시)']}
RULE = '두 단계 규칙(경계는 그 시각까지)'
ONL, ONLM = {}, {}
HG = lambda c: 0 if 18 <= c['T'].hour <= 21 else 1  # 시각 묶음: 저녁 18~21시, 밤 22~02시
DSEL = {}; THG = {}
for n_ in nights:
    for I in sorted({c['I'] for c in cs if c['night'] == n_}):
        Bx = bounds([r for r in rows if r['_n'] < n_ or (r['_n'] == n_ and datetime.strptime(r['t'], '%Y-%m-%d %H:%M') <= I)])
        for c in cs:
            if c['night'] == n_ and c['I'] == I:
                ONL[id(c)] = int(sum(math.log(c['s']) >= Bx[c['place']][l] for l in (1, 2, 3)))
                ONLM[id(c)] = [math.log(c['s']) - Bx[c['place']][l] for l in (1, 2, 3)]  # 경계와의 거리(log), 시각별로 경계를 옮겨 볼 때 씀
KSEL = {}
VAL = {v: ([], []) for v in list(VARIANTS) + [RULE]}   # 떼어 둔 배우는 밤(마지막 배우는 밤)에서 문턱 0.5로 낸 단계 → 길 고르기
VALH = {v: ([], []) for v in VARIANTS}  # 떼어 둔 밤의 붐빔 확률 → 서비스 문턱
PN = defaultdict(dict); THR = defaultdict(dict); BSRC = {}
BYP = defaultdict(lambda: defaultdict(lambda: ([], [])))  # (길, 밤|장소) → 실제·예측 단계, 놓친 곳 보기(행사와 맞대기)
def byp(v, te_, ps_):
    for c, p_ in zip(te_, ps_): BYP[v][c['night'] + '|' + c['place']][0].append(c['y']); BYP[v][c['night'] + '|' + c['place']][1].append(int(p_))
for n in TEST:
    tr = [c for c in cs if c['night'] < n]; te = [c for c in cs if c['night'] == n]
    trr = [r for r in rows if r['_n'] < n]
    last = max(c['night'] for c in tr)
    tr0, va, trr0 = [c for c in tr if c['night'] < last], [c for c in tr if c['night'] == last], [r for r in rows if r['_n'] < last]
    ys = [c['y'] for c in te]
    base_preds = {'서울시 예측 단계': [c['slv'] for c in te], '지금 단계 그대로': [c['nlv'] for c in te]}
    sc_b, B = scale_of('경계', tr, trr); BSRC[n] = {p: B[p]['src2'] for p in places}
    base_preds['두 단계 규칙(경계)'] = [int(sum(math.log(c['s']) >= B[c['place']][l] for l in (1, 2, 3))) for c in te]
    for v, ps in base_preds.items():
        for c, p_ in zip(te, ps):
            kk = 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
            for key in (kk, 'all'): res[v][key][0].append(c['y']); res[v][key][1].append(int(p_))
        PN[n][v] = score(ys, ps)
    # 경계를 그 시각까지 아는 줄로(그 밤 앞 시각 줄 포함, 앞으로만 감), 예보 내는 시각 I마다 다시 구함
    BI = {}
    for I in sorted({c['I'] for c in te}):
        BI[I] = bounds([r for r in rows if r['_n'] < n or (r['_n'] == n and datetime.strptime(r['t'], '%Y-%m-%d %H:%M') <= I)])
    on_rule = [int(sum(math.log(c['s']) >= BI[c['I']][c['place']][l] for l in (1, 2, 3))) for c in te]
    byp(RULE, te, on_rule); byp('서울시 예측 단계', te, base_preds['서울시 예측 단계'])
    assert all(ONL[id(c)] == p_ for c, p_ in zip(te, on_rule))
    kb_ = lambda c: 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
    KSEL[n] = {}
    for kk in (1, 2, 3):
        trk = [c for c in tr if kb_(c) == kk]
        f_rule = score([c['y'] for c in trk], [ONL[id(c)] for c in trk])['F1']; f_keep = score([c['y'] for c in trk], [c['nlv'] for c in trk])['F1']
        KSEL[n][kk] = '지금 그대로' if f_keep > f_rule else '규칙'
    ksel_rule = [c['nlv'] if KSEL[n][kb_(c)] == '지금 그대로' else p_ for c, p_ in zip(te, on_rule)]
    # 시각 묶음마다 경계를 δ(log, −0.10~+0.10)만큼 옮김, δ는 앞 밤 칸(그 밤들도 경계는 그 시각까지)에서 F1이 가장 높게(같으면 덜 옮김)
    DSEL[n] = {}
    for g in (0, 1):
        trg = [c for c in tr if HG(c) == g]
        DSEL[n][g] = max(((score([c['y'] for c in trg], [int(sum(m >= dd for m in ONLM[id(c)])) for c in trg])['F1'], -abs(dd), dd)
                          for dd in np.round(np.arange(-0.10, 0.101, 0.02), 2)))[2]
    hour_rule = [int(sum(m >= DSEL[n][HG(c)] for m in ONLM[id(c)])) for c in te]
    n18 = datetime.strptime(n, '%Y-%m-%d').replace(hour=18)  # 그날 18시(밤 일 시작 전에 경계를 한 번 고침)
    B18 = bounds([r for r in rows if r['_n'] < n or (r['_n'] == n and datetime.strptime(r['t'], '%Y-%m-%d %H:%M') < n18)])
    day_rule = [int(sum(math.log(c['s']) >= B18[c['place']][l] for l in (1, 2, 3))) for c in te]
    BIs = {I: bounds([r for r in rows if r['_n'] < n or (r['_n'] == n and datetime.strptime(r['t'], '%Y-%m-%d %H:%M') <= I)], 'stump') for I in BI}
    st_rule = [int(sum(math.log(c['s']) >= BIs[c['I']][c['place']][l] for l in (1, 2, 3))) for c in te]
    # 떼어 둔 배우는 밤(last)에서도 같은 규칙으로(경계는 그 밤 그 시각까지 줄로) → 길 고르기
    for I in sorted({c['I'] for c in va}):
        Bv = bounds([r for r in rows if r['_n'] < last or (r['_n'] == last and datetime.strptime(r['t'], '%Y-%m-%d %H:%M') <= I)])
        for c in va:
            if c['I'] == I:
                VAL[RULE][0].append(c['y']); VAL[RULE][1].append(int(sum(math.log(c['s']) >= Bv[c['place']][l] for l in (1, 2, 3))))
    # 참고(앞으로만 가는 시험 아님): 경계를 시험 밤을 뺀 다른 밤 줄 모두로(앞으로 서비스가 경계를 다 알 때의 추정)
    Bref = bounds([r for r in rows if r['_n'] != n])
    ref_rule = [int(sum(math.log(c['s']) >= Bref[c['place']][l] for l in (1, 2, 3))) for c in te]
    # 두 단계 규칙 + 지금 인구 섞기: 인구 = 서울시 예측^w × 지금^(1−w), w는 앞 밤 칸에서 몇 시간 앞 묶음마다 고름(경계도 앞 밤 줄로)
    kb = lambda c: 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
    WSEL = {}
    for kk in (1, 2, 3):
        trk = [c for c in tr if kb(c) == kk]
        WSEL[kk] = max(((score([c['y'] for c in trk], [int(sum(w * math.log(c['s']) + (1 - w) * math.log(c['now']) >= B[c['place']][l] for l in (1, 2, 3))) for c in trk])['F1'], w)
                        for w in np.round(np.arange(0, 1.01, 0.1), 1)), key=lambda x: (x[0], x[1]))[1]
    mix_rule = [int(sum(WSEL[kb(c)] * math.log(c['s']) + (1 - WSEL[kb(c)]) * math.log(c['now']) >= BI[c['I']][c['place']][l] for l in (1, 2, 3))) for c in te]
    THR['두 단계 규칙+지금 섞기 w'][n] = WSEL
    for v, ps in (('두 단계 규칙(경계는 그 시각까지)', on_rule), ('참고: 두 단계 규칙(경계를 다 알 때)', ref_rule), ('두 단계 규칙+지금 섞기(경계는 그 시각까지)', mix_rule),
                  ('두 단계 규칙(경계는 하루 한 번, 그날 18시 앞까지)', day_rule), ('두 단계 규칙(문턱 나누기 경계, 그 시각까지)', st_rule),
                  ('몇 시간 앞인지에 따라 고르기(규칙·지금 단계 그대로)', ksel_rule), ('두 단계 규칙 + 시각별 경계 옮김(저녁 18~21시·밤 22~02시)', hour_rule)):
        for c, p_ in zip(te, ps):
            kk = 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
            for key in (kk, 'all'): res[v][key][0].append(c['y']); res[v][key][1].append(int(p_))
        PN[n][v] = score(ys, ps)
    for v, (scn, pooled, thm) in VARIANTS.items():
        sc, _ = scale_of(scn, tr, trr)
        m = LR(pooled).fit(np.array([feats_old(c, sc) for c in tr]), np.array([c['y'] for c in tr]))
        thr = 0.5
        if tr0 and va and len({c['y'] for c in tr0}) > 1:
            sc0, _ = scale_of(scn, tr0, trr0)
            m0 = LR(pooled).fit(np.array([feats_old(c, sc0) for c in tr0]), np.array([c['y'] for c in tr0]))
            h0, b0 = hot_of(m0, np.array([feats_old(c, sc0) for c in va]))
            yv = np.array([c['y'] >= 2 for c in va])
            if thm == 'tune': thr = tune(h0, yv)
            else: thr = thm
            if v.startswith('전'):  # 시각 묶음마다 문턱을 따로 고름(떼어 둔 밤에서, 그 묶음에 붐빈 칸이 없으면 하나 문턱)
                THG[n] = {g: (float(tune(h0[np.array([HG(c) == g for c in va])], yv[np.array([HG(c) == g for c in va])]))
                              if yv[np.array([HG(c) == g for c in va])].any() else float(tune(h0, yv))) for g in (0, 1)}
            VAL[v][0].extend([c['y'] for c in va]); VAL[v][1].extend([int(max(b, 2)) if h >= 0.5 else int(min(b, 1)) for b, h in zip(b0, h0)])
            VALH[v][0].extend(h0.tolist()); VALH[v][1].extend(yv.tolist())
        elif thm != 'tune': thr = thm
        THR[v][n] = thr
        if v == '경계 크기+함께 배움':
            Xo = np.array([feats_old(c, {p: math.exp(BI[c['I']][p][2]) for p in places}) for c in te])
            ho, bo = hot_of(m, Xo)
            pso = [int(max(b, 2)) if h >= thr else int(min(b, 1)) for b, h in zip(bo, ho)]
            vv = '경계 크기+함께 배움(경계는 그 시각까지)'
            for c, p_ in zip(te, pso):
                kk = 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
                for key in (kk, 'all'): res[vv][key][0].append(c['y']); res[vv][key][1].append(p_)
            PN[n][vv] = score(ys, pso)
        hp, base = hot_of(m, np.array([feats_old(c, sc) for c in te]))
        ps = [int(max(b, 2)) if h >= thr else int(min(b, 1)) for b, h in zip(base, hp)]
        if v.startswith('전'):
            byp(v, te, ps)
            tg = THG.get(n, {0: thr, 1: thr})
            psg = [int(max(b, 2)) if h >= tg[HG(c)] else int(min(b, 1)) for c, b, h in zip(te, base, hp)]
            vv = '전 + 시각별 문턱(저녁 18~21시·밤 22~02시)'
            for c, p_ in zip(te, psg):
                kk = 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
                for key in (kk, 'all'): res[vv][key][0].append(c['y']); res[vv][key][1].append(p_)
            PN[n][vv] = score(ys, psg)
        for c, p_ in zip(te, ps):
            kk = 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
            for key in (kk, 'all'): res[v][key][0].append(c['y']); res[v][key][1].append(p_)
        PN[n][v] = score(ys, ps)
    print(n, '시험', len(te), {v: PN[n][v]['F1'] for v in PN[n]}, f'{time.time() - T0:.0f}초', flush=True)
OUT['C_단계'] = {'결과': {v: {str(k): score(*res[v][k]) for k in (1, 2, 3, 'all')} for v in res},
               '밤마다': PN, '문턱': THR, '떼어둔밤_문턱0.5': {v: score(*VAL[v]) for v in VAL}, '경계출처_약간붐빔': BSRC,
               '밤장소마다': {v: {k: score(*yp) for k, yp in d.items()} for v, d in BYP.items()}, '몇시간앞_고른것': KSEL, '시각별_경계옮김': DSEL, '시각별_문턱': THG}
print('\n[C] 시험 밤 합계')
for v in res: print(f'{v:28s}', OUT['C_단계']['결과'][v]['all'], {k: OUT['C_단계']['결과'][v][k]['F1'] for k in ('1', '2', '3')})
print('떼어 둔 배우는 밤(문턱 0.5) 성적:', {v: (s['F1'], s['같음']) for v, s in OUT['C_단계']['떼어둔밤_문턱0.5'].items()})
# 길 고르기: 떼어 둔 배우는 밤 F1(같으면 같음%)이 가장 높은 길, 단 「전」은 비교 상대
cand = [v for v in VAL if not v.startswith('전')]
pick = max(cand, key=lambda v: (OUT['C_단계']['떼어둔밤_문턱0.5'][v]['F1'], OUT['C_단계']['떼어둔밤_문턱0.5'][v]['같음']))
OUT['C_단계']['고른길'] = pick
print('고른 길(떼어 둔 밤 기준):', pick)

# ---------- 서비스 모델: 고른 길을 모든 밤으로 배움 ----------
FEATS_TXT = 'log(서울시예측/크기), log(지금/크기), 지금단계, 서울시예측단계, 앞선시간, sin시, cos시, 장소별 log(서울시예측/크기), 장소 표시'
B = bounds(rows)
NF = len(feats_old(cs[0], {p: 1.0 for p in places}))
if pick == RULE:
    # 두 단계 규칙을 lvai.js 모양으로: 크기 = 약간 붐빔 경계, 단계 c의 점수 g_c = c·β·log(서울시예측/크기) − β·Σ_{l≤c}(log 경계_l − log 경계_2)(장소 표시 칸)
    #   → g_c − g_(c−1) = β·(log 서울시예측 − log 경계_c), 가장 큰 점수 = 서울시 예측 인구가 넘은 경계 수, 「약간 붐빔 이상」 확률은 경계에서 0.5
    #   β(확률이 얼마나 가파른지)는 모든 칸에서 「약간 붐빔 이상」을 log(서울시예측/경계)로 맞히는 로지스틱 기울기(단계 판단에는 영향 없음, 화면 확률 %만)
    x0 = np.array([[math.log(c['s']) - B[c['place']][2]] for c in cs]); y2 = np.array([c['y'] >= 2 for c in cs])
    beta = float(LogisticRegression(C=100).fit(x0, y2).coef_[0][0])
    sc = {p: math.exp(B[p][2]) for p in places}
    coef = []
    for cl in range(4):
        r = [0.0] * NF; r[0] = cl * beta
        for j, p in enumerate(places): r[NBASE + len(places) + j] = -beta * sum(B[p][l] - B[p][2] for l in range(1, cl + 1))
        coef.append(r)
    mean, sd, icpt, classes, SERVE = [0.0] * NF, [1.0] * NF, [0.0] * 4, LV[:], 0.5
    note = f'두 단계 규칙: 서울시 예측 인구가 장소별 단계 경계(실제 단계 줄로 구함)를 몇 개 넘었나, 확률 기울기 β={beta:.2f}'
    hot_fn = None
else:
    scn, pooled, thm = VARIANTS[pick]
    sc, _ = scale_of(scn, cs, rows)
    X = np.array([feats_old(c, sc) for c in cs]); y = np.array([c['y'] for c in cs])
    m = LR(pooled).fit(X, y)
    SERVE = tune(np.array(VALH[pick][0]), np.array(VALH[pick][1])) if thm == 'tune' else thm
    mean, sd, coef, icpt = m.full(X.shape[1]); classes = [LV[int(q)] for q in m.classes_]
    note = ('크기 = 그 장소가 「약간 붐빔」이 되는 인구(실제 단계 줄로 구한 경계)' if scn == '경계' else '크기 = 지금 인구 가운데값') + (', 장소별 칸은 계수 0(모든 장소 함께 배움)' if pooled else '')
    hot_fn = lambda x: float(hot_of(m, np.array([x]))[0][0])
MODEL = {'places': places, 'scale': {p: round(float(sc[p]), 1) for p in places}, 'mean': [round(x, 6) for x in mean], 'sd': [round(x, 6) for x in sd],
         'classes': classes, 'coef': [[round(x, 5) for x in r] for r in coef], 'intercept': [round(x, 5) for x in icpt],
         'thr': SERVE, 'nights': nights, 'feats': FEATS_TXT, 'note': note, 'method': pick,
         'bounds': {p: {'보통': round(math.exp(B[p][1])), '약간 붐빔': round(math.exp(B[p][2])), '붐빔': round(math.exp(B[p][3]))} for p in places}}
# 서버(자바스크립트) 셈과 같은지 보는 시험 자료: lvai.js와 같은 식으로 직접 셈해 sklearn 값과 맞춰 봄
def js_like(x):
    z = (np.array(x) - np.array(MODEL['mean'])) / np.array([s or 1 for s in MODEL['sd']])
    g_ = np.array(MODEL['intercept']) + np.array(MODEL['coef']) @ z; e = np.exp(g_ - g_.max()); P = e / e.sum()
    CL = [LV.index(q) for q in MODEL['classes']]
    hot = sum(p for p, q in zip(P, CL) if q >= 2); best = CL[int(np.argmax(P))]
    return hot, (max(best, 2) if hot >= MODEL['thr'] else min(best, 1))
chk, mx = [], 0.0
for c in cs[::max(1, len(cs) // 40)][:40]:
    x = feats_old(c, sc); h_js, l_js = js_like(x)
    if hot_fn: mx = max(mx, abs(h_js - hot_fn(x)))
    else: mx = max(mx, int(l_js != int(sum(math.log(c['s']) >= B[c['place']][l] for l in (1, 2, 3)))))  # 규칙과 단계가 같은지
    chk.append(dict(row=c['raw'], f=c['f'], hot=round(100 * h_js, 3), lvl=LV[l_js]))
MODEL['check'] = chk
print('서비스 모델 문턱', SERVE, '자바스크립트식 셈과 sklearn 붐빔 확률 차이 최대', mx)
assert mx < 1e-4  # 계수를 소수 5자리로 줄여 생기는 차이만(서비스 시험은 0.2%p까지 봄)
txt = json.dumps(MODEL, ensure_ascii=False)
with open(MODJ, 'w', encoding='utf-8') as fo:
    fo.write("// 자동으로 만든 파일: analysis/고도화/실시간섞기.py가 배운 붐빔 예보 AI(실시간 밤) 계수, 손으로 고치지 않음\nexport default " + txt + ";\n" if MODJ.endswith('.js') else txt)
OUT['서비스모델'] = {k: MODEL[k] for k in ('method', 'thr', 'nights', 'scale', 'note', 'bounds')}
OUT['경계출처_모든밤'] = {p: [B[p]['src1'], B[p]['src2'], B[p]['src3']] for p in places}
json.dump(OUT, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=str)
print(f'저장 {OUTJ} {MODJ}, {time.time() - T0:.0f}초')
