# 상황 따라 섞기 고르기(12/14 밤, ② 평소 수준이 바뀌는 때 보정): 평소 수준이 바뀐 신호가 있으면 지금 값(또는 흐름 따라가기)을 더 믿음
# 섞기 = w × AI 비율 + (1 − w) × 짝 비율, 붐빔 판정은 1.10배(붐빔 정의 그대로), 신호가 켜진 칸은 w2, 아닌 칸은 w1
# 신호: 새벽(맞힐 시각 1~3시), 달력(명절 3주 안·개강 3주 안·기준 4주 속 쉬는 날), 사흘(최근 사흘 밤 평균 ÷ 지난 4주 평균이 1에서 τ 넘게 벗어남), 어제(어제 밤), 서울(지금 서울 전체)
# 고르기 기간 안에서만 고름: 전체에서 고른 값, 앞(2024)에서 골라 뒤(2025)에서 잰 값, 뒤에서 골라 앞에서 잰 값을 함께 냄(같은 법으로 고른 고정 w와 견줌)
# 실행: python3 -I analysis/고도화/섞기47.py <이름=pred.pkl> [...]  (예보 시각: 1시간 앞은 짝 그대로, 2시간 앞·저녁 6시·낮 12시는 짝 흐름)
import sys, os, numpy as np, pandas as pd
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
K18 = 6
WG = np.round(np.arange(0, 1.001, 0.1), 1)
TAUS = (0.03, 0.05, 0.08, 0.10, 0.15)
KINDS = os.environ.get('SIGNAL', '새벽,달력,사흘,어제,서울').split(',')  # 환경 변수 SIGNAL=새벽 처럼 하나만 볼 수 있음
HZ = {'1시간 앞': (lambda X: (X['kh'] - X['kt'] == 1) & (X['kt'] >= K18), ('그대로', '흐름')), '2시간 앞': (lambda X: (X['kh'] - X['kt'] == 2) & (X['kt'] >= K18), ('그대로', '흐름')),
      '저녁 6시': (lambda X: X['kt'] == K18, ('흐름',)), '낮 12시': (lambda X: X['kt'] == 0, ('흐름',))}
def f1v(b, f):
    tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1)
def signal(X, kind, tau):
    if kind == '새벽': return (X['kh'] >= 13).values  # 맞힐 시각이 새벽 1~3시(결과12의 「새벽 따로 섞기」)
    if kind == '달력': return ((X['명절뒤'] <= 21) | (X['명절까지'] <= 7) | (X['개강뒤'] <= 21) | (X['기준속쉼'] >= 1)).values
    col = {'사흘': '사흘밤비', '어제': '어제밤비', '서울': '서울지금비'}[kind]
    return (np.abs(X[col] - 1) > tau).fillna(False).values
def fixed_best(X, ai, pr):
    b = X['붐빔'].values
    return max((f1v(b, (w * ai + (1 - w) * pr) > 1.1), w) for w in WG)
def adapt_best(X, ai, pr):
    b = X['붐빔'].values; best = None
    for kind in KINDS:
        for tau in (TAUS if kind not in ('달력', '새벽') else (0,)):
            s = signal(X, kind, tau)
            if s.sum() == 0: continue
            # 신호 칸과 나머지 칸은 따로 고를 수 있음(F1은 합쳐서 셈이라 둘을 함께 찾음)
            for w1 in WG:
                r1 = w1 * ai + (1 - w1) * pr
                for w2 in WG:
                    r = np.where(s, w2 * ai + (1 - w2) * pr, r1)
                    f = f1v(b, r > 1.1)
                    if best is None or f > best[0]: best = (f, kind, tau, w1, w2)
    return best
def apply(X, ai, pr, rule):
    _, kind, tau, w1, w2 = rule; s = signal(X, kind, tau)
    return np.where(s, w2 * ai + (1 - w2) * pr, w1 * ai + (1 - w1) * pr)

for a in sys.argv[1:]:
    nm, p = a.split('=', 1)
    R = pd.read_pickle(p)
    if ((R['밤'] < SEL0) | (R['밤'] > SEL1)).any(): raise SystemExit(f'봉인: {p} 에 고르기 기간 밖 밤이 있음')
    R = R[R['그대로비'].notna() & R['흐름비'].notna()]
    R = R[~((R['밤'] >= '2024-07-01') & (R['밤'] <= '2024-09-29'))]  # 자료 계단 주는 채점에서 뺌(채점47.py와 같음)
    FR, BK = R['밤'] <= '2024-12-29', R['밤'] >= '2024-12-30'
    print(f'\n=== {nm}')
    for hn, (hf, partners) in HZ.items():
        H = R[hf(R)]
        for partner in partners:
            pcol = '그대로비' if partner == '그대로' else '흐름비'
            Xa, Xf, Xb = H, H[FR.loc[H.index].values], H[BK.loc[H.index].values]
            if min(len(Xf), len(Xb)) == 0: print('  앞이나 뒤가 비어 건너뜀'); continue
            ai = lambda X: (X['예보'] / X['평균4']).values; pr = lambda X: X[pcol].values
            fa = fixed_best(Xa, ai(Xa), pr(Xa)); ff = fixed_best(Xf, ai(Xf), pr(Xf)); fb = fixed_best(Xb, ai(Xb), pr(Xb))
            aa = adapt_best(Xa, ai(Xa), pr(Xa)); af = adapt_best(Xf, ai(Xf), pr(Xf)); ab = adapt_best(Xb, ai(Xb), pr(Xb))
            bF, bB = Xf['붐빔'].values, Xb['붐빔'].values
            fix_bk = f1v(bB, (ff[1] * ai(Xb) + (1 - ff[1]) * pr(Xb)) > 1.1); fix_fr = f1v(bF, (fb[1] * ai(Xf) + (1 - fb[1]) * pr(Xf)) > 1.1)
            ad_bk = f1v(bB, apply(Xb, ai(Xb), pr(Xb), af) > 1.1); ad_fr = f1v(bF, apply(Xf, ai(Xf), pr(Xf), ab) > 1.1)
            print(f"  {hn} 짝 {partner}: 고정 w 전체 {fa[0]:.1f}(w {fa[1]}) | 상황 따라 전체 {aa[0]:.1f}({aa[1]} τ{aa[2]} 보통 w {aa[3]} 신호 w {aa[4]})")
            print(f"      앞→뒤: 고정 {fix_bk:.1f}(w {ff[1]}) 상황 {ad_bk:.1f}({af[1]} τ{af[2]} {af[3]}/{af[4]}) | 뒤→앞: 고정 {fix_fr:.1f}(w {fb[1]}) 상황 {ad_fr:.1f}({ab[1]} τ{ab[2]} {ab[3]}/{ab[4]})")
