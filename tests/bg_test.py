"""온라인 끊김·복귀 시나리오 테스트 (로컬 중계 서버 2대).
1 방장이 앱을 벗어난 사이 친구 참가 → 기다렸다가 들어가는지
2 방장 연결이 끊김 → 스스로 다시 연결해서 새 친구가 들어오는지
3 연결은 '열림'인데 실제로 죽은 경우(아이폰) → 앱 복귀 확인으로 다시 연결
4 게임 중 참가자가 오래 자리를 비움 → AI가 대신 → 돌아오면 자리 복구
5 게임 중 방장이 잠깐 자리를 비움 → 참가자는 '다시 잇는 중' 표시 후 계속
6 없는 방 코드 → 금방 실패 + 다시 시도 버튼
7 방장이 다른 중계 서버에 있어도 찾아 들어감
8 초대 링크(?join=)로 바로 참가
9 방장이 방을 닫으면 방 정보가 지워짐
"""
import subprocess, sys, time, json
from playwright.sync_api import sync_playwright

PA, PB = 18841, 18842
brokers = [subprocess.Popen([sys.executable, '/home/claude/tests/mini_broker.py', str(p)]) for p in (PA, PB)]
time.sleep(1)
HTML = 'file:///home/claude/build/dist/index.html'
BA, BB = f'ws://127.0.0.1:{PA}', f'ws://127.0.0.1:{PB}'
SPY = """() => { window.__ws = []; const W = WebSocket; const S = function (u, p) { const w = new W(u, p); __ws.push(w); return w; };
  S.prototype = W.prototype; Object.assign(S, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = S;
  window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => { if (__toasts[__toasts.length - 1] !== t.textContent) __toasts.push(t.textContent); })).observe(document.body, { childList: true }); }"""
BOT = """window.__bot = setInterval(() => { if (document.querySelector('.modal-wrap')) return;
  const els = [...document.querySelectorAll('#table [data-act], #bar [data-act], #bar [data-ui]')].filter(e => !e.disabled && !(e.dataset.act||'').includes('leave'));
  if (!els.length) return; const acts = els.filter(e => e.dataset.act); const pool = (acts.length && Math.random() < .85) ? acts : els; pool[Math.floor(Math.random() * pool.length)].click(); }, 40);"""
R, errs = {}, []


def mk(b, name, brokers, extra=''):
    pg = b.new_context(viewport={'width': 844, 'height': 390}).new_page()
    pg.on('pageerror', lambda e: errs.append(f'{name}: {e}')); pg.on('console', lambda m: m.type == 'error' and errs.append(f'{name}: {m.text}'))
    pg.goto(f'{HTML}?turbo&broker={brokers}{extra}'); pg.wait_for_selector('#go'); pg.evaluate(SPY)
    pg.evaluate(f"()=>{{ Save.d.name='{name}'; }}")
    return pg


def start(pg): pg.evaluate("()=>document.querySelector('#go').click()"); time.sleep(0.2)


def host_room(pg):
    pg.evaluate("()=>{ scrTogether(); onlineHost(); }"); pg.wait_for_selector('#lb-code', timeout=10000)
    return pg.evaluate("()=>document.querySelector('#lb-code').textContent")


def join(pg, code, wait=30, during=None):
    pg.evaluate(f"()=>{{ scrTogether(); onlineJoin('{code}'); }}")
    t0, seen = time.time(), set()
    while time.time() - t0 < wait:
        time.sleep(0.25)
        st = pg.evaluate("()=>document.querySelector('#net-st')?.textContent||''")
        if st: seen.add(st[:40])
        if during: during(time.time() - t0)
        if pg.query_selector('.lobby.guest'): return {'ok': True, 's': round(time.time() - t0, 1), 'status': sorted(seen)}
        if pg.query_selector('.connecting .btn'): return {'ok': False, 's': round(time.time() - t0, 1), 'status': sorted(seen)}
    return {'ok': False, 's': 'timeout', 'status': sorted(seen)}


