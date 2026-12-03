"""웹 앱(아이폰 홈 화면판) 검사: 오프라인 캐시 · 세로 안내 · 홈 화면 추가 안내 · 백업 코드 · 노치 여백 · 화면 크기."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

WEB = '/home/claude/build/web'
SHOTS = '/home/claude/build/shots/web'
os.makedirs(SHOTS, exist_ok=True)
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
results, errors = {}, []

http = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', WEB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
# 자체 서명 https (홈 화면 추가 안내는 https에서만 보임)
if not os.path.exists('/tmp/wcert.pem'):
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', '/tmp/wkey.pem', '-out', '/tmp/wcert.pem', '-days', '2', '-subj', '/CN=localhost'], check=True, capture_output=True)
https = subprocess.Popen([sys.executable, '-c', f'''
import http.server, ssl, functools
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory="{WEB}")
s = http.server.HTTPServer(("127.0.0.1", 8766), h)
c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain("/tmp/wcert.pem", "/tmp/wkey.pem")
s.socket = c.wrap_socket(s.socket, server_side=True); s.serve_forever()
'''], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)


def ctx(b, w, h, **kw):
    c = b.new_context(viewport={'width': w, 'height': h}, user_agent=UA, is_mobile=True, has_touch=True, device_scale_factor=2, **kw)
    return c


def watch(pg, tag):
    pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and errors.append(f'{tag} console: {m.text}'))


def start(pg):
    pg.wait_for_selector('#go'); pg.evaluate("()=>document.querySelector('#go').click()"); pg.wait_for_selector('.screen.home')


try:
    with sync_playwright() as p:
        b = p.chromium.launch()

        # 1) 오프라인 캐시 (서비스 워커)
        c = ctx(b, 852, 393); pg = c.new_page(); watch(pg, 'sw')
        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#go')
        pg.evaluate("() => navigator.serviceWorker.ready")
        pg.reload(); pg.wait_for_selector('#go')
        ctrl = pg.evaluate("() => !!navigator.serviceWorker.controller")
        keys = pg.evaluate("async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); return [ks, (await c.keys()).map(r => new URL(r.url).pathname)]; }")
        man = pg.evaluate("async () => (await fetch('manifest.webmanifest')).json()")
        c.set_offline(True)
        pg.reload(); pg.wait_for_selector('#go', timeout=5000)
        start(pg)
        pg.goto('http://localhost:8765/?turbo'); pg.wait_for_selector('#go', timeout=5000)
        icon_ok = pg.evaluate("async () => { const r = await fetch('icons/apple-touch-icon.png'); return r.ok && (await r.blob()).size > 1000; }")
        results['offline'] = {'controlled': ctrl, 'caches': keys, 'offline_reload': True, 'icon_offline': icon_ok, 'manifest': [man['name'], man['display'], man['orientation'], len(man['icons'])]}
        c.set_offline(False); c.close()

        # 2) 세로로 들었을 때 가로 안내 + 아이폰 사파리 홈 화면 추가 안내(https)
        for (w, h, name) in [(393, 852, 'portrait'), (852, 393, 'landscape')]:
            c = ctx(b, w, h, ignore_https_errors=True); pg = c.new_page(); watch(pg, 'hint-' + name)
            pg.goto('https://127.0.0.1:8766/'); pg.wait_for_selector('#go'); time.sleep(0.9)
            results['hint-' + name] = {'toast': pg.evaluate("()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent)"),
                                       'a2hs': pg.evaluate("()=>document.querySelector('.a2hs')?.textContent||null")}
            pg.screenshot(path=f'{SHOTS}/title_{name}.png'); c.close()
        # 회전하면 안내가 다시 나오는지
        c = ctx(b, 852, 393); pg = c.new_page(); watch(pg, 'rotate')
        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#go'); time.sleep(0.9)
        before = pg.evaluate("()=>document.querySelectorAll('.toast').length")
        pg.set_viewport_size({'width': 393, 'height': 852}); time.sleep(0.4)
        results['rotate'] = {'landscape_toasts': before, 'after_rotate': pg.evaluate("()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent)")}
        c.close()

        # 3) 백업 코드: 만들기 → 초기화 → 넣기 → 같은 데이터인지
        c = ctx(b, 852, 393); pg = c.new_page(); watch(pg, 'backup')
        pg.goto('http://localhost:8765/'); start(pg)
        pg.evaluate("""() => { Save.d.coins = 12345; Save.d.name = '박진감'; Save.d.endings = {'3-1': 1, '7-4': 2, '24-0': 1};
                       Save.d.stats = {holdem: {w: 4, l: 2}}; Save.d.story = {si: 7, vi: 2, stage: 3, losses: 1, clock: 1080}; Save.d.diff = 2; Save.save(); }""")
        want = pg.evaluate("()=>JSON.stringify(Save.d)")
        pg.evaluate("()=>document.querySelector('[data-go=settings]').click()"); pg.wait_for_selector('#bk-out')
        pg.screenshot(path=f'{SHOTS}/settings_landscape.png')
        pg.evaluate("()=>document.querySelector('#bk-out').click()"); pg.wait_for_selector('.bk-code')
        code = pg.evaluate("()=>document.querySelector('.bk-code').value")
        pg.screenshot(path=f'{SHOTS}/backup_out_landscape.png')
        pg.evaluate("()=>[...document.querySelectorAll('.m-btns .btn')].find(b=>b.textContent==='복사하기').click()"); time.sleep(0.3)
        copied_toast = pg.evaluate("()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent)")
        # 데이터 초기화
        pg.evaluate("()=>document.querySelector('#reset').click()"); pg.wait_for_selector('.modal-wrap')
        pg.evaluate("()=>[...document.querySelectorAll('.m-btns .btn')].pop().click()"); time.sleep(0.4)
        after_reset = pg.evaluate("()=>[Save.d.coins, Save.d.name]")

        def import_code(text):
            pg.evaluate("()=>document.querySelector('#bk-in').click()"); pg.wait_for_selector('#bk-paste')
            pg.fill('#bk-paste', text)
            pg.evaluate("()=>[...document.querySelectorAll('.m-btns .btn')].find(b=>b.textContent==='불러오기').click()"); time.sleep(0.35)

        import_code(code[:-30] + code[-5:])               # 중간이 잘린 코드
        bad1 = pg.evaluate("()=>[!!document.querySelector('.modal-wrap'), [...document.querySelectorAll('.toast')].map(t=>t.textContent).pop(), Save.d.coins]")
        time.sleep(0.5)
        import_code('안녕하세요 이건 코드가 아님')
        bad2 = pg.evaluate("()=>[!!document.querySelector('.modal-wrap'), Save.d.coins]")
        time.sleep(0.5)
        import_code('  ' + code[:40] + '\n' + code[40:] + '  ')   # 줄바꿈·공백 섞여 붙여넣어도 됨
        pg.wait_for_selector('.modal-wrap .modal h2')
        confirm = pg.evaluate("()=>document.querySelector('.modal-wrap .m-body').textContent")
        pg.screenshot(path=f'{SHOTS}/backup_confirm_landscape.png')
        pg.evaluate("()=>[...document.querySelectorAll('.m-btns .btn')].find(b=>b.textContent==='불러오기').click()"); time.sleep(0.4)
        got = pg.evaluate("()=>JSON.stringify(Save.d)")
        stored = pg.evaluate("()=>localStorage.getItem(Save.key)")
        pg.reload(); pg.wait_for_selector('#go')
        reloaded = pg.evaluate("()=>{Save.load(); return [Save.d.coins, Save.d.name, Object.keys(Save.d.endings).length, Save.d.story && Save.d.story.si]}")
        results['backup'] = {'code_len': len(code), 'code_head': code[:16], 'copy_toast': copied_toast, 'after_reset': after_reset,
                             'truncated': bad1, 'garbage': bad2, 'confirm': confirm,
                             'roundtrip_equal': json.loads(got) == json.loads(want), 'stored_equal': json.loads(stored) == json.loads(want), 'reloaded': reloaded}
        # 박진감 이름이 넘어오면 기계 신도 그대로
        results['backup']['dxm_after_import'] = pg.evaluate("()=>dxmOn()")
        c.close()

        # 4) 세로 설정·백업 화면
        c = ctx(b, 393, 852); pg = c.new_page(); watch(pg, 'portrait')
        pg.goto('http://localhost:8765/'); start(pg)
        pg.evaluate("()=>document.querySelector('[data-go=settings]').click()"); pg.wait_for_selector('#bk-out'); time.sleep(2.8)
        pg.screenshot(path=f'{SHOTS}/settings_portrait.png')
        pg.evaluate("()=>document.querySelector('#bk-in').click()"); pg.wait_for_selector('#bk-paste')
        pg.screenshot(path=f'{SHOTS}/backup_in_portrait.png'); c.close()

        # 5) 노치 여백 흉내: 아이폰 가로 웹 앱은 좌우 약 59px, 아래 21px가 안전 영역
        notch = {}
        for (w, h, side, bot) in [(852, 393, 59, 21), (932, 430, 59, 21), (812, 375, 50, 21), (667, 375, 0, 0)]:
            c = ctx(b, w, h); pg = c.new_page(); watch(pg, f'notch{w}')
            pg.goto('http://localhost:8765/?turbo'); pg.wait_for_selector('#go')
            pg.add_style_tag(content=f"@media (min-aspect-ratio: 13/10) {{ #app {{ padding-left:{side}px !important; padding-right:{side}px !important; }} }} :root {{ --safe-b:{bot}px !important; }}")
            start(pg)
            bad = []
            for g in ['hilo', 'thief', 'onecard', 'hula', 'blackjack', 'indian', 'holdem']:
                pg.evaluate(f"()=>{{ Save.d.coins = 5000; playFree('{g}', {{n: 3, lv: 1, stake: 100}}); }}") if pg.evaluate("()=>typeof playFree") == 'function' else None
                time.sleep(0.6)
                pg.evaluate("""()=>{ window.__bot = setInterval(()=>{ const m=document.querySelector('.modal-wrap'); if(m){ const bs=m.querySelectorAll('.m-btns .btn'); if(bs.length) bs[0].click(); return; }
                  const els=[...document.querySelectorAll('#table [data-act], #bar [data-act]')].filter(e=>!e.disabled && !e.dataset.act.includes('leave')); if(els.length) els[Math.floor(Math.random()*els.length)].click(); }, 60); }""")
                for k in range(6):
                    time.sleep(0.5)
                    r = pg.evaluate(f"""()=>{{ const W=innerWidth,H=innerHeight,out=[];
                      for (const e of document.querySelectorAll('#app .btn, #app .seat, #app .card, #app .topbar .ibtn, #app .coin')) {{ const b=e.getBoundingClientRect(); if(!b.width) continue;
                        if (b.left < {side}-1 || b.right > W-{side}+1 || b.bottom > H-{bot}+1) out.push((e.className||'').split(' ').slice(0,2).join('.')+' '+Math.round(b.left)+','+Math.round(b.top)+','+Math.round(b.right)+','+Math.round(b.bottom)); }}
                      return out.slice(0,3); }}""")
                    if r: bad.append((g, r))
                if w == 852: pg.screenshot(path=f'{SHOTS}/notch_{g}.png')
                pg.evaluate("()=>{ clearInterval(window.__bot); if (window.CUR && CUR.kill) CUR.kill(); }")
                pg.evaluate("()=>{ document.querySelectorAll('.modal-wrap').forEach(m=>m.remove()); UI._modal=null; scrHome(); }")
            notch[f'{w}x{h}'] = bad[:6]
            c.close()
        results['notch'] = notch
        b.close()
finally:
    http.terminate(); https.terminate()

print(json.dumps(results, ensure_ascii=False, indent=1))
print('errors', errors[:10])
