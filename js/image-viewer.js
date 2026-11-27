/* Visor de imagen ampliada para la ficha de especie (.species-detail-media) y para la imagen
   compartida de la ficha de colección (.species-collection-detail-media).
   En la colección, cada especie con "marker" aparece como un punto sobre la imagen ampliada y el
   botón «Nombres» muestra/oculta el nombre de cada una (las etiquetas se reparten para no taparse).
   - La foto vuela desde su marco hasta el centro (y regresa al cerrar).
   - Zoom: rueda, pellizco, doble clic/toque, botones y teclado (+ − 0).
   - Arrastre para moverse cuando hay zoom. Esc, clic fuera o botón para cerrar.
   No depende de app.js: detecta las fichas con un MutationObserver. */
(function () {
  'use strict';

  var COLL = '.species-collection-detail-media';
  var SEL = '.species-detail-media, ' + COLL;
  var MAX_ZOOM = 5;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var EASE = 'cubic-bezier(.2,.75,.25,1)';

  /* Textos: salen de translations.json (bloque #translation-data de index.html), claves «iv…» y «uiSpecies…». */
  var TR = null;
  function lang() { return document.documentElement.lang === 'en' ? 'en' : 'es'; }
  function words() {
    if (!TR) {
      try { TR = JSON.parse(document.getElementById('translation-data').textContent).languages || {}; }
      catch (e) { TR = {}; }
    }
    return TR[lang()] || TR.es || {};
  }
  function tr(key, vars) {
    var s = words()[key];
    if (s == null) s = (TR && TR.es || {})[key];
    s = s == null ? '' : String(s);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function t(k) { return tr('iv' + k.charAt(0).toUpperCase() + k.slice(1)); }

  var ICON = {
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="8.5" r="1.2"/></svg>'
  };

  var root, backdrop, particles, ripple, frame, pan, img, caption, kicker, title, latinEl, closeBtn, bar, zinBtn, zoutBtn, resetBtn, level, pinsEl, namesBtn;
  var pins = [], namesOn = false, collectionMode = false, lastLayoutS = -1;
  var isOpen = false, closing = false;
  var srcMedia = null, lastFocus = null, final = null;
  var v = { s: 1, x: 0, y: 0 };
  var ptrs = new Map(), pinchD = 0, moved = 0, lastTap = 0, lastTapX = 0, lastTapY = 0, finishTimer = 0;


  /* ---------- Estilos del modo colección (puntos, etiquetas, botón y disparador) ---------- */

  var CSS = [
    '.iv-pins{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .3s ease}',
    '.iv.is-settled .iv-pins{opacity:1}',
    '.iv:not(.is-collection) .iv-pins{display:none}',
    '.iv-pin{position:absolute;width:0;height:0;transform:scale(calc(1 / var(--iv-zoom,1)));transform-origin:0 0}',
    '.iv-pin-line{position:absolute;left:0;top:0;height:1.5px;width:0;transform-origin:0 50%;background:linear-gradient(90deg,rgba(130,225,255,.95),rgba(130,225,255,.4));opacity:0;transition:opacity .25s ease}',
    '.iv-pin-label{position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;padding:5px 12px;border:1.5px solid rgba(130,225,255,.7);border-radius:999px;background:rgba(2,18,30,.95);box-shadow:0 0 12px rgba(0,150,255,.35);color:#eaf9ff;font:600 13px/1.2 var(--font-ui,system-ui,sans-serif);white-space:nowrap;transform:translate(var(--ox,0px),var(--oy,0px));opacity:0;transition:opacity .25s ease}',
    '.iv-pin-name{min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '.iv.show-names .iv-pin-label{opacity:1}',
    '.iv.show-names .iv-pin.is-hidden .iv-pin-label,.iv.show-names .iv-pin.is-hidden .iv-pin-line.is-on{opacity:0}',
    '.iv.show-names .iv-pin-line.is-on{opacity:1}',
    '.iv-names-btn{width:auto!important;min-width:0;padding:0 14px;gap:8px;display:inline-flex;align-items:center;font:600 .78rem/1 var(--font-ui,system-ui,sans-serif);letter-spacing:.04em}',
    '.iv-names-btn[hidden]{display:none!important}',
    '.iv-names-btn svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '.iv-names-btn[aria-pressed="true"]{color:#fff;border-color:rgba(130,225,255,.9);background:rgba(0,120,200,.42);box-shadow:0 0 14px rgba(0,160,255,.5)}',
    '@media (max-width:640px){.iv-pin-label{max-width:104px;padding:3px 8px;border-width:1px;font-size:10.5px;line-height:1.15;box-shadow:0 0 8px rgba(0,150,255,.3);background:rgba(2,18,30,.9)}.iv-pin-line{height:1px}}',
    '@media (max-width:480px){.iv-names-btn{width:36px!important;padding:0!important;justify-content:center}.iv-names-btn .iv-names-text{display:none}}',
    '@media (prefers-reduced-motion:reduce){.iv-pins,.iv-pin-label,.iv-pin-line{transition:none}}'
  ].join('');

  function injectStyle() {
    if (document.getElementById('ivCollectionStyle')) return;
    var st = document.createElement('style');
    st.id = 'ivCollectionStyle';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ---------- Puntos y nombres de las especies de la colección ---------- */

  function markerPoint(item) {
    var m = item && item.marker, x, y;
    if (Array.isArray(m)) { x = m[0]; y = m[1]; }
    else if (m && typeof m === 'object') { x = m.x; y = m.y; }
    else if (item) { x = item.marker_x; y = item.marker_y; }
    x = parseFloat(x); y = parseFloat(y);
    if (!isFinite(x) || !isFinite(y)) return null;
    return { x: Math.max(0, Math.min(100, x)) / 100, y: Math.max(0, Math.min(100, y)) / 100 };
  }

  function speciesName(item) {
    var n = lang() === 'en' ? (item.name || item.nombre || item.latin) : (item.nombre || item.name || item.latin);
    n = String(n || '').trim();
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
  }

  function countText(n) { return tr(n === 1 ? 'uiSpeciesOne' : 'uiSpeciesMany', { n: n }); }

  function setupPins(list) {
    pinsEl.textContent = '';
    pins = [];
    (list || []).forEach(function (item, i) {
      var pt = markerPoint(item);
      if (!pt) return;
      var el = document.createElement('div'); el.className = 'iv-pin';
      el.style.left = (pt.x * 100) + '%'; el.style.top = (pt.y * 100) + '%';
      var line = document.createElement('span'); line.className = 'iv-pin-line';
      var label = document.createElement('span'); label.className = 'iv-pin-label';
      var nm = document.createElement('span'); nm.className = 'iv-pin-name';
      label.appendChild(nm);
      el.appendChild(line); el.appendChild(label);
      pinsEl.appendChild(el);
      pins.push({ item: item, x: pt.x, y: pt.y, el: el, line: line, label: label, nameEl: nm });
    });
    updatePinNames();
    namesBtn.hidden = !pins.length;
    setNames(namesOn && pins.length > 0, true);
  }

  function updatePinNames() {
    pins.forEach(function (p) { p.nameEl.textContent = speciesName(p.item); });
  }

  function setNames(on, silent) {
    namesOn = !!on;
    root.classList.toggle('show-names', namesOn);
    namesBtn.setAttribute('aria-pressed', namesOn ? 'true' : 'false');
    var txt = namesOn ? t('namesHide') : t('namesShow');
    namesBtn.setAttribute('aria-label', txt); namesBtn.title = txt;
    if (!silent) layoutPins(true);
  }

  /* Cada etiqueta se centra sobre el punto de su especie (no hay punto dibujado). Si dos se tapan,
     se reparten alrededor y una línea fina las une con el punto exacto.
     Trabaja en píxeles de pantalla al zoom actual (los pines se contra-escalan). */
  function layoutPins(force) {
    if (!final || !pins.length) return;
    if (!force && lastLayoutS === v.s) return;
    lastLayoutS = v.s;
    var compact = window.innerWidth <= 640, hiddenN = 0;
    var W = final.w * v.s, H = final.h * v.s, G = compact ? 7 : 12, GAP = compact ? 2 : 3;
    var placed = [];
    var pos = pins.map(function (p) { return { x: p.x * W, y: p.y * H }; });
    var order = pins.map(function (p, i) { return i; }).sort(function (a, b) {
      if (compact) {                                  /* primero las cortas: caben más etiquetas */
        var dw = pins[a].label.offsetWidth - pins[b].label.offsetWidth;
        if (dw) return dw;
      }
      return (pos[a].y - pos[b].y) || (pos[a].x - pos[b].x);
    });
    function hits(r, o) { return !(r.r + GAP <= o.l || r.l >= o.r + GAP || r.b + GAP <= o.t || r.t >= o.b + GAP); }
    order.forEach(function (i) {
      var p = pins[i], cx = pos[i].x, cy = pos[i].y;
      var w = p.label.offsetWidth, h = p.label.offsetHeight, best = null;
      var cands = [[-w / 2, -h / 2]];
      for (var ring = 0; ring < 9; ring++) {
        var d = G + ring * (h * 0.95 + (compact ? 2 : 4)), dd = d * 0.72;
        cands.push([d, -h / 2], [-d - w, -h / 2], [-w / 2, -d - h], [-w / 2, d],
          [dd, -dd - h], [dd, dd], [-dd - w, -dd - h], [-dd - w, dd]);
      }
      for (var c = 0; c < cands.length && !best; c++) {
        var ox = cands[c][0], oy = cands[c][1];
        var r = { l: cx + ox, t: cy + oy, r: cx + ox + w, b: cy + oy + h };
        if (r.l < 0 || r.t < 0 || r.r > W || r.b > H) continue;
        var ok = true;
        for (var k = 0; k < placed.length && ok; k++) if (hits(r, placed[k])) ok = false;
        if (ok) best = { ox: ox, oy: oy };
      }
      if (!best && compact) {
        /* Móvil sin hueco libre: se oculta y aparece al acercar (el zoom da más espacio). */
        p.el.classList.add('is-hidden');
        p.line.classList.remove('is-on');
        hiddenN++;
        return;
      }
      p.el.classList.remove('is-hidden');
      if (!best) {
        /* Sin hueco libre: centrada sobre el punto, desplazada para no salirse de la imagen. */
        best = {
          ox: Math.max(-cx, Math.min(W - w - cx, -w / 2)),
          oy: Math.max(-cy, Math.min(H - h - cy, -h / 2))
        };
      }
      p.label.style.setProperty('--ox', best.ox + 'px');
      p.label.style.setProperty('--oy', best.oy + 'px');
      placed.push({ l: cx + best.ox, t: cy + best.oy, r: cx + best.ox + w, b: cy + best.oy + h });
      /* Línea guía del punto exacto al borde más cercano de la etiqueta cuando no lo cubre. */
      var nx = Math.max(best.ox, Math.min(0, best.ox + w)), ny = Math.max(best.oy, Math.min(0, best.oy + h));
      var len = Math.hypot(nx, ny);
      if (len > 4) {
        p.line.style.width = len + 'px';
        p.line.style.transform = 'rotate(' + Math.atan2(ny, nx) + 'rad)';
        p.line.classList.add('is-on');
      } else p.line.classList.remove('is-on');
    });
    pins.forEach(function (p) { if (!compact) p.el.classList.remove('is-hidden'); });
    updateNote(hiddenN);
  }

  /* Aviso en el rótulo cuando en móvil quedan nombres por mostrar. */
  function updateNote(hiddenN) {
    if (!collectionMode || !srcMedia || !srcMedia._ivSpecies) return;
    var n = srcMedia._ivSpecies.length;
    if (!n) return;
    latinEl.textContent = countText(n) + (namesOn && hiddenN > 0 ? ' · ' + t('moreHint') : '');
  }

  /* ---------- Construcción (una sola vez) ---------- */

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'iv';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.innerHTML =
      '<div class="iv-backdrop"></div>' +
      '<div class="iv-particles" aria-hidden="true"></div>' +
      '<div class="iv-ripple" aria-hidden="true"><i style="--k:0"></i><i style="--k:1"></i><i style="--k:2"></i></div>' +
      '<header class="iv-caption"><p class="iv-kicker"></p><h2 class="iv-title"></h2><p class="iv-latin"></p></header>' +
      '<button type="button" class="iv-close">' + ICON.close + '</button>' +
      '<div class="iv-frame"><div class="iv-pan"><img class="iv-img" alt="" draggable="false"><div class="iv-pins" aria-hidden="true"></div></div></div>' +
      '<div class="iv-bar" role="group">' +
        '<button type="button" class="iv-btn" data-iv="out">' + ICON.minus + '</button>' +
        '<span class="iv-level" aria-live="polite">100%</span>' +
        '<button type="button" class="iv-btn" data-iv="in">' + ICON.plus + '</button>' +
        '<button type="button" class="iv-btn" data-iv="reset">' + ICON.reset + '</button>' +
        '<button type="button" class="iv-btn iv-names-btn" data-iv="names" aria-pressed="false" hidden>' + ICON.tag + '<span class="iv-names-text"></span></button>' +
      '</div>';
    document.body.appendChild(root);

    backdrop = root.querySelector('.iv-backdrop');
    particles = root.querySelector('.iv-particles');
    ripple = root.querySelector('.iv-ripple');
    frame = root.querySelector('.iv-frame');
    pan = root.querySelector('.iv-pan');
    img = root.querySelector('.iv-img');
    caption = root.querySelector('.iv-caption');
    kicker = root.querySelector('.iv-kicker');
    title = root.querySelector('.iv-title');
    latinEl = root.querySelector('.iv-latin');
    closeBtn = root.querySelector('.iv-close');
    bar = root.querySelector('.iv-bar');
    zinBtn = root.querySelector('[data-iv="in"]');
    zoutBtn = root.querySelector('[data-iv="out"]');
    resetBtn = root.querySelector('[data-iv="reset"]');
    level = root.querySelector('.iv-level');
    pinsEl = root.querySelector('.iv-pins');
    namesBtn = root.querySelector('[data-iv="names"]');
    injectStyle();

    for (var i = 0; i < 16; i++) {
      var p = document.createElement('i');
      p.style.setProperty('--x', (3 + Math.random() * 94) + '%');
      p.style.setProperty('--size', (1.2 + Math.random() * 2) + 'px');
      p.style.setProperty('--delay', (-Math.random() * 9) + 's');
      p.style.setProperty('--dur', (7 + Math.random() * 7) + 's');
      p.style.setProperty('--drift', ((Math.random() - 0.5) * 70) + 'px');
      particles.appendChild(p);
    }

    labels();
    bind();
  }

  function labels() {
    if (!root) return;
    root.setAttribute('aria-label', t(collectionMode ? 'dialogC' : 'dialog'));
    kicker.textContent = t('kicker');
    closeBtn.setAttribute('aria-label', t('close')); closeBtn.title = t('close');
    zinBtn.setAttribute('aria-label', t('zin')); zinBtn.title = t('zin');
    zoutBtn.setAttribute('aria-label', t('zout')); zoutBtn.title = t('zout');
    resetBtn.setAttribute('aria-label', t('reset')); resetBtn.title = t('reset');
    namesBtn.querySelector('.iv-names-text').textContent = t('names');
    var nt = namesOn ? t('namesHide') : t('namesShow');
    namesBtn.setAttribute('aria-label', nt); namesBtn.title = nt;
    document.querySelectorAll(SEL + '[data-iv-ready]').forEach(function (m) {
      var im = m.querySelector('img');
      m.setAttribute('aria-label', t('open') + (im && im.alt ? ': ' + im.alt : ''));
    });
  }

  /* ---------- Geometría ---------- */

  function computeTarget() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var small = vw < 640;
    var padX = small ? 12 : 56, top = small ? 74 : 92, bottom = small ? 84 : 92;
    var aw = vw - padX * 2, ah = vh - top - bottom;
    var nw = img.naturalWidth || 4, nh = img.naturalHeight || 3, ar = nw / nh;
    var w = aw, h = w / ar;
    if (h > ah) { h = ah; w = h * ar; }
    var cap = 2.5;                       /* no ampliar más de 2,5× el tamaño real: evita desenfoque */
    if (w > nw * cap) { w = nw * cap; h = nh * cap; }
    return { l: (vw - w) / 2, t: top + (ah - h) / 2, w: w, h: h };
  }

  function setFrame(r) {
    frame.style.left = r.l + 'px'; frame.style.top = r.t + 'px';
    frame.style.width = r.w + 'px'; frame.style.height = r.h + 'px';
    ripple.style.left = (r.l + r.w / 2) + 'px'; ripple.style.top = (r.t + r.h / 2) + 'px';
    var reach = Math.max(window.innerWidth, window.innerHeight) / 20;
    ripple.style.setProperty('--max', Math.ceil(reach * 1.15));
  }

  function px(r) {
    return { left: r.l + 'px', top: r.t + 'px', width: r.w + 'px', height: r.h + 'px' };
  }

  function rectOf(el) {
    var b = el.getBoundingClientRect();
    return { l: b.left, t: b.top, w: b.width, h: b.height };
  }

  /* ---------- Zoom y desplazamiento ---------- */

  function clampPan() {
    var mx = (v.s - 1) * final.w / 2, my = (v.s - 1) * final.h / 2;
    v.x = Math.max(-mx, Math.min(mx, v.x));
    v.y = Math.max(-my, Math.min(my, v.y));
  }

  function apply(smooth) {
    pan.classList.toggle('is-smooth', !!smooth);
    pan.style.transform = 'translate3d(' + v.x + 'px,' + v.y + 'px,0) scale(' + v.s + ')';
    pan.style.setProperty('--iv-zoom', v.s);
    if (collectionMode) layoutPins(false);
    level.textContent = Math.round(v.s * 100) + '%';
    var z = v.s > 1.001;
    frame.classList.toggle('is-zoomed', z);
    resetBtn.disabled = !z; zoutBtn.disabled = !z;
    zinBtn.disabled = v.s >= MAX_ZOOM - 0.001;
  }

  function zoomAt(ns, cx, cy, smooth) {
    ns = Math.max(1, Math.min(MAX_ZOOM, ns));
    var k = ns / v.s;
    v.x = cx - (cx - v.x) * k;
    v.y = cy - (cy - v.y) * k;
    v.s = ns;
    if (ns <= 1.001) { v.s = 1; v.x = 0; v.y = 0; }
    clampPan();
    apply(smooth);
  }

  function resetView(smooth) { v.s = 1; v.x = 0; v.y = 0; apply(smooth); }

  function centerOf() { return { x: final.l + final.w / 2, y: final.t + final.h / 2 }; }

  function zoomStep(factor) {
    zoomAt(v.s * factor, 0, 0, true);
  }

  function toggleZoom(clientX, clientY) {
    var c = centerOf();
    if (v.s > 1.05) resetView(true);
    else zoomAt(2.6, clientX - c.x, clientY - c.y, true);
  }

  /* ---------- Apertura ---------- */

  function open(media) {
    var src = media.querySelector('img');
    if (!src) return;
    if (!src.complete || !src.naturalWidth) {
      if (src.complete) return;                         /* imagen rota */
      src.addEventListener('load', function once() { src.removeEventListener('load', once); open(media); });
      return;
    }
    build();
    if (isOpen) return;
    clearTimeout(finishTimer);
    isOpen = true; closing = false;
    srcMedia = media;
    lastFocus = document.activeElement;

    img.src = src.currentSrc || src.src;
    img.alt = src.alt || '';
    collectionMode = media.matches(COLL);
    root.classList.toggle('is-collection', collectionMode);
    if (collectionMode) {
      var ct = document.getElementById('collectionDetailTitle');
      title.textContent = (ct && ct.textContent.trim()) || src.alt || '';
      var list = media._ivSpecies || [];
      latinEl.textContent = list.length ? countText(list.length) : '';
      labels();
      setupPins(list);
    } else {
      var h1 = document.getElementById('speciesDetailTitle');
      title.textContent = (h1 && h1.textContent.trim()) || src.alt || '';
      var lat = media.closest('.species-detail-card');
      lat = lat && lat.querySelector('.species-detail-latin');
      latinEl.textContent = lat ? lat.textContent.trim() : '';
      labels();
      setupPins([]);
    }

    root.hidden = false;
    root.classList.remove('is-open', 'is-settled', 'is-closing');
    frame.classList.remove('is-fading');
    frame.getAnimations().forEach(function (a) { a.cancel(); });
    final = computeTarget();
    setFrame(final);
    lastLayoutS = -1;
    resetView(false);
    if (collectionMode) layoutPins(true);

    var from = rectOf(media);
    media.classList.add('iv-source-hidden');
    void root.offsetWidth;                         /* fuerza el estado inicial antes de animar */
    root.classList.add('is-open');

    if (reduced || !from.w) {
      root.classList.add('is-settled');
    } else {
      var a = frame.animate(
        [px(from), px(final)],
        { duration: 640, easing: EASE }
      );
      img.animate([{ padding: '12px' }, { padding: '0px' }], { duration: 640, easing: EASE });
      a.onfinish = function () { if (isOpen && !closing) root.classList.add('is-settled'); };
    }
    closeBtn.focus({ preventScroll: true });
  }

  /* ---------- Cierre ---------- */

  function cleanup() {
    frame.getAnimations().forEach(function (a) { a.cancel(); });
    root.hidden = true;
    root.classList.remove('is-open', 'is-settled', 'is-closing');
    frame.classList.remove('is-fading');
    if (srcMedia) srcMedia.classList.remove('iv-source-hidden');
    isOpen = false; closing = false;
    if (lastFocus && document.contains(lastFocus) && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    srcMedia = null;
  }

  function close() {
    if (!isOpen || closing) return;
    closing = true;
    root.classList.remove('is-open', 'is-settled');
    root.classList.add('is-closing');
    ptrs.clear();
    resetView(true);

    var alive = srcMedia && document.contains(srcMedia);
    var to = alive ? rectOf(srcMedia) : null;
    if (reduced || !to || !to.w) {
      frame.classList.add('is-fading');
      finishTimer = setTimeout(cleanup, 260);
      return;
    }
    var a = frame.animate(
      [px(final), px(to)],
      { duration: 500, easing: EASE, fill: 'forwards' }
    );
    img.animate([{ padding: '0px' }, { padding: '12px' }], { duration: 500, easing: EASE, fill: 'forwards' });
    a.onfinish = cleanup;
  }

  /* ---------- Eventos del visor ---------- */

  function bind() {
    closeBtn.addEventListener('click', close);
    zinBtn.addEventListener('click', function () { zoomStep(1.6); });
    zoutBtn.addEventListener('click', function () { zoomStep(1 / 1.6); });
    resetBtn.addEventListener('click', function () { resetView(true); });
    namesBtn.addEventListener('click', function () { setNames(!namesOn); });

    root.addEventListener('click', function (e) {
      if (frame.contains(e.target) || e.target.closest('button, .iv-caption, .iv-bar')) return;
      close();
    });

    frame.addEventListener('wheel', function (e) {
      e.preventDefault();
      var c = centerOf();
      var k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
      zoomAt(v.s * k, e.clientX - c.x, e.clientY - c.y, false);
    }, { passive: false });

    frame.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      try { frame.setPointerCapture(e.pointerId); } catch (err) { }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      pan.classList.remove('is-smooth');
      if (ptrs.size === 1) moved = 0;
      if (ptrs.size === 2) pinchD = pinchDist();
      frame.classList.add('is-dragging');
    });

    frame.addEventListener('pointermove', function (e) {
      var r = frame.getBoundingClientRect();
      frame.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      frame.style.setProperty('--my', (e.clientY - r.top) + 'px');
      var p = ptrs.get(e.pointerId);
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size >= 2) {
        var d = pinchDist(), m = pinchMid(), c = centerOf();
        if (pinchD > 0) zoomAt(v.s * d / pinchD, m.x - c.x, m.y - c.y, false);
        pinchD = d; moved = 99;
      } else {
        moved += Math.abs(dx) + Math.abs(dy);
        if (v.s > 1.001) { v.x += dx; v.y += dy; clampPan(); apply(false); }
      }
    });

    function endPtr(e) {
      if (!ptrs.has(e.pointerId)) return;
      var wasSingle = ptrs.size === 1;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinchD = 0;
      if (ptrs.size === 0) frame.classList.remove('is-dragging');
      if (e.type === 'pointerup' && wasSingle && moved < 6) {
        var now = performance.now();
        if (now - lastTap < 320 && Math.abs(e.clientX - lastTapX) + Math.abs(e.clientY - lastTapY) < 30) {
          toggleZoom(e.clientX, e.clientY); lastTap = 0;
        } else { lastTap = now; lastTapX = e.clientX; lastTapY = e.clientY; }
      }
    }
    frame.addEventListener('pointerup', endPtr);
    frame.addEventListener('pointercancel', endPtr);

    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      var k = e.key;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (k === '+' || k === '=') { e.preventDefault(); zoomStep(1.4); }
      else if (k === '-' || k === '_') { e.preventDefault(); zoomStep(1 / 1.4); }
      else if (k === '0') { e.preventDefault(); resetView(true); }
      else if ((k === 'n' || k === 'N') && collectionMode && !namesBtn.hidden) { e.preventDefault(); setNames(!namesOn); }
      else if (/^Arrow(Left|Right|Up|Down)$/.test(k) || k === 'PageUp' || k === 'PageDown') {
        /* Con el visor abierto las flechas nunca llegan a la web (no cambian de especie ni de colección). */
        e.preventDefault(); e.stopPropagation();
        if (v.s <= 1.001 || !/^Arrow/.test(k)) return;
        var s = 60;
        if (k === 'ArrowLeft') v.x += s; else if (k === 'ArrowRight') v.x -= s;
        else if (k === 'ArrowUp') v.y += s; else v.y -= s;
        clampPan(); apply(true);
      } else if (k === 'Tab') {                      /* foco atrapado dentro del visor */
        var f = Array.prototype.filter.call(root.querySelectorAll('button'), function (b) { return !b.disabled && !b.hidden; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }, true);

    window.addEventListener('resize', function () {
      if (!isOpen || closing) return;
      final = computeTarget();
      setFrame(final);
      lastLayoutS = -1;
      resetView(false);
      if (collectionMode) layoutPins(true);
    });

    window.addEventListener('abyss:languagechange', function () {
      labels();
      setTimeout(function () {
        if (!isOpen) return;
        var h1 = document.getElementById('speciesDetailTitle');
        if (collectionMode) {
          var ct2 = document.getElementById('collectionDetailTitle');
          if (ct2 && ct2.textContent.trim()) title.textContent = ct2.textContent.trim();
          latinEl.textContent = pins.length || (srcMedia && srcMedia._ivSpecies) ? countText((srcMedia && srcMedia._ivSpecies || pins).length) : '';
          updatePinNames();
          layoutPins(true);
          return;
        }
        if (h1 && h1.textContent.trim()) title.textContent = h1.textContent.trim();
        var c = srcMedia && srcMedia.closest('.species-detail-card');
        var l = c && c.querySelector('.species-detail-latin');
        if (l) latinEl.textContent = l.textContent.trim();
      }, 900);
    });
  }

  function pinchDist() {
    var a = Array.from(ptrs.values());
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }
  function pinchMid() {
    var a = Array.from(ptrs.values());
    return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
  }

  /* ---------- Fichas: añade el disparador a cada imagen ---------- */

  function decorate(m) {
    if (m.hasAttribute('data-iv-ready') || m.classList.contains('is-marker-picker')) return;
    m.setAttribute('data-iv-ready', '');
    m.tabIndex = 0;
    m.setAttribute('role', 'button');
    var im = m.querySelector('img');
    m.setAttribute('aria-label', t('open') + (im && im.alt ? ': ' + im.alt : ''));
    var hint = document.createElement('span');
    hint.className = 'iv-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = ICON.search;
    m.appendChild(hint);
  }

  /* Sin imagen (placeholder del pez o imagen rota) no hay nada que ampliar: se quita la lupa y el cursor. */
  function undecorate(m) {
    if (!m.hasAttribute('data-iv-ready')) return;
    m.removeAttribute('data-iv-ready');
    m.removeAttribute('tabindex');
    m.removeAttribute('role');
    m.removeAttribute('aria-label');
    m.querySelectorAll('.iv-hint').forEach(function (h) { h.remove(); });
  }

  function scan() {
    document.querySelectorAll(SEL).forEach(function (m) {
      if (m.querySelector('img')) decorate(m); else undecorate(m);
    });
  }

  document.addEventListener('click', function (e) {
    var m = e.target.closest && e.target.closest(SEL);
    if (!m || m.classList.contains('is-marker-picker') || !m.querySelector('img')) return;
    try { decorate(m); open(m); }
    catch (err) { console.error('[image-viewer]', err); }
  }, true);

  document.addEventListener('keydown', function (e) {
    if (isOpen || (e.key !== 'Enter' && e.key !== ' ')) return;
    var m = e.target.closest && e.target.closest(SEL);
    if (m && m === e.target) { e.preventDefault(); try { open(m); } catch (err) { console.error('[image-viewer]', err); } }
  });

  var host = document.getElementById('stageBody') || document.body;
  var queued = false;
  new MutationObserver(function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; scan(); });
  }).observe(host, { childList: true, subtree: true });
  scan();
  window.abyssImageViewer = { open: open, close: close };
  console.info('[image-viewer] listo');
})();
