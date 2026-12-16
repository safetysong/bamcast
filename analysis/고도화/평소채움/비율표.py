# 서버에 넣을 평소 비율 표 만들기(결과18): 평소비율표.json
# - r[번화가]["1"][h] = 생활인구 최근 4주 금·토 밤 h시 평균 ÷ 그 밖 밤 h시 평균, r[번화가]["0"][h] = 그 거꾸로(h = 0~23, 밤 기준: 0~5시는 다음 날)
# - 끝 밤 = 생활인구가 있는 마지막 밤(공개 지연 약 5일), 그 밤 포함 28밤, 빈 칸(12/10처럼 빠진 날)은 있는 밤으로만 평균
# 실행: python3 -I 비율표.py <tab.pkl> <끝 밤 YYYY-MM-DD> <출력.json>
import sys, json, numpy as np, pandas as pd, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import 채움

TAB, END, OUT = sys.argv[1:4]
T = pd.read_pickle(TAB)
R = 채움.ratio_table(T["X"], T["days"], END, 4)
st = str((pd.Timestamp(END) - pd.Timedelta(days=27)).date())
bad = int(np.isnan(R).sum())
out = {"about": f"평소 채움 비율(결과18): 생활인구 {st}~{END} 밤(28밤) 금·토 밤 ÷ 그 밖 밤, 같은 시각, 0~5시는 다음 날 새벽", "from": st, "to": END, "m": 채움.M,
       "r": {a: {str(w): [None if not np.isfinite(x) else round(float(x), 4) for x in R[i, w]] for w in (0, 1)} for i, a in enumerate(T["AREAS"])}}
json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("빈 칸", bad, "바이트", os.path.getsize(OUT))
for i, a in enumerate(T["AREAS"]):
    print(a, "금토÷그밖 19~3시", [round(float(R[i, 1, h]), 2) for h in (19, 20, 21, 22, 23, 0, 1, 2, 3)], "12시", round(float(R[i, 1, 12]), 2))
