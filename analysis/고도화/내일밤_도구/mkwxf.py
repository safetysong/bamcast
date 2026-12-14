# 날씨 예보판 만들기: 관측 날씨 파일과 같은 모양, 2023-11-01부터는 Open-Meteo Previous Runs(인증키 없음)의 N일 전 예보로 바꿈(그 전은 관측 그대로, 배움에만 쓰임)
import json, sys, numpy as np, pandas as pd
OBS, D = sys.argv[1], sys.argv[2]
o = json.load(open(OBS)); h = o['hourly']
T = pd.to_datetime(h['time'])
obs = pd.DataFrame({'p': h['precipitation'], 't': h['temperature_2m']}, index=T).astype(float)
src = {1: 'prev.json', 2: 'prev.json', 3: 'prev.json', 4: 'prev4.json'}
for N in (1, 2, 3, 4):
    f = json.load(open(f'{D}/{src[N]}'))['hourly']; ft = pd.to_datetime(f['time'])
    fc = pd.DataFrame({'p': f[f'precipitation_previous_day{N}'], 't': f[f'temperature_2m_previous_day{N}']}, index=ft).astype(float).reindex(T)
    new = obs.copy(); m = T >= pd.Timestamp('2023-11-01')
    new.loc[m, 'p'] = fc.loc[m, 'p']; new.loc[m, 't'] = fc.loc[m, 't']
    night = m & ((T.hour >= 19) | (T.hour <= 3)) & (T < pd.Timestamp('2025-12-01'))
    a, b = obs.loc[night], new.loc[night]; ok = b['p'].notna() & b['t'].notna()
    print(N, '일 전 예보: 밤 시각 관측과 상관 기온 %.3f 비 %.3f, 비 온 시각 맞춤(0.1mm 넘음) %.1f%%, 빈칸 %d' % (
        np.corrcoef(a.loc[ok, 't'], b.loc[ok, 't'])[0, 1], np.corrcoef(a.loc[ok, 'p'], b.loc[ok, 'p'])[0, 1],
        100 * ((a.loc[ok, 'p'] > 0.1) == (b.loc[ok, 'p'] > 0.1)).mean(), int((~ok).sum())))
    out = dict(o); out['hourly'] = {'time': h['time'], 'precipitation': [None if not np.isfinite(x) else float(x) for x in new['p']],
                                    'temperature_2m': [None if not np.isfinite(x) else float(x) for x in new['t']]}
    out['메모'] = f'2023-11-01부터 Open-Meteo Previous Runs API의 {N}일 전 예보(previous_day{N}, 37.55,127.0 격자), 그 전은 관측 그대로'
    json.dump(out, open(f'{sys.argv[3]}/weather_prev{N}.json', 'w'))
