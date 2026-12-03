'use strict';
/* =========================================================
   카드 파티! — 엔진: 유틸 · 난수 · 카드 · 사운드 · UI · 매치 러너
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('ko-KR');
const pct = p => Math.round(p * 100) + '%';
const QS = new URLSearchParams(location.search);
const TURBO = QS.has('turbo');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function img(code, cls = '') { return `<img class="emo ${cls}" src="${IMG[code] || IMG['2753']}" alt="" draggable="false">`; }

/* ---------- 난수: OS 암호학적 난수 + 편향 없는 정수 추출 ---------- */
const RNG = (() => {
  const N = 512, buf = new Uint32Array(N); let pos = N;
  const hasCrypto = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function';
  function refill() {
    if (hasCrypto) crypto.getRandomValues(buf);
    else for (let i = 0; i < N; i++) buf[i] = (Math.random() * 4294967296) >>> 0;
    pos = 0;
  }
  function u32() { if (pos >= N) refill(); return buf[pos++]; }
  // 0..n-1 균등 (거부 샘플링으로 모듈로 편향 제거)
  function int(n) {
    if (n <= 1) return 0;
    const lim = 4294967296 - (4294967296 % n);
    let x; do { x = u32(); } while (x >= lim);
    return x % n;
  }
  const float = () => u32() / 4294967296;
  const pick = a => a[int(a.length)];
  // 피셔-예이츠 셔플
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const chance = p => float() < p;
  const range = (a, b) => a + float() * (b - a);
  return { u32, int, float, pick, shuffle, chance, range, hasCrypto };
})();
window.RNG = RNG;

/* ---------- 한국어 조사 ---------- */
function hasBatchim(w) {
  w = String(w).trim(); if (!w) return false;
  const ch = w[w.length - 1], c = ch.charCodeAt(0);
  if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return '013678'.includes(ch);
  if (/[a-zA-Z]/.test(ch)) return 'lmnrLMNR'.includes(ch);
  return false;
}
function isRieul(w) { const c = w.charCodeAt(w.length - 1); if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 === 8; return /[178lLrR]$/.test(w); }
const JOSA = [['이', '가'], ['은', '는'], ['을', '를'], ['과', '와'], ['아', '야'], ['이었', '였'], ['이라', '라'], ['이여', '여'], ['으로', '로'], ['이랑', '랑'], ['이다', '다']];
function josa(word, j) {
  for (const [a, b] of JOSA) if (j === a || j === b) {
    if (a === '으로') return word + (hasBatchim(word) && !isRieul(word) ? '으로' : '로');
    return word + (hasBatchim(word) ? a : b);
  }
  return word + j;
}
function fill(tpl, vars) { return String(tpl).replace(/\{(\w+)(?::([^}]+))?\}/g, (m, k, j) => { if (vars[k] == null) return m; const v = String(vars[k]); return j ? josa(v, j) : v; }); }

/* ---------- 저장 ---------- */
const Save = {
  key: 'cardparty.save.v1', d: null,
  def() { return { coins: 1000, name: '플레이어', av: '1f60e', sound: true, diff: 1, speed: 1, stats: {}, story: null, endings: {}, seenHelp: {} }; },
  load() { let s = null; try { s = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { } this.d = Object.assign(this.def(), s || {}); if (!this.d.stats) this.d.stats = {}; if (!this.d.endings) this.d.endings = {}; },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.d)); } catch (e) { } },
  stat(id, win) { const s = this.d.stats[id] || (this.d.stats[id] = { w: 0, l: 0 }); win ? s.w++ : s.l++; this.save(); },
  addCoins(n) { this.d.coins = Math.max(0, Math.round(this.d.coins + n)); this.save(); $$('.coin b').forEach(b => b.textContent = fmt(this.d.coins)); },
};

