'use strict';
/** Fanaraha-maso avy amin'ny finday : (1) sata alefa any amin'ny finday, (2) baiko avy amin'ny finday, (3) pejy « Finday » ao amin'ny menu. */
const Remote = {
  t: null,

  init() {
    api.remote.onCmd((c) => { this.handle(c).catch(() => {}); });
    api.remote.onQuery((q) => { this.query(q).then((d) => api.remote.reply(q.id, d)).catch(() => api.remote.reply(q.id, null)); });
  },

  schedule() {
    if (this.t || !App.S) return;
    this.t = setTimeout(() => { this.t = null; try { api.remote.state(this.snapshot()); } catch (e) { /* tsy ilaina */ } }, 120);
  },

  program() { return (App.S.program ||= []); },

  snapshot() {
    const S = Proj.scene();
    const slide = { kind: S.kind };
    if (S.kind === 'hymn') Object.assign(slide, { head: S.head, label: S.label, isRefrain: S.isRefrain, text: S.text });
    else if (S.kind === 'hymntitle') Object.assign(slide, { num: S.num, title: S.title, author: S.author, key: S.key });
    else if (S.kind === 'bible') Object.assign(slide, { ref: S.ref, text: S.text });
    else if (S.kind === 'text') Object.assign(slide, { title: S.title, sub: S.sub });
    const H = Proj.hymn;
    const hymn = Proj.mode === 'hymn' && H
      ? { lang: H.lang, num: H.num, idx: H.idx, n: H.pages.length, showRef: H.showRef, hasR: H.pages.some((p) => p.kind === 'r'), needR: Proj.needRefrain(), autoR: !!App.S.settings.autoRefrain }
      : null;
    const c = Proj.bible.cur;
    const k = Proj.scaleKey();
    return {
      mode: Proj.mode,
      black: Proj.black,
      open: !!App.projOpen,
      status: Proj.status(),
      size: (App.S.settings.scale && App.S.settings.scale[k]) || 100,
      autoR: !!App.S.settings.autoRefrain,
      slide,
      hymn,
      bible: Proj.mode === 'bible' && c ? { tr: c.tr, book: c.book, chapter: c.chapter, verse: c.verse } : null,
      audio: AudioMgr.snap(),
      program: this.program().map((x) => ({ label: x.label })),
      progIdx: App.S.progIdx == null ? -1 : App.S.progIdx
    };
  },

  async projectHymn(lang, num) {
    const x = (await Hymns.getList(lang)).find((y) => y.num === num);
    if (!x) return;
    const stz = await Hymns.getStanzas(lang, num);
    AudioMgr.setHymn(x);
    Proj.startHymn({ lang: x.lang, num: x.num, title: x.title, author: x.author, key: x.key, pages: Hymns.pagesOf(stz) });
    App.S.lastHymn = { lang: x.lang, num: x.num };
    App.save();
    if (App.view === 'hymns' && Hymns.els && Hymns.els.read) {
      try { await Hymns.openLangNum(lang, num); Hymns.syncProjectButton(); } catch (e) { /* tsy ilaina */ }
    }
  },
  async projectItem(it) {
    if (!it) return;
    if (it.k === 'h') await this.projectHymn(String(it.lang), Number(it.num));
    else if (it.k === 'b') await Bible.projectRef({ tr: Number(it.tr), book: Number(it.book), chapter: Number(it.ch), verse: Number(it.v) });
  },
  async goProgram(i) {
    const P = this.program();
    if (i < 0 || i >= P.length) return;
    App.S.progIdx = i;
    App.save();
    await this.projectItem(P[i]);
    this.schedule();
  },

  async handle(c) {
    const P = this.program();
    switch (c.t) {
      case 'step': Proj.step(c.d > 0 ? 1 : -1); break;
      case 'refrain': if (Proj.mode === 'hymn') Proj.hymnR(); break;
      case 'autoR': App.S.settings.autoRefrain = !!c.v; App.save(); Proj.updateDock(); this.schedule(); break;
      case 'black': Proj.toggleBlack(); break;
      case 'stop': Proj.stop(); break;
      case 'bump': Proj.bump(c.d > 0 ? 10 : -10); break;
      case 'screen': await Proj.toggleScreen(); break;
      case 'audio':
        if (c.a === 'toggle') AudioMgr.toggle();
        else if (c.a === 'seek') AudioMgr.seekFrac(Number(c.f));
        else if (c.a === 'skip') AudioMgr.skip(Number(c.s) || 0);
        break;
      case 'hymn': await this.projectHymn(String(c.lang), Number(c.num)); break;
      case 'verse': await Bible.projectRef({ tr: Number(c.tr), book: Number(c.book), chapter: Number(c.ch), verse: Number(c.v) }); break;
      case 'padd': {
        const it = c.item || {};
        const label = String(it.label || '').slice(0, 120);
        if (it.k === 'h') P.push({ k: 'h', lang: String(it.lang), num: Number(it.num), label });
        else if (it.k === 'b') P.push({ k: 'b', tr: Number(it.tr), book: Number(it.book), ch: Number(it.ch), v: Number(it.v), label });
        App.save();
        this.schedule();
        break;
      }
      case 'pdel':
        if (c.i >= 0 && c.i < P.length) {
          P.splice(c.i, 1);
          if (App.S.progIdx >= c.i) App.S.progIdx = Math.max(-1, App.S.progIdx - 1);
          App.save();
        }
        this.schedule();
        break;
      case 'pmove': {
        const j = c.i + (c.d > 0 ? 1 : -1);
        if (c.i >= 0 && c.i < P.length && j >= 0 && j < P.length) {
          [P[c.i], P[j]] = [P[j], P[c.i]];
          if (App.S.progIdx === c.i) App.S.progIdx = j; else if (App.S.progIdx === j) App.S.progIdx = c.i;
          App.save();
        }
        this.schedule();
        break;
      }
      case 'pgo': await this.goProgram(Number(c.i)); break;
      case 'pnext': await this.goProgram(Math.min(P.length - 1, (App.S.progIdx == null ? -1 : App.S.progIdx) + 1)); break;
      case 'pprev': await this.goProgram(Math.max(0, (App.S.progIdx == null ? 0 : App.S.progIdx) - 1)); break;
      case 'pclear': App.S.program = []; App.S.progIdx = -1; App.save(); this.schedule(); break;
      default: break;
    }
  },

  async query(q) {
    if (q.q === 'langs') return Hymns.langs().map((l) => ({ code: l.code, name: l.short || l.name }));
    if (q.q === 'hymns') {
      const list = await Hymns.getList(q.lang);
      const t = String(q.text || '').trim();
      let out;
      if (!t) out = list;
      else if (/^\d+$/.test(t)) out = list.filter((x) => String(x.num).startsWith(t));
      else {
        const n = norm(t);
        out = list.filter((x) => (x.tnorm || norm(x.title)).includes(n));
        if (out.length < 15 && n.length >= 3 && !Hymns.isCustom(q.lang)) {
          const have = new Set(out.map((x) => x.num));
          for (const hit of await api.db.lyricsSearch(q.lang, t)) {
            const x = list.find((y) => y.num === hit.num);
            if (x && !have.has(x.num)) { have.add(x.num); out.push({ ...x, snip: hit.snippet }); }
          }
        }
      }
      return out.slice(0, 120).map((x) => ({ num: x.num, title: x.title, snip: x.snip || '' }));
    }
    return null;
  }
};

