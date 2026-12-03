'use strict';
/* =========================================================
   게임 2: 블랙잭 · 인디언 포커 · 텍사스 홀덤
   ========================================================= */

/* ===================== 블랙잭 ===================== */
function bjVal(cards) { let t = 0, a = 0; for (const c of cards) { t += c.r === 1 ? 11 : Math.min(10, c.r); if (c.r === 1) a++; } while (t > 21 && a) { t -= 10; a--; } return { t, soft: a > 0 }; }
function bjHint(cards, up, canD, canS) {
  const u = up.r === 1 ? 11 : Math.min(10, up.r), v = bjVal(cards);
  if (canS) {
    const r = Math.min(10, cards[0].r) === 1 ? 11 : Math.min(10, cards[0].r);
    if (cards[0].r === 1 || r === 8) return 'split';
    if (r === 9 && ![7, 10, 11].includes(u)) return 'split';
    if ((r === 7 || r === 2 || r === 3) && u <= 7) return 'split';
    if (r === 6 && u <= 6) return 'split';
    if (r === 4 && (u === 5 || u === 6)) return 'split';
  }
  const t = v.t;
  if (v.soft && cards.length >= 2) {
    if (t >= 19) return 'stand';
    if (t === 18) return u >= 3 && u <= 6 && canD ? 'double' : (u >= 9 ? 'hit' : 'stand');
    if (t === 17) return u >= 3 && u <= 6 && canD ? 'double' : 'hit';
    if (t >= 15) return u >= 4 && u <= 6 && canD ? 'double' : 'hit';
    return u >= 5 && u <= 6 && canD ? 'double' : 'hit';
  }
  if (t >= 17) return 'stand';
  if (t >= 13) return u <= 6 ? 'stand' : 'hit';
  if (t === 12) return u >= 4 && u <= 6 ? 'stand' : 'hit';
  if (t === 11) return canD ? 'double' : 'hit';
  if (t === 10) return u <= 9 && canD ? 'double' : 'hit';
  if (t === 9) return u >= 3 && u <= 6 && canD ? 'double' : 'hit';
  return 'hit';
}
GAMES.blackjack = {
  id: 'blackjack', name: '블랙잭', icon: '2660-fe0f', color: 'green', minP: 1, maxP: 4, hidden: false,
  tag: '딜러 대결 · 21', goal: '딜러를 상대로 먼저 5승', payout: '베팅한 만큼 (블랙잭은 1.5배)',
  setup(P, o) {
    return {
      n: P.length, shoe: deck({ decks: 4 }), dealer: [], hole: true, mode: o.mode || 'race', target: o.target || 5, minBet: 10, maxBet: 100000,
      pl: P.map(() => ({ hands: [], chips: o.chips || 0, wins: 0, loss: 0, out: false })), phase: o.mode === 'chips' ? 'bet' : 'deal',
      cur: { p: -1, h: 0 }, done: false, winner: -1, hum: P.map(isHuman), lv: P.map(p => p.level ?? 1), solo: !!o.solo,
      dealerInfo: o.dealer || { name: '딜러 제임스', av: '1f935' }, round: 0, lastRes: null, left: false,
    };
  },
  card(S) { if (!S.shoe.length) S.shoe = deck({ decks: 4 }); return S.shoe.pop(); },
  isBJ(h) { return !h.split && h.cards.length === 2 && bjVal(h.cards).t === 21; },
  can(S, p, h) {
    const P = S.pl[p], H = P.hands[h], two = H.cards.length === 2, money = S.mode !== 'chips' || P.chips >= H.bet;
    const same = two && Math.min(10, H.cards[0].r) === Math.min(10, H.cards[1].r);
    return { hit: true, stand: true, double: two && money && !H.splitAce, split: same && P.hands.length === 1 && money };
  },
  next(S) {
    if (S.done) return null;
    if (S.phase === 'bet') return { seat: 0, type: 'bet', opts: { min: S.minBet, max: Math.min(S.pl[0].chips, S.maxBet) } };
    if (S.phase === 'play') { const { p, h } = S.cur; const can = this.can(S, p, h), H = S.pl[p].hands[h]; return { seat: p, type: 'play', opts: { h, can, hint: bjHint(H.cards, S.dealer[0], can.double, can.split) } }; }
    return { auto: { deal: 500, dealer: 750, settle: 400, after: 1900 }[S.phase] || 500 };
  },
  think() { return 900; },
  advance(S) {
    let { p, h } = S.cur; h++;
    while (p < S.n) {
      const P = S.pl[p];
      if (!P.out) for (; h < P.hands.length; h++) if (!P.hands[h].done) { S.cur = { p, h }; S.phase = 'play'; return; }
      p++; h = 0;
    }
    S.cur = { p: -1, h: 0 }; S.phase = 'dealer';
  },
  act(S, seat, a) {
    const ev = [];
    if (seat === -1) {
      if (S.phase === 'deal') {
        if (S.shoe.length < 60) { S.shoe = deck({ decks: 4 }); ev.push({ t: 'toast', x: '카드 슈를 새로 섞었어요' }, { t: 'sfx', n: 'shuffle' }); }
        S.round++; S.hole = true; S.lastRes = null;
        S.pl.forEach(P => { if (!P.out && S.mode !== 'chips') P.hands = [{ cards: [], bet: 0 }]; });
        S.dealer = [];
        for (let k = 0; k < 2; k++) { S.pl.forEach(P => { if (!P.out) P.hands[0].cards.push(this.card(S)); }); S.dealer.push(this.card(S)); }
        ev.push({ t: 'sfx', n: 'card' });
        S.pl.forEach(P => { if (!P.out && this.isBJ(P.hands[0])) P.hands[0].done = true; });
        const up = S.dealer[0], dBJ = bjVal(S.dealer).t === 21;
        if ((up.r === 1 || up.r >= 10) && dBJ) { S.hole = false; S.phase = 'settle'; ev.push({ t: 'say', s: 'dealer', x: '블랙잭입니다.' }); return ev; }
        S.cur = { p: 0, h: -1 }; this.advance(S); return ev;
      }
      if (S.phase === 'dealer') {
        if (S.hole) { S.hole = false; ev.push({ t: 'sfx', n: 'flip' }); return ev; }
        const live = S.pl.some(P => !P.out && P.hands.some(H => bjVal(H.cards).t <= 21 && !this.isBJ(H)));
        if (live && bjVal(S.dealer).t < 17) { S.dealer.push(this.card(S)); ev.push({ t: 'sfx', n: 'card' }); return ev; }
        if (bjVal(S.dealer).t > 21) ev.push({ t: 'say', s: 'dealer', x: '버스트! 딜러 패배.' });
        S.phase = 'settle'; return ev;
      }
      if (S.phase === 'settle') {
        const d = bjVal(S.dealer).t, dBJ = S.dealer.length === 2 && d === 21;
        let anyWin = false, anyLose = false;
        S.pl.forEach((P, i) => {
          if (P.out) return;
          P.hands.forEach(H => {
            const p = bjVal(H.cards).t, pBJ = this.isBJ(H); let r;
            if (p > 21) r = 'bust'; else if (pBJ && !dBJ) r = 'bj'; else if (dBJ && !pBJ) r = 'lose'; else if (d > 21 || p > d) r = 'win'; else if (p < d) r = 'lose'; else r = 'push';
            H.res = r;
            if (S.mode === 'chips') { if (r === 'win') P.chips += H.bet * 2; else if (r === 'bj') P.chips += Math.floor(H.bet * 2.5); else if (r === 'push') P.chips += H.bet; }
            else { if (r === 'win' || r === 'bj') P.wins++; else if (r === 'lose' || r === 'bust') P.loss++; }
            if (r === 'win' || r === 'bj') { anyWin = true; ev.push({ t: 'float', s: i, x: r === 'bj' ? '블랙잭!' : '승리!', c: 'good' }); }
            else if (r === 'push') ev.push({ t: 'float', s: i, x: '무승부', c: '' });
            else { anyLose = true; ev.push({ t: 'float', s: i, x: r === 'bust' ? '버스트' : '패배', c: 'bad' }); }
          });
        });
        ev.push({ t: 'sfx', n: anyWin ? 'win' : anyLose ? 'lose' : 'chip' });
        S.phase = 'after'; return ev;
      }
      if (S.phase === 'after') {
        if (S.shoe.length < 60) { S.shoe = deck({ decks: 4 }); ev.push({ t: 'toast', x: '카드 슈를 새로 섞었어요' }, { t: 'sfx', n: 'shuffle' }); }
        if (S.mode === 'chips') {
          S.pl[0].hands = [];
          if (S.pl[0].chips < S.minBet) { S.done = true; return ev; }
          S.phase = 'bet'; return ev;
        }
        S.pl.forEach((P, i) => { if (!P.out && P.loss >= S.target) { P.out = true; ev.push({ t: 'say', s: i, x: '탈락…' }); } });
        const w = S.pl.map((P, i) => i).filter(i => !S.pl[i].out && S.pl[i].wins >= S.target).sort((a, b) => S.pl[b].wins - S.pl[a].wins);
        if (w.length) { S.winner = w[0]; S.done = true; return ev; }
        if (S.pl.every(P => P.out) || (S.solo && S.hum.some((h, i) => h && S.pl[i].out))) { S.done = true; return ev; }
        S.phase = 'deal'; return ev;
      }
      return false;
    }
    if (S.phase === 'bet') {
      if (seat !== 0) return false;
      if (a.t === 'leave') { S.done = true; S.left = true; return ev; }
      const x = a.x | 0, P = S.pl[0]; if (a.t !== 'bet' || x < S.minBet || x > P.chips || x > S.maxBet) return false;
      P.chips -= x; P.hands = [{ cards: [], bet: x }]; S.phase = 'deal'; ev.push({ t: 'sfx', n: 'chip' }); return ev;
    }
    if (S.phase === 'play') {
      const { p, h } = S.cur; if (seat !== p) return false;
      const P = S.pl[p], H = P.hands[h], can = this.can(S, p, h);
      if (!can[a.t]) return false;
      if (a.t === 'hit') { H.cards.push(this.card(S)); ev.push({ t: 'sfx', n: 'card' }); const v = bjVal(H.cards).t; if (v > 21) { H.done = true; ev.push({ t: 'float', s: p, x: '버스트!', c: 'bad' }); } else if (v === 21) H.done = true; }
      else if (a.t === 'stand') { H.done = true; ev.push({ t: 'say', s: p, x: '스탠드' }); }
      else if (a.t === 'double') { if (S.mode === 'chips') { P.chips -= H.bet; } H.bet *= 2; H.doubled = true; H.cards.push(this.card(S)); H.done = true; ev.push({ t: 'say', s: p, x: '더블!' }, { t: 'sfx', n: 'chip' }); }
      else if (a.t === 'split') {
        if (S.mode === 'chips') P.chips -= H.bet;
        const c2 = H.cards.pop(), ace = H.cards[0].r === 1;
        const H2 = { cards: [c2, this.card(S)], bet: H.bet, split: true, splitAce: ace };
        H.cards.push(this.card(S)); H.split = true; H.splitAce = ace; P.hands.push(H2);
        if (ace) { H.done = true; H2.done = true; }
        ev.push({ t: 'say', s: p, x: '스플릿!' }, { t: 'sfx', n: 'card' });
      }
      if (H.done) this.advance(S);
      S._pause = 200; return ev;
    }
    return false;
  },
  ai(S, seat, pr) { const h = pr.opts.hint; return { t: h }; },
  view(S, seat) {
    return {
      n: S.n, dealer: S.dealer.map((c, i) => i === 1 && S.hole ? { id: 'hole' + S.round, down: true } : c), hole: S.hole,
      dv: S.hole ? (S.dealer[0] ? bjVal([S.dealer[0]]).t : 0) : bjVal(S.dealer).t,
      pl: S.pl.map(P => ({ chips: P.chips, wins: P.wins, loss: P.loss, out: P.out, hands: P.hands.map(H => ({ cards: H.cards, bet: H.bet, v: bjVal(H.cards), res: H.res || null, done: !!H.done })) })),
      phase: S.phase, cur: S.cur, mode: S.mode, target: S.target, di: S.dealerInfo, done: S.done, minBet: S.minBet,
    };
  },
  onUi(n, t, ui, V) {
    const L = ui.local; if (L.bet == null) L.bet = 0;
    if (n.startsWith('add:')) { const x = +n.slice(4); const max = V ? Math.min(V.pl[V.me].chips, 100000) : 0; L.bet = Math.min(max, L.bet + x); Sound.play('chip'); }
    if (n === 'clear') L.bet = 0;
    if (n === 'last' && L.lastBet) L.bet = Math.min(V.pl[V.me].chips, L.lastBet);
    if (n.startsWith('dxbet:')) { L.bet = Math.min(V.pl[V.me].chips, 100000, +n.slice(6)); Sound.play('chip'); }
    ui.rerender();
  },
  render(V, ui) {
    const me = V.me, L = ui.local;
    const handBox = (i, H, k, mine) => {
      const active = V.phase === 'play' && V.cur.p === i && V.cur.h === k;
      const res = H.res ? `<i class="res ${H.res}">${{ win: '승', bj: 'BJ', lose: '패', bust: '버스트', push: '무' }[H.res]}</i>` : '';
      return `<div class="bj-hand ${active ? 'active' : ''}">${handHTML(H.cards.map(c => C(c, mine ? 'l' : 's')), 'tight')}<div class="bj-v"><b>${H.v.t}${H.v.soft && H.v.t < 21 ? '<small>소프트</small>' : ''}</b>${H.bet ? `<span class="betchip">${fmt(H.bet)}</span>` : ''}${res}</div></div>`;
    };
    const info = i => V.mode === 'chips' ? `${img('1fa99', 'ic')} ${fmt(V.pl[i].chips)}` : `<span class="wl"><b>${V.pl[i].wins}</b>승 <em>${V.pl[i].loss}</em>패 / ${V.target}</span>`;
    const ops = others(V, V.n);
    const oppRows = ops.map(i => `<div class="bj-op">${seatBox(V, i, { turn: V.cur.p === i && V.phase === 'play', dim: V.pl[i].out, info: info(i), cls: 'sm' })}<div class="bj-hands">${V.pl[i].hands.map((H, k) => handBox(i, H, k, false)).join('')}</div></div>`).join('');
    const pr = V.prompt;
    let msg = waitMsg(V);
    if (V.phase === 'bet') msg = pr ? '칩을 눌러 베팅하고 딜을 누르세요' : '';
    if (pr && pr.type === 'play') msg = V.pl[me].hands.length > 1 ? `${V.cur.h + 1}번째 손 차례` : '히트? 스탠드?';
    if (V.phase === 'dealer') msg = '딜러 차례…';
    const dealerSeat = `<div class="seat sm" data-seat="dealer"><div class="av">${img(V.di.av)}</div><div class="nm">${esc(V.di.name)} <i class="tag">딜러</i></div></div>`;
    const table = `<div class="lay bj">
      <div class="L-top bj-dealer">${dealerSeat}<div class="bj-dhand">${handHTML(V.dealer.map((c, i) => c.down && V.dxm && V.dxm.hole ? C(V.dxm.hole, 'l', { cls: 'xray' }) : C(c, 'l')), 'tight')}${V.dealer.length ? `<div class="bj-v"><b>${V.dv}${V.hole ? '+?' : ''}</b></div>` : ''}</div></div>
      <div class="L-mid">${oppRows ? `<div class="bj-others">${oppRows}</div>` : ''}<div class="msg fx-center">${msg}</div></div>
      <div class="L-bot"><div class="L-me">${seatBox(V, me, { turn: pr, dim: V.pl[me].out, cls: 'mine sm', info: info(me) })}</div>
      <div class="L-hand bj-mine">${V.pl[me].hands.map((H, k) => handBox(me, H, k, true)).join('') || '<div class="bj-empty">베팅하면 카드가 나와요</div>'}</div></div></div>`;
    let bar = '';
    if (pr && pr.type === 'bet') {
      const max = pr.opts.max; if (L.bet == null) L.bet = Math.min(max, L.lastBet || 0);
      const chips = [10, 50, 100, 500].map(x => `<button class="chip c${x}" data-ui="add:${x}" ${x > max - L.bet ? 'disabled' : ''}>${x}</button>`).join('');
      bar = dxmBlackjack(V) + `<div class="bet-row bet-chips">${chips}<button class="btn white sm" data-ui="clear">지우기</button></div>
        <div class="bet-row bet-go"><div class="bet-now">베팅 <b>${fmt(L.bet)}</b></div>${btn('딜!', { t: 'bet', x: L.bet }, 'yellow', { disabled: L.bet < V.minBet })}${btn('그만하기', { t: 'leave' }, 'gray')}</div>`;
      if (L.bet >= V.minBet) L.lastBet = L.bet;
    } else if (pr && pr.type === 'play') {
      L.bet = null;
      const c = pr.opts.can, h = V.dxm && V.dxm.act ? V.dxm.act : V.easy ? pr.opts.hint : '';
      const B = (k, label, cls) => btn(label, { t: k }, cls + (h === k ? ' hint' : ''), { disabled: !c[k] });
      bar = B('hit', '히트', 'blue') + B('stand', '스탠드', 'pink') + B('double', '더블', 'orange') + B('split', '스플릿', 'purple');
      if (V.dxm && V.dxm.act) bar = dxmBlackjack(V) + bar;
      else if (h) bar = `<div class="hint-line">추천: <b>${{ hit: '히트', stand: '스탠드', double: '더블', split: '스플릿' }[h]}</b></div>` + bar;
    }
    return { table, bar };
  },
  result(S) {
    if (S.mode === 'chips') return { chips: S.pl[0].chips, left: S.left };
    const order = S.pl.map((P, i) => i).sort((a, b) => S.pl[b].wins - S.pl[a].wins);
    if (S.winner >= 0) { order.splice(order.indexOf(S.winner), 1); order.unshift(S.winner); }
    return { places: S.winner >= 0 ? order : [], dealerWin: S.winner < 0 };
  },
};

