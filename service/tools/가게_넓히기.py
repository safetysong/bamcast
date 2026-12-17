# #121 가게 풀 넓히기(12/17 기획자 지시)
# 넣는 것: 오픈스트리트맵 을지로3가역 둘레 이름 있는 식당·술집·카페 후보(이름·자리) + 웹 조사(영업 여부·대표 메뉴·값·금요일 닫는 시각·출처·4개 언어)
# 실행: python3 -I tools/가게_넓히기.py <후보.json> <조사_A.json> [조사_B.json …]
#   → public/shops.json 뒤에 새 가게를 붙임(앞 12곳은 그대로), public/app/look_more.js(가게 소개), public/app/names_more.js(이름·대표 메뉴 번역),
#     tools/가게조사_1217.json(조사 원자료, 출처 확인용)
#   그다음 python3 -I tools/골목지도_넣기.py <eulji.osm> --walk 로 걷는 분·지도 자료를 다시 만듦
# 사실과 가정:
#   사실(웹 조사): 가게 이름·자리(오픈스트리트맵)·대표 메뉴·값·닫는 시각(금요일)·휴무·소개 문장, 출처는 가게마다 src
#   가정(시범 운영): 빈자리·상태(여유·보통·만석)·할인 금액·할인 시각·큰길 가게 참여 여부, 가게 id로 늘 같은 값이 나오게 고름(여유 약 6할·보통 3할·만석 1할)
#   값을 못 찾은 가게는 종류 평균으로 가정(GUESS_PRICE), 닫는 시각을 못 찾은 가게는 종류 보통 시각으로 가정(GUESS_CLOSE)하고 「몇 시까지」 꼬리표를 달지 않음
#   사진은 새로 만들지 않고 이미 쓰는 같은 음식 예시 사진(public/img, 출처 look.js CREDIT)을 종류·대표 메뉴로 이어 붙임, 맞는 사진이 없으면 메뉴 그림
import sys, os, json, hashlib, re

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, '..', 'public')
cand = json.load(open(sys.argv[1], encoding='utf-8'))
res = {}
for f in sys.argv[2:]:
    for r in json.load(open(f, encoding='utf-8')): res[r['i']] = r

KINDS = ['한식', '고기·구이', '치킨·호프', '이자카야', '카페', '중식', '분식', '양식']
GUESS_PRICE = {'한식': 11000, '고기·구이': 18000, '치킨·호프': 12000, '이자카야': 15000, '카페': 6000, '중식': 10000, '분식': 7000, '양식': 13000}
GUESS_CLOSE = {'한식': '22:00', '고기·구이': '23:00', '치킨·호프': '01:00', '이자카야': '24:00', '카페': '22:00', '중식': '21:30', '분식': '21:00', '양식': '22:00'}
SHUT = re.compile(r'폐점|폐업|문 닫음|영업 종료')
# 영업 근거가 약해 빼는 곳(조사 보조 AI 의견): 에이스 호프(약 7년 전 글뿐), 윤가네 의정부 부대찌개(같은 이름 지점 주소가 후보와 다름), 그린다방(2019년 설명뿐)
WEAK = {'에이스 호프', '윤가네 의정부 부대찌개', '그린다방'}

def pic_of(kind, sig):
    sig = sig or ''
    if kind == '고기·구이': return ('ba', 'egg')
    if kind == '카페': return ('ta', 'hatami')
    if kind == '이자카야': return ('aa', 'ocdp') if re.search(r'꼬치|야키토리|닭|구이', sig) else (None, None)
    if kind == '분식' or re.search(r'떡볶이|라볶이|튀김', sig): return ('cha', 'suohros')
    if kind == '한식':
        if re.search(r'칼국수|수제비|국수|닭한마리|냉면', sig): return ('ka', 'chomjong')
        if re.search(r'순대|국밥|해장|감자탕|뼈|추어탕|삼계탕|곰탕|설렁탕|오리탕', sig): return ('da', 'chomjong')
        if re.search(r'찌개|백반|부대|정식|밥|볶음', sig): return ('ra', 'alpha')
    return (None, None)

def hv(s, k):
    return int(hashlib.md5(f'{s}:{k}'.encode()).hexdigest(), 16)

def mins(t):
    a, b = map(int, t.split(':')); return (a + 24 if a < 6 else a) * 60 + b

