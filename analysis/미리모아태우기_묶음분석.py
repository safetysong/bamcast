# 「미리 모아 태우는 심야 귀가」 수요 확인: 번화가 동에서 새벽(00~04시)에 같은 방향으로 가는 사람이 얼마나 되나
# 원자료: 서울 열린데이터광장 OA-22300 수도권 생활이동(출발-도착지 기준), 하루 1파일(zip, 약 75MB, 풀면 약 460MB)
#   zip에서 새벽(출발 00~04시) + 서울 출발 줄만 걸러 n_YYYYMMDD.csv 로 저장(아래 filter_zip, 이미 있으면 건너뜀)
# 실행: python3 -I 미리모아태우기_묶음분석.py <원자료폴더(night_data2)> <앞분석 원자료폴더(night_data)> <결과폴더>
import sys, os, glob, zipfile, math
import pandas as pd, numpy as np

RAW2, RAW1, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

def filter_zip(z, out):
    """zip을 풀지 않고 읽으며 출발 시각 00~04시, 출발지가 서울(11로 시작)인 줄만 남긴다."""
    hours = {b'00', b'01', b'02', b'03', b'04'}
    zf = zipfile.ZipFile(z)
    with zf.open(zf.namelist()[0]) as f, open(out, 'wb') as o:
        o.write(next(f))
        for line in f:
            a = line.split(b',')
            if a[2] in hours and a[0][:2] == b'11':
                o.write(line)

for z in sorted(glob.glob(f'{RAW2}/OA-22300_*.zip')):
    ymd = z[-12:-4]
    if not os.path.exists(f'{RAW2}/n_{ymd}.csv'):
        filter_zip(z, f'{RAW2}/n_{ymd}.csv')

# 파일 날짜(새벽이 속한 날) → 어느 밤인지
NIGHTS = {
    '20261029': '평일 밤(수→목)',
    '20261024': '금요일 밤(금→토)',
    '20261025': '토요일 밤(토→일)',
    '20261031': '금요일 밤·핼러윈(금→토)',
}
MAIN_HOURS = ['00', '01', '02', '03']          # 00:00~03:59 출발을 기본으로 셈
PURPOSE = {'1': '출근', '2': '등교', '3': '귀가', '4': '쇼핑', '5': '관광', '6': '병원', '7': '기타'}

GU = {'11110':'종로구','11140':'중구','11170':'용산구','11200':'성동구','11215':'광진구','11230':'동대문구','11260':'중랑구',
 '11290':'성북구','11305':'강북구','11320':'도봉구','11350':'노원구','11380':'은평구','11410':'서대문구','11440':'마포구',
 '11470':'양천구','11500':'강서구','11530':'구로구','11545':'금천구','11560':'영등포구','11590':'동작구','11620':'관악구',
 '11650':'서초구','11680':'강남구','11710':'송파구','11740':'강동구'}
# 서울 밖 도착지는 시군구 코드(뒤 3자리 000)로만 나옴, 이름은 확실한 것만 붙이고 나머지는 코드로 둠
OUTSIDE = {'41131':'성남 수정구','41133':'성남 중원구','41135':'성남 분당구','41150':'의정부시','41171':'안양 만안구','41173':'안양 동안구',
 '41192':'부천 원미구','41194':'부천 소사구','41196':'부천 오정구','41210':'광명시','41220':'평택시','41250':'동두천시',
 '41271':'안산 상록구','41273':'안산 단원구','41281':'고양 덕양구','41285':'고양 일산동구','41287':'고양 일산서구','41290':'과천시',
 '41310':'구리시','41360':'남양주시','41370':'오산시','41390':'시흥시','41410':'군포시','41430':'의왕시','41450':'하남시',
 '41461':'용인 처인구','41463':'용인 기흥구','41465':'용인 수지구','41480':'파주시','41500':'이천시','41550':'안성시',
 '41570':'김포시','41610':'광주시(경기)','41630':'양주시','41650':'포천시','41670':'여주시','41800':'연천군','41820':'가평군','41830':'양평군',
 '28177':'인천 미추홀구','28185':'인천 연수구','28200':'인천 남동구','28237':'인천 부평구','28245':'인천 계양구'}
