# 47개월 시험 채점(12/14 밤): 비교 상대 다섯과 AI 후보를 같은 칸·같은 기간에서 F1·인원 오차·헛경보로 잼
# 비교 상대
#   지난주 그대로: 지난주 같은 요일·시각 인구를 그대로 예보
#   1시간 전 그대로: 지금 「평소 대비」(지금 인구 ÷ 지난 4주 같은 시각 평균)가 앞으로도 같다고 봄, 인원 예보 = 그 비율 × 맞힐 시각의 지난 4주 평균
#   흐름 따라가기: 지금 인구 × 지난 4주 같은 요일 시간별 변화 비율의 가운데값(실시간 밤 앱 규칙)
#   기획안 방식(base:num), 지금 AI(12/08 방법 base+flow+shape+clean:chg:near, 1시간 앞은 지금 값과 w 0.6 섞기)
# 인원 오차는 WAPE(모든 칸의 |예보 인원 − 실제 인원| 합 ÷ 실제 인원 합, %)로 냄, MAPE(칸마다 백분율 오차의 평균)는 참고로 csv에만
# 봉인: 예보 파일에 고르기 기간(2024.01.01~2025.11.30) 밖의 밤이 있으면 멈춤, 최종 시험(2단계)은 환경 변수 FINAL_TEST=open_stage2 일 때만 채점
# 「고르기 전체」는 100주 가운데 자료 계단 13주(2024.7.1~9.29)를 뺀 87주, 「앞(2024)」은 39주, 「뒤(2025.1~11)」는 48주
# 실행: python3 -I analysis/고도화/채점47.py <출력 json> 기획안=<pred.pkl> 지금AI=<pred.pkl> [이름=<pred.pkl> ...] [--섞기 이름:짝:w ...]
#   --고르기섞기: 후보마다 섞기 w를 고르기 기간에서 고르고(앞뒤 나눠 확인도) 결과를 냄
#   섞기 지정: 이름:짝:w[@예보,예보] (짝 = 그대로|흐름), w 자리에 0.7/0.2 처럼 쓰면 보통 시각 0.7, 새벽 1~3시 0.2
import sys, os, json, numpy as np, pandas as pd
FINAL = os.environ.get('FINAL_TEST') == 'open_stage2'  # 2단계에서만: FINAL_TEST=open_stage2
SEL0, SEL1 = pd.Timestamp('2024-01-01'), pd.Timestamp('2025-11-30')
K18 = 6
OUTJ = sys.argv[1]
args = sys.argv[2:]
PICK = '--고르기섞기' in args
preds = [a.split('=', 1) for a in args if '=' in a and not a.startswith('--')]
fixed_blend = [a for a in args if a.count(':') == 2 and '=' not in a]  # 이름:짝:w (짝 = 그대로|흐름)
key = ['밤', 'd', 'kt', 'kh']
M = None
for nm, p in preds:
    R = pd.read_pickle(p)
    if not FINAL:
        bad = (R['밤'] < SEL0) | (R['밤'] > SEL1)
        if bad.any(): raise SystemExit(f'봉인: {p} 에 고르기 기간 밖 밤 {int(bad.sum())}줄이 있어 채점하지 않음')
    else:
        R = R[R['기간'] == '최종']
    keep = R[key + ['예보', '경보']].rename(columns={'예보': nm + '_예보', '경보': nm + '_경보'})
    if M is None:
        M = R[key + ['인구', '평균4', '붐빔', '주', '지난주', '그대로비', '흐름비', '사흘밤비', '어제밤비', '서울지금비', '명절까지', '명절뒤', '개강뒤', '기준속쉼']].merge(keep, on=key)
    else:
        M = M.merge(keep, on=key, how='inner')
