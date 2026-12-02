'use strict';
const VIEWS = [
  ['bible', 'Baiboly', '📖'],
  ['hymns', 'Fihirana', '🎵'],
  ['audio', 'Audio', '🔊'],
  ['remote', 'Finday', '📱'],
  ['projects', 'Tetikasa', '📝'],
  ['favs', 'Tiana', '★'],
  ['settings', 'Fanovana', '⚙'],
  ['about', 'Momba', 'ℹ']
];
const LINKS = {
  windows: 'https://github.com/sitraka0417-cell/Fihirana-windows-2/releases/download/windows/Baiboly-Fihirana-Setup.exe',
  android: 'https://github.com/sitraka0417-cell/fihirana/releases/download/apk/Fihirana-Baiboly.apk'
};

function buildSide() {
  const side = $('#side');
  side.textContent = '';
  side.append(h('div', { class: 'brand' }, h('img', { src: 'icon.png', alt: '' }), h('b', {}, 'Baiboly sy Fihirana Advantista')));
  for (const [id, label, ic] of VIEWS) {
    side.append(h('button', { class: 'nav' + (App.view === id ? ' on' : ''), 'data-v': id, onclick: () => App.go(id) }, h('span', { class: 'ic' }, ic), label));
  }
  side.append(h('div', { class: 'spacer' }), h('div', { class: 'side-foot' }, '© Sitraka Nambinintsoa'));
}

App.go = function (v) {
  App.view = v;
  $$('.nav', $('#side')).forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  const m = $('#main');
  m.textContent = '';
  if (v === 'bible') Bible.render(m);
  else if (v === 'hymns') Hymns.render(m);
  else if (v === 'audio') AudioPage.render(m);
  else if (v === 'remote') RemotePage.render(m);
  else if (v === 'projects') Projects.render(m);
  else if (v === 'favs') renderFavs(m);
  else if (v === 'settings') Settings.render(m);
  else renderAbout(m);
  Proj.updateDock();
};

async function renderFavs(m) {
  const wrap = h('div', { class: 'settings' });
  m.append(h('div', { class: 'view' }, h('div', { class: 'toolbar' }, h('b', {}, 'Tiana')), wrap));
  const S = App.S;
  const hy = h('div', { class: 'card' }, h('h3', {}, 'Hira tiana (' + S.favHymns.length + ')'));
  const lists = {};
  for (const k of S.favHymns) {
    const i = k.indexOf(':');
    const lang = k.slice(0, i);
    const num = Number(k.slice(i + 1));
    if (!lists[lang]) lists[lang] = await Hymns.getList(lang);
    const x = lists[lang].find((y) => y.num === num);
    const lname = (Hymns.langs().find((l) => l.code === lang) || { name: lang }).name;
    hy.append(h('div', { class: 'hrow', onclick: async () => { App.go('hymns'); await Hymns.openLangNum(lang, num); } },
      h('div', { class: 'hnum' }, num), h('div', { class: 'grow' }, h('div', { class: 'htitle' }, x ? x.title : '(very)'), h('div', { class: 'hsub' }, lname)),
      h('button', { class: 'btn small', onclick: (e) => { e.stopPropagation(); S.favHymns = S.favHymns.filter((y) => y !== k); App.save(); renderFavs(clear(m)); } }, '✕')));
  }
  if (!S.favHymns.length) hy.append(h('div', { class: 'status' }, 'Mbola tsy misy. Tsindrio ny « ☆ Tiana » ao amin\'ny hira.'));
  const vs = h('div', { class: 'card' }, h('h3', {}, 'Andininy tiana (' + S.favVerses.length + ')'));
  for (const k of S.favVerses) {
    const [b, c, v] = k.split(':').map(Number);
    const r = await api.db.verse(S.bibleTr, b, c, v);
    vs.append(h('div', { class: 'res', onclick: () => { App.go('bible'); Bible.load(b, c, { select: v }); } },
      h('b', {}, refLabel(App.bookName(S.bibleTr, b), c, [v])), h('div', {}, r ? r.text : ''),
      h('button', { class: 'btn small', style: { marginTop: '4px' }, onclick: (e) => { e.stopPropagation(); S.favVerses = S.favVerses.filter((y) => y !== k); App.save(); renderFavs(clear(m)); } }, '✕ Esory')));
  }
  if (!S.favVerses.length) vs.append(h('div', { class: 'status' }, 'Mbola tsy misy. Safidio ny andininy ao amin\'ny Baiboly dia tsindrio « ☆ Tiana ».'));
  wrap.append(hy, vs);
}
function clear(m) { m.textContent = ''; return m; }

