(function () {
  'use strict';

  var dataEl = document.getElementById('translation-data');
  var dictionaries;
  try {
    dictionaries = JSON.parse(dataEl.textContent);
  } catch (error) {
    console.error('[i18n] No se pudo leer #translation-data', error);
    return;
  }

  var toggle = document.getElementById('languageToggle');
  var searchShell = document.getElementById('searchShell');
  var currentLanguage = 'es';

  try {
    var savedLanguage = window.localStorage.getItem('abyssal-language');
    if (savedLanguage === 'es' || savedLanguage === 'en') currentLanguage = savedLanguage;
  } catch (error) { }

  /* ── Efecto scramble: caracteres aleatorios parpadean hasta que cada letra
        cristaliza en su posición final de forma aleatoria ── */
  var SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%&';
  var SCRAMBLE_LEN = SCRAMBLE_CHARS.length;
  var FRAME_MS = 40;                      /* ~25 fps */
  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* Un único bucle requestAnimationFrame para TODOS los textos que se animan. */
  var active = new Map();                 /* nodo -> estado */
  var rafId = 0;
  var lastFrame = 0;

  /* Acepta un elemento o un nodo de texto. */
  function setText(target, value) {
    if (target.nodeType === 3) { if (target.nodeValue !== value) target.nodeValue = value; return; }
    var first = target.firstChild;
    if (first && first.nodeType === 3 && first === target.lastChild) {
      if (first.nodeValue !== value) first.nodeValue = value;
    } else {
      target.textContent = value;
    }
  }

  function frame(now) {
    rafId = 0;
    if (!active.size) return;
    if (now - lastFrame < FRAME_MS) { rafId = requestAnimationFrame(frame); return; }
    lastFrame = now;

    active.forEach(function (st, node) {
      var progress = Math.min((now - st.start) / st.duration, 1);
      if (progress >= 1) {
        setText(node, st.text);
        active.delete(node);
        return;
      }
      var chance = progress * 1.6;
      var resolved = st.resolved, text = st.text, len = st.len, out = '';
      for (var i = 0; i < len; i++) {
        if (!resolved[i] && Math.random() < chance) resolved[i] = 1;
        var ch = text.charAt(i);
        out += (resolved[i] || ch === ' ') ? ch : SCRAMBLE_CHARS.charAt((Math.random() * SCRAMBLE_LEN) | 0);
      }
      setText(node, out);
    });

    if (active.size) rafId = requestAnimationFrame(frame);
  }

  function scrambleText(element, finalText, duration) {
    finalText = String(finalText == null ? '' : finalText);
    active.delete(element);
    if (!finalText || reducedMotion) { setText(element, finalText); return; }

    duration = duration || Math.min(900, 420 + finalText.length * 1.6);

    active.set(element, {
      text: finalText,
      len: finalText.length,
      resolved: new Uint8Array(finalText.length),
      start: performance.now(),
      duration: duration
    });
    if (!rafId) rafId = requestAnimationFrame(frame);
  }

  /* Solo se anima lo que está realmente a la vista. */
  function isOnScreen(node, vw, vh, stageRect) {
    if (!node.getClientRects().length) return false;
    if (node.closest('.curio-item:not(.is-current), .tline-item:not(.is-current)')) return false;
    var r = node.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return false;
    if (stageRect && node.closest('#stageBody') && (r.bottom < stageRect.top || r.top > stageRect.bottom)) return false;
    return true;
  }

  window.abyssScramble = scrambleText;
  window.abyssScrambleCancel = function (element) { active.delete(element); };

  function applyAttr(attr, target) {
    var words = dictionaries.languages[currentLanguage];
    document.querySelectorAll('[' + attr + ']').forEach(function (element) {
      var key = element.getAttribute(attr);
      if (Object.prototype.hasOwnProperty.call(words, key)) element.setAttribute(target, words[key]);
    });
  }

  function applyLanguage(language, animate) {
    var safeLanguage = dictionaries.languages[language] ? language : dictionaries.defaultLanguage;
    var words = dictionaries.languages[safeLanguage];
    currentLanguage = safeLanguage;
    document.documentElement.lang = safeLanguage;
    document.title = words.pageTitle;

    /* Lectura (sin escribir) y escritura por separado: evita layout forzado. */
    var pending = [];
    document.querySelectorAll('[data-i18n]').forEach(function (element) {
      var key = element.getAttribute('data-i18n');
      if (Object.prototype.hasOwnProperty.call(words, key)) pending.push([element, words[key]]);
    });
    var flags = null;
    if (animate && !reducedMotion) {
      var vw = window.innerWidth, vh = window.innerHeight;
      var stageEl = document.getElementById('stageBody');
      var stageRect = stageEl ? stageEl.getBoundingClientRect() : null;
      flags = pending.map(function (p) { return isOnScreen(p[0], vw, vh, stageRect); });
    }
    pending.forEach(function (p, i) {
      if (flags && flags[i]) scrambleText(p[0], p[1]);
      else { active.delete(p[0]); setText(p[0], p[1]); }
    });

    applyAttr('data-i18n-placeholder', 'placeholder');
    applyAttr('data-i18n-title', 'title');
    applyAttr('data-i18n-aria-label', 'aria-label');

    var codeEl = toggle && toggle.querySelector('#languageToggleCode');
    if (codeEl) {
      if (animate) scrambleText(codeEl, words.languageToggleCode);
      else codeEl.textContent = words.languageToggleCode;
    }
    try { window.localStorage.setItem('abyssal-language', safeLanguage); } catch (error) { }
    window.dispatchEvent(new CustomEvent('abyss:languagechange', { detail: { animate: !!animate } }));
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      applyLanguage(currentLanguage === 'es' ? 'en' : 'es', true);
    });
  }

  /* ── Buscador ── */
  var futureSearch = document.getElementById('futureSearch');
  var searchModeToggle = document.getElementById('searchModeToggle');
  var searchSuggestions = document.getElementById('searchSuggestions');

  /* Se lee en cada búsqueda: si species.js carga después de este script, también funciona. */
  function getSpecies() {
    return (window.ABYSS_DATA && Array.isArray(window.ABYSS_DATA.species)) ? window.ABYSS_DATA.species : [];
  }

  function capitalizeFirst(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
  }

  function normalizeSearchText(str) {
    var text = String(str || '').trim().toLowerCase();
    return text.normalize ? text.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : text;
  }

  if (searchModeToggle && futureSearch && searchSuggestions) {
    var modeButtons = searchModeToggle.querySelectorAll('[data-search-mode]');
    var currentSearchMode = 'common';
    var shown = [];                         /* [{item, label}] de las sugerencias visibles */

    var setSearchMode = function (mode) {
      currentSearchMode = mode === 'latin' ? 'latin' : 'common';
      searchModeToggle.setAttribute('data-mode', currentSearchMode);
      futureSearch.setAttribute('data-search-mode', currentSearchMode);
      modeButtons.forEach(function (button) {
        var isActive = button.getAttribute('data-search-mode') === currentSearchMode;
        button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        button.classList.toggle('is-active', isActive);
      });
      filterAndShowSuggestions(futureSearch.value);
    };

    modeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        setSearchMode(button.getAttribute('data-search-mode'));
      });
    });

    var hideSuggestions = function () {
      searchSuggestions.style.display = 'none';
    };

    var buildSuggestion = function (entry, index) {
      var item = entry.item;
      var div = document.createElement('div');
      div.className = 'search-suggestion-item';
      div.style.setProperty('--i', index);
      div.dataset.index = index;

      var baseCommon = currentLanguage === 'en'
        ? (item.name || item.nombre || item.latin || '')
        : (item.nombre || item.name || item.latin || '');
      var baseLatin = item.latin || '';
      var depth = item.depth ? ' (' + item.depth + ')' : '';
      var main, sub;
      if (currentSearchMode === 'latin') {
        main = baseLatin.toUpperCase();
        sub = capitalizeFirst(baseCommon) + depth;
      } else {
        main = baseCommon.toUpperCase();
        sub = capitalizeFirst(baseLatin) + depth;
      }
      entry.label = main;

      /* Polvo luminoso abisal (solo se anima en hover vía CSS). */
      var particleLayer = document.createElement('span');
      particleLayer.className = 'suggestion-particles';
      particleLayer.setAttribute('aria-hidden', 'true');
      for (var p = 0; p < 8; p++) {
        var particle = document.createElement('i');
        particle.style.setProperty('--x', (7 + Math.random() * 86) + '%');
        particle.style.setProperty('--size', (1 + Math.random() * 1.5) + 'px');
        particle.style.setProperty('--delay', (-Math.random() * 4) + 's');
        particle.style.setProperty('--duration', (3.2 + Math.random() * 2.2) + 's');
        particle.style.setProperty('--drift', ((Math.random() - 0.5) * 22) + 'px');
        particleLayer.appendChild(particle);
      }

      /* textContent en lugar de innerHTML: los nombres nunca se interpretan como HTML. */
      var mainEl = document.createElement('span');
      mainEl.textContent = main;
      var subEl = document.createElement('span');
      subEl.className = 's-latin';
      subEl.textContent = sub;

      div.append(particleLayer, mainEl, subEl);
      return div;
    };

    var filterAndShowSuggestions = function (query) {
      var q = normalizeSearchText(query);
      searchSuggestions.textContent = '';
      shown = [];
      if (!q) { hideSuggestions(); return; }

      getSpecies().forEach(function (item) {
        var hit;
        if (currentSearchMode === 'latin') {
          hit = normalizeSearchText(item.latin).indexOf(q) !== -1;
        } else {
          hit = normalizeSearchText(item.nombre).indexOf(q) !== -1 ||
                normalizeSearchText(item.name).indexOf(q) !== -1;
        }
        if (hit) shown.push({ item: item, label: '' });
      });

      if (!shown.length) { hideSuggestions(); return; }

      var fragment = document.createDocumentFragment();
      shown.forEach(function (entry, index) { fragment.appendChild(buildSuggestion(entry, index)); });
      searchSuggestions.appendChild(fragment);
      searchSuggestions.style.display = 'block';
    };

    /* Delegación: un único listener en lugar de varios por cada sugerencia. */
    var lastSuggDiv = null, lastSuggRect = null;
    searchSuggestions.addEventListener('pointermove', function (event) {
      var div = event.target.closest && event.target.closest('.search-suggestion-item');
      if (!div) return;
      if (div !== lastSuggDiv) { lastSuggDiv = div; lastSuggRect = div.getBoundingClientRect(); }
      div.style.setProperty('--sx', (event.clientX - lastSuggRect.left) + 'px');
      div.style.setProperty('--sy', (event.clientY - lastSuggRect.top) + 'px');
    }, { passive: true });

    searchSuggestions.addEventListener('pointerout', function (event) {
      var div = event.target.closest && event.target.closest('.search-suggestion-item');
      if (!div || div.contains(event.relatedTarget)) return;
      if (div === lastSuggDiv) { lastSuggDiv = null; lastSuggRect = null; }
      div.style.setProperty('--sx', '50%');
      div.style.setProperty('--sy', '50%');
    }, { passive: true });

    searchSuggestions.addEventListener('click', function (event) {
      var div = event.target.closest && event.target.closest('.search-suggestion-item');
      if (!div) return;
      var entry = shown[Number(div.dataset.index)];
      if (!entry) return;
      futureSearch.value = entry.label;
      futureSearch.blur();
      hideSuggestions();
      window.dispatchEvent(new CustomEvent('abyss:open-species', { detail: { item: entry.item } }));
    });

    futureSearch.addEventListener('input', function () {
      filterAndShowSuggestions(futureSearch.value);
    });

    futureSearch.addEventListener('focus', function () {
      if (futureSearch.value.trim()) filterAndShowSuggestions(futureSearch.value);
    });

    document.addEventListener('click', function (e) {
      if (!searchShell || !searchShell.contains(e.target)) hideSuggestions();
    });

    setSearchMode('common');
  }

  if (searchShell) {
    var shellRect = null;
    searchShell.addEventListener('pointerenter', function () { shellRect = searchShell.getBoundingClientRect(); }, { passive: true });
    searchShell.addEventListener('pointermove', function (event) {
      var rect = shellRect || (shellRect = searchShell.getBoundingClientRect());
      searchShell.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
      searchShell.style.setProperty('--my', (event.clientY - rect.top) + 'px');
    }, { passive: true });
    searchShell.addEventListener('pointerleave', function () {
      shellRect = null;
      searchShell.style.setProperty('--mx', '50%');
      searchShell.style.setProperty('--my', '50%');
    }, { passive: true });

    if (futureSearch) {
      futureSearch.addEventListener('focus', function () { searchShell.classList.add('is-input-focused'); });
      futureSearch.addEventListener('blur', function () { searchShell.classList.remove('is-input-focused'); });
    }
  }

  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    fetch(new URL('public/data/translations.json', window.location.href), { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('No se pudo cargar public/data/translations.json');
        return response.json();
      })
      .then(function (data) {
        if (data && data.languages && data.languages.es && data.languages.en) {
          dictionaries = data;
          applyLanguage(currentLanguage);
        }
      })
      .catch(function () { });
  }

  applyLanguage(currentLanguage);
})();
