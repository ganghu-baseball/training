# 投球原理動畫（動漫風・全五集）

用 Three.js 即時算圖做的教學動畫。主角投手以港湖 3D 人物模組的骨架模型（`assets/body.glb`）為基底，換上自製的身體曲面、動漫風著色與描邊、港湖球衣、手套與握球。

| 集數 | 分類 | 主題 |
|---|---|---|
| EP1 | 入門 | 投球是一場接力賽 |
| EP2 | 入門 | 怎麼練才學得快・保護手臂的好習慣 |
| EP3 | 進階 | 下半身：後腳蓄力・跨步・前腳煞車 |
| EP4 | 進階 | 上半身：骨盆帶動胸口・手臂出手・收尾減速 |
| EP5 | 訓練 | 髖關節・藥球・水袋・怎麼判斷進步 |

## 資料夾

- `engine/`：引擎。`hero.js`（蒙皮角色與骨架重定向）、`shape.js`（身體曲面）、`toon.js`（著色與描邊）、`head.js`（頭、臉、球帽）、`rig.js`（骨架解算）、`motions.js`／`drills.js`／`hipdrills.js`（投球與訓練動作）、`world.js`（球場）、`kit.js`（場景元件：鏡頭、時間、畫面標示）。
- `tools/`：語音、時間軸、混音、算圖、輸出。
- `ep1/`…`ep5/`：各集的工作資料夾。`content/`（旁白腳本與場景，不放進 repo）、`build/`、成品輸出到 `成品/`。

## 重做一集（在該集資料夾裡執行）

```bash
node tools/dump_script.mjs > build/script.json
python3 tools/tts.py build/script.json build/audio      # 旁白語音（離線）
node tools/build_timeline.mjs                            # 時間軸與字幕
python3 tools/asr_check.py                               # 發音檢查
node tools/collect_events.mjs && python3 tools/mix_audio.py   # 音效與混音
node tools/render.mjs --out build/master.mp4 --chunk 30 --workers 4 --preset medium --crf 19
python3 tools/finalize_ep.py                             # 有旁白版、無旁白版、720p、字幕、旁白稿、影片說明
```

預覽畫面：`node tools/stills.mjs out.jpg "場景id@L1+2,…" 4 480`；還沒配音時先跑 `node tools/fake_timeline.mjs`。
需要的套件與語音模型見 `../pitching-animation/README.md`。
