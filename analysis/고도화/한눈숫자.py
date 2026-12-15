# verify.json에 「한눈」 칸을 더함: 결과13_최종.json(최종 48주)에서 셈, 손으로 쓴 숫자 없음
# 12/15 기획자 지시
#   정확도 = 동네·시각 칸 가운데 「붐빔·여유」를 맞힌 비율, 인원 정확도 = 100 − 인원 오차(WAPE)
#   서울시 데이터만 = 「지금 그대로」(그 시각 서울 생활인구가 평소보다 붐비면 밤에도 붐빈다고 봄, AI 없음)
import json, sys
src, dst = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding="utf-8"))["최종시험"]["최종 48주(2025.12.29~2026.11.29)"]
def m(r):
    P = r["붐빈칸"]; N = r["칸"] - P; tp = round(r["잡음"] / 100 * P); fp = r["헛경보"]
    return {"정확도": round((tp + N - fp) / r["칸"] * 100, 1), "인원정확도": round(100 - r["인원오차"], 1), "맞음": r["맞음"], "헛경보": fp}
out = {"뜻": {"정확도": "동네·시각 칸 가운데 붐빔·여유를 맞힌 비율", "인원정확도": "100 − 인원 예보 오차", "서울시만": "서울 생활인구를 그대로 봄(그 시각 붐비면 밤에도 붐빈다고 봄, AI 없음)"},
       "칸": d["저녁 6시"]["AI 새 방법"]["칸"], "때": []}
for h, nm in [("1시간 앞", "1시간 앞"), ("저녁 6시", "저녁 6시에 그날 밤"), ("낮 12시", "낮 12시에 그날 밤")]:
    out["때"].append({"이름": nm, "ai": m(d[h]["AI 새 방법"]), "서울시만": m(d[h]["1시간 전 그대로"])})
V = json.load(open(dst, encoding="utf-8")); V["한눈"] = out
json.dump(V, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(json.dumps(out, ensure_ascii=False))
