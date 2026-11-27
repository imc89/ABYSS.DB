/* ================================================================
   Descripción de colección — botón "Leer descripción" en la ficha de colección.
   Lee window.COLLECTION_DESCRIPTIONS (public/data/collection-descriptions.js, ES/EN)
   y se engancha a #collectionDetailContent sin tocar app.js.
   La colección se identifica por el nombre de su imagen (sin extensión),
   por la clave del JS o por cualquier valor de "match".
   Al cambiar de idioma los textos se transforman con un efecto de letras.
   ================================================================ */
(() => {
  'use strict';

  const host = document.getElementById('collectionDetailContent');
  if (!host) return;

  const data = window.COLLECTION_DESCRIPTIONS || { ui: {}, collections: {} };
  if (!window.COLLECTION_DESCRIPTIONS) console.warn('[collection-info] Falta public/data/collection-descriptions.js');

  const collections = data.collections || {};
  const opened = new Set();
  let queued = false;

  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const getLang = () => ((document.documentElement.lang || 'es').toLowerCase().startsWith('en') ? 'en' : 'es');
  const norm = (s) => String(s || '').trim().toLowerCase();

  const ui = (key) => {
    const l = getLang();
    return (data.ui && ((data.ui[l] && data.ui[l][key]) || (data.ui.es && data.ui.es[key]))) || '';
  };

  const paragraphs = (entry) => {
    const raw = entry[getLang()] || entry.es || entry.en || [];
    return Array.isArray(raw) ? raw : String(raw).split(/\n{2,}/);
  };

  /* ---------- Efecto de letras (scramble) ---------- */

  const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/=';
  const KEEP = /[\s.,;:!?¡¿—–\-«»“”"'’()]/;
  const frames = new WeakMap();

  const stopScramble = (el) => {
    const id = frames.get(el);
    if (id) cancelAnimationFrame(id);
    frames.delete(el);
  };

  const setText = (el, to, animate) => {
    if (!el) return;
    stopScramble(el);
    const from = el.textContent;
    if (!animate || reduceMotion.matches || !from || from === to) {
      if (from !== to) el.textContent = to;
      return;
    }
    const n = to.length;
    const win = 16;
    const dur = Math.min(1500, 420 + n * 2.4);
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const front = Math.floor(p * (n + win));
      if (front - win >= n) {
        el.textContent = to;
        frames.delete(el);
        return;
      }
      let out = '';
      for (let i = 0; i < n; i++) {
        const ch = to[i];
        if (i < front - win) out += ch;
        else if (i < front) out += KEEP.test(ch) ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        else out += from[i] !== undefined ? from[i] : '';
      }
      el.textContent = out;
      frames.set(el, requestAnimationFrame(step));
    };
    frames.set(el, requestAnimationFrame(step));
  };

  /* ---------- Utilidades ---------- */

  const stemOf = (src) => {
    try {
      return decodeURIComponent(String(src).split(/[?#]/)[0].split('/').pop()).replace(/\.[^.]+$/, '');
    } catch (e) {
      return '';
    }
  };

  const findEntry = (card) => {
    const img = card.querySelector('.species-collection-detail-media img');
    const stem = img ? norm(stemOf(img.getAttribute('src'))) : '';
    const seen = new Set(stem ? [stem] : []);
    [card, host, host.parentElement].forEach((el) => {
      if (el && el.dataset) Object.values(el.dataset).forEach((v) => seen.add(norm(v)));
    });
    for (const key of Object.keys(collections)) {
      const names = [key].concat(collections[key].match || []).map(norm);
      if (names.some((n) => seen.has(n))) return { key, entry: collections[key] };
    }
    console.info('[collection-info] Sin descripción para esta colección. Imagen detectada:', stem || '(ninguna)');
    return null;
  };

  const ICON_BOOK =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 12h5"/></svg>';
  const ICON_WAVE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7c3-2 6 2 9 0s6-2 9 0M3 12c3-2 6 2 9 0s6-2 9 0M3 17c3-2 6 2 9 0s6-2 9 0"/></svg>';

  const makeBubbles = () => {
    const wrap = document.createElement('div');
    wrap.className = 'ci-bubbles';
    wrap.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 16; i++) {
      const b = document.createElement('i');
      b.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%');
      b.style.setProperty('--size', (1.5 + Math.random() * 2.6).toFixed(1) + 'px');
      b.style.setProperty('--dur', (9 + Math.random() * 9).toFixed(1) + 's');
      b.style.setProperty('--delay', (-Math.random() * 14).toFixed(1) + 's');
      b.style.setProperty('--drift', ((Math.random() - 0.5) * 60).toFixed(0) + 'px');
      wrap.append(b);
    }
    return wrap;
  };

  /* ---------- Contenido ---------- */

  const updateProgress = (card) => {
    const text = card.querySelector('.ci-text');
    const body = card.querySelector('.ci-body');
    if (!text || !body) return;
    const max = text.scrollHeight - text.clientHeight;
    body.style.setProperty('--p', max > 1 ? (text.scrollTop / max).toFixed(3) : '1');
    body.classList.toggle('is-scrollable', max > 1);
  };

  const fill = (card, entry, animate) => {
    const open = card.classList.contains('ci-desc-open');
    const overlay = card.querySelector('.ci-overlay');
    if (!overlay) return;
    const list = entry ? paragraphs(entry) : [ui('empty')];

    setText(card.querySelector('.ci-toggle-label'), ui('show'), animate && !open);
    setText(overlay.querySelector('.ci-title-text'), ui('title'), animate && open);
    setText(overlay.querySelector('.ci-back-label'), ui('back'), animate && open);
    setText(overlay.querySelector('.ci-hint'), ui('hint'), animate && open);

    overlay.setAttribute('aria-label', ui('region'));
    overlay.classList.toggle('is-empty', !entry);

    const text = overlay.querySelector('.ci-text');
    const current = text.querySelectorAll('p');
    if (current.length === list.length) {
      current.forEach((p, i) => setText(p, list[i], animate && open));
    } else {
      current.forEach(stopScramble);
      text.replaceChildren(
        ...list.map((t, i) => {
          const p = document.createElement('p');
          p.style.setProperty('--i', i);
          p.textContent = t;
          return p;
        })
      );
    }
    requestAnimationFrame(() => updateProgress(card));
  };

  const build = (card, key, entry) => {
    key = key || '';
    const block = document.createElement('div');
    block.className = 'ci-block';
    block.dataset.ciKey = key;
    block.innerHTML =
      '<button type="button" class="ci-toggle" aria-expanded="false">' + ICON_BOOK +
      '<span class="ci-toggle-label"></span><span class="ci-toggle-chev" aria-hidden="true"></span></button>';

    const overlay = document.createElement('div');
    overlay.className = 'ci-overlay';
    overlay.setAttribute('role', 'region');
    overlay.append(makeBubbles());
    const sheet = document.createElement('div');
    sheet.className = 'ci-sheet';
    sheet.innerHTML =
      '<div class="ci-sheet-head"><span class="ci-sheet-title">' + ICON_WAVE +
      '<b class="ci-title-text"></b></span></div>' +
      '<div class="ci-body"><span class="ci-rail" aria-hidden="true"><i></i></span><div class="ci-text" tabindex="0"></div></div>' +
      '<div class="ci-foot"><span class="ci-hint"></span>' +
      '<button type="button" class="ci-back"><span aria-hidden="true">←</span><span class="ci-back-label"></span></button></div>';
    overlay.append(sheet);

    const toggle = block.querySelector('.ci-toggle');
    const back = overlay.querySelector('.ci-back');
    const text = overlay.querySelector('.ci-text');

    const setOpen = (open, focus) => {
      card.classList.toggle('ci-desc-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (open) opened.add(key); else opened.delete(key);
      if (open) {
        text.scrollTop = 0;
        requestAnimationFrame(() => updateProgress(card));
      }
      if (focus) {
        if (open) {
          card.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
          back.focus({ preventScroll: true });
        } else {
          toggle.focus({ preventScroll: true });
        }
      }
    };

    toggle.addEventListener('click', () => setOpen(true, true));
    back.addEventListener('click', () => setOpen(false, true));
    text.addEventListener('scroll', () => updateProgress(card), { passive: true });
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false, true);
      }
    });

    card.classList.add('ci-card');
    card.dataset.ciKey = key;
    card.append(overlay);

    const copy = card.querySelector('.species-collection-detail-copy') || card;
    const heading = copy.querySelector('.species-collection-detail-heading');
    if (heading) heading.after(block); else copy.prepend(block);

    fill(card, entry, false);
    if (opened.has(key)) setOpen(true, false);
  };

  const scan = () => {
    queued = false;
    const cards = host.querySelectorAll('.species-collection-detail-card');
    if (cards.length && !host.dataset.ciLogged) {
      host.dataset.ciLogged = '1';
      console.info('[collection-info] Ficha de colección detectada. Claves en el JS:', Object.keys(collections));
    }
    cards.forEach((card) => {
      if (card.querySelector('.ci-overlay')) return;
      const found = findEntry(card);
      build(card, found ? found.key : '', found ? found.entry : null);
    });
  };

  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(scan);
  };

  const relabel = () => {
    host.querySelectorAll('.ci-card').forEach((card) => {
      fill(card, collections[card.dataset.ciKey] || null, true);
    });
  };

  /* Un único listener de resize (antes se añadía uno por cada ficha creada y nunca se quitaba). */
  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      host.querySelectorAll('.ci-card').forEach(updateProgress);
    });
  }, { passive: true });

  new MutationObserver((records) => {
    if (records.some((r) => !(r.target.closest && r.target.closest('.ci-overlay, .ci-block')))) schedule();
  }).observe(host, { childList: true, subtree: true });
  new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  console.info('[collection-info] módulo cargado');
  schedule();
})();
