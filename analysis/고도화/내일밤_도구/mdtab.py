# 채점 json → 문서용 표(칸 = F1 / 맞음 / 잡음 / 헛경보 / WAPE)
import sys, json
J = json.load(open(sys.argv[1], encoding='utf-8'))
ren = dict(a.split('=', 1) for a in sys.argv[2:])
for kk, rk in J['결과'].items():
    wins = list(rk)
    print(f'\n**{kk}**\n')
    print('| 방법 | ' + ' | '.join(wins) + ' |')
    print('|---|' + '---|' * len(wins))
    ms = list(next(iter(rk.values())).keys())
    for m in ms:
        cells = []
        for w in wins:
            v = rk[w][m]
            cells.append(f"{v['F1']:.1f} / {v['맞음']:.1f} / {v['잡음']:.1f} / {v['헛경보']:,} / {v['WAPE']:.2f}%")
        print(f"| {ren.get(m, m)} | " + ' | '.join(cells) + ' |')
