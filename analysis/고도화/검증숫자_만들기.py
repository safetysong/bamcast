# 서비스가 읽을 검증 숫자 초안 만들기(12/14 밤): 채점47.py가 낸 json에서 고른 방법과 비교 상대 숫자만 뽑아 W/analysis/고도화/검증숫자_초안.json으로 씀
# 1단계(지금): 고르기 기간 숫자만 넣고 최종 시험 칸은 비워 둠(null), 2단계에서 최종 시험 채점 json을 둘째 인자로 주면 그 칸을 채움
# 실행: python3 -I analysis/고도화/검증숫자_만들기.py <고르기 채점 json> <최종 시험 채점 json 또는 -> <출력 json> <결정 json>
import sys, json, datetime as dt
SEL, FIN, OUT, DEC = sys.argv[1:5]
dec = json.load(open(DEC, encoding='utf-8'))
def pick(res, names):
    keep = ('F1', '적중', '맞음', '인원오차', '헛경보', '풀린곳헛경보', '새로붐빔잡음', '새로붐빔', '붐빈칸', '칸')
    out = {}
    for wn, a in res['결과'].items():
        out[wn] = {}
        for hn in ('1시간 앞', '저녁 6시', '낮 12시', '2시간 앞'):
            if hn not in a: continue
            out[wn][hn] = {show: {k: a[hn][src][k] for k in keep} for show, src in names.items() if src in a[hn]}
    return out
S = json.load(open(SEL, encoding='utf-8'))
F = None if FIN == '-' else json.load(open(FIN, encoding='utf-8'))
names = dec['보일 이름']  # {보일 이름: 채점 json 안 방법 이름}
doc = {
    '만든때': dt.datetime.now().strftime('%Y-%m-%d %H:%M'),
    '상태': '1단계 초안: 고르기 기간 숫자만, 최종 시험 칸은 비어 있음(2단계에서 한 번 열어 채움)' if F is None else '2단계: 최종 시험 한 번 연 숫자 포함',
    '자료': {'출처': '서울 열린데이터광장 생활인구(행정동, OA-23016)', '자료기간': '2023-01-01 ~ 2026-11-30(47개월)', '동수': 19, '번화가수': 10,
             '시각': '낮 12시~새벽 3시', '고르기기간': {'시작': '2024-01-01', '끝': '2025-11-30', '주': 100, '밤': 700, '채점한 주': 87, '채점한 밤': 609, '뺀 주': '2024-07-01~2024-09-29(13주, 자료 계단, 모든 방법에서 똑같이 뺌)', '칸(1시간 앞)': S['결과']['고르기 전체']['1시간 앞']['1시간 전 그대로']['칸']},
             '최종시험기간': {'시작': '2025-12-29', '끝': '2026-11-29', '주': 48, '밤': 336}, '배움만': '2023-01-01~2023-12-31, 2025-12-01~2025-12-28'},
    '붐빔기준': '같은 동·시각이 같은 요일 지난 4주 평균의 1.10배를 넘으면 붐빔',
    '점수': {'F1': '맞은 비율과 적중을 함께 본 값(100 만점)', '맞음': '붐빈다고 한 것 중 실제 붐빈 비율(%)', '적중': '실제 붐빈 칸 중 미리 잡은 비율(%)',
             '인원오차': 'WAPE, 모든 칸 |예보 인원 − 실제 인원| 합 ÷ 실제 인원 합(%)', '헛경보': '붐빈다고 했는데 안 붐빈 칸 수'},
    '결정': dec['결정'],
    '고르기기간': pick(S, names),
    '최종시험': None if F is None else pick(F, names),
}
json.dump(doc, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('씀', OUT)
