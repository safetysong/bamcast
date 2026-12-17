# 최종 시험 채점 json → 문서용 요약표(k마다 48주·철 넷의 AI F1과 비교 상대, 주별 이긴 수)
import sys, json
J = json.load(open(sys.argv[1], encoding='utf-8'))
mean = {'k0': '0(대조, 그날 낮 12시)', 'k1': '**1(내일 밤)**', 'k2': '**2(모레 밤)**', 'k3': '**3(사흘 뒤 밤)**', 'k6': '6(지금 서비스의 내일 밤)'}
wins = list(next(iter(J['결과'].values())).keys())
print('| k | ' + ' | '.join(wins) + ' | 48주 지난주 그대로 | 48주 작년 이맘때 | 48주 최근 수준 그대로 | AI WAPE | 48주 중 AI가 지난주보다 높은 주 |')
print('|---|' + '---|' * (len(wins) + 5))
for kk, rk in J['결과'].items():
    ai = [m for m in rk[wins[0]] if m not in ('지난주 그대로', '작년 이맘때', '최근 수준 그대로')][0]
    cells = [f"{rk[w][ai]['F1']:.1f}" for w in wins]
    w0 = rk[wins[0]]
    wv = J['주별_지난주보다'].get(f'{kk}|{ai}', {})
    print(f"| {mean.get(kk, kk)} | " + ' | '.join(cells) + f" | {w0['지난주 그대로']['F1']:.1f} | {w0['작년 이맘때']['F1']:.1f} | {w0['최근 수준 그대로']['F1']:.1f} | {w0[ai]['WAPE']:.2f}% | {wv.get('AI가높음', '')}(같음 {wv.get('같음', '')}) |")
