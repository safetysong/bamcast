# R2 보정: 서울 실시간 장소 인구(합) → 생활인구 번화가 합계(행정동)로 옮기는 비율과 그 오차, 밤 시각별로 흔들리는 정도(12/15 새벽, 실시간 일꾼)
# - 겹치는 때: 실시간 모으기 시작(12/8 16시 30분) ~ 생활인구 시트 미리보기 마지막(12/9 23시)
# - 시각 맞추기 셋을 견줌: 생활인구 h시 ↔ 실시간 h시 정각 값 / h시 30분 값 / h시 안 값들 평균(빠졌으면 앞 40분 안 마지막 값)
#   생활인구 h시는 h시~h시 59분을 나타내므로 30분 값이 가장 잘 맞음(날을 바꿔도 비율이 가장 덜 흔들림), 아래 표와 json은 ALIGN(기본 30분)으로
# - 비율 C = 실시간 장소 합 ÷ 생활인구 번화가 동 합(값이 1보다 작으면 실시간 구역이 행정동보다 좁음)
# - 오차(옮긴 값 실시간/C 를 생활인구 실제와 견줌, WAPE)
#   ① 하나 비율: 번화가마다 밤 18~02시 비율 평균 하나로 모든 시각을 옮김(겹친 칸 안에서 잼, 같은 칸으로 비율을 정했으니 낙관적)
#   ② 시각별 비율, 다른 날로 잼: 12/8에서 정한 시각별 비율로 12/9를, 12/9로 12/8을 옮김(18~23시만 두 날 다 있음, 공정한 오차)
#   ③ 하나 비율, 다른 날로 잼: 12/8 밤 비율 평균 하나로 12/9를, 반대로도
# - 밤 시각별 흔들림: 시각별 비율의 최소·최대·변동계수(표준편차 ÷ 평균), 18시 대비 새벽 2시 비
# - 참고(us): 실시간 ÷ 생활인구 평균4(같은 요일 지난 4주 평균) 비율의 밤마다 흔들림(12/8~12/13, 생활인구 공개 안 된 밤도 쓸 수 있는 길)
# 쓰는 법: python3 -I 실시간_보정.py <cubes47_live.npz> <rt 폴더> <결과 json>
import sys, os, json, bisect
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from 실시간_공통 import load_rt, PLACES

CUBE, RT, OUTJ = sys.argv[1:4]
Z = np.load(CUBE)
POP = Z['POP']; NIGHTS = pd.to_datetime(Z['NIGHTS'].astype('datetime64[D]'))
DONGS = [str(x) for x in Z['DONGS']]; ORGS = [str(x) for x in Z['ORG']]
HRS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3]; KI = {h: i for i, h in enumerate(HRS)}
NI = {n: i for i, n in enumerate(NIGHTS)}
NIGHT_H = [18, 19, 20, 21, 22, 23, 0, 1, 2]
snap, rt_nights = load_rt(RT)
SER = {}
for (p, t), r in snap.items(): SER.setdefault(p, []).append((pd.Timestamp(t), (r['mn'] + r['mx']) / 2))
for p in SER: SER[p].sort()
def rt_at(place, tau):
    xs = SER.get(place, []); i = bisect.bisect_right(xs, (tau, float('inf'))) - 1
    return xs[i][1] if i >= 0 and tau - xs[i][0] < pd.Timedelta(minutes=40) else None
ALIGN = os.environ.get('ALIGN', '30')  # '00' 정각, '30' 30분, 'mean' 그 시각 안 평균
def clock(n, h): return n + pd.Timedelta(days=int(h < 6)) + pd.Timedelta(hours=h)
def rt_hour(place, n, h):
    c = clock(n, h)
    if ALIGN == '00': return rt_at(place, c)
    if ALIGN == '30': return rt_at(place, c + pd.Timedelta(minutes=30))
    v = [x for t, x in SER.get(place, []) if c <= t < c + pd.Timedelta(hours=1)]
    return float(np.mean(v)) if v else None

rows = []
for a, ps in PLACES.items():
    ds = [i for i, o in enumerate(ORGS) if o == a]
    for n in [pd.Timestamp(x) for x in rt_nights]:
        for h in HRS:
            liv = POP[NI[n], ds, KI[h]]
            vs = [rt_hour(p, n, h) for p in ps]
            if np.isnan(liv).any() or any(v is None for v in vs): continue
            rows.append(dict(area=a, night=n, h=h, clock=clock(n, h), rt=sum(vs), liv=float(liv.sum())))