async function renderAbout(m) {
  const ver = await api.version();
  const copyUrl = async (url) => {
    try { await navigator.clipboard.writeText(url); } catch (e) {
      const ta = h('textarea', { style: { position: 'fixed', left: '-999px' } }, url);
      document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Voadika ny rohy');
  };
  const link = (label, url) => h('div', { class: 'row', style: { margin: '6px 0' } }, h('button', { class: 'btn small', onclick: () => api.openExternal(url) }, label), h('button', { class: 'btn small', title: 'Adika ny rohy hozaraina', onclick: () => copyUrl(url) }, '⧉ Adika'), h('span', { style: { color: 'var(--mut)', fontSize: '12px' } }, url));
  m.append(h('div', { class: 'view' }, h('div', { class: 'toolbar' }, h('b', {}, 'Momba ny application')),
    h('div', { class: 'about' },
      h('img', { class: 'logo', src: 'icon.png', alt: '' }),
      h('h1', {}, 'Baiboly sy Fihirana Advantista'),
      h('p', {}, 'Novolavolain\'i Sitraka Nambinintsoa'),
      h('p', {}, h('a', { href: '#', style: { color: 'var(--acc)' }, onclick: (e) => { e.preventDefault(); api.openExternal('mailto:sitraka0417@gmail.com'); } }, 'sitraka0417@gmail.com')),
      h('p', {}, h('a', { href: '#', style: { color: 'var(--acc)' }, onclick: (e) => { e.preventDefault(); api.openExternal('tel:0348017559'); } }, '034 80 175 59')),
      h('p', { class: 'desc' }, 'Ahitanao ny Baiboly version samihafa sy ny fihirana Advantista ary ny fihirana an\'ny ankizy.'),
      h('p', { style: { color: 'var(--mut)', marginTop: '18px' } }, 'Version ' + ver),
      h('h3', { style: { marginTop: '22px' } }, 'Rohy hampidinana'),
      link('Windows (installer)', LINKS.windows),
      link('Android (APK)', LINKS.android))));
}

// ---------------------------------------------------------------- clavier global
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && !e.altKey && (e.key === '+' || e.key === '=' || e.key === '-')) { e.preventDefault(); Proj.bump(e.key === '-' ? -10 : 10); return; }
  if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); Proj.bump(e.key === 'ArrowUp' ? 10 : -10); return; }
  if (e.ctrlKey && !e.altKey && e.code === 'Space') { e.preventDefault(); AudioMgr.toggle(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 'k' && App.view === 'bible') { e.preventDefault(); Bible.focusPick(); return; }
  if (isTyping(e) || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key;
  if (k === '<' || k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); Proj.step(-1); }
  else if (k === '>' || k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); Proj.step(1); }
  else if ((k === 'ArrowDown' || k === 'ArrowUp') && Proj.mode === 'hymn' && App.view !== 'bible') { e.preventDefault(); Proj.step(k === 'ArrowDown' ? 1 : -1); }
  else if (k === 'r' || k === 'R') { if (Proj.mode === 'hymn') { e.preventDefault(); Proj.hymnR(); } }
  else if (k === 'b' || k === 'B') { Proj.toggleBlack(); }
  else if (k === '+' || k === '=') { Proj.bump(10); }
  else if (k === '-') { Proj.bump(-10); }
  else if (k === 'ArrowDown' && App.view === 'bible') { e.preventDefault(); Bible.stepVerse(1); }
  else if (k === 'ArrowUp' && App.view === 'bible') { e.preventDefault(); Bible.stepVerse(-1); }
  else if (k === 'Escape' && App.view === 'bible' && Bible.menuOn) { Bible.clearSel(); }
  else if (k === '/' && App.view === 'bible') { e.preventDefault(); Bible.focusPick(); }
});

// ---------------------------------------------------------------- démarrage
(async function boot() {
  await App.load();
  App.applyTheme();
  App.projOpen = await api.proj.isOpen();
  buildSide();
  Proj.buildDock($('#dock'));
  window.addEventListener('beforeunload', () => App.saveNow());
  App.go('bible');
})();
