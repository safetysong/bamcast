# 평소 채우기 공용 셈(결과18), 서버 평소채움.js와 같은 셈
# - 비율 R(번화가, 묶음, 시) = 생활인구 최근 4주(끝 밤 포함 28밤) 그 묶음 같은 시 평균 ÷ 다른 묶음 같은 시 평균
#   묶음 1 = 금·토 밤, 0 = 그 밖, 밤의 시각: 6~23시는 그날, 0~5시는 다음 날(서비스 nightOf와 같음)
# - 평소(MIX2) = (같은 묶음 밤 수 × 같은 묶음 평균 + 2 × 다른 묶음 평균 × R) ÷ (같은 묶음 밤 수 + 2)
#   다른 묶음 밤이 없으면 같은 묶음 평균, 둘 다 없으면 없음
#   MIX2_k: 같은 묶음 밤이 k밤 이상이면(MIX2_2·MIX2_4) 같은 묶음 평균만(실시간 금·토 비율이 생활인구 비율보다 커서 오래 섞으면 평소가 치우침)
import numpy as np, pandas as pd, warnings
warnings.filterwarnings("ignore")
M = 2


def night_hours(X, days):
    """X(번화가, 날, 24) → 밤 값 NH(번화가, 밤, 24), 0~5시는 다음 날 값"""
    NH = np.full(X.shape, np.nan)
    NH[:, :, 6:] = X[:, :, 6:]
    NH[:, :-1, :6] = X[:, 1:, :6]
    return NH


def wk_of(night):
    return 1 if pd.Timestamp(night).dayofweek in (4, 5) else 0


def ratio_table(X, days, end_night, weeks=4):
    """end_night까지(그 밤 포함) 최근 weeks주 밤으로 R[번화가, 묶음, 시]"""
    NH = night_hours(X, days)
    e = (pd.Timestamp(end_night) - days[0]).days
    ks = np.arange(e - 7 * weeks + 1, e + 1)
    wk = np.array([1 if days[k].dayofweek in (4, 5) else 0 for k in ks])
    m1 = np.nanmean(NH[:, ks[wk == 1]], 1); m0 = np.nanmean(NH[:, ks[wk == 0]], 1)
    R = np.full((X.shape[0], 2, 24), np.nan)
    R[:, 1] = m1 / m0; R[:, 0] = m0 / m1
    return R


def usual(vals, wk, R, method="MIX2", m=M):
    """vals: [(묶음, 값)] 한 장소·한 시각의 지난 밤들, wk: 그 밤의 묶음, R: 그 번화가·그 묶음·그 시 비율"""
    s = [v for w, v in vals if w == wk]; o = [v for w, v in vals if w != wk]
    ns, no = len(s), len(o)
    sm = np.mean(s) if ns else None; om = np.mean(o) if no else None
    if method == "OLD":
        if ns >= 2: return sm
        return np.mean([v for _, v in vals]) if vals else None
    if not no or not np.isfinite(R): return sm
    fo = om * R
    if method == "FILL": return sm if ns >= 2 else fo
    if method.startswith("MIX2_") and ns >= int(method[5:]): return sm  # MIX2_k: 같은 묶음 k밤부터는 그것만
    return (ns * (sm or 0) + m * fo) / (ns + m)
