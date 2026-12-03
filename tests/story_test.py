"""스토리 모드 처음부터 엔딩까지 자동 진행 (패배 시 재도전)"""
import time
from playwright.sync_api import sync_playwright
BOT="""window.__bot=setInterval(()=>{ if(document.querySelector(".modal-wrap")||DLG) return;
 const els=[...document.querySelectorAll('#table [data-act], #bar [data-act], #bar [data-ui]')].filter(e=>!e.disabled&&!(e.dataset.act||'').includes('leave'));
 if(!els.length) return; const a=els.filter(e=>e.dataset.act); const pool=(a.length&&Math.random()<.85)?a:els; pool[Math.floor(Math.random()*pool.length)].click(); },25);"""
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':844,'height':390}).new_page()
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('file:///home/claude/build/dist/index.html?turbo'); pg.wait_for_selector('#go')
    pg.evaluate("()=>{document.querySelector('#go').click(); Save.d.diff=0;}"); time.sleep(0.3)
    pg.evaluate("()=>storyDraw()"); time.sleep(1); pg.evaluate("()=>document.querySelector('#dgo').click()")
    info=pg.evaluate("()=>STORIES[Save.d.story.si].t+' / '+VARIANTS[Save.d.story.vi].name"); print('뽑힌 이야기:', info)
    pg.evaluate(BOT); t0=time.time(); attempts=0; last=-1
    while time.time()-t0<480:
        time.sleep(0.15)
        s=pg.evaluate("""()=>{ if(DLG){ DLG.close(); return "dlg"; }
          const m=document.querySelector('.modal-wrap:not(.out)'); if(m){ const b=m.querySelector('.btn.pink')||m.querySelector('.btn.yellow')||m.querySelector('.m-btns .btn'); b.click(); return 'modal'; }
          if(document.querySelector('.ending')) return 'ending';
          const g=document.querySelector('.story.map #go'); if(g){ g.click(); return 'go:'+Save.d.story.stage; }
          return 'play'; }""")
        if s.startswith('go:'):
            attempts+=1; st=int(s[3:])
            if st!=last: print(f'  {st+1}장 도전 시작 ({time.time()-t0:.0f}s, 누적 시도 {attempts})'); last=st
        if s=='ending': break
    end=pg.evaluate("()=>document.querySelector('.end-card') ? document.querySelector('.end-card').innerText.replace(/\\n+/g,' · ') : 'NO ENDING'")
    print('엔딩 화면:', end); print('총 시도', attempts, f'{time.time()-t0:.0f}s')
    pg.screenshot(path='/home/claude/build/shots/story_ending.png')
    b.close()
print('ERRORS',len(errs)); [print(' ',e) for e in errs[:10]]
