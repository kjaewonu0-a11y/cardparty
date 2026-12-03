'use strict';
/* =========================================================
   게임 1: 하이로우 · 도둑잡기 · 원카드
   각 게임 = setup / next / act / ai / view / render / result
   ========================================================= */
const GAMES = {};
const isHuman = p => p.kind !== 'ai';

/* ===================== 하이로우 ===================== */
GAMES.hilo = {
  id: 'hilo', name: '하이로우', icon: '1f4c8', color: 'blue', minP: 2, maxP: 2, hidden: false,
  tag: '1:1 · 예측', goal: '먼저 10점 저장', payout: '승리 시 판돈 ×2',
  setup(P, o) {
    const S = { deck: deck(), target: o.target || 10, score: [0, 0], pot: 0, turn: RNG.int(2), stage: 'guess', last: null, winner: -1, hist: [] };
    S.cur = S.deck.pop(); return S;
  },
  prob(S) { let hi = 0, lo = 0; for (const c of S.deck) { if (c.r > S.cur.r) hi++; else if (c.r < S.cur.r) lo++; } const n = S.deck.length || 1; return { hi: hi / n, lo: lo / n }; },
  next(S) { return S.winner >= 0 ? null : { seat: S.turn, type: S.stage }; },
  think(pr) { return pr.type === 'guess' ? 1000 : 800; },
  act(S, seat, a) {
    const ev = [];
    if (S.stage === 'guess') {
      if (a.g !== 'hi' && a.g !== 'lo') return false;
      if (!S.deck.length) { S.deck = RNG.shuffle(newDeck()); ev.push({ t: 'toast', x: '덱을 다시 섞었어요!' }, { t: 'sfx', n: 'shuffle' }); }
      const pr = this.prob(S), chance = a.g === 'hi' ? pr.hi : pr.lo;
      const nx = S.deck.pop(), prev = S.cur; S.cur = nx; S.hist.unshift(prev); if (S.hist.length > 7) S.hist.pop();
      ev.push({ t: 'say', s: seat, x: a.g === 'hi' ? '높다!' : '낮다!' }, { t: 'sfx', n: 'flip' });
      const ok = a.g === 'hi' ? nx.r > prev.r : nx.r < prev.r;
      if (ok) {
        const gain = chance < 0.4 ? 2 : 1; S.pot += gain; S.last = { ok: true, gain };
        ev.push({ t: 'float', s: 'center', x: '+' + gain, c: 'good' }, { t: 'sfx', n: 'good' });
        if (S.score[seat] + S.pot >= S.target) { S.score[seat] += S.pot; S.pot = 0; S.winner = seat; }
        else S.stage = 'cont';
      } else {
        S.last = { ok: false, eq: nx.r === prev.r, lost: S.pot, who: seat };
        ev.push({ t: 'float', s: 'center', x: nx.r === prev.r ? '같은 숫자!' : '땡!', c: 'bad' }, { t: 'sfx', n: 'bad' });
        S.pot = 0; S.turn = 1 - seat; S.stage = 'guess';
      }
      S._pause = 650;
    } else {
      if (typeof a.c !== 'boolean') return false;
      if (a.c) { S.stage = 'guess'; ev.push({ t: 'say', s: seat, x: RNG.pick(['한 번 더!', '계속 간다!', '아직이야!']) }); }
      else { ev.push({ t: 'say', s: seat, x: `${S.pot}점 저장!` }, { t: 'sfx', n: 'coin' }); S.score[seat] += S.pot; S.pot = 0; S.turn = 1 - seat; S.stage = 'guess'; S.last = null; }
      S._pause = 350;
    }
    return ev;
  },
  ai(S, seat, pr, lv) {
    const cur = S.cur.r, p = this.prob(S);
    if (pr.type === 'guess') {
      if (lv === 0) { if (cur === 7) return { g: RNG.pick(['hi', 'lo']) }; return { g: (cur < 7) === RNG.chance(.85) ? 'hi' : 'lo' }; }
      const hi = lv === 2 ? p.hi : (13 - cur) / 12, lo = lv === 2 ? p.lo : (cur - 1) / 12;
      return { g: hi === lo ? RNG.pick(['hi', 'lo']) : hi > lo ? 'hi' : 'lo' };
    }
    const pot = S.pot, my = S.score[seat], opp = S.score[1 - seat];
    if (lv === 0) return { c: pot < 2 + RNG.int(3) };
    const est = lv === 2 ? Math.max(p.hi, p.lo) : Math.max(13 - cur, cur - 1) / 12;
    let thr = pot / (pot + 1);
    if (opp >= S.target - 2) thr -= 0.18;
    if (my + pot >= S.target - 1) thr += 0.06;
    return { c: est > thr };
  },
  view(S, seat) { return { cur: S.cur, score: S.score, pot: S.pot, turn: S.turn, stage: S.stage, target: S.target, left: S.deck.length, prob: this.prob(S), last: S.last, winner: S.winner, hist: S.hist }; },
  render(V) {
    const me = V.me, op = 1 - me;
    const sb = i => `<div class="sbar"><i style="width:${Math.min(100, V.score[i] / V.target * 100)}%"></i><b>${V.score[i]} / ${V.target}</b></div>`;
    let msg = waitMsg(V);
    if (V.prompt) msg = V.prompt.type === 'guess' ? '다음 카드는 높을까, 낮을까?' : `${V.pot}점 쌓였어요! 계속할까요?`;
    if (V.last && !V.last.ok && V.turn === me && V.prompt) msg = (V.last.lost ? `상대가 ${V.last.lost}점을 날렸어요. ` : '') + '내 차례!';
    if (V.winner >= 0) msg = V.winner === me ? '승리!' : '패배…';
    const table = `<div class="lay hl">
      <div class="L-top opps">${seatBox(V, op, { turn: V.turn === op && V.winner < 0, info: sb(op) })}</div>
      <div class="L-mid"><div class="hl-mid">
        <div class="pile-stack">${C(null, 'l')}<small>${V.left}장</small></div>
        <div class="hl-cur fx-center">${C(V.cur, 'xl')}</div>
        <div class="pot-box"><small>이번 턴</small><b>${V.pot}</b><small>점</small></div>
      </div><div class="hist">${V.hist.map(c => C(c, 's')).join('')}</div></div>
      <div class="msg">${msg}</div>
      <div class="L-bot"><div class="L-me">${seatBox(V, me, { turn: V.turn === me && V.winner < 0, info: sb(me), cls: 'mine' })}</div></div></div>`;
    let bar = '';
    const R = V.dxm && V.dxm.rec, H = k => R === k ? ' hint' : '';
    if (V.prompt && V.prompt.type === 'guess') bar = dxmHilo(V) + btn('▲ 높다', { g: 'hi' }, 'pink' + H('hi'), { big: true, sub: pct(V.prob.hi) }) + btn('▼ 낮다', { g: 'lo' }, 'blue' + H('lo'), { big: true, sub: pct(V.prob.lo) });
    else if (V.prompt && V.prompt.type === 'cont') bar = dxmHilo(V) + btn('계속!', { c: true }, 'green' + H('go'), { big: true, sub: `${V.pot}점 걸고` }) + btn('멈추기', { c: false }, 'yellow' + H('stop'), { big: true, sub: `${V.pot}점 저장` });
    return { table, bar };
  },
  result(S) { return { places: [S.winner, 1 - S.winner] }; },
};

