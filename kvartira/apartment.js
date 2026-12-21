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
    if (view !== 'bti') { setBtiZoomed(false); hideBtiPreview(); }
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { setView(t.dataset.view); }); });

  // ---------- кнопка «Написать»: меню каналов по наведению и по нажатию ----------
  var contactMenus = [];
  function setContactMenu(st, on, sticky) {
    if (on) contactMenus.forEach(function (o) { if (o !== st && o.open) setContactMenu(o, false, false); });
    st.open = !!on;
    st.sticky = !!(on && sticky);
    st.root.classList.toggle('is-open', st.open);
    st.btn.setAttribute('aria-expanded', String(st.open));
    st.menu.setAttribute('aria-hidden', String(!st.open));
  }
  $$('[data-apt-contact]').forEach(function (root) {
    var btn = $('.apt-contact__toggle', root), menu = $('.apt-contact__menu', root);
    if (!btn || !menu) return;
    var st = { root: root, btn: btn, menu: menu, open: false, sticky: false };
    contactMenus.push(st);
    root.addEventListener('pointerenter', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!st.open) setContactMenu(st, true, false);
    });
    root.addEventListener('pointerleave', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (st.open && !st.sticky) setContactMenu(st, false, false);
    });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      if (st.open && st.sticky) setContactMenu(st, false, false);
      else setContactMenu(st, true, true);
    });
    root.addEventListener('focusout', function (e) {
      if (!st.open || st.sticky) return;
      if (!e.relatedTarget || !root.contains(e.relatedTarget)) setContactMenu(st, false, false);
    });
    menu.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      e.preventDefault(); setContactMenu(st, false, false); btn.focus();
    });
  });
  if (contactMenus.length) {
    document.addEventListener('pointerdown', function (e) {
      contactMenus.forEach(function (st) { if (st.open && !st.root.contains(e.target)) setContactMenu(st, false, false); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') contactMenus.forEach(function (st) { if (st.open) setContactMenu(st, false, false); });
    });
  }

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

  // ---------- план этажа БТИ без мебели: номера, подсказки и изоляция квартиры ----------
  var btiPanel = $('[data-panel="bti"]');
  var btiWrap = $('#btiWrap');
  var btiCanvas = $('#btiCanvas');
  var btiIso = $('#btiIso');
  var btiState = $('#btiState');
  var btiCaption = $('#btiCaption');
  var btiHotspots = $('#btiHotspots');
  var btiPreview = $('#btiPreview');
  var btiReturnBtn = $('#btiReturnBtn');
  var btiHighlight = $('#btiHighlight');
  var btiImg = $('#btiImg');
  var btiIsoImg = $('#btiIsoImg');
  var btiPointerType = 'mouse';
  var btiZoomed = false;
  var btiSelected = aptN;
  var btiPreviewN = null;
  var btiByN = {};
  var btiApts = Array.isArray(window.BTI_APARTMENTS) ? window.BTI_APARTMENTS : [];
  var STATUS = {
    free: { label: 'Свободно' },
    showroom: { label: 'Шоурум с ремонтом' },
    booked: { label: 'Бронь' }
  };
  function btiIsoNote() { var note = btiWrap ? btiWrap.dataset.isoNote : ''; return note ? (' ' + note + '.') : ''; }
  function btiStatus(a) { return STATUS[a.status] || STATUS.free; }
  function btiExtra(a) { return a.extra ? num(a.extra) + ' м²' : '—'; }
  function initBtiHotspots() {
    if (!btiHotspots || !btiApts.length) return;
    btiApts.forEach(function (a) { btiByN[a.n] = a; });
    var floorLabel = body.dataset.floorLabel || 'План этажа';
    var shapes = btiApts.map(function (a) {
      return '<path class="apt-shape" data-n="' + a.n + '" d="' + a.shape + '" fill-rule="evenodd"></path>';
    }).join('');
    var pins = btiApts.map(function (a) {
      var pos = a.pin || [(a.bbox[0] + a.bbox[2]) / 2, (a.bbox[1] + a.bbox[3]) / 2];
      var st = btiStatus(a);
      var label = 'Квартира №' + a.n + ', ' + floorLabel + ', ' + num(a.area) + ' м²' + (a.extra ? ', терраса или балкон ' + num(a.extra) + ' м²' : '') + ', ' + money(a.total) + ', статус: ' + st.label + (a.vis ? ', есть визуализация' : '');
      return '<button class="pin" type="button" data-n="' + a.n + '" style="left:' + pos[0] + '%;top:' + pos[1] + '%;transform:translate(-50%,-50%);" aria-label="' + label + '" aria-pressed="false" aria-describedby="btiPreview"><span class="pin-num">' + a.n + '</span>' + (a.vis ? '<i class="pin-dot" aria-hidden="true"></i>' : '') + '</button>';
    }).join('');
    btiHotspots.innerHTML = '<svg class="plan-shapes" id="btiShapes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + shapes + '</svg>' + pins;
    setBtiSelected(btiSelected);
  }
  function btiAriaLabel() {
    return 'План этажа БТИ без мебели. Наведите на выделенную квартиру №' + btiSelected + ', чтобы увеличить её. Наведите на номер другой квартиры, чтобы увидеть цену и площадь; нажмите, чтобы выбрать её на плане.';
  }
  function setBtiSelected(n) {
    var a = btiByN[n];
    if (!a) return;
    btiSelected = n;
    if (btiWrap) btiWrap.dataset.isoNote = a.note || '';
    $$('#btiHotspots .pin').forEach(function (p) {
      var on = Number(p.dataset.n) === n;
      p.classList.toggle('is-active', on);
      p.setAttribute('aria-pressed', String(on));
    });
    $$('#btiHotspots .apt-shape').forEach(function (s) { s.classList.toggle('is-selected', Number(s.dataset.n) === n); });
    if (btiHighlight) { var hp = btiHighlight.querySelector('path'); if (hp) hp.setAttribute('d', a.shape); }
    if (btiImg) btiImg.alt = (body.dataset.floorLabel || 'План этажа') + ': план БТИ без мебели, квартира №' + n + ' выделена';
    if (btiIsoImg) { btiIsoImg.src = '../../plans/apartments/' + n + '/bti.png'; btiIsoImg.alt = 'Квартира №' + n + ' крупно: план БТИ без мебели'; }
    if (btiWrap) btiWrap.setAttribute('aria-label', btiAriaLabel());
    if (btiState) btiState.textContent = btiZoomed ? 'Квартира №' + n + ' · план БТИ' : 'Весь этаж';
    setBtiCaption();
    if (btiPreview && !btiPreview.hidden && btiPreviewN === n) btiPreview.innerHTML = btiPreviewHTML(a);
  }
  function btiCaptionFor() {
    var fine = hoverFine.matches;
    if (btiZoomed) return 'Квартира №' + btiSelected + ' крупно — план БТИ без мебели.' + btiIsoNote() + ' ' + (fine ? 'Нажмите «Вернуться на этаж» или уберите курсор с плана — вернётся весь этаж.' : 'Нажмите «Вернуться на этаж» или коснитесь плана ещё раз — вернётся весь этаж.');
    var floor = body.dataset.floorLabel || 'План этажа';
    if (fine) return floor + ' · план БТИ без мебели. Наведите на выделенную квартиру №' + btiSelected + ' — она останется одна. Наведите на другой номер — покажу цену и площадь; нажмите, чтобы выбрать её на плане.';
    return floor + ' · план БТИ без мебели. Коснитесь выделенной квартиры №' + btiSelected + ' — она останется одна. Коснитесь другой квартиры или её номера, чтобы выбрать её на плане.';
  }
  function btiTarget(e) { return e.target && e.target.closest ? e.target.closest('.apt-shape, .pin') : null; }
  function setBtiHoverPin(n) {
    if (!btiHotspots) return;
    $$('#btiHotspots .pin.is-hover').forEach(function (p) { if (Number(p.dataset.n) !== n) p.classList.remove('is-hover'); });
    var pin = n ? btiHotspots.querySelector('.pin[data-n="' + n + '"]') : null;
    if (pin) pin.classList.add('is-hover');
  }
  function hideBtiPreview() {
    if (!btiPreview || btiPreview.hidden) { btiPreviewN = null; setBtiHoverPin(null); return; }
    btiPreview.hidden = true;
    btiPreviewN = null;
    setBtiHoverPin(null);
  }
  function positionBtiPreview(x, y) {
    if (!btiPreview || btiPreview.hidden) return;
    var pad = 12, gap = 16, w = btiPreview.offsetWidth, h = btiPreview.offsetHeight;
    var left = x + gap, top = y + gap;
    if (left + w > window.innerWidth - pad) left = x - w - gap;
    if (top + h > window.innerHeight - pad) top = y - h - gap;
    left = Math.max(pad, Math.min(left, window.innerWidth - w - pad));
    top = Math.max(pad, Math.min(top, window.innerHeight - h - pad));
    btiPreview.style.left = Math.round(left) + 'px';
    btiPreview.style.top = Math.round(top) + 'px';
  }
  function btiPreviewHTML(a) {
    var st = btiStatus(a);
    return '<div class="pp-top"><span class="pp-kicker">Квартира</span><span class="pp-num">№' + a.n + '</span></div>' +
      '<div class="pp-floor">' + (body.dataset.floorLabel || 'План этажа') + (a.vis ? ' <span class="lot-flag">визуализация</span>' : '') + '</div>' +
      '<div class="pp-price">' + money(a.total) + '</div>' +
      '<dl class="pp-specs">' +
        '<div><dt>Площадь</dt><dd>' + num(a.area) + ' м²</dd></div>' +
        '<div><dt>Терраса / балкон</dt><dd>' + btiExtra(a) + '</dd></div>' +
        '<div><dt>Цена за м²</dt><dd>' + fmt.format(a.m2) + ' ₽</dd></div>' +
        '<div><dt>Номер БТИ</dt><dd>№' + a.bti + '</dd></div>' +
      '</dl>' +
      '<div class="pp-foot"><span class="lot-status lot-status--' + (a.status || 'free') + '">' + st.label + '</span><span>Open Space</span><span class="pp-hint">' + (a.n === btiSelected ? 'Выбрана' : 'Нажмите, чтобы выбрать') + '</span></div>';
  }
  function showBtiPreview(n, x, y) {
    if (!btiPreview || currentView !== 'bti' || btiZoomed) return;
    var a = btiByN[n];
    if (!a) return;
    if (btiPreviewN !== n) { btiPreview.innerHTML = btiPreviewHTML(a); btiPreviewN = n; }
    btiPreview.hidden = false;
    setBtiHoverPin(n);
    if (x === null || x === undefined || y === null || y === undefined) {
      var pin = btiHotspots ? btiHotspots.querySelector('.pin[data-n="' + n + '"]') : null;
      if (pin) { var r = pin.getBoundingClientRect(); positionBtiPreview(r.left + r.width / 2, r.top + r.height / 4); }
    } else positionBtiPreview(x, y);
  }
  function setBtiZoomed(on) {
    if (!btiWrap || !btiCanvas) return;
    if (currentView !== 'bti') on = false;
    btiZoomed = !!on;
    btiWrap.classList.toggle('is-zoomed', btiZoomed);
    if (btiIso) btiIso.setAttribute('aria-hidden', btiZoomed ? 'false' : 'true');
    if (btiState) btiState.textContent = btiZoomed ? 'Квартира №' + btiSelected + ' · план БТИ' : 'Весь этаж';
    if (btiReturnBtn) btiReturnBtn.hidden = !btiZoomed;
    if (btiZoomed) hideBtiPreview();
    // Клавиатурный фокус на пине после изоляции скрывается вместе с планом —
    // переносим его на сам план, иначе focusout сразу вернул бы этаж обратно.
    if (btiZoomed && btiHotspots && btiHotspots.contains(document.activeElement)) {
      try { btiWrap.focus({ preventScroll: true }); } catch (err) { btiWrap.focus(); }
    }
    if (btiCaption) btiCaption.textContent = btiCaptionFor();
  }
  function setBtiCaption() { if (btiCaption) btiCaption.textContent = btiCaptionFor(); }

  initBtiHotspots();

  if (btiWrap) {
    btiWrap.addEventListener('pointerdown', function (e) { btiPointerType = e.pointerType || 'mouse'; });
    btiWrap.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch' || !hoverFine.matches || currentView !== 'bti' || btiZoomed) return;
      var t = btiTarget(e);
      if (!t) { hideBtiPreview(); return; }
      var n = Number(t.dataset.n);
      if (n === btiSelected) { hideBtiPreview(); setBtiZoomed(true); return; }
      showBtiPreview(n, e.clientX, e.clientY);
    });
    btiWrap.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') hideBtiPreview(); });
    btiWrap.addEventListener('click', function (e) {
      if (currentView !== 'bti') return;
      var t = btiTarget(e);
      if (t) {
        var n = Number(t.dataset.n);
        if (n === btiSelected) {
          if (e.detail === 0 || btiPointerType === 'touch' || !hoverFine.matches) { e.preventDefault(); setBtiZoomed(!btiZoomed); }
          return;
        }
        e.preventDefault();
        setBtiSelected(n);
        hideBtiPreview();
        return;
      }
      if (btiZoomed && (btiPointerType === 'touch' || !hoverFine.matches)) setBtiZoomed(false);
    });
    btiWrap.addEventListener('keydown', function (e) {
      if (currentView !== 'bti') return;
      if (e.key === 'Escape') { setBtiZoomed(false); hideBtiPreview(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target === btiWrap) { e.preventDefault(); setBtiZoomed(!btiZoomed); }
    });
    if (btiHotspots) {
      btiHotspots.addEventListener('focusin', function (e) {
        var pin = e.target.closest ? e.target.closest('.pin') : null;
        if (!pin || currentView !== 'bti' || btiZoomed) return;
        if (pin.matches(':focus-visible')) showBtiPreview(Number(pin.dataset.n), null, null);
      });
      btiHotspots.addEventListener('focusout', function (e) {
        var to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.apt-shape, .pin') : null;
        if (!to) hideBtiPreview();
      });
    }
    if (hoverFine.addEventListener) hoverFine.addEventListener('change', function () { if (currentView === 'bti') { var z = btiZoomed; hideBtiPreview(); setBtiZoomed(z); } });
  }
  if (btiPanel) btiPanel.addEventListener('pointerleave', function (e) { if (e.pointerType === 'touch') return; if (btiZoomed) setBtiZoomed(false); hideBtiPreview(); });
  if (btiPanel) btiPanel.addEventListener('focusout', function (e) { if (!btiPanel.contains(e.relatedTarget)) { if (btiZoomed) setBtiZoomed(false); hideBtiPreview(); } });
  if (btiReturnBtn) btiReturnBtn.addEventListener('click', function (e) { e.preventDefault(); setBtiZoomed(false); hideBtiPreview(); });
  window.addEventListener('scroll', hideBtiPreview, true);
  window.addEventListener('resize', hideBtiPreview);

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
    var text = 'Здравствуйте! Интересует квартира №' + aptN + ' в клубном доме «Домбайский вальс». Подскажите, пожалуйста, подробности.' + (checked ? ' Рассматриваю вариант с ремонтом.' : '');
    $$('a[data-wa-link]').forEach(function (wa) { wa.href = 'https://wa.me/79094095868?text=' + encodeURIComponent(text); });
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
