# 실험48.py 가 읽어 들이는 2단계 새 변수(12/15 새벽): 실험48.py 안에서 exec로 돌아 X·EVT·WX2F를 채움(따로 실행하지 않음)
# evt: 환경 변수 EVT_DIR 폴더의 밤달력_추가.csv(밤 하나에 한 줄, 숫자 칸을 모두 변수로)와 행사_동.csv(밤, 행정동코드, 종류: 그 동 그 밤 행사)
#      행사_동은 종류마다 「이 동 오늘 밤 행사」 0/1, 모든 종류 합, 지난 4주 같은 요일 기준 속 행사 수(기준이 행사로 부풀었는지)
# wx2: 환경 변수 WX2 json(Open-Meteo 꼴 hourly), 비·기온 말고 다른 칸을 맞힐 시각 값으로
# 둘 다 「그날 미리 알 수 있는 값」으로 다룸: 행사 일정은 미리 알려짐, 날씨·미세먼지는 실제 관측을 씀(예보가 맞았다고 가정)
def _num(s):
    s2 = pd.to_numeric(s, errors='coerce')
    return s2 if s2.notna().sum() > 0 else None
WXLIKE = ('시작시', '해짐', '기온', '체감', '바람', '습도', '구름', 'pm', '비_', '눈_', '전날예보')  # 값이 없으면 빈 칸 그대로 둘 칸(나머지 행사 칸은 빈 칸 = 0)
DUP = {'공휴일_고친목록', '다음날쉼_고친목록'}  # 실험48.py 공휴일 목록에 같은 고침을 넣어 겹치므로 뺌
if EVT_DIR:
    A = pd.read_csv(os.path.join(EVT_DIR, '밤달력_추가.csv'), encoding='utf-8-sig')
    dc = next(c for c in A.columns if c in ('밤', 'date', '날짜', '날'))
    A[dc] = pd.to_datetime(A[dc]); A = A.drop_duplicates(dc).set_index(dc).reindex(NIGHTS)
    SKIP = set(x for x in os.environ.get('EVT_SKIP', '').split(',') if x) | DUP
    EVT_WX = os.environ.get('EVT_WX', '0') == '1'  # 1이면 밤달력의 저녁 날씨·미세먼지 칸도 evt에 넣음(기본은 행사·달력 칸만, 날씨는 wx2로 따로)
    for c in A.columns:
        if c in SKIP: continue
        wxl = any(w in c for w in WXLIKE) and not ('시작시' in c or '해짐' in c)
        if wxl and not EVT_WX: continue
        v = A[c]
        if v.dtype == bool: v = v.astype(float)
        v = _num(v)
        if v is None: continue
        if not any(w in c for w in WXLIKE + ('야구', '큰공연')): v = v.fillna(0)  # 야구·큰공연은 빈 칸 = 모름이라 그대로 둠(0이면 「없음」으로 잘못 읽음, 자료 일꾼 안내)
        X['ev_' + c] = v.values.astype(float)[n_]; EVT.append('ev_' + c)
    p2 = os.path.join(EVT_DIR, '행사_동.csv')
    if os.path.exists(p2) and os.environ.get('EVT_DONG', '1') != '0':
        B = pd.read_csv(p2, encoding='utf-8-sig', dtype=str)
        cc = next(c for c in B.columns if '코드' in c); kc = next((c for c in B.columns if c in ('종류', 'kind', '행사종류')), None)
        dc2 = next(c for c in B.columns if c in ('밤', 'date', '날짜', '날'))
        B[dc2] = pd.to_datetime(B[dc2]); B = B[B[dc2].isin(NI) & B[cc].isin(DI)]
        ALL = np.zeros((NN, ND))
        kinds = B[kc].value_counts() if kc else pd.Series(dtype=int)
        for k in [k for k, cnt in kinds.items() if cnt >= 20][:int(os.environ.get('EVT_TOPK', '8'))]:  # EVT_TOPK: 종류 칸 수(12/15 3판에서 종류가 늘어 더 둘 수 있게, 없으면 8로 예전과 같음)
            Z = np.zeros((NN, ND)); s = B[B[kc] == k]
            Z[s[dc2].map(NI).values, s[cc].map(DI).values] = 1
            X['동행사_' + str(k)] = Z[n_, d_]; EVT.append('동행사_' + str(k))
        np.add.at(ALL, (B[dc2].map(NI).values, B[cc].map(DI).values), 1)
        X['동행사_수'] = ALL[n_, d_]; EVT.append('동행사_수')
        X['기준속동행사'] = sum(shift(ALL, k) for k in (7, 14, 21, 28))[n_, d_]; EVT.append('기준속동행사')
        # 동마다 큰 행사(자료 일꾼 되짚기: 불꽃·제야 타종·핼러윈 금토·잠실 큰 공연·거리축제·대학축제 밤은 붐빈 시간 비율이 크게 높음), evtd 묶음 = 큰 행사 + 야구(잠실 쪽 동)
        BIG = {'불꽃축제', '연말타종', '핼러윈주말', '공연', '거리축제', '대학축제'}
        BIG |= {x for x in os.environ.get('EVT_BIG_ADD', '').split(',') if x}  # EVT_BIG_ADD: 큰 행사에 더할 종류(쉼표, 12/15 3판 시험용)
        Z = np.zeros((NN, ND)); s = B[B[kc].isin(BIG)]; np.add.at(Z, (s[dc2].map(NI).values, s[cc].map(DI).values), 1)
        X['동큰행사'] = Z[n_, d_]; EVT.append('동큰행사'); EVTD.append('동큰행사')
        X['기준속동큰행사'] = sum(shift(Z, k) for k in (7, 14, 21, 28))[n_, d_]; EVT.append('기준속동큰행사'); EVTD.append('기준속동큰행사')
        if '동행사_야구' in X: EVTD.append('동행사_야구')
    print('evt 변수', len(EVT), EVT, '| evtd', EVTD, flush=True)
