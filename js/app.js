(function () {
  var root = document.documentElement, stage = document.getElementById('stage');
  var body = document.getElementById('stageBody'), soonTitle = document.getElementById('soonTitle');
  var menuWrap = document.getElementById('menuWrap'), openBtn = document.getElementById('openMenuBtn'), hideBtn = document.getElementById('hideMenuBtn');
  var logo = document.querySelector('.menu-logo');
  var mq = window.matchMedia('(max-width:760px)');
  var views = stage.querySelectorAll('.view');

  var dissolveCanvas = document.getElementById('waterDissolveCanvas');
  var dissolveCtx = null;
  try {
    dissolveCtx = dissolveCanvas && dissolveCanvas.getContext('2d', { alpha: true, desynchronized: true });
  } catch (_) {
    dissolveCtx = dissolveCanvas && dissolveCanvas.getContext('2d');
  }
  var dissolveParticles = [];
  var dissolveFrame = 0;
  var dissolveDpr = 1;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sprites de burbujas prerenderizados una sola vez. Se reutilizan durante
  // toda la disolución para mantener el burbujeo intenso sin filtros costosos.
  function makeBubbleSprite(diameter, highlight) {
    var pixelRatio = 2;
    var sprite = document.createElement('canvas');
    sprite.width = Math.ceil(diameter * pixelRatio);
    sprite.height = Math.ceil(diameter * pixelRatio);
    var g = sprite.getContext('2d');
    g.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    var c = diameter / 2, r = diameter * .35;

    var halo = g.createRadialGradient(c, c, r * .12, c, c, diameter * .5);
    halo.addColorStop(0, highlight ? 'rgba(125,235,255,.23)' : 'rgba(80,200,255,.16)');
    halo.addColorStop(.58, 'rgba(15,145,230,.08)');
    halo.addColorStop(1, 'rgba(10,110,200,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(c, c, diameter * .5, 0, Math.PI * 2); g.fill();

    var glass = g.createRadialGradient(c - r * .34, c - r * .4, 0, c, c, r * 1.38);
    glass.addColorStop(0, 'rgba(245,254,255,.38)');
    glass.addColorStop(.28, 'rgba(135,225,255,.19)');
    glass.addColorStop(.72, 'rgba(25,150,220,.07)');
    glass.addColorStop(1, 'rgba(10,95,165,.015)');
    g.fillStyle = glass;
    g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fill();

    g.lineWidth = Math.max(.7, diameter * .045);
    g.strokeStyle = highlight ? 'rgba(205,250,255,.98)' : 'rgba(130,225,255,.9)';
    g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke();

    g.lineWidth = Math.max(.6, diameter * .055);
    g.strokeStyle = 'rgba(250,255,255,.94)';
    g.beginPath(); g.arc(c, c, r * .78, Math.PI * 1.08, Math.PI * 1.72); g.stroke();

    g.fillStyle = 'rgba(255,255,255,.98)';
    g.beginPath(); g.arc(c - r * .34, c - r * .4, Math.max(.65, diameter * .065), 0, Math.PI * 2); g.fill();
    return sprite;
  }
  // Burbujas pequeñas y ligeras, con algunos tamaños medios para dar profundidad.
  // Los sprites se prerenderizan una sola vez y se reutilizan durante la disolución.
  var bubbleSprites = [
    makeBubbleSprite(6, false),
    makeBubbleSprite(8, false),
    makeBubbleSprite(10, true),
    makeBubbleSprite(13, true),
    makeBubbleSprite(17, true)
  ];

  function fitDissolveCanvas() {
    // El lienzo ocupa toda la ventana, no solo el panel. Así las burbujas
    // siguen ascendiendo por delante de la cabecera y pueden salir por arriba.
    var viewportWidth = window.innerWidth;
    var viewportHeight = window.innerHeight;
    var screenArea = Math.max(1, viewportWidth * viewportHeight);
    dissolveDpr = Math.min(window.devicePixelRatio || 1, 1.15);
    // Límite conservador de píxeles para mantener fluidez también a pantalla completa.
    var maxPixels = 850000;
    if (screenArea * dissolveDpr * dissolveDpr > maxPixels) {
      dissolveDpr = Math.sqrt(maxPixels / screenArea);
    }
    dissolveDpr = Math.max(.65, dissolveDpr);
    dissolveCanvas.style.left = '0px';
    dissolveCanvas.style.top = '0px';
    dissolveCanvas.style.width = viewportWidth + 'px';
    dissolveCanvas.style.height = viewportHeight + 'px';
    dissolveCanvas.style.borderRadius = '0';
    dissolveCanvas.width = Math.max(1, Math.round(viewportWidth * dissolveDpr));
    dissolveCanvas.height = Math.max(1, Math.round(viewportHeight * dissolveDpr));
    dissolveCtx.setTransform(dissolveDpr, 0, 0, dissolveDpr, 0, 0);
    return { width: viewportWidth, height: viewportHeight };
  }

  function paintWaterDissolve(rect) {
    if (!dissolveCanvas || !dissolveCtx || reducedMotion) return;
    if (dissolveFrame) cancelAnimationFrame(dissolveFrame);
    dissolveParticles.length = 0;
    var viewport = fitDissolveCanvas();

    // El lienzo usa coordenadas de pantalla; el nacimiento de las burbujas
    // sigue restringido al rectángulo del panel central.
    var width = viewport.width, height = viewport.height, area = rect.width * rect.height;
    // La superficie completa genera burbujas, pero ahora todas obedecen a la
    // flotabilidad: ascienden. Un grupo estalla en mitad del recorrido y otro
    // continúa hasta atravesar el borde superior.
    var targetCount = Math.max(200, Math.min(600, Math.round(area / 1800)));
    var spacing = Math.sqrt(area / targetCount);
    var columns = Math.max(1, Math.ceil(rect.width / spacing));
    var rows = Math.max(1, Math.ceil(rect.height / spacing));
    var cellWidth = rect.width / columns, cellHeight = rect.height / rows;
    var start = performance.now();

    for (var row = 0; row < rows; row++) {
      for (var col = 0; col < columns; col++) {
        // Origen repartido por toda la superficie con una distribución
        // irregular para evitar una cuadrícula perceptible.
        var x = rect.left + (col + .08 + Math.random() * .84 + (row % 2) * .19) * cellWidth;
        var y = rect.top + (row + .06 + Math.random() * .88) * cellHeight;
        x = Math.max(rect.left + 5, Math.min(rect.right - 5, x));
        // Nacen dentro de toda la superficie del panel, nunca en el header.
        y = Math.max(rect.top + 5, Math.min(rect.bottom - 5, y));

        var pick = Math.random();
        // Microburbujas y pequeñas burbujas; las medianas son solo acentos.
        var spriteIndex = pick < .30 ? 0 : (pick < .62 ? 1 : (pick < .88 ? 2 : (pick < .98 ? 3 : 4)));
        var baseSize = [4.8, 5.9, 7.2, 9.1, 11.3][spriteIndex];
        var size = baseSize * (.84 + Math.random() * .38);

        // Ascenso más enérgico: las burbujas aceleran hacia arriba y
        // reciben impulsos laterales fuertes e irregulares, sin caer.
        // Ascenso enérgico con velocidad variable para que cada burbuja
        // recorra una distancia distinta antes de estallar o escapar.
        var riseSpeed = 520 + Math.random() * 340;
        var vx = (Math.random() - .5) * (210 + Math.random() * 230);
        var ax = (Math.random() - .5) * (170 + Math.random() * 230);
        var ay = -(35 + Math.random() * 70);
        var wobble = 18 + Math.random() * 38;
        var wobble2 = 8 + Math.random() * 23;
        var wave = 5.2 + Math.random() * 8.8;
        var phase = Math.random() * Math.PI * 2;

        // La mayoría estalla antes de alcanzar la cabecera. Solo una minoría
        // consigue atravesarla y salir por el borde superior de la pantalla.
        // Solo una pequeña minoría consigue atravesar el header. El resto
        // estalla a alturas distintas, con clara preferencia por explosiones
        // tempranas para que el efecto sea efervescente y no se prolongue.
        var burstsBeforeTop = Math.random() < .97;
        var availableRise = Math.max(5, y - size - 3);
        var popBand = Math.random();
        var popFraction = popBand < .58
          ? (.05 + Math.random() * .16)   // 5–21 %: estallidos muy tempranos.
          : (popBand < .91
            ? (.18 + Math.random() * .19) // 18–37 %: estallidos a media subida.
            : (.35 + Math.random() * .18)); // 35–53 %: unos pocos estallan más arriba.
        var popDistance = availableRise * popFraction;
        var popAt = burstsBeforeTop ? Math.max(22, (popDistance / riseSpeed) * 1000) : 0;
        var popDuration = burstsBeforeTop ? (58 + Math.random() * 55) : 0;
        // Las pocas supervivientes desaparecen justo después de salir por arriba;
        // se elimina la sobrevida artificial que las mantenía demasiado tiempo.
        var escapeLife = burstsBeforeTop ? 0 : ((y + size + 12) / riseSpeed) * 1000 + 145;
        var burstBits = [];
        if (burstsBeforeTop) {
          // Microburbujas lanzadas en abanico ascendente al estallar.
          // Se calculan una sola vez para evitar trabajo aleatorio por frame.
          var bitCount = 7 + Math.floor(Math.random() * 5);
          for (var bit = 0; bit < bitCount; bit++) {
            burstBits.push({
              vx: (Math.random() - .5) * (260 + Math.random() * 320),
              vy: -(300 + Math.random() * 500),
              ax: (Math.random() - .5) * 170,
              drift: (Math.random() - .5) * 25,
              size: 1.5 + Math.random() * 2.4,
              sprite: bubbleSprites[Math.random() < .72 ? 0 : 1],
              delay: Math.random() * 18
            });
          }
        }

        dissolveParticles.push({
          x: x, y: y,
          vx: vx, vy: -riseSpeed,
          ax: ax, ay: ay,
          drift: wobble, drift2: wobble2,
          phase: phase, wave: wave,
          size: size,
          alpha: .76 + Math.random() * .24,
          sprite: bubbleSprites[spriteIndex],
          delay: Math.random() * 62,
          burstsBeforeTop: burstsBeforeTop,
          popAt: popAt,
          popDuration: popDuration,
          burstBits: burstBits,
          life: burstsBeforeTop ? popAt + 195 + Math.random() * 35 : escapeLife
        });
      }
    }

    dissolveCanvas.classList.add('is-active');
    var lastPaint = 0;
    function render(frameTime) {
      if (frameTime - lastPaint < 15) {
        dissolveFrame = requestAnimationFrame(render);
        return;
      }
      lastPaint = frameTime;
      var ctx = dissolveCtx;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      var alive = false;

      for (var j = 0; j < dissolveParticles.length; j++) {
        var p = dissolveParticles[j];
        var age = frameTime - start - p.delay;
        if (age < 0) { alive = true; continue }
        if (age >= p.life) continue;

        var t = age * .001;
        var x = p.x + p.vx * t + .5 * p.ax * t * t +
          Math.sin(t * p.wave + p.phase) * p.drift +
          Math.sin(t * (p.wave * 1.73) + p.phase * .71) * p.drift2;
        var y = p.y + p.vy * t + .5 * p.ay * t * t +
          Math.sin(t * (p.wave * .42) + p.phase * 1.27) * 2.4;

        // Las burbujas que no estallan permanecen vivas hasta cruzar el borde
        // superior. No se apagan antes: salen del encuadre de forma natural.
        if (!p.burstsBeforeTop && y < -p.size) { continue }
        alive = true;

        // La deriva horizontal queda contenida en el panel; así la salida
        // visible ocurre por arriba y no por los laterales.
        var half = p.size * .55;
        x = Math.max(half, Math.min(width - half, x));

        var alpha = p.alpha;
        var size = p.size * (.94 + .06 * Math.min(1, age / 55));
        if (p.burstsBeforeTop && age > p.popAt) {
          var burstAge = age - p.popAt;
          var popProgress = Math.min(1, burstAge / 145);
          // Núcleo: destello corto y colapso rápido, sin anillos ni ondas.
          size *= 1 + popProgress * .48;
          alpha *= Math.pow(1 - popProgress, 2.15);

          // El estallido expulsa microburbujas en abanico, todas con impulso
          // ascendente. Las trayectorias se resuelven con fórmulas ligeras.
          if (burstAge < 250 && p.burstBits && p.burstBits.length) {
            var burstT = burstAge * .001;
            var popT = p.popAt * .001;
            var burstX = p.x + p.vx * popT + .5 * p.ax * popT * popT +
              Math.sin(popT * p.wave + p.phase) * p.drift +
              Math.sin(popT * (p.wave * 1.73) + p.phase * .71) * p.drift2;
            var burstY = p.y + p.vy * popT + .5 * p.ay * popT * popT +
              Math.sin(popT * (p.wave * .42) + p.phase * 1.27) * 2.4;
            for (var bi = 0; bi < p.burstBits.length; bi++) {
              var bit = p.burstBits[bi];
              var bitAge = Math.max(0, burstAge - bit.delay);
              if (bitAge >= 185) continue;
              var bt = bitAge * .001;
              var bitX = burstX + bit.vx * bt + .5 * bit.ax * bt * bt +
                Math.sin(bt * 13 + p.phase + bi) * bit.drift;
              var bitY = burstY + bit.vy * bt - 105 * bt * bt;
              var bitAlpha = p.alpha * Math.max(0, 1 - bitAge / 185) * .98;
              var bitSize = bit.size * (1 + Math.min(1, bitAge / 45) * .18);
              ctx.globalAlpha = bitAlpha;
              ctx.drawImage(bit.sprite, bitX - bitSize / 2, bitY - bitSize / 2, bitSize, bitSize);
            }
          }
        }
        if (y < -size && !p.burstsBeforeTop) continue;
        if (age <= p.popAt || !p.burstsBeforeTop) {
          ctx.globalAlpha = alpha;
          ctx.drawImage(p.sprite, x - size / 2, y - size / 2, size, size);
        } else if (age - p.popAt < p.popDuration) {
          // Destello central breve: la burbuja revienta y se expande antes de desaparecer.
          var flashProgress = Math.min(1, (age - p.popAt) / p.popDuration);
          var flashSize = size * (1.15 + flashProgress * 1.05);
          ctx.globalAlpha = p.alpha * .72 * Math.pow(1 - flashProgress, 1.7);
          ctx.drawImage(p.sprite, x - flashSize / 2, y - flashSize / 2, flashSize, flashSize);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (alive) {
        dissolveFrame = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
        dissolveCanvas.classList.remove('is-active');
        dissolveCanvas.width = 1;
        dissolveCanvas.height = 1;
        dissolveParticles.length = 0;
        dissolveFrame = 0;
      }
    }
    dissolveFrame = requestAnimationFrame(render);
  }

  function dismissStage() {
    // Si el panel central ya está oculto no hay nada abierto que disolver:
    // no se lanzan burbujas ni se repite la animación.
    var alreadyHidden = stage.classList.contains('is-dismissed') || stage.classList.contains('is-dismissing');
    var isMobile = mq.matches || window.innerWidth <= 768;
    if (isMobile) {
      menuWrap.classList.add('hidden');
      if (menuBackdrop) menuBackdrop.classList.remove('is-active');
      openBtn.classList.add('visible');
    }
    if (alreadyHidden) return;
    if (!reducedMotion) paintWaterDissolve(stage.getBoundingClientRect());
    stage.classList.add('is-dismissing');
    requestAnimationFrame(function () { stage.classList.add('is-dismissed') });
    window.dispatchEvent(new Event('menu:deselect'));
  }
  function restoreStage(skipMenuSync) {
    var wasHidden = stage.classList.contains('is-dismissed') || stage.classList.contains('is-dismissing');
    stage.classList.remove('is-dismissed', 'is-dismissing');
    // Si el panel estaba oculto (el menú quedó sin selección), vuelve a marcar la opción de lo que se ve.
    if (wasHidden && !skipMenuSync) syncMenu(getActiveViewName());
    if (dissolveFrame) {
      cancelAnimationFrame(dissolveFrame);
      dissolveFrame = 0;
      if (dissolveCtx) {
        dissolveCtx.setTransform(1, 0, 0, 1, 0, 0);
        dissolveCtx.clearRect(0, 0, dissolveCanvas.width, dissolveCanvas.height);
      }
      if (dissolveCanvas) {
        dissolveCanvas.classList.remove('is-active');
        dissolveCanvas.style.width = '0px';
        dissolveCanvas.style.height = '0px';
        dissolveCanvas.width = 1;
        dissolveCanvas.height = 1;
      }
    }
  }
  logo.addEventListener('click', dismissStage);
  logo.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dismissStage();
    }
  });

  function layout() {
    var hidden = menuWrap.classList.contains('hidden');
    var left = mq.matches ? 8 : (hidden ? 76 : 18 + menuWrap.offsetWidth + 16);
    root.style.setProperty('--stage-left', left + 'px');
  }
  if (mq.matches) { menuWrap.classList.add('hidden'); openBtn.classList.add('visible') }
  layout();
  hideBtn.addEventListener('click', layout);
  openBtn.addEventListener('click', function () {
    layout();
    if (stage.classList.contains('is-dismissed')) {
      restoreStage();
    }
  });
  window.addEventListener('resize', layout);
  if (mq.addEventListener) mq.addEventListener('change', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(menuWrap);

  var zoneGrid = document.getElementById('zoneSpeciesGrid');
  var zoneTitle = document.getElementById('zoneTitle');
  var zoneDescription = document.getElementById('zoneDescription');
  var zoneKicker = document.getElementById('zoneKicker');
  var zoneCount = document.getElementById('zoneSpeciesCount');
  var detailContent = document.getElementById('speciesDetailContent');
  var detailTitle = document.getElementById('speciesDetailTitle');
  var detailKicker = document.getElementById('speciesDetailKicker');
  var detailBack = document.getElementById('speciesDetailBack');
  var detailToCollection = document.getElementById('speciesDetailToCollection');
  var collectionDetailContent = document.getElementById('collectionDetailContent');
  var collectionMoreRo = null;
  var collectionDetailTitle = document.getElementById('collectionDetailTitle');
  var collectionDetailKicker = document.getElementById('collectionDetailKicker');
  var collectionDetailBack = document.getElementById('collectionDetailBack');
  var detailEscHint = document.getElementById('speciesDetailEscHint');
  var collectionEscHint = document.getElementById('collectionDetailEscHint');
  var speciesPager = document.getElementById('speciesDetailPager');
  var collectionPager = document.getElementById('collectionDetailPager');
  var navDirection = 0;        // dirección del último desplazamiento con los botones (-1 / 1)
  var selectedSpecies = null;
  var selectedCollection = [];
  var selectedCollectionRepresentative = null;
  var speciesDetailReturnView = 'zone';
  var translations = JSON.parse(document.getElementById('translation-data').textContent).languages;
  var zoneConfig = {
    'mesopelagic': { labelKey: 'mesopelagic', descriptionKey: 'zoneMesoText' },
    'upper-bathypelagic': { labelKey: 'upperBathypelagic', descriptionKey: 'zoneUpperText' },
    'lower-bathypelagic': { labelKey: 'lowerBathypelagic', descriptionKey: 'zoneLowerText' },
    'abyssal': { labelKey: 'abyssal', descriptionKey: 'zoneAbyssalText' },
    'hadal': { labelKey: 'hadal', descriptionKey: 'zoneHadalText' }
  };
  var activeZone = null;

  /* Índice alfabético de especies (vista "Especies") */
  var speciesIndexView = document.getElementById('speciesIndexView');
  var indexList = document.getElementById('speciesIndexList');
  var indexCount = document.getElementById('speciesIndexCount');
  var indexLetters = document.getElementById('speciesLetters');
  var indexSortButtons = speciesIndexView ? speciesIndexView.querySelectorAll('[data-sort]') : [];
  var speciesIndexSort = 'common';
  var speciesIndexScroll = 0;
  var speciesIndexLetter = '#';   // letra elegida; '#' = todas las especies
  var indexSpy = null;
  var lettersThumb = null;      // indicador deslizante de la letra seleccionada
  var lettersResize = null;     // recoloca el indicador cuando la barra cambia de tamaño o se muestra
  var letterOrder = [];         // todas las letras de la barra, también las desactivadas
  var letterBtns = {};          // letra → botón
  var thumbLetter = '';         // letra sobre la que está el indicador
  var letterTravel = 0;         // temporizador del recorrido letra a letra
  var letterLock = false;       // true: el desplazamiento no cambia la letra elegida con un clic
  /* Filtro por familia (vista "Especies") */
  var familyBar = document.getElementById('speciesFamily');
  var familyPicker = document.getElementById('speciesFamilyPicker');
  var familyTrigger = document.getElementById('speciesFamilyTrigger');
  var familyNameEl = document.getElementById('speciesFamilyName');
  var familyCountEl = document.getElementById('speciesFamilyCount');
  var familyClearBtn = document.getElementById('speciesFamilyClear');
  var familyPanel = document.getElementById('speciesFamilyPanel');
  var familySearchEl = document.getElementById('speciesFamilySearch');
  var familyOptionsEl = document.getElementById('speciesFamilyOptions');
  var speciesIndexFamily = '';  // clave de la familia elegida ('' = todas)
  var familyData = { families: [], total: 0 };  // familias disponibles (ordenadas) y total de especies
  var familyOpen = false;
  try {
    var savedSort = window.localStorage.getItem('abyssal-species-sort');
    if (savedSort === 'latin' || savedSort === 'common') speciesIndexSort = savedSort;
  } catch (_) { }

  function closeOpenCollectionLists(returnFocus) {
    if (!zoneGrid) return;
    zoneGrid.querySelectorAll('.species-collection-card.is-list-open').forEach(function (card) {
      card.classList.remove('is-list-open');
      var button = card.querySelector('.species-collection-heading');
      var list = card.querySelector('.species-collection-list');
      if (button) button.setAttribute('aria-expanded', 'false');
      if (list) list.setAttribute('aria-hidden', 'true');
      if (returnFocus && button) button.focus();
    });
  }
  if (zoneGrid) {
    document.addEventListener('click', function (event) {
      if (!event.target.closest('.species-collection-card')) closeOpenCollectionLists(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && zoneGrid.querySelector('.species-collection-card.is-list-open')) {
        closeOpenCollectionLists(true);
      }
    });
  }

  /* Tipo de vista de las colecciones de una zona: tarjetas grandes / compactas / lista. */
  (function () {
    var group = document.getElementById('zoneDensity');
    if (!group || !zoneGrid) return;
    var buttons = Array.prototype.slice.call(group.querySelectorAll('[data-zone-density]'));
    var MODES = ['comfortable', 'compact', 'list'];
    function labels() {
      var words = { group: tx('uiViewType'), comfortable: tx('uiViewLarge'), compact: tx('uiViewCompact'), list: tx('uiViewList') };
      group.setAttribute('aria-label', words.group);
      buttons.forEach(function (b) {
        var text = words[b.getAttribute('data-zone-density')];
        b.setAttribute('aria-label', text);
        b.setAttribute('title', text);
      });
    }
    function setMode(mode, persist) {
      if (MODES.indexOf(mode) < 0) mode = 'comfortable';
      closeOpenCollectionLists(false);
      zoneGrid.setAttribute('data-density', mode);
      buttons.forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-zone-density') === mode ? 'true' : 'false');
      });
      if (persist) { try { window.localStorage.setItem('abyssal-zone-density', mode) } catch (e) { } }
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-zone-density'), true) });
    });
    var saved = 'comfortable';
    try { saved = window.localStorage.getItem('abyssal-zone-density') || saved } catch (e) { }
    setMode(saved, false);
    labels();
    window.addEventListener('abyss:languagechange', labels);
  })();

  function normalizeZone(value) {
    var normalized = String(value || '').trim().toLowerCase();
    if (normalized.normalize) normalized = normalized.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    normalized = normalized.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    var aliases = {
      'mesopelagica': 'mesopelagic', 'mesopelagic': 'mesopelagic',
      'batipelagica alta': 'upper-bathypelagic', 'upper bathypelagic': 'upper-bathypelagic', 'bathypelagic upper': 'upper-bathypelagic',
      'batipelagica baja': 'lower-bathypelagic', 'lower bathypelagic': 'lower-bathypelagic', 'bathypelagic lower': 'lower-bathypelagic',
      'abisal': 'abyssal', 'abyssal': 'abyssal', 'hadal': 'hadal'
    };
    return aliases[normalized] || normalized;
  }

  function currentWords() {
    var lang = document.documentElement.lang === 'en' ? 'en' : 'es';
    return translations[lang] || translations.es;
  }

  function speciesCountText(n) { return tx(n === 1 ? 'uiSpeciesOne' : 'uiSpeciesMany', { n: n }); }

  // Texto de la interfaz desde translations.json (idioma activo; {n}, {zone}… se sustituyen con vars).
  function tx(key, vars) {
    var s = currentWords()[key];
    if (s == null) s = translations.es[key];
    s = s == null ? '' : String(s);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }

  var detailRevealEnabled = true;

  var META_ICONS = {
    zone: 'M2 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
    depth: 'M12 3v18M6 15l6 6 6-6',
    family: 'M12 3v6M12 9c-4 0-6 2-6 6M12 9c4 0 6 2 6 6M6 15v4M18 15v4',
    length: 'M3 9h18v6H3zM7 9v3M11 9v4M15 9v3',
    diet: 'M7 3v8a3 3 0 006 0V3M10 3v18M18 3c-2 2-2 6 0 8v10',
    distribution: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    weight: 'M6 8h12l2 12H4zM9 8a3 3 0 016 0M12 11v4',
    habitat: 'M3 18c3-4 6-4 9 0s6 4 9 0M5 7l3 3 3-4 4 5 4-3'
  };

  function createMetaIcon(kind) {
    if (!META_ICONS[kind]) return null;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'species-meta-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', META_ICONS[kind]);
    svg.appendChild(path);
    return svg;
  }

  function addMeta(container, label, value, iconKind, wide, emptyText) {
    var missing = value === undefined || value === null || String(value).trim() === '';
    if (missing && !emptyText) return;
    var item = document.createElement('div'); item.className = 'species-meta-item';
    if (wide) item.classList.add('is-wide');
    if (missing) item.classList.add('is-empty');
    var labelNode = document.createElement('span');
    var icon = iconKind ? createMetaIcon(iconKind) : null;
    if (icon) labelNode.appendChild(icon);
    labelNode.appendChild(document.createTextNode(label));
    var valueNode = document.createElement('strong'); valueNode.textContent = missing ? emptyText : String(value);
    item.appendChild(labelNode); item.appendChild(valueNode); container.appendChild(item);
  }

  /* ---------- Profundidad: medidor 0 – 11.000 m ---------- */

  function parseDepthRange(raw) {
    var text = String(raw || '');
    if (!text) return null;
    text = text.replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, '$1');
    var found = text.match(/\d+(?:[.,]\d+)?/g);
    if (!found) return null;
    var values = found.map(function (n) { return parseFloat(n.replace(',', '.')) }).filter(function (n) { return isFinite(n) });
    if (!values.length) return null;
    return { min: Math.min.apply(null, values), max: Math.max.apply(null, values) };
  }

  function formatDepthTick(n, lang) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'en' ? ',' : '.');
  }

  /* ---------- Estado de conservación (UICN) y otros datos ---------- */

  var IUCN_SCALE = ['NE', 'DD', 'LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX'];
  var IUCN_ALIASES = {
    'lc': 'LC', 'menor preocupacion': 'LC', 'preocupacion menor': 'LC', 'least concern': 'LC',
    'nt': 'NT', 'casi amenazada': 'NT', 'casi amenazado': 'NT', 'near threatened': 'NT',
    'vu': 'VU', 'vulnerable': 'VU',
    'en': 'EN', 'en peligro': 'EN', 'endangered': 'EN',
    'cr': 'CR', 'en peligro critico': 'CR', 'critically endangered': 'CR',
    'dd': 'DD', 'datos insuficientes': 'DD', 'data deficient': 'DD',
    'ne': 'NE', 'no evaluada': 'NE', 'no evaluado': 'NE', 'not evaluated': 'NE',
    'ew': 'EW', 'extinta en estado silvestre': 'EW', 'extinto en estado silvestre': 'EW', 'extinct in the wild': 'EW',
    'ex': 'EX', 'extinta': 'EX', 'extinto': 'EX', 'extinct': 'EX'
  };

  function normalizeIucn(raw) {
    var text = String(raw || '').trim().toLowerCase();
    if (!text) return '';
    if (text.normalize) text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return IUCN_ALIASES[text] || '';
  }

  var HABITAT_KEYS = {
    'batidemersal': 'uiHab_batidemersal', 'demersal': 'uiHab_demersal', 'bentopelagico': 'uiHab_bentopelagico',
    'batipelagico': 'uiHab_batipelagico', 'pelagico': 'uiHab_pelagico', 'tropical': 'uiHab_tropical',
    'deep-water': 'uiHab_deep-water', 'deep water': 'uiHab_deep-water'
  };

  function habitatLabel(raw, lang) {
    var text = String(raw || '').trim();
    if (!text) return '';
    var key = text.toLowerCase();
    if (key.normalize) key = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return HABITAT_KEYS[key] ? tx(HABITAT_KEYS[key]) : capitalizeFirst(text);
  }

  /* "120-380gr" → "120-380 g" · "10-61cm" → "10-61 cm" */
  function formatMeasure(raw) {
    var text = String(raw || '').trim();
    if (!text) return '';
    return text.replace(/\s*(kg|gr|g|cm|m)\b/i, function (m, unit) {
      unit = unit.toLowerCase();
      return ' ' + (unit === 'gr' ? 'g' : unit);
    });
  }

  function createIucnBlock(code, lang) {
    var box = document.createElement('div'); box.className = 'species-iucn';
    box.setAttribute('data-iucn', code || 'NE');
    if (!code) box.classList.add('is-empty');
    var head = document.createElement('div'); head.className = 'species-iucn-head';
    var title = document.createElement('span');
    title.className = 'species-detail-section-title';
    title.textContent = tx('uiConservationTitle');
    var value = document.createElement('strong');
    value.textContent = code
      ? tx('uiIucn' + code) + ' · ' + code
      : (tx('uiNoData'));
    head.appendChild(title); head.appendChild(value);
    var scale = document.createElement('ol'); scale.className = 'species-iucn-scale';
    scale.setAttribute('aria-hidden', 'true');
    var activeAt = IUCN_SCALE.indexOf(code);
    var firstThreat = IUCN_SCALE.indexOf('LC');   // NE y DD quedan fuera de la progresión LC → EX
    IUCN_SCALE.forEach(function (c, i) {
      var li = document.createElement('li');
      li.textContent = c;
      if (i === activeAt) li.className = 'is-active';
      else if (activeAt >= firstThreat && i >= firstThreat && i < activeAt) li.className = 'is-before';
      scale.appendChild(li);
    });
    box.appendChild(head); box.appendChild(scale);
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', (tx('uiConservationStatus')) + value.textContent);
    return box;
  }

  /* Medidor vacío: misma forma que el real, pero con pista discontinua y "Sin datos". */
  function createEmptyDepth(lang) {
    var box = document.createElement('div'); box.className = 'species-depth is-empty';
    var head = document.createElement('div'); head.className = 'species-depth-head';
    var label = document.createElement('span');
    label.appendChild(createMetaIcon('depth'));
    label.appendChild(document.createTextNode(tx('uiDepth')));
    var value = document.createElement('strong'); value.textContent = tx('uiNoData');
    head.appendChild(label); head.appendChild(value);
    var track = document.createElement('div'); track.className = 'species-depth-track';
    box.appendChild(head); box.appendChild(track);
    return box;
  }

  function createDepthGauge(rawDepth, range, lang) {
    var MAX = 11000;
    var min = Math.max(0, Math.min(range.min, MAX));
    var max = Math.max(min, Math.min(range.max, MAX));
    var box = document.createElement('div'); box.className = 'species-depth';
    var head = document.createElement('div'); head.className = 'species-depth-head';
    var label = document.createElement('span');
    label.appendChild(createMetaIcon('depth'));
    label.appendChild(document.createTextNode(tx('uiDepth')));
    var value = document.createElement('strong'); value.textContent = String(rawDepth);
    head.appendChild(label); head.appendChild(value);
    var track = document.createElement('div'); track.className = 'species-depth-track';
    var fill = document.createElement('i'); fill.className = 'species-depth-range';
    var left = (min / MAX) * 100;
    var width = Math.max(1.8, ((max - min) / MAX) * 100);
    if (left + width > 100) left = 100 - width;
    fill.style.left = left + '%'; fill.style.width = width + '%';
    // "Carga": una luz recorre el medidor desde 0 m hasta el final del tramo y va revelando el tramo a su paso.
    var edge = Math.max(1, left + width);
    var loadSecs = .8 + Math.min(100, edge) / 100 * 1.4;
    box.style.setProperty('--edge', edge + '%');
    box.style.setProperty('--load-d', loadSecs.toFixed(2) + 's');
    box.style.setProperty('--range-delay', (loadSecs * left / edge).toFixed(2) + 's');
    var load = document.createElement('i'); load.className = 'species-depth-load';
    load.setAttribute('aria-hidden', 'true');
    track.appendChild(load);
    track.appendChild(fill);
    [0, 1000, 4000, 6000, 11000].forEach(function (tick, index, all) {
      var mark = document.createElement('em');
      mark.className = 'species-depth-tick' + (index === 0 ? ' is-first' : (index === all.length - 1 ? ' is-last' : ''));
      mark.style.left = (tick / MAX * 100) + '%';
      mark.style.setProperty('--k', index);
      mark.textContent = formatDepthTick(tick, lang) + (index === all.length - 1 ? ' m' : '');
      track.appendChild(mark);
    });
    box.appendChild(head); box.appendChild(track);
    // Un clic (o Intro/Espacio) vuelve a reproducir la carga.
    function replayLoad() {
      box.classList.remove('is-loading');
      void box.offsetWidth;
      box.classList.add('is-loading');
    }
    var hint = tx('uiDepthReplayHint');
    box.setAttribute('role', 'button'); box.tabIndex = 0;
    box.setAttribute('aria-label', (tx('uiDepthColon')) + rawDepth + '. ' + hint);
    box.title = hint;
    box.addEventListener('click', replayLoad);
    box.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); replayLoad(); }
    });
    box.classList.add('is-loading');
    return box;
  }

  /* Distribución larga: el texto desplaza dentro de su casilla y un icono avisa de que hay más. */
  var scrollHintObservers = [];
  function clearScrollHintObservers() {
    for (var i = 0; i < scrollHintObservers.length; i++) scrollHintObservers[i].disconnect();
    scrollHintObservers.length = 0;
  }
  function bindScrollHint(item, lang) {
    var box = item && item.querySelector('strong');
    if (!box) return;
    var hint = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    hint.setAttribute('class', 'species-scroll-hint');
    hint.setAttribute('viewBox', '0 0 24 24');
    hint.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 9l6 6 6-6');
    hint.appendChild(path);
    var label = tx('uiScrollMore');
    hint.appendChild(Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'title'), { textContent: label }));
    item.appendChild(hint);
    function update() {
      var max = box.scrollHeight - box.clientHeight;
      var scrollable = max > 2;
      item.classList.toggle('is-scrollable', scrollable);
      item.classList.toggle('is-at-end', !scrollable || box.scrollTop >= max - 2);
      if (scrollable) { box.tabIndex = 0; box.setAttribute('aria-label', label); }
      else { box.removeAttribute('tabindex'); box.removeAttribute('aria-label'); }
    }
    box.addEventListener('scroll', update, { passive: true });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(update);
      ro.observe(box);
      scrollHintObservers.push(ro);
    }
    requestAnimationFrame(update);
  }

  function getImageSource(item) {
    return String(item.image || item.imagen || item.imageUrl || item.urlImagen || item.url_imagen || item.img || '').trim();
  }

  /*
   * Agrupa automáticamente las especies de una zona por su imagen compartida.
   * Si en el futuro se añade "collection" o "collection_id", ese campo permite
   * controlar explícitamente la agrupación. Si no hay imagen, crea un grupo
   * único de pendientes para que la especie nunca desaparezca de la interfaz.
   */
  function groupSpeciesByImage(items) {
    var groups = [];
    var index = Object.create(null);
    (Array.isArray(items) ? items : []).forEach(function (item) {
      var image = getImageSource(item);
      var explicitGroup = String(item.collection || item.collection_id || '').trim();
      var key = explicitGroup ? 'collection:' + explicitGroup : (image ? 'image:' + image : '__pending_image__');
      var group = index[key];
      if (!group) {
        group = { key: key, image: image, items: [], representative: item };
        index[key] = group;
        groups.push(group);
      }
      group.items.push(item);
      if (!group.image && image) {
        group.image = image;
        group.representative = item;
      }
    });
    return groups;
  }

  function findCollectionForSpecies(item) {
    if (!item) return null;
    var allSpecies = (window.ABYSS_DATA && Array.isArray(window.ABYSS_DATA.species)) ? window.ABYSS_DATA.species : [];
    var itemZone = normalizeZone(item.zone);
    var matching = allSpecies.filter(function (s) { return normalizeZone(s.zone) === itemZone });
    var groups = groupSpeciesByImage(matching);
    var found = groups.find(function (g) {
      return g.items.some(function (i) {
        return i === item || (i.id && item.id && i.id === item.id) || (i.latin && item.latin && i.latin === item.latin);
      });
    });
    if (!found && groups.length) {
      var explicitGroup = String(item.collection || item.collection_id || '').trim();
      var itemImage = getImageSource(item);
      var targetKey = explicitGroup ? 'collection:' + explicitGroup : (itemImage ? 'image:' + itemImage : '__pending_image__');
      found = groups.find(function (g) { return g.key === targetKey });
    }
    return found || null;
  }

  function createCatalogIconSvg() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'species-btn-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect>';
    return svg;
  }

  function createImagePlaceholder(container) {
    var placeholder = document.createElement('div');
    placeholder.className = 'species-image-placeholder';
    var fish = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    fish.setAttribute('viewBox', '0 0 24 24');
    fish.setAttribute('aria-hidden', 'true');
    fish.innerHTML = '<path d="M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2z"></path><path d="M8 11h.01"></path>';
    var title = document.createElement('span');
    title.textContent = tx('uiImagePending');
    placeholder.appendChild(fish);
    placeholder.appendChild(title);
    container.appendChild(placeholder);
  }

  function getSpeciesDetailImageSource(item) {
    if (!item) return '';
    return String(item.img_specie || item.imgSpecie || item.image_specie || item.imageSpecie || '').trim();
  }

  /* Genera rutas alternativas para img_specie: normaliza barras, añade la carpeta
     de galerías si solo hay un nombre de archivo y prueba otras extensiones. */
  var SPECIES_GALLERY_DIR = './public/species_galleries/';

  function speciesImageCandidates(raw) {
    var out = [];
    raw = String(raw || '').trim();
    function add(u) {
      u = String(u || '').trim().replace(/\\/g, '/');
      if (!u) return;
      if (!/^(https?:|data:|\/|\.\/|\.\.\/)/i.test(u)) u = u.indexOf('/') === -1 ? SPECIES_GALLERY_DIR + u : './' + u;
      if (out.indexOf(u) === -1) out.push(u);
    }
    if (!raw) return out;
    add(raw);
    var m = raw.match(/^(.*)\.(jpe?g|png|webp|avif)$/i);
    var exts = ['jpeg', 'jpg', 'png', 'webp', 'avif'];
    if (m) exts.forEach(function (e) { add(m[1] + '.' + e); add(m[1] + '.' + e.toUpperCase()); });
    else if (!/\.[a-z0-9]{3,4}$/i.test(raw)) exts.forEach(function (e) { add(raw + '.' + e); });
    return out;
  }

  function addSpeciesImage(container, item, lang, alt, compact, sourceOverride) {
    var usesSpeciesImage = sourceOverride !== undefined;
    if (usesSpeciesImage) {
      // Ficha de especie: solo img_specie y sus variantes de ruta. Si no hay valor o ninguna
      // ruta carga, se muestra el placeholder (pez + mensaje); nunca la imagen de otra especie/colección.
      var queue = speciesImageCandidates(sourceOverride);
      var label = (item && (item.latin || item.nombre || item.name)) || '';
      if (!sourceOverride) { try { console.warn('[img_specie] sin valor para:', label) } catch (_) { } }
      if (!queue.length) { createImagePlaceholder(container); return; }
      var pic = document.createElement('img');
      pic.alt = alt || ''; pic.loading = 'lazy'; pic.decoding = 'async';
      var tried = 0;
      function next() {
        if (tried >= queue.length) {
          pic.remove();
          try { console.warn('[img_specie] no carga ninguna ruta para:', label, queue) } catch (_) { }
          if (!container.querySelector('.species-image-placeholder')) createImagePlaceholder(container);
          return;
        }
        if (tried > 0) { try { console.warn('[img_specie] falla ' + queue[tried - 1] + ' → pruebo ' + queue[tried]) } catch (_) { } }
        pic.src = queue[tried++];
      }
      pic.addEventListener('error', next);
      container.appendChild(pic);
      next();
      return;
    }
    var src = getImageSource(item);
    if (src) {
      var img = document.createElement('img');
      img.src = src; img.alt = alt || ''; img.loading = 'lazy'; img.decoding = 'async';
      img.addEventListener('error', function () { img.remove(); if (!container.querySelector('.species-image-placeholder')) createImagePlaceholder(container) });
      container.appendChild(img);
    } else createImagePlaceholder(container);
  }

  /* ---------- Menú coherente con la vista ---------- */

  // Avisa a sea-canvas.js de qué opción del menú corresponde a lo que se ve.
  function syncMenu(name) {
    var target = null;
    if (name === 'info' || name === 'about' || name === 'species-index') {
      target = { view: name };
    } else if (name === 'zone' || name === 'collection-detail') {
      if (activeZone) target = { zone: activeZone };
    } else if (name === 'species-detail') {
      if (speciesDetailReturnView === 'species-index') {
        target = { view: 'species-index' };
      } else {
        var z = selectedSpecies ? normalizeZone(selectedSpecies.zone) : '';
        if (!zoneConfig[z]) z = activeZone;
        if (z) target = { zone: z };
      }
    }
    window.dispatchEvent(new CustomEvent('menu:sync', { detail: target || {} }));
  }

  /* ---------- Botones de desplazamiento (anterior / siguiente) ---------- */

  function sameSpecies(a, b) {
    return a === b || !!(a && b && ((a.id && b.id && a.id === b.id) || (a.latin && b.latin && a.latin === b.latin)));
  }

  function indexInList(list, item) {
    for (var i = 0; i < list.length; i++) if (sameSpecies(list[i], item)) return i;
    return -1;
  }

  function createPagerIcon(direction) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'species-pager-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = direction < 0 ? '<polyline points="15 18 9 12 15 6"></polyline>' : '<polyline points="9 18 15 12 9 6"></polyline>';
    return svg;
  }

  // cfg: { index, total, label, counter, prevTitle, nextTitle, onPrev, onNext }
  function renderPager(container, cfg) {
    if (!container) return;
    container.replaceChildren();
    if (!cfg || cfg.total < 2 || cfg.index < 0) { container.hidden = true; return; }
    container.hidden = false;
    container.setAttribute('aria-label', cfg.label);
    function makeButton(direction, title, handler) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'species-pager-btn';
      button.setAttribute('data-dir', String(direction));
      button.setAttribute('aria-label', title);
      button.title = title;
      button.appendChild(createPagerIcon(direction));
      button.addEventListener('click', handler);
      return button;
    }
    var count = document.createElement('span');
    count.className = 'species-pager-count';
    count.textContent = cfg.counter + (cfg.index + 1) + ' / ' + cfg.total;
    container.appendChild(makeButton(-1, cfg.prevTitle, cfg.onPrev));
    container.appendChild(count);
    container.appendChild(makeButton(1, cfg.nextTitle, cfg.onNext));
  }

  // Devuelve los grupos (colecciones) de una zona.
  function getZoneGroups(zoneKey) {
    var all = (window.ABYSS_DATA && Array.isArray(window.ABYSS_DATA.species)) ? window.ABYSS_DATA.species : [];
    var z = normalizeZone(zoneKey);
    return groupSpeciesByImage(all.filter(function (s) { return normalizeZone(s.zone) === z }));
  }

  function consumeNavDirection(card) {
    var dir = navDirection;
    navDirection = 0;
    if (!dir || !detailRevealEnabled || reducedMotion) return;
    card.classList.add('pager-swap');
    card.style.setProperty('--nav-dir', dir);
  }

  function getActiveViewName() {
    var active = stage.querySelector('.view.active');
    return active ? active.getAttribute('data-view') : 'info';
  }

  function openCollectionDetail(items, representative) {
    if (!Array.isArray(items) || !items.length) return;
    selectedCollection = items.slice();
    selectedCollectionRepresentative = representative || items.find(function (item) { return !!getImageSource(item) }) || items[0];
    renderCollectionDetail(selectedCollection, selectedCollectionRepresentative);
    showView('collection-detail');
    body.scrollTop = 0;
  }

  /* ---------- Haz de luz: del nombre de la especie al marcador ----------
   * Lienzo a pantalla completa que dibuja una estela luminosa (técnica "Glow Trail") desde la
   * fila sobre la que está el cursor hasta el punto de la imagen. Al llegar, estalla en chispas
   * y se revela el marcador. */
  var speciesBeam = (function () {
    var canvas = null, ctx = null, D = 1, beams = [], raf = 0, sprites = [];
    var V = '#1c6dff', C = '#7fe7ff';
    var PI = Math.PI, TRAIL = 26, STEP = .014;

    function clamp(x) { return Math.min(1, Math.max(0, x)) }
    function hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) }) }
    function mix(a, b, k) { k = clamp(k); var x = hex(a), y = hex(b); return 'rgb(' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * k) }).join() + ')' }
    function hash(n) { var s = Math.sin(127.1 * n + 311.7) * 43758.5453; return s - Math.floor(s) }
    function ease(k) { k = clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2 }
    function now() { return performance.now() / 1000 }

    function resize() {
      if (!canvas) return;
      D = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(window.innerWidth * D));
      canvas.height = Math.max(1, Math.round(window.innerHeight * D));
    }

    function ensureCanvas() {
      if (canvas) return;
      canvas = document.createElement('canvas');
      canvas.id = 'speciesBeamCanvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
      // Sprites de brillo: del azul profundo al cian.
      for (var i = 0; i < 8; i++) {
        var o = document.createElement('canvas'); o.width = o.height = 32;
        var g = o.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        r.addColorStop(0, '#fff'); r.addColorStop(.25, mix(V, C, i / 7)); r.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = r; g.fillRect(0, 0, 32, 32);
        sprites.push(o);
      }
    }

    function dot(x, y, r, q) {
      ctx.drawImage(sprites[Math.max(0, Math.min(7, Math.round(q * 7)))], x - r * 3, y - r * 3, r * 6, r * 6);
    }

    function startPoint(row) {
      if (!row || !row.isConnected) return null;
      var r = row.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { x: r.left + 10, y: r.top + r.height / 2 };
    }

    // Trayectoria: arco suave de la fila al marcador.
    function pos(b, f) {
      var s = b.s, e = b.e;
      var dist = Math.hypot(e.x - s.x, e.y - s.y);
      var cx = (s.x + e.x) / 2, cy = (s.y + e.y) / 2 - dist * .18;
      var m = 1 - f;
      return { x: m * m * s.x + 2 * m * f * cx + f * f * e.x, y: m * m * s.y + 2 * m * f * cy + f * f * e.y };
    }

    // Progreso de la cabeza en un instante; se congela si el haz se cancela.
    function prog(b, time) {
      if (b.cancelAt) time = Math.min(time, b.cancelAt);
      return ease((time - b.t0) / b.dur);
    }

    function burst(x, y, t, n, seed, R, life) {
      if (t < 0 || t > life) return;
      var k = t / life, e = 1 - Math.pow(1 - k, 3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - k) * .6; ctx.strokeStyle = C; ctx.lineWidth = 2 * (1 - k) + .5;
      ctx.beginPath(); ctx.arc(x, y, R * .5 * e + 4, 0, 2 * PI); ctx.stroke();
      for (var j = 0; j < n; j++) {
        var a = hash(j + seed) * 2 * PI, r = R * (.35 + .65 * hash(j + seed + 50)) * e;
        ctx.globalAlpha = (1 - k) * (1 - k);
        dot(x + Math.cos(a) * r, y + Math.sin(a) * r + 16 * k * k, .8 + 2.4 * hash(j + seed + 90) * (1 - k), hash(j + seed + 20));
      }
      ctx.restore();
    }

    // Dibuja un haz; devuelve false cuando ya terminó y hay que retirarlo.
    function drawBeam(b, u) {
      var s = startPoint(b.row), e = b.getEnd();
      if (!s || !e) return false;
      b.s = s; b.e = e;

      if (!b.arriveAt && !b.cancelAt && u - b.t0 >= b.dur) {
        b.arriveAt = u;
        if (b.onArrive) b.onArrive();
      }
      var fade = b.cancelAt ? 1 - clamp((u - b.cancelAt) / .2) : 1;
      if (fade <= 0) return false;
      if (b.arriveAt && u - b.arriveAt > .5) return false;

      var pts = [], j;
      for (j = 0; j < TRAIL; j++)pts.push(pos(b, prog(b, u - j * STEP)));
      var head = pts[0];

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // Estela: segmentos que se afinan y pasan del azul profundo al cian.
      for (j = TRAIL - 1; j > 0; j--) {
        var a = pts[j], c = pts[j - 1];
        if (Math.hypot(a.x - c.x, a.y - c.y) < .15) continue;
        var k = 1 - j / TRAIL;
        ctx.globalAlpha = .75 * k * fade;
        ctx.strokeStyle = mix(V, C, k);
        ctx.lineWidth = 1 + 10 * k * k;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      }

      // Cabeza luminosa (se apaga al llegar: el marcador toma el relevo).
      var headK = b.arriveAt ? clamp(1 - (u - b.arriveAt) / .25) : 1;
      if (headK > 0) {
        var g = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, 28);
        g.addColorStop(0, 'rgba(190,240,255,.95)');
        g.addColorStop(.3, 'rgba(56,160,255,.5)');
        g.addColorStop(1, 'rgba(20,100,255,0)');
        ctx.globalAlpha = headK * fade;
        ctx.fillStyle = g;
        ctx.fillRect(head.x - 28, head.y - 28, 56, 56);
      }

      // Chispas que se desprenden de la estela mientras avanza.
      for (j = 0; j < 44; j++) {
        var m = Math.floor(u * 60) - j, te = m / 60, age = u - te;
        if (age > .5) break;
        var p0 = pos(b, prog(b, te)), p1 = pos(b, prog(b, te - .012));
        if (Math.hypot(p0.x - p1.x, p0.y - p1.y) < .4) continue;
        var h = hash(m + b.seed), kk = age / .5;
        var px = p0.x + (h - .5) * 9 + Math.cos(h * 40) * age * 30;
        var py = p0.y + (hash(m + b.seed + 1) - .5) * 14 - age * (10 + 34 * hash(m + b.seed + 2));
        ctx.globalAlpha = (1 - kk) * .9 * fade;
        dot(px, py, .7 + 2 * (1 - kk) * hash(m + b.seed + 3), 1 - kk);
      }
      ctx.restore();

      if (b.arriveAt) burst(e.x, e.y, u - b.arriveAt, 16, b.seed, 34, .5);
      return true;
    }

    function frame() {
      raf = 0;
      var u = now();
      if (canvas.width <= 1 && beams.length) resize();
      ctx.setTransform(D, 0, 0, D, 0, 0);
      ctx.clearRect(0, 0, canvas.width / D, canvas.height / D);
      beams = beams.filter(function (b) { return drawBeam(b, u) });
      if (beams.length) {
        raf = requestAnimationFrame(frame);
      } else {
        canvas.width = 1;
        canvas.height = 1;
      }
    }

    function cancel(b) {
      if (b && !b.arriveAt && !b.cancelAt) b.cancelAt = now();
    }

    // row: elemento de origen; getEnd(): {x,y} del destino en coordenadas de ventana;
    // onArrive(): se llama al llegar el haz.
    function fire(row, getEnd, onArrive) {
      ensureCanvas();
      var s = startPoint(row), e = getEnd();
      if (!s || !e) return null;
      beams.forEach(cancel);
      var dist = Math.hypot(e.x - s.x, e.y - s.y);
      var beam = {
        row: row, getEnd: getEnd, onArrive: onArrive, s: s, e: e,
        t0: now(), dur: Math.max(.42, Math.min(.8, .3 + dist / 1500)),
        cancelAt: 0, arriveAt: 0, seed: Math.floor(Math.random() * 1000)
      };
      beams.push(beam);
      if (!raf) raf = requestAnimationFrame(frame);
      return beam;
    }

    return { fire: fire, cancel: cancel };
  })();

  /* ---------- Marcador de especie sobre la imagen de la colección ----------
   * Cada especie puede indicar dónde está en la imagen compartida, en % de la propia imagen
   * (0-100, desde la esquina superior izquierda):
   *   marker:{x:42.5,y:61}   o   marker:[42.5,61]   o   marker_x:42.5, marker_y:61
   * Para averiguar las coordenadas: abre la web con ?speciecoord, haz clic sobre la imagen y pulsa Copiar. */

  function getSpeciesMarkerPoint(item) {
    if (!item) return null;
    var m = item.marker, x, y;
    if (Array.isArray(m)) { x = m[0]; y = m[1] }
    else if (m && typeof m === 'object') { x = m.x; y = m.y }
    else { x = item.marker_x; y = item.marker_y }
    x = parseFloat(x); y = parseFloat(y);
    if (!isFinite(x) || !isFinite(y)) return null;
    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  }

  function createSpeciesMarker(media) {
    var dot = document.createElement('span');
    dot.className = 'species-image-marker';
    dot.setAttribute('aria-hidden', 'true');
    var ring = document.createElement('i');
    dot.appendChild(ring);
    var tag = document.createElement('b');
    tag.className = 'species-image-marker-label';
    dot.appendChild(tag);
    media.appendChild(dot);

    // Convierte un punto en % de la imagen a píxeles dentro del contenedor (la imagen usa object-fit:contain).
    function toPixels(point) {
      var img = media.querySelector('img');
      if (!img || !img.naturalWidth || !img.naturalHeight) return null;
      var mr = media.getBoundingClientRect(), ir = img.getBoundingClientRect();
      var scale = Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight);
      var w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      return {
        left: ir.left - mr.left - media.clientLeft + (ir.width - w) / 2 + point.x / 100 * w,
        top: ir.top - mr.top - media.clientTop + (ir.height - h) / 2 + point.y / 100 * h
      };
    }

    function moveTo(point) {
      var px = toPixels(point);
      if (!px) return false;
      var wasVisible = dot.classList.contains('is-visible');
      if (!wasVisible) {
        // Primera aparición: se coloca sin deslizar; entre especies sí se desliza.
        dot.style.transition = 'none';
        dot.style.left = px.left + 'px'; dot.style.top = px.top + 'px';
        void dot.offsetWidth;
        dot.style.transition = '';
      } else {
        dot.style.left = px.left + 'px'; dot.style.top = px.top + 'px';
      }
      return true;
    }

    // Posición del punto en coordenadas de ventana (para el haz de luz).
    function screenPoint(point) {
      var px = toPixels(point);
      if (!px) return null;
      var mr = media.getBoundingClientRect();
      return { x: mr.left + media.clientLeft + px.left, y: mr.top + media.clientTop + px.top };
    }

    var beam = null;
    function stopBeam() {
      if (beam) { speciesBeam.cancel(beam); beam = null }
    }

    return {
      // Un haz de luz viaja desde la fila hasta el punto y, al llegar, nace el marcador.
      // done(): se llama cuando el marcador ya es visible (o si la especie no tiene punto).
      // labelText: nombre que se muestra junto al punto (vista previa antes de abrir la ficha).
      show: function (item, row, done, labelText) {
        stopBeam();
        dot.classList.remove('is-visible', 'has-label', 'label-below');
        var point = getSpeciesMarkerPoint(item);
        if (!point) { if (done) done(); return; }
        var appear = function () {
          beam = null;
          if (moveTo(point)) {
            if (labelText) {
              tag.textContent = labelText;
              tag.style.setProperty('--shift', '0px');
              dot.classList.toggle('label-below', point.y < 24);
              dot.classList.add('has-label');
              // Mantiene la etiqueta dentro de la imagen.
              var tr = tag.getBoundingClientRect(), mr = media.getBoundingClientRect(), shift = 0;
              if (tr.left < mr.left + 6) shift = mr.left + 6 - tr.left;
              else if (tr.right > mr.right - 6) shift = mr.right - 6 - tr.right;
              tag.style.setProperty('--shift', shift + 'px');
            }
            dot.classList.add('is-visible');
          }
          if (done) done();
        };
        if (reducedMotion || !row || !screenPoint(point)) { appear(); return }
        beam = speciesBeam.fire(row, function () { return screenPoint(point) }, appear);
        if (!beam) appear();
      },
      hide: function () { stopBeam(); dot.classList.remove('is-visible', 'has-label', 'label-below') },
      moveTo: moveTo,
      toPercent: function (event) {
        var img = media.querySelector('img');
        if (!img || !img.naturalWidth) return null;
        var ir = img.getBoundingClientRect();
        var scale = Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight);
        var w = img.naturalWidth * scale, h = img.naturalHeight * scale;
        var x = (event.clientX - (ir.left + (ir.width - w) / 2)) / w * 100;
        var y = (event.clientY - (ir.top + (ir.height - h) / 2)) / h * 100;
        if (x < 0 || x > 100 || y < 0 || y > 100) return null;
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
      }
    };
  }

  // Herramienta opcional (?speciecoord): un clic sobre la imagen marca el punto y muestra
  // sus coordenadas; el botón "Copiar" deja "marker": { "x": …, "y": … }, listo para pegar en species.js.
  function enableMarkerPicker(media, marker) {
    if (!/[?&]speciecoord\b/.test(window.location.search)) return;
    var lang = document.documentElement.lang === 'en' ? 'en' : 'es';
    var labels = { hint: tx('uiMarkerHint'), copy: tx('uiMarkerCopy'), copied: tx('uiMarkerCopied'), hide: tx('uiMarkerHide'), show: tx('uiMarkerShow') };
    media.classList.add('is-marker-picker');

    var readout = document.createElement('div');
    readout.className = 'species-marker-readout';
    var code = document.createElement('code'); code.textContent = labels.hint;
    var copyBtn = document.createElement('button');
    copyBtn.type = 'button'; copyBtn.className = 'species-marker-copy';
    copyBtn.textContent = labels.copy; copyBtn.disabled = true;
    readout.appendChild(code);
    var actions = document.createElement('div'); actions.className = 'species-marker-actions';
    actions.appendChild(copyBtn);
    readout.appendChild(actions);
    media.appendChild(readout);

    // Botón pequeño (a la derecha de "Copiar") para plegar el panel y ver los puntos bajo él.
    var ICON_HIDE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24M1 1l22 22"/></svg>';
    var ICON_SHOW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    var toggleBtn = document.createElement('button');
    toggleBtn.type = 'button'; toggleBtn.className = 'species-marker-toggle';
    toggleBtn.setAttribute('aria-expanded', 'true');
    toggleBtn.setAttribute('aria-label', labels.hide); toggleBtn.title = labels.hide;
    toggleBtn.innerHTML = ICON_HIDE;
    actions.appendChild(toggleBtn);
    toggleBtn.addEventListener('click', function () {
      var collapsed = !readout.classList.contains('is-collapsed');
      readout.classList.toggle('is-collapsed', collapsed);
      toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      toggleBtn.setAttribute('aria-label', collapsed ? labels.show : labels.hide);
      toggleBtn.title = collapsed ? labels.show : labels.hide;
      toggleBtn.innerHTML = collapsed ? ICON_SHOW : ICON_HIDE;
    });

    var current = '', resetTimer = 0;

    function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text);
      }
      return new Promise(function (resolve, reject) {
        var area = document.createElement('textarea');
        area.value = text; area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(area); area.select();
        var ok = false;
        try { ok = document.execCommand('copy') } catch (_) { }
        area.remove();
        ok ? resolve() : reject();
      });
    }

    // El botón no debe contar como clic sobre la imagen.
    readout.addEventListener('click', function (event) { event.stopPropagation() });
    copyBtn.addEventListener('click', function () {
      if (!current) return;
      copyText(current).then(function () {
        copyBtn.textContent = labels.copied;
        copyBtn.classList.add('is-copied');
        clearTimeout(resetTimer);
        resetTimer = setTimeout(function () {
          copyBtn.textContent = labels.copy;
          copyBtn.classList.remove('is-copied');
        }, 1400);
      }).catch(function () { });
    });

    media.addEventListener('click', function (event) {
      var point = marker.toPercent(event);
      if (!point) return;
      marker.moveTo(point);
      media.querySelector('.species-image-marker').classList.add('is-visible');
      current = '"marker": { "x": ' + point.x + ', "y": ' + point.y + ' },';
      code.textContent = current;
      copyBtn.disabled = false;
      try { console.log(current) } catch (_) { }
    });
  }

  function renderCollectionDetail(items, representative) {
    if (!collectionDetailContent) return;
    var list = Array.isArray(items) ? items : selectedCollection;
    var imageItem = representative || selectedCollectionRepresentative || list[0];
    if (!list.length || !imageItem) return;
    var lang = document.documentElement.lang === 'en' ? 'en' : 'es';
    var commonName = lang === 'en' ? (imageItem.name || imageItem.nombre || tx('uiSpeciesCollection')) : (imageItem.nombre || imageItem.name || tx('uiSpeciesCollection'));
    collectionDetailKicker.textContent = tx('uiSpeciesCollection');
    var zoneWords = currentWords();
    var zoneLabel = zoneConfig[activeZone] ? (zoneWords[zoneConfig[activeZone].labelKey] || zoneTitle.textContent) : zoneTitle.textContent;
    var zonePluralKey = zoneConfig[activeZone] ? 'uiZoneSpecies_' + zoneConfig[activeZone].labelKey : '';
    collectionDetailTitle.textContent = (zonePluralKey && currentWords()[zonePluralKey]) ? tx(zonePluralKey) : tx('uiSpeciesInThisZone');
    collectionDetailBack.textContent = tx('uiBackToZone');
    setEscHint(collectionEscHint, 'uiEscToZone');
    // Botones para pasar a las demás colecciones de la misma zona.
    var zoneGroups = activeZone ? getZoneGroups(activeZone) : [];
    var groupIndex = -1;
    zoneGroups.forEach(function (g, i) { if (groupIndex < 0 && indexInList(g.items, list[0]) >= 0) groupIndex = i });
    function goCollection(step) {
      var n = zoneGroups.length;
      var target = zoneGroups[(groupIndex + step + n) % n];
      navDirection = step;
      openCollectionDetail(target.items, target.representative);
    }
    renderPager(collectionPager, {
      index: groupIndex,
      total: zoneGroups.length,
      label: tx('uiCollectionsInZone'),
      counter: tx('uiCollectionCounter'),
      prevTitle: tx('uiPrevCollection'),
      nextTitle: tx('uiNextCollection'),
      onPrev: function () { goCollection(-1) },
      onNext: function () { goCollection(1) }
    });
    collectionDetailContent.replaceChildren();

    var card = document.createElement('article'); card.className = 'species-collection-detail-card';
    consumeNavDirection(card);
    var media = document.createElement('div'); media.className = 'species-collection-detail-media';
    media._ivSpecies = list; // el visor de imagen ampliada usa esta lista para dibujar los puntos y nombres
    addSpeciesImage(media, imageItem, lang, commonName, false, getImageSource(imageItem));
    var marker = createSpeciesMarker(media);
    enableMarkerPicker(media, marker);

    var copy = document.createElement('div'); copy.className = 'species-collection-detail-copy';
    var heading = document.createElement('div'); heading.className = 'species-collection-detail-heading';
    var headingTitle = document.createElement('strong'); headingTitle.textContent = tx('uiSpeciesIncluded');
    var headingCount = document.createElement('span'); headingCount.textContent = speciesCountText(list.length);
    heading.appendChild(headingTitle); heading.appendChild(headingCount);

    var speciesList = document.createElement('div'); speciesList.className = 'species-collection-detail-list';

    // Responsive (una columna): al pulsar una especie se señala primero cuál es (haz de luz + punto +
    // nombre sobre la imagen) y solo después, al poco, se abre su ficha.
    var compactMq = window.matchMedia ? window.matchMedia('(max-width: 768px)') : { matches: false };
    var previewing = false;
    function openWithPreview(selected, row) {
      if (!compactMq.matches) { openSpeciesDetail(selected, 'collection-detail'); return; }
      if (previewing) return;
      previewing = true;
      var settled = false, timers = [];
      speciesList.classList.add('is-previewing');
      row.classList.add('is-previewing');
      var label = capitalizeFirst(speciesCommonName(selected, lang));
      var finish = function () {
        if (settled) return;
        settled = true;
        timers.push(setTimeout(function () {
          timers.forEach(clearTimeout);
          speciesList.classList.remove('is-previewing');
          row.classList.remove('is-previewing');
          previewing = false;
          var view = row.closest('.view');
          if (row.isConnected && view && view.classList.contains('active')) openSpeciesDetail(selected, 'collection-detail');
          else marker.hide();
        }, 2000)); // pausa con el punto y el nombre visibles antes de abrir la ficha
      };
      timers.push(setTimeout(finish, 3200)); // por si el aviso de llegada nunca se produce
      // La imagen debe verse entera antes de lanzar el haz.
      var br = body ? body.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      var mr = media.getBoundingClientRect();
      var inView = mr.top >= Math.max(0, br.top) - 1 && mr.bottom <= Math.min(window.innerHeight, br.bottom) + 1;
      var start = function () { marker.show(selected, row, finish, label) };
      if (inView) start();
      else {
        media.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
        timers.push(setTimeout(start, reducedMotion ? 0 : 450));
      }
    }
    list.forEach(function (item, index) {
      var row = createSpeciesRowButton(item, index, lang, function (selected) { openWithPreview(selected, row) });
      // Al pasar el cursor (o enfocar) el nombre, un haz de luz viaja hasta la imagen y marca la especie con una bolita azul.
      // En táctil el punto se muestra al pulsar (vista previa), no al tocar: se ignoran esos eventos.
      row.addEventListener('pointerenter', function (event) { if (previewing || event.pointerType === 'touch') return; marker.show(item, row) });
      row.addEventListener('pointerleave', function (event) { if (previewing || event.pointerType === 'touch') return; marker.hide() });
      row.addEventListener('focus', function () {
        if (previewing) return;
        var visible = false;
        try { visible = row.matches(':focus-visible') } catch (_) { }
        if (compactMq.matches && !visible) return;
        marker.show(item, row);
      });
      row.addEventListener('blur', function () { if (!previewing) marker.hide() });
      speciesList.appendChild(row);
    });

    // Indicador sutil (chevron) que avisa de que la lista tiene más especies al bajar.
    var moreHint = document.createElement('span');
    moreHint.className = 'species-collection-detail-more';
    moreHint.setAttribute('aria-hidden', 'true');
    moreHint.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"></path></svg>';

    copy.appendChild(heading);
    copy.appendChild(speciesList);
    copy.appendChild(moreHint);
    card.appendChild(media);
    card.appendChild(copy);
    collectionDetailContent.appendChild(card);

    var updateMoreHint = function () {
      var rest = speciesList.scrollHeight - speciesList.clientHeight - speciesList.scrollTop;
      moreHint.classList.toggle('is-visible', rest > 4);
    };
    speciesList.addEventListener('scroll', updateMoreHint, { passive: true });
    if (collectionMoreRo) { collectionMoreRo.disconnect(); collectionMoreRo = null; }
    if (window.ResizeObserver) { collectionMoreRo = new ResizeObserver(updateMoreHint); collectionMoreRo.observe(speciesList); }
    requestAnimationFrame(updateMoreHint);
  }

  function createSpeciesRowButton(item, index, lang, onSelect) {
    var name = lang === 'en' ? (item.name || item.nombre || item.latin) : (item.nombre || item.name || item.latin);
    var row = document.createElement('button'); row.type = 'button'; row.className = 'species-list-item';

    var particleLayer = document.createElement('span');
    particleLayer.className = 'suggestion-particles';
    particleLayer.setAttribute('aria-hidden', 'true');
    for (var particleIndex = 0; particleIndex < 8; particleIndex++) {
      var particle = document.createElement('i');
      particle.style.setProperty('--x', (7 + Math.random() * 86) + '%');
      particle.style.setProperty('--size', (1 + Math.random() * 1.5) + 'px');
      particle.style.setProperty('--delay', (-Math.random() * 4) + 's');
      particle.style.setProperty('--duration', (3.2 + Math.random() * 2.2) + 's');
      particle.style.setProperty('--drift', ((Math.random() - .5) * 22) + 'px');
      particleLayer.appendChild(particle);
    }

    var badge = document.createElement('span'); badge.className = 'species-list-index'; badge.textContent = String(index + 1).padStart(2, '0');
    var copy = document.createElement('span'); copy.className = 'species-list-copy';
    var title = document.createElement('span'); title.className = 'species-list-name'; title.textContent = name;
    var latin = document.createElement('span'); latin.className = 'species-list-latin'; latin.textContent = item.latin || '';
    copy.appendChild(title);
    if (item.latin) copy.appendChild(latin);
    var arrow = document.createElement('span'); arrow.className = 'species-list-arrow'; arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '›';

    row.appendChild(particleLayer);
    row.appendChild(badge);
    row.appendChild(copy);
    row.appendChild(arrow);

    var rowRect = null;
    row.addEventListener('pointerenter', function () { rowRect = row.getBoundingClientRect(); }, { passive: true });
    row.addEventListener('pointermove', function (event) {
      var rect = rowRect || (rowRect = row.getBoundingClientRect());
      row.style.setProperty('--species-spot-x', (event.clientX - rect.left) + 'px');
      row.style.setProperty('--species-spot-y', (event.clientY - rect.top) + 'px');
    }, { passive: true });
    row.addEventListener('pointerleave', function () {
      rowRect = null;
      row.style.setProperty('--species-spot-x', '50%');
      row.style.setProperty('--species-spot-y', '50%');
    }, { passive: true });
    row.addEventListener('click', function () {
      closeOpenCollectionLists(false);
      if (typeof onSelect === 'function') onSelect(item);
      else openSpeciesDetail(item, 'zone');
    });
    return row;
  }

  function openSpeciesDetail(item, returnView) {
    if (!item) return;
    closeOpenCollectionLists(false);
    speciesDetailReturnView = returnView || getActiveViewName() || 'zone';
    // Si la especie no pertenece a la colección abierta, "volver" lleva a la zona, no a esa colección.
    if (speciesDetailReturnView === 'collection-detail' && indexInList(selectedCollection, item) < 0) {
      speciesDetailReturnView = 'zone';
    }
    // La zona activa es la de la especie, para que menú, "volver" y pantalla coincidan.
    var itemZoneKey = normalizeZone(item.zone);
    if (speciesDetailReturnView !== 'species-index' && zoneConfig[itemZoneKey] && itemZoneKey !== activeZone) {
      renderZone(itemZoneKey);
    }
    selectedSpecies = item;
    renderSpeciesDetail(item);
    showView('species-detail');
    body.scrollTop = 0;
  }

  // Pista de teclado «Pulsa Esc para …» junto al botón de volver (se oculta en pantallas táctiles por CSS).
  function setEscHint(el, key) {
    if (!el) return;
    var text = tx(key);
    if (el.textContent !== text) el.textContent = text;
  }

  /* ---------- Ventana «Misma familia» ---------- */
  var speciesFamilyModal = null;

  function closeSpeciesFamilyModal(returnFocus) {
    var modal = speciesFamilyModal;
    if (!modal) return;
    speciesFamilyModal = null;
    document.removeEventListener('keydown', modal.onKey, true);
    modal.overlay.classList.remove('is-open');
    var remove = function () { if (modal.overlay.parentNode) modal.overlay.parentNode.removeChild(modal.overlay) };
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) remove();
    else setTimeout(remove, 200);
    if (returnFocus && modal.trigger && document.contains(modal.trigger)) modal.trigger.focus({ preventScroll: true });
  }

  window.addEventListener('abyss:languagechange', function () { closeSpeciesFamilyModal(false) });

  function openSpeciesFamilyModal(current, familyName, list, lang, trigger) {
    closeSpeciesFamilyModal(false);
    var overlay = document.createElement('div'); overlay.className = 'sfm';
    var panel = document.createElement('div'); panel.className = 'sfm-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'sfmTitle');

    var head = document.createElement('div'); head.className = 'sfm-head';
    var titles = document.createElement('div'); titles.className = 'sfm-titles';
    var kicker = document.createElement('span'); kicker.className = 'sfm-kicker';
    kicker.textContent = tx('uiSameFamily');
    var title = document.createElement('h2'); title.className = 'sfm-title'; title.id = 'sfmTitle'; title.textContent = familyName;
    var count = document.createElement('span'); count.className = 'sfm-count';
    count.textContent = speciesCountText(list.length);
    titles.appendChild(kicker); titles.appendChild(title); titles.appendChild(count);
    var close = document.createElement('button'); close.type = 'button'; close.className = 'sfm-close';
    close.setAttribute('aria-label', tx('uiClose'));
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    head.appendChild(titles); head.appendChild(close);

    var ul = document.createElement('ul'); ul.className = 'sfm-list';
    list.forEach(function (other, index) {
      var li = document.createElement('li');
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sfm-item';
      btn.style.setProperty('--i', index);
      var isCurrent = other === current;
      var names = document.createElement('span'); names.className = 'sfm-names';
      var common = document.createElement('strong'); common.textContent = capitalizeFirst(speciesCommonName(other, lang));
      var latin = document.createElement('em'); latin.textContent = capitalizeFirst(other.latin || '');
      names.appendChild(common); names.appendChild(latin);
      btn.appendChild(names);
      var code = normalizeIucn(other.IUCN || other.iucn || other.estado || other.status);
      if (code) {
        var badge = document.createElement('span'); badge.className = 'sfm-iucn'; badge.setAttribute('data-iucn', code);
        badge.textContent = code; badge.title = tx('uiIucn' + code);
        btn.appendChild(badge);
      }
      if (isCurrent) {
        btn.classList.add('is-current'); btn.setAttribute('aria-current', 'true');
        var here = document.createElement('span'); here.className = 'sfm-here';
        var hereText = tx('uiCurrentSpecies');
        here.title = hereText; here.setAttribute('role', 'img'); here.setAttribute('aria-label', hereText);
        here.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
        btn.appendChild(here);
        btn.addEventListener('click', function () { closeSpeciesFamilyModal(true) });
      } else {
        btn.addEventListener('click', function () {
          closeSpeciesFamilyModal(false);
          openSpeciesDetail(other, speciesDetailReturnView);
        });
      }
      li.appendChild(btn); ul.appendChild(li);
    });

    panel.appendChild(head); panel.appendChild(ul); overlay.appendChild(panel);
    document.body.appendChild(overlay);

    function onKey(event) {
      if (event.key === 'Escape') {
        // En fase de captura: el Esc global (volver atrás) no llega a ejecutarse.
        event.preventDefault(); event.stopPropagation();
        closeSpeciesFamilyModal(true);
      } else if (event.key === 'Tab') {
        var focusables = panel.querySelectorAll('button');
        if (!focusables.length) return;
        var first = focusables[0], last = focusables[focusables.length - 1];
        if (!panel.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
        else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', function (event) { if (event.target === overlay) closeSpeciesFamilyModal(true) });
    close.addEventListener('click', function () { closeSpeciesFamilyModal(true) });
    speciesFamilyModal = { overlay: overlay, onKey: onKey, trigger: trigger };
    requestAnimationFrame(function () {
      overlay.classList.add('is-open');
      var firstOther = ul.querySelector('.sfm-item:not(.is-current)') || close;
      firstOther.focus({ preventScroll: true });
    });
  }

  function renderSpeciesDetail(item) {
    if (!item || !detailContent) return;
    var lang = document.documentElement.lang === 'en' ? 'en' : 'es';
    var commonName = lang === 'en' ? (item.name || item.nombre || item.latin) : (item.nombre || item.name || item.latin);
    var zoneWords = currentWords();
    var itemZone = normalizeZone(item.zone);
    var zoneName = zoneConfig[itemZone] ? (zoneWords[zoneConfig[itemZone].labelKey] || item.zone) : item.zone;
    detailKicker.textContent = tx('uiSpeciesProfile');
    detailTitle.textContent = commonName;
    if (speciesDetailReturnView === 'species-index') {
      detailBack.textContent = zoneWords.backToIndex || (tx('uiBackToIndex'));
    } else if (speciesDetailReturnView === 'collection-detail') {
      // Vuelve a la ficha de colección: icono SVG + texto (sin flecha).
      detailBack.replaceChildren(createCatalogIconSvg(), document.createTextNode(tx('uiCollectionCardBack')));
    } else {
      detailBack.textContent = tx('uiBackToList');
    }
    if (speciesDetailReturnView === 'species-index') {
      setEscHint(detailEscHint, 'uiEscToIndex');
    } else if (speciesDetailReturnView === 'collection-detail') {
      setEscHint(detailEscHint, 'uiEscToCollection');
    } else {
      setEscHint(detailEscHint, 'uiEscToList');
    }
    if (detailToCollection) {
      // El botón a la ficha de colección aparece al llegar desde el índice o desde la lista
      // desplegable de una tarjeta de zona (species-collection-list).
      var canShowCollection = (speciesDetailReturnView === 'species-index' || speciesDetailReturnView === 'zone');
      var collGroup = canShowCollection ? findCollectionForSpecies(item) : null;
      if (canShowCollection && collGroup) {
        detailToCollection.hidden = false;
        detailToCollection.classList.remove('is-hidden');
        var textNode = detailToCollection.querySelector('#speciesDetailToCollectionText');
        var label = zoneWords.viewCollection || (tx('uiViewCollection'));
        if (textNode) textNode.textContent = label;
        else detailToCollection.replaceChildren(createCatalogIconSvg(), document.createTextNode(label));
      } else {
        detailToCollection.hidden = true;
        detailToCollection.classList.add('is-hidden');
      }
    }
    // Botones para pasar a las demás especies de la misma colección.
    var pagerGroup = findCollectionForSpecies(item);
    var pagerList = pagerGroup ? pagerGroup.items : [];
    var pagerIndex = indexInList(pagerList, item);
    function speciesNeighbor(step) {
      var n = pagerList.length;
      return pagerList[(pagerIndex + step + n) % n];
    }
    function goSpecies(step) {
      openSpeciesDetail(speciesNeighbor(step), speciesDetailReturnView);
    }
    renderPager(speciesPager, {
      index: pagerIndex,
      total: pagerList.length,
      label: tx('uiSpeciesInCollection'),
      counter: '',
      prevTitle: pagerIndex < 0 || pagerList.length < 2 ? '' : (tx('uiPrevious')) + capitalizeFirst(speciesCommonName(speciesNeighbor(-1), lang)),
      nextTitle: pagerIndex < 0 || pagerList.length < 2 ? '' : (tx('uiNext')) + capitalizeFirst(speciesCommonName(speciesNeighbor(1), lang)),
      onPrev: function () { goSpecies(-1) },
      onNext: function () { goSpecies(1) }
    });
    clearScrollHintObservers();
    detailContent.replaceChildren();
    var card = document.createElement('article'); card.className = 'species-detail-card';
    var media = document.createElement('div'); media.className = 'species-detail-media';
    addSpeciesImage(media, item, lang, commonName, false, getSpeciesDetailImageSource(item));
    // Foco de luz que sigue al cursor sobre la imagen.
    media.addEventListener('pointermove', function (event) {
      var rect = media.getBoundingClientRect();
      media.style.setProperty('--dx', (event.clientX - rect.left) + 'px');
      media.style.setProperty('--dy', (event.clientY - rect.top) + 'px');
    }, { passive: true });
    var copy = document.createElement('div'); copy.className = 'species-detail-copy';

    // Entrada escalonada de cada bloque.
    var step = 0;
    function reveal(node) {
      if (!detailRevealEnabled) return node; // al traducir solo actúa el scramble, como en el resto
      node.classList.add('sd-reveal'); node.style.setProperty('--i', step++); return node;
    }

    // Número de ficha sobre la imagen.
    if (item.id) {
      var idTag = document.createElement('span'); idTag.className = 'species-detail-id';
      idTag.textContent = tx('uiIdPrefix') + String(item.id);
      media.appendChild(idTag);
    }

    // Cabecera: nombre en latín (primera letra en mayúscula). El estado va en la escala UICN.
    var iucnCode = normalizeIucn(item.IUCN || item.iucn || item.estado || item.status);
    var noData = tx('uiNoData');
    var head = document.createElement('div'); head.className = 'species-detail-head';
    if (item.latin) {
      var latin = document.createElement('p'); latin.className = 'species-detail-latin';
      latin.textContent = capitalizeFirst(item.latin);
      head.appendChild(latin);
    }
    var fallbackStatus = iucnCode ? '' : (lang === 'en' ? (item.status_en || item.status || item.estado) : (item.estado || item.status));
    if (fallbackStatus) {
      var status = document.createElement('span'); status.className = 'species-detail-status';
      status.textContent = fallbackStatus;
      head.appendChild(status);
    }
    if (head.children.length) copy.appendChild(reveal(head));

    // Datos clave: siempre las mismas casillas; si falta un dato, la casilla queda atenuada con "Sin datos".
    var depthRaw = item.depth || item.profundidad;
    var depthRange = parseDepthRange(depthRaw);
    var meta = document.createElement('div'); meta.className = 'species-detail-meta';
    addMeta(meta, tx('uiFamily'), item.family || item.familia, 'family', false, noData);
    addMeta(meta, tx('uiZone'), zoneName, 'zone', false, noData);
    addMeta(meta, tx('uiHabitatType'), habitatLabel(lang === 'en' ? (item.range_en || item.range) : (item.range || item.range_en), lang), 'habitat', false, noData);
    // Hábitat descriptivo (texto de species.js, con su traducción *_en), junto a longitud y peso.
    addMeta(meta, tx('uiHabitat'), lang === 'en' ? (item.habitat_en || item.habitat) : (item.habitat || item.habitat_en), 'habitat', false, noData);
    addMeta(meta, tx('uiLength'), formatMeasure(item.size || item.tamano || item.length), 'length', false, noData);
    addMeta(meta, tx('uiWeight'), formatMeasure(item.weight || item.peso), 'weight', false, noData);
    addMeta(meta, tx('uiDiet'), lang === 'en' ? (item.diet_en || item.diet || item.dieta) : (item.dieta || item.diet), 'diet');
    Array.prototype.forEach.call(meta.children, reveal);
    copy.appendChild(meta);

    // Orden de la ficha tras los datos clave: profundidad, distribución y conservación UICN.
    // Profundidad: medidor (o medidor vacío).
    if (depthRange) copy.appendChild(reveal(createDepthGauge(depthRaw, depthRange, lang)));
    else if (depthRaw) {
      var depthMeta = document.createElement('div'); depthMeta.className = 'species-detail-meta species-detail-geo';
      addMeta(depthMeta, tx('uiDepth'), depthRaw, 'depth', true);
      copy.appendChild(reveal(depthMeta));
    } else copy.appendChild(reveal(createEmptyDepth(lang)));

    // Distribución geográfica (a todo el ancho).
    var distribution = lang === 'en' ? (item.distribucion_en || item.distribution_en || item.distribution || item.distribucion) : (item.distribucion || item.distribution);
    var geo = document.createElement('div'); geo.className = 'species-detail-meta species-detail-geo';
    addMeta(geo, tx('uiDistribution'), distribution, 'distribution', true, noData);
    Array.prototype.forEach.call(geo.children, reveal);
    // La distribución es la única casilla que puede ceder altura (con su propio scroll).
    copy.appendChild(geo);
    bindScrollHint(geo.querySelector('.species-meta-item'), lang);

    // Conservación UICN: tras la distribución.
    copy.appendChild(reveal(createIucnBlock(iucnCode, lang)));

    // Enlace de referencia.
    var linkUrl = String(item.url || '').trim();
    if (/^https?:\/\//i.test(linkUrl)) {
      var actions = document.createElement('div'); actions.className = 'species-detail-actions';
      var link = document.createElement('a'); link.className = 'species-detail-link'; link.href = linkUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = tx('uiOpenReference');
      actions.appendChild(link);
      copy.appendChild(reveal(actions));
    }

    // Familia pulsable: abre una ventana con las especies que comparten familia.
    var allData = (window.ABYSS_DATA && Array.isArray(window.ABYSS_DATA.species)) ? window.ABYSS_DATA.species : [];
    var familyInfo = speciesFamilyOf(item);
    var familyItem = meta.querySelector('.species-meta-item');
    var sameFamily = familyInfo.key === '__none' ? [] : allData.filter(function (other) {
      return speciesFamilyOf(other).key === familyInfo.key;
    });
    var others = sameFamily.length - 1;
    if (familyItem && others > 0) {
      var famTitle = tx('uiFamilySeeAll', { n: sameFamily.length });
      familyItem.classList.add('is-link');
      familyItem.setAttribute('role', 'button');
      familyItem.tabIndex = 0;
      familyItem.setAttribute('aria-haspopup', 'dialog');
      familyItem.setAttribute('aria-label', (tx('uiFamilyColon')) + (item.family || item.familia) + '. ' + famTitle);
      familyItem.title = famTitle;
      var more = document.createElement('span'); more.className = 'species-meta-more'; more.setAttribute('aria-hidden', 'true');
      more.textContent = String(sameFamily.length);
      familyItem.appendChild(more);
      var openFamily = function () { openSpeciesFamilyModal(item, String(item.family || item.familia), sameFamily, lang, familyItem) };
      familyItem.addEventListener('click', openFamily);
      familyItem.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openFamily(); }
      });
    }

    // Pie: especies de la misma familia a la izquierda y enlace de referencia a la derecha.
    var footRelated = copy.querySelector('.species-detail-related');
    var footActions = copy.querySelector('.species-detail-actions');
    if (footRelated || footActions) {
      var foot = document.createElement('div'); foot.className = 'species-detail-foot';
      if (footRelated) foot.appendChild(footRelated);
      if (footActions) foot.appendChild(footActions);
      copy.appendChild(foot);
    }

    card.appendChild(media); card.appendChild(copy); detailContent.appendChild(card);
  }

  function renderZone(zoneKey) {
    var key = normalizeZone(zoneKey);
    var config = zoneConfig[key];
    if (!config || !zoneGrid) return;
    activeZone = key;
    var words = currentWords();
    var lang = document.documentElement.lang === 'en' ? 'en' : 'es';
    var allSpecies = (window.ABYSS_DATA && Array.isArray(window.ABYSS_DATA.species)) ? window.ABYSS_DATA.species : [];
    var matching = allSpecies.filter(function (item) { return normalizeZone(item.zone) === key });
    var groups = groupSpeciesByImage(matching);

    zoneKicker.textContent = tx('uiDepthZone');
    zoneTitle.textContent = words[config.labelKey] || key;
    zoneDescription.textContent = words[config.descriptionKey] || '';
    zoneCount.textContent = tx(matching.length === 1 ? 'uiRegisteredOne' : 'uiRegisteredMany', { n: matching.length });

    zoneGrid.replaceChildren();
    if (!matching.length) {
      var empty = document.createElement('p');
      empty.className = 'species-empty';
      empty.textContent = tx('uiZoneEmpty');
      zoneGrid.appendChild(empty);
      return;
    }

    groups.forEach(function (group, groupIndex) {
      var representative = group.representative || group.items[0];
      var commonName = lang === 'en'
        ? (representative.name || representative.nombre || representative.latin)
        : (representative.nombre || representative.name || representative.latin);
      var card = document.createElement('article');
      card.className = 'species-collection-card';
      if (detailRevealEnabled && !reducedMotion) {
        card.classList.add('sc-reveal');
        card.style.setProperty('--i', Math.min(groupIndex, 12));
      }

      var visual = document.createElement('div');
      visual.className = 'species-collection-visual';
      visual.setAttribute('role', 'button');
      visual.tabIndex = 0;
      visual.setAttribute('aria-label', tx('uiOpenCollection'));
      addSpeciesImage(visual, representative, lang, commonName, true);

      visual.addEventListener('click', function () { openCollectionDetail(group.items, representative) });
      visual.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openCollectionDetail(group.items, representative);
        }
      });

      var cardBody = document.createElement('div');
      cardBody.className = 'species-collection-body';

      var listId = 'species-collection-list-' + (groupIndex + 1);
      var heading = document.createElement('button');
      heading.type = 'button';
      heading.className = 'species-collection-heading';
      heading.setAttribute('aria-expanded', 'false');
      heading.setAttribute('aria-controls', listId);

      var headingTitle = document.createElement('strong');
      headingTitle.textContent = tx('uiSpeciesHeading');
      var headingCount = document.createElement('span');
      headingCount.className = 'species-collection-count';
      headingCount.textContent = speciesCountText(group.items.length);
      var chevron = document.createElement('span');
      chevron.className = 'species-collection-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.textContent = '⌄';
      heading.appendChild(headingTitle);
      heading.appendChild(headingCount);
      heading.appendChild(chevron);

      var list = document.createElement('div');
      list.id = listId;
      list.className = 'species-collection-list';
      list.setAttribute('aria-hidden', 'true');
      group.items.forEach(function (item, index) {
        list.appendChild(createSpeciesRowButton(item, index, lang));
      });

      heading.addEventListener('click', function (event) {
        event.stopPropagation();
        var willOpen = !card.classList.contains('is-list-open');
        closeOpenCollectionLists(false);
        card.classList.toggle('is-list-open', willOpen);
        heading.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        list.setAttribute('aria-hidden', willOpen ? 'false' : 'true');
      });

      // Teclado: ↓ abre y entra en la lista; ↑ ↓ Inicio Fin recorren las filas; ↑ en la primera vuelve a la cabecera.
      function listRows() { return Array.prototype.slice.call(list.querySelectorAll('.species-list-item')) }
      heading.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowDown') return;
        event.preventDefault();
        if (!card.classList.contains('is-list-open')) heading.click();
        var first = listRows()[0];
        if (first) first.focus();
      });
      list.addEventListener('keydown', function (event) {
        var rows = listRows(), index = rows.indexOf(document.activeElement);
        if (index < 0) return;
        var target = null;
        if (event.key === 'ArrowDown') target = rows[Math.min(rows.length - 1, index + 1)];
        else if (event.key === 'ArrowUp') target = index === 0 ? heading : rows[index - 1];
        else if (event.key === 'Home') target = rows[0];
        else if (event.key === 'End') target = rows[rows.length - 1];
        if (!target) return;
        event.preventDefault();
        target.focus();
      });

      cardBody.appendChild(heading);
      cardBody.appendChild(list);
      card.appendChild(visual);
      card.appendChild(cardBody);
      zoneGrid.appendChild(card);
    });
  }

  /* ---------- Índice alfabético de especies ---------- */

  // Nombre común según el idioma activo (es → nombre, en → name).
  function speciesCommonName(item, lang) {
    return String(lang === 'en'
      ? (item.name || item.nombre || item.latin || '')
      : (item.nombre || item.name || item.latin || '')).trim();
  }

  function capitalizeFirst(text) {
    var s = String(text || '').trim();
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Letra de agrupación: sin tildes y en mayúscula; lo que no sea A-Z va a '#'.
  function indexLetterOf(text) {
    var c = String(text || '').trim();
    if (c.normalize) c = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    c = c.charAt(0).toUpperCase();
    return /[A-Z]/.test(c) ? c : '0-9';
  }

  /* ---------- Filtro por familia ---------- */

  function speciesFamilyOf(item) {
    var raw = String(item.family || item.familia || '').trim();
    if (!raw) return { key: '__none', label: '' };
    var key = raw;
    if (key.normalize) key = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return { key: key.toLowerCase(), label: capitalizeFirst(raw) };
  }

  /* Selector desplegable con buscador: escala a cientos de familias. */

  function foldText(text) {
    var t = String(text || '').toLowerCase();
    return t.normalize ? t.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : t;
  }

  function familyEntry(key) {
    for (var i = 0; i < familyData.families.length; i++) if (familyData.families[i].key === key) return familyData.families[i];
    return null;
  }

  function familyLabelOf(key, words) {
    if (key === '') return words.familyAll || '';
    if (key === '__none') return words.familyNone || '';
    var entry = familyEntry(key);
    return entry ? entry.label : key;
  }

  function updateFamilyTrigger() {
    if (!familyTrigger) return;
    var words = currentWords();
    var key = speciesIndexFamily;
    var entry = key ? familyEntry(key) : null;
    familyNameEl.textContent = familyLabelOf(key, words);
    familyCountEl.textContent = String(key ? (entry ? entry.count : 0) : familyData.total);
    familyClearBtn.hidden = key === '';
    familyClearBtn.title = words.familyClear || '';
    familyClearBtn.setAttribute('aria-label', words.familyClear || '');
    familyTrigger.classList.toggle('is-filtered', key !== '');
  }

  function buildFamilyOptions() {
    if (!familyOptionsEl) return;
    var words = currentWords();
    var query = foldText(familySearchEl.value.trim());
    familyOptionsEl.replaceChildren();

    function addOption(key, label, count) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'family-option';
      button.setAttribute('role', 'option');
      button.setAttribute('data-family', key);
      var selected = key === speciesIndexFamily;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) button.classList.add('is-selected');
      var name = document.createElement('span'); name.textContent = label;
      var amount = document.createElement('small'); amount.textContent = String(count);
      button.appendChild(name); button.appendChild(amount);
      familyOptionsEl.appendChild(button);
    }

    if (!query) addOption('', words.familyAll || '', familyData.total);

    var lastLetter = '', shown = 0;
    familyData.families.forEach(function (family) {
      var label = family.key === '__none' ? (words.familyNone || '') : family.label;
      if (query && foldText(label).indexOf(query) === -1) return;
      if (!query && family.key !== '__none') {
        var letter = indexLetterOf(label);
        if (letter !== lastLetter) {
          lastLetter = letter;
          var heading = document.createElement('div');
          heading.className = 'family-group-letter';
          heading.setAttribute('role', 'presentation');
          heading.textContent = letter;
          familyOptionsEl.appendChild(heading);
        }
      }
      addOption(family.key, label, family.count);
      shown++;
    });

    if (query && !shown) {
      var empty = document.createElement('p');
      empty.className = 'family-empty';
      empty.textContent = words.familyNoResults || '';
      familyOptionsEl.appendChild(empty);
    }
  }

  function openFamilyPanel() {
    if (!familyPanel || familyOpen) return;
    familyOpen = true;
    familySearchEl.value = '';
    buildFamilyOptions();
    familyPanel.hidden = false;
    familyTrigger.setAttribute('aria-expanded', 'true');
    var selected = familyOptionsEl.querySelector('.is-selected');
    if (selected) familyOptionsEl.scrollTop = Math.max(0, selected.offsetTop - familyOptionsEl.clientHeight / 2);
    familySearchEl.focus({ preventScroll: true });
  }

  function closeFamilyPanel(returnFocus) {
    if (!familyPanel || !familyOpen) return;
    familyOpen = false;
    familyPanel.hidden = true;
    familyTrigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) familyTrigger.focus({ preventScroll: true });
  }

  function selectFamily(key) {
    closeFamilyPanel(true);
    if (key === speciesIndexFamily) return;
    speciesIndexFamily = key;
    renderSpeciesIndex();
    body.scrollTop = 0;
  }

  // families: [{key,label,count}] ordenadas; total: nº de especies de la guía.
  function renderFamilyBar(families, total, lang, words) {
    if (!familyBar || !familyTrigger) return;
    var hasFamilies = families.some(function (f) { return f.key !== '__none' });
    familyBar.hidden = !hasFamilies;
    familyData = { families: families, total: total };
    if (!hasFamilies) { closeFamilyPanel(false); return }
    updateFamilyTrigger();
    if (familyOpen) buildFamilyOptions();
  }

  function renderSpeciesIndex(listOnly) {
    if (!speciesIndexView || !indexList || !indexLetters) return;
    var lang = document.documentElement.lang === 'en' ? 'en' : 'es';
    var words = currentWords();
    var all = (window.ABYSS_DATA && Array.isArray(window.ABYSS_DATA.species)) ? window.ABYSS_DATA.species : [];
    var byLatin = speciesIndexSort === 'latin';

    // Familias disponibles (con su recuento sobre toda la guía) y filtro activo.
    var familyMap = {};
    all.forEach(function (item) {
      var f = speciesFamilyOf(item);
      if (!familyMap[f.key]) familyMap[f.key] = { key: f.key, label: f.label, count: 0 };
      familyMap[f.key].count++;
    });
    var familyCollator = new Intl.Collator(lang, { sensitivity: 'base' });
    var families = Object.keys(familyMap).map(function (k) { return familyMap[k] }).sort(function (a, b) {
      if (a.key === '__none') return 1;
      if (b.key === '__none') return -1;
      return familyCollator.compare(a.label, b.label);
    });
    if (speciesIndexFamily && !familyMap[speciesIndexFamily]) speciesIndexFamily = '';
    if (!listOnly) renderFamilyBar(families, all.length, lang, words);
    var pool = speciesIndexFamily ? all.filter(function (item) { return speciesFamilyOf(item).key === speciesIndexFamily }) : all;

    // Orden alfabético por nombre en latín o por nombre común del idioma elegido.
    var entries = pool.map(function (item) {
      var rawCommon = speciesCommonName(item, lang);
      var rawLatin = String(item.latin || '').trim();
      var common = capitalizeFirst(rawCommon);
      var latin = capitalizeFirst(rawLatin);
      return {
        item: item,
        common: common,
        latin: latin,
        commonUpper: rawCommon.toUpperCase(),
        latinUpper: rawLatin.toUpperCase(),
        key: byLatin ? (latin || common) : (common || latin)
      };
    });
    var collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
    entries.sort(function (a, b) { return collator.compare(a.key, b.key) || collator.compare(a.latin, b.latin) });

    speciesIndexView.setAttribute('data-sort', speciesIndexSort);
    indexSortButtons.forEach(function (button) {
      var active = button.getAttribute('data-sort') === speciesIndexSort;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.classList.toggle('is-active', active);
    });
    if (indexSpy) { indexSpy.disconnect(); indexSpy = null }
    function setIndexCount(n) {
      indexCount.textContent = n === 1
        ? (words.speciesCountOne || '1')
        : String(words.speciesCountMany || '{n}').replace('{n}', n);
    }
    indexList.replaceChildren();
    if (!listOnly) indexLetters.replaceChildren();
    if (!entries.length) {
      setIndexCount(0);
      var empty = document.createElement('p');
      empty.className = 'species-empty';
      empty.textContent = words.speciesIndexEmpty || '';
      indexList.appendChild(empty);
      return;
    }

    var groups = [], groupMap = {};
    entries.forEach(function (entry) {
      var letter = indexLetterOf(entry.key);
      if (!groupMap[letter]) { groupMap[letter] = { letter: letter, entries: [] }; groups.push(groupMap[letter]) }
      groupMap[letter].entries.push(entry);
    });

    // Letra elegida: solo se muestran sus especies; '#' (o una letra sin especies) muestra todas.
    if (speciesIndexLetter !== '#' && !groupMap[speciesIndexLetter]) speciesIndexLetter = '#';
    var shownGroups = speciesIndexLetter === '#' ? groups : [groupMap[speciesIndexLetter]];
    var shownTotal = 0;
    shownGroups.forEach(function (g) { shownTotal += g.entries.length });
    setIndexCount(shownTotal);

    var counter = 0;
    shownGroups.forEach(function (group) {
      var section = document.createElement('section');
      section.className = 'species-index-group';
      section.setAttribute('data-letter', group.letter);
      var heading = document.createElement('h2');
      heading.className = 'species-index-letter';
      var letterNode = document.createElement('span'); letterNode.textContent = group.letter;
      var line = document.createElement('i'); line.setAttribute('aria-hidden', 'true');
      var total = document.createElement('small'); total.textContent = String(group.entries.length);
      heading.appendChild(letterNode); heading.appendChild(line); heading.appendChild(total);
      var list = document.createElement('div'); list.className = 'species-index-list';

      group.entries.forEach(function (entry) {
        var row = createSpeciesRowButton(entry.item, counter, lang, function (item) {
          speciesIndexScroll = body.scrollTop;
          openSpeciesDetail(item, 'species-index');
        });
        var nameNode = row.querySelector('.species-list-name');
        var subNode = row.querySelector('.species-list-latin');
        if (byLatin) {
          // Ordenado por latín: el nombre científico en MAYÚSCULAS, común secundario.
          if (nameNode) {
            nameNode.textContent = entry.latinUpper || entry.commonUpper;
            nameNode.classList.add('is-latin');
          }
          if (entry.common) {
            if (!subNode) {
              subNode = document.createElement('span');
              subNode.className = 'species-list-latin';
              row.querySelector('.species-list-copy').appendChild(subNode);
            }
            subNode.textContent = entry.common;
            subNode.classList.add('is-common');
          } else if (subNode) subNode.remove();
        } else {
          // Ordenado por común: nombre común en MAYÚSCULAS, latín secundario.
          if (nameNode) {
            nameNode.textContent = entry.commonUpper || entry.latinUpper;
            nameNode.classList.remove('is-latin');
          }
          if (subNode) {
            if (entry.latin) {
              subNode.textContent = entry.latin;
              subNode.classList.remove('is-common');
            } else {
              subNode.remove();
            }
          }
        }
        row.style.setProperty('--i', Math.min(counter, 12));
        counter++;
        list.appendChild(row);
      });
      section.appendChild(heading); section.appendChild(list); indexList.appendChild(section);
    });

    if (listOnly) return;

    // Barra de letras: '#' (todas) al inicio; solo están activas las letras que tienen especies.
    var alphabet = ['#'].concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
    if (letterTravel) { clearInterval(letterTravel); letterTravel = 0 }
    letterLock = false;
    lettersThumb = document.createElement('span');
    lettersThumb.className = 'species-letters-thumb';
    lettersThumb.setAttribute('aria-hidden', 'true');
    indexLetters.appendChild(lettersThumb);
    letterOrder = alphabet.slice();
    letterBtns = {};
    alphabet.forEach(function (letter) {
      var button = document.createElement('button');
      button.type = 'button'; button.textContent = letter; button.setAttribute('data-letter', letter);
      if (letter === '#') button.setAttribute('aria-label', (words.familyAll || '#') + ' · ' + entries.length);
      else if (groupMap[letter]) button.setAttribute('aria-label', letter + ' · ' + groupMap[letter].entries.length);
      else button.disabled = true;
      letterBtns[letter] = button;
      indexLetters.appendChild(button);
    });
    markCurrent(speciesIndexLetter);
    placeLettersThumb(0);
    if (window.ResizeObserver) {
      if (lettersResize) lettersResize.disconnect();
      // Al mostrarse la vista (estaba oculta) o cambiar de tamaño, el indicador se recoloca sin animar.
      lettersResize = new ResizeObserver(function () { placeLettersThumb(0) });
      lettersResize.observe(indexLetters);
    }
  }

  /* ---------- Indicador de letra: se desliza y recorre las letras intermedias ---------- */

  /* Indicador de pestaña (estilo tab bar): un resplandor degradado con una píldora fina
     en la base se desliza hasta el elemento activo con ease-out. */
  var THUMB_EASE = 'cubic-bezier(.215,.61,.355,1)';

  function thumbBox(cont, button) {
    var cs = getComputedStyle(cont);
    var padX = parseFloat(cs.paddingLeft) || 0, padBottom = parseFloat(cs.paddingBottom) || 0;
    return {
      left: button.offsetLeft - padX, top: button.offsetTop,
      width: button.offsetWidth + padX * 2, height: button.offsetHeight + padBottom
    };
  }

  function applyThumbBox(thumb, box, duration) {
    thumb.style.transitionDuration = duration + 'ms';
    thumb.style.transitionTimingFunction = duration ? THUMB_EASE : 'linear';
    thumb.style.width = box.width + 'px';
    thumb.style.height = box.height + 'px';
    thumb.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)';
  }

  function glideThumb(thumb, cont, toButton, between, opts) {
    opts = opts || {};
    if (cont.scrollWidth > cont.clientWidth) {
      var left = toButton.offsetLeft - (cont.clientWidth - toButton.offsetWidth) / 2;
      cont.scrollTo({ left: Math.max(0, left), behavior: reducedMotion ? 'auto' : 'smooth' });
    }
    var first = !thumb.classList.contains('is-ready');
    applyThumbBox(thumb, thumbBox(cont, toButton), (reducedMotion || first) ? 0 : Math.round(450 * (opts.speed || 1)));
    thumb.classList.add('is-ready');
    if (opts.onArrive) opts.onArrive();
  }

  /* Pulsación estilo tab bar: la pestaña encoge, aparece un círculo táctil y, al soltar,
     un anillo se expande. */
  function attachTabPress(cont) {
    if (!cont) return;
    var pressed = null, touch = null;
    function clear() {
      if (pressed) pressed.classList.remove('is-pressing');
      if (touch) touch.remove();
      pressed = touch = null;
    }
    cont.addEventListener('pointerdown', function (event) {
      var button = event.target.closest('button');
      if (!button || button.disabled || reducedMotion) return;
      clear();
      pressed = button;
      button.classList.add('is-pressing');
      touch = document.createElement('i');
      touch.className = 'tab-touch';
      touch.setAttribute('aria-hidden', 'true');
      button.appendChild(touch);
    });
    cont.addEventListener('pointerup', function (event) {
      if (!pressed) return;
      var target = pressed, released = event.target.closest('button') === pressed;
      clear();
      if (!released) return;
      var ring = document.createElement('i');
      ring.className = 'tab-ring';
      ring.setAttribute('aria-hidden', 'true');
      ring.addEventListener('animationend', function () { ring.remove() });
      target.appendChild(ring);
    });
    cont.addEventListener('pointercancel', clear);
    cont.addEventListener('pointerleave', clear);
  }

  function markCurrent(letter) {
    thumbLetter = letter;
    Object.keys(letterBtns).forEach(function (key) { letterBtns[key].classList.toggle('is-current', key === letter) });
  }

  // Coloca el indicador sobre la letra actual; duration = milisegundos de la transición.
  function placeLettersThumb(duration) {
    var button = letterBtns[thumbLetter];
    if (!lettersThumb || !button || !button.offsetWidth) return;
    applyThumbBox(lettersThumb, thumbBox(indexLetters, button), duration);
    lettersThumb.classList.add('is-ready');
    // En pantallas estrechas la barra se desplaza: mantiene la letra a la vista.
    if (indexLetters.scrollWidth > indexLetters.clientWidth) {
      var left = button.offsetLeft - (indexLetters.clientWidth - button.offsetWidth) / 2;
      indexLetters.scrollTo({ left: Math.max(0, left), behavior: duration > 120 && !reducedMotion ? 'smooth' : 'auto' });
    }
  }

  function setCurrentLetterClass(letter) {
    Object.keys(letterBtns).forEach(function (key) { letterBtns[key].classList.toggle('is-current', key === letter) });
  }

  function glideLetters(letter, speed) {
    var button = letterBtns[letter];
    if (!lettersThumb || !button) { markCurrent(letter); return }
    var from = letterOrder.indexOf(thumbLetter), to = letterOrder.indexOf(letter), between = [];
    if (from >= 0 && to >= 0 && from !== to) {
      var dir = to > from ? 1 : -1;
      for (var i = from + dir; i !== to; i += dir) {
        var mid = letterBtns[letterOrder[i]];
        if (mid && !mid.disabled) between.push(mid);
      }
    }
    thumbLetter = letter;
    glideThumb(lettersThumb, indexLetters, button, between, { speed: speed, onArrive: function () { setCurrentLetterClass(letter) } });
  }

  // Cambio por desplazamiento de la lista: el indicador se estira hasta la nueva letra.
  function setLetterFromScroll(letter) {
    if (letterLock || letter === thumbLetter) return;
    glideLetters(letter, .7);
  }

  // Clic en una letra: el indicador se estira por encima de las letras intermedias
  // iluminándolas a su paso y aterriza con un pequeño rebote.
  function goToLetter(letter) {
    if (letterOrder.indexOf(letter) < 0) return;
    letterLock = true; // la letra elegida se mantiene hasta que la persona vuelva a desplazar la lista
    glideLetters(letter, 1);
  }

  // Cualquier gesto de desplazamiento de la persona devuelve el control al scroll.
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (type) {
    body.addEventListener(type, function () { letterLock = false }, { passive: true });
  });

  attachTabPress(indexLetters);

  indexSortButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      var mode = button.getAttribute('data-sort') === 'latin' ? 'latin' : 'common';
      if (mode === speciesIndexSort) return;
      speciesIndexSort = mode;
      try { window.localStorage.setItem('abyssal-species-sort', mode) } catch (_) { }
      renderSpeciesIndex();
    });
  });

  if (familyTrigger) {
    familyTrigger.addEventListener('click', function () {
      if (familyOpen) closeFamilyPanel(false); else openFamilyPanel();
    });
    familyTrigger.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' && !familyOpen) { event.preventDefault(); openFamilyPanel(); }
    });
    familyClearBtn.addEventListener('click', function () { selectFamily('') });
    familySearchEl.addEventListener('input', buildFamilyOptions);
    familyOptionsEl.addEventListener('click', function (event) {
      var option = event.target.closest && event.target.closest('.family-option');
      if (option) selectFamily(option.getAttribute('data-family'));
    });
    familyPanel.addEventListener('keydown', function (event) {
      var options = Array.prototype.slice.call(familyOptionsEl.querySelectorAll('.family-option'));
      var index = options.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); closeFamilyPanel(true); return }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        var next = options[Math.min(options.length - 1, index + 1)];
        if (next) next.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (index <= 0) familySearchEl.focus(); else options[index - 1].focus();
      } else if (event.key === 'Enter' && document.activeElement === familySearchEl) {
        event.preventDefault();
        if (options[0]) options[0].click();
      }
    });
    document.addEventListener('click', function (event) {
      if (familyOpen && !familyPicker.contains(event.target)) closeFamilyPanel(false);
    });
  }

  if (indexLetters) {
    indexLetters.addEventListener('click', function (event) {
      var button = event.target.closest && event.target.closest('button[data-letter]');
      if (!button || button.disabled) return;
      var letter = button.getAttribute('data-letter');
      if (letter === speciesIndexLetter) return;
      speciesIndexLetter = letter;
      glideLetters(letter, 1);
      renderSpeciesIndex(true);
      body.scrollTop = 0;
    });
  }

  function showView(name, label) {
    if (name !== 'species-detail') closeOpenCollectionLists(false);
    restoreStage(true);
    views.forEach(function (v) { v.classList.toggle('active', v.getAttribute('data-view') === name) });
    var isSpeciesDetail = name === 'species-detail';
    body.classList.toggle('species-detail-no-scroll', isSpeciesDetail);
    var isMobileOrCompact = mq.matches || window.innerWidth <= 768 || window.innerHeight < 700;
    if (isSpeciesDetail && !isMobileOrCompact) {
      body.style.overflowY = 'hidden';
      body.style.overflowX = 'hidden';
    } else {
      body.style.overflowY = '';
      body.style.overflowX = '';
    }
    if (name === 'soon' && label) soonTitle.textContent = label;
    body.scrollTop = 0;
    syncMenu(name);
  }

  if (detailBack) {
    detailBack.addEventListener('click', function () {
      if (speciesDetailReturnView === 'species-index') {
        // Vuelve al índice en el mismo punto donde estaba.
        renderSpeciesIndex();
        showView('species-index');
        body.scrollTop = speciesIndexScroll;
        return;
      }
      if (speciesDetailReturnView === 'collection-detail' && selectedCollection.length) {
        renderCollectionDetail(selectedCollection, selectedCollectionRepresentative);
        showView('collection-detail');
      } else if (activeZone) {
        showView('zone');
      } else {
        showView('info');
      }
      body.scrollTop = 0;
    });
  }

  if (detailToCollection) {
    detailToCollection.addEventListener('click', function () {
      if (!selectedSpecies) return;
      var collGroup = findCollectionForSpecies(selectedSpecies);
      if (!collGroup) return;
      var itemZone = normalizeZone(selectedSpecies.zone);
      if (zoneConfig[itemZone]) {
        activeZone = itemZone;
        renderZone(itemZone);
      }
      openCollectionDetail(collGroup.items, collGroup.representative);
    });
  }

  if (collectionDetailBack) {
    collectionDetailBack.addEventListener('click', function () {
      if (activeZone) showView('zone');
      else showView('info');
      body.scrollTop = 0;
    });
  }

  window.addEventListener('abyss:open-species', function (event) {
    var item = event.detail && event.detail.item;
    if (!item) return;
    var itemZone = normalizeZone(item.zone);
    if (zoneConfig[itemZone]) renderZone(itemZone);
    openSpeciesDetail(item, 'zone');
  });

  document.querySelectorAll('.menu button:not(.parent):not(.toggle-btn)').forEach(function (b) {
    b.addEventListener('click', function () {
      var zone = b.getAttribute('data-zone');
      if (zone) {
        renderZone(zone);
        showView('zone');
      } else {
        var v = b.getAttribute('data-view');
        var label = b.querySelector('span');
        if (v === 'species-index') renderSpeciesIndex();
        showView(v || 'soon', label ? label.textContent.trim() : '');
      }
      if (mq.matches) hideBtn.click();
    });
  });

  /* Efecto scramble (el mismo que usa i18n.js) en las fichas de colección y de especie. */
  function textNodesOf(root) {
    var nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue.trim()) continue;
      if (node.parentElement && node.parentElement.closest('.species-collection-list')) continue;
      nodes.push(node);
    }
    return nodes;
  }
  function activeDetailRoot() {
    var view = stage.querySelector('.view.active');
    var name = view && view.getAttribute('data-view');
    return (name === 'species-detail' || name === 'collection-detail' || name === 'zone') ? view : null;
  }
  function scrambleChanged(root, before) {
    if (!root || reducedMotion || typeof window.abyssScramble !== 'function') return;
    var nodes = textNodesOf(root);
    var comparable = before && before.length === nodes.length;
    nodes.forEach(function (node, index) {
      if (comparable && before[index] === node.nodeValue) return;
      window.abyssScramble(node, node.nodeValue, 520);
    });
  }

  window.addEventListener('abyss:languagechange', function (event) {
    var animate = !!(event.detail && event.detail.animate);
    var root = animate ? activeDetailRoot() : null;
    var before = root ? textNodesOf(root).map(function (node) { return node.nodeValue }) : null;
    detailRevealEnabled = false;
    if (activeZone) renderZone(activeZone);
    if (selectedCollection.length) renderCollectionDetail(selectedCollection, selectedCollectionRepresentative);
    if (selectedSpecies) renderSpeciesDetail(selectedSpecies);
    detailRevealEnabled = true;
    if (speciesIndexView && speciesIndexView.classList.contains('active')) renderSpeciesIndex();
    if (root) scrambleChanged(root, before);
  });

  // Flechas ← → : especie anterior/siguiente en la ficha, colección anterior/siguiente en la colección.
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    var t = event.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (stage.classList.contains('is-dismissed') || stage.classList.contains('is-dismissing')) return;
    var name = getActiveViewName();
    var pager = name === 'species-detail' ? speciesPager : (name === 'collection-detail' ? collectionPager : null);
    if (!pager || pager.hidden) return;
    var button = pager.querySelector('[data-dir="' + (event.key === 'ArrowLeft' ? '-1' : '1') + '"]');
    if (!button) return;
    event.preventDefault();
    button.click();
  });

  // Esc : atrás. Ficha de especie → colección (o de donde vino); ficha de colección → zona de profundidad.
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    var t = event.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (stage.classList.contains('is-dismissed') || stage.classList.contains('is-dismissing')) return;
    if (document.querySelector('.iv:not([hidden])')) return;          // visor de imagen abierto: Esc es suyo
    var name = getActiveViewName();
    if (name === 'collection-detail') {
      // Si la descripción de la colección está abierta, Esc solo la cierra.
      var openDesc = collectionDetailContent && collectionDetailContent.querySelector('.ci-card.ci-desc-open .ci-back');
      if (openDesc) { event.preventDefault(); openDesc.click(); return; }
      if (collectionDetailBack) { event.preventDefault(); collectionDetailBack.click(); }
    } else if (name === 'species-detail') {
      if (detailBack) { event.preventDefault(); detailBack.click(); }
    }
  });

  var stageRect = null;
  window.addEventListener('resize', function () { stageRect = null; }, { passive: true });
  stage.addEventListener('pointerenter', function () { stageRect = stage.getBoundingClientRect(); }, { passive: true });
  stage.addEventListener('pointermove', function (e) {
    var r = stageRect || (stageRect = stage.getBoundingClientRect());
    stage.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    stage.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });
  stage.addEventListener('pointerleave', function () {
    stageRect = null;
    stage.style.setProperty('--mx', '50%'); stage.style.setProperty('--my', '50%');
  }, { passive: true });
})();
