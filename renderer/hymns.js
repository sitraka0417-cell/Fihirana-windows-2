'use strict';
const Hymns = {
  els: {}, lang: 'mg', mode: 'all', q: '', list: [], cur: null, stz: [], open: new Set(), hits: null, token: 0,

  isCustom(lang) { return String(lang).startsWith('u'); },
  customCat(lang) { return App.S.custom.find((c) => c.id === lang); },
  langs() {
    return App.meta.langs.map((l) => ({ code: l.code, name: l.name, short: l.short, custom: false }))
      .concat(App.S.custom.map((c) => ({ code: c.id, name: c.name, short: c.name, custom: true })));
  },
  async getList(lang) {
    if (this.isCustom(lang)) {
      const c = this.customCat(lang);
      return c ? c.hymns.slice().sort((a, b) => a.num - b.num).map((x) => ({ lang, num: x.num, title: x.title, tnorm: norm(x.title), key: '', author: '', theme: 0, sub: 0 })) : [];
    }
    const base = await api.db.hymns(lang);
    return base.map((x) => {
      const ed = App.S.hymnEdits[lang + ':' + x.num];
      if (!ed) return x;
      return ed.title ? Object.assign({}, x, { title: ed.title, tnorm: norm(ed.title), edited: true }) : Object.assign({}, x, { edited: true });
    });
  },
  async getStanzas(lang, num) {
    if (this.isCustom(lang)) {
      const c = this.customCat(lang);
      const x = c && c.hymns.find((y) => y.num === num);
      return x ? x.stanzas.map((s) => ({ kind: s.kind, text: s.text })) : [];
    }
    const ed = App.S.hymnEdits[lang + ':' + num];
    if (ed && ed.stanzas && ed.stanzas.length) return ed.stanzas.map((s) => ({ kind: s.kind, text: s.text }));
    return api.db.stanzas(lang, num);
  },
  pagesOf(stz) {
    let n = 0;
    return stz.map((s) => (s.kind === 'r' ? { kind: 'r', text: s.text, label: 'R' } : { kind: 'v', text: s.text, label: String(++n) }));
  },
  groups(lang) {
    const themes = App.meta.themes[lang] || [];
    const g = new Map();
    const roots = new Map();
    for (const t of themes) {
      if (t.parent != null) { if (!g.has(t.parent)) g.set(t.parent, []); g.get(t.parent).push(t); }
      else { if (!g.has(t.name)) g.set(t.name, []); roots.set(t.name, t); }
    }
    return Array.from(g.entries()).map(([title, items]) => ({ title, items: items.length ? items : [roots.get(title)] }));
  },

  // ------------------------------------------------------------------ vue
  async render(container) {
    const E = this.els = {};
    E.langs = h('div', { class: 'row' });
    E.catTools = h('div', { class: 'row' });
    E.search = h('input', { class: 'input', placeholder: 'Laharana, lohateny na teny ao anatiny…' });
    E.modes = h('div', { class: 'row' });
    E.scroll = h('div', { class: 'hscroll' });
    E.read = h('div', { class: 'hread' });
    const left = h('div', { class: 'hlist' }, h('div', { class: 'tools' }, E.search, E.modes), E.scroll);
    container.append(h('div', { class: 'view' }, h('div', { class: 'toolbar' }, E.langs, E.catTools), h('div', { class: 'hymn-body' }, left, E.read)));
    E.search.addEventListener('input', debounce(() => { this.q = E.search.value.trim(); this.runSearch(); }, 220));
    E.search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const n = parseInt(this.q, 10);
        const hit = this.list.find((x) => x.num === n);
        if (hit) this.open_(hit);
        else if (this.visible && this.visible[0]) this.open_(this.visible[0]);
      }
    });
    this.lang = App.S.lastHymn.lang;
    if (!this.langs().some((l) => l.code === this.lang)) this.lang = 'mg';
    await this.setLang(this.lang, true);
  },
  async setLang(lang, first) {
    this.lang = lang;
    this.q = '';
    this.els.search.value = '';
    this.hits = null;
    this.mode = 'all';
    this.list = await this.getList(lang);
    this.drawLangs();
    this.drawModes();
    this.runSearch();
    if (first && App.S.lastHymn.lang === lang) {
      const h0 = this.list.find((x) => x.num === App.S.lastHymn.num) || this.list[0];
      if (h0) await this.open_(h0, true);
      else this.drawReader();
    } else if (this.list[0]) await this.open_(this.list[0], true);
    else { this.cur = null; this.drawReader(); }
  },
  drawLangs() {
    const E = this.els;
    E.langs.textContent = '';
    for (const l of this.langs()) {
      E.langs.append(h('button', { class: 'chip' + (l.code === this.lang ? ' on' : ''), title: l.name, onclick: () => this.setLang(l.code) }, l.custom ? '★ ' + l.name : l.name));
    }
    E.langs.append(h('button', { class: 'chip', style: { border: '1px dashed var(--mut)' }, onclick: () => this.newCategory() }, '＋ Sokajy vaovao'));
    E.catTools.textContent = '';
    if (this.isCustom(this.lang)) {
      E.catTools.append(h('span', { class: 'sep' }),
        h('button', { class: 'btn small primary', onclick: () => this.newHymn() }, '＋ Hira vaovao'),
        h('button', { class: 'btn small', onclick: () => this.renameCategory() }, 'Soloina anarana'),
        h('button', { class: 'btn small danger', onclick: () => this.deleteCategory() }, 'Fafana ny sokajy'));
    }
  },
  drawModes() {
    const E = this.els;
    E.modes.textContent = '';
    const themed = !this.isCustom(this.lang) && (App.meta.themes[this.lang] || []).length > 0;
    if (!themed) return;
    E.modes.append(
      h('button', { class: 'chip' + (this.mode === 'all' ? ' on' : ''), onclick: () => { this.mode = 'all'; this.drawModes(); this.runSearch(); } }, 'Laharana'),
      h('button', { class: 'chip' + (this.mode === 'theme' ? ' on' : ''), onclick: () => { this.mode = 'theme'; this.drawModes(); this.runSearch(); } }, 'Lohahevitra'));
  },

  // ------------------------------------------------------------------ liste & recherche
  async runSearch() {
    const my = ++this.token;
    const q = this.q;
    let hits = null;
    if (q && !/^\d+$/.test(q) && q.length >= 3) {
      if (this.isCustom(this.lang)) {
        const ts = norm(q).split(' ').filter(Boolean);
        const c = this.customCat(this.lang);
        hits = (c ? c.hymns : []).filter((x) => { const t = norm(x.stanzas.map((s) => s.text).join(' ')); return ts.every((w) => t.includes(w)); })
          .map((x) => ({ num: x.num, snippet: '' }));
      } else {
        hits = await api.db.lyricsSearch(this.lang, q);
      }
    }
    if (my !== this.token) return;
    this.hits = hits;
    this.drawList();
  },
  drawList() {
    const E = this.els;
    E.scroll.textContent = '';
    const q = this.q;
    const nq = norm(q);
    const row = (x, snippet) => h('div', { class: 'hrow' + (this.cur && this.cur.num === x.num && this.cur.lang === x.lang ? ' on' : ''), onclick: () => this.open_(x) },
      h('div', { class: 'hnum' }, x.num),
      h('div', {}, h('div', { class: 'htitle' }, x.title, x.edited ? h('span', { class: 'badge' }, 'nosoloina') : null),
        snippet || x.author || x.key ? h('div', { class: 'hsub' }, snippet || [x.author, x.key].filter(Boolean).join(' · ')) : null));
    if (q) {
      let titleHits;
      if (/^\d+$/.test(q)) titleHits = this.list.filter((x) => String(x.num).startsWith(q));
      else { const ts = nq.split(' ').filter(Boolean); titleHits = this.list.filter((x) => ts.every((t) => x.tnorm.includes(t))); }
      this.visible = titleHits;
      for (const x of titleHits.slice(0, 150)) E.scroll.append(row(x));
      const shown = new Set(titleHits.map((x) => x.num));
      const lh = (this.hits || []).filter((x) => !shown.has(x.num));
      if (lh.length) {
        E.scroll.append(h('div', { class: 'ghead' }, 'Ao anatin\'ny hira'));
        for (const hit of lh) { const x = this.list.find((y) => y.num === hit.num); if (x) E.scroll.append(row(x, hit.snippet)); }
      }
      if (!titleHits.length && !lh.length) E.scroll.append(h('div', { class: 'empty' }, 'Tsy nahita zavatra'));
      return;
    }
    this.visible = this.list;
    if (!this.list.length) { E.scroll.append(h('div', { class: 'empty' }, this.isCustom(this.lang) ? 'Mbola tsy misy hira. Tsindrio « Hira vaovao ».' : 'Tsy misy hira.')); return; }
    if (this.mode === 'theme') {
      const key = (x) => (this.lang === 'mg' ? x.sub : x.theme);
      const by = new Map();
      for (const x of this.list) { const k = key(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
      for (const g of this.groups(this.lang)) {
        const total = g.items.reduce((n, t) => n + ((by.get(t.id) || []).length), 0);
        const gk = 'g:' + g.title;
        const gopen = this.open.has(gk);
        E.scroll.append(h('div', { class: 'ghead', onclick: () => { if (gopen) this.open.delete(gk); else this.open.add(gk); this.drawList(); } }, h('span', {}, g.title), h('span', {}, total + ' ' + (gopen ? '▴' : '▾'))));
        if (!gopen) continue;
        for (const t of g.items) {
          const hs = by.get(t.id) || [];
          const single = g.items.length === 1;
          const tk = 't:' + t.id;
          const topen = this.open.has(tk);
          if (!single) E.scroll.append(h('div', { class: 'item', style: { paddingLeft: '22px', fontWeight: 600 }, onclick: () => { if (topen) this.open.delete(tk); else this.open.add(tk); this.drawList(); } }, t.name + '  (' + hs.length + ') ' + (topen ? '▴' : '▾')));
          if (single || topen) for (const x of hs) E.scroll.append(row(x));
        }
      }
    } else {
      for (const x of this.list) E.scroll.append(row(x));
    }
  },

  // ------------------------------------------------------------------ lecteur
  async open_(x, quiet) {
    this.cur = x;
    AudioMgr.setHymn(x);
    this.stz = await this.getStanzas(x.lang, x.num);
    App.S.lastHymn = { lang: x.lang, num: x.num };
    App.save();
    this.drawReader();
    if (!quiet) this.drawList();
    else $$('.hrow', this.els.scroll).forEach((r) => r.classList.toggle('on', false));
  },
  async openLangNum(lang, num) {
    if (this.lang !== lang) await this.setLang(lang);
    const x = this.list.find((y) => y.num === num);
    if (x) await this.open_(x);
  },
  drawReader() {
    const E = this.els;
    E.read.textContent = '';
    const x = this.cur;
    if (!x) { E.read.append(h('div', { class: 'empty' }, 'Safidio ny hira iray eo ankavia.')); return; }
    const fav = App.S.favHymns.includes(x.lang + ':' + x.num);
    E.btnProj = h('button', { class: 'btn primary', onclick: () => this.toggleProject() }, '▶ Projeter');
    E.read.append(
      h('h2', {}, x.num + ' · ' + x.title),
      h('div', { class: 'hmeta' }, [x.key, x.author].filter(Boolean).join(' · ') || ' '),
      h('div', { class: 'row', style: { marginBottom: '10px' } },
        E.btnProj,
        h('button', { class: 'btn' + (fav ? ' on' : ''), onclick: () => this.toggleFav() }, fav ? '★ Tiana' : '☆ Tiana'),
        h('button', { class: 'btn', onclick: () => this.edit() }, '✎ Hanova'),
        h('button', { class: 'btn', onclick: () => this.copy() }, '⧉ Adika'),
        this.isCustom(x.lang) ? h('button', { class: 'btn danger', onclick: () => this.deleteHymn() }, 'Fafana') : null,
        !this.isCustom(x.lang) && x.edited ? h('button', { class: 'btn', onclick: () => this.resetEdit() }, '↺ Averina ny tany am-boalohany') : null));
    let n = 0;
    this.stz.forEach((s, i) => {
      const lab = s.kind === 'r' ? 'R' : String(++n);
      E.read.append(h('div', { class: 'stz' + (s.kind === 'r' ? ' ref' : ''), 'data-i': i, title: 'Tsindrio hampiseho eo amin\'ny projection (raha mandeha)', onclick: () => { if (Proj.hymnActive(x.lang, x.num)) Proj.hymnGo(i); } },
        h('div', { class: 'bd' }, lab), h('div', { class: 'tx' }, s.text)));
    });
    this.syncProjectButton();
  },
  syncProjectButton() {
    const E = this.els;
    if (!E.btnProj || !this.cur) return;
    const on = Proj.hymnActive(this.cur.lang, this.cur.num);
    E.btnProj.textContent = on ? '■ Fanajanona ny projection' : '▶ Projeter';
    E.btnProj.classList.toggle('danger', on);
    E.btnProj.classList.toggle('primary', !on);
    const idx = on && Proj.hymn ? (Proj.hymn.showRef ? Proj.hymn.refIdx : Proj.hymn.idx) : -1;
    $$('.stz', E.read).forEach((el) => el.classList.toggle('cur', Number(el.dataset.i) === idx));
  },
  toggleProject() {
    const x = this.cur;
    if (!x) return;
    if (Proj.hymnActive(x.lang, x.num)) { Proj.stop(); }
    else Proj.startHymn({ lang: x.lang, num: x.num, title: x.title, author: x.author, key: x.key, pages: this.pagesOf(this.stz) });
    this.syncProjectButton();
  },
  toggleFav() {
    const k = this.cur.lang + ':' + this.cur.num;
    const F = App.S.favHymns;
    if (F.includes(k)) App.S.favHymns = F.filter((y) => y !== k); else F.unshift(k);
    App.save();
    this.drawReader();
  },
  async copy() {
    const x = this.cur;
    let n = 0;
    const text = x.num + ' · ' + x.title + '\n\n' + this.stz.map((s) => (s.kind === 'r' ? '[Isan\'andininy]\n' : (++n) + '.\n') + s.text).join('\n\n');
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = h('textarea', { style: { position: 'fixed', left: '-999px' } }, text);
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Voadika');
  },

  // ------------------------------------------------------------------ édition
  edit(prefill) {
    const x = prefill || this.cur;
    const stz = (prefill ? prefill.stanzas : this.stz).map((s) => ({ kind: s.kind, text: s.text }));
    const title = h('input', { class: 'input', style: { width: '100%' }, value: x.title || '' });
    const list = h('div', {});
    const draw = () => {
      list.textContent = '';
      stz.forEach((s, i) => {
        const ta = h('textarea', { class: 'input', rows: 5 }, s.text);
        ta.addEventListener('input', () => { s.text = ta.value; });
        const sel = h('select', { class: 'select', onchange: () => { s.kind = sel.value; } },
          h('option', { value: 'v' }, 'Andininy'), h('option', { value: 'r' }, 'Isan\'andininy (refrain)'));
        sel.value = s.kind === 'r' ? 'r' : 'v';
        list.append(h('div', { class: 'stzed' },
          h('div', { class: 'top' }, sel, h('span', { class: 'grow' }),
            h('button', { class: 'btn small', title: 'Ambony', onclick: () => { if (i > 0) { [stz[i - 1], stz[i]] = [stz[i], stz[i - 1]]; draw(); } } }, '↑'),
            h('button', { class: 'btn small', title: 'Ambany', onclick: () => { if (i < stz.length - 1) { [stz[i + 1], stz[i]] = [stz[i], stz[i + 1]]; draw(); } } }, '↓'),
            h('button', { class: 'btn small danger', onclick: () => { stz.splice(i, 1); draw(); } }, '✕')),
          ta));
      });
    };
    draw();
    const body = h('div', {}, h('label', { class: 'lbl' }, 'Lohateny'), title, h('label', { class: 'lbl' }, 'Andininy sy isan\'andininy (araka ny filaharana hampiasaina eo amin\'ny projection)'), list,
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn', onclick: () => { stz.push({ kind: 'v', text: '' }); draw(); } }, '＋ Andininy'),
        h('button', { class: 'btn', onclick: () => { stz.push({ kind: 'r', text: '' }); draw(); } }, '＋ Isan\'andininy')));
    modal({ title: 'Hanova ny hira ' + x.num, wide: true, sticky: true, body, buttons: [
      { label: 'Aoka ihany' },
      { label: 'Tehirizina', primary: true, onClick: () => {
        const clean = stz.map((s) => ({ kind: s.kind === 'r' ? 'r' : 'v', text: s.text.replace(/\r/g, '').trim() })).filter((s) => s.text);
        if (!clean.length) { toast('Mila andininy iray farafahakeliny'); return false; }
        this.saveEdit(x, title.value.trim() || x.title, clean);
        return true;
      } }
    ] });
  },
  async saveEdit(x, title, stanzas) {
    if (this.isCustom(x.lang)) {
      const c = this.customCat(x.lang);
      const h0 = c.hymns.find((y) => y.num === x.num);
      if (h0) { h0.title = title; h0.stanzas = stanzas; } else c.hymns.push({ num: x.num, title, stanzas });
    } else {
      App.S.hymnEdits[x.lang + ':' + x.num] = { title, stanzas };
    }
    App.save();
    this.list = await this.getList(this.lang);
    const nx = this.list.find((y) => y.num === x.num);
    this.cur = nx || this.cur;
    this.stz = stanzas;
    this.drawList();
    this.drawReader();
    Proj.hymnReplacePages(x.lang, x.num, title, this.pagesOf(stanzas));
    toast('Voatahiry');
  },
  async resetEdit() {
    if (!(await confirmDlg('Averina ny hira araka ny tany am-boalohany ve? Ho very ny fanovana nataonao.', 'Averina'))) return;
    delete App.S.hymnEdits[this.cur.lang + ':' + this.cur.num];
    App.save();
    this.list = await this.getList(this.lang);
    const nx = this.list.find((y) => y.num === this.cur.num);
    await this.open_(nx || this.list[0]);
    Proj.hymnReplacePages(this.cur.lang, this.cur.num, this.cur.title, this.pagesOf(this.stz));
  },

  // ------------------------------------------------------------------ sokajy (catégories) manokana
  async newCategory() {
    const name = await promptDlg('Sokajy fihirana vaovao', 'Anaran\'ny sokajy (ohatra: Fihirana ho an\'ny tanora)');
    if (!name) return;
    const id = 'u' + Date.now();
    App.S.custom.push({ id, name, hymns: [] });
    App.save();
    await this.setLang(id);
  },
  async renameCategory() {
    const c = this.customCat(this.lang);
    const name = await promptDlg('Soloina ny anaran\'ny sokajy', 'Anarana vaovao', c.name);
    if (!name) return;
    c.name = name;
    App.save();
    this.drawLangs();
  },
  async deleteCategory() {
    const c = this.customCat(this.lang);
    if (!(await confirmDlg('Fafana ny sokajy « ' + c.name + ' » sy ny hira rehetra ao anatiny (' + c.hymns.length + ')?', 'Fafana'))) return;
    App.S.custom = App.S.custom.filter((y) => y.id !== c.id);
    App.save();
    await this.setLang('mg');
  },
  async newHymn() {
    const c = this.customCat(this.lang);
    const next = c.hymns.reduce((m, y) => Math.max(m, y.num), 0) + 1;
    const num = h('input', { class: 'input', style: { width: '120px' }, value: String(next), inputmode: 'numeric' });
    const title = h('input', { class: 'input', style: { width: '100%' } });
    modal({ title: 'Hira vaovao', body: h('div', {}, h('label', { class: 'lbl' }, 'Laharana'), num, h('label', { class: 'lbl' }, 'Lohateny'), title), buttons: [
      { label: 'Aoka ihany' },
      { label: 'Manohy', primary: true, onClick: () => {
        const n = parseInt(num.value, 10);
        if (!(n >= 1)) { toast('Laharana tsy mety'); return false; }
        if (c.hymns.some((y) => y.num === n)) { toast('Efa misy ny laharana ' + n); return false; }
        const t = title.value.trim() || ('Hira ' + n);
        setTimeout(() => this.edit({ lang: c.id, num: n, title: t, stanzas: [{ kind: 'v', text: '' }] }), 30);
        return true;
      } }
    ] });
    setTimeout(() => title.focus(), 40);
  },
  async deleteHymn() {
    const x = this.cur;
    if (!(await confirmDlg('Fafana ny hira ' + x.num + ' · ' + x.title + '?', 'Fafana'))) return;
    const c = this.customCat(x.lang);
    c.hymns = c.hymns.filter((y) => y.num !== x.num);
    App.save();
    this.list = await this.getList(this.lang);
    if (this.list[0]) await this.open_(this.list[0]); else { this.cur = null; this.drawReader(); }
    this.drawList();
  }
};
