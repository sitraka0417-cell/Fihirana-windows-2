'use strict';
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c.nodeType ? c : String(c));
  }
  return e;
}
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
function norm(s) {
  if (!s) return '';
  s = String(s).toLowerCase().replace(/['’‘`ʼ´]/g, ' ');
  s = s.normalize('NFD').replace(/\p{M}/gu, '');
  s = s.replace(/[^\p{L}\p{N}_\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
function isTyping(e) {
  const t = e.target;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
let toastTimer = null;
function toast(msg, ms) {
  let t = $('#toast');
  if (!t) { t = h('div', { id: 'toast' }); document.body.append(t); }
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2200);
}
/** Fenêtre modale. buttons = [{label, primary, danger, onClick: () => bool|undefined (false = ne pas fermer)}] */
function modal(opts) {
  const root = $('#modal-root');
  const close = () => { scrim.remove(); if (opts.onClose) opts.onClose(); };
  const foot = h('div', { class: 'mf' }, (opts.buttons || [{ label: 'Akatony' }]).map((b) => h('button', {
    class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''),
    onclick: async () => {
      let r = true;
      if (b.onClick) r = await b.onClick();
      if (r !== false) close();
    }
  }, b.label)));
  const box = h('div', { class: 'modal' + (opts.wide ? ' wide' : '') }, h('h3', {}, opts.title || ''), h('div', { class: 'mb' }, opts.body), foot);
  const scrim = h('div', { class: 'scrim', onmousedown: (e) => { if (e.target === scrim && !opts.sticky) close(); } }, box);
  root.append(scrim);
  return { close, el: box };
}
function confirmDlg(msg, okLabel) {
  return new Promise((res) => {
    modal({ title: 'Fanamarinana', body: h('p', {}, msg), buttons: [
      { label: 'Aoka ihany', onClick: () => res(false) },
      { label: okLabel || 'Eny', primary: true, onClick: () => res(true) }
    ], onClose: () => res(false) });
  });
}
function promptDlg(title, label, value) {
  return new Promise((res) => {
    const inp = h('input', { class: 'input', style: { width: '100%' }, value: value || '' });
    let done = false;
    const m = modal({ title, body: h('div', {}, h('label', { class: 'lbl' }, label), inp), buttons: [
      { label: 'Aoka ihany', onClick: () => { done = true; res(null); } },
      { label: 'Eny', primary: true, onClick: () => { done = true; res(inp.value.trim()); } }
    ], onClose: () => { if (!done) res(null); } });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { done = true; res(inp.value.trim()); m.close(); } });
  });
}
/** "Josoa 24:1-3,5" */
function refLabel(name, chapter, verses) {
  if (!verses || !verses.length) return name + ' ' + chapter;
  const s = Array.from(new Set(verses)).sort((a, b) => a - b);
  const parts = [];
  let start = s[0];
  let prev = s[0];
  for (let i = 1; i <= s.length; i++) {
    const cur = i < s.length ? s[i] : -1;
    if (cur !== prev + 1) { parts.push(start === prev ? String(start) : start + '-' + prev); start = cur; }
    prev = cur;
  }
  return name + ' ' + chapter + ':' + parts.join(',');
}
function scaleStage(box, inner) {
  const apply = () => { const w = box.clientWidth; if (w) inner.style.transform = 'scale(' + (w / 1920) + ')'; };
  new ResizeObserver(apply).observe(box);
  apply();
}
