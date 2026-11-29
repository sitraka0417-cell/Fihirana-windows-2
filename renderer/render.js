'use strict';
// Rendu d'une « scène » de projection (utilisé par l'aperçu ET par l'écran de projection).
(function () {
  const ALLOWED = new Set(['B', 'I', 'U', 'STRONG', 'EM', 'SPAN', 'BR', 'DIV', 'P', 'FONT', 'H1', 'H2', 'H3', 'SUB', 'SUP']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'SVG', 'IMG', 'VIDEO', 'AUDIO', 'FORM', 'INPUT']);
  const TEXT_SHADOW = '0 0 .06em #000, .03em .03em 0 #000, -.03em .03em 0 #000, .03em -.03em 0 #000, -.03em -.03em 0 #000, 0 .05em .2em rgba(0,0,0,.95), 0 0 .5em rgba(0,0,0,.7)';
  const LOGO_SVG = '<svg viewBox="0 0 1000 900" xmlns="http://www.w3.org/2000/svg">'
    + '<defs><radialGradient id="lgb" cx="50%" cy="30%" r="75%"><stop offset="0" stop-color="#1aa6c8"/><stop offset="1" stop-color="#0a2a5e"/></radialGradient>'
    + '<linearGradient id="lgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#e0a000"/></linearGradient>'
    + '<linearGradient id="lgr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16407e"/><stop offset="1" stop-color="#0a1f4a"/></linearGradient></defs>'
    + '<circle cx="500" cy="330" r="300" fill="url(#lgb)" stroke="url(#lgg)" stroke-width="16"/>'
    + '<g transform="translate(197.6 25) scale(5.6)"><path fill="#fff" d="M54,40 C47,35 38,34 29,35.5 L29,70 C38,68.5 47,69.5 54,74.5 C61,69.5 70,68.5 79,70 L79,35.5 C70,34 61,35 54,40 Z"/>'
    + '<path stroke="#0a2a5e" stroke-width="1" fill="none" d="M54,41 L54,73"/>'
    + '<path fill="#fbbf24" d="M58,26 L58,44 C56.8,43.2 55.2,43 54,43.6 C52,44.6 51.5,47 53.2,48.2 C55,49.4 57.6,48.6 58.6,46.4 C58.9,45.8 59,45.2 59,44.6 L59,29 L67,27.4 L67,38 C65.8,37.2 64.2,37 63,37.6 C61,38.6 60.5,41 62.2,42.2 C64,43.4 66.6,42.6 67.6,40.4 C67.9,39.8 68,39.2 68,38.6 L68,24 Z"/></g>'
    + '<rect x="60" y="640" width="880" height="150" rx="34" fill="url(#lgr)" stroke="url(#lgg)" stroke-width="8"/>'
    + '<text x="500" y="742" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-style="italic" font-weight="700" font-size="84" fill="#fff">Fihirana/Baiboly <tspan fill="#fbbf24">SDA</tspan></text>'
    + '<rect x="250" y="808" width="500" height="62" rx="31" fill="#0b2a5c" stroke="#fbbf24" stroke-width="5"/>'
    + '<text x="500" y="851" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-style="italic" font-size="38" fill="#fff">By Sitraka Nambinintsoa</text></svg>';
  let LOGO_FAIL = false;
  const STYLE_OK = ['color', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-align', 'background-color'];

  /** Nettoie le HTML saisi par l'utilisateur (tetikasa) : balises et styles autorisés seulement. */
  function sanitize(html) {
    const doc = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html');
    (function walk(node) {
      for (const c of Array.from(node.childNodes)) {
        if (c.nodeType === 3) continue;
        if (c.nodeType !== 1) { c.remove(); continue; }
        if (DROP.has(c.tagName.toUpperCase())) { c.remove(); continue; }
        if (!ALLOWED.has(c.tagName)) {
          walk(c);
          while (c.firstChild) node.insertBefore(c.firstChild, c);
          c.remove();
          continue;
        }
        for (const a of Array.from(c.attributes)) {
          if (a.name === 'style') {
            const keep = [];
            for (const p of STYLE_OK) {
              const v = c.style.getPropertyValue(p);
              if (v && !/url\(|expression|javascript|@import/i.test(v)) keep.push(p + ':' + v);
            }
            c.setAttribute('style', keep.join(';'));
          } else if (!(a.name === 'color' && c.tagName === 'FONT')) {
            c.removeAttribute(a.name);
          }
        }
        walk(c);
      }
    })(doc.body);
    return doc.body.innerHTML;
  }

  function div(cls) {
    const d = document.createElement('div');
    d.className = cls;
    return d;
  }

  /** Écran d'accueil / « mainty » : logo (renderer/logo.png si présent, sinon logo vectoriel intégré). */
  function logoEl() {
    const d = div('st-logo');
    if (LOGO_FAIL) { d.innerHTML = LOGO_SVG; return d; }
    const i = document.createElement('img');
    i.src = 'logo.png';
    i.draggable = false;
    i.onerror = () => { LOGO_FAIL = true; d.textContent = ''; d.innerHTML = LOGO_SVG; };
    d.append(i);
    return d;
  }

  function bgKey(bg) {
    return bg && bg.url ? [bg.type, bg.url, bg.fit, bg.zoom, bg.x, bg.y].join('|') : 'none';
  }

  function buildBg(layer, bg) {
    layer.textContent = '';
    if (!bg || !bg.url) return;
    let m;
    if (bg.type === 'video') {
      m = document.createElement('video');
      m.src = bg.url;
      m.autoplay = true;
      m.loop = true;
      m.muted = true;
      m.playsInline = true;
      const p = m.play && m.play();
      if (p && p.catch) p.catch(() => {});
    } else {
      m = document.createElement('img');
      m.src = bg.url;
      m.draggable = false;
    }
    m.className = 'bgmedia';
    const x = bg.x == null ? 50 : bg.x;
    const y = bg.y == null ? 50 : bg.y;
    m.style.objectFit = bg.fit || 'cover';
    m.style.objectPosition = x + '% ' + y + '%';
    m.style.transformOrigin = x + '% ' + y + '%';
    m.style.transform = 'scale(' + (bg.zoom || 1) + ')';
    layer.append(m);
  }

  function ensure(root) {
    if (root.__stage) return root.__stage;
    root.classList.add('stage');
    root.textContent = '';
    const S = { bg: div('st-bg'), dim: div('st-dim'), scrim: div('st-scrim'), content: div('st-content'), bgkey: '' };
    root.append(S.bg, S.dim, S.scrim, S.content);
    root.__stage = S;
    return S;
  }

  /** Plus grande taille de police (<= max) qui tient dans la boîte. */
  function fit(box, el, maxPx) {
    let lo = 8;
    let hi = Math.max(10, maxPx);
    const W = box.clientWidth;
    const H = box.clientHeight;
    if (!W || !H) { el.style.fontSize = hi + 'px'; return; }
    for (let i = 0; i < 13; i++) {
      const mid = (lo + hi) / 2;
      el.style.fontSize = mid + 'px';
      if (el.offsetHeight <= H && el.scrollWidth <= W + 1) lo = mid; else hi = mid;
    }
    el.style.fontSize = lo + 'px';
  }

  function applyStyle(el, st) {
    st = st || {};
    el.style.fontFamily = st.font ? "'" + st.font + "', 'Segoe UI', Arial, sans-serif" : '';
    el.style.fontWeight = st.weight || '700';
    el.style.fontStyle = st.italic ? 'italic' : 'normal';
    el.style.color = st.color || '#ffffff';
    el.style.textAlign = st.align || 'center';
    el.style.lineHeight = String(st.line || 1.3);
    el.style.textShadow = st.shadow === false ? 'none' : TEXT_SHADOW;
  }

  function render(root, scene) {
    const S = ensure(root);
    scene = scene || { kind: 'blank' };
    const blank = scene.kind === 'blank';
    root.classList.toggle('blank', blank);
    const k = bgKey(scene.bg);
    if (k !== S.bgkey) { buildBg(S.bg, scene.bg); S.bgkey = k; }
    const dim = scene.bg && scene.bg.dim != null ? scene.bg.dim : 0.3;
    S.dim.style.background = 'rgba(0,0,0,' + dim + ')';
    S.content.textContent = '';
    if (blank) { S.content.append(logoEl()); return; }

    const H = root.clientHeight || 1080;
    const st = scene.style || {};
    const base = H * ((st.size || 9) / 100) * ((scene.scale || 100) / 100);
    const small = H * 0.032;

    if (scene.kind === 'hymn') {
      const head = div('st-head');
      head.textContent = scene.head || '';
      head.style.fontSize = H * 0.036 + 'px';
      head.style.fontFamily = st.font ? "'" + st.font + "', 'Segoe UI', Arial, sans-serif" : '';
      head.style.textShadow = TEXT_SHADOW;
      const main = div('st-main');
      const label = div('st-label ' + (scene.isRefrain ? 'refrain' : 'verse'));
      const lc = scene.isRefrain ? '#2dd4bf' : '#ffb300';
      label.textContent = scene.isRefrain ? 'REFRAIN' : (scene.label || '');
      label.style.fontSize = H * (scene.isRefrain ? 0.042 : 0.052) + 'px';
      label.style.color = lc;
      label.style.borderColor = lc;
      const txt = div('txt');
      txt.textContent = scene.text || '';
      applyStyle(txt, st);
      if (scene.isRefrain) txt.style.fontStyle = 'italic';
      main.append(label, txt);
      S.content.append(head, main);
      fit(main, txt, base);
    } else if (scene.kind === 'hymntitle') {
      const main = div('st-main');
      const num = div('st-num');
      num.textContent = 'N° ' + scene.num;
      num.style.fontSize = H * 0.06 + 'px';
      const tb = div('st-tbox');
      const txt = div('txt');
      txt.textContent = scene.title || '';
      applyStyle(txt, st);
      txt.style.fontWeight = '800';
      tb.append(txt);
      const meta = div('st-meta');
      if (scene.author) {
        const a = div('st-author');
        a.textContent = scene.author;
        a.style.fontSize = H * 0.042 + 'px';
        a.style.textShadow = TEXT_SHADOW;
        meta.append(a);
      }
      if (scene.key) {
        const k = div('st-key');
        k.textContent = 'Tonalité : ' + scene.key;
        k.style.fontSize = H * 0.04 + 'px';
        meta.append(k);
      }
      main.append(num, tb, meta);
      S.content.append(main);
      fit(tb, txt, base * 1.15);
    } else if (scene.kind === 'bible') {
      const main = div('st-main');
      const txt = div('txt');
      txt.textContent = scene.text || '';
      if (scene.rtl) txt.dir = 'rtl';
      applyStyle(txt, st);
      main.append(txt);
      const ref = div('st-ref');
      ref.textContent = scene.ref || '';
      ref.style.fontSize = H * 0.05 + 'px';
      ref.style.color = '#ffd36b';
      ref.style.fontFamily = st.font ? "'" + st.font + "', 'Segoe UI', Arial, sans-serif" : '';
      ref.style.textShadow = TEXT_SHADOW;
      S.content.append(ref, main);
      fit(main, txt, base);
    } else if (scene.kind === 'text') {
      const main = div('st-main');
      const txt = div('txt');
      applyStyle(txt, st);
      txt.style.whiteSpace = 'normal';
      if (scene.align) txt.style.textAlign = scene.align;
      if (scene.title) {
        const t = div('tx-title');
        t.textContent = scene.title;
        if (scene.titleColor) t.style.color = scene.titleColor;
        txt.append(t);
      }
      if (scene.sub) {
        const s = div('tx-sub');
        s.textContent = scene.sub;
        if (scene.subColor) s.style.color = scene.subColor;
        txt.append(s);
      }
      if (scene.html) {
        const b = div('tx-body');
        b.innerHTML = sanitize(scene.html);
        txt.append(b);
      }
      main.append(txt);
      S.content.append(main);
      fit(main, txt, base);
    }
  }

  window.Scene = { render, sanitize };
})();
