/* Las cinco zonas: diagrama interactivo.
   Al pasar el cursor (o enfocar con teclado) por una zona se muestra su ficha; un clic,
   un toque o Intro la fija. Al salir, la ficha vuelve a la zona fijada.
   Los textos los traduce i18n.js (data-i18n); aquí solo se alterna la visibilidad. */
(function () {
  'use strict';

  var root = document.getElementById('zdive');
  if (!root) return;

  var scene = document.getElementById('zdScene');
  var bands = Array.prototype.slice.call(root.querySelectorAll('.zd-band'));
  var cards = Array.prototype.slice.call(root.querySelectorAll('.zd-card'));
  var axisActive = root.querySelector('.zd-axis-active');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var pinned = 0, hovered = -1, focused = -1, shown = -1;

  /* ---------- Estado visible ---------- */
  function current() { return hovered >= 0 ? hovered : (focused >= 0 ? focused : pinned); }

  function render(ping, event) {
    var idx = current();
    bands.forEach(function (b, i) {
      b.classList.toggle('is-active', i === idx);
      b.setAttribute('aria-pressed', i === pinned ? 'true' : 'false');
    });
    if (idx === shown) return;
    var changed = shown !== -1;
    shown = idx;
    cards.forEach(function (card, i) {
      var on = i === idx;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    var band = bands[idx];
    root.style.setProperty('--zc', getComputedStyle(band).getPropertyValue('--zc'));
    if (axisActive) {
      axisActive.style.setProperty('--t', band.style.getPropertyValue('--t'));
      axisActive.style.setProperty('--h', band.style.getPropertyValue('--h'));
    }
    if (changed && ping && !reduced) sonar(event, band);
  }

  /* Pulso de sonar en el punto de entrada */
  function sonar(event, band) {
    if (!scene) return;
    var r = scene.getBoundingClientRect();
    var x, y;
    if (event && typeof event.clientX === 'number' && (event.clientX || event.clientY)) {
      x = event.clientX - r.left; y = event.clientY - r.top;
    } else {
      var b = band.getBoundingClientRect();
      x = r.width - 40; y = b.top - r.top + b.height / 2;
    }
    var p = document.createElement('i');
    p.className = 'zd-ping';
    p.style.left = x + 'px'; p.style.top = y + 'px';
    p.addEventListener('animationend', function () { p.remove(); });
    scene.appendChild(p);
  }

  /* ---------- Eventos ---------- */
  bands.forEach(function (band, i) {
    band.addEventListener('pointerenter', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      hovered = i; render(true, e);
    });
    band.addEventListener('pointerleave', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (hovered === i) { hovered = -1; render(false); }
    });
    band.addEventListener('focus', function () {
      if (band.matches && band.matches(':focus-visible')) { focused = i; render(true); }
    });
    band.addEventListener('blur', function () { if (focused === i) { focused = -1; render(false); } });
    band.addEventListener('click', function (e) {
      pinned = i; render(true, e);
    });
    band.addEventListener('keydown', function (e) {
      var step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1
               : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Home') step = -i;
      if (e.key === 'End') step = bands.length - 1 - i;
      if (!step) return;
      e.preventDefault();
      var next = bands[Math.max(0, Math.min(bands.length - 1, i + step))];
      if (next) next.focus();
    });
  });

  /* Foco de luz que sigue al cursor sobre la escena */
  if (scene) {
    scene.addEventListener('pointermove', function (e) {
      var r = scene.getBoundingClientRect();
      scene.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      scene.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }


  /* ---------- Vista ampliada: "Ver más datos" ----------
     El botón de cada ficha cambia el panel a la vista de parámetros (niveles 1 a 3).
     El modo se mantiene al pasar de una zona a otra, para poder comparar. */
  function setMore(on, focusIt) {
    root.classList.toggle('is-more', on);
    root.querySelectorAll('.zd-more').forEach(function (b) { b.setAttribute('aria-expanded', on ? 'true' : 'false'); });
    if (focusIt) {
      var card = cards[shown];
      var el = card && card.querySelector(on ? '.zd-back' : '.zd-more');
      if (el) setTimeout(function () { el.focus(); }, 60);
    }
  }

  function setTab(n) {
    root.setAttribute('data-tab', n);
    root.querySelectorAll('[data-zd-tab]').forEach(function (b) {
      var sel = b.getAttribute('data-zd-tab') === n;
      b.setAttribute('aria-selected', sel ? 'true' : 'false');
      b.tabIndex = sel ? 0 : -1;
    });
  }

  root.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-zd-more]');
    if (t) { setMore(t.getAttribute('data-zd-more') === 'open', true); return; }
    var tb = e.target.closest && e.target.closest('[data-zd-tab]');
    if (tb) setTab(tb.getAttribute('data-zd-tab'));
  });

  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('is-more')) { setMore(false, true); return; }
    var tb = e.target.closest && e.target.closest('[data-zd-tab]');
    if (tb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      var n = Math.max(1, Math.min(3, parseInt(tb.getAttribute('data-zd-tab'), 10) + (e.key === 'ArrowRight' ? 1 : -1)));
      setTab(String(n));
      var nx = root.querySelector('.zd-card.is-active [data-zd-tab="' + n + '"]');
      if (nx) nx.focus();
    }
  });


  /* ================================================================
     ZOOPLANCTON — simulación en canvas
     Cada animal es pequeño y se dibuja a escala real relativa, con el
     comportamiento propio de su grupo. Todo sigue el mismo reloj que el
     sol y la luna (se lee de la animación CSS), así que la migración
     vertical diaria coincide con el ciclo de día y noche del dibujo.
       · Copépodos: avanzan a saltos y se hunden entre salto y salto.
       · Krill: enjambres que nadan con los pleópodos.
       · Gusanos flecha: acechan inmóviles y se lanzan de golpe.
       · Salpas: propulsión a chorro, a veces en cadena.
       · Ctenóforos, medusas, pterópodos, sifonóforos, ostrácodos, nauplios.
     Pasar el cursor por encima de un animal muestra su ficha con una lupa;
     si el cursor se acerca deprisa, huyen y los de la penumbra destellan. */
  function initPlankton() {
    var cv = document.getElementById('zdPlk');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var tip = scene ? scene.querySelector('.zd-tip') : null;
    var tipCv = tip ? tip.querySelector('.zd-tip-cv') : null;
    var tipCtx = tipCv ? tipCv.getContext('2d') : null;
    var tipTx = tip ? { name: tip.querySelector('b'), size: tip.querySelector('i'), note: tip.querySelector('em'), now: tip.querySelector('s') } : null;
    var pctEpi = root.querySelector('[data-pk="epi"]');
    var pctMeso = root.querySelector('[data-pk="meso"]');
    var barEpi = root.querySelector('.zd-pkm-bar i.a');
    var barMeso = root.querySelector('.zd-pkm-bar i.b');
    var nightEl = scene.querySelector('.zd-night');

    var PI = Math.PI, TAU = PI * 2;
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
    function wrap1(x) { return x - Math.floor(x); }
    function angDiff(a, b) { var d = (b - a + PI) % TAU; if (d < 0) d += TAU; return d - PI; }

    var W = 0, H = 0, dpr = 1, u = 1;

    /* ---------- Profundidad (m) → altura en la escena ---------- */
    /* Mismos puntos que el eje y las bandas: 0, 200, 1000, 2500, 4000, 6000, 10900 m */
    var AXD = [0, 200, 1000, 2500, 4000, 6000, 10900];
    var AXY = [0.07333, 0.22333, 0.37333, 0.52333, 0.67333, 0.82333, 0.97333];
    function yOf(d) {
        if (d <= 0) return AXY[0] * H;
        for (var i = 1; i < AXD.length; i++) {
            if (d <= AXD[i]) return (AXY[i - 1] + (d - AXD[i - 1]) / (AXD[i] - AXD[i - 1]) * (AXY[i] - AXY[i - 1])) * H;
        }
        return AXY[AXY.length - 1] * H;
    }

    /* ---------- Reloj: fase del ciclo (0–1) ---------- */
    var anim = null, animTry = 0;
    function getPhase(now) {
        if (reduced) return 0.3;
        if (nightEl && nightEl.getAnimations) {
            if (!anim || anim.playState === 'idle') {
                if (now - animTry > 1000) {
                    animTry = now;
                    var list = nightEl.getAnimations();
                    anim = list.length ? list[0] : null;
                }
            }
            if (anim && anim.effect) {
                var pr = anim.effect.getComputedTiming().progress;
                if (typeof pr === 'number' && isFinite(pr)) return wrap1(pr);
            }
        }
        return wrap1((now / 1000 + 24) / 90);
    }
    /* 1 = noche (el zooplancton está arriba), 0 = día (abajo). Coincide con los fotogramas del sol. */
    function nightF(p) {
        if (p <= 0.04 || p >= 0.58) return 1;
        if (p < 0.16) return 1 - smooth((p - 0.04) / 0.12);
        if (p <= 0.44) return 0;
        return smooth((p - 0.44) / 0.14);
    }
    function stateOf(p) {
        if (p > 0.04 && p < 0.16) return ['dawn', 'down'];
        if (p >= 0.16 && p <= 0.44) return ['day', 'none'];
        if (p > 0.44 && p < 0.58) return ['dusk', 'up'];
        return ['night', 'none'];
    }

    /* ---------- Población ---------- */
    var orgs = [], groups = [], preyList = [], snow = [], flashes = [], pellets = [];
    var ZORD = { sipho: 1, medusa: 2, cten: 3, appen: 3.5, salp: 4, tomo: 4.5, flarva: 4.8, chaeto: 5, krill: 6, amphi: 6.5, clio: 6.8, hetero: 7, ptero: 7.2, ostr: 8, zoea: 8.4, cop: 9, radio: 9.5, foram: 9.6, dino: 9.8, naup: 10, cocco: 10.5, diat: 11 };
    var HIT = { cop: 9, naup: 8, krill: 11, chaeto: 11, salp: 10, cten: 10, medusa: 10, ptero: 8, sipho: 12, ostr: 9, radio: 8, foram: 8, appen: 10, amphi: 10, flarva: 11, tomo: 11, hetero: 9, diat: 9, dino: 8, cocco: 8, zoea: 9, clio: 9 };
    /* Tamaño de la lupa (px por unidad) y desplazamiento vertical */
    var INFO = { cop: { z: 9, y: 0 }, naup: { z: 24, y: 0 }, krill: { z: 5, y: 0 }, chaeto: { z: 5, y: 0 }, salp: { z: 7, y: 0 }, cten: { z: 8, y: 0 }, medusa: { z: 6.5, y: -8 }, ptero: { z: 12, y: 0 }, sipho: { z: 3.4, y: 0 }, ostr: { z: 12, y: 0 }, radio: { z: 14, y: 0 }, foram: { z: 15, y: 0 }, appen: { z: 8, y: 0 }, amphi: { z: 7, y: 0 }, flarva: { z: 5, y: 0 }, tomo: { z: 5, y: 0 }, hetero: { z: 10, y: 0 }, diat: { z: 9, y: 0 }, dino: { z: 14, y: 0 }, cocco: { z: 16, y: 0 }, zoea: { z: 11, y: 0 }, clio: { z: 10, y: 0 } };

    function mk(type, dD, dN, x, extra) {
        var o = {
            type: type, z: ZORD[type], hr: HIT[type], x: x, dD: dD, dN: Math.max(3, dN), d: dD, po: rnd(-0.015, 0.015),
            s: rnd(0.82, 1.22), ox: 0, oy: 0, vx: 0, vy: 0, t: rnd(0, 2.5), act: 0, sq: 0, cd: 0,
            ang: 0, face: Math.random() < 0.5 ? -1 : 1, seed: rnd(0, 100), beat: rnd(0, TAU), fl: rnd(0, TAU),
            hue: rnd(0, 360), chain: 1, mode: 1, lum: 1, y: 0, sv: rnd(0.85, 1.15), joy: rnd(-4, 4), hd: rnd(0, TAU), g: null
        };
        o.ang = o.face > 0 ? 0 : PI;
        if (extra) for (var k in extra) o[k] = extra[k];
        orgs.push(o);
        return o;
    }

    function populate() {
        orgs.length = 0; groups.length = 0; preyList.length = 0; snow.length = 0; flashes.length = 0; pellets.length = 0;
        var k = W < 430 ? 0.62 : 1;
        function n(c) { return Math.max(1, Math.round(c * k)); }
        var i, r, dD, dN, x, g, j;
        var patches = [rnd(0.1, 0.3), rnd(0.35, 0.5), rnd(0.55, 0.7), rnd(0.75, 0.92)];

        // copépodos: migrantes, residentes epipelágicos y residentes mesopelágicos
        for (i = 0; i < n(58); i++) {
            r = Math.random();
            if (r < 0.45) { dD = rnd(300, 650); dN = rnd(15, 110); }
            else if (r < 0.8) { dD = rnd(15, 170); dN = dD * rnd(0.55, 0.95); }
            else { dD = rnd(260, 800); dN = dD + rnd(-25, 25); }
            x = Math.random() < 0.5 ? (patches[(Math.random() * 4) | 0] + rnd(-0.07, 0.07)) * W : rnd(0, W);
            mk('cop', dD, dN, clamp(x, 0, W));
        }
        // nauplios y larvas: capa iluminada, sin migración
        for (i = 0; i < n(26); i++) { dD = rnd(5, 90); mk('naup', dD, dD * rnd(0.7, 1), rnd(0, W)); }
        // krill: enjambres
        for (j = 0; j < 3; j++) {
            g = { h: Math.random() < 0.5 ? 0 : PI, sp: rnd(9, 15), t: rnd(2, 8), cx: 0, sx: 0, sn: 0, dD: rnd(330, 520), dN: rnd(40, 130) };
            groups.push(g);
            var cxs = rnd(0.2, 0.8) * W, nm = Math.max(2, Math.round(5 * k));
            for (i = 0; i < nm; i++) mk('krill', g.dD + rnd(-25, 25), g.dN + rnd(-18, 18), clamp(cxs + rnd(-34, 34), 12, W - 12), { g: g, s: rnd(0.9, 1.2) });
        }
        // gusanos flecha
        for (i = 0; i < n(7); i++) {
            if (Math.random() < 0.5) { dD = rnd(30, 150); dN = dD * rnd(0.8, 1); } else { dD = rnd(250, 500); dN = rnd(60, 180); }
            mk('chaeto', dD, dN, rnd(0, W));
        }
        // salpas (algunas en cadena)
        for (i = 0; i < n(8); i++) {
            if (Math.random() < 0.7) { dD = rnd(40, 180); dN = dD * rnd(0.7, 1); } else { dD = rnd(200, 350); dN = rnd(30, 100); }
            mk('salp', dD, dN, rnd(0, W), { chain: Math.random() < 0.4 ? 2 + ((Math.random() * 3) | 0) : 1, dir: Math.random() < 0.5 ? -1 : 1 });
        }
        for (i = 0; i < n(4); i++) { dD = rnd(30, 200); mk('cten', dD, dD * rnd(0.8, 1), rnd(0, W), { dir: Math.random() < 0.5 ? -1 : 1 }); }
        for (i = 0; i < n(4); i++) { dD = rnd(50, 300); mk('medusa', dD, dD * rnd(0.8, 1), rnd(0, W)); }
        for (i = 0; i < n(9); i++) {
            if (Math.random() < 0.7) { dD = rnd(10, 120); dN = dD * rnd(0.8, 1); } else { dD = rnd(150, 300); dN = rnd(20, 80); }
            mk('ptero', dD, dN, rnd(0, W), { mode: 1 });
        }
        for (i = 0; i < n(3); i++) { dD = rnd(350, 900); mk('sipho', dD, dD - rnd(0, 120), rnd(0.1, 0.9) * W, { dir: Math.random() < 0.5 ? -1 : 1 }); }
        for (i = 0; i < n(10); i++) { dD = rnd(350, 700); mk('ostr', dD, rnd(100, 300), rnd(0, W)); }

        // protistas y fitoplancton pasivos
        for (i = 0; i < n(14); i++) { dD = rnd(20, 400); mk('radio', dD, dD, rnd(0, W)); }
        for (i = 0; i < n(12); i++) { dD = rnd(10, 200); mk('foram', dD, dD, rnd(0, W)); }
        for (i = 0; i < n(18); i++) { dD = rnd(5, 70); mk('diat', dD, dD, rnd(0, W), { chain: 3 + ((Math.random() * 5) | 0) }); }
        // apendicularias (con su casa de mucus)
        for (i = 0; i < n(8); i++) { dD = rnd(20, 150); mk('appen', dD, dD * 0.85, rnd(0, W), { dir: Math.random() < 0.5 ? -1 : 1 }); }
        // anfípodos hiperiidos
        for (i = 0; i < n(7); i++) mk('amphi', rnd(300, 600), rnd(100, 260), rnd(0, W));
        // larvas de pez
        for (i = 0; i < n(5); i++) { dD = rnd(15, 90); mk('flarva', dD, dD * 0.9, rnd(0, W), { dir: Math.random() < 0.5 ? -1 : 1 }); }
        // Tomopteris (poliqueto planctónico)
        for (i = 0; i < n(4); i++) { dD = rnd(150, 450); mk('tomo', dD, dD - rnd(0, 80), rnd(0, W), { dir: Math.random() < 0.5 ? -1 : 1 }); }
        // heterópodos
        for (i = 0; i < n(6); i++) { dD = rnd(40, 250); mk('hetero', dD, dD * 0.8, rnd(0, W), { mode: 1 }); }
        // dinoflagelados bioluminiscentes y cocolitóforos
        for (i = 0; i < n(12); i++) { dD = rnd(10, 110); mk('dino', dD, dD * 0.85, rnd(0, W)); }
        for (i = 0; i < n(14); i++) { dD = rnd(5, 85); mk('cocco', dD, dD, rnd(0, W)); }
        // larvas zoea de cangrejo (meroplancton)
        for (i = 0; i < n(8); i++) { dD = rnd(15, 130); mk('zoea', dD, dD * 0.8, rnd(0, W)); }
        // ángeles de mar (Clione)
        for (i = 0; i < n(5); i++) { dD = rnd(25, 220); mk('clio', dD, dD * 0.75, rnd(0, W), { mode: 1 }); }

        orgs.sort(function (a, b) { return a.z - b.z; });
        for (i = 0; i < orgs.length; i++) {
            var tp = orgs[i].type;
            if (tp === 'cop' || tp === 'naup' || tp === 'ostr' || tp === 'zoea') preyList.push(orgs[i]);
        }

        // nieve marina
        var top = yOf(0) + 6, bot = yOf(1000);
        for (i = 0; i < n(38); i++) snow.push({ x: rnd(0, W), y: rnd(top, bot), v: rnd(1.6, 4.2), r: rnd(0.5, 1.25), w: rnd(0, TAU), a: rnd(0.18, 0.4) });
    }

    /* ---------- Destellos (bioluminiscencia) ---------- */
    function flash(x, y, r, k, d, col) {
        if (flashes.length > 48) return;
        flashes.push({ x: x, y: y, r: r, k: k, d: d, life: 1, col: col });
    }
    function darkness(d, nf) { return 1 - clamp((1 - nf) * Math.exp(-d / 55) * 1.6, 0, 1); }

    /* ---------- Puntero ---------- */
    var ptr = { x: -99, y: -99, on: false, sp: 0, tap: 0, lt: 0 };
    var hov = null, tipFor = null, tipHold = 0, lastNowTxt = '';
    var curNf = 0;

    var sceneRect = null;
    function sceneXY(e) {
        var r = sceneRect || (sceneRect = scene.getBoundingClientRect());
        return [e.clientX - r.left, e.clientY - r.top];
    }
    function onMove(e) {
        var p = sceneXY(e), now = performance.now();
        if (ptr.on) {
            var dd = Math.sqrt((p[0] - ptr.x) * (p[0] - ptr.x) + (p[1] - ptr.y) * (p[1] - ptr.y));
            ptr.sp = ptr.sp * 0.6 + (dd / Math.max(8, now - ptr.lt) * 1000) * 0.4;
            // chispas de dinoflagelados: solo de noche y en la capa iluminada
            if (curNf > 0.5 && ptr.sp > 60 && p[1] > yOf(0) && p[1] < yOf(200) && Math.random() < 0.5) {
                flash(p[0] + rnd(-4, 4), p[1] + rnd(-4, 4), 3.2 * u, 0.45, 20);
            }
        }
        ptr.x = p[0]; ptr.y = p[1]; ptr.lt = now; ptr.on = true;
        pickHover();
        if (!running) drawStatic();
    }
    function onDown(e) {
        var p = sceneXY(e);
        ptr.x = p[0]; ptr.y = p[1]; ptr.on = true; ptr.tap = 0.5; ptr.lt = performance.now();
        pickHover();
        if (e.pointerType && e.pointerType !== 'mouse') tipHold = performance.now() + 2600;
        if (!running) drawStatic();
    }
    function onLeave(e) {
        ptr.on = false;
        if (e && e.pointerType && e.pointerType !== 'mouse') {
            setTimeout(function () { if (performance.now() >= tipHold) { hov = null; hideTip(); } }, 2650);
        } else { hov = null; hideTip(); }
    }

    function pickHover() {
        if (!ptr.on) return;
        var best = null, bd = 1e9, i, o, dx, dy, d2, lim;
        for (i = 0; i < orgs.length; i++) {
            o = orgs[i];
            dx = o.x - ptr.x; dy = o.y - ptr.y; d2 = dx * dx + dy * dy;
            lim = o.hr * u;
            if (d2 < lim * lim && d2 < bd) { bd = d2; best = o; }
        }
        if (best !== hov) { hov = best; tipFor = null; }
        if (!hov) hideTip(); else showTip();
    }

    var txCache = {}, txNowCache = null;
    window.addEventListener('abyss:languagechange', function () { txCache = {}; txNowCache = null; tipFor = null; });
    function txOf(type) {
        if (txCache[type]) return txCache[type];
        var el = root.querySelector('.zd-tx [data-tx="' + type + '"]');
        if (!el) return null;
        return (txCache[type] = { name: el.querySelector('b').textContent, size: el.querySelector('i').textContent, note: el.querySelector('s').textContent });
    }
    function nowLabel() {
        if (txNowCache !== null) return txNowCache;
        var el = root.querySelector('.zd-tx [data-tx="now"]');
        return (txNowCache = el ? el.textContent : '');
    }
    function showTip() {
        if (!tip || !hov) return;
        if (tipFor !== hov) {
            tipFor = hov;
            var t = txOf(hov.type);
            if (t) { tipTx.name.textContent = t.name; tipTx.size.textContent = t.size; tipTx.note.textContent = t.note; }
            lastNowTxt = '';
        }
        var dd = Math.round(hov.d / 10) * 10;
        var lang = document.documentElement.lang || 'es';
        var txt = nowLabel() + ' ' + (dd.toLocaleString ? dd.toLocaleString(lang) : dd) + ' m';
        if (txt !== lastNowTxt) { tipTx.now.textContent = txt; lastNowTxt = txt; }
        tip.classList.add('is-on');
        var w = tip.offsetWidth, h = tip.offsetHeight;
        var x = ptr.x + 16, y = ptr.y + 18;
        if (x + w > W - 6) x = ptr.x - w - 14;
        if (y + h > H - 6) y = ptr.y - h - 14;
        tip.style.transform = 'translate3d(' + Math.round(clamp(x, 6, Math.max(6, W - w - 6))) + 'px,' + Math.round(clamp(y, 6, Math.max(6, H - h - 6))) + 'px,0)';
    }
    function hideTip() { if (tip) tip.classList.remove('is-on'); tipFor = null; }

    /* ---------- Dibujo de cada grupo (coordenadas locales, +x = delante) ---------- */
    function lw(L) { return 0.06 * L + 0.25; }
    function rgba(r, g, b, a) { return 'rgba(' + r + ',' + g + ',' + b + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }

    var DRAW = {
        cop: function (c, o, k, t, a) {
            var L = 4.4 * k * o.s, hop = o.act, A = lerp(0.62, 0.08, hop);
            c.lineCap = 'round';
            c.strokeStyle = rgba(236, 206, 166, a * 0.85); c.lineWidth = lw(L) * 0.7;
            var ex = 0.42 * L + 0.95 * L * Math.cos(A), ey = 0.95 * L * Math.sin(A);
            c.beginPath();
            c.moveTo(0.42 * L, -0.05 * L); c.quadraticCurveTo(0.42 * L + 0.55 * L, -0.06 * L - ey * 0.2, ex, -ey);
            c.moveTo(0.42 * L, 0.05 * L); c.quadraticCurveTo(0.42 * L + 0.55 * L, 0.06 * L + ey * 0.2, ex, ey);
            c.stroke();
            if (hop > 0.05) { // patas natatorias en el salto
                c.strokeStyle = rgba(240, 214, 176, a * 0.7 * hop); c.lineWidth = lw(L) * 0.6; c.beginPath();
                for (var i = 0; i < 4; i++) { var x = 0.15 * L - i * 0.12 * L; c.moveTo(x, 0.16 * L); c.lineTo(x - 0.22 * L * hop, 0.46 * L); }
                c.stroke();
            }
            c.fillStyle = rgba(246, 218, 180, a);
            c.beginPath(); c.ellipse(-0.02 * L, 0, 0.34 * L, 0.2 * L, 0, 0, TAU); c.fill();
            c.beginPath(); c.ellipse(0.3 * L, 0, 0.17 * L, 0.14 * L, 0, 0, TAU); c.fill();
            c.beginPath(); c.ellipse(-0.43 * L, 0, 0.15 * L, 0.07 * L, 0, 0, TAU); c.fill();
            c.strokeStyle = rgba(236, 206, 166, a * 0.8); c.lineWidth = lw(L) * 0.6;
            c.beginPath(); c.moveTo(-0.56 * L, 0); c.lineTo(-0.7 * L, -0.07 * L); c.moveTo(-0.56 * L, 0); c.lineTo(-0.7 * L, 0.07 * L); c.stroke();
            c.fillStyle = rgba(228, 104, 58, a * 0.9); // saco de lípidos
            c.beginPath(); c.arc(-0.06 * L, 0.02 * L, 0.075 * L, 0, TAU); c.fill();
            c.fillStyle = rgba(30, 20, 18, a); c.beginPath(); c.arc(0.37 * L, -0.02 * L, 0.035 * L + 0.05, 0, TAU); c.fill();
        },
        naup: function (c, o, k, t, a) {
            var L = 1.6 * k * o.s;
            c.strokeStyle = rgba(255, 236, 204, a * 0.6); c.lineWidth = lw(L) * 0.7; c.lineCap = 'round';
            var sw = Math.sin(o.beat) * 0.3;
            c.beginPath();
            for (var i = -1; i <= 1; i++) { c.moveTo(0.1 * L * i, 0.2 * L); c.lineTo(0.1 * L * i + (sw + i * 0.18) * L, 0.75 * L); c.moveTo(0.1 * L * i, -0.2 * L); c.lineTo(0.1 * L * i + (sw - i * 0.18) * L, -0.75 * L); }
            c.stroke();
            c.fillStyle = rgba(255, 238, 206, a); c.beginPath(); c.ellipse(0, 0, 0.55 * L, 0.38 * L, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(220, 70, 60, a); c.beginPath(); c.arc(0.28 * L, 0, 0.09 * L + 0.04, 0, TAU); c.fill();
        },
        krill: function (c, o, k, t, a) {
            var L = 8 * k * o.s, b = o.beat, i, x;
            c.lineCap = 'round';
            // antenas
            c.strokeStyle = rgba(255, 190, 160, a * 0.7); c.lineWidth = lw(L) * 0.5;
            c.beginPath(); c.moveTo(0.46 * L, 0); c.quadraticCurveTo(0.85 * L, 0.02 * L, 1.1 * L, 0.2 * L);
            c.moveTo(0.46 * L, -0.03 * L); c.quadraticCurveTo(0.8 * L, -0.12 * L, 1.0 * L, -0.06 * L); c.stroke();
            // pleópodos
            c.strokeStyle = rgba(255, 170, 130, a * 0.75); c.lineWidth = lw(L) * 0.55; c.beginPath();
            for (i = 0; i < 5; i++) {
                x = 0.1 * L - i * 0.13 * L;
                var s = Math.sin(b + i * 0.7);
                c.moveTo(x, 0.1 * L); c.lineTo(x - (0.05 + 0.08 * s) * L, 0.1 * L + (0.2 + 0.08 * Math.cos(b + i * 0.7)) * L);
            }
            c.stroke();
            // abdomen y cefalotórax
            c.fillStyle = rgba(255, 168, 128, a * 0.92);
            for (i = 0; i < 5; i++) {
                c.beginPath(); c.ellipse(0.04 * L - i * 0.14 * L, Math.sin(b * 0.4 + i * 0.5) * 0.012 * L, 0.085 * L, (0.115 - i * 0.014) * L, 0, 0, TAU); c.fill();
            }
            c.fillStyle = rgba(255, 190, 150, a);
            c.beginPath(); c.ellipse(0.28 * L, 0, 0.24 * L, 0.15 * L, 0, 0, TAU); c.fill();
            c.strokeStyle = rgba(255, 160, 120, a * 0.8); c.lineWidth = lw(L) * 0.6;
            c.beginPath(); c.moveTo(-0.7 * L, 0); c.lineTo(-0.88 * L, -0.08 * L); c.moveTo(-0.7 * L, 0); c.lineTo(-0.88 * L, 0.08 * L); c.stroke();
            c.fillStyle = rgba(26, 8, 14, a); c.beginPath(); c.arc(0.4 * L, -0.04 * L, 0.055 * L + 0.05, 0, TAU); c.fill();
            // fotóforos
            var lum = o.lum;
            if (lum > 0.15) {
                c.fillStyle = rgba(140, 255, 226, a * lum * 0.95);
                for (i = 0; i < 3; i++) { c.beginPath(); c.arc(0.22 * L - i * 0.2 * L, 0.12 * L, 0.03 * L + 0.18, 0, TAU); c.fill(); }
            }
        },
        chaeto: function (c, o, k, t, a) {
            var L = 8 * k * o.s, bend = Math.sin(t * 1.7 + o.seed) * 0.09 * L * (1 - o.act), i, u2, w;
            var N = 9, up = [], dn = [];
            for (i = 0; i <= N; i++) {
                u2 = i / N;
                var cx = 0.5 * L - u2 * L, cy = bend * Math.sin(u2 * PI);
                w = L * (0.012 + 0.045 * Math.sin(Math.min(1, u2 * 1.05 + 0.1) * PI * 0.85) * (1 - u2 * 0.5));
                up.push([cx, cy - w]); dn.push([cx, cy + w]);
            }
            c.fillStyle = rgba(222, 244, 255, a * 0.62);
            c.beginPath(); c.moveTo(up[0][0], up[0][1]);
            for (i = 1; i <= N; i++) c.lineTo(up[i][0], up[i][1]);
            for (i = N; i >= 0; i--) c.lineTo(dn[i][0], dn[i][1]);
            c.closePath(); c.fill();
            c.fillStyle = rgba(236, 250, 255, a * 0.55); // aletas
            c.beginPath(); c.ellipse(-0.18 * L, bend * 0.3, 0.1 * L, 0.05 * L, 0, 0, TAU); c.fill();
            c.beginPath(); c.ellipse(0.12 * L, bend * 0.5, 0.05 * L, 0.03 * L, 0, 0, TAU); c.fill();
            c.strokeStyle = rgba(150, 190, 170, a * 0.4); c.lineWidth = lw(L) * 0.4; // intestino
            c.beginPath(); c.moveTo(0.35 * L, bend * 0.2); c.quadraticCurveTo(0, bend * 0.9, -0.35 * L, bend * 0.5); c.stroke();
            c.fillStyle = rgba(250, 255, 255, a * 0.8); c.beginPath(); c.ellipse(0.47 * L, bend * 0.1, 0.05 * L, 0.06 * L, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(20, 30, 40, a); c.beginPath(); c.arc(0.46 * L, -0.02 * L, 0.018 * L + 0.1, 0, TAU); c.fill();
        },
        salp: function (c, o, k, t, a) {
            var L = 4.6 * k * o.s, n = o.chain, j, b, bx;
            for (j = 0; j < n; j++) {
                var cx = -j * 0.84 * L, cy = Math.sin(t * 1.2 + j * 0.9 + o.seed) * 0.05 * L;
                var rx = 0.5 * L * (1 + 0.06 * o.sq), ry = 0.3 * L * (1 - 0.22 * o.sq);
                c.fillStyle = rgba(196, 226, 255, a * 0.26); c.strokeStyle = rgba(222, 242, 255, a * 0.75); c.lineWidth = lw(L) * 0.55;
                c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.fill(); c.stroke();
                c.strokeStyle = rgba(226, 244, 255, a * 0.4); c.beginPath();
                for (b = -2; b <= 2; b++) {
                    bx = b * 0.17 * L; var h2 = ry * Math.sqrt(Math.max(0, 1 - (bx / rx) * (bx / rx)));
                    c.moveTo(cx + bx, cy - h2); c.lineTo(cx + bx, cy + h2);
                }
                c.stroke();
                c.fillStyle = rgba(222, 150, 72, a * 0.85); c.beginPath(); c.ellipse(cx - 0.05 * L, cy + 0.08 * L, 0.12 * L, 0.08 * L, 0, 0, TAU); c.fill();
                if (j < n - 1) { c.strokeStyle = rgba(222, 242, 255, a * 0.5); c.beginPath(); c.moveTo(cx - 0.5 * L, cy); c.lineTo(cx - 0.34 * L - 0.5 * L, cy); c.stroke(); }
            }
        },
        cten: function (c, o, k, t, a) {
            var L = 5 * k * o.s, rx = 0.5 * L, ry = 0.36 * L, r, j, x, y, rows = [-0.78, -0.42, 0.42, 0.78];
            c.strokeStyle = rgba(222, 244, 255, a * 0.42); c.lineWidth = lw(L) * 0.5; c.lineCap = 'round'; c.beginPath();
            for (j = 0; j < 2; j++) {
                c.moveTo(-0.4 * L, (j ? 0.12 : -0.12) * L);
                for (var q = 1; q <= 6; q++) c.lineTo(-0.4 * L - q * 0.2 * L, (j ? 0.12 : -0.12) * L + Math.sin(t * 2.2 + q * 0.9 + o.seed + j) * 0.1 * L);
            }
            c.stroke();
            c.fillStyle = rgba(206, 238, 255, a * 0.16); c.strokeStyle = rgba(222, 244, 255, a * 0.5); c.lineWidth = lw(L) * 0.5;
            c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.fill(); c.stroke();
            for (r = 0; r < rows.length; r++) {
                for (j = 0; j < 5; j++) {
                    x = -0.36 * L + j * 0.18 * L; y = rows[r] * ry * Math.sqrt(Math.max(0, 1 - (x / rx) * (x / rx)));
                    var al = 0.35 + 0.65 * Math.max(0, Math.sin(t * 7 - j * 1.3 + r * 2.4));
                    c.fillStyle = 'hsla(' + ((o.hue + t * 140 + j * 38 + r * 60) % 360).toFixed(0) + ',95%,72%,' + (a * al).toFixed(3) + ')';
                    c.beginPath(); c.arc(x, y, 0.05 * L + 0.18, 0, TAU); c.fill();
                }
            }
        },
        medusa: function (c, o, k, t, a) {
            var L = 4.6 * k * o.s, sq = o.sq, rx = 0.5 * L * (1 + 0.1 * sq), ry = 0.38 * L * (1 - 0.3 * sq), i;
            c.lineCap = 'round';
            c.strokeStyle = rgba(214, 236, 255, a * 0.45); c.lineWidth = lw(L) * 0.5; c.beginPath();
            for (i = -2; i <= 2; i++) {
                var x0 = i * 0.19 * L, len = (1.1 + 0.2 * (Math.abs(i) % 2)) * L;
                c.moveTo(x0, 0); c.bezierCurveTo(x0 + Math.sin(t * 2 + i + o.seed) * 0.14 * L, len * 0.35, x0 - Math.sin(t * 1.7 + i) * 0.12 * L, len * 0.7, x0 + Math.sin(t * 2.3 + i * 2) * 0.12 * L, len);
            }
            c.stroke();
            c.strokeStyle = rgba(255, 170, 200, a * 0.6); c.beginPath(); c.moveTo(0, -0.05 * L); c.lineTo(0, 0.45 * L + sq * 0.1 * L); c.stroke();
            c.fillStyle = rgba(190, 226, 255, a * 0.3); c.strokeStyle = rgba(218, 240, 255, a * 0.8); c.lineWidth = lw(L) * 0.55;
            c.beginPath(); c.ellipse(0, 0, rx, ry, 0, PI, 0); c.closePath(); c.fill(); c.stroke();
            c.fillStyle = rgba(255, 150, 186, a * 0.85);
            for (i = -1; i <= 1; i += 2) { c.beginPath(); c.ellipse(i * 0.14 * L, -0.13 * L * (1 - 0.3 * sq), 0.07 * L, 0.045 * L, 0, 0, TAU); c.fill(); }
        },
        ptero: function (c, o, k, t, a) {
            var L = 3.2 * k * o.s, amp = o.mode ? 0.85 : 0.18, f = Math.sin(o.fl) * amp;
            c.fillStyle = rgba(206, 232, 255, a * 0.55); c.strokeStyle = rgba(226, 244, 255, a * 0.7); c.lineWidth = lw(L) * 0.4;
            for (var s = -1; s <= 1; s += 2) {
                c.save(); c.translate(0.18 * L, -0.02 * L); c.rotate(s * (0.4 + f));
                c.beginPath(); c.ellipse(0.28 * L, 0, 0.32 * L, 0.13 * L, 0, 0, TAU); c.fill(); c.stroke(); c.restore();
            }
            c.fillStyle = rgba(238, 198, 124, a * 0.92); c.beginPath(); c.arc(-0.12 * L, 0.05 * L, 0.34 * L, 0, TAU); c.fill();
            c.strokeStyle = rgba(150, 100, 46, a * 0.75); c.lineWidth = lw(L) * 0.5; c.beginPath(); c.arc(-0.12 * L, 0.05 * L, 0.2 * L, PI * 0.2, PI * 1.6); c.stroke();
        },
        sipho: function (c, o, k, t, a) {
            var Hh = 11 * k * o.s, N = 8, i, pts = [];
            for (i = 0; i <= N; i++) pts.push([Math.sin(t * 1.5 + i * 0.55 + o.seed) * 0.07 * Hh * (i / N + 0.2), i / N * Hh - Hh * 0.5]);
            c.lineCap = 'round'; c.strokeStyle = rgba(255, 196, 212, a * 0.5); c.lineWidth = lw(Hh) * 0.8;
            c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (i = 1; i <= N; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
            c.fillStyle = rgba(255, 170, 120, a * 0.85);
            for (i = 3; i <= N; i += 1) { c.beginPath(); c.arc(pts[i][0] + (i % 2 ? 0.05 : -0.05) * Hh, pts[i][1], 0.035 * Hh + 0.12, 0, TAU); c.fill(); }
            c.fillStyle = rgba(212, 236, 255, a * 0.6); c.strokeStyle = rgba(230, 244, 255, a * 0.8); c.lineWidth = lw(Hh) * 0.4;
            for (i = 0; i < 3; i++) { c.beginPath(); c.arc(pts[i][0] + (i - 1) * 0.04 * Hh, pts[i][1], 0.06 * Hh + 0.2, 0, TAU); c.fill(); c.stroke(); }
        },
        radio: function (c, o, k, t, a) {
            var R = 1.3 * k * o.s, i, an, r2;
            c.save(); c.rotate(o.seed + t * 0.05);
            c.strokeStyle = rgba(236, 222, 170, a * 0.7); c.lineWidth = lw(R * 2) * 0.4; c.beginPath();
            for (i = 0; i < 12; i++) { an = i / 12 * TAU; r2 = R * (1.55 + 0.25 * Math.sin(t * 1.3 + i * 2.1)); c.moveTo(Math.cos(an) * R, Math.sin(an) * R); c.lineTo(Math.cos(an) * r2, Math.sin(an) * r2); }
            c.stroke();
            c.fillStyle = rgba(244, 232, 190, a * 0.3); c.strokeStyle = rgba(244, 232, 190, a * 0.85);
            c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.stroke();
            c.strokeStyle = rgba(220, 190, 120, a * 0.6); c.beginPath(); c.arc(0, 0, R * 0.5, 0, TAU); c.stroke();
            c.fillStyle = rgba(214, 170, 60, a * 0.9);
            for (i = 0; i < 5; i++) { an = i * 1.26 + o.seed; c.beginPath(); c.arc(Math.cos(an) * R * 0.72, Math.sin(an) * R * 0.72, R * 0.09 + 0.1, 0, TAU); c.fill(); }
            c.restore();
        },
        foram: function (c, o, k, t, a) {
            var R = 1.0 * k * o.s, i, an, ch = [[0, 0, 1], [0.95, 0.15, 0.78], [-0.85, 0.2, 0.7], [0.2, -0.85, 0.62], [0.1, 0.9, 0.55], [-0.35, -0.55, 0.5]];
            c.save(); c.rotate(o.seed);
            c.strokeStyle = rgba(246, 236, 236, a * 0.45); c.lineWidth = lw(R * 2) * 0.25; c.beginPath();
            for (i = 0; i < 14; i++) { an = i / 14 * TAU + o.seed; c.moveTo(Math.cos(an) * R * 1.1, Math.sin(an) * R * 1.1); c.lineTo(Math.cos(an) * R * (2.5 + 0.3 * Math.sin(t + i)), Math.sin(an) * R * (2.5 + 0.3 * Math.sin(t + i))); }
            c.stroke();
            c.fillStyle = rgba(250, 234, 232, a * 0.85); c.strokeStyle = rgba(206, 166, 166, a * 0.8); c.lineWidth = lw(R * 2) * 0.35;
            for (i = 0; i < ch.length; i++) { c.beginPath(); c.arc(ch[i][0] * R, ch[i][1] * R, ch[i][2] * R * 0.6, 0, TAU); c.fill(); c.stroke(); }
            c.restore();
        },
        appen: function (c, o, k, t, a) {
            var L = 4 * k * o.s, q;
            c.fillStyle = rgba(200, 230, 255, a * 0.07); c.strokeStyle = rgba(210, 236, 255, a * 0.35); c.lineWidth = lw(L) * 0.4;
            c.beginPath(); c.ellipse(0.1 * L, 0, 1.05 * L, 0.75 * L, 0, 0, TAU); c.fill(); c.stroke();
            c.strokeStyle = rgba(210, 236, 255, a * 0.3); c.beginPath(); c.ellipse(0.38 * L, 0, 0.36 * L, 0.22 * L, 0, 0, TAU); c.stroke();
            c.strokeStyle = rgba(244, 240, 226, a * 0.85); c.lineWidth = lw(L) * 0.7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.08 * L, 0);
            for (q = 1; q <= 8; q++) c.lineTo(-0.08 * L - q * 0.09 * L, Math.sin(o.beat - q * 0.7) * 0.08 * L * q / 8);
            c.stroke();
            c.fillStyle = rgba(244, 240, 226, a * 0.92); c.beginPath(); c.ellipse(0.1 * L, 0, 0.22 * L, 0.15 * L, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(60, 50, 40, a * 0.8); c.beginPath(); c.arc(0.17 * L, -0.03 * L, 0.03 * L + 0.05, 0, TAU); c.fill();
        },
        amphi: function (c, o, k, t, a) {
            var L = 5 * k * o.s, i, b = o.beat;
            c.lineCap = 'round'; c.strokeStyle = rgba(255, 214, 200, a * 0.6); c.lineWidth = lw(L) * 0.5; c.beginPath();
            for (i = 0; i < 5; i++) { var x = 0.3 * L - i * 0.14 * L; c.moveTo(x, 0.06 * L); c.lineTo(x - 0.06 * L + Math.sin(b + i) * 0.06 * L, 0.3 * L); }
            c.moveTo(0.52 * L, -0.02 * L); c.lineTo(0.85 * L, -0.12 * L); c.stroke();
            c.fillStyle = rgba(255, 222, 210, a * 0.62); c.strokeStyle = rgba(255, 200, 186, a * 0.7); c.lineWidth = lw(L) * 0.4;
            for (i = 0; i < 6; i++) {
                var sx = 0.3 * L - i * 0.14 * L, sy = -0.16 * L * Math.sin(i / 5 * PI * 0.9) + i * 0.02 * L;
                c.beginPath(); c.ellipse(sx, sy, 0.085 * L, (0.12 - i * 0.012) * L, 0, 0, TAU); c.fill(); c.stroke();
            }
            c.beginPath(); c.ellipse(0.44 * L, -0.04 * L, 0.15 * L, 0.13 * L, 0, 0, TAU); c.fill(); c.stroke();
            c.fillStyle = rgba(110, 20, 32, a); c.beginPath(); c.ellipse(0.5 * L, -0.07 * L, 0.1 * L, 0.09 * L, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(255, 255, 255, a * 0.7); c.beginPath(); c.arc(0.53 * L, -0.1 * L, 0.025 * L + 0.05, 0, TAU); c.fill();
        },
        flarva: function (c, o, k, t, a) {
            var L = 7 * k * o.s, N = 10, i, u2, up = [], dn = [], ph = o.beat;
            for (i = 0; i <= N; i++) {
                u2 = i / N;
                var cx = 0.5 * L - u2 * L, cy = Math.sin(ph - u2 * 5) * 0.06 * L * u2 * 1.4;
                var w = L * (0.045 * (u2 < 0.15 ? 0.9 + u2 * 2 : 1) * (1 - u2 * 0.7) + 0.008);
                up.push([cx, cy - w - (u2 > 0.55 ? 0.03 * L * (u2 - 0.55) : 0)]); dn.push([cx, cy + w + (u2 > 0.55 ? 0.03 * L * (u2 - 0.55) : 0)]);
            }
            c.fillStyle = rgba(220, 240, 250, a * 0.5); c.beginPath(); c.moveTo(up[0][0], up[0][1]);
            for (i = 1; i <= N; i++) c.lineTo(up[i][0], up[i][1]);
            for (i = N; i >= 0; i--) c.lineTo(dn[i][0], dn[i][1]);
            c.closePath(); c.fill();
            c.strokeStyle = rgba(190, 220, 235, a * 0.3); c.lineWidth = lw(L) * 0.3; c.beginPath();
            for (i = 2; i < N; i++) { c.moveTo(up[i][0], up[i][1]); c.lineTo(dn[i][0], dn[i][1]); }
            c.stroke();
            c.fillStyle = rgba(30, 36, 44, a * 0.8);
            for (i = 3; i < 8; i += 2) { c.beginPath(); c.arc((up[i][0] + dn[i][0]) / 2, dn[i][1] - 0.01 * L, 0.012 * L + 0.1, 0, TAU); c.fill(); }
            c.fillStyle = rgba(230, 240, 245, a * 0.9); c.beginPath(); c.arc(0.4 * L, up[1][1] * 0.2, 0.07 * L + 0.1, 0, TAU); c.fill();
            c.fillStyle = rgba(10, 14, 20, a); c.beginPath(); c.arc(0.41 * L, up[1][1] * 0.2, 0.05 * L + 0.08, 0, TAU); c.fill();
        },
        tomo: function (c, o, k, t, a) {
            var L = 7 * k * o.s, N = 8, i, ph = o.beat, pts = [];
            for (i = 0; i <= N; i++) pts.push([0.35 * L - i * 0.09 * L * 1.1, Math.sin(ph - i * 0.8) * 0.05 * L * (i / N + 0.3)]);
            c.lineCap = 'round'; c.strokeStyle = rgba(255, 240, 200, a * 0.6); c.lineWidth = lw(L) * 0.8;
            c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (i = 1; i <= N; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
            c.fillStyle = rgba(255, 236, 150, a * 0.62);
            for (i = 1; i <= N; i++) for (var s = -1; s <= 1; s += 2) { c.beginPath(); c.ellipse(pts[i][0], pts[i][1] + s * (0.07 + 0.015 * Math.sin(ph - i)) * L, 0.045 * L, 0.025 * L, 0, 0, TAU); c.fill(); }
            c.strokeStyle = rgba(255, 240, 200, a * 0.5); c.lineWidth = lw(L) * 0.35; c.beginPath();
            c.moveTo(pts[0][0], pts[0][1]); c.quadraticCurveTo(0.6 * L, -0.18 * L, 0.9 * L, -0.2 * L + Math.sin(t * 2 + o.seed) * 0.05 * L);
            c.moveTo(pts[0][0], pts[0][1]); c.quadraticCurveTo(0.6 * L, 0.18 * L, 0.9 * L, 0.2 * L + Math.sin(t * 2.3 + o.seed) * 0.05 * L); c.stroke();
            c.fillStyle = rgba(255, 244, 214, a * 0.85); c.beginPath(); c.ellipse(pts[0][0] + 0.03 * L, 0, 0.07 * L, 0.06 * L, 0, 0, TAU); c.fill();
        },
        hetero: function (c, o, k, t, a) {
            var L = 3.5 * k * o.s, fa = 0.35 + 0.65 * Math.abs(Math.sin(o.fl));
            c.fillStyle = rgba(236, 226, 206, a * 0.6); c.strokeStyle = rgba(190, 170, 130, a * 0.75); c.lineWidth = lw(L) * 0.4;
            c.beginPath(); c.arc(-0.28 * L, -0.05 * L, 0.28 * L, 0, TAU); c.fill(); c.stroke();
            c.beginPath(); c.arc(-0.28 * L, -0.05 * L, 0.15 * L, PI * 0.2, PI * 1.6); c.stroke();
            c.fillStyle = rgba(210, 236, 250, a * 0.5); c.beginPath(); c.ellipse(0.15 * L, 0.05 * L, 0.34 * L, 0.17 * L, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(206, 232, 250, a * 0.5);
            c.save(); c.translate(0.05 * L, 0.2 * L); c.scale(1, fa); c.beginPath(); c.ellipse(0, 0.1 * L, 0.16 * L, 0.16 * L, 0, 0, TAU); c.fill(); c.stroke(); c.restore();
            c.strokeStyle = rgba(210, 236, 250, a * 0.7); c.lineWidth = lw(L) * 0.5; c.beginPath(); c.moveTo(0.46 * L, 0.06 * L); c.lineTo(0.72 * L, 0.1 * L); c.stroke();
            c.fillStyle = rgba(16, 20, 28, a); c.beginPath(); c.arc(0.3 * L, 0, 0.05 * L + 0.08, 0, TAU); c.fill();
        },
        diat: function (c, o, k, t, a) {
            var L = 2.2 * k * o.s, n = o.chain, j, x;
            c.lineCap = 'round'; c.strokeStyle = rgba(150, 190, 80, a * 0.45); c.lineWidth = lw(L) * 0.25; c.beginPath();
            for (j = 0; j < n; j++) { x = -j * 1.05 * L; c.moveTo(x - 0.5 * L, -0.35 * L); c.lineTo(x - 0.7 * L, -0.95 * L); c.moveTo(x - 0.5 * L, 0.35 * L); c.lineTo(x - 0.7 * L, 0.95 * L); c.moveTo(x + 0.5 * L, -0.35 * L); c.lineTo(x + 0.7 * L, -0.95 * L); c.moveTo(x + 0.5 * L, 0.35 * L); c.lineTo(x + 0.7 * L, 0.95 * L); }
            c.stroke();
            c.fillStyle = rgba(176, 204, 92, a * 0.85); c.strokeStyle = rgba(120, 160, 50, a * 0.9); c.lineWidth = lw(L) * 0.3;
            for (j = 0; j < n; j++) { x = -j * 1.05 * L; c.beginPath(); c.rect(x - 0.5 * L, -0.35 * L, L, 0.7 * L); c.fill(); c.stroke(); }
        },
        ostr: function (c, o, k, t, a) {
            var L = 3 * k * o.s, sw = Math.sin(o.beat) * 0.15;
            c.strokeStyle = rgba(230, 214, 178, a * 0.7); c.lineWidth = lw(L) * 0.5; c.lineCap = 'round';
            c.beginPath(); c.moveTo(0.5 * L, 0.05 * L); c.lineTo(0.85 * L, (0.25 + sw) * L); c.moveTo(0.5 * L, 0.02 * L); c.lineTo(0.9 * L, (0.02 - sw) * L); c.stroke();
            c.fillStyle = rgba(226, 208, 170, a * 0.88); c.strokeStyle = rgba(130, 104, 66, a * 0.7);
            c.beginPath(); c.ellipse(0, 0, 0.5 * L, 0.34 * L, 0, 0, TAU); c.fill(); c.stroke();
            c.fillStyle = rgba(30, 20, 14, a); c.beginPath(); c.arc(0.3 * L, -0.06 * L, 0.04 * L + 0.05, 0, TAU); c.fill();
        },
        dino: function (c, o, k, t, a) {
            var L = 2.6 * k * o.s, sw = Math.sin(o.beat) * 0.25;
            c.strokeStyle = rgba(130, 224, 255, a * 0.65); c.lineWidth = lw(L) * 0.45; c.lineCap = 'round';
            // Flagelo transversal y longitudinal
            c.beginPath(); c.moveTo(-0.2 * L, 0.2 * L); c.quadraticCurveTo(-0.55 * L, (0.45 + sw) * L, -0.85 * L, (0.25 - sw) * L); c.stroke();
            // Teca con cuerno apical y dos cuernos antiapicales (Ceratium)
            c.fillStyle = rgba(110, 210, 240, a * 0.42); c.strokeStyle = rgba(160, 238, 255, a * 0.85); c.lineWidth = lw(L) * 0.4;
            c.beginPath();
            c.moveTo(0.85 * L, 0);
            c.quadraticCurveTo(0.22 * L, -0.18 * L, -0.05 * L, -0.34 * L);
            c.lineTo(-0.52 * L, -0.46 * L);
            c.quadraticCurveTo(-0.25 * L, -0.12 * L, -0.22 * L, 0);
            c.quadraticCurveTo(-0.25 * L, 0.12 * L, -0.48 * L, 0.42 * L);
            c.lineTo(-0.05 * L, 0.32 * L);
            c.quadraticCurveTo(0.22 * L, 0.18 * L, 0.85 * L, 0);
            c.closePath(); c.fill(); c.stroke();
            c.fillStyle = rgba(195, 248, 255, a * 0.85); c.beginPath(); c.arc(0.06 * L, 0, 0.12 * L, 0, TAU); c.fill();
        },
        cocco: function (c, o, k, t, a) {
            var L = 2.1 * k * o.s, j, ang;
            c.fillStyle = rgba(175, 238, 234, a * 0.35); c.strokeStyle = rgba(210, 252, 248, a * 0.85); c.lineWidth = lw(L) * 0.35;
            c.beginPath(); c.arc(0, 0, 0.34 * L, 0, TAU); c.fill();
            for (j = 0; j < 8; j++) {
                ang = j * TAU / 8 + t * 0.25 + o.seed;
                c.beginPath(); c.arc(Math.cos(ang) * 0.38 * L, Math.sin(ang) * 0.38 * L, 0.16 * L, 0, TAU); c.fill(); c.stroke();
            }
        },
        zoea: function (c, o, k, t, a) {
            var L = 3.2 * k * o.s, fl = Math.sin(o.beat) * 0.22;
            c.strokeStyle = rgba(242, 210, 175, a * 0.85); c.lineWidth = lw(L) * 0.55; c.lineCap = 'round';
            // Espina rostral y gran espina dorsal curvada
            c.beginPath();
            c.moveTo(0.32 * L, 0.04 * L); c.lineTo(0.88 * L, 0.12 * L);
            c.moveTo(-0.02 * L, -0.25 * L); c.quadraticCurveTo(-0.22 * L, -0.78 * L, -0.58 * L, -0.82 * L);
            c.stroke();
            // Abdomen segmentado
            c.fillStyle = rgba(246, 218, 185, a * 0.65);
            c.beginPath(); c.moveTo(-0.24 * L, 0.12 * L); c.quadraticCurveTo(-0.55 * L, (0.38 + fl) * L, -0.78 * L, (0.28 + fl * 1.4) * L); c.lineWidth = lw(L) * 1.1; c.stroke();
            // Caparazón globoso y ojo compuesto
            c.strokeStyle = rgba(242, 210, 175, a * 0.85); c.lineWidth = lw(L) * 0.45;
            c.beginPath(); c.ellipse(0.05 * L, 0, 0.32 * L, 0.26 * L, 0, 0, TAU); c.fill(); c.stroke();
            c.fillStyle = rgba(16, 20, 28, a); c.beginPath(); c.arc(0.24 * L, -0.02 * L, 0.09 * L + 0.1, 0, TAU); c.fill();
        },
        clio: function (c, o, k, t, a) {
            var L = 3.6 * k * o.s, fa = Math.cos(o.fl);
            // Parápodos (alas) batiendo
            c.fillStyle = rgba(248, 198, 218, a * 0.5); c.strokeStyle = rgba(255, 214, 232, a * 0.85); c.lineWidth = lw(L) * 0.4;
            c.save(); c.scale(fa, 1);
            c.beginPath(); c.ellipse(-0.34 * L, -0.18 * L, 0.36 * L, 0.16 * L, -0.2, 0, TAU); c.fill(); c.stroke();
            c.beginPath(); c.ellipse(0.34 * L, -0.18 * L, 0.36 * L, 0.16 * L, 0.2, 0, TAU); c.fill(); c.stroke();
            c.restore();
            // Cuerpo fusiforme translúcido + núcleo cálido
            c.fillStyle = rgba(248, 212, 230, a * 0.48);
            c.beginPath(); c.moveTo(0, -0.48 * L); c.quadraticCurveTo(0.22 * L, -0.1 * L, 0, 0.56 * L); c.quadraticCurveTo(-0.22 * L, -0.1 * L, 0, -0.48 * L); c.fill(); c.stroke();
            c.fillStyle = rgba(255, 130, 88, a * 0.82); c.beginPath(); c.ellipse(0, -0.05 * L, 0.09 * L, 0.18 * L, 0, 0, TAU); c.fill();
        }
    };
    var UPRIGHT = { medusa: 1, sipho: 1, ptero: 1, clio: 1 };

    /* ---------- Lógica por tipo ---------- */
    function react(o, dx, dy, d) {
        var ux = dx / (d || 1), uy = dy / (d || 1);
        o.cd = rnd(0.6, 1.4);
        switch (o.type) {
            case 'cop': o.vx = ux * 54 * u; o.vy = uy * 54 * u; o.act = 1; o.ang = Math.atan2(uy, ux); if (o.d > 90) flash(o.x, o.y, 6 * u, 0.55, o.d); break;
            case 'krill': o.vx = ux * 64 * u; o.vy = uy * 30 * u; o.act = 1; if (o.d > 60) flash(o.x, o.y, 8 * u, 0.7, o.d); break;
            case 'chaeto': o.vx = (ux < 0 ? -1 : 1) * 46 * u; o.vy = uy * 12 * u; o.act = 1; o.t = rnd(2, 5); break;
            case 'ostr': o.vx = ux * 40 * u; o.vy = uy * 30 * u; o.act = 1; flash(o.x, o.y, 7 * u, 0.9, o.d); break;
            case 'salp': o.sq = 1; o.vx = ux * 16 * u; o.t = rnd(1, 1.6); break;
            case 'cten': o.vx = ux * 9 * u; flash(o.x, o.y, 8 * u, 0.5, o.d); break;
            case 'medusa': o.sq = 1; o.vy = -13 * u; o.t = rnd(1, 1.5); flash(o.x, o.y, 9 * u, 0.85, o.d); break;
            case 'ptero': o.mode = 1; o.vx = ux * 16 * u; o.t = rnd(2, 4); break;
            case 'sipho': flash(o.x, o.y, 12 * u, 1, o.d); break;
            case 'appen': o.vx = ux * 20 * u; if (o.d > 40) flash(o.x, o.y, 7 * u, 0.4, o.d); break;
            case 'amphi': o.vx = ux * 30 * u; o.vy = uy * 20 * u; flash(o.x, o.y, 6 * u, 0.5, o.d); break;
            case 'flarva': o.vx = (ux < 0 ? -1 : 1) * 46 * u; o.dir = ux < 0 ? -1 : 1; o.t = rnd(1, 2); break;
            case 'tomo': o.vx = ux * 22 * u; flash(o.x, o.y, 9 * u, 0.9, o.d, 'y'); break;
            case 'hetero': o.mode = 1; o.vx = ux * 14 * u; o.t = rnd(2, 4); break;
            case 'dino': o.vx = ux * 10 * u; o.vy = uy * 10 * u; flash(o.x, o.y, 7 * u, 0.95, o.d); break;
            case 'cocco': o.vx = ux * 6 * u; o.vy = uy * 6 * u; break;
            case 'zoea': o.vx = ux * 44 * u; o.vy = uy * 36 * u; o.act = 1; o.t = rnd(0.8, 2); flash(o.x, o.y, 5 * u, 0.6, o.d); break;
            case 'clio': o.mode = 1; o.vx = ux * 15 * u; o.vy = -10 * u; o.t = rnd(1.5, 3); break;
            default: break;
        }
    }

    function stepOrg(o, dt, t) {
        var k = Math.exp;
        switch (o.type) {
            case 'cop':
                o.t -= dt;
                if (o.t <= 0) {
                    var a = Math.random() < 0.65 ? rnd(-2.7, -0.45) : rnd(-PI, PI), sp = rnd(15, 27) * u;
                    o.vx = Math.cos(a) * sp; o.vy = Math.sin(a) * sp; o.act = 1; o.t = rnd(0.9, 2.6);
                    o.ang = angDiff(o.ang, Math.atan2(o.vy, o.vx)) * 0.7 + o.ang;
                }
                o.act = Math.max(0, o.act - dt * 2.2);
                o.vx *= k(-dt * 3.4); o.vy *= k(-dt * 4.4);
                o.oy += (o.vy + 2.3 * u) * dt; o.oy -= o.oy * Math.min(1, dt * 0.35);
                if (o.act < 0.2) { var tg = o.face > 0 ? 0.35 : PI - 0.35; o.ang += angDiff(o.ang, tg) * Math.min(1, dt * 1.2); }
                o.beat += dt * 9;
                break;
            case 'naup':
                o.vx += (Math.random() - 0.5) * 60 * dt; o.vy += (Math.random() - 0.5) * 60 * dt;
                o.vx *= k(-dt * 2.2); o.vy *= k(-dt * 2.2);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.5); o.beat += dt * 18;
                break;
            case 'krill':
                var g = o.g, hx = Math.cos(g.h), hy = Math.sin(g.h) * 0.2, sv = g.sp * o.sv;
                o.act = Math.max(0, o.act - dt * 1.8);
                o.vx += (hx * sv - o.vx) * Math.min(1, dt * 1.8);
                if (g.n > 1) o.vx += (g.cx - o.x) * 0.16 * dt;
                o.vy += (hy * sv - o.vy) * Math.min(1, dt * 1.5);
                o.oy += o.vy * dt; o.oy += (o.joy - o.oy) * Math.min(1, dt * 0.4);
                o.beat += dt * (13 + 22 * o.act);
                o.ang += angDiff(o.ang, Math.atan2(o.vy * 0.5, o.vx)) * Math.min(1, dt * 3);
                g.sx += o.x; g.sn++;
                if (o.x < 14) { g.h = rnd(-0.3, 0.3); } else if (o.x > W - 14) { g.h = PI + rnd(-0.3, 0.3); }
                break;
            case 'chaeto':
                o.t -= dt;
                if (o.t <= 0) {
                    if (Math.random() < 0.55) { var dir = Math.random() < 0.5 ? -1 : 1; o.vx = dir * rnd(28, 44) * u; o.vy = rnd(-7, 7) * u; o.act = 1; o.face = dir; }
                    o.t = rnd(2, 6);
                }
                o.act = Math.max(0, o.act - dt * 2.5);
                o.vx *= k(-dt * 3.2); o.vy *= k(-dt * 3.2);
                o.oy += (o.vy + 1.1 * u) * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                o.ang += angDiff(o.ang, (o.face > 0 ? 0 : PI) + Math.sin(t * 0.8 + o.seed) * 0.22 * o.face) * Math.min(1, dt * 2);
                break;
            case 'salp':
                o.t -= dt;
                if (o.t <= 0) { o.sq = 1; o.vx = o.dir * rnd(9, 13) * u; o.t = rnd(1.1, 1.8); }
                o.sq = Math.max(0, o.sq - dt * 2.2); o.vx *= k(-dt * 1.6);
                o.oy += 0.8 * u * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                o.ang += angDiff(o.ang, o.dir > 0 ? 0 : PI) * Math.min(1, dt * 2);
                break;
            case 'cten':
                o.vx += (o.dir * 4 * u - o.vx) * Math.min(1, dt * 0.8);
                o.oy += Math.sin(t * 0.7 + o.seed) * 1.6 * dt; o.oy -= o.oy * Math.min(1, dt * 0.2);
                o.ang += angDiff(o.ang, (o.dir > 0 ? 0 : PI) + Math.sin(t * 0.5 + o.seed) * 0.2 * o.dir) * Math.min(1, dt * 1.5);
                break;
            case 'medusa':
                o.t -= dt;
                if (o.t <= 0) { o.sq = 1; o.vy = -rnd(8, 12) * u; o.t = rnd(1, 1.5); }
                o.sq = Math.max(0, o.sq - dt * 2.4); o.vy *= k(-dt * 2.2);
                o.oy += (o.vy + 1.9 * u) * dt; o.oy -= o.oy * Math.min(1, dt * 0.35);
                o.vx += (Math.sin(t * 0.3 + o.seed) * 3 * u - o.vx) * Math.min(1, dt * 0.6);
                break;
            case 'ptero':
                o.t -= dt;
                if (o.t <= 0) { o.mode = Math.random() < 0.6 ? 1 : 0; o.t = rnd(1.5, 4); }
                o.fl += dt * (o.mode ? 11 : 3);
                o.vy += ((o.mode ? -5 : 3) * u - o.vy) * Math.min(1, dt * 1.5);
                o.vx *= k(-dt * 1.4);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                break;
            case 'sipho':
                o.vx += (o.dir * 2 * u - o.vx) * Math.min(1, dt);
                o.oy += Math.sin(t * 0.5 + o.seed) * 1.2 * dt; o.oy -= o.oy * Math.min(1, dt * 0.2);
                break;
            case 'radio': case 'foram': case 'diat':
                o.vx += (Math.random() - 0.5) * 3 * dt; o.vx *= k(-dt * 0.8);
                o.oy += (o.type === 'foram' ? 2.5 : o.type === 'radio' ? 2 : 1.2) * u * dt; o.oy -= o.oy * Math.min(1, dt * 0.15);
                if (o.type === 'diat') o.ang += Math.sin(t * 0.3 + o.seed) * dt * 0.25;
                break;
            case 'appen':
                o.beat += dt * 14; o.vx += (o.dir * 2.5 * u - o.vx) * Math.min(1, dt * 0.8);
                o.oy += Math.sin(t * 0.6 + o.seed) * 1.4 * dt; o.oy -= o.oy * Math.min(1, dt * 0.2);
                o.ang += angDiff(o.ang, o.dir > 0 ? 0 : PI) * Math.min(1, dt * 1.5);
                break;
            case 'amphi':
                o.hd += (Math.random() - 0.5) * 1.6 * dt; o.beat += dt * 12;
                var sp3 = 6 * u * o.sv;
                o.vx += (Math.cos(o.hd) * sp3 - o.vx) * Math.min(1, dt * 1.5);
                o.vy += (Math.sin(o.hd) * sp3 * 0.4 - o.vy) * Math.min(1, dt * 1.5);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                o.ang += angDiff(o.ang, Math.atan2(o.vy, o.vx)) * Math.min(1, dt * 2);
                break;
            case 'flarva':
                o.t -= dt;
                if (o.t <= 0) { if (Math.random() < 0.3) o.dir = -o.dir; o.vx = o.dir * rnd(10, 18) * u; o.t = rnd(0.8, 2.2); }
                o.beat += dt * (8 + Math.abs(o.vx) * 0.6); o.vx *= k(-dt * 0.8);
                o.oy += Math.sin(t * 0.9 + o.seed) * 1.5 * dt; o.oy -= o.oy * Math.min(1, dt * 0.25);
                o.ang += angDiff(o.ang, (o.dir > 0 ? 0 : PI) + Math.sin(t * 0.6 + o.seed) * 0.15) * Math.min(1, dt * 2);
                break;
            case 'tomo':
                o.beat += dt * 7; o.t -= dt;
                if (o.t <= 0) { if (Math.random() < 0.25) o.dir = -o.dir; o.t = rnd(3, 8); }
                o.vx += (o.dir * 5 * u - o.vx) * Math.min(1, dt * 0.8);
                o.oy += Math.sin(t * 0.5 + o.seed) * 1.3 * dt; o.oy -= o.oy * Math.min(1, dt * 0.25);
                o.ang += angDiff(o.ang, o.dir > 0 ? 0 : PI) * Math.min(1, dt * 1.5);
                break;
            case 'hetero':
                o.t -= dt;
                if (o.t <= 0) { o.mode = Math.random() < 0.6 ? 1 : 0; o.t = rnd(1.5, 4); }
                o.fl += dt * (o.mode ? 9 : 2);
                o.vy += ((o.mode ? -4 : 2.5) * u - o.vy) * Math.min(1, dt * 1.5);
                o.vx += (o.face * 3 * u - o.vx) * Math.min(1, dt * 0.6);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                break;
            case 'ostr':
                o.hd += (Math.random() - 0.5) * 3 * dt; o.beat += dt * 16;
                var sp2 = 7 * u * o.sv;
                o.vx += (Math.cos(o.hd) * sp2 - o.vx) * Math.min(1, dt * 2);
                o.vy += (Math.sin(o.hd) * sp2 * 0.5 - o.vy) * Math.min(1, dt * 2);
                o.act = Math.max(0, o.act - dt * 2);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                o.ang += angDiff(o.ang, Math.atan2(o.vy, o.vx)) * Math.min(1, dt * 2.5);
                break;
            case 'dino':
                o.beat += dt * 14; o.hd += (Math.random() - 0.5) * 2.2 * dt;
                o.vx += (Math.cos(o.hd) * 4 * u - o.vx) * Math.min(1, dt * 1.4);
                o.vy += (Math.sin(o.hd) * 2.5 * u - o.vy) * Math.min(1, dt * 1.4);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.25);
                o.ang += angDiff(o.ang, Math.atan2(o.vy, o.vx)) * Math.min(1, dt * 2);
                break;
            case 'cocco':
                o.vx += (Math.random() - 0.5) * 2.5 * dt; o.vx *= k(-dt * 0.8);
                o.oy += 1.4 * u * dt; o.oy -= o.oy * Math.min(1, dt * 0.15);
                break;
            case 'zoea':
                o.t -= dt;
                if (o.t <= 0) {
                    var za = Math.random() < 0.6 ? rnd(-2.4, -0.7) : rnd(-PI, PI), zsp = rnd(14, 24) * u;
                    o.vx = Math.cos(za) * zsp; o.vy = Math.sin(za) * zsp; o.act = 1; o.t = rnd(1.0, 2.5);
                }
                o.act = Math.max(0, o.act - dt * 2.4);
                o.vx *= k(-dt * 3.0); o.vy *= k(-dt * 3.8);
                o.oy += (o.vy + 1.8 * u) * dt; o.oy -= o.oy * Math.min(1, dt * 0.35);
                o.beat += dt * 12;
                o.ang += angDiff(o.ang, o.vx >= 0 ? 0.2 : PI - 0.2) * Math.min(1, dt * 2);
                break;
            case 'clio':
                o.t -= dt;
                if (o.t <= 0) { o.mode = Math.random() < 0.65 ? 1 : 0; o.t = rnd(1.5, 3.8); }
                o.fl += dt * (o.mode ? 12 : 4);
                o.vy += ((o.mode ? -6 : 2.5) * u - o.vy) * Math.min(1, dt * 1.6);
                o.vx += (Math.sin(t * 0.4 + o.seed) * 3.5 * u - o.vx) * Math.min(1, dt * 0.8);
                o.oy += o.vy * dt; o.oy -= o.oy * Math.min(1, dt * 0.3);
                break;
        }
    }

    /* Los gusanos flecha cazan: se lanzan sobre el copépodo, nauplio u ostrácodo más cercano.
       Si lo alcanzan destella y la presa se repone en otro punto; si no, la presa huye. */
    function hunt(dt) {
        var i, j, o, p;
        for (i = 0; i < orgs.length; i++) {
            o = orgs[i];
            if (o.type !== 'chaeto') continue;
            o.cdh = (o.cdh === undefined ? rnd(1, 4) : o.cdh) - dt;
            if (o.cdh > 0 || o.act > 0.3) continue;
            var best = null, bd = 1e9;
            for (j = 0; j < preyList.length; j++) {
                p = preyList[j];
                var dx = p.x - o.x, dy = p.y - o.y, d2 = dx * dx + dy * dy;
                if (d2 < bd) { bd = d2; best = p; }
            }
            if (!best || bd > 28 * u * 28 * u) { o.cdh = rnd(0.8, 2); continue; }
            var d = Math.sqrt(bd) || 1, ddx = best.x - o.x, ddy = best.y - o.y;
            o.vx = ddx / d * 46 * u; o.vy = ddy / d * 30 * u; o.act = 1; o.face = ddx < 0 ? -1 : 1; o.cdh = rnd(4, 9);
            if (d < 16 * u && Math.random() < 0.45) {
                flash(best.x, best.y, 4 * u, 0.5, best.d);
                best.x = rnd(0, W); best.oy = 0; best.vx = 0; best.vy = 0;
            } else { react(best, ddx, ddy, d); }
        }
    }

    var hudT = 0, lastState = '', lastDir = '';
    function update(dt, t, now) {
        var p = getPhase(now), nf = nightF(p), i, o, g;
        curNf = nf;
        var st = stateOf(p);
        if (st[0] !== lastState) { root.setAttribute('data-pk-state', st[0]); lastState = st[0]; }
        if (st[1] !== lastDir) { root.setAttribute('data-pk-dir', st[1]); lastDir = st[1]; }

        ptr.sp *= Math.exp(-dt * 2.5);
        if (ptr.tap > 0) ptr.tap -= dt;
        var scare = ptr.on && (ptr.sp > 12 || ptr.tap > 0);
        var R = ptr.tap > 0 ? 46 * u : (22 + Math.min(30, ptr.sp * 0.05)) * u;

        for (i = 0; i < groups.length; i++) {
            g = groups[i];
            g.t -= dt;
            if (g.t <= 0) { g.h = (Math.random() < 0.5 ? 0 : PI) + rnd(-0.35, 0.35); g.sp = rnd(9, 15) * u; g.t = rnd(5, 10); }
            g.n = g.sn; g.cx = g.sn ? g.sx / g.sn : 0; g.sx = 0; g.sn = 0;
        }

        var spark = darkness(40, nf);
        var epi = 0, meso = 0;
        for (i = 0; i < orgs.length; i++) {
            o = orgs[i];
            o.d = lerp(o.dD, o.dN, nightF(wrap1(p + o.po)));
            o.lum = darkness(o.d, nf);
            stepOrg(o, dt, t);
            if (o.type === 'krill' && o.x < 4) o.x = 4;
            o.oy = clamp(o.oy, -18 * u, 18 * u);
            o.cd -= dt;
            if (scare && o.cd <= 0) {
                var dx = o.x - ptr.x, dy = o.y - ptr.y, d2 = dx * dx + dy * dy;
                if (d2 < R * R) react(o, dx, dy, Math.sqrt(d2));
            }
            o.x += o.vx * dt;
            if (o.type !== 'krill') { if (o.x < -14) o.x = W + 14; else if (o.x > W + 14) o.x = -14; }
            o.y = yOf(o.d) + o.oy;
            if (o.d < 200) epi++; else meso++;
        }

        hunt(dt);
        // bolitas fecales: hunden carbono mucho más rápido que la nieve marina
        if (pellets.length < 28 && Math.random() < dt * 1.8) {
            var pr = orgs[(Math.random() * orgs.length) | 0];
            if (pr && (pr.type === 'cop' || pr.type === 'krill' || pr.type === 'salp')) pellets.push({ x: pr.x, y: pr.y, v: rnd(7, 13), len: rnd(1, 1.8), a: 0.55 });
        }
        var pbot = yOf(1000);
        for (i = pellets.length - 1; i >= 0; i--) { var q = pellets[i]; q.y += q.v * dt * u; q.x += Math.sin(q.y * 0.06) * 2 * dt; if (q.y > pbot) pellets.splice(i, 1); }

        // destellos espontáneos en la penumbra, solo cuando hay oscuridad
        if (spark > 0.55 && Math.random() < dt * 2.2) {
            var cand = orgs[(Math.random() * orgs.length) | 0];
            if (cand && cand.d > 120 && (cand.type === 'ostr' || cand.type === 'krill' || cand.type === 'medusa' || cand.type === 'cten' || cand.type === 'sipho' || cand.type === 'cop'))
                flash(cand.x, cand.y, 5 * u, 0.3, cand.d);
        }
        for (i = flashes.length - 1; i >= 0; i--) { flashes[i].life -= dt * 2.1; if (flashes[i].life <= 0) flashes.splice(i, 1); }

        // nieve marina
        var top = yOf(0) + 6, bot = yOf(1000);
        for (i = 0; i < snow.length; i++) {
            var s = snow[i];
            s.y += s.v * dt * u; s.w += dt; s.x += Math.sin(s.w * 0.8) * 3 * dt;
            if (s.y > bot) { s.y = top; s.x = rnd(0, W); }
        }

        // panel de concentración
        hudT -= dt;
        if (hudT <= 0) {
            hudT = 0.3;
            var tot = epi + meso || 1;
            var pe = epi / tot, pm = meso / tot, lang = document.documentElement.lang || 'es';
            if (barEpi) barEpi.style.setProperty('--v', pe.toFixed(3));
            if (barMeso) barMeso.style.setProperty('--v', pm.toFixed(3));
            var sfx = lang.indexOf('en') === 0 ? '%' : ' %';
            if (pctEpi) pctEpi.textContent = Math.round(pe * 100) + sfx;
            if (pctMeso) pctMeso.textContent = Math.round(pm * 100) + sfx;
        }

        if (hov) { pickHoverSoft(); }
    }
    function pickHoverSoft() {
        // el animal sigue moviéndose: mantiene la ficha mientras el cursor siga cerca
        if (!ptr.on && performance.now() > tipHold) return;
        var dx = hov.x - ptr.x, dy = hov.y - ptr.y, lim = hov.hr * u * 1.6;
        if (dx * dx + dy * dy > lim * lim) { pickHover(); } else if (ptr.on) { showTip(); }
    }

    /* ---------- Dibujo ---------- */
    function orient(c, o) {
        c.translate(o.x, o.y);
        if (UPRIGHT[o.type]) return;
        c.rotate(o.ang);
        if (Math.cos(o.ang) < 0) c.scale(1, -1);
    }
    function drawDSL(nf) {
        var cd = lerp(470, 70, nf), th = lerp(190, 80, nf);
        var y1 = yOf(cd - th / 2), y2 = yOf(cd + th / 2);
        var g = ctx.createLinearGradient(0, y1, 0, y2);
        var al = 0.1 + 0.05 * nf;
        g.addColorStop(0, 'rgba(150,226,255,0)'); g.addColorStop(0.5, 'rgba(150,226,255,' + al.toFixed(3) + ')'); g.addColorStop(1, 'rgba(150,226,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, y1, W, y2 - y1);
        var y3 = yOf(15), y4 = yOf(130);
        var g2 = ctx.createLinearGradient(0, y3, 0, y4);
        g2.addColorStop(0, 'rgba(150,226,255,0)'); g2.addColorStop(0.5, 'rgba(150,226,255,0.045)'); g2.addColorStop(1, 'rgba(150,226,255,0)');
        ctx.fillStyle = g2; ctx.fillRect(0, y3, W, y4 - y3);
    }
    function draw(t) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        var nf = curNf, i, o, s, f;
        drawDSL(nf);

        // nieve marina
        ctx.fillStyle = '#d6e6f0';
        for (i = 0; i < snow.length; i++) {
            s = snow[i];
            ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(s.w * 2 + i));
            ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * u * 1.15, s.r * u * 0.8, s.w, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.fillStyle = 'rgba(150,112,70,0.55)';
        ctx.beginPath();
        for (i = 0; i < pellets.length; i++) {
            s = pellets[i];
            ctx.moveTo(s.x + 0.45 * u, s.y);
            ctx.ellipse(s.x, s.y, 0.45 * u, 0.45 * u * s.len * 1.4, 0, 0, TAU);
        }
        ctx.fill();

        for (i = 0; i < orgs.length; i++) {
            o = orgs[i];
            if (o.y < -20 || o.y > H + 20 || o.x < -24 || o.x > W + 24) continue;
            var a = 0.95 - 0.28 * Math.min(1, o.d / 1000);
            ctx.save();
            orient(ctx, o);
            DRAW[o.type](ctx, o, u, t, a);
            ctx.restore();
        }

        // destellos
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < flashes.length; i++) {
            f = flashes[i];
            var vis = darkness(f.d, nf), al = f.life * f.k * (0.25 + 0.75 * vis);
            var rr = f.r * (1 + (1 - f.life) * 0.7);
            var gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr * 2.4);
            var yel = f.col === 'y';
            gr.addColorStop(0, (yel ? 'rgba(255,240,150,' : 'rgba(160,255,232,') + Math.min(1, al).toFixed(3) + ')');
            gr.addColorStop(0.4, (yel ? 'rgba(255,190,60,' : 'rgba(70,214,255,') + (al * 0.35).toFixed(3) + ')');
            gr.addColorStop(1, yel ? 'rgba(255,190,60,0)' : 'rgba(70,214,255,0)');
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, rr * 2.4, 0, TAU); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';

        // anillo del animal señalado
        if (hov) {
            ctx.strokeStyle = 'rgba(210,244,255,.85)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(hov.x, hov.y, hov.hr * u * 0.8 + 1.5, 0, TAU); ctx.stroke();
            ctx.strokeStyle = 'rgba(210,244,255,.3)';
            ctx.beginPath(); ctx.arc(hov.x, hov.y, hov.hr * u * 0.8 + 4.5, 0, TAU); ctx.stroke();
            drawInset(t);
        }
    }
    var tipBg = null, tipBgW = 0, tipBgH = 0;
    function drawInset(t) {
        if (!tipCtx || !hov || !tip.classList.contains('is-on')) return;
        var iw = tipCv.clientWidth || 88, ih = tipCv.clientHeight || 56;
        var ratio = Math.min(2, window.devicePixelRatio || 1);
        if (tipCv.width !== Math.round(iw * ratio)) { tipCv.width = Math.round(iw * ratio); tipCv.height = Math.round(ih * ratio); }
        tipCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        tipCtx.clearRect(0, 0, iw, ih);
        if (!tipBg || tipBgW !== iw || tipBgH !== ih) {
            tipBgW = iw; tipBgH = ih;
            tipBg = tipCtx.createRadialGradient(iw / 2, ih / 2, 2, iw / 2, ih / 2, iw * 0.65);
            tipBg.addColorStop(0, 'rgba(14,52,74,1)'); tipBg.addColorStop(1, 'rgba(2,10,16,1)');
        }
        tipCtx.fillStyle = tipBg; tipCtx.fillRect(0, 0, iw, ih);
        var inf = INFO[hov.type], z = inf.z;
        if (hov.type === 'salp' && hov.chain > 1) z = 3.4;
        tipCtx.save();
        var sh = 0;
        if (hov.type === 'salp' && hov.chain > 1) sh = (hov.chain - 1) * 0.42 * 4.6 * z * hov.s;
        tipCtx.translate(iw / 2 + sh, ih / 2 + inf.y);
        DRAW[hov.type](tipCtx, hov, z, t, 1);
        tipCtx.restore();
    }
    function drawStatic() { curNf = 0; if (W) draw(performance.now() / 1000); }

    /* ---------- Tamaño y ciclo de vida ---------- */
    function resize() {
        var r = scene.getBoundingClientRect();
        sceneRect = r;
        if (!r.width || !r.height) return;
        var oldW = W, oldH = H;
        W = r.width; H = r.height;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        u = clamp(W / 640, 0.8, 1.2);
        if (!orgs.length) { populate(); }
        else if (oldW && Math.abs(oldW - W) > 1) {
            var f = W / oldW, i;
            for (i = 0; i < orgs.length; i++) orgs[i].x *= f;
            for (i = 0; i < snow.length; i++) snow[i].x *= f;
        }
        if (!running) drawStatic();
    }

    var running = false, visible = true, raf = 0, last = 0;
    function frame(now) {
        raf = 0;
        if (!running) return;
        var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        update(dt, now / 1000, now);
        draw(now / 1000);
        raf = requestAnimationFrame(frame);
    }
    function start() {
        if (reduced || running || !visible || document.hidden || !W) return;
        running = true; last = performance.now(); raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(scene);
    else window.addEventListener('resize', resize);

    scene.addEventListener('pointermove', onMove, { passive: true });
    scene.addEventListener('pointerdown', onDown, { passive: true });
    scene.addEventListener('pointerleave', onLeave);

    if (reduced) {
        root.setAttribute('data-pk-state', 'day'); root.setAttribute('data-pk-dir', 'none');
        update(0.016, 0, performance.now());
        drawStatic();
    } else {
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) start(); else stop(); }, { threshold: 0.01 }).observe(scene);
        }
        document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
        start();
    }
  }

  setTab('1');

  render(false);
  initPlankton();
})();