def gu_name(code):
    c5 = code[:5]
    if c5 in GU: return GU[c5]
    if c5 in OUTSIDE: return OUTSIDE[c5]
    if c5.startswith('4111'): return f'수원({c5})'
    if c5.startswith('4159'): return f'화성({c5})'
    if c5.startswith('28'): return f'인천({c5})'
    if c5.startswith('41'): return f'경기({c5})'
    return f'기타({c5})'

# 밤 번화가 출발 동(앞 분석의 자정 이후 승차 상위 역이 들어 있는 동 + 요청 목록), 권역 = 같은 역 주변 묶음
ORIGIN = {
 '11440660':('서교동','홍대·합정'), '11440680':('합정동','홍대·합정'), '11410585':('신촌동','신촌'),
 '11680640':('역삼1동','강남역'), '11650520':('서초2동','강남역'), '11650531':('서초4동','강남역'),
 '11215710':('화양동','건대입구'),
 '11200660':('성수1가2동','성수'), '11200670':('성수2가1동','성수'), '11200690':('성수2가3동','성수'),
 '11170650':('이태원1동','이태원'),
 '11110615':('종로1·2·3·4가동','종로·을지로'), '11140605':('을지로동','종로·을지로'), '11140590':('광희동','종로·을지로'),
 '11590620':('사당1동','사당'),
 '11620695':('신림동','신림'), '11620645':('서원동','신림'),
 '11710680':('잠실3동','잠실'), '11710670':('잠실2동','잠실'),
}

# 행정동 이름, 심야버스 정류소 0개 동(앞 분석 결과)
dong4 = pd.read_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '4_행정동_새벽인구_심야버스.csv'), dtype={'행정동코드': str})
DNAME = dict(zip(dong4['행정동코드'], dong4['자치구'] + ' ' + dong4['행정동']))
NO_N = set(dong4.loc[dong4['동안_N정류소수'] == 0, '행정동코드'])

frames = []
for ymd, night in NIGHTS.items():
    f = f'{RAW2}/n_{ymd}.csv'
    if not os.path.exists(f): continue
    d = pd.read_csv(f, dtype=str, usecols=['o_admdong_cd','d_admdong_cd','st_time_cd','move_purpose','move_dist','cnt'])
    d['cnt'] = d['cnt'].astype(float); d['move_dist'] = d['move_dist'].astype(float)
    d['날짜'] = ymd; d['밤'] = night
    frames.append(d)
A = pd.concat(frames, ignore_index=True)
A = A[A['o_admdong_cd'] != A['d_admdong_cd']]               # 같은 동 안 이동은 뺌
A['도착구'] = A['d_admdong_cd'].map(gu_name)
A['도착동'] = A['d_admdong_cd'].map(lambda c: DNAME.get(c, gu_name(c) + ('' if c.endswith('000') else f' {c}')))
A['서울도착'] = A['d_admdong_cd'].str.startswith('11')
A['출발구'] = A['o_admdong_cd'].map(gu_name)
A['dist_x_cnt'] = A['move_dist'] * A['cnt']

H = A[A['o_admdong_cd'].isin(ORIGIN)].copy()
H['출발동'] = H['o_admdong_cd'].map(lambda c: ORIGIN[c][0]); H['권역'] = H['o_admdong_cd'].map(lambda c: ORIGIN[c][1])
H['도착동_N정류소0'] = H['d_admdong_cd'].isin(NO_N)

order = list(NIGHTS.values())
r = lambda x: int(round(x))

