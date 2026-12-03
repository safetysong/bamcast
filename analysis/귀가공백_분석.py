"""귀가 공백 지도 분석 (서울 열린데이터, 2026년 10월 기준)
사용법: python3 -I 귀가공백_분석.py <원자료폴더> <결과폴더>
원자료폴더 안: raw_sub/data.csv(OA-12252), raw_last/data.csv(OA-15492), raw_stn/data.csv(OA-21232),
  raw_bus/data.csv(OA-12913), raw_stop/stops.xlsx(OA-15067), raw_pop/*.zip(OA-23016), dong_x/dong.*(OA-22160)
"""
import sys, re, glob, zipfile, io
import pandas as pd, numpy as np
import shapefile
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from pyproj import Transformer

RAW, OUT = sys.argv[1], sys.argv[2]
MONTH, NDAYS = '202610', 31
R = 500  # 반경(m)
GU = {'11110':'종로구','11140':'중구','11170':'용산구','11200':'성동구','11215':'광진구','11230':'동대문구','11260':'중랑구',
 '11290':'성북구','11305':'강북구','11320':'도봉구','11350':'노원구','11380':'은평구','11410':'서대문구','11440':'마포구',
 '11470':'양천구','11500':'강서구','11530':'구로구','11545':'금천구','11560':'영등포구','11590':'동작구','11620':'관악구',
 '11650':'서초구','11680':'강남구','11710':'송파구','11740':'강동구'}
to5181 = Transformer.from_crs('EPSG:4326', 'EPSG:5181', always_xy=True)

def base(n):  # 역 이름 맞추기: 괄호 뺌
    return re.sub(r'\(.*?\)', '', str(n)).strip()

def hhmm(t):  # '245300' -> 분(서비스일 0시 기준), 표시
    h, m = int(t[:2]), int(t[2:4]); return h*60+m
def show(mins):
    h, m = divmod(mins, 60); return f'{h%24:02d}:{m:02d}'

# ---------- 1. 지하철 수요 ----------
s = pd.read_csv(f'{RAW}/raw_sub/data.csv', encoding='cp949', dtype=str)
s = s[s['사용월'] == MONTH].copy()
cols = {'b23':'23시-24시 승차인원','b00':'00시-01시 승차인원','b01':'01시-02시 승차인원','a00':'00시-01시 하차인원'}
for k, c in cols.items(): s[k] = pd.to_numeric(s[c], errors='coerce').fillna(0)
s['역'] = s['지하철역'].map(base)
sub = s.groupby('역').agg(호선=('호선명', lambda x: ','.join(sorted(set(x)))), b23=('b23','sum'), b00=('b00','sum'),
                          b01=('b01','sum'), a00=('a00','sum')).reset_index()
for k in ['b23','b00','b01','a00']: sub[k] = (sub[k]/NDAYS).round(0).astype(int)
sub['자정이후승차_하루평균'] = sub['b00'] + sub['b01']
top = sub.sort_values('자정이후승차_하루평균', ascending=False).head(15).copy()

# ---------- 2. 막차 ----------
l = pd.read_csv(f'{RAW}/raw_last/data.csv', encoding='cp949', dtype=str)
l['역'] = l['전철역명'].map(base); l['m'] = l['막차시간'].map(hhmm)
def lastinfo(name, day):
    d = l[(l['역'] == name) & (l['요일'] == day)]
    if d.empty: return None, None, None
    g = d.groupby(['호선', '상/하행선'])['m'].max()   # 방향별 가장 늦은 막차
    i = g.idxmin()
    return show(g.max()), show(g.min()), f'{i[0]} {"상행/내선" if i[1]=="1" else "하행/외선"}'
for day, tag in [('1','평일'), ('2','토요일'), ('3','휴일')]:
    res = top['역'].map(lambda n: lastinfo(n, day))
    top[f'{tag}_가장늦은막차'] = [r[0] for r in res]
    top[f'{tag}_방향별막차중_가장이른것'] = [r[1] for r in res]
    if day == '1': top['평일_가장이른막차_방향'] = [r[2] for r in res]

