# 2단계 채점(12/14 밤, 채점47.py를 바탕으로 새로 씀): 케이스(1시간 앞·저녁 6시·낮 12시)마다 따로 고른 「새 최종 방법」과 비교 상대를 같은 칸에서 잼
# 새 최종 방법 적는 법: --새 "케이스|예보 이름|섞기 w|문턱 c"  예) --새 "1시간 앞|새AI|0.6|1.00"  --새 "저녁 6시|새AI|1|0.99"
#   섞기 w: AI 비율 × w + 「1시간 전 그대로」 비율 × (1 − w), 1이면 AI 혼자 / 문턱 c: 경보 = 섞은 비율 > 1.10 × c (붐빔 정답 기준 1.10은 그대로)
# 비교 상대: 지난주 그대로, 1시간 전 그대로, 흐름 따라가기, 기획안(base:num), 지금 AI(12/08 방법을 47개월로 배움, 이름 지금AI), 12/08 판 그대로(같은 방법을 2025.9.30 이후 자료로만 배움, 이름 1208판)
#   두 12/08 줄 모두 1시간 앞은 AI 0.6 + 그대로 0.4로 섞고 문턱 1.10
# 기간: FINAL_TEST=open_stage2 이면 최종 시험 48주(2025.12.29~2026.11.29)와 철 넷(verify.json과 같은 경계), 아니면 고르기 기간(시험용, 계단 13주 뺌)
# 함께 내는 것: 새붐빔(저녁 6시엔 평소 수준(그대로비 ≤ 1.1)이다가 그날 밤 붐빈 칸을 저녁 6시에 미리 붐빔이라 한 수), 주마다·동마다·번화가마다 AI가 흐름 따라가기보다 F1이 높은 수
# 실행: [FINAL_TEST=open_stage2] python3 -I analysis/고도화/채점48.py <출력.json> <code2org.json> 이름=<pred.pkl> ... --새 "..." ...
import sys, os, json, numpy as np, pandas as pd
FINAL = os.environ.get('FINAL_TEST') == 'open_stage2'
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
FIN0 = pd.Timestamp('2025-12-29')
K18 = 6
OUTJ, ORGJ = sys.argv[1], sys.argv[2]
args = sys.argv[3:]
NEW = [args[i + 1] for i, a in enumerate(args) if a == '--새']
preds = [a.split('=', 1) for a in args if '=' in a and not a.startswith('--') and a not in NEW]
code2org = json.load(open(ORGJ, encoding='utf-8'))  # {동 순번: [코드, 동 이름, 번화가]}
key = ['밤', 'd', 'kt', 'kh']
M = None
for nm, p in preds:
    R = pd.read_pickle(p)
    if not FINAL:
        if ((R['밤'] < SEL0) | (R['밤'] > SEL1)).any(): raise SystemExit(f'봉인: {p} 에 고르기 기간 밖 밤이 있어 채점하지 않음')
    else:
        R = R[R['기간'] == '최종']
    keep = R[key + ['예보', '경보']].rename(columns={'예보': nm + '_예보', '경보': nm + '_경보'})
    if M is None: M = R[key + ['인구', '평균4', '붐빔', '주', '지난주', '그대로비', '흐름비']].merge(keep, on=key)
    else: M = M.merge(keep, on=key, how='inner')
M = M[M['그대로비'].notna() & M['흐름비'].notna()].copy()
if not FINAL: M = M[~((M['밤'] >= '2024-07-01') & (M['밤'] <= '2024-09-29'))].copy()  # 고르기 기간 시험 때만: 계단 13주 뺌(채점47.py와 같음)
M['앞'] = M['kh'] - M['kt']
NAMES = [nm for nm, _ in preds]
for nm in NAMES: M[nm + '_비'] = M[nm + '_예보'] / M['평균4']
M['지금붐빔'] = M['그대로비'] > 1.1
HZ = {'1시간 앞': (M['앞'] == 1) & (M['kt'] >= K18), '저녁 6시': M['kt'] == K18, '낮 12시': M['kt'] == 0}
T = lambda a, b: (M['밤'] >= a) & (M['밤'] <= b)
if FINAL:
    WIN = {'최종 48주(2025.12.29~2026.11.29)': T('2025-12-29', '2026-11-29'), '겨울 16주(12~4월)': T('2025-12-29', '2026-04-19'), '봄 8주(4~6월)': T('2026-04-20', '2026-06-14'),
           '여름 16주(6~10월)': T('2026-06-15', '2026-10-04'), '가을 8주(10~11월)': T('2026-10-05', '2026-11-29')}
else:
    WIN = {'고르기 전체(87주)': T('2024-01-01', '2025-11-30'), '앞(2024)': T('2024-01-01', '2024-12-29'), '뒤(2025.1~11)': T('2024-12-30', '2025-11-30')}
spec = {}
for s in NEW:
    hz, nm, w, c = s.split('|'); spec[hz] = (nm, float(w), float(c))

