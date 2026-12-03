'use strict';
/* =========================================================
   온라인: MQTT(웹소켓) 공개 중계 서버로 방 코드 연결
   호스트가 게임을 진행(권한)하고, 참가자는 화면만 받아 그림
   ========================================================= */
const BROKERS = QS.get('broker') ? QS.get('broker').split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const INVITE_BASE = 'https://kjaewonu0-a11y.github.io/cardparty/';
const TENC = new TextEncoder(), TDEC = new TextDecoder();
const u8cat = (...a) => { let n = 0; a.forEach(x => n += x.length); const o = new Uint8Array(n); let p = 0; a.forEach(x => { o.set(x, p); p += x.length; }); return o; };
const mqStr = s => { const b = TENC.encode(s); return u8cat(new Uint8Array([b.length >> 8, b.length & 255]), b); };
const mqPk = (type, body) => { const len = []; let n = body.length; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0); return u8cat(new Uint8Array([type, ...len]), body); };
const PINGREQ = new Uint8Array([0xC0, 0]);

/* MQTT 연결 하나. 끊기면 스스로 다시 연결하고(구독도 복구), 앱으로 돌아오면 살아 있는지 확인한다.
   아이폰은 앱을 벗어나면 몇 초 뒤 웹소켓을 끊고, 안드로이드는 앱을 멈춰 두기 때문. */
