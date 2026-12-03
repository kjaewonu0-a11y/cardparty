"""메뉴·스토리·함께하기·설정·규칙 화면 순회 캡처"""
import sys, time, os
from playwright.sync_api import sync_playwright
HTML='/home/claude/build/dist/index.html'
vw,vh=(int(x) for x in sys.argv[1].split('x'))
OUT='/home/claude/build/shots/tour'; os.makedirs(OUT,exist_ok=True)
errs=[]
def shot(pg,name): time.sleep(0.5); pg.screenshot(path=f'{OUT}/{vw}x{vh}_{name}.png')
def ev(pg,js): return pg.evaluate(js)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':vw,'height':vh},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('file://'+HTML+'?turbo'); pg.wait_for_selector('#go'); ev(pg,"()=>document.querySelector('#go').click()")
    ev(pg,"()=>scrStory()"); shot(pg,'story_intro')
    ev(pg,"()=>document.querySelector('#book').click()"); shot(pg,'ebook'); ev(pg,"()=>UI.closeModal()")
    ev(pg,"()=>storyDraw()"); time.sleep(1.5); shot(pg,'draw')
    ev(pg,"()=>document.querySelector('#dgo').click()"); time.sleep(0.6); shot(pg,'prologue')
    ev(pg,"()=>DLG&&DLG.close()"); time.sleep(0.5); shot(pg,'map')
    ev(pg,"()=>{Save.d.story.stage=3; Save.save(); storyMap();}"); shot(pg,'map3')
    ev(pg,"()=>document.querySelector('#go').click()"); time.sleep(0.6); shot(pg,'stage_dialog')
    ev(pg,"()=>DLG&&DLG.close()"); time.sleep(1.2); shot(pg,'stage_game')
    ev(pg,"()=>{ if(CUR) CUR.kill(); Save.d.story.stage=6; storyEnding(); }"); time.sleep(0.5); ev(pg,"()=>DLG&&DLG.close()"); shot(pg,'ending')
    ev(pg,"()=>scrRules('onecard')"); shot(pg,'rules_onecard')
    ev(pg,"()=>scrRules('holdem')"); ev(pg,"()=>document.querySelector('.rules-body').scrollIntoView()"); shot(pg,'rules_holdem')
    ev(pg,"()=>scrSettings()"); shot(pg,'settings')
    ev(pg,"()=>scrTogether()"); shot(pg,'together')
    ev(pg,"()=>document.querySelector('#hot').click()"); shot(pg,'hotsetup')
    ev(pg,"()=>UI._modal.done(false)")
    ev(pg,"()=>{ const h=new NetHost({sub(){},pub(){},handlers:[],close(){}}, 'ABCDE'); h.clients.set('x',{name:'친구',av:'1f431',seen:Date.now()}); h.screen(); h.lobbyChanged(); window.__h=h; }"); shot(pg,'lobby_host')
    ev(pg,"()=>{ clearInterval(__h.timer); rulesModal('blackjack'); }"); shot(pg,'rules_modal')
    b.close()
print('errors',errs[:10])
