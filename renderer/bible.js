'use strict';
const TR_COLORS = ['#0f766e', '#3949ab', '#b45309', '#be185d', '#15803d', '#6d28d9'];

const Bible = {
  els: {}, tr: 1, book: 400, chapter: 1, verses: [], sel: new Set(), menuOn: false, anchor: 0, lastSel: 0,
  cmp: false, cmpData: null, searchOn: false, searchRes: null, searchScope: 0,
  bookIdx: [], sugList: [], sugIdx: 0, chTimer: null,

  buildBookIndex() {
    const m = App.meta;
    const idx = [];
    for (const b of m.books) idx.push({ n: norm(b.abbr).replace(/ /g, ''), book: b.book });
    for (const t of m.trs) for (const [b, nm] of Object.entries(m.names[t.id] || {})) idx.push({ n: norm(nm).replace(/ /g, ''), book: Number(b) });
    this.bookIdx = idx;
  },
  matchBooks(q) {
    const seen = new Set();
    const out = [];
    const add = (e) => { if (!seen.has(e.book)) { seen.add(e.book); out.push(e.book); } };
    const own = Object.entries(App.meta.names[this.tr] || {}).map(([b, nm]) => ({ n: norm(nm).replace(/ /g, ''), book: Number(b) }));
    for (const e of own) if (e.n.startsWith(q)) add(e);
    for (const e of this.bookIdx) if (e.n.startsWith(q)) add(e);
    for (const e of own) if (e.n.includes(q)) add(e);
    for (const e of this.bookIdx) if (e.n.includes(q)) add(e);
    return out.slice(0, 8);
  },
  maxChapter(book) {
    const b = App.meta.books.find((x) => x.book === book);
    return b ? b.chapters : 1;
  },

  // ------------------------------------------------------------------ construction
  render(container) {
    const S = App.S;
    this.tr = S.bibleTr;
    this.book = S.lastBible.book;
    this.chapter = S.lastBible.chapter;
    this.sel = new Set();
    this.menuOn = false;
    this.searchOn = false;
    if (!this.bookIdx.length) this.buildBookIndex();
    const E = this.els = {};
    E.trs = h('div', { class: 'row' });
    E.btnProj = h('button', { class: 'btn', title: 'Mampiseho ny andininy voafidy eo amin\'ny projection', onclick: () => this.toggleProject() }, '▶ Projeter');
    E.btnCmp = h('button', { class: 'btn', onclick: () => this.toggleCompare() }, '⇄ Hampitaha');
    E.cmpRow = h('div', { class: 'row hidden', style: { padding: '6px 14px', borderBottom: '1px solid var(--line)' } });
    E.bookIn = h('input', { class: 'input pick-in', placeholder: 'Boky… (ohatra: ton)', autocomplete: 'off', title: 'Soraty ny anaran\'ny boky, ↑ ↓ hisafidy, Entrée hanamarina' });
    E.sug = h('div', { class: 'sug hidden' });
    E.chIn = h('input', { class: 'input pick-num', placeholder: 'Toko', inputmode: 'numeric', autocomplete: 'off' });
    E.vIn = h('input', { class: 'input pick-num', placeholder: 'Andininy', inputmode: 'numeric', autocomplete: 'off' });
    E.searchIn = h('input', { class: 'input', style: { width: '230px' }, placeholder: 'Hikaroka teny / andian-teny… (Entrée)' });
    E.books = h('div', { class: 'books' });
    E.chaps = h('div', { class: 'chap-strip' });
    E.verses = h('div', { class: 'verses' });
    E.bar = h('div', { class: 'actionbar hidden' });

    const tb1 = h('div', { class: 'toolbar' }, E.trs, h('span', { class: 'sep' }), E.btnProj, E.btnCmp);
    const tb2 = h('div', { class: 'toolbar' },
      h('div', { class: 'pickbar' }, E.bookIn, E.sug, h('span', { class: 'arrow' }, '›'), E.chIn, h('span', { class: 'arrow' }, '›'), E.vIn),
      h('span', { class: 'sep' }), E.searchIn);
    const reader = h('div', { class: 'reader' }, E.chaps, E.verses, E.bar);
    container.append(h('div', { class: 'view' }, tb1, tb2, E.cmpRow, h('div', { class: 'bible-body' }, E.books, reader)));

    this.drawTrs();
    this.buildBooks();
    this.bindPick();
    E.searchIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.doSearch(E.searchIn.value); });
    this.syncProjectButton();
    this.load();
  },

  drawTrs() {
    const E = this.els;
    E.trs.textContent = '';
    for (const t of App.meta.trs) {
      E.trs.append(h('button', { class: 'chip' + (t.id === this.tr ? ' on' : ''), title: t.name, onclick: () => this.setTr(t.id) }, t.short));
    }
    E.cmpRow.textContent = '';
    if (this.cmp) {
      E.cmpRow.append(h('span', { style: { color: 'var(--mut)' } }, 'Dikan-teny ampitahaina:'));
      for (const t of App.meta.trs) {
        const on = App.S.cmpTrs.includes(t.id);
        E.cmpRow.append(h('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => {
          const l = on ? App.S.cmpTrs.filter((x) => x !== t.id) : App.S.cmpTrs.concat([t.id]);
          if (!l.length) return;
          App.S.cmpTrs = l.sort((a, b) => a - b);
          App.save();
          this.drawTrs();
          this.reloadCompare();
        } }, t.short));
      }
    }
    E.cmpRow.classList.toggle('hidden', !this.cmp);
    E.btnCmp.classList.toggle('on', this.cmp);
  },

  buildBooks() {
    const E = this.els;
    E.books.textContent = '';
    const grp = (title, filter) => {
      E.books.append(h('h4', {}, title));
      for (const b of App.meta.books.filter(filter)) {
        E.books.append(h('div', { class: 'book', 'data-b': b.book, onclick: () => { E.bookIn.value = ''; this.load(b.book, 1); } },
          h('i', { style: { background: b.color } }), h('span', { class: 'bn' }, App.bookName(this.tr, b.book))));
      }
    };
    grp('Testamenta Taloha', (b) => b.book < 400);
    grp('Testamenta Vaovao', (b) => b.book >= 400);
  },

  // ------------------------------------------------------------------ navigation clavier (boky -> toko -> andininy)
  bindPick() {
    const E = this.els;
    const hideSug = () => { E.sug.classList.add('hidden'); this.sugList = []; };
    const showSug = () => {
      E.sug.textContent = '';
      this.sugList.forEach((b, i) => {
        E.sug.append(h('div', { class: i === this.sugIdx ? 'on' : '', onmousedown: (e) => { e.preventDefault(); this.chooseBook(b); } },
          h('b', {}, App.bookName(this.tr, b)), h('small', {}, b < 400 ? 'Testamenta Taloha' : 'Testamenta Vaovao')));
      });
      E.sug.classList.toggle('hidden', !this.sugList.length);
    };
    this.hideSug = hideSug;
    E.bookIn.addEventListener('input', () => {
      const q = norm(E.bookIn.value).replace(/ /g, '');
      this.sugList = q ? this.matchBooks(q) : [];
      this.sugIdx = 0;
      showSug();
    });
    E.bookIn.addEventListener('keydown', async (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (this.sugList.length) { this.sugIdx = (this.sugIdx + 1) % this.sugList.length; showSug(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (this.sugList.length) { this.sugIdx = (this.sugIdx - 1 + this.sugList.length) % this.sugList.length; showSug(); } }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (this.sugList.length) this.chooseBook(this.sugList[this.sugIdx]);
        else if (/\d/.test(E.bookIn.value)) this.goRef(E.bookIn.value);
      } else if (e.key === 'Escape') { hideSug(); }
    });
    E.bookIn.addEventListener('blur', () => setTimeout(hideSug, 120));
    E.chIn.addEventListener('input', () => {
      E.chIn.value = E.chIn.value.replace(/\D/g, '').slice(0, 3);
      clearTimeout(this.chTimer);
      this.chTimer = setTimeout(() => {
        const n = parseInt(E.chIn.value, 10);
        if (n >= 1 && n <= this.maxChapter(this.book) && n !== this.chapter) this.load(this.book, n);
      }, 260);
    });
    E.chIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const n = parseInt(E.chIn.value, 10); if (n >= 1 && n <= this.maxChapter(this.book) && n !== this.chapter) this.load(this.book, n).then(() => E.vIn.focus()); else E.vIn.focus(); }
      else if (e.key === 'Backspace' && !E.chIn.value) { E.bookIn.focus(); E.bookIn.select(); }
      else if (e.key === 'Escape') { E.bookIn.focus(); }
    });
    E.vIn.addEventListener('input', () => {
      E.vIn.value = E.vIn.value.replace(/\D/g, '').slice(0, 3);
      const n = parseInt(E.vIn.value, 10);
      if (n >= 1 && this.verses.some((v) => v.verse === n)) this.scrollTo(n, true);
    });
    E.vIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const n = parseInt(E.vIn.value, 10);
        if (n >= 1 && this.verses.some((v) => v.verse === n)) { this.selectVerse(n); E.vIn.select(); }
        else toast('Tsy misy io andininy io');
      } else if (e.key === 'Backspace' && !E.vIn.value) { E.chIn.focus(); E.chIn.select(); }
      else if (e.key === 'Escape') { E.bookIn.focus(); E.bookIn.select(); }
    });
  },
  chooseBook(b) {
    this.hideSug();
    this.els.bookIn.value = App.bookName(this.tr, b);
    this.load(b, 1).then(() => { this.els.chIn.focus(); this.els.chIn.select(); });
  },
  focusPick() {
    this.els.bookIn.focus();
    this.els.bookIn.select();
  },
  async goRef(text) {
    const r = await api.db.resolveRef(this.tr, text);
    if (!r) { toast('Tsy hita ilay toerana'); return; }
    await this.load(r.book, r.chapter, r.verse ? { select: r.verse } : {});
    if (r.verse) this.afterSel(r.verse);
  },

  // ------------------------------------------------------------------ chargement
  async load(book, chapter, opts) {
    opts = opts || {};
    if (book != null) this.book = book;
    if (chapter != null) this.chapter = chapter;
    this.chapter = Math.max(1, Math.min(this.maxChapter(this.book), this.chapter));
    App.S.lastBible = { book: this.book, chapter: this.chapter };
    App.save();
    this.verses = await api.db.chapter(this.tr, this.book, this.chapter);
    if (this.cmp) this.cmpData = await api.db.compare(App.S.cmpTrs, this.book, this.chapter);
    if (!opts.keepSel) { this.sel = new Set(opts.select ? [opts.select] : []); this.menuOn = this.sel.size > 0 && !Proj.bibleActive(); }
    if (opts.select) { this.anchor = opts.select; this.lastSel = opts.select; }
    this.searchOn = false;
    this.drawChapters();
    this.drawVerses();
    this.drawBar();
    this.syncInputs();
    if (opts.select) this.scrollTo(opts.select, true);
    else this.els.verses.scrollTop = 0;
  },
  async reloadCompare() {
    if (this.cmp) this.cmpData = await api.db.compare(App.S.cmpTrs, this.book, this.chapter);
    this.drawVerses();
  },
  syncInputs() {
    const E = this.els;
    $$('.book', E.books).forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.b) === this.book);
      const nm = $('.bn', b);
      if (nm) nm.textContent = App.bookName(this.tr, Number(b.dataset.b));
    });
    if (document.activeElement !== E.bookIn) E.bookIn.value = App.bookName(this.tr, this.book);
    if (document.activeElement !== E.chIn) E.chIn.value = String(this.chapter);
    const on = $('.book.on', E.books);
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  },
  drawChapters() {
    const E = this.els;
    E.chaps.textContent = '';
    const n = this.maxChapter(this.book);
    for (let i = 1; i <= n; i++) E.chaps.append(h('button', { class: 'cn' + (i === this.chapter ? ' on' : ''), onclick: () => this.load(this.book, i) }, i));
  },
  drawVerses() {
    const E = this.els;
    E.verses.textContent = '';
    const tr = App.trInfo(this.tr);
    if (!this.verses.length) {
      E.verses.append(h('div', { class: 'empty' }, 'Tsy misy andininy ao amin\'ity dikan-teny ity ho an\'ity toko ity.'));
      return;
    }
    const pc = Proj.bible.cur;
    for (const v of this.verses) {
      if (v.heading) E.verses.append(h('div', { class: 'vh' }, v.heading));
      const key = this.book + ':' + this.chapter + ':' + v.verse;
      const hi = App.S.highlights[key];
      const projected = Proj.bibleActive() && pc && pc.book === this.book && pc.chapter === this.chapter && pc.verse === v.verse && pc.tr === this.tr;
      let body;
      if (this.cmp && this.cmpData) {
        body = h('div', { class: 'vt cmp' }, App.S.cmpTrs.map((tid) => {
          const t = App.trInfo(tid);
          const txt = (this.cmpData[tid] || {})[v.verse];
          return h('div', { class: 'line', dir: t.rtl ? 'rtl' : 'ltr' }, h('span', { class: 'tag', style: { background: TR_COLORS[(tid - 1) % 6] } }, t.short), h('span', {}, txt || '—'));
        }));
      } else {
        body = h('div', { class: 'vt' }, v.text, v.note ? h('small', {}, v.note) : null);
      }
      const row = h('div', {
        class: 'vrow' + (this.sel.has(v.verse) ? ' sel' : '') + (projected ? ' proj' : ''),
        'data-v': v.verse,
        dir: this.cmp ? 'ltr' : (tr.rtl ? 'rtl' : 'ltr'),
        style: hi ? { background: COLORS[hi - 1] + '66' } : {},
        onclick: (e) => this.onVerse(v.verse, e)
      }, h('div', { class: 'vn' }, v.verse), body);
      E.verses.append(row);
    }
  },
  scrollTo(v, flash) {
    const row = $('.vrow[data-v="' + v + '"]', this.els.verses);
    if (!row) return;
    row.scrollIntoView({ block: 'center' });
    if (flash) { row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); }
  },
  syncMarks() {
    const pc = Proj.bible.cur;
    $$('.vrow', this.els.verses).forEach((r) => {
      const v = Number(r.dataset.v);
      r.classList.toggle('sel', this.sel.has(v));
      r.classList.toggle('proj', !!(Proj.bibleActive() && pc && pc.book === this.book && pc.chapter === this.chapter && pc.verse === v && pc.tr === this.tr));
    });
  },

  // ------------------------------------------------------------------ sélection / projection
  // Projection en cours : un simple clic projette l'andininy sans afficher le menu ; Ctrl+clic ouvre la sélection (menu),
  // ensuite un simple clic ajoute / retire un andininy. Quand tout est désélectionné, le menu disparaît.
  onVerse(v, e) {
    const proj = Proj.bibleActive();
    if (e.shiftKey && this.anchor && (this.menuOn || !proj)) {
      const a = Math.min(this.anchor, v);
      const b = Math.max(this.anchor, v);
      this.sel = new Set(this.verses.filter((x) => x.verse >= a && x.verse <= b).map((x) => x.verse));
      this.menuOn = true;
    } else if (e.ctrlKey || e.metaKey || this.menuOn || !proj) {
      if (this.sel.has(v)) this.sel.delete(v); else this.sel.add(v);
      this.anchor = v;
      this.menuOn = this.sel.size > 0;
    } else if (this.sel.size === 1 && this.sel.has(v)) {
      this.sel = new Set();
    } else {
      this.sel = new Set([v]);
      this.anchor = v;
    }
    this.afterSel(v);
  },
  clearSel() {
    this.sel = new Set();
    this.menuOn = false;
    this.syncMarks();
    this.drawBar();
  },
  selectVerse(v) {
    this.sel = new Set([v]);
    this.menuOn = !Proj.bibleActive();
    this.anchor = v;
    this.afterSel(v);
    this.scrollTo(v, false);
  },
  afterSel(v) {
    this.lastSel = v;
    this.syncMarks();
    this.drawBar();
    if (Proj.bibleActive() && this.sel.has(v)) this.projectVerse(v);
  },
  projectVerse(v) {
    const r = this.verses.find((x) => x.verse === v);
    if (!r) return;
    Proj.bibleShow({ tr: this.tr, book: this.book, chapter: this.chapter, verse: v, text: r.text, rtl: App.trInfo(this.tr).rtl });
    this.syncMarks();
  },
  toggleProject() {
    if (Proj.bibleActive()) {
      Proj.bibleOff();
    } else {
      Proj.bibleOn();
      this.menuOn = false;
      this.drawBar();
      if (this.lastSel && this.sel.has(this.lastSel)) this.projectVerse(this.lastSel);
    }
    this.syncProjectButton();
    this.syncMarks();
  },
  syncProjectButton() {
    const E = this.els;
    if (!E.btnProj) return;
    const on = Proj.bibleActive();
    E.btnProj.classList.toggle('on', on);
    E.btnProj.textContent = on ? '■ Projeter · mandeha' : '▶ Projeter';
  },
  stepVerse(d) {
    if (!this.verses.length) return;
    const cur = this.lastSel || 0;
    const nums = this.verses.map((x) => x.verse);
    let i = nums.indexOf(cur);
    if (i < 0) i = d > 0 ? -1 : nums.length;
    const j = i + d;
    if (j >= nums.length) {
      if (this.chapter < this.maxChapter(this.book)) this.load(this.book, this.chapter + 1, { select: 0 }).then(() => this.selectVerse(this.verses[0] && this.verses[0].verse));
      return;
    }
    if (j < 0) {
      if (this.chapter > 1) this.load(this.book, this.chapter - 1).then(() => { const last = this.verses[this.verses.length - 1]; if (last) this.selectVerse(last.verse); });
      return;
    }
    this.selectVerse(nums[j]);
  },
  async projectRef(x) {
    App.go('bible');
    if (x.tr !== this.tr) { this.tr = x.tr; App.S.bibleTr = x.tr; App.save(); this.drawTrs(); }
    await this.load(x.book, x.chapter, { select: x.verse });
    this.projectVerse(x.verse);
    this.menuOn = false;
    this.drawBar();
    this.syncProjectButton();
  },
  async setTr(id) {
    this.tr = id;
    App.S.bibleTr = id;
    App.save();
    this.drawTrs();
    await this.load(null, null, { keepSel: true });
    const c = Proj.bible.cur;
    if (Proj.bibleActive() && c) {
      const r = await api.db.verse(id, c.book, c.chapter, c.verse);
      if (r) Proj.bibleShow({ tr: id, book: c.book, chapter: c.chapter, verse: c.verse, text: r.text, rtl: App.trInfo(id).rtl });
      this.syncMarks();
    }
  },
  toggleCompare() {
    this.cmp = !this.cmp;
    this.drawTrs();
    this.load(null, null, { keepSel: true });
  },

  // ------------------------------------------------------------------ barre d'actions
  selList() {
    return this.verses.filter((v) => this.sel.has(v.verse));
  },
  drawBar() {
    const E = this.els;
    const list = this.selList();
    E.bar.textContent = '';
    if (!list.length || !this.menuOn) { E.bar.classList.add('hidden'); return; }
    E.bar.classList.remove('hidden');
    const nums = list.map((v) => v.verse);
    const keys = nums.map((n) => this.book + ':' + this.chapter + ':' + n);
    const allFav = keys.every((k) => App.S.favVerses.includes(k));
    E.bar.append(
      h('span', { class: 'ref' }, refLabel(App.bookName(this.tr, this.book), this.chapter, nums)),
      h('button', { class: 'btn', onclick: () => this.copy() }, '⧉ Adika'),
      h('span', { style: { color: 'var(--mut)', marginLeft: '6px' } }, 'Loko:'),
      ...COLORS.map((c, i) => h('span', { class: 'swatch', style: { background: c }, title: 'Lokoina', onclick: () => this.setColor(keys, i + 1) })),
      h('button', { class: 'btn small', onclick: () => this.setColor(keys, 0) }, '✕ Esory ny loko'),
      h('button', { class: 'btn' + (allFav ? ' on' : ''), onclick: () => this.toggleFav(keys) }, allFav ? '★ Tiana' : '☆ Tiana'),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn', onclick: () => this.clearSel() }, 'Foano')
    );
  },
  async copy() {
    const list = this.selList();
    const nums = list.map((v) => v.verse);
    const text = refLabel(App.bookName(this.tr, this.book), this.chapter, nums) + ' (' + App.trInfo(this.tr).short + ')\n' + list.map((v) => v.verse + '. ' + v.text).join('\n');
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = h('textarea', { style: { position: 'fixed', left: '-999px' } }, text);
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Voadika');
  },
  setColor(keys, c) {
    for (const k of keys) { if (c) App.S.highlights[k] = c; else delete App.S.highlights[k]; }
    App.save();
    this.drawVerses();
  },
  toggleFav(keys) {
    const F = App.S.favVerses;
    if (keys.every((k) => F.includes(k))) App.S.favVerses = F.filter((k) => !keys.includes(k));
    else for (const k of keys) if (!F.includes(k)) F.unshift(k);
    App.save();
    this.drawBar();
  },

  // ------------------------------------------------------------------ recherche
  async doSearch(q) {
    q = (q || '').trim();
    if (!q) return;
    if (/\d/.test(q)) {
      const r = await api.db.resolveRef(this.tr, q);
      if (r) { await this.load(r.book, r.chapter, r.verse ? { select: r.verse } : {}); if (r.verse) this.afterSel(r.verse); return; }
    }
    this.searchOn = true;
    this.searchQ = q;
    this.searchScope = this.searchScope || 0;
    await this.runSearch();
  },
  async runSearch() {
    const E = this.els;
    const [a, b] = [[10, 660], [10, 390], [400, 660]][this.searchScope];
    E.verses.textContent = '';
    E.verses.append(h('div', { class: 'empty' }, 'Mikaroka…'));
    const res = await api.db.search(this.tr, this.searchQ, a, b);
    this.searchRes = res;
    const terms = norm(this.searchQ).split(' ').filter(Boolean);
    E.verses.textContent = '';
    E.verses.append(h('div', { class: 'row', style: { padding: '8px 0' } },
      h('button', { class: 'btn small', onclick: () => { this.searchOn = false; this.drawVerses(); } }, '← Hiverina'),
      [['Rehetra', 0], ['Taloha', 1], ['Vaovao', 2]].map(([l, i]) => h('button', { class: 'chip' + (this.searchScope === i ? ' on' : ''), onclick: () => { this.searchScope = i; this.runSearch(); } }, l)),
      h('span', { style: { color: 'var(--mut)' } }, res.total ? res.total + ' valiny' + (res.total > res.hits.length ? ' (aseho ny ' + res.hits.length + ' voalohany)' : '') : 'Tsy nahita valiny')));
    for (const r of res.hits) {
      const words = String(r.text).split(' ').map((w) => (terms.some((t) => norm(w).includes(t)) ? h('mark', {}, w + ' ') : w + ' '));
      E.verses.append(h('div', { class: 'res', onclick: async () => { await this.load(r.book, r.chapter, { select: r.verse }); this.afterSel(r.verse); } },
        h('b', {}, refLabel(App.bookName(this.tr, r.book), r.chapter, [r.verse])), h('div', {}, words)));
    }
  }
};