def metr(X, ratio, alarm):
    b = X['붐빔'].values; f = np.asarray(alarm, bool); now = X['지금붐빔'].values
    tp = int((b & f).sum()); pred_pop = np.asarray(ratio, float) * X['평균4'].values; pop = X['인구'].values; ok = np.isfinite(pred_pop)
    return dict(F1=round(200 * tp / max(int(b.sum()) + int(f.sum()), 1), 1), 맞음=round(100 * tp / max(int(f.sum()), 1), 1), 잡음=round(100 * tp / max(int(b.sum()), 1), 1),
                헛경보=int((f & ~b).sum()), 경보=int(f.sum()), 인원오차=round(100 * np.abs(pred_pop[ok] - pop[ok]).sum() / pop[ok].sum(), 2),
                새로붐빔=int((b & ~now).sum()), 새로붐빔잡음=int((f & b & ~now).sum()), 붐빈칸=int(b.sum()), 칸=int(len(b)))
def methods(X, hz):
    out = {'지난주 그대로': (X['지난주'] / X['평균4'], X['지난주'] > X['평균4'] * 1.1), '1시간 전 그대로': (X['그대로비'], X['그대로비'] > 1.1),
           '흐름 따라가기': (X['흐름비'], X['흐름비'] > 1.1)}
    if '기획안' in NAMES: out['기획안 방식'] = (X['기획안_비'], X['기획안_비'] > 1.1)
    for nm, show in AIC.items():  # 12/08 방법 비교 줄: 1시간 앞은 AI 0.6 + 그대로 0.4, 문턱 1.10
        if nm not in NAMES: continue
        r = 0.6 * X[nm + '_비'] + 0.4 * X['그대로비'] if hz == '1시간 앞' else X[nm + '_비']
        out[show] = (r, r > 1.1)
    if hz in spec:
        nm, w, c = spec[hz]; r = w * X[nm + '_비'] + (1 - w) * X['그대로비']
        out['AI 새 방법'] = (r, r > 1.1 * c)
    return out
AIC = {'1208판': '12/08 판 그대로(2025.9.30부터 배움)', '지금AI': '12/08 방법 + 47개월 자료'}
def f1v(b, f):
    tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1)
def wins(X, hz, by):
    # 묶음(주·동·번화가)마다 AI F1이 흐름 따라가기보다 높은 수, 붐빈 칸이 하나도 없는 묶음은 셈에서 뺌
    out = {}
    for ai in ['AI 새 방법'] + [AIC[n] for n in AIC if n in NAMES]:
        a = b_ = e = 0; L = []
        for k, Y in X.groupby(by):
            bb = Y['붐빔'].values
            if bb.sum() == 0: continue
            m = methods(Y, hz)
            if ai not in m: break
            fa = round(f1v(bb, np.asarray(m[ai][1])), 1); ff = round(f1v(bb, np.asarray(m['흐름 따라가기'][1])), 1)
            a += fa > ff; b_ += fa < ff; e += fa == ff; L.append([str(k), fa, ff])
        else:
            out[ai] = dict(ai=int(a), 흐름=int(b_), 같음=int(e), 모두=int(a + b_ + e), 목록=L)
    return out

M['동'] = M['d'].map(lambda i: code2org[str(i)][1]); M['번화가'] = M['d'].map(lambda i: code2org[str(i)][2])
res = {}
for wn, wm in WIN.items():
    res[wn] = {}
    for hn, hm in HZ.items():
        X = M[wm & hm]
        if len(X) == 0: continue
        res[wn][hn] = {mn: metr(X, r, a) for mn, (r, a) in methods(X, hn).items()}
        res[wn][hn]['_주마다'] = wins(X, hn, '주'); res[wn][hn]['_동마다'] = wins(X, hn, '동'); res[wn][hn]['_번화가마다'] = wins(X, hn, '번화가')
json.dump({'최종시험': FINAL, '칸': int(len(M)), '밤': [str(M['밤'].min().date()), str(M['밤'].max().date())], '새 방법': {k: dict(예보=v[0], 섞기w=v[1], 문턱c=v[2]) for k, v in spec.items()},
           '결과': res}, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
rows = [dict(기간=wn, 예보=hn, 방법=mn, **v) for wn, a in res.items() for hn, b in a.items() for mn, v in b.items() if not mn.startswith('_')]
pd.DataFrame(rows).to_csv(OUTJ.replace('.json', '.csv'), index=False, encoding='utf-8-sig')
print(f"{'최종 시험' if FINAL else '고르기 기간(시험)'} 칸 {len(M)}, 밤 {M['밤'].min().date()} ~ {M['밤'].max().date()}")
for wn, a in res.items():
    print(f'\n== {wn}')
    for hn, b in a.items():
        first = b['흐름 따라가기']
        print(f"  {hn}(붐빈 {first['붐빈칸']}칸 / {first['칸']}칸, 새로 붐빔 {first['새로붐빔']})")
        for mn, v in b.items():
            if mn.startswith('_'): continue
            print(f"    {mn:16s} F1 {v['F1']:5.1f} 맞음 {v['맞음']:5.1f} 잡음 {v['잡음']:5.1f} 헛경보 {v['헛경보']:5d} 인원오차 {v['인원오차']:5.2f}% 새로붐빔잡음 {v['새로붐빔잡음']}")
        for k in ('_주마다', '_동마다', '_번화가마다'):
            for ai, v in b[k].items(): print(f"    {k[1:]} {ai}: AI {v['ai']} / 흐름 {v['흐름']} / 같음 {v['같음']} (모두 {v['모두']})")