# ---------- 역 좌표 ----------
st = pd.read_csv(f'{RAW}/raw_stn/data.csv', encoding='cp949', dtype=str)
st['역'] = st['역사명'].map(base); st['lat'] = st['위도'].astype(float); st['lon'] = st['경도'].astype(float)
stc = st.groupby('역')[['lat','lon']].mean()

# ---------- 버스: N노선 정류소 ----------
b = pd.read_csv(f'{RAW}/raw_bus/data.csv', encoding='cp949', dtype=str)
b = b[b['사용년월'] == MONTH]
hcols = {h: f'{h if h else "00"}시승차총승객수' for h in ['', '1', '2', '3']}
b['n0'] = pd.to_numeric(b['00시승차총승객수']); b['n1'] = pd.to_numeric(b['1시승차총승객수'])
b['n2'] = pd.to_numeric(b['2시승차총승객수']); b['n3'] = pd.to_numeric(b['3시승차총승객수'])
b['새벽승차'] = b[['n1','n2','n3']].sum(axis=1)
isN = b['노선번호'].str.match(r'^N\d+')
nb = b[isN]
stops = pd.read_excel(f'{RAW}/raw_stop/stops.xlsx', dtype={'ARS_ID': str})
stops = stops.drop_duplicates('ARS_ID').set_index('ARS_ID')
nst = nb.groupby('버스정류장ARS번호').agg(노선=('노선번호', lambda x: sorted(set(x))), 역명=('역명','first'),
                                     새벽승차=('새벽승차','sum')).reset_index()
nst = nst.join(stops[['X좌표','Y좌표']], on='버스정류장ARS번호')
n_missing = int(nst['X좌표'].isna().sum())
nst = nst.dropna(subset=['X좌표'])
nst['x'], nst['y'] = to5181.transform(nst['X좌표'].values, nst['Y좌표'].values)
NX, NY = nst['x'].values, nst['y'].values

def near(x, y, r=R):
    d = np.hypot(NX - x, NY - y); m = d <= r
    routes = sorted(set(sum(nst.loc[m, '노선'].tolist(), [])), key=lambda v: int(v[1:]))
    return int(m.sum()), routes, int(nst.loc[m, '새벽승차'].sum()/NDAYS), float(d.min())
rows = []
for _, r in top.iterrows():
    if r['역'] in stc.index:
        x, y = to5181.transform(stc.loc[r['역'], 'lon'], stc.loc[r['역'], 'lat'])
        c, rt, ride, dmin = near(x, y)
        rows.append((c, len(rt), ' '.join(rt), ride, round(dmin)))
    else:
        rows.append((None, None, '좌표없음', None, None))
top[['반경500m_N정류소수','반경500m_N노선수','N노선','반경500m_N새벽1to4시승차_하루평균','가장가까운N정류소_m']] = pd.DataFrame(rows, index=top.index)
top.insert(0, '순위', range(1, len(top)+1))
top = top.rename(columns={'b23':'23시대승차_하루평균','b00':'00시대승차_하루평균','b01':'01시대승차_하루평균','a00':'00시대하차_하루평균'})
top.to_csv(f'{OUT}/1_자정이후_승차상위15역_막차_심야버스.csv', index=False, encoding='utf-8-sig')

