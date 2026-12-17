# 실시간 「내일 밤」 예보 준비와 정리(12/15 새벽, 최종 시험을 연 뒤에만 돌림)
#   큐브: python3 -I analysis/고도화/내일밤_실시간.py 큐브 <rows.json> <cubes47.npz> <출력 npz>
#     rows.json = 서울 열린데이터광장 OA-23016 시트 미리보기(인증키 없이 누리집 그대로)에서 받은 [날짜, 시, 행정동코드, 생활인구합계] 줄(hi47/dk/live_fetch.py)
#     파일(달 zip)로 만든 캐시 값은 그대로 두고 빈 칸(2026.12.1 뒤)만 채움, 겹치는 날(11/29~30)로 두 출처가 같은지 확인
#   정리: python3 -I analysis/고도화/내일밤_실시간.py 정리 <live_pred.pkl> <결정 json> <출력 json> <받은 날> <미리보기 갱신일>
import sys, os, json, numpy as np, pandas as pd
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]; KI = {h: i for i, h in enumerate(HRS)}
mode = sys.argv[1]
if mode == '큐브':
    RJ, CUBE, OUTN = sys.argv[2:5]
    Z = np.load(CUBE); POP, SEO = Z['POP'], Z['SEO']
    NIGHTS = pd.to_datetime(Z['NIGHTS'].astype('datetime64[D]')); DONGS = [str(x) for x in Z['DONGS']]; DI = {c: i for i, c in enumerate(DONGS)}
    r = pd.DataFrame(json.load(open(RJ)), columns=['ymd', 'tt', 'code', 'pop'])
    r['날'] = pd.to_datetime(r['ymd'], format='%Y%m%d'); r = r[r['tt'].isin(HRS)].copy()
    r['밤'] = r['날'] - pd.to_timedelta((r['tt'] < 6).astype(int), unit='D')
    cnt = r.groupby('날')['code'].nunique(); hrs = r.groupby('날')['tt'].nunique()
    print('미리보기 날짜별 동 수', cnt.to_dict()); print('시각 수', hrs.to_dict())
    seo = r.groupby(['밤', 'tt'])['pop'].sum()
    # 겹치는 밤 확인(캐시에 있는 칸)
    NI = {n: i for i, n in enumerate(NIGHTS)}
    chk = []
    for x in r[r['code'].isin(DI) & r['밤'].isin(NI)].itertuples():
        v = POP[NI[x.밤], DI[x.code], KI[x.tt]]
        if np.isfinite(v): chk.append((x.밤, x.code, x.tt, v, x.pop))
    chk = pd.DataFrame(chk, columns=['밤', 'code', 'tt', '파일', '미리보기'])
    if len(chk):
        rel = (chk['미리보기'] / chk['파일'] - 1).abs()
        print('겹친 칸', len(chk), '상대 차이 최대', round(float(rel.max()), 6), '평균', round(float(rel.mean()), 6))
    sc = []
    for (n, t), v in seo.items():
        if n in NI and np.isfinite(SEO[NI[n], KI[t]]): sc.append(v / SEO[NI[n], KI[t]] - 1)
    if sc: print('서울 합계 겹친 칸', len(sc), '상대 차이 최대', round(float(np.max(np.abs(sc))), 6))
    end = pd.Timestamp('2026-12-21'); NEW = pd.date_range(NIGHTS[0], end)
    P2 = np.full((len(NEW), POP.shape[1], POP.shape[2]), np.nan); P2[:len(NIGHTS)] = POP
    S2 = np.full((len(NEW), SEO.shape[1]), np.nan); S2[:len(NIGHTS)] = SEO
    NI2 = {n: i for i, n in enumerate(NEW)}; filled = 0
    for x in r[r['code'].isin(DI)].itertuples():
        i = NI2.get(x.밤)
        if i is not None and np.isnan(P2[i, DI[x.code], KI[x.tt]]): P2[i, DI[x.code], KI[x.tt]] = x.pop; filled += 1
    full = r.groupby('날')['code'].nunique(); okday = set(full[full >= 0.99 * full.max()].index)
    for (n, t), v in seo.items():
        i = NI2.get(n); d = n + pd.Timedelta(days=int(t < 6))
        if i is not None and np.isnan(S2[i, KI[t]]) and d in okday: S2[i, KI[t]] = v
    last_full = max(n for n in NEW if np.isfinite(P2[NI2[n]]).all())
    print('채운 칸', filled, '마지막으로 다 있는 밤', last_full.date())
    np.savez(OUTN, POP=P2, SEO=S2, NIGHTS=NEW.values.astype('datetime64[D]').astype('int64'), DONGS=Z['DONGS'], ORG=Z['ORG'], LAST=np.array([str(last_full.date())]))
