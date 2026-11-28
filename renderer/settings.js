'use strict';
const Settings = {
  SAMPLE: {
    hymn: () => ({ kind: 'hymn', head: '114 · EFA ANANANAO VE', label: '1', text: 'Efa ananao ve\nNy fiadanan\'ny fo\n\'Zay atolotr\'i Jeso izao?\n\'lay fitiavany be,\nMahatoky tokoa,\nMoa ve efa noraisinao?' }),
    bible: () => ({ kind: 'bible', ref: 'Jaona 3:16 · MG65', text: 'Fa toy izao ny nitiavan\'Andriamanitra izao tontolo izao, ka nomeny ny Zanani-lahy Tokana, mba tsy ho very izay rehetra mino Azy, fa hanana fiainana mandrakizay.' }),
    text: () => ({ kind: 'text', title: 'Lohateny', sub: 'Lohateny kely', html: 'Votoatiny misy <span style="color:#ffd54f;font-weight:700">teny voaloko</span> sy ny sisa.' })
  },
  TITLES: { hymn: 'Fihirana', bible: 'Baiboly', text: 'Tetikasa' },

  sampleScene(key) {
    const S = App.S.settings;
    return Object.assign(this.SAMPLE[key](), { style: S.style[key], scale: S.scale[key], bg: Bg.resolve(S.bg[key]) });
  },
  mini(key, override) {
    const inner = h('div', { class: 'inner' });
    const box = h('div', { class: 'mini' }, inner);
    setTimeout(() => { scaleStage(box, inner); Scene.render(inner, override || this.sampleScene(key)); }, 0);
    return { box, inner };
  },
  change(fn) { fn(); App.save(); Proj.refresh(); this.render(this.root); },

  render(container) {
    this.root = container;
    const S = App.S.settings;
    const scroll = container.querySelector('.settings');
    const top = scroll ? scroll.scrollTop : 0;
    container.textContent = '';
    const wrap = h('div', { class: 'settings' });
    // --- Endrika
    wrap.append(h('div', { class: 'card' }, h('h3', {}, 'Endrika'),
      h('div', { class: 'row' }, [['dark', 'Maizina'], ['light', 'Mazava'], ['system', 'Araka ny Windows']].map(([v, l]) => h('button', { class: 'chip' + (S.theme === v ? ' on' : ''), onclick: () => this.change(() => { S.theme = v; App.applyTheme(); }) }, l))),
      h('label', { class: 'lbl' }, 'Loko lehibe'),
      h('div', { class: 'accs' }, ACCENTS.map((c, i) => h('div', { class: 'acc' + (S.accent === i ? ' on' : ''), style: { background: c }, onclick: () => this.change(() => { S.accent = i; App.applyTheme(); }) })))));
    // --- Ecran
    const sel = h('select', { class: 'select' }, h('option', { value: 'auto' }, 'Automatique (ecran faharoa raha misy)'));
    for (const d of App.displays) sel.append(h('option', { value: String(d.id) }, d.label));
    sel.append(h('option', { value: 'window' }, 'Fenêtre (fitiliana)'));
    sel.value = String(S.display);
    sel.addEventListener('change', () => { S.display = sel.value === 'auto' || sel.value === 'window' ? sel.value : Number(sel.value); App.save(); Proj.refreshDisplays(); });
    wrap.append(h('div', { class: 'card' }, h('h3', {}, 'Ecran de projection'), sel,
      h('div', { class: 'status', style: { marginTop: '8px' } }, 'Rehefa misy ecran faharoa (projecteur / TV) dia ao no hiseho ny projection. Raha ecran iray ihany dia misokatra fenêtre kely mba hitsapana.')));
    // --- Fond + police pour chaque mode
    for (const key of ['bible', 'hymn', 'text']) wrap.append(this.modeCard(key));
    // --- Sauvegarde
    wrap.append(h('div', { class: 'card' }, h('h3', {}, 'Tahiry (sauvegarde)'),
      h('div', { class: 'status' }, 'Ny hira novana, ny sokajy, ny tetikasa, ny tiana sy ny fanovana rehetra dia voatahiry ao amin\'ny kaontinao Windows. Azonao tehirizina na averina ao anaty rakitra.'),
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn', onclick: async () => { if (await api.exportData()) toast('Voatahiry ny rakitra'); } }, '⬇ Hitahiry ny angona'),
        h('button', { class: 'btn', onclick: async () => { const o = await api.importData(); if (o) { App.replaceStore(o); App.applyTheme(); toast('Voaverina ny angona'); App.go('settings'); } } }, '⬆ Hamerina angona'))));
    container.append(h('div', { class: 'view' }, h('div', { class: 'toolbar' }, h('b', {}, 'Fanovana')), wrap));
    const ns = container.querySelector('.settings');
    if (ns) ns.scrollTop = top;
  },

  modeCard(key) {
    const S = App.S.settings;
    const st = S.style[key];
    const bg = S.bg[key];
    const { box } = this.mini(key);
    const upd = (f) => this.change(f);
    const fontSel = h('select', { class: 'select' }, FONTS.map((f) => h('option', { value: f }, f)));
    fontSel.value = FONTS.includes(st.font) ? st.font : FONTS[0];
    fontSel.addEventListener('change', () => upd(() => { st.font = fontSel.value; }));
    const weight = h('select', { class: 'select' }, [['400', 'Mahazatra'], ['600', 'Semi-bold'], ['700', 'Matevina'], ['800', 'Matevina be']].map(([v, l]) => h('option', { value: v }, l)));
    weight.value = st.weight;
    weight.addEventListener('change', () => upd(() => { st.weight = weight.value; }));
    const color = h('input', { type: 'color', value: st.color });
    color.addEventListener('change', () => upd(() => { st.color = color.value; }));
    const italic = h('input', { type: 'checkbox' }); italic.checked = !!st.italic;
    italic.addEventListener('change', () => upd(() => { st.italic = italic.checked; }));
    const shadow = h('input', { type: 'checkbox' }); shadow.checked = st.shadow !== false;
    shadow.addEventListener('change', () => upd(() => { st.shadow = shadow.checked; }));
    const align = h('select', { class: 'select' }, h('option', { value: 'center' }, 'Afovoany'), h('option', { value: 'left' }, 'Havia'), h('option', { value: 'right' }, 'Havanana'));
    align.value = st.align;
    align.addEventListener('change', () => upd(() => { st.align = align.value; }));
    const line = h('input', { type: 'range', min: '1', max: '2', step: '0.05', value: String(st.line) });
    line.addEventListener('change', () => upd(() => { st.line = Number(line.value); }));
    const size = h('input', { type: 'range', min: '4', max: '16', step: '0.5', value: String(st.size) });
    size.addEventListener('change', () => upd(() => { st.size = Number(size.value); }));
    const bgName = bg.kind === 'none' ? 'Tsy misy sary' : bg.kind === 'file' ? bg.name || 'Rakitra' : bg.name;
    return h('div', { class: 'card' }, h('h3', {}, 'Projection · ' + this.TITLES[key]),
      h('div', { class: 'grid2' },
        h('div', {}, box,
          h('div', { class: 'row', style: { marginTop: '8px' } },
            h('button', { class: 'btn small', onclick: () => this.pickBg(key) }, '🖼 Safidio ny fond'),
            h('button', { class: 'btn small', onclick: () => this.cropBg(key) }, '✂ Rognage'),
            h('button', { class: 'btn small', onclick: () => upd(() => { S.bg[key] = Object.assign({}, bg, { kind: 'none' }); }) }, 'Esory')),
          h('div', { class: 'status' }, 'Fond: ' + bgName + ' · fond maizina: ' + Math.round((bg.dim == null ? 0.35 : bg.dim) * 100) + '%')),
        h('div', {},
          h('label', { class: 'lbl' }, 'Police'), fontSel,
          h('div', { class: 'row', style: { marginTop: '8px' } }, weight, color, h('label', {}, italic, ' Italic'), h('label', {}, shadow, ' Aloka')),
          h('label', { class: 'lbl' }, 'Fampifanarahana'), align,
          h('label', { class: 'lbl' }, 'Elanelana'), line,
          h('label', { class: 'lbl' }, 'Haben\'ny soratra (ambony indrindra)'), size)));
  },

  async pickBg(key) {
    const S = App.S.settings;
    const body = h('div', { class: 'bgpick' });
    let m;
    const use = (cfg) => { this.change(() => { S.bg[key] = Object.assign({}, S.bg[key], cfg, { zoom: 1, x: 50, y: 50 }); }); m.close(); };
    body.append(h('div', { class: 'tn', style: { background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#aaa' }, onclick: () => use({ kind: 'none' }) }, 'Tsy misy'));
    body.append(h('div', { class: 'tn', style: { border: '2px dashed var(--acc)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '4px' },
      onclick: async () => {
        const f = await api.pickBackground();
        if (!f) return;
        if (['avi', 'mkv'].includes(f.ext)) toast('Fanamarihana: ny AVI/MKV dia mety tsy hilalao. Aleo MP4 (H.264) na WEBM.', 5000);
        use({ kind: 'file', url: f.url, type: f.type, path: f.path, name: f.name });
      } }, h('b', {}, '＋ Upload'), h('small', {}, 'png, jpg, gif, mp4, webm…')));
    for (const b of App.bgs) {
      const on = S.bg[key].kind === 'builtin' && S.bg[key].name === b.name;
      body.append(h('div', { class: 'tn' + (on ? ' on' : ''), style: { backgroundImage: b.type === 'image' ? 'url("' + b.url + '")' : 'none' }, title: b.name, onclick: () => use({ kind: 'builtin', name: b.name }) }, h('span', {}, b.name.replace(/\.\w+$/, ''))));
    }
    m = modal({ title: 'Fond ho an\'ny projection ' + this.TITLES[key], wide: true, body, buttons: [{ label: 'Akatony' }] });
  },

  cropBg(key) {
    const S = App.S.settings;
    const cfg = Object.assign({}, S.bg[key]);
    if (cfg.kind === 'none') { toast('Safidio aloha ny fond'); return; }
    const inner = h('div', { class: 'inner' });
    const box = h('div', { class: 'mini', style: { cursor: 'grab' } }, inner);
    const redraw = () => Scene.render(inner, Object.assign(this.SAMPLE[key](), { style: S.style[key], scale: S.scale[key], bg: Bg.resolve(cfg) }));
    let drag = null;
    box.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: cfg.x == null ? 50 : cfg.x, cy: cfg.y == null ? 50 : cfg.y }; box.style.cursor = 'grabbing'; e.preventDefault(); });
    const onUp = () => { drag = null; box.style.cursor = 'grab'; };
    const onMove = (e) => {
      if (!drag) return;
      const w = box.clientWidth || 1;
      const hh = box.clientHeight || 1;
      cfg.x = Math.max(0, Math.min(100, drag.cx - ((e.clientX - drag.x) / w) * 100));
      cfg.y = Math.max(0, Math.min(100, drag.cy - ((e.clientY - drag.y) / hh) * 100));
      redraw();
    };
    window.addEventListener('mouseup', onUp);
    window.addEventListener('mousemove', onMove);
    const fit = h('select', { class: 'select' }, h('option', { value: 'cover' }, 'Feno (rognage)'), h('option', { value: 'contain' }, 'Ajusté (tsy tapaka)'), h('option', { value: 'fill' }, 'Voaelatra'));
    fit.value = cfg.fit || 'cover';
    fit.addEventListener('change', () => { cfg.fit = fit.value; redraw(); });
    const zoom = h('input', { type: 'range', min: '1', max: '3', step: '0.05', value: String(cfg.zoom || 1) });
    zoom.addEventListener('input', () => { cfg.zoom = Number(zoom.value); redraw(); });
    const dim = h('input', { type: 'range', min: '0', max: '0.9', step: '0.05', value: String(cfg.dim == null ? 0.35 : cfg.dim) });
    dim.addEventListener('input', () => { cfg.dim = Number(dim.value); redraw(); });
    const body = h('div', {}, box,
      h('div', { class: 'status', style: { margin: '6px 0' } }, 'Alaviro ny sary mba hamindra ny toerana. Ampiasao ny zoom hanalehibe.'),
      h('div', { class: 'grid3' },
        h('div', {}, h('label', { class: 'lbl' }, 'Fampifanarahana amin\'ny ecran'), fit),
        h('div', {}, h('label', { class: 'lbl' }, 'Zoom'), zoom),
        h('div', {}, h('label', { class: 'lbl' }, 'Fond maizina (fampihenana ny hazavana)'), dim)),
      h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn small', onclick: () => { cfg.x = 50; cfg.y = 50; cfg.zoom = 1; zoom.value = '1'; redraw(); } }, 'Averina eo afovoany')));
    modal({ title: 'Rognage ny fond · ' + this.TITLES[key], wide: true, sticky: true, body, onClose: () => { window.removeEventListener('mouseup', onUp); window.removeEventListener('mousemove', onMove); }, buttons: [
      { label: 'Aoka ihany' },
      { label: 'Ekena', primary: true, onClick: () => { this.change(() => { S.bg[key] = cfg; }); return true; } }
    ] });
    setTimeout(() => { scaleStage(box, inner); redraw(); }, 0);
  }
};
