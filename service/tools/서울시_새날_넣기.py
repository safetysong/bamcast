# 서울시 화면 날짜 고르기: city_days.json(8/14~11/29, tools/서울시_날마다_넣기.py)에 그 뒤 날을 더함(다시 돌려도 같은 결과)
# 실행: python3 -I tools/서울시_새날_넣기.py <rows.json> <내일밤_실시간.json> public/data.json public/city_days.json
#   rows.json: 서울 생활인구 OA-23016 시트 미리보기(인증키 없음, analysis/고도화/내일밤_도구/live_fetch.py)로 받은 [YMD, TT, 행정동코드, 생활인구] 줄
#   내일밤_실시간.json: analysis/고도화/내일밤_실시간.py가 만든 「앞으로 밤」 AI 예보(12/14까지 받은 생활인구로, 그 뒤 밤 동마다 시각별 예보 인구·기준 평균)
# 넣는 것(10명 단위, 원래 파일과 같은 칸 a·b·n·r, 없는 칸은 null)
#   실제 밤(11/30~): a 실제(그 밤 19~23시 + 다음 날 0~3시가 다 있는 밤만), b 같은 요일 지난 4주 실제 평균(원래 파일과 같은 규칙, 4주 다 있을 때만), n·r 없음(그 밤 AI 예보를 그때 저장하지 않음)
#   예보 밤(실제가 아직 없는 밤): a 없음, b 예보 파일의 기준 평균, n 그 AI 예보, r 없음, f = 예보 만든 날
# 원래 8/14~11/29 날은 건드리지 않음, 원래 날과 겹치는 실제 값은 같은지 확인(다르면 멈춤)
import json, sys, datetime as dt
ROWS, FC, DJ, OUT = sys.argv[1:5]
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
WD = '월화수목금토일'
BASE_LAST = '2026-11-29'
D = json.load(open(DJ, encoding='utf-8'))
codes = [c for v in D['org'].values() for c in v['codes']]
C = json.load(open(OUT, encoding='utf-8'))
base = {k: v for k, v in C['days'].items() if k <= BASE_LAST}
pop = {}
for ymd, tt, code, v in json.load(open(ROWS)):
    if code in codes: pop[(f'{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}', int(tt), code)] = v
days_have = sorted({k[0] for k in pop})
def actual(k):
    nx = (dt.date.fromisoformat(k) + dt.timedelta(days=1)).isoformat()
    out = {}
    for c in codes:
        x = []
        for h in H:
            t = (k if h >= 6 else nx, h, c)
            if t not in pop: return None
            x.append(round(pop[t] / 10))
        out[c] = x
    return out
# 겹치는 날 확인: 원래 파일 a(10명 단위)와 미리보기 값이 같은지(반올림 1 안)
bad = n = 0
for k in base:
    a = actual(k)
    if not a: continue
    n += 1
    for c in codes:
        for i in range(9):
            if abs(a[c][i] - base[k]['c'][c][i]) > 1: bad += 1
if bad: sys.exit(f'원래 파일과 {bad}칸 다름, 멈춤')
A = {k: [base[k]['c'][c][:9] for c in codes] for k in base}
new = {}
k = dt.date.fromisoformat(BASE_LAST) + dt.timedelta(days=1)
while k.isoformat() <= max(days_have):
    s = k.isoformat(); a = actual(s)
    if a:
        A[s] = [a[c] for c in codes]
        ps = [(k - dt.timedelta(days=7 * i)).isoformat() for i in (1, 2, 3, 4)]
        b = None
        if all(p in A for p in ps):
            b = [[round(sum(A[p][j][i] for p in ps) / 4) for i in range(9)] for j in range(len(codes))]
        new[s] = {'w': WD[k.weekday()], 'tag': '', 'c': {c: a[c] + (b[j] if b else [None] * 9) + [None] * 18 for j, c in enumerate(codes)}}
    k += dt.timedelta(days=1)
last_actual = max(new) if new else BASE_LAST
# 예보 밤: 실제가 아직 없는 밤만
F = json.load(open(FC, encoding='utf-8'))
made = F['설명'].split('에 받을 수')[0].split(': ')[-1] if '에 받을 수' in F['설명'] else ''
fc_days = []
for nt in F['밤']:
    s = nt['목표밤'][:10]
    if s <= last_actual or s in new: continue
    by = {d['코드']: {t['시']: t for t in d['시각']} for d in nt['동']}
    if any(c not in by or any(h not in by[c] for h in H) for c in codes): continue
    w = nt['목표밤'][11:12]
    new[s] = {'w': w, 'tag': '', 'f': made, 'c': {c: [None] * 9 + [round(by[c][h]['기준평균'] / 10) for h in H] + [round(by[c][h]['예보인구'] / 10) for h in H] + [None] * 9 for c in codes}}
    fc_days.append(s)
days = {**base, **new}
first_gap = (dt.date.fromisoformat(last_actual) + dt.timedelta(days=1)).isoformat()
C.update({'days': days, 'last': max(days), 'actual_last': last_actual, 'data_last': max(days_have), 'fc_days': fc_days, 'fc_made': made,
          'src': C['src'].split(' · 11/30')[0] + f' · 11/30~{last_actual[5:].replace("-", "/")} 밤은 실제·평소만(그 밤 AI 예보는 저장하지 않음), {", ".join(d[5:].replace("-", "/") for d in fc_days)} 밤은 {made}까지 받은 생활인구로 미리 낸 AI 예보만'})
json.dump(C, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('원래 날과 겹친 날 확인', n, '· 새 실제 밤', len([s for s in new if 'f' not in new[s]]), min(new) if new else '-', '~', last_actual,
      '· 평소 빠진 밤', [s for s in new if 'f' not in new[s] and new[s]['c'][codes[0]][9] is None], '· 예보 밤', fc_days, '· 받은 자료 마지막 날', max(days_have))
