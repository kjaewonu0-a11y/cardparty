"""셔플 무작위성 검사: (1) 통계 검사 (2) 앱을 새로 켤 때마다 첫 판이 다른지"""
import json, time, math
from playwright.sync_api import sync_playwright
HTML = 'file:///home/claude/build/dist/index.html'
STAT = """() => {
  const N = 100000, M = new Float64Array(52 * 52), first = new Float64Array(52), seen = new Set();
  let adj = 0;
  const base = newDeck(); const idx = new Map(base.map((c, i) => [c.id, i]));
  for (let t = 0; t < N; t++) {
    const d = RNG.shuffle(base.slice());
    let key = '';
    for (let p = 0; p < 52; p++) { const k = idx.get(d[p].id); M[p * 52 + k]++; key += String.fromCharCode(65 + k); if (p && idx.get(d[p - 1].id) + 1 === k) adj++; }
    first[idx.get(d[0].id)]++; seen.add(key);
  }
  const E = N / 52; let chiM = 0, chiF = 0;
  for (const v of M) chiM += (v - E) ** 2 / E;
  for (const v of first) chiF += (v - E) ** 2 / E;
  // 작은 범위 균등성 (주사위 1~6, 1천만 번이 아니라 60만 번)
  const dice = new Array(6).fill(0); for (let i = 0; i < 600000; i++) dice[RNG.int(6)]++;
  let chiD = 0; for (const v of dice) chiD += (v - 100000) ** 2 / 100000;
  return { N, chiM, dfM: 51 * 51, chiF, dfF: 51, unique: seen.size, adjRate: adj / N, adjExp: 51 / 52, chiD, dice, crypto: RNG.hasCrypto };
}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(); pg.goto(HTML); pg.wait_for_selector('#go')
    r = pg.evaluate(STAT)
    zM = (r['chiM'] - r['dfM']) / math.sqrt(2 * r['dfM'])
    print(f"[통계] 셔플 {r['N']:,}회 · 암호학적 난수 사용: {r['crypto']}")
    print(f"  위치×카드 분포 카이제곱 {r['chiM']:.0f} (자유도 {r['dfM']}, z={zM:+.2f}; |z|<3이면 정상)")
    print(f"  첫 장 분포 카이제곱 {r['chiF']:.1f} (자유도 51, 1% 기준 76.2 미만이면 정상)")
    print(f"  서로 다른 순서: {r['unique']:,} / {r['N']:,}")
    print(f"  원래 순서대로 붙어 나온 쌍: 회당 {r['adjRate']:.3f} (이론값 {r['adjExp']:.3f})")
    print(f"  주사위(1~6) 60만 회 카이제곱 {r['chiD']:.2f} (자유도 5, 1% 기준 15.1 미만) · {r['dice']}")
    b.close()

    # 새로 켤 때마다 첫 판 비교: 매번 새 브라우저 프로필(저장소 없음)로 실행
    hands, stories = [], []
    for k in range(20):
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page()
        pg.goto(HTML + '?turbo'); pg.wait_for_selector('#go')
        pg.evaluate("()=>document.querySelector('#go').click()"); time.sleep(0.2)
        pg.evaluate("()=>scrFree()"); time.sleep(0.2)
        pg.evaluate("()=>document.querySelector('.gtile[data-g=\"onecard\"]').click()"); time.sleep(0.3)
        pg.evaluate("()=>document.querySelector('.m-btns .btn.yellow').click()"); time.sleep(0.6)
        h = pg.evaluate("()=>CUR.S.hands[0].map(c=>c.s+c.r).join(' ') + ' | 바닥 ' + CUR.S.pile[0].s + CUR.S.pile[0].r")
        hands.append(h)
        pg.evaluate("()=>{CUR.kill(); scrStory()}"); time.sleep(0.2)
        pg.evaluate("()=>storyDraw()"); time.sleep(0.8)
        stories.append(pg.evaluate("()=>Save.d.story ? (Save.d.story.si+1)+'-'+(Save.d.story.vi+1) : '?'"))
        b.close()
    print(f"\n[새로 켤 때마다] 원카드 첫 손패 20회 → 서로 다른 경우 {len(set(hands))}/20")
    for h in hands[:5]: print('  ', h)
    print(f"  스토리 첫 추첨(이야기-전개) 20회: {' '.join(stories)} → 서로 다른 조합 {len(set(stories))}")
