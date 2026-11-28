'use strict';
// Rendu d'une « scène » de projection (utilisé par l'aperçu ET par l'écran de projection).
(function () {
  const ALLOWED = new Set(['B', 'I', 'U', 'STRONG', 'EM', 'SPAN', 'BR', 'DIV', 'P', 'FONT', 'H1', 'H2', 'H3', 'SUB', 'SUP']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'SVG', 'IMG', 'VIDEO', 'AUDIO', 'FORM', 'INPUT']);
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
    const S = { bg: div('st-bg'), dim: div('st-dim'), content: div('st-content'), bgkey: '' };
    root.append(S.bg, S.dim, S.content);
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
    el.style.textShadow = st.shadow === false ? 'none' : '0 0.04em 0.14em rgba(0,0,0,.9), 0 0 0.45em rgba(0,0,0,.65)';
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
    if (blank) return;

    const H = root.clientHeight || 1080;
    const st = scene.style || {};
    const base = H * ((st.size || 9) / 100) * ((scene.scale || 100) / 100);
    const small = H * 0.032;

    if (scene.kind === 'hymn') {
      const head = div('st-head');
      head.textContent = scene.head || '';
      head.style.fontSize = small + 'px';
      head.style.fontFamily = st.font ? "'" + st.font + "', 'Segoe UI', Arial, sans-serif" : '';
      head.style.textShadow = '0 0 .3em rgba(0,0,0,.8)';
      const main = div('st-main');
      const label = div('st-label');
      label.textContent = scene.label || '';
      label.style.fontSize = H * 0.04 + 'px';
      label.style.color = scene.isRefrain ? '#2dd4bf' : '#ffb300';
      label.style.textShadow = '0 0 .3em rgba(0,0,0,.8)';
      const txt = div('txt');
      txt.textContent = scene.text || '';
      applyStyle(txt, st);
      if (scene.isRefrain) txt.style.fontStyle = 'italic';
      main.append(label, txt);
      S.content.append(head, main);
      fit(main, txt, base);
    } else if (scene.kind === 'bible') {
      const main = div('st-main');
      const txt = div('txt');
      txt.textContent = scene.text || '';
      if (scene.rtl) txt.dir = 'rtl';
      applyStyle(txt, st);
      main.append(txt);
      const ref = div('st-ref');
      ref.textContent = scene.ref || '';
      ref.style.fontSize = H * 0.045 + 'px';
      ref.style.color = '#ffcf5a';
      ref.style.fontFamily = st.font ? "'" + st.font + "', 'Segoe UI', Arial, sans-serif" : '';
      ref.style.textShadow = '0 0 .3em rgba(0,0,0,.85)';
      S.content.append(main, ref);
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
