# 내일 밤·사흘 앞 예보 채점(12/14 밤): 내일밤47.py가 만든 예보 파일과 AI 없는 비교 상대 셋을 같은 칸에서 잼
# 비교 상대(예보하는 때 알 수 있는 값만)
#   지난주 그대로: 예보하는 때 이미 끝난 가장 가까운 같은 요일·시각 인구(k ≤ 6이면 지난주)
#   작년 이맘때: 364일 전 같은 요일·시각의 「평소 대비」 × 평균4(작년 값이 없는 칸은 1.0 = 평소 그대로)
#   최근 수준 그대로: 예보하는 날 알 수 있는 마지막 밤(목표 밤 k+1일 전)의 밤 수준 비 × 평균4
# 붐빔 정답: 인구 > 같은 요일 지난 4주 평균(평균4) × 1.10, 경보: 예보 > 문턱기준 × 1.10 × c(문턱기준 = k ≤ 6이면 평균4, k ≥ 7이면 예보하는 때 아는 같은 요일 4개 평균)
# 칸: 밤 19시~새벽 3시(9칸) × 19개 동, 자료 계단 13주(2024.7.1~9.29)는 뺌(고르기 87주)
# 봉인: 최종 시험(2025.12.29~2026.11.29) 줄은 FINAL_TEST=open_stage2 일 때만 채점, 아니면 고르기 기간 밖 줄이 있으면 멈춤
# 실행: python3 -I analysis/고도화/내일밤채점47.py <출력 json> 이름=<pred.pkl> [이름=<pred.pkl> ...] [c이름=값 ...] [--c고르기]
#   이름은 같은 k끼리 같은 칸에서 견줌, --c:이름=값: 그 AI의 경보 문턱 배수 c를 고정, --c2:이름=저녁c,새벽c: 19~23시와 0~3시에 c를 따로, --t:이름=값: 분류 모델(cls) 확률 문턱 τ 고정
#   --c고르기: AI마다 c(분류 모델은 τ도)를 2024에서 고르고 2025에서 확인
import sys, os, json, numpy as np, pandas as pd
FINAL = os.environ.get('FINAL_TEST') == 'open_stage2'
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
OUTJ = sys.argv[1]; args = sys.argv[2:]
PICKC = '--c고르기' in args
preds = [a.split('=', 1) for a in args if '=' in a and not a.startswith('--')]
CFIX = {a[4:].split('=', 1)[0]: float(a.split('=', 1)[1]) for a in args if a.startswith('--c:')}
C2FIX = {a[5:].split('=', 1)[0]: [float(x) for x in a.split('=', 1)[1].split(',')] for a in args if a.startswith('--c2:')}  # 저녁 19~23시 c, 새벽 0~3시 c
TFIX = {a[4:].split('=', 1)[0]: float(a.split('=', 1)[1]) for a in args if a.startswith('--t:')}
key = ['밤', 'd', 'kh']
T = lambda X, a, b: (X['밤'] >= a) & (X['밤'] <= b)
if FINAL:
    WIN = {'최종 48주': ('2025-12-29', '2026-11-29'), '겨울(12/29~4/19)': ('2025-12-29', '2026-04-19'), '봄(4/20~6/14)': ('2026-04-20', '2026-06-14'),
           '여름(6/15~10/4)': ('2026-06-15', '2026-10-04'), '가을(10/5~11/29)': ('2026-10-05', '2026-11-29')}
else:
    WIN = {'87주': ('2024-01-01', '2025-11-30'), '2024': ('2024-01-01', '2024-12-29'), '2025': ('2024-12-30', '2025-11-30')}

byk = {}
for nm, p in preds:
    R = pd.read_pickle(p)
    if not FINAL:
        bad = (R['밤'] < SEL0) | (R['밤'] > SEL1)
        if bad.any(): raise SystemExit(f'봉인: {p} 에 고르기 기간 밖 밤 {int(bad.sum())}줄이 있어 채점하지 않음')
    else:
        R = R[R['기간'] == '최종']
    k = int(R['k'].iloc[0])
    keep = R[key + ['예보']].rename(columns={'예보': nm})
    if '확률' in R and R['확률'].notna().any(): keep[nm + '_p'] = R['확률'].values
    if k not in byk:
        byk[k] = (R[key + ['인구', '평균4', '문턱기준', '붐빔', '주', '지난주', '작년비', '최근수준비']].merge(keep, on=key), [nm])  # kh(시각 칸)는 key에 있음
    else:
        M, names = byk[k]; byk[k] = (M.merge(keep, on=key, how='inner'), names + [nm])

def metr(b, f, pp, pop):
    tp = int((b & f).sum()); ok = np.isfinite(pp)
    return dict(F1=round(200 * tp / max(int(b.sum()) + int(f.sum()), 1), 1), 맞음=round(100 * tp / max(int(f.sum()), 1), 1), 잡음=round(100 * tp / max(int(b.sum()), 1), 1),
                헛경보=int((f & ~b).sum()), 경보=int(f.sum()), WAPE=round(100 * np.abs(pp[ok] - pop[ok]).sum() / pop[ok].sum(), 2), 붐빈칸=int(b.sum()), 칸=int(len(b)))
