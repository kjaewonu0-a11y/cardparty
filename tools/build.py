#!/usr/bin/env python3
"""카드 파티! 단일 HTML 빌드: 이모지 이미지·폰트를 인라인으로 넣어 오프라인 동작."""
import base64, io, os, re, subprocess, sys, json, tempfile
from PIL import Image

SRC = '/home/claude/build/src'
EMO = '/home/claude/dl/npm/lobehub-fluent-emoji-3d-1.1.0/package/assets'
FONT = '/home/claude/build/assets/Jua-Regular.ttf'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/build/dist/index.html'
ORDER = ['engine.js', 'games1.js', 'games2.js', 'dxm.js', 'games3.js', 'data.js', 'net.js', 'app.js']
EXTRA = ['2753', '1f60e', '1f921', '1f482', '1f478', '1f934', '1fa99', '1f3c6', '1f62d', '1f642', '1f911', '1f4b8', '1f6aa', '1f44b']

js = '\n'.join(open(os.path.join(SRC, f), encoding='utf-8').read() for f in ORDER)
css = open(os.path.join(SRC, 'style.css'), encoding='utf-8').read()
html = open(os.path.join(SRC, 'index.html'), encoding='utf-8').read()

# 1) 이모지 수집
names = set(os.listdir(EMO))
codes = set(re.findall(r"'([0-9a-f]{4,5}(?:-[0-9a-f]{4,5})*)'", js)) | set(EXTRA)
img, missing = {}, []
for c in sorted(codes):
    cands = [c + '.webp', c.replace('-fe0f', '') + '.webp', c + '-fe0f.webp']
    f = next((x for x in cands if x in names), None)
    if not f:
        if re.fullmatch(r'[0-9]+', c) or not re.search(r'[0-9]', c):
            continue  # 숫자/단어 — 이모지 아님
        missing.append(c); continue
    im = Image.open(os.path.join(EMO, f)).convert('RGBA').resize((128, 128), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=82, method=6)
    img[c] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
print(f'emoji: {len(img)} embedded, missing: {missing}')

# 2) 폰트 서브셋 (앱에 쓰인 글자만)
chars = set(js + css + html)
chars |= set(''.join(chr(i) for i in range(32, 127)))
chars |= set('가나다라마바사아자차카타파하·…★☆●○♠♥♦♣↻↺▲▼▶✓−≫')
with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as t:
    t.write(''.join(sorted(ch for ch in chars if ord(ch) >= 32)))
woff = '/tmp/jua-sub.woff2'
subprocess.run(['pyftsubset', FONT, f'--text-file={t.name}', '--flavor=woff2', f'--output-file={woff}', '--layout-features=*'], check=True)
font_b64 = base64.b64encode(open(woff, 'rb').read()).decode()
print(f'font subset: {os.path.getsize(woff)//1024} KB')

# 3) 아이콘
icon = img.get('1f0cf', '')

assets = 'const IMG=' + json.dumps(img, separators=(',', ':')) + ';\n'
out = html.replace('/*STYLE*/', css).replace('/*FONT*/', font_b64).replace('/*ICON*/', icon).replace('/*SCRIPT*/', assets + js)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'w', encoding='utf-8').write(out)
print(f'wrote {OUT} ({os.path.getsize(OUT)//1024} KB)')
if missing:
    sys.exit(2)
