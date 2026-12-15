# 낮 12시 서비스 모델을 「110달(2017~2026) + 행사 3판」 판으로 바꿈(12/15 13시 36분 기획자 지시)
#   그 판은 고르기 87주 낮 12시 F1 59.3(지금 판 58.9)으로 먼저 골랐고, 최종 48주는 같은 칸으로 따로 잼(F1 62.1, 지금 판 60.9)
#   실행: python3 -I analysis/고도화/낮12시_110달행사.py <110달 채점.json> analysis/고도화/결과13_최종.json
#   바꾸는 칸: 최종시험의 「AI 새 방법」 낮 12시(48주·철 넷), 주마다·곳마다(동·번화가)의 낮 12시 「AI 새 방법」, 결정의 낮 12시 설명
#   옛 값은 「낮12시_47개월판」 칸에 남김(다시 돌리면 이미 바뀐 것을 알아보고 멈춤)
import json, sys

src, dst = sys.argv[1], sys.argv[2]
A = json.load(open(src, encoding="utf-8"))["결과"]
J = json.load(open(dst, encoding="utf-8"))
if "낮12시_47개월판" in J:
    sys.exit("이미 바꿈(낮12시_47개월판 칸이 있음)")
AI, N = "AI 새 방법", "낮 12시"
KEYS = ["맞음", "잡음", "헛경보", "F1", "인원오차", "경보", "붐빈칸", "칸"]
old = {"최종시험": {}, "주마다": {}, "동마다": {}, "번화가마다": {}, "결정": J["결정"]["케이스마다"][N]}
for per, v in J["최종시험"].items():
    new = A[per][N][AI]
    assert new["칸"] == v[N][AI]["칸"] and new["붐빈칸"] == v[N][AI]["붐빈칸"], per
    old["최종시험"][per] = v[N][AI]
    v[N][AI] = {k: new[k] for k in KEYS}
    for name, tk, box in [("주마다", "_주마다", J["주마다"]["철마다"]), ("동마다", "_동마다", J["곳마다"]["동마다"]), ("번화가마다", "_번화가마다", J["곳마다"]["번화가마다"])]:
        if per in box and N in box[per] and AI in box[per][N]:
            old[name][per] = box[per][N][AI]
            box[per][N][AI] = {k: x for k, x in A[per][N][tk][AI].items() if k != "목록"}
J["결정"]["케이스마다"][N] = {
    "모델": "낮 모델 base+flow+shape+clean+lvl+cal2+yoy+evt(행사 3판), 2017~2026 110달 자료로 배움(12/15 기획자 결정으로 바꿈)",
    "섞기": "없음", "문턱": "1.10 × 0.99",
    "고르기87주_F1": {"47개월 판(2단계)": 58.9, "110달+행사 판": 59.3},
    "최종48주_F1": {"47개월 판(2단계)": old["최종시험"][next(iter(old["최종시험"]))]["F1"], "110달+행사 판": J["최종시험"][next(iter(J["최종시험"]))][N][AI]["F1"]},
}
J["낮12시_47개월판"] = old
json.dump(J, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for per, v in J["최종시험"].items():
    o, n = old["최종시험"][per], v[N][AI]
    print(per, "F1", o["F1"], "→", n["F1"], "| 헛경보", o["헛경보"], "→", n["헛경보"], "| 맞음", o["맞음"], "→", n["맞음"])