D = pd.DataFrame(rows); D['C'] = D['rt'] / D['liv']; D['day'] = D['clock'].dt.date.astype(str)
print('겹친 칸', len(D), '때', D['clock'].min(), '~', D['clock'].max())
out = {'시각맞추기': ALIGN, '겹친때': [str(D['clock'].min()), str(D['clock'].max())], '겹친칸': len(D), '번화가': {}}
wape = lambda est, act: float(100 * np.abs(est - act).sum() / act.sum())
for a in PLACES:
    X = D[D['area'] == a]; Xn = X[X['h'].isin(NIGHT_H)]
    one = float(Xn['C'].mean())
    r = {'칸': len(X), '밤칸': len(Xn), '비율_밤평균': round(one, 3)}
    r['①하나비율_WAPE_밤'] = round(wape(Xn['rt'] / one, Xn['liv']), 2)
    # 시각별 비율, 날을 바꿔 잼(18~23시, 12/8 ↔ 12/9)
    e = X[X['h'].between(18, 23)].pivot_table(index='h', columns='day', values=['C', 'rt', 'liv'])
    days = sorted(X[X['h'].between(18, 23)]['day'].unique())
    if len(days) == 2:
        d1, d2 = days
        est = pd.concat([e[('rt', d2)] / e[('C', d1)], e[('rt', d1)] / e[('C', d2)]]); act = pd.concat([e[('liv', d2)], e[('liv', d1)]])
        ok = est.notna() & act.notna()
        r['②시각별비율_다른날_WAPE_18to23'] = round(wape(est[ok], act[ok]), 2)
        c1 = X[(X['day'] == d1) & X['h'].between(18, 23)]['C'].mean(); c2 = X[(X['day'] == d2) & X['h'].between(18, 23)]['C'].mean()
        est = pd.concat([e[('rt', d2)] / c1, e[('rt', d1)] / c2]); ok = est.notna() & act.notna()
        r['③하나비율_다른날_WAPE_18to23'] = round(wape(est[ok], act[ok]), 2)
        r['18to23_날별비율평균'] = {d1: round(float(c1), 3), d2: round(float(c2), 3)}
    byh = Xn.groupby('h')['C'].mean().reindex(NIGHT_H)
    r['밤시각별비율'] = {int(h): (None if np.isnan(v) else round(float(v), 3)) for h, v in byh.items()}
    r['밤_최소'] = round(float(byh.min()), 3); r['밤_최대'] = round(float(byh.max()), 3)
    r['밤_변동계수%'] = round(float(100 * byh.std() / byh.mean()), 1)
    if np.isfinite(byh.get(2, np.nan)) and np.isfinite(byh.get(18, np.nan)): r['새벽2시÷18시'] = round(float(byh[2] / byh[18]), 2)
    out['번화가'][a] = r
    print(a, {k: v for k, v in r.items() if k != '밤시각별비율'})
# 모두 합친 오차
Dn = D[D['h'].isin(NIGHT_H)].copy(); Dn['one'] = Dn['area'].map({a: r['비율_밤평균'] for a, r in out['번화가'].items()})
out['전체_①하나비율_WAPE_밤'] = round(wape(Dn['rt'] / Dn['one'], Dn['liv']), 2)
# 참고 us: 실시간 ÷ 생활인구 평균4, 밤마다 흔들림
L4 = np.stack([np.roll(POP, k, axis=0) for k in (7, 14, 21, 28)]); L4[:, :28] = np.nan
with np.errstate(all='ignore'): MEAN4 = np.nanmean(L4, axis=0)
us = []
for a, ps in PLACES.items():
    ds = [i for i, o in enumerate(ORGS) if o == a]
    for n in [pd.Timestamp(x) for x in rt_nights]:
        for h in NIGHT_H:
            vs = [rt_hour(p, n, h) for p in ps]
            m4 = MEAN4[NI[n], ds, KI[h]]
            if any(v is None for v in vs) or np.isnan(m4).any(): continue
            us.append(dict(area=a, night=str(n.date()), h=h, R=sum(vs) / float(m4.sum())))
U = pd.DataFrame(us)
pv = U.groupby(['area', 'night'])['R'].mean().unstack()
out['참고_us_실시간÷평균4_밤평균'] = {a: {n: round(float(v), 3) for n, v in row.items() if np.isfinite(v)} for a, row in pv.iterrows()}
out['참고_us_밤마다_변동계수%'] = {a: round(float(100 * row.std() / row.mean()), 1) for a, row in pv.iterrows()}
for key in ('②시각별비율_다른날_WAPE_18to23', '③하나비율_다른날_WAPE_18to23'):
    out['번화가평균_' + key] = round(float(np.mean([r[key] for r in out['번화가'].values() if key in r])), 2)
print('시각맞추기', ALIGN, '전체 ① WAPE', out['전체_①하나비율_WAPE_밤'], '번화가 평균 ②', out['번화가평균_②시각별비율_다른날_WAPE_18to23'], '③', out['번화가평균_③하나비율_다른날_WAPE_18to23'])
print('us 밤마다 변동계수%', out['참고_us_밤마다_변동계수%'])
json.dump(out, open(OUTJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
