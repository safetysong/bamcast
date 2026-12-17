# 결과16_실시간.json 만들기: R1~R4 결과 파일을 한 곳에 모음(12/15 새벽, 실시간 일꾼)
# 쓰는 법: python3 -I 실시간_정리.py <r1 json> <r3 json> <보정_30 json> <보정_00 json> <밤늘면 json> <오차잇기 json> <서비스 모델 js> <경계 js> <출력 json> [서비스정의 json]
import sys, json

R1, R3, C30, C00, LC, EC, MODJS, BJS, OUTJ = sys.argv[1:10]
SVC = sys.argv[10] if len(sys.argv) > 10 else None
ld = lambda p: json.load(open(p, encoding='utf-8'))
r1, r3, c30, c00, lc, ec = ld(R1), ld(R3), ld(C30), ld(C00), ld(LC), ld(EC)
txt = open(MODJS, encoding='utf-8').read()
model = json.loads(txt[txt.index('export default ') + len('export default '):].rstrip().rstrip(';'))
T1 = r1['표1']['WAPE']['시험 밤']; FL = r3['C_단계']['결과']
RULE = r3['C_단계']['고른길']; OLD = '전: 12/14 단계 AI'
OUT = {
    '설명': '실시간 밤 예보 정확도 올리기(R1~R4), 시험 밤마다 그 앞 밤들로만 배우고 고름, 자세한 글은 결과16_실시간.md',
    '밤': r3['nights'], '시험밤': r3['시험밤'], '줄수': r1['rows'],
    '전후': {
        '인구숫자_WAPE': {k: {'전_흐름따라가기': T1[k]['flow'], '후_앞밤으로고른섞기': T1[k]['blend'], '서울시예측하나': T1[k]['seoul'], '칸': T1[k]['건수'], '밤': T1[k]['밤']} for k in ('1', '2', '3')},
        '평소보다10%붐빔_F1': {'전_흐름따라가기': r3['B_붐빔']['전체']['all']['flow'], '후_서울시예측': r3['B_붐빔']['전체']['all']['seoul']},
        '1시간전예보_서비스정의': (lambda s: {'정의': s['정의'], '전': '흐름 규칙', '후': '3:1 이음(ba8b02f1, 지금 서비스)', '칸': s['1시간']['전체']['칸'], '서울시칸': s['1시간']['전체']['서울시 칸'],
                              'WAPE': s['1시간']['전체']['WAPE'], '붐빔F1': s['1시간']['전체']['붐빔F1'], '실제붐빔': s['1시간']['전체']['실제 붐빔'],
                              '몇시간앞_같은칸': {k: {'칸': v['전체']['칸'], 'WAPE': v['전체']['WAPE'], '붐빔F1': {m: x['F1'] for m, x in v['전체']['붐빔F1'].items()}} for k, v in s['몇시간앞'].items()},
                              '시각별치우침고치기': {k: v['전체']['WAPE'] for k, v in s['시각별치우침고치기'].items()}})(ld(SVC)) if SVC else None,
        '혼잡단계': {'전': {'이름': OLD, **FL[OLD]['all']}, '후': {'이름': RULE, **FL[RULE]['all']},
                   '후_경계고정(서비스 파일만 바꿀 때)': {'이름': '두 단계 규칙(경계)', **FL['두 단계 규칙(경계)']['all']}},
    },
    'R1': r1,
    'R1_서비스정의': ld(SVC) if SVC else None,
    'R2_인구': r3['A_인구'], 'R2_붐빔': r3['B_붐빔'],
    'R2_옮기는비율': {'30분값': c30, '정각값': c00},
    'R3_단계': r3['C_단계'],
    'R3_서울시오차이어받기·장소별치우침': ec,
    'R4_밤늘면': lc,
    '서비스모델_lvmodel': model,
    '서버_경계함수_js': open(BJS, encoding='utf-8').read(),
    '서버_경계함수_설명': 'levelBounds(모은 줄) → ruleModel(경계) → lvai.js 모델과 같은 모양, 서버가 30분마다 Object.assign(M, ...) 하면 경계가 그 시각까지 줄로 바뀜(파이썬 bounds와 경계 차이 최대 0.041%, check 40칸 같음)',
    '서비스모델_설명': '시연판/src/lvmodel.js와 같은 모양(lvai.js 코드 그대로 돌아감), 두 단계 규칙을 소프트맥스 계수로 옮긴 것, bounds = 장소별 단계 경계(사람 수), check = 서비스 시험(실시간인구_시험.mjs)용 40칸',
}
json.dump(OUT, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('저장', OUTJ, '서비스 모델 방법', model['method'], 'check', len(model['check']))