# 7. 번화가 동별, 밤별, 출발 시각별 다른 동으로 나간 이동(전체 목적 / 귀가 목적)
t7 = H.pivot_table(index=['권역','출발동','밤'], columns='st_time_cd', values='cnt', aggfunc='sum', fill_value=0).round(0)
t7.columns = [f'{c}시대' for c in t7.columns]
g = H[H['move_purpose'] == '3'].pivot_table(index=['권역','출발동','밤'], columns='st_time_cd', values='cnt', aggfunc='sum', fill_value=0).round(0)
g.columns = [f'귀가_{c}시대' for c in g.columns]
t7 = t7.join(g).reset_index()
t7['00to03시_합'] = t7[[f'{h}시대' for h in MAIN_HOURS]].sum(axis=1)
t7['귀가_00to03시_합'] = t7[[f'귀가_{h}시대' for h in MAIN_HOURS]].sum(axis=1)
t7['밤순'] = t7['밤'].map(order.index); t7 = t7.sort_values(['권역','출발동','밤순']).drop(columns='밤순')
t7.to_csv(f'{OUT}/7_번화가동_새벽출발_시간별.csv', index=False, encoding='utf-8-sig')

# 묶음 계산
CAPS = [(4, '합승택시4명'), (9, '승합셔틀9명')]
def bundles(df, okey, dkey):
    g = df.groupby(['밤', okey, 'st_time_cd', dkey], as_index=False).agg(인원=('cnt','sum'), 거리합=('dist_x_cnt','sum'),
                                                                     N0인원=('cnt', lambda s: s[df.loc[s.index,'도착동_N정류소0']].sum()))
    g['평균거리_km'] = g['거리합'] / g['인원'] / 1000
    return g

rows = []; tops = []
M = H[H['st_time_cd'].isin(MAIN_HOURS)]
FAR = 5000   # 이 거리(m) 이상 가는 이동만 따로 셈(걸어가거나 기본요금 거리는 묶어 태울 대상이 아님)
CASES = [('귀가, 5km 이상', M[(M['move_purpose'] == '3') & (M['move_dist'] >= FAR)]),
         ('귀가, 거리 무관', M[M['move_purpose'] == '3']),
         ('모든 목적, 5km 이상', M[M['move_dist'] >= FAR]),
         ('모든 목적, 거리 무관', M)]
for pur_name, df in CASES:
    for unit_name, okey, dkey in [('출발 동 × 도착 자치구', '출발동', '도착구'), ('출발 권역 × 도착 자치구', '권역', '도착구'),
                                  ('출발 동 × 도착 동', '출발동', '도착동')]:
        b = bundles(df, okey, dkey)
        for night in order:
            bn = b[b['밤'] == night]
            if bn.empty: continue
            tot = df[df['밤'] == night]['cnt'].sum()
            row = {'대상': pur_name, '묶는 단위': unit_name, '밤': night, '번화가출발_00to03시_다른동이동_인원': r(tot),
                   '묶음후보수(출발×시간×도착)': len(bn)}
            for cap, nm in CAPS:
                big = bn[bn['인원'] >= cap]
                row[f'{nm}_이상_묶음수'] = len(big)
                row[f'{nm}_이상_묶음_인원'] = r(big['인원'].sum())
                row[f'{nm}_이상_묶음_인원비율%'] = round(big['인원'].sum() / tot * 100, 1)
                row[f'{nm}_꽉채운차량수'] = int(np.floor(big['인원'] / cap).sum())
                row[f'{nm}_꽉채워태울인원'] = int((np.floor(big['인원'] / cap) * cap).sum())
                row[f'{nm}_이상묶음중_N정류소0개동도착인원'] = r(big['N0인원'].sum())
                if unit_name != '출발 동 × 도착 동':
                    big5 = big[big['평균거리_km'] >= 5]
                    row[f'{nm}_이상묶음중_평균5km이상_묶음수'] = len(big5)
                    row[f'{nm}_이상묶음중_평균5km이상_인원'] = r(big5['인원'].sum())
            rows.append(row)
        if unit_name == '출발 동 × 도착 자치구' and pur_name == CASES[0][0]:   # 목록은 귀가·5km 이상만
            bt = b[b['인원'] >= 4].copy(); bt['대상'] = pur_name
            tops.append(bt)
