# 서비스용 내일 밤 예보 뽑기(12/15 새벽): 최종 시험 예보 파일에서 뽑기만 함(새로 배우지 않음)
#   1) 내일밤_시연.json: 2026-09-11(금) 낮 12시에 사장님이 보는 「앞으로 사흘」(9/12 k=1, 9/13 k=2, 9/14 k=3)과 「어제 미리 본 오늘 밤」(9/11 밤을 k=1(9/10)·k=3(9/8)에 예보한 것)
#   2) 서비스용_예보.csv: 최종 시험 기간 모든 밤 × k 1·2·3 × 19개 동 × 19~03시, 서비스용_예보_지난주.csv는 같은 모양의 「지난주 그대로」
# 실행: FINAL_TEST=open_stage2 python3 -I analysis/고도화/내일밤_서비스.py <결정 json> <출력 json> <csv 폴더> k1=<최종 pred.pkl> k2=<…> k3=<…>
#   결정 json의 「c」 칸(k마다 경보 문턱 배수)을 씀, 경보 = 예보 인구 > 평균4 × 1.1 × c
import sys, os, json, numpy as np, pandas as pd
assert os.environ.get('FINAL_TEST') == 'open_stage2', '최종 시험 예보에서만 뽑음(FINAL_TEST=open_stage2)'
DEC, OUTJ, CSVD = sys.argv[1:4]
P = dict(a.split('=', 1) for a in sys.argv[4:])
dec = json.load(open(DEC, encoding='utf-8'))
C = {int(k): (v if isinstance(v, list) else [float(v), float(v)]) for k, v in dec['c'].items()}  # k마다 [저녁 19~23시 c, 새벽 0~3시 c]
HERE = os.path.dirname(os.path.abspath(__file__))
nm = pd.read_csv(os.path.join(HERE, '..', '추가자료', '동이름.csv'), encoding='utf-8-sig', dtype=str).set_index('행정동코드')
Z = np.load(dec['큐브'])
DONGS = [str(x) for x in Z['DONGS']]
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]
R = {}
for kk, p in P.items():
    k = int(kk[1:]); x = pd.read_pickle(p); x = x[x['기간'] == '최종'].copy()
    x['k'] = k; x['코드'] = [DONGS[i] for i in x['d']]; x['시'] = [HRS[i] for i in x['kh']]
    cc = C.get(k, [1.0, 1.0]); x['경보'] = x['예보'] > x['평균4'] * 1.1 * np.where(x['kh'].values >= 12, cc[1], cc[0])
    R[k] = x
WD = '월화수목금토일'
def night(k, target):
    x = R[k]; x = x[x['밤'] == pd.Timestamp(target)]
    t = pd.Timestamp(target); made = t - pd.Timedelta(days=k)
    dongs = []
    for c in DONGS:
        y = x[x['코드'] == c].sort_values('kh')
        if len(y) == 0: continue
        hrs = [dict(시=int(r.시), 예보인구=int(round(r.예보)), 평균4=int(round(r.평균4)), 예보비=round(float(r.예보 / r.평균4), 3), 경보=bool(r.경보),
                    실제인구=None if pd.isna(r.인구) else int(round(r.인구)), 실제붐빔=bool(r.붐빔)) for r in y.itertuples()]
        top = max(hrs, key=lambda h: h['예보인구']); topr = max(hrs, key=lambda h: h['예보비'])
        dongs.append(dict(코드=c, 동=nm.loc[c, '행정동'], 자치구=nm.loc[c, '자치구'], 번화가=nm.loc[c, '번화가묶음'], 시각=hrs,
                          요약=dict(가장붐빌시각=top['시'], 그시각예보인구=top['예보인구'], 그시각평소보다=f"{(top['예보비'] - 1) * 100:+.0f}%",
                                  평소보다가장높은시각=topr['시'], 그시각평소보다_가장높음=f"{(topr['예보비'] - 1) * 100:+.0f}%",
                                  밤전체평소보다=f"{(sum(h['예보인구'] for h in hrs) / sum(h['평균4'] for h in hrs) - 1) * 100:+.0f}%",
                                  경보시각수=sum(h['경보'] for h in hrs), 실제붐빈시각수=sum(h['실제붐빔'] for h in hrs))))
    b = x['붐빔'].values; f = x['경보'].values; tp = int((b & f).sum())
    return dict(목표밤=f"{t.date()}({WD[t.dayofweek]})", 예보한때=f"{made.date()}({WD[made.dayofweek]}) 낮 12시", k=k, 경보문턱배수=dict(저녁19_23시=C.get(k, [1.0, 1.0])[0], 새벽0_3시=C.get(k, [1.0, 1.0])[1]),
                이밤성적=dict(경보=int(f.sum()), 붐빔=int(b.sum()), 맞힘=tp, 헛경보=int((f & ~b).sum())), 동=dongs)
out = dict(설명='밤예보 AI 「내일 밤·사흘 앞」 예보(최종 시험 예보 파일에서 뽑음, 새로 배우지 않음), 서울 생활인구 OA-23016, 평균4 = 같은 요일 지난 4주 같은 시각 평균, 붐빔 = 실제 인구 > 평균4 × 1.1, 경보 = 예보 인구 > 평균4 × 1.1 × 경보문턱배수',
           날씨='예보에 쓴 날씨(비·기온)는 그 시각 실제 관측(날씨 예보가 맞았다고 가정)' if dec.get('날씨') == '관측' else dec.get('날씨', ''),
           기준='2026-09-11(금) 낮 12시',
           앞으로사흘=[night(1, '2026-09-12'), night(2, '2026-09-13'), night(3, '2026-09-14')],
           어제미리본오늘밤=[night(1, '2026-09-11'), night(3, '2026-09-11')])
json.dump(out, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# 서비스용 표(모든 밤)
rows = []
for k in sorted(R):
    x = R[k]
    rows.append(pd.DataFrame({'예보한날': (x['밤'] - pd.Timedelta(days=k)).dt.strftime('%Y-%m-%d'), '목표밤': x['밤'].dt.strftime('%Y-%m-%d'), 'k': k, '행정동코드': x['코드'], '시': x['시'],
                              '예보인구': x['예보'].round(0).astype('Int64'), '평균4': x['평균4'].round(0).astype('Int64'), '실제인구': x['인구'].round(0).astype('Int64'),
                              '경보': x['경보'].astype(int), '실제붐빔': x['붐빔'].astype(int), '_kh': x['kh'], '_lw': x['지난주'], '_m4': x['평균4']}))
A = pd.concat(rows).sort_values(['목표밤', 'k', '행정동코드', '_kh'])
assert not A.duplicated(['목표밤', 'k', '행정동코드', '시']).any()
S = A.drop(columns=['_kh', '_lw', '_m4'])
S.to_csv(os.path.join(CSVD, '서비스용_예보.csv'), index=False, encoding='utf-8')
L = S.copy()  # 같은 줄에서 예보만 「지난주 그대로」로 바꿈(경보 = 지난주 값 > 평균4 × 1.1)
L['예보인구'] = A['_lw'].round(0).astype('Int64').values; L['경보'] = (A['_lw'] > A['_m4'] * 1.1).astype(int).values
L.to_csv(os.path.join(CSVD, '서비스용_예보_지난주.csv'), index=False, encoding='utf-8')
print('시연', OUTJ, '서비스 표', len(S), '줄', S['목표밤'].min(), '~', S['목표밤'].max())
