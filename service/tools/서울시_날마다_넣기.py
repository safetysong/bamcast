# 서울시 화면 「서울 야간경제 데이터」 날짜 고르기용 날마다 자료(public/city_days.json)
# 실행: python3 -I tools/서울시_날마다_넣기.py <서비스용_110달낮_예보.pkl> <cache.pkl> public/data.json public/city_days.json
# 넣는 밤: 2026-08-14 ~ 2026-11-29 모든 요일(예보 파일에 실제·예보가 다 있는 밤), 발달상권 10곳 19개 동, 19시~새벽 3시
#   a 실제 생활인구, b 평소(같은 요일 지난 4주 평균), n 낮 12시 미리 예보, r 1시간 앞 예보
#   값은 10명 단위(화면에서 ×10), data.json night.nights(금·토 32밤)를 만든 tools/고도화예보_넣기.py와 같은 파일·같은 규칙
#   그 32밤은 이 파일 값과 같은지 확인하고, 다르면 멈춤
import json, sys, datetime as dt
import pandas as pd
PKL, CACHE, DJ, OUT = sys.argv[1:5]
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
H = [19, 20, 21, 22, 23, 0, 1, 2, 3]
WD = '월화수목금토일'
FIRST, LAST = '2026-08-14', '2026-11-29'
D = json.load(open(DJ, encoding='utf-8'))
codes = [c for v in D['org'].values() for c in v['codes']]
DONGS = sorted(pd.read_pickle(CACHE)['code2org'])
R = pd.read_pickle(PKL)
R = R[(R['밤'] >= pd.Timestamp(FIRST)) & (R['밤'] <= pd.Timestamp(LAST))].copy()
R['code'] = [DONGS[i] for i in R['d']]
R['시'] = [HRS[i] for i in R['kh']]
R['k'] = R['밤'].dt.strftime('%Y-%m-%d')
R = R[R['code'].isin(codes) & R['시'].isin(H)]
r1 = R[(R['kh'] - R['kt'] == 1) & (R['kt'] >= HRS.index(18))].set_index(['k', 'code', '시'])
r12 = R[R['kt'] == 0].set_index(['k', 'code', '시'])
# 날 이름표: data.json에 있는 금·토 밤 이름표 + 같은 도구의 명절·행사 이름표
TAG = {'2026-08-14': '광복절 앞', '2026-08-15': '광복절', '2026-09-05': '불꽃축제', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
       '2026-10-02': '개천절 앞', '2026-10-03': '개천절', '2026-10-09': '한글날', '2026-10-30': '핼러윈 앞', '2026-10-31': '핼러윈'}
TAG.update({k: v['tag'] for k, v in D['night']['nights'].items() if v.get('tag')})
days, skip = {}, []
k = dt.date.fromisoformat(FIRST)
while k <= dt.date.fromisoformat(LAST):
    s = k.isoformat(); one = {}
    for c in codes:
        x = []
        for key in ('a', 'b', 'n', 'r'):
            for h in H:
                t = (s, c, h)
                if t not in r1.index or t not in r12.index:
                    x = None; break
                v = r12.loc[t]['예보'] if key == 'n' else r1.loc[t][{'a': '인구', 'b': '평균4', 'r': '예보'}[key]]
                x.append(round(float(v) / 10))
            if x is None: break
        if x is None: one = None; break
        one[c] = x
    if one is None: skip.append(s)
    else: days[s] = {'w': WD[k.weekday()], 'tag': TAG.get(s, ''), 'c': one}
    k += dt.timedelta(days=1)
# 같은 밤 확인: data.json 금·토 밤 값(사람 단위)과 이 파일(10명 단위)이 반올림 차이 안쪽인지
bad = 0
for s, nt in D['night']['nights'].items():
    if s not in days: continue
    for c in codes:
        for j, key in enumerate(('a', 'b', 'n', 'r')):
            for i in range(len(H)):
                if abs(days[s]['c'][c][j * 9 + i] * 10 - nt[c][key][i]) > 5: bad += 1
if bad: sys.exit(f'data.json 밤과 {bad}칸 다름, 멈춤')
OUTJ = {'h': H, 'unit': 10, 'keys': ['a', 'b', 'n', 'r'], 'first': min(days), 'last': max(days), 'skip': skip, 'days': days,
        'src': '서울 열린데이터광장 서울 생활인구(OA-23016), 예보는 주마다 그 전 밤으로만 다시 배운 AI가 학습에 안 쓴 밤을 낮 12시에 미리, 밤에는 1시간마다 실제로 다음 시각을 다시 예보한 결과'}
json.dump(OUTJ, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('넣은 날', len(days), OUTJ['first'], '~', OUTJ['last'], '빠진 날', skip, '같은 금·토 밤 확인', sum(1 for s in D['night']['nights'] if s in days))
