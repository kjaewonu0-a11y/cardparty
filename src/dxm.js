'use strict';
/* =========================================================
   이스터에그: 데우스 엑스 마키나 (기계 신)
   닉네임이 '박진감'일 때, 혼자 하는 모드(일반·스토리)에서만 켜짐.
   숨겨진 정보를 꿰뚫어 보고, AI의 실제 판단 로직으로 반응을 시뮬레이션해서 최선의 수를 알려 줌.
   ========================================================= */
const DXM_NAME = '박진감';
const dxmOn = () => (Save.d.name || '').trim() === DXM_NAME;
function dxmBox(d, html) {
  if (!d || !html) return '';
  return `<div class="dxm"><div class="dxm-h">${img('1f52e', 'ic')}<b>데우스 엑스 마키나</b></div><div class="dxm-b">${html}</div></div>`;
}
const S_BOARD = d => d.board.length - (d.future || 0);
const cardTxt = c => c ? `<span class="${isRed(c) ? 'rs' : 'bs'}">${SUIT_CH[c.s] || ''}${c.s === 'X' ? '조커' : rankLabel(c.r)}</span>` : '?';

/* ---------- 하이로우: 다음 카드를 미리 봄 ---------- */
GAMES.hilo.dxm = function (S, me, pr) {
  const nx = S.deck.length ? S.deck[S.deck.length - 1] : null;
  if (!pr || pr.seat !== me) return { next: nx };
  let rec = null;
  if (nx) rec = pr.type === 'guess' ? (nx.r > S.cur.r ? 'hi' : nx.r < S.cur.r ? 'lo' : 'none') : (nx.r === S.cur.r ? 'stop' : 'go');
  return { next: nx, rec };
};
function dxmHilo(V) {
  const d = V.dxm; if (!d || !V.prompt) return '';
  if (!d.next) return dxmBox(d, '덱을 새로 섞어서 다음 카드가 흐려요… 확률을 믿으세요');
  const m = { hi: '▲ <b>높다</b>가 정답', lo: '▼ <b>낮다</b>가 정답', none: '같은 숫자라 무엇을 골라도 실패… 액땜하세요', go: '다음도 맞힐 수 있어요. <b>계속!</b>', stop: '다음은 같은 숫자! <b>지금 멈추세요</b>' };
  return dxmBox(d, `다음 카드 ${cardTxt(d.next)} → ${m[d.rec]}`);
}

/* ---------- 도둑잡기: 상대 패 투시 ---------- */
GAMES.thief.dxm = function (S, me, pr) {
  if (!pr || pr.seat !== me) return {};
  const faces = S.perm.map(i => S.hands[S.tgt][i]), mine = new Set(S.hands[me].map(c => c.r));
  let rec = faces.findIndex(c => c.s !== 'X' && mine.has(c.r));
  if (rec < 0) rec = faces.findIndex(c => c.s !== 'X');
  return { faces, rec, joker: faces.findIndex(c => c.s === 'X') };
};

/* ---------- 원카드: 모든 패와 덱 순서를 알고, 수마다 끝까지 굴려 보고 고름 ---------- */
GAMES.onecard.cloneS = S => ({ ...S, deck: S.deck.slice(), hands: S.hands.map(h => h.slice()), pile: S.pile.slice(), out: S.out.slice(), q: S.q.slice(), fx: S.fx ? { ...S.fx } : null });
GAMES.onecard.rollout = function (S0, me, first, n) {
  let wins = 0;
  for (let t = 0; t < n; t++) {
    const S = this.cloneS(S0);
    if (this.act(S, me, first) === false) return -1;
    let g = 0;
    while (S.winner < 0 && !S.done && g++ < 500) {
      const pr = this.next(S); if (!pr) break;
      if (pr.race) { this.act(S, S.holder, { t: 'call' }); continue; }
      const a = this.ai(S, pr.seat, pr, 2);
      if (this.act(S, pr.seat, a) === false) this.act(S, pr.seat, { t: 'draw' });
    }
    if (S.winner === me) wins++;
  }
  return wins / n;
};
GAMES.onecard.dxm = function (S, me, pr) {
  if (!pr || pr.seat !== me || (pr.type !== 'turn' && pr.type !== 'suit')) return {};
  const key = [pr.type, S.pile.length, S.deck.length, S.attack, S.hands.map(h => h.length).join(','), S.turn].join('-');
  if (S._dx && S._dx.key === key) return S._dx.v;
  const nxt = this.step(S, me), cands = [];
  if (pr.type === 'suit') SUITS.forEach(su => cands.push({ a: { suit: su }, suit: su }));
  else {
    S.hands[me].filter(c => this.canPlay(S, c)).forEach(c => cands.push({ a: { t: 'play', id: c.id }, card: c }));
    cands.push({ a: { t: 'draw' }, draw: true });
  }
  const N = Math.max(24, Math.min(60, Math.floor(420 / cands.length)));
  for (const c of cands) c.p = this.rollout(S, me, c.a, N);
  cands.sort((x, y) => y.p - x.p);
  const best = cands[0], second = cands[1];
  const v = { nxt, p: best.p, alt: second ? second.p : null };
  if (best.suit) v.suit = best.suit; else if (best.draw) v.draw = true; else { v.rec = best.card.id; v.card = best.card; }
  v.why = `이렇게 하면 승률 ${pct(best.p)}${second ? ` (차선 ${pct(second.p)})` : ''}`;
  S._dx = { key, v }; return v;
};
function dxmOnecard(V) {
  const d = V.dxm; if (!d || !V.prompt) return '';
  const who = d.nxt != null ? esc(V.P[d.nxt].name) : '';
  if (d.suit) return dxmBox(d, `<b>${SUIT_KO[d.suit]}</b>로 바꾸세요 <small>${d.why}</small>`);
  if (d.draw) return dxmBox(d, `<b>한 장 받기</b>가 최선 <small>${d.why}</small>`);
  if (d.card) return dxmBox(d, `${cardTxt(d.card)} 내기 <small>${d.why}</small>`);
  return '';
}

