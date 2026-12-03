// 엔진·게임 규칙 단위 테스트 (DOM 없이 실행)
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = '/home/claude/build/src';
const store = {};
const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, crypto: globalThis.crypto, TextEncoder, TextDecoder, URLSearchParams,
  window: {}, location: { search: '' }, IMG: {}, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v },
  document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, body: { appendChild() {} } }, navigator: {}, innerWidth: 800, innerHeight: 400 };
vm.createContext(ctx);
for (const f of ['engine.js', 'games1.js', 'games2.js', 'data.js']) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
vm.runInContext('Save.load(); this.G = GAMES; this.E = { eval7, toInt, handName, RNG, deck, newDeck, bjVal, mcEquity, Match, fill, josa };', ctx);
const { eval7, toInt, handName, RNG, bjVal, fill, josa } = ctx.E, G = ctx.G;
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };
const P = s => s.split(' ').map(t => ({ r: { A: 1, K: 13, Q: 12, J: 11, T: 10 }[t[0]] || +t[0], s: t[1] }));
const sc = s => eval7(P(s).map(toInt));
const name = s => handName(sc(s));

// --- 족보 판정
ok(name('AH KH QH JH TH 2C 3D') === '로열 플러시', 'royal');
ok(name('9C 8C 7C 6C 5C AD AH') === '스트레이트 플러시', 'straight flush');
ok(name('AS 2D 3C 4H 5S KD QD') === '스트레이트', 'wheel straight A-5');
ok(name('9S 9H 9D 9C 2H 3S 4D') === '포카드', 'quads');
ok(name('QS QH QD 4C 4S 2D 7H') === '풀하우스', 'full house');
ok(name('QS QH QD 4C 4S 4D 7H') === '풀하우스', 'two trips -> full house');
ok(name('2D 5D 8D JD KD AS AH') === '플러시', 'flush beats pair');
ok(name('4S 5H 6C 7D 8S KD KH') === '스트레이트', 'straight');
ok(name('7S 7H 7C 2D 9S KD 4H') === '트리플', 'trips');
ok(name('TS TD 3H 3C 9S 2D 5H') === '투페어', 'two pair');
ok(name('AH AC 3H 7C 9S 2D 5D') === '원페어', 'pair');
ok(name('KS 2H 4C 7D 9S JD 3H') === '하이카드', 'high card');
ok(sc('AH KH QH JH TH 2C 3D') > sc('KH QH JH TH 9H 2C 3D'), 'royal > K-high SF');
ok(sc('9S 9H 9D 9C 2H 3S 4D') > sc('QS QH QD 4C 4S 2D 7H'), 'quads > full house');
ok(sc('2D 5D 8D JD KD AS 3H') > sc('4S 5H 6C 7D 8S KD KH'), 'flush > straight');
ok(sc('6S 5H 4C 3D 2S KD JH') > sc('AS 2D 3C 4H 5S KD QD'), '6-high straight > wheel');
ok(sc('AH AC KH 7C 9S 2D 5D') > sc('AD AS QH 7C 9S 2D 5D'), 'pair kicker K > Q');
ok(sc('TS TD 3H 3C AS 2D 5H') > sc('TH TC 3S 3D KS 2D 5H'), 'two pair kicker');
ok(sc('TS TD 5H 5C 3S 3D KH') === sc('TH TC 5S 5D 2S 2C KS'), 'three pairs: top two + best kicker');
ok(sc('AS KS QS JS 9S 8H 7H') === sc('AS KS QS JS 9S 2H 3H'), 'flush uses top 5');

// --- 몬테카를로 승률 감각 체크
const eqAA = ctx.E.mcEquity(P('AS AH'), [], 1, 3000), eq72 = ctx.E.mcEquity(P('7S 2H'), [], 1, 3000);
ok(eqAA > 0.8 && eqAA < 0.89, 'AA vs 1 ≈ 85% (got ' + eqAA.toFixed(3) + ')');
ok(eq72 > 0.29 && eq72 < 0.4, '72o vs 1 ≈ 35% (got ' + eq72.toFixed(3) + ')');

// --- 블랙잭 점수
ok(bjVal(P('AS KD')).t === 21, 'BJ 21'); ok(bjVal(P('AS AD 9C')).t === 21, 'soft aces'); ok(bjVal(P('KS QD 5C')).t === 25, 'bust');
ok(bjVal(P('AS 6D')).soft === true, 'soft 17');