// ---------------------------------------------------------------- pejy « Finday » (PC)
const RemotePage = {
  ui: null,
  timer: null,

  alive() { return App.view === 'remote' && this.ui && document.body.contains(this.ui.body); },

  async render(m) {
    const U = (this.ui = {});
    U.body = h('div', { class: 'settings' });
    m.append(h('div', { class: 'view' }, h('div', { class: 'toolbar' }, h('b', {}, 'Fanaraha-maso avy amin\'ny finday')), U.body));
    await this.refresh();
    clearInterval(this.timer);
    this.timer = setInterval(() => { if (this.alive()) this.refresh(); else clearInterval(this.timer); }, 4000);
  },

  async refresh() {
    if (!this.alive()) return;
    const s = await api.remote.info();
    if (!this.alive()) return;
    this.draw(s);
  },

  async copy(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = h('textarea', { style: { position: 'fixed', left: '-999px' } }, text);
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Voadika');
  },

  draw(s) {
    const B = this.ui.body;
    B.textContent = '';
    const on = h('label', { class: 'row', style: { gap: '10px' } },
      h('input', { type: 'checkbox', checked: s.enabled, onchange: async (e) => { this.draw(await api.remote.setEnabled(e.target.checked)); } }),
      h('b', {}, s.enabled ? (s.running ? 'Mandeha' : 'Tsy afaka nanomboka (port mihidy ?)') : 'Tsy mandeha'),
      h('span', { class: 'grow' }),
      h('span', { class: 'asub' }, s.clients + ' finday mifandray'));
    B.append(h('div', { class: 'card' }, h('h3', {}, 'Finday ho fanaraha-maso'), on));
    if (s.enabled && s.running) {
      const urls = s.urls.length ? s.urls : ['(tsy hita ny adiresy IP : jereo ny Wi-Fi)'];
      B.append(h('div', { class: 'card' },
        h('h3', {}, '1. Sokafy ao amin\'ny finday'),
        h('div', { class: 'asub', style: { marginBottom: '8px' } }, 'Ao amin\'ny Wi-Fi iray ihany ny PC sy ny finday (na ny PC mifandray amin\'ny hotspot an\'ny finday). Tsy mila internet.'),
        ...urls.map((u) => h('div', { class: 'row', style: { margin: '4px 0' } }, h('code', { style: { fontSize: '17px' } }, u), h('button', { class: 'btn small', onclick: () => this.copy(u) }, '⧉ Adika'))),
        s.qr ? h('div', { style: { marginTop: '10px' } }, h('img', { src: s.qr, style: { width: '200px', height: '200px', borderRadius: '12px', background: '#fff' } }), h('div', { class: 'asub' }, 'Scan-o ity QR ity : miditra ho azy (misy ny PIN).')) : null));
      B.append(h('div', { class: 'card' },
        h('h3', {}, '2. Kaody PIN'),
        h('div', { class: 'row' }, h('code', { style: { fontSize: '30px', letterSpacing: '8px' } }, s.pin),
          h('button', { class: 'btn small', onclick: async () => this.draw(await api.remote.newPin()) }, '↻ Avereno ny PIN')),
        h('div', { class: 'asub' }, 'Ny PIN no miaro amin\'ny olona hafa ao amin\'ny tambajotra. Rehefa mahita fanontaniana ny Pare-feu an\'ny Windows dia safidio « Réseau privé ».')));
    }
    B.append(h('div', { class: 'card' }, h('h3', {}, 'Inona no azo atao ?'),
      h('div', { class: 'asub', style: { lineHeight: 1.7 } },
        'Manaraka / teo aloha, R (refrain), logo, haben\'ny soratra, Sokafy/Akatony ny ecran · Hikaroka sy hanoratra hira na andininy ho projeter · Audio (lalao, pause, seekbar) · Fandaharana (lisitry ny hira sy andininy hohanaovina) · Hijery ny soratry ny slide miseho.')));
  }
};

Remote.init();