class MQ {
  constructor(url) {
    this.url = url; this.ws = null; this.buf = new Uint8Array(0); this.handlers = []; this.pid = 1; this.ka = null; this.open = false;
    this.subs = new Set(); this.want = false; this.lastRx = 0; this.reviving = false; this.onstate = null; this.onup = null; this.onclose = null;
  }
  connect(timeout = 7000) {
    this.want = true;
    return new Promise((res, rej) => {
      let done = false, ws = null;
      const fail = e => { if (done) return; done = true; clearTimeout(t); if (ws) { ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch (_) { } } if (this.ws === ws) this.ws = null; rej(e || new Error('fail')); };
      const t = setTimeout(() => fail(new Error('timeout')), timeout);
      try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { return fail(e); }
      ws.binaryType = 'arraybuffer'; this.ws = ws; this.buf = new Uint8Array(0);
      ws.onopen = () => { const cid = 'cp' + RNG.u32().toString(36) + RNG.u32().toString(36); ws.send(mqPk(0x10, u8cat(mqStr('MQTT'), new Uint8Array([4, 2, 0, 60]), mqStr(cid)))); };
      ws.onmessage = e => { if (this.ws !== ws) return; this.lastRx = Date.now(); this.feed(new Uint8Array(e.data)); };
      ws.onerror = () => fail(new Error('ws'));
      ws.onclose = () => { if (!done) return fail(new Error('closed')); if (this.ws === ws) this.lost(); };
      this.onConnack = rc => {
        if (done) return;
        if (rc !== 0) return fail(new Error('rc' + rc));
        done = true; clearTimeout(t); this.open = true; this.lastRx = Date.now(); NET.live.add(this);
        for (const s of this.subs) this.subRaw(s);
        clearInterval(this.ka); this.ka = setInterval(() => this.beat(), 15000);
        res(this);
      };
    });
  }
  beat() { if (!this.open) return; this.send(PINGREQ); if (Date.now() - this.lastRx > 45000) this.kick(); }
  lost() { const was = this.open; this.open = false; clearInterval(this.ka); if (this.want) this.revive(); else if (was && this.onclose) this.onclose(); }
  kick() { const ws = this.ws; this.ws = null; this.open = false; clearInterval(this.ka); if (ws) { ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch (e) { } } this.revive(); }
  async revive() {
    if (this.reviving || !this.want) return;
    this.reviving = true; this.onstate && this.onstate('down');
    for (let k = 1; this.want; k++) {
      try { await this.connect(); break; } catch (e) { }
      await sleep(Math.min(6000, 700 * k));
    }
    this.reviving = false;
    if (this.want && this.open) { this.onstate && this.onstate('up'); this.onup && this.onup(); }
  }
  check() {   // 앱으로 돌아왔을 때: 연결이 살아 있는지 핑으로 확인하고, 아니면 다시 연결
    if (!this.want) return;
    if (!this.open) { this.revive(); return; }
    const t = Date.now(); this.send(PINGREQ);
    clearTimeout(this.ct); this.ct = setTimeout(() => { if (this.want && this.open && this.lastRx < t) this.kick(); }, 3500);
  }
  send(u8) { if (this.ws && this.ws.readyState === 1) try { this.ws.send(u8); } catch (e) { } }
  subRaw(topic) { const id = this.pid++ & 0xffff || 1; this.send(mqPk(0x82, u8cat(new Uint8Array([id >> 8, id & 255]), mqStr(topic), new Uint8Array([0])))); }
  sub(topic) { if (this.subs.has(topic)) return; this.subs.add(topic); if (this.open) this.subRaw(topic); }
  pub(topic, obj, retain) { if (this.open) this.send(mqPk(retain ? 0x31 : 0x30, u8cat(mqStr(topic), TENC.encode(JSON.stringify(obj))))); }
  unretain(topic) { if (this.open) this.send(mqPk(0x31, mqStr(topic))); }
  feed(chunk) {
    this.buf = u8cat(this.buf, chunk);
    for (;;) {
      if (this.buf.length < 2) return;
      let mul = 1, len = 0, i = 1, b;
      do { if (i >= this.buf.length) return; b = this.buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
      if (this.buf.length < i + len) return;
      const type = this.buf[0], body = this.buf.slice(i, i + len); this.buf = this.buf.slice(i + len);
      this.handle(type, body);
    }
  }
  handle(type, body) {
    const t = type >> 4;
    if (t === 2) { this.onConnack && this.onConnack(body[1]); return; }
    if (t === 3) {
      const tl = (body[0] << 8) | body[1], topic = TDEC.decode(body.subarray(2, 2 + tl)); let p = 2 + tl;
      if ((type >> 1) & 3) p += 2;
      if (p >= body.length) return;            // 빈 메시지 = 지워진 방 정보
      let obj; try { obj = JSON.parse(TDEC.decode(body.subarray(p))); } catch (e) { return; }
      this.handlers.forEach(h => { try { h(topic, obj); } catch (e) { console.error(e); } });
    }
  }
  close() {
    this.want = false; NET.live.delete(this); clearInterval(this.ka); clearTimeout(this.ct);
    const ws = this.ws; this.ws = null; this.open = false;
    if (ws) { try { if (ws.readyState === 1) ws.send(new Uint8Array([0xE0, 0])); } catch (e) { } ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch (e) { } }
  }
}
const NET = {
  live: new Set(),
  base: code => 'cardparty/v2/' + code,
  newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[RNG.int(A.length)]; return s; },
  // 중계 서버 여러 곳에 동시에 연결해서 가장 먼저 붙은 곳을 쓴다
  connectAny() {
    return new Promise((res, rej) => {
      let left = BROKERS.length, won = null;
      BROKERS.forEach((u, i) => { const m = new MQ(u); m.bi = i; m.connect().then(() => { if (won) return m.close(); won = m; res(m); }, () => { if (--left === 0 && !won) rej(new Error('none')); }); });
    });
  },
};
const netWake = () => { if (document.visibilityState !== 'hidden') NET.live.forEach(m => m.check()); };
document.addEventListener('visibilitychange', netWake);
window.addEventListener('pageshow', netWake); window.addEventListener('online', netWake); window.addEventListener('focus', netWake);
function netStatus(t) { const e = $('#net-st'); if (e) e.textContent = t; }
const ROOM_FRESH = 5 * 60000;   // 방장이 이 시간 안에 방 정보를 갱신했으면 '살아 있는 방'

/* 방 찾기: 모든 중계 서버에 동시에 붙어서 방 정보(방장이 걸어 둔 표시)를 보고, 방장 응답이 오는 서버를 고른다.
   방장이 잠깐 앱을 벗어나 있으면(카톡으로 코드 보내는 중 등) 실패하지 않고 돌아오길 기다린다. */
