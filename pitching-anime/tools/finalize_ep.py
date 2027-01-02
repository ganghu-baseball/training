"""單集成品輸出：1080p（HEVC，單檔 < 29.4 MB，方便傳送）有旁白版、無旁白版，高畫質上傳版（H.264，原始畫質），另附 720p H.264 相容版、字幕、旁白稿。
設定檔 content/finalize.json：{"file": "入門_EP1_投球是一場接力賽", "title": "投球原理 EP1｜投球是一場接力賽", "group": "01_入門", "chapters": [["sceneId", "章節名"], ...]}
先算圖：node tools/render.mjs --out build/master.mp4；混音：python3 tools/mix_audio.py；再執行：python3 tools/finalize_ep.py [--skip-720]"""
import subprocess, os, json, sys, shutil
FF = 'ffmpeg'
cfg = json.load(open('content/finalize.json', encoding='utf-8'))
tl = json.load(open('build/timeline.json', encoding='utf-8'))
script = json.load(open('build/script.json', encoding='utf-8'))
D = tl['duration']
scene = {s['id']: s for s in tl['scenes']}
out_dir = os.path.join('..', '成品', cfg['group'])
os.makedirs(out_dir, exist_ok=True)
NAME = cfg['file']
marks = sorted((scene[sid]['t0'] if scene[sid]['t0'] > 1 else 0.0, name) for sid, name in cfg['chapters'])
LIMIT = float(os.environ.get('EP_LIMIT_MB', 29.4)) * 1024 * 1024          # 一般版大小上限（MB）；寫實版畫面細節多，用 EP_LIMIT_MB=120 放寬

def run(args):
    print(' '.join(a for a in args[:10] if not a.startswith('/')), '...', flush=True)
    subprocess.run([FF, '-y', '-loglevel', 'error'] + args, check=True)

meta = 'build/chapters.ffmeta'
m = [';FFMETADATA1', f"title={cfg['title']}"]
for i, (a, n) in enumerate(marks):
    b = marks[i + 1][0] if i + 1 < len(marks) else D
    m += ['[CHAPTER]', 'TIMEBASE=1/1000', f'START={int(a * 1000)}', f'END={int(b * 1000)}', f'title={n}']
open(meta, 'w', encoding='utf-8').write('\n'.join(m) + '\n')

# 1) 畫面只壓一次（HEVC 1080p，單次編碼、固定平均位元率），再分別配上兩種聲音；超過大小上限就降一點位元率重壓
ABR_A = 96000
video = 'build/video_hevc.mp4'
def enc_hevc(k):
    vbr = int(LIMIT * 8 * k / D - ABR_A)
    x265 = f'log-level=error:keyint=150:min-keyint=30:bframes=4:rc-lookahead=30:aq-mode=3:vbv-maxrate={vbr * 4 // 1000}:vbv-bufsize={vbr * 8 // 1000}'
    run(['-i', 'build/master.mp4', '-an', '-c:v', 'libx265', '-preset', 'fast', '-b:v', str(vbr), '-pix_fmt', 'yuv420p', '-tag:v', 'hvc1', '-x265-params', x265, '-movflags', '+faststart', video])
    return os.path.getsize(video) + D * ABR_A / 8 * 1.03
if '--reuse-video' not in sys.argv or not os.path.exists(video):
    k = 0.955
    while enc_hevc(k) > LIMIT and k > 0.8: k -= 0.05
for audio, suffix in (('build/mix.wav', ''), ('build/music.wav', '_無旁白版')):
    out = f'{out_dir}/{NAME}{suffix}.mp4'
    run(['-i', video, '-i', audio, '-i', meta, '-map', '0:v', '-map', '1:a', '-map_metadata', '2', '-map_chapters', '2', '-c:v', 'copy', '-tag:v', 'hvc1', '-c:a', 'aac', '-b:a', str(ABR_A), '-shortest', '-movflags', '+faststart', out])
