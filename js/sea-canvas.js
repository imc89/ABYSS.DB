(function () {
  var cv = document.getElementById('sea'), ctx = cv.getContext('2d');
  var hint = document.getElementById('hint');
  var menuWrap = document.getElementById('menuWrap');
  var menu = document.getElementById('mainMenu');
  var openBtn = document.getElementById('openMenuBtn');
  var waterPulse = { startedAt: null, interval: 3.75, duration: 1.62, liveWaves: [], cx: 0, cy: 0 };
  var W = 0, H = 0, docH = 0, dpr = 1, parts = [], N = 0, bioLights = [];
  var RADIUS = 195, RADIUS_SQ = RADIUS * RADIUS;
  var mouse = { x: -999, y: -999, tx: -999, ty: -999, a: 0, ta: 0 };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t0 = performance.now();
  var cachedMenuRect = null, cachedOpenBtnRect = null;
  var frameRaf = 0, spotRaf = 0;
  // Optimización: throttling de updateMenuLighting – solo se recalcula cuando el ratón se mueve
  var menuLightDirty = false;
  // Optimización: caché de darkness por frame
  var _lastScrollY = -1, _lastDocH = -1, _darkCache = {};
  // Optimización: throttling de los loops RAF (~36 FPS)
  var _lastFrameMs = 0, _lastSpotMs = 0;
  // Factor de tiempo (1 = un frame a ~30 FPS): el movimiento ya no depende de los FPS reales.
  var _k = 1;
  // Si el visor de imagen está abierto el fondo no se ve: se deja de dibujar.
  var _viewerChecked = 0, _viewerOpen = false;
  function viewerCovers(now) {
    if (now - _viewerChecked > 200) {
      _viewerChecked = now;
      _viewerOpen = !!document.querySelector('.iv:not([hidden])');
    }
    return _viewerOpen;
  }

  function smooth(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

  function makeIrregularShape() {
    var kind = Math.random();
    if (kind < 0.28) {
      return {
        type: 'streak',
        len: 1.8 + Math.random() * 1.6,
        thick: 0.5 + Math.random() * 0.4
      };
    }
    var sides = 4 + Math.floor(Math.random() * 3);
    var pts = [];
    for (var j = 0; j < sides; j++) {
      var ang = (j / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      var rad = 0.55 + Math.random() * 0.5;
      pts.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad * (0.7 + Math.random() * 0.4)
      });
    }
    return { type: 'poly', pts: pts };
  }

  var bioEvent = { nextAt: null, active: false, lastX: null, lastY: null };

  function initBioluminescence() {
    bioLights = [];
    bioEvent.active = false;
    bioEvent.nextAt = 5 + Math.random() * 8;
  }

  function startBioluminescentEvent(t) {
    var x = 24 + Math.random() * Math.max(1, W - 48);
    var y = 24 + Math.random() * Math.max(1, H - 48);
    var minDistance = Math.min(W, H) * .24;

    if (bioEvent.lastX !== null) {
      for (var attempt = 0; attempt < 20; attempt++) {
        x = 24 + Math.random() * Math.max(1, W - 48);
        y = 24 + Math.random() * Math.max(1, H - 48);
        var dx = x - bioEvent.lastX, dy = y - bioEvent.lastY;
        if (Math.sqrt(dx * dx + dy * dy) >= minDistance) break;
      }
    }

    var red = Math.random() < .13;
    var light = {
      x: x, y: y,
      r: red ? 15 + Math.random() * 8 : 13 + Math.random() * 9,
      red: red,
      vx: (Math.random() - .5) * .018,
      vy: (Math.random() - .5) * .014,
      drift: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      startAt: t,
      duration: 3.3 + Math.random() * 1.1
    };

    bioEvent.lastX = x;
    bioEvent.lastY = y;
    bioEvent.active = true;
    bioLights = [light];
  }

  function drawBioluminescence(t) {
    if (reduce) return;

    if (!bioEvent.active && t >= bioEvent.nextAt) {
      startBioluminescentEvent(t);
    }
    if (!bioEvent.active || !bioLights.length) return;

    var light = bioLights[0];
    var elapsed = t - light.startAt;
    var phase = elapsed / light.duration;
    if (phase >= 1) {
      bioLights = [];
      bioEvent.active = false;
      bioEvent.nextAt = t + 12 + Math.random() * 11;
      return;
    }

    light.x += light.vx * _k;
    light.y += light.vy * _k;
    var x = light.x + Math.sin(t * .19 + light.drift) * 4.5;
    var y = light.y + Math.cos(t * .16 + light.drift) * 3.2;

    var fadeIn = smooth(0, .13, phase);
    var fadeOut = 1 - smooth(.68, 1, phase);
    var envelope = Math.pow(Math.max(0, fadeIn * fadeOut), 1.15);
    if (envelope < .012) return;

    var dx = x - mouse.x, dy = y - mouse.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var outsideBeam = smooth(RADIUS * .76, RADIUS * 1.58, dist);
    var visibility = 1 - mouse.a * (1 - outsideBeam) * .97;
    var darknessFactor = .72 + .28 * darkness(y);
    var intensity = envelope * visibility * darknessFactor;
    if (intensity < .008) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    var rgb = light.red ? { r: 255, g: 57, b: 43 } : { r: 24, g: 145, b: 255 };
    var core = light.red ? { r: 255, g: 153, b: 124 } : { r: 166, g: 232, b: 255 };
    var reach = light.r * (light.red ? 4.0 : 4.35);

    var glow = ctx.createRadialGradient(x, y, 0, x, y, reach);
    var haloAlpha = intensity * (light.red ? .19 : .255);
    glow.addColorStop(0, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + (haloAlpha * 1.05) + ')');
    glow.addColorStop(.18, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + (haloAlpha * .72) + ')');
    glow.addColorStop(.52, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + (haloAlpha * .24) + ')');
    glow.addColorStop(1, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, reach, 0, Math.PI * 2);
    ctx.fill();

    var coreAlpha = intensity * (light.red ? .56 : .72);
    ctx.fillStyle = 'rgba(' + core.r + ',' + core.g + ',' + core.b + ',' + coreAlpha + ')';
    // Optimización: shadowBlur es muy costoso en GPU; usamos el gradiente de halo existente
    // para simular el resplandor sin necesidad de shadowBlur en el core.
    ctx.beginPath();
    ctx.arc(x, y, light.red ? 1.45 : 1.65, 0, Math.PI * 2);
    ctx.fill();

    if (intensity > .24) {
      var sparkle = Math.max(0, Math.sin(t * 2.1 + light.phase));
      if (sparkle > .82) {
        ctx.globalAlpha = intensity * (sparkle - .82) * 2.2;
        ctx.fillStyle = light.red ? 'rgba(255,190,160,.86)' : 'rgba(218,246,255,.94)';
        ctx.fillRect(Math.round(x + 2.2), Math.round(y - 1.3), 1, 1);
      }
    }
    ctx.restore();
  }

  function size() {
    // DPR 1 para el fondo ambiental: ahorra ~75% de memoria GPU/RAM y fill-rate en pantallas Retina sin pérdida visual
    dpr = 1;
    W = window.innerWidth; H = window.innerHeight;
    docH = Math.max(document.documentElement.scrollHeight, H);
    cachedMenuRect = null;
    cachedOpenBtnRect = null;
    cv.width = W; cv.height = H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var n = Math.round(Math.min(130, Math.max(70, W * H / 11000)));
    if (n !== N) {
      N = n; parts = [];
      for (var i = 0; i < N; i++) {
        parts.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 1.0 + Math.pow(Math.random(), 3.2) * 1.2,
          vx: (Math.random() - .5) * .12,
          vy: -.03 - Math.random() * .1,
          ph: Math.random() * 6.28,
          sp: .3 + Math.random() * .9,
          tw: Math.random() * 6.28,
          rot: Math.random() * 6.28,
          vrot: (Math.random() - .5) * 0.45,
          shape: makeIrregularShape()
        });
      }
    }
    initBioluminescence();
  }

  function darkness(yView) {
    var sy = window.scrollY;
    var dh = docH || H || 1;
    // Caché por yView+scroll: evita recalcular por cada partícula en el mismo frame
    if (sy !== _lastScrollY || dh !== _lastDocH) {
      _lastScrollY = sy; _lastDocH = dh; _darkCache = {};
    }
    var bucket = yView | 0;
    if (_darkCache[bucket] !== undefined) return _darkCache[bucket];
    var f = (sy + yView) / dh;
    var v = smooth(.28, .62, f);
    _darkCache[bucket] = v;
    return v;
  }

  function move(e) {
    var p = e.touches ? e.touches[0] : e;
    mouse.tx = p.clientX; mouse.ty = p.clientY; mouse.ta = 1;
    if (mouse.a < .02) { mouse.x = mouse.tx; mouse.y = mouse.ty }
    hint.classList.add('off');
    menuLightDirty = true;
  }
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('touchstart', move, { passive: true });
  window.addEventListener('touchmove', move, { passive: true });
  var touchTimer = null;
  window.addEventListener('touchend', function () {
    if (touchTimer) clearTimeout(touchTimer);
    touchTimer = setTimeout(function () { mouse.ta = 0 }, 2000);
  }, { passive: true });
  document.addEventListener('pointerleave', function () { mouse.ta = 0 });
  document.addEventListener('mouseleave', function () { mouse.ta = 0 });
  // size() reasigna el canvas y reinicia partículas: se agrupa en una sola llamada tras el redimensionado.
  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(size, 150);
  });

  function drawButtonWaterPulse(nowSec) {
    waterPulse.liveWaves.length = 0;
    if (!openBtn || !openBtn.classList.contains('visible') || reduce) {
      waterPulse.startedAt = null;
      return;
    }

    if (waterPulse.startedAt === null) waterPulse.startedAt = nowSec + 0.12;
    var elapsed = nowSec - waterPulse.startedAt;
    if (elapsed < 0) return;

    var rect = cachedOpenBtnRect || (cachedOpenBtnRect = openBtn.getBoundingClientRect());
    var cx = rect.left + rect.width * .5;
    var cy = rect.top + rect.height * .5;
    var phase = elapsed % waterPulse.interval;
    waterPulse.cx = cx;
    waterPulse.cy = cy;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (var ring = 0; ring < 3; ring++) {
      var delay = ring * .19;
      var age = (phase - delay) / waterPulse.duration;
      if (age < 0 || age > 1) continue;

      var radius = 22 + age * 43;
      var birth = smooth(0, .075, age);
      var envelope = birth * Math.pow(Math.max(0, 1 - age), 1.42);
      if (envelope < .008) continue;

      var width = 3.8 + age * .8;
      waterPulse.liveWaves.push({
        cx: cx, cy: cy, radius: radius, width: width,
        envelope: envelope, ring: ring
      });

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.arc(cx, cy, radius + .25, 0, Math.PI * 2);
      ctx.lineWidth = width * 2.3;
      ctx.strokeStyle = 'rgba(96,165,190,' + (envelope * .035) + ')';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius + 1.55, 0, Math.PI * 2);
      ctx.lineWidth = 2.1;
      ctx.strokeStyle = 'rgba(1,12,22,' + (envelope * .20) + ')';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius + .15, 0, Math.PI * 2);
      ctx.lineWidth = 1.65;
      ctx.strokeStyle = 'rgba(102,174,195,' + (envelope * .115) + ')';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius - .82, 0, Math.PI * 2);
      ctx.lineWidth = .72;
      ctx.strokeStyle = 'rgba(205,237,246,' + (envelope * .24) + ')';
      ctx.stroke();

      var lightShift = nowSec * .12 + ring * .62;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 1.15, 4.02 + lightShift, 5.02 + lightShift);
      ctx.lineWidth = .95;
      ctx.strokeStyle = 'rgba(235,249,253,' + (envelope * .34) + ')';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius + .55, 1.18 + lightShift * .7, 1.62 + lightShift * .7);
      ctx.lineWidth = .62;
      ctx.strokeStyle = 'rgba(150,207,225,' + (envelope * .22) + ')';
      ctx.stroke();
    }
    ctx.restore();
  }

  function refractParticleByWater(x, y) {
    var waves = waterPulse.liveWaves;
    if (!waves.length) return { x: x, y: y };
    var outX = x, outY = y;
    for (var i = 0; i < waves.length; i++) {
      var w = waves[i];
      if (w.envelope < .025) continue;
      var dx = outX - w.cx;
      var dy = outY - w.cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1) continue;

      var delta = dist - w.radius;
      var core = Math.exp(-(delta * delta) / (2 * 2.65 * 2.65));
      var trough = Math.exp(-((delta - 3.1) * (delta - 3.1)) / (2 * 3.9 * 3.9));
      var displacement = w.envelope * (2.25 * core - 0.72 * trough);
      var normalX = dx / dist;
      var normalY = dy / dist;
      outX += normalX * displacement;
      outY += normalY * displacement;
    }
    return { x: outX, y: outY };
  }

  function updateMenuLighting() {
    if (!menuLightDirty) return;
    if (!menuWrap || menuWrap.classList.contains('hidden')) return;
    menuLightDirty = false;
    var rect = cachedMenuRect || (cachedMenuRect = menu.getBoundingClientRect());
    var cx = rect.left + rect.width * 0.5;
    var cy = rect.top + rect.height * 0.5;

    var relX = mouse.x - rect.left;
    var relY = mouse.y - rect.top;
    menu.style.setProperty('--mx', relX + 'px');
    menu.style.setProperty('--my', relY + 'px');
    menuWrap.style.setProperty('--bx', relX + 'px');
    menuWrap.style.setProperty('--by', relY + 'px');

    var dx = mouse.x - cx;
    var dy = mouse.y - cy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var maxRange = 420;
    var influence = Math.max(0, 1 - dist / maxRange) * mouse.a;

    var shadowX = (-dx / (dist + 60)) * 24 * influence;
    var shadowY = 14 + (-dy / (dist + 60)) * 20 * influence;

    menuWrap.style.setProperty('--sx', shadowX.toFixed(1) + 'px');
    menuWrap.style.setProperty('--sy', shadowY.toFixed(1) + 'px');
    menuWrap.style.setProperty('--glow-int', (0.1 + influence * 0.65).toFixed(2));
  }

  // Sprite prerenderizado del foco del ratón para evitar createRadialGradient en cada frame
  var mouseGlowBaseK = 0.25;
  var mouseGlowSprite = (function () {
    var s = document.createElement('canvas');
    var sz = RADIUS * 2;
    s.width = sz; s.height = sz;
    var gCtx = s.getContext('2d');
    var k = mouseGlowBaseK;
    var g = gCtx.createRadialGradient(RADIUS, RADIUS, 0, RADIUS, RADIUS, RADIUS);
    g.addColorStop(0, 'rgba(80,205,255,' + (k * 2.5) + ')');
    g.addColorStop(0.25, 'rgba(0,160,255,' + (k * 1.7) + ')');
    g.addColorStop(0.6, 'rgba(0,90,205,' + (k * 0.75) + ')');
    g.addColorStop(1, 'rgba(0,30,80,0)');
    gCtx.fillStyle = g;
    gCtx.fillRect(0, 0, sz, sz);

    var coreG = gCtx.createRadialGradient(RADIUS, RADIUS, 0, RADIUS, RADIUS, RADIUS * 0.18);
    coreG.addColorStop(0, 'rgba(215,245,255,' + (k * 3.2) + ')');
    coreG.addColorStop(0.5, 'rgba(70,195,255,' + (k * 1.5) + ')');
    coreG.addColorStop(1, 'rgba(0,160,255,0)');
    gCtx.fillStyle = coreG;
    gCtx.beginPath(); gCtx.arc(RADIUS, RADIUS, RADIUS * 0.18, 0, 6.2832); gCtx.fill();
    return s;
  })();

  function frame(now) {
    if (document.hidden) { frameRaf = 0; return; }
    if (viewerCovers(now)) {
      // Fondo tapado por el visor: se comprueba solo 4 veces por segundo.
      frameRaf = setTimeout(function () { frameRaf = requestAnimationFrame(frame); }, 250);
      return;
    }
    var t = (now - t0) / 1000;
    // FPS adaptativos: ~30 FPS con interacción (cursor, pulso del menú, bioluminiscencia) y
    // ~15 FPS en reposo, cuando solo derivan las partículas (movimiento de décimas de píxel).
    var settled = Math.abs(mouse.tx - mouse.x) < .5 && Math.abs(mouse.ty - mouse.y) < .5 &&
                  Math.abs(mouse.ta - mouse.a) < .01;
    var minGap = (settled && !bioEvent.active && waterPulse.startedAt === null) ? 60 : 27;
    if (now - _lastFrameMs < minGap) { frameRaf = requestAnimationFrame(frame); return; }
    _k = Math.min(4, (now - _lastFrameMs) / 33.3);
    _lastFrameMs = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var f1 = 1 - Math.pow(1 - .16, _k), f2 = 1 - Math.pow(1 - .08, _k);
    mouse.x += (mouse.tx - mouse.x) * f1;
    mouse.y += (mouse.ty - mouse.y) * f1;
    mouse.a += (mouse.ta - mouse.a) * f2;

    updateMenuLighting();
    drawButtonWaterPulse(now / 1000);

    if (mouse.a > .01) {
      var dk = darkness(mouse.y);
      var k = mouse.a * (.085 + .12 * dk);
      ctx.globalAlpha = Math.min(1, k / mouseGlowBaseK);
      ctx.drawImage(mouseGlowSprite, mouse.x - RADIUS, mouse.y - RADIUS);
      ctx.globalAlpha = 1;
    }

    drawBioluminescence(t);

    var m = reduce ? 0 : _k;
    var hasWaves = waterPulse.liveWaves.length > 0;
    var hasMouse = mouse.a > .01;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += (p.vx + Math.sin(t * p.sp + p.ph) * .08) * m;
      p.y += p.vy * m;
      p.rot += p.vrot * 0.016 * m;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W }
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;

      var dk2 = darkness(p.y);
      var ambient = .28 * (1 - dk2);

      var drawX = p.x, drawY = p.y;
      if (hasWaves) {
        var refracted = refractParticleByWater(p.x, p.y);
        drawX = refracted.x; drawY = refracted.y;
      }
      var lit = 0;
      var litScale = 1;
      if (hasMouse) {
        var dx = drawX - mouse.x, dy = drawY - mouse.y;
        var dSq = dx * dx + dy * dy;
        if (dSq < RADIUS_SQ) {
          var d = Math.sqrt(dSq);
          var q = 1 - d / RADIUS;
          lit = Math.pow(q, 1.55) * mouse.a * 1.65;
          litScale = 1 + q * 0.45;
        }
      }

      var tw = .75 + .25 * Math.sin(t * 1.4 + p.tw);
      var ambientMax = ambient * tw;
      var cursorLight = lit * tw;
      var totalLight = Math.max(ambientMax, cursorLight);

      if (totalLight < .01) continue;

      if (cursorLight > ambientMax && cursorLight > 0.04) {
        var intensity = Math.min(1, cursorLight);
        ctx.fillStyle = 'rgba(' + Math.round(130 + 125 * intensity) + ',' + Math.round(210 + 45 * intensity) + ',255,' + totalLight + ')';
      } else {
        ctx.fillStyle = 'rgba(165,210,240,' + totalLight + ')';
      }

      var scale = p.r * 0.72 * litScale;
      if (scale < 0.85 && p.r < 1.25) {
        ctx.fillRect(Math.round(drawX), Math.round(drawY), 1, p.shape.type === 'streak' ? 2 : 1);
      } else {
        ctx.setTransform(1, 0, 0, 1, drawX, drawY);
        ctx.rotate(p.rot);
        if (p.shape.type === 'streak') {
          ctx.fillRect(-scale * p.shape.len * 0.5, -scale * p.shape.thick * 0.5, scale * p.shape.len, scale * p.shape.thick);
        } else {
          var pts = p.shape.pts;
          ctx.beginPath();
          ctx.moveTo(pts[0].x * scale, pts[0].y * scale);
          for (var kIdx = 1; kIdx < pts.length; kIdx++) {
            ctx.lineTo(pts[kIdx].x * scale, pts[kIdx].y * scale);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    frameRaf = requestAnimationFrame(frame);
  }

  var hideBtn = document.getElementById('hideMenuBtn');
  var menuBackdrop = document.getElementById('menuBackdrop');

  hideBtn.addEventListener('click', function () {
    cachedMenuRect = null; cachedOpenBtnRect = null;
    menuWrap.classList.add('hidden');
    openBtn.classList.add('visible');
    if (menuBackdrop) menuBackdrop.classList.remove('is-active');
    menuLightDirty = true;
    waterPulse.startedAt = performance.now() / 1000 + .12;
  });

  openBtn.addEventListener('click', function () {
    cachedMenuRect = null; cachedOpenBtnRect = null;
    openBtn.classList.remove('visible');
    waterPulse.startedAt = null;
    menuWrap.classList.remove('hidden');
    if (menuBackdrop) menuBackdrop.classList.add('is-active');
    menuLightDirty = true;
    track();
    if (!spotRaf && !document.hidden) spotRaf = requestAnimationFrame(renderSpotlight);
  });

  if (menuBackdrop) {
    menuBackdrop.addEventListener('click', function () {
      hideBtn.click();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menuWrap.classList.contains('hidden') && window.innerWidth <= 768) {
      hideBtn.click();
    }
  });

  var touchStartX = 0, touchStartY = 0;
  menuWrap.addEventListener('touchstart', function (e) {
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });
  menuWrap.addEventListener('touchend', function (e) {
    if (e.changedTouches.length === 1) {
      var diffX = e.changedTouches[0].clientX - touchStartX;
      var diffY = e.changedTouches[0].clientY - touchStartY;
      if (diffX < -45 && Math.abs(diffX) > Math.abs(diffY)) {
        hideBtn.click();
      }
    }
  }, { passive: true });

  var items = document.querySelectorAll('.menu button:not(.parent):not(.toggle-btn)');
  var group = document.querySelector('.menu .group');
  var parent = group.querySelector('.parent');

  var spotCv = document.getElementById('spotCv');
  var sCtx = spotCv.getContext('2d');
  var spotState = {
    fromY: 0, toY: 0,
    fromH: 40, toH: 40,
    t0: -10,
    initialized: false,
    ripples: [],
    dust: []
  };

  function initMenuDust() {
    if (spotState.dust.length === 0) {
      for (var i = 0; i < 12; i++) {
        spotState.dust.push({
          relY: (Math.random() - 0.5) * 35,
          xRatio: 0.15 + Math.random() * 0.7,
          speedY: 0.08 + Math.random() * 0.12,
          erraticSpeed: 1.2 + Math.random() * 1.8,
          size: Math.random() < 0.75 ? 1 : 2,
          ph: Math.random() * 6.28
        });
      }
    }
  }

  function springVal(t) {
    if (t <= 0) return 0;
    if (reduce || t > 3) return 1;
    var w = 11, z = 0.5;
    var d = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + (z * w / d) * Math.sin(d * t));
  }

  function getActiveTarget() {
    var cur = menu.querySelector('button[aria-current="true"]');
    if (!cur) return null;
    if (cur.closest('.sub') && !group.classList.contains('open')) cur = parent;
    var m = menu.getBoundingClientRect();
    var r = cur.getBoundingClientRect();
    if (r.height === 0) return null;
    return {
      y: (r.top - m.top - menu.clientTop) + r.height / 2,
      h: r.height
    };
  }

  function syncSpotlight(withRipple) {
    var target = getActiveTarget();
    if (!target) return;
    var nowSec = performance.now() / 1000;
    if (!spotState.initialized) {
      spotState.fromY = spotState.toY = target.y;
      spotState.fromH = spotState.toH = target.h;
      spotState.initialized = true;
      return;
    }
    var dt = nowSec - spotState.t0;
    var k = springVal(dt);
    var curY = spotState.fromY + (spotState.toY - spotState.fromY) * k;
    var curH = spotState.fromH + (spotState.toH - spotState.fromH) * k;

    if (Math.abs(target.y - spotState.toY) > 0.5) {
      spotState.fromY = curY;
      spotState.toY = target.y;
      spotState.fromH = curH;
      spotState.toH = target.h;
      spotState.t0 = nowSec;
      if (withRipple && !reduce) {
        spotState.ripples.push({ x: 26, y: target.y, t0: nowSec });
      }
    }
  }

  var _spotGrad = null, _spotGradW = 0, _spotEndGlow = null;

  function renderSpotlight(nowMs) {
    if (document.hidden || (menuWrap && menuWrap.classList.contains('hidden'))) {
      spotRaf = 0;
      return;
    }
    // Optimización: throttle spotlight a ~30 FPS (33 ms)
    if (nowMs - _lastSpotMs < 33) { spotRaf = requestAnimationFrame(renderSpotlight); return; }
    _lastSpotMs = nowMs;
    if (menuWrap) {
      var mW = menu.clientWidth;
      var mH = menu.clientHeight;
      if (mW > 0 && mH > 0) {
        initMenuDust();
        if (spotCv.width !== mW || spotCv.height !== mH) {
          spotCv.width = mW;
          spotCv.height = mH;
          _spotGrad = null;
        }
        sCtx.setTransform(1, 0, 0, 1, 0, 0);
        sCtx.clearRect(0, 0, mW, mH);

        if (spotState.initialized) {
          var nowSec = nowMs / 1000;
          var dt = nowSec - spotState.t0;
          var k = springVal(dt);
          var kNext = springVal(dt + 0.01);
          var kPrev = springVal(Math.max(0, dt - 0.01));
          var vel = (spotState.toY - spotState.fromY) * (kNext - kPrev) / 0.02;

          var ly = spotState.fromY + (spotState.toY - spotState.fromY) * k;
          var lh = spotState.fromH + (spotState.toH - spotState.fromH) * k;

          var angle = reduce ? 0 : Math.max(-0.38, Math.min(0.38, -vel * 0.00045));
          var sh = Math.tan(angle) * (mW - 12);

          var beamHalf = Math.max(14, lh * 0.42);
          var xStart = 5;
          var xEnd = mW - 4;
          var y1 = ly - beamHalf;
          var y2 = ly + beamHalf;

          sCtx.save();
          sCtx.globalCompositeOperation = 'lighter';

          if (!_spotGrad || _spotGradW !== mW) {
            _spotGradW = mW;
            _spotGrad = sCtx.createLinearGradient(xStart, 0, xEnd, 0);
            _spotGrad.addColorStop(0, 'rgba(80,210,255,0.6)');
            _spotGrad.addColorStop(0.55, 'rgba(0,160,255,0.25)');
            _spotGrad.addColorStop(1, 'rgba(0,160,255,0)');
          }
          sCtx.fillStyle = _spotGrad;
          sCtx.beginPath();
          sCtx.moveTo(xStart, y1);
          sCtx.lineTo(xStart, y2);
          sCtx.lineTo(xEnd, y2 + 14 + sh);
          sCtx.lineTo(xEnd, y1 - 14 + sh);
          sCtx.closePath();
          sCtx.fill();

          for (var i = 0; i < spotState.dust.length; i++) {
            var p = spotState.dust[i];
            p.relY -= p.speedY * (reduce ? 0 : 1);
            if (p.relY < -beamHalf + 2) {
              p.relY = beamHalf - 2;
              p.xRatio = 0.15 + Math.random() * 0.7;
            }

            var pxBase = xStart + p.xRatio * (xEnd - xStart);
            var erraticOffset = Math.sin(nowSec * p.erraticSpeed + p.ph) * 3;
            var px = pxBase + erraticOffset;

            var progress = p.xRatio;
            var curTop = y1 + ((y1 - 14 + sh) - y1) * progress;
            var curBot = y2 + ((y2 + 14 + sh) - y2) * progress;
            var py = ((curTop + curBot) / 2) + p.relY;

            py = Math.max(curTop + 1, Math.min(curBot - 1, py));

            var tw = 0.4 + 0.6 * Math.sin(nowSec * 2.5 + p.ph);
            var alpha = 0.65 + 0.35 * tw;

            sCtx.fillStyle = 'rgba(215, 245, 255, ' + alpha + ')';
            sCtx.fillRect(Math.round(px), Math.round(py), p.size, p.size);
          }

          sCtx.save();
          sCtx.translate(xEnd - 6, ly + sh);
          sCtx.scale(0.35, 1);
          if (!_spotEndGlow) {
            _spotEndGlow = sCtx.createRadialGradient(0, 0, 2, 0, 0, 48);
            _spotEndGlow.addColorStop(0, 'rgba(80,210,255,0.42)');
            _spotEndGlow.addColorStop(1, 'rgba(0,160,255,0)');
          }
          sCtx.fillStyle = _spotEndGlow;
          sCtx.fillRect(-48, -48, 96, 96);
          sCtx.restore();

          sCtx.lineCap = 'round';
          var layers = [
            [20, 'rgba(0,160,255,0.2)'],
            [12, 'rgba(50,195,255,0.34)'],
            [6, 'rgba(120,225,255,0.65)'],
            [3.5, 'rgba(220,250,255,0.95)']
          ];
          for (var j = 0; j < layers.length; j++) {
            sCtx.lineWidth = layers[j][0];
            sCtx.strokeStyle = layers[j][1];
            sCtx.beginPath();
            sCtx.moveTo(xStart, y1);
            sCtx.lineTo(xStart, y2);
            sCtx.stroke();
          }

          sCtx.globalCompositeOperation = 'source-over';
          sCtx.lineWidth = 2.2;
          sCtx.strokeStyle = '#FFFFFF';
          sCtx.beginPath();
          sCtx.moveTo(xStart, y1);
          sCtx.lineTo(xStart, y2);
          sCtx.stroke();

          for (var rIdx = spotState.ripples.length - 1; rIdx >= 0; rIdx--) {
            var rp = spotState.ripples[rIdx];
            var age = nowSec - rp.t0;
            if (age > 0.42) {
              spotState.ripples.splice(rIdx, 1);
              continue;
            }
            var p = age / 0.42;
            var op = Math.max(0, 1 - p);
            sCtx.save();
            sCtx.globalAlpha = op * 0.8;
            sCtx.strokeStyle = '#ffffff';
            sCtx.lineWidth = 2.2 * (1 - p * 0.5);
            sCtx.beginPath();
            sCtx.arc(rp.x, rp.y, 10 + 26 * p, 0, Math.PI * 2);
            sCtx.stroke();
            sCtx.restore();
          }

          sCtx.restore();
        }
      }
    }
    spotRaf = requestAnimationFrame(renderSpotlight);
  }

  function track() {
    var s = performance.now();
    (function f() {
      syncSpotlight(false);
      if (performance.now() - s < 450) requestAnimationFrame(f);
    })();
  }

  // El logotipo devuelve el menú a un estado neutro, sin selección ni foco activo.
  window.addEventListener('menu:deselect', function () {
    items.forEach(function (item) { item.removeAttribute('aria-current') });
    group.classList.remove('has-active', 'open');
    if (menuWrap) menuWrap.classList.remove('has-zones-open');
    parent.setAttribute('aria-expanded', 'false');
    spotState.initialized = false;
    spotState.ripples.length = 0;
    sCtx.clearRect(0, 0, spotCv.width, spotCv.height);
  });

  // Sincroniza el menú con lo que hay en pantalla. app.js avisa con
  // detail={view:'info'|'about'|'species-index'} o detail={zone:'abyssal',…};
  // un detail vacío significa que la vista visible no pertenece a ninguna opción.
  window.addEventListener('menu:sync', function (e) {
    var d = (e && e.detail) || {};
    var target = null;
    items.forEach(function (item) {
      var zone = item.getAttribute('data-zone');
      if (d.zone) { if (zone === d.zone) target = item; }
      else if (d.view && !zone && item.getAttribute('data-view') === d.view) target = item;
    });
    if (!target) {
      items.forEach(function (o) { o.removeAttribute('aria-current') });
      group.classList.remove('has-active');
      spotState.initialized = false;
      spotState.ripples.length = 0;
      sCtx.clearRect(0, 0, spotCv.width, spotCv.height);
      return;
    }
    var inSub = !!target.closest('.sub');
    if (inSub && !group.classList.contains('open')) {
      group.classList.add('open');
      if (menuWrap) menuWrap.classList.add('has-zones-open');
      parent.setAttribute('aria-expanded', 'true');
    }
    var already = target.getAttribute('aria-current') === 'true';
    if (!already) {
      items.forEach(function (o) { o.removeAttribute('aria-current') });
      target.setAttribute('aria-current', 'true');
    }
    group.classList.toggle('has-active', inSub);
    track();
    syncSpotlight(!already);
  });

  parent.addEventListener('click', function () {
    cachedMenuRect = null;
    var open = !group.classList.contains('open');
    group.classList.toggle('open', open);
    if (menuWrap) menuWrap.classList.toggle('has-zones-open', open);
    parent.setAttribute('aria-expanded', open ? 'true' : 'false');
    track();
  });

  items.forEach(function (b) {
    b.addEventListener('click', function () {
      items.forEach(function (o) { o.removeAttribute('aria-current') });
      b.setAttribute('aria-current', 'true');
      group.classList.toggle('has-active', !!b.closest('.sub'));
      syncSpotlight(true);
    });
  });

  window.addEventListener('resize', function () { cachedMenuRect = null; cachedOpenBtnRect = null; syncSpotlight(false) });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      if (!spotRaf && (!menuWrap || !menuWrap.classList.contains('hidden'))) spotRaf = requestAnimationFrame(renderSpotlight);
      if (!frameRaf) frameRaf = requestAnimationFrame(frame);
    }
  });
  syncSpotlight(false);
  spotRaf = requestAnimationFrame(renderSpotlight);

  size();
  frameRaf = requestAnimationFrame(frame);
})();