function findRoom(code, cid, { status = null, alive = () => true, wait = 90000 } = {}) {
  const base = NET.base(code), me = base + '/c/' + cid;
  return new Promise(resolve => {
    const conns = [], t0 = Date.now(); let done = false, info = null, failed = 0;
    const join = m => m.pub(base + '/h', { t: 'join', cid, name: Save.d.name, av: Save.d.av });
    const finish = (win, msg) => {
      if (done) return; done = true; clearInterval(tk);
      for (const m of conns) if (m !== win) m.close();
      if (win) { win.handlers = []; resolve({ mq: win, first: msg }); }
      else resolve({ info, netFail: failed === conns.length });
    };
    BROKERS.forEach((u, i) => {
      const m = new MQ(u); m.bi = i; conns.push(m);
      m.handlers.push((t, msg) => {
        if (t === base + '/info') { if (msg && msg.t === 'info' && (!info || msg.ts > info.ts)) info = msg; }
        else if (t === me && msg && msg.t) finish(m, msg);
      });
      m.sub(base + '/info'); m.sub(me);
      m.connect().then(() => { if (done) return m.close(); m.onup = () => join(m); join(m); }, () => { failed++; });
    });
    const tk = setInterval(() => {
      if (!alive()) return finish(null);
      const el = Date.now() - t0, fresh = info && Date.now() - info.ts < ROOM_FRESH;
      for (const m of conns) if (m.open) join(m);
      if (failed === conns.length) return finish(null);
      if (fresh && el > 4500) status && status(`${info.host ? String(info.host).slice(0, 8) + ' 님' : '방장'}이 잠시 자리를 비운 것 같아요. 돌아오길 기다리는 중… (${Math.round((wait - el) / 1000)}초)`);
      if ((!fresh && el > 9000) || el > wait) finish(null);
    }, 1500);
  });
}

