# 귀가 방향 예보(같이 타기 「○○구로 갈 사람 AI 예보 N명」)만 시연 자료에 넣음
# 실행: python3 -I tools/귀가예보_넣기.py ../analysis/14_학습예측_0911밤.csv 2026-09-11 public/data.json src/ai.json
#   CSV는 analysis/학습예측.py를 환경 변수 마지막밤=그 밤으로 돌린 14_학습예측_마지막밤.csv(그 주 앞 밤들로만 배운 예보, 미래 자료 안 씀)
#   권역 × 출발 시각(1·2·3시)마다 AI 예보가 큰 도착 구 8곳(실제 값으로 고르지 않음: 손님 화면에 미리 보일 방향이라 예보로 고름)
import sys, json
import pandas as pd
CSV, NIGHT, DJ, AJ = sys.argv[1:5]
HM = pd.read_csv(CSV, encoding='utf-8-sig')
HM = HM[~HM['도착구'].str.startswith('기타')]
HOMED = {'night': NIGHT, 'src': '수도권 생활이동(OA-22300)으로 배운 AI가 처음 보는 밤에 번화가를 떠난 사람의 도착 구를 시각대마다 예보한 시험', 'g': {}}
for (g, h), X in HM.groupby(['권역', 'h']):
    X = X.sort_values('예보', ascending=False).head(8)
    HOMED['g'].setdefault(g, {})[str(int(h))] = [[r['도착구'], round(float(r['y'])), round(float(r['예보']))] for _, r in X.iterrows()]
for p in (DJ, AJ):
    D = json.load(open(p, encoding='utf-8'))
    D['home'] = HOMED
    json.dump(D, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
z = HOMED['g'].get('종로·을지로', {}).get('1', [])[:4]
print(NIGHT, '종로·을지로 1시 방향(도착 구, 실제, 예보):', z)
