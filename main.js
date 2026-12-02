'use strict';
const { app, BrowserWindow, ipcMain, screen, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const DB = require('./src/db');
const Store = require('./src/store');
const AudioStore = require('./src/audio');
const RemoteSrv = require('./src/remote');

const isDev = !app.isPackaged;
const resDir = (sub) => (isDev ? path.join(__dirname, sub) : path.join(process.resourcesPath, sub));
const PRELOAD = path.join(__dirname, 'preload.js');
const MIN_SPLASH_MS = 3200;

let splash = null;
let win = null;
let proj = null;
let lastScene = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}

function createSplash() {
  splash = new BrowserWindow({
    width: 640,
    height: 380,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    center: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  splash.loadFile(path.join(__dirname, 'renderer', 'splash.html'));
  return new Promise((resolve) => splash.once('ready-to-show', () => { splash.show(); resolve(); }));
}

function createMain() {
  win = new BrowserWindow({
    width: 1360,
    height: 840,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    backgroundColor: '#0e1114',
    title: 'Baiboly sy Fihirana Advantista',
    icon: path.join(__dirname, 'renderer', 'icon.png'),
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false }
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => {
    win = null;
    closeProj();
    app.quit();
  });
  return new Promise((resolve) => win.once('ready-to-show', resolve));
}

function displaysList() {
  const prim = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: 'Écran ' + (i + 1) + (d.id === prim ? ' (principal)' : '') + ' · ' + d.bounds.width + '×' + d.bounds.height,
    primary: d.id === prim
  }));
}

function closeProj() {
  if (proj && !proj.isDestroyed()) proj.destroy();
  proj = null;
}

function openProj(displayId) {
  closeProj();
  const target = screen.getAllDisplays().find((d) => String(d.id) === String(displayId));
  let opts;
  if (target) {
    const b = target.bounds;
    opts = { x: b.x, y: b.y, width: b.width, height: b.height, frame: false, alwaysOnTop: true, skipTaskbar: true, focusable: false };
  } else {
    opts = { width: 960, height: 540, title: 'Projection', frame: true };
  }
  proj = new BrowserWindow({
    ...opts,
    show: false,
    backgroundColor: '#000000',
    icon: path.join(__dirname, 'renderer', 'icon.png'),
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false }
  });
  proj.removeMenu();
  proj.loadFile(path.join(__dirname, 'renderer', 'projection.html'));
  proj.once('ready-to-show', () => {
    if (target) proj.setBounds(target.bounds);
    proj.show();
    if (target) proj.setAlwaysOnTop(true, 'screen-saver');
  });
  proj.on('closed', () => {
    proj = null;
    if (win && !win.isDestroyed()) win.webContents.send('proj:state', false);
  });
  if (win && !win.isDestroyed()) win.webContents.send('proj:state', true);
  return true;
}