/* ---------- 사운드 (WebAudio 합성, 파일 없음) ---------- */
const Sound = {
  ctx: null,
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') { try { this.ctx.resume(); } catch (e) { } } return; }
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); } catch (e) { }
  },
  tone(f, d, type = 'sine', v = .12, t0 = 0, f2 = null) {
    const c = this.ctx, t = c.currentTime + t0, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.03);
  },
  noise(d, v = .2, freq = 2500, t0 = 0) {
    const c = this.ctx, t = c.currentTime + t0, len = Math.max(1, Math.floor(c.sampleRate * d));
    const b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .9;
    const g = c.createGain(); g.gain.value = v; s.connect(f).connect(g).connect(c.destination); s.start(t);
  },
  play(n) {
    if (!Save.d.sound || TURBO) return; this.init(); if (!this.ctx) return;
    try {
      switch (n) {
        case 'click': this.tone(560, .06, 'sine', .07); break;
        case 'card': this.noise(.07, .35, 3200); break;
        case 'flip': this.noise(.05, .3, 4200); this.tone(900, .05, 'triangle', .04, .02); break;
        case 'shuffle': for (let i = 0; i < 8; i++) this.noise(.05, .25, 2400 + i * 160, i * .055); break;
        case 'chip': this.tone(2200, .05, 'triangle', .07); this.tone(2900, .07, 'triangle', .05, .045); break;
        case 'coin': [988, 1319].forEach((f, i) => this.tone(f, .12, 'square', .045, i * .08)); break;
        case 'good': [660, 880].forEach((f, i) => this.tone(f, .12, 'triangle', .1, i * .07)); break;
        case 'bad': this.tone(230, .25, 'sawtooth', .05, 0, 140); break;
        case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .2, 'triangle', .11, i * .1)); break;
        case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, .26, 'triangle', .1, i * .15)); break;
        case 'pop': this.tone(300, .09, 'sine', .12, 0, 760); break;
        case 'turn': this.tone(740, .08, 'sine', .06); this.tone(990, .1, 'sine', .05, .07); break;
      }
    } catch (e) { }
  },
};

/* ---------- UI 공통 ---------- */
const UI = {
  _modal: null,
  toast(msg, ms = 1700) {
    const t = el('div', 'toast', msg); document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('on'));
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); }, TURBO ? 200 : ms);
  },
  modal({ title = '', icon = '', html = '', buttons = [{ label: '확인', v: true, cls: 'yellow' }], dismiss = null, cls = '', onOpen = null } = {}) {
    if (this._modal) this._modal.done(this._modal.dismiss);
    return new Promise(res => {
      const wrap = el('div', 'modal-wrap');
      wrap.innerHTML = `<div class="modal ${cls}">${icon ? `<div class="m-icon">${img(icon)}</div>` : ''}${title ? `<h2>${title}</h2>` : ''}<div class="m-body">${html}</div><div class="m-btns"></div></div>`;
      const bx = $('.m-btns', wrap);
      const m = { wrap, dismiss, done: null };
      m.done = v => { if (this._modal === m) this._modal = null; wrap.classList.add('out'); setTimeout(() => wrap.remove(), 180); res(v); };
      buttons.forEach(b => { const e = el('button', 'btn ' + (b.cls || 'white'), b.label); e.onclick = () => { Sound.play('click'); m.done(typeof b.v === 'function' ? b.v(wrap) : b.v); }; bx.appendChild(e); });
      if (dismiss !== null) wrap.addEventListener('click', e => { if (e.target === wrap) m.done(dismiss); });
      document.body.appendChild(wrap); this._modal = m;
      if (onOpen) onOpen(wrap);
    });
  },
  closeModal() { if (this._modal && this._modal.dismiss !== null) { this._modal.done(this._modal.dismiss); return true; } return !!this._modal; },
  bubble(target, text, ms = 1700) {
    if (!target || !text) return;
    const b = el('div', 'bubble', esc(text)); document.body.appendChild(b);
    const r = target.getBoundingClientRect(), bw = b.offsetWidth, bh = b.offsetHeight;
    const ap = getComputedStyle($('#app')), sl = parseFloat(ap.paddingLeft) || 0, sr = parseFloat(ap.paddingRight) || 0; // 가로 화면 노치 쪽 피하기
    let x = clamp(r.left + r.width / 2 - bw / 2, 6 + sl, innerWidth - bw - 6 - sr), y = r.top - bh - 4;
    if (y < 56) { y = r.bottom + 4; b.classList.add('below'); }
    b.style.left = x + 'px'; b.style.top = y + 'px';
    setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 250); }, TURBO ? 150 : ms);
  },
  float(target, text, cls = '') {
    if (!target) return; const r = target.getBoundingClientRect();
    const f = el('div', 'floaty ' + cls, esc(text)); f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top + r.height * .35) + 'px';
    document.body.appendChild(f); setTimeout(() => f.remove(), 1200);
  },
  banner(text, cls = '') {
    const b = el('div', 'banner ' + cls, `<span>${esc(text)}</span>`); document.body.appendChild(b);
    setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 300); }, TURBO ? 150 : 1300);
  },
  confetti() {
    const box = el('div', 'confetti'), colors = ['#ffd166', '#ef476f', '#06d6a0', '#3a86ff', '#8338ec', '#fb8500'];
    for (let i = 0; i < 70; i++) {
      const p = el('i'); p.style.left = Math.random() * 100 + '%'; p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * .6) + 's'; p.style.animationDuration = (1.8 + Math.random() * 1.4) + 's';
      p.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg'); box.appendChild(p);
    }
    document.body.appendChild(box); setTimeout(() => box.remove(), 4000);
  },
};

