# 서울 열린데이터광장 OA-23016 시트 미리보기(인증키 없이 누리집이 쓰는 그대로, 기본 조건·정렬, 쪽만 넘김)에서 12월 자료를 받음
import re, html, subprocess, time, sys, json, os
OUT = sys.argv[1]; STOP = sys.argv[2]  # 이 날짜(YYYYMMDD)보다 옛날 줄이 나오면 멈춤
os.makedirs(OUT, exist_ok=True)
CJ = os.path.join(OUT, 'cj.txt')
def get(url, args):
    cmd = ['curl', '-s', '-L', '--max-time', '120', '-c', CJ, '-b', CJ, '-X', 'POST']
    for a in args: cmd += ['--data-urlencode', a]
    return subprocess.run(cmd + [url], capture_output=True).stdout.decode('utf-8', 'ignore')
oa = 'OA-23016'
sh = get(f'https://data.seoul.go.kr/dataList/sheetView.do?infId={oa}&srvType=S', ['srvType=S', f'infId={oa}', 'serviceKind=1'])
w = html.unescape(re.search(r'name="strWhere" id="strWhere" value="([^"]*)"', sh).group(1)); o = html.unescape(re.search(r'name="strOrderby" id="strOrderby" value="([^"]*)"', sh).group(1))
print('조건', w, '정렬', o, flush=True)
rows = {}; p = 1  # 이 누리집 미리보기는 pageNo 하나에 100줄씩 밀리고 1000줄을 돌려줌 → pageNo를 10씩 넘김, 겹치는 줄은 (날, 시, 동)으로 하나만
while True:
    for t in range(4):
        dv = get('https://data.seoul.go.kr/dataList/dataView.do?onepagerow=1000', ['srvType=S', f'infId={oa}', 'serviceKind=1', f'pageNo={p}', 'ssUserId=SAMPLE_VIEW', 'strWhere=' + w, 'strOrderby=' + o])
        got = re.findall(r'\{([^{}]*YMD:"\d+"[^{}]*)\}', dv)
        if got: break
        time.sleep(5 * (t + 1))
    if not got: print('빈 쪽', p, flush=True); break
    ks = []
    for r in got:
        kk = (re.search(r'YMD:"(\d+)"', r).group(1), int(re.search(r'TT:"(\d+)"', r).group(1)), re.search(r'H_DNG_CD:"(\d+)"', r).group(1))
        rows[kk] = float(re.search(r'SPOP:"([\d.]+)"', r).group(1)); ks.append(kk)
    last = min(k[0] for k in ks)
    print('쪽', p, len(got), max(k[0] for k in ks), '~', last, '모음', len(rows), flush=True)
    if p % 100 == 1: json.dump([list(k) + [v] for k, v in rows.items()], open(os.path.join(OUT, 'rows.json'), 'w'))
    if last < STOP: break
    p += 10; time.sleep(1)
json.dump([list(k) + [v] for k, v in rows.items()], open(os.path.join(OUT, 'rows.json'), 'w'))
print('끝', len(rows), flush=True)
