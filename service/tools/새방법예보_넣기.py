# 시연 밤(data.json·ai.json 「night」)의 AI 예보 두 줄을 새 방법(12/15, 47개월 자료) 예보로 바꿈
# 실행: python3 -I tools/새방법예보_넣기.py <서비스용 새 방법 예보 pkl> <47개월 캐시 cache.pkl> public/data.json src/ai.json
#   n = 낮 12시에 그날 밤 예보(kt=0 줄), r = 1시간 앞 예보(맞힐 시각 − 예보 시각 = 1, 저녁 6시 이후 줄)
#   실제(a)·평소(b)·지난주(l)는 그대로 두고, pkl의 실제 인구가 지금 파일과 같은지 칸마다 맞춰 봄(다르면 멈춤)
#   예보 값에는 문턱 c가 이미 들어 있어야 함(예보 ÷ c, 화면 규칙 「평소의 1.10배 초과면 붐빔」 그대로)
#   성적 칸(night.all)은 같은 규칙으로 다시 셈, 「기획안방식」 줄은 표 값이라 그대로 둠
import json, sys
import pandas as pd
PKL, CACHE, DJ, AJ = sys.argv[1:5]
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
R = pd.read_pickle(PKL)
need = {'d', 'kh', 'kt', '밤', '인구', '평균4', '예보'}
if need - set(R.columns): sys.exit(f'pkl에 열이 없음: {sorted(need - set(R.columns))}')
DONGS = sorted(pd.read_pickle(CACHE)['code2org'])
R['code'] = [DONGS[i] for i in R['d']]
R['시'] = [HRS[i] for i in R['kh']]
R['k'] = R['밤'].dt.strftime('%Y-%m-%d')
r1 = R[(R['kh'] - R['kt'] == 1) & (R['kt'] >= HRS.index(18))].set_index(['k', 'code', '시'])['예보']
r12 = R[R['kt'] == 0].set_index(['k', 'code', '시'])['예보']
act = R[R['kt'] == 0].set_index(['k', 'code', '시'])['인구']
D = json.load(open(DJ, encoding='utf-8')); A = json.load(open(AJ, encoding='utf-8'))
N = D['night']; H = N['h']
bad, miss, ch = [], [], {'n': 0, 'r': 0}
old = json.loads(json.dumps(N['nights']))
for k, n in N['nights'].items():
    for c in N['codes']:
        x = n[c]
        for i, h in enumerate(H):
            key = (k, c, h)
            if key not in r1.index or key not in r12.index:
                miss.append(key); continue
            if abs(round(float(act[key])) - x['a'][i]) > 1: bad.append((key, x['a'][i], round(float(act[key]))))
            for f, src in (('n', r12), ('r', r1)):
                v = round(float(src[key]))
                if v != x[f][i]: ch[f] += 1
                x[f][i] = v
if miss: sys.exit(f'예보 없는 칸 {len(miss)}개, 예 {miss[:3]}')
if bad: sys.exit(f'실제 인구가 지금 파일과 다른 칸 {len(bad)}개, 예 {bad[:3]}')
def f1(nights, f):
    tp = fp = fn = 0
    for n in nights.values():
        for c in N['codes']:
            x = n[c]
            for i in range(len(H)):
                b = x['a'][i] > x['b'][i] * 1.1; p = x[f][i] > x['b'][i] * 1.1
                tp += b and p; fp += p and not b; fn += b and not p
    return round(200 * tp / max(2 * tp + fp + fn, 1), 1), fp
print('바뀐 칸 n', ch['n'], 'r', ch['r'], '/ 시연 밤', len(N['nights']))
for f, nm in (('n', '낮 12시'), ('r', '1시간 앞')):
    print(f'  시연 밤 {len(N["nights"])}개 {nm} F1·헛경보 전 {f1(old, f)} → 후 {f1(N["nights"], f)}')
# 성적 칸: 가을 8주(10/5~11/29) 같은 규칙
WIN = N['all'].get('첫밤', '2026-10-05')
W = R[(R['밤'] >= pd.Timestamp(WIN)) & (R['밤'] <= pd.Timestamp('2026-11-29'))]
def score(X):
    b = X['인구'] > X['평균4'] * 1.1; f = X['예보'] > X['평균4'] * 1.1; tp = int((b & f).sum())
    err = (X['예보'] - X['인구']).abs() / X['인구']
    return dict(맞힘=round(tp / max(int(b.sum()), 1) * 100), 맞은비율=round(tp / max(int(f.sum()), 1) * 100), 크게빗나감=round(float((err > 0.1).mean()) * 100, 1), 붐빈=int(b.sum()))
one = W[(W['kh'] - W['kt'] == 1) & (W['kt'] >= HRS.index(18))]; noon = W[W['kt'] == 0]
print('  성적 칸 전', json.dumps({k: N['all'][k] for k in ('한시간앞', '낮12시')}, ensure_ascii=False))
N['all']['한시간앞'] = score(one); N['all']['낮12시'] = score(noon)
print('  성적 칸 후', json.dumps({k: N['all'][k] for k in ('한시간앞', '낮12시')}, ensure_ascii=False))
for X in (N, A['night']):  # 두 파일의 출처 글은 서로 조금 다름(그대로 두고 자료 기간만 더함)
    if '47개월' not in X['src']: X['src'] = X['src'].replace('다시 배운 AI', '다시 배운 AI(2023.1부터 47개월 자료)')
A['night']['nights'] = N['nights']; A['night']['all'] = N['all']
json.dump(D, open(DJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(A, open(AJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