/* ---------- 카드 ---------- */
const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_KO = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' };
const SUIT_CH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const FACE = { 11: '1f482', 12: '1f478', 13: '1f934' };
const rankLabel = r => r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r);
const isRed = c => c.s === 'H' || c.s === 'D';
// 카드 id는 무작위 — id만 보고 카드를 알아낼 수 없음
const cardId = () => RNG.u32().toString(36) + RNG.u32().toString(36).slice(0, 4);
function newDeck({ jokers = 0, decks = 1, ranks = null, suits = SUITS } = {}) {
  const rs = ranks || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], d = [];
  for (let k = 0; k < decks; k++) for (const s of suits) for (const r of rs) d.push({ s, r, id: cardId() });
  for (let j = 0; j < jokers; j++) d.push({ s: 'X', r: 0, j: j % 2 ? 'C' : 'B', id: cardId() });
  return d;
}
const deck = opts => RNG.shuffle(newDeck(opts));
function cardName(c) { if (c.s === 'X') return c.j === 'C' ? '컬러 조커' : '흑백 조커'; return SUIT_CH[c.s] + rankLabel(c.r); }
const suitSvg = (s, cls = 'su') => `<svg class="${cls}" viewBox="0 0 100 100"><use href="#su-${s}"/></svg>`;
function sortHand(h) { const so = { S: 0, H: 1, D: 2, C: 3, X: 4 }; return h.slice().sort((a, b) => so[a.s] - so[b.s] || a.r - b.r); }
function sortRank(h) { return h.slice().sort((a, b) => (a.s === 'X') - (b.s === 'X') || a.r - b.r || a.s.localeCompare(b.s)); }