# 버스 정류장 심야 승차 상위(모든 노선, 00시대) / N노선 새벽
b['정류장'] = b['역명'].str.replace(r'\(\d+\)$', '', regex=True)  # 역명 끝 (00037)은 노선 순번이라 뺌
bs = b.groupby('버스정류장ARS번호').agg(정류장=('정류장','first'), 노선수=('노선번호','nunique'), 자정대승차=('n0','sum'), 새벽1to4승차=('새벽승차','sum')).reset_index()
bs['자정대승차_하루평균'] = (bs['자정대승차']/NDAYS).round(0).astype(int)
bs['새벽1to4시승차_하루평균'] = (bs['새벽1to4승차']/NDAYS).round(0).astype(int)
bs = bs.drop(columns=['자정대승차','새벽1to4승차']).sort_values('자정대승차_하루평균', ascending=False).head(15)
bs.to_csv(f'{OUT}/2_버스정류장_자정대승차_상위15.csv', index=False, encoding='utf-8-sig')
nh = pd.DataFrame({'시간대':['00시대','01시대','02시대','03시대'],
                   'N노선_전체승차_하루평균':[int(nb[c].sum()/NDAYS) for c in ['n0','n1','n2','n3']]})
nh.to_csv(f'{OUT}/3_N노선_시간대별_승차.csv', index=False, encoding='utf-8-sig')

# ---------- 3. 행정동: 새벽 생활인구 vs N정류소 ----------
z = zipfile.ZipFile(glob.glob(f'{RAW}/raw_pop/*.zip')[0])
parts = []
for nm in z.namelist():
    # 머리줄은 콤마, 자료줄은 세미콜론(날짜 파일마다 섞임)이라 앞 네 칸만 직접 잘라 읽음
    rows = [ln.replace('"', '').replace(';', ',').split(',')[:4] for ln in z.read(nm).decode('cp949').splitlines()[1:] if ln.strip()]
    d = pd.DataFrame(rows)
    d.columns = ['일자','시간','동','인구']
    d = d[d['시간'].isin(['01','02','03'])]
    parts.append(d)
p = pd.concat(parts); p['동'] = p['동'].str.strip(); p['인구'] = pd.to_numeric(p['인구'], errors='coerce')
p['요일'] = pd.to_datetime(p['일자']).dt.dayofweek  # 5=토(금요일 밤 다음 새벽)
ndays_pop = p['일자'].nunique()
pop = p.groupby('동')['인구'].mean().rename('새벽1to4시_평균생활인구')
popsat = p[p['요일'] == 5].groupby('동')['인구'].mean().rename('토요일새벽1to4시_평균생활인구')
popwk = p[p['요일'].isin([1,2,3])].groupby('동')['인구'].mean().rename('화수목새벽1to4시_평균생활인구')

sh = shapefile.Reader(f'{RAW}/dong_x/dong', encoding='utf-8')
geoms, recs = [], []
for sr in sh.iterShapeRecords():
    geoms.append(shape(sr.shape.__geo_interface__)); recs.append(sr.record.as_dict())
dg = pd.DataFrame(recs); dg['geom'] = geoms
tree = STRtree(geoms)
pts = [Point(x, y) for x, y in zip(NX, NY)]
cnt = np.zeros(len(geoms), int); rts = [set() for _ in geoms]
for i, pt in enumerate(pts):
    for j in tree.query(pt, predicate='within'):
        cnt[j] += 1; rts[j] |= set(nst.iloc[i]['노선'])
dg['동안_N정류소수'] = cnt; dg['동안_N노선수'] = [len(r) for r in rts]
dg['N노선'] = [' '.join(sorted(r, key=lambda v: int(v[1:]))) for r in rts]
dg['중심점에서_가장가까운N정류소_m'] = [round(float(np.hypot(NX-x, NY-y).min())) for x, y in zip(dg['XCNTS_VALU'], dg['YDNTS_VALU'])]
dg['중심점500m_N정류소수'] = [int((np.hypot(NX-x, NY-y) <= R).sum()) for x, y in zip(dg['XCNTS_VALU'], dg['YDNTS_VALU'])]
dg['자치구'] = dg['ADSTRD_CD'].str[:5].map(GU)
dg = dg.join(pop, on='ADSTRD_CD').join(popsat, on='ADSTRD_CD').join(popwk, on='ADSTRD_CD')
for c in ['새벽1to4시_평균생활인구','토요일새벽1to4시_평균생활인구','화수목새벽1to4시_평균생활인구']: dg[c] = dg[c].round(0)
dg['면적_km2'] = (dg['RELM_AR']/1e6).round(2)
dong = dg[['ADSTRD_CD','자치구','ADSTRD_NM','새벽1to4시_평균생활인구','토요일새벽1to4시_평균생활인구','화수목새벽1to4시_평균생활인구',
           '동안_N정류소수','동안_N노선수','N노선','중심점500m_N정류소수','중심점에서_가장가까운N정류소_m','면적_km2']].rename(
           columns={'ADSTRD_CD':'행정동코드','ADSTRD_NM':'행정동'}).sort_values('새벽1to4시_평균생활인구', ascending=False)
