'use strict';
/**
 * Audio (Baiboly + Fihirana) : lecture des rohy CSV, fampidinana (queue), fitahirizana ao amin'ny AppData.
 * Rafitra dossier mitovy amin'ny telecharger_audio.py :
 *   Baiboly/<GROUP>/<booknum>_<Boky>/<001>.mp3      Fihirana/<GROUP>/<001> - <Lohateny>.mp3
 */
const { app, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { pathToFileURL } = require('url');

const UA = 'Mozilla/5.0 (FihiranaBaiboly)';
const MAX_PARALLEL = 3;
const CATS = [
  { id: 'b:MG65', type: 'b', group: 'MG65', label: 'Baiboly Malagasy (MG65)' },
  { id: 'b:KJV', type: 'b', group: 'KJV', label: 'Baiboly Anglisy (KJV)' },
  { id: 'b:LSG', type: 'b', group: 'LSG', label: 'Baiboly Frantsay (LSG)' },
  { id: 'h:MG', type: 'h', group: 'MG', label: 'Fihirana Malagasy' },
  { id: 'h:EN', type: 'h', group: 'EN', label: 'Fihirana Anglisy' }
];

let DIR = '';
let emit = () => {};
const ITEMS = new Map(); // key -> item
const queue = [];
const state = new Map(); // key -> { state, done, total, err, offline }
const active = new Map(); // key -> AbortController
let running = 0;
let paused = false;
let okCount = 0;
let badCount = 0;

// ------------------------------------------------------------------ CSV
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() || []).map((k) => k.trim());
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] || '').trim()])));
}

function safe(s, n) {
  s = String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().replace(/\s+/g, ' ').slice(0, n || 60).trim();
  return s || 'x';
}
const pad3 = (n) => String(parseInt(n, 10) || 0).padStart(3, '0');

function init(dataDir, emitFn) {
  emit = emitFn || emit;
  DIR = path.join(app.getPath('userData'), 'audio');
  fs.mkdirSync(DIR, { recursive: true });
  ITEMS.clear();
  const rows = [];
  for (const f of ['liens_baiboly_audio.csv', 'liens_fihirana_audio.csv']) {
    try { rows.push(...parseCsv(fs.readFileSync(path.join(dataDir, f), 'utf8'))); } catch (e) { /* rakitra tsy hita */ }
  }
  // ordre canonique des livres : booknum croissant -> index 1..66
  const order = {};
  for (const r of rows) {
    if (r.type !== 'baiboly') continue;
    (order[r.group] ||= new Set()).add(parseInt(r.booknum, 10) || 0);
  }
  const bidxOf = {};
  for (const g of Object.keys(order)) {
    const arr = [...order[g]].sort((a, b) => a - b);
    bidxOf[g] = Object.fromEntries(arr.map((n, i) => [n, i + 1]));
  }
  for (const r of rows) {
    const num = parseInt(r.number, 10);
    if (!r.url || !num) continue;
    let it;
    if (r.type === 'baiboly') {
      const bn = parseInt(r.booknum, 10) || 0;
      const bidx = (bidxOf[r.group] || {})[bn] || 0;
      it = {
        key: 'b|' + r.group + '|' + bidx + '|' + num, cat: 'b:' + r.group, type: 'b', group: r.group, bidx, number: num,
        title: r.title || (r.book + ' ' + num), url: r.url, url2: r.url2 || '',
        rel: path.join('Baiboly', r.group, bn + '_' + safe(r.book, 30), pad3(num) + '.mp3')
      };
    } else {
      it = {
        key: 'h|' + r.group + '|' + num, cat: 'h:' + r.group, type: 'h', group: r.group, bidx: 0, number: num,
        title: r.title || ('Hira ' + num), url: r.url, url2: r.url2 || '',
        rel: path.join('Fihirana', r.group, pad3(num) + ' - ' + safe(r.title) + '.mp3')
      };
    }
    ITEMS.set(it.key, it);
  }
}

const fileOf = (it) => path.join(DIR, it.rel);
function exists(it) {
  try { return fs.statSync(fileOf(it)).size > 2000; } catch (e) { return false; }
}
function sizeOf(it) {
  try { return fs.statSync(fileOf(it)).size; } catch (e) { return 0; }
}

