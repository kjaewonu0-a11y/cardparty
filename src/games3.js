/* ===================== 훌라 (2~5인 러미) =====================
   등록: 같은 숫자 3~4장 / 같은 무늬 연속 3장 이상(K-A-2처럼 한 바퀴 이어져도 됨) / 7은 1장도 등록 가능
   차례: (스톱·로우·하이) → 덱에서 뽑기 or 버린 카드 가져오기 → 등록·붙이기 → 1장 버리기
   땡큐: 누가 버린 카드로 새 등록을 만들 수 있으면 차례가 아니어도 가져와 바로 등록 (가까운 사람 우선) */
const HU = {
  pt: (c, s14 = true) => c.r === 7 ? (s14 ? 14 : 7) : c.r,
  sum(h, s14 = true) { let t = 0; for (const c of h) t += HU.pt(c, s14); return t; },
  nx: r => r === 13 ? 1 : r + 1,
  pv: r => r === 1 ? 13 : r - 1,
  runOrder(cards) {
    if (cards.length < 3 || cards.length > 13) return null;
    const s = cards[0].s; if (cards.some(c => c.s !== s)) return null;
    const R = new Set(cards.map(c => c.r)); if (R.size !== cards.length) return null;
    if (cards.length === 13) return cards.slice().sort((a, b) => a.r - b.r);
    const starts = cards.filter(c => !R.has(HU.pv(c.r)));
    if (starts.length !== 1) return null;
    const out = []; let r = starts[0].r;
    for (let k = 0; k < cards.length; k++) { const c = cards.find(x => x.r === r); if (!c) return null; out.push(c); r = HU.nx(r); }
    return out;
  },
  kind(cards) {
    if (!cards || !cards.length) return null;
    if (cards.every(c => c.r === 7)) return cards.length <= 4 ? 'seven' : null;
    if (cards.length >= 3 && cards.length <= 4 && cards.every(c => c.r === cards[0].r)) return 'set';
    if (HU.runOrder(cards)) return 'run';
    return null;
  },
  order(cards, k) { return k === 'run' ? HU.runOrder(cards) : cards.slice().sort((a, b) => 'SHDC'.indexOf(a.s) - 'SHDC'.indexOf(b.s)); },
  // 판 위 등록에 cards를 붙일 수 있나
  fits(meld, cards) {
    const all = meld.cards.concat(cards), k = HU.kind(all); if (!k) return null;
    if (meld.k === 'set') return k === 'set' ? k : null;
    if (meld.k === 'run') return k === 'run' ? k : null;
    return k === 'seven' || k === 'run' ? k : null;     // 7 단독 → 7 묶기 또는 6-7-8 연속
  },
  fitIndex(melds, cards) { for (let i = 0; i < melds.length; i++) if (HU.fits(melds[i], cards)) return i; return -1; },
  // 손패에서 만들 수 있는 등록 후보 전부
  cands(h) {
    const out = [];
    for (const c of h) if (c.r === 7) out.push([c]);
    const byR = {}; for (const c of h) (byR[c.r] = byR[c.r] || []).push(c);
    for (const r in byR) {
      const a = byR[r]; if (+r === 7 || a.length < 3) continue;
      if (a.length === 4) out.push(a.slice());
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) for (let k = j + 1; k < a.length; k++) out.push([a[i], a[j], a[k]]);
    }
    const byS = {}; for (const c of h) (byS[c.s] = byS[c.s] || []).push(c);
    for (const s in byS) {
      const a = byS[s]; if (a.length < 3) continue;
      const m = {}; for (const c of a) m[c.r] = c;
      for (let st = 1; st <= 13; st++) {
        if (!m[st]) continue;
        const run = [m[st]]; let r = st;
        for (let k = 1; k < 13; k++) { r = HU.nx(r); if (!m[r] || r === st) break; run.push(m[r]); if (run.length >= 3) out.push(run.slice()); }
      }
    }
    return out;
  },
  // 동시에 등록할 수 있는 가장 좋은 조합 (없앨 수 있는 점수 최대)
  best(h) {
    const cs = HU.cands(h).map(m => ({ m, v: HU.sum(m) }));
    let best = { v: 0, ms: [] }; const used = new Set();
    const rec = (i, v, ms) => {
      if (v > best.v) best = { v, ms: ms.slice() };
      for (let k = i; k < cs.length; k++) {
        const c = cs[k]; if (c.m.some(x => used.has(x.id))) continue;
        c.m.forEach(x => used.add(x.id)); ms.push(c.m); rec(k + 1, v + c.v, ms); ms.pop(); c.m.forEach(x => used.delete(x.id));
      }
    };
    rec(0, 0, []); return best;
  },
  // 붙일 수 있는 것: 한 장씩, 그리고 7 단독에 양옆 두 장
  attachOne(h, melds, skip = null) {
    const hs = h.slice().sort((a, b) => HU.pt(b) - HU.pt(a));
    for (const c of hs) { if (skip && skip.has(c.id)) continue; const i = HU.fitIndex(melds, [c]); if (i >= 0) return { ids: [c.id], to: i }; }
    for (let i = 0; i < melds.length; i++) {
      if (melds[i].k !== 'seven' || melds[i].cards.length !== 1) continue;
      const s = melds[i].cards[0].s, a = h.find(c => c.s === s && c.r === 6), b = h.find(c => c.s === s && c.r === 8);
      if (a && b) return { ids: [a.id, b.id], to: i };
    }
    return null;
  },
  // 손패를 끝까지 정리(등록+붙이기)하고 남는 카드
  settle(h, melds) {
    let hand = h.slice(); const ms = melds.map(m => ({ k: m.k, cards: m.cards.slice() }));
    const b = HU.best(hand); const gone = new Set();
    for (const m of b.ms) { m.forEach(c => gone.add(c.id)); ms.push({ k: HU.kind(m), cards: m }); }
    hand = hand.filter(c => !gone.has(c.id));
    for (let g = 0; g < 20; g++) {
      const a = HU.attachOne(hand, ms); if (!a) break;
      const cs = hand.filter(c => a.ids.includes(c.id)); const m = ms[a.to]; m.cards = m.cards.concat(cs); m.k = HU.kind(m.cards);
      hand = hand.filter(c => !a.ids.includes(c.id));
    }
    return { hand, melds: b.ms };
  },
  thankMeld(h, c) {   // 버린 카드 c로 만들 수 있는 등록 중 가장 좋은 것
    let best = null, bv = -1;
    for (const m of HU.cands(h.concat([c]))) { if (!m.includes(c)) continue; const v = HU.sum(m); if (v > bv) { bv = v; best = m; } }
    return best;
  },
};

