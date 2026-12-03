"""온라인 2기기 테스트: 로컬 중계 서버 + 방장/참가자 브라우저가 6개 게임을 끝까지 플레이"""
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright
PORT = 18830
broker = subprocess.Popen([sys.executable, '/home/claude/tests/mini_broker.py', str(PORT)])
time.sleep(1)
URL = f'file:///home/claude/build/dist/index.html?turbo&broker=ws://127.0.0.1:{PORT}'
BOT = """window.__bot = setInterval(() => {
  if (document.querySelector('.modal-wrap')) return;
  const els = [...document.querySelectorAll('#table [data-act], #bar [data-act], #bar [data-ui], #table [data-ui]')].filter(e => !e.disabled && !(e.dataset.act||'').includes('leave'));
  if (!els.length) return; const acts = els.filter(e => e.dataset.act);
  const pool = (acts.length && Math.random() < 0.85) ? acts : els; pool[Math.floor(Math.random() * pool.length)].click();
}, 30);"""
errs = []
def J(pg, js): return pg.evaluate(js)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pages = []
        for who in ('host', 'guest'):
            ctx = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2)
            pg = ctx.new_page(); pg.on('pageerror', lambda e, w=who: errs.append(f'{w}: {e}')); pg.on('console', lambda m, w=who: m.type == 'error' and errs.append(f'{w}: {m.text}'))
            pg.goto(URL); pg.wait_for_selector('#go'); J(pg, "()=>document.querySelector('#go').click()")
            pages.append(pg)
        host, guest = pages
        J(host, "()=>{Save.d.name='방장'; Save.d.av='1f98a';}"); J(guest, "()=>{Save.d.name='친구'; Save.d.av='1f431';}")
        J(host, "()=>onlineHost()"); host.wait_for_selector('#lb-code', timeout=10000)
        code = J(host, "()=>document.querySelector('#lb-code').textContent")
        print('방 코드:', code)
        J(guest, "()=>{ onlineJoin(); return 1; }"); guest.wait_for_selector('#jc')
        guest.fill('#jc', code); J(guest, "()=>document.querySelector('.m-btns .btn.yellow').click()")
        guest.wait_for_selector('.lobby.guest', timeout=15000)
        host.wait_for_function("()=>document.querySelectorAll('#lb-list li').length===2", timeout=10000)
        time.sleep(0.6); host.screenshot(path='/home/claude/build/shots/online_host_lobby.png'); guest.screenshot(path='/home/claude/build/shots/online_guest_lobby.png')
        print('참가 성공: 방장 화면 참가자', J(host, "()=>[...document.querySelectorAll('#lb-list li span')].map(e=>e.textContent).join(', ')"))
        for g, ai in [('hilo', 0), ('thief', 1), ('onecard', 1), ('hula', 1), ('blackjack', 0), ('indian', 0), ('holdem', 1)]:
            J(host, f"()=>{{ const h=document.querySelector('[data-g=\"{g}\"]'); h.click(); }}"); time.sleep(0.2)
            for _ in range(ai): J(host, "()=>document.querySelector('[data-ai=\"+\"]').click()")
            time.sleep(0.3)
            J(host, "()=>document.querySelector('#lb-start').click()")
            guest.wait_for_selector('#table', timeout=10000); host.wait_for_selector('#table', timeout=10000)
            time.sleep(1.0)
            host.screenshot(path=f'/home/claude/build/shots/online_{g}_host.png'); guest.screenshot(path=f'/home/claude/build/shots/online_{g}_guest.png')
            J(host, BOT); J(guest, BOT)
            t0 = time.time(); done = [False, False]
            while time.time() - t0 < 300 and not all(done):
                time.sleep(0.25)
                for k, pg in enumerate(pages):
                    if not done[k] and J(pg, "()=>!!document.querySelector('.modal-wrap:not(.out) .places, .modal-wrap:not(.out) .big-num')"):
                        done[k] = True
            for pg in pages: J(pg, "()=>clearInterval(window.__bot)")
            title = J(guest, "()=>{const m=document.querySelector('.modal h2'); return m?m.textContent:''}")
            print(f'  {g}: {"완료" if all(done) else "시간 초과"} {time.time()-t0:.1f}s · 참가자 화면 결과: {title}')
            for pg in pages: J(pg, "()=>{const b=document.querySelector('.modal-wrap .m-btns .btn'); if(b) b.click();}")
            host.wait_for_selector('#lb-start', timeout=10000); guest.wait_for_selector('.lobby.guest', timeout=10000)
            J(host, "()=>{ for(let i=0;i<4;i++){ const m=document.querySelector('[data-ai=\"-\"]'); if(m) m.click(); } }")
        # 연결 끊김 처리: 게임 중 참가자 페이지를 닫으면 AI가 대신해서 끝까지 진행되는지
        J(host, "()=>document.querySelector('[data-g=\"onecard\"]').click()"); time.sleep(0.2); J(host, "()=>document.querySelector('#lb-start').click()")
        guest.wait_for_selector('#table', timeout=10000); time.sleep(0.5)
        guest.context.close(); t0 = time.time()
        J(host, BOT)
        host.wait_for_function("()=>!!document.querySelector('.modal-wrap:not(.out) .places')", timeout=120000)
        print(f'  연결 끊김 후 AI 대체로 게임 완료: {time.time()-t0:.1f}s')
        b.close()
finally:
    broker.terminate()
print('ERRORS:', len(errs)); [print(' ', e) for e in errs[:20]]
