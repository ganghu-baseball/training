# 投球原理動畫（球場寫實版・全五集＋動作示範篇）

用 Three.js 即時算圖做的教學動畫。人物用開放授權的人體模型（`assets/human/`，出處見該資料夾的 `LICENSE.md`），骨架解算、球衣、捕手護具、手套、球棒、球與球場都是自己做的；球場的看台、天空、草皮與紅土來自 CC0 實拍素材。

| 集數 | 分類 | 主題 |
|---|---|---|
| EP0 | 動作示範 | 超慢動作看懂投手、捕手、打者、內野、外野 |
| EP1 | 入門 | 投球是一場接力賽 |
| EP2 | 入門 | 怎麼練才學得快・保護手臂的好習慣 |
| EP3 | 進階 | 下半身：後腳蓄力・跨步・前腳煞車 |
| EP4 | 進階 | 上半身：骨盆帶動胸口・手臂出手・收尾減速 |
| EP5 | 訓練 | 髖關節・藥球・水袋・怎麼判斷進步 |

## 資料夾

- `engine/`：引擎。`hero.js`（人體模型、球衣、護具）、`rig.js`（骨架解算）、`motions.js`／`drills.js`／`hipdrills.js`（投球與訓練動作）、`play.js`（捕手、打者、內外野手的動作）、`cast.js`（各守備位置的球員）、`props.js`／`shade.js`／`fx3d.js`（球具、材質、塵土）、`world.js`／`stadium.js`（球場）、`kit.js`（場景元件：鏡頭、時間、畫面標示）。
- `tools/`：語音、時間軸、混音、算圖、輸出。
- `ep0/`…`ep5/`：各集的工作資料夾。`content/`（旁白腳本與場景，不放進 repo）、`build/`、成品輸出到 `成品/`。

手套模型不放在 repo 裡：第一次使用先跑 `python3 tools/build_glove.py`（約 13 秒，需要 `scikit-image`、`fast-simplification`），產生 `assets/glove/`。
檢查工具：`node tools/mech_check.mjs '{}'` 量投球機制（分離、前壓、手臂時機…）；`node tools/glove_shots.mjs` 拍手套近照。改過動作之後要重算布料（`tools/cloth/bake.py`）。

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