if WX2:
    for pth in WX2.split(','):  # 여러 json을 쉼표로(예: 날씨_넓게.json,미세먼지.json)
        w2 = json.load(open(pth))['hourly']
        W2 = pd.DataFrame(w2); W2['time'] = pd.to_datetime(W2['time']); W2 = W2.drop_duplicates('time').set_index('time')
        for c in W2.columns:
            if c in ('precipitation', 'temperature_2m') or 'wx_' + c in WX2F: continue
            v = _num(W2[c])
            if v is None: continue
            X['wx_' + c] = v.reindex(ts).values; WX2F.append('wx_' + c)
    print('wx2 변수', WX2F, flush=True)
if SUB:
    # sub: 지하철 하차(12/15, 환경 변수 SUB = 번화가_하루.csv·번화가_저녁몫.csv 폴더), 동 → 번화가로 이어 붙임
    # 모두 지난 자료만 씀(하루 자료는 7일 앞까지, 달 자료는 지난달까지): 낮 12시에 미리 알 수 있는 값
    SD = pd.read_csv(os.path.join(SUB, '번화가_하루.csv'), encoding='utf-8-sig', parse_dates=['날'])
    PV = SD.pivot(index='날', columns='번화가', values='하차_연속역').astype(float)
    dr = pd.date_range(NIGHTS[0] - pd.Timedelta(days=800), NIGHTS[-1], freq='D')
    PV = PV.reindex(dr)
    ORGS = sorted(set(code2org.values())); OI = {o: i for i, o in enumerate(ORGS)}
    M = PV.reindex(columns=ORGS).values  # 날 × 번화가
    p0 = dr.get_loc(NIGHTS[0])
    def S(lag):  # 밤 × 번화가, lag일 전 하차
        return M[p0 - lag: p0 - lag + NN]
    def MS(a, b):  # lag a~b일 전 평균(양끝 포함)
        return np.nanmean(np.stack([S(k) for k in range(a, b + 1)]), axis=0)
    o_ = np.array([OI[code2org[c]] for c in DONGS])[d_]
    with np.errstate(all='ignore'):
        wk4 = np.nanmean(np.stack([S(k) for k in (7, 14, 21, 28)]), axis=0)
        F = {
            '지하_지난주비': S(7) / wk4,
            '지하_추세': MS(7, 13) / MS(14, 41),
            '지하_요일비': wk4 / MS(7, 34),
            '지하_작년비': S(364) / np.nanmean(np.stack([S(k) for k in (371, 378, 385, 392)]), axis=0),
            '지하_작년주비': np.nanmean(np.stack([S(k) for k in range(361, 368)]), axis=0) / MS(371, 398),
            '지하_재작년비': S(728) / np.nanmean(np.stack([S(k) for k in (735, 742, 749, 756)]), axis=0),
        }
    sm = pd.read_csv(os.path.join(SUB, '번화가_저녁몫.csv'), encoding='utf-8-sig')
    sm['달'] = pd.PeriodIndex(sm['달'], freq='M')
    SM = sm.pivot(index='달', columns='번화가', values='몫_21_24_연속역').reindex(columns=ORGS)
    mon = NIGHTS.to_period('M')
    prev = SM.reindex(mon - 1).values; prev13 = SM.reindex(mon - 13).values
    with np.errstate(all='ignore'):
        F['지하_밤몫'] = prev
        F['지하_밤몫작년비'] = prev / prev13
    for k, v in F.items():
        X[k] = v[n_, o_]; SUBF.append(k)
    print('sub 변수', SUBF, flush=True)