/* ---------- 블랙잭: 딜러 히든 카드와 다음 카드들을 미리 봄 → 완벽한 수 ---------- */
GAMES.blackjack.solve = function (S, me, hands0, allowMoney) {
  const shoe = S.shoe, race = S.mode !== 'chips', dealer0 = S.dealer;
  const clone = hs => hs.map(h => ({ ...h, cards: h.cards.slice() }));
  const payoff = (hs, p) => {
    const d = dealer0.slice(); let q = p;
    const live = hs.some(h => bjVal(h.cards).t <= 21 && !(!h.split && h.cards.length === 2 && bjVal(h.cards).t === 21));
    if (live) while (bjVal(d).t < 17) { if (q < 0) return 0; d.push(shoe[q--]); }
    const dv = bjVal(d).t, dBJ = d.length === 2 && dv === 21; let tot = 0;
    for (const h of hs) {
      const v = bjVal(h.cards).t, bj = !h.split && h.cards.length === 2 && v === 21; let r;
      if (v > 21) r = -1; else if (bj && !dBJ) r = race ? 1 : 1.5; else if (dBJ && !bj) r = -1; else if (dv > 21 || v > dv) r = 1; else if (v < dv) r = -1; else r = 0;
      tot += race ? r : r * h.mult;
    }
    return tot;
  };
  const rec = (hs, i, p, depth) => {
    while (i < hs.length && hs[i].done) i++;
    if (i >= hs.length || depth > 14) return { v: payoff(hs, p) };
    const h = hs[i], two = h.cards.length === 2, out = [];
    { const a = clone(hs); a[i].done = true; out.push({ a: 'stand', v: rec(a, i + 1, p, depth + 1).v }); }
    if (p >= 0 && !h.splitAce) { const a = clone(hs); a[i].cards.push(shoe[p]); const t = bjVal(a[i].cards).t; if (t >= 21) a[i].done = true; out.push({ a: 'hit', v: rec(a, t >= 21 ? i + 1 : i, p - 1, depth + 1).v }); }
    if (two && !h.splitAce && p >= 0 && allowMoney) { const a = clone(hs); a[i].cards.push(shoe[p]); a[i].mult *= 2; a[i].done = true; out.push({ a: 'double', v: rec(a, i + 1, p - 1, depth + 1).v }); }
    if (two && hs.length === 1 && allowMoney && p >= 1 && Math.min(10, h.cards[0].r) === Math.min(10, h.cards[1].r)) {
      const ace = h.cards[0].r === 1, a = [{ ...h, cards: [h.cards[0], shoe[p - 1]], split: true, splitAce: ace, done: ace }, { ...h, cards: [h.cards[1], shoe[p]], split: true, splitAce: ace, done: ace }];
      out.push({ a: 'split', v: rec(a, 0, p - 2, depth + 1).v });
    }
    out.sort((x, y) => y.v - x.v || (x.a === 'stand' ? -1 : 0));
    return out[0];
  };
  return rec;
};
GAMES.blackjack.dxm = function (S, me, pr) {
  const next = S.shoe[S.shoe.length - 1], out = { hole: S.dealer[1] || null, next };
  if (!pr || pr.seat !== me) return out;
  const key = [S.round, S.phase, S.shoe.length, S.cur.h, me].join('-');
  if (S._dx && S._dx.key === key) return Object.assign(out, S._dx.v);
  let v;
  if (pr.type === 'play') {
    const P = S.pl[me], hands = P.hands.map(H => ({ cards: H.cards.slice(), done: !!H.done, mult: H.doubled ? 2 : 1, split: !!H.split, splitAce: !!H.splitAce }));
    const can = this.can(S, me, S.cur.h), r = this.solve(S, me, hands, can.double || can.split)(hands, S.cur.h, S.shoe.length - 1, 0);
    let act = r.a; if (!can[act]) act = can.hit && act === 'double' ? 'hit' : 'stand';
    v = { act, val: r.v };
  } else if (pr.type === 'bet') {
    // 다음 판 그대로 미리 돌려 보기
    const sh = S.shoe, n = sh.length, P = S.pl[me];
    const deal = [sh[n - 1], sh[n - 3]], dl = [sh[n - 2], sh[n - 4]];
    const fake = { ...S, dealer: dl };
    const hands = [{ cards: deal, done: false, mult: 1, split: false, splitAce: false }];
    const pBJ = bjVal(deal).t === 21, dBJ = (dl[0].r === 1 || dl[0].r >= 10) && bjVal(dl).t === 21;
    let full, nd;
    if (dBJ) full = nd = pBJ ? 0 : -1;
    else if (pBJ) full = nd = 1.5;
    else { full = this.solve(fake, me, hands, true)(hands, 0, n - 5, 0).v; nd = this.solve(fake, me, hands, false)(hands, 0, n - 5, 0).v; }
    const chips = P.chips;
    let bet = S.minBet, why;
    if (nd > 0) { bet = chips; why = pBJ ? '다음 판은 블랙잭!' : '다음 판은 이겨요'; }
    else if (full > 0) { bet = Math.max(S.minBet, Math.floor(chips / 2 / 10) * 10); why = '더블/스플릿으로 이기는 판 — 반만 거세요'; }
    else { why = full === 0 ? '다음 판은 비겨요' : '다음 판은 져요'; }
    v = { bet: Math.min(bet, chips, S.maxBet || 1e9), why, full, cards: deal, up: dl[0] };
  }
  S._dx = { key, v }; return Object.assign(out, v);
};
function dxmBlackjack(V) {
  const d = V.dxm; if (!d || !V.prompt) return '';
  if (V.prompt.type === 'bet' && d.why) return dxmBox(d, `${d.why} <small>(내 패 ${cardTxt(d.cards[0])}${cardTxt(d.cards[1])} vs 딜러 ${cardTxt(d.up)})</small><br><button class="btn white sm" data-ui="dxbet:${d.bet}">추천 베팅 ${fmt(d.bet)}</button>`);
  if (V.prompt.type === 'play' && d.act) {
    const res = d.val > 0 ? '이 판 이겨요' : d.val < 0 ? '이 판은 못 살려요' : '비겨요';
    return dxmBox(d, `딜러 숨긴 카드 ${cardTxt(d.hole)} · 다음 카드 ${cardTxt(d.next)}<br>→ <b>${{ hit: '히트', stand: '스탠드', double: '더블', split: '스플릿' }[d.act]}</b> <small>${res}</small>`);
  }
  return '';
}

