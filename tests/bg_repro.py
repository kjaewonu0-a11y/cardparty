"""재현: 방장이 방 코드를 카톡으로 보내려고 앱을 잠깐 벗어나면(백그라운드) 친구가 못 들어오는지."""
import subprocess, sys, time
from playwright.sync_api import sync_playwright

PORT = 18831
URL = sys.argv[1] if len(sys.argv) > 1 else 'file:///home/claude/build/dist/index.html'
URL += f'?turbo&broker=ws://127.0.0.1:{PORT}'
broker = subprocess.Popen([sys.executable, '/home/claude/tests/mini_broker.py', str(PORT)]); time.sleep(1)
SPY = """() => { window.__ws = []; const W = WebSocket; const S = function (u, p) { const w = new W(u, p); __ws.push(w); return w; };
  S.prototype = W.prototype; Object.assign(S, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = S; }"""
toasts = "()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent)"


def page(b, name):
    pg = b.new_context(viewport={'width': 844, 'height': 390}).new_page()
    pg.goto(URL); pg.wait_for_selector('#go'); pg.evaluate(SPY)
    pg.evaluate(f"()=>{{document.querySelector('#go').click(); Save.d.name='{name}';}}")
    return pg


def try_join(guest, code, wait=25):
    guest.evaluate("()=>{ scrTogether(); onlineJoin(); return 1; }"); guest.wait_for_selector('#jc')
    guest.fill('#jc', code); guest.evaluate("()=>document.querySelector('.m-btns .btn.yellow').click()")
    t0 = time.time()
    while time.time() - t0 < wait:
        time.sleep(0.3)
        if guest.query_selector('.lobby.guest'): return f'들어감 ({time.time() - t0:.1f}s)'
        st = guest.evaluate("()=>document.querySelector('#net-st')?.textContent||''")
        if '찾지 못했어요' in st: return f'실패: "{st}" ({time.time() - t0:.1f}s)'
    return '시간 초과'


try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        host, guest = page(b, '방장'), page(b, '친구')
        host.evaluate("()=>onlineHost()"); host.wait_for_selector('#lb-code', timeout=10000)
        code = host.evaluate("()=>document.querySelector('#lb-code').textContent")
        cdp = host.context.new_cdp_session(host)
        print('방 코드:', code)

        # 1) 정상: 방장이 화면을 켜 두고 있을 때
        print('1) 방장 화면 켜 둠 →', try_join(guest, code))
        guest.evaluate("()=>{ CUR && CUR.close && CUR.close(); }"); guest.evaluate("()=>scrTogether()"); time.sleep(0.5)

        # 2) 방장이 카톡으로 코드 보내는 중 (앱이 백그라운드에서 멈춤 — 안드로이드·아이폰 공통)
        host.evaluate("()=>{ window.__toasts=[]; new MutationObserver(()=>document.querySelectorAll('.toast').forEach(t=>{ if(!__toasts.includes(t.textContent)) __toasts.push(t.textContent); })).observe(document.body,{childList:true}); }")
        cdp.send('Debugger.enable'); cdp.send('Debugger.pause'); host.evaluate("()=>1") if False else None
        guest.evaluate("()=>{ CUR && CUR.close && CUR.close(); }")
        print('2) 방장 앱이 백그라운드(멈춤) →', try_join(guest, code))
        cdp.send('Debugger.resume'); time.sleep(1)
        print('   방장이 돌아온 뒤 방장 화면 알림:', host.evaluate('()=>__toasts'))

        # 3) 아이폰: 백그라운드에서 몇 초 지나면 웹소켓이 끊김 → 돌아와도 다시 연결하지 않음
        host.evaluate("()=>__ws.forEach(w=>w.close())"); time.sleep(0.8)
        print('3) 아이폰처럼 연결이 끊긴 뒤 방장 화면 알림:', host.evaluate('()=>__toasts'), '· 열린 연결 수:', host.evaluate("()=>__ws.filter(w=>w.readyState===1).length"))
        print('   그 뒤 친구 참가 →', try_join(guest, code))
        b.close()
finally:
    broker.terminate()
