"""훌라 화면 검사: 규칙 선택, 전투 훌라 땡큐 타임(레이스), 등록 전 붙이기 막힘, 규칙서."""
import time, json
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/build/dist/index.html'
R, errs = {}, []
P_JS = "const P = s => s.split(' ').map(t => ({ r: ({A:1,K:13,Q:12,J:11,T:10})[t[0]] || +t[0], s: t[1], id: cardId() }));"
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(URL); pg.wait_for_selector('#go'); pg.evaluate("()=>{ document.querySelector('#go').click(); Save.d.coins = 5000; Save.d.speed = 1; }"); time.sleep(0.4)
    # 1) 시작 설정: 규칙 선택
    pg.evaluate("()=>{ freeSetup('hula'); }"); pg.wait_for_selector('[data-seg=rule]'); time.sleep(0.4)
    print("step", '규칙 선택지', flush=True); R['규칙 선택지'] = pg.evaluate("()=>[...document.querySelectorAll('[data-seg=rule] button')].map(b=>b.textContent+(b.classList.contains('on')?'(기본)':''))")
    pg.screenshot(path='/tmp/hu_setup.png')
    pg.evaluate("()=>{ [...document.querySelectorAll('.m-btns .btn')].find(b=>b.textContent==='규칙').click(); }"); time.sleep(0.6)
    print("step", '규칙서 탭', flush=True); R['규칙서 탭'] = pg.evaluate("()=>document.querySelector('.modal').innerText.split('\\n').filter(x=>x.trim()).slice(0,3)")
    pg.screenshot(path='/tmp/hu_rules.png')
    pg.evaluate("()=>{ document.querySelectorAll('.modal-wrap').forEach(m=>m.remove()); UI._modal=null; }")
    # 2) 전투 훌라: AI가 6♣를 버림 → 내가 4♣5♣로 땡큐 타임
    pg.evaluate("() => { " + P_JS + """ const orig = GAMES.hula.setup; GAMES.hula.setup = function (Pl, o) { const S = orig.call(this, Pl, o);
        S.hands[0] = P('4C 5C KD QH 9S 9H 3D'); S.hands[1] = P('6C 2D'); S.reg[1] = true; S.turn = 1; S.phase = 'play'; GAMES.hula.setup = orig; return S; };
        playFree('hula', { n: 1, lv: 2, stake: 100, rule: 'battle' }); }""")
    pg.wait_for_selector('.hu-timer', timeout=8000); time.sleep(0.5)
    print("step", '땡큐 타임 표시', flush=True); R['땡큐 타임 표시'] = pg.evaluate("()=>({ msg: document.querySelector('#table .msg').textContent, btns: [...document.querySelectorAll('#bar .btn')].map(b=>b.textContent.trim()), top: document.querySelector('.disc .card').className.includes('dxrec') })")
    pg.screenshot(path='/tmp/hu_race.png')
    pg.evaluate("()=>[...document.querySelectorAll('#bar .btn')].find(b=>b.textContent.trim()==='땡큐!').click()"); time.sleep(0.8)
    print("step", '땡큐 후', flush=True); R['땡큐 후'] = pg.evaluate("()=>({ turn: CUR.S.turn, phase: CUR.S.phase, melds: CUR.S.melds.map(m=>m.cards.map(c=>c.r+c.s).join(' ')), hand: CUR.S.hands[0].length, reg: CUR.S.reg[0] })")
    pg.evaluate("()=>{ CUR.kill && CUR.kill(); document.querySelectorAll('.modal-wrap').forEach(m=>m.remove()); UI._modal=null; scrFree(); }"); time.sleep(0.4)
    # 3) 시간 초과: 아무도 안 누르면 다음 차례 (AI 없음)
    pg.evaluate("() => { " + P_JS + """ const orig = GAMES.hula.setup; GAMES.hula.setup = function (Pl, o) { const S = orig.call(this, Pl, o);
        S.hands[0] = P('4C 5C KD QH 9S 9H 3D'); S.hands[1] = P('6C 2D'); S.reg[1] = true; S.turn = 1; S.phase = 'play'; GAMES.hula.setup = orig; return S; };
        Save.d.speed = 2; playFree('hula', { n: 1, lv: 2, stake: 100, rule: 'battle' }); }""")
    pg.wait_for_selector('.hu-timer', timeout=8000); t0 = time.time()
    pg.wait_for_function("()=>CUR && CUR.S && CUR.S.phase === 'start' && CUR.S.turn === 0", timeout=12000)
    print("step", '5초 지나면 내 차례로', flush=True); R['5초 지나면 내 차례로'] = round(time.time() - t0, 1)
    print("step", '내 차례 버튼', flush=True); R['내 차례 버튼'] = pg.evaluate("()=>[...document.querySelectorAll('#bar .btn')].map(b=>b.textContent.trim()+(b.disabled?'(꺼짐)':''))")
    pg.evaluate("()=>{ CUR.kill && CUR.kill(); document.querySelectorAll('.modal-wrap').forEach(m=>m.remove()); UI._modal=null; scrFree(); }"); time.sleep(0.4)
    # 4) 등록 전 붙이기 막힘
    pg.evaluate("() => { " + P_JS + """ const orig = GAMES.hula.setup; GAMES.hula.setup = function (Pl, o) { const S = orig.call(this, Pl, o);
        S.hands[0] = P('9D KC QH 2S 3H 4D JC'); S.melds = [{ o: 1, k: 'set', cards: P('9S 9H 9C') }]; S.reg[1] = true; S.turn = 0; S.phase = 'start'; GAMES.hula.setup = orig; return S; };
        Save.d.speed = 1; playFree('hula', { n: 1, lv: 1, stake: 100, rule: 'classic' }); }""")
    pg.wait_for_selector('#bar .btn'); time.sleep(0.4)
    pg.evaluate("()=>[...document.querySelectorAll('#bar .btn')].find(b=>b.textContent.includes('덱에서')).click()"); time.sleep(0.6)
    pg.evaluate("()=>[...document.querySelectorAll('.my-hand .card')].find(c=>c.textContent.includes('9')).click()"); time.sleep(0.3)
    print("step", '등록 전 9 선택', flush=True); R['등록 전 9 선택'] = pg.evaluate("()=>({ msg: document.querySelector('#table .msg').textContent, attach: [...document.querySelectorAll('#bar .btn')].find(b=>b.textContent.includes('붙이기')).disabled })")
    pg.screenshot(path='/tmp/hu_noattach.png')
    pg.evaluate("()=>{ CUR.kill && CUR.kill(); document.querySelectorAll('.modal-wrap').forEach(m=>m.remove()); UI._modal=null; scrFree(); }"); time.sleep(0.4)
    # 5) 7 두 장 선택 → 따로 등록 / 붙일 곳 고르기
    pg.evaluate("() => { " + P_JS + """ const orig = GAMES.hula.setup; GAMES.hula.setup = function (Pl, o) { const S = orig.call(this, Pl, o);
        S.hands[0] = P('7S 7H 9D KC 2S 3H 4D'); S.melds = [{ o: 1, k: 'set', cards: P('9S 9H 9C') }, { o: 1, k: 'run', cards: P('6D 7D 8D') }]; S.reg[1] = true; S.reg[0] = true;
        S.turn = 0; S.phase = 'play'; GAMES.hula.setup = orig; return S; };
        playFree('hula', { n: 1, lv: 1, stake: 100, rule: 'classic' }); }""")
    pg.wait_for_selector('#bar .btn'); time.sleep(0.5)
    for _ in range(2):
        pg.evaluate("()=>{ const c=[...document.querySelectorAll('.my-hand .card')].find(c=>/^7/.test(c.textContent.trim()) && !c.classList.contains('sel')); c && c.click(); }"); time.sleep(0.25)
    print("step", flush=True); R['7 두 장 고름'] = pg.evaluate("()=>({ msg: document.querySelector('#table .msg').textContent, meldBtn: !([...document.querySelectorAll('#bar .btn')].find(b=>b.textContent.trim()==='등록').disabled) })")
    pg.evaluate("()=>[...document.querySelectorAll('#bar .btn')].find(b=>b.textContent.trim()==='등록').click()"); time.sleep(0.5)
    R['등록 결과'] = pg.evaluate("()=>CUR.S.melds.map(m=>m.k+':'+m.cards.map(c=>c.r+c.s).join(' '))")
    pg.evaluate("()=>[...document.querySelectorAll('.my-hand .card')].find(c=>c.textContent.includes('9')).click()"); time.sleep(0.3)
    R['9 고름'] = pg.evaluate("()=>({ msg: document.querySelector('#table .msg').textContent, fit: document.querySelectorAll('.hu-meld.fit').length })")
    pg.screenshot(path='/tmp/hu_pick.png')
    pg.evaluate("()=>document.querySelectorAll('.hu-meld.fit')[1].click()"); time.sleep(0.3)
    pg.evaluate("()=>[...document.querySelectorAll('#bar .btn')].find(b=>b.textContent.trim()==='붙이기').click()"); time.sleep(0.5)
    R['붙인 결과'] = pg.evaluate("()=>CUR.S.melds.map(m=>m.k+':'+m.cards.map(c=>c.r+c.s).join(' '))")
    b.close()
print(json.dumps(R, ensure_ascii=False, indent=1)); print('errors', errs[:5])
