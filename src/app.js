'use strict';
/* =========================================================
   화면: 타이틀 · 홈 · 일반 플레이 · 스토리 · 함께하기 · 규칙서 · 설정
   ========================================================= */
const GAME_ORDER = ['hilo', 'thief', 'onecard', 'hula', 'blackjack', 'indian', 'holdem'];
const DIFF_KO = ['쉬움', '보통', '어려움'];
const App = { back: null };
let DLG = null;
const setBack = fn => { App.back = fn; };
const coinPill = () => `<div class="coin">${img('1fa99')}<b>${fmt(Save.d.coins)}</b></div>`;
const BACK_ICON = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function head(title, { back = null, right = '' } = {}) {
  setBack(back);
  return `<header class="topbar">${back ? `<button class="ibtn" id="h-back" aria-label="뒤로">${BACK_ICON}</button>` : '<span class="ibtn ghost"></span>'}<div class="ttl">${title}</div><div class="right">${right}</div></header>`;
}
function mount(html) { if (CUR) { CUR.kill && CUR.kill(); CUR = null; } $('#app').innerHTML = html; const b = $('#h-back'); if (b) b.onclick = () => { Sound.play('click'); App.back && App.back(); }; $('#app').scrollTop = 0; }
function seg(name, opts, val) { return `<div class="seg" data-seg="${name}">${opts.map((o, i) => `<button class="${i === val ? 'on' : ''}" data-v="${i}">${o}</button>`).join('')}</div>`; }
function bindSeg(root, fn) { $$('.seg', root).forEach(s => s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('button', s).forEach(x => x.classList.remove('on')); b.classList.add('on'); Sound.play('click'); fn && fn(s.dataset.seg, +b.dataset.v); })); }

window.onAndroidBack = function () {
  if (DLG) { DLG.next(); return; }
  if (UI._modal) { UI.closeModal(); return; }
  if (App.back) { App.back(); return; }
  UI.modal({ icon: '1f44b', title: '게임을 종료할까요?', buttons: [{ label: '계속하기', v: false, cls: 'white' }, { label: '종료', v: true, cls: 'pink' }], dismiss: false })
    .then(v => { if (v && window.Android && Android.exit) Android.exit(); });
};
document.addEventListener('keydown', e => { if (e.key === 'Escape') window.onAndroidBack(); });

/* ---------- 대화창 (스토리) ---------- */
function dialogue(lines) {
  return new Promise(res => {
    const box = el('div', 'dlg-wrap');
    box.innerHTML = `<div class="dlg"><div class="dlg-av"></div><div class="dlg-body"><div class="dlg-name"></div><div class="dlg-text"></div><div class="dlg-next">▼</div></div></div><button class="dlg-skip">건너뛰기 ≫</button>`;
    document.body.appendChild(box);
    let i = 0, timer = null, full = '';
    const show = () => {
      const L = lines[i], av = $('.dlg-av', box), nm = $('.dlg-name', box), tx = $('.dlg-text', box);
      box.classList.toggle('narr', !L.who); box.classList.toggle('sys', !!L.sys);
      if (L.who) { av.innerHTML = img(L.who.av); nm.textContent = L.who.name; } else { av.innerHTML = ''; nm.textContent = ''; }
      full = L.text; let k = 0; clearInterval(timer);
      if (L.sys || TURBO) { tx.innerHTML = full; timer = null; return; }
      tx.textContent = '';
      timer = setInterval(() => { k += 2; tx.textContent = full.slice(0, k); if (k >= full.length) { clearInterval(timer); timer = null; } }, 26);
    };
    const close = () => { clearInterval(timer); box.remove(); DLG = null; res(); };
    const next = () => {
      if (timer) { clearInterval(timer); timer = null; $('.dlg-text', box).textContent = full; return; }
      i++; if (i >= lines.length) close(); else { Sound.play('click'); show(); }
    };
    box.addEventListener('click', e => { if (e.target.classList.contains('dlg-skip')) { Sound.play('click'); close(); } else next(); });
    DLG = { next, close }; show();
  });
}

