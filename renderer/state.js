'use strict';
const ACCENTS = ['#0f766e', '#3949ab', '#15803d', '#be185d', '#b45309', '#6d28d9'];
const FONTS = ['Segoe UI', 'Arial', 'Calibri', 'Cambria', 'Candara', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Georgia', 'Impact', 'Lucida Sans', 'Palatino Linotype', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
const COLORS = ['#ffd54f', '#81c784', '#64b5f6', '#f48fb1', '#ffb74d'];

const App = { meta: null, S: null, bgs: [], view: 'bible', projOpen: false, displays: [] };

function defStyle(size) {
  return { font: 'Segoe UI', weight: '700', italic: false, color: '#ffffff', shadow: true, align: 'center', line: 1.3, size };
}
function defBg(name) {
  return { kind: 'builtin', name, fit: 'cover', zoom: 1, x: 50, y: 50, dim: 0.5 };
}
function defaults() {
  return {
    settings: {
      theme: 'dark',
      accent: 0,
      display: 'auto',
      style: { hymn: defStyle(9), bible: defStyle(8), text: defStyle(8) },
      scale: { hymn: 100, bible: 100, text: 100 },
      bg: { hymn: defBg('hymn-1.jpg'), bible: defBg('bible-josoa.webp'), text: defBg('hymn-4.jpg') }
    },
    bibleTr: 1,
    cmpTrs: [1, 3, 4],
    lastBible: { book: 400, chapter: 1 },
    lastHymn: { lang: 'mg', num: 1 },
    favHymns: [],
    favVerses: [],
    highlights: {},
    hymnEdits: {},
    custom: [],
    projects: [],
    history: []
  };
}
function deepMerge(base, over) {
  if (over == null || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  for (const k of Object.keys(over)) {
    const b = base && base[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) ? deepMerge(b, over[k]) : over[k];
  }
  return out;
}

App.load = async function () {
  const saved = await api.store.load();
  App.S = deepMerge(defaults(), saved || {});
  if (!App.S.settings.dimV2) {
    for (const k of Object.keys(App.S.settings.bg || {})) if (App.S.settings.bg[k] && App.S.settings.bg[k].dim === 0.35) App.S.settings.bg[k].dim = 0.5;
    App.S.settings.dimV2 = true;
  }
  App.meta = await api.db.meta();
  App.bgs = await api.builtinBackgrounds();
};
App.save = debounce(() => { api.store.save(App.S); }, 300);
App.saveNow = () => { api.store.save(App.S); };
App.replaceStore = (obj) => { App.S = deepMerge(defaults(), obj || {}); App.saveNow(); };
App.bookName = (tr, book) => (App.meta.names[tr] && App.meta.names[tr][book]) || (App.meta.names[1] && App.meta.names[1][book]) || String(book);
App.trInfo = (id) => App.meta.trs.find((t) => t.id === id) || App.meta.trs[0];
App.applyTheme = function () {
  const s = App.S.settings;
  document.body.classList.toggle('light', s.theme === 'light' || (s.theme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches));
  const acc = ACCENTS[s.accent] || ACCENTS[0];
  const r = parseInt(acc.slice(1, 3), 16), g = parseInt(acc.slice(3, 5), 16), b = parseInt(acc.slice(5, 7), 16);
  const st = document.documentElement.style;
  st.setProperty('--acc', acc);
  st.setProperty('--acc-soft', 'rgba(' + r + ',' + g + ',' + b + ',.20)');
};

const Bg = {
  resolve(cfg) {
    if (!cfg || cfg.kind === 'none') return { url: '', dim: 0 };
    let url = '';
    let type = 'image';
    if (cfg.kind === 'builtin') {
      const b = App.bgs.find((x) => x.name === cfg.name);
      if (b) { url = b.url; type = b.type; }
    } else if (cfg.kind === 'file') {
      url = cfg.url || '';
      type = cfg.type || 'image';
    }
    return { url, type, fit: cfg.fit, zoom: cfg.zoom, x: cfg.x, y: cfg.y, dim: cfg.dim };
  }
};
