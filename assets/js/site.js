/* ==========================================================================
   BĒSIA HAUS · website behaviour (demonstration build)
   One file, no frameworks, no network. Reads everything from window.HAUS
   (haus-data.js) and writes bookings, enquiries and requests to HAUS.store.

   Contents
    1. Helpers                  7. Page: Home
    2. Reveal on scroll         8. Page: What's On
    3. Layers (menu, sheet)     9. Page: Event, booking and checkout
    4. Navigation              10. Page: The Space
    5. Cards, rails, sharing   11. Page: Beauty
    6. Forms toolkit           12. Page: Partners
                               13. Start
   Every text that comes from the store or from a visitor goes through esc()
   or textContent before it reaches the page.
   ========================================================================== */
(function () {
  'use strict';

  var H = window.HAUS || null;
  var root = document.documentElement;
  var page = document.body ? document.body.getAttribute('data-page') || '' : '';

  /* ------------------------------------------------------------ 1. Helpers */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  /* Escapes for HTML and, because the house never prints long dashes, turns
     any that arrive from the dashboard into commas. */
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/\s*[\u2013\u2014]\s*/g, ', ')
      .replace(/[&<>"']/g, function (c) { return ESCAPES[c]; });
  }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function ghs(n) { return 'GHS ' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }); }
  function attrSel(name, value) {
    var v = window.CSS && CSS.escape ? CSS.escape(value) : String(value).replace(/["\\\]]/g, '\\$&');
    return '[' + name + '="' + v + '"]';
  }

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function startOfToday() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  /* '2026-12-05' → a local Date at midday, or null if it is not a real day. */
  function parseDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || '');
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
  }
  function fullDate(d) { return H.fmt.full(d) + ' ' + d.getFullYear(); }

  function eventUrl(ev) { return 'event.html?id=' + encodeURIComponent(ev.id); }
  /* Events that have not finished yet, soonest first. Archived ones are
     already left out by HAUS.upcoming(). */
  function upcoming(cat) {
    var now = Date.now();
    return H.upcoming(cat).filter(function (e) { return e.end && e.end.getTime() >= now; });
  }
  /* HAUS.poster() prints titles as HTML (the built-in ones carry <b>). Events
     published from the dashboard are typed by people, so every field is
     escaped first and only the <b> pair is let back through. */
  function safePoster(ev, opts) {
    var copy = {};
    for (var k in ev) copy[k] = ev[k];
    copy.cat = H.catOf(ev.cat).id;
    copy.no = esc(ev.no);
    copy.title = esc(ev.title);
    copy.posterTitle = esc(ev.posterTitle || ev.title).replace(/&lt;(\/?)b&gt;/g, '<$1b>');
    return H.poster(copy, opts);
  }
  function pill(ev, lit) {
    var a = H.availability(ev);
    return '<span class="pill pill--' + esc(a.tone) + (lit ? ' pill--lit' : '') + '">' + esc(a.text) + '</span>';
  }

  var ICON = {
    heart: '<path d="M12 20.5 4.6 13a4.9 4.9 0 0 1 0-7 5 5 0 0 1 7 0l.4.5.4-.5a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z"/>',
    share: '<path d="M12 15V3.5m-4 4 4-4 4 4M5 12v7.5h14V12"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    minus: '<path d="M6 12h12"/>',
    plus: '<path d="M6 12h12M12 6v12"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
  }

  var toastTimer = 0;
  function toast(message) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 3200);
  }

  /* A page initialiser, or one part of it, must never take the rest down. */
  function run(name, fn) {
    try { fn(); } catch (err) { if (window.console) console.error('[haus] ' + name, err); }
  }

  /* --------------------------------------------------- 2. Reveal on scroll
     haus.css hides .reveal until .is-in is added. Three things make sure
     nothing stays hidden:
       · the observer uses threshold 0 (a ratio would never fire on tall
         blocks) and also reveals anything already scrolled past;
       · every batch has a 2.5 second safety timer that reveals whatever is
         left, in view or not;
       · without IntersectionObserver, or with reduced motion, everything is
         revealed at once.
     Blocks force-revealed while still below the fold get .is-late, which
     gives them a short entrance of their own when they are scrolled to. */
  var Reveal = (function () {
    var SAFETY_MS = 2500;
    var io = null, lateIo = null;

    function show(el) { el.classList.add('is-in'); }

    if ('IntersectionObserver' in window && !reduceMotion.matches) {
      try {
        io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting || en.boundingClientRect.bottom < 0) { show(en.target); io.unobserve(en.target); }
          });
        }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
        lateIo = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) { en.target.classList.add('is-entering'); lateIo.unobserve(en.target); }
          });
        }, { threshold: 0 });
      } catch (err) { io = lateIo = null; }
    }

    function force(els) {
      var vh = window.innerHeight || root.clientHeight || 0;
      els.forEach(function (el) {
        if (el.classList.contains('is-in')) return;
        if (io) io.unobserve(el);
        var below = false;
        try { below = el.getBoundingClientRect().top > vh; } catch (err) { below = false; }
        if (below && lateIo && el.classList.contains('reveal')) { el.classList.add('is-late'); lateIo.observe(el); }
        show(el);
      });
    }

    function scan(ctx) {
      var els = $$('.reveal, .rise', ctx).filter(function (el) { return !el.hausSeen && !el.classList.contains('is-in'); });
      if (!els.length) return;
      els.forEach(function (el) { el.hausSeen = true; if (io) io.observe(el); else show(el); });
      if (io) setTimeout(function () { force(els); }, SAFETY_MS);
    }

    /* For content redrawn after a store change: show it without replaying. */
    function settle(ctx) { $$('.reveal, .rise', ctx).forEach(function (el) { el.hausSeen = true; show(el); }); }

    return { scan: scan, settle: settle };
  })();

  /* ------------------------------------------------ 3. Layers (menu, sheet)
     One modal layer at a time. Opening locks page scroll, makes the rest of
     the page inert, traps Tab inside, and Escape closes. Closing hands focus
     back to whatever opened it. */
  var Layer = (function () {
    var current = null;
    var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function focusables(el) {
      return $$(FOCUSABLE, el).filter(function (n) { return !n.closest('[hidden]') && n.getClientRects().length > 0; });
    }
    function lock(on) {
      if (on) {
        root.style.setProperty('--sbw', Math.max(0, window.innerWidth - root.clientWidth) + 'px');
        root.classList.add('is-locked');
      } else {
        root.classList.remove('is-locked');
        root.style.removeProperty('--sbw');
      }
    }
    function open(el, opts) {
      if (current) close(true);
      opts = opts || {};
      var layer = { el: el, opts: opts, opener: document.activeElement, inerted: [] };
      $$('body > *').forEach(function (n) {
        if (n === el || n.contains(el) || n.id === 'toast' || n.inert) return;
        n.inert = true; layer.inerted.push(n);
      });
      current = layer;
      el.hidden = false;
      lock(true);
      /* Two frames, so the closed state is painted before the open one eases in. */
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (current === layer) el.classList.add('is-open'); }); });
      setTimeout(function () {
        if (current !== layer) return;
        var target = (opts.focus && $(opts.focus, el)) || focusables(el)[0] || el;
        try { target.focus({ preventScroll: true }); } catch (err) { /* nothing to focus */ }
      }, 60);
    }
    function close(instant) {
      if (!current) return;
      var layer = current; current = null;
      layer.el.classList.remove('is-open');
      layer.inerted.forEach(function (n) { n.inert = false; });
      lock(false);
      function finish() {
        if (current && current.el === layer.el) return;      /* reopened in the meantime */
        layer.el.hidden = true;
        if (layer.opts.onClosed) layer.opts.onClosed();
      }
      if (instant || reduceMotion.matches) finish(); else setTimeout(finish, layer.opts.closeMs || 320);
      if (layer.opts.onClose) layer.opts.onClose();
      var back = typeof layer.opts.returnTo === 'function' ? layer.opts.returnTo() : (layer.opts.returnTo || layer.opener);
      if (back && back.isConnected && back.focus) { try { back.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
    }
    document.addEventListener('keydown', function (e) {
      if (!current) return;
      if (e.key === 'Escape') {
        if (current.opts.canClose && !current.opts.canClose()) return;
        e.preventDefault(); close(); return;
      }
      if (e.key !== 'Tab') return;
      var items = focusables(current.el);
      if (!items.length) { e.preventDefault(); return; }
      var first = items[0], last = items[items.length - 1], active = document.activeElement;
      var outside = !current.el.contains(active);
      if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus(); }
    });
    return { open: open, close: close, isOpen: function () { return !!current; }, el: function () { return current && current.el; } };
  })();

  /* ---------------------------------------------------------- 4. Navigation */
  function initNav() {
    var openBtn = $('#menu-open'), closeBtn = $('#menu-close'), menu = $('#menu'), wrap = $('.nav-wrap');

    if (openBtn && closeBtn && menu) {
      openBtn.addEventListener('click', function () {
        openBtn.setAttribute('aria-expanded', 'true');
        Layer.open(menu, {
          focus: '#menu-close', returnTo: openBtn,
          onClose: function () { openBtn.setAttribute('aria-expanded', 'false'); }
        });
      });
      closeBtn.addEventListener('click', function () { Layer.close(); });
      /* A link inside the menu may point at this same page (index.html#about). */
      menu.addEventListener('click', function (e) { if (e.target.closest('a')) Layer.close(true); });
      var wide = window.matchMedia('(min-width: 1100px)');
      var onWide = function (e) { if (e.matches && Layer.el() === menu) Layer.close(true); };
      if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
    }

    /* Shrinks a little after 40px; slips away on the way down, returns on the way up. */
    var lastY = window.scrollY || 0, queued = false;
    function onScroll() {
      queued = false;
      var y = Math.max(0, window.scrollY || 0);
      root.classList.toggle('nav-compact', y > 40);
      if (reduceMotion.matches || Layer.isOpen()) { root.classList.remove('nav-hidden'); lastY = y; return; }
      if (Math.abs(y - lastY) < 8) return;
      root.classList.toggle('nav-hidden', y > lastY && y > 320);
      lastY = y;
    }
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
    if (wrap) wrap.addEventListener('focusin', function () { root.classList.remove('nav-hidden'); });
    onScroll();
  }

  /* The page builds some sections after load, which moves anything below
     them. If the address carries an anchor (index.html#about, space.html#hire)
     go to it again once the page has its final height. */
  function settleAnchor() {
    if (!location.hash || location.hash.length < 2) return;
    var target = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (err) { target = null; }
    if (!target) return;
    var go = function () { try { target.scrollIntoView({ behavior: 'instant', block: 'start' }); } catch (err) { target.scrollIntoView(); } };
    requestAnimationFrame(go);
    window.addEventListener('load', function () { setTimeout(go, 0); }, { once: true });
  }

  /* ------------------------------------------------ 5. Cards, rails, sharing */
  function priceLine(ev, withUsd) {
    var p = H.fromPrice(ev);
    if (p === 0) return 'Free entry';
    return 'From ' + esc(H.fmt.money(p)) + (withUsd ? ' <span>· ' + esc(H.fmt.usd(p)) + '</span>' : '');
  }

  /* The compact card used in rails: one link, poster on top. */
  function railCard(ev, i) {
    var closed = !!H.availability(ev).closed;
    return '<a class="card reveal' + (closed ? ' is-closed' : '') + '" style="--i:' + Math.min(i, 5) + '" href="' + eventUrl(ev) + '">' +
      '<div class="card__poster" data-tilt>' + safePoster(ev) + '</div>' +
      '<div class="card__body">' +
        '<h3 class="card__title">' + esc(ev.title) + '</h3>' +
        '<p class="card__meta"><b>' + esc(H.fmt.when(ev)) + '</b><br>' + esc(ev.room) + '</p>' +
        '<div class="card__foot">' + pill(ev) + '<span class="card__price">' + priceLine(ev, false) + '</span></div>' +
      '</div></a>';
  }

  /* The full card on What's On: save and share sit over the poster. */
  function fullCard(ev, i) {
    var closed = !!H.availability(ev).closed, url = eventUrl(ev), cta = H.cta(ev);
    return '<article class="card reveal' + (closed ? ' is-closed' : '') + '" style="--i:' + Math.min(i, 5) + '">' +
      '<div class="card__media">' +
        '<a class="card__poster" href="' + url + '" tabindex="-1" aria-hidden="true" data-tilt>' + safePoster(ev) + '</a>' +
        '<div class="card__actions">' + saveButton(ev) +
          '<button class="iconbtn" type="button" data-share="' + esc(ev.id) + '" aria-label="Share ' + esc(ev.title) + '">' + icon('share') + '</button>' +
        '</div>' +
      '</div>' +
      '<a class="card__body" href="' + url + '">' +
        '<p class="label">' + esc(H.catOf(ev.cat).short) + '</p>' +
        '<h3 class="card__title">' + esc(ev.title) + '</h3>' +
        '<p class="card__meta"><b>' + esc(H.fmt.when(ev)) + '</b><br>' + esc(ev.room) + '<br>' + esc(ev.host) + '</p>' +
        '<div class="card__foot">' + pill(ev) + '</div>' +
        '<p class="card__meta card__price">' + priceLine(ev, true) + '</p>' +
        (closed ? '<span class="card__cta card__cta--off">' + esc(cta) + '</span>' : '<span class="link-arrow card__cta">' + esc(cta) + '</span>') +
      '</a></article>';
  }

  function saveButton(ev, line) {
    var on = H.store.isSaved(ev.id);
    return '<button class="iconbtn' + (line ? ' iconbtn--line' : '') + '" type="button" data-save="' + esc(ev.id) + '" data-title="' + esc(ev.title) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Saved: ' : 'Save ') + esc(ev.title) + '">' + icon('heart') + '</button>';
  }
  function syncSaved() {
    $$('[data-save]').forEach(function (btn) {
      var on = H.store.isSaved(btn.getAttribute('data-save'));
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', (on ? 'Saved: ' : 'Save ') + (btn.getAttribute('data-title') || 'this event'));
    });
  }

  function fillRail(rail, events, quiet) {
    rail.innerHTML = events.map(railCard).join('');
    if (quiet) Reveal.settle(rail); else Reveal.scan(rail);
    if (rail.hausSync) rail.hausSync();
  }

  /* Arrow buttons for a rail (shown on fine pointers; touch simply swipes). */
  function initRailNav() {
    $$('[data-rail-nav]').forEach(function (nav) {
      var rail = document.getElementById(nav.getAttribute('data-rail-nav'));
      var prev = $('[data-dir="-1"]', nav), next = $('[data-dir="1"]', nav);
      if (!rail || !prev || !next) return;
      function sync() {
        var max = rail.scrollWidth - rail.clientWidth - 2;
        prev.disabled = rail.scrollLeft <= 2;
        next.disabled = rail.scrollLeft >= max;
      }
      nav.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-dir]');
        if (!btn) return;
        rail.scrollBy({ left: Number(btn.getAttribute('data-dir')) * Math.max(260, rail.clientWidth * 0.7), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      });
      rail.addEventListener('scroll', sync, { passive: true });
      window.addEventListener('resize', sync);
      rail.hausSync = sync;
      sync();
    });
  }

  /* Posters lean a few degrees toward a fine pointer (4 degrees at most). */
  function initTilt() {
    if (!finePointer.matches || reduceMotion.matches) return;
    var active = null, frame = 0, last = null;
    function reset(el) { el.classList.remove('is-tilting'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); }
    function apply() {
      frame = 0;
      if (!active || !last) return;
      var r = active.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var x = clamp((last.x - r.left) / r.width - 0.5, -0.5, 0.5), y = clamp((last.y - r.top) / r.height - 0.5, -0.5, 0.5);
      active.classList.add('is-tilting');
      active.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg');
      active.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
    }
    document.addEventListener('pointermove', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-tilt]') : null;
      if (active && active !== el) reset(active);
      active = el;
      if (!el) return;
      last = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(apply);
    }, { passive: true });
    root.addEventListener('mouseleave', function () { if (active) { reset(active); active = null; } });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'vh';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (err) { return false; }
  }
  function shareEvent(ev, btn) {
    var url = new URL(eventUrl(ev), location.href).href;
    function copy() {
      copyText(url).then(function (ok) {
        if (btn && btn.isConnected) btn.focus();
        toast(ok ? 'Link copied' : 'Copy the address from your browser to share it');
      });
    }
    if (navigator.share) {
      navigator.share({ title: ev.title, text: ev.line || '', url: url }).catch(function (err) {
        if (!err || err.name !== 'AbortError') copy();         /* the share sheet refused: copy instead */
      });
    } else copy();
  }

  /* Save and share work the same wherever a card appears. */
  function initActions() {
    document.addEventListener('click', function (e) {
      if (!H || !e.target.closest) return;
      var save = e.target.closest('[data-save]');
      if (save) {
        e.preventDefault();
        var on = H.store.toggleSaved(save.getAttribute('data-save'));
        syncSaved();
        toast(on ? 'Saved for later' : 'Removed from saved');
        return;
      }
      var share = e.target.closest('[data-share]');
      if (share) {
        e.preventDefault();
        var ev = H.eventById(share.getAttribute('data-share'));
        if (ev) shareEvent(ev, share);
      }
    });
  }

  /* ------------------------------------------------------- 6. Forms toolkit
     Constraints are declared in the HTML (required, type, min, max,
     minlength, maxlength); the browser's own bubbles are switched off with
     novalidate and these functions show plain messages under each field. */
  var Forms = (function () {
    var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var PHONE = /^(?:0\d{9}|\+233\d{9})$/;                 /* 0XXXXXXXXX or +233XXXXXXXXX */
    var LINK = /^(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:[\/?#]\S*)?$/i;

    function cleanPhone(v) { return String(v || '').replace(/[\s().-]/g, ''); }
    function group(input) { return $$('input' + attrSel('name', input.name), input.form); }

    function controls(form) {
      return $$('input, select, textarea', form).filter(function (el) {
        return !el.disabled && !el.closest('[hidden]') && el.type !== 'hidden' && el.type !== 'submit' && el.type !== 'button';
      });
    }
    function value(form, name) {
      var el = form.elements.namedItem(name);
      if (!el) return '';
      if (el.type === 'checkbox') return el.checked ? 'yes' : '';
      return String(el.value == null ? '' : el.value).trim();     /* a radio group reports its checked value */
    }
    function checked(form, name) {
      return $$('input' + attrSel('name', name) + ':checked', form).map(function (i) { return i.value; });
    }

    function errorEl(input) {
      var id = (input.type === 'radio' ? (input.form.id + '-' + input.name) : input.id) + '-err';
      var el = document.getElementById(id);
      if (!el) {
        el = document.createElement('span');
        el.className = 'field__err'; el.id = id; el.hidden = true;
        (input.closest('.field, .check') || input.parentElement).appendChild(el);
      }
      return el;
    }
    function describe(input, id, on) {
      var ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (t) { return t && t !== id; });
      if (on) ids.push(id);
      if (ids.length) input.setAttribute('aria-describedby', ids.join(' ')); else input.removeAttribute('aria-describedby');
    }
    function setError(input, message) {
      var el = errorEl(input);
      el.textContent = message || '';
      el.hidden = !message;
      (input.type === 'radio' ? group(input) : [input]).forEach(function (i) {
        describe(i, el.id, !!message);
        if (i.type !== 'radio') i.setAttribute('aria-invalid', message ? 'true' : 'false');
      });
    }

    function check(input, extra) {
      if (input.type === 'checkbox') return input.required && !input.checked ? 'Please tick this box to continue.' : '';
      if (input.type === 'radio') {
        var set = group(input);
        var needed = set.some(function (i) { return i.required; }), picked = set.some(function (i) { return i.checked; });
        return needed && !picked ? 'Please choose one.' : '';
      }
      var v = String(input.value || '').trim();
      if (input.type === 'number' && input.validity && input.validity.badInput) return 'Enter a whole number.';
      if (!v) {
        if (!input.required) return '';
        return input.tagName === 'SELECT' ? 'Please choose one.' : input.type === 'date' ? 'Please choose a date.' : 'Please fill this in.';
      }
      if (input.type === 'email' && !EMAIL.test(v)) return 'That email address does not look right. Try name@example.com.';
      if (input.type === 'tel' && !PHONE.test(cleanPhone(v))) return 'Use a Ghana mobile number: 0241234567 or +233241234567.';
      if (input.type === 'url' && !LINK.test(v)) return 'That does not look like a link. Try yourname.com.';
      if (input.type === 'number') {
        var n = Number(v), lo = Number(input.min || 1), hi = Number(input.max || 1000000);
        if (!Number.isInteger(n) || n < lo || n > hi) return 'Enter a whole number from ' + lo + ' to ' + hi + '.';
      }
      if (input.type === 'date') {
        var d = parseDate(v);
        if (!d) return 'Please choose a date.';
        if (d < startOfToday()) return 'That date has passed. Choose today or later.';
      }
      var min = Number(input.getAttribute('minlength') || 0), max = Number(input.getAttribute('maxlength') || 0);
      if (min && v.length < min) return 'A little more, please: at least ' + min + ' characters.';
      if (max && v.length > max) return 'Please keep this under ' + max + ' characters.';
      return extra ? (extra(v, input) || '') : '';
    }

    function validate(form, extras) {
      var first = null, seen = {};
      controls(form).forEach(function (input) {
        if (input.type === 'radio') { if (seen[input.name]) return; seen[input.name] = true; }
        var message = check(input, extras && extras[input.name]);
        setError(input, message);
        if (message && !first) first = input;
      });
      if (first) { try { first.focus(); } catch (err) { /* ignore */ } }
      return !first;
    }

    /* Once a field has shown a message, correct it as the visitor types. */
    function liveFix(form, extras) {
      function onEdit(e) {
        var input = e.target;
        if (!input || !input.name || !input.form) return;
        var el = document.getElementById((input.type === 'radio' ? (form.id + '-' + input.name) : input.id) + '-err');
        if (el && !el.hidden) setError(input, check(input, extras && extras[input.name]));
      }
      form.addEventListener('input', onEdit);
      form.addEventListener('change', onEdit);
    }

    function thanks(form, done) {
      var box = document.createElement('div');
      box.className = 'thanks'; box.tabIndex = -1; box.setAttribute('role', 'status');
      box.innerHTML = '<span class="macron"></span><h3 class="h2"></h3><p class="thanks__ref" hidden></p><p></p>';
      box.children[1].textContent = done.title;
      if (done.ref) { box.children[2].hidden = false; box.children[2].textContent = 'Reference ' + done.ref; }
      box.children[3].textContent = done.message;
      form.replaceWith(box);
      box.focus({ preventScroll: true });
      try { box.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' }); } catch (err) { /* ignore */ }
    }

    /* wire(form, { extras, onSubmit(form) → { title, message, ref } }) */
    function wire(form, opts) {
      if (!form) return;
      form.setAttribute('novalidate', '');
      var button = $('[type="submit"]', form), label = button ? button.textContent : '';
      var busy = false;
      liveFix(form, opts.extras);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (busy || !validate(form, opts.extras)) return;
        /* Locked from the first tap, so a double tap cannot make two records. */
        busy = true;
        if (button) { button.disabled = true; button.textContent = 'Sending'; }
        setTimeout(function () {
          try { thanks(form, opts.onSubmit(form)); }
          catch (err) {
            busy = false;
            if (button) { button.disabled = false; button.textContent = label; }
            toast('That did not send. Please try again.');
            if (window.console) console.error('[haus] form', err);
          }
        }, 650);
      });
    }

    function minToday(form) { $$('input[type="date"]', form).forEach(function (el) { el.min = dayKey(new Date()); }); }

    return { wire: wire, validate: validate, liveFix: liveFix, value: value, checked: checked, check: check, setError: setError, cleanPhone: cleanPhone, minToday: minToday };
  })();

  /* ------------------------------------------------------------ 7. Home */
  function initHome() {
    var MOTIF = { 'programming': 'weave', 'night-salon': 'moon', 'wellness': 'rings', 'table': 'table', 'studio': 'arch', 'private': 'sun' };

    /* Hero: three posters, the first featured event on top. */
    run('home fan', function () {
      var fan = $('#hero-fan'), hero = $('.hero');
      var events = upcoming();
      var picks = events.filter(function (e) { return e.featured; }).concat(events.filter(function (e) { return !e.featured; })).slice(0, 3);
      if (!picks.length) { fan.hidden = true; return; }
      var order = picks.length === 3 ? [picks[1], picks[2], picks[0]] : picks;      /* last child sits in front */
      fan.innerHTML = order.map(function (ev) {
        return '<a class="fan__card" href="' + eventUrl(ev) + '" aria-label="' + esc(ev.title) + ', ' + esc(H.fmt.when(ev)) + '">' + safePoster(ev) + '</a>';
      }).join('');
      if (!finePointer.matches || reduceMotion.matches || !hero) return;
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        fan.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        fan.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      }, { passive: true });
      hero.addEventListener('pointerleave', function () { fan.style.setProperty('--px', '0'); fan.style.setProperty('--py', '0'); });
    });

    /* Hero strip: the soonest event a guest can still book. */
    function drawNext() {
      var strip = $('#hero-next');
      var ev = upcoming().filter(function (e) { return H.isOpen(e) && e.kind !== 'invite' && H.spacesLeft(e) > 0; })[0];
      if (!ev) { strip.hidden = true; return; }
      strip.hidden = false;
      strip.innerHTML = '<p class="label">Next at the house</p>' +
        '<a class="next__title" href="' + eventUrl(ev) + '"><strong>' + esc(ev.title) + '</strong><span>' + esc(H.fmt.when(ev)) + ' · ' + esc(ev.room) + '</span></a>' +
        '<div class="next__end">' + pill(ev, true) + '<a class="link-arrow" href="' + eventUrl(ev) + '">Get tickets</a></div>';
    }
    run('home next', drawNext);

    run('home marquee', function () {
      var names = H.categories.map(function (c) { return '<span>' + esc(c.name) + '</span><span class="macron"></span>'; }).join('');
      /* Two identical halves: the track slides by exactly one half, then repeats. */
      $('#marquee').innerHTML = '<div class="marquee__group">' + names + names + '</div><div class="marquee__group" aria-hidden="true">' + names + names + '</div>';
    });

    function drawRail(quiet) { fillRail($('#home-rail'), upcoming().slice(0, 6), quiet); }
    run('home rail', function () { drawRail(false); });

    run('home experiences', function () {
      var list = $('#exp-index');
      list.innerHTML = H.categories.slice(0, 6).map(function (c, i) {
        var href = c.id === 'private' ? 'space.html#hire' : 'whats-on.html?cat=' + encodeURIComponent(c.id);
        return '<a class="index__row reveal" style="--i:' + Math.min(i, 4) + '" href="' + href + '" data-cat="' + esc(c.id) + '">' +
          '<span class="index__no">0' + (i + 1) + '</span>' +
          '<h3 class="index__name">' + esc(c.name) + '</h3>' +
          '<p class="index__line">' + esc(c.line) + '</p>' +
          '<span class="index__thumb" aria-hidden="true"><span class="poster poster--bare" data-cat="' + esc(c.id) + '">' + H.art(c.id, MOTIF[c.id]) + '</span></span>' +
          '<span class="index__arrow" aria-hidden="true">' + icon('arrow') + '</span>' +
        '</a>';
      }).join('');

      /* Fine pointers: the row's artwork floats beside the cursor. */
      if (!finePointer.matches || reduceMotion.matches) return;
      var float = document.createElement('div');
      float.className = 'index-float'; float.setAttribute('aria-hidden', 'true');
      float.innerHTML = '<div class="poster poster--bare"></div>';
      document.body.appendChild(float);
      var art = float.firstChild, shown = '', on = false, frame = 0;
      var x = 0, y = 0, tx = 0, ty = 0;
      function tick() {
        x += (tx - x) * 0.18; y += (ty - y) * 0.18;
        float.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + clamp((tx - x) * 0.05, -6, 6).toFixed(2) + 'deg)';
        frame = on || Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5 ? requestAnimationFrame(tick) : 0;
      }
      function hide() { on = false; float.classList.remove('is-on'); }
      list.addEventListener('pointermove', function (e) {
        var row = e.target.closest('.index__row');
        if (!row || window.innerWidth < 900) { hide(); return; }
        var cat = row.getAttribute('data-cat');
        if (cat !== shown) { shown = cat; art.setAttribute('data-cat', cat); art.innerHTML = H.art(cat, MOTIF[cat]); }
        tx = Math.min(e.clientX + 30, window.innerWidth - 214);
        ty = clamp(e.clientY - 130, 12, window.innerHeight - 250);
        if (!on) { on = true; x = tx; y = ty; float.classList.add('is-on'); }
        if (!frame) frame = requestAnimationFrame(tick);
      }, { passive: true });
      list.addEventListener('pointerleave', hide);
      window.addEventListener('scroll', hide, { passive: true });
    });

    run('home rooms', function () {
      $('#home-rooms').innerHTML = H.spaces.map(function (s) {
        return '<li><strong>' + esc(s.name) + '</strong><span>' + esc(s.uses) + '</span><small>Seats ' + Number(s.seated) + ' · stands ' + Number(s.standing) + '</small></li>';
      }).join('');
    });

    run('home newsletter', function () {
      Forms.wire($('#news-form'), {
        onSubmit: function () {
          return { title: 'You are on the list.', message: 'Thank you. This is a sample, so nothing has been sent. In the real build the programme reaches you by email, and every message carries an unsubscribe link.' };
        }
      });
    });

    /* A booking made here, in the app or by the team changes what is next. */
    H.store.on(function (msg) {
      if (msg && msg.what && msg.what.type === 'saved') return;
      run('home refresh', function () { drawNext(); drawRail(true); });
    });
  }

  /* -------------------------------------------------------- 8. What's On */
  function initWhatsOn() {
    var strip = $('#date-strip'), chips = $('#cat-chips'), only = $('#only-open'), count = $('#cal-count'), out = $('#cal-results');
    var CATS = H.categories.slice(0, 5);
    var state = { cat: 'all', day: '', open: false };

    var asked = new URLSearchParams(location.search).get('cat');
    if (CATS.some(function (c) { return c.id === asked; })) state.cat = asked;

    function drawStrip() {
      var busy = {};
      upcoming().forEach(function (e) { busy[dayKey(e.start)] = true; });
      var html = '<button class="day day--all" type="button" data-day="" aria-pressed="' + (state.day === '') + '"><span class="day__num">All<br>dates</span></button>';
      for (var i = 0; i < 21; i++) {
        var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
        var key = dayKey(d), has = !!busy[key];
        html += '<button class="day' + (has ? ' has-event' : '') + '" type="button" data-day="' + key + '" aria-pressed="' + (state.day === key) + '"' +
          ' aria-label="' + esc((i === 0 ? 'Today, ' : '') + H.fmt.full(d) + (has ? ', events on' : ', nothing listed')) + '">' +
          '<span class="day__dow">' + (i === 0 ? 'Today' : esc(H.fmt.dayShort(d))) + '</span><span class="day__num">' + d.getDate() + '</span><span class="day__dot"></span></button>';
      }
      strip.innerHTML = html;
    }

    function drawChips() {
      chips.innerHTML = [{ id: 'all', short: 'All', colour: '' }].concat(CATS).map(function (c) {
        return '<button class="chip" type="button" data-cat="' + esc(c.id) + '" aria-pressed="' + (state.cat === c.id) + '">' +
          (c.colour ? '<span class="dot" style="--cat:' + esc(c.colour) + '"></span>' : '') + esc(c.short) + '</button>';
      }).join('');
    }

    function matches() {
      return upcoming(state.cat === 'all' ? null : state.cat).filter(function (e) {
        if (state.day && dayKey(e.start) !== state.day) return false;
        if (state.open && (!H.isOpen(e) || H.spacesLeft(e) === 0)) return false;
        return true;
      });
    }

    /* Weeks run Monday to Sunday. */
    function groups(list) {
      var monday = startOfToday();
      monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7));
      var after = new Date(monday); after.setDate(after.getDate() + 7);
      return [
        ['This week', list.filter(function (e) { return e.start < monday; })],
        ['Next week', list.filter(function (e) { return e.start >= monday && e.start < after; })],
        ['Later', list.filter(function (e) { return e.start >= after; })]
      ].filter(function (g) { return g[1].length; });
    }

    function draw(quiet) {
      var list = matches();
      var day = state.day ? parseDate(state.day) : null;
      count.textContent = plural(list.length, 'event', 'events') +
        (state.cat !== 'all' ? ' · ' + H.catOf(state.cat).short : '') +
        (day ? ' · ' + H.fmt.full(day) : '') +
        (state.open ? ' · available only' : '');

      if (!list.length) {
        out.innerHTML = '<div class="empty reveal"><span class="macron"></span><h2 class="h2">Nothing on that matches.</h2>' +
          '<p>Try another day or another kind of evening, or clear the filters to see the whole programme.</p>' +
          '<button class="btn" type="button" data-clear>Clear filters</button></div>';
      } else {
        out.innerHTML = groups(list).map(function (g) {
          return '<section class="cal__group"><div class="cal__group-head"><h2 class="h3">' + g[0] + '</h2><span>' + plural(g[1].length, 'event', 'events') + '</span></div>' +
            '<div class="cal__grid">' + g[1].map(fullCard).join('') + '</div></section>';
        }).join('');
      }
      if (quiet) Reveal.settle(out); else Reveal.scan(out);

      $$('[data-cat]', chips).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-cat') === state.cat)); });
      $$('[data-day]', strip).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-day') === state.day)); });
      only.setAttribute('aria-pressed', String(state.open));
    }

    function writeUrl() {
      try {
        var url = new URL(location.href);
        if (state.cat === 'all') url.searchParams.delete('cat'); else url.searchParams.set('cat', state.cat);
        history.replaceState(null, '', url.href);
      } catch (err) { /* some file viewers refuse; the filter still works */ }
    }

    strip.addEventListener('click', function (e) {
      var b = e.target.closest('[data-day]');
      if (!b) return;
      state.day = b.getAttribute('data-day');
      draw(false);
    });
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cat]');
      if (!b) return;
      state.cat = b.getAttribute('data-cat');
      writeUrl(); draw(false);
    });
    only.addEventListener('click', function () { state.open = !state.open; draw(false); });
    out.addEventListener('click', function (e) {
      if (!e.target.closest('[data-clear]')) return;
      state.cat = 'all'; state.day = ''; state.open = false;
      writeUrl(); draw(false);
      count.tabIndex = -1; count.focus();
    });

    /* Which control has focus, as a selector that survives a redraw. */
    function focusKey() {
      var el = document.activeElement;
      if (!el || !el.getAttribute) return '';
      if (el.hasAttribute('data-save')) return '#cal-results ' + attrSel('data-save', el.getAttribute('data-save'));
      if (el.hasAttribute('data-share')) return '#cal-results ' + attrSel('data-share', el.getAttribute('data-share'));
      if (el.hasAttribute('data-day')) return '#date-strip ' + attrSel('data-day', el.getAttribute('data-day'));
      if (el.matches('#cal-results a.card__body')) return '#cal-results a.card__body' + attrSel('href', el.getAttribute('href'));
      return '';
    }

    /* Live availability: a ticket bought in the app or a change made in the
       dashboard redraws the list, quietly, keeping the visitor's place. */
    H.store.on(function (msg) {
      if (msg && msg.what && msg.what.type === 'saved') { syncSaved(); return; }
      run('calendar refresh', function () {
        var key = focusKey();
        drawStrip(); draw(true);
        var again = key ? $(key) : null;
        if (again) again.focus({ preventScroll: true });
      });
    });

    drawStrip(); drawChips(); draw(false);
  }

  /* ----------------------------------- 9. Event, booking and checkout */
  var eventMissing = null;        /* kept here so it can be put back after being detached */
  function showMissingEvent() {
    var view = $('#event-view'), more = $('#more-section'), host = $('.ev');
    eventMissing = eventMissing || $('#event-missing');
    if (view) { view.hidden = true; view.innerHTML = ''; }
    if (more) more.hidden = true;
    if (eventMissing) {
      if (!eventMissing.isConnected && host) host.appendChild(eventMissing);
      eventMissing.hidden = false;
    }
    document.title = 'This event is no longer listed · Bēsia Haus';
  }

  function initEvent() {
    var view = $('#event-view'), gone = false;
    eventMissing = $('#event-missing');
    var id = new URLSearchParams(location.search).get('id') || '';
    var ev = id ? H.eventById(id) : null;
    if (!ev || !ev.start || !ev.tickets || !ev.tickets.length || H.store.eventState(ev.id) === 'archived') { showMissingEvent(); return; }

    var cat = H.catOf(ev.cat);
    /* A reservation needs sittings and an invitation needs a code; without
       them the event is sold as ordinary tickets. */
    var kind = ev.kind === 'reservation' && !(ev.slots && ev.slots.length) ? 'ticket'
      : ev.kind === 'invite' && !ev.inviteCode ? 'ticket'
      : (ev.kind || 'ticket');
    var byGuests = kind === 'reservation' || kind === 'rsvp';       /* one line, counted in guests */
    var PER_ORDER = kind === 'invite' ? 2 : 10;
    var ADDON_MAX = 10;
    var LOCK_KEY = 'haus.invite.' + ev.id;

    document.title = ev.title + ' · Bēsia Haus';
    var meta = $('meta[name="description"]');
    if (meta && ev.line) meta.setAttribute('content', ev.line + ' ' + H.fmt.full(ev.start) + ', ' + ev.room + ', Bēsia Haus.');

    /* ---- page ---- */
    view.innerHTML =
      '<a class="link-arrow ev__back" href="whats-on.html">What\'s On</a>' +
      '<div class="ev__grid">' +
        '<div class="ev__poster reveal" id="ev-poster">' + safePoster(ev) + '</div>' +
        '<article class="ev__main">' +
          '<span class="macron reveal"></span>' +
          '<p class="label reveal">' + esc(cat.name) + '</p>' +
          '<h1 class="display reveal" style="--i:1">' + esc(ev.title) + '</h1>' +
          '<p class="deck ev__line reveal" style="--i:2">' + esc(ev.line) + '</p>' +
          '<dl class="facts reveal" style="--i:3">' +
            '<div><dt>Date</dt><dd>' + esc(H.fmt.full(ev.start)) + '</dd></div>' +
            '<div><dt>Time</dt><dd>' + esc(H.fmt.time(ev.start)) + ' to ' + esc(H.fmt.time(ev.end)) + '</dd></div>' +
            '<div><dt>Where</dt><dd>' + esc(ev.room) + '</dd></div>' +
            '<div><dt>Host</dt><dd>' + esc(ev.host) + '</dd></div>' +
          '</dl>' +
          '<div class="avail reveal" style="--i:4">' +
            '<div class="avail__row"><span class="pill" id="ev-pill"></span><span class="avail__count" id="ev-count"></span></div>' +
            '<div class="meter" id="ev-meter" role="img"><span style="width:0%"></span></div>' +
          '</div>' +
          '<div class="btn-row ev__jump reveal" style="--i:5">' +
            '<a class="btn" id="ev-jump" href="#book"></a>' + saveButton(ev, true) +
            '<button class="iconbtn iconbtn--line" type="button" data-share="' + esc(ev.id) + '" aria-label="Share ' + esc(ev.title) + '">' + icon('share') + '</button>' +
          '</div>' +
          '<section class="ev__block reveal"><h2 class="label">About the evening</h2><p class="prose">' + esc(ev.body || ev.line) + '</p></section>' +
          (ev.includes && ev.includes.length ? '<section class="ev__block reveal"><h2 class="label">What\'s included</h2><ul class="ticks">' +
            ev.includes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' : '') +
          (ev.policy ? '<section class="ev__block reveal"><h2 class="label">Good to know</h2><p class="prose">' + esc(ev.policy) + '</p></section>' : '') +
          '<section class="book glass glass--light reveal" id="book" aria-labelledby="book-title"></section>' +
        '</article>' +
      '</div>';
    if (eventMissing) eventMissing.remove();          /* one h1 on the page */
    view.hidden = false;

    var book = $('#book');

    /* ---- the order being built ---- */
    var order = { qty: {}, guests: kind === 'rsvp' ? 1 : 0, slot: '', addons: {}, promo: false, notes: '', unlocked: kind !== 'invite', tries: 0, lockUntil: 0 };
    try {
      var kept = JSON.parse(sessionStorage.getItem(LOCK_KEY) || 'null');
      if (kept) { order.tries = Number(kept.tries) || 0; order.lockUntil = Number(kept.lockUntil) || 0; }
    } catch (err) { /* private mode: the lock lives in memory only */ }

    function ticketById(tid) { return ev.tickets.filter(function (t) { return t.id === tid; })[0] || null; }
    function slotById(sid) { return (ev.slots || []).filter(function (s) { return s.id === sid; })[0] || null; }
    /* Bookings that count against capacity: the same rule haus-data.js uses. */
    function liveBookings() {
      return H.store.bookings().filter(function (b) { return b.eventId === ev.id && !b.sample && b.status !== 'Cancelled'; });
    }
    /* Places left of one ticket type; null when the type has no limit of its own. */
    function typeLeft(t) {
      if (t.soldOut) return 0;
      if (typeof t.left !== 'number') return null;
      var sold = 0;
      liveBookings().forEach(function (b) { (b.lines || []).forEach(function (l) { if (l.id === t.id) sold += Number(l.qty) || 0; }); });
      return Math.max(0, t.left - sold);
    }
    function slotLeft(s) {
      var sold = 0;
      liveBookings().forEach(function (b) { if (b.slot === s.id) (b.lines || []).forEach(function (l) { sold += Number(l.qty) || 0; }); });
      return Math.max(0, Math.min(s.left - sold, H.spacesLeft(ev)));
    }
    function guestBounds() {
      if (kind === 'rsvp') return { min: 1, max: Math.min(6, H.spacesLeft(ev)) };
      var s = slotById(order.slot);
      return s ? { min: 1, max: Math.min(8, slotLeft(s)) } : { min: 0, max: 0 };
    }

    function totals() {
      var lines = [];
      if (byGuests) {
        var t0 = ev.tickets[0];
        if (order.guests > 0 && (kind === 'rsvp' || order.slot)) lines.push({ id: t0.id, name: t0.name, qty: order.guests, price: t0.price, seats: order.guests });
      } else {
        ev.tickets.forEach(function (t) {
          var q = order.qty[t.id] || 0;
          if (q > 0) lines.push({ id: t.id, name: t.name, qty: q, price: t.price, seats: q * (t.seats || 1) });
        });
      }
      var addons = !lines.length ? [] : (ev.addons || []).filter(function (a) { return order.addons[a.id] > 0; })
        .map(function (a) { return { id: a.id, name: a.name, qty: order.addons[a.id], price: a.price }; });
      var sum = function (list) { return list.reduce(function (n, l) { return n + l.qty * l.price; }, 0); };
      var tickets = sum(lines), extras = sum(addons);
      var discount = order.promo ? Math.round(tickets * 0.1) : 0;         /* HAUS10: tickets only */
      return {
        lines: lines, addons: addons, tickets: tickets, extras: extras, discount: discount, total: tickets + extras - discount,
        count: lines.reduce(function (n, l) { return n + l.qty; }, 0), seats: lines.reduce(function (n, l) { return n + l.seats; }, 0)
      };
    }

    /* Can one more of this ticket type be added? If not, say why: `row` is a
       reason that belongs to this type, `all` one that applies to the order. */
    function roomFor(t) {
      var sums = totals(), left = H.spacesLeft(ev), own = typeLeft(t), q = order.qty[t.id] || 0, need = t.seats || 1;
      if (!order.unlocked) return { ok: false };
      if (own !== null && q >= own) return { ok: false, row: q > 0 ? 'Only ' + own + ' of these left.' : '' };
      if (sums.seats + need > left) {
        return left - sums.seats <= 0
          ? { ok: false, all: sums.seats > 0 ? 'That is every place left for this event.' : '' }
          : { ok: false, row: 'This needs ' + plural(need, 'place', 'places') + ' and only ' + (left - sums.seats) + ' remain.' };
      }
      if (sums.count >= PER_ORDER) {
        return { ok: false, all: kind === 'invite' ? 'An invitation covers two places at most.' : 'Ten per order is the limit. For a larger group, write to hello@besia.co.' };
      }
      return { ok: true };
    }

    /* Pull the order back inside what is still available (after someone else
       books, or the team changes something). Returns true if it had to. */
    function normalise() {
      var before = JSON.stringify([order.qty, order.guests, order.slot, order.addons]);
      var left = H.spacesLeft(ev);
      if (byGuests) {
        if (kind === 'reservation' && order.slot) { var s = slotById(order.slot); if (!s || slotLeft(s) < 1) { order.slot = ''; order.guests = 0; } }
        var b = guestBounds();
        order.guests = b.max < b.min ? 0 : clamp(order.guests, b.min, b.max);
      } else {
        ev.tickets.forEach(function (t) {
          var own = typeLeft(t), q = order.qty[t.id] || 0;
          if (own !== null && q > own) order.qty[t.id] = own;
        });
        var guard = 0;
        while (totals().seats > left && guard++ < 200) {
          var last = ev.tickets.slice().reverse().filter(function (t) { return order.qty[t.id] > 0; })[0];
          if (!last) break;
          order.qty[last.id] -= 1;
        }
      }
      if (!totals().lines.length) order.addons = {};
      return before !== JSON.stringify([order.qty, order.guests, order.slot, order.addons]);
    }

    /* ---- availability strip above the copy ---- */
    function drawAvailability() {
      var a = H.availability(ev), left = H.spacesLeft(ev), taken = Math.max(0, ev.capacity - left);
      var pct = ev.capacity ? clamp(Math.round(taken / ev.capacity * 100), 0, 100) : 0;
      var p = $('#ev-pill'), meter = $('#ev-meter'), jump = $('#ev-jump');
      p.className = 'pill pill--' + a.tone;
      p.textContent = a.text;
      $('#ev-count').textContent = taken + ' of ' + ev.capacity + ' places taken';
      meter.setAttribute('data-tone', a.tone);
      meter.setAttribute('aria-label', taken + ' of ' + ev.capacity + ' places taken');
      requestAnimationFrame(function () { if (meter.firstChild) meter.firstChild.style.width = pct + '%'; });
      jump.textContent = H.cta(ev);
      jump.hidden = !!a.closed || builtAs.indexOf('closed') === 0;
      $('#ev-poster').classList.toggle('is-closed', !!a.closed);
    }

    /* ---- booking panel ----
       Three shapes: closed (cancelled or postponed), full (waitlist), open.
       The panel is rebuilt only when its shape changes; otherwise sync()
       updates numbers in place so focus and typed text are never lost. */
    var builtAs = '';
    function shape() {
      var st = H.store.eventState(ev.id);
      if (st === 'cancelled' || st === 'postponed') return 'closed:' + st;
      if (ev.end && ev.end.getTime() < Date.now()) return 'closed:past';
      if (H.spacesLeft(ev) === 0) return 'full:' + (H.store.onWaitlist(ev.id) ? 'on' : 'off');
      return 'open:' + ev.tickets.map(function (t) { return typeLeft(t) === 0 ? 'x' : 'o'; }).join('') +
        ':' + (ev.slots || []).map(function (s) { return slotLeft(s) < 1 ? 'x' : 'o'; }).join('');
    }

    function stepper(key, lineId, name) {
      return '<div class="stepper" role="group" aria-label="' + esc(name) + ', how many">' +
        '<button type="button" data-step="-1" data-key="' + key + '" data-id="' + esc(lineId) + '" aria-label="One fewer: ' + esc(name) + '">' + icon('minus') + '</button>' +
        '<output aria-live="polite">0</output>' +
        '<button type="button" data-step="1" data-key="' + key + '" data-id="' + esc(lineId) + '" aria-label="One more: ' + esc(name) + '">' + icon('plus') + '</button>' +
      '</div>';
    }
    function lineRow(key, item, note, soldOut) {
      var price = item.price === 0 ? '<span>Free</span>' : '<span>' + esc(H.fmt.money(item.price)) + '</span><small>' + esc(H.fmt.usd(item.price)) + '</small>';
      return '<div class="line' + (soldOut ? ' is-out' : '') + '" data-key="' + key + '" data-line="' + esc(item.id) + '">' +
        '<div><p class="line__name">' + esc(item.name) + '</p>' + (note ? '<p class="line__note">' + esc(note) + '</p>' : '') + '<p class="line__price">' + price + '</p></div>' +
        (soldOut ? '<span class="pill pill--stop">Sold out</span>' : stepper(key, item.id, item.name)) +
        '<p class="line__msg" hidden></p></div>';
    }

    function buildClosed(state) {
      var TEXT = {
        cancelled: ['This event has been cancelled', 'Booking is closed. Anyone who had already paid is refunded in full by the team.'],
        postponed: ['This event has been postponed', 'A new date is on its way. Booking is paused until it is announced, and tickets already bought stay valid.'],
        past: ['This event has passed', 'Booking is closed. The calendar has everything that is on next.']
      }[state];
      book.innerHTML = '<div class="book__head"><h2 class="h3" id="book-title" tabindex="-1">' + TEXT[0] + '</h2></div>' +
        '<p class="book__lede">' + TEXT[1] + '</p>' +
        '<div class="book__cta"><a class="btn" href="whats-on.html">See what else is on</a></div>';
    }

    function buildFull(onList) {
      if (onList) {
        book.innerHTML = '<div class="book__head"><h2 class="h3" id="book-title" tabindex="-1">You are on the waitlist</h2><span class="pill pill--ok">Listed</span></div>' +
          '<p class="book__lede">If a place opens, the team messages you and holds it for thirty minutes. There is nothing more to do.</p>' +
          '<div class="book__cta"><a class="btn btn--ghost" href="whats-on.html">Back to What\'s On</a></div>';
        return;
      }
      book.innerHTML = '<div class="book__head"><h2 class="h3" id="book-title" tabindex="-1">This one is full</h2><span class="pill pill--stop">Waitlist open</span></div>' +
        '<p class="book__lede">Join the waitlist and the team messages you the moment a place opens.</p>' +
        '<form class="form book__group" id="wait-form" novalidate>' +
          '<div class="field"><label for="wait-name">Name</label><input class="input" id="wait-name" name="name" type="text" autocomplete="name" maxlength="80" required></div>' +
          '<div class="field"><label for="wait-phone">Mobile</label><input class="input" id="wait-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="024 000 0000" required></div>' +
          '<button class="btn btn--block" type="submit">Join the waitlist</button>' +
        '</form>';
      var form = $('#wait-form'), busy = false;
      Forms.liveFix(form);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (busy || !Forms.validate(form)) return;
        busy = true;
        var btn = $('[type="submit"]', form); btn.disabled = true; btn.textContent = 'Adding you';
        setTimeout(function () {
          /* The store tells every listener, including this page, which then
             rebuilds the panel as "You are on the waitlist". */
          H.store.joinWaitlist(ev.id, { name: Forms.value(form, 'name'), phone: Forms.cleanPhone(Forms.value(form, 'phone')) });
          refresh();
          var title = $('#book-title'); if (title) title.focus();
        }, 500);
      });
    }

    function buildOpen() {
      var TITLE = { ticket: 'Tickets', reservation: 'Reserve a seat', rsvp: 'Reply', invite: 'Your invitation' };
      var LEDE = {
        ticket: 'Guest checkout. No account needed.',
        reservation: 'Choose a sitting, then tell us how many of you there are.',
        rsvp: 'Entry is free. Tell us how many of you are coming.',
        invite: 'This evening is by invitation. Enter your code to reply.'
      };
      var paid = ev.tickets.some(function (t) { return t.price > 0; });
      var h = '<div class="book__head"><h2 class="h3" id="book-title" tabindex="-1">' + TITLE[kind] + '</h2></div><p class="book__lede">' + LEDE[kind] + '</p>' +
        '<p class="book__note" id="bk-alert" data-tone="bad" role="status" hidden></p>';

      if (kind === 'invite') {
        h += '<div class="book__group"><label class="book__legend" for="bk-code">Invitation code</label>' +
          '<div class="inline-form"><input class="input" id="bk-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" aria-describedby="bk-code-msg">' +
          '<button class="btn" type="button" id="bk-code-go">Unlock</button></div>' +
          '<p class="book__note" id="bk-code-msg" aria-live="polite"></p></div>';
      }
      if (kind === 'reservation') {
        h += '<fieldset class="book__group" id="bk-slots"><legend class="book__legend">Choose a sitting</legend><div class="slots">' +
          ev.slots.map(function (s) {
            return '<label class="opt"><input class="vh" type="radio" name="bk-slot" value="' + esc(s.id) + '"><span class="opt__box"><b>' + esc(s.label) + ' · ' + esc(s.time) + '</b><small data-slot="' + esc(s.id) + '"></small></span></label>';
          }).join('') + '</div></fieldset>';
      }

      h += '<div class="book__group" id="bk-lines"><p class="book__legend">' + (byGuests ? 'Guests' : kind === 'invite' ? 'Places' : 'Choose your tickets') + '</p>';
      if (byGuests) h += lineRow('g', ev.tickets[0], ev.tickets[0].note, false);
      else h += ev.tickets.map(function (t) { return lineRow('t', t, t.note, typeLeft(t) === 0); }).join('');
      h += '<p class="book__note" id="bk-limit" data-tone="bad" aria-live="polite" hidden></p></div>';

      if (ev.addons && ev.addons.length) {
        h += '<div class="book__group" id="bk-addons"><p class="book__legend">Add to your evening</p>' +
          ev.addons.map(function (a) { return lineRow('a', a, '', false); }).join('') + '</div>';
      }
      if (kind === 'reservation') {
        h += '<div class="book__group"><label class="book__legend" for="bk-notes">Dietary notes <span class="field__opt">(optional)</span></label>' +
          '<textarea class="input" id="bk-notes" maxlength="300" rows="3" style="min-height:96px;margin-top:10px"></textarea></div>';
      }
      if (paid) {
        h += '<div class="book__group"><label class="book__legend" for="bk-promo">Promo code <span class="field__opt">(optional)</span></label>' +
          '<div class="inline-form"><input class="input" id="bk-promo" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" aria-describedby="bk-promo-msg">' +
          '<button class="btn btn--ghost" type="button" id="bk-promo-go">Apply</button></div>' +
          '<p class="book__note" id="bk-promo-msg" aria-live="polite"></p></div>';
      }
      h += '<div class="sum" id="bk-sum"></div>' +
        '<button class="btn btn--block book__cta" type="button" id="bk-go" disabled>Continue to payment</button>' +
        '<p class="book__fine">Demonstration: no money moves.</p>';
      book.innerHTML = h;

      /* Put back anything already entered before the rebuild. */
      if (order.slot) { var radio = $('input[name="bk-slot"]' + attrSel('value', order.slot), book); if (radio) radio.checked = true; }
      if ($('#bk-notes')) $('#bk-notes').value = order.notes;
      if (order.promo) lockPromo();
      if (kind === 'invite') syncInvite();
    }

    function note(el, text, tone) {
      if (!el) return;
      el.textContent = text || '';
      if (tone) el.setAttribute('data-tone', tone); else el.removeAttribute('data-tone');
      if (el.id === 'bk-alert' || el.id === 'bk-limit') el.hidden = !text;
    }

    function sync() {
      if (builtAs.indexOf('open') !== 0) return;
      var sums = totals(), allReason = '';

      $$('.line[data-line]', book).forEach(function (row) {
        var key = row.getAttribute('data-key'), lid = row.getAttribute('data-line');
        var out = $('output', row), less = $('[data-step="-1"]', row), more = $('[data-step="1"]', row), msg = $('.line__msg', row);
        var q = 0, canLess = false, canMore = false, why = '', off = false, hint = false;
        if (key === 't') {
          var t = ticketById(lid), r = roomFor(t);
          q = order.qty[lid] || 0; canLess = q > 0; canMore = r.ok; why = r.row || '';
          if (r.all) allReason = r.all;
          off = !order.unlocked;
        } else if (key === 'g') {
          var b = guestBounds();
          q = order.guests; canLess = q > b.min; canMore = q < b.max; off = b.max < 1;
          if (kind === 'reservation' && !order.slot) { why = 'Choose a sitting first.'; hint = true; }
          else if (q > 0 && q >= b.max) why = kind === 'rsvp' ? (b.max < 6 ? 'That is every place left for this event.' : 'Six guests per reply is the limit.')
            : (b.max < 8 ? 'That is every place left in this sitting.' : 'Eight guests per booking is the limit. For a larger table, write to hello@besia.co.');
        } else {
          q = order.addons[lid] || 0; off = !sums.lines.length;
          canLess = !off && q > 0; canMore = !off && q < ADDON_MAX;
        }
        if (out) out.textContent = String(q);
        if (less) less.disabled = !canLess;
        if (more) more.disabled = !canMore;
        row.classList.toggle('is-off', off && !row.classList.contains('is-out'));
        if (msg) { msg.textContent = why; msg.hidden = !why; msg.classList.toggle('is-hint', hint); }
      });
      note($('#bk-limit'), allReason, 'bad');

      $$('[data-slot]', book).forEach(function (el) {
        var s = slotById(el.getAttribute('data-slot')), left = s ? slotLeft(s) : 0;
        el.textContent = left < 1 ? 'Full' : left <= 4 ? 'Only ' + left + ' left' : left + ' places left';
        var input = el.closest('.opt').querySelector('input');
        input.disabled = left < 1;
      });

      /* Summary. Every name here comes from the event record, escaped. */
      var sum = $('#bk-sum'), go = $('#bk-go'), html = '';
      if (!sums.lines.length) {
        html = '<p class="sum__empty">' + (!order.unlocked ? 'Enter your invitation code to begin.'
          : kind === 'reservation' && !order.slot ? 'Choose a sitting to begin.'
          : 'Choose at least one to see the total.') + '</p>';
      } else {
        var slot = slotById(order.slot);
        sums.lines.forEach(function (l) {
          html += '<div class="sum__line"><span>' + l.qty + ' × ' + esc(l.name) + (slot ? ' · ' + esc(slot.label) + ' ' + esc(slot.time) : '') + '</span><span>' + esc(H.fmt.money(l.qty * l.price)) + '</span></div>';
        });
        sums.addons.forEach(function (a) {
          html += '<div class="sum__line"><span>' + a.qty + ' × ' + esc(a.name) + '</span><span>' + esc(H.fmt.money(a.qty * a.price)) + '</span></div>';
        });
        if (sums.discount) html += '<div class="sum__line sum__line--off"><span>HAUS10 · 10 percent off tickets</span><span>' + ghs(sums.discount) + ' off</span></div>';
        html += '<div class="sum__total"><span>Total</span><span aria-live="polite">' + (sums.total === 0 ? 'Free' : ghs(sums.total)) +
          (sums.total ? '<small>' + esc(H.fmt.usd(sums.total)) + '</small>' : '') + '</span></div>';
      }
      sum.innerHTML = html;
      go.disabled = !sums.lines.length;
      go.textContent = sums.lines.length && sums.total === 0 ? 'Confirm, free entry' : 'Continue to payment';
    }

    /* Rebuild if the shape changed, then bring the numbers up to date. */
    function refresh() {
      var now = shape();
      if (now !== builtAs) {
        builtAs = now;
        var parts = now.split(':');
        if (parts[0] === 'closed') buildClosed(parts[1]);
        else if (parts[0] === 'full') buildFull(parts[1] === 'on');
        else { normalise(); buildOpen(); }
      }
      drawAvailability();
      sync();
    }

    /* ---- invitation code ---- */
    var lockTimer = 0;
    function keepLock() { try { sessionStorage.setItem(LOCK_KEY, JSON.stringify({ tries: order.tries, lockUntil: order.lockUntil })); } catch (err) { /* ignore */ } }
    function syncInvite() {
      var input = $('#bk-code'), go = $('#bk-code-go'), msg = $('#bk-code-msg');
      if (!input) return;
      clearTimeout(lockTimer);
      if (order.unlocked) {
        input.disabled = true; go.hidden = true; input.value = String(ev.inviteCode).toUpperCase();
        note(msg, 'Code accepted. Choose your places below.', 'good');
        return;
      }
      var wait = Math.ceil((order.lockUntil - Date.now()) / 1000);
      if (wait > 0) {
        input.disabled = true; go.disabled = true;
        note(msg, 'Too many tries. You can try again in ' + plural(wait, 'second', 'seconds') + '.', 'bad');
        lockTimer = setTimeout(syncInvite, 1000);
        return;
      }
      if (order.lockUntil) { order.lockUntil = 0; order.tries = 0; keepLock(); note(msg, 'You can try your code again.', ''); }
      input.disabled = false; go.disabled = false;
    }
    function tryInvite() {
      var input = $('#bk-code'), msg = $('#bk-code-msg');
      if (!input || order.unlocked || order.lockUntil > Date.now()) return;
      var typed = input.value.trim().toUpperCase();
      if (!typed) { note(msg, 'Enter the code from your invitation.', 'bad'); input.focus(); return; }
      if (typed === String(ev.inviteCode).trim().toUpperCase()) {
        order.unlocked = true; order.tries = 0; keepLock();
        syncInvite(); sync();
        var first = $('#bk-lines [data-step="1"]');
        if (first) first.focus();
        return;
      }
      order.tries += 1;
      if (order.tries >= 5) { order.lockUntil = Date.now() + 30000; keepLock(); syncInvite(); return; }
      keepLock();
      note(msg, 'That code does not match. Check your invitation and try again.', 'bad');
      input.focus(); input.select();
    }

    /* ---- promo code: HAUS10, once ---- */
    function lockPromo() {
      var input = $('#bk-promo'), go = $('#bk-promo-go');
      if (!input) return;
      input.value = 'HAUS10'; input.disabled = true; go.disabled = true; go.textContent = 'Applied';
      input.setAttribute('aria-invalid', 'false');
      note($('#bk-promo-msg'), 'HAUS10 applied: 10 percent off tickets.', 'good');
    }
    function tryPromo() {
      var input = $('#bk-promo'), msg = $('#bk-promo-msg');
      if (!input || order.promo) return;
      var typed = input.value.trim().toUpperCase();
      if (!typed) { note(msg, 'Enter a code first.', 'bad'); input.focus(); return; }
      if (typed !== 'HAUS10') {
        input.setAttribute('aria-invalid', 'true');
        note(msg, 'That code is not valid', 'bad');
        input.focus(); input.select();
        return;
      }
      order.promo = true;
      lockPromo(); sync();
    }

    /* ---- panel events (delegated, so they survive a rebuild) ---- */
    book.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.id === 'bk-code-go') { tryInvite(); return; }
      if (btn.id === 'bk-promo-go') { tryPromo(); return; }
      if (btn.id === 'bk-go') { openCheckout(); return; }
      if (!btn.hasAttribute('data-step')) return;

      var key = btn.getAttribute('data-key'), lid = btn.getAttribute('data-id'), dir = Number(btn.getAttribute('data-step'));
      note($('#bk-alert'), '');
      if (key === 't') {
        var t = ticketById(lid);
        if (!t || (dir > 0 && !roomFor(t).ok)) return;
        order.qty[lid] = Math.max(0, (order.qty[lid] || 0) + dir);
      } else if (key === 'g') {
        var b = guestBounds();
        if (b.max < 1) return;
        order.guests = clamp(order.guests + dir, b.min, b.max);
      } else {
        if (!totals().lines.length) return;
        order.addons[lid] = clamp((order.addons[lid] || 0) + dir, 0, ADDON_MAX);
      }
      if (!totals().lines.length) order.addons = {};
      sync();
      /* A stepper that has just reached its limit is disabled and would drop
         focus; hand it to its partner instead. */
      if (btn.disabled) {
        var other = $('button:not([disabled])', btn.parentElement);
        if (other) other.focus();
      }
    });
    book.addEventListener('change', function (e) {
      if (e.target.name !== 'bk-slot') return;
      order.slot = e.target.value;
      var b = guestBounds();
      order.guests = b.max < 1 ? 0 : clamp(order.guests || 2, b.min, b.max);
      note($('#bk-alert'), '');
      sync();
    });
    book.addEventListener('input', function (e) {
      if (e.target.id === 'bk-notes') order.notes = e.target.value;
      if (e.target.id === 'bk-promo') { e.target.removeAttribute('aria-invalid'); note($('#bk-promo-msg'), ''); }
    });
    book.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      if (e.target.id === 'bk-code') { e.preventDefault(); tryInvite(); }
      if (e.target.id === 'bk-promo') { e.preventDefault(); tryPromo(); }
    });

    /* ---- checkout sheet ---- */
    var sheet = null, panel = null, paying = false, bought = false;

    /* Is the order still possible right now? Returns a message if not. */
    function blocker() {
      var sums = totals();
      if (!H.isOpen(ev) || (ev.end && ev.end.getTime() < Date.now())) return 'This event is no longer on sale.';
      if (!sums.lines.length) return 'Nothing is selected.';
      if (sums.seats > H.spacesLeft(ev)) return 'Those places have just gone.';
      if (kind === 'reservation') { var s = slotById(order.slot); if (!s || slotLeft(s) < order.guests) return 'That sitting has just filled.'; }
      if (!byGuests) {
        for (var i = 0; i < ev.tickets.length; i++) {
          var own = typeLeft(ev.tickets[i]);
          if (own !== null && (order.qty[ev.tickets[i].id] || 0) > own) return 'Those tickets have just gone.';
        }
      }
      return '';
    }

    function closeIcon() {
      return '<button class="iconbtn iconbtn--line" type="button" data-sheet-close aria-label="Close">' + icon('close') + '</button>';
    }

    function openCheckout() {
      var stop = blocker();
      if (stop) { normalise(); refresh(); note($('#bk-alert'), stop + ' Please choose again.', 'bad'); return; }
      if (!sheet) {
        sheet = document.createElement('div');
        sheet.className = 'sheet'; sheet.hidden = true;
        sheet.innerHTML = '<div class="sheet__backdrop" data-sheet-close></div><div class="sheet__panel glass glass--light" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1"></div>';
        document.body.appendChild(sheet);
        panel = $('.sheet__panel', sheet);
        sheet.addEventListener('click', function (e) { if (e.target.closest('[data-sheet-close]') && !paying) Layer.close(); });
        sheet.addEventListener('change', function (e) { if (e.target.name === 'pay') syncPay(); });
        sheet.addEventListener('submit', function (e) { if (e.target.id === 'co-form') { e.preventDefault(); pay(e.target); } });
      }
      bought = false;
      drawCheckout();
      Layer.open(sheet, {
        focus: finePointer.matches ? '#co-name' : '#sheet-title', closeMs: 460,
        canClose: function () { return !paying; },
        /* After a purchase the button that opened the sheet is disabled again. */
        returnTo: function () { var go = $('#bk-go'); return bought || !go || go.disabled ? $('#book-title') : go; }
      });
    }

    function drawCheckout() {
      var sums = totals(), free = sums.total === 0, slot = slotById(order.slot);
      var recap = sums.lines.map(function (l) { return l.qty + ' × ' + esc(l.name); })
        .concat(sums.addons.map(function (a) { return a.qty + ' × ' + esc(a.name); })).join(', ');
      panel.innerHTML =
        '<div class="sheet__grab" aria-hidden="true"></div>' +
        '<div class="sheet__head"><h2 class="h3" id="sheet-title" tabindex="-1">Your details</h2>' + closeIcon() + '</div>' +
        '<div class="sheet__recap"><b>' + esc(ev.title) + '</b><span>' + esc(H.fmt.when(ev)) + (slot ? ' · ' + esc(slot.label) + ' ' + esc(slot.time) : '') + ' · ' + esc(ev.room) + '</span><span>' + recap + '</span></div>' +
        '<form class="form" id="co-form" novalidate>' +
          '<div class="sheet__step form">' +
            '<div class="field"><label for="co-name">Full name</label><input class="input" id="co-name" name="name" type="text" autocomplete="name" maxlength="80" required></div>' +
            '<div class="field"><label for="co-phone">Mobile number</label><input class="input" id="co-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="024 000 0000" aria-describedby="co-phone-hint" required>' +
              '<p class="field__hint" id="co-phone-hint">Ghana format: 0241234567 or +233241234567. Your ticket is sent here.</p></div>' +
            '<div class="field"><label for="co-email">Email <span class="field__opt">(optional)</span></label><input class="input" id="co-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120"></div>' +
            '<p class="sheet__fine">This is guest checkout. An account is optional, and you can make one later to keep your tickets together.</p>' +
          '</div>' +
          '<fieldset class="sheet__step field" id="co-pay"' + (free ? ' hidden' : '') + '><legend class="label">How to pay</legend>' +
            '<div class="sheet__pay">' +
              '<label class="opt"><input class="vh" type="radio" name="pay" value="momo" checked><span class="opt__box"><b>Mobile Money</b><small>MTN, Telecel, AT</small></span></label>' +
              '<label class="opt"><input class="vh" type="radio" name="pay" value="card"><span class="opt__box"><b>Card</b><small>Visa, Mastercard</small></span></label>' +
            '</div>' +
            '<div class="sheet__nets" id="co-nets" role="group" aria-label="Mobile money network">' +
              ['MTN MoMo', 'Telecel Cash', 'AT Money'].map(function (n, i) {
                return '<label class="pick"><input class="vh" type="radio" name="network" value="' + n + '"' + (i === 0 ? ' checked' : '') + '><span class="chip">' + n + '</span></label>';
              }).join('') +
            '</div>' +
            '<p class="sheet__fine" id="co-pay-note" style="margin-top:14px"></p>' +
          '</fieldset>' +
          '<div class="sheet__step">' +
            '<button class="btn btn--block" type="submit" id="co-go">' + (free ? 'Confirm, free entry' : 'Pay ' + ghs(sums.total)) + '</button>' +
            '<p class="book__fine">Demonstration: no money moves.</p>' +
          '</div>' +
        '</form>';
      Forms.liveFix($('#co-form'));
      syncPay();
    }
    function syncPay() {
      var form = $('#co-form'); if (!form) return;
      var card = Forms.value(form, 'pay') === 'card';
      $('#co-nets').hidden = card;
      $('#co-pay-note').textContent = card
        ? 'Visa and Mastercard are accepted. You will finish on Paystack\'s secure page.'
        : 'You approve the payment on your phone. You will finish on Paystack\'s secure page.';
    }

    function pay(form) {
      if (paying || !Forms.validate(form)) return;
      var sums = totals(), free = sums.total === 0;
      var guest = {
        name: Forms.value(form, 'name'), phone: Forms.cleanPhone(Forms.value(form, 'phone')), email: Forms.value(form, 'email'),
        pay: free ? 'free' : (Forms.value(form, 'pay') === 'card' ? 'card' : 'momo'),
        network: free || Forms.value(form, 'pay') === 'card' ? '' : Forms.value(form, 'network')
      };
      /* From here the sheet cannot be closed or submitted again until it is done. */
      paying = true;
      $('#co-go').disabled = true;
      panel.innerHTML = '<div class="sheet__busy" role="status"><div class="spinner" aria-hidden="true"></div>' +
        '<h2 class="h3" id="sheet-title" tabindex="-1">' + (free ? 'Confirming your place' : 'Contacting Paystack') + '</h2>' +
        '<p class="sheet__fine">Demonstration: no money moves.</p></div>';
      $('#sheet-title').focus();

      setTimeout(function () {
        var saved = null, stop = '';
        try {
          stop = blocker();             /* someone else may have taken the places meanwhile */
          if (!stop) {
            var slot = slotById(order.slot);
            var booking = {
              eventId: ev.id,
              lines: sums.lines.map(function (l) { return { id: l.id, name: l.name, qty: l.qty, price: l.price }; }),
              addons: sums.addons.map(function (a) { return { id: a.id, name: a.name, qty: a.qty, price: a.price }; }),
              slot: order.slot || null, total: sums.total,
              name: guest.name, phone: guest.phone, email: guest.email, pay: guest.pay,
              source: 'Website', notes: order.notes.trim()
            };
            if (slot) booking.slotLabel = slot.label + ' ' + slot.time;
            if (guest.network) booking.network = guest.network;
            if (sums.discount) { booking.promo = 'HAUS10'; booking.discount = sums.discount; }
            /* Clear the order first: saving tells this page to redraw at once. */
            order.qty = {}; order.addons = {}; order.slot = ''; order.notes = ''; order.promo = false;
            order.guests = kind === 'rsvp' ? 1 : 0;
            builtAs = '';
            saved = H.store.addBooking(booking);
          }
        } catch (err) {
          stop = 'The booking could not be saved.';
          if (window.console) console.error('[haus] booking', err);
        }
        paying = false;
        if (!saved) {
          Layer.close();
          normalise(); refresh();
          note($('#bk-alert'), stop + ' Nothing was charged. Please choose again.', 'bad');
          return;
        }
        bought = true;
        refresh();
        drawTicket(saved, sums);
      }, free ? 900 : 1600);
    }

    function drawTicket(b, sums) {
      var slot = b.slotLabel || '';
      var qr = '';
      try { qr = H.qrSvg(H.qrPayload(b), 180); } catch (err) { qr = ''; }
      var lines = sums.lines.map(function (l) { return l.qty + ' × ' + esc(l.name); })
        .concat(sums.addons.map(function (a) { return a.qty + ' × ' + esc(a.name); })).join('<br>');
      panel.innerHTML =
        '<div class="sheet__grab" aria-hidden="true"></div>' +
        '<div class="sheet__head"><h2 class="h3" id="sheet-title" tabindex="-1">' + (b.pay === 'free' ? 'You are on the list' : 'Payment received') + '</h2>' + closeIcon() + '</div>' +
        '<div class="ticket" data-ground="ink">' +
          '<div class="ticket__top"><div class="ticket__poster">' + safePoster(ev, { bare: true }) + '</div>' +
            '<div><p class="label">' + esc(cat.name) + '</p><h3>' + esc(ev.title) + '</h3><p>' + esc(H.fmt.when(ev)) + (slot ? ' · ' + esc(slot) : '') + ' · ' + esc(ev.room) + '</p></div></div>' +
          '<div class="ticket__body"><dl>' +
            '<div><dt>Guest</dt><dd>' + esc(b.name) + '</dd></div>' +
            '<div><dt>' + (byGuests ? 'Booking' : 'Tickets') + '</dt><dd>' + lines + '</dd></div>' +
            '<div><dt>Paid</dt><dd>' + (b.total === 0 ? 'Free entry' : ghs(b.total) + (b.pay === 'card' ? ' · card' : ' · mobile money')) + '</dd></div>' +
            '<div><dt>Reference</dt><dd class="ticket__ref">' + esc(b.ref) + '</dd></div>' +
          '</dl>' + (qr ? '<div class="ticket__qr">' + qr + '</div>' : '') + '</div>' +
        '</div>' +
        '<p class="done__text">Your ticket is also in My Bookings, and a copy goes to your phone by WhatsApp and email in the real build.</p>' +
        '<div class="done__actions"><a class="btn btn--block" href="app/index.html#/tickets">Open My Bookings</a>' +
        '<a class="btn btn--ghost btn--block" href="whats-on.html">Back to What\'s On</a></div>';
      panel.scrollTop = 0;
      $('#sheet-title').focus();
    }

    /* ---- more at the house ---- */
    function drawMore(quiet) {
      var others = upcoming().filter(function (e) { return e.id !== ev.id; }).slice(0, 3);
      $('#more-section').hidden = !others.length;
      if (others.length) fillRail($('#more-rail'), others, quiet);
    }

    /* ---- live updates: this tab, the app, the dashboard ---- */
    H.store.on(function (msg) {
      if (msg && msg.what && msg.what.type === 'saved') { syncSaved(); return; }
      if (gone) return;
      run('event refresh', function () {
        /* Removed or archived by the team while this page was open. */
        if (!H.eventById(ev.id) || H.store.eventState(ev.id) === 'archived') {
          gone = true;
          if (sheet && Layer.el() === sheet && !paying) Layer.close(true);
          showMissingEvent();
          return;
        }
        var changed = builtAs.indexOf('open') === 0 && normalise();
        refresh();
        if (changed && !paying && !bought) note($('#bk-alert'), 'Availability has just changed, so your selection was adjusted.', 'bad');
        drawMore(true);
      });
    });

    refresh();
    drawMore(false);
    Reveal.scan(view);
  }

  /* ------------------------------------------------------- 10. The Space */
  function initSpace() {
    run('space rooms', function () {
      $('#room-cards').innerHTML = H.spaces.map(function (s, i) {
        return '<article class="room reveal" style="--i:' + Math.min(i, 4) + '">' +
          '<div class="poster poster--bare" data-cat="private">' + H.art('private', s.motif) + '</div>' +
          '<div class="room__body"><p class="label">0' + (i + 1) + '</p><h3 class="h3">' + esc(s.name) + '</h3><p>' + esc(s.uses) + '</p>' +
          '<p class="room__cap"><span><b>' + Number(s.seated) + '</b> seated</span><span><b>' + Number(s.standing) + '</b> standing</span></p></div></article>';
      }).join('');
    });

    run('space form', function () {
      var form = $('#hire-form');
      $('#hire-rooms').innerHTML = H.spaces.map(function (s) {
        return '<label class="pick"><input class="vh" type="checkbox" name="rooms" value="' + esc(s.name) + '"><span class="chip">' + esc(s.name) + '</span></label>';
      }).join('') + '<label class="pick"><input class="vh" type="checkbox" name="rooms" value="The whole house"><span class="chip">The whole house</span></label>';
      Forms.minToday(form);
      Forms.wire(form, {
        extras: {
          date2: function (v) { return v === Forms.value(form, 'date') ? 'Choose a different day from your first choice.' : ''; }
        },
        onSubmit: function () {
          var val = function (n) { return Forms.value(form, n); };
          var first = parseDate(val('date')), second = parseDate(val('date2'));
          var when = [fullDate(first), second ? 'or ' + fullDate(second) : '', form.elements.flexible.checked ? 'dates flexible' : ''].filter(Boolean).join(' · ');
          var saved = H.store.addEnquiry({
            type: 'Private hire', name: val('name'), org: val('org'), email: val('email'), phone: Forms.cleanPhone(val('phone')),
            when: when, guests: Number(val('guests')), budget: val('budget'),
            note: val('eventType') + '. ' + val('note'),
            eventType: val('eventType'), rooms: Forms.checked(form, 'rooms'), tech: Forms.checked(form, 'tech'), catering: val('catering'),
            source: 'Website'
          });
          /* Hire is never confirmed automatically: it starts as a new enquiry. */
          return { title: 'Enquiry sent.', ref: saved.ref, message: 'Thank you. Nothing is confirmed yet. The team reviews every enquiry and replies within two working days.' };
        }
      });
    });
  }

  /* ---------------------------------------------------------- 11. Beauty */
  function initBeauty() {
    function duration(mins) {
      var h = Math.floor(mins / 60), m = mins % 60;
      return (h ? plural(h, 'hour', 'hours') : '') + (h && m ? ' ' : '') + (m ? m + ' minutes' : '');
    }

    run('beauty services', function () {
      $('#svc-grid').innerHTML = H.beauty.map(function (s, i) {
        return '<article class="svc reveal" style="--i:' + Math.min(i, 4) + '"><span class="macron"></span>' +
          '<h3 class="h3">' + esc(s.name) + '</h3><p>' + esc(s.line) + '</p>' +
          (s.consult ? '<span class="pill pill--brass">Consultation first</span>' : '') +
          '<div class="svc__meta"><b>From ' + esc(H.fmt.money(s.from)) + '</b><small>' + esc(H.fmt.usd(s.from)) + ' · ' + esc(duration(s.mins)) + '</small></div>' +
          '<a class="link-arrow" href="#request" data-pick="' + esc(s.id) + '">Request this</a></article>';
      }).join('');
    });

    run('beauty form', function () {
      var form = $('#beauty-form'), select = $('#beauty-service'), date = $('#beauty-date');
      var extras = { fusion: $('#beauty-extra-fusion'), lash: $('#beauty-extra-lash') };
      select.insertAdjacentHTML('beforeend', H.beauty.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join(''));
      Forms.minToday(form);

      function adapt() {
        for (var key in extras) if (extras[key]) extras[key].hidden = select.value !== key;
      }
      select.addEventListener('change', adapt);
      adapt();

      /* "Request this" on a service card chooses it in the form. */
      $('#svc-grid').addEventListener('click', function (e) {
        var link = e.target.closest('[data-pick]');
        if (!link) return;
        select.value = link.getAttribute('data-pick');
        adapt();
        Forms.setError(select, '');
      });

      var rules = {
        date: function (v) { var d = parseDate(v); return d && d.getDay() === 0 ? 'The studio is closed on Sundays' : ''; }
      };
      /* Say so as soon as a Sunday or a past day is picked, not only on send. */
      date.addEventListener('change', function () { if (date.value) Forms.setError(date, Forms.check(date, rules.date)); });

      Forms.wire(form, {
        extras: rules,
        onSubmit: function () {
          var val = function (n) { return Forms.value(form, n); };
          var service = H.beauty.filter(function (s) { return s.id === val('serviceId'); })[0];
          if (!service) throw new Error('unknown service');
          var detail = [];
          if (service.id === 'fusion') detail.push('Hair length: ' + val('hairLength') + '.', 'Extensions before: ' + val('hadExtensions') + '.');
          if (service.id === 'lash' && val('sensitivities')) detail.push('Sensitivities: ' + val('sensitivities') + '.');
          if (val('notes')) detail.push(val('notes'));
          var saved = H.store.addBeautyRequest({
            serviceId: service.id, service: service.name, date: fullDate(parseDate(val('date'))), dateISO: val('date'), time: val('time'),
            name: val('name'), phone: Forms.cleanPhone(val('phone')), notes: detail.join(' '),
            firstTime: val('firstTime') === 'yes', consult: !!service.consult, source: 'Website'
          });
          return { title: 'Request sent.', ref: saved.ref, message: 'Nothing is booked until the team confirms. Specialist services start with a consultation.' };
        }
      });
    });
  }

  /* -------------------------------------------------------- 12. Partners */
  function initPartners() {
    var form = $('#partner-form');
    var blocks = $$('[data-for]', form), label = $('#pf-note-label');
    var IDEA = {
      'Programming proposal': 'Tell us the idea',
      'Brand partnership or sponsorship': 'What would you like to do together?',
      'Vendor application': 'Tell us about your products and your stall',
      'Creative or facilitator application': 'Describe the session'
    };
    function adapt() {
      var type = Forms.value(form, 'type');
      blocks.forEach(function (b) { b.hidden = b.getAttribute('data-for') !== type; });
      label.textContent = IDEA[type] || 'Tell us the idea';
    }
    form.addEventListener('change', function (e) { if (e.target.name === 'type') adapt(); });
    adapt();

    Forms.wire(form, {
      onSubmit: function () {
        var val = function (n) { return Forms.value(form, n); };
        var type = val('type');
        /* Only the block that is showing contributes its answers. */
        var lead = type === 'Programming proposal' ? 'Format: ' + val('format') + '. '
          : type === 'Brand partnership or sponsorship' ? 'Support: ' + val('support') + '. '
          : type === 'Vendor application' ? 'Sells: ' + val('sell') + '. '
          : 'Offers: ' + val('teach') + '. ';
        var guests = type === 'Programming proposal' ? Number(val('audience')) : type === 'Creative or facilitator application' ? Number(val('groupSize')) : 0;
        var saved = H.store.addEnquiry({
          type: type, name: val('name'), org: val('org'), email: val('email'), phone: Forms.cleanPhone(val('phone')),
          link: val('link'), when: val('timing'), guests: guests || 0,
          budget: type === 'Brand partnership or sponsorship' ? val('support') : 'To discuss',
          note: lead + val('note'), source: 'Website'
        });
        return { title: 'Proposal sent.', ref: saved.ref, message: 'Thank you. The team replies within five working days.' };
      }
    });
  }

  /* ------------------------------------------------------------- 13. Start */
  run('navigation', initNav);
  run('rails', initRailNav);
  run('tilt', initTilt);
  run('actions', initActions);

  var PAGES = { 'home': initHome, 'whats-on': initWhatsOn, 'event': initEvent, 'space': initSpace, 'beauty': initBeauty, 'partners': initPartners };
  if (H && PAGES[page]) {
    try { PAGES[page](); }
    catch (err) {
      if (window.console) console.error('[haus] ' + page, err);
      if (page === 'event') showMissingEvent();        /* never a blank page */
    }
  } else if (!H && page === 'event') {
    showMissingEvent();
  }

  run('reveal', function () {
    Reveal.scan(document);
    window.HAUS_SITE_READY = true;      /* tells the inline guard in <head> that reveals are in hand */
  });
  run('anchor', settleAnchor);
})();
