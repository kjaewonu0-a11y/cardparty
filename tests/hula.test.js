// 훌라 규칙 검사: 한국식(한게임·넷마블·나무위키) 규칙을 장면별로 확인 + AI끼리 대량 시뮬레이션
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = '/home/claude/build/src', store = {};
const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, crypto: globalThis.crypto, TextEncoder, TextDecoder, URLSearchParams, Date,
  window: {}, location: { search: '' }, IMG: {}, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v },
  document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, body: { appendChild() {} } }, navigator: {}, innerWidth: 800, innerHeight: 400 };
vm.createContext(ctx);
for (const f of ['engine.js', 'games1.js', 'games2.js', 'dxm.js', 'games3.js', 'data.js']) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
vm.runInContext('Save.load(); this.G = GAMES.hula; this.HU = HU;', ctx);
const { G, HU } = ctx;
let pass = 0, fail = 0, id = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('  ✗', msg); } };
const P = s => s.trim().split(/\s+/).map(t => ({ r: { A: 1, K: 13, Q: 12, J: 11, T: 10 }[t[0]] || +t[0], s: t[1], id: 'c' + (id++) }));
const rank = cs => cs.map(c => c.r).join(',');
function scene(hands, { pile = '', deckCards = 'KS QS JS TS 9S 8S 6S 5S 4S 3S 2S AS', turn = 0, reg = [], kinds = null, rule = 'battle' } = {}) {
  const players = hands.map((_, i) => ({ kind: kinds ? kinds[i] : (i === 0 ? 'local' : 'ai'), level: 2, name: 'p' + i }));
  const S = G.setup(players, { rule });
  S.hands = hands.map(P); S.pile = pile ? P(pile) : []; S.deck = P(deckCards); S.melds = [];
  S.turn = turn; S.phase = 'start'; S.reg = hands.map((_, i) => reg.includes(i)); S.played = hands.map(() => true);
  return S;
}
const act = (S, seat, a) => G.act(S, seat, a, G.next(S));

console.log('[1] 등록 조건');
ok(HU.kind(P('9S 9H 9C')) === 'set', '같은 숫자 3장');
ok(HU.kind(P('9S 9H 9C 9D')) === 'set', '같은 숫자 4장');
ok(HU.kind(P('9S 9H')) === null, '2장은 등록 불가');
ok(HU.kind(P('4D 5D 6D')) === 'run', '같은 무늬 연속 3장');
ok(HU.kind(P('QD KD AD')) === 'run', 'Q-K-A');
ok(HU.kind(P('KD AD 2D')) === 'run', 'K-A-2 (한 바퀴)');
ok(HU.kind(P('4D 5D 6S')) === null, '무늬 섞이면 연속 아님');
ok(HU.kind(P('7H')) === 'seven', '7은 한 장 등록');
ok(HU.kind(P('7H 7S')) === null, '7 두 장은 한 묶음으로 등록 불가');
ok(HU.kind(P('7H 7S 7D')) === 'set', '7 세 장은 같은 숫자 묶음(땡큐용)');
ok(HU.kind(P('3H')) === null, '7 아닌 한 장은 불가');

console.log('[2] 붙이기 조건');
const run = { k: 'run', cards: P('4D 5D 6D') }, set = { k: 'set', cards: P('9S 9H 9C') }, sev = { k: 'seven', cards: P('7S') };
ok(HU.fits(run, P('7D')) && HU.fits(run, P('3D')), '연속 양 끝');
ok(!HU.fits(run, P('8D')), '연속 중간 건너뛰기 불가');
ok(HU.fits(set, P('9D')) === 'set', '같은 숫자 4장째');
ok(!HU.fits({ k: 'set', cards: P('9S 9H 9C 9D') }, P('9D')), '같은 숫자 5장 불가');
ok(!HU.fits(sev, P('7H')), '7 한 장짜리 등록에 다른 7은 못 붙임');
ok(HU.fits({ k: 'set', cards: P('7S 7H 7D') }, P('7C')) === 'set', '7 세 장 묶음에는 네 번째 7');
ok(HU.fits(sev, P('6S')) === 'run' && HU.fits(sev, P('8S')) === 'run', '7에 같은 무늬 6·8 한 장씩');
ok(!HU.fits(sev, P('6H')), '7에 다른 무늬 6 불가');
ok(HU.fits({ k: 'run', cards: P('6S 7S') }, P('5S')) === 'run', '7에서 자란 연속에 계속 붙이기');

