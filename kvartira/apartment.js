/* =====================================================================
   Отдельная страница квартиры: общий скрипт для /kvartira/<n>/.
   Данные квартиры — в data-атрибутах <body>. Работает без библиотек.
   ===================================================================== */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var body = document.body;
  var aptN = Number(body.dataset.apt);
  var area = Number(body.dataset.area);
  var basePrice = Number(body.dataset.basePrice);
  var repairM2 = Number(body.dataset.repairM2 || 75000);
  var defaultReno = body.dataset.defaultReno === 'true';
  var bbox = (body.dataset.bbox || '').split(',').map(Number);
  var hasVisual = body.dataset.visual === 'true';
  var fmt = new Intl.NumberFormat('ru-RU');
  var num = function (v) { return Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 2 }); };
  var money = function (n) { return fmt.format(n) + ' ₽'; };
  var pctText = function (v) { return Number(v).toFixed(1).replace('.', ','); };
  var repairCost = Math.round(area * repairM2);
  var hoverFine = window.matchMedia('(hover: hover) and (pointer: fine)');

  // ---------- компас (тот же, что в каталоге) ----------
  function compassSVG() {
    var c = 50, r = 37, ang = 70;
    function pos(deg) { var a = (ang + deg) * Math.PI / 180; return [(c + r * Math.sin(a)).toFixed(2), (c - r * Math.cos(a)).toFixed(2)]; }
    var n = pos(0), e = pos(90), s = pos(180), w = pos(270);
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<circle class="compass-ring" cx="50" cy="50" r="46"/>' +
      '<g transform="rotate(' + ang + ' 50 50)">' +
        '<path class="compass-tick" d="M50 4v5 M96 50h-5 M50 96v-5 M4 50h5"/>' +
        '<path class="compass-needle-n" d="M50 20 L55.5 50 L50 46.5 L44.5 50 Z"/>' +
        '<path class="compass-needle-s" d="M50 80 L53.5 50 L50 53.5 L46.5 50 Z"/>' +
      '</g>' +
      '<circle cx="50" cy="46" r="2.4" fill="#60373D"/>' +
      '<text class="compass-lbl compass-lbl--n" x="' + n[0] + '" y="' + n[1] + '">С</text>' +
      '<text class="compass-lbl" x="' + e[0] + '" y="' + e[1] + '">В</text>' +
      '<text class="compass-lbl" x="' + s[0] + '" y="' + s[1] + '">Ю</text>' +
      '<text class="compass-lbl" x="' + w[0] + '" y="' + w[1] + '">З</text>' +
      '</svg>';
  }
  $$('[data-compass]').forEach(function (el) { el.innerHTML = compassSVG(); });

  // ---------- вкладки «Визуализация / 3D-план / План БТИ» ----------
  var tabs = $$('.media-tab');
  var panels = $$('.media-panel');
  var defaultTab = tabs.filter(function (t) { return t.getAttribute('aria-pressed') === 'true'; })[0] || tabs[0];
  var currentView = defaultTab ? defaultTab.dataset.view : '3d';

  function setView(view) {
    currentView = view;
    tabs.forEach(function (t) { t.setAttribute('aria-pressed', String(t.dataset.view === view)); });
    panels.forEach(function (p) { p.hidden = p.dataset.panel !== view; });
    if (view !== 'bti') setBtiZoomed(false);
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { setView(t.dataset.view); }); });

  // ---------- «до / после» визуализации ----------
  var baRoot = $('#aptBA');
  var baRange = $('#baRange');
  function syncBa(value) {
    if (!baRoot) return;
    var v = Math.max(0, Math.min(100, Number(value)));
    baRoot.style.setProperty('--x', v + '%');
    var r = $('.ba-range', baRoot);
    if (r) { r.value = String(v); r.setAttribute('aria-valuetext', v + '% исходного вида Open Space'); }
  }
  if (baRoot && baRange) {
    baRange.addEventListener('input', function () { syncBa(baRange.value); });
    $$('.ba-preset', baRoot.parentNode).forEach(function (b) {
      b.addEventListener('click', function () { syncBa(b.dataset.ba); baRange.value = b.dataset.ba; });
    });
    syncBa(baRange.value);
  }

  // ---------- план БТИ: приближение выделенной квартиры ----------
  var btiWrap = $('#btiWrap');
  var btiCanvas = $('#btiCanvas');
  var btiState = $('#btiState');
  var btiCaption = $('#btiCaption');
  var btiPointerType = 'mouse';
  var btiZoomed = false;
  function btiCaptionFor() {
    var fine = hoverFine.matches;
    if (btiZoomed) return 'Квартира №' + aptN + ' крупно на плане БТИ. ' + (fine ? 'Уберите курсор с плана — вернётся весь этаж.' : 'Коснитесь плана ещё раз — вернётся весь этаж.');
    return 'План ' + (body.dataset.floorLabel || '').toLowerCase() + ' БТИ. Выделена квартира №' + aptN + ' (по БТИ — №' + body.dataset.bti + '). На плане — нумерация БТИ. ' + (fine ? 'Наведите курсор на план — квартира крупно.' : 'Коснитесь плана — квартира крупно.');
  }
  function setBtiZoomed(on) {
    if (!btiWrap || !btiCanvas) return;
    if (currentView !== 'bti') on = false;
    btiZoomed = !!on;
    var bw = bbox[2] - bbox[0], bh = bbox[3] - bbox[1], cx = (bbox[0] + bbox[2]) / 2, cy = (bbox[1] + bbox[3]) / 2;
    if (btiZoomed) {
      var s = Math.min(100 / (bw * 1.08), 100 / (bh * 1.08));
      btiCanvas.style.width = (s * 100) + '%';
      btiCanvas.style.left = (50 - cx * s) + '%';
      btiCanvas.style.top = (50 - cy * s) + '%';
    } else {
      btiCanvas.style.width = '100%';
      btiCanvas.style.left = '0%';
      btiCanvas.style.top = '0%';
    }
    btiWrap.classList.toggle('is-zoomed', btiZoomed);
    if (btiState) btiState.textContent = btiZoomed ? 'Квартира №' + aptN + ' крупно' : 'Весь этаж';
    if (btiCaption) btiCaption.textContent = btiCaptionFor();
  }
  function setBtiCaption() { if (btiCaption) btiCaption.textContent = btiCaptionFor(); }
  if (btiWrap) {
    btiWrap.addEventListener('pointerdown', function (e) { btiPointerType = e.pointerType; });
    btiWrap.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch' && currentView === 'bti') setBtiZoomed(true); });
    btiWrap.addEventListener('pointerleave', function () { if (btiZoomed) setBtiZoomed(false); });
    btiWrap.addEventListener('click', function () { if ((!hoverFine.matches || btiPointerType === 'touch') && currentView === 'bti') { setBtiZoomed(!btiZoomed); btiPointerType = 'mouse'; } });
    btiWrap.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && currentView === 'bti') { e.preventDefault(); setBtiZoomed(!btiZoomed); } });
    btiWrap.addEventListener('focus', function () { if (btiWrap.matches(':focus-visible') && currentView === 'bti') setBtiZoomed(true); });
    btiWrap.addEventListener('blur', function () { if (btiZoomed) setBtiZoomed(false); });
    if (hoverFine.addEventListener) hoverFine.addEventListener('change', function () { if (currentView === 'bti') { var z = btiZoomed; setBtiZoomed(z); } });
  }

  // ---------- ремонт в стоимости и демо-расчёт доходности ----------
  var renoCheck = $('#renoCheck');
  var renoBreakdown = $('#renoBreakdown');
  var renoCost = $('#renoCost');
  var renoTotal = $('#renoTotal');
  var renoArea = $('#renoArea');
  var priceValue = $('#priceValue');
  var priceLabel = $('#priceLabel');
  var renoBadge = $('#renoBadge');
  var yieldRate = $('#yieldRate');
  var yieldOcc = $('#yieldOcc');

  function currentTotal() { return basePrice + (renoCheck && renoCheck.checked ? repairCost : 0); }
  function updateYield() {
    if (!yieldRate || !yieldOcc) return;
    var rate = Number(yieldRate.value);
    var occ = Number(yieldOcc.value);
    var net = Math.round(rate * 365 * (occ / 100) * 0.70);
    var roi = net / currentTotal() * 100;
    $('#yieldRateOut').textContent = fmt.format(rate) + ' ₽ / сутки';
    $('#yieldOccOut').textContent = occ + '% · ' + Math.round(30 * occ / 100) + ' ночей/мес';
    $('#yieldNet').textContent = money(net);
    $('#yieldPct').textContent = pctText(roi) + '% годовых';
    yieldRate.setAttribute('aria-valuetext', fmt.format(rate) + ' рублей за сутки');
    yieldOcc.setAttribute('aria-valuetext', occ + ' процентов, примерно ' + Math.round(365 * occ / 100) + ' ночей в году');
  }
  function updateWhatsApp(checked) {
    var wa = $('#waLink');
    if (!wa) return;
    var text = 'Здравствуйте! Интересует квартира №' + aptN + ' в клубном доме «Домбайский вальс». Подскажите, пожалуйста, подробности.' + (checked ? ' Рассматриваю вариант с ремонтом.' : '');
    wa.href = 'https://wa.me/79094095868?text=' + encodeURIComponent(text);
  }
  function updatePrint(checked) {
    var specs = $('#printSpecs');
    if (!specs) return;
    specs.innerHTML = '<div><span>' + (checked ? 'Цена с ремонтом' : 'Цена') + '</span><strong>' + money(currentTotal()) + '</strong></div>' +
      '<div><span>Отделка</span><strong>Open Space</strong></div>' +
      (checked ? '<div><span>Ремонт (предварительно)</span><strong>' + money(repairCost) + '</strong></div>' : '');
    var pb = $('#printBody');
    if (pb) pb.textContent = body.dataset.lead + (checked ? ' В предварительный расчёт включён ремонт: ' + money(repairCost) + '.' : '') + ' Цена из прайса от 14.12.2026.';
  }
  function updateRenovation() {
    var checked = !!(renoCheck && renoCheck.checked);
    var total = currentTotal();
    if (priceValue) priceValue.textContent = money(total);
    if (priceLabel) priceLabel.textContent = checked ? 'Цена с ремонтом' : 'Цена по прайсу';
    if (renoBadge) renoBadge.hidden = !checked;
    if (renoBreakdown) renoBreakdown.hidden = !checked;
    if (renoCost) renoCost.textContent = money(repairCost);
    if (renoTotal) renoTotal.textContent = money(total);
    if (renoArea) renoArea.textContent = num(area) + ' м²';
    updateYield();
    updateWhatsApp(checked);
    updatePrint(checked);
  }
  if (renoCheck) {
    renoCheck.checked = defaultReno;
    renoCheck.addEventListener('change', updateRenovation);
  }
  if (yieldRate) yieldRate.addEventListener('input', updateYield);
  if (yieldOcc) yieldOcc.addEventListener('input', updateYield);

  // ---------- кнопка «Сохранить PDF-карточку» ----------
  var printBtn = $('#printBtn');
  if (printBtn) printBtn.addEventListener('click', function () {
    document.body.classList.add('printing');
    setTimeout(function () { window.print(); }, 60);
  });
  window.addEventListener('afterprint', function () { document.body.classList.remove('printing'); });

  // ---------- курсор: без сглаживания, как на остальных страницах ----------
  var cur = $('#cursor');
  if (cur && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.documentElement.classList.add('cursor-ready');
    var placeCursor = function (e) {
      if (e.pointerType === 'touch') return;
      cur.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0) translate(-50%,-50%)';
    };
    cur.style.transform = 'translate3d(' + innerWidth / 2 + 'px,' + innerHeight / 2 + 'px,0) translate(-50%,-50%)';
    addEventListener('pointermove', placeCursor, { passive: true });
    $$('a, button, label.reno-check, input[type="range"]').forEach(function (el) {
      el.addEventListener('mouseenter', function () { cur.classList.add('is-link'); });
      el.addEventListener('mouseleave', function () { cur.classList.remove('is-link'); });
    });
  }

  // ---------- меню-шторка ----------
  var menu = $('#menu');
  var menuBtn = $('#menuBtn');
  var menuLabel = $('#menuLabel');
  var preview = $('#preview');
  var pvCap = $('#pvCap'), pvSub = $('#pvSub');
  var menuOpen = false;
  function toggleMenu(force) {
    menuOpen = force !== undefined ? force : !menuOpen;
    document.body.classList.toggle('menu-open', menuOpen);
    menuBtn.setAttribute('aria-expanded', String(menuOpen));
    menuLabel.textContent = menuOpen ? 'Закрыть' : 'Меню';
    if (menuOpen) {
      var a = menu.querySelector('nav a[aria-current="page"]') || menu.querySelector('nav a[data-img]');
      if (a) {
        preview.classList.add('on');
        pvCap.firstChild.textContent = a.dataset.cap;
        pvSub.textContent = a.dataset.sub;
        preview.querySelector('img').src = a.dataset.img;
      }
    } else preview.classList.remove('on');
  }
  if (menu && menuBtn) {
    menuBtn.addEventListener('click', function () { toggleMenu(); });
    menu.querySelector('.veil').addEventListener('click', function () { toggleMenu(false); });
    menu.querySelectorAll('nav a').forEach(function (a) {
      a.addEventListener('mouseenter', function () {
        if (!a.dataset.img) return;
        preview.querySelector('img').src = a.dataset.img;
        pvCap.firstChild.textContent = a.dataset.cap;
        pvSub.textContent = a.dataset.sub;
      });
      a.addEventListener('click', function () { setTimeout(function () { toggleMenu(false); }, 60); });
    });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') toggleMenu(false); });
  }

  // ---------- стартовое состояние ----------
  setView(currentView);
  updateRenovation();
  setBtiCaption();
})();
