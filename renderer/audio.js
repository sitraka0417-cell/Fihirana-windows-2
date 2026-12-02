'use strict';
/** Player audio (eo amin'ny dock) + pejy « Audio » (fampidinana isaky ny sokajy). */
const fmtT = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
};
const fmtB = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' Go' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : Math.max(0, Math.round(n / 1024)) + ' Ko');

const AudioMgr = {
  el: null,
  ui: {},
  dk: '',
  label: '',
  info: null,
  status: 'none', // none | missing | downloading | ready | offline | error
  msg: '',
  prog: 0,
  autoPlay: false,
  seeking: false,

  build() {
    const U = this.ui;
    this.el = document.createElement('audio');
    this.el.preload = 'metadata';
    U.btn = h('button', { class: 'btn ap-btn', onclick: () => this.toggle() }, '▶');
    U.seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, class: 'ap-seek', disabled: true });
    U.time = h('span', { class: 'ap-time' }, '0:00');
    U.msg = h('div', { class: 'ap-msg' });
    U.tag = h('small', {}, '');
    U.root = h('div', { class: 'aplayer off' }, h('div', { class: 'dock-h' }, '🔊 Audio', U.tag), h('div', { class: 'row ap-row' }, U.btn, U.seek, U.time), U.msg);
    U.seek.addEventListener('input', () => {
      this.seeking = true;
      if (this.status === 'ready' && this.el.duration) {
        this.el.currentTime = (U.seek.value / 1000) * this.el.duration;
        U.time.textContent = fmtT(this.el.currentTime) + ' / ' + fmtT(this.el.duration);
      }
    });
    U.seek.addEventListener('change', () => { this.seeking = false; });
    for (const ev of ['timeupdate', 'loadedmetadata', 'durationchange']) this.el.addEventListener(ev, () => this.tick());
    for (const ev of ['play', 'pause', 'ended']) this.el.addEventListener(ev, () => this.draw());
    api.audio.onEvent((m) => this.onEvent(m));
    this.draw();
    return U.root;
  },

  groupOfTr(t) {
    const c = String((t && t.code) || '').toUpperCase();
    if (c === 'MG65' || c === 'KJV' || c === 'LSG') return c;
    const l = String((t && t.lang) || '').toLowerCase();
    if (/^MG/.test(c) || l === 'mg') return 'MG65';
    if (/KJV/.test(c) || l === 'en') return 'KJV';
    if (/^LS/.test(c) || /^FR/.test(c) || l === 'fr') return 'LSG';
    return null;
  },
  setHymn(x) {
    if (!x || Hymns.isCustom(x.lang)) return this.setTarget(null);
    return this.setTarget({ type: 'h', group: String(x.lang).toUpperCase(), number: x.num }, 'Fihirana ' + x.num);
  },
  setBible(tr, book, chapter) {
    const t = App.trInfo(tr);
    const group = this.groupOfTr(t);
    const bidx = App.meta.books.findIndex((b) => b.book === book) + 1;
    if (!group || !bidx) return this.setTarget(null);
    return this.setTarget({ type: 'b', group, bidx, number: chapter }, App.bookName(tr, book) + ' ' + chapter + ' · ' + t.short);
  },

  stopEl() {
    if (!this.el) return;
    this.el.pause();
    this.el.removeAttribute('src');
    this.el.load();
  },
  async setTarget(desc, label) {
    const dk = desc ? JSON.stringify(desc) : '';
    if (dk === this.dk) return;
    this.dk = dk;
    this.label = label || '';
    this.autoPlay = false;
    this.stopEl();
    this.info = null;
    this.msg = '';
    if (!desc) { this.status = 'none'; this.draw(); return; }
    const info = await api.audio.resolve(desc);
    if (dk !== this.dk) return; // niova ny kendrena
    this.info = info;
    if (!info) this.status = 'none';
    else if (info.exists) this.setReady(info.url);
    else this.status = 'missing';
    this.draw();
  },
  setReady(url) {
    this.status = 'ready';
    this.info.exists = true;
    this.info.url = url;
    this.el.src = url;
  },

  play() {
    if (!this.info || !this.info.url) return;
    if (this.el.getAttribute('src') !== this.info.url) this.el.src = this.info.url;
    this.el.play().catch(() => { this.status = 'error'; this.msg = 'tsy afaka namaky ny rakitra'; this.draw(); });
  },
  async toggle() {
    if (!this.info) return;
    if (this.status === 'ready') { if (this.el.paused) this.play(); else this.el.pause(); return; }
    if (this.status === 'downloading') return;
    if (!(await api.audio.online())) { this.status = 'offline'; this.msg = 'Tsy misy fifandraisana internet'; this.draw(); return; }
    this.autoPlay = true;
    this.status = 'downloading';
    this.prog = 0;
    this.draw();
    await api.audio.download(this.info.key);
  },

  onEvent(m) {
    if (m.type === 'item' && this.info && m.key === this.info.key) {
      if (m.state === 'queued' || m.state === 'downloading') {
        this.status = 'downloading';
        this.prog = m.total ? m.done / m.total : 0;
      } else if (m.state === 'done') {
        this.setReady(m.url);
        if (this.autoPlay) { this.autoPlay = false; this.play(); }
      } else if (m.state === 'error') {
        this.status = m.offline ? 'offline' : 'error';
        this.msg = m.err || '';
        this.autoPlay = false;
      } else if (m.state === 'cancelled') {
        this.status = 'missing';
        this.autoPlay = false;
      }
      this.draw();
    }
    AudioPage.onEvent(m);
  },

  snap() {
    const e = this.el;
    return { status: this.status, label: this.label, t: e ? e.currentTime || 0 : 0, d: e && isFinite(e.duration) ? e.duration : 0, paused: e ? e.paused : true, prog: this.prog, msg: this.msg };
  },
  seekFrac(f) {
    if (this.status === 'ready' && this.el.duration && isFinite(f)) this.el.currentTime = Math.max(0, Math.min(1, f)) * this.el.duration;
  },
  skip(s) {
    if (this.status === 'ready' && this.el.duration) this.el.currentTime = Math.max(0, Math.min(this.el.duration, this.el.currentTime + s));
  },
  tick() {
    const U = this.ui;
    const now = Date.now();
    if (now - (this._rt || 0) > 450) { this._rt = now; Remote.schedule(); }
    if (!U.seek) return;
    if (this.status === 'downloading') {
      U.seek.value = this.prog * 1000;
      U.time.textContent = Math.round(this.prog * 100) + '%';
    } else if (this.status === 'ready') {
      const d = this.el.duration;
      const t = this.el.currentTime;
      if (!this.seeking) U.seek.value = d ? (t / d) * 1000 : 0;
      U.time.textContent = fmtT(t) + ' / ' + fmtT(d);
    } else {
      U.seek.value = 0;
      U.time.textContent = '0:00';
    }
  },
  draw() {
    const U = this.ui;
    if (!U.root) return;
    const st = this.status;
    const playing = st === 'ready' && !this.el.paused && !this.el.ended;
    U.tag.textContent = this.label;
    U.root.classList.toggle('off', st === 'none');
    U.seek.disabled = st !== 'ready';
    U.btn.disabled = st === 'none' || st === 'downloading';
    U.btn.textContent = st === 'ready' ? (playing ? '⏸' : '▶') : st === 'downloading' ? '…' : st === 'error' ? '↻' : st === 'none' ? '▶' : '⬇';
    Remote.schedule();
    U.msg.classList.toggle('err', st === 'offline' || st === 'error');
    U.msg.textContent =
      st === 'none' ? 'Tsy misy audio ho an\'ity.' :
      st === 'missing' ? 'Tsy mbola voadina · tsindrio ⬇ hampidina.' :
      st === 'downloading' ? 'Mampidina… ' + Math.round(this.prog * 100) + '%' :
      st === 'ready' ? 'Voadina ✓ azo henoina offline' :
      st === 'offline' ? 'Tsy misy fifandraisana internet' :
      'Tsy lasa : ' + this.msg + ' · tsindrio ↻';
    this.tick();
  }
};