{ const S = scene(['9D 2C 3C', 'AS 2S 3S'], { reg: [1] }); S.melds = [{ o: 1, k: 'set', cards: P('9S 9H 9C') }]; act(S, 0, { t: 'draw' });
  ok(act(S, 0, { t: 'attach', ids: [S.hands[0][0].id], to: 0 }) === false, '등록 안 한 사람은 붙이기 불가');
  S.hands[0].push(...P('7H')); act(S, 0, { t: 'meld', ids: [S.hands[0][S.hands[0].length - 1].id] });
  ok(act(S, 0, { t: 'attach', ids: [S.hands[0][0].id], to: 0 }) !== false, '등록(7 한 장)한 뒤에는 남의 등록에 붙이기 가능'); }

{ const S = scene(['7S 7H 2C 3D', 'AS 2S 3S'], { reg: [] }); act(S, 0, { t: 'draw' });
  act(S, 0, { t: 'meld', ids: S.hands[0].filter(c => c.r === 7).map(c => c.id) });
  ok(S.melds.length === 2 && S.melds.every(m => m.cards.length === 1 && m.cards[0].r === 7 && m.k === 'seven'), `7 두 장 선택 → 따로 2개 등록 (${S.melds.map(m => rank(m.cards)).join(' | ')})`); }
{ const S = scene(['7S 7H 7D 2C', 'AS 2S 3S'], { reg: [] }); act(S, 0, { t: 'draw' }); act(S, 0, { t: 'automeld' });
  ok(S.melds.length === 3 && S.melds.every(m => m.cards.length === 1), '모두 등록도 7은 한 장씩'); }
{ const S = scene(['7S 6S 8S 2C', 'AS 2S 3S'], { reg: [] }); act(S, 0, { t: 'draw' });
  act(S, 0, { t: 'meld', ids: S.hands[0].filter(c => c.s === 'S' && c.r >= 6 && c.r <= 8).map(c => c.id) });
  ok(S.melds.length === 1 && rank(S.melds[0].cards) === '6,7,8', '6-7-8 같은 무늬는 연속으로 등록'); }
{ const S = scene(['7S 7H 8S 2C', 'AS 2S 3S'], { reg: [] }); act(S, 0, { t: 'draw' });
  ok(act(S, 0, { t: 'meld', ids: S.hands[0].filter(c => c.r >= 7 && c.r <= 8).map(c => c.id) }) === false, '7·7·8처럼 섞인 건 등록 불가'); }

console.log('[3] 땡큐 (버린 카드 가져오기)');
ok(HU.thankMeld(P('4C 5C KD'), P('6C')[0]), '연속 완성 → 땡큐 가능');
ok(HU.thankMeld(P('9S 9H KD'), P('9C')[0]), '같은 숫자 완성 → 땡큐 가능');
ok(!HU.thankMeld(P('2S 3D'), P('7C')[0]), '7 한 장만으로는 땡큐 불가');
ok(HU.thankMeld(P('7S 7D'), P('7C')[0]), '7 세 장이면 땡큐 가능');
ok(!HU.thankMeld(P('4C 9C KD'), P('6C')[0]), '등록이 안 되면 땡큐 불가');
{ const S = scene(['4C 5C KD QH 2S 3H 9D', 'AS AH 2D 3D 8S 8H JS'], { pile: '6C', rule: 'classic' });
  ok(G.next(S).opts.thank === true, '내 차례: 땡큐 버튼 활성');
  ok(act(S, 0, { t: 'take' }) === false, '등록 없이 그냥 가져오기 불가');
  const ev = act(S, 0, { t: 'thank' });
  ok(ev !== false && S.phase === 'play' && S.melds.length === 1 && rank(S.melds[0].cards) === '4,5,6' && S.hands[0].length === 5 && S.reg[0], '땡큐하면 즉시 등록되고 손패 7→5장'); }
{ const S = scene(['4C 9C KD QH 2S 3H 9D', 'AS AH 2D 3D 8S 8H JS'], { pile: '6C' });
  ok(G.next(S).opts.thank === false && act(S, 0, { t: 'thank' }) === false, '등록 안 되는 카드는 땡큐 불가'); }

