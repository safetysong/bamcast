# 서울 야간경제 해커톤: 번화가 지하철 승하차 표 만들기
# 실행: python3 -I build_subway.py  (이 파일이 있는 폴더 기준으로 읽고 씀, 내려받기 없음)
import csv, glob, io, os, re, sys
import pandas as pd

D = os.path.dirname(os.path.abspath(__file__)) + '/'

# ---------------------------------------------------------------- 1. 연결표
# (번화가, 역 기준이름, 쓰는 노선들, 가까운 동, 까닭)
LINK = [
    ('종로·을지로', '종각', ['1호선'], '종로1·2·3·4가동', '종로1가 젊음의거리·종로 먹자골목 들머리'),
    ('종로·을지로', '종로3가', ['1호선', '3호선', '5호선'], '종로1·2·3·4가동', '익선동·포차거리·종로3가 술집 골목 한가운데'),
    ('종로·을지로', '을지로3가', ['2호선', '3호선'], '을지로동', '을지로 노가리골목·힙지로 한가운데'),
    ('종로·을지로', '을지로4가', ['2호선', '5호선'], '을지로동', '을지로 세운상가·방산시장 쪽 술집 거리'),
    ('종로·을지로', '동대문역사문화공원', ['2호선', '4호선', '5호선'], '광희동', '광희동 DDP·동대문 밤 쇼핑 거리(광희동 안 역)'),
    ('이태원', '이태원', ['6호선'], '이태원1동', '이태원 세계음식거리·클럽 거리 바로 앞'),
    ('성수', '성수', ['2호선'], '성수2가1동·성수2가3동', '성수 카페거리·연무장길 동쪽 들머리'),
    ('성수', '뚝섬', ['2호선'], '성수1가2동·성수2가1동', '성수 아뜰리에길·연무장길 서쪽 들머리'),
    ('성수', '서울숲', ['분당선'], '성수1가2동', '서울숲·성수1가 카페 골목, 걸어서 10분 안쪽(추정)'),
    ('건대입구', '건대입구', ['2호선', '7호선'], '화양동', '건대 맛의거리·커먼그라운드 바로 앞'),
    ('신촌', '신촌', ['2호선', '경의선'], '신촌동', '신촌 연세로·명물거리(2호선 신촌과 경의선 신촌 둘 다)'),
    ('신촌', '이대', ['2호선'], '신촌동', '이대앞 거리, 신촌 명물거리까지 걸어서 10분 안쪽'),
    ('홍대·합정', '홍대입구', ['2호선', '경의선', '공항철도 1호선'], '서교동', '홍대 걷고싶은거리·연남동 들머리'),
    ('홍대·합정', '합정', ['2호선', '6호선'], '합정동', '합정 카페·술집 거리'),
    ('홍대·합정', '상수', ['6호선'], '서교동·합정동', '상수동 카페·클럽 골목, 홍대 남쪽'),
    ('사당', '사당', ['2호선', '4호선'], '사당1동', '사당역 먹자골목(사당1동 쪽 출구)'),
    ('신림', '신림', ['2호선', '신림선'], '서원동', '신림역 순대타운·먹자골목 한가운데'),
    ('신림', '서원', ['신림선'], '서원동', '서원동 안 역, 신림선이라 2022-05-28부터만'),
    ('신림', '서울대벤처타운', ['신림선'], '신림동', '신림동(녹두거리·고시촌) 안 역, 2022-05-28부터만'),
    ('강남역', '강남', ['2호선'], '서초2동·역삼1동', '강남역 먹자골목 한가운데(신분당선 강남은 자료에 없음)'),
    ('강남역', '역삼', ['2호선'], '역삼1동', '역삼1동 먹자골목, 강남역까지 걸어서 10분 안쪽'),
    ('강남역', '신논현', ['9호선'], '서초4동·역삼1동', '강남역 북쪽 끝 서초4동, 걸어서 10분 안쪽'),
    ('잠실', '잠실', ['2호선', '8호선'], '잠실3동', '롯데월드·롯데타워·방이 먹자골목 들머리'),
    ('잠실', '잠실새내', ['2호선'], '잠실2동', '잠실새내 먹자골목(옛 신천역, 2016-12-19 이름 바뀜)'),
    ('잠실', '종합운동장', ['2호선', '9호선2단계', '9호선2~3단계'], '잠실2동', '야구장·공연장 밤 행사, 잠실새내와 걸어서 10분'),
]
RENAME = {'신천': '잠실새내'}  # 역 이름이 아예 바뀐 곳


