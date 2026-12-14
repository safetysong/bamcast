# 사장님 준비 화면 「앞으로 사흘 AI 예보」 자료(src/ahead.json) 만들기(12/15 새벽)
# 원자료: 내일 밤 예보 시험(analysis/고도화/내일밤47.py)의 최종 시험 예보를 깔끔하게 푼 표
#   칸 = 예보한날, 목표밤, k, 행정동코드, 시, 예보인구, 평균4, 실제인구 (예보한날 낮 12시에 k일 뒤 밤을 예보, 학습에 안 쓴 밤)
# 시연 밤(진행판에서 고르는 8~11월 금·토 밤, src/ai.json night.nights)마다 그날 낮 12시에 낸 1·2·3일 뒤 밤 예보를 번화가 10곳 평소 대비 %로 줄임
#   평소 = 같은 요일 지난 4주 같은 시각 평균(평균4), 곳 % = 곳 안 동들 예보 인구 합 ÷ 평균4 합 − 1 (live.js pctRow와 같은 셈)
# 성적(acc)은 analysis/고도화/결과15_내일밤.json에서 화면에 쓸 줄만 옮김(있으면)
# 실행: python3 -I tools/앞으로사흘_넣기.py <서비스용_예보.csv> src/ai.json src/ahead.json [결과15_내일밤.json]
import sys, csv, json, datetime as dt
from collections import defaultdict

SRC, AIJ, OUT = sys.argv[1:4]
ACCJ = sys.argv[4] if len(sys.argv) > 4 else None
AI = json.load(open(AIJ, encoding='utf-8'))
H = AI['night']['h']
ORG = AI['orgCodes']  # 곳 → 동 코드들
ORIG = sorted(AI['night']['nights'])  # 진행판에서 고르는 시연 밤
WD = '월화수목금토일'

cell = defaultdict(lambda: [0.0, 0.0, 0.0, 0])  # (예보한날, 목표밤, 동, 시) → 예보·평균4·실제 합, 실제 빠짐 수
meta = {}
for r in csv.DictReader(open(SRC, encoding='utf-8-sig')):
    o, t, k = r['예보한날'], r['목표밤'], int(r['k'])
    if o not in ORIG or k not in (1, 2, 3):
        continue
    meta[(o, t)] = k
    c = cell[(o, t, r['행정동코드'], int(r['시']))]
    c[0] += float(r['예보인구']); c[1] += float(r['평균4'])
    if r.get('실제인구') not in (None, '', 'nan'): c[2] += float(r['실제인구'])
    else: c[3] += 1

def pct(o, t, codes, j):
    f = b = a = 0.0; miss = False
    for cd in codes:
        c = cell.get((o, t, cd, H[j]))
        if c is None: return None, None
        f += c[0]; b += c[1]; a += c[2]; miss |= c[3] > 0
    if b <= 0: return None, None
    return round((f / b - 1) * 100), (None if miss else round((a / b - 1) * 100))

by = {}
for o in ORIG:
    rows = []
    for (oo, t), k in sorted(meta.items(), key=lambda x: x[1]):
        if oo != o: continue
        n, a = {}, {}
        for area, codes in ORG.items():
            v = [pct(o, t, codes, j) for j in range(len(H))]
            n[area] = [x[0] for x in v]; a[area] = [x[1] for x in v]
        d = dt.date.fromisoformat(t)
        rows.append({'night': t, 'w': WD[d.weekday()], 'k': k, 'n': n, 'a': a})
    if rows: by[o] = sorted(rows, key=lambda x: x['k'])

acc = None
if ACCJ:
    J = json.load(open(ACCJ, encoding='utf-8'))
    acc = J.get('화면') or J.get('screen') or None  # 결과15_내일밤.json에 화면용 줄이 있으면 그대로
out = {
    '판': '앞으로 사흘 AI 예보(' + dt.date.today().isoformat() + ')',
    'src': '서울 생활인구(OA-23016) 2023.1~로 매주 다시 배운 AI가 그날 낮 12시에 1·2·3일 뒤 밤을 예보한 시험(학습에 안 쓴 밤)',
    'h': H, 'acc': acc, 'by': by,
}
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('시연 밤', len(by), '/', len(ORIG), '· 줄', sum(len(v) for v in by.values()), '· 크기', len(json.dumps(out, ensure_ascii=False)) // 1024, 'KB')
missing = [o for o in ORIG if o not in by]
if missing: print('예보 없는 시연 밤:', ', '.join(missing))