/* ---------- 호스트 ---------- */
class NetHost {
  constructor(mq, code) {
    this.mq = mq; this.code = code; this.base = NET.base(code); this.clients = new Map(); this.gid = 'onecard'; this.ai = 0; this.match = null; this.seq = 0; this.closed = false;
    mq.sub(this.base + '/h'); mq.handlers.push((t, m) => { if (t === this.base + '/h') this.onMsg(m); });
    mq.onstate = st => { if (this.closed) return; if (st === 'down') UI.toast('연결이 끊겨서 다시 연결하는 중…', 2200); else UI.toast('다시 연결됐어요'); };
    mq.onup = () => { if (this.closed) return; this.announce(); this.grace(); for (const cid of this.clients.keys()) this.resync(cid); };
    this.lastTick = Date.now(); this.announce();
    this.timer = setInterval(() => this.tick(), 3000);
  }
  to(cid, obj) { this.mq.pub(this.base + '/c/' + cid, obj); }
  // 방 정보를 서버에 걸어 둔다(retained). 방장이 잠깐 자리를 비워도 친구가 '방이 있다'는 걸 알고 기다릴 수 있게.
  announce() { this.lastInfo = Date.now(); this.mq.pub(this.base + '/info', { t: 'info', ts: Date.now(), host: Save.d.name, v: 3 }, true); }
  grace() { const now = Date.now(); for (const c of this.clients.values()) c.seen = now; }
  lobbyInfo() { return { t: 'lobby', gid: this.gid, list: this.roster(), code: this.code, idle: !this.match }; }
  // 다시 들어온(또는 연결이 돌아온) 참가자에게 지금 상태를 다시 보내 줌
  resync(cid) {
    const c = this.clients.get(cid); if (!c) return;
    const m = this.match;
    if (m && m.makeView && c.seat != null && !c.drop) { this.to(cid, { t: 'start', gid: this.gid, seat: c.seat, re: 1 }); this.to(cid, { t: 'v', seq: ++this.seq, v: m.makeView(c.seat), ev: [] }); }
    else this.to(cid, this.lobbyInfo());
  }
  back(cid) {   // AI가 대신하던 자리에 원래 사람이 돌아옴
    const c = this.clients.get(cid); if (!c || !c.drop || !this.match || !this.match.players || c.seat == null) return;
    const P = this.match.players[c.seat]; if (!P) return;
    P.dropped = false; c.drop = false; UI.toast(`${esc(c.name)} 님이 돌아왔어요`); Sound.play('pop');
  }
  onMsg(m) {
    if (!m || typeof m.cid !== 'string') return;
    const c = this.clients.get(m.cid);
    if (m.t === 'join') {
      if (!c) {
        if (this.match) return this.to(m.cid, { t: 'busy' });
        if (this.clients.size >= 4) return this.to(m.cid, { t: 'full' });
        this.clients.set(m.cid, { name: String(m.name || '손님').slice(0, 8), av: AVATARS.includes(m.av) ? m.av : '1f60e', seen: Date.now() });
        UI.toast(`${esc(String(m.name || '손님').slice(0, 8))} 님이 들어왔어요`); Sound.play('pop');
        this.lobbyChanged(); return;
      }
      c.seen = Date.now(); this.back(m.cid); this.resync(m.cid);
    } else if (m.t === 'ping') { if (!c) return this.to(m.cid, { t: 'who' }); { c.seen = Date.now(); if (c.drop) { this.back(m.cid); this.resync(m.cid); } } this.to(m.cid, { t: 'pong' }); }
    else if (m.t === 'act') { if (c && this.match && c.seat != null && !c.drop) { c.seen = Date.now(); this.match.submit(c.seat, m.a); } }
    else if (m.t === 'leave') { if (c) this.drop(m.cid, '나갔어요'); }
  }
  drop(cid, why) {
    const c = this.clients.get(cid); if (!c) return;
    if (this.match && c.seat != null) { const P = this.match.players[c.seat]; P.dropped = true; c.drop = true; UI.toast(`${esc(c.name)} 님이 ${why} · AI가 대신해요`); this.match.nudge(c.seat); }
    else { this.clients.delete(cid); UI.toast(`${esc(c.name)} 님이 ${why}`); this.lobbyChanged(); }
  }
  tick() {
    const now = Date.now(), gap = now - this.lastTick; this.lastTick = now;
    if (gap > 8000) { this.grace(); this.mq.check(); return; }   // 방장 앱이 멈췄다가 돌아옴 → 참가자를 내보내지 말고 유예
    if (now - this.lastInfo > 60000) this.announce();
    for (const [cid, c] of this.clients) if (!c.drop && now - c.seen > 20000) this.drop(cid, '연결이 끊겼어요');
  }
  roster() { const L = [{ name: Save.d.name, av: Save.d.av, kind: 'host' }]; for (const c of this.clients.values()) if (!c.drop) L.push({ name: c.name, av: c.av, kind: 'net' }); for (let i = 0; i < this.ai; i++) L.push({ name: 'AI', av: '1f916', kind: 'ai' }); return L; }
  lobbyChanged() {
    const G = GAMES[this.gid], humans = 1 + [...this.clients.values()].filter(c => !c.drop).length;
    this.ai = clamp(this.ai, 0, Math.max(0, G.maxP - humans));
    const info = this.lobbyInfo();
    for (const cid of this.clients.keys()) this.to(cid, info);
    if (!this.match) this.drawLobby();
  }
  drawLobby() {
    if (!$('.lobby.host')) return;
    const G = GAMES[this.gid], list = this.roster(), n = list.length, ok = n >= G.minP && n <= G.maxP;
    $('#lb-list').innerHTML = list.map(p => `<li>${img(p.av)}<span>${esc(p.name)}</span><i class="tag ${p.kind}">${{ host: '방장', net: '온라인', ai: 'AI' }[p.kind]}</i></li>`).join('');
    $('#lb-games').innerHTML = GAME_ORDER.map(id => { const g = GAMES[id], fits = n - this.ai <= g.maxP; return `<button class="${id === this.gid ? 'on' : ''}" data-g="${id}" ${fits ? '' : 'disabled'}>${img(g.icon)}<span>${g.name}</span><small>${g.minP === g.maxP ? g.minP : g.minP + '~' + g.maxP}인</small></button>`; }).join('');
    $('#lb-ai').innerHTML = `<button data-ai="-">−</button><b>AI ${this.ai}명</b><button data-ai="+">+</button>`;
    $('#lb-start').disabled = !ok;
    $('#lb-hint').textContent = ok ? `${n}명으로 시작할 수 있어요` : n < G.minP ? `${G.name}은(는) 최소 ${G.minP}명이 필요해요 (AI로 채워도 돼요)` : `${G.name}은(는) 최대 ${G.maxP}명이에요`;
  }
  async start() {
    const list = this.roster(), G = GAMES[this.gid]; if (list.length < G.minP || list.length > G.maxP) return;
    const players = [{ name: Save.d.name, av: Save.d.av, kind: 'local' }]; let seat = 1;
    for (const [cid, c] of this.clients) { if (c.drop) continue; c.seat = seat++; players.push({ name: c.name, av: c.av, kind: 'remote', cid }); }
    pickRoster(this.ai).forEach(r => { players.push({ name: r[1], av: r[0], kind: 'ai', pers: r[2], level: Save.d.diff }); seat++; });
    for (const [cid, c] of this.clients) if (c.seat != null) this.to(cid, { t: 'start', gid: this.gid, seat: c.seat });
    this.match = { players, submit() { }, nudge() { } };
    const opts = { mode: 'online', net: this, easy: Save.d.diff === 0, ...(this.gid === 'blackjack' ? { dealer: DEALER } : {}) };
    const m = new Match(this.gid, players, opts); this.match = m; CUR = m;
    tableShell(this.gid, `${G.name} · 온라인`, () => leaveConfirm(m, '방장이 나가면 게임이 끝나요.'), `<span class="pill code">${this.code}</span>`);
    let res = null; try { res = await m.run(); } catch (e) { if (e !== ABORT) console.error(e); }
    if (CUR === m) CUR = null;
    const names = players.map(p => ({ name: p.name, av: p.av }));
    for (const [cid, c] of this.clients) if (c.seat != null) this.to(cid, { t: 'end', res, names, seat: c.seat });
    this.match = null;
    for (const [cid, c] of [...this.clients]) { if (c.drop) this.clients.delete(cid); else c.seat = null; }
    if (res) await showPlaces(this.gid, res, players, 0);
    if (!this.closed) { this.screen(); this.lobbyChanged(); }
  }
  push(m, ev) {
    for (const [cid, c] of this.clients) if (c.seat != null && !c.drop) this.to(cid, { t: 'v', seq: ++this.seq, v: m.makeView(c.seat), ev: filterEv(ev, c.seat) });
  }
  close() { this.closed = true; for (const cid of this.clients.keys()) this.to(cid, { t: 'closed' }); this.mq.unretain(this.base + '/info'); clearInterval(this.timer); setTimeout(() => this.mq.close(), 300); }
  screen() {
    mount(`<div class="screen lobby host">${head('온라인 방', { back: () => this.leave() })}
      <div class="lb-cols"><div class="lb-left">
        <div class="code-box"><small>방 코드</small><b id="lb-code">${this.code}</b><button class="btn white sm" id="lb-copy">코드 복사</button></div>
        <button class="btn blue sm lb-invite" id="lb-invite">${img('1f48c')} 초대 링크 보내기</button>
        <p class="m-note">친구가 링크를 누르거나 <b>함께하기 → 온라인 방 참가</b>에서 코드를 넣으면 들어와요. 코드를 보내러 잠깐 다른 앱에 다녀와도 괜찮아요.</p>
        <div class="field"><label>참가자</label><ul class="lb-list" id="lb-list"></ul><div class="stepper" id="lb-ai"></div></div>
      </div><div class="lb-right">
        <div class="field"><label>게임 선택</label><div class="gpick" id="lb-games"></div></div>
        <p class="lb-hint" id="lb-hint"></p>
        <div class="st-foot"><button class="btn yellow big" id="lb-start">게임 시작!</button></div>
      </div></div></div>`);
    setBack(() => this.leave());
    $('#lb-copy').onclick = () => copyText(this.code);
    $('#lb-invite').onclick = () => { Sound.play('click'); shareInvite(this.code); };
    $('.lobby').addEventListener('click', e => {
      const g = e.target.closest('[data-g]'), a = e.target.closest('[data-ai]');
      if (g && !g.disabled) { this.gid = g.dataset.g; Sound.play('click'); this.lobbyChanged(); }
      if (a) { this.ai += a.dataset.ai === '+' ? 1 : -1; this.ai = Math.max(0, this.ai); Sound.play('click'); this.lobbyChanged(); }
    });
    $('#lb-start').onclick = () => { Sound.play('click'); this.start(); };
    this.drawLobby();
  }
  async leave() {
    const v = await UI.modal({ icon: '1f6aa', title: '방을 닫을까요?', html: '<p>참가자들도 모두 나가게 돼요.</p>', buttons: [{ label: '취소', v: false, cls: 'white' }, { label: '방 닫기', v: true, cls: 'pink' }], dismiss: false });
    if (v) { this.close(); scrTogether(); }
  }
}
Match.prototype.nudge = function (seat) {
  // 연결이 끊긴 사람의 차례면 AI가 바로 대신
  const w = this.waiter; if (!w) return; const pr = w.pr; const seats = pr.race ? pr.race.seats : [pr.seat];
  if (!seats.includes(seat)) return;
  w.timers.push(setTimeout(() => { if (this.waiter !== w) return; const a = this.G.ai(this.S, seat, pr, 1); if (a) this.submit(seat, a); }, 800));
};
function copyText(t, msg) {
  const ok = () => { UI.toast(msg || '복사했어요: ' + t); Sound.play('pop'); };
  try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t).then(ok, fallback); return; } } catch (e) { }
  fallback();
  function fallback() {
    const a = el('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.top = '0'; a.style.opacity = '0'; document.body.appendChild(a);
    a.select(); try { a.setSelectionRange(0, t.length); } catch (e) { }
    let done = false; try { done = document.execCommand('copy'); } catch (e) { }
    a.remove(); if (done) ok(); else UI.toast(msg ? '자동 복사가 안 돼요. 코드를 길게 눌러 복사해 주세요' : '코드: ' + t, 3000);
  }
}
async function onlineHost() {
  mount(`<div class="screen lobby">${head('온라인 방', { back: scrTogether })}<div class="connecting">${img('1f310', 'spin')}<p id="net-st">중계 서버에 연결 중…</p></div></div>`);
  let mq = null;
  try { mq = await NET.connectAny(); } catch (e) { }
  if (!$('.lobby')) { mq && mq.close(); return; }
  if (!mq) { netFailed('중계 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', onlineHost); return; }
  const host = new NetHost(mq, NET.newCode()); host.screen(); host.lobbyChanged();
}