// ------------------------------------------------------------------ fampidinana
function driveConfirmUrl(html, url) {
  const f = html.match(/<form[^>]+id="download-form"[^>]+action="([^"]+)"/);
  if (f) {
    try {
      const u = new URL(f[1].replace(/&amp;/g, '&'));
      for (const m of html.matchAll(/<input[^>]+type="hidden"[^>]+name="([^"]+)"[^>]+value="([^"]*)"/g)) u.searchParams.set(m[1], m[2]);
      return u.toString();
    } catch (e) { /* tohizana */ }
  }
  const m = html.match(/confirm=([0-9A-Za-z_-]+)/);
  return m ? url + '&confirm=' + m[1] : null;
}

async function fetchTo(url, dest, onProg, signal, depth) {
  const res = await net.fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.startsWith('text/html')) {
    const html = await res.text();
    if (depth < 2 && /google\.com/.test(url)) {
      const u = driveConfirmUrl(html, url);
      if (u) return fetchTo(u, dest, onProg, signal, depth + 1);
    }
    throw new Error('pejy HTML (tsy rakitra audio)');
  }
  const total = Number(res.headers.get('content-length')) || 0;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const part = dest + '.part';
  let done = 0;
  const rs = Readable.fromWeb(res.body);
  rs.on('data', (b) => { done += b.length; onProg(done, total); });
  try {
    await pipeline(rs, fs.createWriteStream(part));
  } catch (e) {
    fs.rmSync(part, { force: true });
    throw e;
  }
  if (fs.statSync(part).size < 2000) { fs.rmSync(part, { force: true }); throw new Error('rakitra kely loatra'); }
  fs.renameSync(part, dest);
}

