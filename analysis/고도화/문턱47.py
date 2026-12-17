# 경보 문턱 배수 고르기(12/14 밤 2단계 B-1): 붐빔 정답 기준(실제 > 지난 4주 평균 × 1.10)은 그대로 두고, 경보를 내는 문턱만 예보 > 평균4 × 1.10 × c 로 바꿔 봄
# 케이스(예보 종류)마다 c를 따로 고름: 1시간 앞(AI 0.6 + 1시간 전 그대로 0.4로 섞은 뒤), 저녁 6시(AI 혼자), 낮 12시(AI 혼자), 2시간 앞(참고)
# 시각대 둘로 나눠 고르기도 함: 저녁(맞힐 시각 18~23시) / 늦은 밤(0~3시)
# 고르기 기간 안에서만: 87주 전체에서 고른 c, 앞(2024)에서 골라 뒤(2025)에서 잰 값, 뒤에서 골라 앞에서 잰 값을 c = 1(지금)과 견줌
# 봉인: 예보 파일에 고르기 기간 밖 밤이 있으면 멈춤(최종 시험 기간은 이 파일로 채점하지 않음)
# 실행: python3 -I analysis/고도화/문턱47.py <출력.json> 이름=<pred.pkl> [이름=<pred.pkl> ...]  (환경 변수 W1=0.6: 1시간 앞 섞기 무게, PROB=1: 분류 확률로 경보, W6·W12·W2: 저녁 6시·낮 12시·2시간 앞을 흐름 따라가기와 섞는 무게(기본 1, 섞지 않음), CSTEP=0.005: c 눈금, TWO=0: 시각대 둘 나누기 끔)
import sys, os, json, numpy as np, pandas as pd
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
K18 = 6
W1 = float(os.environ.get('W1', '0.6'))
CSTEP = float(os.environ.get('CSTEP', '0.01'))  # c 눈금(기본 0.01, 0.005로 더 잘게 볼 수 있음)
CG = np.round(np.arange(0.80, 1.2001, CSTEP), 3)
PROB = os.environ.get('PROB') == '1'  # 1이면 예보 파일의 「확률」 칸(실험48.py cls)으로 경보를 냄, c 눈금을 0.4~1.4(확률 0.2~0.7)로 넓힘
if PROB: CG = np.round(np.arange(0.40, 1.4001, CSTEP), 3)
OUTJ = sys.argv[1]

def f1(b, f):
    tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1)
def detail(b, f):
    tp = int((b & f).sum())
    return dict(F1=round(200 * tp / max(int(b.sum()) + int(f.sum()), 1), 2), 맞음=round(100 * tp / max(int(f.sum()), 1), 1), 잡음=round(100 * tp / max(int(b.sum()), 1), 1),
                헛경보=int((f & ~b).sum()), 경보=int(f.sum()))

def best_c(b, r):
    sc = [(f1(b, r > 1.1 * c), -abs(c - 1), c) for c in CG]  # 같은 F1이면 1에 가까운 c
    return max(sc)[2]
def best_c2(b, r, late):
    # 저녁·늦은 밤 따로: F1은 합쳐서 세므로 둘을 함께 찾음
    best = None
    for c1 in CG:
        f_e = r > 1.1 * c1
        for c2 in CG:
            f = np.where(late, r > 1.1 * c2, f_e)
            v = (f1(b, f), -abs(c1 - 1) - abs(c2 - 1), c1, c2)
            if best is None or v > best: best = v
    return best[2], best[3]
def alarm2(r, late, c1, c2): return np.where(late, r > 1.1 * c2, r > 1.1 * c1)