GAMES.hula = {
  id: 'hula', name: '훌라', icon: '1f33a', color: 'teal', minP: 2, maxP: 5, hidden: true,
  tag: '2~5인 · 러미', goal: '손패를 가장 먼저 모두 내려놓기', payout: '1등 ×인원수 · 훌라 ×2',
  setup(P, o) {
    const n = P.length, S = { n, deck: deck(), hands: P.map(() => []), pile: [], melds: [], turn: RNG.int(n), phase: 'start', reg: P.map(() => false),
      hum: P.map(isHuman), lv: P.map(p => p.level ?? 1), last: false, over: false, winner: -1, how: '', worst: -1, worstWhy: '', took: null, tq: null, turns: 0, regAtStart: false, thankFrom: -1, fresh: null };
    for (let k = 0; k < 7; k++) for (let i = 0; i < n; i++) S.hands[i].push(S.deck.pop());
    S.pile.push(S.deck.pop());
    return S;
  },
  top(S) { return S.pile[S.pile.length - 1] || null; },
  nextSeat(S, s) { return (s + 1) % S.n; },
  canStop(S, s) { return HU.sum(S.hands[s], true) <= 10; },
  blastOf(S, s) {
    if (S.reg[s] || S.hands[s].length !== 7) return null;
    const v = HU.sum(S.hands[s], false); return v <= 15 ? 'low' : v >= 83 ? 'high' : null;
  },
  sevens4(S, s) { return S.hands[s].filter(c => c.r === 7).length === 4; },
  next(S) {
    if (S.over) return null;
    if (S.phase === 'tq') return { seat: S.tq.seat, type: 'tq', opts: { card: S.tq.card }, auto: 7000 };
    if (S.phase === 'start') return { seat: S.turn, type: 'start', opts: { stop: this.canStop(S, S.turn), blast: this.blastOf(S, S.turn), take: !!this.top(S), s7: this.sevens4(S, S.turn) } };
    return { seat: S.turn, type: 'play', opts: { took: S.took } };
  },
  think(pr) { return pr.type === 'tq' ? 500 : pr.type === 'start' ? 750 : 620; },
  end(S, ev, winner, how, worst = -1, why = '') {
    S.over = true; S.winner = winner; S.how = how; S.worst = worst; S.worstWhy = why; S.phase = 'end';
    const T = { hula: '훌라!', low: '로우!', high: '하이!', seven4: '세븐 포카드!', out: '다 털었다!', stop: '스톱 성공!', stopfail: '스톱 실패…', exhaust: '덱 소진' };
    if (winner >= 0) ev.push({ t: 'say', s: winner, x: T[how] || '이겼다!' }, { t: 'banner', x: T[how] || '' }, { t: 'sfx', n: 'win' });
    return ev;
  },
  lowest(S, from, except = -1) {   // 점수가 가장 낮은 사람 (같으면 from 다음부터 가까운 순)
    let best = -1, bv = 1e9;
    for (let k = 1; k <= S.n; k++) { const s = (from + k) % S.n; if (s === except) continue; const v = HU.sum(S.hands[s], true); if (v < bv) { bv = v; best = s; } }
    return best;
  },
  goOut(S, seat, ev) {
    const how = !S.regAtStart ? 'hula' : 'out';
    if (S.thankFrom >= 0 && S.thankFrom !== seat) return this.end(S, ev, seat, how, S.thankFrom, '땡큐박');
    return this.end(S, ev, seat, how);
  },
  startTurn(S, s) { S.turn = s; S.phase = 'start'; S.took = null; S.thankFrom = -1; S.fresh = null; S.turns++; },
  act(S, seat, a, pr) {
    const ev = [], h = S.hands[seat];
    if (S.phase === 'start') {
      if (seat !== S.turn) return false;
      if (a.t === 'seven4') { if (!this.sevens4(S, seat)) return false; return this.end(S, ev, seat, 'seven4'); }
      if (a.t === 'blast') { const b = this.blastOf(S, seat); if (!b) return false; return this.end(S, ev, seat, b); }
      if (a.t === 'stop') {
        if (!this.canStop(S, seat)) return false;
        ev.push({ t: 'say', s: seat, x: '스톱!' }, { t: 'sfx', n: 'pop' });
        const mine = HU.sum(h, true), other = this.lowest(S, seat, seat);
        if (other >= 0 && HU.sum(S.hands[other], true) <= mine) return this.end(S, ev, other, 'stopfail', seat, '스톱박');
        return this.end(S, ev, seat, 'stop');
      }
      S.regAtStart = S.reg[seat];
      if (a.t === 'draw') {
        if (!S.deck.length) return false;
        const c = S.deck.pop(); h.push(c); S.fresh = c.id; if (!S.deck.length) S.last = true;
        ev.push({ t: 'sfx', n: 'card' });
      } else if (a.t === 'take') {
        const c = S.pile.pop(); if (!c) return false; h.push(c); S.took = c.id; S.fresh = c.id;
        ev.push({ t: 'sfx', n: 'card' }, { t: 'say', s: seat, x: RNG.pick(['그거 내가 가져갈게', '이 카드 좋네', '고마워!']) });
      } else return false;
      if (this.sevens4(S, seat)) return this.end(S, ev, seat, 'seven4');
      if (S.turns > 400) S.last = true;
      S.phase = 'play'; return ev;
    }
    if (S.phase === 'play') {
      if (seat !== S.turn) return false;
      if (a.t === 'meld' || a.t === 'automeld') {
        const groups = a.t === 'automeld' ? HU.best(h).ms : [h.filter(c => (a.ids || []).includes(c.id))];
        if (!groups.length || groups.some(g => !g.length)) return false;
        for (const g of groups) { if (a.t === 'meld' && g.length !== a.ids.length) return false; const k = HU.kind(g); if (!k) return false; }
        for (const g of groups) {
          const k = HU.kind(g); S.melds.push({ o: seat, k, cards: HU.order(g, k) });
          for (const c of g) h.splice(h.indexOf(c), 1);
        }
        S.reg[seat] = true; ev.push({ t: 'sfx', n: 'chip' }, { t: 'float', s: seat, x: '등록!', c: 'good' });
        if (!h.length) return this.goOut(S, seat, ev);
        return ev;
      }
      if (a.t === 'attach') {
        const m = S.melds[a.to], cs = h.filter(c => (a.ids || []).includes(c.id));
        if (!m || !cs.length || cs.length !== a.ids.length) return false;
        const k = HU.fits(m, cs); if (!k) return false;
        m.k = k; m.cards = HU.order(m.cards.concat(cs), k);
        for (const c of cs) h.splice(h.indexOf(c), 1);
        S.reg[seat] = true; ev.push({ t: 'sfx', n: 'card' }, { t: 'float', s: seat, x: '붙이기', c: 'good' });
        if (!h.length) return this.goOut(S, seat, ev);
        return ev;
      }
      if (a.t === 'discard') {
        const i = h.findIndex(c => c.id === a.id); if (i < 0) return false;
        if (a.id === S.took && h.length > 1) return false;           // 방금 가져온 카드는 바로 못 버림
        const c = h.splice(i, 1)[0]; S.pile.push(c); ev.push({ t: 'sfx', n: 'card' });
        if (!h.length) return this.goOut(S, seat, ev);
        if (S.last) { const w = this.lowest(S, seat); ev.push({ t: 'toast', x: '덱이 모두 떨어졌어요!' }); return this.end(S, ev, w, 'exhaust'); }
        // 땡큐 기회: 버린 사람 다음부터 가까운 순서로
        S.tq = { card: c, from: seat, q: [] };
        for (let k = 1; k < S.n; k++) S.tq.q.push((seat + k) % S.n);
        this.resolveTQ(S, ev); S._pause = 260; return ev;
      }
      return false;
    }
    if (S.phase === 'tq') {
      if (seat >= 0 && seat !== S.tq.seat) return false;
      if (a.t === 'thank') { if (!HU.thankMeld(S.hands[S.tq.seat], S.tq.card)) return false; this.doThank(S, S.tq.seat, ev); return ev; }
      if (a.t === 'pass' || a.t === 'auto') { this.resolveTQ(S, ev); return ev; }
      return false;
    }
    return false;
  },
  resolveTQ(S, ev) {
    const T = S.tq;
    while (T.q.length) {
      const s = T.q.shift();
      if (!HU.thankMeld(S.hands[s], T.card)) continue;
      if (S.hum[s]) { S.phase = 'tq'; T.seat = s; return; }
      if (this.aiThank(S, s)) { this.doThank(S, s, ev); return; }
    }
    const from = T.from; S.tq = null; this.startTurn(S, this.nextSeat(S, from));
  },
  aiThank(S, s) { const lv = S.lv[s]; return lv === 0 ? RNG.chance(.6) : true; },
  doThank(S, s, ev) {
    const T = S.tq, c = S.pile.pop(), h = S.hands[s];
    h.push(c); const m = HU.thankMeld(h.filter(x => x !== c), c);
    const k = HU.kind(m); S.melds.push({ o: s, k, cards: HU.order(m, k) });
    S.regAtStart = S.reg[s]; S.reg[s] = true;
    for (const x of m) h.splice(h.indexOf(x), 1);
    ev.push({ t: 'say', s, x: '땡큐!' }, { t: 'sfx', n: 'pop' }, { t: 'float', s, x: '땡큐 등록', c: 'good' });
    S.turn = s; S.phase = 'play'; S.took = null; S.fresh = null; S.thankFrom = T.from; S.tq = null; S.turns++;
    if (!h.length) this.goOut(S, s, ev);
  },
  ai(S, seat, pr, lv) {
    const h = S.hands[seat];
    if (pr.type === 'tq') return { t: this.aiThank(S, seat) ? 'thank' : 'pass' };
    if (pr.type === 'start') {
      const o = pr.opts;
      if (o.s7) return { t: 'seven4' };
      if (o.blast) return { t: 'blast' };
      if (o.stop) {
        const mine = HU.sum(h, true), oppMin = Math.min(...S.hands.map((x, i) => i === seat ? 99 : x.length));
        const lim = [3, 6, 9][lv];
        if (mine <= lim && (lv < 2 || oppMin * 3 > mine)) return { t: 'stop' };
      }
      const t = this.top(S);
      if (t && S.deck.length) {
        const mk = HU.thankMeld(h, t);
        if (mk && (lv > 0 || RNG.chance(.7))) return { t: 'take' };
        if (lv >= 1 && t.r !== 7 && HU.pt(t) <= 5) {
          const before = HU.settle(h, S.melds).hand, after = HU.settle(h.concat([t]), S.melds).hand;
          if (HU.sum(after) - HU.pt(t) < HU.sum(before) - 2 && lv === 2) return { t: 'take' };
        }
      }
      if (!S.deck.length) return { t: 'take' };
      return { t: 'draw' };
    }
    // 등록 → 붙이기 → 버리기
    const b = HU.best(h);
    if (b.ms.length && (lv > 0 || RNG.chance(.8))) return { t: 'meld', ids: b.ms[0].map(c => c.id) };
    const at = HU.attachOne(h, S.melds);
    if (at && (lv > 0 || RNG.chance(.7))) return { t: 'attach', ids: at.ids, to: at.to };
    return { t: 'discard', id: this.pickDiscard(S, seat, lv).id };
  },
  keepScore(h, c) {   // 남겨 둘 가치 (높을수록 안 버림)
    let k = 0;
    for (const x of h) {
      if (x === c) continue;
      if (x.r === c.r) k += 9;
      if (x.s === c.s) { const d = Math.min((x.r - c.r + 13) % 13, (c.r - x.r + 13) % 13); if (d === 1) k += 7; else if (d === 2) k += 3; }
    }
    return k;
  },
  pickDiscard(S, seat, lv, avoid = null) {
    const h = S.hands[seat], pool = h.filter(c => c.id !== S.took || h.length === 1);
    let best = pool[0], bs = -1e9;
    for (const c of pool) {
      let s = HU.pt(c) - this.keepScore(h, c) + RNG.float() * [8, 3, 1][lv];
      if (avoid && avoid.has(c.id)) s -= 60;
      if (s > bs) { bs = s; best = c; }
    }
    return best;
  },
  view(S, seat) {
    const V = { n: S.n, hand: S.hands[seat].slice(), counts: S.hands.map(x => x.length), melds: S.melds, top: this.top(S), pileN: S.pile.length, deckN: S.deck.length,
      turn: S.turn, phase: S.phase, reg: S.reg, over: S.over, winner: S.winner, how: S.how, worst: S.worst, last: S.last, took: S.took, fresh: S.turn === seat ? S.fresh : null,
      tq: S.tq ? { card: S.tq.card, seat: S.tq.seat === seat ? seat : -1, from: S.tq.from } : null };
    if (S.over) { V.reveal = S.hands; V.pts = S.hands.map(x => HU.sum(x, true)); }
    return V;
  },
  onUi(n, t, ui, V) {
    const L = ui.local; if (!L.sel) L.sel = [];
    if (n.startsWith('hs:')) { const id = n.slice(3); const i = L.sel.indexOf(id); if (i >= 0) L.sel.splice(i, 1); else L.sel.push(id); Sound.play('click'); }
    else if (n === 'sort') { L.byRank = !L.byRank; Sound.play('click'); }
    else if (n === 'clear') L.sel = [];
    ui.rerender();
  },
  render(V, ui) {
    const me = V.me, pr = V.prompt, L = (ui && ui.local) || {}, ops = others(V, V.n);
    const hand = L.byRank ? sortRank(V.hand) : sortHand(V.hand), ids = new Set(V.hand.map(c => c.id));
    L.sel = (L.sel || []).filter(id => ids.has(id));
    const sel = V.hand.filter(c => L.sel.includes(c.id)), play = pr && pr.type === 'play';
    const kind = sel.length ? HU.kind(sel) : null, to = sel.length ? HU.fitIndex(V.melds, sel) : -1;
    const d = V.dxm || {};
    const opp = i => seatBox(V, i, { turn: V.turn === i && !V.over, badge: V.reg[i] ? '' : '<i class="badge gray">미등록</i>',
      info: V.over ? `${V.pts[i]}점` : `<span class="mini-fan">${'<i></i>'.repeat(Math.min(V.counts[i], 8))}</span>${V.counts[i]}장` });
    const meldHTML = V.melds.length ? V.melds.map((m, i) => `<div class="hu-meld ${m.o === me ? 'mine' : ''} ${to === i && play ? 'fit' : ''}">${img(V.P[m.o].av, 'own')}<div class="hu-mc">${m.cards.map(c => C(c, 's')).join('')}</div></div>`).join('')
      : '<p class="hu-empty">아직 등록된 카드가 없어요</p>';
    const reveal = V.over ? `<div class="hu-reveal">${ops.map(i => `<div class="hu-rv">${img(V.P[i].av)}<div class="hu-mc">${V.reveal[i].length ? sortHand(V.reveal[i]).map(c => C(c, 's')).join('') : '<small>없음</small>'}</div></div>`).join('')}</div>` : '';
    let msg = waitMsg(V);
    if (pr && pr.type === 'start') msg = pr.opts.blast ? `${pr.opts.blast === 'low' ? '로우' : '하이'}! 선언하면 바로 이겨요` : '덱에서 뽑거나 버린 카드를 가져오세요';
    if (play) msg = sel.length ? (kind ? '등록할 수 있어요' : to >= 0 ? '붙일 수 있어요' : sel.length === 1 ? '이 카드를 버릴까요?' : '등록할 수 없는 조합이에요') : '카드를 골라 등록·붙이기 하고, 1장 버리세요';
    if (pr && pr.type === 'tq') msg = '땡큐 기회! 버린 카드로 바로 등록할 수 있어요';
    if (V.tq && V.tq.seat !== me && !pr) msg = `${esc(V.P[V.tq.from].name)}이(가) 버린 카드… 땡큐?`;
    if (V.over) msg = V.winner >= 0 ? `${esc(V.P[V.winner].name)} 승리!` : '게임 끝';
    const mine = hand.map(c => C(c, 'm', { ui: play || (pr && pr.type === 'start') ? `hs:${c.id}` : null,
      cls: [L.sel.includes(c.id) ? 'sel' : '', c.id === V.fresh ? 'fresh' : '', (d.rec || []).includes(c.id) ? 'dxrec' : '', (d.bad || []).includes(c.id) ? 'dxbad' : ''].join(' ') }));
    const pts = HU.sum(V.hand, true);
    const table = `<div class="lay hu">
      <div class="L-top opps n${ops.length}">${ops.map(opp).join('')}</div>
      <div class="L-mid hu-mid">
        <div class="hu-piles">
          <div class="pile-stack deck">${C(null, 'm')}<small>${V.deckN}장${V.last ? ' · 마지막' : ''}</small></div>
          <div class="pile-stack disc fx-center">${V.top ? C(V.top, 'm', { cls: V.tq && V.tq.seat === me ? 'dxrec' : '' }) : '<div class="card m empty"></div>'}<small>버린 카드</small></div>
        </div>
        <div class="hu-melds">${meldHTML}</div>
      </div>
      ${reveal}
      <div class="msg">${msg}</div>
      <div class="L-bot"><div class="L-me">${seatBox(V, me, { turn: V.turn === me && !V.over, cls: 'mine sm', badge: V.reg[me] ? '' : '<i class="badge gray">미등록</i>', info: `${V.hand.length}장 · ${pts}점` })}</div>
      <div class="L-hand my-hand">${handHTML(mine, 'm')}</div></div></div>`;
    let bar = dxmHula(V);
    if (pr && pr.type === 'start') {
      const o = pr.opts;
      if (o.s7) bar += btn('세븐 포카드!', { t: 'seven4' }, 'yellow hot', { big: true });
      if (o.blast) bar += btn(o.blast === 'low' ? '로우!' : '하이!', { t: 'blast' }, 'yellow hot', { big: true, sub: '바로 승리' });
      bar += btn('덱에서 뽑기', { t: 'draw' }, 'blue' + (d.pick === 'draw' ? ' hint' : ''), { big: !o.blast, disabled: !V.deckN });
      bar += btn('버린 카드 가져오기', { t: 'take' }, 'white' + (d.pick === 'take' ? ' hint' : ''), { disabled: !o.take });
      if (o.stop) bar += btn('스톱', { t: 'stop' }, 'pink' + (d.stop ? ' hint' : ''), { sub: `내 점수 ${pts}` });
    } else if (pr && pr.type === 'tq') {
      bar += btn('땡큐!', { t: 'thank' }, 'pink hot', { big: true }) + btn('패스', { t: 'pass' }, 'white');
    } else {
      const canDis = play && sel.length === 1 && (sel[0].id !== V.took || V.hand.length === 1);
      bar += btn('등록', play && kind ? { t: 'meld', ids: sel.map(c => c.id) } : null, 'green half', { disabled: !(play && kind) })
        + btn('붙이기', play && to >= 0 ? { t: 'attach', ids: sel.map(c => c.id), to } : null, 'blue half', { disabled: !(play && to >= 0) })
        + btn('버리기', canDis ? { t: 'discard', id: sel[0].id } : null, 'pink', { disabled: !canDis })
        + btn('모두 등록', play ? { t: 'automeld' } : null, 'white half', { disabled: !(play && HU.best(V.hand).ms.length) })
        + btn(L.byRank ? '숫자순' : '무늬순', null, 'white half', { ui: 'sort' });
    }
    return { table, bar };
  },
  result(S) {
    const w = S.winner, rest = [];
    for (let k = 1; k < S.n; k++) { const s = (w + k) % S.n; if (s !== S.worst) rest.push(s); }
    rest.sort((a, b) => (S.reg[b] - S.reg[a]) || (HU.sum(S.hands[a]) - HU.sum(S.hands[b])));
    const places = [w].concat(rest, S.worst >= 0 && S.worst !== w ? [S.worst] : []);
    const bonus = { hula: 2, low: 2, high: 2, seven4: 4 }[S.how] || 1;
    const NOTE = { hula: '훌라! (한 번에 모두 털기) ×2', low: '로우! (7장 합 15 이하) ×2', high: '하이! (7장 합 83 이상) ×2', seven4: '세븐 포카드! ×4', stop: '스톱 성공', stopfail: '스톱 실패 → 스톱박', exhaust: '덱 소진 · 점수 낮은 사람 승리', out: '' };
    let note = NOTE[S.how] || '';
    if (S.worstWhy === '땡큐박') note = (note ? note + ' · ' : '') + '땡큐박';
    return { places, bonus, note };
  },
};

