# R4 근거: 밤이 쌓이면 실시간 단계 판단(두 단계 규칙, 경계는 그 시각까지)이 얼마나 나아지나(12/15 새벽, 실시간 일꾼)
# 생각
#   - 시험 밤마다 경계를 「앞 밤 m개 + 그 밤 그 시각까지 줄」로만 구해 봄(m = 1, 2, 3, 4, 앞 밤 모두)
#   - 같은 칸에서 견주려고 시험 밤은 앞 밤이 4개 넘게 있는 밤만(12/12~), 칸은 실시간섞기.py C와 같음(서울시 예측 칸, 3시간 30분 앞까지, 18~02시)
#   - 경계 구하는 식은 실시간_공통.bounds(실시간섞기.py와 같음: 장소마다 로지스틱, 못 본 단계는 서울시 예측 칸 단계, 붐빔을 못 봤으면 간격으로 띄움)
# 쓰는 법: OMP_NUM_THREADS=1 python3 -I 실시간_밤늘면.py <rt 폴더> <결과 json>
import sys, os, json, math
import numpy as np
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, stage_cases, night_of, LV, bounds as _bounds

RT, OUTJ = sys.argv[1:3]
snap, nights = load_rt(RT)
rows = [r for r in snap.values() if r.get('lvl') in LV]
for r in rows: r['_n'] = night_of(datetime.strptime(r['t'], '%Y-%m-%d %H:%M')); r['_t'] = datetime.strptime(r['t'], '%Y-%m-%d %H:%M')
cs = stage_cases(snap)
places = sorted({c['place'] for c in cs})


def bounds(tr_rows):  # 실시간섞기.py와 같은 계산(실시간_공통.bounds)
    return _bounds(tr_rows, places)


def score(ys, ps):
    ys, ps = np.array(ys), np.array(ps); hy, hp = ys >= 2, ps >= 2
    tp, fp, fn = int((hy & hp).sum()), int((~hy & hp).sum()), int((hy & ~hp).sum())
    return dict(같음=round(100 * float((ys == ps).mean()), 1), F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 맞음=tp, 헛경보=fp, 놓침=fn, 건수=len(ys))


TEST = [n for n in nights if sum(m < n for m in nights) >= 4]
MS = [1, 2, 3, 4, 'all']
res = {str(m): ([], []) for m in MS}; per = {}
for n in TEST:
    te = [c for c in cs if c['night'] == n]; prev = [m for m in nights if m < n]
    per[n] = {}
    for m in MS:
        use = set(prev if m == 'all' else prev[-m:])
        ps = []
        cache = {}
        for c in te:
            if c['I'] not in cache:
                cache[c['I']] = bounds([r for r in rows if r['_n'] in use or (r['_n'] == n and r['_t'] <= c['I'])])
            B = cache[c['I']]
            ps.append(int(sum(math.log(c['s']) >= B[c['place']][l] for l in (1, 2, 3))))
        res[str(m)][0].extend(c['y'] for c in te); res[str(m)][1].extend(ps)
        per[n][str(m)] = score([c['y'] for c in te], ps)
    print(n, {m: (v['F1'], v['같음']) for m, v in per[n].items()}, flush=True)
OUT = {'시험밤': TEST, '앞밤수별': {m: score(*v) for m, v in res.items()}, '밤마다': per,
       '설명': '두 단계 규칙(경계는 그 시각까지), 경계를 앞 밤 m개 + 그 밤 그 시각까지 줄로 구함, 같은 칸'}
print('합계', {m: (v['F1'], v['같음'], v['건수']) for m, v in OUT['앞밤수별'].items()})
json.dump(OUT, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