def leave_guest(pg):   # 실제 사용자처럼 뒤로 → 나가기
    pg.evaluate("()=>document.querySelector('#h-back').click()"); time.sleep(0.3)
    pg.evaluate("()=>[...document.querySelectorAll('.m-btns .btn')].find(b=>b.textContent==='나가기').click()"); time.sleep(0.4)


def lobby_names(pg): return pg.evaluate("()=>[...document.querySelectorAll('#lb-list li span')].map(e=>e.textContent)")


try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        host = mk(b, '방장', BA); start(host)
        cdp = host.context.new_cdp_session(host); cdp.send('Debugger.enable')
        code = host_room(host)
        g1 = mk(b, '친구1', f'{BA},{BB}'); start(g1)
        g2 = mk(b, '친구2', f'{BA},{BB}'); start(g2)
        gcdp = g1.context.new_cdp_session(g1); gcdp.send('Debugger.enable')

        # 1) 방장이 카톡에 가 있는 동안(앱 멈춤) 친구가 참가 시도
        cdp.send('Debugger.pause')
        resumed = []
        def wake(t):
            if t > 9 and not resumed: cdp.send('Debugger.resume'); resumed.append(t)
        R['1 방장 부재 중 참가'] = join(g1, code, wait=40, during=wake)
        time.sleep(0.5); R['1 방장 화면 참가자'] = lobby_names(host)

        # 2) 방장 웹소켓이 끊김 → 자동 재연결 → 친구2 참가
        host.evaluate("()=>__ws.forEach(w=>{ if (w.readyState===1) w.close(); })"); time.sleep(2.5)
        R['2 끊긴 뒤 방장 알림'] = host.evaluate("()=>__toasts.slice(-3)")
        R['2 재연결 후 친구2 참가'] = join(g2, code, wait=20)
        time.sleep(0.5); R['2 방장 화면 참가자'] = lobby_names(host)
        R['2 친구1 아직 방에 있음'] = bool(g1.query_selector('.lobby.guest'))

        # 3) 연결이 '열림'으로 보이지만 죽은 상태 → 앱 복귀(visibilitychange) 때 핑 확인 → 다시 연결
        n0 = host.evaluate("()=>__ws.length")
        host.evaluate("()=>{ NET.live.forEach(m => { m.ws.onmessage = null; }); document.dispatchEvent(new Event('visibilitychange')); }")
        time.sleep(5)
        R['3 새 연결 생김'] = host.evaluate("()=>__ws.length") > n0
        leave_guest(g2); time.sleep(0.3)
        R['3 그 뒤 친구2 다시 참가'] = join(g2, code, wait=20)['ok']
        leave_guest(g2); time.sleep(1)

        # 4) 게임 중 친구1이 25초 자리 비움 → AI 대신 → 돌아오면 자리 복구
        host.wait_for_function("()=>document.querySelectorAll('#lb-list li').length>=2", timeout=10000)
        host.evaluate("()=>document.querySelector('[data-g=\"onecard\"]').click()"); time.sleep(0.2)
        host.evaluate("()=>document.querySelector('#lb-start').click()")
        g1.wait_for_selector('#table', timeout=10000); host.wait_for_selector('#table', timeout=10000); time.sleep(0.5)
        gcdp.send('Debugger.pause'); time.sleep(25)
        R['4 비운 동안 방장 쪽 친구1 AI 대신'] = host.evaluate("()=>!!(CUR && CUR.players && CUR.players[1].dropped)")
        gcdp.send('Debugger.resume'); time.sleep(4)
        R['4 돌아온 뒤 자리 복구'] = host.evaluate("()=>!!(CUR && CUR.players && !CUR.players[1].dropped)")
        R['4 방장 알림'] = host.evaluate("()=>__toasts.slice(-2)")
        R['4 친구1 화면 표 유지'] = bool(g1.query_selector('#table')) and not g1.query_selector('.modal-wrap .m-icon')

        # 5) 게임 중 방장이 15초 자리 비움 → 친구1은 '다시 잇는 중' 표시, 쫓겨나지 않음
        cdp.send('Debugger.pause'); time.sleep(12)
        R['5 친구 화면 대기 표시'] = g1.evaluate("()=>document.querySelector('#net-wait')?.textContent||null")
        time.sleep(3); cdp.send('Debugger.resume'); time.sleep(4)
        R['5 방장 복귀 후 대기 표시 사라짐'] = g1.evaluate("()=>!document.querySelector('#net-wait')")
        R['5 친구 쫓겨나지 않음'] = bool(g1.query_selector('#table'))
        # 끝까지 플레이
        host.evaluate(BOT); g1.evaluate(BOT); t0 = time.time(); fin = False
        while time.time() - t0 < 90 and not fin:
            time.sleep(0.4); fin = all(pg.evaluate("()=>!!document.querySelector('.modal-wrap:not(.out) .places')") for pg in (host, g1))
        R['5 판 끝까지 진행'] = fin
        if not fin: R['5 디버그'] = host.evaluate("()=>({ w: CUR && CUR.waiter ? CUR.waiter.pr.seat : null, p: CUR && CUR.players ? CUR.players.map(x=>[x.kind,!!x.dropped]) : null })")
        for pg in (host, g1): pg.evaluate("()=>{ clearInterval(window.__bot); const x=document.querySelector('.modal-wrap .m-btns .btn'); x && x.click(); }")
        time.sleep(1)
        R['5 끝난 뒤 둘 다 대기실'] = [bool(host.query_selector('#lb-start')), bool(g1.query_selector('.lobby.guest'))]

        # 6) 없는 방
        R['6 없는 방'] = join(g2, 'ZZZZ9', wait=20)

        # 7) 방장이 다른 중계 서버(B)에 있는 경우
        h2 = mk(b, '방장B', BB); start(h2); code2 = host_room(h2)
        g3 = mk(b, '친구3', f'{BA},{BB}'); start(g3)
        R['7 다른 서버의 방 찾기'] = join(g3, code2, wait=20)

        # 8) 초대 링크
        link = h2.evaluate(f"()=>inviteLink('{code2}')")
        g4 = b.new_context(viewport={'width': 844, 'height': 390}).new_page()
        g4.on('pageerror', lambda e: errs.append(f'g4: {e}'))
        g4.goto(f'{HTML}?turbo&broker={BA},{BB}&join={code2}'); g4.wait_for_selector('#go')
        note = g4.evaluate("()=>document.querySelector('.invite-note')?.textContent||null")
        g4.evaluate("()=>document.querySelector('#go').click()")
        try: g4.wait_for_selector('.lobby.guest', timeout=15000); ok = True
        except Exception: ok = False
        R['8 초대 링크'] = {'link': link, 'title_note': note, 'joined': ok, 'url_after': g4.evaluate("()=>location.search")}

        # 9) 방 닫기 → 방 정보 지워짐 → '방을 찾지 못했어요'(방장 응답 없음이 아니라)
        h2.evaluate("()=>{ document.querySelector('#h-back').click(); }"); time.sleep(0.3)
        h2.evaluate("()=>[...document.querySelectorAll('.m-btns .btn')].pop().click()"); time.sleep(1)
        R['9 닫힌 방 참가'] = join(mk(b, '친구5', f'{BA},{BB}'), code2, wait=20) if False else None
        g5 = mk(b, '친구5', f'{BA},{BB}'); start(g5)
        r9 = join(g5, code2, wait=20); r9['msg'] = g5.evaluate("()=>document.querySelector('#net-st')?.textContent")
        R['9 닫힌 방 참가'] = r9
        R['9 기존 참가자들 알림'] = [pg.evaluate("()=>document.querySelector('.modal h2')?.textContent||null") for pg in (g3, g4)]
        b.close()
finally:
    for x in brokers: x.terminate()

print(json.dumps(R, ensure_ascii=False, indent=1))
print('errors', errs[:8])
