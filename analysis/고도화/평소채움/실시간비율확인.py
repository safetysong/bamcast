# 실시간 금·토 밤에서 채운 평소가 얼마나 맞나(결과18)
# ① 실시간(장소) 금·토 ÷ 그 밖 비율 vs 생활인구(동 합) 비율 R: 실시간 금·토 12/11·12/12 평균 ÷ 그 밖 밤(12/8~10, 12/13~15) 평균
# ② 첫 금 12/11 밤의 평소(그때 쓸 수 있는 12/8~10 실시간만): 지금 서비스(평일 평균) vs 채움(평일 평균 × R) 을
#    「금·토 평소 대용」 = 실시간 12/11·12/12 평균과 견줌, 기준 흔들림 = 두 밤이 서로 얼마나 다른지
# 실행: python3 -I 실시간비율확인.py <tab.pkl> <실시간 폴더> <평소비율표.json> <출력.json>
import sys, os, glob, json, numpy as np, pandas as pd
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import 채움

TAB, RT, TBL, OUT = sys.argv[1:5]
T = pd.read_pickle(TAB); AREAS, days = T["AREAS"], T["days"]
PLACES = {"홍대·합정": ["홍대 관광특구", "홍대입구역(2호선)", "합정역"], "강남역": ["강남역"], "잠실": ["잠실 관광특구"], "신림": ["신림역"], "종로·을지로": ["종로·청계 관광특구"],
          "사당": ["사당역"], "이태원": ["이태원 관광특구"], "성수": ["성수카페거리"], "신촌": ["신촌·이대역"], "건대입구": ["건대입구역"]}
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
acc = defaultdict(list)
for f in sorted(glob.glob(os.path.join(RT, "2026-12-*.json"))):
    d = json.load(open(f, encoding="utf-8"))
    for r in d["rows"]: acc[(r["place"], d["night"], r["h"])].append((r["mn"] + r["mx"]) / 2)
def A(area, n, h):
    t = 0
    for p in PLACES[area]:
        v = acc.get((p, n, h))
        if not v: return None
        t += np.mean(v)
    return t
FS = ["2026-12-11", "2026-12-12"]; OTH = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-13", "2026-12-14", "2026-12-15"]; PRE = ["2026-12-08", "2026-12-09", "2026-12-10"]
Rh = 채움.ratio_table(T["X"], days, "2026-12-05", 4)  # 12/11 낮에 알 수 있던 표
Rn = json.load(open(TBL, encoding="utf-8"))["r"]
rows = []
for ai, area in enumerate(AREAS):
    for h in H:
        fs = [A(area, n, h) for n in FS]; ot = [x for x in (A(area, n, h) for n in OTH) if x]; pre = [x for x in (A(area, n, h) for n in PRE) if x]
        if None in fs or not ot or not pre: continue
        tgt = np.mean(fs)
        rows.append(dict(area=area, h=h, rt_ratio=tgt / np.mean(ot), lp_ratio=Rh[ai, 1, h], lp_now=Rn[area]["1"][h],
                         old=abs(np.mean(pre) / tgt - 1), fill=abs(np.mean(pre) * Rh[ai, 1, h] / tgt - 1), floor=abs(fs[0] / tgt - 1),
                         old_s=np.mean(pre) / tgt - 1, fill_s=np.mean(pre) * Rh[ai, 1, h] / tgt - 1))
R = pd.DataFrame(rows)
res = {"칸": len(R),
       "실시간비율_평균": round(R.rt_ratio.mean(), 3), "생활인구비율_평균(12/5까지)": round(R.lp_ratio.mean(), 3), "생활인구비율_평균(지금표)": round(R.lp_now.mean(), 3),
       "비율차_절대평균(%p)": round(100 * (R.rt_ratio - R.lp_ratio).abs().mean(), 1), "비율_상관": round(float(np.corrcoef(R.rt_ratio, R.lp_ratio)[0, 1]), 3),
       "첫금요일평소_오차(%)": {"지금 서비스(평일 평균)": round(100 * R.old.mean(), 1), "채움(평일 × R)": round(100 * R.fill.mean(), 1), "기준 흔들림(두 밤 차의 절반)": round(100 * R.floor.mean(), 1)},
       "첫금요일평소_치우침(%)": {"지금 서비스": round(100 * R.old_s.mean(), 1), "채움": round(100 * R.fill_s.mean(), 1)},
       "채움이_가까운_칸": int((R.fill < R.old).sum()),
       "번화가마다": {a: {"실시간비율": round(g.rt_ratio.mean(), 2), "생활인구비율": round(g.lp_ratio.mean(), 2), "지금서비스오차": round(100 * g.old.mean(), 1), "채움오차": round(100 * g.fill.mean(), 1)} for a, g in R.groupby("area")},
       "시각마다": {int(h): {"실시간비율": round(g.rt_ratio.mean(), 2), "생활인구비율": round(g.lp_ratio.mean(), 2), "지금서비스오차": round(100 * g.old.mean(), 1), "채움오차": round(100 * g.fill.mean(), 1)} for h, g in R.groupby("h")}}
json.dump(res, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=float)
print(json.dumps(res, ensure_ascii=False, indent=1, default=float))