/* ---------- 참가자 ---------- */
class NetClient {
  constructor(mq, code, cid) {
    this.code = code; this.base = NET.base(code); this.cid = cid;
    this.seq = 0; this.v = null; this.gid = null; this.alive = true; this.last = Date.now(); this.lastTick = Date.now(); this.joined = false; this.searching = false;
    this.ui = { me: 0, prev: new Map(), local: {}, send: a => this.send({ t: 'act', a }), rerender: () => this.draw(null), onUi: (n, t) => { const G = GAMES[this.gid]; if (G && G.onUi) G.onUi(n, t, this.ui, this.v); } };
    this.attach(mq);
    this.timer = setInterval(() => this.tick(), 2000);
  }
  attach(mq) {
    this.mq = mq; const me = this.base + '/c/' + this.cid;
    mq.handlers = [(t, m) => { if (t === me) this.onMsg(m); }];
    mq.sub(me);
    mq.onstate = null; mq.onup = () => this.join();
  }
  tick() {
    if (!this.alive) return;
    const now = Date.now(), gap = now - this.lastTick; this.lastTick = now;
    if (gap > 8000) { this.last = now; this.mq.check(); this.join(); return; }   // 내 앱이 멈췄다가 돌아옴
    this.send({ t: 'ping' });
    if (!this.joined) return;
    const quiet = now - this.last;
    this.waiting(quiet > 9000);
    if (quiet > 22000 && !this.searching) this.research();
    if (quiet > 150000) this.lost('방장과 연결이 끊겼어요');
  }
  // 방장이 다른 서버로 옮겼거나 내 연결이 이상하면, 모든 서버에서 방을 다시 찾아 갈아탄다
  async research() {
    this.searching = true;
    const r = await findRoom(this.code, this.cid, { alive: () => this.alive, wait: 60000 });
    this.searching = false;
    if (!r.mq) return;
    if (!this.alive || Date.now() - this.last < 4000) { r.mq.close(); return; }
    const old = this.mq; this.attach(r.mq); old.close(); this.onMsg(r.first);
  }
  waiting(on) {
    let w = $('#net-wait');
    if (on && !w && this.alive) { w = el('div', 'net-wait', `${img('1f4e1')}<span>방장과 연결을 다시 잇는 중…</span>`); w.id = 'net-wait'; document.body.appendChild(w); }
    else if (!on && w) w.remove();
  }
  send(o) { o.cid = this.cid; this.mq.pub(this.base + '/h', o); }
  join() { this.send({ t: 'join', name: Save.d.name, av: Save.d.av }); }
  kill() { }
  onMsg(m) {
    if (!this.alive || !m) return;
    this.last = Date.now(); this.waiting(false);
    if (m.t === 'lobby') {
      this.joined = true; this.lobby = m;
      if (m.idle && this.inGame) { this.inGame = false; if (CUR === this) CUR = null; }
      if (!this.inGame) this.drawLobby();
    }
    else if (m.t === 'who') { this.join(); }
    else if (m.t === 'busy') { this.fail('이미 게임이 진행 중이에요. 끝난 뒤에 다시 들어와 주세요.'); }
    else if (m.t === 'full') { this.fail('방이 가득 찼어요.'); }
    else if (m.t === 'closed') { this.lost('방장이 방을 닫았어요'); }
    else if (m.t === 'start') {
      this.joined = true;
      if (m.re && this.inGame && this.gid === m.gid && this.seat === m.seat && $('#table')) return;   // 이미 그 판을 보고 있음
      this.inGame = true; this.gid = m.gid; this.seat = m.seat; this.seq = 0; this.ui.prev = new Map(); this.ui.local = {}; CUR = this;
      tableShell(m.gid, `${GAMES[m.gid].name} · 온라인`, () => this.leave(true), `<span class="pill code">${this.code}</span>`);
    } else if (m.t === 'v') {
      if (!this.inGame || m.seq <= this.seq) return; this.seq = m.seq; this.v = m.v; this.draw(m.ev || []);
    } else if (m.t === 'end') {
      this.inGame = false; if (CUR === this) CUR = null;
      const players = m.names; if (m.res) showPlaces(this.gid, m.res, players, m.seat).then(() => { if (this.alive && !this.inGame) this.drawLobby(); }); else this.drawLobby();
    }
  }
  draw(ev) { if (!this.v || !$('#table')) return; drawTable(GAMES[this.gid], this.v, this.ui, ev); }
  drawLobby() {
    const L = this.lobby; if (!L) return;
    mount(`<div class="screen lobby guest">${head('온라인 방', { back: () => this.leave() })}
      <div class="code-box"><small>방 코드</small><b>${this.code}</b></div>
      <div class="field"><label>참가자</label><ul class="lb-list">${L.list.map(p => `<li>${img(p.av)}<span>${esc(p.name)}</span><i class="tag ${p.kind}">${{ host: '방장', net: '온라인', ai: 'AI' }[p.kind]}</i></li>`).join('')}</ul></div>
      <div class="wait-box">${img(GAMES[L.gid].icon)}<p><b>${GAMES[L.gid].name}</b><br>방장이 시작하기를 기다리는 중…</p></div>
      <div class="st-foot"><button class="btn white" id="rl">규칙 보기</button></div></div>`);
    setBack(() => this.leave()); $('#rl').onclick = () => rulesModal(L.gid);
  }
  async leave(inGame) {
    const v = await UI.modal({ icon: '1f6aa', title: '방에서 나갈까요?', html: inGame ? '<p>내 자리는 AI가 이어서 해요.</p>' : '', buttons: [{ label: '취소', v: false, cls: 'white' }, { label: '나가기', v: true, cls: 'pink' }], dismiss: false });
    if (!v) return; this.send({ t: 'leave' }); this.close(); scrTogether();
  }
  close() { this.alive = false; clearInterval(this.timer); this.waiting(false); if (CUR === this) CUR = null; const mq = this.mq; setTimeout(() => mq.close(), 300); }
  fail(msg) { if (!this.alive) return; this.close(); UI.modal({ icon: '1f6ab', title: '들어갈 수 없어요', html: `<p>${msg}</p>`, buttons: [{ label: '확인', v: true, cls: 'yellow' }] }).then(scrTogether); }
  lost(msg) { if (!this.alive) return; this.close(); UI.modal({ icon: '1f50c', title: '연결 종료', html: `<p>${msg}</p>`, buttons: [{ label: '확인', v: true, cls: 'yellow' }] }).then(scrTogether); }
}
function netFailed(msg, retry) {
  const st = $('#net-st'); if (!st) return;
  st.textContent = msg;
  const b = el('button', 'btn yellow', '다시 시도'); b.style.marginTop = '14px';
  b.onclick = () => { Sound.play('click'); retry(); };
  st.after(b);
}
function inviteLink(code) { return (location.protocol === 'https:' ? location.origin + location.pathname : INVITE_BASE) + '?join=' + code; }
async function shareInvite(code) {
  const url = inviteLink(code), text = `카드 파티! 같이 하자 🃏 방 코드 ${code}`;
  if (navigator.share) {
    try { await navigator.share({ title: '카드 파티!', text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyText(`${text}\n${url}`, '초대 링크를 복사했어요. 카톡 등에 붙여 넣어 보내세요');
}
async function onlineJoin(preset) {
  const code = typeof preset === 'string' ? preset : await UI.modal({
    icon: '1f6aa', title: '온라인 방 참가', html: '<p>친구에게 받은 5자리 방 코드를 입력하세요.</p><input id="jc" class="code-in" maxlength="5" autocomplete="off" autocapitalize="characters" placeholder="ABCDE">', dismiss: false,
    buttons: [{ label: '취소', v: null, cls: 'gray' }, { label: '참가', v: w => $('#jc', w).value.trim().toUpperCase(), cls: 'yellow' }],
    onOpen: w => setTimeout(() => $('#jc', w).focus(), 50),
  });
  if (!code) return;
  if (!/^[A-Z0-9]{5}$/.test(code)) { UI.toast('코드는 영문·숫자 5자리예요'); return onlineJoin(); }
  mount(`<div class="screen lobby">${head('온라인 방', { back: scrTogether })}<div class="connecting">${img('1f310', 'spin')}<p id="net-st">방 ${code}을(를) 찾는 중…</p></div></div>`);
  const scr = $('.screen.lobby'), cid = 'u' + RNG.u32().toString(36) + RNG.u32().toString(36);
  const r = await findRoom(code, cid, { status: netStatus, alive: () => scr.isConnected });
  if (!scr.isConnected) { r.mq && r.mq.close(); return; }
  if (r.mq) { const c = new NetClient(r.mq, code, cid); c.onMsg(r.first); return; }
  const retry = () => onlineJoin(code);
  if (r.netFail) netFailed('중계 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', retry);
  else if (r.info && Date.now() - r.info.ts < ROOM_FRESH) netFailed('방장이 응답하지 않아요. 방장에게 카드 파티 화면으로 돌아와 달라고 한 뒤 다시 시도해 주세요.', retry);
  else netFailed('방을 찾지 못했어요. 코드를 확인하거나, 방장이 방을 열어 두었는지 확인해 주세요.', retry);
}
