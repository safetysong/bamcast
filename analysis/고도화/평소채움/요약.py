# 실시간 6밤 평소별 채점 모으기(결과18): 실시간재채점.py 출력들 → 결과/실시간6밤_평소별.json
# 실행: python3 -I 요약.py <폴더(live_*.json·pkl)> <출력.json>
import sys, os, json, numpy as np, pandas as pd
F, OUT = sys.argv[1:3]
names = [("OLD", "지금 서비스 평소(결과17)"), ("FILL", "채움 FILL"), ("MIX2", "채움 MIX2(흉내 시험이 고른 것)"), ("MIX2_2", "채움 MIX2_2(같은 묶음 2밤 미만일 때만)"), ("MIX2_4", "채움 MIX2_4(같은 묶음 4밤 미만일 때만)"), ("MIX2_4_now", "MIX2_4, 지금 만든 고정 표"), ("MIX2_2_now", "MIX2_2, 지금 만든 고정 표(서버에 넣을 판)"), ("HIND", "사후 참고(앞뒤 같은 묶음 실시간 밤)")]
P = {k: pd.read_pickle(os.path.join(F, f"live_{k}.pkl")) for k, _ in names}
J = {k: json.load(open(os.path.join(F, f"live_{k}.json"), encoding="utf-8")) for k, _ in names}
hb = P["HIND"].set_index(["night", "area", "h"])["b"]
out = {}
for k, nm in names:
    j = J[k]; d = P[k]; d = d[d["y"].notna() & d["b"].notna()]
    hot = int(j["지금 규칙"]["붐빈칸"]); n = j["칸"]
    x = d.set_index(["night", "area", "h"])["b"]; hh = hb.reindex(x.index)
    fs = d["night"].map(lambda s: pd.Timestamp(s).dayofweek in (4, 5)).values
    gap = (x / hh - 1).abs().values
    out[k] = {"이름": nm, "규칙": j["지금 규칙"], "AI": j["AI"], "늘붐빔_F1": round(200 * hot / (hot + n), 1),
              "금토밤": {"규칙": j["지금 규칙_금토밤"], "AI": j["AI_금토밤"]}, "금토아닌밤": {"규칙": j["지금 규칙_금토아닌밤"], "AI": j["AI_금토아닌밤"]},
              "밤마다F1": {nt: [j["지금 규칙_밤마다"][nt]["F1"], j["AI_밤마다"][nt]["F1"], j["지금 규칙_밤마다"][nt]["붐빈칸"]] for nt in j["밤"]},
              "사후평소와차이(%)": {"금토밤": round(100 * np.nanmean(gap[fs]), 1), "그밖": round(100 * np.nanmean(gap[~fs]), 1)},
              "평소치우침_사후대비(%)": {"금토밤": round(100 * np.nanmean((x / hh - 1).values[fs]), 1), "그밖": round(100 * np.nanmean((x / hh - 1).values[~fs]), 1)}}
    print(f"{k:11s} 붐빈{hot:4d} 늘붐빔{out[k]['늘붐빔_F1']:5.1f} | 규칙 F1 {j['지금 규칙']['F1']:5.1f} 맞음{j['지금 규칙']['맞음']:5.1f} 헛{j['지금 규칙']['헛경보']:4d} 놓{j['지금 규칙']['놓침']:4d} %오차{j['지금 규칙']['퍼센트오차']:6.2f} | AI F1 {j['AI']['F1']:5.1f} 맞음{j['AI']['맞음']:5.1f} 헛{j['AI']['헛경보']:4d} 놓{j['AI']['놓침']:4d} %오차{j['AI']['퍼센트오차']:6.2f} WAPE {j['AI']['WAPE']} | 사후평소차 {out[k]['사후평소와차이(%)']} 치우침 {out[k]['평소치우침_사후대비(%)']}")
    print("   밤마다 [규칙F1, AI F1, 붐빈칸]", out[k]["밤마다F1"])
json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=float)
