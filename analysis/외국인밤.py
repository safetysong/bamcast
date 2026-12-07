# 외국인 관광객(단기체류 외국인)은 밤에 어디에, 얼마나 몰리나
# 자료: [단기외국인] 행정동별 서울 생활인구(250m) OA-23018 월 zip, 내국인 생활인구 OA-23016 월 zip(같은 달), 동 이름은 시연판 data.json
# 밤: 21시~새벽 2시(새벽 시각은 앞날 밤으로 셈), 숫자는 그 시각 평균 인구(한 시각에 그 동에 있는 사람 수)
# 실행: python3 -I analysis/외국인밤.py <OA-23018 zip 폴더> <OA-23016 zip 폴더> service/public/data.json <출력 md>
import sys, os, glob, zipfile, json, re
import pandas as pd
FD, PD, DJ, OUT = sys.argv[1:5]
d = json.load(open(DJ, encoding='utf-8'))
nm = {k: v['g'] + ' ' + v['n'] for k, v in d['dongs'].items()}
code2org = {c: k for k, v in d['org'].items() for c in v['codes']}
NIGHT = [21, 22, 23, 0, 1, 2]


def load(Z, keep):
    out = []
    z = zipfile.ZipFile(Z)
    for f in z.namelist():
        raw = z.read(f)
        try: t = raw.decode('cp949')
        except UnicodeDecodeError: t = raw.decode('utf-8-sig')
        L = t.splitlines()
        head = [h.strip('"').strip() for h in re.split('[;,]', L[0])]
        rows = [re.split('[;,]', ln.replace('"', ''))[:len(head)] for ln in L[1:] if ln.strip()]
        df = pd.DataFrame(rows, columns=head)[keep]
        out.append(df)
    return pd.concat(out, ignore_index=True)


NAT = ['중국', '일본', '미국', '대만', '캐나다', '프랑스', '러시아', '베트남', '태국', '필리핀', '인도네시아', '몽골', '기타']
fz = sorted(glob.glob(os.path.join(FD, '*.zip')))
months = [os.path.basename(z)[-10:-4] for z in fz]
parts = []
for Z in fz:
    z = zipfile.ZipFile(Z)
    first = z.read(z.namelist()[0]).decode('cp949').splitlines()[0]
    head = [h.strip('"').strip() for h in re.split('[;,]', first)]
    nats = [n for n in NAT if n in head]
    parts.append(load(Z, ['일자', '시간', '행정동코드', '생활인구합계'] + nats))
f = pd.concat(parts, ignore_index=True)
f['행정동코드'] = f['행정동코드'].str.strip()
for c in f.columns[3:]:
    f[c] = pd.to_numeric(f[c].replace({'*': '0', '': '0'}), errors='coerce').fillna(0)
f['시'] = f['시간'].astype(int)
f = f[f['시'].isin(NIGHT)].copy()
f['날'] = pd.to_datetime(f['일자'], format='%Y%m%d')
f['밤'] = f['날'] - pd.to_timedelta((f['시'] < 6).astype(int), unit='D')
nights = f.groupby('밤')['시'].nunique(); nights = nights[nights == len(NIGHT)].index
f = f[f['밤'].isin(nights)]
nN = len(nights)
# 동마다 밤 한 시각 평균
byd = f.groupby('행정동코드')['생활인구합계'].sum() / (nN * len(NIGHT))
tot = byd.sum()
top = byd.sort_values(ascending=False)
L = []
L.append(f'# 외국인 관광객 밤 인파 (자료 {months[0]}~{months[-1]}, {nN}밤, 밤 21시~새벽 2시 한 시각 평균)\n')
L.append(f'- 서울 전체 단기체류 외국인(밤 한 시각 평균): {tot:,.0f}명')
for k in (5, 10, 20):
    L.append(f'- 425개 동 중 상위 {k}개 동에 {top.head(k).sum()/tot*100:.1f}%')
org = byd[byd.index.isin(code2org)]
L.append(f'- 번화가 19개 동(시연판 묶음 10곳)에 {org.sum()/tot*100:.1f}% ({org.sum():,.0f}명)')
L.append('\n## 상위 15개 동\n')
L.append('| 순위 | 동 | 밤 한 시각 평균 | 서울 중 비율 | 번화가 묶음 |')
L.append('|---|---|---|---|---|')
for i, (c, v) in enumerate(top.head(15).items(), 1):
    L.append(f'| {i} | {nm.get(c, c)} | {v:,.0f}명 | {v/tot*100:.1f}% | {code2org.get(c, "")} |')
# 요일별(금·토 밤 대 평일)
f['요일'] = f['밤'].dt.dayofweek
wk = f.groupby(['요일'])['생활인구합계'].sum() / f.groupby('요일')['밤'].nunique() / len(NIGHT)
L.append('\n## 요일별 서울 전체(밤 한 시각 평균)\n')
L.append(' / '.join(f"{'월화수목금토일'[i]} {v:,.0f}" for i, v in wk.items()))
# 국적(밤, 상위 15개 동 합)
nats = [c for c in f.columns if c in NAT]
t15 = f[f['행정동코드'].isin(top.head(15).index)][nats].sum()
L.append('\n## 상위 15개 동 밤 국적 비율(표에 이름 있는 나라만, 적은 값은 원자료에서 * 로 가려져 0으로 셈)\n')
L.append(' / '.join(f'{k} {v/t15.sum()*100:.1f}%' for k, v in t15.sort_values(ascending=False).items()))
# 내국인과 견준 외국인 비율(번화가 묶음별)
pz = [z for z in sorted(glob.glob(os.path.join(PD, '*.zip'))) if os.path.basename(z)[-10:-4] in months]
if pz:
    p = pd.concat([load(z, ['일자', '시간', '행정동코드', '생활인구합계']) for z in pz], ignore_index=True)
    p['행정동코드'] = p['행정동코드'].str.strip()
    p['생활인구합계'] = pd.to_numeric(p['생활인구합계'], errors='coerce')
    p['시'] = p['시간'].astype(int)
    p = p[p['시'].isin(NIGHT)]
    p['날'] = pd.to_datetime(p['일자'], format='%Y%m%d')
    p['밤'] = p['날'] - pd.to_timedelta((p['시'] < 6).astype(int), unit='D')
    p = p[p['밤'].isin(nights)]
    pk = p.groupby('행정동코드')['생활인구합계'].sum() / (nN * len(NIGHT))
    L.append('\n## 번화가 묶음별 밤 외국인 비율(내국인 생활인구 + 단기체류 외국인 중)\n')
    L.append('| 번화가 | 외국인 | 내국인 | 외국인 비율 |')
    L.append('|---|---|---|---|')
    rows = []
    for g, v in d['org'].items():
        fo = byd.reindex(v['codes']).fillna(0).sum(); ko = pk.reindex(v['codes']).fillna(0).sum()
        rows.append((g, fo, ko, fo / (fo + ko) * 100))
    for g, fo, ko, r in sorted(rows, key=lambda x: -x[3]):
        L.append(f'| {g} | {fo:,.0f}명 | {ko:,.0f}명 | {r:.1f}% |')
    allk = pk.sum()
    L.append(f'\n- 서울 전체 밤 외국인 비율 {tot/(tot+allk)*100:.1f}%')
open(OUT, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L))
