'use strict';
/**
 * Fanaraha-maso avy amin'ny finday : serveur HTTP kely eo amin'ny tambajotra eo an-toerana (Wi-Fi na hotspot).
 * - GET  /                 pejy finday (src/remote.html)
 * - GET  /events           SSE : sata-misy ankehitriny (slide, audio, fandaharana…)
 * - POST /api/cmd          baiko (manaraka, refrain, projeter…) alefa any amin'ny fenêtre fandaminana
 * - GET  /api/langs|hymns  hira (avy amin'ny fenêtre fandaminana : misy ny hira nampidirina sy novana)
 * - GET  /api/bmeta|chapter|bsearch   Baiboly (avy amin'ny base)
 * Ny PIN dia takiana amin'ny API rehetra.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const DB = require('./db');

let QR = null;
try { QR = require('qrcode'); } catch (e) { /* tsy ilaina : ny rohy ihany no miseho */ }

const DEFAULT_PORT = 8765;
let cfgFile = '';
let cfg = { enabled: true, pin: '', port: DEFAULT_PORT };
let getWin = () => null;
let server = null;
let curPort = 0;
let lastState = null;
let seq = 0;
const clients = new Set();
const pending = new Map();
const fails = new Map(); // ip -> { n, until }

const newPin = () => String(Math.floor(1000 + Math.random() * 9000));

function loadCfg(userData) {
  cfgFile = path.join(userData, 'remote.json');
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')) }; } catch (e) { /* voalohany */ }
  if (!/^\d{4}$/.test(String(cfg.pin))) cfg.pin = newPin();
  saveCfg();
}
function saveCfg() {
  try { fs.writeFileSync(cfgFile, JSON.stringify(cfg)); } catch (e) { /* tohizana */ }
}

function ips() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  const rank = (a) => (/^192\.168\./.test(a) ? 0 : /^10\./.test(a) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a) ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function authorized(req, u) {
  const ip = req.socket.remoteAddress || '?';
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return 429;
  const pin = req.headers['x-pin'] || u.searchParams.get('pin') || '';
  if (String(pin) === String(cfg.pin)) { fails.delete(ip); return 200; }
  const n = (f ? f.n : 0) + 1;
  fails.set(ip, { n, until: n >= 8 ? Date.now() + 60000 : 0 });
  return 401;
}

function askRenderer(payload, timeout = 4000) {
  const win = getWin();
  if (!win || win.isDestroyed()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = ++seq;
    const t = setTimeout(() => { pending.delete(id); resolve(null); }, timeout);
    pending.set(id, (data) => { clearTimeout(t); resolve(data); });
    win.webContents.send('remote:query', { id, ...payload });
  });
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

function broadcast() {
  if (!lastState) return;
  const line = 'data: ' + JSON.stringify(lastState) + '\n\n';
  for (const c of clients) { try { c.write(line); } catch (e) { clients.delete(c); } }
}

function bmeta(tr) {
  const M = DB.meta();
  const id = Number(tr) || (M.trs[0] && M.trs[0].id);
  const names = M.names[id] || {};
  const fallback = M.names[1] || {};
  return {
    tr: id,
    trs: M.trs.map((t) => ({ id: t.id, short: t.short, name: t.name })),
    books: M.books.map((b) => ({ book: b.book, name: names[b.book] || fallback[b.book] || b.abbr, chapters: b.chapters }))
  };
}

