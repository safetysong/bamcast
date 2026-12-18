# 시연판 「밤 예보 엔진」에 고도화 시험 결과를 넣음(화면 public/data.json, 서버 AI 도구 src/ai.json)
# 실행: python3 -I tools/고도화예보_넣기.py <분석/고도화/실험.py NOON=1 결과 pred_*.pkl> <캐시 cache.pkl> public/data.json src/ai.json ../analysis/14_학습예측_0911밤.csv
# 귀가 예보(마지막 칸 파일): 2026-10-30(금) 밤 번화가에서 1~3시대에 떠난 사람이 어느 구로 가는지 AI 예보와 실제(생활이동, 명)
# 넣는 밤: 2026-08-14~11-28 금·토 밤(학습에 안 쓴 16주), 동·시각마다
#   a 실제 인구, b 평소(같은 요일 지난 4주 평균), n 낮 12시 미리 예보, r 1시간 앞 예보(밤 동안 실시간 보정), l 지난주 같은 요일 그대로
# 붐빔 판정은 화면·서버가 같은 규칙: 값이 평소보다 10% 넘게 많으면 붐빔
import json, sys, datetime as dt
import numpy as np, pandas as pd
PKL, CACHE, DJ, AJ, HOME = sys.argv[1:6]
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
K = {h: HRS.index(h) for h in H}
TAG = {'2026-08-14': '광복절 앞', '2026-09-05': '불꽃축제', '2026-09-25': '추석', '2026-09-26': '추석 연휴', '2026-10-02': '개천절 앞',
       '2026-10-03': '개천절', '2026-10-09': '한글날', '2026-10-30': '핼러윈 앞', '2026-10-31': '핼러윈'}
WD = '월화수목금토일'
R = pd.read_pickle(PKL)
DONGS = sorted(pd.read_pickle(CACHE)['code2org'])
R['code'] = [DONGS[i] for i in R['d']]
R['시'] = [HRS[i] for i in R['kh']]
R['k'] = R['밤'].dt.strftime('%Y-%m-%d')
D = json.load(open(DJ, encoding='utf-8'))
codes = [c for v in D['org'].values() for c in v['codes']]
r1 = R[(R['kh'] - R['kt'] == 1) & (R['kt'] >= HRS.index(18))].set_index(['k', 'code', '시'])
r12 = R[R['kt'] == 0].set_index(['k', 'code', '시'])
s18 = R[R['kt'] == HRS.index(18)].set_index(['k', 'code', '시'])
nights = {}
for k in sorted(set(R['k'])):
    d = dt.date.fromisoformat(k)
    if d.weekday() not in (4, 5) or not ('2026-08-14' <= k <= '2026-11-28'):
        continue
    n = {'w': WD[d.weekday()], 'tag': TAG.get(k, '')}
    ok = True
    for c in codes:
        x = {'a': [], 'b': [], 'n': [], 'r': [], 'l': []}
        for h in H:
            key = (k, c, h)
            if key not in r1.index or key not in r12.index:
                ok = False; break
            a = r1.loc[key]; z = r12.loc[key]
            x['a'].append(round(float(a['인구']))); x['b'].append(round(float(a['평균4'])))
            x['r'].append(round(float(a['예보']))); x['n'].append(round(float(z['예보']))); x['l'].append(round(float(a['지난주'])))
        if not ok: break
        n[c] = x
    if not ok:
        print('빈 칸 있어 뺌', k); continue
    nights[k] = n
# 16주 전체 성적(1시간 앞·낮 12시·지난주 그대로), 같은 규칙으로 셈
import os
WIN = os.environ.get('WIN', '2026-08-10')  # 성적 잴 첫 밤(본선 미리보기는 확인 기간 첫 밤 2026-10-05)
W = R[(R['밤'] >= pd.Timestamp(WIN)) & (R['밤'] <= pd.Timestamp('2026-11-29'))]
def score(X, col):
    b = X['인구'] > X['평균4'] * 1.1; f = X[col] > X['평균4'] * 1.1; tp = int((b & f).sum())
    err = (X[col] - X['인구']).abs() / X['인구']
    return dict(맞힘=round(tp / max(int(b.sum()), 1) * 100), 맞은비율=round(tp / max(int(f.sum()), 1) * 100), 크게빗나감=round(float((err > 0.1).mean()) * 100, 1), 붐빈=int(b.sum()))