# 1b) 高畫質上傳版：直接用算圖的原始畫面（H.264 1080p，不再壓縮）配上旁白，給影音平台上傳用（檔案比較大）
if '--skip-hq' not in sys.argv:
    hq = 'build/master_hq.mp4' if os.path.exists('build/master_hq.mp4') else 'build/master.mp4'          # 寫實版原檔超過 600 MB，先壓成 master_hq.mp4 再用
    run(['-i', hq, '-i', 'build/mix.wav', '-i', meta, '-map', '0:v', '-map', '1:a', '-map_metadata', '2', '-map_chapters', '2', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', f'{out_dir}/{NAME}_高畫質上傳版.mp4'])
# 2) 720p H.264 相容版（有旁白）
if '--skip-720' not in sys.argv:
    out = f'{out_dir}/{NAME}_720p相容版.mp4'
    k = 0.955
    while True:
        v2 = int(LIMIT * 8 * k / D - ABR_A)
        run(['-i', 'build/master.mp4', '-i', 'build/mix.wav', '-i', meta, '-map', '0:v', '-map', '1:a', '-map_metadata', '2', '-map_chapters', '2', '-vf', 'scale=1280:720:flags=lanczos', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'medium',
             '-b:v', str(v2), '-maxrate', str(v2 * 4), '-bufsize', str(v2 * 8), '-c:a', 'aac', '-b:a', str(ABR_A), '-shortest', '-movflags', '+faststart', out])
        if os.path.getsize(out) <= LIMIT or k <= 0.8: break
        k -= 0.05
# 3) 字幕
fmt = lambda s: '%02d:%02d:%02d,%03d' % (int(s // 3600), int(s // 60) % 60, int(s) % 60, int(round((s - int(s)) * 1000)) % 1000)
open(f'{out_dir}/{NAME}_字幕.srt', 'w', encoding='utf-8').write('\n'.join(f"{i + 1}\n{fmt(s['t0'])} --> {fmt(s['t1'])}\n{s['text']}\n" for i, s in enumerate(tl['subtitles'])))
# 4) 旁白稿（含時間碼，自己配音時可以照著念）
mm = lambda s: '%d:%02d' % (int(s // 60), int(s) % 60)
doc = [f"# {cfg['title']}", '', f"片長 {mm(D)}｜旁白稿（時間碼是每一句開始的時間）", '']
chap = {sid: name for sid, name in cfg['chapters']}
for sc in script:
    s = scene[sc['id']]
    if sc['id'] in chap: doc += ['', f"## {chap[sc['id']]}（{mm(s['t0'])}）", '']
    for ln, tl_ln in zip(sc['lines'], s['lines']): doc.append(f"- `{mm(tl_ln['t0'])}` {ln['t']}")
open(f'{out_dir}/{NAME}_旁白稿.md', 'w', encoding='utf-8').write('\n'.join(doc) + '\n')
# 5) 影片說明：貼到平台或部落格用（簡介、章節時間、本集重點）
hh = lambda s: '%02d:%02d' % (int(s // 60), int(s) % 60)
desc = [cfg['title'], '', cfg.get('desc', ''), '', '【章節】'] + [f"{hh(a)} {n}" for a, n in marks]
recap = next((sc for sc in script if sc['id'] == 'recap'), None)
if recap: desc += ['', '【本集重點】'] + [f"・{ln['t'].split('，', 1)[1] if ln['t'][:2] in ('第一', '第二', '第三', '第四', '第五') else ln['t']}" for ln in recap['lines'][1:]]
desc += ['', cfg.get('series', '')]
# 配樂是 CC BY 授權，公開影片時說明欄一定要留著這幾行
if os.path.exists('assets/bgm/tracks.json') and all(os.path.exists('assets/bgm/' + t['file']) for t in json.load(open('assets/bgm/tracks.json', encoding='utf-8'))):
    desc += ['', '【背景音樂】'] + [t['attribution'] for t in json.load(open('assets/bgm/tracks.json', encoding='utf-8'))]
# 3D 素材：finalize.json 有寫 "materials" 就用它（新的 Blender 版全是 CC0 或自製）；沒寫就是舊網頁引擎，球鞋模型是 CC BY，一定要標示
desc += ['', '【3D 素材】'] + cfg.get('materials', ['球鞋模型改自 "MaterialsVariantsShoe" © 2021 Shopify (Khronos glTF Sample Assets) — Licensed under Creative Commons: By Attribution 4.0 — https://creativecommons.org/licenses/by/4.0/'])
open(f'{out_dir}/{NAME}_影片說明.txt', 'w', encoding='utf-8').write('\n'.join(desc).strip() + '\n')
for f in sorted(os.listdir(out_dir)):
    if f.startswith(NAME): print(f, round(os.path.getsize(f'{out_dir}/{f}') / 1e6, 2), 'MB')
