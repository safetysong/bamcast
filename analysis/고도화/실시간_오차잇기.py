# R3 덧붙임: 서울시 예측 오차 이어받기(12/15 새벽, 실시간 일꾼)
# 생각
#   - 지금(I) 실제 인구가 서울시가 조금 전에 낸 「I 예측」보다 x% 많으면, 서울시의 앞 예측(T = I + k)도 비슷하게 빗나갈 것
#   - 보정 예측 = 서울시 예측(T) × exp(α_k × e), e = log(지금 실제) − log(서울시가 1~3시간 전에 낸 지금 시각 예측, 가장 최근 것)
#   - α_k(몇 시간 앞 묶음마다 0~1, 0.1 간격)는 시험 밤마다 그 앞 밤 칸에서 WAPE가 가장 작게 고름(앞으로만 가는 시험)
# 견줌
#   A. 인구 숫자: 결과16 R1 표 1과 같은 칸(정각 I, 1·2·3시간 앞, 맞힐 시각 18~02시), 서울시 예측 대 보정
#      덧붙여 장소별 치우침 고치기(앞 밤에서 장소·몇 시간 앞마다 서울시 예측이 늘 많거나 적었으면 그만큼 고침)
#   B. 혼잡 단계: 두 단계 규칙(경계는 그 시각까지)에 보정 인구를 넣었을 때, 칸은 실시간섞기.py C와 같음
#      30분에 낸 칸은 그 앞 정각의 e를 씀(서울시 예측은 정각 시각만 있음)
# 쓰는 법: OMP_NUM_THREADS=1 python3 -I 실시간_오차잇기.py <rt 폴더> <shape.json> <결과 json>
import sys, os, json, math
from collections import defaultdict
from datetime import datetime, timedelta
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, hour_cases, stage_cases, night_of, wape, LV, F, mid, bounds

RT, SHAPE, OUTJ = sys.argv[1:4]
snap, nights = load_rt(RT)
shape = json.load(open(SHAPE, encoding="utf-8"))["r"]  # 시연판 src/shape.json의 시간마다 배수(실시간_다시재기.py와 같음)
TEST = nights[2:]
BACK = [1, 1.5, 2, 2.5, 3]  # 지금 시각 예측을 찾을 앞 줄(시간), 가까운 것부터


def err_at(place, I0):
    """정각 I0의 서울시 예측 오차 e = log(실제) − log(가장 최근에 낸 I0 예측), 없으면 None"""
    act = snap.get((place, I0.strftime(F)))
    if not act: return None
    for b in BACK:
        r = snap.get((place, (I0 - timedelta(hours=b)).strftime(F)))
        if not r: continue
        for f in r['fc'] or []:
            if f[0] == I0.strftime(F) and f[1] + f[2] > 0:
                return math.log(mid(act['mn'], act['mx'])) - math.log(mid(f[1], f[2]))
    return None


OUT = {'설명': '서울시 예측 오차 이어받기, α는 앞 밤 칸에서 고름', '시험밤': TEST}
# ================= A. 인구 숫자 =================
hc = hour_cases(snap, shape)
for c in hc: c['e'] = err_at(c['place'], c['I'])
A_alpha = {}
for n in TEST:
    A_alpha[n] = {}
    for k in (1, 2, 3):
        trk = [c for c in hc if c['night'] < n and c['k'] == k and c['e'] is not None]
        best = min((wape([dict(a=c['a'], x=c['seoul'] * math.exp(al * c['e'])) for c in trk], 'x'), al) for al in np.round(np.arange(0, 1.01, 0.1), 1))[1]
        A_alpha[n][k] = float(best)
        for c in hc:
            if c['night'] == n and c['k'] == k: c['보정'] = c['seoul'] * math.exp(best * c['e']) if c['e'] is not None else c['seoul']
# A2. 장소별 치우침 고치기: 앞 밤 칸에서 장소·몇 시간 앞마다 log(실제/서울시) 평균을 구해 줄여 곱함(칸이 적으면 0 쪽으로, 무게 n/(n+20))
for n in TEST:
    for k in (1, 2, 3):
        for p in {c['place'] for c in hc}:
            d = [math.log(c['a'] / c['seoul']) for c in hc if c['night'] < n and c['k'] == k and c['place'] == p]
            bias = (sum(d) / len(d)) * len(d) / (len(d) + 20) if d else 0.0
            for c in hc:
                if c['night'] == n and c['k'] == k and c['place'] == p: c['치우침'] = c['seoul'] * math.exp(bias)