console.log('[4] 정통 / 전투 훌라');
{ const S = scene(['6C KD', 'AS AH 2D 3D 8S 8H JS', '4C 5C 2H 3H 9D 9S JD'], { rule: 'classic', reg: [0] }); act(S, 0, { t: 'draw' });
  act(S, 0, { t: 'discard', id: S.hands[0].find(c => c.r === 6).id });
  ok(S.phase === 'start' && S.turn === 1, '정통: 다음 사람 차례로 그냥 넘어감'); }
{ const S = scene(['6C KD', 'AS AH 2D 3D 8S 8H JS', '4C 5C 2H 3H 9D 9S JD'], { reg: [0] }); act(S, 0, { t: 'draw' });
  act(S, 0, { t: 'discard', id: S.hands[0].find(c => c.r === 6).id });
  ok(S.phase === 'play' && S.turn === 2 && S.melds.some(m => m.o === 2), '전투: 순서 건너뛰고 땡큐한 사람 차례'); }
{ const mk = () => { const S = scene(['6C KD', '4C 5C 2D 3D 8S 8H JS', '7C 8C 2H 3H 9D 9S JD'], { reg: [0], kinds: ['ai', 'local', 'ai'] }); act(S, 0, { t: 'draw' }); act(S, 0, { t: 'discard', id: S.hands[0].find(c => c.r === 6).id }); return S; };
  let S = mk(); const pr = G.next(S);
  ok(S.phase === 'tq' && pr.race && pr.race.seats.includes(1) && pr.race.seats.includes(2) && pr.race.timeout === 5000, '땡큐 타임: 5초 레이스');
  ok(G.act(S, 1, { t: 'thank' }, pr) !== false && S.turn === 1 && S.phase === 'play', '사람이 먼저 누르면 사람이 가져감');
  S = mk(); G.act(S, 1, { t: 'pass' }, G.next(S)); ok(S.turn === 2 && S.melds.some(m => m.o === 2), '사람이 패스하면 AI가 가져감');
  S = mk(); G.act(S, -1, { t: 'timeout' }, G.next(S)); ok(S.turn === 2, '시간이 지나면 AI가 가져감'); }
{ const S = G.setup([{ kind: 'local' }, { kind: 'local' }, { kind: 'ai' }], {}); ok(S.battle === false, '한 기기 여러 명은 정통 훌라'); }

console.log('[5] 스톱');
{ const S = scene(['AS 2H 3D', 'KS QS JS', 'TS 9S 8S'], { reg: [] }); ok(!G.canStop(S, 0), '등록 안 했으면 스톱 불가'); }
{ const S = scene(['AS 2H 3D 4C', 'KS QS JS', 'TS 9S 8S'], { reg: [0, 1] }); ok(G.canStop(S, 0), '3인: 10점 이하 스톱 가능');
  S.hands[0] = P('AS 2H 3D 5C'); ok(!G.canStop(S, 0), '3인: 11점은 불가'); }
{ const S = scene(['7S AH', 'KS', 'TS', 'QS'], { reg: [0] }); ok(G.canStop(S, 0), '4인: 15점 이하(7=14) 스톱 가능'); S.hands[0] = P('7S 2H'); ok(!G.canStop(S, 0), '4인: 16점 불가'); }
{ const S = scene(['AS 2H', 'KS QS', 'AD 2C'], { reg: [0, 1] }); act(S, 0, { t: 'stop' });
  ok(S.how === 'stop' && S.winner === 0, '등록 안 한 사람이 더 낮아도 스톱 성공 (등록자끼리 비교)'); }
{ const S = scene(['AS 2H', 'AD 2C', 'KS'], { reg: [0, 1, 2] }); act(S, 0, { t: 'stop' });
  const r = G.result(S);
  ok(S.how === 'stopfail' && S.winner === 1 && r.places[r.places.length - 1] === 0, '같은 점수면 스톱박: 스톱한 사람 꼴찌'); }

