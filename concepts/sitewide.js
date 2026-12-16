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
  var obstacles = '.dn-switch, .os-switch, .pair-dots, .season-dots, .scroll-hint, #dwLeadTab';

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