te = [c for c in hc if c['night'] in TEST]
OUT['A_인구'] = {'α': A_alpha, 'WAPE': {}, '밤마다': {}, '오차이어짐': {}}
print('[A] 인구 숫자 WAPE %, 시험 밤', TEST)
for k in (1, 2, 3):
    xs = [c for c in te if c['k'] == k]
    ys = [c for c in xs if c['e'] is not None]
    r = dict(서울시=round(wape(xs, 'seoul'), 2), 보정=round(wape(xs, '보정'), 2), 장소별치우침=round(wape(xs, '치우침'), 2), 흐름=round(wape(xs, 'flow'), 2), 칸=len(xs), e있는칸=len(ys))
    OUT['A_인구']['WAPE'][k] = r
    # 오차가 이어지나: 지금 오차 e와 T 오차 log(실제/서울시)의 상관(모든 밤)
    al = [c for c in hc if c['k'] == k and c['e'] is not None]
    cor = float(np.corrcoef([c['e'] for c in al], [math.log(c['a'] / c['seoul']) for c in al])[0, 1])
    OUT['A_인구']['오차이어짐'][k] = dict(상관=round(cor, 3), 칸=len(al))
    win = sum(1 for n in TEST if [c for c in xs if c['night'] == n] and wape([c for c in xs if c['night'] == n], '보정') < wape([c for c in xs if c['night'] == n], 'seoul'))
    OUT['A_인구']['밤마다'][k] = {n: dict(서울시=round(wape([c for c in xs if c['night'] == n], 'seoul'), 2), 보정=round(wape([c for c in xs if c['night'] == n], '보정'), 2))
                                  for n in TEST if [c for c in xs if c['night'] == n]}
    r['보정이_이긴밤'] = win
    print(k, r, '상관', round(cor, 3), 'α', {n: A_alpha[n][k] for n in TEST})


# ================= B. 혼잡 단계(두 단계 규칙, 경계는 그 시각까지) =================
def score(ys, ps):
    ys, ps = np.array(ys), np.array(ps); hy, hp = ys >= 2, ps >= 2
    tp, fp, fn = int((hy & hp).sum()), int((~hy & hp).sum()), int((hy & ~hp).sum())
    return dict(같음=round(100 * float((ys == ps).mean()), 1), F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(ys))


rows = [r for r in snap.values() if r.get('lvl') in LV]
for r in rows: r['_n'] = night_of(datetime.strptime(r['t'], F)); r['_t'] = datetime.strptime(r['t'], F)
cs = stage_cases(snap)
places = sorted({c['place'] for c in cs})
for c in cs: c['e'] = err_at(c['place'], c['I'].replace(minute=0))
kb = lambda c: 1 if c['k'] <= 1 else (2 if c['k'] <= 2 else 3)
res = {v: defaultdict(lambda: ([], [])) for v in ('규칙', '규칙+오차 이어받기')}
pn = defaultdict(dict)
for n in TEST:
    te = [c for c in cs if c['night'] == n]
    BI = {I: bounds([r for r in rows if r['_n'] < n or (r['_n'] == n and r['_t'] <= I)], places) for I in sorted({c['I'] for c in te})}
    lvl = lambda c, s: int(sum(math.log(s) >= BI[c['I']][c['place']][l] for l in (1, 2, 3)))
    p0 = [lvl(c, c['s']) for c in te]
    p1 = [lvl(c, c['s'] * math.exp(A_alpha[n][kb(c)] * c['e'])) if c['e'] is not None else lvl(c, c['s']) for c in te]
    for v, ps in (('규칙', p0), ('규칙+오차 이어받기', p1)):
        for c, p_ in zip(te, ps):
            for key in (kb(c), 'all'): res[v][key][0].append(c['y']); res[v][key][1].append(p_)
        pn[n][v] = score([c['y'] for c in te], ps)
    print(n, {v: (pn[n][v]['F1'], pn[n][v]['같음']) for v in pn[n]}, flush=True)
OUT['B_단계'] = {'결과': {v: {str(k): score(*d[k]) for k in (1, 2, 3, 'all')} for v, d in res.items()}, '밤마다': pn,
                'e있는칸': sum(1 for c in cs if c['night'] in TEST and c['e'] is not None), '칸': sum(1 for c in cs if c['night'] in TEST)}
print('[B] 합계', {v: OUT['B_단계']['결과'][v]['all'] for v in res})
json.dump(OUT, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=str)
