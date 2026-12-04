/* ==========================================================================
   BĒSIA HAUS · the cinematic layer (website)
   Slideshow heroes, the opening film, films that play only on screen, photo
   bands, count ups, a gentle parallax and the team's announcement.
   Nothing here is needed for the page to work: if this file fails, every
   page still reads and books as normal.
   ========================================================================== */
(function () {
  'use strict';
  var H = window.HAUS || null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function img(name, small) { return H ? H.img(name, small) : 'assets/img/haus/' + name + (small ? '-sm' : '') + '.webp'; }
  function safe(fn) { try { fn(); } catch (err) { if (window.console) console.error('[cine]', err); } }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* Image names come from our own markup or the management system; allow only plain names. */
  function cleanName(n) { n = String(n || '').trim(); return /^[a-z0-9-]{1,60}$/i.test(n) ? n : ''; }

  /* ------------------------------------------------------------ slideshow */
  var SLIDE_MS = 6500;
  function mount(sec) {
    if (!sec) return;
    if (sec._cine) { sec._cine.stop(); }
    var names = (sec.getAttribute('data-slides') || '').split('|').map(cleanName).filter(Boolean);
    var caps = (sec.getAttribute('data-captions') || '').split('|');
    $$('.cine__stage, .cine__scrim, .cine__meter', sec).forEach(function (n) { n.parentNode.removeChild(n); });
    if (!names.length) return;
    var small = window.innerWidth < 620;
    var stage = document.createElement('div'); stage.className = 'cine__stage'; stage.setAttribute('aria-hidden', 'true');
    var slides = names.map(function (n, i) {
      var s = document.createElement('div'); s.className = 'cine__slide';
      /* Hero photographs are large only where the screen is; the first is set at once, the rest when needed. */
      var url = img(n, small && !/^hero-/.test(n) ? true : false);
      if (small && /^hero-(table|night|toast|yoga|bar|salon)$/.test(n)) url = url.replace(/\.webp$/, '-md.webp');   /* a lighter copy for phones */
      s.setAttribute('data-bg', url);
      if (i === 0) s.style.backgroundImage = 'url("' + s.getAttribute('data-bg') + '")';
      stage.appendChild(s); return s;
    });
    var scrim = document.createElement('div'); scrim.className = 'cine__scrim'; scrim.setAttribute('aria-hidden', 'true');
    sec.insertBefore(scrim, sec.firstChild); sec.insertBefore(stage, sec.firstChild);

    var meter = null, ticks = [], cap = null, count = null;
    if (names.length > 1 || caps[0]) {
      meter = document.createElement('div'); meter.className = 'cine__meter';
      meter.innerHTML = (names.length > 1 ? '<span class="cine__count" aria-hidden="true"></span><span class="cine__ticks">' + names.map(function (n, i) { return '<button type="button" class="cine__tick" aria-label="Show picture ' + (i + 1) + ' of ' + names.length + '"><i></i></button>'; }).join('') + '</span>' : '') +
        '<span class="cine__cap"></span>' + '<span class="cine__folio" aria-hidden="true">' + folio() + '</span>' + (sec.hasAttribute('data-cue') ? '<span class="cine__cue" aria-hidden="true">Scroll</span>' : '');
      sec.appendChild(meter);
      ticks = $$('.cine__tick', meter); cap = meter.querySelector('.cine__cap'); count = meter.querySelector('.cine__count');
      ticks.forEach(function (t, i) { t.addEventListener('click', function () { go(i, true); }); });
    }
    meter && meter.style.setProperty('--cine-ms', SLIDE_MS + 'ms');

    var at = -1, timer = 0, visible = true, alive = true;
    function load(i) { var s = slides[i]; if (s && !s.style.backgroundImage) s.style.backgroundImage = 'url("' + s.getAttribute('data-bg') + '")'; }
    function go(i, user) {
      if (!alive) return;
      i = (i + slides.length) % slides.length;
      if (i === at) return;
      load(i); load((i + 1) % slides.length);
      slides.forEach(function (s, k) {
        if (k === i) { s.classList.remove('is-off'); s.classList.remove('is-on'); void s.offsetWidth; s.classList.add('is-on'); }
        else if (k === at) { s.classList.remove('is-on'); s.classList.add('is-off'); }
        else { s.classList.remove('is-on'); s.classList.remove('is-off'); }
      });
      ticks.forEach(function (t, k) { t.classList.toggle('is-done', k < i); t.classList.remove('is-on'); if (k === i) { void t.offsetWidth; t.classList.add('is-on'); } });
      if (count) count.textContent = pad(i + 1) + ' / ' + pad(slides.length);
      if (cap) {
        var text = caps[i] || caps[0] || '';
        if (at === -1) cap.textContent = text;
        else { cap.classList.add('is-swap'); setTimeout(function () { cap.textContent = text; cap.classList.remove('is-swap'); }, 480); }
      }
      at = i;
      try { sec.dispatchEvent(new CustomEvent('cine:slide', { detail: { index: i, name: names[i] } })); } catch (err) { /* old browsers: no event */ }
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (reduce || slides.length < 2 || !visible || document.hidden || !alive) return;
      timer = setTimeout(function () { go(at + 1); }, SLIDE_MS);
    }
    go(0);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; schedule(); }, { threshold: 0.05 });
      io.observe(sec);
    }
    function onVis() { schedule(); }
    document.addEventListener('visibilitychange', onVis);
    sec._cine = { go: go, stop: function () { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); } };
  }

  /* ------------------------------------------------------------ films: play only on screen */
  /* The folio: every hero is a magazine cover, so it carries the issue and the address, as Bēsia Beauty's does. */
  function folio() {
    var m = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][new Date().getMonth()];
    return 'The ' + m + ' issue · Cantonments, Accra';
  }
  function initFilms(ctx) {
    var films = $$('video.film', ctx).filter(function (v) { return !v._film; });
    if (!films.length) return;
    films.forEach(function (v) { v._film = true; v.muted = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); });
    if (reduce || !('IntersectionObserver' in window)) return;      /* the poster frame stays */
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) {
          if (!v.getAttribute('src') && v.getAttribute('data-src')) {
            var src = v.getAttribute('data-src');
            if (window.innerWidth < 700) src = src.replace(/(entry-film|founder-arrives|hairclub-mirror)\.mp4$/, '$1-480.mp4');   /* lighter film for phones */
            v.setAttribute('src', src);
          }
          var p = v.play(); if (p && p.catch) p.catch(function () { /* autoplay refused: poster stays */ });
        } else if (!v.paused) { v.pause(); }
      });
    }, { rootMargin: '120px 0px', threshold: 0.15 });
    films.forEach(function (v) { io.observe(v); });
  }

  /* ------------------------------------------------------------ photo bands */
  function initBands(ctx) {
    $$('.band-photo[data-bg]', ctx).forEach(function (sec) {
      if (sec.querySelector('.band-photo__bg')) return;
      var n = cleanName(sec.getAttribute('data-bg')); if (!n) return;
      var bg = document.createElement('div'); bg.className = 'band-photo__bg'; bg.setAttribute('aria-hidden', 'true'); bg.setAttribute('data-parallax', '0.1');
      bg.style.backgroundImage = 'url("' + img(n, window.innerWidth < 620) + '")';
      sec.insertBefore(bg, sec.firstChild);
    });
  }

  /* ------------------------------------------------------------ count ups */
  function initCounts(ctx) {
    var els = $$('[data-count]', ctx).filter(function (e) { return !e._count; });
    if (!els.length) return;
    function run(el) {
      var to = Number(el.getAttribute('data-count')) || 0, pre = el.getAttribute('data-prefix') || '', suf = el.getAttribute('data-suffix') || '';
      function show(n) { el.textContent = pre + Math.round(n).toLocaleString('en-GB') + suf; }
      if (reduce) { show(to); return; }
      var t0 = 0, dur = 1400;
      function step(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / dur); show(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); }
      requestAnimationFrame(step);
    }
    els.forEach(function (e) { e._count = true; });
    if (!('IntersectionObserver' in window)) { els.forEach(run); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); run(e.target); } }); }, { threshold: 0.4 });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ------------------------------------------------------------ parallax */
  var drift = [], ticking = false;
  function initParallax(ctx) {
    if (reduce) return;
    $$('[data-parallax]', ctx).forEach(function (el) { if (drift.indexOf(el) === -1) drift.push(el); });
    if (drift.length && !initParallax.on) {
      initParallax.on = true;
      window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(moveDrift); } }, { passive: true });
      window.addEventListener('resize', function () { if (!ticking) { ticking = true; requestAnimationFrame(moveDrift); } }, { passive: true });
    }
    moveDrift();
  }
  function moveDrift() {
    ticking = false;
    var vh = window.innerHeight;
    for (var i = 0; i < drift.length; i++) {
      var el = drift[i], host = el.classList.contains('band-photo__bg') ? el.parentNode : el;
      var r = host.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) continue;
      var k = Number(el.getAttribute('data-parallax')) || 0.1;
      var mid = r.top + r.height / 2 - vh / 2;
      el.style.transform = 'translate3d(0,' + (-mid * k).toFixed(1) + 'px,0)';
    }
  }

  /* ------------------------------------------------------------ the team's announcement */
  function initAnnounce() {
    if (!H || !H.store || !H.store.site) return;
    var bar = null, closedText = '';
    try { closedText = sessionStorage.getItem('haus.announce.closed') || ''; } catch (err) { closedText = ''; }
    function safeLink(href) { href = String(href || '').trim(); return /^(?!\/\/)[a-z0-9._\-\/]+\.html(\?[a-z0-9=&%._\-]*)?(#[a-z0-9_\-]*)?$/i.test(href) ? href : ''; }
    function draw() {
      var a = H.store.site().announce || {};
      var text = String(a.text || '').trim().slice(0, 140);
      if (!a.on || !text || text === closedText) { if (bar) bar.classList.remove('is-on'); return; }
      if (!bar) {
        bar = document.createElement('div'); bar.className = 'announce'; bar.setAttribute('role', 'status');
        document.body.appendChild(bar);
        bar.addEventListener('click', function (e) {
          if (!e.target.closest('.announce__close')) return;
          closedText = bar.getAttribute('data-text') || ''; try { sessionStorage.setItem('haus.announce.closed', closedText); } catch (err) { /* ignore */ }
          bar.classList.remove('is-on');
        });
        window.addEventListener('scroll', function () { bar.classList.toggle('is-away', window.scrollY > Math.max(260, window.innerHeight * 0.5)); }, { passive: true });
      }
      var link = safeLink(a.link);
      bar.setAttribute('data-text', text);
      bar.innerHTML = '<span class="announce__dot" aria-hidden="true"></span>' +
        (link ? '<a class="announce__text" href="' + esc(link) + '">' + esc(text) + '</a>' : '<span class="announce__text">' + esc(text) + '</span>') +
        '<button type="button" class="announce__close" aria-label="Close this notice"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>';
      setTimeout(function () { if (!root.classList.contains('intro-on')) bar.classList.add('is-on'); }, 900);
    }
    draw();
    H.store.on(function (msg) { if (msg && (msg.key === 'haus.site.v1' || msg.key === 'reset')) { closedText = ''; draw(); } });
    document.addEventListener('haus:intro-done', function () { if (bar && bar.getAttribute('data-text') !== closedText) bar.classList.add('is-on'); });
  }

  /* ------------------------------------------------------------ the opening film (home page only) */
  function initIntro() {
    var el = document.getElementById('intro');
    if (!el) return;
    function done() {
      root.classList.remove('intro-on');
      try { document.dispatchEvent(new CustomEvent('haus:intro-done')); } catch (err) { /* ignore */ }
    }
    if (!root.classList.contains('intro-on')) { if (el.parentNode) el.parentNode.removeChild(el); return; }
    var video = el.querySelector('video'), total = 5200, over = false, t1 = 0, t2 = 0;
    el.style.setProperty('--intro-ms', total + 'ms');
    try { sessionStorage.setItem('haus.intro.seen', '1'); } catch (err) { /* ignore */ }
    function leave() {
      if (over) return; over = true; clearTimeout(t1); clearTimeout(t2);
      el.classList.add('is-out');
      root.classList.remove('intro-on');           /* the hero starts to settle as the curtain lifts */
      root.style.overflow = '';
      try { document.dispatchEvent(new CustomEvent('haus:intro-done')); } catch (err) { /* ignore */ }
      setTimeout(function () { if (video) { try { video.pause(); } catch (err) { /* ignore */ } } if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
    }
    if (video) { video.muted = true; try { video.playbackRate = 1.5; } catch (err) { /* ignore */ } var p = video.play(); if (p && p.catch) p.catch(function () { /* the poster stays */ }); }
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-play'); }); });
    t1 = setTimeout(leave, total);
    t2 = setTimeout(function () { if (!over) done(); }, total + 4000);       /* belt and braces: never leave the page locked */
    var skip = el.querySelector('.intro__skip'); if (skip) skip.addEventListener('click', leave);
    document.addEventListener('keydown', function onKey(e) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { document.removeEventListener('keydown', onKey); leave(); } });
    el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('.intro__text')) leave(); });
  }

  function scan(ctx) {
    safe(function () { $$('.cine[data-slides]', ctx).forEach(function (s) { if (!s._cine) mount(s); }); });
    safe(function () { initBands(ctx); });
    safe(function () { initFilms(ctx); });
    safe(function () { initCounts(ctx); });
    safe(function () { initParallax(ctx); });
  }
  window.HAUS_CINE = { mount: mount, scan: scan, img: img };

  function boot() { safe(initIntro); scan(document); safe(initAnnounce); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
