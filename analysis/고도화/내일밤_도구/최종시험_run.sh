# 최종 시험 한 번 열기(결과15 「결정」을 적은 뒤, 03시 30분에만 돌림), 단계마다 steps.txt에 시각을 적음
cd "$(git rev-parse --show-toplevel)"
H=$S/hi47
S=$S
F=$H/dk/fin
P="python3 -I -u -W ignore analysis/고도화/내일밤47.py $H/cache.pkl $S/wx/weather_yr_1130.json"
st(){ echo "$(TZ=Asia/Seoul date +%H:%M:%S) $1" >> $F/steps.txt; }
LIVE_LAST=${LIVE_LAST:-2026-12-08}; GOT=${GOT:-2026-12-14}; UPD=${UPD:-2026.12.14}
st "시작 k1·k2·k3 최종"
FINAL_TEST=open_stage2 OMP_NUM_THREADS=2 $P $F 1:base+clean+lvl+cal2+evt2:num 1:base+clean+lvl+cal2+evt2:num:msl100,l2x1 2:base+clean+lvl+cal2+evt:num:nowx 3:base+clean+lvl+cal2+evt:num:msl100,l2x1 > $F/log.txt 2>&1
st "끝 k1·k2·k3 최종($?)"
K1A=$F/최종_pred_1_base-clean-lvl-cal2-evt2_num.pkl; K1B=$F/최종_pred_1_base-clean-lvl-cal2-evt2_num_msl100-l2x1.pkl; K1=$F/최종_pred_1_섞기.pkl
python3 -I $H/dk/ensfin.py $K1 $K1A $K1B > $F/ens.txt 2>&1; st "끝 k1 섞기($?)"
 K2=$F/최종_pred_2_base-clean-lvl-cal2-evt_num_nowx.pkl; K3=$F/최종_pred_3_base-clean-lvl-cal2-evt_num_msl100-l2x1.pkl
FINAL_TEST=open_stage2 python3 -I -W ignore analysis/고도화/내일밤채점47.py $H/dk/sc/fin123.json k1=$K1 k2=$K2 k3=$K3 --c:k1=0.98 --c:k2=0.98 --c:k3=0.98 > $F/score123.txt 2>&1
FINAL_TEST=open_stage2 python3 -I -W ignore analysis/고도화/내일밤채점47.py $H/dk/sc/fin_k1parts.json k1섞기=$K1 k1기본=$K1A k1규제=$K1B --c:k1섞기=0.98 --c:k1기본=0.98 --c:k1규제=0.98 > $F/score_k1parts.txt 2>&1
st "끝 채점 k1·k2·k3($?)"
FINAL_TEST=open_stage2 python3 -I analysis/고도화/내일밤_서비스.py $H/dk/결정.json analysis/고도화/내일밤_시연.json $H/dk k1=$K1 k2=$K2 k3=$K3 > $F/svc.txt 2>&1
st "끝 서비스 파일($?)"
LIVE_CUBE=$H/dk/cubes47_live.npz LIVE_LAST=$LIVE_LAST LIVE_TARGETS=2026-12-15:2026-12-21 OMP_NUM_THREADS=2 $P $H/dk/live base+clean+lvl+cal2+evt:num:nowx > $H/dk/live/pred_log.txt 2>&1
st "끝 실시간 예보($?) LIVE_LAST=$LIVE_LAST"
python3 -I analysis/고도화/내일밤_실시간.py 정리 $H/dk/live/live_pred.pkl $H/dk/결정.json analysis/고도화/내일밤_실시간.json $GOT $UPD > $F/live_tidy.txt 2>&1
st "끝 실시간 정리($?)"
FINAL_TEST=open_stage2 OMP_NUM_THREADS=2 $P $F 6:base+clean+lvl+cal2+evt:num 0:base+flow+shape+clean+lvl+cal2+yoy:chg > $F/log2.txt 2>&1
st "끝 k6·k0 최종($?)"
FINAL_TEST=open_stage2 python3 -I -W ignore analysis/고도화/내일밤채점47.py $H/dk/sc/fin.json k0=$F/최종_pred_0_base-flow-shape-clean-lvl-cal2-yoy_chg.pkl k1=$K1 k2=$K2 k3=$K3 k6=$F/최종_pred_6_base-clean-lvl-cal2-evt_num.pkl --c:k0=0.99 --c:k1=0.98 --c:k2=0.98 --c:k3=0.98 --c:k6=0.97 > $F/score.txt 2>&1
st "끝 채점 전부($?)"
python3 -I $H/dk/fintab.py $H/dk/sc/fin.json > $F/tab_sum.md 2>&1; python3 -I $H/dk/mdtab.py $H/dk/sc/fin.json > $F/tab_full.md 2>&1
st "끝 표"
