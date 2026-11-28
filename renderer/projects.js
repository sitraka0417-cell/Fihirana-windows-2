'use strict';
// « Tetikasa » : pages libres (titre, sous-titre, contenu riche) à projeter, sauvegardées pour plus tard.
const Projects = {
  els: {}, cur: null, pageIdx: 0,

  uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
  newPage() { return { id: this.uid(), title: 'Lohateny', sub: '', html: '', titleColor: '#ffd54f', subColor: '#ffffff', align: 'center' }; },
  page() { return this.cur ? this.cur.pages[this.pageIdx] : null; },

  render(container) {
    const E = this.els = {};
    E.projects = h('div', { class: 'col' });
    E.pages = h('div', { class: 'col' });
    E.editor = h('div', { class: 'editor' });
    container.append(h('div', { class: 'view' },
      h('div', { class: 'toolbar' }, h('b', {}, 'Tetikasa vonjimaika'), h('span', { style: { color: 'var(--mut)' } }, 'Soraty ny pejy, dia tsindrio « Projeter ». Voatahiry ho an\'ny manaraka ny zavatra rehetra.')),
      h('div', { class: 'proj-body' }, E.projects, E.pages, E.editor)));
    if (!this.cur || !App.S.projects.includes(this.cur)) { this.cur = App.S.projects[0] || null; this.pageIdx = 0; }
    this.drawProjects();
    this.drawPages();
    this.drawEditor();
  },
  drawProjects() {
    const E = this.els;
    E.projects.textContent = '';
    E.projects.append(h('button', { class: 'btn primary', onclick: () => this.newProject() }, '＋ Tetikasa vaovao'));
    for (const p of App.S.projects) {
      E.projects.append(h('div', { class: 'item' + (p === this.cur ? ' on' : ''), onclick: () => { this.cur = p; this.pageIdx = 0; this.drawProjects(); this.drawPages(); this.drawEditor(); } },
        p.name, h('small', {}, p.pages.length + ' pejy')));
    }
    if (!App.S.projects.length) E.projects.append(h('div', { class: 'empty', style: { padding: '16px' } }, 'Mbola tsy misy tetikasa.'));
  },
  drawPages() {
    const E = this.els;
    E.pages.textContent = '';
    if (!this.cur) return;
    E.pages.append(h('div', { class: 'row' },
      h('button', { class: 'btn small primary', onclick: () => this.addPage() }, '＋ Pejy'),
      h('button', { class: 'btn small', title: 'Mamerina', onclick: () => this.dupPage() }, '⎘'),
      h('button', { class: 'btn small', title: 'Ambony', onclick: () => this.movePage(-1) }, '↑'),
      h('button', { class: 'btn small', title: 'Ambany', onclick: () => this.movePage(1) }, '↓')));
    this.cur.pages.forEach((p, i) => {
      const live = Proj.textActive() && Proj.text.page.id === p.id;
      E.pages.append(h('div', { class: 'item' + (i === this.pageIdx ? ' on' : ''), onclick: () => { this.pageIdx = i; this.drawPages(); this.drawEditor(); } },
        (i + 1) + '. ' + (p.title || '(tsy misy lohateny)') + (live ? '  ●' : ''), h('small', {}, p.sub || ' ')));
    });
  },
  drawEditor() {
    const E = this.els;
    E.editor.textContent = '';
    const p = this.page();
    if (!p) { E.editor.append(h('div', { class: 'empty' }, 'Mamoròna tetikasa vaovao hanombohana.')); return; }
    const save = debounce(() => { App.save(); }, 250);
    const live = debounce(() => { if (Proj.textActive() && Proj.text.page.id === p.id) { Proj.textUpdate(p); this.drawPages(); } }, 120);
    const touch = () => { save(); live(); };
    const title = h('input', { class: 'input grow', value: p.title, placeholder: 'Lohateny' });
    const tcol = h('input', { type: 'color', value: p.titleColor || '#ffd54f', title: 'Lokon\'ny lohateny' });
    const sub = h('input', { class: 'input grow', value: p.sub, placeholder: 'Lohateny kely (sous-titre)' });
    const scol = h('input', { type: 'color', value: p.subColor || '#ffffff', title: 'Lokon\'ny lohateny kely' });
    const align = h('select', { class: 'select' }, h('option', { value: 'center' }, 'Afovoany'), h('option', { value: 'left' }, 'Havia'), h('option', { value: 'right' }, 'Havanana'));
    align.value = p.align || 'center';
    const rte = h('div', { class: 'rte', contenteditable: 'true' });
    rte.innerHTML = Scene.sanitize(p.html);
    const cmd = (c, v) => { rte.focus(); document.execCommand('styleWithCSS', false, true); document.execCommand(c, false, v == null ? null : v); p.html = Scene.sanitize(rte.innerHTML); touch(); };
    const wcol = h('input', { type: 'color', value: '#ffd54f', title: 'Loko ho an\'ny teny voafidy' });
    const size = h('select', { class: 'select', title: 'Haben\'ny teny voafidy' },
      h('option', { value: '' }, 'Haben\'ny teny'), h('option', { value: '2' }, 'Kely'), h('option', { value: '3' }, 'Mahazatra'), h('option', { value: '5' }, 'Lehibe'), h('option', { value: '6' }, 'Lehibe be'));
    size.addEventListener('change', () => { if (size.value) cmd('fontSize', size.value); size.value = ''; });
    // la sélection doit survivre au clic sur la barre d'outils
    const keepSel = (e) => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') e.preventDefault(); };
    const tb = h('div', { class: 'rtb', onmousedown: keepSel },
      h('button', { class: 'btn small', title: 'Matevina', onclick: () => cmd('bold') }, h('b', {}, 'B')),
      h('button', { class: 'btn small', title: 'Mitongilana', onclick: () => cmd('italic') }, h('i', {}, 'I')),
      h('button', { class: 'btn small', title: 'Atsipy', onclick: () => cmd('underline') }, h('u', {}, 'U')),
      h('span', { class: 'sep' }), wcol,
      h('button', { class: 'btn small', onclick: () => cmd('foreColor', wcol.value) }, 'Lokoina ny teny'),
      size,
      h('button', { class: 'btn small', onclick: () => cmd('justifyLeft') }, '⇤'), h('button', { class: 'btn small', onclick: () => cmd('justifyCenter') }, '↔'), h('button', { class: 'btn small', onclick: () => cmd('justifyRight') }, '⇥'),
      h('button', { class: 'btn small', title: 'Esory ny endrika', onclick: () => cmd('removeFormat') }, '✕'));
    title.addEventListener('input', () => { p.title = title.value; touch(); });
    sub.addEventListener('input', () => { p.sub = sub.value; touch(); });
    tcol.addEventListener('input', () => { p.titleColor = tcol.value; touch(); });
    scol.addEventListener('input', () => { p.subColor = scol.value; touch(); });
    align.addEventListener('change', () => { p.align = align.value; touch(); });
    rte.addEventListener('input', () => { p.html = Scene.sanitize(rte.innerHTML); touch(); });
    const projected = Proj.textActive() && this.cur && Proj.text.project === this.cur;
    E.editor.append(
      h('div', { class: 'row', style: { marginBottom: '10px' } },
        h('button', { class: 'btn primary', onclick: () => this.project() }, projected ? '▶ Projeter ity pejy' : '▶ Projeter'),
        h('button', { class: 'btn', onclick: () => this.step(-1, true) }, '◀ Teo aloha'),
        h('button', { class: 'btn', onclick: () => this.step(1, true) }, 'Manaraka ▶'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn', onclick: () => { App.saveNow(); toast('Voatahiry'); } }, '💾 Tehirizina'),
        h('button', { class: 'btn', onclick: () => this.renameProject() }, 'Soloina anarana'),
        h('button', { class: 'btn danger small', onclick: () => this.deletePage() }, 'Fafana ny pejy'),
        h('button', { class: 'btn danger small', onclick: () => this.deleteProject() }, 'Fafana ny tetikasa')),
      h('label', { class: 'lbl' }, 'Lohateny'), h('div', { class: 'row' }, title, tcol),
      h('label', { class: 'lbl' }, 'Lohateny kely'), h('div', { class: 'row' }, sub, scol),
      h('label', { class: 'lbl' }, 'Fampifanarahana'), align,
      h('label', { class: 'lbl' }, 'Votoatiny (misafidiana teny iray na maromaro dia ovay ny loko, ny haben\'ny soratra…)'), tb, rte);
  },

  async newProject() {
    const name = await promptDlg('Tetikasa vaovao', 'Anaran\'ny tetikasa');
    if (!name) return;
    const p = { id: this.uid(), name, pages: [this.newPage()] };
    App.S.projects.push(p);
    App.save();
    this.cur = p;
    this.pageIdx = 0;
    this.drawProjects(); this.drawPages(); this.drawEditor();
  },
  async renameProject() {
    const name = await promptDlg('Soloina ny anarana', 'Anarana vaovao', this.cur.name);
    if (!name) return;
    this.cur.name = name; App.save(); this.drawProjects();
  },
  async deleteProject() {
    if (!(await confirmDlg('Fafana ny tetikasa « ' + this.cur.name + ' »?', 'Fafana'))) return;
    App.S.projects = App.S.projects.filter((p) => p !== this.cur);
    App.save();
    this.cur = App.S.projects[0] || null; this.pageIdx = 0;
    this.drawProjects(); this.drawPages(); this.drawEditor();
  },
  addPage() { this.cur.pages.splice(this.pageIdx + 1, 0, this.newPage()); this.pageIdx++; App.save(); this.drawProjects(); this.drawPages(); this.drawEditor(); },
  dupPage() { const c = JSON.parse(JSON.stringify(this.page())); c.id = this.uid(); this.cur.pages.splice(this.pageIdx + 1, 0, c); this.pageIdx++; App.save(); this.drawProjects(); this.drawPages(); this.drawEditor(); },
  movePage(d) {
    const i = this.pageIdx; const j = i + d; const P = this.cur.pages;
    if (j < 0 || j >= P.length) return;
    [P[i], P[j]] = [P[j], P[i]]; this.pageIdx = j; App.save(); this.drawPages();
  },
  async deletePage() {
    if (this.cur.pages.length < 2) { toast('Mila pejy iray farafahakeliny'); return; }
    if (!(await confirmDlg('Fafana ity pejy ity?', 'Fafana'))) return;
    this.cur.pages.splice(this.pageIdx, 1);
    this.pageIdx = Math.max(0, this.pageIdx - 1);
    App.save(); this.drawProjects(); this.drawPages(); this.drawEditor();
  },
  project() {
    const p = this.page();
    if (p) { Proj.startText(this.cur, p); this.drawPages(); }
  },
  /** Page suivante / précédente de la projection en cours (touches < >) ou, avec edit=true, de la page éditée. */
  step(d, edit) {
    if (edit || !Proj.textActive()) {
      if (!this.cur) return;
      this.pageIdx = Math.max(0, Math.min(this.cur.pages.length - 1, this.pageIdx + d));
      if (Proj.textActive()) Proj.startText(this.cur, this.page());
      if (App.view === 'projects') { this.drawPages(); this.drawEditor(); }
      return;
    }
    const pr = Proj.text.project;
    const i = pr.pages.findIndex((x) => x.id === Proj.text.page.id);
    const j = Math.max(0, Math.min(pr.pages.length - 1, i + d));
    Proj.startText(pr, pr.pages[j]);
    if (App.view === 'projects' && this.cur === pr) { this.pageIdx = j; this.drawPages(); this.drawEditor(); }
  }
};