/** 카드 HTML. c=null 또는 c.down → 뒷면 */
function C(c, size = 'm', o = {}) {
  const down = !c || c.down || o.down, id = c && c.id ? c.id : '';
  const cls = ['card', size]; if (o.cls) cls.push(o.cls);
  let at = `data-cid="${id}" data-dn="${down ? 1 : 0}"`;
  if (o.act) at += ` data-act='${JSON.stringify(o.act)}'`;
  else if (o.ui) at += ` data-ui="${o.ui}"`;
  if (o.style) at += ` style="${o.style}"`;
  if (down) return `<div class="${cls.join(' ')} down" ${at}><div class="back"></div></div>`;
  if (c.s === 'X') return `<div class="${cls.join(' ')} joker ${c.j === 'C' ? 'jc' : 'jb'}" ${at}><div class="jk">JOKER</div>${img('1f921', 'jimg')}<div class="jk r">JOKER</div></div>`;
  if (isRed(c)) cls.push('red');
  const rl = rankLabel(c.r), su = suitSvg(c.s);
  const mid = c.r >= 11 ? `<div class="fc">${img(FACE[c.r])}</div>` : `<div class="pip${c.r === 1 ? ' ace' : ''}">${su}</div>`;
  return `<div class="${cls.join(' ')}" ${at}><div class="cr tl"><b>${rl}</b>${su}</div>${mid}<div class="cr br"><b>${rl}</b>${su}</div></div>`;
}
/** 손패 컨테이너 (겹침은 CSS가 폭에 맞춰 계산) */
const handHTML = (cards, cls = '') => `<div class="hand ${cls}" style="--n:${Math.max(1, cards.length)}">${cards.join('')}</div>`;
function animCards(root, prev) {
  const now = new Map();
  root.querySelectorAll('.card[data-cid]').forEach(e => {
    const id = e.dataset.cid; if (!id) return; const dn = e.dataset.dn; now.set(id, dn);
    if (!prev.has(id)) e.classList.add('deal'); else if (prev.get(id) !== dn) e.classList.add('flipin');
  });
  return now;
}

/* ---------- 포커 족보 평가 (5~7장) ---------- */
const PK = { B1: 15, B2: 225, B3: 3375, B4: 50625, B5: 759375 };
const HAND_KO = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];
const SIDX = { S: 0, H: 1, D: 2, C: 3 };
const toInt = c => (c.r === 1 ? 14 : c.r) * 4 + SIDX[c.s];
function straightHigh(mask) { if (mask & (1 << 14)) mask |= 2; for (let h = 14; h >= 5; h--) if (((mask >> (h - 4)) & 31) === 31) return h; return 0; }
function topBits(mask, k, excl = 0) { const out = []; for (let r = 14; r >= 2 && out.length < k; r--) if ((mask & (1 << r)) && !(excl & (1 << r))) out.push(r); while (out.length < k) out.push(0); return out; }
function eval7(cs) {
  const rc = new Array(15).fill(0), sc = [0, 0, 0, 0], sm = [0, 0, 0, 0]; let rm = 0;
  for (const c of cs) { const r = c >> 2, s = c & 3; rc[r]++; sc[s]++; sm[s] |= 1 << r; rm |= 1 << r; }
  let fs = -1; for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
  if (fs >= 0) { const sf = straightHigh(sm[fs]); if (sf) return 8 * PK.B5 + sf * PK.B4; }
  let quad = 0; const trips = [], pairs = [];
  for (let r = 14; r >= 2; r--) { if (rc[r] === 4) quad = r; else if (rc[r] === 3) trips.push(r); else if (rc[r] === 2) pairs.push(r); }
  if (quad) { const k = topBits(rm, 1, 1 << quad); return 7 * PK.B5 + quad * PK.B4 + k[0] * PK.B3; }
  if (trips.length && (trips.length > 1 || pairs.length)) { const t = trips[0], p = Math.max(trips[1] || 0, pairs[0] || 0); return 6 * PK.B5 + t * PK.B4 + p * PK.B3; }
  if (fs >= 0) { const k = topBits(sm[fs], 5); return 5 * PK.B5 + k[0] * PK.B4 + k[1] * PK.B3 + k[2] * PK.B2 + k[3] * PK.B1 + k[4]; }
  const st = straightHigh(rm); if (st) return 4 * PK.B5 + st * PK.B4;
  if (trips.length) { const t = trips[0], k = topBits(rm, 2, 1 << t); return 3 * PK.B5 + t * PK.B4 + k[0] * PK.B3 + k[1] * PK.B2; }
  if (pairs.length >= 2) { const a = pairs[0], b = pairs[1], k = topBits(rm, 1, (1 << a) | (1 << b)); return 2 * PK.B5 + a * PK.B4 + b * PK.B3 + k[0] * PK.B2; }
  if (pairs.length === 1) { const p = pairs[0], k = topBits(rm, 3, 1 << p); return PK.B5 + p * PK.B4 + k[0] * PK.B3 + k[1] * PK.B2 + k[2] * PK.B1; }
  const k = topBits(rm, 5); return k[0] * PK.B4 + k[1] * PK.B3 + k[2] * PK.B2 + k[3] * PK.B1 + k[4];
}
function handName(score) { const cat = Math.floor(score / PK.B5); if (cat === 8 && Math.floor((score % PK.B5) / PK.B4) === 14) return '로열 플러시'; return HAND_KO[cat]; }
/** 몬테카를로 승률 (내 2장 + 보드, 상대 n명) */
function mcEquity(hole, board, nOpp, sims) {
  const known = new Set([...hole, ...board].map(toInt));
  const rest = []; for (let r = 2; r <= 14; r++) for (let s = 0; s < 4; s++) { const v = r * 4 + s; if (!known.has(v)) rest.push(v); }
  const H = hole.map(toInt), Bd = board.map(toInt), need = 5 - Bd.length; let score = 0;
  const a = rest.slice();
  for (let t = 0; t < sims; t++) {
    const k = need + nOpp * 2;
    for (let i = 0; i < k; i++) { const j = i + RNG.int(a.length - i); const x = a[i]; a[i] = a[j]; a[j] = x; }
    const bd = Bd.concat(a.slice(0, need));
    const me = eval7(H.concat(bd)); let best = 0, ties = 0, lose = false;
    for (let o = 0; o < nOpp; o++) { const v = eval7([a[need + o * 2], a[need + o * 2 + 1]].concat(bd)); if (v > me) { lose = true; break; } if (v === me) ties++; if (v > best) best = v; }
    if (!lose) score += ties ? 1 / (ties + 1) : 1;
  }
  return score / sims;
}

