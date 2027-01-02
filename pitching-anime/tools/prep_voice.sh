#!/bin/bash
# 等某一集的本人聲音旁白（build/audio_me）全部完成 → 換上去、重排時間軸、檢查發音、混音 → 標記 READY（queue.sh 看到就開始算圖）
# 用法：bash tools/prep_voice.sh ep2 ep3 ...
cd "$(dirname "$0")/.."
for ep in "$@"; do
  cd "$ep"
  need=$(python3 -c "import json;print(sum(len(s['lines']) for s in json.load(open('build/script.json'))))")
  while :; do
    have=$(python3 -c "import json,os;p='build/audio_me/tts.json';print(sum(len(v) for v in json.load(open(p)).values()) if os.path.exists(p) else 0)" 2>/dev/null || echo 0)
    [ "$have" = "$need" ] && break
    sleep 30
  done
  sleep 8
  rm -f build/READY build/DONE
  [ -d build/audio_kokoro ] || mv build/audio build/audio_kokoro
  rm -rf build/audio && mv build/audio_me build/audio
  node tools/build_timeline.mjs > build/prep.log 2>&1
  python3 tools/asr_check.py 2>&1 | grep -v "offline-stream\|sample_rate\|features.cc\|^$" >> build/prep.log
  node tools/collect_events.mjs >> build/prep.log 2>&1 && python3 tools/mix_audio.py >> build/prep.log 2>&1
  rm -rf build/chunks_master build/master.mp4
  touch build/READY
  echo "[$(date +%H:%M)] ready $ep ($need lines)"
  cd ..
done
