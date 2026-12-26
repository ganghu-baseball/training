#!/bin/bash
# 依序算圖並輸出各集：某一集的 build/READY 出現（腳本、語音、混音都好了）才開始；算完自動跑 finalize_ep.py
# 用法：nohup bash tools/queue.sh ep1 ep2 ... > /tmp/queue.log 2>&1 &
cd "$(dirname "$0")/.."
for ep in "$@"; do
  while [ ! -f "$ep/build/READY" ]; do sleep 20; done
  # 這一集如果已經有算圖程序在跑（手動啟動的），等它結束
  while pgrep -f "render.mjs --out build/master.mp4" > /dev/null; do sleep 20; done
  cd "$ep"
  if [ ! -f build/master.mp4 ] || [ build/timeline.json -nt build/master.mp4 ]; then
    echo "[$(date +%H:%M)] render $ep"
    FFMPEG=$(command -v ffmpeg) node tools/render.mjs --out build/master.mp4 --chunk 30 --workers 4 --preset medium --crf 19 > build/render.log 2>&1 || echo "render failed $ep"
  fi
  echo "[$(date +%H:%M)] finalize $ep"
  python3 tools/finalize_ep.py > build/finalize.log 2>&1 && touch build/DONE || echo "finalize failed $ep"
  echo "[$(date +%H:%M)] done $ep"
  cd ..
done
