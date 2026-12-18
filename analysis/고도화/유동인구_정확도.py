# 인원 예보 정확도를 「늘 있는 인원」을 빼고 다시 재기(12/18 밤)
# 입력: 최종 시험(48주) 예보 pkl 셋(1시간 앞 새AI1, 저녁 6시 새AI6, 낮 12시 새AI), 출력: json
# 재는 법: 오차 합 Σ|예보-실제|는 그대로 두고, 나누는 값을 바꿈
#   전체 인원: Σ실제, 평소 빼고: Σ|실제-평소(같은 요일 지난 4주 평균)|, 새벽 최저 빼고: Σ(실제-그 밤 그 동 19~03시 평소 중 가장 작은 값)
# 실행: python3 -I analysis/고도화/유동인구_정확도.py <hi47/fin 폴더> <출력 json>
import sys, pickle, json, numpy as np
D, OUT = sys.argv[1:3]
out = {}
for f, name, qf in [('새AI1.pkl', '1시간 앞', lambda d: d['몇시간앞'] == 1), ('새AI6.pkl', '저녁 6시', lambda d: d['kt'] == 6), ('새AI.pkl', '낮 12시', lambda d: d['kt'] == 0)]:
    d = pickle.load(open(f'{D}/{f}', 'rb'))
    d['최저'] = d.groupby(['밤', 'd'])['평균4'].transform('min')
    x = d[qf(d)]
    a, b, m, ai = x['인구'].values, x['평균4'].values, x['최저'].values, x['예보'].values
    old = b * x['그대로비'].values
    ok = ~np.isnan(old)
    a, b, m, ai, old = [v[ok] for v in (a, b, m, ai, old)]
    r = {}
    for k, p in [('AI', ai), ('생활인구만', old)]:
        e = np.abs(p - a).sum()
        r[k] = {'전체 인원': round(100 - 100 * e / a.sum(), 1),
                '평소 빼고(달라진 인원)': round(100 - 100 * e / np.abs(a - b).sum(), 1),
                '새벽 최저 빼고(오가는 인원)': round(100 - 100 * e / (a - m).clip(min=0).sum(), 1),
                '늘고 줆 방향 맞힘': round(100 * np.mean(np.sign(p - b) == np.sign(a - b)), 1),
                '평균 오차(명)': int(round(e / len(a)))}
    r['칸'] = int(ok.sum()); r['평균 실제 인원'] = int(round(a.mean())); r['평균 |실제-평소|'] = int(round(np.abs(a - b).mean()))
    out[name] = r
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False))
