"""각 게임을 시작해서 몇 단계 진행하며 화면 캡처 (봇이 조금씩만 누름)"""
import sys, time, os
from playwright.sync_api import sync_playwright
HTML='/home/claude/build/dist/index.html'
vw,vh=(int(x) for x in sys.argv[1].split('x')); games=sys.argv[2].split(','); steps=int(sys.argv[3]) if len(sys.argv)>3 else 6
OUT='/home/claude/build/shots/snap'; os.makedirs(OUT,exist_ok=True)
errs=[]
STEP="""() => { if (document.querySelector('.modal-wrap')) { const b=document.querySelector('.modal-wrap .m-btns .btn.yellow')||document.querySelector('.modal-wrap .m-btns .btn'); if(b) b.click(); return 'modal'; }
  const els=[...document.querySelectorAll('#table [data-act], #bar [data-act]')].filter(e=>!e.disabled && !(e.dataset.act||'').includes('leave'));
  if(!els.length) { const u=[...document.querySelectorAll('#bar [data-ui]')].filter(e=>!e.disabled); if(u.length){u[Math.floor(Math.random()*u.length)].click(); return 'ui';} return 'none'; }
  els[Math.floor(Math.random()*els.length)].click(); return 'act'; }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':vw,'height':vh},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('file://'+HTML); pg.wait_for_selector('#go'); pg.evaluate("()=>{Save.d.speed=2; document.querySelector('#go').click()}")
    for g in games:
        pg.evaluate("()=>scrFree()"); time.sleep(0.4)
        pg.evaluate(f"()=>document.querySelector('.gtile[data-g=\"{g}\"]').click()"); time.sleep(0.5)
        pg.evaluate("()=>document.querySelector('.m-btns .btn.yellow').click()"); time.sleep(2.5)
        for k in range(steps):
            # wait until it's my turn (bar has enabled act) up to 8s
            for _ in range(40):
                if pg.evaluate("()=>!!document.querySelector('#bar [data-act]:not([disabled]), #table [data-act], .modal-wrap, #bar [data-ui]')"): break
                time.sleep(0.2)
            time.sleep(0.6)
            pg.screenshot(path=f'{OUT}/{vw}x{vh}_{g}_{k}.png')
            r=pg.evaluate(STEP)
            if r=='modal' and not pg.query_selector('#table'): break
            time.sleep(0.4)
        pg.evaluate("()=>{ if (CUR && CUR.kill) CUR.kill(); }")
    b.close()
print('errors',errs[:10])
