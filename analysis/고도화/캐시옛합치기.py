# 옛 방식(OA-14991) 달 캐시와 새 방식(OA-23016) 달 캐시를 이어 긴 캐시를 만듦(12/15)
# 두 방식은 셈 방식이 달라 같은 동·같은 시각에도 숫자가 다름, 그래서 둘 다 있는 달(겹침, 2023.01~2026.07)로
# 동·시각(0~23시)·평일/주말마다 비율(새/옛)을 구해 옛 숫자에 곱함, 서울·자치구 합계도 같은 방법
# 겹침 기간에는 새 방식만 씀, 옛 방식은 겹침보다 앞(2017.01~2022.12)만 씀
# 실행: python3 -I analysis/고도화/캐시옛합치기.py <옛 달 폴더> <새 달 폴더> <data.json> <출력 폴더>
#   출력: cache.pkl(캐시47.py 합치기와 같은 모양 + '옛표시' 날 목록), 비율표.csv(동·시각·주말별 비율과 달마다 흔들림), 겹침점검.txt
import sys, os, glob, json
import numpy as np, pandas as pd
OLD, NEW, DJ, OD = sys.argv[1:5]
os.makedirs(OD, exist_ok=True)
org = json.load(open(DJ, encoding='utf-8'))['org']
code2org = {c: k for k, v in org.items() for c in v['codes']}


def load(folder):
    # 달마다 읽으며 대상 동만 남기고 서울·자치구 합계는 그 자리에서 더함(424개 동 9년치를 한꺼번에 들면 메모리가 모자람, 12/15)
    allp, agep, sp, gp = [], [], [], []
    for f in sorted(glob.glob(os.path.join(folder, '*.pkl'))):
        m = pd.read_pickle(f)
        for k in ('all', 'age'):
            X = m[k]
            X['날'] = pd.to_datetime(X['일자'].astype(str).str.replace('"', '', regex=False), format='%Y%m%d')
            X.drop(columns='일자', inplace=True)
            X['행정동코드'] = X['행정동코드'].astype(str)
        a = m['all']; a['구'] = a['행정동코드'].str[:5]
        sp.append(a.groupby(['날', '시'], as_index=False)['생활인구합계'].sum())
        gp.append(a.groupby(['날', '시', '구'], as_index=False)['생활인구합계'].sum())
        allp.append(a[a['행정동코드'].isin(code2org)].drop(columns='구')); agep.append(m['age'])
        del m, a
    cat = lambda L: pd.concat(L, ignore_index=True)
    return cat(allp), cat(agep), {'seoul': cat(sp), 'gu': cat(gp)}


Ao, Go, To = load(OLD); An, Gn, Tn = load(NEW)
ov_start = max(Ao['날'].min(), An['날'].min()); ov_end = min(Ao['날'].max(), An['날'].max())
first_new = An['날'].min()
print('옛', Ao['날'].min().date(), '~', Ao['날'].max().date(), '새', An['날'].min().date(), '~', An['날'].max().date(), '겹침', ov_start.date(), '~', ov_end.date(), flush=True)


def wk(d): return (d.dt.dayofweek >= 5).astype(int)


def ov(X): return X[(X['날'] >= ov_start) & (X['날'] <= ov_end)]


# 1) 동·시각·주말 비율(대상 19개 동)
o = ov(Ao).copy(); n = ov(An).copy()
for X in (o, n): X['주말'] = wk(X['날']); X['달'] = X['날'].dt.strftime('%Y%m')
m = o.merge(n, on=['날', '시', '행정동코드', '주말', '달'], suffixes=('_옛', '_새'))
key = ['행정동코드', '시', '주말']
R = m.groupby(key).agg(옛=('생활인구합계_옛', 'sum'), 새=('생활인구합계_새', 'sum'), 줄=('날', 'size')).reset_index()
R['비율'] = R['새'] / R['옛']
mm = m.groupby(key + ['달']).agg(옛=('생활인구합계_옛', 'sum'), 새=('생활인구합계_새', 'sum')).reset_index()
mm['r'] = mm['새'] / mm['옛']
sd = mm.groupby(key)['r'].agg(['std', 'min', 'max']).reset_index()
R = R.merge(sd, on=key)
R['흔들림%'] = R['std'] / R['비율'] * 100
R['동'] = R['행정동코드'].map(lambda c: code2org.get(c, ''))
R.to_csv(os.path.join(OD, '비율표.csv'), index=False, encoding='utf-8-sig')
# 날마다 맞춘 옛 값과 새 값의 오차(겹침 기간 안, 맞춤 품질)
m = m.merge(R[key + ['비율']], on=key)
m['옛맞춤'] = m['생활인구합계_옛'] * m['비율']
wape_raw = (m['생활인구합계_옛'] - m['생활인구합계_새']).abs().sum() / m['생활인구합계_새'].sum() * 100
wape_fit = (m['옛맞춤'] - m['생활인구합계_새']).abs().sum() / m['생활인구합계_새'].sum() * 100
# 붐빔 판단이 같은지: 같은 요일 4주 평균의 1.1배 초과를 옛맞춤과 새로 각각 셈(저녁 6~11시 합)
ev = m[m['시'].between(18, 23)].groupby(['행정동코드', '날'])[['옛맞춤', '생활인구합계_새']].sum().reset_index().sort_values(['행정동코드', '날'])
agree = []
for c, g in ev.groupby('행정동코드'):
    g = g.set_index('날')
    for col in ('옛맞춤', '생활인구합계_새'):
        s = g[col]; base = pd.concat([s.shift(7 * k) for k in range(1, 5)], axis=1).mean(axis=1)
        g[col + '_붐빔'] = s > base * 1.1
    g = g.dropna()
    agree.append(((g['옛맞춤_붐빔'] == g['생활인구합계_새_붐빔']).mean(), len(g)))