data = json.load(open(os.path.join(PUB, 'shops.json'), encoding='utf-8'))
old = [s for s in data['shops'] if not s['id'].startswith('x')]
names = {s['name'] for s in old}
new, look, vx, raw, skip = [], {}, {}, [], []
for i, c in enumerate(cand):
    r = res.get(i)
    if not r: skip.append((c['name'], '조사 없음')); continue
    note = r.get('note') or ''
    if c['name'] in WEAK: skip.append((c['name'], '영업 근거 약함')); continue
    if r.get('alive') is False or (r.get('alive') is None and (not r.get('sig') or SHUT.search(note + (r.get('alive_why') or '')))):
        skip.append((c['name'], '영업 확인 안 됨' if r.get('alive') is None else '영업 안 함')); continue
    name = (r.get('display') or c['name']).strip()
    if name in names: skip.append((name, '이미 있음')); continue
    names.add(name)
    kind = r.get('cat') if r.get('cat') in KINDS else '한식'
    if kind == '한식' and re.search(r'분식', name): kind = '분식'  # 이름이 「○○분식」인 가게(조사에서 한식으로 적음)
    sid = 'x' + chr(97 + i // 26) + chr(97 + i % 26)
    price = r.get('price1') or GUESS_PRICE[kind]
    price = int(round(price / 500.0) * 500)
    close = r.get('close_fri') or None
    guess_close = not close or not re.fullmatch(r'\d{2}:\d{2}', close)
    if guess_close: close = GUESS_CLOSE[kind]
    if close == '00:00': close = '24:00'
    s = {'id': sid, 'name': name, 'dong': '11140605', 'street': c['street']}
    if c['street'] == '큰길':
        # 큰길 웨이팅 맛집: 참여·비참여 반씩(가정), 손님 코스에는 안 들고 「웨이팅이 예상돼요」만
        s.update({'join': hv(sid, 'join') % 2 == 0, 'menu': kind, 'price': price, 'walk': 3})
    else:
        h = hv(sid, 'st') % 10
        status = '만석' if h == 0 else '보통' if h <= 3 else '여유'
        # 영업을 웹에서 확인하지 못한 가게(alive 없음)는 「여유」로 두지 않음: 코스 맨 앞에는 영업 확인된 가게가 오게(시범 가정)
        if status == '여유' and r.get('alive') is not True: status = '보통'
        seats = 0 if status == '만석' else 4 + hv(sid, 'seat') % 9
        offer = 0 if status == '만석' else (1000 if kind == '카페' else [1000, 2000, 3000][hv(sid, 'off') % 3])
        opts = [hs for hs in ([21, 22], [22], [21], [22, 23]) if all(mins(f'{x}:00') + 60 <= mins(close) for x in hs)]
        hours = [] if status == '만석' or not opts else opts[hv(sid, 'hr') % len(opts)]
        s.update({'menu': kind, 'sig': r.get('sig') or '', 'soup': bool(r.get('soup')), 'spicy': int(r.get('spicy') or 0), 'price': price, 'walk': 3,
                  'seats': seats, 'status': status, 'offer': offer, 'hours': hours})
    s.update({'ll': c['ll'], 'close': close, 'src': r.get('src') or []})
    if guess_close: s['closeGuess'] = True
    if not r.get('price1'): s['priceGuess'] = True
    new.append(s)
    raw.append({**r, 'id': sid, 'osm': c.get('osm'), 'll': c['ll']})
    tr = r.get('tr') or {}
    ok4 = lambda x: isinstance(x, list) and len(x) == 4 and all(isinstance(y, str) and y for y in x)
    if ok4(tr.get('name')): vx[name] = tr['name']
    if r.get('sig') and ok4(tr.get('sig')): vx.setdefault(r['sig'], tr['sig'])
    if c['street'] == '큰길': continue
    lo = {}
    p, cr = pic_of(kind, r.get('sig'))
    if p: lo.update(pic=p, cr=cr)
    if r.get('one') and ok4(tr.get('one')): lo['one'] = [r['one'], *tr['one']]
    tags = []
    if not guess_close: tags.append([f'{close}까지', f'Open till {close}', f'เปิดถึง {close}', f'{close}まで営業', f'营业到{close}'])
    for k, t in enumerate(r.get('tags') or []):
        tt = (tr.get('tags') or [None] * 99)[k] if k < len(tr.get('tags') or []) else None
        if isinstance(t, str) and ok4(tt) and not re.search(r'까지$', t): tags.append([t, *tt])
    if tags: lo['tags'] = tags[:3]
    ms = []
    for k, m in enumerate(r.get('menus') or []):
        tn = (tr.get('menus') or [])[k] if k < len(tr.get('menus') or []) else None
        if isinstance(m, dict) and m.get('n') and ok4(tn): ms.append({'n': [m['n'], *tn], **({'p': int(m['p'])} if m.get('p') else {})})
    if ms: lo['menus'] = ms[:3]
    look[sid] = lo

data['shops'] = old + new
data['menus'] = [k for k in KINDS if any(s.get('menu') == k for s in data['shops'] if s['street'] == '골목')]
open(os.path.join(PUB, 'shops.json'), 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, indent=1) + '\n')
HEAD = '// tools/가게_넓히기.py가 만든 파일(손으로 고치지 않음): #121 을지로3가역 둘레 실제 가게 '
open(os.path.join(PUB, 'app', 'look_more.js'), 'w', encoding='utf-8').write(
    HEAD + '소개(12/17 웹 조사 사실만, 출처 shops.json src), 사진은 같은 음식 예시 사진(look.js CREDIT)\n'
    '// 글은 [한국어, 영어, 태국어, 일본어, 중국어] 순서\nexport default ' + json.dumps(look, ensure_ascii=False, separators=(',', ':')) + ';\n')
open(os.path.join(PUB, 'app', 'names_more.js'), 'w', encoding='utf-8').write(
    HEAD + '이름·대표 메뉴 번역 [영어, 태국어, 일본어, 중국어](i18n.js V에 없는 것만 씀)\nexport default ' + json.dumps(vx, ensure_ascii=False, separators=(',', ':')) + ';\n')
open(os.path.join(HERE, '가게조사_1217.json'), 'w', encoding='utf-8').write(json.dumps(raw, ensure_ascii=False, indent=1) + '\n')
al = [s for s in new if s['street'] == '골목']
print('새 가게', len(new), '(골목', len(al), '· 큰길', len(new) - len(al), ') · 뺀 후보', len(skip))
for n, why in skip: print('  뺌', n, why)
from collections import Counter
print('종류', Counter(s['menu'] for s in new))
print('상태', Counter(s.get('status') for s in al), '· 값 가정', sum(1 for s in new if s.get('priceGuess')), '· 닫는 시각 가정', sum(1 for s in new if s.get('closeGuess')))
print('사진', Counter(look[s['id']].get('pic') for s in al))
