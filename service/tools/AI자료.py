# 시연 AI(귀가 비서·서울시 보고서)가 쓰는 작은 자료: 권역별 막차, 출발편 예보(시각×도착 구), 동·시 이름과 위치
# 실행: python3 -I tools/AI자료.py public/data.json ../analysis/1_자정이후_승차상위15역_막차_심야버스.csv src/ai.json
import sys, json, csv
D=json.load(open(sys.argv[1],encoding='utf-8'))
rows={r['역']:r for r in csv.DictReader(open(sys.argv[2],encoding='utf-8-sig'))}
ST={'홍대·합정':['홍대입구','합정'],'강남역':['강남','신논현'],'종로·을지로':['종로3가','을지로3가','을지로입구'],'사당':['사당'],
    '잠실':['잠실'],'신촌':['신촌'],'건대입구':['건대입구'],'신림':['신림'],'이태원':[],'성수':[]}
last={}
for k,ss in ST.items():
    rs=[rows[s] for s in ss if s in rows]
    if not rs: last[k]=None; continue
    last[k]=dict(역=', '.join(ss),
        평일=[min(r['평일_방향별막차중_가장이른것'] for r in rs), max(r['평일_가장늦은막차'] for r in rs)],
        토요일=[min(r['토요일_방향별막차중_가장이른것'] for r in rs), max(r['토요일_가장늦은막차'] for r in rs)])
fc={k:[[r['h'],r['g'],r['m']] for r in v] for k,v in D['fc'].items()}
dongs={c:[v['n'],v['g'],v['c'],1 if v.get('n0') else 0] for c,v in D['dongs'].items()}
outs={c:[v['n'],v['c']] for c,v in D['outs'].items()}
org={k:v['c'] for k,v in D['org'].items()}
json.dump(dict(mpp=D['mpp'],last=last,fc=fc,dongs=dongs,outs=outs,org=org),open(sys.argv[3],'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('ok', {k:(v and v['평일']) for k,v in last.items()})