console.log('[6] 족보 스톱');
{ const S = scene(['AS AH AD AC 2S 2H 3D', 'KS'], {}); ok(G.jokbo(S, 0).includes('low'), '로우: 합 11'); }
{ const S = scene(['7S 7H AD AC 2S 2H 3D', 'KS'], {}); ok(!G.jokbo(S, 0).includes('low'), '로우는 7을 14점으로 (합 37)'); }
{ const S = scene(['KS KH KD QC QS QH 7D', 'AS'], {}); ok(G.jokbo(S, 0).includes('high'), '하이: 합 80 이상 (7=7)'); }
{ const S = scene(['2S 3S 4S 5S 6S 7S 8S', 'AH'], {}); ok(G.jokbo(S, 0).includes('sf'), '스트레이트 플러시 7장'); }
{ const S = scene(['7S 7H 7D 7C 2S', 'AH'], { reg: [0] }); ok(G.jokbo(S, 0).includes('s7'), '세븐 포카드 (등록 여부 상관없음)'); }
{ const S = scene(['AS AH AD AC 2S 2H 3D', 'KS'], { reg: [0] }); ok(!G.jokbo(S, 0).includes('low'), '등록 후에는 로우 불가'); }
{ const S = scene(['KS KH KD QC QS QH 7D', 'AS'], {}); act(S, 0, { t: 'jokbo', k: 'high' }); const r = G.result(S);
  ok(S.winner === 0 && r.net[0] === 8 && r.net[1] === -8, `하이 ×4, 상대 미등록박 ×2 → 8배 (${r.net})`); }

console.log('[7] 훌라 · 퍼펙트 훌라 · 땡큐박');
{ const S = scene(['4C 5C 6C 9S 9H 9D', 'KS QS JS TS 8H 8D 2C'], { deckCards: '3S AD' });
  act(S, 0, { t: 'draw' }); act(S, 0, { t: 'automeld' }); act(S, 0, { t: 'discard', id: S.hands[0][0].id });
  ok(S.how === 'perfect', '한 차례에 내 패만으로 다 털기 → 퍼펙트 훌라'); }
{ const S = scene(['4C 5C 9S 9H 9D 2D', 'KS QS JS TS 8H 8D 2C'], { pile: '6C', rule: 'classic' });
  act(S, 0, { t: 'thank' }); act(S, 0, { t: 'automeld' }); act(S, 0, { t: 'discard', id: S.hands[0][0].id });
  ok(S.how === 'hula', '땡큐로 시작해 다 털면 훌라 (퍼펙트 아님)'); }
{ const S = scene(['4C 5C 9S 9H 9D 2D', 'KS QS JS TS 8H 8D 6C', 'AS AH AD 2H 3H 4H 5H'], { turn: 1, reg: [1, 2] });
  act(S, 1, { t: 'draw' }); act(S, 1, { t: 'discard', id: S.hands[1].find(c => c.r === 6).id });
  ok(S.phase === 'tq' && G.next(S).race.seats.includes(0), '전투: 사람(0)에게 땡큐 타임');
  G.act(S, 0, { t: 'thank' }, G.next(S));
  ok(S.turn === 0 && S.turnThank, '전투: 0이 땡큐'); act(S, 0, { t: 'automeld' }); act(S, 0, { t: 'discard', id: S.hands[0][0].id });
  const r = G.result(S);
  ok(S.how === 'hula' && S.worstWhy === '땡큐박' && r.places[r.places.length - 1] === 1, '땡큐로 그 차례에 이기면 버린 사람 땡큐박(꼴찌)');
  ok(r.net[1] === -(4 * 2 + 4) && r.net[2] === 0 && r.net[0] === 12, `땡큐박 독박: 자기 몫×2 + 다른 패자 몫 (${r.net})`); }
{ const S = scene(['4C 5C 6C 2D', 'KS QS JS TS 8H 8D 2C'], { reg: [0], deckCards: '3S AD' });
  act(S, 0, { t: 'draw' }); act(S, 0, { t: 'automeld' }); act(S, 0, { t: 'discard', id: S.hands[0].find(c => c.r === 2).id });
  ok(S.hands[0].length === 1 && !S.over, '1장 남으면 아직 진행'); }
{ const S = scene(['4C 5C 6C 2D KH', 'KS QS JS TS 8H 8D 2C'], { reg: [0], deckCards: '3S AD' });
  act(S, 0, { t: 'draw' }); act(S, 0, { t: 'automeld' }); act(S, 0, { t: 'discard', id: S.hands[0].find(c => c.r === 13).id });
  ok(!S.over, '등록한 적 있는 사람이 털면 보통 승리 (아직 2장)'); }

