# 2단계 숫자 내기(12/15 새벽): 채점48.py 가 낸 최종 시험 json·고르기 기간 json과 화면 숫자(verify.json, 읽기만)를 묶어 결과13_최종.json 으로 씀
# 칸 뜻: 맞음 = 「붐빔」이라 한 것 중 실제 붐빈 비율(정밀도 %), 잡음 = 실제 붐빈 칸 중 미리 잡은 비율(재현율 %), 헛경보 = 붐빈다 했는데 안 붐빈 칸 수, F1, 인원오차 = WAPE(%)
# 실행: python3 -I analysis/고도화/최종숫자48.py <최종 채점 json> <고르기 채점 json> <verify.json> <결정 json> <출력 json>
import sys, json, datetime as dt
FIN, SEL, VER, DEC, OUT = sys.argv[1:6]
F = json.load(open(FIN, encoding='utf-8')); S = json.load(open(SEL, encoding='utf-8'))
V = json.load(open(VER, encoding='utf-8')); dec = json.load(open(DEC, encoding='utf-8'))
MORE = dec.pop('더 올릴 방법', [])  # 결정 json에 함께 적어 둔 「더 올릴 방법」은 따로 칸을 둠
assert F['최종시험'] and not S['최종시험']
KEEP = ('맞음', '잡음', '헛경보', 'F1', '인원오차', '경보', '붐빈칸', '칸')
CASES = ('1시간 앞', '저녁 6시', '낮 12시')
def table(res):
    return {wn: {hn: {mn: {k: v[k] for k in KEEP} for mn, v in a[hn].items() if not mn.startswith('_')} for hn in CASES if hn in a} for wn, a in res['결과'].items()}
def wins(res, key):
    return {wn: {hn: {ai: {k: v[k] for k in ('ai', '흐름', '같음', '모두')} for ai, v in a[hn][key].items()} for hn in CASES if hn in a} for wn, a in res['결과'].items()}
def newbusy(res):
    out = {}
    for wn, a in res['결과'].items():
        b = a['저녁 6시']; out[wn] = {'모두': b['흐름 따라가기']['새로붐빔']}
        for mn, v in b.items():
            if not mn.startswith('_'): out[wn][mn] = v['새로붐빔잡음']
    return out
# 화면 숫자와 같은 칸끼리(철 이름은 verify.json 「철이름」과 같게)
fin = F['결과']
CASE_V = {'저녁 6시에 그날 밤': '저녁 6시', '낮 12시에 그날 밤': '낮 12시', '1시간 전 다시': '1시간 앞'}
cmp_ = []
for row in V['철']:
    hn = CASE_V[row['이름']]
    for j, sn in enumerate(V['철이름']):
        if sn not in fin: continue
        a = fin[sn][hn]
        cmp_.append({'예보': row['이름'], '철': sn,
                     '화면 지금(12/08 AI, 2025.9.30부터 14개월로 배움)': {'AI': row['칸'][j][0], '흐름 따라가기': row['칸'][j][1]},
                     '이번 최종 시험(같은 48주·같은 칸)': {mn: a[mn]['F1'] for mn in ('12/08 판 그대로(2025.9.30부터 배움)', '12/08 방법 + 47개월 자료', 'AI 새 방법', '흐름 따라가기') if mn in a}})
six_old = {r['이름']: r for r in V['저녁6시']['줄']}
gaeul = fin.get('가을 8주(10~11월)', {}).get('저녁 6시', {})
six_cmp = {'화면 지금(가을 8주 저녁 6시)': six_old,
           '이번(가을 8주 저녁 6시)': {mn: {k: gaeul[mn][k] for k in ('맞음', '잡음', '헛경보', 'F1')} for mn in gaeul if not mn.startswith('_')}}
doc = {
    '만든때': (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).strftime('%Y-%m-%d %H:%M 한국 시각'),
    '상태': '2단계: 최종 시험(2025.12.29~2026.11.29, 48주)을 한 번 연 숫자, 방법은 그 전에 고르기 기간(2024.1~2025.11)으로만 고름',
    '주의': '최종 시험 기간은 앞서(12/08·12/14) 약점을 찾는 데 쓰인 적이 있어 「완전히 처음 보는 기간」은 아님, 날씨는 실제 관측(예보가 맞았다고 가정), 2026.11.2~11.30 날씨는 다른 출처로 이음',
    '칸 뜻': {'맞음': '붐빔이라 한 것 중 실제 붐빈 비율(정밀도, %)', '잡음': '실제 붐빈 칸 중 미리 잡은 비율(재현율, %)', '헛경보': '붐빈다 했는데 안 붐빈 칸 수',
             'F1': '맞음과 잡음을 함께 본 값(100 만점)', '인원오차': 'WAPE, 모든 칸 |예보 인원 − 실제 인원| 합 ÷ 실제 인원 합(%)', '경보': '붐빔이라 한 칸 수', '붐빈칸': '실제 붐빈 칸 수', '칸': '채점한 칸 수(동 × 밤 × 맞힐 시각)'},
    '붐빔기준': '같은 동·시각이 같은 요일 지난 4주 평균의 1.10배를 넘으면 붐빔(정답 기준, 모든 방법 같음)',
    '결정': dec,
    '새 방법': F['새 방법'],
    '최종시험': table(F),
    '새붐빔': {'뜻': '저녁 6시엔 평소 수준(지금 인구 ÷ 지난 4주 평균 ≤ 1.1)이다가 그날 밤 붐빈 칸을 저녁 6시에 미리 붐빔이라 한 수(verify.json 「새붐빔」과 같은 뜻)', '철마다': newbusy(F)},
    '주마다': {'뜻': '주마다 AI F1이 흐름 따라가기보다 높은 주 수(붐빈 칸이 없는 주는 뺌)', '철마다': wins(F, '_주마다')},
    '곳마다': {'뜻': '행정동(19곳)마다 AI F1이 흐름 따라가기보다 높은 곳 수(그 기간 붐빈 칸이 없는 동은 뺌), 번화가(10곳)마다도 함께',
              '동마다': wins(F, '_동마다'), '번화가마다': wins(F, '_번화가마다')},
    '화면과 견줌': {'철마다 F1': cmp_, '저녁 6시 가을 표': six_cmp},
    '더 올릴 방법': MORE,
    '고르기기간': {'뜻': '방법을 고른 기간(2024.1~2025.11 중 자료 계단 13주를 뺀 87주) 숫자', '표': table(S), '새붐빔': newbusy(S)},
}
json.dump(doc, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('씀', OUT)
