/* Información + Acerca de: revelado al hacer scroll, carrusel de curiosidades,
   botones de "seguir explorando" y control de la foto del creador.
   Los textos los traduce i18n.js (data-i18n); aquí solo se alterna la visibilidad. */
(function () {
  'use strict';

  var body = document.getElementById('stageBody');
  var reducedMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var isEn = function () { return document.documentElement.lang === 'en'; };

  /* Marca/desmarca una clase temporal sin que los temporizadores se pisen. */
  function flash(el, cls, ms) {
    el.classList.add(cls);
    clearTimeout(el._flashTimer);
    el._flashTimer = setTimeout(function () { el.classList.remove(cls); }, ms);
  }

  /* ---------- Revelado al hacer scroll ---------- */
  var reveals = document.querySelectorAll('.info-reveal');

  if ('IntersectionObserver' in window && body) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { root: body, threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- Carrusel "¿Sabías que…?" ---------- */
  var curio = document.getElementById('curio');
  var items = curio ? Array.prototype.slice.call(curio.querySelectorAll('.curio-item')) : [];
  if (curio && items.length) {
    var progress = curio.querySelector('.curio-progress');
    var prevBtn = curio.querySelector('[data-curio-prev]');
    var nextBtn = curio.querySelector('[data-curio-next]');
    var toggleBtn = curio.querySelector('[data-curio-toggle]');
    var stage = curio.querySelector('.curio-stage');
    var segs = [];
    var current = 0;
    var reduced = reducedMq.matches;
    var playing = !reduced;
    var holdHover = false, holdFocus = false, holdView = false;

    var segLabel = function (n) { return (isEn() ? 'Go to fact ' : 'Ir al dato ') + n; };
    var toggleLabel = function () {
      return playing ? (isEn() ? 'Pause autoplay' : 'Pausar avance automático')
                     : (isEn() ? 'Resume autoplay' : 'Reanudar avance automático');
    };
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };

    var refreshState = function () {
      curio.classList.toggle('is-playing', playing);
      curio.classList.toggle('is-hold', holdHover || holdFocus || holdView);
      if (toggleBtn) {
        var label = toggleLabel();
        toggleBtn.setAttribute('aria-label', label);
        toggleBtn.setAttribute('title', label);
        toggleBtn.setAttribute('aria-pressed', playing ? 'false' : 'true');
      }
    };

    var show = function (index, dir) {
      var next = (index + items.length) % items.length;
      var prevItem = items[current];
      curio.style.setProperty('--dir', dir < 0 ? -1 : 1);
      if (next !== current && !reduced) flash(prevItem, 'is-leaving', 360);
      current = next;
      items.forEach(function (item, i) {
        var on = i === current;
        item.classList.toggle('is-current', on);
        item.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (on) { clearTimeout(item._flashTimer); item.classList.remove('is-leaving'); }
      });
      segs.forEach(function (seg, i) {
        seg.classList.toggle('is-current', i === current);
        seg.classList.toggle('is-done', i < current);
        seg.setAttribute('aria-current', i === current ? 'true' : 'false');
      });
    };

    var go = function (delta) { show(current + delta, delta); };

    items.forEach(function (item, i) {
      var num = item.querySelector('.curio-num');
      if (num) num.textContent = pad(i + 1) + ' / ' + pad(items.length);
      var seg = document.createElement('button');
      seg.type = 'button';
      seg.className = 'curio-seg';
      seg.setAttribute('aria-label', segLabel(i + 1));
      seg.innerHTML = '<span class="curio-fill"></span>';
      seg.addEventListener('click', function () { if (i !== current) show(i, i > current ? 1 : -1); });
      seg.querySelector('.curio-fill').addEventListener('animationend', function () {
        if (playing && i === current) go(1);
      });
      progress.appendChild(seg);
      segs.push(seg);
    });

    if (prevBtn) prevBtn.addEventListener('click', function () { go(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(1); });
    if (toggleBtn) {
      if (reduced) toggleBtn.hidden = true;
      toggleBtn.addEventListener('click', function () { playing = !playing; refreshState(); });
    }

    curio.addEventListener('mouseenter', function () { holdHover = true; refreshState(); });
    curio.addEventListener('mouseleave', function () { holdHover = false; refreshState(); });
    curio.addEventListener('focusin', function (e) {
      var focusVisible = false;
      try { focusVisible = e.target.matches(':focus-visible'); } catch (err) { }
      if (focusVisible) { holdFocus = true; refreshState(); }
    });
    curio.addEventListener('focusout', function () { holdFocus = false; refreshState(); });

    curio.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    });

    /* Gesto de deslizamiento en pantallas táctiles */
    if (stage) {
      var startX = null;
      stage.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse') startX = e.clientX;
      }, { passive: true });
      stage.addEventListener('pointerup', function (e) {
        if (startX === null) return;
        var dx = e.clientX - startX;
        startX = null;
        if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
      }, { passive: true });
      stage.addEventListener('pointercancel', function () { startX = null; }, { passive: true });
    }

    /* Solo avanza mientras el bloque está en pantalla */
    if ('IntersectionObserver' in window && body) {
      holdView = true;
      new IntersectionObserver(function (entries) {
        holdView = !entries[entries.length - 1].isIntersecting;
        refreshState();
      }, { root: body, threshold: 0.35 }).observe(curio);
    }

    window.addEventListener('abyss:languagechange', function () {
      segs.forEach(function (seg, i) { seg.setAttribute('aria-label', segLabel(i + 1)); });
      refreshState();
    });

    show(0, 1);
    refreshState();
  }

  /* ---------- Línea temporal de la exploración ---------- */
  var tline = document.getElementById('tline');
  var tItems = tline ? Array.prototype.slice.call(tline.querySelectorAll('.tline-item')) : [];
  var tDots = tline ? Array.prototype.slice.call(tline.querySelectorAll('.tline-dot')) : [];
  if (tline && tItems.length && tDots.length) {
    var tTrack = tline.querySelector('.tline-track');
    var tScroll = tline.querySelector('.tline-scroll');
    var tStage = tline.querySelector('.tline-stage');
    var tBig = tline.querySelector('.tline-big');
    var tSub = tline.querySelector('.tline-sub');
    var tPrev = tline.querySelector('[data-tl-prev]');
    var tNext = tline.querySelector('[data-tl-next]');
    var tCur = 0;
    var tReduced = reducedMq.matches;
    var tYears = tDots.map(function (dot) { return dot.querySelector('.tline-year').textContent; });
    var tByYear = tYears.map(function (y) {
      return tItems.reduce(function (acc, item, i) { if (item.getAttribute('data-year') === y) acc.push(i); return acc; }, []);
    });
    tTrack.style.setProperty('--n', tDots.length);
    tDots.forEach(function (dot, yi) { dot.classList.toggle('has-multi', tByYear[yi].length > 1); });

    var yearIndexOf = function (itemIndex) { return tYears.indexOf(tItems[itemIndex].getAttribute('data-year')); };

    var tLabels = function () {
      tDots.forEach(function (dot, yi) {
        var h = tItems[tByYear[yi][0]].querySelector('h3');
        var extra = tByYear[yi].length > 1 ? ' (' + tByYear[yi].length + ')' : '';
        dot.setAttribute('aria-label', tYears[yi] + ' — ' + (h ? h.textContent : '') + extra);
      });
    };

    var tSubLabel = function () {
      if (tSub) tSub.setAttribute('aria-label', isEn() ? 'Milestones of this year' : 'Hitos de este año');
    };

    var buildSub = function (yi) {
      if (!tSub) return;
      var list = tByYear[yi];
      tSub.textContent = '';
      tSub.hidden = list.length < 2;
      if (list.length < 2) return;
      list.forEach(function (itemIndex, n) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tline-sub-btn' + (itemIndex === tCur ? ' is-current' : '');
        b.textContent = String(n + 1);
        b.setAttribute('aria-current', itemIndex === tCur ? 'true' : 'false');
        b.addEventListener('click', function () { tShow(itemIndex); });
        tSub.appendChild(b);
      });
    };

    var tShow = function (index, focus) {
      index = Math.max(0, Math.min(tItems.length - 1, index));
      var prevIndex = tCur;
      tStage.setAttribute('data-dir', index < prevIndex ? 'prev' : 'next');
      if (index !== prevIndex && !tReduced) flash(tItems[prevIndex], 'is-leaving', 540);
      tCur = index;
      tItems.forEach(function (item, i) {
        item.classList.toggle('is-current', i === tCur);
        item.setAttribute('aria-hidden', i === tCur ? 'false' : 'true');
        if (i === tCur) { clearTimeout(item._flashTimer); item.classList.remove('is-leaving'); }
      });
      var yi = yearIndexOf(tCur);
      tDots.forEach(function (dot, i) {
        dot.classList.toggle('is-current', i === yi);
        dot.classList.toggle('is-past', i < yi);
        dot.setAttribute('aria-current', i === yi ? 'true' : 'false');
        dot.tabIndex = i === yi ? 0 : -1;
      });
      tBig.textContent = tYears[yi];
      tTrack.style.setProperty('--p', tDots.length > 1 ? yi / (tDots.length - 1) : 0);
      buildSub(yi);
      if (tPrev) tPrev.disabled = tCur === 0;
      if (tNext) tNext.disabled = tCur === tItems.length - 1;
      if (tScroll && tScroll.scrollWidth > tScroll.clientWidth) {
        var dd = tDots[yi];
        tScroll.scrollTo({ left: dd.offsetLeft - tScroll.clientWidth / 2 + dd.offsetWidth / 2, behavior: tReduced ? 'auto' : 'smooth' });
      }
      if (focus) tDots[yi].focus({ preventScroll: true });
    };

    var goYear = function (yi, focus) {
      yi = Math.max(0, Math.min(tYears.length - 1, yi));
      tShow(tByYear[yi][0], focus);
    };

    tDots.forEach(function (dot, yi) {
      dot.addEventListener('click', function () { goYear(yi); });
      dot.addEventListener('keydown', function (e) {
        var cur = yearIndexOf(tCur);
        var map = { ArrowRight: cur + 1, ArrowDown: cur + 1, ArrowLeft: cur - 1, ArrowUp: cur - 1, Home: 0, End: tYears.length - 1 };
        if (Object.prototype.hasOwnProperty.call(map, e.key)) { e.preventDefault(); goYear(map[e.key], true); }
      });
    });
    if (tPrev) tPrev.addEventListener('click', function () { tShow(tCur - 1); });
    if (tNext) tNext.addEventListener('click', function () { tShow(tCur + 1); });

    /* El scramble de i18n dura hasta ~900 ms: se esperan los textos finales antes de leerlos. */
    var tLabelTimer = 0;
    window.addEventListener('abyss:languagechange', function () {
      clearTimeout(tLabelTimer);
      tLabelTimer = setTimeout(tLabels, 1000);
      tSubLabel();
    });
    tLabels();
    tSubLabel();
    tShow(0);
  }

  /* ---------- Botones de "seguir descendiendo" ----------
     Reutilizan los botones del menú para que la navegación y el resaltado sigan igual. */
  function bindGo(attr, menuAttr) {
    document.querySelectorAll('[' + attr + ']').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.querySelector('.menu button[' + menuAttr + '="' + btn.getAttribute(attr) + '"]');
        if (target) target.click();
      });
    });
  }
  bindGo('data-go-zone', 'data-zone');
  bindGo('data-go-view', 'data-view');

  document.querySelectorAll('[data-go-search]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = document.getElementById('futureSearch');
      if (input) input.focus();
    });
  });

  /* ---------- Foto del creador ---------- */
  var photo = document.querySelector('.about-photo');
  if (photo) {
    photo.addEventListener('error', function () { photo.classList.add('is-broken'); });
    photo.addEventListener('load', function () { photo.classList.remove('is-broken'); });
    /* Si falló antes de enganchar el listener, se detecta aquí. */
    if (photo.complete && photo.naturalWidth === 0 && photo.getAttribute('src')) photo.classList.add('is-broken');
  }
})();