/* ===================== 인디언 포커 ===================== */
GAMES.indian = {
  id: 'indian', name: '인디언 포커', icon: '1f9e0', color: 'orange', minP: 2, maxP: 2, hidden: true,
  tag: '1:1 · 심리전', goal: '상대 칩을 모두 따기', payout: '승리 시 판돈 ×2',
  setup(P, o) {
    const st = o.chips || 20;
    return {
      deck: deck({ ranks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], suits: ['S', 'H'] }), disc: [], chips: [st, st], start: st, pot: 0, card: [null, null], bet: [0, 0],
      turn: 0, first: RNG.int(2), phase: 'ante', round: 0, acted: [false, false], raises: 0, reveal: false, agg: [false, false],
      read: [{ lo: 0, hi: 0 }, { lo: 0, hi: 0 }], res: null, done: false, hum: P.map(isHuman), lv: P.map(p => p.level ?? 1),
    };
  },
  opts(S, s) { const o = 1 - s, toCall = S.bet[o] - S.bet[s]; return { toCall, maxR: S.raises < 4 ? Math.max(0, Math.min(S.chips[s] - toCall, S.chips[o])) : 0, pot: S.pot }; },
  next(S) { if (S.done) return null; if (S.phase === 'ante') return { auto: 800 }; if (S.phase === 'show') return { auto: 2600 }; return { seat: S.turn, type: 'bet', opts: this.opts(S, S.turn) }; },
  think() { return 1200; },
  pay(S, s, x) { x = Math.min(x, S.chips[s]); S.chips[s] -= x; S.bet[s] += x; S.pot += x; },
  learn(S) { for (let s = 0; s < 2; s++) { const o = 1 - s; if (S.agg[o]) { if (S.card[s].r >= 6) S.read[s].hi++; else S.read[s].lo++; } } },
  resolve(S, ev) {
    S.reveal = true; this.learn(S);
    const a = S.card[0].r, b = S.card[1].r;
    if (a === b) { S.res = { t: 'tie' }; ev.push({ t: 'banner', x: '무승부! 판돈 이월' }); }
    else { const w = a > b ? 0 : 1; S.res = { t: 'win', w, amt: S.pot }; S.chips[w] += S.pot; S.pot = 0; ev.push({ t: 'float', s: w, x: '승리!', c: 'good' }, { t: 'sfx', n: 'coin' }); }
    ev.push({ t: 'sfx', n: 'flip' }); S.phase = 'show';
  },
  act(S, seat, a) {
    const ev = [];
    if (seat === -1) {
      if (S.phase === 'ante') {
        if (S.deck.length < 2 || S.chips[0] <= 0 || S.chips[1] <= 0) { if (S.pot) { const h = Math.floor(S.pot / 2); S.chips[0] += h; S.chips[1] += S.pot - h; S.pot = 0; } S.done = true; return ev; }
        S.round++; S.bet = [0, 0];
        for (let s = 0; s < 2; s++) { const x = Math.min(1, S.chips[s]); S.chips[s] -= x; S.pot += x; S.card[s] = S.deck.pop(); }
        S.acted = [false, false]; S.raises = 0; S.agg = [false, false]; S.reveal = false; S.res = null; S.turn = S.first; S.first = 1 - S.first; S.phase = 'bet';
        ev.push({ t: 'sfx', n: 'card' }); return ev;
      }
      if (S.phase === 'show') { S.disc.push(S.card[0], S.card[1]); S.card = [null, null]; S.reveal = false; S.res = null; S.phase = 'ante'; return ev; }
      return false;
    }
    if (S.phase !== 'bet' || seat !== S.turn) return false;
    const o = 1 - seat, op = this.opts(S, seat);
    if (a.t === 'fold') {
      const pen = S.card[seat].r === 10 ? Math.min(10, S.chips[seat]) : 0;
      S.chips[seat] -= pen; S.chips[o] += S.pot + pen; S.res = { t: 'fold', l: seat, w: o, pen, amt: S.pot }; S.pot = 0; S.reveal = true; this.learn(S); S.phase = 'show';
      ev.push({ t: 'say', s: seat, x: '다이!' }, { t: 'sfx', n: 'flip' }); if (pen) ev.push({ t: 'float', s: seat, x: `10 들고 다이! -${pen}`, c: 'bad' });
      return ev;
    }
    if (a.t === 'check') { if (op.toCall !== 0) return false; S.acted[seat] = true; ev.push({ t: 'say', s: seat, x: '체크' }); if (S.acted[o]) this.resolve(S, ev); else S.turn = o; S._pause = 200; return ev; }
    if (a.t === 'call') { if (op.toCall <= 0) return false; this.pay(S, seat, op.toCall); ev.push({ t: 'say', s: seat, x: '콜!' }, { t: 'sfx', n: 'chip' }); this.resolve(S, ev); return ev; }
    if (a.t === 'raise') {
      const x = a.x | 0; if (x < 1 || x > op.maxR) return false;
      this.pay(S, seat, op.toCall + x); S.raises++; S.acted[seat] = true; S.acted[o] = false; S.agg[seat] = true; S.turn = o;
      ev.push({ t: 'say', s: seat, x: op.toCall ? `레이즈 +${x}` : `${x} 베팅` }, { t: 'sfx', n: 'chip' }); S._pause = 200; return ev;
    }
    return false;
  },
  ai(S, seat, pr, lv) {
    const o = 1 - seat, pc = S.card[o].r, cnt = new Array(11).fill(2);
    S.disc.forEach(c => cnt[c.r]--); cnt[pc]--;
    let N = 0, win = 0, tie = 0; for (let v = 1; v <= 10; v++) { N += cnt[v]; if (v > pc) win += cnt[v]; if (v === pc) tie += cnt[v]; }
    const p10 = cnt[10] / N; let eq = (win + tie * 0.5) / N;
    if (S.agg[o] && lv >= 1) { const r = S.read[seat], bl = (r.hi + 1) / (r.lo + r.hi + 2); eq *= lv === 2 ? (0.5 + 0.55 * bl) : 0.82; }
    eq = clamp(eq + (RNG.float() * 2 - 1) * [0.18, 0.08, 0.03][lv], 0, 1);
    const { toCall, maxR, pot } = pr.opts, size = k => ({ t: 'raise', x: clamp(k, 1, maxR) });
    if (toCall > 0) {
      const need = toCall / (pot + toCall), foldCost = p10 * Math.min(10, S.chips[seat]) / (pot + toCall);
      let call = eq >= need - foldCost * 0.6 - 0.03;
      if (lv === 0 && !call && RNG.chance(.25)) call = true;
      if (!call) return { t: 'fold' };
      if (maxR > 0 && eq > 0.72 && RNG.chance(.55)) return size(eq > 0.86 ? 4 + RNG.int(4) : 2 + RNG.int(2));
      return { t: 'call' };
    }
    if (maxR > 0 && eq > 0.62 && RNG.chance(.7)) return size(eq > 0.85 ? 3 + RNG.int(4) : 1 + RNG.int(3));
    if (maxR > 0 && eq < 0.35 && RNG.chance([.1, .18, .25][lv])) return size(2 + RNG.int(2));
    return { t: 'check' };
  },
  view(S, seat) {
    const o = 1 - seat;
    return {
      my: S.card[seat] ? (S.reveal ? S.card[seat] : { id: 'my' + S.round, down: true }) : null, op: S.card[o], chips: S.chips, pot: S.pot, bet: S.bet,
      turn: S.turn, phase: S.phase, round: S.round, res: S.res, disc: S.disc.map(c => c.r), deckN: S.deck.length, reveal: S.reveal, done: S.done, start: S.start,
    };
  },
  render(V) {
    const me = V.me, o = 1 - me, pr = V.prompt;
    const used = {}; V.disc.forEach(r => used[r] = (used[r] || 0) + 1);
    const track = Array.from({ length: 10 }, (_, k) => { const r = k + 1, u = used[r] || 0; return `<span class="tk ${u >= 2 ? 'gone' : ''}"><b>${r === 1 ? 'A' : r}</b><i>${'●'.repeat(u)}${'○'.repeat(2 - u)}</i></span>`; }).join('');
    let msg = waitMsg(V);
    if (pr) msg = pr.opts.toCall > 0 ? `상대가 ${pr.opts.toCall} 더 걸었어요` : '체크하거나 베팅하세요';
    if (V.phase === 'show' && V.res) {
      if (V.res.t === 'tie') msg = '같은 숫자! 판돈은 다음 판으로';
      else if (V.res.t === 'fold') msg = V.res.l === me ? `다이… 내 카드는 ${rankLabel(V.my.r)}${V.res.pen ? ` (10이라 벌칙 ${V.res.pen})` : ''}` : `상대 다이! +${V.res.amt}${V.res.pen ? ` (+벌칙 ${V.res.pen})` : ''}`;
      else msg = V.res.w === me ? `승리! +${V.res.amt}` : `패배… 내 카드는 ${rankLabel(V.my.r)}`;
    }
    const chipsBar = i => `<span class="chipct">${img('1fa99', 'ic')} ${V.chips[i]}</span>${V.bet[i] ? `<span class="betchip">${V.bet[i]}</span>` : ''}`;
    const table = `<div class="lay ip">
      <div class="L-top ip-seat">${V.op ? `<div class="forehead">${C(V.op, 'xl')}</div>` : '<div class="forehead empty"></div>'}${seatBox(V, o, { turn: V.turn === o && V.phase === 'bet', info: chipsBar(o) })}</div>
      <div class="L-mid ip-center"><div class="ip-mid fx-center"><div class="pot-box"><small>판돈</small><b>${V.pot}</b></div><div class="ip-round">${V.round}판째<br>남은 카드 ${V.deckN}장</div></div>
        <div class="tracker">${track}</div><div class="msg">${msg}</div></div>
      <div class="L-bot ip-seat me">${V.my ? `<div class="forehead mine">${!V.reveal && V.dxm && V.dxm.my ? C(V.dxm.my, 'xl', { cls: 'xray' }) : C(V.my, 'xl')}${!V.reveal && !(V.dxm && V.dxm.my) ? '<i class="q">?</i>' : ''}</div>` : '<div class="forehead empty"></div>'}${seatBox(V, me, { turn: !!pr, info: chipsBar(me) })}</div></div>`;
    let bar = '';
    if (pr) {
      const { toCall, maxR } = pr.opts, rec = V.dxm && V.dxm.rec; let R = [1, 2, 3, 5, 10].filter(x => x <= maxR);
      if (maxR > 0 && !R.includes(maxR)) R.push(maxR);
      R = R.slice(0, 4); if (rec && rec.act === 'raise' && !R.includes(rec.x)) R[R.length - 1] = rec.x;
      const H = (k, x) => rec && rec.act === k && (x == null || rec.x === x) ? ' hint' : '';
      const rb = R.map(x => btn(x === maxR ? `올인 +${x}` : `+${x}`, { t: 'raise', x }, 'orange half' + H('raise', x)));
      bar = dxmIndian(V) + (toCall > 0 ? btn('다이', { t: 'fold' }, 'gray' + H('fold')) + btn(`콜 ${toCall}`, { t: 'call' }, 'blue' + H('call')) + rb.join('') : btn('체크', { t: 'check' }, 'blue' + H('check')) + rb.join(''));
    }
    return { table, bar };
  },
  result(S) { if (S.chips[0] === S.chips[1]) return { places: [], draw: true }; const w = S.chips[0] > S.chips[1] ? 0 : 1; return { places: [w, 1 - w] }; },
};

