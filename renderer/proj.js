'use strict';
// Contrôleur de projection (cantiques, Baiboly, tetikasa) + panneau « Projection » à droite.
const Proj = {
  mode: 'blank', // 'hymn' | 'bible' | 'text' | 'blank'
  black: false,
  hymn: null, // { lang, num, title, pages:[{kind,text,label}], idx, showRef, refIdx }
  bible: { active: false, cur: null }, // cur = { tr, book, chapter, verse, text, rtl }
  text: null, // { project, page: {...} }
  prev: null, // racine de l'aperçu
  els: {},

  // ---------- scène courante ----------
  scene() {
    const S = App.S.settings;
    if (this.black || this.mode === 'blank') return { kind: 'blank' };
    if (this.mode === 'hymn' && this.hymn) {
      const H = this.hymn;
      if (H.idx < 0 && !H.showRef) return { kind: 'hymntitle', num: H.num, title: H.title, author: H.author, key: H.key, style: S.style.hymn, scale: S.scale.hymn, bg: Bg.resolve(S.bg.hymn) };
      const p = H.showRef && H.refIdx >= 0 ? H.pages[H.refIdx] : H.pages[H.idx];
      if (!p) return { kind: 'blank' };
      return { kind: 'hymn', head: H.num + ' · ' + H.title, label: p.kind === 'r' ? 'R' : p.label, isRefrain: p.kind === 'r', text: p.text, style: S.style.hymn, scale: S.scale.hymn, bg: Bg.resolve(S.bg.hymn) };
    }
    if (this.mode === 'bible') {
      const c = this.bible.cur;
      if (!c || !this.bible.active) return { kind: 'blank' };
      const ref = App.bookName(c.tr, c.book) + ' ' + c.chapter + ':' + c.verse + ' · ' + App.trInfo(c.tr).short;
      return { kind: 'bible', ref, text: c.text, rtl: !!c.rtl, style: S.style.bible, scale: S.scale.bible, bg: Bg.resolve(S.bg.bible) };
    }
    if (this.mode === 'text' && this.text) {
      const p = this.text.page;
      return { kind: 'text', title: p.title, sub: p.sub, html: p.html, titleColor: p.titleColor, subColor: p.subColor, align: p.align, style: S.style.text, scale: S.scale.text, bg: Bg.resolve(S.bg.text) };
    }
    return { kind: 'blank' };
  },
  refresh() {
    const s = this.scene();
    if (this.prev) Scene.render(this.prev, s);
    api.proj.scene(s);
    this.updateDock();
    Remote.schedule();
  },

  // ---------- cantiques ----------
  startHymn(info) {
    // idx = -1 : écran-titre (numéro, titre, auteur, tonalité) ; → / ↓ passe à l'andininy 1
    this.hymn = { lang: info.lang, num: info.num, title: info.title, author: info.author || '', key: info.key || '', pages: info.pages, idx: -1, showRef: false, refIdx: -1 };
    this.mode = 'hymn';
    this.black = false;
    this.refresh();
  },
  hymnActive(lang, num) {
    return this.mode === 'hymn' && this.hymn && (lang == null || (this.hymn.lang === lang && this.hymn.num === num));
  },
  hymnGo(i) {
    const H = this.hymn;
    if (!H) return;
    H.idx = Math.max(0, Math.min(H.pages.length - 1, i));
    H.showRef = false;
    this.refresh();
  },
  /** true : andininy no miseho, misy refrain ny hira, ary tsy muaraka amin'ny refrain ny pejy manaraka (« tsy adino ny R »). */
  needRefrain() {
    const H = this.hymn;
    if (this.mode !== 'hymn' || !H || H.showRef || H.idx < 0) return false;
    const p = H.pages[H.idx];
    if (!p || p.kind !== 'v' || !H.pages.some((x) => x.kind === 'r')) return false;
    const nx = H.pages[H.idx + 1];
    return !(nx && nx.kind === 'r');
  },
  hymnStep(d) {
    const H = this.hymn;
    if (!H) return;
    if (H.showRef) {
      if (d < 0) { H.showRef = false; this.refresh(); return; }
      let i = H.idx + 1;
      while (i < H.pages.length && H.pages[i].kind === 'r') i++;
      if (i >= H.pages.length) return; // farany : mijanona ny refrain
      H.showRef = false;
      H.idx = i;
      this.refresh();
      return;
    }
    if (d > 0 && App.S.settings.autoRefrain && this.needRefrain()) { this.hymnR(); return; }
    H.idx = Math.max(-1, Math.min(H.pages.length - 1, H.idx + d));
    this.refresh();
  },
  hymnR() {
    const H = this.hymn;
    if (!H || !H.pages.some((p) => p.kind === 'r')) return;
    if (!H.showRef) {
      const cur = Math.max(0, H.idx);
      let pick = -1;
      if (H.pages[cur].kind === 'r') pick = cur;
      else if (cur + 1 < H.pages.length && H.pages[cur + 1].kind === 'r') pick = cur + 1;
      if (pick < 0) for (let i = cur; i >= 0; i--) if (H.pages[i].kind === 'r') { pick = i; break; }
      if (pick < 0) for (let i = cur; i < H.pages.length; i++) if (H.pages[i].kind === 'r') { pick = i; break; }
      H.refIdx = pick;
      H.showRef = true;
    } else {
      H.showRef = false;
      for (let i = H.idx + 1; i < H.pages.length; i++) if (H.pages[i].kind !== 'r') { H.idx = i; break; }
    }
    this.refresh();
  },
  /** Met à jour les pages d'un cantique en cours de projection (après modification). */
  hymnReplacePages(lang, num, title, pages) {
    const H = this.hymn;
    if (!H || H.lang !== lang || H.num !== num) return;
    H.title = title;
    H.pages = pages;
    H.idx = Math.min(H.idx, pages.length - 1);
    H.showRef = false;
    this.refresh();
  },

  // ---------- Baiboly ----------
  bibleActive() {
    return this.mode === 'bible' && this.bible.active;
  },
  bibleOn() {
    this.mode = 'bible';
    this.bible.active = true;
    this.black = false;
    this.refresh();
  },
  bibleOff() {
    this.bible.active = false;
    this.bible.cur = null;
    if (this.mode === 'bible') this.mode = 'blank';
    this.refresh();
  },
  bibleShow(cur) {
    this.bible.cur = cur;
    this.bible.active = true;
    this.mode = 'bible';
    this.black = false;
    this.pushHistory(cur);
    this.refresh();
  },
  pushHistory(c) {
    const H = App.S.history;
    const key = c.tr + ':' + c.book + ':' + c.chapter + ':' + c.verse;
    if (H.length && H[0].key === key) return;
    const i = H.findIndex((x) => x.key === key);
    if (i >= 0) H.splice(i, 1);
    H.unshift({ key, tr: c.tr, book: c.book, chapter: c.chapter, verse: c.verse });
    if (H.length > 40) H.length = 40;
    App.save();
  },

  // ---------- tetikasa ----------
  startText(project, page) {
    this.text = { project, page };
    this.mode = 'text';
    this.black = false;
    this.refresh();
  },
  textActive() {
    return this.mode === 'text' && !!this.text;
  },
  textUpdate(page) {
    if (this.mode === 'text' && this.text) {
      this.text.page = page;
      this.refresh();
    }
  },

  // ---------- commun ----------
  stop() {
    this.mode = 'blank';
    this.hymn = null;
    this.text = null;
    this.bible.active = false;
    this.bible.cur = null;
    this.refresh();
  },
  toggleBlack() {
    this.black = !this.black;
    this.refresh();
  },
  scaleKey() {
    return this.mode === 'hymn' ? 'hymn' : this.mode === 'bible' ? 'bible' : this.mode === 'text' ? 'text' : (this._lastKey || 'hymn');
  },
  bump(delta) {
    const k = this.scaleKey();
    this._lastKey = k;
    const sc = App.S.settings.scale;
    sc[k] = Math.max(40, Math.min(260, Math.round((sc[k] || 100) + delta)));
    App.save();
    this.refresh();
  },
  status() {
    if (this.black) return 'Ecran logo';
    if (this.mode === 'hymn' && this.hymn) {
      const H = this.hymn;
      return 'Fihirana ' + H.num + ' · ' + (H.showRef ? 'Isan\'andininy' : H.idx < 0 ? 'Lohateny' : (H.idx + 1) + '/' + H.pages.length);
    }
    if (this.mode === 'bible') {
      const c = this.bible.cur;
      return c ? 'Baiboly · ' + App.bookName(c.tr, c.book) + ' ' + c.chapter + ':' + c.verse : 'Baiboly · safidio ny andininy';
    }
    if (this.mode === 'text' && this.text) return 'Tetikasa · ' + this.text.project.name;
    return 'Tsy misy projection';
  },

  // ---------- écran de projection ----------
  async openScreen() {
    const ds = await api.proj.displays();
    App.displays = ds;
    let id = App.S.settings.display;
    if (id === 'auto') {
      const other = ds.find((d) => !d.primary);
      id = other ? other.id : 'window';
    }
    await api.proj.open(id);
    this.refresh();
  },
  async closeScreen() {
    await api.proj.close();
  },

  // ---------- panneau ----------
  buildDock(root) {
    const E = this.els;
    E.live = h('span', { class: 'live' }, 'ÉCRAN OFF');
    E.inner = h('div', { class: 'inner' });
    const box = h('div', { class: 'preview' }, E.live, E.inner);
    this.prev = E.inner;
    E.status = h('div', { class: 'status' });
    E.bPrev = h('button', { class: 'btn', title: 'Teo aloha  ( < )', onclick: () => this.step(-1) }, '◀');
    E.bNext = h('button', { class: 'btn', title: 'Manaraka  ( > )', onclick: () => this.step(1) }, '▶');
    E.bR = h('button', { class: 'btn', title: 'Isan\'andininy  ( R )', onclick: () => this.hymnR() }, 'R');
    E.bAuto = h('button', { class: 'btn small', title: 'Refrain ho azy aorian\'ny andininy rehetra', onclick: () => { App.S.settings.autoRefrain = !App.S.settings.autoRefrain; App.save(); this.updateDock(); Remote.schedule(); } }, 'R auto');
    E.bStop = h('button', { class: 'btn grow', onclick: () => this.stop() }, '■ Fanajanona ny projection');
    E.bBlack = h('button', { class: 'btn', title: 'Ecran logo  ( B )', onclick: () => this.toggleBlack() }, '◼ Logo');
    E.size = h('span', { class: 'grow', style: { textAlign: 'center' } }, '100%');
    E.sel = h('select', { class: 'select grow', onchange: () => { App.S.settings.display = E.sel.value === 'auto' || E.sel.value === 'window' ? E.sel.value : Number(E.sel.value); App.save(); } });
    E.bScreen = h('button', { class: 'btn primary', onclick: () => this.toggleScreen() }, 'Sokafy ny ecran');
    E.hist = h('div', { class: 'hist' });
    root.append(
      h('div', { class: 'dock-h' }, 'Projection', h('small', {}, 'Aperçu')),
      box,
      E.status,
      AudioMgr.build(),
      h('div', { class: 'row' }, E.bPrev, E.bNext, E.bR, E.bAuto, h('span', { class: 'grow' }), E.bBlack),
      h('div', { class: 'row' }, E.bStop),
      h('div', { class: 'row' }, h('span', { style: { color: 'var(--mut)' } }, 'Haben\'ny soratra'), h('span', { class: 'grow' }),
        h('button', { class: 'btn small', title: 'Ctrl + -', onclick: () => this.bump(-10) }, 'A−'), E.size,
        h('button', { class: 'btn small', title: 'Ctrl + +', onclick: () => this.bump(10) }, 'A+')),
      h('div', { class: 'row' }, E.sel, E.bScreen),
      h('div', { class: 'dock-h', style: { marginTop: '6px' } }, 'Vao avy naseho', h('small', {}, 'andininy')),
      E.hist
    );
    scaleStage(box, E.inner);
    api.proj.onState((v) => { App.projOpen = !!v; this.updateDock(); });
    this.updateDock();
    this.refreshDisplays();
  },
  async toggleScreen() {
    if (App.projOpen) await this.closeScreen();
    else await this.openScreen();
  },
  step(d) {
    if (this.mode === 'hymn') this.hymnStep(d);
    else if (this.mode === 'text') Projects.step(d);
    else if (this.mode === 'bible' || App.view === 'bible') Bible.stepVerse(d);
  },
  async refreshDisplays() {
    const ds = await api.proj.displays();
    App.displays = ds;
    const E = this.els;
    const cur = String(App.S.settings.display);
    E.sel.textContent = '';
    E.sel.append(h('option', { value: 'auto' }, 'Écran: automatique (2e écran)'));
    for (const d of ds) E.sel.append(h('option', { value: String(d.id) }, d.label));
    E.sel.append(h('option', { value: 'window' }, 'Fenêtre (fitiliana)'));
    E.sel.value = cur;
    if (E.sel.value !== cur) E.sel.value = 'auto';
  },
  updateDock() {
    const E = this.els;
    if (!E.status) return;
    E.status.textContent = this.status();
    E.live.textContent = App.projOpen ? 'ÉCRAN ON' : 'ÉCRAN OFF';
    E.live.classList.toggle('on', App.projOpen);
    E.bScreen.textContent = App.projOpen ? 'Akatony ny ecran' : 'Sokafy ny ecran';
    E.bScreen.classList.toggle('primary', !App.projOpen);
    const k = this.scaleKey();
    E.size.textContent = ((App.S.settings.scale && App.S.settings.scale[k]) || 100) + '%';
    E.bBlack.classList.toggle('on', this.black);
    const hasR = this.mode === 'hymn' && this.hymn && this.hymn.pages.some((p) => p.kind === 'r');
    E.bR.disabled = !hasR;
    E.bR.classList.toggle('on', !!(hasR && this.hymn.showRef));
    E.bR.classList.toggle('pulse', this.needRefrain());
    E.bAuto.classList.toggle('on', !!App.S.settings.autoRefrain);
    E.bPrev.disabled = E.bNext.disabled = this.mode === 'blank';
    E.bStop.disabled = this.mode === 'blank';
    // historique
    E.hist.textContent = '';
    const H = App.S.history || [];
    if (!H.length) E.hist.append(h('div', { style: { color: 'var(--mut)', cursor: 'default' } }, 'Mbola tsy nisy.'));
    for (const x of H.slice(0, 12)) {
      E.hist.append(h('div', { onclick: () => Bible.projectRef(x) }, App.bookName(x.tr, x.book) + ' ' + x.chapter + ':' + x.verse + ' · ' + App.trInfo(x.tr).short));
    }
    if (App.view === 'bible' && Bible.els.btnProj) { Bible.syncProjectButton(); Bible.syncMarks(); }
    if (App.view === 'hymns' && Hymns.els.btnProj) Hymns.syncProjectButton();
  }
};