const isNetErr = (e) => /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED|ERR_CONNECTION|ERR_PROXY|ERR_ADDRESS_UNREACHABLE|ERR_TIMED_OUT|fetch failed/i.test(String(e && e.message));
const cleanUrl = (u) => { try { return encodeURI(decodeURI(u)); } catch (e) { return u; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function downloadItem(it, signal, onProg) {
  const dest = fileOf(it);
  let last = null;
  for (const u of [it.url, it.url2].filter(Boolean)) {
    for (let k = 0; k < 2; k++) {
      if (signal.aborted) throw new Error('aborted');
      if (!net.isOnline()) { const e = new Error('Tsy misy fifandraisana internet'); e.offline = true; throw e; }
      try {
        await fetchTo(cleanUrl(u), dest, onProg, signal, 0);
        return;
      } catch (e) {
        if (signal.aborted) throw new Error('aborted');
        last = e;
        if (isNetErr(e) && !net.isOnline()) { e.offline = true; throw e; }
        await sleep(900 * (k + 1));
      }
    }
  }
  throw last || new Error('tsy misy rohy');
}

function queueInfo() {
  return { pending: queue.length, active: running, ok: okCount, bad: badCount, paused };
}
function emitQueue() { emit({ type: 'queue', ...queueInfo(), idle: !queue.length && !running }); }

async function run(it) {
  running++;
  const ctl = new AbortController();
  active.set(it.key, ctl);
  let lastEmit = 0;
  state.set(it.key, { state: 'downloading', done: 0, total: 0 });
  emit({ type: 'item', key: it.key, state: 'downloading', done: 0, total: 0 });
  try {
    await downloadItem(it, ctl.signal, (done, total) => {
      const now = Date.now();
      if (now - lastEmit < 150) return;
      lastEmit = now;
      emit({ type: 'item', key: it.key, state: 'downloading', done, total });
    });
    state.delete(it.key);
    okCount++;
    emit({ type: 'item', key: it.key, state: 'done', url: pathToFileURL(fileOf(it)).href });
  } catch (e) {
    if (ctl.signal.aborted) {
      state.delete(it.key);
      emit({ type: 'item', key: it.key, state: 'cancelled' });
    } else {
      badCount++;
      const msg = e.offline ? 'Tsy misy fifandraisana internet' : String((e && e.message) || e).slice(0, 120);
      state.set(it.key, { state: 'error', err: msg, offline: !!e.offline });
      emit({ type: 'item', key: it.key, state: 'error', err: msg, offline: !!e.offline });
    }
  } finally {
    running--;
    active.delete(it.key);
    pump();
    emitQueue();
  }
}

function pump() {
  while (!paused && running < MAX_PARALLEL && queue.length) run(queue.shift());
}

function enqueue(items) {
  for (const it of items) {
    if (exists(it)) continue;
    const st = state.get(it.key);
    if (st && (st.state === 'queued' || st.state === 'downloading')) continue;
    state.set(it.key, { state: 'queued' });
    queue.push(it);
    emit({ type: 'item', key: it.key, state: 'queued' });
  }
  pump();
  emitQueue();
}

// ------------------------------------------------------------------ API
function itemsOf(catId) {
  const parts = String(catId).split(':'); // b:MG65[:ot|nt] / h:MG
  const base = parts[0] + ':' + parts[1];
  const out = [];
  for (const it of ITEMS.values()) {
    if (it.cat !== base) continue;
    if (parts[2] === 'ot' && it.bidx > 39) continue;
    if (parts[2] === 'nt' && it.bidx <= 39) continue;
    out.push(it);
  }
  out.sort((a, b) => a.bidx - b.bidx || a.number - b.number);
  return out;
}

function stats() {
  const cats = [];
  for (const c of CATS) {
    const items = itemsOf(c.id);
    if (!items.length) continue;
    let done = 0;
    let bytes = 0;
    const part = { ot: { total: 0, done: 0 }, nt: { total: 0, done: 0 } };
    for (const it of items) {
      const sz = sizeOf(it);
      const ok = sz > 2000;
      if (ok) { done++; bytes += sz; }
      if (c.type === 'b') {
        const p = it.bidx > 39 ? part.nt : part.ot;
        p.total++;
        if (ok) p.done++;
      }
    }
    cats.push({ ...c, total: items.length, done, bytes, ot: c.type === 'b' ? part.ot : null, nt: c.type === 'b' ? part.nt : null });
  }
  const failed = [...state.values()].filter((s) => s.state === 'error').length;
  return { dir: DIR, cats, queue: { ...queueInfo(), failed }, linked: ITEMS.size };
}

function resolve(d) {
  if (!d) return null;
  const key = d.type === 'b' ? 'b|' + d.group + '|' + d.bidx + '|' + d.number : 'h|' + d.group + '|' + d.number;
  const it = ITEMS.get(key);
  if (!it) return null;
  const ok = exists(it);
  const st = state.get(key);
  return { key, title: it.title, exists: ok, url: ok ? pathToFileURL(fileOf(it)).href : '', state: st ? st.state : '', err: st && st.err ? st.err : '' };
}

function registerIpc(ipcMain) {
  ipcMain.handle('audio:stats', () => stats());
  ipcMain.handle('audio:resolve', (e, d) => resolve(d));
  ipcMain.handle('audio:online', () => net.isOnline());
  ipcMain.handle('audio:download', (e, key) => {
    const it = ITEMS.get(String(key));
    if (!it || exists(it)) return false;
    const st = state.get(it.key);
    if (st && st.state === 'downloading') return true;
    const qi = queue.indexOf(it);
    if (qi >= 0) queue.splice(qi, 1);
    run(it); // tout de suite, sans attendre la file
    return true;
  });
  ipcMain.handle('audio:downloadCat', (e, id) => { enqueue(itemsOf(id)); return true; });
  ipcMain.handle('audio:pause', () => { paused = true; emitQueue(); return true; });
  ipcMain.handle('audio:resume', () => { paused = false; pump(); emitQueue(); return true; });
  ipcMain.handle('audio:cancel', () => {
    for (const it of queue.splice(0)) { state.delete(it.key); emit({ type: 'item', key: it.key, state: 'cancelled' }); }
    for (const c of active.values()) c.abort();
    paused = false;
    emitQueue();
    return true;
  });
  ipcMain.handle('audio:retry', () => {
    const items = [];
    for (const [k, s] of state) if (s.state === 'error') { const it = ITEMS.get(k); if (it) items.push(it); state.delete(k); }
    badCount = 0;
    paused = false;
    enqueue(items);
    return items.length;
  });
  ipcMain.handle('audio:deleteCat', (e, id) => {
    let n = 0;
    for (const it of itemsOf(id)) {
      try { if (fs.existsSync(fileOf(it))) { fs.rmSync(fileOf(it), { force: true }); n++; } } catch (er) { /* tohizana */ }
    }
    return n;
  });
  ipcMain.handle('audio:openDir', () => { fs.mkdirSync(DIR, { recursive: true }); return shell.openPath(DIR); });
}

module.exports = { init, registerIpc, _items: ITEMS };
