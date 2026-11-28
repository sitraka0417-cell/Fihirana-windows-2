'use strict';
// Accès en lecture seule à la base de contenu (Baiboly 6 versions + cantiques MG/FR/EN/Enfants).
const fs = require('fs');

let all = null; // (sql, params) => rows[]
let M = null; // métadonnées en cache
const hymnCache = {};
let bookIndex = [];

function setAdapter(fn) {
  all = fn;
}

async function init(file) {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  const sdb = new SQL.Database(fs.readFileSync(file));
  setAdapter((sql, params) => {
    const st = sdb.prepare(sql);
    try {
      st.bind(params || []);
      const out = [];
      while (st.step()) out.push(st.getAsObject());
      return out;
    } finally {
      st.free();
    }
  });
  build();
}

/** Même règle que l'appli Android : minuscules, sans accents, apostrophes -> espace. */
function norm(s) {
  if (!s) return '';
  s = String(s).toLowerCase().replace(/['’‘`ʼ´]/g, ' ');
  s = s.normalize('NFD').replace(/\p{M}/gu, '');
  s = s.replace(/[^\p{L}\p{N}_\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function terms(q) {
  return norm(q).split(' ').filter(Boolean);
}

function build() {
  const langs = all('SELECT code,name,short FROM hymn_langs ORDER BY ord');
  const trs = all('SELECT id,code,name,short,lang,rtl FROM bible_tr ORDER BY ord').map((t) => ({ ...t, rtl: !!t.rtl }));
  const books = all('SELECT book,abbr,color,chapters,ord FROM bible_books ORDER BY ord');
  const names = {};
  for (const r of all('SELECT tr,book,name FROM bible_book_names')) (names[r.tr] ||= {})[r.book] = r.name;
  const themes = {};
  for (const r of all('SELECT lang,id,name,parent FROM hymn_themes ORDER BY lang,id')) {
    (themes[r.lang] ||= []).push({ id: r.id, name: r.name, parent: r.parent });
  }
  M = { langs, trs, books, names, themes };
  bookIndex = [];
  for (const b of books) bookIndex.push({ n: norm(b.abbr).replace(/ /g, ''), book: b.book });
  for (const t of trs) for (const [b, nm] of Object.entries(names[t.id] || {})) bookIndex.push({ n: norm(nm).replace(/ /g, ''), book: Number(b), tr: t.id });
}

function meta() {
  return M;
}

function hymns(lang) {
  if (!hymnCache[lang]) {
    hymnCache[lang] = all('SELECT num,title,tnorm,key,author,theme,sub FROM hymns WHERE lang=? ORDER BY num', [lang]).map((r) => ({ lang, ...r }));
  }
  return hymnCache[lang];
}

function stanzas(lang, num) {
  return all('SELECT idx,kind,text FROM stanzas WHERE lang=? AND num=? ORDER BY idx', [lang, num]).map((r) => ({ kind: r.kind, text: r.text }));
}

function lyricsSearch(lang, q, limit = 150) {
  const ts = terms(q);
  if (!ts.length) return [];
  const where = ts.map(() => 'norm LIKE ?').join(' AND ');
  const rows = all(`SELECT num,text FROM stanzas WHERE lang=? AND ${where} ORDER BY num,idx LIMIT 600`, [lang, ...ts.map((t) => '%' + t + '%')]);
  const phrase = norm(q);
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (seen.has(r.num)) continue;
    seen.add(r.num);
    const lines = String(r.text).split('\n');
    const line = lines.find((l) => { const n = norm(l); return ts.some((t) => n.includes(t)); }) || lines[0];
    out.push({ num: r.num, snippet: line });
    if (out.length >= limit) break;
  }
  if (ts.length > 1) out.sort((a, b) => (norm(a.snippet).includes(phrase) ? 0 : 1) - (norm(b.snippet).includes(phrase) ? 0 : 1));
  return out;
}

function chapter(tr, book, ch) {
  return all('SELECT verse,text,heading,note FROM bible_verses WHERE tr=? AND book=? AND chapter=? ORDER BY verse', [tr, book, ch]);
}

function verse(tr, book, ch, v) {
  return all('SELECT verse,text,heading,note FROM bible_verses WHERE tr=? AND book=? AND chapter=? AND verse=?', [tr, book, ch, v])[0] || null;
}

function verseCount(tr, book, ch) {
  const r = all('SELECT MAX(verse) AS n FROM bible_verses WHERE tr=? AND book=? AND chapter=?', [tr, book, ch])[0];
  return r && r.n ? r.n : 0;
}

function compare(trIds, book, ch) {
  const out = {};
  for (const t of trIds) {
    const m = {};
    for (const r of chapter(t, book, ch)) m[r.verse] = r.text;
    out[t] = m;
  }
  return out;
}

function searchBible(tr, q, from, to, limit = 300) {
  const ts = terms(q);
  if (!ts.length) return { hits: [], total: 0 };
  const phrase = norm(q);
  const rows = all('SELECT book,chapter,verse,text FROM bible_verses WHERE tr=? AND book BETWEEN ? AND ? ORDER BY book,chapter,verse', [tr, from, to]);
  const hits = [];
  let total = 0;
  for (const r of rows) {
    const n = norm(r.text);
    let ok = true;
    for (const t of ts) if (!n.includes(t)) { ok = false; break; }
    if (ok) {
      total++;
      if (hits.length < limit) hits.push({ book: r.book, chapter: r.chapter, verse: r.verse, text: r.text });
    }
  }
  if (ts.length > 1) hits.sort((a, b) => (norm(a.text).includes(phrase) ? 0 : 1) - (norm(b.text).includes(phrase) ? 0 : 1));
  return { hits, total };
}

/** "Josoa 24", "Jaona 3:16", "1 Jaona 4:8-10" -> { book, chapter, verse, verseEnd } ou null */
function resolveRef(tr, input) {
  const m = /^\s*(.*?\D)\s*(\d{1,3})(?:\s*[:.,]\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?\s*$/.exec(input || '');
  if (!m) return null;
  const nb = norm(m[1]).replace(/ /g, '');
  if (nb.length < 2) return null;
  const ch = parseInt(m[2], 10);
  const v1 = m[3] ? parseInt(m[3], 10) : 0;
  const v2 = m[4] ? parseInt(m[4], 10) : 0;
  const own = Object.entries(M.names[tr] || {}).map(([b, nm]) => ({ n: norm(nm).replace(/ /g, ''), book: Number(b) }));
  const pool = own.concat(bookIndex);
  const hit = pool.find((p) => p.n === nb) || pool.find((p) => p.n.startsWith(nb));
  if (!hit) return null;
  const bk = M.books.find((b) => b.book === hit.book);
  if (!bk || ch < 1 || ch > bk.chapters) return null;
  return { book: hit.book, chapter: ch, verse: v1, verseEnd: v2 > v1 ? v2 : 0 };
}

module.exports = { init, setAdapter, build, norm, meta, hymns, stanzas, lyricsSearch, chapter, verse, verseCount, compare, searchBible, resolveRef };