function registerIpc() {
  ipcMain.handle('db:meta', () => DB.meta());
  ipcMain.handle('db:hymns', (e, lang) => DB.hymns(String(lang)));
  ipcMain.handle('db:stanzas', (e, lang, num) => DB.stanzas(String(lang), Number(num)));
  ipcMain.handle('db:lyrics', (e, lang, q) => DB.lyricsSearch(String(lang), String(q)));
  ipcMain.handle('db:chapter', (e, tr, b, c) => DB.chapter(Number(tr), Number(b), Number(c)));
  ipcMain.handle('db:verse', (e, tr, b, c, v) => DB.verse(Number(tr), Number(b), Number(c), Number(v)));
  ipcMain.handle('db:verseCount', (e, tr, b, c) => DB.verseCount(Number(tr), Number(b), Number(c)));
  ipcMain.handle('db:compare', (e, trs, b, c) => DB.compare((trs || []).map(Number), Number(b), Number(c)));
  ipcMain.handle('db:search', (e, tr, q, from, to) => DB.searchBible(Number(tr), String(q), Number(from), Number(to)));
  ipcMain.handle('db:resolveRef', (e, tr, q) => DB.resolveRef(Number(tr), String(q)));

  ipcMain.handle('store:load', () => Store.load());
  ipcMain.handle('store:save', (e, o) => Store.save(o));

  ipcMain.handle('proj:displays', () => displaysList());
  ipcMain.handle('proj:open', (e, id) => openProj(id));
  ipcMain.handle('proj:close', () => { closeProj(); return true; });
  ipcMain.handle('proj:isOpen', () => !!(proj && !proj.isDestroyed()));
  ipcMain.handle('proj:last', () => lastScene);
  ipcMain.on('proj:scene', (e, s) => {
    lastScene = s;
    if (proj && !proj.isDestroyed()) proj.webContents.send('proj:scene', s);
  });

  ipcMain.handle('dialog:bg', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Safidio ny sary na video',
      properties: ['openFile'],
      filters: [{ name: 'Sary / Video', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'mp4', 'webm', 'ogv', 'm4v', 'mov', 'avi', 'mkv'] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const src = r.filePaths[0];
    const ext = path.extname(src).toLowerCase().slice(1);
    const dir = path.join(app.getPath('userData'), 'backgrounds');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, Date.now() + '-' + path.basename(src).replace(/[^\w.\-]+/g, '_'));
    fs.copyFileSync(src, dest);
    const video = ['mp4', 'webm', 'ogv', 'm4v', 'mov', 'avi', 'mkv'].includes(ext);
    return { path: dest, url: pathToFileURL(dest).href, type: video ? 'video' : 'image', ext, name: path.basename(src) };
  });

  ipcMain.handle('app:bgs', () => {
    try {
      const dir = resDir('bg');
      return fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp|gif|mp4|webm)$/i.test(f)).sort().map((f) => ({
        name: f,
        url: pathToFileURL(path.join(dir, f)).href,
        type: /\.(mp4|webm)$/i.test(f) ? 'video' : 'image'
      }));
    } catch (e) {
      return [];
    }
  });

  ipcMain.handle('dialog:export', async () => {
    const r = await dialog.showSaveDialog(win, { title: 'Hitahiry ny angona', defaultPath: 'Baiboly-Fihirana-sauvegarde.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, JSON.stringify(Store.load(), null, 1));
    return true;
  });

  ipcMain.handle('dialog:import', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Hamerina angona', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    try {
      const o = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
      if (!o || typeof o !== 'object') return null;
      Store.save(o);
      return o;
    } catch (e) {
      return null;
    }
  });

  ipcMain.handle('app:open', (e, url) => {
    if (typeof url === 'string' && /^(https:|mailto:|tel:)/i.test(url)) {
      shell.openExternal(url);
      return true;
    }
    return false;
  });
  ipcMain.handle('app:version', () => app.getVersion());
}

if (gotLock) app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const t0 = Date.now();
  await createSplash();
  try {
    Store.init(app.getPath('userData'));
    await DB.init(path.join(resDir('data'), 'fihirana_baiboly.db'));
  } catch (e) {
    dialog.showErrorBox('Baiboly sy Fihirana', 'Tsy afaka nakaton ny angona:\n' + (e && e.message));
    app.quit();
    return;
  }
  AudioStore.init(resDir('data'), (m) => { if (win && !win.isDestroyed()) win.webContents.send('audio:ev', m); });
  registerIpc();
  AudioStore.registerIpc(ipcMain);
  RemoteSrv.init(app.getPath('userData'), () => win);
  RemoteSrv.registerIpc(ipcMain);
  await createMain();
  if (RemoteSrv.isEnabled()) RemoteSrv.start();
  const wait = Math.max(0, MIN_SPLASH_MS - (Date.now() - t0));
  setTimeout(() => {
    if (win) win.show();
    if (splash && !splash.isDestroyed()) splash.close();
    splash = null;
  }, wait);
});

app.on('window-all-closed', () => app.quit());