/* ---------- 매치 러너 (상태 기계 + 화면) ---------- */
const ABORT = { abort: true };
let CUR = null; // 현재 화면의 매치/클라이언트
function speedF() { return TURBO ? 0.02 : (Save.d.speed === 2 ? 0.55 : 1); }

class Match {
  constructor(gid, players, opts = {}) {
    this.G = GAMES[gid]; this.gid = gid; this.players = players; this.opts = opts;
    this.S = this.G.setup(players, opts); this.alive = true; this.waiter = null; this.prompt = null; this.net = opts.net || null;
    this.local = players.map((p, i) => p.kind === 'local' ? i : -1).filter(i => i >= 0);
    this.viewSeat = this.local.length ? this.local[0] : 0;
    this.ui = { me: this.viewSeat, prev: new Map(), local: {}, send: a => this.submit(this.viewSeat, a), rerender: () => this.render(null), onUi: (n, t) => { if (this.G.onUi) this.G.onUi(n, t, this.ui, this.lastView); } };
    this.timers = [];
  }
  kill() { if (!this.alive) return; this.alive = false; this.timers.forEach(clearTimeout); const w = this.waiter; this.waiter = null; if (w) { w.timers.forEach(clearTimeout); w.rej(ABORT); } }
  wait(ms) { return new Promise((res, rej) => { const t = setTimeout(() => this.alive ? res() : rej(ABORT), ms * speedF()); this.timers.push(t); }); }
  promptFor(seat) {
    const pr = this.prompt; if (!pr) return null;
    if (pr.seat === seat || (pr.race && pr.race.seats.includes(seat))) return { type: pr.type, opts: pr.opts || {}, race: !!pr.race };
    return null;
  }
  makeView(seat) {
    const V = this.G.view(this.S, seat);
    V.me = seat; V.P = this.players.map(p => ({ name: p.name, av: p.av, kind: p.kind, drop: !!p.dropped }));
    V.prompt = this.promptFor(seat); V.wait = this.prompt && !V.prompt ? (this.prompt.seat ?? -1) : -1;
    V.easy = this.opts.easy ?? (Save.d.diff === 0); V.mode = this.opts.mode || '';
    if (this.opts.dxm && this.players[seat] && this.players[seat].kind === 'local' && this.G.dxm) {
      try { V.dxm = this.G.dxm(this.S, seat, V.prompt ? this.prompt : null); } catch (e) { console.error(e); }
    }
    return V;
  }
  render(ev) {
    const V = this.makeView(this.viewSeat); this.lastView = V; this.ui.me = this.viewSeat;
    drawTable(this.G, V, this.ui, ev ? filterEv(ev, this.viewSeat) : null);
    if (this.net && ev !== undefined) this.net.push(this, ev || []);
  }
  think(pr) { return (this.G.think ? this.G.think(pr, this.S) : 900) * (0.8 + RNG.float() * 0.5); }
  setCover(on) { this.covered = on; const t = $('#table'), b = $('#bar'); if (t) t.classList.toggle('covered', on); if (b) b.classList.toggle('covered', on); }
  async curtain(seat) {
    const p = this.players[seat];
    await UI.modal({ icon: p.av, title: `${esc(p.name)} 차례예요`, html: '<p>다른 사람은 화면을 보지 마세요!<br>기기를 넘겨받았으면 눌러 주세요.</p>', buttons: [{ label: '준비됐어요', v: true, cls: 'yellow' }], cls: 'curtain' });
  }
  async run() {
    const G = this.G, S = this.S;
    this.render([]);
    let ev0 = S._ev || []; S._ev = null; if (ev0.length) this.render(ev0);
    while (this.alive) {
      const pr = G.next(S);
      if (!pr) break;
      this.prompt = pr;
      // 한 기기에서 여러 명(핫시트): 가리개 + 차례 넘기기
      if (this.local.length > 1) {
        if (pr.seat != null && this.local.includes(pr.seat)) {
          if (G.hidden && pr.seat !== this.viewSeat) {
            this.prompt = null; this.setCover(true); await this.curtain(pr.seat); if (!this.alive) throw ABORT;
            this.ui.prev = new Map(); this.ui.local = {};
          }
          this.viewSeat = pr.seat; this.prompt = pr; this.setCover(false);
        } else if (pr.race) this.setCover(false);
        else if (G.hidden && this.lastLocal) this.setCover(true);
      }
      this.render(undefined);
      if (this.net) this.net.push(this, []);
      if (this.promptFor(this.viewSeat) && !pr.race) Sound.play('turn');
      const ev = await this.collect(pr);
      this.prompt = null;
      if (this.opts.onState) this.opts.onState(S);
      this.lastLocal = pr.seat != null && this.local.includes(pr.seat);
      this.render(ev);
      const p = S._pause || 0; S._pause = 0;
      if (p) await this.wait(p);
    }
    if (!this.alive) throw ABORT;
    this.prompt = null; this.render(null);
    return G.result(S);
  }
  collect(pr) {
    return new Promise((res, rej) => {
      const w = { pr, res, rej, timers: [] }; this.waiter = w;
      const T = (fn, ms) => w.timers.push(setTimeout(fn, ms * speedF()));
      if (pr.auto != null) T(() => this.submit(-1, { t: 'auto' }), pr.auto);
      if (pr.race && pr.race.timeout) T(() => this.submit(-1, { t: 'timeout' }), pr.race.timeout);
      const seats = pr.race ? pr.race.seats : (pr.seat != null ? [pr.seat] : []);
      for (const s of seats) {
        const P = this.players[s];
        if (P.kind === 'ai' || P.dropped) {
          const d = G_aiDelay(this, s, pr); if (d == null) continue;
          T(() => { if (this.waiter !== w) return; let a = null; try { a = this.G.ai(this.S, s, pr, P.level ?? 1); } catch (e) { console.error(e); } if (a && !this.submit(s, a)) console.warn('AI invalid', this.gid, a); }, d);
        }
      }
    });
  }
  submit(seat, a) {
    const w = this.waiter; if (!w || !this.alive) return false;
    if (seat >= 0) { const seats = w.pr.race ? w.pr.race.seats : [w.pr.seat]; if (!seats.includes(seat)) return false; }
    let ev; try { ev = this.G.act(this.S, seat, a, w.pr); } catch (e) { console.error(e); return false; }
    if (ev === false) return false;
    this.waiter = null; w.timers.forEach(clearTimeout); w.res(ev || []); return true;
  }
}
function G_aiDelay(m, s, pr) {
  if (m.G.aiDelay) { const d = m.G.aiDelay(m.S, s, pr, m.players[s].level ?? 1); if (d !== undefined) return d; }
  let base = m.think(pr);
  // 사람 플레이어가 모두 빠진 뒤엔 빠르게
  if (m.G.humansDone && m.G.humansDone(m.S)) base = 180;
  return base;
}
function filterEv(ev, seat) { const out = []; for (const e of ev) { if (e.t === 'private') { if (e.s === seat) out.push(e.e); } else out.push(e); } return out; }