elif mode == '정리':
    PK, DEC, OUTJ, GOT, UPD = sys.argv[2:7]
    R = pd.read_pickle(PK); dec = json.load(open(DEC, encoding='utf-8'))
    Z = np.load(dec['큐브']); DONGS = [str(x) for x in Z['DONGS']]
    HERE = os.path.dirname(os.path.abspath(__file__))
    nm = pd.read_csv(os.path.join(HERE, '..', '추가자료', '동이름.csv'), encoding='utf-8-sig', dtype=str).set_index('행정동코드')
    C = {int(k): float(v) for k, v in dec.get('c_실시간', dec['c']).items()}
    WD = '월화수목금토일'; nights = []
    for n, x in R.groupby('밤'):
        k = int(x['k'].iloc[0]); c = C.get(k, C.get(max(kk for kk in C if kk <= k), 1.0))
        last = pd.Timestamp(x['자료끝밤'].iloc[0]); f0 = pd.Timestamp(x['예보하는때'].iloc[0])
        dongs = []
        for di, y in x.groupby('d'):
            y = y.sort_values('kh'); code = DONGS[di]
            hrs = [dict(시=HRS[r.kh], 예보인구=int(round(r.예보)), 기준평균=int(round(r.문턱기준)), 예보비=round(float(r.예보 / r.문턱기준), 3), 경보=bool(r.예보 > r.문턱기준 * 1.1 * c)) for r in y.itertuples()]
            top = max(hrs, key=lambda h: h['예보인구'])
            dongs.append(dict(코드=code, 동=nm.loc[code, '행정동'], 번화가=nm.loc[code, '번화가묶음'], 시각=hrs,
                              요약=dict(가장붐빌시각=top['시'], 그시각평소보다=f"{(top['예보비'] - 1) * 100:+.0f}%",
                                      밤전체평소보다=f"{(sum(h['예보인구'] for h in hrs) / sum(h['기준평균'] for h in hrs) - 1) * 100:+.0f}%", 경보시각수=sum(h['경보'] for h in hrs))))
        nights.append(dict(목표밤=f"{n.date()}({WD[n.dayofweek]})", 자료끝밤=str(last.date()), 자료끝에서며칠앞=int((n - last).days), k=k,
                           예보하는때로본날=f"{f0.date()} 낮 12시까지의 자료", 경보문턱배수=c, 동=dongs))
    out = dict(설명=f'실시간 「내일 밤」 예보: {GOT}에 받을 수 있던 마지막 자료로 만든 예보(실제 인구는 아직 없음), 서울 생활인구 OA-23016 시트 미리보기(데이터 갱신일 {UPD})',
               공개지연=dec.get('공개지연', ''), 날씨=dec.get('실시간날씨', ''), 기준평균='k ≤ 6이면 같은 요일 지난 4주 평균, k ≥ 7이면 예보하는 때 아는 같은 요일 4개(2~5주 전) 평균', 밤=nights)
    json.dump(out, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('저장', OUTJ, len(nights), '밤')