/* ===================== 도둑잡기 ===================== */
GAMES.thief = {
  id: 'thief', name: '도둑잡기', icon: '1f99d', color: 'purple', minP: 3, maxP: 5, hidden: true, noBar: true,
  tag: '3~5인 · 눈치', goal: '조커를 피해 빨리 털기', payout: '1등 ×2 · 2등 ×1.5 · 3등 ×1',
  setup(P, o) {
    const n = P.length, d = deck({ jokers: 1 }), hands = P.map(() => []);
    let k = RNG.int(n); for (const c of d) { hands[k].push(c); k = (k + 1) % n; }
    const S = { n, hands, fin: [], pileN: 0, turn: RNG.int(n), perm: [], tgt: -1, solo: !!o.solo, hum: P.map(isHuman), lv: P.map(p => p.level ?? 1), lastPair: null, lastDraw: null };
    for (let i = 0; i < n; i++) this.drop(S, i);
    S._ev = []; this.startTurn(S, S._ev); return S;
  },
  drop(S, i) {
    const h = S.hands[i], by = {}; h.forEach(c => { if (c.s !== 'X') (by[c.r] = by[c.r] || []).push(c); });
    const out = []; for (const r in by) { const g = by[r]; while (g.length >= 2) out.push([g.pop(), g.pop()]); }
    const rm = new Set(out.flat().map(c => c.id)); S.hands[i] = h.filter(c => !rm.has(c.id)); S.pileN += rm.size;
    if (out.length) S.lastPair = { s: i, cards: out[out.length - 1] };
    return out.length;
  },
  nextActive(S, i) { for (let k = 1; k <= S.n; k++) { const j = (i + k) % S.n; if (!S.fin.includes(j)) return j; } return -1; },
  active(S) { const a = []; for (let i = 0; i < S.n; i++) if (!S.fin.includes(i)) a.push(i); return a; },
  humansDone(S) { return S.hum.every((h, i) => !h || S.fin.includes(i)); },
  over(S) { if (this.active(S).length <= 1) return true; if (S.solo && this.humansDone(S)) return true; return false; },
  checkFin(S, ev) { for (let i = 0; i < S.n; i++) if (!S.fin.includes(i) && S.hands[i].length === 0) { S.fin.push(i); ev.push({ t: 'say', s: i, x: RNG.pick(['탈출 성공!', '난 빠질게~', '끝!']) }, { t: 'sfx', n: 'good' }); } },
  startTurn(S, ev) {
    if (this.over(S)) return;
    if (S.fin.includes(S.turn)) S.turn = this.nextActive(S, S.turn);
    const tgt = this.nextActive(S, S.turn); S.tgt = tgt; S.perm = RNG.shuffle(S.hands[tgt].map((_, i) => i));
    if (S.hum[S.turn] && !S.hum[tgt]) { // AI의 표정 연기
      const hasJ = S.hands[tgt].some(c => c.s === 'X'), lv = S.lv[tgt];
      if ((hasJ && RNG.chance([.55, .3, .12][lv])) || (!hasJ && RNG.chance([.05, .12, .2][lv]))) ev.push({ t: 'say', s: tgt, x: RNG.pick(NERVOUS) });
    }
  },
  next(S) { if (this.over(S)) return null; return { seat: S.turn, type: 'draw', opts: { from: S.tgt, n: S.hands[S.tgt].length } }; },
  think() { return 900; },
  act(S, seat, a) {
    if (seat !== S.turn) return false; const k = a.k | 0; if (k < 0 || k >= S.perm.length) return false;
    const ev = [], tgt = S.tgt, c = S.hands[tgt].splice(S.perm[k], 1)[0]; S.hands[seat].push(c);
    S.lastDraw = { from: tgt, to: seat, id: c.id }; ev.push({ t: 'sfx', n: 'card' });
    if (c.s === 'X') {
      ev.push({ t: 'private', s: seat, e: { t: 'banner', x: '조커를 뽑았다…!', c: 'bad' } });
      ev.push({ t: 'private', s: tgt, e: { t: 'banner', x: '조커가 넘어갔다!', c: 'good' } });
      if (!S.hum[seat] && RNG.chance([.5, .25, .08][S.lv[seat]])) ev.push({ t: 'say', s: seat, x: RNG.pick(['헉…', '으…', '…아.']) });
    }
    if (this.drop(S, seat)) ev.push({ t: 'float', s: seat, x: '페어!', c: 'good' });
    if (!S.hum[seat]) RNG.shuffle(S.hands[seat]);
    this.checkFin(S, ev);
    S.turn = this.nextActive(S, seat); this.startTurn(S, ev);
    S._pause = 450; return ev;
  },
  ai(S) { return { k: RNG.int(S.perm.length) }; },
  view(S, seat) {
    const ld = S.lastDraw ? { from: S.lastDraw.from, to: S.lastDraw.to, id: (S.lastDraw.to === seat || S.lastDraw.from === seat) ? S.lastDraw.id : null } : null;
    return { n: S.n, hand: sortRank(S.hands[seat]), counts: S.hands.map(h => h.length), fin: S.fin, turn: S.turn, tgt: S.tgt, pileN: S.pileN, lastPair: S.lastPair, ld, over: this.over(S) };
  },
  render(V) {
    const me = V.me, ops = others(V, V.n);
    const place = i => { const f = V.fin.indexOf(i); return f >= 0 ? `<i class="badge gold">${f + 1}등</i>` : ''; };
    const oppSeat = i => seatBox(V, i, { turn: V.turn === i && !V.over, dim: V.fin.includes(i), badge: place(i), info: V.fin.includes(i) ? '탈출!' : `<span class="mini-fan">${'<i></i>'.repeat(Math.min(V.counts[i], 8))}</span>${V.counts[i]}장` });
    let center = '';
    const myTurn = V.prompt && V.prompt.type === 'draw';
    if (myTurn) {
      const n = V.prompt.opts.n, f = V.prompt.opts.from, cards = [];
      const D = V.dxm && V.dxm.faces;
      for (let k = 0; k < n; k++) cards.push(D ? C(D[k], 'm', { act: { k }, cls: 'pickable xray' + (k === V.dxm.rec ? ' dxrec' : '') + (k === V.dxm.joker ? ' dxbad' : '') }) : C({ id: 'z' + f + '-' + k, down: true }, 'm', { act: { k }, cls: 'pickable' }));
      center = `<div class="zone-title">${D ? `${img('1f52e', 'ic')} 기계 신의 눈: 빛나는 카드를 뽑으세요${V.dxm.joker >= 0 ? ' (빨간 테두리는 조커!)' : ''}` : `${esc(V.P[f].name)}의 카드 중 한 장을 뽑으세요`}</div>${handHTML(cards, 'zone')}`;
    } else {
      const lp = V.lastPair;
      center = `<div class="discard"><div class="pile-stack">${lp ? lp.cards.map(c => C(c, 'm')).join('') : C(null, 'm', { cls: 'ghost' })}</div><small>버린 카드 ${V.pileN}장</small></div><div class="msg">${V.over ? '게임 끝!' : waitMsg(V)}</div>`;
    }
    const mine = V.hand.map(c => C(c, 'm', { cls: V.ld && V.ld.id === c.id ? 'new' : '' }));
    const table = `<div class="lay om">
      <div class="L-top opps n${ops.length}">${ops.map(oppSeat).join('')}</div>
      <div class="L-mid center fx-center">${center}</div>
      <div class="L-bot"><div class="L-me">${seatBox(V, me, { turn: myTurn, cls: 'mine sm', badge: place(me), info: V.fin.includes(me) ? '탈출 성공!' : `${V.hand.length}장` })}</div>
      <div class="L-hand my-hand">${handHTML(mine, 'm')}</div></div></div>`;
    return { table, bar: '' };
  },
  result(S) {
    const act = this.active(S);
    // 남은 사람 중 조커 가진 사람이 꼴찌
    act.sort((a, b) => (S.hands[a].some(c => c.s === 'X') ? 1 : 0) - (S.hands[b].some(c => c.s === 'X') ? 1 : 0));
    return { places: [...S.fin, ...act] };
  },
};

