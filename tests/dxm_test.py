"""이스터에그(닉네임 박진감) 실제 화면 테스트: 켜짐 조건, 힌트대로 플레이, 캡처"""
import time, os
from playwright.sync_api import sync_playwright
OUT='/home/claude/build/shots/dxm'; os.makedirs(OUT, exist_ok=True)
FOLLOW="""window.__bot=setInterval(()=>{ if(document.querySelector('.modal-wrap')) return;
 const pick = document.querySelector('#table .card.dxrec[data-act]') || document.querySelector('#bar .btn.hint[data-act]:not([disabled])') || document.querySelector('#bar .btn.hint[data-ui]:not([disabled])') || document.querySelector('#bar [data-ui^="dxbet"]');
 if (pick) { pick.click(); if (pick.dataset.ui && pick.dataset.ui.startsWith('dxbet')) setTimeout(()=>{ const d=[...document.querySelectorAll('#bar [data-act]')].find(b=>b.dataset.act.includes('"bet"')); d&&d.click(); },30); return; }
 const rk = document.querySelector('#bar .raise-panel [data-act]'); if (rk) { rk.click(); return; }
 const els=[...document.querySelectorAll('#table [data-act], #bar [data-act]')].filter(e=>!e.disabled&&!(e.dataset.act||'').includes('leave'));
 if(els.length) els[Math.floor(Math.random()*els.length)].click(); },40);"""
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':844,'height':390},device_scale_factor=2).new_page()
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('file:///home/claude/build/dist/index.html?turbo'); pg.wait_for_selector('#go'); pg.evaluate("()=>document.querySelector('#go').click()")
    # 1) 닉네임으로 켜기
    pg.evaluate("()=>scrSettings()"); time.sleep(0.3)
    pg.fill('#nm','박진감'); pg.evaluate("()=>document.querySelector('#nm').dispatchEvent(new Event('change'))"); time.sleep(0.6)
    print('켜짐 연출:', pg.evaluate("()=>{const m=document.querySelector('.modal h2');return m?m.innerText:'없음'}"), '| dxmOn:', pg.evaluate("()=>dxmOn()"))
    pg.screenshot(path=f'{OUT}/reveal.png'); pg.evaluate("()=>UI._modal&&UI._modal.done(true)"); time.sleep(0.3)
    # 2) 게임별: 힌트 화면 캡처 + 힌트대로 끝까지
    for g in ['hilo','thief','onecard','hula','blackjack','indian','holdem']:
        pg.evaluate("()=>{Save.d.coins=5000; scrFree();}"); time.sleep(0.3)
        pg.evaluate(f"()=>document.querySelector('.gtile[data-g=\"{g}\"]').click()"); time.sleep(0.4)
        pg.evaluate("()=>document.querySelector('.m-btns .btn.yellow').click()"); time.sleep(0.4)
        for _ in range(60):
            if pg.evaluate("()=>!!document.querySelector('.dxm, .card.xray, .card.dxrec')"): break
            time.sleep(0.15)
        time.sleep(0.4); pg.screenshot(path=f'{OUT}/{g}.png')
        has=pg.evaluate("()=>({box:!!document.querySelector('.dxm'), xray:document.querySelectorAll('.card.xray').length, pill:!!document.querySelector('.dxm-pill')})")
        pg.evaluate(FOLLOW); t0=time.time()
        while time.time()-t0<150:
            txt=pg.evaluate("()=>{const m=document.querySelector('.modal-wrap:not(.out) .modal');return m&&document.querySelector('#table')?m.innerText:''}")
            if '보유 코인' in txt: break
            time.sleep(0.2)
        pg.evaluate("()=>clearInterval(window.__bot)")
        print(f'  {g}: 힌트상자={has["box"]} 투시카드={has["xray"]} 표시={has["pill"]} → 결과: {txt.replace(chr(10)," ")[:40]}')
        pg.evaluate("()=>{const b=document.querySelector('.modal-wrap .m-btns .btn'); b&&b.click();}"); time.sleep(0.3)
    # 3) 함께하기(한 기기)에서는 꺼져 있어야 함
    pg.evaluate("()=>{ runMatch('holdem',[{name:'A',av:'1f60e',kind:'local'},{name:'B',av:'1f431',kind:'local'},{name:'AI',av:'1f916',kind:'ai',pers:'cool',level:1}],{mode:'hot'}); }"); time.sleep(1.5)
    print('함께하기에서 힌트:', pg.evaluate("()=>!!document.querySelector('.dxm, .dxm-pill')"))
    pg.evaluate("()=>CUR&&CUR.kill()")
    # 4) 닉네임 바꾸면 꺼짐
    pg.evaluate("()=>scrSettings()"); time.sleep(0.3); pg.fill('#nm','플레이어'); pg.evaluate("()=>document.querySelector('#nm').dispatchEvent(new Event('change'))"); time.sleep(0.3)
    print('다른 닉네임 → dxmOn:', pg.evaluate("()=>dxmOn()"))
    b.close()
print('ERRORS', len(errs)); [print(' ', e) for e in errs[:10]]