/* ---------- 인디언 포커: 내 카드를 꿰뚫어 보고 AI 반응을 예측 ---------- */
GAMES.indian.dxm = function (S, me, pr) {
  const out = { my: S.card[me] };
  if (!pr || pr.seat !== me || !S.card[me]) return out;
  const key = [S.round, S.pot, S.bet.join(','), S.raises, me].join('-');
  if (S._dx && S._dx.key === key) return Object.assign(out, S._dx.v);
  const o = 1 - me, mv = S.card[me].r, ov = S.card[o].r, op = pr.opts, P = S.pot, C = op.toCall;
  const res = mv > ov ? 1 : mv < ov ? -1 : 0, pen = mv === 10 ? Math.min(10, S.chips[me]) : 0;
  const foldP = x => {
    const S2 = { ...S, bet: S.bet.slice(), chips: S.chips.slice(), agg: S.agg.slice() };
    const pay = C + x; S2.chips[me] -= pay; S2.bet[me] += pay; S2.pot = P + pay; S2.raises = S.raises + 1; S2.agg[me] = true;
    const oo = this.opts(S2, o); let f = 0; const K = 200;
    for (let k = 0; k < K; k++) if (this.ai(S2, o, { opts: oo }, S.lv[o]).t === 'fold') f++;
    return f / K;
  };
  const cands = [];
  if (C > 0) { cands.push({ act: 'fold', ev: res === 0 ? -P / 2 - pen : -pen }); cands.push({ act: 'call', ev: res > 0 ? P : res < 0 ? -C : -C / 2 }); }
  else cands.push({ act: 'check', ev: res > 0 ? P : 0 });
  const xs = [...new Set([1, 2, 3, 5, 10, op.maxR])].filter(x => x >= 1 && x <= op.maxR);
  for (const x of xs) {
    const pf = foldP(x);
    const ev = res > 0 ? P + (1 - pf) * x : res < 0 ? pf * P - (1 - pf) * (C + x) : pf * P / 2 - (1 - pf) * (C + x) / 2;
    cands.push({ act: 'raise', x, pf, ev });
  }
  cands.sort((a, b) => b.ev - a.ev || (a.act === 'raise' ? 1 : -1));
  const v = { rec: cands[0], res, mv };
  S._dx = { key, v }; return Object.assign(out, v);
};
function dxmIndian(V) {
  const d = V.dxm; if (!d || !V.prompt || !d.rec) return '';
  const r = d.rec, mine = d.my ? cardTxt(d.my) : '?';
  const head = d.res > 0 ? `내 카드 ${mine} — <b>이기는 판!</b>` : d.res < 0 ? `내 카드 ${mine} — 지는 판` : `내 카드 ${mine} — 같은 숫자`;
  const act = r.act === 'raise' ? (d.res > 0 ? `<b>+${r.x} 레이즈</b> <small>(상대가 받을 확률 ${pct(1 - r.pf)})</small>` : `<b>+${r.x} 블러핑</b> <small>(상대 다이 확률 ${pct(r.pf)})</small>`)
    : r.act === 'fold' ? `<b>다이</b>${d.mv === 10 ? ' <small>(벌칙 감수)</small>' : ''}` : r.act === 'call' ? '<b>콜</b>' : '<b>체크</b>';
  return dxmBox(d, `${head}<br>→ ${act}`);
}

