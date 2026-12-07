# 번화가 밤 소음은 인파와 함께 오르내리나(소음 위험 예보의 근거)
# 자료: S-DoT 환경정보 OA-15969 주별 csv(2026.11.02~11.29, 소음 평균 dB), 행정동 생활인구 OA-23016 2026년 11월
# 밤 21시~새벽 3시, 번화가 19개 동 안 센서, 동·날짜·시각마다 센서 소음 평균을 인구와 맞춤
# 실행: python3 -I analysis/소음과인파.py <S-DoT csv 폴더> <OA-23016 202611 zip> service/public/data.json <출력 md>
import sys, glob, zipfile, json, re
import pandas as pd
SD, PZ, DJ, OUT = sys.argv[1:5]
d = json.load(open(DJ, encoding='utf-8'))
code2org = {c: k for k, v in d['org'].items() for c in v['codes']}
# S-DoT 영문 동 이름 → 행정동 코드(번화가 19개 동)
EN = {'Jamsil3(sam)-dong': '11710680', 'Jamsil2(i)-dong': '11710670', 'Yeoksam1(il)-dong': '11680640', 'Seocho2(i)-dong': '11650520',
      'Seocho4(sa)-dong': '11650531', 'Sinllim-dong': '11620695', 'Seowon-dong': '11620645', 'Jong-ro1(il).2(i).3(sam': '11110615',
      'Eulji-ro-dong': '11140605', 'Gwanghui-dong': '11140590', 'Sadang1(il)-dong': '11590620', 'Itaewon1(il)-dong': '11170650',
      'Seongsu1ga2(i)-dong': '11200660', 'Seongsu2ga1(il)-dong': '11200670', 'Seongsu2ga3(sam)-dong': '11200690',
      'Sinchon-dong': '11410585', 'Hwayang-dong': '11215710', 'Seogyo-dong': '11440660', 'Hapjeong-dong': '11440680'}
GU = {'11410585': 'Seodaemun-gu'}  # 신촌동은 서대문구만(다른 구에 같은 이름 없음 확인용)
NIGHT = [21, 22, 23, 0, 1, 2]
rows = []
for f in sorted(glob.glob(SD + '/*.csv')):
    for ln in open(f, 'rb').read().decode('cp949', 'replace').splitlines()[1:]:
        r = ln.replace('"', '').split(',')
        if len(r) < 27 or r[5] not in EN: continue
        try: db = float(r[25])
        except ValueError: continue
        rows.append((r[1], r[2], r[3], EN[r[5]], db))
s = pd.DataFrame(rows, columns=['센서', '때', '자리', '동', 'dB'])
s['때'] = pd.to_datetime(s['때'], format='%Y-%m-%d_%H:%M:%S')
s['날'] = s['때'].dt.normalize(); s['시'] = s['때'].dt.hour
s = s[s['시'].isin(NIGHT)]
s = s[(s['dB'] > 20) & (s['dB'] < 120)]
ns = s.groupby(['동', '날', '시'], as_index=False)['dB'].mean()
# 생활인구
z = zipfile.ZipFile(PZ); parts = []
for n in z.namelist():
    L = z.read(n).decode('cp949').splitlines()
    rr = [re.split('[;,]', ln.replace('"', ''))[:4] for ln in L[1:] if ln.strip()]
    p = pd.DataFrame(rr, columns=['일자', '시간', '동', '인구']); p['동'] = p['동'].str.strip()
    parts.append(p[p['동'].isin(EN.values())])
p = pd.concat(parts)
p['날'] = pd.to_datetime(p['일자'], format='%Y%m%d'); p['시'] = p['시간'].astype(int); p['인구'] = pd.to_numeric(p['인구'])
m = ns.merge(p[['동', '날', '시', '인구']], on=['동', '날', '시'])
m['밤'] = m['날'] - pd.to_timedelta((m['시'] < 6).astype(int), unit='D')
m['금토'] = m['밤'].dt.dayofweek.isin([4, 5])
L = [f"# 번화가 밤 소음과 인파 (S-DoT 소음 + 생활인구, {m['날'].min():%m/%d}~{m['날'].max():%m/%d}, 21시~새벽 3시)\n"]
L.append(f"- 맞춘 칸: {len(m):,}칸(동·날짜·시각), 센서 있는 번화가 동 {m['동'].nunique()}곳, 센서 {s['센서'].nunique()}대")
# 동마다 상관(인구가 많을수록 시끄러운가)
cs = m.groupby('동').apply(lambda g: g['dB'].corr(g['인구'], method='spearman'), include_groups=False).dropna()
L.append(f"- 동마다 밤 인구와 소음의 순위 상관(스피어만) 가운데값 {cs.median():.2f}, 양(+)인 동 {(cs > 0).sum()}/{len(cs)}곳")
# 시각 효과를 뺀 값: 같은 동·같은 시각끼리 밤마다 비교(인구가 많은 밤에 더 시끄러운가)
ch = m.groupby(['동', '시']).apply(lambda g: g['dB'].corr(g['인구'], method='spearman') if len(g) >= 10 else float('nan'), include_groups=False).dropna()
L.append(f"- 같은 동·같은 시각끼리 밤마다 비교한 순위 상관 가운데값 {ch.median():.2f}, 양(+)인 칸 {(ch > 0).sum()}/{len(ch)}개(시각에 따라 함께 줄어드는 효과를 뺀 값)")
# 동마다 인구 상위 4분의 1 칸 대 하위 4분의 1 칸 소음 차이
def gap(g):
    hi = g['인구'] >= g['인구'].quantile(0.75); lo = g['인구'] <= g['인구'].quantile(0.25)
    return g.loc[hi, 'dB'].mean() - g.loc[lo, 'dB'].mean()
gp = m.groupby('동').apply(gap, include_groups=False).dropna()
L.append(f"- 같은 동에서 인구가 가장 많은 칸(상위 4분의 1)은 가장 적은 칸(하위 4분의 1)보다 소음 평균 {gp.mean():.1f}dB 높음(동 평균)")
# 금·토 23~2시 대 일~목 같은 시각
w = m[m['시'].isin([23, 0, 1, 2])]
ft = w.groupby(['동', '금토'])['dB'].mean().unstack()
L.append(f"- 23시~새벽 3시 소음: 금·토 밤이 일~목 밤보다 동 평균 {(ft[True] - ft[False]).mean():.1f}dB 높음, 인구는 {((w[w['금토']].groupby('동')['인구'].mean() / w[~w['금토']].groupby('동')['인구'].mean()).mean() - 1) * 100:.0f}% 많음")
nm = {c: d['dongs'][c]['n'] for c in EN.values()}
L.append('\n| 동 | 번화가 | 순위 상관 | 붐빈 칸 - 한산한 칸 | 금·토 - 일~목(23~3시) |')
L.append('|---|---|---|---|---|')
for c in cs.sort_values(ascending=False).index:
    L.append(f"| {nm[c]} | {code2org[c]} | {cs[c]:.2f} | {gp.get(c, float('nan')):+.1f}dB | {(ft.loc[c, True] - ft.loc[c, False]):+.1f}dB |")
L.append('\n- 주의: 센서는 동 안 한두 곳(주거지·큰길 등)이라 그 동 전체 소음이 아님, 한 달 자료라 결과는 시험값')
open(OUT, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L))
