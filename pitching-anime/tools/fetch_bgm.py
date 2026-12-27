"""下載 assets/bgm/tracks.json 列出的配樂（檔案不放在 repo 裡），並核對 SHA-256。
用法（在 pitching-anime/ 底下）：python3 tools/fetch_bgm.py"""
import hashlib, json, os, subprocess, sys
D = 'assets/bgm'
for t in json.load(open(f'{D}/tracks.json', encoding='utf-8')):
    out = f"{D}/{t['file']}"
    ok = os.path.exists(out) and hashlib.sha256(open(out, 'rb').read()).hexdigest() == t['sha256']
    for url in ([] if ok else [t['mirror'], t['source']]):
        subprocess.run(['curl', '-sL', '--fail', '-o', out, url])
        ok = os.path.exists(out) and hashlib.sha256(open(out, 'rb').read()).hexdigest() == t['sha256']
        if ok: break
    print(('ok      ' if ok else 'MISSING ') + t['file'], '—', t['attribution'])
    if not ok: sys.exitcode = 1