console.log('[8] 덱 소진 · 박 · 정산');
{ const S = scene(['AS 2H 9D', 'KS QS', 'TS 3C'], { reg: [0, 1], deckCards: '5S' });
  act(S, 0, { t: 'draw' }); act(S, 0, { t: 'discard', id: S.hands[0].find(c => c.r === 9).id });
  const r = G.result(S);
  ok(S.how === 'exhaust' && S.winner === 0 && r.places[2] === 2, '덱 소진: 등록자 중 최저 승리, 미등록자는 꼴찌'); }
{ const S = scene(['AS 2H', 'KS 7H', '7S 3C'], { reg: [0, 1, 2] }); S.played[2] = false; act(S, 0, { t: 'stop' }); const r = G.result(S);
  ok(r.net[1] === -2 && r.net[2] === -1 && r.net[0] === 3, `세븐박 ×2, 차례가 안 온 사람은 제외 (${r.net})`); }

console.log('[9] 사람처럼 아무거나 눌러 보기 (퍼저)');
function meldOK(m) {
  if (m.k === 'seven') return m.cards.length === 1 && m.cards[0].r === 7;
  if (m.k === 'set') return m.cards.length >= 3 && m.cards.length <= 4 && m.cards.every(c => c.r === m.cards[0].r);
  if (m.k === 'run') return !!HU.runOrder(m.cards, m.cards.some(c => c.r === 7) ? 2 : 3);
  return false;
}
let fz = { tries: 0, accepted: 0, bad: [] };
const pick = (a, k) => { const b = a.slice(), o = []; while (o.length < k && b.length) o.push(b.splice(Math.floor(Math.random() * b.length), 1)[0]); return o; };
for (let g = 0; g < 400; g++) {
  const n = 2 + (g % 4), players = Array.from({ length: n }, (_, i) => ({ kind: i === 0 ? 'local' : 'ai', level: 1 }));
  const S = G.setup(players, { rule: g % 2 ? 'classic' : 'battle' }); let steps = 0;
  while (!S.over && steps++ < 3000) {
    const pr = G.next(S); if (!pr) break;
    if (pr.race) { if (pr.race.seats.includes(0) && Math.random() < .5) G.act(S, 0, { t: Math.random() < .5 ? 'thank' : 'pass' }, pr); else G.simRace(S, -1); continue; }
    if (pr.seat !== 0) { G.act(S, pr.seat, G.ai(S, pr.seat, pr, 1), pr); continue; }
    // 사람 자리: 아무 행동이나 시도 (불법이면 거절돼야 함)
    for (let k = 0; k < 6 && !S.over && G.next(S) && G.next(S).seat === 0 && G.next(S).type === pr.type; k++) {
      const h = S.hands[0], regBefore = S.reg[0], sum0 = HU.sum(h), nm = S.melds.length;
      const sel = pick(h, 1 + Math.floor(Math.random() * Math.min(5, h.length)));
      const sevens = h.filter(c => c.r === 7);
      const cands = pr.type === 'start'
        ? [{ t: 'draw' }, { t: 'thank' }, { t: 'stop' }, { t: 'jokbo', k: ['low', 'high', 'sf', 's7'][Math.floor(Math.random() * 4)] }, { t: 'take' }]
        : [{ t: 'meld', ids: sel.map(c => c.id) }, { t: 'meld', ids: sevens.slice(0, 2).map(c => c.id) }, { t: 'attach', ids: sel.slice(0, 1 + Math.floor(Math.random() * 2)).map(c => c.id), to: Math.floor(Math.random() * Math.max(1, S.melds.length)) },
           { t: 'automeld' }, { t: 'discard', id: sel[0].id }];
      const a = cands[Math.floor(Math.random() * cands.length)];
      const legal = a.t === 'stop' ? G.canStop(S, 0) : a.t === 'thank' ? G.canThankTop(S, 0) : a.t === 'jokbo' ? G.jokbo(S, 0).includes(a.k) : a.t === 'take' ? false : null;
      const ev = G.act(S, 0, a, G.next(S)); fz.tries++;
      if (ev !== false) {
        fz.accepted++;
        if (legal === false) fz.bad.push('불법 허용: ' + JSON.stringify(a));
        if (a.t === 'attach' && !regBefore) fz.bad.push('등록 전 붙이기 허용');
        if (a.t === 'meld') { const got = S.melds.slice(nm); const cs = h.length; if (!got.length) fz.bad.push('등록 0개'); }
      } else if (legal === true) fz.bad.push('합법인데 거절: ' + a.t);
      for (const m of S.melds) if (!meldOK(m)) fz.bad.push(`잘못된 등록 ${m.k}: ${m.cards.map(c => c.r + c.s).join(' ')}`);
      if (pr.type === 'start') break;
    }
  }
}
ok(fz.bad.length === 0, `퍼저 ${fz.tries}번 시도 · ${fz.accepted}번 허용 · 문제 ${fz.bad.length} ${[...new Set(fz.bad)].slice(0, 5).join(' / ')}`);