def canon(name):
    n = re.sub(r'\(.*\)', '', str(name)).strip()
    return RENAME.get(n, n)


KEY = {}  # (노선명, 기준이름) -> 번화가
for g, st, lines, dong, why in LINK:
    for ln in lines:
        KEY[(ln, st)] = g
ORDER = list(dict.fromkeys(x[0] for x in LINK))


# ---------------------------------------------------------------- 하루 자료 읽기
def read_daily(f):
    b = open(f, 'rb').read()
    try:
        t = b.decode('utf-8-sig')
    except UnicodeDecodeError:
        t = b.decode('cp949')
    # 2021 파일에 줄바꿈이 빠져 두 줄이 붙은 곳이 있음
    t = re.sub(r'"(\d{8})""(\d{8})"', r'"\1"\n"\2"', t)
    rows = [x[:5] for x in list(csv.reader(io.StringIO(t)))[1:] if len(x) >= 5]
    return pd.DataFrame(rows, columns=['날', '노선명', '역명', '승차', '하차'])


def load_daily():
    fs = sorted(glob.glob(D + 'daily12914/OA-12914_CARD_SUBWAY_MONTH_*.csv'))
    d = pd.concat([read_daily(f) for f in fs], ignore_index=True)
    d['승차'] = pd.to_numeric(d['승차'])
    d['하차'] = pd.to_numeric(d['하차'])
    return d


