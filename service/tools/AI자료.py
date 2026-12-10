# 시연 AI(귀가 비서·서울시 보고서)가 쓰는 작은 자료: 권역별 막차, 출발편 예보(시각×도착 구), 동·시 이름과 위치
# 실행: python3 -I tools/AI자료.py public/data.json ../analysis/1_자정이후_승차상위15역_막차_심야버스.csv src/ai.json [OA-15492 raw_last/data.csv]
# 넷째 값을 주면 상위 15역 표에 없는 역(이태원·성수)의 막차를 첫차·막차 원자료에서 직접 셈
import sys, json, csv
D=json.load(open(sys.argv[1],encoding='utf-8'))
rows={r['역']:r for r in csv.DictReader(open(sys.argv[2],encoding='utf-8-sig'))}
ST={'홍대·합정':['홍대입구','합정'],'강남역':['강남','신논현'],'종로·을지로':['종로3가','을지로3가','을지로입구'],'사당':['사당'],
    '잠실':['잠실'],'신촌':['신촌'],'건대입구':['건대입구'],'신림':['신림'],'이태원':['이태원'],'성수':['성수']}
RAWLAST=sys.argv[4] if len(sys.argv)>4 else None
def raw_last(ss):
    # 귀가공백_분석.py와 같은 셈: 방향(호선×상/하행)마다 가장 늦은 막차, 그중 가장 이른 것~가장 늦은 것
    import re
    L=[r for r in csv.DictReader(open(RAWLAST,encoding='cp949')) if re.sub(r'\(.*?\)','',r['전철역명']).strip() in ss]
    def m(t): return int(t[:2])*60+int(t[2:4])
    def show(x): return f'{(x//60)%24:02d}:{x%60:02d}'
    out={}
    for day,tag in [('1','평일'),('2','토요일')]:
        g={}
        for r in L:
            if r['요일']==day and r['막차시간'][:2].isdigit(): k2=(r['호선'],r['상/하행선']); g[k2]=max(g.get(k2,0),m(r['막차시간']))
        if not g: return None
        out[tag]=[show(min(g.values())),show(max(g.values()))]
    return dict(역=', '.join(ss),**out,각역=[[s,out['평일'][0],out['토요일'][0]] for s in ss] if len(ss)==1 else None)
last={}
for k,ss in ST.items():
    rs=[rows[s] for s in ss if s in rows]
    if not rs and RAWLAST: last[k]=raw_last(ss); continue
    if not rs: last[k]=None; continue
    last[k]=dict(역=', '.join(ss),
        평일=[min(r['평일_방향별막차중_가장이른것'] for r in rs), max(r['평일_가장늦은막차'] for r in rs)],
        토요일=[min(r['토요일_방향별막차중_가장이른것'] for r in rs), max(r['토요일_가장늦은막차'] for r in rs)],
        # 역마다 [역, 평일 가장 이른 방향 막차, 토요일 가장 이른 방향 막차](평일·토요일 두 값은 상권 전체 범위라 역과 짝지을 수 없음)
        각역=[[r['역'],r['평일_방향별막차중_가장이른것'],r['토요일_방향별막차중_가장이른것']] for r in rs])
fc={k:[[r['h'],r['g'],r['m']] for r in v] for k,v in D['fc'].items()}
dongs={c:[v['n'],v['g'],v['c'],1 if v.get('n0') else 0] for c,v in D['dongs'].items()}
outs={c:[v['n'],v['c']] for c,v in D['outs'].items()}
org={k:v['c'] for k,v in D['org'].items()}
json.dump(dict(mpp=D['mpp'],last=last,fc=fc,dongs=dongs,outs=outs,org=org),open(sys.argv[3],'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('ok', {k:(v and v['평일']) for k,v in last.items()})