console.log('[10] AI끼리 대량 대전');
function play(n, lv, rule, dxSeat = -1) {
  const players = Array.from({ length: n }, (_, i) => ({ kind: i === dxSeat ? 'local' : 'ai', level: lv, name: 'p' + i }));
  const S = G.setup(players, { rule }); let steps = 0;
  while (!S.over && steps < 5000) {
    const pr = G.next(S); if (!pr) break;
    if (pr.race) { G.simRace(S, dxSeat); steps++; continue; }
    let a;
    if (pr.seat === dxSeat) {
      const d = G.dxm(S, pr.seat, pr);
      if (pr.type === 'start') a = pr.opts.jokbo.length ? { t: 'jokbo', k: pr.opts.jokbo[0] } : d.stop ? { t: 'stop' } : { t: d.pick || 'draw' };
      else { const h = S.hands[pr.seat], b = HU.best(h), at = S.reg[pr.seat] && HU.attachOne(h, S.melds);
        a = b.ms.length ? { t: 'automeld' } : at ? { t: 'attach', ids: at.ids, to: at.to } : { t: 'discard', id: d.rec[0] }; }
    } else a = G.ai(S, pr.seat, pr, lv);
    const before = S.reg[pr.seat];
    const ev = G.act(S, pr.seat, a, pr);
    if (ev === false) { console.log('  잘못된 행동', pr.type, a); return null; }
    if (a.t === 'attach' && !before) { console.log('  등록 전 붙이기'); return null; }
    const tot = S.deck.length + S.pile.length + S.hands.reduce((x, h) => x + h.length, 0) + S.melds.reduce((x, m) => x + m.cards.length, 0);
    if (tot !== 52) { console.log('  카드 수', tot); return null; }
    for (const m of S.melds) { const ok2 = meldOK(m); if (!ok2) { console.log('  잘못된 등록', m.k, m.cards.map(c => c.r + c.s)); return null; } }
    steps++;
  }
  if (!S.over) return null;
  return { S, res: G.result(S), steps };
}
const how = {}; let bad = 0, sumBad = 0;
for (let i = 0; i < 3000; i++) {
  const r = play(2 + (i % 4), i % 3, i % 2 ? 'classic' : 'battle'); if (!r) { bad++; continue; }
  how[r.S.how] = (how[r.S.how] || 0) + 1;
  if (r.res.net.reduce((a, b) => a + b, 0) !== 0) sumBad++;
  const pl = r.res.places; if (new Set(pl).size !== r.S.n || pl.length !== r.S.n || pl[0] !== r.S.winner) bad++;
}
ok(bad === 0, `3000판 모두 규칙대로 끝남 (문제 ${bad})`);
ok(sumBad === 0, `정산 합계 0 (어긋남 ${sumBad})`);
console.log('  끝난 방식:', JSON.stringify(how));
{ const N = 160; let w = 0, w0 = 0; const t0 = Date.now();
  for (let i = 0; i < N; i++) { const r = play(4, 1, 'battle', 0); if (r && r.res.places[0] === 0) w++; }
  for (let i = 0; i < N; i++) { const r = play(4, 1, 'battle'); if (r && r.res.places[0] === 0) w0++; }
  console.log(`  기계 신(4인·보통 AI): ${(w / N * 100).toFixed(0)}% · 같은 자리 일반 AI ${(w0 / N * 100).toFixed(0)}% (${((Date.now() - t0) / 1000).toFixed(0)}초)`); }
console.log(`\n통과 ${pass} / 실패 ${fail}`);