/* ===================== 텍사스 홀덤 ===================== */
const BLINDS = [[10, 20], [15, 30], [25, 50], [40, 80], [60, 120], [100, 200], [150, 300], [250, 500], [400, 800], [600, 1200], [1000, 2000], [1500, 3000], [2500, 5000]];
GAMES.holdem = {
  id: 'holdem', name: '텍사스 홀덤', icon: '1f451', color: 'red', minP: 2, maxP: 5, hidden: true,
  tag: '2~5인 · 포커', goal: '마지막까지 살아남기', payout: '우승 시 판돈 ×인원수',
  setup(P, o) {
    const n = P.length, st = o.stack || 1000, z = () => P.map(() => 0), f = () => P.map(() => false);
    return {
      n, chips: P.map(() => st), out: f(), elim: [], btn: RNG.int(n), handNo: 0, lvl: 0, every: o.blindEvery || 5, phase: 'hand',
      hole: P.map(() => []), board: [], bet: z(), total: z(), folded: f(), allin: f(), needs: [], cur: -1, curBet: 0, minRaise: 0, dk: [],
      shown: f(), last: P.map(() => ''), win: null, done: false, hum: P.map(isHuman), lv: P.map(p => p.level ?? 1), solo: !!o.solo, ag: z(), cl: f(),
      style: P.map(p => (PERS[p.pers] || PERS.cool).style), sb: 0, bb: 0, sbSeat: -1, bbSeat: -1,
    };
  },
  alive(S) { const a = []; for (let i = 0; i < S.n; i++) if (!S.out[i]) a.push(i); return a; },
  able(S, i) { return !S.out[i] && !S.folded[i] && !S.allin[i]; },
  cont(S) { const a = []; for (let i = 0; i < S.n; i++) if (!S.out[i] && !S.folded[i]) a.push(i); return a; },
  nextAlive(S, i) { for (let k = 1; k <= S.n; k++) { const j = (i + k) % S.n; if (!S.out[j]) return j; } return i; },
  firstNeed(S, start) { for (let k = 0; k < S.n; k++) { const j = (start + k) % S.n; if (S.needs.includes(j)) return j; } return -1; },
  humansDone(S) { return S.hum.every((h, i) => !h || S.out[i] || S.folded[i]); },
  post(S, i, amt) { const x = Math.min(amt, S.chips[i]); S.chips[i] -= x; S.bet[i] += x; S.total[i] += x; if (S.chips[i] === 0) S.allin[i] = true; return x; },
  pot(S) { return S.total.reduce((a, b) => a + b, 0); },
  bopts(S, i) {
    const toCall = Math.max(0, S.curBet - S.bet[i]), maxTo = S.bet[i] + S.chips[i];
    const others = this.cont(S).filter(j => j !== i && !S.allin[j]).length;
    return { toCall: Math.min(toCall, S.chips[i]), minTo: Math.min(maxTo, S.curBet + S.minRaise), maxTo, pot: this.pot(S), bb: S.bb, canCheck: toCall <= 0, canRaise: S.chips[i] > toCall && others > 0, allinCall: toCall >= S.chips[i] };
  },
  next(S) {
    if (S.done) return null;
    if (S.phase === 'bet') return { seat: S.cur, type: 'bet', opts: this.bopts(S, S.cur) };
    return { auto: { hand: 900, street: 800, end: 2800 }[S.phase] || 800 };
  },
  think(pr, S) { return S && this.humansDone(S) ? 500 : 1150; },
  streetDone(S) {
    if (this.cont(S).length <= 1 || S.needs.length === 0) return true;
    const ables = this.cont(S).filter(i => !S.allin[i]);
    return S.needs.length === 1 && ables.length === 1 && S.bet[S.needs[0]] >= S.curBet;
  },
  startHand(S, ev) {
    const al = this.alive(S);
    if (al.length <= 1 || (S.solo && S.hum.some((h, i) => h && S.out[i]))) { S.done = true; return; }
    S.handNo++;
    if (S.handNo > 1 && (S.handNo - 1) % S.every === 0 && S.lvl < BLINDS.length - 1) { S.lvl++; ev.push({ t: 'toast', x: `블라인드 상승! ${BLINDS[S.lvl][0]} / ${BLINDS[S.lvl][1]}` }); }
    [S.sb, S.bb] = BLINDS[S.lvl];
    for (let i = 0; i < S.n; i++) { S.hole[i] = []; S.bet[i] = 0; S.total[i] = 0; S.folded[i] = S.out[i]; S.allin[i] = false; S.shown[i] = false; S.last[i] = ''; S.ag[i] = 0; S.cl[i] = false; }
    S.board = []; S.win = null; S.dk = deck();
    if (al.length === 2) { S.sbSeat = S.btn; S.bbSeat = this.nextAlive(S, S.btn); } else { S.sbSeat = this.nextAlive(S, S.btn); S.bbSeat = this.nextAlive(S, S.sbSeat); }
    this.post(S, S.sbSeat, S.sb); this.post(S, S.bbSeat, S.bb); S.last[S.sbSeat] = 'SB'; S.last[S.bbSeat] = 'BB';
    for (let k = 0; k < 2; k++) for (const i of al) S.hole[i].push(S.dk.pop());
    S.curBet = S.bb; S.minRaise = S.bb;
    S.needs = al.filter(i => this.able(S, i));
    S.cur = this.firstNeed(S, al.length === 2 ? S.sbSeat : this.nextAlive(S, S.bbSeat));
    S.phase = this.streetDone(S) ? 'street' : 'bet';
    ev.push({ t: 'sfx', n: 'shuffle' });
  },
  act(S, seat, a) {
    const ev = [];
    if (seat === -1) {
      if (S.phase === 'hand') { this.startHand(S, ev); return ev; }
      if (S.phase === 'street') {
        for (let i = 0; i < S.n; i++) S.bet[i] = 0;
        const con = this.cont(S);
        if (con.length === 1) { const w = con[0], amt = this.pot(S); S.chips[w] += amt; S.win = { seats: [w], amt: { [w]: amt }, name: null }; ev.push({ t: 'float', s: w, x: `+${fmt(amt)}`, c: 'good' }, { t: 'sfx', n: 'coin' }); S.phase = 'end'; return ev; }
        if (S.board.length === 5) { this.showdown(S, ev); S.phase = 'end'; return ev; }
        const k = S.board.length === 0 ? 3 : 1; for (let j = 0; j < k; j++) S.board.push(S.dk.pop());
        ev.push({ t: 'sfx', n: 'card' });
        S.curBet = 0; S.minRaise = S.bb;
        for (const i of con) if (!S.allin[i]) S.last[i] = '';
        S.needs = this.alive(S).filter(i => this.able(S, i));
        if (S.needs.length >= 2) { S.phase = 'bet'; S.cur = this.firstNeed(S, this.nextAlive(S, S.btn)); }
        else { S.needs = []; for (const i of con) S.shown[i] = true; S.phase = 'street'; }
        return ev;
      }
      if (S.phase === 'end') {
        for (const i of this.alive(S)) if (S.chips[i] <= 0) { S.out[i] = true; S.elim.push(i); ev.push({ t: 'say', s: i, x: RNG.pick(['탈락이다…', '여기까지인가…', '다음엔 꼭!']) }); }
        S.btn = this.nextAlive(S, S.btn); S.phase = 'hand';
        const al = this.alive(S); if (al.length <= 1 || (S.solo && S.hum.some((h, i) => h && S.out[i]))) S.done = true;
        return ev;
      }
      return false;
    }
    if (S.phase !== 'bet' || seat !== S.cur) return false;
    const o = this.bopts(S, seat); let raised = false;
    if (a.t === 'fold') { S.folded[seat] = true; S.last[seat] = '폴드'; ev.push({ t: 'say', s: seat, x: '폴드' }); }
    else if (a.t === 'check') { if (!o.canCheck) return false; S.last[seat] = '체크'; ev.push({ t: 'say', s: seat, x: '체크' }); }
    else if (a.t === 'call') { if (o.canCheck) return false; this.post(S, seat, S.curBet - S.bet[seat]); S.cl[seat] = true; S.last[seat] = S.allin[seat] ? '올인' : '콜'; ev.push({ t: 'say', s: seat, x: S.allin[seat] ? '올인 콜!' : '콜' }, { t: 'sfx', n: 'chip' }); }
    else if (a.t === 'raise') {
      if (!o.canRaise) return false;
      const to = clamp(a.to | 0, o.minTo, o.maxTo); if (to <= S.curBet) return false;
      this.post(S, seat, to - S.bet[seat]); const rs = to - S.curBet; if (rs >= S.minRaise) S.minRaise = rs; S.curBet = to; raised = true; S.ag[seat]++;
      S.last[seat] = S.allin[seat] ? '올인!' : `레이즈 ${fmt(to)}`; ev.push({ t: 'say', s: seat, x: S.allin[seat] ? '올인!' : `레이즈 ${fmt(to)}` }, { t: 'sfx', n: 'chip' });
    } else return false;
    if (raised) S.needs = this.alive(S).filter(i => i !== seat && this.able(S, i));
    else S.needs = S.needs.filter(i => i !== seat);
    if (this.streetDone(S)) { S.phase = 'street'; S.cur = -1; }
    else S.cur = this.firstNeed(S, (seat + 1) % S.n);
    S._pause = 150; return ev;
  },
  showdown(S, ev) {
    const con = this.cont(S), sc = {};
    for (const i of con) { S.shown[i] = true; sc[i] = eval7(S.hole[i].concat(S.board).map(toInt)); }
    const levels = [...new Set(S.total.filter(x => x > 0))].sort((a, b) => a - b), pots = []; let prev = 0;
    for (const L of levels) {
      let amt = 0; for (let i = 0; i < S.n; i++) amt += Math.min(S.total[i], L) - Math.min(S.total[i], prev);
      const el = con.filter(i => S.total[i] >= L);
      if (el.length) pots.push({ amt, el }); else if (pots.length) pots[pots.length - 1].amt += amt;
      prev = L;
    }
    const won = {};
    for (const p of pots) {
      const best = Math.max(...p.el.map(i => sc[i])), ws = p.el.filter(i => sc[i] === best);
      const share = Math.floor(p.amt / ws.length); let rem = p.amt - share * ws.length;
      for (const w of ws) { S.chips[w] += share; won[w] = (won[w] || 0) + share; }
      if (rem) { const w0 = ws.slice().sort((a, b) => ((a - S.btn + S.n) % S.n) - ((b - S.btn + S.n) % S.n))[0]; S.chips[w0] += rem; won[w0] += rem; }
    }
    const top = Math.max(...con.map(i => sc[i]));
    S.win = { seats: Object.keys(won).map(Number), amt: won, name: handName(top), names: Object.fromEntries(con.map(i => [i, handName(sc[i])])) };
    for (const w of S.win.seats) ev.push({ t: 'float', s: w, x: `+${fmt(won[w])}`, c: 'good' });
    ev.push({ t: 'sfx', n: 'coin' });
  },
  ai(S, seat, pr, lv) {
    const opps = Math.max(1, this.cont(S).length - 1);
    return this.decide(S, seat, pr.opts, lv, mcEquity(S.hole[seat], S.board, opps, [140, 280, 560][lv]), opps);
  },
  decide(S, seat, o, lv, eq0, opps) {
    const st = S.style[seat];
    const eq = clamp(eq0 + (RNG.float() * 2 - 1) * [0.12, 0.06, 0.025][lv], 0, 1);
    const pot = o.pot, toCall = o.toCall, rel = eq * (opps + 1), chips = S.chips[seat];
    const raiseTo = frac => { let t = S.curBet + Math.max(S.minRaise, Math.round(pot * frac / S.bb) * S.bb); t = clamp(t, o.minTo, o.maxTo); return { t: 'raise', to: t }; };
    if (o.canCheck) {
      if (o.canRaise && rel > 1.5 - st.aggr * 0.4 && RNG.chance(0.45 + st.aggr * 0.45)) return raiseTo(rel > 2.2 ? 0.9 : 0.55);
      if (o.canRaise && RNG.chance(st.bluff * 0.16)) return raiseTo(0.5);
      return { t: 'check' };
    }
    const odds = toCall / (pot + toCall), big = toCall > chips * 0.45;
    let ok = eq >= odds * (1 + st.tight * 0.35) - 0.03;
    if (big && eq < 0.45 + st.tight * 0.12 && rel < 1.8) ok = false;
    if (lv === 0 && !ok && toCall < chips * 0.2 && RNG.chance(.45)) ok = true;
    if (!ok) { if (o.canRaise && toCall < chips * 0.15 && RNG.chance(st.bluff * 0.08)) return raiseTo(0.7); return { t: 'fold' }; }
    if (o.canRaise && rel > 2.0 - st.aggr * 0.5 && RNG.chance(0.35 + st.aggr * 0.5)) return raiseTo(rel > 3 ? 1 : 0.6);
    return { t: 'call' };
  },
  view(S, seat) {
    const myHole = S.hole[seat] || [];
    return {
      n: S.n, chips: S.chips, out: S.out, board: S.board, bet: S.bet, pot: this.pot(S), btn: S.btn, sb: S.sb, bb: S.bb, handNo: S.handNo, folded: S.folded, allin: S.allin,
      last: S.last, cur: S.cur, phase: S.phase, win: S.win, every: S.every,
      hole: S.hole.map((h, i) => i === seat || S.shown[i] ? h : h.map((c, k) => ({ id: `h${i}-${S.handNo}-${k}`, down: true }))),
      best: myHole.length && S.board.length >= 3 ? handName(eval7(myHole.concat(S.board).map(toInt))) : '',
    };
  },
  onUi(n, t, ui, V) {
    const L = ui.local, o = V && V.prompt ? V.prompt.opts : null; if (!o) return;
    const step = Math.max(o.bb, 10), cb = V.bet[V.me] + o.toCall;
    const raiseOf = frac => clamp(cb + Math.round(o.pot * frac / step) * step, o.minTo, o.maxTo);
    if (n === 'raise') { L.raise = true; L.amt = V.dxm && V.dxm.rec && V.dxm.rec.amt ? V.dxm.rec.amt : o.minTo; }
    else if (n === 'rcancel') L.raise = false;
    else if (n === 'rmin') L.amt = o.minTo;
    else if (n === 'rhalf') L.amt = raiseOf(0.5);
    else if (n === 'rpot') L.amt = raiseOf(1);
    else if (n === 'rall') L.amt = o.maxTo;
    else if (n === 'rdec') L.amt = clamp((L.amt || o.minTo) - step, o.minTo, o.maxTo);
    else if (n === 'rinc') L.amt = clamp((L.amt || o.minTo) + step, o.minTo, o.maxTo);
    Sound.play('click'); ui.rerender();
  },
  render(V, ui) {
    const me = V.me, ops = others(V, V.n), pr = V.prompt, L = ui.local;
    if (!pr) L.raise = false;
    const status = i => V.out[i] ? '탈락' : V.last[i] || (V.cur === i ? '생각 중…' : '');
    const dB = i => V.btn === i && !V.out[i] ? '<i class="badge dlr">D</i>' : '';
    const win = i => V.win && V.win.seats.includes(i);
    const opp = i => `<div class="he-op ${win(i) ? 'winner' : ''} ${V.folded[i] && !V.out[i] ? 'folded' : ''}">${seatBox(V, i, { turn: V.cur === i, dim: V.out[i], badge: dB(i), cls: 'sm', info: `${img('1fa99', 'ic')} ${fmt(V.chips[i])}` })}
      <div class="he-cards">${V.out[i] ? '' : (V.dxm && V.dxm.xray && V.dxm.xray[i] && V.hole[i][0] && V.hole[i][0].down ? V.dxm.xray[i].map(c => C(c, 's', { cls: 'xray' })) : V.hole[i].map(c => C(c, 's'))).join('')}</div><div class="he-st">${status(i)}${V.win && V.win.names && V.win.names[i] ? `<b>${V.win.names[i]}</b>` : ''}</div>${V.bet[i] ? `<span class="betchip">${fmt(V.bet[i])}</span>` : ''}</div>`;
    const slots = []; for (let k = 0; k < 5; k++) slots.push(V.board[k] ? C(V.board[k], 'm') : '<div class="slot"></div>');
    let msg = waitMsg(V);
    if (pr) msg = pr.opts.canCheck ? '체크하거나 베팅하세요' : `콜하려면 ${fmt(pr.opts.toCall)}`;
    if (V.win) { const w = V.win.seats.map(i => V.P[i].name).join(', '); msg = `${esc(w)} 승리!${V.win.name ? ` (${V.win.name})` : ''}`; }
    if (V.phase === 'hand' && !V.win) msg = '새 핸드를 나눠요…';
    const table = `<div class="lay he">
      <div class="L-top opps n${ops.length}">${ops.map(opp).join('')}</div>
      <div class="L-mid he-mid fx-center">
        <div class="he-info">핸드 #${V.handNo} · 블라인드 ${V.sb}/${V.bb}</div>
        <div class="board">${slots.join('')}</div>
        <div class="pot-box wide"><small>팟</small><b>${fmt(V.pot)}</b></div>
      </div>
      <div class="msg">${msg}</div>
      <div class="L-bot he-me ${win(me) ? 'winner' : ''}">
        <div class="L-hand he-mycards">${V.out[me] ? '' : V.hole[me].map(c => C(c, 'l')).join('')}</div>
        <div class="L-me he-myinfo">${seatBox(V, me, { turn: !!pr, cls: 'mine sm', dim: V.out[me], badge: dB(me), info: `${img('1fa99', 'ic')} ${fmt(V.chips[me])}` })}
          <div class="he-best">${V.best ? `<b>${V.best}</b>` : ''}${V.last[me] ? `<small>${V.last[me]}</small>` : ''}${V.bet[me] ? `<span class="betchip">${fmt(V.bet[me])}</span>` : ''}</div></div>
      </div></div>`;
    let bar = '';
    if (pr) {
      const o = pr.opts;
      if (L.raise) {
        const amt = clamp(L.amt || o.minTo, o.minTo, o.maxTo); L.amt = amt;
        bar = `<div class="raise-panel"><div class="r-amt"><button class="ibtn" data-ui="rdec">−</button><b>${fmt(amt)}</b><button class="ibtn" data-ui="rinc">+</button></div>
          <div class="r-pre"><button class="btn white sm" data-ui="rmin">최소</button><button class="btn white sm" data-ui="rhalf">½팟</button><button class="btn white sm" data-ui="rpot">팟</button><button class="btn white sm" data-ui="rall">올인</button></div>
          <div class="r-go">${btn('취소', null, 'gray', { ui: 'rcancel' })}${btn(amt >= o.maxTo ? '올인!' : `${fmt(amt)}까지 레이즈`, { t: 'raise', to: amt }, 'orange')}</div></div>`;
      } else {
        const h = V.dxm && V.dxm.rec ? V.dxm.rec.act : '', H = k => h === k ? ' hint' : '';
        bar = dxmHoldem(V, o) +
          (o.canCheck ? '' : btn('폴드', { t: 'fold' }, 'gray' + H('fold'))) +
          (o.canCheck ? btn('체크', { t: 'check' }, 'blue' + H('check')) : btn(o.allinCall ? `올인 콜 ${fmt(o.toCall)}` : `콜 ${fmt(o.toCall)}`, { t: 'call' }, 'blue' + H('call'))) +
          (o.canRaise ? btn(o.canCheck ? '베팅' : '레이즈', null, 'orange' + H('raise'), { ui: 'raise' }) : '');
      }
    }
    return { table, bar };
  },
  result(S) { const al = this.alive(S).sort((a, b) => S.chips[b] - S.chips[a]); return { places: [...al, ...S.elim.slice().reverse()] }; },
};
