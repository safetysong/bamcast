#!/bin/bash
# 세 번째 바퀴: 하나씩, 끊기면 끝까지 받힌 달만 건져 둠
S=$S
OUT=$S/pop_old; LOG=$OUT/log.txt; n=$1; k=0
[ -e "$OUT/done_$n" ] && exit 0
for t in $(seq 1 40); do
  if curl -sS --max-time 3000 -D $OUT/zip/$n.h -o $OUT/zip/$n.part --form-string infId=OA-14991 --form-string seqNo= --form-string seq=$n --form-string infSeq=3 'https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false' 2>>$OUT/zip/$n.err \
     && python3 -I -c "import zipfile,sys;sys.exit(0 if zipfile.ZipFile(sys.argv[1]).testzip() is None else 1)" $OUT/zip/$n.part 2>>$OUT/zip/$n.err; then
    mv $OUT/zip/$n.part $OUT/zip/$n.zip; touch $OUT/done_$n; echo "$n 끝 $(TZ=Asia/Seoul date +%H:%M) $(stat -c %s $OUT/zip/$n.zip)" >>$LOG; exit 0
  fi
  k=$((k+1)); python3 -I $S/nscripts/salvage.py $OUT/zip/$n.part $OUT/zip/s${n}_$k.zip $OUT/out/달 >>$LOG 2>&1
  echo "$n 세번째 다시 $t $(TZ=Asia/Seoul date +%H:%M) $(stat -c %s $OUT/zip/$n.part)" >>$LOG; sleep 20
done
echo "$n 실패3" >>$LOG