one = W[(W['kh'] - W['kt'] == 1) & (W['kt'] >= HRS.index(18))]
noon = W[W['kt'] == 0]
ALL = {'밤': int(W['밤'].nunique()), '첫밤': WIN, '끝밤': '2026-11-29',
       '한시간앞': score(one, '예보'), '낮12시': score(noon, '예보'), '지난주': score(one, '지난주')}
if '그대로' in R.columns: ALL['한시간전'] = score(one, '그대로')
# 예선 기획안 v55 기본 방식의 1시간 앞 예보, 같은 규칙·같은 확인 기간(10/5~11/29) 값: analysis/고도화/결과12_고도화.md 확인 기간 표 70.9 / 84.6(피클에 이 열이 없어 표 값을 넣음, 정확도 화면의 비교 줄)
if WIN == '2026-10-05':
    ALL = {**{k: ALL[k] for k in ('밤', '첫밤', '끝밤', '한시간앞')}, '기획안방식': {'맞힘': 71, '맞은비율': 85, '붐빈': ALL['한시간앞']['붐빈']}, **{k: v for k, v in ALL.items() if k not in ('밤', '첫밤', '끝밤', '한시간앞')}}
demo = '2026-09-05' if '2026-09-05' in nights else max(nights)  # 서울세계불꽃축제 밤(토, 불꽃쇼 20:00~21:10): 합정동 붐빈 6시간 중 1시간 앞 예보 5시간 맞힘, 서교동은 밤새 평소 수준(12/07 심사 뒤 핼러윈 밤에서 바꿈)
NIGHT = {'h': H, 'codes': codes, 'demo': demo, 'nights': nights, 'all': ALL,
         'src': '서울 열린데이터광장 「서울 생활인구」(OA-23016)로 주마다 그 전 밤으로만 다시 배운 AI가 학습에 안 쓴 밤을 낮 12시에 미리 예보하고, 밤에는 1시간마다 실제 인구로 다음 시각을 다시 예보한 시험 결과'}
FOR = {'종로·을지로': 14.4, '홍대·합정': 10.1, '신촌': 8.6, '이태원': 7.7, '건대입구': 4.3, '강남역': 4.1, '성수': 3.2, '잠실': 1.4, '신림': 1.3, '사당': 0.7}
HM = pd.read_csv(HOME, encoding='utf-8-sig')
HM = HM[~HM['도착구'].str.startswith('기타')]
import re as _re  # 귀가 예보 밤은 파일 이름(14_학습예측_MMDD밤.csv)에서, 방향은 예보 큰 순(tools/귀가예보_넣기.py와 같은 규칙)
_m = _re.search(r'_(\d\d)(\d\d)밤', HOME)
if not _m: sys.exit('귀가 예보 파일 이름은 14_학습예측_MMDD밤.csv 모양이어야 함(학습예측.py의 14_학습예측_마지막밤.csv는 밤 이름으로 바꿔 둠)')
HOMED = {'night': '2026-' + '-'.join(_m.groups()), 'src': '수도권 생활이동(OA-22300)으로 배운 AI가 처음 보는 밤에 번화가를 떠난 사람의 도착 구를 시각대마다 예보한 시험', 'g': {}}
for (g, h), X in HM.groupby(['권역', 'h']):
    X = X.sort_values('예보', ascending=False).head(8)
    HOMED['g'].setdefault(g, {})[str(int(h))] = [[r['도착구'], round(float(r['y'])), round(float(r['예보']))] for _, r in X.iterrows()]
D['night'] = NIGHT; D['foreign'] = FOR; D['home'] = HOMED
D['last'] = json.load(open(AJ, encoding='utf-8'))['last']  # 상권별 막차(화면 귀가 단계)
json.dump(D, open(DJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
A = json.load(open(AJ, encoding='utf-8'))
A['night'] = NIGHT; A['foreign'] = FOR; A['home'] = HOMED
A['orgCodes'] = {k: v['codes'] for k, v in D['org'].items()}
A['names'] = {c: D['dongs'][c]['n'] for c in codes}
json.dump(A, open(AJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('넣은 밤', len(nights), min(nights), '~', max(nights), '시연 밤', demo)
print('16주 성적', json.dumps(ALL, ensure_ascii=False))
