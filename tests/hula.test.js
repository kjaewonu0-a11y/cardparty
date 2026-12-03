// 훌라 규칙 단위 테스트 + AI끼리 대량 시뮬레이션 (DOM 없이)
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = '/home/claude/build/src';
const store = {};
const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, crypto: globalThis.crypto, TextEncoder, TextDecoder, URLSearchParams,
  window: {}, location: { search: '' }, IMG: {}, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v },
  document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, body: { appendChild() {} } }, navigator: {}, innerWidth: 800, innerHeight: 400 };
vm.createContext(ctx);
for (const f of ['engine.js', 'games1.js', 'games2.js', 'dxm.js', 'games3.js', 'data.js']) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
vm.runInContext('Save.load(); this.G = GAMES; this.HU = HU; this.RNG = RNG;', ctx);
const { G, HU, RNG } = ctx;
let pass = 0, fail = 0, id = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };
const P = s => s.split(' ').map(t => ({ r: { A: 1, K: 13, Q: 12, J: 11, T: 10 }[t[0]] || +t[0], s: t[1], id: 'c' + (id++) }));

// --- 등록 판정
ok(HU.kind(P('9S 9H 9C')) === 'set', 'set of 3');
ok(HU.kind(P('9S 9H 9C 9D')) === 'set', 'set of 4');
ok(HU.kind(P('9S 9H')) === null, 'pair is not a meld');
ok(HU.kind(P('4D 5D 6D')) === 'run', 'run');
ok(HU.kind(P('QD KD AD')) === 'run', 'Q-K-A run');
ok(HU.kind(P('KD AD 2D')) === 'run', 'K-A-2 wrap run');
ok(HU.kind(P('4D 5D 6S')) === null, 'mixed suit is not a run');
ok(HU.kind(P('4D 6D 7D')) === null, 'gap is not a run');
ok(HU.kind(P('7H')) === 'seven', 'single 7');
ok(HU.kind(P('7H 7S')) === 'seven', 'two 7s');
ok(HU.kind(P('3H')) === null, 'single non-7');
ok(HU.runOrder(P('2D KD AD')).map(c => c.r).join() === '13,1,2', 'wrap ordering K-A-2');
// 붙이기
const run = { k: 'run', cards: P('4D 5D 6D') }, set = { k: 'set', cards: P('9S 9H 9C') }, sev = { k: 'seven', cards: P('7S') };
ok(HU.fits(run, P('7D')) === 'run' && HU.fits(run, P('3D')) === 'run', 'extend run both ends');
ok(!HU.fits(run, P('8D')), 'cannot extend run with gap');
ok(HU.fits(set, P('9D')) === 'set', 'complete set to 4');
ok(!HU.fits(set, P('9D 9D')), 'set cannot exceed 4');
ok(HU.fits(sev, P('7H')) === 'seven', 'bundle 7s');
ok(HU.fits(sev, P('6S 8S')) === 'run', 'single 7 + 6,8 same suit → run');
ok(!HU.fits(sev, P('6S')), 'single 7 + only 6 is not valid');
// 최선 조합
const h1 = P('9S 9H 9C 4D 5D 6D 7H KS');
const b1 = HU.best(h1); ok(HU.sum(b1.ms.flat()) === 9 * 3 + 15 + 14, 'best melds take set, run and 7 (' + HU.sum(b1.ms.flat()) + ')');
const h2 = P('4D 5D 6D 6S 6H');      // 6D를 연속과 같은 숫자 중 어디에 쓸지
const b2 = HU.best(h2); ok(b2.ms.flat().length === 3, 'overlap choose one meld');
ok(HU.thankMeld(P('4C 5C KD'), P('6C')[0]) !== null, 'thank with run');
ok(HU.thankMeld(P('4C 9C KD'), P('6C')[0]) === null, 'no thank');
ok(HU.thankMeld(P('2S 3D'), P('7C')[0]) !== null, 'discarded 7 can always be thanked');
ok(HU.sum(P('7S AH KD'), true) === 28 && HU.sum(P('7S AH KD'), false) === 21, '7 counts 14 in hand, 7 for blast');

// --- AI끼리 대량 대전: 끝나는지, 카드 수 보존, 결과 분포
function play(n, lv, dxSeat = -1) {
  const players = Array.from({ length: n }, (_, i) => ({ kind: 'ai', level: lv, name: 'p' + i }));
  const S = G.hula.setup(players, {}); S.hum = S.hum.map((_, i) => i === dxSeat);
  let steps = 0;
  while (!S.over && steps < 5000) {
    const pr = G.hula.next(S); if (!pr) break;
    let a;
    if (pr.seat === dxSeat) {
      if (pr.type === 'tq') { const d = G.hula.dxm(S, pr.seat, pr); a = { t: d.act }; } else {
      const d = G.hula.dxm(S, pr.seat, pr);
      if (pr.type === 'start') a = pr.opts.s7 ? { t: 'seven4' } : pr.opts.blast ? { t: 'blast' } : d.stop ? { t: 'stop' } : { t: d.pick === 'take' && S.pile.length ? 'take' : 'draw' };
      else {
        const h = S.hands[pr.seat], b = HU.best(h), at = HU.attachOne(h, S.melds);
        if (b.ms.length) a = { t: 'automeld' }; else if (at) a = { t: 'attach', ids: at.ids, to: at.to }; else a = { t: 'discard', id: d.rec[0] };
      } }
    } else a = G.hula.ai(S, pr.seat, pr, lv);
    const ev = G.hula.act(S, pr.seat, a, pr);
    if (ev === false) { console.log('invalid act', pr.type, a); return null; }
    const tot = S.deck.length + S.pile.length + S.hands.reduce((x, h) => x + h.length, 0) + S.melds.reduce((x, m) => x + m.cards.length, 0);
    if (tot !== 52) { console.log('card count', tot); return null; }
    for (const m of S.melds) if (!HU.kind(m.cards)) { console.log('bad meld', m.cards.map(c => c.r + c.s)); return null; }
    steps++;
  }
  if (!S.over) return null;
  return { S, res: G.hula.result(S), steps };
}
const how = {}; let bad = 0, totalSteps = 0;
for (let i = 0; i < 1500; i++) {
  const r = play(2 + (i % 4), i % 3); if (!r) { bad++; continue; }
  how[r.S.how] = (how[r.S.how] || 0) + 1; totalSteps += r.steps;
  const pl = r.res.places; if (new Set(pl).size !== r.S.n || pl.length !== r.S.n) { bad++; console.log('places', pl); }
}
ok(bad === 0, 'all AI games valid and finished (bad ' + bad + ')');
console.log('끝난 방식:', JSON.stringify(how), '평균 행동 수', Math.round(totalSteps / 1500));
// 기계 신 승률 (4인, 보통 AI 상대)
for (const lv of [1, 2]) {
  let w = 0, N = 200; const t0 = Date.now();
  for (let i = 0; i < N; i++) { const r = play(4, lv, 0); if (r && r.res.places[0] === 0) w++; }
  let w0 = 0; for (let i = 0; i < N; i++) { const r = play(4, lv); if (r && r.res.places[0] === 0) w0++; }
  console.log(`(${((Date.now() - t0) / 1000).toFixed(0)}s) 4인 vs AI lv${lv}: 일반 AI 자리 0 승률 ${(w0 / N * 100).toFixed(1)}% · 기계 신 ${(w / N * 100).toFixed(1)}% (${N}판)`);
}
console.log(`\n통과 ${pass} / 실패 ${fail}`);
