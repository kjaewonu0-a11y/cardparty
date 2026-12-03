"""헤드리스 크롬으로 각 게임을 자동 플레이하며 오류·레이아웃 확인."""
import sys, time, json, os
from playwright.sync_api import sync_playwright

HTML = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/build/dist/index.html'
SHOTS = '/home/claude/build/shots'
os.makedirs(SHOTS, exist_ok=True)
GAMES = os.environ.get('GAMES', 'hilo,thief,onecard,hula,blackjack,indian,holdem').split(',')
BOT = """
window.__bot = setInterval(() => {
  if (document.querySelector('.modal-wrap')) return;
  const els = [...document.querySelectorAll('#table [data-act], #bar [data-act], #bar [data-ui], #table [data-ui]')].filter(e => !e.disabled);
  if (!els.length) return;
  const acts = els.filter(e => e.dataset.act && !e.dataset.act.includes('leave'));
  const pool = (acts.length && Math.random() < 0.85) ? acts : els;
  pool[Math.floor(Math.random() * pool.length)].click();
}, 25);
"""
errors = []
def click(page, sel): page.evaluate('s => document.querySelector(s).click()', sel)

def overflow_check(page, tag):
    """화면 밖으로 넘치거나 겹치는 요소 확인"""
    r = page.evaluate("""() => {
      const W = innerWidth, H = innerHeight, out = [];
      for (const e of document.querySelectorAll('#app .btn, #app .seat, #app .card, #app .msg, #app .topbar, #bar')) {
        const b = e.getBoundingClientRect(); if (!b.width) continue;
        if (b.left < -2 || b.right > W + 2 || b.bottom > H + 2) out.push((e.className||e.tagName) + ' ' + Math.round(b.left) + ',' + Math.round(b.top) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
      }
      const t = document.querySelector('#table'); const sc = t ? t.scrollHeight - t.clientHeight : 0;
      return {out: out.slice(0, 8), n: out.length, tableOverflow: sc};
    }""")
    if r['n'] or r['tableOverflow'] > 4:
        print(f'  [layout:{tag}] offscreen={r["n"]} tableOverflow={r["tableOverflow"]} {r["out"][:4]}')
    return r

def run(vw, vh, games, shots=True, rounds=1):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(f'{vw}x{vh} pageerror: {e}'))
        page.on('console', lambda m: m.type in ('error', 'warning') and errors.append(f'{vw}x{vh} console.{m.type}: {m.text}'))
        page.goto('file://' + HTML + '?turbo')
        page.wait_for_selector('#go')
        if shots: (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_title.png')
        click(page, '#go'); page.wait_for_selector('.home')
        if shots: (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_home.png'); overflow_check(page, 'home')
        for g in games:
            for rd in range(rounds):
                page.evaluate("()=>{ Save.d.coins = 2000; scrFree(); }")
                page.wait_for_selector(f'.gtile[data-g="{g}"]')
                if shots and g == games[0] and rd == 0: (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_list.png')
                click(page, f'.gtile[data-g="{g}"]')
                page.wait_for_selector('.modal')
                if shots and rd == 0: (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_{g}_setup.png')
                click(page, '.m-btns .btn.yellow')
                page.wait_for_selector('#table')
                page.evaluate(BOT)
                t0 = time.time(); shot_mid = False; layout_done = 0
                while time.time() - t0 < 240:
                    time.sleep(0.15)
                    if not shot_mid and time.time() - t0 > 0.8:
                        if shots and rd == 0: (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_{g}_play.png')
                        shot_mid = True
                    if layout_done < 3 and time.time() - t0 > 0.5 + layout_done:
                        overflow_check(page, g); layout_done += 1
                    txt = page.evaluate("() => { const m = document.querySelector('.modal-wrap:not(.out) .modal'); return m && document.querySelector('#table') ? m.innerText : ''; }")
                    if '보유 코인' in txt:
                        if shots and rd == 0: (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_{g}_result.png')
                        print(f'  {g} #{rd+1}: done in {time.time()-t0:.1f}s · ' + txt.replace(chr(10), ' ')[:60])
                        break
                    if txt and not page.query_selector('#table'):
                        break
                else:
                    print(f'  {g}: TIMEOUT'); (time.sleep(0.45), page.screenshot)[1](path=f'{SHOTS}/{vw}x{vh}_{g}_timeout.png')
                page.evaluate("()=>clearInterval(window.__bot)")
                btns = page.query_selector_all('.m-btns .btn')
                if btns: page.evaluate('()=>document.querySelector(".m-btns .btn").click()')
                time.sleep(0.3)
        b.close()

if __name__ == '__main__':
    vw, vh = (int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else '390x844').split('x'))
    games = sys.argv[3].split(',') if len(sys.argv) > 3 else GAMES
    rounds = int(sys.argv[4]) if len(sys.argv) > 4 else 1
    run(vw, vh, games, shots=True, rounds=rounds)
    print('ERRORS:', len(errors))
    for e in errors[:30]: print(' ', e)