S = pd.DataFrame(rows)
S.to_csv(f'{OUT}/8_묶음요약_4명9명.csv', index=False, encoding='utf-8-sig')

T = pd.concat(tops)
T = T.rename(columns={'st_time_cd':'출발시각'})
T['출발시각'] = T['출발시각'] + '시대'
T['인원'] = T['인원'].round(1); T['N0인원'] = T['N0인원'].round(1); T['평균거리_km'] = T['평균거리_km'].round(1)
T = T.drop(columns='거리합').rename(columns={'N0인원':'그중_심야버스정류소0개동_도착인원'})
T['밤순'] = T['밤'].map(order.index)
T.sort_values(['대상','밤순','인원'], ascending=[True, True, False]).drop(columns='밤순').to_csv(
    f'{OUT}/9_묶음목록_출발동_시간_도착구_4명이상.csv', index=False, encoding='utf-8-sig')

# 10. 번화가 출발(00~03시, 귀가 목적) 도착 자치구별 인원, 밤별
G = M[M['move_purpose'] == '3'].pivot_table(index='도착구', columns='밤', values='cnt', aggfunc='sum', fill_value=0)[[o for o in order if o in set(M['밤'])]]
G['서울안'] = G.index.isin(GU.values())
G = G.sort_values(order[1], ascending=False).round(0)
G.to_csv(f'{OUT}/10_번화가출발_귀가_도착자치구별.csv', encoding='utf-8-sig')

# 11. 도착 행정동(서울) 상위, 심야버스 정류소 0개 동 표시
D = M[(M['move_purpose'] == '3') & M['서울도착']].pivot_table(index=['d_admdong_cd','도착동'], columns='밤', values='cnt', aggfunc='sum', fill_value=0)
D = D[[o for o in order if o in D.columns]]
D['네밤_평균'] = D.mean(axis=1); D = D.reset_index()
D['동안_심야버스정류소0개'] = D['d_admdong_cd'].isin(NO_N)
D = D.sort_values('네밤_평균', ascending=False).round(1)
D.head(60).to_csv(f'{OUT}/11_번화가출발_귀가_도착동_상위60.csv', index=False, encoding='utf-8-sig')

# 12. 참여율 민감도: 실제로 이 사람들 중 일부만 미리 신청한다고 할 때 4명·9명 묶음이 몇 개 남나(귀가, 5km 이상, 출발 동 × 1시간 × 도착 자치구)
rows = []
for unit_name, okey in [('출발 동', '출발동'), ('출발 권역', '권역')]:
  base = bundles(CASES[0][1], okey, '도착구')
  for night in order:
    bn = base[base['밤'] == night]
    if bn.empty: continue
    for rate in [1.0, 0.2, 0.1, 0.05, 0.02]:
        n = bn['인원'] * rate
        rows.append({'묶는 단위': unit_name + ' × 1시간 × 도착 자치구', '밤': night, '참여율%': int(rate*100), '신청인원(추정)': r(n.sum()),
                     '4명이상_묶음수': int((n >= 4).sum()), '4명이상_묶음_인원': r(n[n >= 4].sum()),
                     '9명이상_묶음수': int((n >= 9).sum()), '9명이상_묶음_인원': r(n[n >= 9].sum())})
pd.DataFrame(rows).to_csv(f'{OUT}/12_참여율별_묶음수_귀가5km이상.csv', index=False, encoding='utf-8-sig')