M = M[M['그대로비'].notna() & M['흐름비'].notna()].copy()
# 자료 계단(동코드 점검에서 찾음): 2024.7월·9월 이후 파일과 2024.8월 파일의 동별 배분이 달라 달 경계(7/1·8/1·9/1)에서 여러 동이 ±10~33% 계단처럼 바뀜(서울 합계는 그대로)
# 지난 4주 기준이 이 계단을 건너는 밤(2024.07.01~09.29, 13주)은 「붐빔」 자체가 자료 탓이라 모든 방법에서 똑같이 채점에서 뺌, --계단포함 을 붙이면 넣음
STEPOUT = (M['밤'] >= '2024-07-01') & (M['밤'] <= '2024-09-29')
if '--계단포함' not in args: M = M[~STEPOUT].copy()
M['앞'] = M['kh'] - M['kt']
NAMES = [nm for nm, _ in preds]
for nm in NAMES: M[nm + '_비'] = M[nm + '_예보'] / M['평균4']
M['지금붐빔'] = M['그대로비'] > 1.1
HZ = {'1시간 앞': (M['앞'] == 1) & (M['kt'] >= K18), '2시간 앞': (M['앞'] == 2) & (M['kt'] >= K18), '저녁 6시': M['kt'] == K18, '낮 12시': M['kt'] == 0}
T = lambda a, b: (M['밤'] >= a) & (M['밤'] <= b)
if not FINAL:
    WIN = {'고르기 전체': T('2024-01-01', '2025-11-30'), '앞(2024)': T('2024-01-01', '2024-12-29'), '뒤(2025.1~11)': T('2024-12-30', '2025-11-30'),
           '겨울 2024(1/1~4/21, 16주)': T('2024-01-01', '2024-04-21'), '겨울 2025(12/30~4/20, 16주)': T('2024-12-30', '2025-04-20'),
           '설 앞뒤 3주(2024·2025)': T('2024-02-05', '2024-02-25') | T('2025-01-20', '2025-02-09'),
           '개강 3주(2024·2025 봄가을)': T('2024-03-04', '2024-03-24') | T('2024-09-02', '2024-09-22') | T('2025-03-03', '2025-03-23') | T('2025-09-01', '2025-09-21'),
           '추석 앞뒤 3주(2025, 2024는 계단 주라 빠짐)': T('2024-09-09', '2024-09-29') | T('2025-09-29', '2025-10-19'), '연말연시(2024.12.16~2025.1.5)': T('2024-12-16', '2025-01-05')}
else:
    WIN = {'최종 전체(48주)': T('2025-12-29', '2026-11-29'), '겨울 16주(12/29~4/19)': T('2025-12-29', '2026-04-19'), '봄 8주(4/20~6/14)': T('2026-04-20', '2026-06-14'),
           '가을 8주(10/5~11/29)': T('2026-10-05', '2026-11-29'), '설 앞뒤 3주': T('2026-02-09', '2026-03-01'), '개강 3주(봄가을)': T('2026-03-02', '2026-03-22') | T('2026-08-31', '2026-09-20')}
FRONT, BACK = T('2024-01-01', '2024-12-29'), T('2024-12-30', '2025-11-30')

def metr(X, ratio, alarm):
    b = X['붐빔'].values; f = np.asarray(alarm); now = X['지금붐빔'].values
    tp = int((b & f).sum()); pred_pop = np.asarray(ratio) * X['평균4'].values; pop = X['인구'].values
    ok = np.isfinite(pred_pop)
    return dict(F1=round(200 * tp / max(int(b.sum()) + int(f.sum()), 1), 1), 적중=round(100 * tp / max(int(b.sum()), 1), 1), 맞음=round(100 * tp / max(int(f.sum()), 1), 1),
                인원오차=round(100 * np.abs(pred_pop[ok] - pop[ok]).sum() / pop[ok].sum(), 2), MAPE=round(100 * np.mean(np.abs(pred_pop[ok] - pop[ok]) / pop[ok]), 2),
                헛경보=int((f & ~b).sum()), 풀린곳헛경보=int((f & ~b & now).sum()), 새로붐빔잡음=int((f & b & ~now).sum()), 새로붐빔=int((b & ~now).sum()),
                붐빈칸=int(b.sum()), 칸=int(len(b)))
def f1v(b, f):
    tp = (b & f).sum(); return 200 * tp / max(b.sum() + f.sum(), 1)
def blend(X, nm, partner, w):
    pr = X['그대로비'] if partner == '그대로' else X['흐름비']
    return w * X[nm + '_비'] + (1 - w) * pr
WG = np.round(np.arange(0, 1.001, 0.1), 1)
def pick_w(X, nm, partner):
    b = X['붐빔'].values
    sc = [(f1v(b, (blend(X, nm, partner, w) > 1.1).values), w) for w in WG]
    return max(sc)[1]

def methods(X, hz):
    out = {'지난주 그대로': (X['지난주'] / X['평균4'], X['지난주'] > X['평균4'] * 1.1), '1시간 전 그대로': (X['그대로비'], X['그대로비'] > 1.1),
           '흐름 따라가기': (X['흐름비'], X['흐름비'] > 1.1)}
    for nm in NAMES: out[nm] = (X[nm + '_비'], X[nm + '_경보'])
    if hz == '1시간 앞' and '지금AI' in NAMES:
        r = blend(X, '지금AI', '그대로', 0.6); out['지금AI+섞기(w0.6)'] = (r, r > 1.1)
    for fb in fixed_blend:
        nm, partner, w = fb.split(':'); hzs = None
        if '@' in w: w, hzs = w.split('@'); hzs = hzs.split('/')
        if hzs and hz not in hzs: continue
        if '/' in w:  # 보통 w / 새벽(맞힐 시각 1~3시) w
            a, b2 = (float(v) for v in w.split('/')); r = np.where(X['kh'].values >= 13, blend(X, nm, partner, b2), blend(X, nm, partner, a))
            r = pd.Series(r, index=X.index)
        else: r = blend(X, nm, partner, float(w))
        out[f'{nm}+{partner}(w{w})'] = (r, r > 1.1)
    return out

