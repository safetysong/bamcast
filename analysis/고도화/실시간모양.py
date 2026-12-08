# 실시간 1시간 앞 예보에 쓰는 「모양 표」 만들기
# - 실시간 인구(장소 단위)는 지난 자료가 없어, 시간별 변화 모양은 생활인구(OA-23016, 행정동·시간)에서 가져옴
# - 번화가마다(시연판 ai.json orgCodes의 동 합), 요일마다, 시각 h → h+1 변화 비율 = 가장 최근 같은 요일 4밤의 가운데값
# - 1시간 뒤 = 지금 실시간 값 × 이 비율(비율이라 장소·동 크기 차이와 상관없음)
# - 시험(같은 생활인구, 1시간 앞 붐빔 F1): 고르기 16주 83.6(1시간 전 그대로 82.0), 처음 보는 8주 85.3(그대로 84.5, 최종 AI 86.7), 지난주 1밤만 쓰면 76.9·81.4로 그대로보다 낮아 4밤을 씀
# 실행: python3 -I analysis/고도화/실시간모양.py <cache.pkl> <시연판/src/ai.json> <시연판/src/shape.json>
import sys, json, numpy as np, pandas as pd
C = pd.read_pickle(sys.argv[1]); AI = json.load(open(sys.argv[2], encoding='utf-8'))
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
G = C['age']; G = G[G['시'].isin(HRS)].copy()
G['밤'] = G['날'] - pd.to_timedelta((G['시'] < 6).astype(int), unit='D')
g = G.groupby(['밤', '행정동코드', '시'], as_index=False)['생활인구합계'].sum()
g['행정동코드'] = g['행정동코드'].astype(str)
out = {"src": "생활인구 OA-23016", "nights": {}, "r": {}}
for area, codes in AI['orgCodes'].items():
    a = g[g['행정동코드'].isin(codes)].groupby(['밤', '시'])['생활인구합계'].sum().unstack('시')
    a = a.reindex(columns=HRS)
    full = a.dropna()
    full = full[(full > 0).all(axis=1)]
    out["r"][area] = {}
    for dow in range(7):  # 자바스크립트 getUTCDay(0=일)
        nights = [n for n in full.index if (n.weekday() + 1) % 7 == dow][-4:]
        R = full.loc[nights].values
        rat = np.median(R[:, 1:] / R[:, :-1], axis=0)
        out["r"][area][dow] = {str(HRS[i]): round(float(rat[i]), 4) for i in range(len(HRS) - 1)}
        out["nights"][str(dow)] = [str(n.date()) for n in nights]
json.dump(out, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps(out["nights"], ensure_ascii=False)); print("홍대·합정 금 22→23", out["r"]["홍대·합정"][5]["22"], "금 19→20", out["r"]["홍대·합정"][5]["19"])
