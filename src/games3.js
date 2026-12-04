/* ===================== 훌라 (2~5인) =====================
   규칙 기준: 한게임·넷마블 훌라 가이드, 나무위키 '훌라' (한국식)
   - 등록: 같은 숫자 3~4장 / 같은 무늬 연속 3장 이상(Q-K-A, K-A-2도 인정) / 7은 한 장씩 따로 등록 (7 두 장을 한 묶음으로 못 냄)
   - 붙이기: 한 번이라도 등록(또는 땡큐)한 사람만, 누구의 등록에든. 7 한 장짜리 등록에는 같은 무늬 6·8만
   - 차례: (스톱·족보 스톱) → 덱에서 뽑기 또는 땡큐 → 등록·붙이기 → 1장 버리기
   - 땡큐: 앞 사람이 버린 카드로 '새 등록(같은 숫자 3장 이상 / 같은 무늬 연속 3장 이상)'이 될 때만 가져와 바로 등록
     정통 훌라 = 내 차례에서만 / 전투 훌라 = 순서와 상관없이 가장 먼저 누른 사람(성공하면 그 사람 차례로)
   - 스톱: 뽑기 전, 등록한 사람만, 손패 합 10점 이하(2~3인) / 15점 이하(4~5인). 7은 14점 */
const HU = {
  pt: (c, s14 = true) => c.r === 7 ? (s14 ? 14 : 7) : c.r,
  sum(h, s14 = true) { let t = 0; for (const c of h) t += HU.pt(c, s14); return t; },
  nx: r => r === 13 ? 1 : r + 1,
  pv: r => r === 1 ? 13 : r - 1,
  // 같은 무늬 연속(한 바퀴 이어짐 허용). min: 최소 장수 (7에서 자라난 연속은 2장부터)
  runOrder(cards, min = 3) {
    if (cards.length < min || cards.length > 13) return null;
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
    if (cards.length === 1) return cards[0].r === 7 ? 'seven' : null;   // 한 장 등록은 7만
    if (cards.length >= 3 && cards.length <= 4 && cards.every(c => c.r === cards[0].r)) return 'set';
    if (HU.runOrder(cards)) return 'run';
    return null;
  },
  order(cards, k) { return k === 'run' ? HU.runOrder(cards, 2) : cards.slice().sort((a, b) => 'SHDC'.indexOf(a.s) - 'SHDC'.indexOf(b.s)); },
  // 판 위 등록에 cards를 붙일 수 있나 → 붙인 뒤의 종류
  fits(meld, cards) {
    const all = meld.cards.concat(cards);
    if (meld.k === 'set') return all.length <= 4 && all.every(c => c.r === meld.cards[0].r) ? 'set' : null;
    if (meld.k === 'seven') return HU.runOrder(all, 2) ? 'run' : null;    // 7 한 장 + 같은 무늬 6 또는 8 (다른 7은 따로 등록)
    if (meld.k === 'run') return HU.runOrder(all, 2) ? 'run' : null;
    return null;
  },
  fitIndex(melds, cards) { for (let i = 0; i < melds.length; i++) if (HU.fits(melds[i], cards)) return i; return -1; },
  // 선택한 카드를 등록 단위로 나누기: 7만 골랐으면 한 장씩 따로
  groups(sel) { return sel.length > 1 && sel.every(c => c.r === 7) ? sel.map(c => [c]) : [sel]; },
  // 손패에서 만들 수 있는 등록 후보 (7은 한 장씩. 7 세 장 묶음은 땡큐로만)
  cands(h, sevenSets = false) {
    const out = [];
    for (const c of h) if (c.r === 7) out.push([c]);
    const byR = {}; for (const c of h) (byR[c.r] = byR[c.r] || []).push(c);
    for (const r in byR) {
      const a = byR[r]; if (a.length < 3 || (+r === 7 && !sevenSets)) continue;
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
  best(h) {   // 동시에 등록할 수 있는 가장 좋은 조합 (없앨 수 있는 점수 최대)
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
  attachOne(h, melds) {
    const hs = h.slice().sort((a, b) => HU.pt(b) - HU.pt(a));
    for (const c of hs) { const i = HU.fitIndex(melds, [c]); if (i >= 0) return { ids: [c.id], to: i }; }
    return null;
  },
  // 땡큐: 버린 카드 c + 손패 2장 이상으로 만드는 새 등록(같은 숫자 3장 이상 / 같은 무늬 연속 3장 이상)
  thankMeld(h, c) {
    let best = null, bv = -1;
    for (const m of HU.cands(h.concat([c]), true)) { if (m.length < 3 || !m.includes(c)) continue; const v = HU.sum(m); if (v > bv) { bv = v; best = m; } }
    return best;
  },
  stopLimit: n => n >= 4 ? 15 : 10,
};
const HU_REACT = [[1500, 3800], [900, 2300], [500, 1300]];   // 전투 훌라 AI 반응 시간(ms) — 난이도별
const HU_JOKBO = { low: ['로우', 4], high: ['하이', 4], sf: ['스트레이트 플러시', 8], s7: ['세븐 포카드', 8] };

GAMES.hula = {
  id: 'hula', name: '훌라', icon: '1f33a', color: 'teal', minP: 2, maxP: 5, hidden: true,
  tag: '2~5인 · 러미', goal: '손패를 가장 먼저 모두 내려놓기', payout: '1등이 진 사람들의 판돈 · 훌라 ×4',
  setup(P, o) {
    const n = P.length, locals = P.filter(p => p.kind === 'local').length;
    const S = { n, deck: deck(), hands: P.map(() => []), pile: [], melds: [], turn: RNG.int(n), phase: 'start', reg: P.map(() => false), played: P.map(() => false),
      hum: P.map(isHuman), lv: P.map(p => p.level ?? 1), battle: o.rule !== 'classic' && locals <= 1,
      last: false, over: false, winner: -1, how: '', worst: -1, worstWhy: '', tq: null, turns: 0, regAtStart: false, thankFrom: -1, prevDisc: -1, turnThank: false, turnOthers: false, fresh: null };
    for (let k = 0; k < 7; k++) for (let i = 0; i < n; i++) S.hands[i].push(S.deck.pop());
    S.pile.push(S.deck.pop());
    S.played[S.turn] = true;
    return S;
  },
  top(S) { return S.pile[S.pile.length - 1] || null; },
  nextSeat(S, s) { return (s + 1) % S.n; },
  canStop(S, s) { return S.reg[s] && HU.sum(S.hands[s], true) <= HU.stopLimit(S.n); },
  jokbo(S, s) {   // 등록 전(7장 그대로)일 때만 되는 족보 스톱 + 세븐 포카드
    const h = S.hands[s], out = [];
    if (h.filter(c => c.r === 7).length === 4) out.push('s7');
    if (!S.reg[s] && h.length === 7) {
      if (HU.runOrder(h, 7)) out.push('sf');
      if (HU.sum(h, true) <= 15) out.push('low');
      if (HU.sum(h, false) >= 80) out.push('high');
    }
    return out;
  },
  canThankTop(S, s) { const t = this.top(S); return !!(t && HU.thankMeld(S.hands[s], t)); },
  next(S) {
    if (S.over) return null;
    if (S.phase === 'tq') {
      const T = S.tq, seats = T.hum.filter(s => !T.passed.includes(s)).concat(T.ai.map(a => a.s));
      return { race: { seats, timeout: 5000 }, type: 'tq', opts: { card: T.card } };
    }
    if (S.phase === 'start') return { seat: S.turn, type: 'start', opts: { stop: this.canStop(S, S.turn), jokbo: this.jokbo(S, S.turn), thank: this.canThankTop(S, S.turn), draw: S.deck.length > 0 } };
    return { seat: S.turn, type: 'play', opts: {} };
  },
  think(pr) { return pr.type === 'start' ? 750 : 620; },
  aiDelay(S, s, pr) {
    if (pr.type !== 'tq' || !S.tq) return undefined;
    const a = S.tq.ai.find(x => x.s === s); if (!a) return 1200;
    return Math.max(60, a.t - (Date.now() - S.tq.t0));
  },
  end(S, ev, winner, how, worst = -1, why = '') {
    S.over = true; S.winner = winner; S.how = how; S.worst = worst; S.worstWhy = why; S.phase = 'end'; S.tq = null;
    const T = { hula: '훌라!', perfect: '퍼펙트 훌라!', out: '다 털었다!', stop: '스톱 성공!', stopfail: '스톱 실패…', exhaust: '덱 소진', low: '로우!', high: '하이!', sf: '스트레이트 플러시!', s7: '세븐 포카드!' };
    if (winner >= 0) ev.push({ t: 'say', s: winner, x: T[how] || '이겼다!' }, { t: 'banner', x: T[how] || '' }, { t: 'sfx', n: 'win' });
    return ev;
  },
  // 점수가 가장 낮은 사람 (pool 안에서, 같으면 from 다음부터 가까운 순)
  lowest(S, from, pool) {
    let best = -1, bv = 1e9;
    for (let k = 1; k <= S.n; k++) { const s = (from + k) % S.n; if (!pool.includes(s)) continue; const v = HU.sum(S.hands[s], true); if (v < bv) { bv = v; best = s; } }
    return best;
  },
  goOut(S, seat, ev) {
    const how = S.regAtStart ? 'out' : (!S.turnThank && !S.turnOthers ? 'perfect' : 'hula');
    if (S.turnThank && S.thankFrom >= 0 && S.thankFrom !== seat) return this.end(S, ev, seat, how, S.thankFrom, '땡큐박');
    return this.end(S, ev, seat, how);
  },
  startTurn(S, s) { S.turn = s; S.phase = 'start'; S.tq = null; S.thankFrom = -1; S.turnThank = false; S.turnOthers = false; S.fresh = null; S.turns++; S.played[s] = true; },
  // 땡큐: 버린 카드를 가져와 그 카드가 든 등록을 바로 내려놓음 (from: 그 카드를 버린 사람, 처음 뒤집은 카드면 -1)
  doThank(S, s, from, ev) {
    const c = S.pile.pop(), h = S.hands[s], m = HU.thankMeld(h, c);
    const k = HU.kind(m); S.melds.push({ o: s, k, cards: HU.order(m, k) });
    S.regAtStart = S.reg[s]; S.reg[s] = true;
    for (const x of m) if (x !== c) h.splice(h.indexOf(x), 1);
    ev.push({ t: 'say', s, x: '땡큐!' }, { t: 'sfx', n: 'pop' }, { t: 'float', s, x: '땡큐 등록', c: 'good' });
    S.turn = s; S.phase = 'play'; S.tq = null; S.fresh = null; S.turnThank = true; S.turnOthers = false; S.played[s] = true;
    S.thankFrom = from; S.turns++;
    if (!h.length) this.goOut(S, s, ev);
  },
  // 전투 훌라: 버린 직후 땡큐 타임 (사람은 5초 안에 누르기, AI는 난이도별 반응 시간)
  openTQ(S, from, card, ev) {
    const elig = []; for (let k = 1; k < S.n; k++) { const s = (from + k) % S.n; if (HU.thankMeld(S.hands[s], card)) elig.push(s); }
    const hum = elig.filter(s => S.hum[s]);
    const ai = elig.filter(s => !S.hum[s] && this.aiThank(S, s)).map(s => { const [a, b] = HU_REACT[S.lv[s]] || HU_REACT[1]; return { s, t: a + RNG.int(b - a) }; }).sort((x, y) => x.t - y.t);
    if (!hum.length) { if (ai.length) this.doThank(S, ai[0].s, from, ev); else this.startTurn(S, this.nextSeat(S, from)); return; }
    S.phase = 'tq'; S.tq = { card, from, hum, passed: [], ai, t0: Date.now() };
  },
  closeTQ(S, ev) {   // 사람은 아무도 안 눌렀음 → 가장 빠른 AI가 가져가거나, 다음 차례
    const T = S.tq;
    if (T.ai.length) this.doThank(S, T.ai[0].s, T.from, ev); else this.startTurn(S, this.nextSeat(S, T.from));
  },
  act(S, seat, a, pr) {
    const ev = [];
    if (S.phase === 'tq') {
      const T = S.tq;
      if (a.t === 'timeout' && seat < 0) { this.closeTQ(S, ev); return ev; }
      if (a.t === 'thank') { if (!HU.thankMeld(S.hands[seat], T.card)) return false; this.doThank(S, seat, T.from, ev); return ev; }
      if (a.t === 'pass' && T.hum.includes(seat)) { T.passed.push(seat); if (T.hum.every(s => T.passed.includes(s))) this.closeTQ(S, ev); return ev; }
      return false;
    }
    if (seat !== S.turn) return false;
    const h = S.hands[seat];
    if (S.phase === 'start') {
      if (a.t === 'jokbo') { if (!this.jokbo(S, seat).includes(a.k)) return false; return this.end(S, ev, seat, a.k); }
      if (a.t === 'stop') {
        if (!this.canStop(S, seat)) return false;
        ev.push({ t: 'say', s: seat, x: '스톱!' }, { t: 'sfx', n: 'pop' });
        const regs = []; for (let s = 0; s < S.n; s++) if (s !== seat && S.reg[s]) regs.push(s);
        const mine = HU.sum(h, true), w = this.lowest(S, seat, regs);
        if (w >= 0 && HU.sum(S.hands[w], true) <= mine) return this.end(S, ev, w, 'stopfail', seat, '스톱박');
        return this.end(S, ev, seat, 'stop');
      }
      if (a.t === 'draw') {
        if (!S.deck.length) return false;
        S.regAtStart = S.reg[seat];
        const c = S.deck.pop(); h.push(c); S.fresh = c.id; if (!S.deck.length || S.turns > 400) S.last = true;
        ev.push({ t: 'sfx', n: 'card' });
        S.phase = 'play'; return ev;
      }
      if (a.t === 'thank') {
        if (!this.canThankTop(S, seat)) return false;
        this.doThank(S, seat, S.prevDisc, ev);
        return ev;
      }
      return false;
    }
    if (S.phase === 'play') {
      if (a.t === 'meld' || a.t === 'automeld') {
        const picked = h.filter(c => (a.ids || []).includes(c.id));
        if (a.t === 'meld' && picked.length !== (a.ids || []).length) return false;
        const groups = a.t === 'automeld' ? HU.best(h).ms : HU.groups(picked);
        if (!groups.length || groups.some(g => !g.length)) return false;
        for (const g of groups) if (!HU.kind(g)) return false;
        for (const g of groups) { const k = HU.kind(g); S.melds.push({ o: seat, k, cards: HU.order(g, k) }); for (const c of g) h.splice(h.indexOf(c), 1); }
        S.reg[seat] = true; ev.push({ t: 'sfx', n: 'chip' }, { t: 'float', s: seat, x: '등록!', c: 'good' });
        if (!h.length) return this.goOut(S, seat, ev);
        return ev;
      }
      if (a.t === 'attach') {
        if (!S.reg[seat]) return false;                                  // 붙이기는 등록한 사람만
        const m = S.melds[a.to], cs = h.filter(c => (a.ids || []).includes(c.id));
        if (!m || !cs.length || cs.length !== a.ids.length) return false;
        const k = HU.fits(m, cs); if (!k) return false;
        m.k = k; m.cards = HU.order(m.cards.concat(cs), k);
        for (const c of cs) h.splice(h.indexOf(c), 1);
        if (m.o !== seat) S.turnOthers = true;
        ev.push({ t: 'sfx', n: 'card' }, { t: 'float', s: seat, x: '붙이기', c: 'good' });
        if (!h.length) return this.goOut(S, seat, ev);
        return ev;
      }
      if (a.t === 'discard') {
        const i = h.findIndex(c => c.id === a.id); if (i < 0) return false;
        const c = h.splice(i, 1)[0]; S.pile.push(c); ev.push({ t: 'sfx', n: 'card' });
        if (!h.length) return this.goOut(S, seat, ev);
        if (S.last) {
          const regs = []; for (let s = 0; s < S.n; s++) if (S.reg[s]) regs.push(s);
          const pool = regs.length ? regs : [...Array(S.n).keys()];
          ev.push({ t: 'toast', x: '덱이 모두 떨어졌어요!' }); return this.end(S, ev, this.lowest(S, seat, pool), 'exhaust');
        }
        S.prevDisc = seat;
        if (S.battle) this.openTQ(S, seat, c, ev); else this.startTurn(S, this.nextSeat(S, seat));
        S._pause = 260; return ev;
      }
    }
    return false;
  },
  aiThank(S, s) { return S.lv[s] === 0 ? RNG.chance(.65) : true; },
  ai(S, seat, pr, lv) {
    const h = S.hands[seat];
    if (pr.type === 'tq') return S.tq && HU.thankMeld(h, S.tq.card) ? { t: 'thank' } : null;
    if (pr.type === 'start') {
      const o = pr.opts;
      if (o.jokbo.length) return { t: 'jokbo', k: o.jokbo[0] };
      if (o.stop) {
        const mine = HU.sum(h, true), lim = HU.stopLimit(S.n);
        const regOpp = []; for (let s = 0; s < S.n; s++) if (s !== seat && S.reg[s]) regOpp.push(S.hands[s].length);
        const guess = regOpp.length ? Math.min(...regOpp) * 4 : 99;
        const ok = [mine <= lim * 0.35, mine <= lim * 0.65 && guess > mine, mine <= lim && guess > mine + 2][lv];
        if (ok) return { t: 'stop' };
      }
      if (o.thank && (lv > 0 || RNG.chance(.7) || !o.draw)) return { t: 'thank' };
      if (o.draw) return { t: 'draw' };
      return o.thank ? { t: 'thank' } : null;
    }
    const b = HU.best(h);
    if (b.ms.length && (lv > 0 || RNG.chance(.8))) return { t: 'meld', ids: b.ms[0].map(c => c.id) };
    if (S.reg[seat]) { const at = HU.attachOne(h, S.melds); if (at && (lv > 0 || RNG.chance(.7))) return { t: 'attach', ids: at.ids, to: at.to }; }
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
  pickDiscard(S, seat, lv) {
    const h = S.hands[seat];
    let best = h[0], bs = -1e9;
    for (const c of h) { const s = HU.pt(c) - this.keepScore(h, c) + RNG.float() * [8, 3, 1][lv]; if (s > bs) { bs = s; best = c; } }
    return best;
  },
  view(S, seat) {
    const V = { n: S.n, hand: S.hands[seat].slice(), counts: S.hands.map(x => x.length), melds: S.melds, top: this.top(S), pileN: S.pile.length, deckN: S.deck.length,
      turn: S.turn, phase: S.phase, reg: S.reg, over: S.over, winner: S.winner, how: S.how, worst: S.worst, last: S.last, battle: S.battle, fresh: S.turn === seat ? S.fresh : null,
      tq: S.tq ? { from: S.tq.from } : null, limit: HU.stopLimit(S.n) };
    if (S.over) { V.reveal = S.hands; V.pts = S.hands.map(x => HU.sum(x, true)); }
    return V;
  },
  onUi(n, t, ui, V) {
    const L = ui.local; if (!L.sel) L.sel = [];
    if (n.startsWith('hs:')) { const id = n.slice(3); const i = L.sel.indexOf(id); if (i >= 0) L.sel.splice(i, 1); else L.sel.push(id); Sound.play('click'); }
    else if (n === 'sort') { L.byRank = !L.byRank; Sound.play('click'); }
    else if (n.startsWith('mt:')) { L.to = +n.slice(3); Sound.play('click'); }
    ui.rerender();
  },
  render(V, ui) {
    const me = V.me, pr = V.prompt, L = (ui && ui.local) || {}, ops = others(V, V.n);
    const hand = L.byRank ? sortRank(V.hand) : sortHand(V.hand), ids = new Set(V.hand.map(c => c.id));
    L.sel = (L.sel || []).filter(id => ids.has(id));
    const sel = V.hand.filter(c => L.sel.includes(c.id)), play = pr && pr.type === 'play', reg = V.reg[me];
    const multi7 = sel.length > 1 && sel.every(c => c.r === 7), kind = sel.length ? (multi7 ? 'seven' : HU.kind(sel)) : null;
    // 붙일 수 있는 등록이 여러 개면 판에서 눌러 고름
    const fitList = sel.length && reg && !multi7 ? V.melds.map((m, i) => HU.fits(m, sel) ? i : -1).filter(i => i >= 0) : [];
    const to = fitList.length ? (fitList.includes(L.to) ? L.to : fitList[0]) : -1;
    const d = V.dxm || {};
    const opp = i => seatBox(V, i, { turn: V.turn === i && !V.over, badge: V.reg[i] ? '' : '<i class="badge gray">미등록</i>',
      info: V.over ? `${V.pts[i]}점` : `<span class="mini-fan">${'<i></i>'.repeat(Math.min(V.counts[i], 8))}</span>${V.counts[i]}장` });
    const meldHTML = V.melds.length ? V.melds.map((m, i) => `<div class="hu-meld ${m.o === me ? 'mine' : ''} ${play && fitList.includes(i) ? 'fit' : ''} ${play && fitList.length > 1 && to === i ? 'pick' : ''}"${play && fitList.length > 1 ? ` data-ui="mt:${i}"` : ''}>${img(V.P[m.o].av, 'own')}<div class="hu-mc">${m.cards.map(c => C(c, 's')).join('')}</div></div>`).join('')
      : '<p class="hu-empty">아직 등록된 카드가 없어요</p>';
    const reveal = V.over ? `<div class="hu-reveal">${ops.map(i => `<div class="hu-rv">${img(V.P[i].av)}<div class="hu-mc">${V.reveal[i].length ? sortHand(V.reveal[i]).map(c => C(c, 's')).join('') : '<small>없음</small>'}</div></div>`).join('')}</div>` : '';
    let msg = waitMsg(V);
    if (pr && pr.type === 'start') msg = pr.opts.jokbo.length ? '족보 완성! 선언하면 바로 이겨요' : pr.opts.thank ? '버린 카드로 등록할 수 있어요 — 땡큐하거나 덱에서 뽑으세요' : '덱에서 1장 뽑으세요';
    if (play) msg = sel.length ? (multi7 ? `7 ${sel.length}장을 한 장씩 따로 등록해요` : kind ? '등록할 수 있어요' : fitList.length > 1 ? `붙일 곳이 ${fitList.length}군데예요 — 판에서 눌러 고르세요` : to >= 0 ? '붙일 수 있어요' : sel.length === 1 ? (!reg && HU.fitIndex(V.melds, sel) >= 0 ? '붙이기는 등록을 한 번 한 뒤에 할 수 있어요' : '이 카드를 버릴까요?') : '등록할 수 없는 조합이에요') : '카드를 골라 등록·붙이기 하고, 1장 버리세요';
    if (pr && pr.type === 'tq') msg = '땡큐 타임! 버린 카드로 바로 등록할 수 있어요';
    else if (V.tq) msg = `${esc(V.P[V.tq.from].name)}이(가) 버린 카드… 땡큐 타임`;
    if (V.over) msg = V.winner >= 0 ? `${esc(V.P[V.winner].name)} 승리!` : '게임 끝';
    const mine = hand.map(c => C(c, 'm', { ui: play || (pr && pr.type === 'start') ? `hs:${c.id}` : null,
      cls: [L.sel.includes(c.id) ? 'sel' : '', c.id === V.fresh ? 'fresh' : '', (d.rec || []).includes(c.id) ? 'dxrec' : '', (d.bad || []).includes(c.id) ? 'dxbad' : ''].join(' ') }));
    const pts = HU.sum(V.hand, true);
    const table = `<div class="lay hu">
      <div class="L-top opps n${ops.length}">${ops.map(opp).join('')}</div>
      <div class="L-mid hu-mid">
        <div class="hu-piles">
          <div class="pile-stack deck">${C(null, 'm')}<small>${V.deckN}장${V.last ? ' · 마지막' : ''}</small></div>
          <div class="pile-stack disc fx-center">${V.top ? C(V.top, 'm', { cls: pr && (pr.type === 'tq' || (pr.type === 'start' && pr.opts.thank)) ? 'dxrec' : '' }) : '<div class="card m empty"></div>'}<small>버린 카드</small></div>
          <small class="hu-rule">${V.battle ? '전투 훌라' : '정통 훌라'}</small>
        </div>
        <div class="hu-melds">${meldHTML}</div>
      </div>
      ${reveal}
      <div class="msg">${msg}</div>
      <div class="L-bot"><div class="L-me">${seatBox(V, me, { turn: V.turn === me && !V.over, cls: 'mine sm', badge: reg ? '' : '<i class="badge gray">미등록</i>', info: `${V.hand.length}장 · ${pts}점` })}</div>
      <div class="L-hand my-hand">${handHTML(mine, 'm')}</div></div></div>`;
    let bar = dxmHula(V);
    if (pr && pr.type === 'start') {
      const o = pr.opts;
      for (const k of o.jokbo) bar += btn(`${HU_JOKBO[k][0]}!`, { t: 'jokbo', k }, 'yellow hot', { big: true, sub: `족보 스톱 ×${HU_JOKBO[k][1]}` });
      bar += btn('땡큐', o.thank ? { t: 'thank' } : null, 'pink' + (d.pick === 'thank' ? ' hint' : ''), { disabled: !o.thank, sub: '버린 카드로 등록' });
      bar += btn('덱에서 뽑기', o.draw ? { t: 'draw' } : null, 'blue' + (d.pick === 'draw' ? ' hint' : ''), { big: !o.jokbo.length, disabled: !o.draw });
      if (o.stop) bar += btn('스톱', { t: 'stop' }, 'white' + (d.stop ? ' hint' : ''), { sub: `내 점수 ${pts} (${V.limit}점 이하)` });
    } else if (pr && pr.type === 'tq') {
      bar += `<div class="hu-timer"><i style="animation-duration:${(5 * speedF()).toFixed(2)}s"></i></div>` + btn('땡큐!', { t: 'thank' }, 'pink hot' + (d.act === 'thank' ? ' hint' : ''), { big: true }) + btn('패스', { t: 'pass' }, 'white' + (d.act === 'pass' ? ' hint' : ''));
    } else {
      bar += btn('등록', play && kind ? { t: 'meld', ids: sel.map(c => c.id) } : null, 'green half', { disabled: !(play && kind) })
        + btn('붙이기', play && to >= 0 ? { t: 'attach', ids: sel.map(c => c.id), to } : null, 'blue half', { disabled: !(play && to >= 0) })
        + btn('버리기', play && sel.length === 1 ? { t: 'discard', id: sel[0].id } : null, 'pink', { disabled: !(play && sel.length === 1) })
        + btn('모두 등록', play ? { t: 'automeld' } : null, 'white half', { disabled: !(play && HU.best(V.hand).ms.length) })
        + btn(L.byRank ? '숫자순' : '무늬순', null, 'white half', { ui: 'sort' });
    }
    return { table, bar };
  },
  /* 정산: 진 사람 i가 내는 배수 m_i = 판 배수 × 미등록박(2) × 세븐박(2)
     독박(스톱박 ×4·땡큐박 ×2)은 혼자 다른 패자들 몫까지 냄. 이긴 사람은 받은 합계 */
  result(S) {
    const w = S.winner, n = S.n, culprit = S.worst >= 0 && S.worst !== w ? S.worst : -1;
    const rest = [];
    for (let k = 1; k < n; k++) { const s = (w + k) % n; if (s !== culprit) rest.push(s); }
    rest.sort((a, b) => (S.reg[b] - S.reg[a]) || (HU.sum(S.hands[a]) - HU.sum(S.hands[b])));
    const places = [w].concat(rest, culprit >= 0 ? [culprit] : []);
    const G = { hula: 4, perfect: 5, low: 4, high: 4, sf: 8, s7: 8 }[S.how] || 1;
    const tags = S.hands.map(() => []), mult = S.hands.map(() => 0);
    for (let s = 0; s < n; s++) {
      if (s === w) continue;
      let m = G;
      if (!S.reg[s]) { m *= 2; tags[s].push('미등록박'); }
      if (S.played[s] && S.hands[s].some(c => c.r === 7)) { m *= 2; tags[s].push('세븐박'); }
      mult[s] = m;
    }
    const net = S.hands.map(() => 0);
    if (culprit >= 0) {
      const K = S.worstWhy === '스톱박' ? 4 : 2; let pay = mult[culprit] * K;
      for (let s = 0; s < n; s++) if (s !== w && s !== culprit) pay += mult[s];
      tags[culprit].push(`${S.worstWhy} ×${K}`); net[culprit] = -pay; net[w] = pay;
    } else for (let s = 0; s < n; s++) if (s !== w) { net[s] = -mult[s]; net[w] += mult[s]; }
    const NOTE = { hula: '훌라! (한 번에 모두 털기) ×4', perfect: '퍼펙트 훌라! (내 패만으로) ×5', low: '로우 족보 ×4', high: '하이 족보 ×4', sf: '스트레이트 플러시 ×8', s7: '세븐 포카드 ×8',
      stop: '스톱 성공', stopfail: '스톱 실패 → 스톱박', exhaust: '덱 소진 · 점수 낮은 사람 승리', out: '다 털고 승리' };
    let note = NOTE[S.how] || '';
    if (S.worstWhy === '땡큐박') note += ' · 땡큐박';
    return { places, note, net, tags, mult };
  },
};

/* ---------- 박진감 전용: 기계 신의 훌라 ----------
   덱 순서와 모두의 손패를 알고, 후보 행동마다 끝까지 여러 번 굴려 보고(상대는 실제 AI 정책) 가장 많이 이기는 쪽을 고른다. */
GAMES.hula.cloneS = S => ({ ...S, deck: S.deck.slice(), pile: S.pile.slice(), hands: S.hands.map(h => h.slice()), melds: S.melds.map(m => ({ ...m, cards: m.cards.slice() })),
  reg: S.reg.slice(), played: S.played.slice(), hum: S.hum.slice(), lv: S.lv.slice(), tq: S.tq ? { ...S.tq, hum: S.tq.hum.slice(), passed: S.tq.passed.slice(), ai: S.tq.ai.slice() } : null, _dx: null });
// 시뮬레이션용: 땡큐 타임을 즉시 결정 (나는 0.8초, 다른 사람은 1.2초에 누른다고 가정)
GAMES.hula.simRace = function (S, me, mine = true) {
  const T = S.tq, want = T.ai.slice();
  for (const s of T.hum) if (!T.passed.includes(s) && (s !== me || mine) && HU.thankMeld(S.hands[s], T.card)) want.push({ s, t: s === me ? 800 : 1200 });
  want.sort((a, b) => a.t - b.t);
  const ev = [];
  if (want.length) this.doThank(S, want[0].s, T.from, ev); else this.startTurn(S, this.nextSeat(S, T.from));
};
GAMES.hula.rollout = function (S0, me, first, n) {
  let score = 0;
  for (let t = 0; t < n; t++) {
    const S = this.cloneS(S0);
    if (first.t === 'race') this.simRace(S, me, first.mine);
    else if (this.act(S, first.s ?? me, first) === false) return -1;
    let g = 0;
    while (!S.over && g++ < 600) {
      const pr = this.next(S); if (!pr) break;
      if (pr.race) { this.simRace(S, me); continue; }
      const s = pr.seat; let a = this.ai(S, s, pr, s === me ? 2 : S.lv[s]);
      if (!a || this.act(S, s, a, pr) === false) { const h = S.hands[s]; if (this.act(S, s, pr.type === 'start' ? { t: S.deck.length ? 'draw' : 'thank' } : { t: 'discard', id: h[0] && h[0].id }, pr) === false) break; }
    }
    if (S.over) score += this.result(S).places[0] === me ? 1 : 0;
  }
  return score / n;
};
GAMES.hula.dxm = function (S, seat, pr) {
  if (!pr) return null;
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
    const r = pickBest([{ a: { t: 'race', mine: true }, k: 'thank' }, { a: { t: 'race', mine: false }, k: 'pass' }]);
    const ahead = S.tq.ai.length ? ` · AI가 ${(S.tq.ai[0].t / 1000).toFixed(1)}초 안에 가져가요` : '';
    return done({ act: r[0].k, why: r[0].k === 'thank' ? `<b>땡큐!</b> 승률 ${pct(r[0].p)}<small>${ahead}</small>` : `이번엔 <b>패스</b> (승률 ${pct(r[0].p)} vs ${pct(r[1].p)})` });
  }
  if (pr.type === 'start') {
    const o = pr.opts;
    if (o.jokbo.length) return done({ why: `<b>${HU_JOKBO[o.jokbo[0]][0]}</b> 선언하면 바로 이겨요 (×${HU_JOKBO[o.jokbo[0]][1]})` });
    if (o.stop) {
      const mine = HU.sum(h), regs = opps.filter(x => S.reg[x]);
      const low = regs.length ? Math.min(...regs.map(x => HU.sum(S.hands[x]))) : 999;
      if (low > mine) return done({ stop: true, why: `<b>스톱!</b> 등록한 상대 최저 ${low < 999 ? low + '점' : '없음'} > 내 ${mine}점 — 확실히 이겨요` });
    }
    const cands = [], nextCard = S.deck[S.deck.length - 1];
    if (o.draw) cands.push({ a: { t: 'draw' }, pick: 'draw' });
    if (o.thank) cands.push({ a: { t: 'thank' }, pick: 'thank' });
    if (!cands.length) return done({ why: '할 수 있는 행동이 없어요' });
    const r = pickBest(cands), b = r[0];
    const warn = o.stop ? ' · 지금 스톱하면 져요' : '';
    return done({ pick: b.pick, next: nextCard, why: (b.pick === 'thank' ? '<b>땡큐</b>하세요' : `<b>덱에서 뽑기</b> — 다음 카드 ${cardTxt(nextCard)}`) + ` <small>승률 ${pct(b.p)}${r[1] ? ` (차선 ${pct(r[1].p)})` : ''}${warn}</small>` });
  }
  const b = HU.best(h);
  if (b.ms.length) return done({ rec: b.ms.flat().map(c => c.id), why: '표시된 카드를 <b>모두 등록</b>하세요' });
  if (S.reg[seat]) { const at = HU.attachOne(h, S.melds); if (at) return done({ rec: at.ids, why: '표시된 카드를 <b>붙이기</b> 하세요' }); }
  const bad = h.filter(c => thankers(c).length).map(c => c.id);
  const cands = h.map(c => ({ a: { t: 'discard', id: c.id }, c }));
  const r = pickBest(cands), best = r[0];
  const danger = bad.length ? ' · 빨간 테두리는 버리면 <b>땡큐</b> 당할 수 있어요' : '';
  return done({ rec: [best.c.id], bad, why: `${cardTxt(best.c)} 버리기 <small>승률 ${pct(best.p)}${r[1] ? ` (차선 ${pct(r[1].p)})` : ''}</small>${danger}` });
};
function dxmHula(V) {
  const d = V.dxm; if (!d || !V.prompt) return '';
  const xr = (d.xr || []).map(x => `<div class="dx-row">${img(V.P[x.o].av, 'ic')}${x.cards.map(cardTxt).join(' ') || '—'}</div>`).join('');
  return dxmBox(d, `${d.why}${xr ? `<div class="dx-xr">${xr}</div>` : ''}`);
}