/* ===================== 원카드 ===================== */
GAMES.onecard = {
  id: 'onecard', name: '원카드', icon: '1f0cf', color: 'pink', minP: 2, maxP: 4, hidden: true,
  tag: '2~4인 · 공격', goal: '가장 먼저 손패 털기', payout: '1등 ×인원수',
  setup(P, o) {
    const n = P.length;
    const S = { n, deck: deck({ jokers: 2 }), hands: P.map(() => []), pile: [], suit: null, attack: 0, dir: 1, turn: RNG.int(n), phase: 'turn', fx: null, q: [], out: [], winner: -1, done: false, holder: -1, limit: o.limit || 20, solo: !!o.solo, hum: P.map(isHuman), lv: P.map(p => p.level ?? 1) };
    for (let k = 0; k < 7; k++) for (let i = 0; i < n; i++) S.hands[i].push(S.deck.pop());
    const fi = S.deck.findIndex(c => c.s !== 'X' && c.r >= 3 && c.r <= 10 && c.r !== 7);
    const first = S.deck.splice(fi, 1)[0]; S.pile.push(first); S.suit = first.s;
    return S;
  },
  top(S) { return S.pile[S.pile.length - 1]; },
  isAtk: c => c.s === 'X' || c.r === 1 || c.r === 2,
  atkVal: c => c.s === 'X' ? (c.j === 'C' ? 7 : 5) : c.r === 1 ? (c.s === 'S' ? 5 : 3) : 2,
  canPlay(S, c) {
    const t = this.top(S);
    if (S.attack > 0) { if (t.s === 'X') return c.s === 'X'; return this.isAtk(c) && (c.s === 'X' || c.r === t.r || c.s === S.suit); }
    if (c.s === 'X' || t.s === 'X' || !S.suit) return true;
    return c.s === S.suit || c.r === t.r;
  },
  alive(S) { const a = []; for (let i = 0; i < S.n; i++) if (!S.out.includes(i)) a.push(i); return a; },
  humansDone(S) { return S.hum.every((h, i) => !h || S.out.includes(i)); },
  draw(S, i, n) {
    let got = 0;
    for (let k = 0; k < n; k++) {
      if (!S.deck.length) { if (S.pile.length > 1) { const t = S.pile.pop(); S.deck = RNG.shuffle(S.pile); S.pile = [t]; } else break; }
      S.hands[i].push(S.deck.pop()); got++;
    }
    return got;
  },
  step(S, t) { for (let k = 1; k <= S.n; k++) { const j = ((t + S.dir * k) % S.n + S.n) % S.n; if (!S.out.includes(j)) return j; } return t; },
  advance(S, steps) { let t = S.turn; for (let k = 0; k < steps; k++) t = this.step(S, t); S.turn = t; S.phase = 'turn'; },
  bust(S, i, ev) {
    if (S.hands[i].length < S.limit) return;
    S.out.push(i); ev.push({ t: 'say', s: i, x: `${S.limit}장… 파산!` }, { t: 'sfx', n: 'lose' });
    S.deck.unshift(...S.hands[i]); S.hands[i] = [];
    const al = this.alive(S); if (al.length === 1) S.winner = al[0];
    if (S.solo && S.hum[i]) S.done = true;
    if (S.turn === i && S.winner < 0) S.turn = this.step(S, i);
  },
  next(S) {
    if (S.winner >= 0 || S.done) return null;
    if (S.phase === 'suit') return { seat: S.turn, type: 'suit' };
    if (S.phase === 'call') return { race: { seats: this.alive(S), timeout: 3200 }, type: 'call', opts: { holder: S.holder } };
    const ok = S.hands[S.turn].filter(c => this.canPlay(S, c)).map(c => c.id);
    return { seat: S.turn, type: 'turn', opts: { ok, attack: S.attack } };
  },
  think(pr) { return pr.type === 'suit' ? 700 : 1000; },
  aiDelay(S, s, pr, lv) {
    if (pr.type !== 'call') return undefined;
    const H = S.holder, r = (a, b) => (a + RNG.float() * (b - a));
    if (s === H) { if (RNG.chance([.3, .1, 0][lv])) return null; return [r(900, 2400), r(600, 1600), r(300, 900)][lv]; }
    if (S.hum[H]) { if (lv === 0 && RNG.chance(.5)) return null; return [r(2200, 3000), r(1500, 2600), r(1000, 1800)][lv]; }
    return RNG.chance(.5) ? r(1800, 3000) : null;
  },
  act(S, seat, a) {
    const ev = [];
    if (S.phase === 'turn') {
      if (seat !== S.turn) return false;
      if (a.t === 'draw') {
        const atk = S.attack, n = atk > 0 ? atk : 1, got = this.draw(S, seat, n);
        ev.push({ t: 'sfx', n: 'card' }); if (atk > 0) ev.push({ t: 'float', s: seat, x: `+${got}장`, c: 'bad' }, { t: 'say', s: seat, x: RNG.pick(['으악!', '아파…', '받을게…']) });
        S.attack = 0; S.fx = null; this.bust(S, seat, ev);
        if (S.winner < 0 && !S.done && !S.out.includes(seat)) this.advance(S, 1);
        S._pause = 380; return ev;
      }
      if (a.t !== 'play') return false;
      const h = S.hands[seat], i = h.findIndex(c => c.id === a.id); if (i < 0) return false;
      const c = h[i]; if (!this.canPlay(S, c)) return false;
      h.splice(i, 1); S.pile.push(c); if (S.pile.length > 30) S.pile.splice(0, 10).forEach(x => S.deck.unshift(x));
      S.suit = c.s === 'X' ? null : c.s; ev.push({ t: 'sfx', n: 'card' });
      const fx = { skip: false, again: false };
      if (this.isAtk(c)) { S.attack += this.atkVal(c); ev.push({ t: 'float', s: 'center', x: `공격 +${S.attack}`, c: 'bad' }); }
      else if (c.r === 11) { fx.skip = true; ev.push({ t: 'say', s: seat, x: '점프!' }); }
      else if (c.r === 12) { S.dir *= -1; ev.push({ t: 'say', s: seat, x: '방향 반대로!' }); }
      else if (c.r === 13) { fx.again = true; ev.push({ t: 'say', s: seat, x: '한 번 더!' }); }
      if (h.length === 0) { S.winner = seat; ev.push({ t: 'sfx', n: 'win' }); return ev; }
      S.fx = fx; S.q = []; if (c.r === 7 && c.s !== 'X') S.q.push('suit'); if (h.length === 1) S.q.push('call');
      this.flow(S); S._pause = 320; return ev;
    }
    if (S.phase === 'suit') {
      if (seat !== S.turn || !SUITS.includes(a.suit)) return false;
      S.suit = a.suit; ev.push({ t: 'say', s: seat, x: `${SUIT_KO[a.suit]}로 바꿀게!` }); this.flow(S); return ev;
    }
    if (S.phase === 'call') {
      const H = S.holder;
      if (seat === H) ev.push({ t: 'say', s: seat, x: '원카드!' }, { t: 'sfx', n: 'pop' });
      else if (seat >= 0) { if (a.t !== 'call') return false; ev.push({ t: 'say', s: seat, x: RNG.pick(['원카드 안 외쳤지? 한 장!', '잡았다!']) }, { t: 'float', s: H, x: '+1장', c: 'bad' }, { t: 'sfx', n: 'bad' }); this.draw(S, H, 1); this.bust(S, H, ev); if (S.winner >= 0 || S.done) return ev; }
      this.flow(S); S._pause = 450; return ev;
    }
    return false;
  },
  flow(S) {
    const nx = S.q.shift();
    if (nx === 'suit') { S.phase = 'suit'; return; }
    if (nx === 'call') { S.phase = 'call'; S.holder = S.turn; return; }
    S.phase = 'turn'; S.holder = -1; const fx = S.fx || {}; S.fx = null;
    if (fx.again) return;
    this.advance(S, fx.skip ? 2 : 1);
  },
  ai(S, seat, pr, lv) {
    if (pr.type === 'call') return { t: 'call' };
    const h = S.hands[seat];
    if (pr.type === 'suit') { const cnt = { S: 0, H: 0, D: 0, C: 0 }; h.forEach(c => { if (c.s !== 'X') cnt[c.s]++; }); const best = SUITS.slice().sort((a, b) => cnt[b] - cnt[a])[0]; return { suit: cnt[best] ? best : RNG.pick(SUITS) }; }
    const play = h.filter(c => this.canPlay(S, c));
    if (!play.length) return { t: 'draw' };
    if (lv === 0) { if (S.attack > 0 && RNG.chance(.25)) return { t: 'draw' }; return { t: 'play', id: RNG.pick(play).id }; }
    const nxt = this.step(S, seat), nc = S.hands[nxt].length, cnt = { S: 0, H: 0, D: 0, C: 0 };
    h.forEach(c => { if (c.s !== 'X') cnt[c.s]++; });
    let best = null, bs = -1e9;
    for (const c of play) {
      let s;
      if (S.attack > 0) s = 100 - this.atkVal(c) * (lv === 2 ? 3 : 1);
      else if (c.s === 'X') s = nc <= 2 ? 60 : (lv === 2 ? -40 : 5);
      else if (this.isAtk(c)) s = nc <= 2 ? 52 : (lv === 2 ? -8 : 10);
      else if (c.r === 7) s = (cnt[S.suit] || 0) <= 1 ? 28 : -18;
      else if (c.r === 11) s = nc <= 2 ? 40 : 8;
      else if (c.r === 12) s = nc <= 2 ? 34 : 6;
      else if (c.r === 13) s = h.some(x => x !== c && (x.s === c.s || x.r === 13 || x.s === 'X')) ? 26 : -6;
      else s = 15;
      if (c.s !== 'X') s += cnt[c.s] * 3;
      s += RNG.float() * (lv === 1 ? 8 : 3);
      if (s > bs) { bs = s; best = c; }
    }
    return { t: 'play', id: best.id };
  },
  view(S, seat) {
    return { n: S.n, hand: sortHand(S.hands[seat]), counts: S.hands.map(h => h.length), top: S.pile.slice(-3), suit: S.suit, attack: S.attack, dir: S.dir, deckN: S.deck.length, turn: S.turn, phase: S.phase, holder: S.holder, out: S.out, winner: S.winner, limit: S.limit, done: S.done };
  },
  render(V) {
    const me = V.me, ops = others(V, V.n), pr = V.prompt, myTurn = pr && pr.type === 'turn';
    const ok = new Set(myTurn ? pr.opts.ok : []);
    const opp = i => seatBox(V, i, { turn: V.turn === i && V.winner < 0, dim: V.out.includes(i), badge: V.holder === i ? '<i class="badge red">1장!</i>' : '', info: V.out.includes(i) ? '파산' : `<span class="mini-fan">${'<i></i>'.repeat(Math.min(V.counts[i], 8))}</span>${V.counts[i]}장` });
    const suitBox = V.suit ? `<div class="suit-ind ${V.suit === 'H' || V.suit === 'D' ? 'red' : ''}">${suitSvg(V.suit)}</div>` : `<div class="suit-ind any">자유</div>`;
    const tops = V.top.map((c, i) => C(c, 'l', { style: `--rot:${(i - V.top.length + 1) * 9}deg`, cls: 'stacked' })).join('');
    let msg = waitMsg(V);
    if (myTurn) msg = V.attack > 0 ? `공격 받는 중! 막거나 ${V.attack}장 받기` : (ok.size ? '낼 카드를 고르세요' : '낼 카드가 없어요. 한 장 받으세요');
    if (pr && pr.type === 'suit') msg = '바꿀 모양을 고르세요';
    if (V.phase === 'call') msg = V.holder === me ? '지금 "원카드!"를 외치세요!' : `${esc(V.P[V.holder].name)}의 마지막 한 장! 먼저 외치면 잡아요`;
    const dr = V.dxm && V.dxm.rec;
    const mine = V.hand.map(c => C(c, 'm', { act: myTurn && ok.has(c.id) ? { t: 'play', id: c.id } : null, cls: (myTurn ? (ok.has(c.id) ? 'ok' : 'no') : '') + (dr === c.id ? ' dxrec' : '') }));
    const table = `<div class="lay oc">
      <div class="L-top opps n${ops.length}">${ops.map(opp).join('')}</div>
      <div class="L-mid oc-mid">
        <div class="pile-stack deck ${myTurn ? 'tap' : ''}" ${myTurn ? `data-act='{"t":"draw"}'` : ''}>${C(null, 'l')}<small>${V.deckN}장</small></div>
        <div class="oc-pile fx-center">${tops}</div>
        <div class="oc-state">${suitBox}<div class="dir">${V.dir > 0 ? '↻' : '↺'}</div>${V.attack > 0 ? `<div class="atk">+${V.attack}</div>` : ''}</div>
      </div>
      <div class="msg">${msg}</div>
      <div class="L-bot"><div class="L-me">${seatBox(V, me, { turn: V.turn === me && V.winner < 0, cls: 'mine sm', info: `${V.hand.length}장 · 한도 ${V.limit}` })}</div>
      <div class="L-hand my-hand">${handHTML(mine, 'm')}</div></div></div>`;
    let bar = '';
    if (pr && pr.type === 'suit') bar = dxmOnecard(V) + SUITS.map(s => btn(`<span class="${s === 'H' || s === 'D' ? 'rs' : 'bs'}">${SUIT_CH[s]}</span> ${SUIT_KO[s]}`, { suit: s }, 'white' + (V.dxm && V.dxm.suit === s ? ' hint' : ''))).join('');
    else {
      const callOn = V.phase === 'call' && pr && pr.type === 'call';
      bar = dxmOnecard(V) + btn(V.attack > 0 && myTurn ? `${V.attack}장 받기` : '카드 받기', { t: 'draw' }, 'blue' + (V.dxm && V.dxm.draw ? ' hint' : ''), { disabled: !myTurn }) + btn('원카드!', { t: 'call' }, callOn ? 'pink hot' : 'gray', { disabled: !callOn });
    }
    return { table, bar };
  },
  result(S) {
    const rest = this.alive(S).filter(i => i !== S.winner).sort((a, b) => S.hands[a].length - S.hands[b].length);
    const places = (S.winner >= 0 ? [S.winner] : []).concat(rest, S.out.slice().reverse());
    return { places };
  },
};
