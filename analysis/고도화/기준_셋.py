# 센 비교 상대 셋과 AI를 같은 칸·같은 기간에서 견줌(12/14, 본선 심사 지적 「예보를 약한 기준과만 견줬어요」 검토용, 서비스는 안 고침)
# 비교 상대
#   지난주 그대로: 지난주 같은 요일·시각 값(기획안 v55가 견준 것)
#   1시간 전 그대로: 지금 평소 대비가 10% 넘으면 앞으로도 붐빈다고 봄(지금 값을 이어 씀)
#   흐름 따라가기: 지금 값 × 지난 4주 같은 요일 그 시각부터의 변화 비율(시간마다 가운데값을 차례로 곱함), 실시간 밤 앱이 쓰는 규칙(src/shape.json)과 같은 방식을 동마다 셈
#   AI: 최종 방법(변화율 목표 + 가까운 시간), 1시간 앞은 지금 값과 섞기(w 0.6)
# 흔들림: 실시간 자료가 흔들리면(줄마다 exp(N(0,σ)), 기준_흔들림.py와 같은 식) 지금 값을 쓰는 두 규칙이 얼마나 무너지는지 고르기 기간에서 잼
# 실행: python3 -I analysis/고도화/기준_셋.py <cache.pkl> <최종 AI pred.pkl> <기획안 방식 pred.pkl> <이름> [봉인]
#   6~11월: pred는 hi/r7(최종)·hi/r1 base_num(기획안 방식), 겨울·봄: hi/r8 둘(LAST=2026-06-14로 다시 배운 것, 이 기간은 24주 모두 처음 보는 밤)
#   봉인: 확인 기간(16~23주)도 냄. 6~11월 자료는 확인 기간을 이미 12/08에 한 번 열었음(결과12 7절), 여기서 아무것도 다시 고르지 않음
import sys, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); A = pd.read_pickle(sys.argv[2]); B = pd.read_pickle(sys.argv[3]); NAME = sys.argv[4]; SEAL = '봉인' in sys.argv
W = 0.6
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
L4 = np.stack([shift(POP, k) for k in (7, 14, 21, 28)])
with np.errstate(all='ignore'):
    MEAN4 = np.nanmean(L4, axis=0); RT = POP / MEAN4
    STEP = L4[:, :, :, 1:] / L4[:, :, :, :-1]  # 지난 4주 같은 요일 밤마다 h → h+1 비율
    MED = np.nanmedian(STEP, axis=0)  # (밤, 동, 15) 가운데값
key = ['밤', 'd', 'kt', 'kh']
M = A[key + ['인구', '평균4', '붐빔', '예보', '경보', '지난주', '주']].merge(B[key + ['경보']].rename(columns={'경보': '기획안'}), on=key, how='inner')
n = M['밤'].map(NI).values; d = M['d'].values; kt = M['kt'].values; kh = M['kh'].values
M['그대로비'] = RT[n, d, kt]
cum = np.ones(len(M))
for j in range(NK - 1):
    use = (kt <= j) & (j < kh)
    cum = np.where(use, cum * MED[n, d, np.minimum(j, NK - 2)], cum)
M['흐름비'] = POP[n, d, kt] * cum / M['평균4']
M['AI비'] = M['예보'] / M['평균4']
M['빈칸'] = np.isnan(M['그대로비']) | np.isnan(M['흐름비'])
M = M[~M['빈칸']].copy()  # 셋 모두 값이 있는 칸만(같은 칸에서 견줌)
M['지금붐빔'] = M['그대로비'] > 1.1
M['앞'] = M['kh'] - M['kt']
def f1(b, f):
    tp = int((b & f).sum()); return 200 * tp / max(int(b.sum()) + int(f.sum()), 1), 100 * tp / max(int(b.sum()), 1), 100 * tp / max(int(f.sum()), 1)
def fmt(x): return f"{x[0]:.1f}({x[1]:.0f}/{x[2]:.0f})"
P = {'1시간 앞': (M['앞'] == 1) & (M['kt'] >= K18), '2시간 앞': (M['앞'] == 2) & (M['kt'] >= K18), '저녁 6시': M['kt'] == K18, '낮 12시': M['kt'] == 0}
PER = {'고르기(0~15주)': (M['주'] >= 0) & (M['주'] < 16)}
if SEAL: PER['확인(16~23주)'] = M['주'] >= 16; PER['전체(0~23주)'] = M['주'] >= 0
print(f"[{NAME}] 밤 {M['밤'].min().date()} ~ {M['밤'].max().date()}, 칸 안 숫자는 F1(적중/맞은 비율), 셋 모두 값 있는 칸만")
for pn_, pm_ in PER.items():
    print(f"\n== {pn_}")
    for hn, hm in P.items():
        X = M[hm & pm_]; b = X['붐빔'].values; now = X['지금붐빔'].values
        rules = {'지난주 그대로': (X['지난주'] > X['평균4'] * 1.1).values, '1시간 전 그대로': now, '흐름 따라가기': (X['흐름비'] > 1.1).values,
                 '기획안 방식': X['기획안'].values, 'AI만': X['경보'].values}
        if hn == '1시간 앞': rules['AI+지금 섞기'] = ((W * X['AI비'] + (1 - W) * X['그대로비']) > 1.1).values
        on = b & ~now; off = ~b & now
        print(f"  {hn}(붐빈 {int(b.sum())}칸, 새로 붐빔 {int(on.sum())}, 붐빔 끝 {int(off.sum())})")
        for rn, f in rules.items():
            print(f"    {rn:10s} F1 {fmt(f1(b, f))} · 새로 붐빔 미리 잡음 {int((f & on).sum())} · 붐빔 끝 헛경보 {int((f & off).sum())}")
# 흔들림(고르기 기간, 1시간 앞·저녁 6시): 지금 값에 흔들림을 넣으면 그대로·흐름 따라가기 모두 그 값을 씀
print("\n== 흔들림(고르기 기간, 다섯 번 평균 F1), AI는 결과12 6절 5차 숫자(흔들린 자료로 다시 배움)")
for hn in ('1시간 앞', '저녁 6시'):
    X = M[P[hn] & PER['고르기(0~15주)']]; b = X['붐빔'].values
    for s in (0.03, 0.05, 0.10):
        r1, r2 = [], []
        for k in range(5):
            E = np.exp(np.random.default_rng(k).normal(0, s, POP.shape))  # 같은 동·밤·시각은 같은 흔들림(저녁 6시 예보 여러 시각이 한 값을 씀)
            e = E[X['밤'].map(NI).values, X['d'].values, X['kt'].values]
            r1.append(f1(b, X['그대로비'].values * e > 1.1)[0]); r2.append(f1(b, X['흐름비'].values * e > 1.1)[0])
        print(f"  {hn} σ={s:.2f}: 1시간 전 그대로 {np.mean(r1):.1f}, 흐름 따라가기 {np.mean(r2):.1f}")