res = {}
for a in sys.argv[2:]:
    nm, p = a.split('=', 1)
    R = pd.read_pickle(p)
    if ((R['밤'] < SEL0) | (R['밤'] > SEL1)).any(): raise SystemExit(f'봉인: {p} 에 고르기 기간 밖 밤이 있어 쓰지 않음')
    R = R[R['그대로비'].notna() & R['흐름비'].notna() & R['예보'].notna()]
    R = R[~((R['밤'] >= '2024-07-01') & (R['밤'] <= '2024-09-29'))]  # 자료 계단 13주는 채점에서 뺌(채점47.py와 같음)
    R['앞'] = R['kh'] - R['kt']
    cases = {'1시간 앞': (R['앞'] == 1) & (R['kt'] >= K18), '2시간 앞': (R['앞'] == 2) & (R['kt'] >= K18), '저녁 6시': R['kt'] == K18, '낮 12시': R['kt'] == 0}
    res[nm] = {}
    print(f'\n=== {nm}')
    for cn, cm in cases.items():
        X = R[cm]
        if len(X) == 0: continue
        ai = (X['예보'] / X['평균4']).values
        r = W1 * ai + (1 - W1) * X['그대로비'].values if cn == '1시간 앞' else ai
        wf = float(os.environ.get({'저녁 6시': 'W6', '낮 12시': 'W12', '2시간 앞': 'W2'}.get(cn, '-'), '1'))  # 흐름 따라가기와 섞기(1이면 AI 혼자)
        if wf < 1: r = wf * ai + (1 - wf) * X['흐름비'].values
        if PROB: r = X['확률'].values * 2.2  # 분류 모델(cls): 경보 = 확률 > 0.5 × c 와 같게 바꿔 씀
        b = X['붐빔'].values; late = (X['kh'] >= 12).values
        fr = (X['밤'] <= '2024-12-29').values; bk = ~fr
        out = {}
        # 한 c
        ca, cf, cb = best_c(b, r), best_c(b[fr], r[fr]), best_c(b[bk], r[bk])
        out['한c'] = dict(c전체=float(ca), c앞=float(cf), c뒤=float(cb),
            지금_전체=detail(b, r > 1.1), 지금_앞=detail(b[fr], r[fr] > 1.1), 지금_뒤=detail(b[bk], r[bk] > 1.1),
            고른c_전체=detail(b, r > 1.1 * ca), 고른c_앞=detail(b[fr], r[fr] > 1.1 * ca), 고른c_뒤=detail(b[bk], r[bk] > 1.1 * ca),
            앞에서골라뒤에서잼=round(f1(b[bk], r[bk] > 1.1 * cf), 2), 뒤에서골라앞에서잼=round(f1(b[fr], r[fr] > 1.1 * cb), 2))
        # 시각대 둘
        if os.environ.get('TWO', '1') == '0': c1a = c2a = c1f = c2f = c1b = c2b = ca
        else: c1a, c2a = best_c2(b, r, late)
        if os.environ.get('TWO', '1') != '0': c1f, c2f = best_c2(b[fr], r[fr], late[fr]); c1b, c2b = best_c2(b[bk], r[bk], late[bk])
        out['둘c'] = dict(c전체=[float(c1a), float(c2a)], c앞=[float(c1f), float(c2f)], c뒤=[float(c1b), float(c2b)],
            고른c_전체=detail(b, alarm2(r, late, c1a, c2a)), 고른c_앞=detail(b[fr], alarm2(r[fr], late[fr], c1a, c2a)), 고른c_뒤=detail(b[bk], alarm2(r[bk], late[bk], c1a, c2a)),
            앞에서골라뒤에서잼=round(f1(b[bk], alarm2(r[bk], late[bk], c1f, c2f)), 2), 뒤에서골라앞에서잼=round(f1(b[fr], alarm2(r[fr], late[fr], c1b, c2b)), 2))
        # c에 따른 F1 곡선(전체·앞·뒤)
        out['곡선'] = {f'{c:.2f}': [round(f1(b, r > 1.1 * c), 2), round(f1(b[fr], r[fr] > 1.1 * c), 2), round(f1(b[bk], r[bk] > 1.1 * c), 2)] for c in CG[::2]}
        res[nm][cn] = out
        o1, o2 = out['한c'], out['둘c']
        print(f"  {cn}: 지금 F1 {o1['지금_전체']['F1']:.2f}(앞 {o1['지금_앞']['F1']:.2f} 뒤 {o1['지금_뒤']['F1']:.2f}) 헛경보 {o1['지금_전체']['헛경보']}")
        print(f"    한 c={ca:.2f}: F1 {o1['고른c_전체']['F1']:.2f}(앞 {o1['고른c_앞']['F1']:.2f} 뒤 {o1['고른c_뒤']['F1']:.2f}) 맞음 {o1['고른c_전체']['맞음']} 잡음 {o1['고른c_전체']['잡음']} 헛경보 {o1['고른c_전체']['헛경보']}"
              f" | 앞 c={cf:.2f}→뒤 {o1['앞에서골라뒤에서잼']:.2f}(지금 {o1['지금_뒤']['F1']:.2f}), 뒤 c={cb:.2f}→앞 {o1['뒤에서골라앞에서잼']:.2f}(지금 {o1['지금_앞']['F1']:.2f})")
        print(f"    둘 c={c1a:.2f}/{c2a:.2f}: F1 {o2['고른c_전체']['F1']:.2f}(앞 {o2['고른c_앞']['F1']:.2f} 뒤 {o2['고른c_뒤']['F1']:.2f}) 헛경보 {o2['고른c_전체']['헛경보']}"
              f" | 앞 {c1f:.2f}/{c2f:.2f}→뒤 {o2['앞에서골라뒤에서잼']:.2f}, 뒤 {c1b:.2f}/{c2b:.2f}→앞 {o2['뒤에서골라앞에서잼']:.2f}")
json.dump(res, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
