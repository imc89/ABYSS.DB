/* Efecto "Glow Trail" en el selector COMÚN / LATÍN del buscador.
   Adaptación del código de la tab bar: la pastilla se desplaza con un muelle,
   deja una estela luminosa, chispas y un destello al llegar.
   No toca i18n.js: observa el atributo data-mode que ya cambia setSearchMode(). */
(function () {
  'use strict';

  var toggle = document.getElementById('searchModeToggle');
  if (!toggle) return;
  var btns = Array.prototype.slice.call(toggle.querySelectorAll('[data-search-mode]'));
  if (btns.length < 2) return;
  var modes = btns.map(function (b) { return b.getAttribute('data-search-mode'); });

  /* ---------- Utilidades ---------- */
  var PI = Math.PI;
  var V = '#0A63D6', C = '#8FE6FF';                         /* azules de la web */
  var clamp = function (x) { return Math.min(1, Math.max(0, x)); };
  var ease = function (k) { return 1 - Math.pow(1 - clamp(k), 3); };
  var springF = function (w, z) {
    var d = w * Math.sqrt(1 - z * z);
    return function (t) {
      if (t <= 0) return 0;
      return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t));
    };
  };
  var hex = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); };
  var mix = function (a, b, k) {
    k = clamp(k); var x = hex(a), y = hex(b);
    return 'rgb(' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * k); }).join() + ')';
  };
  var hash = function (n) { var s = Math.sin(127.1 * n + 311.7) * 43758.5453; return s - Math.floor(s); };
  var spring = springF(13, 0.62);

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  /* Sprites de brillo precalculados (8 tonos entre V y C) */
  var SP = [];
  (function () {
    for (var s = 0; s < 8; s++) {
      var o = document.createElement('canvas'); o.width = o.height = 32;
      var g = o.getContext('2d'), rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      rg.addColorStop(0, '#fff'); rg.addColorStop(0.25, mix(V, C, s / 7)); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 32, 32); SP.push(o);
    }
  })();
  function dot(c, x, y, r, q) {
    c.drawImage(SP[Math.max(0, Math.min(7, Math.round(q * 7)))], x - r * 3, y - r * 3, r * 6, r * 6);
  }

  function burst(c, x, y, t, n, sd, R, life) {
    if (t < 0 || t > life) return;
    var k = t / life, e = 1 - Math.pow(1 - k, 3);
    c.save(); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = (1 - k) * 0.6; c.strokeStyle = C; c.lineWidth = 1.4 * (1 - k) + 0.4;
    c.beginPath(); c.arc(x, y, R * 0.5 * e + 3, 0, 2 * PI); c.stroke();
    for (var j = 0; j < n; j++) {
      var a = hash(j + sd) * 2 * PI, r = R * (0.35 + 0.65 * hash(j + sd + 50)) * e;
      c.globalAlpha = (1 - k) * (1 - k);
      dot(c, x + Math.cos(a) * r, y + Math.sin(a) * r + 8 * k * k, 0.5 + 1.2 * hash(j + sd + 90) * (1 - k), hash(j + sd + 20));
    }
    c.restore();
  }

  /* ---------- Lienzo ---------- */
  var canvas = document.createElement('canvas');
  canvas.className = 'sm-fx';
  canvas.setAttribute('aria-hidden', 'true');
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  toggle.insertBefore(canvas, toggle.firstChild);
  toggle.classList.add('has-glow-trail');

  var rm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var T0 = performance.now();
  var now = function () { return (performance.now() - T0) / 1000; };

  var W = 0, H = 0, D = 1, cx = [0, 0], bw = 0;
  var S = { from: 0, to: 0, t0: -10, press: false, pressT: -10 };
  var raf = 0;

  function indexOfMode(m) { var i = modes.indexOf(m); return i < 0 ? 0 : i; }

  function measure() {
    D = Math.min(2, window.devicePixelRatio || 1);
    var w = toggle.clientWidth, h = toggle.clientHeight;
    var cw = Math.round(w * D), ch = Math.round(h * D);
    /* Reasignar width/height borra el lienzo: solo si el tamaño cambia de verdad. */
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    W = w; H = h;
    btns.forEach(function (b, i) { if (i < 2) cx[i] = b.offsetLeft + b.offsetWidth / 2; });
    bw = btns[0].offsetWidth;
    draw(now());
  }

  /* Progreso 0..1 (con muelle) entre los dos botones. */
  var progressAt = function (u) { return S.from + (S.to - S.from) * spring(u - S.t0); };
  var X = function (u) { return cx[0] + (cx[1] - cx[0]) * progressAt(u); };

  function draw(u) {
    if (!W) return;
    var c = ctx, cy = H / 2, dt = u - S.t0;
    c.setTransform(D, 0, 0, D, 0, 0);
    c.clearRect(0, 0, W, H);
    c.save();
    rr(c, 0, 0, W, H, 10); c.clip();

    var hx = X(u);
    var pk = S.press ? ease((u - S.pressT) / 0.12) : 1 - ease((u - S.pressT) / 0.18);
    var motion = clamp(1 - dt / 0.9);
    var moving = dt < 1.4;                 /* pasado ese tiempo no hay estela ni chispas que calcular */

    /* Pastilla */
    var pw = bw * (1 - 0.06 * pk), ph = (H - 4) * (1 - 0.1 * pk);
    var px0 = hx - pw / 2, py0 = cy - ph / 2;
    c.save();
    c.shadowColor = 'rgba(0,130,205,' + (0.3 + 0.35 * motion) + ')'; c.shadowBlur = 9;
    var pg = c.createLinearGradient(0, py0, 0, py0 + ph);
    pg.addColorStop(0, 'rgba(34,83,108,.68)'); pg.addColorStop(1, 'rgba(6,30,46,.9)');
    c.fillStyle = pg; rr(c, px0, py0, pw, ph, 8); c.fill();
    c.restore();
    c.strokeStyle = 'rgba(177,213,229,' + (0.43 + 0.2 * motion) + ')'; c.lineWidth = 1;
    rr(c, px0 + 0.5, py0 + 0.5, pw - 1, ph - 1, 7.5); c.stroke();
    var hl = c.createLinearGradient(0, py0, 0, py0 + 6);
    hl.addColorStop(0, 'rgba(225,245,255,.16)'); hl.addColorStop(1, 'rgba(225,245,255,0)');
    c.fillStyle = hl; rr(c, px0 + 1, py0 + 1, pw - 2, 6, 6); c.fill();

    var j;
    if (moving) {
      /* Estela */
      var N = 22, pts = [];
      for (j = 0; j < N; j++) pts.push(X(u - j * 0.014));
      c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      for (j = N - 1; j > 0; j--) {
        var a = pts[j], b = pts[j - 1];
        if (Math.abs(a - b) < 0.15) continue;
        var k = 1 - j / N;
        c.globalAlpha = 0.75 * k; c.strokeStyle = mix(V, C, k); c.lineWidth = 1 + 9 * k * k;
        c.beginPath(); c.moveTo(a, cy); c.lineTo(b, cy); c.stroke();
      }
      c.restore();
    }

    /* Halo de la cabeza (suave en reposo para no tapar el texto) */
    var hg = c.createRadialGradient(hx, cy, 1, hx, cy, 22);
    hg.addColorStop(0, 'rgba(180,230,255,' + (0.1 + 0.7 * motion) + ')');
    hg.addColorStop(0.3, 'rgba(56,198,255,' + (0.06 + 0.35 * motion) + ')');
    hg.addColorStop(1, 'rgba(10,99,214,0)');
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = hg; c.fillRect(hx - 22, 0, 44, H); c.restore();

    if (moving) {
      /* Chispas */
      c.save(); c.globalCompositeOperation = 'lighter';
      for (j = 0; j < 44; j++) {
        var m = Math.floor(u * 60) - j, te = m / 60, age = u - te;
        if (age > 0.5) break;
        var xe = X(te);
        if (Math.abs(xe - X(te - 0.012)) < 0.4) continue;
        var h = hash(m), kk = age / 0.5;
        c.globalAlpha = (1 - kk) * 0.9;
        dot(c, xe + (h - 0.5) * 5 + Math.cos(h * 40) * age * 14,
          cy + (hash(m + 1) - 0.5) * 8 - age * (5 + 16 * hash(m + 2)),
          0.5 + 1.1 * (1 - kk) * hash(m + 3), 1 - kk);
      }
      c.restore();

      /* Destello al llegar */
      burst(c, cx[S.to], cy, dt - 0.3, 14, 31, 16, 0.45);
    }

    c.restore();
  }

  function running(u) { return S.press || u - S.pressT < 0.3 || u - S.t0 < 1.4; }

  function frame() {
    raf = 0;
    var u = now();
    draw(u);
    if (running(u)) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  /* ---------- Eventos ---------- */
  function setIndex(i) {
    if (i === S.to) return;
    var u = now();
    /* Parte desde la posición actual de la pastilla: si se cambia de modo a mitad de animación
       ya no "salta" al botón anterior. */
    S.from = rm ? S.to : progressAt(u);
    S.to = i;
    S.t0 = rm ? -10 : u;
    kick();
  }

  new MutationObserver(function () {
    setIndex(indexOfMode(toggle.getAttribute('data-mode')));
  }).observe(toggle, { attributes: true, attributeFilter: ['data-mode'] });

  toggle.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || !e.target.closest('[data-search-mode]')) return;
    S.press = true; S.pressT = now(); kick();
  });
  function release() { if (S.press) { S.press = false; S.pressT = now(); kick(); } }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  if (window.ResizeObserver) new ResizeObserver(measure).observe(toggle);
  else window.addEventListener('resize', measure);

  /* Estado inicial sin animación */
  var start = indexOfMode(toggle.getAttribute('data-mode'));
  S.from = S.to = start;
  measure();
})();