res = {}
for wn, wm in WIN.items():
    res[wn] = {}
    for hn, hm in HZ.items():
        X = M[wm & hm]
        if len(X) == 0: continue
        res[wn][hn] = {mn: metr(X, r, a.values) for mn, (r, a) in methods(X, hn).items()}

# 섞기 w 고르기(고르기 기간 전체, 그리고 앞에서 고르고 뒤에서 잼 / 뒤에서 고르고 앞에서 잼)
pick = {}
if PICK and not FINAL:
    for hn, hm in HZ.items():
        for nm in NAMES:
            for partner in ('그대로', '흐름'):
                Xa = M[hm & WIN['고르기 전체']]; Xf = M[hm & FRONT]; Xb = M[hm & BACK]
                wa = pick_w(Xa, nm, partner); wf = pick_w(Xf, nm, partner); wb = pick_w(Xb, nm, partner)
                ba, bf, bb = Xa['붐빔'].values, Xf['붐빔'].values, Xb['붐빔'].values
                pick[f'{hn}|{nm}|{partner}'] = dict(w전체=wa, F1전체=round(f1v(ba, (blend(Xa, nm, partner, wa) > 1.1).values), 1),
                    AI만전체=round(f1v(ba, Xa[nm + '_경보'].values), 1),
                    w앞=wf, 뒤에서잼=round(f1v(bb, (blend(Xb, nm, partner, wf) > 1.1).values), 1), 뒤AI만=round(f1v(bb, Xb[nm + '_경보'].values), 1),
                    w뒤=wb, 앞에서잼=round(f1v(bf, (blend(Xf, nm, partner, wb) > 1.1).values), 1), 앞AI만=round(f1v(bf, Xf[nm + '_경보'].values), 1))

# 주별 F1(1시간 앞·저녁 6시·낮 12시), 어느 주에서 지고 이기는지 보려고 csv에만 남김
wk = []
for hn in ('1시간 앞', '저녁 6시', '낮 12시'):
    for w0, X in M[HZ[hn]].groupby('주'):
        b = X['붐빔'].values
        for mn, (r, a) in methods(X, hn).items():
            wk.append(dict(예보=hn, 주=int(w0), 주시작=str((SEL0 + pd.Timedelta(days=7 * int(w0))).date()), 방법=mn, F1=round(f1v(b, np.asarray(a)), 1), 붐빈칸=int(b.sum()),
                           맞힘=int((b & np.asarray(a)).sum()), 헛경보=int((~b & np.asarray(a)).sum())))
pd.DataFrame(wk).to_csv(OUTJ.replace('.json', '_주별.csv'), index=False, encoding='utf-8-sig')
json.dump({'칸': int(len(M)), '밤': [str(M['밤'].min().date()), str(M['밤'].max().date())], '결과': res, '섞기고르기': pick}, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
rows = [dict(기간=wn, 예보=hn, 방법=mn, **v) for wn, a in res.items() for hn, b in a.items() for mn, v in b.items()]
pd.DataFrame(rows).to_csv(OUTJ.replace('.json', '.csv'), index=False, encoding='utf-8-sig')
print(f"칸 {len(M)}, 밤 {M['밤'].min().date()} ~ {M['밤'].max().date()}, 계단 주 {'넣음' if '--계단포함' in args else '뺌'}")
for wn, a in res.items():
    print(f'\n== {wn}')
    for hn, b in a.items():
        first = next(iter(b.values()))
        print(f"  {hn}(붐빈 {first['붐빈칸']}칸 / {first['칸']}칸, 새로 붐빔 {first['새로붐빔']})")
        for mn, v in b.items():
            print(f"    {mn:28s} F1 {v['F1']:5.1f}({v['적중']:.0f}/{v['맞음']:.0f}) 인원오차 {v['인원오차']:5.2f}% 헛경보 {v['헛경보']:5d} 풀린곳헛 {v['풀린곳헛경보']:5d} 새로붐빔잡음 {v['새로붐빔잡음']}")
if pick:
    print('\n== 섞기 w 고르기(θ 1.10 고정)')
    for k, v in pick.items(): print('  ', k, v)