agree_rate = sum(a * k for a, k in agree) / sum(k for a, k in agree) * 100
with open(os.path.join(OD, '겹침점검.txt'), 'w', encoding='utf-8') as f:
    f.write(f'겹침 {ov_start.date()}~{ov_end.date()}, 맞춘 줄 {len(m)}\n')
    f.write(f'옛 그대로와 새의 오차 {wape_raw:.1f}%, 동·시각·주말 비율로 맞춘 뒤 {wape_fit:.1f}%\n')
    f.write(f'저녁 붐빔 판단(같은 요일 4주 평균 1.1배 초과)이 옛맞춤과 새에서 같은 밤 {agree_rate:.1f}%\n')
    f.write(f"비율 흔들림(달마다 표준편차/비율) 가운데 {R['흔들림%'].median():.1f}%, 큰 쪽 90% {R['흔들림%'].quantile(.9):.1f}%\n")
    f.write(f"비율 범위 {R['비율'].min():.2f}~{R['비율'].max():.2f}\n")
    f.write(R.groupby('동')['비율'].mean().round(3).to_string() + '\n')
print(open(os.path.join(OD, '겹침점검.txt'), encoding='utf-8').read(), flush=True)

# 2) 옛 앞부분을 비율로 맞춤
pre = lambda X: X[X['날'] < first_new].copy()
Ao_p, Go_p = pre(Ao), pre(Go)
Ao_t = Ao_p[Ao_p['행정동코드'].isin(code2org)].copy(); Ao_t['주말'] = wk(Ao_t['날'])
Ao_t = Ao_t.merge(R[key + ['비율']], on=key, how='left'); Ao_t['생활인구합계'] *= Ao_t['비율']
Go_p['주말'] = wk(Go_p['날']); Go_p = Go_p.merge(R[key + ['비율']], on=key, how='left')
for c in ['생활인구합계', '20대', '30대', '여20_34', '10대후반', '40_50대']: Go_p[c] *= Go_p['비율']
Go_p = Go_p.drop(columns=['주말', '비율'])
# 서울·자치구 합계: 겹침으로 시각·주말 비율
out_tot = {}
for name, by in (('seoul', []), ('gu', ['구'])):
    to, tn = To[name], Tn[name]
    x = ov(to).merge(ov(tn), on=['날', '시'] + by, suffixes=('_옛', '_새')); x['주말'] = wk(x['날'])
    rr = x.groupby(['시', '주말'] + by).apply(lambda g: g['생활인구합계_새'].sum() / g['생활인구합계_옛'].sum()).rename('비율').reset_index()
    tp = pre(to); tp['주말'] = wk(tp['날']); tp = tp.merge(rr, on=['시', '주말'] + by, how='left'); tp['생활인구합계'] *= tp['비율']
    out_tot[name] = pd.concat([tp.drop(columns=['주말', '비율']), tn], ignore_index=True).sort_values(['날', '시'] + by).reset_index(drop=True)

# 3) 합친 캐시(대상 동 밖 'all'은 옛 앞부분을 넣지 않음: 실험은 대상 동과 서울·자치구 합계만 씀)
A = pd.concat([Ao_t[['날', '시', '행정동코드', '생활인구합계']], An[['날', '시', '행정동코드', '생활인구합계']]], ignore_index=True)
G = pd.concat([Go_p, Gn], ignore_index=True)
A['행정동코드'] = A['행정동코드'].astype('category')
old_days = sorted(Ao_t['날'].dt.date.unique())
pd.to_pickle({'all': A, 'age': G, 'code2org': code2org, 'seoul': out_tot['seoul'], 'gu': out_tot['gu'], '옛표시': old_days}, os.path.join(OD, 'cache.pkl'))
print('합침', A['날'].min().date(), '~', A['날'].max().date(), len(A), len(G), '옛 날 수', len(old_days), flush=True)