/* ---------- 초대 링크 (?join=코드) ---------- */
let INVITE = (QS.get('join') || '').trim().toUpperCase();
if (!/^[A-Z0-9]{5}$/.test(INVITE)) INVITE = null;
if (QS.has('join')) { try { const q = new URLSearchParams(location.search); q.delete('join'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) { } }

/* ---------- 타이틀 / 홈 ---------- */
function scrTitle() {
  setBack(null);
  $('#app').innerHTML = `<div class="screen title">
    <div class="logo-cards">${['2660-fe0f', '2665-fe0f', '1f0cf', '2666-fe0f', '2663-fe0f'].map((c, i) => `<span style="--i:${i}">${img(c)}</span>`).join('')}</div>
    <h1 class="logo">카드 <b>파티!</b></h1>
    <p class="sub">AI와 친구와 함께하는 트럼프 카드 게임</p>
    ${INVITE ? `<p class="invite-note">${img('1f48c')} 초대받은 방 <b>${INVITE}</b> · 시작하면 바로 들어가요</p>` : ''}
    <button class="btn yellow big pulse" id="go">시작하기</button>
    <p class="foot">하이로우 · 도둑잡기 · 원카드 · 블랙잭 · 인디언 포커 · 홀덤</p>
    ${IS_IOS && !IS_STANDALONE && location.protocol === 'https:' ? '<p class="a2hs">Safari <b>···</b> → <b>공유</b> → <b>홈 화면에 추가</b>하면 앱처럼 쓸 수 있어요</p>' : ''}</div>`;
  $('#go').onclick = () => {
    Sound.init(); Sound.play('pop'); scrHome();
    if (INVITE) { const c = INVITE; INVITE = null; scrTogether(); onlineJoin(c); }
  };
}
function scrHome() {
  const st = Save.d.story, nEnd = Object.keys(Save.d.endings).length;
  mount(`<div class="screen home">${head('', { right: coinPill() })}
    <div class="home-hero"><div class="prof" id="prof">${img(Save.d.av, 'pav')}<div><b>${esc(Save.d.name)}</b><small>난이도 ${DIFF_KO[Save.d.diff]} · 엔딩 ${nEnd}/125</small></div></div><h1 class="logo sm">카드 <b>파티!</b></h1></div>
    <div class="menu">
      <button class="mbtn blue" data-go="free">${img('1f0cf')}<div><b>일반 플레이</b><small>6가지 게임 · AI 대전</small></div></button>
      <button class="mbtn pink" data-go="story">${img('1f4d6')}<div><b>스토리 모드</b><small>${st ? `${esc(STORIES[st.si].t)} · ${st.stage + 1}장 진행 중` : '25개 이야기 × 5가지 전개'}</small></div></button>
      <button class="mbtn purple" data-go="together">${img('1f91d')}<div><b>함께하기</b><small>한 기기로 같이 · 온라인 방</small></div></button>
      <div class="menu-row">
        <button class="mbtn green sm" data-go="rules">${img('1f4dc')}<div><b>규칙 설명서</b></div></button>
        <button class="mbtn orange sm" data-go="settings">${img('2699-fe0f')}<div><b>설정</b></div></button>
      </div>
    </div></div>`);
  setBack(null);
  $$('[data-go]').forEach(b => b.onclick = () => { Sound.play('click'); ({ free: scrFree, story: scrStory, together: scrTogether, rules: () => scrRules(), settings: scrSettings })[b.dataset.go](); });
  $('#prof').onclick = scrSettings;
}

/* ---------- 게임 화면 공통 ---------- */
function tableShell(gid, title, onBack, right = '') {
  $('#app').innerHTML = `<div class="screen game g-${gid}${GAMES[gid].noBar ? ' nobar' : ''}">${head(esc(title), { back: onBack, right: right + `<button class="ibtn help" id="h-help" aria-label="규칙">?</button>` })}<div id="table" class="table"></div><div id="bar" class="bar"></div></div>`;
  $('#h-back').onclick = () => { Sound.play('click'); App.back && App.back(); };
  $('#h-help').onclick = () => { Sound.play('click'); rulesModal(gid); };
}
async function runMatch(gid, players, opts, { title, onBack, right = '' } = {}) {
  if (CUR && CUR.kill) CUR.kill();
  const m = new Match(gid, players, opts); CUR = m;
  if (opts.dxm) right = `<span class="pill dxm-pill" title="데우스 엑스 마키나">${img('1f52e', 'ic')}</span>` + right;
  tableShell(gid, title || GAMES[gid].name, () => (onBack ? onBack(m) : leaveConfirm(m)), right);
  try { return await m.run(); }
  catch (e) { if (e === ABORT) return null; console.error(e); UI.toast('오류가 났어요: ' + e.message); return null; }
  finally { if (CUR === m) CUR = null; }
}
async function leaveConfirm(m, msg = '지금 나가면 이번 판은 무효예요.') {
  const v = await UI.modal({ icon: '1f6aa', title: '게임에서 나갈까요?', html: `<p>${msg}</p>`, buttons: [{ label: '계속하기', v: false, cls: 'white' }, { label: '나가기', v: true, cls: 'pink' }], dismiss: false });
  if (v) m.kill();
}
function rulesModal(gid) {
  const G = GAMES[gid];
  UI.modal({ icon: G.icon, title: `${G.name} 규칙`, html: rulesHTML(gid), cls: 'rules-m', dismiss: true, buttons: [{ label: '닫기', v: true, cls: 'yellow' }] });
}
const rulesHTML = gid => RULES[gid].map(([t, h]) => `<section class="rb"><h3>${t}</h3>${h}</section>`).join('');

/* ---------- 일반 플레이 ---------- */
function scrFree() {
  mount(`<div class="screen list">${head('일반 플레이', { back: scrHome, right: coinPill() })}
    <div class="grid">${GAME_ORDER.map(id => { const g = GAMES[id], st = Save.d.stats[id] || { w: 0, l: 0 }; return `<button class="gtile ${g.color}" data-g="${id}"><span class="gt-ic">${img(g.icon)}</span><b>${g.name}</b><small>${g.tag}</small><i class="gt-st">${st.w}승 ${st.l}패</i></button>`; }).join('')}</div>
    ${Save.d.coins < 50 ? `<button class="btn yellow refill row" id="refill">${img('1f381', 'ic')} 응원 코인 받기 (+500)</button>` : ''}</div>`);
  $$('.gtile').forEach(b => b.onclick = () => { Sound.play('click'); freeSetup(b.dataset.g); });
  const r = $('#refill'); if (r) r.onclick = () => { Save.addCoins(500); Sound.play('coin'); UI.toast('코인 500개를 받았어요!'); scrFree(); };
}
function pickRoster(n) { return RNG.shuffle(ROSTER.slice()).slice(0, n); }
async function freeSetup(gid) {
  const G = GAMES[gid], cfg = { lv: Save.d.diff, n: gid === 'holdem' ? 3 : gid === 'thief' ? 3 : gid === 'onecard' ? 2 : gid === 'hula' ? 3 : 1, stake: 100, rule: 'battle' };
  const stakes = [50, 100, 200, 500];
  const nOpts = gid === 'holdem' || gid === 'hula' ? [1, 2, 3, 4] : gid === 'thief' ? [2, 3, 4] : gid === 'onecard' ? [1, 2, 3] : null;
  const RULE_OPTS = ['battle', 'classic'];
  const html = `<p class="m-desc">${G.goal} · ${G.tag}</p>
    <div class="field"><label>AI 난이도</label>${seg('lv', DIFF_KO, cfg.lv)}</div>
    ${nOpts ? `<div class="field"><label>AI 상대 수</label>${seg('n', nOpts.map(x => x + '명'), nOpts.indexOf(cfg.n))}</div>` : ''}
    ${gid === 'hula' ? `<div class="field"><label>규칙 <small>(전투: 순서 상관없이 먼저 누르면 땡큐 · 정통: 내 차례에만)</small></label>${seg('rule', ['전투 훌라', '정통 훌라'], 0)}</div>` : ''}
    ${gid !== 'blackjack' ? `<div class="field"><label>판돈 <small>(${G.payout})</small></label>${seg('stake', stakes.map(fmt), 1)}</div>` : `<p class="m-note">블랙잭은 테이블에서 칩을 걸어요. 보유 코인: <b>${fmt(Save.d.coins)}</b></p>`}`;
  const v = await UI.modal({
    icon: G.icon, title: G.name, html, dismiss: false,
    buttons: [{ label: '규칙', v: 'rules', cls: 'white' }, { label: '취소', v: false, cls: 'gray' }, { label: '시작!', v: true, cls: 'yellow' }],
    onOpen: w => bindSeg(w, (k, i) => { if (k === 'lv') cfg.lv = i; if (k === 'n') cfg.n = nOpts[i]; if (k === 'stake') cfg.stake = stakes[i]; if (k === 'rule') cfg.rule = RULE_OPTS[i]; }),
  });
  if (v === 'rules') { await UI.modal({ icon: G.icon, title: `${G.name} 규칙`, html: rulesHTML(gid), cls: 'rules-m', buttons: [{ label: '확인', v: true, cls: 'yellow' }] }); return freeSetup(gid); }
  if (!v) return;
  if (gid !== 'blackjack' && Save.d.coins < cfg.stake) { UI.toast('코인이 부족해요'); return; }
  playFree(gid, cfg);
}
async function playFree(gid, cfg) {
  const G = GAMES[gid], me = { name: Save.d.name, av: Save.d.av, kind: 'local' };
  const nOpp = G.maxP === 2 ? 1 : cfg.n;
  const opps = gid === 'blackjack' ? [] : pickRoster(nOpp).map(r => ({ name: r[1], av: r[0], kind: 'ai', pers: r[2], level: cfg.lv }));
  const players = [me, ...opps];
  let opts = { solo: true, mode: 'free', easy: cfg.lv === 0, dxm: dxmOn(), rule: cfg.rule };
  if (gid === 'blackjack') {
    if (Save.d.coins < 10) { UI.toast('코인이 부족해요'); return; }
    const start = Save.d.coins;
    opts = { ...opts, mode: 'chips', chips: Save.d.coins, dealer: DEALER, onState: S => { Save.d.coins = S.pl[0].chips; Save.save(); } };
    const res = await runMatch(gid, players, opts, { onBack: m => leaveConfirm(m, '진행 중인 베팅은 잃게 돼요.') });
    const now = Save.d.coins, diff = now - start;
    if (diff !== 0) Save.stat(gid, diff > 0);
    await UI.modal({ icon: diff >= 0 ? '1f911' : '1f4b8', title: diff > 0 ? '수익 달성!' : diff < 0 ? '아쉬운 결과' : '본전!', html: `<p class="big-num ${diff >= 0 ? 'good' : 'bad'}">${diff >= 0 ? '+' : ''}${fmt(diff)}</p><p>보유 코인 ${fmt(now)}</p>${res && now < 10 ? '<p>코인이 바닥났어요!</p>' : ''}`, buttons: [{ label: '확인', v: true, cls: 'yellow' }] });
    return scrFree();
  }
  Save.addCoins(-cfg.stake);
  const res = await runMatch(gid, players, opts, { onBack: m => leaveConfirm(m, '나가면 판돈은 돌려받지 못해요.') });
  if (!res) return scrFree();
  const place = res.places.indexOf(0) + 1, n = players.length;
  let mult = 0;
  if (res.draw) mult = 1;
  else if (gid === 'hilo' || gid === 'indian') mult = place === 1 ? 2 : 0;
  else if (gid === 'thief') mult = [2, 1.5, n >= 4 ? 1 : 0][place - 1] || 0;
  else mult = place === 1 ? n : 0;
  // 훌라처럼 사람마다 배수·독박이 다른 게임은 res.net(판돈 단위 손익)으로 정산
  let pay = res.net ? cfg.stake + Math.round(cfg.stake * res.net[0]) : Math.round(cfg.stake * mult);
  pay = Math.max(pay, -Save.d.coins);
  const net = pay - cfg.stake;
  Save.addCoins(pay);
  if (net !== 0) Save.stat(gid, net > 0);
  if (net > 0) { Sound.play('win'); UI.confetti(); } else if (net < 0) Sound.play('lose');
  const title = res.draw ? '무승부' : place === 1 ? (n === 2 ? '승리!' : '우승!') : n === 2 ? '패배…' : net > 0 ? `${place}등!` : net === 0 ? `${place}등 · 본전` : place ? `${place}등…` : '패배…';
  const v = await UI.modal({
    icon: place === 1 ? '1f3c6' : net >= 0 ? '1f642' : '1f62d', title,
    html: `${res.note ? `<p class="res-note">${res.note}</p>` : ''}${res.tags && res.tags[0] && res.tags[0].length ? `<p class="res-note bad">${res.tags[0].join(' · ')}</p>` : ''}<p class="big-num ${net >= 0 ? 'good' : 'bad'}">${net >= 0 ? '+' : ''}${fmt(net)}</p><p>보유 코인 ${fmt(Save.d.coins)}</p>`,
    buttons: [{ label: '목록', v: false, cls: 'white' }, { label: '한 판 더!', v: true, cls: 'yellow' }],
  });
  if (v && Save.d.coins >= cfg.stake) return playFree(gid, cfg);
  if (v) UI.toast('코인이 부족해요');
  scrFree();
}

/* ---------- 스토리 ---------- */
const fmtTime = m => { const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); if (m >= 1440) return `자정 넘어 ${h - 24}:${mm}`; return `${h > 12 ? '오후 ' + (h - 12) : '오전 ' + h}:${mm}`; };
function storyChars(st) {
  const S = STORIES[st.si], lv = i => clamp(Save.d.diff + STORY_STAGES[i].lv, 0, 2);
  const crew = S.crew.map((c, i) => ({ name: c[1], av: c[0], kind: 'ai', pers: st.pers[i], level: lv(Math.min(i, 4)) }));
  const boss = { name: S.boss[1], av: S.boss[0], kind: 'ai', pers: st.bpers, level: clamp(Save.d.diff + 1, 0, 2) };
  const ally = { name: S.ally[1], av: S.ally[0], kind: 'ai', pers: VARIANTS[st.vi].final2 === 'ally' ? 'sly' : 'cute', level: lv(1) };
  const R = RIVALS[st.ri], rival = { name: R[1], av: R[0], kind: 'ai', pers: R[2], level: clamp(Save.d.diff, 0, 2) };
  return { S, crew, boss, ally, rival };
}
function stageSetup(st, i) {
  const { S, crew, boss, ally, rival } = storyChars(st), V = VARIANTS[st.vi];
  const me = { name: Save.d.name, av: Save.d.av, kind: 'local' };
  const second = V.final2 === 'ally' ? { ...ally, level: boss.level } : V.final2 === 'rival' ? { ...rival, level: boss.level } : { ...crew[4], level: boss.level };
  const T = [
    { opps: [crew[0]], opts: { target: 10 } },
    { opps: [crew[1], crew[0], ally], opts: {} },
    { opps: V.rival ? [crew[2], crew[1], rival] : [crew[2], crew[1]], opts: {} },
    { opps: [], opts: { mode: 'race', target: 5, dealer: { name: crew[3].name, av: crew[3].av } }, main: crew[3] },
    { opps: [crew[4]], opts: { chips: 20 } },
    { opps: [boss, second], opts: { stack: 1000, blindEvery: 4 }, main: boss },
  ][i];
  return { players: [me, ...T.opps], opts: { solo: true, mode: 'story', easy: Save.d.diff === 0, dxm: dxmOn(), ...T.opts }, main: T.main || T.opps[0], boss, S };
}
function storyVars(st, extra = {}) {
  const S = STORIES[st.si];
  return { you: Save.d.name, hero: S.hero, prize: S.prize, place: S.place, boss: S.boss[1], bossT: S.boss[2], ally: S.ally[1], rival: RIVALS[st.ri][1], time: fmtTime(st.time), ...extra };
}
function scrStory() {
  const st = Save.d.story;
  if (st) return storyMap();
  const n = Object.keys(Save.d.endings).length;
  mount(`<div class="screen story">${head('스토리 모드', { back: scrHome })}
    <div class="st-intro">
      <div class="st-deck">${[0, 1, 2, 3, 4].map(i => `<div class="card l down" style="--i:${i}"><div class="back"></div></div>`).join('')}</div>
      <h2>운명의 카드를 뽑아 보세요</h2>
      <p>25개의 이야기 중 하나, 5가지 세부 전개 중 하나가<br>무작위로 정해져요. 여섯 게임을 차례로 격파하면 엔딩!</p>
      <button class="btn pink big" id="draw">운명의 카드 뽑기</button>
      <button class="btn white row" id="book">${img('1f4d5', 'ic')} 엔딩 도감 ${n}/125</button>
    </div></div>`);
  $('#draw').onclick = () => { Sound.play('click'); storyDraw(); };
  $('#book').onclick = endingBook;
}
function endingBook() {
  const rows = STORIES.map((S, si) => {
    const got = [0, 1, 2, 3, 4].map(vi => Save.d.endings[`${si}-${vi}`] || 0), any = got.some(x => x);
    return `<div class="eb-row ${any ? '' : 'locked'}">${any ? img(S.cv) : '<span class="q">?</span>'}<div><b>${any ? esc(S.t) : '???'}</b><span class="eb-dots">${got.map((g, vi) => `<i class="${g ? 'on' : ''}" title="${VARIANTS[vi].name}">${g ? '★'.repeat(g) : '·'}</i>`).join('')}</span></div></div>`;
  }).join('');
  UI.modal({ icon: '1f4d5', title: `엔딩 도감 ${Object.keys(Save.d.endings).length}/125`, html: `<div class="ebook">${rows}</div>`, cls: 'rules-m', dismiss: true, buttons: [{ label: '닫기', v: true, cls: 'yellow' }] });
}
async function storyDraw() {
  const si = RNG.int(STORIES.length), vi = RNG.int(VARIANTS.length), ri = RNG.int(RIVALS.length);
  let skip = false;
  mount(`<div class="screen draw">${head('운명의 카드', { back: scrStory })}
    <p class="draw-step" id="dstep">이야기 추첨 중… (25개 중 하나)</p>
    <div class="draw-grid" id="dgrid">${STORIES.map((_, i) => `<div class="dcard" data-i="${i}"><span>${i + 1}</span></div>`).join('')}</div>
    <div class="draw-bottom"><div class="draw-res" id="dres"></div>
    <div class="draw-row hidden" id="vrow">${VARIANTS.map((_, i) => `<div class="dcard v" data-i="${i}"><span>${i + 1}</span></div>`).join('')}</div>
    <div class="draw-res" id="vres"></div></div>
    <div class="draw-go"><button class="btn pink big hidden" id="dgo">이야기 시작!</button></div></div>`);
  $('.draw').addEventListener('click', e => { if (!e.target.closest('button')) skip = true; });
  const roulette = async (cells, final, rounds) => {
    const seq = []; for (let k = 0; k < rounds; k++) seq.push(RNG.int(cells.length)); seq.push(final);
    for (let k = 0; k < seq.length; k++) {
      if (!$('.draw')) return false;
      cells.forEach(c => c.classList.remove('hl')); cells[seq[k]].classList.add('hl'); Sound.play('click');
      if (!skip && !TURBO) await sleep(55 + Math.pow(k / seq.length, 2.4) * 380);
    }
    return true;
  };
  if (!await roulette($$('#dgrid .dcard'), si, 22)) return;
  const S = STORIES[si], cell = $$('#dgrid .dcard')[si];
  cell.classList.add('picked'); cell.innerHTML = img(S.cv); Sound.play('good');
  $('#dres').innerHTML = `<div class="pick">${img(S.cv)}<div><small>이야기 #${si + 1} · ${S.g}</small><b>${esc(S.t)}</b></div></div>`;
  $('#dgrid').classList.add('done');
  if (!skip && !TURBO) await sleep(900);
  $('#dstep').textContent = '세부 전개 추첨 중… (5개 중 하나)'; $('#vrow').classList.remove('hidden');
  if (!await roulette($$('#vrow .dcard'), vi, 12)) return;
  const V = VARIANTS[vi], vc = $$('#vrow .dcard')[vi]; vc.classList.add('picked'); vc.innerHTML = img(V.icon); Sound.play('win');
  $('#vres').innerHTML = `<div class="pick v">${img(V.icon)}<div><small>세부 전개 #${vi + 1}</small><b>${V.name}</b></div></div>`;
  $('#dstep').textContent = '운명이 정해졌어요!';
  const shuffled = RNG.shuffle(PERS_KEYS.slice());
  Save.d.story = { si, vi, ri, stage: 0, losses: 0, time: 17 * 60, pers: [0, 1, 2, 3, 4].map(i => shuffled[i % shuffled.length]), bpers: RNG.pick(['proud', 'cool', 'sly']), twist: false, prologue: false };
  Save.save();
  setBack(storyMap);
  const go = $('#dgo'); go.classList.remove('hidden'); go.onclick = () => { Sound.play('click'); storyPrologue(); };
}
async function storyPrologue() {
  const st = Save.d.story, S = STORIES[st.si], V = VARIANTS[st.vi], vars = storyVars(st, { firstPlace: S.pl[0] });
  const { ally, rival } = storyChars(st);
  const lines = [{ text: fill(S.pro, vars) }, { text: fill(V.intro, vars) }];
  if (V.rival) lines.push({ who: rival, text: fill('{you}… 기억해 둬. 마지막에 웃는 건 나야.', vars) });
  lines.push({ who: ally, text: fill('{you}, 같이 가자! 첫 상대는 {firstPlace}에 있대.', vars) });
  await dialogue(lines);
  st.prologue = true; Save.save(); storyMap();
}
function storyMap() {
  const st = Save.d.story; if (!st) return scrStory();
  if (st.stage >= STORY_STAGES.length) return storyEnding();
  const S = STORIES[st.si], V = VARIANTS[st.vi];
  const nodes = STORY_STAGES.map((sg, i) => {
    const { main } = stageSetup(st, i), state = i < st.stage ? 'done' : i === st.stage ? 'cur' : 'lock';
    return `<div class="node ${state}" ${state === 'cur' ? 'id="ncur"' : ''}><div class="n-ic">${img(GAMES[sg.g].icon)}</div><div class="n-tx"><b>${i + 1}. ${esc(S.pl[i])}</b><small>${GAMES[sg.g].name} · vs ${state === 'lock' && i === 5 ? '???' : esc(main.name)}</small></div><div class="n-st">${state === 'done' ? '✓' : state === 'cur' ? '▶' : '🔒'}</div></div>`;
  }).join('');
  const clock = V.clock ? `<div class="pill clock ${st.time > 1440 ? 'late' : ''}">${img('23f0', 'ic')} ${fmtTime(st.time)}</div>` : '';
  mount(`<div class="screen story map">${head('스토리 모드', { back: scrHome, right: clock })}
    <div class="st-head">${img(S.cv, 'cover')}<div><small>${S.g} · 이야기 #${st.si + 1}</small><b>${esc(S.t)}</b><span class="vchip">${img(V.icon, 'ic')} ${V.name}</span></div></div>
    <div class="path">${nodes}</div>
    <div class="st-foot"><button class="btn pink big" id="go">${st.stage === 5 ? '최종 결전!' : '도전하기!'}</button>
      <div class="st-sub"><button class="btn white sm" id="pro">줄거리</button><button class="btn white sm" id="quit">포기하기</button></div>
      <p class="st-meta">패배 ${st.losses}회 · 목표: ${STORY_STAGES[st.stage].goal}</p></div></div>`);
  if (!st.prologue) { storyPrologue(); return; }
  $('#go').onclick = () => { Sound.play('click'); storyStage(); };
  $('#pro').onclick = () => { const vars = storyVars(st); dialogue([{ text: fill(S.pro, vars) }, { text: fill(V.intro, vars) }, { text: `지금 목표: ${STORY_STAGES[st.stage].goal}`, sys: true }]); };
  $('#quit').onclick = async () => {
    const v = await UI.modal({ icon: '1f3f3-fe0f', title: '이야기를 포기할까요?', html: '<p>진행 상황이 사라지고 새 이야기를 뽑게 돼요.</p>', buttons: [{ label: '계속하기', v: false, cls: 'white' }, { label: '포기', v: true, cls: 'pink' }], dismiss: false });
    if (v) { Save.d.story = null; Save.save(); scrStory(); }
  };
  const c = $('#ncur'); if (c) setTimeout(() => c.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
}
async function storyStage() {
  const st = Save.d.story, i = st.stage, sg = STORY_STAGES[i], V = VARIANTS[st.vi];
  const { players, opts, main, boss, S } = stageSetup(st, i);
  const vars = storyVars(st, { opp: main.name, stagePlace: S.pl[i], nextPlace: S.pl[i + 1] || '' });
  const lines = [];
  if (i === 5) {
    lines.push({ text: fill(PRE_LINES[2], vars) });
    if (!st.twist) { lines.push({ text: fill(V.twist, vars) }); st.twist = true; Save.save(); }
    lines.push({ who: boss, text: fill(RNG.pick(BOSS_GREET), vars) });
  } else {
    lines.push({ text: fill(RNG.pick(PRE_LINES), vars) }, { who: main, text: RNG.pick(PERS[main.pers].greet) });
  }
  lines.push({ text: `<b>${GAMES[sg.g].name}</b> · 목표: ${sg.goal}<br><small>모르는 규칙은 오른쪽 위 <b>?</b> 버튼!</small>`, sys: true });
  await dialogue(lines);
  const res = await runMatch(sg.g, players, opts, { title: `${i + 1}장 · ${S.pl[i]}`, onBack: m => leaveConfirm(m, '지도로 돌아가요. 이번 도전은 패배로 치지 않아요.') });
  if (!res) return storyMap();
  const p = res.places || [];
  const win = i === 1 ? (p.indexOf(0) >= 0 && p.indexOf(0) <= 1) : p[0] === 0;
  const isBoss = i === 5;
  if (win) {
    Sound.play('win'); UI.confetti();
    st.stage++; st.time += 60; Save.save();
    await UI.modal({ icon: '1f3c6', title: isBoss ? '최종 결전 승리!' : `${i + 1}장 클리어!`, html: `<p>${esc(main.name)}${josa(main.name, '을').slice(main.name.length)} 꺾었어요!</p>`, buttons: [{ label: '계속', v: true, cls: 'yellow' }] });
    const tv = storyVars(st, { opp: main.name, nextPlace: S.pl[i + 1] || '' });
    const L = [{ who: main, text: isBoss ? fill(RNG.pick(BOSS_LOSE), tv) : RNG.pick(PERS[main.pers].lose) }];
    if (!isBoss) L.push({ text: fill(RNG.pick(POST_LINES), tv) });
    if (i === 1) L.push({ text: fill(V.b2, tv) });
    if (i === 3) L.push({ text: fill(V.b4, tv) });
    await dialogue(L);
    if (st.stage >= 6) return storyEnding();
    return storyMap();
  }
  Sound.play('lose');
  st.losses++; st.time += 30; Save.save();
  await dialogue([{ who: main, text: isBoss ? fill(RNG.pick(BOSS_WIN), vars) : RNG.pick(PERS[main.pers].win) }]);
  const v = await UI.modal({ icon: '1f62d', title: '패배…', html: `<p>괜찮아요, 다시 도전할 수 있어요!${V.clock ? `<br>시계가 30분 흘렀어요 (${fmtTime(st.time)})` : ''}</p>`, buttons: [{ label: '지도로', v: false, cls: 'white' }, { label: '다시 도전', v: true, cls: 'pink' }] });
  if (v) return storyStage();
  storyMap();
}
async function storyEnding() {
  const st = Save.d.story, S = STORIES[st.si], V = VARIANTS[st.vi], vars = storyVars(st);
  const rank = st.losses === 0 ? 3 : st.losses <= 3 ? 2 : 1, R = RANKS[rank - 1];
  await dialogue([{ text: fill(S.done, vars) }, { text: fill(V.clock && st.time > 1440 ? V.endLate : V.end, vars) }, { text: fill(R.line, vars) }]);
  const key = `${st.si}-${st.vi}`; Save.d.endings[key] = Math.max(Save.d.endings[key] || 0, rank);
  Save.d.story = null; Save.save();
  Sound.play('win'); UI.confetti();
  mount(`<div class="screen ending">${head('엔딩', { back: scrHome })}
    <div class="end-card">${img(S.cv, 'cover')}<p class="end-tag">ENDING</p><h2>${esc(S.t)}</h2><p class="vchip">${img(V.icon, 'ic')} ${V.name}</p>
      <div class="stars">${'★'.repeat(rank)}<span>${'★'.repeat(3 - rank)}</span></div><p class="rank">${R.name} · 패배 ${st.losses}회</p>
      <p class="end-count">엔딩 도감 ${Object.keys(Save.d.endings).length}/125</p></div>
    <div class="st-foot"><button class="btn pink big" id="again">새 이야기 뽑기</button><button class="btn white" id="home">홈으로</button></div></div>`);
  $('#again').onclick = () => storyDraw();
  $('#home').onclick = () => scrHome();
}

/* ---------- 함께하기 ---------- */
function scrTogether() {
  mount(`<div class="screen together">${head('함께하기', { back: scrHome })}
    <div class="menu">
      <button class="mbtn green" id="hot">${img('1f4f1')}<div><b>한 기기로 같이 하기</b><small>폰 하나를 돌려 가며 · 인터넷 필요 없음</small></div></button>
      <button class="mbtn blue" id="host">${img('1f3e0')}<div><b>온라인 방 만들기</b><small>방 코드를 친구에게 알려 주세요</small></div></button>
      <button class="mbtn pink" id="join">${img('1f6aa')}<div><b>온라인 방 참가</b><small>친구에게 받은 코드 입력</small></div></button>
    </div>
    <div class="note">${img('1f4a1', 'ic')} 온라인은 인터넷이 필요해요. 무료 공개 중계 서버를 거쳐 방 코드로 연결돼요. 빈자리는 AI로 채울 수 있어요.</div></div>`);
  $('#hot').onclick = hotSetup; $('#host').onclick = () => onlineHost(); $('#join').onclick = onlineJoin;
}
async function hotSetup() {
  const cfg = { g: 'onecard', h: 2, ai: 0 };
  const draw = w => {
    const G = GAMES[cfg.g], maxH = G.maxP, minH = 2;
    cfg.h = clamp(cfg.h, minH, maxH); cfg.ai = clamp(cfg.ai, 0, G.maxP - cfg.h);
    if (cfg.h + cfg.ai < G.minP) cfg.ai = G.minP - cfg.h;
    $('.hs-body', w).innerHTML = `<div class="field"><label>게임</label><div class="gpick">${GAME_ORDER.map(id => `<button class="${id === cfg.g ? 'on' : ''}" data-g="${id}">${img(GAMES[id].icon)}<span>${GAMES[id].name}</span></button>`).join('')}</div></div>
      <div class="field"><label>사람 수</label><div class="stepper"><button data-s="h-">−</button><b>${cfg.h}명</b><button data-s="h+">+</button></div></div>
      ${G.maxP > 2 || cfg.g === 'blackjack' ? `<div class="field"><label>AI 추가</label><div class="stepper"><button data-s="a-">−</button><b>${cfg.ai}명</b><button data-s="a+">+</button></div></div>` : ''}
      <div class="field"><label>이름</label>${Array.from({ length: cfg.h }, (_, i) => `<input class="name-in" maxlength="8" data-i="${i}" value="${esc(cfg.names?.[i] ?? (i === 0 ? Save.d.name : '플레이어' + (i + 1)))}">`).join('')}</div>`;
  };
  const v = await UI.modal({
    icon: '1f4f1', title: '한 기기로 같이 하기', html: '<div class="hs-body"></div><p class="m-note">손패를 숨겨야 하는 게임은 차례마다 가림막이 나와요.</p>', dismiss: false,
    buttons: [{ label: '취소', v: false, cls: 'gray' }, { label: '시작!', v: w => { cfg.names = $$('.name-in', w).map(x => x.value.trim() || '플레이어'); return true; }, cls: 'yellow' }],
    onOpen: w => {
      draw(w);
      w.addEventListener('click', e => {
        const g = e.target.closest('[data-g]'), s = e.target.closest('[data-s]'); if (!g && !s) return;
        cfg.names = $$('.name-in', w).map(x => x.value);
        if (g) cfg.g = g.dataset.g;
        if (s) { const k = s.dataset.s; if (k === 'h-') cfg.h--; if (k === 'h+') cfg.h++; if (k === 'a-') cfg.ai--; if (k === 'a+') cfg.ai++; }
        Sound.play('click'); draw(w);
      });
    },
  });
  if (!v) return;
  const avs = RNG.shuffle(AVATARS.filter(a => a !== Save.d.av));
  const players = cfg.names.slice(0, cfg.h).map((n, i) => ({ name: n.slice(0, 8), av: i === 0 ? Save.d.av : avs[i], kind: 'local' }));
  pickRoster(cfg.ai).forEach(r => players.push({ name: r[1], av: r[0], kind: 'ai', pers: r[2], level: Save.d.diff }));
  const opts = { mode: 'hot', easy: Save.d.diff === 0, ...(cfg.g === 'blackjack' ? { dealer: DEALER } : {}) };
  const res = await runMatch(cfg.g, players, opts, { title: GAMES[cfg.g].name + ' · 같이 하기' });
  if (res) await showPlaces(cfg.g, res, players);
  scrTogether();
}
async function showPlaces(gid, res, players, me = -1) {
  let html;
  if (res.draw) html = '<p class="big-num">무승부!</p>';
  else if (!res.places || !res.places.length) html = `<p class="big-num">${gid === 'blackjack' ? '딜러 승리!' : '게임 종료'}</p>`;
  else html = (res.note ? `<p class="res-note">${res.note}</p>` : '') + `<ol class="places">${res.places.map((s, k) => `<li class="${s === me ? 'me' : ''}"><i>${k + 1}</i>${img(players[s].av)}<span>${esc(players[s].name)}</span></li>`).join('')}</ol>`;
  const win = res.places && res.places[0] === me;
  if (win) { Sound.play('win'); UI.confetti(); }
  await UI.modal({ icon: '1f3c6', title: res.places && res.places.length ? `${esc(players[res.places[0]].name)} 우승!` : res.draw ? '무승부' : gid === 'blackjack' ? '딜러 승리!' : '게임 끝', html, buttons: [{ label: '확인', v: true, cls: 'yellow' }] });
}

/* ---------- 설정 ---------- */
function scrSettings() {
  const d = Save.d;
  mount(`<div class="screen settings">${head('설정', { back: scrHome })}
    <div class="panel">
      <div class="field"><label>이름</label><input id="nm" maxlength="8" value="${esc(d.name)}"></div>
      <div class="field"><label>아바타</label><div class="avpick">${AVATARS.map(a => `<button class="${a === d.av ? 'on' : ''}" data-av="${a}">${img(a)}</button>`).join('')}</div></div>
      <div class="field"><label>AI 난이도 <small>(스토리·일반 기본값)</small></label>${seg('diff', DIFF_KO, d.diff)}</div>
      <div class="field"><label>게임 속도</label>${seg('speed', ['보통', '빠르게'], d.speed === 2 ? 1 : 0)}</div>
      <div class="field"><label>효과음</label>${seg('sound', ['켜기', '끄기'], d.sound ? 0 : 1)}</div>
      <div class="field data"><label>데이터 <small>(다른 기기로 옮기기)</small></label><div class="data-row">
        <button class="btn blue sm" id="bk-out">백업 코드 만들기</button><button class="btn green sm" id="bk-in">백업 코드 넣기</button><button class="btn white sm" id="reset">초기화</button></div></div>
    </div>
    <div class="credits"><b>카드 파티! v1.5</b><br><b>무료 에셋</b><br>캐릭터·아이콘: Microsoft Fluent Emoji 3D (MIT 라이선스)<br>글꼴: 주아체 Jua (SIL Open Font License)<br>카드·효과음: 앱 내 직접 제작</div></div>`);
  $('#nm').addEventListener('change', e => {
    const was = dxmOn(); d.name = e.target.value.trim().slice(0, 8) || '플레이어'; Save.save();
    if (!was && dxmOn()) { Sound.play('win'); UI.confetti(); UI.modal({ icon: '1f52e', title: '데우스 엑스 마키나 강림', html: '<p>기계 신이 당신 편이 되었습니다.<br>혼자 하는 게임(일반·스토리)에서 숨은 패를 꿰뚫어 보고 최선의 수와 베팅을 알려 줘요.</p><p class="m-note">함께하기(한 기기·온라인)에서는 잠들어 있어요.</p>', buttons: [{ label: '신의 가호를!', v: true, cls: 'purple' }], cls: 'dxm-reveal' }); }
    else if (was && !dxmOn()) UI.toast('기계 신이 떠났다…');
  });
  $$('.avpick button').forEach(b => b.onclick = () => { d.av = b.dataset.av; Save.save(); $$('.avpick button').forEach(x => x.classList.toggle('on', x === b)); Sound.play('pop'); });
  bindSeg($('.settings'), (k, i) => { if (k === 'diff') d.diff = i; if (k === 'speed') d.speed = i ? 2 : 1; if (k === 'sound') d.sound = i === 0; Save.save(); });
  $('#bk-out').onclick = () => backupOut();
  $('#bk-in').onclick = () => backupIn();
  $('#reset').onclick = async () => {
    const v = await UI.modal({ icon: '26a0-fe0f', title: '모든 데이터를 지울까요?', html: '<p>코인, 전적, 스토리 진행, 엔딩 도감이 모두 초기화돼요.</p>', buttons: [{ label: '취소', v: false, cls: 'white' }, { label: '초기화', v: true, cls: 'pink' }], dismiss: false });
    if (v) { const keep = { sound: d.sound }; Save.d = Object.assign(Save.def(), keep); Save.save(); UI.toast('초기화했어요'); scrSettings(); }
  };
}

/* ---------- 진행 상황 백업 코드 (다른 기기로 옮기기) ---------- */
const Backup = {
  hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); },
  make() {
    const j = JSON.stringify(Save.d), u = new TextEncoder().encode(j);
    let bin = ''; for (let i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
    return 'CP1.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + '.' + this.hash(j);
  },
  read(code) {
    const m = String(code || '').replace(/\s+/g, '').match(/^CP1\.([A-Za-z0-9_-]+)\.([0-9a-z]+)$/);
    if (!m) return null;
    try {
      let b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const j = new TextDecoder().decode(u); if (this.hash(j) !== m[2]) return null;
      const d = JSON.parse(j);
      if (!d || typeof d !== 'object' || typeof d.coins !== 'number' || !isFinite(d.coins)) return null;
      if (d.story && !(d.story.si in STORIES)) d.story = null;
      return d;
    } catch (e) { return null; }
  },
};
const saveSummary = d => `코인 ${fmt(Math.max(0, Math.round(d.coins)))} · 엔딩 ${Object.keys(d.endings || {}).length}/125${d.story ? ' · 스토리 진행 중' : ''}`;
function backupOut() {
  Sound.play('click');
  const code = Backup.make();
  UI.modal({
    icon: '1f4be', title: '백업 코드', cls: 'bk',
    html: `<p>코드를 복사해서 다른 기기의 <b>설정 → 백업 코드 넣기</b>에 붙여 넣으세요.</p><textarea class="bk-code" readonly>${code}</textarea><p class="bk-sum">${esc(Save.d.name)} · ${saveSummary(Save.d)}</p>`,
    buttons: [{ label: '닫기', v: false, cls: 'white' }, { label: '복사하기', v: () => { copyText(code, '백업 코드를 복사했어요'); return true; }, cls: 'yellow' }],
    dismiss: false,
    onOpen: w => { const t = $('.bk-code', w); t.addEventListener('focus', () => { try { t.setSelectionRange(0, code.length); } catch (e) { } }); },
  });
}
async function backupIn() {
  Sound.play('click');
  const v = await UI.modal({
    icon: '1f4e5', title: '백업 코드 넣기', cls: 'bk',
    html: '<p>다른 기기에서 만든 백업 코드를 붙여 넣으세요.</p><textarea class="bk-code" id="bk-paste" placeholder="CP1. 으로 시작하는 코드" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>',
    buttons: [{ label: '취소', v: '', cls: 'white' }, { label: '불러오기', v: w => $('#bk-paste', w).value, cls: 'yellow' }],
    dismiss: '',
  });
  if (!v || !v.trim()) return;
  const d = Backup.read(v);
  if (!d) { Sound.play('bad'); UI.toast('코드가 올바르지 않아요. 끝까지 다 복사됐는지 확인해 주세요', 2800); return; }
  const ok = await UI.modal({
    icon: '26a0-fe0f', title: '지금 데이터를 덮어쓸까요?',
    html: `<p>불러올 데이터<br><b>${esc(String(d.name || '플레이어'))}</b> · ${saveSummary(d)}</p><p>이 기기의 현재 진행 상황은 사라져요.</p>`,
    buttons: [{ label: '취소', v: false, cls: 'white' }, { label: '불러오기', v: true, cls: 'pink' }], dismiss: false,
  });
  if (!ok) return;
  try { localStorage.setItem(Save.key, JSON.stringify(d)); } catch (e) { }
  Save.load(); Save.d.name = String(Save.d.name || '플레이어').slice(0, 8); Save.save();
  Sound.play('win'); UI.toast('불러왔어요!'); scrSettings();
}