// --- 홀덤 사이드 팟: A 올인 100, B 올인 300, C 500 (C 최약, A 최강)
{
  const H = G.holdem, S = H.setup([{ kind: 'ai' }, { kind: 'ai' }, { kind: 'ai' }], {});
  S.total = [100, 300, 500]; S.chips = [0, 0, 500]; S.folded = [false, false, false];
  S.hole = [P('AS AH'), P('KS KH'), P('7C 2D')]; S.board = P('AD KD 3S 8C 9H'); S.btn = 0;
  const ev = []; H.showdown(S, ev);
  ok(S.chips[0] === 300, 'side pot A wins main 300 (got ' + S.chips[0] + ')');
  ok(S.chips[1] === 400, 'B wins side 400 (got ' + S.chips[1] + ')');
  ok(S.chips[2] === 700, 'C gets uncalled 200 back + keeps 500 (got ' + S.chips[2] + ')');
}
// 무승부 분배 (보드 플레이)
{
  const H = G.holdem, S = H.setup([{ kind: 'ai' }, { kind: 'ai' }], {});
  S.total = [200, 200]; S.chips = [0, 0]; S.hole = [P('2C 3D'), P('2S 3H')]; S.board = P('AS KS QS JS TS'); S.btn = 0;
  H.showdown(S, []); ok(S.chips[0] === 200 && S.chips[1] === 200, 'split pot on board royal');
}

// --- 원카드 규칙
{
  const O = G.onecard, S = O.setup([{ kind: 'ai' }, { kind: 'ai' }, { kind: 'ai' }], {});
  S.pile = P('7H'); S.suit = 'H'; S.attack = 0;
  ok(O.canPlay(S, P('2H')[0]) && O.canPlay(S, P('7C')[0]) && !O.canPlay(S, P('9S')[0]), 'match suit or rank');
  ok(O.canPlay(S, { s: 'X', r: 0, j: 'B' }), 'joker any time');
  S.pile = P('AH'); S.suit = 'H'; S.attack = 3;
  ok(O.canPlay(S, P('AS')[0]) && O.canPlay(S, P('2H')[0]) && !O.canPlay(S, P('5H')[0]) && !O.canPlay(S, P('2S')[0]), 'defense rules');
  S.pile = [{ s: 'X', r: 0, j: 'C' }]; S.suit = null; S.attack = 7;
  ok(O.canPlay(S, { s: 'X', r: 0, j: 'B' }) && !O.canPlay(S, P('AS')[0]), 'joker attack only blocked by joker');
  S.attack = 0; ok(O.canPlay(S, P('5D')[0]), 'anything on joker after attack resolved');
  ok(O.atkVal(P('AS')[0]) === 5 && O.atkVal(P('AH')[0]) === 3 && O.atkVal(P('2C')[0]) === 2, 'attack values');
}

// --- 조사
ok(fill('{a:이} {b:은} {c:을} {d:으로}', { a: '루나', b: '빅 토니', c: '레이', d: '서울' }) === '루나가 빅 토니는 레이를 서울로', 'josa no batchim/ㄹ');
ok(fill('{a:이} {b:은} {c:으로}', { a: '브루노', b: '돈 마르코', c: '천둥 산맥' }) === '브루노가 돈 마르코는 천둥 산맥으로', 'josa mixed');
ok(fill('{a:이었}다', { a: '플레이어' }) === '플레이어였다' && fill('{a:이었}다', { a: '민준' }) === '민준이었다', 'josa 이었/였');

// --- 모든 스토리 × 전개 문장에 빈 변수({...})가 남지 않는지
{
  let bad = 0;
  const vars = (si) => ({ you: '플레이어', hero: ctx.STORIES?.[si]?.hero });
  vm.runInContext(`this.__chk = (() => { let bad = []; STORIES.forEach((S, si) => VARIANTS.forEach((V, vi) => {
    const v = { you: '플레이어', hero: S.hero, prize: S.prize, place: S.place, boss: S.boss[1], bossT: S.boss[2], ally: S.ally[1], rival: RIVALS[0][1], time: '오후 9:00', opp: S.crew[0][1], stagePlace: S.pl[0], nextPlace: S.pl[1], firstPlace: S.pl[0] };
    for (const t of [S.pro, S.done, V.intro, V.b2, V.b4, V.twist, V.end, V.endLate || '', ...PRE_LINES, ...POST_LINES, ...BOSS_GREET, ...RANKS.map(r=>r.line)]) { const o = fill(t, v); if (/\\{\\w+/.test(o)) bad.push(si+'/'+vi+': '+o); }
  })); return bad; })()`, ctx);
  ok(ctx.__chk.length === 0, 'story templates fully filled: ' + ctx.__chk.slice(0, 3).join(' | '));
  ok(vm.runInContext('STORIES.length', ctx) === 25 && vm.runInContext('VARIANTS.length', ctx) === 5, '25 stories × 5 variants');
}
console.log(`\n통과 ${pass} / 실패 ${fail}`);
process.exit(fail ? 1 : 0);
