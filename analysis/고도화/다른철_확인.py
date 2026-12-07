# 고른 최종 방법을 고치지 않고, 아직 점수를 잰 적 없는 다른 철(겨울·봄)에서 기획안 방식·그대로와 견줌(12/08 새벽)
# 실행: python3 -I analysis/고도화/다른철_확인.py <cache.pkl> <기획안 방식 pred.pkl> <최종 AI pred.pkl> <섞기 w>
# 섞기 w와 경보 기준(평소의 1.10배)은 고르기 기간에서 정한 값 그대로 씀, 여기서 다시 고르지 않음
import sys, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); B = pd.read_pickle(sys.argv[2]); A = pd.read_pickle(sys.argv[3]); W = float(sys.argv[4])
DONGS = sorted(C['code2org']); HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
KI = {h: i for i, h in enumerate(HRS)}; K18 = KI[18]; NK = len(HRS)
G = C['age'].copy(); G = G[G['시'].isin(HRS)]; G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
NIGHTS = pd.date_range(G['밤'].min(), G['밤'].max(), freq='D'); NI = {n: i for i, n in enumerate(NIGHTS)}; DI = {c: i for i, c in enumerate(DONGS)}
POP = np.full((len(NIGHTS), len(DONGS), NK), np.nan)
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
POP[g['밤'].map(NI).values, g['행정동코드'].map(DI).values, g['시'].map(KI).values] = g['생활인구합계'].values
def shift(X, k): Y = np.full_like(X, np.nan); Y[k:] = X[:-k]; return Y
with np.errstate(all='ignore'): RT = POP / np.nanmean(np.stack([shift(POP, k) for k in (7, 14, 21, 28)]), axis=0)
key = ['밤', 'd', 'kt', 'kh']
M = A[key + ['인구', '평균4', '붐빔', '예보', '경보', '지난주']].merge(B[key + ['경보']].rename(columns={'경보': '기획안'}), on=key, how='inner')
rt = RT[M['밤'].map(NI).values, M['d'].values, M['kt'].values]
M['그대로비'] = np.where(np.isnan(rt), M['예보'] / M['평균4'], rt); M['AI비'] = M['예보'] / M['평균4']  # 그대로 값이 빈 칸이면 섞기는 AI만 씀
M['그대로빈칸'] = np.isnan(rt)  # 「1시간 전 그대로」 견줌에서는 이 칸을 빼고 셈(AI 값이 섞여 들어가지 않게)
M['섞기'] = (W * M['AI비'] + (1 - W) * M['그대로비']) > 1.1; M['그대로'] = M['그대로비'] > 1.1; M['지난주경보'] = M['지난주'] > M['평균4'] * 1.1
M['앞'] = M['kh'] - M['kt']
def f1(b, f):
    tp = int((b & f).sum()); return f"{200 * tp / max(int(b.sum()) + int(f.sum()), 1):.1f}({100 * tp / max(int(b.sum()), 1):.0f}/{100 * tp / max(int(f.sum()), 1):.0f})"
P = {'1시간 앞': (M['앞'] == 1) & (M['kt'] >= K18), '2시간 앞': (M['앞'] == 2) & (M['kt'] >= K18), '저녁 6시': M['kt'] == K18, '낮 12시': M['kt'] == 0}
WINS = {'전체': (M['밤'] >= '2000-01-01'), '겨울(12/29~2/22)': (M['밤'] < '2026-02-23'), '봄(2/23~6/14)': (M['밤'] >= '2026-02-23')}
print(f"밤 {M['밤'].min().date()} ~ {M['밤'].max().date()}, {M['밤'].nunique()}밤, 칸 안 숫자는 F1(적중/맞은 비율)")
for wn, wm in WINS.items():
    print(f"\n[{wn}]")
    for pn, pm in P.items():
        X = M[pm & wm]; b = X['붐빔'].values
        row = [f"기획안 방식 {f1(b, X['기획안'].values)}", f"최종 AI {f1(b, X['경보'].values)}"]
        if pn == '1시간 앞': row.append(f"최종(섞기) {f1(b, X['섞기'].values)}")
        if pn != '낮 12시': Y = X[~X['그대로빈칸']]; row.append(f"1시간 전 그대로 {f1(Y['붐빔'].values, Y['그대로'].values)}" + (f"(빈 칸 {int(X['그대로빈칸'].sum())} 뺌)" if X['그대로빈칸'].any() else ''))
        if pn == '1시간 앞': row.append(f"지난주 그대로 {f1(b, X['지난주경보'].values)}")
        print(f"  {pn}(붐빈 {int(b.sum())}칸): " + ', '.join(row))
# 특별한 밤: 붐빈 칸 중 1시간 앞에 맞힌 수
SP = {'연말 12/31': ['2025-12-31'], '설 연휴(2/13~2/18)': [f'2026-02-{d}' for d in range(13, 19)], '삼일절(2/28~3/2)': ['2026-02-28', '2026-03-01', '2026-03-02'],
      '어린이날(5/4~5/5)': ['2026-05-04', '2026-05-05'], '부처님오신날(5/23~5/25)': ['2026-05-23', '2026-05-24', '2026-05-25'], '지방선거(6/2~6/3)': ['2026-06-02', '2026-06-03']}
print("\n[특별한 밤, 1시간 앞, 붐빈 칸 중 맞힌 수 / 헛경보 수]")
one = M[P['1시간 앞']]
for sn, ds in SP.items():
    X = one[one['밤'].isin(pd.to_datetime(ds))]; b = X['붐빔'].values
    if len(X) == 0: print(f"  {sn}: 자료 없음"); continue
    cell = lambda f: f"{int((b & f).sum())}/{int(b.sum())}, 헛 {int((~b & f).sum())}"
    print(f"  {sn}: 기획안 방식 {cell(X['기획안'].values)} | 최종 {cell(X['섞기'].values)} | 그대로 {cell(X['그대로'].values)}")
