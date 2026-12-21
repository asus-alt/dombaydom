/* ===== Общая кнопка «Наверх» для внутренних страниц (17.12.2026) ===== */
(function () {
  'use strict';
  if (document.querySelector('.dw-top')) return;
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dw-top';
  btn.setAttribute('aria-label', 'Наверх, к первому блоку');
  btn.title = 'Наверх';
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.appendChild(btn);

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var ticking = false;
  var lead = document.getElementById('dwLead');
  var obstacles = '.dn-switch, .os-switch, .pair-dots, .season-dots, .scroll-hint, #dwLeadTab, .apt3d-controls';

  function isShown(el) {
    if (!el || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function placeButton() {
    var mobile = innerWidth <= 700;
    var base = mobile ? 18 : 26;
    var gap = 12;
    var size = btn.offsetWidth || (mobile ? 46 : 48);
    var right = parseFloat(getComputedStyle(btn).right) || 0;
    var bottom = base;
    var rects = [];
    document.querySelectorAll(obstacles).forEach(function (el) {
      if (isShown(el)) rects.push(el.getBoundingClientRect());
    });
    for (var n = 0; n < 5; n++) {
      var top = innerHeight - bottom - size;
      var left = innerWidth - right - size;
      var moved = false;
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];
        if (r.bottom <= 0 || r.top >= innerHeight) continue;
        if (r.right > left - gap && r.left < innerWidth - right + gap && r.bottom > top - gap && r.top < innerHeight - bottom + gap) {
          bottom = Math.max(bottom, innerHeight - r.top + gap + 1);
          moved = true;
        }
      }
      if (!moved) break;
    }
    btn.style.setProperty('--dw-top-bottom', Math.max(base, Math.round(bottom)) + 'px');
  }

  function update() {
    ticking = false;
    var blocked = document.body.classList.contains('menu-open') ||
      document.documentElement.classList.contains('intro-lock') ||
      (lead && lead.classList.contains('is-open')) ||
      !!document.querySelector('dialog[open]');
    var threshold = Math.max(240, Math.min(innerHeight * 0.6, 640));
    var show = window.scrollY > threshold && !blocked;
    btn.classList.toggle('is-visible', show);
    btn.setAttribute('aria-hidden', show ? 'false' : 'true');
    if (show) placeButton();
  }

  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  btn.addEventListener('click', function () {
    if (window.scrollY <= 1) return;
    var go = function () {
      var wasHash = !!location.hash;
      if (wasHash) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
      var behavior = (reduce && reduce.matches) ? 'auto' : 'smooth';
      window.scrollTo({ top: 0, left: 0, behavior: behavior });
      var target = document.querySelector('#hero h1, main h1, h1');
      if (target) {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.setAttribute('data-dw-top-focus', '');
        target.focus({ preventScroll: true });
      }
    };
    if (reduce && reduce.matches) {
      document.documentElement.style.scrollBehavior = 'auto';
      go();
      setTimeout(function () { document.documentElement.style.scrollBehavior = ''; }, 0);
    } else go();
  });

  addEventListener('scroll', requestUpdate, { passive: true });
  addEventListener('resize', requestUpdate, { passive: true });
  new MutationObserver(requestUpdate).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(requestUpdate).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (lead) new MutationObserver(requestUpdate).observe(lead, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('transitionend', requestUpdate, true);
  document.addEventListener('animationend', requestUpdate, true);
  var cur = document.getElementById('cursor');
  if (cur) {
    btn.addEventListener('pointerenter', function () { cur.classList.add('is-link'); });
    btn.addEventListener('pointerleave', function () { cur.classList.remove('is-link'); });
  }
  update();
})();
/* ===== Кнопка мессенджеров в шапке (21.12.2026) ===== */
(function () {
  'use strict';
  if (document.querySelector('.dw-msg')) return;
  var host = document.querySelector('header .h-right, header .head-right');
  if (!host) return;

  var cta = null;
  for (var i = 0; i < host.children.length; i++) {
    if (/\bbtn\b/.test(host.children[i].className || '')) { cta = host.children[i]; break; }
  }

  var wa = document.querySelector('a[data-wa-link]');
  var tg = document.querySelector('a[data-channel="telegram"]');
  var mail = document.querySelector('a[data-channel="email"]');
  var max = document.querySelector('a[data-channel="max"]');
  var waHref = (wa && wa.getAttribute('href')) || 'https://wa.me/79094095868?text=' + encodeURIComponent('Здравствуйте! Интересует клубный дом «Домбайский вальс». Подскажите, пожалуйста, подробности.');
  var tgHref = (tg && tg.getAttribute('href')) || 'https://t.me/dombayvals';
  var mailHref = (mail && mail.getAttribute('href')) || 'mailto:DombayVals@yandex.ru?subject=' + encodeURIComponent('Клубный дом «Домбайский вальс» — вопрос');
  var maxHref = (max && max.getAttribute('href')) || 'https://max.ru/dombayvals';

  var bubble = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M4.8 5.8h14.4a1.8 1.8 0 0 1 1.8 1.8v8.1a1.8 1.8 0 0 1-1.8 1.8h-8.1l-5.4 3.5v-3.5h-.9a1.8 1.8 0 0 1-1.8-1.8V7.6a1.8 1.8 0 0 1 1.8-1.8Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><circle cx="8.4" cy="11.8" r="1" fill="currentColor"/><circle cx="12" cy="11.8" r="1" fill="currentColor"/><circle cx="15.6" cy="11.8" r="1" fill="currentColor"/></svg>';
  var waIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>';
  var tgIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>';
  var mailIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><rect x="3.2" y="5.3" width="17.6" height="13.4" rx="2.2" stroke="currentColor" stroke-width="1.6"/><path d="m4 7 8 6 8-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var root = document.createElement('div');
  root.className = 'dw-msg';
  root.setAttribute('data-dw-msg', '');
  root.innerHTML =
    '<button class="dw-msg__toggle" id="dwMsgToggle" type="button" aria-label="Написать в мессенджер" aria-expanded="false" aria-controls="dwMsgPanel" title="Написать в мессенджер">' + bubble + '</button>' +
    '<div class="dw-msg__panel" id="dwMsgPanel" role="group" aria-label="Мессенджеры" aria-hidden="true">' +
      '<span class="dw-msg__cap">Написать</span>' +
      '<div class="dw-msg__grid">' +
        '<a class="dw-msg__link" data-channel="whatsapp" data-dw-msg-link href="' + waHref + '" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp — написать"><span class="dw-msg__icon">' + waIcon + '</span><span class="dw-msg__label">WhatsApp</span></a>' +
        '<a class="dw-msg__link" data-channel="telegram" data-dw-msg-link href="' + tgHref + '" target="_blank" rel="noopener noreferrer" aria-label="Telegram — написать"><span class="dw-msg__icon">' + tgIcon + '</span><span class="dw-msg__label">Telegram</span></a>' +
        '<a class="dw-msg__link" data-channel="max" data-dw-msg-link href="' + maxHref + '" target="_blank" rel="noopener noreferrer" aria-label="MAX — написать"><span class="dw-msg__icon"><span class="dw-msg__max" aria-hidden="true"></span></span><span class="dw-msg__label">MAX</span></a>' +
        '<a class="dw-msg__link" data-channel="email" data-dw-msg-link href="' + mailHref + '" aria-label="Почта — написать"><span class="dw-msg__icon">' + mailIcon + '</span><span class="dw-msg__label">Почта</span></a>' +
      '</div>' +
    '</div>';

  if (cta) host.insertBefore(root, cta); else host.appendChild(root);

  var toggle = root.querySelector('.dw-msg__toggle');
  var panel = root.querySelector('.dw-msg__panel');
  var open = false;
  function fitPanel() {
    panel.style.right = '';
    panel.style.setProperty('--dw-arrow-right', '15px');
    if (!open) return;
    var rr = root.getBoundingClientRect();
    var pw = panel.offsetWidth || 244;
    var moveRight = 0;
    if (rr.right - pw < 8) moveRight = 8 - (rr.right - pw);
    else if (rr.right > innerWidth - 8) moveRight = innerWidth - 8 - rr.right;
    if (moveRight) {
      panel.style.right = (-moveRight) + 'px';
      panel.style.setProperty('--dw-arrow-right', (15 + moveRight) + 'px');
    }
  }
  function setOpen(on, returnFocus) {
    open = !!on;
    root.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    if (open) fitPanel();
    if (!open && returnFocus) toggle.focus();
  }
  addEventListener('resize', function () { if (open) fitPanel(); }, { passive: true });
  toggle.addEventListener('click', function (e) {
    e.preventDefault();
    setOpen(!open);
  });
  document.addEventListener('pointerdown', function (e) {
    if (open && !root.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false, true); }
  });
  root.addEventListener('focusout', function (e) {
    if (!open) return;
    if (!e.relatedTarget || !root.contains(e.relatedTarget)) setOpen(false);
  });
  root.querySelectorAll('a[data-dw-msg-link]').forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });

  var cur = document.getElementById('cursor');
  if (cur) {
    root.querySelectorAll('button, a').forEach(function (el) {
      el.addEventListener('mouseenter', function () { cur.classList.add('is-link'); });
      el.addEventListener('mouseleave', function () { cur.classList.remove('is-link'); });
    });
  }
})();