/* ---------- 아이폰·웹 설치판 보조 ---------- */
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_STANDALONE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
function rotateHint() {
  // 아이폰 웹 앱은 화면 방향을 고정할 수 없어서, 세로로 들고 있으면 가로를 권한다 (APK는 가로 고정이라 해당 없음)
  if (window.Android || !matchMedia('(pointer: coarse)').matches) return;
  const mq = matchMedia('(orientation: portrait)');
  const tell = () => { if (mq.matches) UI.toast(`${img('1f504')} 가로로 돌리면 더 크게 보여요`, 2600); };
  if (mq.addEventListener) mq.addEventListener('change', tell); else if (mq.addListener) mq.addListener(tell);
  setTimeout(tell, 600);
}
function registerSW() {
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}

/* ---------- 규칙 설명서 ---------- */
function scrRules(gid = 'hilo') {
  mount(`<div class="screen rules">${head('규칙 설명서', { back: scrHome })}
    <div class="tabs">${GAME_ORDER.map(id => `<button class="${id === gid ? 'on' : ''}" data-g="${id}">${img(GAMES[id].icon)}<span>${GAMES[id].name}</span></button>`).join('')}</div>
    <div class="rules-body"><div class="rb-head">${img(GAMES[gid].icon)}<div><b>${GAMES[gid].name}</b><small>${GAMES[gid].tag} · 목표: ${GAMES[gid].goal}</small></div></div>${rulesHTML(gid)}</div></div>`);
  $$('.tabs button').forEach(b => b.onclick = () => { Sound.play('click'); scrRules(b.dataset.g); });
  const on = $('.tabs .on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ---------- 시작 ---------- */
function boot() {
  Save.load();
  bindTableClicks();
  document.addEventListener('visibilitychange', () => { if (document.hidden && Sound.ctx) Sound.ctx.suspend(); });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.card, .btn, img')) e.preventDefault(); });
  scrTitle();
  rotateHint();
}
registerSW();
window.addEventListener('DOMContentLoaded', boot);
