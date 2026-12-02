# 시연 2단계 「모아타 예보」 칸을 학습 모델(analysis/학습예측.py) 예보로 바꿈
# 실행: python3 -I tools/학습예보_넣기.py <분석/14_학습예측_마지막밤.csv> public/data.json
# 마지막 시험 밤(10/30 금요일·핼러윈 밤)은 그 앞 밤들로만 배운 모델의 예보, 신청 10% 가정
import csv, json, sys
CSV, DJ = sys.argv[1:3]
pred = {}
with open(CSV, encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        pred[(r['권역'], '%02d' % int(r['h']), r['도착구'])] = (float(r['예보']) * 0.1, float(r['y']) * 0.1)
d = json.load(open(DJ, encoding='utf-8'))
hit = miss = bad = 0
for k, rows in d['fc'].items():
    for x in rows:
        p = pred.get((k, x['h'], x['g']))
        if p is None: miss += 1; continue
        if abs(p[1] - x['a']) > 0.11: bad += 1
        x['m'] = round(p[0], 1); hit += 1
    rows.sort(key=lambda x: -x['m'])
d['fcModel'] = '학습 모델(HistGradientBoosting, 앞선 밤으로만 학습)'
json.dump(d, open(DJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('바꾼 칸', hit, '예보 없는 칸', miss, '실제 값 안 맞는 칸', bad)
