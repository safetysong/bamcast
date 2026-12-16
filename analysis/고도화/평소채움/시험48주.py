# 평소 채우기 흉내 시험(결과18): 생활인구 47개월로 「실시간이 L일치만 쌓였을 때」를 흉내 내 평소를 얼마나 맞히는지 잼
# - 실시간 대신 생활인구 밤 값(NV)을 「실시간」으로 봄, 정답 평소 = 그 밤 앞 28일 같은 요일 묶음 평균(B, 다 쌓인 뒤 서비스 평소)
# - 실시간이 그 밤 L일 전부터 있었다고 치고(L = 1~28), 그 L일 안의 밤만으로 평소를 셈
# - 비율 R(번화가, 묶음, 시) = 생활인구 그 밤 −6일까지 최근 W주 같은 묶음 평균 ÷ 다른 묶음 평균(공개 지연 5일)
# - 방법(먼저 정하고 잼, 고르기 기간 78주에서 고르고 최종 48주는 한 번 봄)
#   OLD  : 같은 묶음 2밤 이상이면 그것만, 아니면 모든 밤 평균(지금 서비스)
#   FILL : 같은 묶음 2밤 이상이면 그것만, 아니면 다른 묶음 평균 × R(다른 묶음이 없으면 같은 묶음 1밤)
#   MIXm : (같은 묶음 밤 수 × 같은 묶음 평균 + m × 다른 묶음 평균 × R) ÷ (같은 묶음 밤 수 + m)
#   POOL : 모든 밤을 쓰되 다른 묶음 밤은 × R로 같은 묶음 크기로 맞춰 평균
#   MIX2_4: (뒤에 더함) 같은 묶음 4밤 미만일 때만 MIX2, 4밤부터 그것만(실시간 금·토 비율이 생활인구보다 커서 오래 섞으면 치우침, 결과18)
#   MIX2_2: (뒤에 더함) 같은 묶음 2밤 미만일 때만 MIX2(지금 규칙이 같은 묶음만 쓰기 시작하는 때와 같음)
#   고르기 잣대는 처음 여섯 방법으로 정했고 MIX2_4·MIX2_2는 고르기에 넣지 않음(뒤에 더한 것이라)
# - 고르는 잣대(잼 전에 정함): 고르기 기간, L = 1~14일 평균 평소 오차가 가장 작은 것, 단 L = 28일 오차가 OLD보다 0.3%p 넘게 크면 뺌
# 실행: python3 -I 시험48주.py <tab.pkl> <출력.json>
import sys, json, warnings, numpy as np, pandas as pd
warnings.filterwarnings("ignore")
TAB, OUT = sys.argv[1:3]
T = pd.read_pickle(TAB)
NV, B, days, AREAS = T["NV"], T["B"], T["days"], T["AREAS"]
SEQ = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
HJ = [SEQ.index(h) for h in H]
dow = np.array([(d.weekday() + 1) % 7 for d in days]); wk = ((dow == 5) | (dow == 6)).astype(int)
NA = len(AREAS)
LAG = 6  # 그 밤 −6일 밤까지 생활인구가 다 있음


def ratio(i, weeks):
    ks = np.arange(i - LAG - 7 * weeks + 1, i - LAG + 1)
    ks = ks[ks >= 0]
    s = NV[:, ks[wk[ks] == wk[i]]][:, :, HJ]; o = NV[:, ks[wk[ks] != wk[i]]][:, :, HJ]
    return np.nanmean(s, 1) / np.nanmean(o, 1)  # (area, 9)


METHODS = ["OLD", "FILL", "MIX1", "MIX2", "MIX4", "POOL", "MIX2_4", "MIX2_2"]


