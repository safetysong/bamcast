# 손님 앱 코스 화면의 골목 지도 자료 만들기(12/10 기획자 지시: 실제 을지로3가 길·건물 모양을 앱 색으로)
# 지도: 오픈스트리트맵(ODbL, 화면 왼쪽 아래 「© OpenStreetMap」), 을지로3가역 가운데 가로 640m
# 받기(한 번, 저장소에 넣지 않음, 4.7MB):
#   curl -o eulji.osm 'https://api.openstreetmap.org/api/0.6/map?bbox=126.9855,37.5620,126.9985,37.5705'  (12/10 #63: 남쪽 6·7분 가게까지 넓힘, 5.5MB)
# 실행: python3 -I tools/골목지도_넣기.py <eulji.osm> [--walk]  → public/app/alleymap_data.js (손님 앱 alleymap.js가 읽음)
#   --walk: 골목·큰길 가게마다 역에서 실제 길 거리 ÷ 67m를 반올림해 shops.json walk 칸에 적음(12/17 #121 가게 64곳이라 손으로 적지 않음)
# 가게 자리(public/shops.json 각 가게 ll)는 실제 가게 자리(12/17 #114, 오픈스트리트맵 점, 한국관은 OSM에 없어 을지로 110-1 둘레),
#   걸어서 몇 분(walk)은 이 도구가 찍는 실제 길 거리 ÷ 67m를 반올림해 shops.json에 적음(12/17)
# 걷는 길: 역 → 가게, 가게 → 가게를 실제 길(큰길·골목·보행로, 지하도·사유지 빼고)로 이음(코스가 바뀌어도 그 자리에서 그림)
#   큰길 구간은 BIGCOST배로 셈해 골목을 먼저 탐(12/10 심사: 붐빔으로 칠한 큰길 위로 걸으면 「큰길을 피한다」와 어긋나 보임), 건너기·역 앞은 큰길 그대로
import sys, os, json, math, heapq, xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, '..', 'public')
osm = sys.argv[1]
WRITE_WALK = '--walk' in sys.argv[2:]
root = ET.parse(osm).getroot()
N = {n.get('id'): (float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
tags = lambda e: {t.get('k'): t.get('v') for t in e.findall('tag')}

LAT0, LON0, WM = 37.56650, 126.99180, 640.0   # 보이는 범위 가운데·가로 m
W, H0, H = 360.0, 230.0, 324.0                # 화면 좌표(폰 카드 폭에 1:1), 기본 보기 위 230, 남쪽 6·7분 가게까지 324(가운데 y는 그대로 115)
MLAT, MLON = 111_000.0, 111_000.0 * math.cos(math.radians(LAT0))
SPEED = 67.0
BIGCOST = 2.0                                 # 큰길 1m를 골목 2m로 셈(실제 걷는 거리는 따로 셈해 찍음)
STA = (37.5665156, 126.9926181)               # 을지로3가역(2·3호선, OSM station 5930698985)

def xy(p):
    return ((p[1] - LON0) * MLON / WM * W + W / 2, -(p[0] - LAT0) * MLAT / WM * W + H0 / 2)
def meters(a, b):
    return math.hypot((a[0] - b[0]) * MLAT, (a[1] - b[1]) * MLON)
def inside(p, m=0.0):
    x, y = xy(p); return -m <= x <= W + m and -m <= y <= H + m

BIG = {'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk'}
ALLEY = {'residential', 'service', 'living_street', 'pedestrian', 'unclassified'}
WALK = BIG | ALLEY | {'footway', 'steps', 'path', 'corridor', 'cycleway'}
BAND = {'을지로', '충무로'}   # 붐빔 띠: 역에 닿은 큰길(동네 예보를 칠함, 길 하나하나 붐빔은 모름)
roads, bld, G, bignodes = [], [], {}, set()
for w in root.iter('way'):
    t = tags(w); nd = [x.get('ref') for x in w.findall('nd')]
    pts = [N[i] for i in nd if i in N]
    if 'building' in t:
        if pts and any(inside(p, 30) for p in pts): bld.append([xy(p) for p in pts])
        continue
    h = t.get('highway')
    if not h: continue
    if (h in BIG or h in ALLEY) and t.get('tunnel') != 'yes' and any(inside(p, 40) for p in pts):
        roads.append({'k': 'big' if h in BIG else 'alley', 'name': t.get('name', ''), 'p': [xy(p) for p in pts]})
    if h in BIG: bignodes.update(nd)
    if h in WALK and t.get('tunnel') != 'yes' and t.get('access') not in ('private', 'no'):
        for a, b in zip(nd, nd[1:]):
            if a in N and b in N:
                d = meters(N[a], N[b]) * (BIGCOST if h in BIG else 1.0)
                G.setdefault(a, []).append((b, d)); G.setdefault(b, []).append((a, d))

def nearest(p, pool):
    return min(pool, key=lambda i: meters(N[i], p))
def dijkstra(src):
    D = {src: 0.0}; P = {}; q = [(0.0, src)]
    while q:
        d, u = heapq.heappop(q)
        if d > D[u]: continue
        for v, w in G.get(u, []):
            if d + w < D.get(v, 1e18): D[v] = d + w; P[v] = u; heapq.heappush(q, (d + w, v))
    return D, P
def walkpath(P, a, b):
    out = [b]
    while out[-1] != a: out.append(P[out[-1]])
    return out[::-1]

f1 = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
def dline(ps, close=False):
    return 'M' + 'L'.join(f'{f1(x)} {f1(y)}' for x, y in ps) + ('Z' if close else '')

def exit_of(ps):
    # 지도 밖 가게로 가는 길이 마지막으로 지도 가장자리를 넘는 점과 그 방향(가장자리 화살표 자리)
    ins = [0 <= x <= W and 0 <= y <= H for x, y in ps]
    if ins[-1] or not any(ins): return None   # 끝이 지도 안이거나 지도 밖끼리만 이은 길은 화살표 없음
    k = max(i for i, v in enumerate(ins) if v)
    (x0, y0), (x1, y1) = ps[k], ps[k + 1]
    t = 1.0
    for lim, a, b in ((0, x0, x1), (W, x0, x1)):
        if b != a and (b - a) * (lim - a) > 0: t = min(t, (lim - a) / (b - a))
    for lim, a, b in ((0, y0, y1), (H, y0, y1)):
        if b != a and (b - a) * (lim - a) > 0: t = min(t, (lim - a) / (b - a))
    return [round(x0 + (x1 - x0) * t, 1), round(y0 + (y1 - y0) * t, 1), round(math.degrees(math.atan2(y1 - y0, x1 - x0)))]

SJ = os.path.join(PUB, 'shops.json')
DATA = json.load(open(SJ, encoding='utf-8'))
SHOPS = DATA['shops']
src = nearest(STA, [i for i in G if i in bignodes])
D0, P0 = dijkstra(src)
node = {s['id']: nearest(tuple(s['ll']), [i for i in G]) for s in SHOPS}
alley = [s for s in SHOPS if s['street'] == '골목']
out = {'w': W, 'h': H, 'h0': H0, 'sta': [round(v, 1) for v in xy(STA)], 'shops': {}, 'main': {}, 'path': {}, 'exit': {}}
for s in SHOPS:
    p = N[node[s['id']]]; x, y = xy(p)
    wp = walkpath(P0, src, node[s['id']]); m = round(meters(STA, N[wp[0]]) + sum(meters(N[a], N[b]) for a, b in zip(wp, wp[1:])))
    if WRITE_WALK: s['walk'] = max(1, round(m / SPEED))
    print(f"{s['id']:>3} {s['name']} {s['walk']}분 → 실제 길 {m}m(={m / SPEED:.1f}분)", '지도 밖' if not inside(p) else '')
    if s['street'] == '골목' and abs(m / SPEED - s['walk']) > 0.75: print('   ※ 앱에 적힌 분과 0.75분 넘게 다름')   # 큰길 가게는 걷는 길을 그리지 않음
    if s['street'] == '큰길': out['main'][s['name']] = [round(x, 1), round(y, 1)]
    else: out['shops'][s['id']] = {'x': round(x, 1), 'y': round(y, 1), 'out': not inside(p)}
# #118: 가장 가까운 길 점에 붙여 두 가게가 같은 점이 되면(을지정육·토리카미, 우기식당·명품 을지순대국, 큰길 산청숯불가든·한국관) 점·코스 번호(반지름 12)가 겹쳐,
#   같은 점이면 좌우로 13씩 벌림(번호 동그라미 둘이 안 겹치는 거리, 걷는 길 끝은 길 점 그대로)
def spread(items, get, put, lng):
    g = {}
    for k in items: g.setdefault(tuple(get(k)), []).append(k)
    for ks in g.values():
        for i, k in enumerate(sorted(ks, key=lng) if len(ks) > 1 else []): put(k, round(get(k)[0] + (i - (len(ks) - 1) / 2) * 26, 1))   # 실제 가게 자리 서쪽부터 왼쪽에
spread(list(out['shops']), lambda k: (out['shops'][k]['x'], out['shops'][k]['y']), lambda k, x: out['shops'][k].update(x=x), lambda k: next(t['ll'][1] for t in SHOPS if t['id'] == k))
spread(list(out['main']), lambda k: tuple(out['main'][k]), lambda k, x: out['main'][k].__setitem__(0, x), lambda k: next(t['ll'][1] for t in SHOPS if t['name'] == k))
# 역 → 골목 가게 걷는 길은 미리 셈해 넣음(첫 화면·진행판도 씀)
for s in alley:
    ps = [xy(STA)] + [xy(N[i]) for i in walkpath(P0, src, node[s['id']])]
    out['path'][f"@>{s['id']}"] = dline(ps)
    e = exit_of(ps)
    if e: out['exit'][f"@>{s['id']}"] = e
# #121(12/17 기획자 지시): 골목 가게 64곳이면 가게 → 가게 길이 2,016쌍(단순화해도 약 126KB)이라
#   길 그물(지도 둘레 60 안 걷는 길 점·선, 약 21KB)만 넣고 손님 앱 alleymap.js가 그 자리에서 같은 셈(큰길 BIGCOST배)으로 찾음
#   g.n: 점 [x0, y0, x1, y1, …], g.e: 선 [점 a, 점 b, 큰길이면 BIGCOST 아니면 1, …], 가게 칸 n: 가게에서 가장 가까운 길 점 번호
gid = {}
def gi(i):
    if i not in gid: gid[i] = len(gid)
    return gid[i]
keep = {i for i in G if -60 <= xy(N[i])[0] <= W + 60 and -60 <= xy(N[i])[1] <= H + 60} | {node[s['id']] for s in alley}
ge, seen = [], set()
for u in keep:
    for v_, d in G[u]:
        if v_ not in keep or (min(u, v_), max(u, v_)) in seen: continue
        seen.add((min(u, v_), max(u, v_)))
        m0 = meters(N[u], N[v_])
        ge += [gi(u), gi(v_), BIGCOST if m0 and d > m0 * 1.5 else 1]
gn = [0.0] * (2 * len(gid))
for i, k in gid.items():
    x, y = xy(N[i]); gn[2 * k] = round(x, 1); gn[2 * k + 1] = round(y, 1)
out['g'] = {'n': gn, 'e': ge}
for s in alley: out['shops'][s['id']]['n'] = gi(node[s['id']])
if WRITE_WALK:
    open(SJ, 'w', encoding='utf-8').write(json.dumps(DATA, ensure_ascii=False, indent=1) + '\n')
    print('walk 적음', SJ)
# 바탕(건물·골목·큰길·띠)은 한 줄 path로 묶어 가볍게
out['bld'] = ''.join(dline(b, True) for b in bld)
out['alley'] = ''.join(dline(r['p']) for r in roads if r['k'] == 'alley')
out['big'] = ''.join(dline(r['p']) for r in roads if r['k'] == 'big')
out['band'] = ''.join(dline(r['p']) for r in roads if r['k'] == 'big' and r['name'] in BAND)
# 길 이름(한·영·태·일·중): 오픈스트리트맵 name·name:en·name:ja·name:zh, 태국어는 영어 표기
NM = {}
for w in root.iter('way'):
    t = tags(w)
    if t.get('highway') and t.get('name') in ('을지로', '청계천로', '충무로', '수표로', '마른내로'):
        e = NM.setdefault(t['name'], {})
        for k in ('en', 'ja', 'zh'):
            if t.get('name:' + k) and k not in e: e[k] = t['name:' + k]
# 오픈스트리트맵 표기를 고침: 수표로 일본어 「水票路」는 오자(수표교 水標橋), 중국어 빈 곳은 한자로
FIX = {'수표로': {'ja': '水標路', 'zh': '水标路'}, '충무로': {'zh': '忠武路'}}
def nm(ko):
    e = {**NM[ko], **FIX.get(ko, {})}; en = e['en']
    return [ko, en, en, e.get('ja', en), e.get('zh', en)]
# 자리 후보(앞이 먼저): 손님 앱(public/app/alleymap.js)이 그 언어 글씨 폭을 재서 점·네모·역·번호·다른 이름표·출처 칸·지도 밖과
#   겹치지 않는 첫 후보에 두고, 다 겹치면 그 길 이름은 뺌(역 이름·지도 밖 가게 분은 alleymap.js가 따로 둠)
#   [x, y, 돌림, 붙는 쪽(start·middle·end)], 길 중심선: 청계천로 y≈23→10(위), 을지로 y≈131(왼쪽), 충무로 x≈212(위)→230(아래), 수표로 x≈71→89(세로), 마른내로 y≈220~233(아래)
LAB = [('을지로', [[40, 112, 0, 'start'], [6, 112, 0, 'start'], [40, 154, 0, 'start']]),   # 띠 위 먼저(아래는 역 이름과 한 줄에 서기 쉬움)
       # 충무로는 가로 글씨 먼저(누운 글씨는 읽기 힘듦, 12/10 심사), 다 막히면 길을 따라 세움
       ('충무로', [[222, 74, 0, 'start'], [206, 74, 0, 'end'], [238, 180, 0, 'start'], [222, 98, 0, 'start'], [206, 98, 0, 'end'], [232, 162, 0, 'start'],
                  [204, 134, 90, 'start'], [236, 138, 90, 'start'], [228, 4, 90, 'start']]),
       ('청계천로', [[8, 19, 0, 'start']]),
       ('수표로', [[76, 180, 0, 'end'], [76, 196, 0, 'end'], [96, 180, 0, 'start']]),
       ('마른내로', [[236, 222, 0, 'start'], [150, 222, 0, 'start']])]
out['labels'] = [{'n': nm(n), 'c': c} for n, c in LAB]
body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
dst = os.path.join(PUB, 'app', 'alleymap_data.js')
open(dst, 'w', encoding='utf-8').write(
    '// tools/골목지도_넣기.py가 만든 파일(손으로 고치지 않음): 을지로3가역 둘레 실제 길·건물(© OpenStreetMap 기여자, ODbL), 화면 좌표 360×324(기본 보기 위 230)\n'
    'export default ' + body + ';\n')
print('씀', dst, len(body), '바이트 · 건물', len(bld), '· 길', len(roads), '· 역에서 걷는 길', len(out['path']), '· 가장자리', len(out['exit']), '· 길 그물 점', len(gid), '선', len(ge) // 3)
