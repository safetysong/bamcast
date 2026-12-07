# 시연판에 「밤 예보 엔진」 지난 밤 시험 결과를 넣음(화면 public/data.json, 서버 AI 도구 src/ai.json)
# 실행: python3 -I tools/밤예보_넣기.py <분석/인파예보시험.py SIX=1 TEST_WEEKS=16 출력 csv> public/data.json src/ai.json
# 넣는 밤: 시험 16주(처음 보는 112밤) 중 금·토 밤, 동·시각마다 실제 인구(a)·AI 예보(f)·지난주 그대로(l)·평소(b, 바로 앞 8밤 같은 시각 평균)
# 붐빔 판정은 화면·서버가 같은 규칙으로 셈: 값이 평소보다 10% 넘게 많으면 붐빔(analysis/결과3_인파예보.md)
import csv, json, sys, datetime as dt
CSV, DJ, AJ = sys.argv[1:4]
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
TAG = {'2026-08-14': '광복절 앞', '2026-09-25': '추석', '2026-09-26': '추석 연휴', '2026-10-02': '개천절 앞',
       '2026-10-03': '개천절', '2026-10-09': '한글날', '2026-10-31': '핼러윈'}
WD = '월화수목금토일'
rows = {}
with open(CSV, encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        d = dt.date.fromisoformat(r['밤'][:10])
        if d.weekday() not in (4, 5) or int(r['시']) not in H:
            continue
        n = rows.setdefault(r['밤'][:10], {})
        x = n.setdefault(r['동'], {k: [None] * len(H) for k in 'aflb'})
        i = H.index(int(r['시']))
        for k, col in (('a', '인구'), ('f', '예보'), ('l', '지난주'), ('b', '평소')):
            x[k][i] = round(float(r[col]))
D = json.load(open(DJ, encoding='utf-8'))
codes = [c for v in D['org'].values() for c in v['codes']]
nights = {}
for k in sorted(rows):
    d = dt.date.fromisoformat(k)
    miss = [c for c in codes if c not in rows[k] or None in sum(rows[k][c].values(), [])]
    if miss:
        print('빈 칸 있어 뺌', k, miss); continue
    nights[k] = {'w': WD[d.weekday()], 'tag': TAG.get(k, ''), **{c: rows[k][c] for c in codes}}
NIGHT = {'h': H, 'codes': codes, 'demo': '2026-10-02', 'nights': nights,
         'src': '서울 생활인구 OA-23016 425밤으로 배운 AI가 처음 보는 112밤(2026-08-10~11-29)을 저녁 6시 실제 인구를 보고 19시~새벽 3시 1시간 단위로 예보한 시험 결과',
         'all': {'밤': 112, '오차_AI': 2.5, '오차_지난주': 5.1, '맞힘_AI': 83, '맞힘_지난주': 60, '적중_AI': 85, '적중_지난주': 68}}
# 번화가 밤 외국인 비율(analysis/결과4_외국인밤.md, 2026-10~11 밤 21시~새벽 2시)
FOR = {'종로·을지로': 14.4, '홍대·합정': 10.1, '신촌': 8.6, '이태원': 7.7, '건대입구': 4.3, '강남역': 4.1, '성수': 3.2, '잠실': 1.4, '신림': 1.3, '사당': 0.7}
D['night'] = NIGHT; D['foreign'] = FOR
for k in ('fc', 'od', 'scale', 'fcModel'):   # 옛 합승 시연 자료는 뺌
    D.pop(k, None)
json.dump(D, open(DJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
A = json.load(open(AJ, encoding='utf-8'))
A['night'] = NIGHT; A['foreign'] = FOR; A.pop('fc', None)
A['orgCodes'] = {k: v['codes'] for k, v in D['org'].items()}
A['names'] = {c: D['dongs'][c]['n'] for c in codes}
json.dump(A, open(AJ, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for k in ('2026-10-02', '2026-11-27'):
    n = nights[k]; busy = lambda v, b: v > b * 1.1
    act = sum(busy(n[c]['a'][i], n[c]['b'][i]) for c in codes for i in range(len(H)))
    ai = sum(busy(n[c]['a'][i], n[c]['b'][i]) and busy(n[c]['f'][i], n[c]['b'][i]) for c in codes for i in range(len(H)))
    lw = sum(busy(n[c]['a'][i], n[c]['b'][i]) and busy(n[c]['l'][i], n[c]['b'][i]) for c in codes for i in range(len(H)))
    print(k, '붐빈 칸', act, 'AI 맞힘', ai, '지난주 맞힘', lw)
print('넣은 밤', len(nights), '첫 밤', min(nights), '끝 밤', max(nights))
