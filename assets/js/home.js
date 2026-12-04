/* ==========================================================================
   BĒSIA HAUS · the home page
   site.js calls window.HAUS_HOME(kit) with its own helpers (escaping, cards,
   forms). Everything drawn here comes from the one shared store, so what the
   team changes in the management system (featured event, announcement, home line,
   slides) shows here at once.
   ========================================================================== */
window.HAUS_HOME = function (kit) {
  'use strict';
  var H = window.HAUS, $ = kit.$, $$ = kit.$$, esc = kit.esc, run = kit.run;
  var reduce = kit.reduceMotion.matches;
  function img(name, small) { return H.img(name, small); }
  function arrow(dir) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (dir < 0 ? 'M19 12H5m6-6-6 6 6 6' : 'M5 12h14m-6-6 6 6-6 6') + '"/></svg>'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function cleanName(n) { n = String(n || '').trim(); return /^[a-z0-9-]{1,60}$/i.test(n) ? n : ''; }

  /* ------------------------------------------------------------ hero */
  function drawHero(remount) {
    var sec = $('#hero'); if (!sec) return;
    var site = H.store.site();
    var names = (site.hero || []).map(cleanName).filter(Boolean); if (!names.length) names = H.hero.map(function (h) { return h.img; });
    var caps = names.map(function (n) {
      var known = H.hero.filter(function (h) { return h.img === n; })[0];
      if (known) return known.kicker + ' · ' + known.line;
      var lib = H.library.filter(function (l) { return l.id === n; })[0];
      return lib ? lib.label : '';
    });
    var slides = names.join('|'), changed = sec.getAttribute('data-slides') !== slides || !sec.hasAttribute('data-captions');
    sec.setAttribute('data-slides', slides); sec.setAttribute('data-captions', caps.join('|'));
    if (changed && remount && window.HAUS_CINE) window.HAUS_CINE.mount(sec);
    var line = $('#hero-line'); if (line) line.textContent = String(site.heroLine || '').slice(0, 180) || 'Supper clubs, wellness, music, workshops and private evenings, under one roof.';
  }
  function drawNext() {
    var card = $('#hero-next'); if (!card) return;
    var ev = kit.upcoming().filter(function (e) { return H.isOpen(e) && e.kind !== 'invite' && H.spacesLeft(e) > 0; })[0];
    if (!ev) { card.hidden = true; return; }
    card.hidden = false; card.setAttribute('href', kit.eventUrl(ev));
    card.innerHTML = '<span class="h-next__img"><img src="' + esc(H.eventImg(ev, true)) + '" alt="" width="208" height="260" decoding="async"></span>' +
      '<span class="h-next__body"><span class="label">Next at the house</span><strong>' + esc(ev.title) + '</strong>' +
      '<span class="h-next__when">' + esc(H.fmt.when(ev)) + ' · ' + esc(ev.room) + '</span>' +
      '<span class="h-next__foot">' + kit.pill(ev, true) + '<span class="link-arrow">' + esc(H.cta(ev)) + '</span></span></span>';
  }

  /* ------------------------------------------------------------ marquee */
  function drawMarquee() {
    var el = $('#marquee'); if (!el) return;
    var words = ['Supper clubs', 'Night Salon', 'Sound baths', 'Yoga on the terrace', 'Workshops', 'Listening rooms', 'Makers markets', 'Private hire', 'Bēsia Beauty'];
    var names = words.map(function (w) { return '<span>' + esc(w) + '</span><i></i>'; }).join('');
    el.innerHTML = '<div class="h-marquee__group">' + names + names + '</div><div class="h-marquee__group" aria-hidden="true">' + names + names + '</div>';
  }

  /* ------------------------------------------------------------ this week */
  function card(ev, i) {
    var closed = !!H.availability(ev).closed;
    return '<a class="h-card reveal' + (closed ? ' is-closed' : '') + '" style="--i:' + Math.min(i, 5) + '" href="' + kit.eventUrl(ev) + '" aria-label="' + esc(ev.title) + ', ' + esc(H.fmt.when(ev)) + '">' +
      kit.safePoster(ev, { large: true }) +
      '<span class="h-card__foot">' + kit.pill(ev, true) + '<span class="h-card__price">' + kit.priceLine(ev, false) + '</span></span>' +
      '<span class="h-card__room">' + esc(ev.room) + '</span></a>';
  }
  function drawRail(quiet) {
    var rail = $('#home-rail'); if (!rail) return;
    var list = kit.upcoming().slice(0, 8);
    rail.innerHTML = list.length ? list.map(card).join('') : '<p class="deck">New dates are on their way. Join the list below to hear first.</p>';
    if (quiet) kit.Reveal.settle(rail); else kit.Reveal.scan(rail);
  }
  function initArrows() {
    $$('[data-rail]').forEach(function (nav) {
      var rail = document.getElementById(nav.getAttribute('data-rail')); if (!rail) return;
      nav.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-dir]'); if (!b) return;
        var first = rail.firstElementChild, step = first ? first.getBoundingClientRect().width + 24 : 320;
        rail.scrollBy({ left: Number(b.getAttribute('data-dir')) * step * 2, behavior: reduce ? 'auto' : 'smooth' });
      });
    });
  }

  /* ------------------------------------------------------------ six ways */
  function drawWays() {
    var box = $('#ways'); if (!box) return;
    var cats = H.categories.slice(0, 6);
    box.innerHTML = cats.map(function (c, i) {
      var href = c.id === 'private' ? 'space.html#hire' : 'whats-on.html?cat=' + encodeURIComponent(c.id);
      return '<a class="h-way' + (i === 0 ? ' is-on' : '') + '" href="' + href + '" data-way="' + i + '">' +
        '<img class="h-way__img" src="' + esc(img(c.img)) + '" alt="" loading="lazy" decoding="async">' +
        '<span class="h-way__no">0' + (i + 1) + '</span>' +
        '<span class="h-way__side" aria-hidden="true">' + esc(c.name) + '</span>' +
        '<span class="h-way__open"><h3 class="h-way__name">' + esc(c.name) + '</h3><p class="h-way__line">' + esc(c.line) + '</p>' +
        '<span class="link-arrow">' + (c.id === 'private' ? 'Hire the house' : 'See the dates') + '</span></span></a>';
    }).join('');
    var ways = $$('.h-way', box);
    function open(el) { ways.forEach(function (w) { w.classList.toggle('is-on', w === el); }); }
    box.addEventListener('pointerover', function (e) { var w = e.target.closest('.h-way'); if (w && e.pointerType !== 'touch') open(w); });
    box.addEventListener('focusin', function (e) { var w = e.target.closest('.h-way'); if (w) open(w); });
  }

  /* ------------------------------------------------------------ featured evening */
  var countTimer = 0;
  function drawFeature() {
    var sec = $('#feature'); if (!sec) return;
    var site = H.store.site(), all = kit.upcoming();
    var ev = all.filter(function (e) { return e.id === site.featured; })[0] || all.filter(function (e) { return e.featured; })[0] || all[0];
    if (!ev) { sec.hidden = true; return; }
    sec.hidden = false;
    var name = cleanName(ev.img) || H.catOf(ev.cat).img;
    var bg = sec.querySelector('.band-photo__bg');
    if (sec.getAttribute('data-bg') !== name) { sec.setAttribute('data-bg', name); if (bg) bg.style.backgroundImage = 'url("' + img(name) + '")'; }
    var cap = Number(ev.capacity) || 0, left = H.spacesLeft(ev), taken = Math.max(0, cap - left), pct = cap ? Math.round(taken / cap * 100) : 0;
    var avail = H.availability(ev), closed = !!avail.closed, url = kit.eventUrl(ev);
    $('#feature-copy').innerHTML = '<span class="macron macron--lg"></span><p class="label" style="margin-top:18px">This week at the house · ' + esc(H.catOf(ev.cat).name) + '</p>' +
      '<h2 class="display">' + esc(ev.title) + '</h2><p class="deck">' + esc(ev.line) + '</p>' +
      '<div class="h-count" id="feature-count" aria-label="Time until doors"></div>';
    $('#feature-ticket').innerHTML = '<p class="label">' + esc(H.fmt.relative(ev.start)) + '</p>' +
      '<p class="h-ticket__date">' + esc(H.fmt.full(ev.start)) + ', ' + esc(H.fmt.time(ev.start)) + '</p>' +
      '<p class="h-ticket__where">' + esc(ev.room) + ' · ' + esc(ev.host) + '</p>' +
      '<div class="h-fill" role="img" aria-label="' + pct + ' percent of places taken"><i data-w="' + pct + '"></i></div>' +
      '<p class="h-fill__note">' + (closed ? esc(avail.text) : left === 0 ? 'Every place is taken. Join the waitlist.' : taken + ' of ' + cap + ' places taken') + '</p>' +
      '<ul class="h-tiers">' + ev.tickets.slice(0, 4).map(function (t) {
        return '<li' + (t.soldOut ? ' class="is-out"' : '') + '><span>' + esc(t.name) + '</span><b>' + (t.soldOut ? 'Sold out' : esc(H.fmt.money(Number(t.price) || 0))) + '</b></li>';
      }).join('') + '</ul>' +
      '<a class="btn btn--brass btn--block" href="' + url + '">' + esc(H.cta(ev)) + '</a>';
    setTimeout(function () { var bar = $('#feature-ticket .h-fill i'); if (bar) bar.style.width = bar.getAttribute('data-w') + '%'; }, 60);
    clearInterval(countTimer);
    function tick() {
      var box = $('#feature-count'); if (!box) return;
      var ms = ev.start.getTime() - Date.now();
      if (ms <= 0) { box.innerHTML = '<div><strong>Now</strong><span>Doors are open</span></div>'; return; }
      var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
      box.innerHTML = '<div><strong>' + pad(d) + '</strong><span>' + (d === 1 ? 'Day' : 'Days') + '</span></div><div><strong>' + pad(h) + '</strong><span>' + (h === 1 ? 'Hour' : 'Hours') + '</span></div><div><strong>' + pad(m) + '</strong><span>' + (m === 1 ? 'Minute' : 'Minutes') + '</span></div>';
    }
    tick(); countTimer = setInterval(tick, 30000);
  }

  /* ------------------------------------------------------------ rooms */
  function drawRooms() {
    var stage = $('#rooms-stage'), list = $('#rooms-list'); if (!stage || !list) return;
    var rooms = H.spaces;
    stage.innerHTML = rooms.map(function (s, i) { return '<img' + (i === 0 ? ' class="is-on"' : '') + ' src="' + esc(img(s.img)) + '" alt="' + esc(s.name) + '" loading="lazy" decoding="async">'; }).join('') + '<div class="h-rooms__cap" id="rooms-cap"></div>';
    list.innerHTML = rooms.map(function (s, i) {
      return '<button type="button" class="h-room" role="tab" id="room-tab-' + i + '" aria-selected="' + (i === 0) + '" data-room="' + i + '">' +
        '<span class="h-room__no">0' + (i + 1) + '</span><span class="h-room__name">' + esc(s.name) + '</span>' +
        '<span class="h-room__more"><span><p>' + esc(s.line || s.uses) + '</p><small>Seats ' + Number(s.seated) + ' · stands ' + Number(s.standing) + '</small></span></span></button>';
    }).join('');
    var imgs = $$('img', stage), tabs = $$('.h-room', list), cap = $('#rooms-cap'), at = 0, timer = 0, auto = !reduce;
    function show(i) {
      at = (i + rooms.length) % rooms.length;
      imgs.forEach(function (im, k) { im.classList.toggle('is-on', k === at); });
      tabs.forEach(function (t, k) { t.setAttribute('aria-selected', String(k === at)); });
      cap.innerHTML = '<span>' + esc(rooms[at].name) + '</span><span>' + esc(rooms[at].uses) + '</span>';
    }
    function loop() { clearInterval(timer); if (auto) timer = setInterval(function () { if (!document.hidden) show(at + 1); }, 5200); }
    list.addEventListener('click', function (e) { var t = e.target.closest('.h-room'); if (!t) return; auto = false; clearInterval(timer); show(Number(t.getAttribute('data-room'))); });
    show(0);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) loop(); else clearInterval(timer); }, { threshold: 0.2 }).observe(stage);
    } else loop();
  }

  /* ------------------------------------------------------------ beauty */
  function drawServices() {
    var box = $('#beauty-services'); if (!box) return;
    box.innerHTML = H.beauty.map(function (s) { return '<div class="h-service"><strong>' + esc(s.name) + '</strong><span>From ' + esc(H.fmt.money(s.from)) + '</span></div>'; }).join('');
  }

  /* ------------------------------------------------------------ the app, live in the page */
  function initPhone() {
    var frame = $('#app-frame'); if (!frame) return;
    function load() { if (!frame.getAttribute('src')) frame.setAttribute('src', frame.getAttribute('data-src')); }
    if (!('IntersectionObserver' in window)) { load(); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '300px 0px' });
    io.observe(frame);
  }

  /* ------------------------------------------------------------ newsletter */
  function initNews() {
    var form = $('#news-form'); if (!form) return;
    kit.Forms.wire(form, {
      onSubmit: function (f) {
        var email = f && f.elements && f.elements.email ? f.elements.email.value : '';
        H.store.addSubscriber(email, 'Website');
        return { title: 'You are on the list.', message: 'Thank you. This is a sample, so no email has been sent. Your address now shows in the team management system, under Website, exactly as it will in the real build.' };
      }
    });
  }

  run('home hero', function () { drawHero(false); drawNext(); });
  run('home marquee', drawMarquee);
  run('home rail', function () { drawRail(false); initArrows(); });
  run('home ways', drawWays);
  run('home feature', drawFeature);
  run('home rooms', drawRooms);
  run('home services', drawServices);
  run('home phone', initPhone);
  run('home news', initNews);

  /* A booking made here, in the app or by the team, and anything the team
     changes in the management system, redraws the parts it touches. */
  H.store.on(function (msg) {
    if (msg && msg.what && msg.what.type === 'saved') return;
    run('home refresh', function () {
      if (msg && (msg.key === 'haus.site.v1' || msg.key === 'reset')) drawHero(true);
      drawNext(); drawRail(true); drawFeature();
    });
  });
};
