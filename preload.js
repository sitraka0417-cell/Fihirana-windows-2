'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch, ...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('api', {
  db: {
    meta: () => inv('db:meta'),
    hymns: (lang) => inv('db:hymns', lang),
    stanzas: (lang, num) => inv('db:stanzas', lang, num),
    lyricsSearch: (lang, q) => inv('db:lyrics', lang, q),
    chapter: (tr, b, c) => inv('db:chapter', tr, b, c),
    verse: (tr, b, c, v) => inv('db:verse', tr, b, c, v),
    verseCount: (tr, b, c) => inv('db:verseCount', tr, b, c),
    compare: (trs, b, c) => inv('db:compare', trs, b, c),
    search: (tr, q, from, to) => inv('db:search', tr, q, from, to),
    resolveRef: (tr, q) => inv('db:resolveRef', tr, q)
  },
  store: {
    load: () => inv('store:load'),
    save: (o) => inv('store:save', o)
  },
  proj: {
    displays: () => inv('proj:displays'),
    open: (displayId) => inv('proj:open', displayId),
    close: () => inv('proj:close'),
    isOpen: () => inv('proj:isOpen'),
    scene: (s) => ipcRenderer.send('proj:scene', s),
    last: () => inv('proj:last'),
    onScene: (cb) => ipcRenderer.on('proj:scene', (e, s) => cb(s)),
    onState: (cb) => ipcRenderer.on('proj:state', (e, v) => cb(v))
  },
  remote: {
    info: () => inv('remote:info'),
    setEnabled: (b) => inv('remote:setEnabled', b),
    newPin: () => inv('remote:newPin'),
    state: (s) => ipcRenderer.send('remote:state', s),
    onCmd: (cb) => ipcRenderer.on('remote:cmd', (e, c) => cb(c)),
    onQuery: (cb) => ipcRenderer.on('remote:query', (e, q) => cb(q)),
    reply: (id, data) => ipcRenderer.send('remote:reply', { id, data })
  },
  audio: {
    stats: () => inv('audio:stats'),
    resolve: (d) => inv('audio:resolve', d),
    online: () => inv('audio:online'),
    download: (key) => inv('audio:download', key),
    downloadCat: (id) => inv('audio:downloadCat', id),
    pause: () => inv('audio:pause'),
    resume: () => inv('audio:resume'),
    cancel: () => inv('audio:cancel'),
    retry: () => inv('audio:retry'),
    deleteCat: (id) => inv('audio:deleteCat', id),
    openDir: () => inv('audio:openDir'),
    onEvent: (cb) => ipcRenderer.on('audio:ev', (e, m) => cb(m))
  },
  pickBackground: () => inv('dialog:bg'),
  builtinBackgrounds: () => inv('app:bgs'),
  exportData: () => inv('dialog:export'),
  importData: () => inv('dialog:import'),
  openExternal: (u) => inv('app:open', u),
  version: () => inv('app:version')
});