async function route(req, res) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
    try { return send(res, 200, fs.readFileSync(path.join(__dirname, 'remote.html')), 'text/html; charset=utf-8'); } catch (e) { return send(res, 500, 'remote.html tsy hita', 'text/plain'); }
  }
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  const a = authorized(req, u);
  if (a !== 200) return send(res, a, { error: a === 429 ? 'miandry kely' : 'PIN diso' });

  if (p === '/api/hello') return send(res, 200, { ok: true, port: curPort });
  if (p === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    clients.add(res);
    if (lastState) res.write('data: ' + JSON.stringify(lastState) + '\n\n');
    const ka = setInterval(() => { try { res.write(': ka\n\n'); } catch (e) { /* tohizana */ } }, 15000);
    req.on('close', () => { clearInterval(ka); clients.delete(res); });
    return undefined;
  }
  if (p === '/api/cmd' && req.method === 'POST') {
    const c = await readBody(req);
    const win = getWin();
    if (!c || typeof c.t !== 'string' || !win || win.isDestroyed()) return send(res, 400, { error: 'baiko diso' });
    win.webContents.send('remote:cmd', c);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/langs') return send(res, 200, (await askRenderer({ q: 'langs' })) || []);
  if (p === '/api/hymns') {
    return send(res, 200, (await askRenderer({ q: 'hymns', lang: u.searchParams.get('lang') || 'mg', text: u.searchParams.get('q') || '' })) || []);
  }
  if (p === '/api/bmeta') return send(res, 200, bmeta(u.searchParams.get('tr')));
  if (p === '/api/chapter') {
    const tr = Number(u.searchParams.get('tr'));
    const rows = DB.chapter(tr, Number(u.searchParams.get('book')), Number(u.searchParams.get('ch')));
    return send(res, 200, rows.map((r) => ({ verse: r.verse, text: r.text, heading: r.heading || '' })));
  }
  if (p === '/api/bsearch') {
    const tr = Number(u.searchParams.get('tr'));
    const q = u.searchParams.get('q') || '';
    const r = DB.resolveRef(tr, q);
    if (r) return send(res, 200, { ref: r });
    const s = DB.searchBible(tr, q, 0, 99999, 80);
    return send(res, 200, { hits: s.hits, total: s.total });
  }
  return send(res, 404, { error: 'tsy hita' });
}

function listen(port, tries) {
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => { route(req, res).catch(() => { try { send(res, 500, { error: 'hadisoana' }); } catch (e) { /* tohizana */ } }); });
    s.once('error', (e) => {
      if (e.code === 'EADDRINUSE' && tries > 0) resolve(listen(port + 1, tries - 1));
      else resolve(null);
    });
    s.listen(port, '0.0.0.0', () => { server = s; curPort = port; resolve(s); });
  });
}

async function start() {
  if (server) return true;
  const s = await listen(cfg.port || DEFAULT_PORT, 6);
  return !!s;
}
function stop() {
  for (const c of clients) { try { c.end(); } catch (e) { /* tohizana */ } }
  clients.clear();
  if (server) { server.close(); server = null; }
  curPort = 0;
}

async function info() {
  const urls = ips().map((ip) => 'http://' + ip + ':' + curPort);
  let qr = '';
  if (QR && urls[0] && server) {
    try { qr = await QR.toDataURL(urls[0] + '/?pin=' + cfg.pin, { margin: 1, width: 220 }); } catch (e) { /* tohizana */ }
  }
  return { enabled: !!cfg.enabled, running: !!server, port: curPort, pin: cfg.pin, urls, qr, clients: clients.size };
}

function init(userData, getWindow) {
  getWin = getWindow || getWin;
  loadCfg(userData);
}

function registerIpc(ipcMain) {
  ipcMain.on('remote:state', (e, s) => { lastState = s; broadcast(); });
  ipcMain.on('remote:reply', (e, m) => {
    const f = m && pending.get(m.id);
    if (f) { pending.delete(m.id); f(m.data); }
  });
  ipcMain.handle('remote:info', () => info());
  ipcMain.handle('remote:setEnabled', async (e, on) => {
    cfg.enabled = !!on;
    saveCfg();
    if (cfg.enabled) await start(); else stop();
    return info();
  });
  ipcMain.handle('remote:newPin', () => { cfg.pin = newPin(); saveCfg(); return info(); });
}

module.exports = { init, registerIpc, start, stop, isEnabled: () => !!cfg.enabled };