/* ---------- 텍사스 홀덤: 모든 패를 꿰뚫고, AI의 실제 판단으로 폴드 확률까지 계산 ---------- */
GAMES.holdem.trueEq = function (S, me, sims) {
  const con = this.cont(S), dead = new Set();
  for (let i = 0; i < S.n; i++) S.hole[i].forEach(c => dead.add(toInt(c)));
  S.board.forEach(c => dead.add(toInt(c)));
  const rest = []; for (let r = 2; r <= 14; r++) for (let s = 0; s < 4; s++) { const v = r * 4 + s; if (!dead.has(v)) rest.push(v); }
  const Bd = S.board.map(toInt), need = 5 - Bd.length, hands = con.map(i => S.hole[i].map(toInt)), mi = con.indexOf(me);
  const n = need ? sims : 1, a = rest.slice(); let score = 0;
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < need; i++) { const j = i + RNG.int(a.length - i); const x = a[i]; a[i] = a[j]; a[j] = x; }
    const bd = Bd.concat(a.slice(0, need)), vals = hands.map(h => eval7(h.concat(bd))), best = Math.max(...vals);
    if (vals[mi] === best) score += 1 / vals.filter(v => v === best).length;
  }
  return score / n;
};
GAMES.holdem.cloneS = S => ({ ...S, chips: S.chips.slice(), out: S.out.slice(), elim: S.elim.slice(), bet: S.bet.slice(), total: S.total.slice(), folded: S.folded.slice(), allin: S.allin.slice(), needs: S.needs.slice(), shown: S.shown.slice(), last: S.last.slice(), ag: S.ag.slice(), cl: S.cl.slice(), board: S.board.slice(), dk: S.dk.slice(), win: null, _dx: null });
/** 이 수를 두었을 때 핸드 끝까지 굴려 본 평균 칩 증감 (AI는 실제 판단 로직 사용) */
GAMES.holdem.rollHand = function (S0, me, first, aiEq, share, n) {
  let sum = 0;
  for (let t = 0; t < n; t++) {
    const S = this.cloneS(S0);
    if (this.act(S, me, first) === false) return -1e9;
    let g = 0;
    while (S.phase !== 'end' && !S.done && g++ < 400) {
      const pr = this.next(S); if (!pr) break;
      if (pr.auto != null) { this.act(S, -1, { t: 'auto' }); continue; }
      const o = pr.opts, j = pr.seat; let a;
      if (j === me) a = share > 0 ? (o.canCheck ? (o.canRaise ? { t: 'raise', to: clamp(S.curBet + Math.round(o.pot * 0.5 / S.bb) * S.bb, o.minTo, o.maxTo) } : { t: 'check' }) : { t: 'call' }) : (o.canCheck ? { t: 'check' } : { t: 'fold' });
      else a = this.decide(S, j, o, S.lv[j], aiEq[j][S.board.length] ?? 0.3, Math.max(1, this.cont(S).length - 1));
      if (this.act(S, j, a) === false) this.act(S, j, o.canCheck ? { t: 'check' } : { t: 'fold' });
    }
    sum += S.chips[me] - S0.chips[me];
  }
  return sum / n;
};
GAMES.holdem.dxm = function (S, me, pr) {
  const xray = {}; for (const i of this.cont(S)) if (i !== me) xray[i] = S.hole[i];
  const out = { xray };
  if (!pr || pr.type !== 'bet' || pr.seat !== me) return out;
  const key = [S.handNo, S.board.length, S.curBet, this.pot(S), me].join('-');
  if (S._dx && S._dx.key === key) return Object.assign(out, S._dx.v);
  const o = pr.opts, opp = this.cont(S).filter(i => i !== me);
  // 덱 순서까지 읽어 최종 보드를 미리 봄 → 이 판의 결과를 확정
  const need5 = 5 - S.board.length, fb = S.board.concat(S.dk.slice(S.dk.length - need5).reverse());
  const con = this.cont(S), vals = con.map(i => eval7(S.hole[i].concat(fb).map(toInt))), top = Math.max(...vals);
  const mine = vals[con.indexOf(me)], share = mine === top ? 1 / vals.filter(v => v === top).length : 0;
  // AI들이 거리마다 스스로 계산할 승률 (AI는 미래를 모름)
  const nAll = Math.max(1, con.length - 1), aiEq = {};
  for (const j of opp) { aiEq[j] = {}; for (const L of [S.board.length, 3, 4, 5]) if (L >= S.board.length && aiEq[j][L] == null) aiEq[j][L] = mcEquity(S.hole[j], fb.slice(0, L), nAll, 350); }
  const cands = [];
  if (o.canCheck) cands.push({ act: 'check', a: { t: 'check' } }); else cands.push({ act: 'fold', a: { t: 'fold' } }, { act: 'call', a: { t: 'call' } });
  if (o.canRaise) {
    const sizes = new Set([0.35, 0.7, 1.2].map(f => clamp(S.curBet + Math.max(S.minRaise, Math.round(o.pot * f / S.bb) * S.bb), o.minTo, o.maxTo)).concat([o.maxTo]));
    for (const T of sizes) if (T > S.curBet) cands.push({ act: 'raise', amt: T, a: { t: 'raise', to: T } });
  }
  const N = Math.max(12, Math.floor(200 / cands.length));
  for (const c of cands) c.ev = c.act === 'fold' ? 0 : this.rollHand(S, me, c.a, aiEq, share, N);
  cands.sort((x, y) => y.ev - x.ev);
  const best = cands[0];
  let why;
  if (best.act === 'raise') why = share === 0 ? '블러핑으로 다 접게 만들어요' : best.amt >= o.maxTo ? '올인 각' : '판을 키우세요';
  else if (best.act === 'call') why = share === 0 ? '싸게 버티는 게 이득' : '따라가며 상대가 더 걸게 두세요';
  else if (best.act === 'fold') why = '미련 없이 버려요';
  else why = share > 0 ? '조용히 가요. 상대가 걸게 두세요' : '공짜로 버티기';
  const v = { eq: share, rec: best, why, board: fb, future: need5, hand: handName(mine), gain: best.ev };
  S._dx = { key, v }; return Object.assign(out, v);
};
function dxmHoldem(V, o) {
  const d = V.dxm; if (!d || !d.rec) return '';
  const r = d.rec, act = { fold: '폴드', check: '체크', call: '콜', raise: r.amt >= o.maxTo ? '올인' : `${o.canCheck ? '베팅' : '레이즈'} ${fmt(r.amt || 0)}` }[r.act];
  const fate = d.eq === 1 ? '이 판은 <b>이겨요</b>' : d.eq > 0 ? '이 판은 <b>나눠 가져요</b>' : '이 판은 <b>져요</b>';
  return dxmBox(d, `최종 보드 ${d.board.slice(S_BOARD(d)).map(cardTxt).join('') || '공개됨'} · ${d.hand}<br>${fate} → <b>${act}</b> <small>${d.why}</small>`);
}
