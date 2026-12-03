"""한 기기로 같이 하기(핫시트) 6게임 + 일반 속도(터보 끔) 점검"""
import time, sys
from playwright.sync_api import sync_playwright
URL='file:///home/claude/build/dist/index.html'
BOT="""window.__bot=setInterval(()=>{ const m=document.querySelector('.modal-wrap:not(.out)');
 if(m){ if(m.querySelector('.curtain')){ m.querySelector('.m-btns .btn').click(); window.__curt=(window.__curt||0)+1; } return; }
 const els=[...document.querySelectorAll('#table:not(.covered) [data-act], #bar:not(.covered) [data-act], #bar:not(.covered) [data-ui], #table:not(.covered) [data-ui]')].filter(e=>!e.disabled&&!(e.dataset.act||'').includes('leave'));
 if(!els.length) return; const a=els.filter(e=>e.dataset.act); const pool=(a.length&&Math.random()<.85)?a:els; pool[Math.floor(Math.random()*pool.length)].click(); },30);"""
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':844,'height':390},device_scale_factor=2).new_page()
    pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(URL+'?turbo'); pg.wait_for_selector('#go'); pg.evaluate("()=>document.querySelector('#go').click()")
    for g,h,ai in [('hilo',2,0),('thief',2,1),('onecard',3,0),('hula',3,1),('blackjack',2,1),('indian',2,0),('holdem',2,1)]:
        pg.evaluate(f"""()=>{{ window.__curt=0; window.__res=null; const P=[]; for(let i=0;i<{h};i++) P.push({{name:'사람'+(i+1),av:AVATARS[i],kind:'local'}});
          for(let i=0;i<{ai};i++) P.push({{name:'AI'+(i+1),av:'1f916',kind:'ai',pers:'cool',level:1}});
          runMatch('{g}',P,{{mode:'hot',dealer:DEALER}}).then(r=>window.__res=r||'abort'); }}""")
        time.sleep(0.3); pg.evaluate(BOT); t0=time.time()
        while time.time()-t0<200 and not pg.evaluate("()=>!!window.__res"): time.sleep(0.2)
        r=pg.evaluate("()=>JSON.stringify(window.__res)"); c=pg.evaluate("()=>window.__curt"); pg.evaluate("()=>clearInterval(window.__bot)")
        print(f'  {g}: {time.time()-t0:.1f}s 결과 {r[:60]} · 가림막 표시 {c}회')
    # 일반 속도: 스토리 카드 뽑기 애니메이션 + 원카드 몇 턴
    pg.goto(URL); pg.wait_for_selector('#go'); pg.evaluate("()=>document.querySelector('#go').click()"); time.sleep(0.5)
    pg.evaluate("()=>{ Save.d.story=null; storyDraw(); }"); t0=time.time()
    pg.wait_for_selector('#dgo:not(.hidden)',timeout=20000); print(f'  일반 속도 스토리 추첨 애니메이션: {time.time()-t0:.1f}s, 결과', pg.evaluate("()=>document.querySelector('#dres').innerText.replace(/\\n/g,' ')"))
    pg.evaluate("()=>document.querySelector('#dgo').click()"); time.sleep(1.5); pg.screenshot(path='/home/claude/build/shots/normal_prologue.png')
    pg.evaluate("()=>DLG&&DLG.close()"); time.sleep(0.6); pg.evaluate("()=>document.querySelector('#go').click()"); time.sleep(1.0)
    for _ in range(4): pg.evaluate("()=>DLG&&DLG.next()"); time.sleep(0.4)
    pg.evaluate("()=>DLG&&DLG.close()"); time.sleep(2)
    pg.evaluate(BOT); time.sleep(12); pg.screenshot(path='/home/claude/build/shots/normal_story_game.png'); pg.evaluate("()=>clearInterval(window.__bot)")
    print('  일반 속도 스토리 1장 진행 중 화면:', pg.evaluate("()=>document.querySelector('.topbar .ttl').innerText"))
    b.close()
print('ERRORS',len(errs)); [print(' ',e) for e in errs[:10]]