def main():
    log = []
    P = lambda *a: (print(*a), log.append(' '.join(str(x) for x in a)))
    d = load_daily()
    P('하루 자료 줄 수', len(d), '날짜', d['날'].min(), '~', d['날'].max(), '날 수', d['날'].nunique())
    dup = d.duplicated(['날', '노선명', '역명'], keep=False).sum()
    P('같은 날·노선·역 겹친 줄', dup)
    d['기준'] = d['역명'].map(canon)
    d['번화가'] = [KEY.get(k) for k in zip(d['노선명'], d['기준'])]
    s = d[d['번화가'].notna()].copy()
    alld = pd.date_range('2015-01-01', '2026-11-30').strftime('%Y%m%d')

    # 노선·역별 기간과 연속 여부
    per = s.groupby(['번화가', '노선명', '기준']).agg(
        표기=('역명', lambda x: ' / '.join(dict.fromkeys(x))), 처음=('날', 'min'), 끝=('날', 'max'), 날수=('날', 'nunique')).reset_index()
    per['연속'] = (per['처음'] == alld[0]) & (per['끝'] == alld[-1]) & (per['날수'] == len(alld))
    # 표기별 기간
    pv = s.groupby(['노선명', '기준', '역명'])['날'].agg(['min', 'max']).reset_index()
    for (ln, st), g in pv.groupby(['노선명', '기준']):
        pass

    # 연결표 쓰기
    out = []
    for g, st, lines, dong, why in LINK:
        hit = per[(per['기준'] == st) & (per['번화가'] == g)]
        found = set(hit['노선명'])
        miss = [l for l in lines if l not in found]
        if miss:
            P('경고: 자료에 없는 노선', g, st, miss)
        sub = pv[(pv['기준'] == st) & (pv['노선명'].isin(lines))].sort_values('min')
        notes = '; '.join(f"{r.노선명} {r.역명}({r['min']}~{r['max']})" for _, r in sub.iterrows())
        names = ' / '.join(dict.fromkeys(sub['역명']))
        out.append({'번화가': g, '역명': names, '노선명들': '·'.join(l for l in lines if l in found),
                    '가까운동': dong, '까닭': why, '자료표기와기간': notes,
                    '번화가_시간표에서_빠지는_노선': '·'.join(l for l in lines if l not in SM_LINES) or '없음(모두 들어감)'})
    pd.DataFrame(out).to_csv(D + '역_번화가.csv', index=False, encoding='utf-8-sig')
    per['연속'].map({True: '예', False: '아니오'})
    per.to_csv(D + '역_번화가_기간점검.csv', index=False, encoding='utf-8-sig')

    # ------------------------------------------------------------ 2. 하루 표
    cont = set(zip(per.loc[per['연속'], '노선명'], per.loc[per['연속'], '기준']))
    s['연속'] = [k in cont for k in zip(s['노선명'], s['기준'])]
    a = s.groupby(['날', '번화가']).agg(승차=('승차', 'sum'), 하차=('하차', 'sum'), 역노선수=('역명', 'size')).reset_index()
    c = s[s['연속']].groupby(['날', '번화가']).agg(승차_연속역=('승차', 'sum'), 하차_연속역=('하차', 'sum')).reset_index()
    a = a.merge(c, on=['날', '번화가'], how='left')
    full = pd.MultiIndex.from_product([alld, ORDER], names=['날', '번화가']).to_frame(index=False)
    a = full.merge(a, on=['날', '번화가'], how='left')
    miss = a[a['승차'].isna()]
    P('빠진 (날,번화가) 칸', len(miss))
    # 역·노선 하나라도 빠진 날(연속역 기준)
    ncont = per[per['연속']].groupby('번화가').size()
    cc = s[s['연속']].groupby(['날', '번화가']).size().unstack().reindex(alld)
    for g in ORDER:
        short = cc[g].fillna(0) < ncont.get(g, 0)
        if short.any():
            P('연속역 중 빠진 날', g, int(short.sum()), list(cc.index[short][:5]))
    zero = s[(s['하차'] == 0) & (s['승차'] == 0)]
    P('승하차 둘 다 0인 역·날 줄', len(zero), zero.groupby(['노선명', '역명']).size().to_dict())
    a['날'] = pd.to_datetime(a['날']).dt.strftime('%Y-%m-%d')
    for col in ['승차', '하차', '역노선수', '승차_연속역', '하차_연속역']:
        a[col] = a[col].astype('Int64')
    a.to_csv(D + '번화가_하루.csv', index=False, encoding='utf-8-sig')
    P('번화가_하루.csv 줄', len(a))

    # ------------------------------------------------------------ 3. 저녁 몫
    h = pd.read_csv(D + 'hourly12252/raw/OA-12252_시간대별승하차_전체.csv', encoding='cp949', dtype=str)
    n0 = len(h)
    h = h.drop_duplicates()
    P('시간대 자료 줄', n0, '완전 중복 지운 뒤', len(h))
    hc = [c for c in h.columns if '시-' in c]
    for c in hc:
        h[c] = pd.to_numeric(h[c])
    dd = h[h.duplicated(['사용월', '호선명', '지하철역'], keep=False)]
    P('같은 달·역 두 줄(값 다름)', len(dd) // 2, dd['지하철역'].value_counts().to_dict())
    # 두 줄은 합친다(하루 자료 달 합과 맞는지 아래에서 확인)
    h = h.groupby(['사용월', '호선명', '지하철역'], as_index=False)[hc].sum()
    h['기준'] = h['지하철역'].map(canon)
    h['번화가'] = [KEY.get(k) for k in zip(h['호선명'], h['기준'])]
    hs = h[h['번화가'].notna()].copy()
    hs['연속'] = [k in cont for k in zip(hs['호선명'], hs['기준'])]
    off = {int(c[:2]): c for c in hc if '하차' in c}
    on = {int(c[:2]): c for c in hc if '승차' in c}

    def shares(x):
        tot = x[[off[k] for k in off]].sum().sum()
        e = x[[off[k] for k in range(18, 24)]].sum().sum()
        n = x[[off[k] for k in range(21, 24)]].sum().sum()
        ontot = x[[on[k] for k in on]].sum().sum()
        late = x[[on[k] for k in (21, 22, 23, 0)]].sum().sum()
        return pd.Series({'하차_달합': tot, '몫_18_24': e / tot, '몫_21_24': n / tot, '승차몫_21_01': late / ontot})

    r = hs.groupby(['사용월', '번화가']).apply(shares, include_groups=False).reset_index()
    rc = hs[hs['연속']].groupby(['사용월', '번화가']).apply(shares, include_groups=False).reset_index()
    rc = rc.rename(columns={'몫_18_24': '몫_18_24_연속역', '몫_21_24': '몫_21_24_연속역'})[['사용월', '번화가', '몫_18_24_연속역', '몫_21_24_연속역']]
    r = r.merge(rc, on=['사용월', '번화가'], how='left')
    days = pd.to_datetime(r['사용월'] + '01').dt.days_in_month
    r.insert(3, '하루평균하차', (r['하차_달합'] / days).round(0))
    # 하루 자료 달 합과 비교
    s['월'] = s['날'].str[:6]
    dm = s.groupby(['월', '번화가'])['하차'].sum().rename('하루자료_달합').reset_index().rename(columns={'월': '사용월'})
    r = r.merge(dm, on=['사용월', '번화가'], how='left')
    r['두자료_비'] = (r['하차_달합'] / r['하루자료_달합']).round(4)
    r['달'] = r['사용월'].str[:4] + '-' + r['사용월'].str[4:]
    r = r[['달', '번화가', '하차_달합', '하루평균하차', '몫_18_24', '몫_21_24', '승차몫_21_01', '몫_18_24_연속역', '몫_21_24_연속역', '하루자료_달합', '두자료_비']]
    for c in ['몫_18_24', '몫_21_24', '승차몫_21_01', '몫_18_24_연속역', '몫_21_24_연속역']:
        r[c] = r[c].round(4)
    r['하차_달합'] = r['하차_달합'].astype('int64')
    r.to_csv(D + '번화가_저녁몫.csv', index=False, encoding='utf-8-sig')
    P('번화가_저녁몫.csv 줄', len(r), '달 수', r['달'].nunique())
    P('두 자료 달 합 비(시간대÷하루) 범위', r['두자료_비'].min(), r['두자료_비'].max(), '1±1% 밖 칸', int(((r['두자료_비'] - 1).abs() > 0.01).sum()))
    bad = r[(r['두자료_비'] - 1).abs() > 0.01]
    if len(bad):
        P(bad[['달', '번화가', '두자료_비']].head(20).to_string())

    # ------------------------------------------------------------ 5. 점검
    a2 = a.copy()
    a2['해'] = a2['날'].str[:4]
    y = a2.groupby(['번화가', '해'])['하차'].mean().round(0).unstack()
    y = y.reindex(ORDER)
    yc = a2.groupby(['번화가', '해'])['하차_연속역'].mean().round(0).unstack().reindex(ORDER)
    rep = y.copy()
    rep['코로나감소_2020'] = ((yc['2020'] / yc['2019'] - 1) * 100).round(1)
    rep['코로나감소_2021'] = ((yc['2021'] / yc['2019'] - 1) * 100).round(1)
    rep['2025_대_2019'] = ((yc['2025'] / yc['2019'] - 1) * 100).round(1)
    brk = per[~per['연속']]
    rep['끊긴곳'] = [', '.join(f"{r.노선명} {r.기준}({r.처음}~)" for _, r in brk[brk['번화가'] == g].iterrows()) for g in rep.index]
    rep.to_csv(D + '점검_해마다하차.csv', encoding='utf-8-sig')
    P('해마다 하루 평균 하차(모든 역)')
    P(y.to_string())
    P(rep[['코로나감소_2020', '코로나감소_2021', '2025_대_2019', '끊긴곳']].to_string())
    # 저녁 몫 해 평균
    r['해'] = r['달'].str[:4]
    P('해마다 21~24시 하차 몫(%)')
    P((r.groupby(['번화가', '해'])['몫_21_24'].mean() * 100).round(1).unstack().reindex(ORDER)[['2015', '2019', '2020', '2021', '2023', '2025', '2026']].to_string())
    open(D + '점검_기록.txt', 'w', encoding='utf-8').write('\n'.join(log) + '\n')


# ---------------------------------------------------------------- 4. 서울교통공사 일별 시간대(1~8호선만)
# 2017-01-01~2025-12-31만, 2023은 「(23.1~23.12)」 파일만, 시는 18~23과 24(=「24시 이후」·「00~01」, 자정 넘어 0시대)
# 2021은 「23시 이후」 한 칸이라 23시에 0시가 섞이고 24는 비어 있음(빈칸으로 둠)
SM_HOURS = [18, 19, 20, 21, 22, 23, 24]
SM_SKIP = ('_20230630', '정보_20231031', '23.11_24.01')
# 이 표에 들어가지 않는 노선(서울교통공사 구간 아님)
SM_LINES = {'1호선', '2호선', '3호선', '4호선', '5호선', '6호선', '7호선', '8호선'}


def hour_of(label):
    t = str(label).replace(' ', '')
    if '합' in t:
        return None
    if '이전' in t:
        return 5
    if '이후' in t:
        return 23 if t.startswith('23') else 24
    m = re.match(r'(\d{1,2})', t)
    if not m:
        return None
    h = int(m.group(1))
    return 24 if h in (0, 24) else h


def read_sm(f):
    if f.endswith('.xlsx'):
        df = pd.read_excel(f, dtype=str, engine='openpyxl', header=1)  # 첫 줄은 (단위:명)
    else:
        b = open(f, 'rb').read()
        try:
            t = b.decode('utf-8-sig')
        except UnicodeDecodeError:
            t = b.decode('cp949', errors='replace')
        df = pd.read_csv(io.StringIO(t), dtype=str)
    df.columns = [str(c).strip() for c in df.columns]
    cd = next(c for c in df.columns if c in ('날짜', '수송일자'))
    # 승차/하차가 든 구분 칸 (2017 xlsx는 앞의 「구분」이 공휴일 이름)
    cg = next(c for c in df.columns if c.startswith('구분') or c == '승하차구분'
              if df[c].astype(str).str.strip().isin(['승차', '하차']).mean() > 0.9)
    ch = next((c for c in df.columns if c == '호선'), None)
    cno = next((c for c in df.columns if '역번호' in c), None)
    hcols = {c: hour_of(c) for c in df.columns[df.columns.get_loc(cg) + 1:]}
    hcols = {c: h for c, h in hcols.items() if h in SM_HOURS}
    out = pd.DataFrame({'날': pd.to_datetime(df[cd].astype(str).str.strip().str[:10], errors='coerce', format='%Y-%m-%d').dt.strftime('%Y-%m-%d'),
                        '역명': df['역명'].astype(str).str.strip(), '구분': df[cg].astype(str).str.strip()})
    hx = df[ch].astype(str).str.strip() if ch else df[cno].astype(str).str.strip().str[0]
    out['호선'] = hx.str.extract(r'(\d)')[0] + '호선'
    for c, h in hcols.items():
        out[h] = pd.to_numeric(df[c].astype(str).str.replace(',', '').str.strip(), errors='coerce')
    out = out[out['날'].notna() & out['구분'].isin(['승차', '하차'])]
    out['기준'] = out['역명'].map(canon)
    out['번화가'] = [KEY.get(k) for k in zip(out['호선'], out['기준'])]
    return os.path.basename(f), out[out['번화가'].notna()]


def build_seoulmetro(P):
    fs = sorted(glob.glob(D + 'seoulmetro/*.csv') + glob.glob(D + 'seoulmetro/*.xlsx'))
    fs = [f for f in fs if re.search(r'20(1[7-9]|2[0-5])년|\(2[34]\.1~2[34]\.12\)|20221231|20251231', os.path.basename(f))
          and not any(k in f for k in SM_SKIP)]
    if not fs:
        P('seoulmetro 자료 없음, 건너뜀')
        return
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex:
        res = list(ex.map(read_sm, fs))
    parts = []
    for name, x in res:
        P('seoulmetro', name, '줄', len(x), x['날'].min(), x['날'].max(), '역·노선', x.groupby(['호선', '기준']).ngroups)
        parts.append(x)
    x = pd.concat(parts, ignore_index=True)
    x = x[(x['날'] >= '2017-01-01') & (x['날'] <= '2025-12-31')]
    n0 = len(x)
    x = x.drop_duplicates(['날', '호선', '기준', '구분'], keep='first')
    P('seoulmetro 겹친 줄 지움', n0 - len(x))
    hrs = [h for h in SM_HOURS if h in x.columns]
    long = x.melt(id_vars=['날', '번화가', '구분'], value_vars=hrs, var_name='시', value_name='명')
    t = long.pivot_table(index=['날', '번화가', '시'], columns='구분', values='명', aggfunc=lambda v: v.sum(min_count=1)).reset_index()
    nst = x.groupby(['날', '번화가']).apply(lambda g: g[['호선', '기준']].drop_duplicates().shape[0], include_groups=False).rename('역노선수').reset_index()
    t = t.merge(nst, on=['날', '번화가'], how='left')
    for c in ['승차', '하차']:
        t[c] = t[c].round().astype('Int64')
    t = t[['날', '번화가', '시', '승차', '하차', '역노선수']].sort_values(['날', '번화가', '시'])
    t.to_csv(D + '번화가_시간.csv', index=False, encoding='utf-8-sig')
    P('번화가_시간.csv 줄', len(t), t['날'].min(), '~', t['날'].max(), '날 수', t['날'].nunique())
    alld = pd.date_range('2017-01-01', '2025-12-31').strftime('%Y-%m-%d')
    miss = sorted(set(alld) - set(t['날']))
    P('번화가_시간 빠진 날', len(miss), miss[:10])
    P('번화가별 역노선수(최소~최대)', t.groupby('번화가')['역노선수'].agg(['min', 'max']).to_dict('index'))
    e = t[t['시'] == 24].copy(); e['해'] = e['날'].str[:4]
    P('24시(자정 넘어) 하차 빈칸 비율(해마다)', e.groupby('해')['하차'].apply(lambda v: round(v.isna().mean(), 3)).to_dict())
    # 하루 표와 맞춰 보기: 같은 날 18~23시 하차 합 ÷ 하루 하차(1~8호선 역만이라 1보다 작음)
    return t


if __name__ == '__main__':
    if 'sm' in sys.argv[1:]:
        build_seoulmetro(print)
    else:
        main()
        build_seoulmetro(print)