/** 테이블 화면 그리기 (로컬/원격 공용) */
function drawTable(G, V, ui, ev) {
  const root = $('#table'), bar = $('#bar'); if (!root) return;
  const out = G.render(V, ui);
  root.innerHTML = out.table; bar.innerHTML = out.bar ? `<div class="bar-in">${out.bar}</div>` : '';
  bar.classList.toggle('empty', !out.bar);
  ui.prev = animCards(root, ui.prev);
  if (ev && ev.length) showEvents(ev, V);
}
function seatNode(s) { return s === 'center' ? $('#table .fx-center') : $(`#table [data-seat="${s}"]`); }
function showEvents(ev, V) {
  let delay = 0;
  for (const e of ev) {
    switch (e.t) {
      case 'say': { const n = seatNode(e.s); setTimeout(() => UI.bubble(n, e.x), delay); delay += 120; break; }
      case 'sfx': Sound.play(e.n); break;
      case 'float': UI.float(seatNode(e.s) || $('#table'), e.x, e.c || ''); break;
      case 'toast': UI.toast(e.x); break;
      case 'banner': UI.banner(e.x, e.c || ''); break;
    }
  }
}
/** 좌석 박스 */
function seatBox(V, i, o = {}) {
  const p = V.P[i]; const cls = ['seat']; if (o.turn) cls.push('turn'); if (o.cls) cls.push(o.cls); if (o.dim) cls.push('dim');
  const tag = p.kind === 'ai' || p.drop ? '<i class="tag ai">AI</i>' : p.kind === 'remote' ? '<i class="tag net">온라인</i>' : (V.mode === 'online' ? '<i class="tag host">방장</i>' : '');
  return `<div class="${cls.join(' ')}" data-seat="${i}"><div class="av">${img(p.av)}${o.badge || ''}</div><div class="nm">${esc(p.name)}${i === V.me ? '' : tag}</div>${o.info ? `<div class="info">${o.info}</div>` : ''}</div>`;
}
/** 나를 기준으로 다른 좌석 순서 */
function others(V, n) { const a = []; for (let k = 1; k < n; k++) a.push((V.me + k) % n); return a; }
function btn(label, act, cls = 'white', o = {}) {
  const dis = o.disabled ? ' disabled' : '';
  const at = act ? ` data-act='${JSON.stringify(act)}'` : o.ui ? ` data-ui="${o.ui}"` : '';
  return `<button class="btn ${cls}${o.big ? ' big' : ''}"${at}${dis}><span>${label}</span>${o.sub ? `<small>${o.sub}</small>` : ''}</button>`;
}
function waitMsg(V) { if (V.wait >= 0 && V.P[V.wait]) return `${esc(V.P[V.wait].name)}의 차례…`; return ''; }

/** 화면 이벤트 위임 (한 번만 등록) */
function bindTableClicks() {
  document.addEventListener('click', e => {
    const t = e.target.closest('#table [data-act], #bar [data-act], #table [data-ui], #bar [data-ui]');
    if (!t || t.disabled || !CUR || !CUR.ui) return;
    if (t.dataset.act) { Sound.play('click'); CUR.ui.send(JSON.parse(t.dataset.act)); }
    else CUR.ui.onUi(t.dataset.ui, t);
  });
}