# 숫자 메모
with open(f'{OUT}/요약숫자2.txt', 'w', encoding='utf-8') as f:
    for night in order:
        a = A[(A['밤'] == night) & A['st_time_cd'].isin(MAIN_HOURS)]
        h = M[M['밤'] == night]
        f.write(f'[{night}] 서울 전체 출발 00~03시 다른 동 이동 {r(a.cnt.sum())}명(귀가 {r(a[a.move_purpose=="3"].cnt.sum())}), '
                f'번화가 {len(ORIGIN)}개 동 출발 {r(h.cnt.sum())}명(귀가 {r(h[h.move_purpose=="3"].cnt.sum())}), '
                f'그중 서울 밖 도착 {r(h[~h.서울도착].cnt.sum())}명, 심야버스0개동 도착 {r(h[h.도착동_N정류소0].cnt.sum())}명\n')
    hh = M[M['move_purpose']=='3']
    f.write(f'귀가 목적 평균 이동거리(인원 가중) {hh.dist_x_cnt.sum()/hh.cnt.sum()/1000:.1f}km\n')
    f.write('목적별 비율(번화가 출발 00~03시, 네 밤 합): ' + ', '.join(f'{PURPOSE[k]} {v/M.cnt.sum()*100:.0f}%' for k, v in M.groupby('move_purpose').cnt.sum().items()) + '\n')
print(open(f'{OUT}/요약숫자2.txt', encoding='utf-8').read())

# 그림: 금요일 밤(10/24) 귀가 목적, 번화가 권역 → 도착 자치구, 1시간 단위 묶음 인원
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
for fp in glob.glob('/usr/share/fonts/truetype/nanum/NanumGothic*.ttf'): fm.fontManager.addfont(fp)
plt.rcParams['font.family'] = 'NanumGothic'; plt.rcParams['axes.unicode_minus'] = False
fri = M[(M['밤'] == '금요일 밤(금→토)') & (M['move_purpose'] == '3') & (M['move_dist'] >= FAR)]
bb = fri.groupby(['출발동','st_time_cd','도착구'], as_index=False)['cnt'].sum()
bb = bb[bb['cnt'] >= 4].sort_values('cnt', ascending=False).head(20).iloc[::-1]
fig, ax = plt.subplots(figsize=(9, 7.2))
labels = [f"{o} {int(t)}시대 → {g}" for o, t, g in zip(bb['출발동'], bb['st_time_cd'], bb['도착구'])]
cols = ['#C8553D' if not g.startswith(tuple(GU.values())) else '#2F6690' for g in bb['도착구']]
ax.barh(labels, bb['cnt'], color=cols)
for i, v in enumerate(bb['cnt']):
    ax.text(v + 0.5, i, f'{v:.0f}명 (4명씩 {int(v//4)}대분)', va='center', fontsize=8.5)
ax.axvline(4, color='#888', lw=0.8, ls='--'); ax.axvline(9, color='#888', lw=0.8, ls=':')
ax.text(2.5, -1.3, '4명', fontsize=8, color='#555', ha='center'); ax.text(10.5, -1.3, '9명', fontsize=8, color='#555', ha='center')
ax.set_title('금요일 새벽, 같은 동에서 같은 시간에 같은 곳으로 5km 넘게 귀가하는 사람 (상위 20묶음)', loc='left', fontsize=12)
ax.set_xlabel('인원(명, 휴대전화 신호로 추정, 「1시대」 = 1시 0분~59분 출발)')
ax.spines[['top','right']].set_visible(False)
fig.text(0.01, 0.005, '출처: 서울특별시·KT, 서울시 통신데이터(열린데이터광장 OA-22300 수도권 생활이동), 2026.10.24(토) 00~03시 출발, 이동목적 「귀가」, '
         '5km 이상 이동만, 파랑 = 서울 자치구, 빨강 = 서울 밖', fontsize=6.5, color='#555')
fig.tight_layout(rect=(0, 0.02, 1, 1))
fig.savefig(f'{OUT}/금요일새벽_같은방향귀가묶음.png', dpi=150)