dong.to_csv(f'{OUT}/4_행정동_새벽인구_심야버스.csv', index=False, encoding='utf-8-sig')
gap = dong[dong['동안_N정류소수'] == 0]
gap.head(20).to_csv(f'{OUT}/5_심야버스없는동_새벽인구상위20.csv', index=False, encoding='utf-8-sig')
gu = dong.groupby('자치구').agg(새벽인구=('새벽1to4시_평균생활인구','sum'), N정류소=('동안_N정류소수','sum'),
     동수=('행정동','count'), N없는동수=('동안_N정류소수', lambda x: int((x==0).sum()))).reset_index()
gu['N없는동_새벽인구'] = gu['자치구'].map(gap.groupby('자치구')['새벽1to4시_평균생활인구'].sum()).fillna(0)
gu['새벽인구_만명당_N정류소'] = (gu['N정류소']/(gu['새벽인구']/1e4)).round(1)
gu = gu.sort_values('새벽인구_만명당_N정류소')
gu.to_csv(f'{OUT}/6_자치구_새벽인구당_심야버스정류소.csv', index=False, encoding='utf-8-sig')

# ---------- 요약 숫자 ----------
with open(f'{OUT}/요약숫자.txt', 'w', encoding='utf-8') as f:
    f.write(f'지하철 {MONTH} 역 수(이름 기준): {len(sub)}\n')
    f.write(f'전체 역 00시대 승차 하루평균 합: {int(sub.b00.sum())}, 01시대: {int(sub.b01.sum())}\n')
    f.write(f'N노선 수: {nb["노선번호"].nunique()} ({", ".join(sorted(nb["노선번호"].unique(), key=lambda v:int(v[1:])))})\n')
    f.write(f'N노선 정류소(ARS) 수: {len(nst)+n_missing}, 좌표 못 찾음: {n_missing}\n')
    f.write(f'생활인구 날짜 수: {ndays_pop}, 행정동 수: {len(dong)}\n')
    f.write(f'N정류소 없는 동: {len(gap)}개, 그 동들의 새벽1~4시 평균생활인구 합: {int(gap["새벽1to4시_평균생활인구"].sum())}, 서울 전체: {int(dong["새벽1to4시_평균생활인구"].sum())}\n')
    f.write(f'N정류소 없는 동 중 중심점에서 가장 가까운 N정류소 1km 넘는 동: {int((gap["중심점에서_가장가까운N정류소_m"]>1000).sum())}\n')

# ---------- 그림 ----------
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
# 기획안 v4 디자인 규칙: 글꼴 Pretendard 한 벌, 색은 밤 남색·달빛 노랑·회색(글꼴 폴더는 셋째 인자, 없으면 나눔고딕)
FONTDIR = sys.argv[3] if len(sys.argv) > 3 else None
if FONTDIR:
    for fp in glob.glob(f'{FONTDIR}/Pretendard-*.otf'): fm.fontManager.addfont(fp)
    plt.rcParams['font.family'] = 'Pretendard'
else:
    for fp in glob.glob('/usr/share/fonts/truetype/nanum/NanumGothic*.ttf'): fm.fontManager.addfont(fp)
    plt.rcParams['font.family'] = 'NanumGothic'
