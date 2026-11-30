#!/usr/bin/env bash
set -u
T="https://upload.wikimedia.org/wikipedia/commons/transcoded"
mkdir -p public/videos

fetch() { # $1 = url, $2 = output
  for attempt in 1 2 3 4; do
    code=$(curl -sL -o "$2" -w '%{http_code}' "$1")
    size=$(wc -c < "$2" 2>/dev/null | tr -d ' ')
    if [ "$code" = "200" ] && [ "$size" -gt 100000 ]; then
      echo "ok $2 $size bytes"
      return 0
    fi
    echo "retry $2 http=$code size=$size"
    rm -f "$2"
    sleep 8
  done
  echo "FAILED $2"
}

fetch "$T/f/f7/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_1_batsman_clean_bowled_out.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_1_batsman_clean_bowled_out.webm.480p.vp9.webm" public/videos/bowled.webm
sleep 4
fetch "$T/f/f7/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_1_batsman_clean_bowled_out.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_1_batsman_clean_bowled_out.webm.360p.mpeg4.mov" public/videos/bowled.mov
sleep 4
fetch "$T/8/81/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_2_batsman_hits_cover_drives.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_2_batsman_hits_cover_drives.webm.480p.vp9.webm" public/videos/cover-drives.webm
sleep 4
fetch "$T/8/81/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_2_batsman_hits_cover_drives.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_2_batsman_hits_cover_drives.webm.360p.mpeg4.mov" public/videos/cover-drives.mov
sleep 4
fetch "$T/0/00/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_4_bowler_hit_for_six.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_4_bowler_hit_for_six.webm.480p.vp9.webm" public/videos/six.webm
sleep 4
fetch "$T/0/00/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_4_bowler_hit_for_six.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_4_bowler_hit_for_six.webm.360p.mpeg4.mov" public/videos/six.mov
sleep 4
fetch "$T/9/9b/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_6_full_toss_beamer_hit_to_on_side_for_run.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_6_full_toss_beamer_hit_to_on_side_for_run.webm.480p.vp9.webm" public/videos/beamer.webm
sleep 4
fetch "$T/9/9b/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_6_full_toss_beamer_hit_to_on_side_for_run.webm/Aythorpe_Roding_CC_v_Terling_CC%2C_Essex%2C_England_Video_6_full_toss_beamer_hit_to_on_side_for_run.webm.360p.mpeg4.mov" public/videos/beamer.mov

echo '--- files ---'
ls -l public/videos
