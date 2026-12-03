#!/usr/bin/env python3
"""카드 파티! 웹 앱(아이폰·안드로이드 홈 화면 설치) 배포 폴더 만들기.

dist/index.html(단일 파일)을 받아서 GitHub Pages에 그대로 올릴 수 있는 폴더를 만든다.
  index.html  manifest.webmanifest  sw.js  icons/*.png  .nojekyll
"""
import hashlib, io, json, os, shutil, sys

sys.path.insert(0, '/home/claude/tools/apk')
from apkgen import background, foreground, legacy_icon  # 안드로이드 아이콘과 같은 그림

SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/build/dist/index.html'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/build/web'
VERSION = '1.4'
COLOR = '#138570'

PWA_HEAD = '''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="카드 파티!">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="description" content="AI·친구와 함께하는 트럼프 카드 게임 6종 — 하이로우, 도둑잡기, 원카드, 블랙잭, 인디언 포커, 홀덤">'''

SW = r'''/* 카드 파티! 오프라인 캐시 — 먼저 캐시로 바로 띄우고, 뒤에서 새 버전을 받아 둔다 */
const CACHE = 'cardparty-__HASH__';
const CORE = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
const clean = r => r.redirected ? r.blob().then(b => new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers })) : r;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(CORE.map(u => fetch(new Request(u, { cache: 'reload' })).then(clean).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('cardparty-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // 온라인 중계 서버 등은 건드리지 않음
  const nav = req.mode === 'navigate';
  const key = nav ? './' : req;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(req).then(clean).then(r => {
      const html = (r.headers.get('content-type') || '').includes('text/html');
      if (r.ok && (!nav || html)) c.put(key, r.clone());
      return r;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || Response.error();
  }));
});
'''


def png(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()


def square_icon(S):
    """아이폰용: 모서리는 iOS가 둥글게 깎으므로 꽉 찬 정사각형(투명 없음)."""
    big = 512; base = background(big)
    fg = foreground(int(big * 108 / 86))
    base.alpha_composite(fg.crop(((fg.width - big) // 2, (fg.height - big) // 2, (fg.width + big) // 2, (fg.height + big) // 2)))
    return base.convert('RGB').resize((S, S), 3)


def maskable(S):
    """안드로이드 maskable: 그림은 가운데 안전 영역 안, 배경은 가장자리까지."""
    im = background(S); im.alpha_composite(foreground(S)); return im.convert('RGB')


def main():
    html = open(SRC, encoding='utf-8').read()
    assert '<!--PWA-->' in html, 'index.html에 <!--PWA--> 자리가 없음'
    html = html.replace('<!--PWA-->', PWA_HEAD)
    if os.path.isdir(OUT):
        for n in os.listdir(OUT):
            if n == '.git': continue
            p = os.path.join(OUT, n); shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
    os.makedirs(os.path.join(OUT, 'icons'), exist_ok=True)

    icons = {'apple-touch-icon.png': png(square_icon(180)), 'icon-192.png': png(legacy_icon(192)),
             'icon-512.png': png(legacy_icon(512)), 'maskable-512.png': png(maskable(512))}
    for n, b in icons.items():
        open(os.path.join(OUT, 'icons', n), 'wb').write(b)

    manifest = {
        'id': './', 'name': '카드 파티!', 'short_name': '카드 파티', 'lang': 'ko', 'dir': 'ltr',
        'description': 'AI·친구와 함께하는 트럼프 카드 게임 6종',
        'start_url': './', 'scope': './',
        'display': 'standalone', 'display_override': ['fullscreen', 'standalone'],
        'orientation': 'landscape', 'background_color': COLOR, 'theme_color': COLOR,
        'categories': ['games'],
        'icons': [
            {'src': 'icons/icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
            {'src': 'icons/icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
            {'src': 'icons/maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
        ],
    }
    open(os.path.join(OUT, 'manifest.webmanifest'), 'w', encoding='utf-8').write(json.dumps(manifest, ensure_ascii=False, indent=1))
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)

    h = hashlib.sha256(html.encode() + b''.join(icons.values())).hexdigest()[:10]
    open(os.path.join(OUT, 'sw.js'), 'w', encoding='utf-8').write(SW.replace('__HASH__', f'{VERSION}-{h}'))
    open(os.path.join(OUT, '.nojekyll'), 'w').close()
    open(os.path.join(OUT, 'README.md'), 'w', encoding='utf-8').write(
        '# 카드 파티!\n\nAI·친구와 함께하는 트럼프 카드 게임 6종 (하이로우 · 도둑잡기 · 원카드 · 블랙잭 · 인디언 포커 · 홀덤).\n\n'
        '- 플레이: https://kjaewonu0-a11y.github.io/cardparty/\n'
        '- 아이폰: Safari에서 열고 `···` → 공유 → 홈 화면에 추가 (웹 앱으로 열기 켜기)\n'
        '- 안드로이드: Chrome 메뉴 → 홈 화면에 추가 / 앱 설치\n\n'
        '에셋: Microsoft Fluent Emoji 3D (MIT), 주아체 Jua (SIL OFL)\n')
    tot = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) if '.git' not in dp for f in fs)
    print(f'web → {OUT}  ({tot // 1024} KB, cache {VERSION}-{h})')


if __name__ == '__main__':
    main()