/* ---------- 박진감 전용: 기계 신의 훌라 ----------
   덱 순서와 모두의 손패를 알고, 후보 행동마다 끝까지 여러 번 굴려 보고(상대는 실제 AI 정책) 가장 많이 이기는 쪽을 고른다. */
GAMES.hula.cloneS = S => ({ ...S, deck: S.deck.slice(), pile: S.pile.slice(), hands: S.hands.map(h => h.slice()), melds: S.melds.map(m => ({ ...m, cards: m.cards.slice() })),
  reg: S.reg.slice(), hum: S.hum.slice(), lv: S.lv.slice(), tq: S.tq ? { ...S.tq, q: S.tq.q.slice() } : null, _dx: null });
GAMES.hula.rollout = function (S0, me, first, n) {
  let score = 0;
  for (let t = 0; t < n; t++) {
    const S = this.cloneS(S0);
    if (this.act(S, me, first) === false) return -1;
    let g = 0;
    while (!S.over && g++ < 600) {
      const pr = this.next(S); if (!pr) break;
      const s = pr.seat, a = this.ai(S, s, pr, s === me ? 2 : S.lv[s]);
      if (this.act(S, s, a, pr) === false) { if (this.act(S, s, { t: pr.type === 'tq' ? 'pass' : pr.type === 'start' ? 'draw' : 'discard', id: S.hands[s][0] && S.hands[s][0].id }, pr) === false) break; }
    }
    if (S.over) { const r = this.result(S); score += r.places[0] === me ? 1 : 0; }
  }
  return score / n;
};
GAMES.hula.dxm = function (S, seat, pr) {
  if (!pr || pr.seat !== seat) return null;
  const G = this, h = S.hands[seat], opps = []; for (let k = 1; k < S.n; k++) opps.push((seat + k) % S.n);
  const xr = opps.map(o => ({ o, cards: sortHand(S.hands[o]) }));
  const key = [pr.type, S.turns, S.deck.length, S.pile.length, S.melds.length, S.hands.map(x => x.length).join(',')].join('-');
  if (S._dx && S._dx.key === key) return S._dx.v;
  const done = v => { v.xr = xr; S._dx = { key, v }; return v; };
  const thankers = c => opps.filter(o => HU.thankMeld(S.hands[o], c));
  const pickBest = cands => {
    const N = Math.max(10, Math.min(40, Math.floor(260 / cands.length)));
    for (const c of cands) c.p = G.rollout(S, seat, c.a, N);
    cands.sort((x, y) => y.p - x.p); return cands;
  };
  if (pr.type === 'tq') {
    const r = pickBest([{ a: { t: 'thank' } }, { a: { t: 'pass' } }]);
    return done({ act: r[0].a.t, why: r[0].a.t === 'thank' ? `<b>땡큐!</b> 승률 ${pct(r[0].p)}` : `이번엔 <b>패스</b>가 나아요 (승률 ${pct(r[0].p)} vs ${pct(r[1].p)})` });
  }
  if (pr.type === 'start') {
    const o = pr.opts;
    if (o.s7) return done({ why: '7이 네 장! 바로 선언하세요.' });
    if (o.blast) return done({ why: '선언하면 바로 이겨요.' });
    if (o.stop) {
      const mine = HU.sum(h), low = Math.min(...opps.map(x => HU.sum(S.hands[x])));
      if (low > mine) return done({ stop: true, why: `<b>스톱!</b> 상대 최저 ${low}점 > 내 ${mine}점 — 확실히 이겨요` });
    }
    const cands = []; const nextCard = S.deck[S.deck.length - 1], top = G.top(S);
    if (S.deck.length) cands.push({ a: { t: 'draw' }, pick: 'draw' });
    if (top) cands.push({ a: { t: 'take' }, pick: 'take' });
    const r = pickBest(cands), b = r[0];
    const warn = o.stop ? ' · 지금 스톱하면 져요' : '';
    return done({ pick: b.pick, next: nextCard, why: (b.pick === 'take' ? `<b>버린 카드</b>를 가져오세요` : `<b>덱에서 뽑기</b> — 다음 카드 ${cardTxt(nextCard)}`) + ` <small>승률 ${pct(b.p)}${r[1] ? ` (차선 ${pct(r[1].p)})` : ''}${warn}</small>` });
  }
  const b = HU.best(h);
  if (b.ms.length) return done({ rec: b.ms.flat().map(c => c.id), why: '표시된 카드를 <b>모두 등록</b>하세요' });
  const at = HU.attachOne(h, S.melds);
  if (at) return done({ rec: at.ids, why: '표시된 카드를 <b>붙이기</b> 하세요' });
  const bad = h.filter(c => thankers(c).length).map(c => c.id);
  const cands = h.filter(c => c.id !== S.took || h.length === 1).map(c => ({ a: { t: 'discard', id: c.id }, c }));
  const r = pickBest(cands), best = r[0];
  const danger = bad.length ? ' · 빨간 테두리는 버리면 <b>땡큐</b> 당해요' : '';
  return done({ rec: [best.c.id], bad, why: `${cardTxt(best.c)} 버리기 <small>승률 ${pct(best.p)}${r[1] ? ` (차선 ${pct(r[1].p)})` : ''}</small>${danger}` });
};
function dxmHula(V) {
  const d = V.dxm; if (!d || !V.prompt) return '';
  const xr = (d.xr || []).map(x => `<div class="dx-row">${img(V.P[x.o].av, 'ic')}${x.cards.map(cardTxt).join(' ') || '—'}</div>`).join('');
  return dxmBox(d, `${d.why}${xr ? `<div class="dx-xr">${xr}</div>` : ''}`);
}