def methods(X, names):
    th = X['문턱기준'].values * 1.1
    out = {'지난주 그대로': X['지난주'].values,
           '작년 이맘때': X['작년비'].fillna(1.0).values * X['문턱기준'].values,
           '최근 수준 그대로': X['최근수준비'].fillna(1.0).values * X['문턱기준'].values}
    res = {m: (v, v > th) for m, v in out.items()}
    for nm in names:
        c = CFIX.get(nm, 1.0); v = X[nm].values
        if nm in C2FIX: c = np.where(X['kh'].values >= 12, C2FIX[nm][1], C2FIX[nm][0])
        res[nm] = (v, v > th * c)
        if nm + '_p' in X: res[nm + '·확률'] = (v, X[nm + '_p'].values > TFIX.get(nm, 0.5))
    return res
def f1(b, f): tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1)

res = {}; weekly = []; cpick = {}
for k, (M, names) in sorted(byk.items()):
    M = M[np.isfinite(M[names].values.astype(float)).all(axis=1) & M['인구'].notna() & M['평균4'].notna()].copy()
    if not FINAL: M = M[~T(M, '2024-07-01', '2024-09-29')].copy()
    rk = {}
    for wn, (a, b2) in WIN.items():
        X = M[T(M, a, b2)]
        if len(X) == 0: continue
        bb = X['붐빔'].values; pop = X['인구'].values
        rk[wn] = {m: metr(bb, f, v, pop) for m, (v, f) in methods(X, names).items()}
    res[f'k{k}'] = rk
    for w0, X in M.groupby('주'):
        bb = X['붐빔'].values
        for m, (v, f) in methods(X, names).items():
            weekly.append(dict(k=k, 주=int(w0), 주시작=str((SEL0 + pd.Timedelta(days=7 * int(w0))).date()), 방법=m, F1=round(f1(bb, f), 1), 붐빈칸=int(bb.sum()), 맞힘=int((bb & f).sum()), 헛경보=int((~bb & f).sum())))
    if PICKC and not FINAL:
        A = M[T(M, '2024-01-01', '2024-12-29')]; B = M[T(M, '2024-12-30', '2025-11-30')]
        for nm in names:
            grid = np.round(np.arange(0.85, 1.2001, 0.01), 2)
            sa = [(f1(A['붐빔'].values, (A[nm] > A['문턱기준'] * 1.1 * c).values), c) for c in grid]
            best = max(sa, key=lambda t: (round(t[0], 6), -abs(t[1] - 1)))[1]
            g = lambda X, c: round(f1(X['붐빔'].values, (X[nm] > X['문턱기준'] * 1.1 * c).values), 1)
            sb = [(g(B, c), c) for c in grid]
            cpick[f'k{k}|{nm}'] = dict(c=float(best), F1_2024_c1=g(A, 1.0), F1_2024_c=g(A, best), F1_2025_c1=g(B, 1.0), F1_2025_c=g(B, best),
                                       F1_87_c1=g(M, 1.0), F1_87_c=g(M, best), c_2025에서고르면=float(max(sb)[1]))
            if nm + '_p' in M:
                tg = np.round(np.arange(0.05, 0.701, 0.01), 2)
                gt = lambda X, t: round(f1(X['붐빔'].values, (X[nm + '_p'] > t).values), 1)
                tb = max(((gt(A, t), t) for t in tg), key=lambda z: (z[0], -abs(z[1] - 0.5)))[1]
                cpick[f'k{k}|{nm}·확률'] = dict(τ=float(tb), F1_2024_τ=gt(A, tb), F1_2025_τ=gt(B, tb), F1_87_τ=gt(M, tb), τ_2025에서고르면=float(max((gt(B, t), t) for t in tg)[1]))
W = pd.DataFrame(weekly)
wins = {}
if len(W):
    for k in W['k'].unique():
        Wk = W[W['k'] == k].pivot_table(index='주', columns='방법', values='F1')
        for nm in byk[k][1]:
            d = Wk[nm] - Wk['지난주 그대로']
            wins[f'k{k}|{nm}'] = dict(주=int(len(d)), AI가높음=int((d > 0).sum()), 같음=int((d == 0).sum()), 지난주가높음=int((d < 0).sum()))
W.to_csv(OUTJ.replace('.json', '_주별.csv'), index=False, encoding='utf-8-sig')
json.dump({'결과': res, 'c고르기': cpick, '주별_지난주보다': wins, 'c고정': CFIX, 'c2고정': C2FIX, 'τ고정': TFIX}, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for kk, rk in res.items():
    for wn, a in rk.items():
        first = next(iter(a.values()))
        print(f"== {kk} {wn}(칸 {first['칸']}, 붐빈 {first['붐빈칸']})")
        for m, v in a.items():
            print(f"    {m:34s} F1 {v['F1']:5.1f} 맞음 {v['맞음']:5.1f} 잡음 {v['잡음']:5.1f} 헛경보 {v['헛경보']:5d} WAPE {v['WAPE']:5.2f}%")
for k2, v in cpick.items(): print('  c', k2, v)
for k2, v in wins.items(): print('  주별', k2, v)