// ---------------------------------------------------------------- pejy « Audio »
const AudioPage = {
  ui: null,
  timer: null,

  alive() { return App.view === 'audio' && this.ui && this.ui.body && document.body.contains(this.ui.body); },

  async render(m) {
    const U = (this.ui = {});
    U.status = h('span', { class: 'status', style: { margin: '0 6px' } });
    U.bPause = h('button', { class: 'btn small', onclick: async () => { await (this.q && this.q.paused ? api.audio.resume() : api.audio.pause()); } }, '⏸ Mijanona');
    U.bCancel = h('button', { class: 'btn small', onclick: () => api.audio.cancel() }, '✕ Foano ny lisitra');
    U.bRetry = h('button', { class: 'btn small', onclick: async () => { const n = await api.audio.retry(); toast(n + ' averina'); } }, '↻ Averina ny tsy lasa');
    U.body = h('div', { class: 'settings' });
    m.append(h('div', { class: 'view' },
      h('div', { class: 'toolbar' }, h('b', {}, 'Audio'), h('span', { class: 'grow' }), U.status, U.bPause, U.bCancel, U.bRetry,
        h('button', { class: 'btn small', onclick: () => api.audio.openDir() }, '📁 Sokafy ny dossier')),
      U.body));
    await this.refresh();
  },

  async refresh() {
    if (!this.alive()) return;
    const s = await api.audio.stats();
    if (!this.alive()) return;
    this.q = s.queue;
    this.drawQueue(s.queue);
    this.drawBody(s);
  },
  refreshSoon() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 1200);
  },

  drawQueue(q) {
    const U = this.ui;
    if (!this.alive()) return;
    this.q = q;
    const busy = q.active + q.pending > 0;
    U.status.textContent = busy
      ? 'Mampidina : ' + q.active + ' mandeha · ' + q.pending + ' miandry' + (q.bad ? ' · ' + q.bad + ' tsy lasa' : '') + (q.paused ? ' · (mijanona)' : '')
      : q.bad ? q.bad + ' tsy lasa' : 'Tsy misy fampidinana.';
    U.bPause.textContent = q.paused ? '▶ Tohizo' : '⏸ Mijanona';
    U.bPause.disabled = !busy;
    U.bCancel.disabled = !busy;
    U.bRetry.style.display = q.bad ? '' : 'none';
    U.bRetry.textContent = '↻ Averina ny tsy lasa (' + q.bad + ')';
  },

  async download(c, id, label) {
    if (c.done === 0 && c.total >= 100 && !confirm('Mety ho Go maro ny fampidinana « ' + label + ' » (' + c.total + ' rakitra). Hotohizana ve?')) return;
    await api.audio.downloadCat(id);
    toast('Nanomboka ny fampidinana : ' + label);
    this.refreshSoon();
  },
  async remove(id, label) {
    if (!confirm('Hofafana ny audio rehetra voadina ao amin\'ny « ' + label + ' » ?')) return;
    const n = await api.audio.deleteCat(id);
    toast(n + ' rakitra voafafa');
    this.refresh();
  },

  card(c) {
    const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
    const est = c.done > 0 ? (c.bytes / c.done) * c.total : 0;
    const full = c.done >= c.total;
    const btns = [h('button', { class: 'btn primary', disabled: full, onclick: () => this.download(c, c.id, c.label) }, full ? '✓ Vita' : '⬇ Alaivo daholo')];
    if (c.ot && c.nt) {
      btns.push(
        h('button', { class: 'btn small', disabled: c.ot.done >= c.ot.total, onclick: () => this.download({ done: c.ot.done, total: c.ot.total }, c.id + ':ot', c.label + ' · Testamenta Taloha') }, 'Testamenta Taloha (' + c.ot.done + '/' + c.ot.total + ')'),
        h('button', { class: 'btn small', disabled: c.nt.done >= c.nt.total, onclick: () => this.download({ done: c.nt.done, total: c.nt.total }, c.id + ':nt', c.label + ' · Testamenta Vaovao') }, 'Testamenta Vaovao (' + c.nt.done + '/' + c.nt.total + ')')
      );
    }
    btns.push(h('span', { class: 'grow' }), h('button', { class: 'btn small', disabled: c.done === 0, onclick: () => this.remove(c.id, c.label) }, '🗑 Fafana'));
    return h('div', { class: 'card acard' },
      h('h3', {}, c.label),
      h('div', { class: 'asub' }, c.done + ' / ' + c.total + ' voadina · ' + fmtB(c.bytes) + (est && !full ? ' · fitambaran\'ny habe ≈ ' + fmtB(est) : '')),
      h('div', { class: 'abar' }, h('i', { style: { width: pct + '%' } })),
      h('div', { class: 'row' }, btns));
  },

  drawBody(s) {
    const B = this.ui.body;
    B.textContent = '';
    if (!s.linked) {
      B.append(h('div', { class: 'card' }, h('h3', {}, 'Tsy hita ny rohy audio'), h('div', { class: 'asub' }, 'Ampidiro ao amin\'ny dossier « data » ny rakitra liens_baiboly_audio.csv sy liens_fihirana_audio.csv, avy eo averina atsangana ny application.')));
      return;
    }
    for (const c of s.cats) B.append(this.card(c));
    B.append(h('div', { class: 'card' }, h('h3', {}, 'Fanamarihana'),
      h('div', { class: 'asub', style: { lineHeight: 1.6 } },
        'Ny audio dia voatahiry ao amin\'ny: ' + s.dir + '. Rehefa voadina dia azo henoina offline. Azonao adika ao ireo audio efa voadinao tamin\'ny script (rafitra mitovy: Baiboly/MG65/…, Fihirana/MG/…). ',
        'Ao amin\'ny Baiboly sy Fihirana, ny player eo amin\'ny sisiny havanana (eo ambanin\'ny projection) no mampiasa azy ireo ; Ctrl + Space = lalao/pause.')));
  },

  onEvent(m) {
    if (!this.alive()) return;
    if (m.type === 'queue') {
      this.drawQueue({ ...(this.q || {}), ...m });
      if (m.idle) this.refresh();
    } else if (m.type === 'item' && (m.state === 'done' || m.state === 'error' || m.state === 'cancelled')) {
      this.refreshSoon();
    }
  }
};
