# 낮 12시 예보 채점(결과17): 붐빔 = 서비스 화면 규칙 round((값 ÷ 평소 − 1) × 100) > 10, 평소 = 그 밤 앞 28일 같은 요일 묶음 평균
# 규칙(지금 서비스) = 12시 실제 × SHAPE(같은 요일 최근 4밤 가운데값 비율)를 차례로 곱함, 큰 행사 밤은 × 1.099
# AI = 평소 × exp(모델), 경보 문턱 c(예보 ÷ c로 화면에 냄, 고르기 기간에서만 고름)
import sys, json, numpy as np, pandas as pd

SEASONS = [("겨울 16주(12~4월)", 0, 16), ("봄 8주(4~6월)", 16, 24), ("여름 16주(6~10월)", 24, 40), ("가을 8주(10~11월)", 40, 48)]


def hot(v, b):
    x = (v / b - 1) * 100
    return np.floor(x + 0.5) > 10  # 자바스크립트 Math.round와 같음


def score(y, b, p, mask=None):
    if mask is not None: y, b, p = y[mask], b[mask], p[mask]
    t, q = hot(y, b), hot(p, b)
    tp = int((t & q).sum()); fp = int((~t & q).sum()); fn = int((t & ~q).sum())
    f1 = 200 * tp / (2 * tp + fp + fn) if tp else 0.0
    return dict(F1=round(f1, 1), 맞음=round(100 * tp / max(tp + fp, 1), 1), 잡음=round(100 * tp / max(tp + fn, 1), 1), 헛경보=fp, 놓침=fn, 붐빈칸=int(t.sum()), 칸=int(len(y)),
                WAPE=round(100 * np.abs(p - y).sum() / y.sum(), 2), 퍼센트오차=round(float(np.mean(np.abs(p / b - y / b))) * 100, 2))


def prep(P, c=1.0, base="b"):
    P = P[P["y"].notna() & P["b"].notna()].copy()
    P["rulep"] = P["rule"] * np.where(P["ev_big"] > 0, 1.099, 1.0) * np.exp(P["e_lv"].fillna(0) if "e_lv" in P else 0)  # 규칙도 같은 실시간 12시 값을 씀
    P["aip"] = P["ai"] / c
    if base != "b": P["b"] = P[base]
    return P


def pick_c(P, cs=np.round(np.arange(0.95, 1.031, 0.005), 3)):
    best = max(cs, key=lambda c: (score(P["y"].values, P["b"].values, P["ai"].values / c)["F1"], -abs(c - 1)))
    return float(best)


if __name__ == "__main__":
    P = prep(pd.read_pickle(sys.argv[1]))
    print("규칙", score(P["y"].values, P["b"].values, P["rulep"].values))
    print("AI c=1", score(P["y"].values, P["b"].values, P["ai"].values))
    c = pick_c(P); print("AI c", c, score(P["y"].values, P["b"].values, P["ai"].values / c))
    for k in ("2024", "2025"):
        m = (P["night"].str[:4] == k).values
        print(k, "규칙", score(P["y"].values, P["b"].values, P["rulep"].values, m)["F1"], "AI c=1", score(P["y"].values, P["b"].values, P["ai"].values, m)["F1"], "AI c", score(P["y"].values, P["b"].values, P["ai"].values / c, m)["F1"])