plt.rcParams['axes.unicode_minus'] = False
NAVY, AMBER_T, GRAY, LAND = '#15203b', '#f7d57e', '#6b7385', '#eceef3'
fig, ax = plt.subplots(figsize=(8, 6.6), dpi=170)
gapset = set(gap['행정동코드'])
for _, r in dg.iterrows():
    g = r['geom']; polys = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    isgap = r['ADSTRD_CD'] in gapset
    for pg in polys:
        xs, ys = pg.exterior.xy
        ax.fill(xs, ys, facecolor=AMBER_T if isgap else LAND, edgecolor='white', linewidth=0.4)
ax.scatter(NX, NY, s=2.4, c=NAVY, alpha=0.45, linewidths=0, label='심야버스 정류소')
sizes = dg['새벽1to4시_평균생활인구'].fillna(0)
ax.scatter(dg['XCNTS_VALU'], dg['YDNTS_VALU'], s=sizes/250, facecolors='none', edgecolors=GRAY, linewidths=0.45, alpha=0.45,
           label='새벽 1~4시 머무는 사람(원 크기)')
tx, ty, tl = [], [], []
for _, r in top.head(8).iterrows():
    if r['역'] in stc.index:
        x, y = to5181.transform(stc.loc[r['역'], 'lon'], stc.loc[r['역'], 'lat']); tx.append(x); ty.append(y); tl.append(r['역'])
ax.scatter(tx, ty, marker='*', s=170, c=NAVY, edgecolors='white', linewidths=0.8, zorder=5, label='자정 뒤 승차 많은 역 8곳')
# 가까운 역끼리 이름이 겹치지 않게 역마다 글자 자리를 정함(없으면 오른쪽 아래)
LABEL_POS = {'합정': (-7, -16, 'right'), '홍대입구': (-7, 6, 'right'), '서울역': (5, -19, 'left'), '을지로3가': (6, 6, 'left'),
             '강남': (7, -6, 'left'), '사당': (-7, -14, 'right'), '건대입구': (7, -4, 'left'), '잠실': (7, -4, 'left')}
from matplotlib import patheffects as pe
for x, y, t in zip(tx, ty, tl):
    dx, dy, ha = LABEL_POS.get(t, (6, -11, 'left'))
    ax.annotate(t, (x, y), fontsize=17, fontweight='bold', color=NAVY, xytext=(dx, dy), textcoords='offset points', ha=ha, zorder=6,
                path_effects=[pe.withStroke(linewidth=3.2, foreground='white')])   # 흰 테두리로 원·정류소 위에서도 읽힘
# 범례는 그림에 넣지 않고 기획안 페이지 글로 단다(인쇄 크기에서 글씨가 너무 작아짐)
ax.set_aspect('equal'); ax.axis('off')
plt.savefig(f'{OUT}/귀가공백지도.png', facecolor='white', bbox_inches='tight', pad_inches=0.03); plt.close()

fig, ax = plt.subplots(figsize=(9, 6), dpi=150)
t2 = top.iloc[::-1]
ax.barh(t2['역'], t2['00시대승차_하루평균'], color='#2A6FDB', height=0.6)
for i, (_, r) in enumerate(t2.iterrows()):
    ax.text(r['00시대승차_하루평균'] + 15, i, f"{r['00시대승차_하루평균']:,}명 · 평일막차 {r['평일_가장늦은막차'] or '자료없음'} · 근처N {r['반경500m_N노선수'] if r['반경500m_N노선수'] is not None else '-'}개 노선",
            va='center', fontsize=8)
ax.set_xlabel('자정~새벽 1시 지하철 승차 (하루 평균, 2026년 10월)')
ax.set_title('자정 넘어 지하철 타는 사람이 많은 역 15곳', loc='left', fontsize=12)
ax.spines[['top','right']].set_visible(False); ax.set_xlim(0, t2['00시대승차_하루평균'].max()*1.9)
plt.tight_layout(); plt.savefig(f'{OUT}/자정이후_승차상위역.png', facecolor='white'); plt.close()
print('done')