def est(i, L, R):
    ks = np.arange(max(i - L, i - 28), i)
    ks = ks[ks >= 0]
    sk, ok = ks[wk[ks] == wk[i]], ks[wk[ks] != wk[i]]
    V = NV[:, :, HJ]
    ns, no = len(sk), len(ok)
    sm = np.nanmean(V[:, sk], 1) if ns else np.full((NA, 9), np.nan)
    om = np.nanmean(V[:, ok], 1) if no else np.full((NA, 9), np.nan)
    am = np.nanmean(V[:, ks], 1)
    fo = om * R
    out = {}
    out["OLD"] = sm if ns >= 2 else am
    out["FILL"] = sm if ns >= 2 else (fo if no else sm)
    for m in (1, 2, 4):
        out[f"MIX{m}"] = (ns * np.nan_to_num(sm) + m * fo) / (ns + m) if no else sm
    out["MIX2_2"] = sm if ns >= 2 else out["MIX2"]
    out["MIX2_4"] = sm if ns >= 4 else out["MIX2"]  # 뒤에 더한 것(결과18 「바꾼 것」): 같은 묶음 4밤부터는 그것만
    out["POOL"] = np.nanmean(np.concatenate([V[:, sk], V[:, ok] * R[:, None, :]], 1), 1) if no else sm
    return out, ns, no


def hot(v, b): return np.floor((v / b - 1) * 100 + 0.5) > 10


def run(start, nweeks, weeks, Ls):
    i0 = (pd.Timestamp(start) - days[0]).days
    idx = [i for i in range(i0, i0 + 7 * nweeks) if i < len(days)]
    res = {}
    for L in Ls:
        acc = {m: [[], [], []] for m in METHODS}  # 오차, 붐빔 정답(다 쌓인 평소), 붐빔(이 평소)
        grp = {m: {0: [], 1: []} for m in METHODS}
        for i in idx:
            R = ratio(i, weeks)
            ests, ns, no = est(i, L, R)
            bt = B[:, i, HJ]; y = NV[:, i, HJ]
            ok = np.isfinite(bt) & np.isfinite(y)
            for m in METHODS:
                e = ests[m]; g = ok & np.isfinite(e)
                acc[m][0].append(np.abs(e[g] / bt[g] - 1)); acc[m][1].append(hot(y[g], bt[g])); acc[m][2].append(hot(y[g], e[g]))
                grp[m][wk[i]].append(np.abs(e[g] / bt[g] - 1))
        r = {}
        for m in METHODS:
            er = np.concatenate(acc[m][0]); t = np.concatenate(acc[m][1]); q = np.concatenate(acc[m][2])
            tp = (t & q).sum(); fp = (~t & q).sum(); fn = (t & ~q).sum()
            r[m] = dict(평소오차=round(100 * er.mean(), 2), 금토=round(100 * np.concatenate(grp[m][1]).mean(), 2), 그밖=round(100 * np.concatenate(grp[m][0]).mean(), 2),
                        붐빔일치F1=round(200 * tp / max(2 * tp + fp + fn, 1), 1), 붐빔바뀜=int(fp + fn), 칸=int(len(er)))
        res[L] = r
    return res


Ls = list(range(1, 15)) + [21, 28]
out = {}
for per, start, nw in [("고르기", "2024-07-01", 78), ("최종", "2025-12-29", 48)]:
    out[per] = {}
    for weeks in (4, 8):
        r = run(start, nw, weeks, Ls)
        out[per][f"{weeks}주"] = r
        early = {m: round(np.mean([r[L][m]["평소오차"] for L in range(1, 15)]), 2) for m in METHODS}
        early_fs = {m: round(np.mean([r[L][m]["금토"] for L in range(1, 15)]), 2) for m in METHODS}
        out[per][f"{weeks}주_L1-14평균"] = early; out[per][f"{weeks}주_L1-14금토"] = early_fs
        print(per, weeks, "주 L1~14 평균 평소오차", early, "| 금토", early_fs, "| L28", {m: r[28][m]["평소오차"] for m in METHODS}, flush=True)
# 고르기(고르기 기간만)
sel = out["고르기"]
cands = []
for w in ("4주", "8주"):
    for m in METHODS[:6]:
        if sel[w][28][m]["평소오차"] > sel[w][28]["OLD"]["평소오차"] + 0.3: continue
        cands.append((sel[w + "_L1-14평균"][m], w, m))
cands.sort(); out["고른것"] = {"방법": cands[0][2], "비율기간": cands[0][1], "고르기_L1-14평소오차": cands[0][0]}
print("고른 것", out["고른것"])
json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=float)
