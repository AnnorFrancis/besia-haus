/* ==========================================================================
   BĒSIA HAUS · the app (demonstration build)
   One small hash router, one sheet, one store. Every booking goes through
   HAUS.store, the same store the website and the team management system read, so
   what a guest does here shows up there at once.
   ========================================================================== */
(function () {
  'use strict';
  var H = window.HAUS, S = H.store, F = H.fmt;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var app = $('#app'), view = $('#view'), tabsEl = $('#tabs'), overlay = $('#overlay'), device = $('#device');

  /* Anything a person typed, or that came from the store, is escaped before it touches the page. */
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 80); }
  function phoneOk(v) { return /^(?:\+233|0)\d{9}$/.test(String(v).replace(/[\s-]/g, '')); }
  function emailOk(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  var IC = {
    home: '<path d="M5 21V11a7 7 0 0 1 14 0v10"/><path d="M3 21h18"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    ticket: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/>',
    spark: '<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    share: '<path d="M12 15V4M8 7.5 12 4l4 3.5"/><path d="M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6"/>',
    back: '<path d="M15 5 8 12l7 7"/>', chev: '<path d="m9 5 7 7-7 7"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.5A6 6 0 0 1 21 20"/>'
  };
  function ic(n, cls) { return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; }

  /* ------------------------------------------------------------ profile */
  var DEFAULT_NOTIF = { reminders: true, waitlist: true, news: false, push: true, whatsapp: true, email: true };
  function profile() { var p = S.profile(); if (p && !p.notif) p.notif = Object.assign({}, DEFAULT_NOTIF); return p; }
  function isGuest() { try { return sessionStorage.getItem('haus.guest') === '1'; } catch (e) { return false; } }
  function setGuest(on) { try { on ? sessionStorage.setItem('haus.guest', '1') : sessionStorage.removeItem('haus.guest'); } catch (e) { /* ignore */ } }
  function firstName() { var p = profile(); return p && p.name ? p.name.split(' ')[0] : ''; }
  function initials(n) { return clean(n, 60).split(' ').slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || 'BH'; }

  /* ------------------------------------------------------------ inbox + banner */
  var INBOX = 'haus.inbox.v1';
  function inbox() { return lsGet(INBOX, [{ t: Date.now() - 3600000, title: 'Welcome to the house', body: 'This is where ticket confirmations, reminders and waitlist news arrive.', route: 'home', read: true }]); }
  function unread() { return inbox().filter(function (m) { return !m.read; }).length; }
  var bannerTimer = null;
  function notify(title, body, route) {
    var list = inbox(); list.unshift({ t: Date.now(), title: title, body: body, route: route || 'inbox', read: false }); lsSet(INBOX, list.slice(0, 30));
    showBanner(title, body, route);
  }
  /* The banner alone: used for the app's own news and for a message the
     team sends from the management system, which the shared store has already saved. */
  function showBanner(title, body, route) {
    var old = $('.banner', overlay); if (old) old.remove();
    var b = document.createElement('button'); b.className = 'banner'; b.type = 'button'; b.setAttribute('data-go', route || 'inbox');
    b.innerHTML = '<i>BH</i><div><h3><span>Bēsia Haus</span><small>now</small></h3><p>' + esc(title) + ' · ' + esc(body) + '</p></div>';
    overlay.appendChild(b); requestAnimationFrame(function () { requestAnimationFrame(function () { b.classList.add('is-open'); }); });
    clearTimeout(bannerTimer); bannerTimer = setTimeout(function () { b.classList.remove('is-open'); setTimeout(function () { b.remove(); }, 700); }, 5200);
    paintTabs();
  }
  var toastTimer = null;
  function toast(text) { var t = $('#toast'); t.textContent = text; t.classList.add('is-open'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('is-open'); }, 2600); }

  /* ------------------------------------------------------------ small pieces */
  function tone(ev) { var a = H.availability(ev); return '<span class="tone tone--' + a.tone + '">' + esc(a.text) + '</span>'; }
  function priceLine(ev) { var p = H.fromPrice(ev); return p === 0 ? 'Free' : 'From ' + F.money(p); }
  function saveBtn(ev, cls) { var on = S.isSaved(ev.id); return '<button class="round ' + (cls || '') + (on ? ' is-on' : '') + '" data-act="save" data-id="' + ev.id + '" aria-pressed="' + on + '" aria-label="Save ' + esc(ev.title) + '">' + ic('heart') + '</button>'; }
  function eventRow(ev, waiting) {
    return '<button class="erow" data-go="event/' + ev.id + '">' + H.poster(ev, { bare: true }) +
      '<span><h3>' + esc(ev.title) + '</h3><p>' + F.when(ev) + ' · ' + esc(ev.room) + '</p>' + (waiting ? '<span class="pill pill--brass">You are in line</span>' : tone(ev)) + '</span>' +
      '<span class="price">' + priceLine(ev) + '</span></button>';
  }
  function myUpcoming() { return S.myBookings().filter(function (b) { var ev = H.eventById(b.eventId); return ev && ev.end > new Date() && b.status === 'Paid'; }); }
  function bookingPill(b) {
    var ev = H.eventById(b.eventId), st = ev ? S.eventState(ev.id) : 'published';
    if (b.status === 'Refunded') return '<span class="pill pill--stop">Refunded</span>';
    if (b.status === 'Cancelled') return '<span class="pill pill--stop">Cancelled</span>';
    if (st === 'cancelled') return '<span class="pill pill--stop">Event cancelled</span>';
    if (st === 'postponed') return '<span class="pill pill--warn">Postponed</span>';
    if (b.checkedIn) return '<span class="pill pill--brass">Checked in</span>';
    if (b.request) return '<span class="pill pill--warn">Change requested</span>';
    return '<span class="pill pill--ok">Confirmed</span>';
  }
  function countOf(b) { return b.lines.reduce(function (n, l) { return n + l.qty; }, 0); }
  function linesText(b) { return b.lines.map(function (l) { return l.qty + ' × ' + l.name; }).join(', '); }

  /* ============================================================ SCREENS */
  var screens = {};

  screens.welcome = function () {
    var feat = H.upcoming().slice(0, 3);
    return '<div class="welcome"><div class="welcome__glow"><i></i><i></i><i></i></div>' +
      '<div class="welcome__fan">' + feat.map(function (e) { return H.poster(e); }).join('') + '</div>' +
      '<span class="label" style="color:var(--brass-lit);position:relative">A social house · Cantonments, Accra</span>' +
      '<h1 class="mast rise" style="margin-top:14px">' + 'BĒSIA'.split('').map(function (c, i) { return '<span style="--i:' + i + '">' + c + '</span>'; }).join('') + '<br>' +
      'HAUS'.split('').map(function (c, i) { return '<span class="b" style="--i:' + (i + 5) + '">' + c + '</span>'; }).join('') + '</h1>' +
      '<p style="margin-top:14px;color:#D8D1C2">Your key to the house: tickets, tables, classes and appointments in one place.</p>' +
      '<div class="auth">' +
      '<button class="btn btn--ivory" data-act="social" data-via="Apple">Continue with Apple</button>' +
      '<button class="btn btn--glass" data-act="social" data-via="Google">Continue with Google</button>' +
      '<button class="btn btn--glass" data-act="email-signin">Continue with email</button>' +
      '<button class="text-btn" data-act="guest">Look around first</button></div></div>';
  };

  screens.home = function () {
    var h = new Date().getHours(), greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    var all = H.upcoming().filter(function (e) { return H.isOpen(e); });
    var feat = all.filter(function (e) { return e.featured; }).concat(all.filter(function (e) { return !e.featured; })).slice(0, 5);
    var next = myUpcoming().sort(function (a, b) { return H.eventById(a.eventId).start - H.eventById(b.eventId).start; })[0];
    var name = firstName();
    var out = '<div class="ambient" id="ambient"></div>' +
      '<header class="pad row row--between"><div class="grow"><span class="label" style="color:var(--brass-lit)">' + F.full(new Date()) + '</span>' +
      '<h1 class="h-screen" style="margin-top:8px">' + greet + (name ? ',<br><b>' + esc(name) + '</b>' : '') + '</h1></div>' +
      '<button class="round" data-go="saved" aria-label="Saved">' + ic('heart') + '</button>' +
      '<button class="round" data-go="inbox" aria-label="Notifications">' + ic('bell') + (unread() ? '<span class="badge"></span>' : '') + '</button></header>';
    if (next) {
      var ne = H.eventById(next.eventId);
      out += '<button class="gcard gcard--next" data-go="ticket/' + next.ref + '" style="margin-top:22px;text-align:left;width:calc(100% - 40px)"><span><span class="label" style="color:var(--brass-lit)">Your next evening · ' + F.relative(ne.start) + '</span>' +
        '<h3 style="font-size:1.05rem;font-weight:600;margin-top:6px">' + esc(ne.title) + '</h3><p class="small" style="color:#B5AD9D;margin-top:2px">' + F.when(ne) + ' · ' + countOf(next) + (countOf(next) === 1 ? ' guest' : ' guests') + '</p></span>' +
        '<span class="qr">' + H.qrSvg(H.qrPayload(next), 60) + '</span></button>';
    }
    out += '<div class="sec-head" style="margin-top:26px"><h2>At the house</h2><button data-go="whats-on">Full calendar</button></div>' +
      '<div class="feat" id="feat">' + feat.map(function (e) {
        return '<button class="feat__item" data-go="event/' + e.id + '" data-cat="' + e.cat + '">' + H.poster(e) +
          '<span class="feat__meta"><strong>' + priceLine(e) + '</strong>' + tone(e) + '</span></button>';
      }).join('') + '</div><div class="dots" id="dots">' + feat.map(function (e, i) { return '<i' + (i === 0 ? ' class="is-on"' : '') + '></i>'; }).join('') + '</div>';
    out += '<div class="sec-head"><h2>Browse by mood</h2></div><div class="rail">' + H.categories.slice(0, 5).map(function (c) {
      return '<button class="chip" data-go="whats-on/' + c.id + '" style="--cat:' + c.colour + '"><span class="dot"></span>' + esc(c.name) + '</button>';
    }).join('') + '</div>';
    out += '<div class="sec-head"><h2>This week</h2></div>' + all.slice(0, 5).map(eventRow).join('');
    out += '<div class="sec-head"><h2>By appointment</h2></div><button class="bcard" data-go="beauty" style="text-align:left;width:calc(100% - 40px)"><img src="../assets/img/editorial-white-terracotta-sm.webp" alt="A guest in a white dress against a terracotta wall" width="581" height="720" loading="lazy">' +
      '<div><span class="label" style="color:var(--clay-deep)">Bēsia Beauty</span><h3>Hair, lashes and treatments</h3><p>You ask, the team confirms.</p></div></button>';
    out += '<div class="sec-head"><h2>Hire the house</h2></div><a class="gcard" href="../space.html#hire" target="_blank" rel="noopener"><div class="row row--between"><span class="grow"><h3 style="font-size:1rem;font-weight:600">Five rooms, one front door</h3><p class="small" style="color:#B5AD9D;margin-top:2px">Dinners, launches, workshops and shoots.</p></span>' + ic('chev') + '</div></a>';
    return out;
  };

  var woState = { cat: 'all', day: null };
  screens['whats-on'] = function (r) {
    if (r && r.fresh) { woState.cat = r.arg || 'all'; }
    var days = [], today = new Date(); today.setHours(0, 0, 0, 0);
    var evs = H.upcoming();
    for (var i = 0; i < 14; i++) { var d = new Date(today); d.setDate(d.getDate() + i); days.push(d); }
    function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
    var list = evs.filter(function (e) { return (woState.cat === 'all' || e.cat === woState.cat) && (!woState.day || sameDay(e.start, new Date(woState.day))); });
    var cat = woState.cat === 'all' ? null : H.catOf(woState.cat);
    var out = '<header class="pad"><span class="label" style="color:var(--brass-lit)">What’s On</span><h1 class="h-screen" style="margin-top:8px">The <b>calendar</b></h1></header>' +
      '<div class="days" style="margin-top:18px"><button class="day day--all' + (!woState.day ? ' is-on' : '') + '" data-act="wo-day" data-day="">All<b style="font-size:.8rem">dates</b></button>' + days.map(function (d, i) {
        var has = evs.some(function (e) { return sameDay(e.start, d) && (woState.cat === 'all' || e.cat === woState.cat); });
        var on = woState.day && sameDay(new Date(woState.day), d);
        return '<button class="day' + (has ? ' has' : '') + (on ? ' is-on' : '') + '" data-act="wo-day" data-day="' + d.getTime() + '" aria-pressed="' + !!on + '">' + (i === 0 ? 'Today' : F.dayShort(d)) + '<b>' + d.getDate() + '</b></button>';
      }).join('') + '</div>' +
      '<div class="rail" style="margin-top:10px"><button class="chip' + (woState.cat === 'all' ? ' is-on' : '') + '" data-act="wo-cat" data-cat="all">All</button>' + H.categories.slice(0, 5).map(function (c) {
        return '<button class="chip' + (woState.cat === c.id ? ' is-on' : '') + '" data-act="wo-cat" data-cat="' + c.id + '" style="--cat:' + c.colour + '"><span class="dot"></span>' + esc(c.short) + '</button>';
      }).join('') + '</div>' +
      '<p class="pad small" style="margin:18px 0 14px" aria-live="polite">' + list.length + (list.length === 1 ? ' event' : ' events') + (cat ? ' · ' + esc(cat.name) : '') + (woState.day ? ' · ' + F.full(new Date(woState.day)) : '') + '</p>';
    if (!list.length) return out + '<div class="empty"><h3>Nothing on that day yet</h3><p>Try another date, or see everything.</p><button class="btn btn--ivory btn--sm" data-act="wo-clear">Clear filters</button></div>';
    return out + list.map(function (e) {
      var closed = !H.isOpen(e);
      return '<div class="ecard' + (closed ? ' is-closed' : '') + '"><button data-go="event/' + e.id + '" style="display:block;width:100%;text-align:left">' + H.poster(e, { wide: true }) +
        '<span class="ecard__body"><h3>' + esc(e.title) + '</h3><span><p>' + F.when(e) + ' · ' + esc(e.room) + '</p>' + tone(e) + '</span><span class="ecard__price">' + priceLine(e) + '</span></span></button>' +
        '<span class="ecard__save">' + saveBtn(e, 'round--over') + '</span></div>';
    }).join('');
  };

  screens.event = function (r) {
    var ev = H.eventById(r.arg);
    if (!ev || S.eventState(ev.id) === 'archived') return '<div class="pad" style="padding-top:calc(var(--safe-top) + 20px)"><button class="round" data-act="back" aria-label="Back">' + ic('back') + '</button></div><div class="empty"><h3>This event is no longer listed</h3><p>It may have finished or been taken down.</p><button class="btn btn--ivory btn--sm" data-go="whats-on">See what’s on</button></div>';
    var cat = H.catOf(ev.cat), left = H.spacesLeft(ev), sold = ev.capacity - left, a = H.availability(ev), p = H.fromPrice(ev);
    return '<div class="topbar"><button class="round round--over" data-act="back" aria-label="Back">' + ic('back') + '</button><span class="row"><button class="round round--over" data-act="share" data-id="' + ev.id + '" aria-label="Share">' + ic('share') + '</button>' + saveBtn(ev, 'round--over') + '</span></div>' +
      '<div class="hero-poster">' + H.poster(ev) + '</div>' +
      '<article class="sheet-body"><span class="label" style="color:var(--brass-ink)">' + esc(cat.name) + ' · ' + esc(ev.no || '') + '</span>' +
      '<h1>' + esc(ev.title) + '</h1><p class="lede">' + esc(ev.line) + '</p>' +
      '<div class="facts">' +
      '<div class="fact">' + ic('cal') + '<span><small>When</small>' + F.full(ev.start) + '</span></div>' +
      '<div class="fact">' + ic('clock') + '<span><small>Time</small>' + F.time(ev.start) + ' to ' + F.time(ev.end) + '</span></div>' +
      '<div class="fact">' + ic('pin') + '<span><small>Where</small>' + esc(ev.room) + ' · ' + esc(H.config.place) + '</span></div>' +
      '<div class="fact">' + ic('people') + '<span><small>Host</small>' + esc(ev.host) + '</span></div></div>' +
      (ev.kind === 'invite' ? '' : '<div class="meter"><div class="meter__bar"><i data-w="' + Math.round(sold / ev.capacity * 100) + '"></i></div><div class="row row--between"><span class="tone tone--' + a.tone + '">' + esc(a.text) + '</span><span class="muted">' + sold + ' of ' + ev.capacity + ' taken</span></div></div>') +
      '<div class="block"><h2>About the evening</h2><p>' + esc(ev.body) + '</p></div>' +
      (ev.includes.length ? '<div class="block"><h2>What is included</h2><ul class="ticks">' + ev.includes.map(function (x) { return '<li>' + ic('check') + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div>' : '') +
      '<div class="block"><h2>Good to know</h2><p>' + esc(ev.policy) + '</p></div></article>' +
      '<div class="buybar"><span><small>' + (a.closed ? 'Status' : p === 0 ? 'Entry' : 'From') + '</small><strong>' + (a.closed ? esc(a.text.split(' · ')[0]) : F.money(p)) + '</strong></span>' +
      '<button class="btn btn--brass" data-act="book" data-id="' + ev.id + '"' + (a.closed ? ' disabled' : '') + '>' + esc(S.onWaitlist(ev.id) && left === 0 ? 'On the waitlist' : H.cta(ev)) + '</button></div>';
  };

  var tkTab = 'upcoming';
  screens.tickets = function () {
    var mine = S.myBookings(), now = new Date();
    var isPast = function (b) { var ev = H.eventById(b.eventId); return !ev || ev.end < now || b.status !== 'Paid'; };
    var list = mine.filter(function (b) { return tkTab === 'past' ? isPast(b) : !isPast(b); });
    var reqs = S.beautyRequests(), wl = S.waitlist();
    var out = '<header class="pad"><span class="label" style="color:var(--brass-lit)">My Bookings</span><h1 class="h-screen" style="margin-top:8px">Your <b>tickets</b></h1>' +
      '<div class="seg" style="margin-top:18px"><button class="' + (tkTab === 'upcoming' ? 'is-on' : '') + '" data-act="tk-tab" data-tab="upcoming">Upcoming</button><button class="' + (tkTab === 'past' ? 'is-on' : '') + '" data-act="tk-tab" data-tab="past">Past</button></div></header><div style="height:20px"></div>';
    if (!list.length) out += '<div class="empty"><h3>' + (tkTab === 'past' ? 'Nothing here yet' : 'No tickets yet') + '</h3><p>' + (tkTab === 'past' ? 'Evenings you have been to will live here.' : 'When you book, your QR ticket appears here and works without signal.') + '</p>' + (tkTab === 'past' ? '' : '<button class="btn btn--ivory btn--sm" data-go="whats-on">See what’s on</button>') + '</div>';
    out += list.map(function (b) {
      var ev = H.eventById(b.eventId); if (!ev) return '';
      return '<button class="tcard" data-go="ticket/' + esc(b.ref) + '">' + H.poster(ev, { bare: true }) + '<span class="tcard__body"><h3>' + esc(ev.title) + '</h3><p>' + F.when(ev) + '</p><p>' + esc(linesText(b)) + '</p>' + bookingPill(b) + '</span></button>';
    }).join('');
    if (tkTab === 'upcoming') {
      if (reqs.length) out += '<div class="sec-head"><h2>Beauty appointments</h2></div>' + reqs.map(function (q) {
        var cls = /Approved/.test(q.status) ? 'pill--ok' : /Declined/.test(q.status) ? 'pill--stop' : 'pill--warn';
        return '<div class="acard"><div class="row row--between"><h3>' + esc(q.service) + '</h3><span class="pill ' + cls + '">' + esc(q.status.split(' · ')[0]) + '</span></div><p>' + esc(q.dateText || '') + ' · ' + esc(q.time || '') + '</p><p>' + (/Approved/.test(q.status) ? 'A secure link to pay your deposit is on its way.' : /Declined/.test(q.status) ? esc(q.reason || 'The team could not fit this one in. Please try another day.') : 'Nothing is booked until the team confirms.') + '</p></div>';
      }).join('');
      if (wl.length) out += '<div class="sec-head"><h2>On the waitlist</h2></div>' + wl.map(function (w) { var ev = H.eventById(w.eventId); return ev ? eventRow(ev, true) : ''; }).join('');
    }
    return out;
  };

  screens.ticket = function (r) {
    var b = S.bookings().filter(function (x) { return x.ref === r.arg; })[0], ev = b && H.eventById(b.eventId);
    var head = '<header class="pad row row--between"><button class="round" data-act="back" aria-label="Back">' + ic('back') + '</button><span class="label" style="color:var(--brass-lit)">Your ticket</span><span style="width:44px"></span></header>';
    if (!b || !ev) return head + '<div class="empty"><h3>We cannot find that ticket</h3><p>It may belong to another account.</p><button class="btn btn--ivory btn--sm" data-go="tickets">My Bookings</button></div>';
    var slot = ev.slots && b.slot ? ev.slots.filter(function (s) { return s.id === b.slot; })[0] : null;
    var dead = b.status !== 'Paid' || S.eventState(ev.id) === 'cancelled';
    return head + '<div style="height:14px"></div><div class="ticket' + (dead ? ' is-void' : '') + '">' + H.poster(ev) +
      '<div class="ticket__qr">' + H.qrSvg(H.qrPayload(b), 190) + '</div><div class="ticket__ref num">' + esc(b.ref) + '</div>' +
      '<p class="small" style="text-align:center;padding:0 20px 18px">' + (dead ? 'This ticket is no longer valid.' : b.checkedIn ? 'Checked in. Enjoy the evening.' : 'Show this at the door. It works without signal.') + '</p>' +
      '<div class="ticket__cut"></div><div class="ticket__grid">' +
      '<div><small>Guest</small>' + esc(b.name) + '</div><div><small>Status</small>' + bookingPill(b) + '</div>' +
      '<div><small>When</small>' + F.dayShort(ev.start) + ' ' + F.dateShort(ev.start) + ' · ' + esc(slot ? slot.time : F.time(ev.start)) + '</div><div><small>Where</small>' + esc(ev.room) + '</div>' +
      '<div style="grid-column:1 / -1"><small>Admits</small>' + esc(linesText(b)) + (b.addons && b.addons.length ? ' · ' + esc(b.addons.map(function (x) { return x.qty + ' × ' + x.name; }).join(', ')) : '') + '</div>' +
      '<div><small>Paid</small>' + F.money(b.total) + '</div><div><small>By</small>' + (b.pay === 'momo' ? 'Mobile Money' : b.pay === 'card' ? 'Card' : 'No charge') + '</div></div></div>' +
      (dead ? '' : '<div class="actions"><button class="btn btn--ivory btn--block" data-act="wallet">Add to Apple Wallet</button><button class="btn btn--glass btn--block" data-act="share-ticket" data-ref="' + esc(b.ref) + '">Send to a friend</button>' +
        '<button class="btn btn--ghost btn--block" data-act="request" data-ref="' + esc(b.ref) + '">' + (b.request ? 'Change requested · view' : 'Ask to change or cancel') + '</button></div>');
  };

  screens.beauty = function () {
    return '<header class="b-hero"><div><span class="label">By appointment</span><h1 class="h-screen" style="margin-top:8px">Bēsia <b>Beauty</b></h1><p style="margin-top:10px;font-size:.92rem;color:var(--fg-2)">Still here, still by appointment. You ask, the team confirms.</p></div>' +
      '<img src="../assets/img/editorial-white-terracotta-sm.webp" alt="A guest in a white dress against a terracotta wall" width="581" height="720"></header>' +
      '<div class="sec-head"><h2>Choose a service</h2></div>' + H.beauty.map(function (s) {
        return '<button class="svc" data-act="beauty" data-id="' + s.id + '"><h3>' + esc(s.name) + '</h3><span class="from">From ' + F.money(s.from) + '<br><span class="muted" style="font-weight:500">' + (s.mins >= 120 ? (s.mins / 60) + ' hours' : s.mins + ' min') + '</span></span><p>' + esc(s.line) + '</p>' + (s.consult ? '<span class="pill pill--brass">Consultation first</span>' : '') + '</button>';
      }).join('') +
      '<div class="sec-head"><h2>How it works</h2></div><ol class="how"><li><span><strong>Ask</strong>Send a request with the day that suits you.</span></li><li><span><strong>The team confirms</strong>A person approves every appointment.</span></li><li><span><strong>A deposit holds it</strong>You receive a secure link to pay.</span></li></ol>';
  };

  screens.saved = function () {
    var list = S.saved().map(H.eventById).filter(Boolean);
    return '<header class="pad row row--between"><button class="round" data-act="back" aria-label="Back">' + ic('back') + '</button><span class="label" style="color:var(--brass-lit)">Saved</span><span style="width:44px"></span></header>' +
      '<h1 class="h-screen pad" style="margin:18px 0 22px">Kept for <b>later</b></h1>' +
      (list.length ? '<div class="grid2">' + list.map(function (e) { return '<button data-go="event/' + e.id + '">' + H.poster(e) + '</button>'; }).join('') + '</div>' :
        '<div class="empty"><h3>Nothing saved yet</h3><p>Tap the heart on anything you might come to.</p><button class="btn btn--ivory btn--sm" data-go="whats-on">Browse the calendar</button></div>');
  };

  screens.inbox = function () {
    var list = inbox(); lsSet(INBOX, list.map(function (m) { m.read = true; return m; }));
    function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
    return '<header class="pad row row--between"><button class="round round--light" data-act="back" aria-label="Back">' + ic('back') + '</button><span class="label">Notifications</span><span style="width:44px"></span></header><div style="height:14px"></div>' +
      list.map(function (m) { return '<button class="msg" data-go="' + esc(m.route) + '"><i>BH</i><span><h3>' + esc(m.title) + '</h3><p>' + esc(m.body) + '</p><small>' + ago(m.t) + '</small></span></button>'; }).join('');
  };

  screens.profile = function () {
    var p = profile();
    if (!p) return '<header class="pad"><span class="label">Profile</span><h1 class="h-screen" style="margin-top:8px">You are a <b>guest</b></h1><p style="margin-top:10px;color:var(--fg-2)">You can book without an account. Create one to keep tickets, saved evenings and preferences together.</p></header><div class="actions"><button class="btn btn--block" data-act="signout">Create an account</button></div>' + demoFoot();
    var n = p.notif, prefs = p.prefs || [];
    function sw(key, label, sub, locked) { return '<label class="item"><span>' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="switch"><input type="checkbox" data-act="notif" data-key="' + key + '"' + (locked || n[key] ? ' checked' : '') + (locked ? ' disabled' : '') + '><i></i></span></label>'; }
    return '<header class="pad row"><span class="avatar">' + esc(initials(p.name)) + '</span><span class="grow"><h1 style="font-size:1.4rem;font-weight:500;letter-spacing:-.01em">' + esc(p.name) + '</h1><p class="small">' + esc(p.email || p.phone || '') + ' · signed in with ' + esc(p.via || 'email') + '</p></span></header>' +
      '<div class="sec-head"><h2>What you like</h2></div><div class="rail">' + H.categories.slice(0, 5).concat(H.categories[6]).map(function (c) {
        var on = prefs.indexOf(c.id) > -1; return '<button class="chip' + (on ? ' is-on' : '') + '" data-act="pref" data-id="' + c.id + '" aria-pressed="' + on + '" style="--cat:' + c.colour + '"><span class="dot"></span>' + esc(c.short) + '</button>';
      }).join('') + '</div><p class="pad small" style="margin-top:10px">Discover shows more of what you choose here.</p>' +
      '<div class="sec-head"><h2>Notifications</h2></div><div class="group">' +
      sw('booking', 'Booking updates', 'Confirmations and changes. Always on.', true) + sw('reminders', 'Reminders', 'The day before and two hours before.') + sw('waitlist', 'Waitlist alerts', 'The moment a place opens.') + sw('news', 'Haus news', 'New events and offers. Only if you say yes.') + '</div>' +
      '<div class="sec-head"><h2>How we reach you</h2></div><div class="group">' + sw('push', 'Push notifications') + sw('whatsapp', 'WhatsApp') + sw('email', 'Email') + '</div>' +
      '<div class="sec-head"><h2>Account</h2></div><div class="group">' +
      '<button class="item" data-act="edit-profile"><span>My details<small>Name, mobile number, email</small></span>' + ic('chev') + '</button>' +
      '<button class="item" data-go="saved"><span>Saved evenings</span>' + ic('chev') + '</button>' +
      '<button class="item" data-act="download"><span>Download my data</span>' + ic('chev') + '</button>' +
      '<button class="item" data-act="signout"><span>Sign out</span>' + ic('chev') + '</button>' +
      '<button class="item item--stop" data-act="delete"><span>Delete my account</span>' + ic('chev') + '</button></div>' + demoFoot();
  };
  function demoFoot() { return '<p class="pad small" style="margin-top:28px;text-align:center">Demonstration build · Perkins Creative<br><button class="text-btn" style="color:inherit;min-height:44px" data-act="reset">Reset the demonstration</button></p>'; }

  /* ============================================================ ROUTER */
  var TABS = [['home', 'Discover', 'home'], ['whats-on', 'What’s On', 'cal'], ['tickets', 'Tickets', 'ticket'], ['beauty', 'Beauty', 'spark'], ['profile', 'Profile', 'user']];
  var GROUND = { welcome: 'night', home: 'ink', 'whats-on': 'ink', event: 'ink', tickets: 'ink', ticket: 'ink', saved: 'ink', beauty: 'blush', profile: 'ivory', inbox: 'paper' };
  var DETAIL = { event: 1, ticket: 1, saved: 1, inbox: 1 };
  var cur = null;
  function parse() { var p = (location.hash || '').replace(/^#\/?/, '').split('/'); var arg = null; try { arg = p[1] ? decodeURIComponent(p[1]) : null; } catch (e) { arg = null; } return { name: p[0] || '', arg: arg }; }
  function go(path) { if ('#/' + path === location.hash) render(); else location.hash = '#/' + path; }
  function paintTabs() {
    var n = cur ? cur.name : '', count = myUpcoming().length;
    tabsEl.innerHTML = TABS.map(function (t) { return '<button class="tab' + (t[0] === n ? ' is-on' : '') + '" data-go="' + t[0] + '"' + (t[0] === n ? ' aria-current="page"' : '') + '>' + ic(t[2]) + '<span>' + t[1] + '</span>' + (t[0] === 'tickets' && count ? '<b class="dot">' + count + '</b>' : '') + '</button>'; }).join('');
    tabsEl.classList.toggle('is-hidden', !n || n === 'welcome' || n === 'event' || n === 'ticket');
  }
  function render(soft) {
    var r = parse();
    if (!r.name || !screens[r.name]) r = { name: (profile() || isGuest()) ? 'home' : 'welcome', arg: null };
    if (r.name === 'welcome' && (profile() || isGuest()) && location.hash) r.name = 'home';
    var same = cur && cur.name === r.name && cur.arg === r.arg, old = view.lastElementChild;
    r.fresh = !same;
    var html;
    try { html = screens[r.name](r); } catch (err) { html = '<div class="empty" style="margin-top:120px"><h3>Something went wrong</h3><p>Please go back and try again.</p><button class="btn btn--ivory btn--sm" data-go="home">Back to Discover</button></div>'; if (window.console) console.error(err); }
    if (soft && same && old) {           // keep the reader where they were
      var top = old.scrollTop, f = $('#feat', old), fl = f ? f.scrollLeft : 0;
      old.innerHTML = html; old.scrollTop = top; after(old, r, true); var f2 = $('#feat', old); if (f2) f2.scrollLeft = fl; paintTabs(); return;
    }
    var anim = !cur ? 'fade' : DETAIL[r.name] ? 'push' : DETAIL[cur.name] ? 'pop' : 'fade';
    var el = document.createElement('div');
    el.className = 'screen enter-' + anim + (r.name === 'event' || r.name === 'welcome' ? ' screen--flush screen--nobar' : r.name === 'ticket' ? ' screen--nobar' : '');
    el.setAttribute('data-ground', GROUND[r.name] || 'ink'); el.setAttribute('data-screen', r.name); el.innerHTML = html;
    $$('.screen', view).forEach(function (o) { o.classList.add('leave'); setTimeout(function () { o.remove(); }, 420); });
    view.appendChild(el); cur = r;
    var light = { beauty: 1, profile: 1, inbox: 1 }[r.name];
    device.style.setProperty('--status', light ? '#12161C' : '#fff');
    paintTabs(); after(el, r, false);
  }
  function after(el, r, soft) {
    if (r.name === 'welcome') requestAnimationFrame(function () { var m = $('.rise', el); if (m) m.classList.add('is-in'); });
    if (r.name === 'home') initFeat(el);
    if (r.name === 'event') setTimeout(function () { var i = $('.meter__bar i', el); if (i) i.style.width = i.getAttribute('data-w') + '%'; }, soft ? 0 : 60);
  }
  var GLOW = { 'night-salon': '#7A2F58', table: '#B4512F', wellness: '#55724A', studio: '#3D4F8C', programming: '#8A6A3A' };
  function initFeat(el) {
    var feat = $('#feat', el), amb = $('#ambient', el), dots = $$('#dots i', el); if (!feat) return;
    var items = $$('.feat__item', feat), tick = false;
    function paint() {
      tick = false; var mid = feat.scrollLeft + feat.clientWidth / 2, best = 0, bd = 1e9;
      items.forEach(function (it, i) {
        var c = it.offsetLeft + it.offsetWidth / 2, off = (c - mid) / it.offsetWidth, a = Math.min(1, Math.abs(off));
        it.style.transform = 'rotateY(' + (-off * 14).toFixed(2) + 'deg) scale(' + (1 - a * 0.1).toFixed(3) + ')'; it.style.opacity = (1 - a * 0.45).toFixed(2);
        if (Math.abs(c - mid) < bd) { bd = Math.abs(c - mid); best = i; }
      });
      dots.forEach(function (d, i) { d.classList.toggle('is-on', i === best); });
      if (amb && items[best]) amb.style.setProperty('--glow', GLOW[items[best].getAttribute('data-cat')] || '#6B2B4D');
    }
    feat.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(paint); } }, { passive: true });
    paint();
  }

  /* ============================================================ SHEET */
  var sheet = null, lastFocus = null;
  function openSheet(renderFn, label) {
    closeSheet(true); lastFocus = document.activeElement;
    var scrim = document.createElement('div'); scrim.className = 'scrim'; scrim.setAttribute('data-act', 'close-sheet');
    var el = document.createElement('div'); el.className = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label || 'Booking'); el.tabIndex = -1;
    overlay.appendChild(scrim); overlay.appendChild(el); sheet = { el: el, scrim: scrim, render: renderFn };
    el.innerHTML = renderFn();
    requestAnimationFrame(function () { requestAnimationFrame(function () { scrim.classList.add('is-open'); el.classList.add('is-open'); el.focus({ preventScroll: true }); }); });
  }
  function refreshSheet(focusSel) {
    if (!sheet) return; var sc = $('.sheet__scroll', sheet.el), top = sc ? sc.scrollTop : 0;
    var step = cart ? cart.step : ''; if (step !== sheet.step) top = 0; sheet.step = step;   // a new step starts at its top
    sheet.el.innerHTML = sheet.render(); var sc2 = $('.sheet__scroll', sheet.el); if (sc2) sc2.scrollTop = top;    if (focusSel) { var f = $(focusSel, sheet.el); if (f) f.focus({ preventScroll: true }); }
  }
  function closeSheet(now) {
    if (!sheet) return; var s = sheet; sheet = null; cart = null;
    s.scrim.classList.remove('is-open'); s.el.classList.remove('is-open');
    setTimeout(function () { s.scrim.remove(); s.el.remove(); }, now ? 0 : 480);
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) {
    if (!sheet) return;
    if (e.key === 'Escape') { if (!(cart && cart.step === 'paying')) closeSheet(); return; }
    if (e.key !== 'Tab') return;                       // keep the keyboard inside the sheet
    var f = $$('button:not([disabled]), input:not([disabled]), textarea, select, a[href]', sheet.el); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  function shell(title, body, foot, steps) {
    return '<div class="sheet__grab" data-act="close-sheet"></div><div class="sheet__head"><h2>' + title + '</h2><button class="round round--light" data-act="close-sheet" aria-label="Close">' + ic('close') + '</button></div>' +
      (steps ? '<div class="steps">' + [1, 2, 3].map(function (i) { return '<i class="' + (i <= steps ? 'is-on' : '') + '"></i>'; }).join('') + '</div>' : '') +
      '<div class="sheet__scroll">' + body + '</div>' + (foot ? '<div class="sheet__foot">' + foot + '</div>' : '');
  }
  function field(name, label, value, o) {
    o = o || {}; var bad = cart && cart.errors && cart.errors[name];
    return '<label class="field' + (bad ? ' is-bad' : '') + '"><span>' + label + '</span>' + (o.area
      ? '<textarea name="' + name + '" maxlength="' + (o.max || 300) + '" placeholder="' + (o.ph || '') + '"' + (bad ? ' aria-invalid="true"' : '') + '>' + esc(value) + '</textarea>'
      : '<input name="' + name + '" type="' + (o.type || 'text') + '" value="' + esc(value) + '" maxlength="' + (o.max || 80) + '" autocomplete="' + (o.ac || 'off') + '"' + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.min ? ' min="' + o.min + '"' : '') + ' placeholder="' + (o.ph || '') + '"' + (bad ? ' aria-invalid="true"' : '') + '>') +
      '<em>' + esc(bad || '') + '</em></label>';
  }
  function stepper(key, id, q, canAdd) {
    return '<span class="stepper"><button data-act="step" data-key="' + key + '" data-id="' + id + '" data-d="-1" aria-label="One fewer"' + (q <= (key === 'guests' ? 1 : 0) ? ' disabled' : '') + '>' + ic('minus', 'ic--sm') + '</button><span class="num" aria-live="polite">' + q + '</span><button data-act="step" data-key="' + key + '" data-id="' + id + '" data-d="1" aria-label="One more"' + (canAdd ? '' : ' disabled') + '>' + ic('plus', 'ic--sm') + '</button></span>';
  }

  /* ============================================================ BOOKING */
  var cart = null;
  function startBooking(ev) {
    var p = profile() || {}, left = H.spacesLeft(ev);
    cart = { ev: ev, kind: 'booking', step: left === 0 && ev.kind !== 'invite' ? 'waitlist' : 'choose', qty: {}, addons: {}, slot: null, guests: ev.kind === 'reservation' ? 2 : 1, promo: false, code: '', promoMsg: null,
      unlocked: ev.kind !== 'invite', tries: 0, lockedUntil: 0, notes: '', errors: {}, d: { name: p.name || '', phone: p.phone || '', email: p.email || '', news: false }, method: 'momo', network: 'MTN MoMo', momo: p.phone || '', busy: false, booking: null };
    if (S.onWaitlist(ev.id) && left === 0) cart.step = 'wl-done';
    openSheet(bookingSheet, 'Book ' + ev.title);
  }
  function guestMax(c) { var ev = c.ev, left = H.spacesLeft(ev); if (ev.kind === 'reservation') { var s = ev.slots.filter(function (x) { return x.id === c.slot; })[0]; return Math.min(8, left, s ? s.left : 8); } return Math.min(ev.kind === 'rsvp' ? 6 : 2, left); }
  function calc(c) {
    var ev = c.ev, lines = [], seats = 0, tix = 0, units = 0;
    if (ev.kind === 'ticket') ev.tickets.forEach(function (t) { var q = c.qty[t.id] || 0; if (q) { lines.push({ id: t.id, name: t.name, qty: q, price: t.price }); seats += q * (t.seats || 1); tix += q * t.price; units += q; } });
    else if (c.unlocked && (ev.kind !== 'reservation' || c.slot)) { var t0 = ev.tickets[0]; lines.push({ id: t0.id, name: t0.name, qty: c.guests, price: t0.price }); seats = units = c.guests; tix = c.guests * t0.price; }
    var addons = [], add = 0; if (lines.length) ev.addons.forEach(function (a) { var q = c.addons[a.id] || 0; if (q) { addons.push({ id: a.id, name: a.name, qty: q, price: a.price }); add += q * a.price; } });
    var disc = c.promo && tix > 0 ? S.discount(c.promo, tix) : 0;
    return { lines: lines, addons: addons, seats: seats, units: units, tix: tix, add: add, disc: disc, total: tix + add - disc };
  }
  function bookingSheet() {
    var c = cart; if (!c) return '';
    var ev = c.ev, k = calc(c), left = H.spacesLeft(ev), body = '', foot = '';
    if (!H.isOpen(ev)) return shell('Not on sale', '<div class="note note--stop">' + esc(H.availability(ev).text) + '. If you hold a ticket the team will be in touch.</div>', '<button class="btn btn--block" data-act="close-sheet">Close</button>');

    if (c.step === 'waitlist') {
      body = '<p style="color:var(--fg-2)">' + esc(ev.title) + ' is full. Join the waitlist and we will message you the moment a place opens. You then have thirty minutes to claim it.</p>' +
        field('name', 'Your name', c.d.name, { ac: 'name' }) + field('phone', 'Mobile number', c.d.phone, { type: 'tel', mode: 'tel', ac: 'tel', ph: '024 000 0000', max: 16 });
      return shell('Join the waitlist', body, '<button class="btn btn--block" data-act="wl-join">Join the waitlist</button>');
    }
    if (c.step === 'wl-done') return shell('You are on the list', '<div class="done"><div class="done__tick">' + ic('check') + '</div><h2>We will tell you first</h2><p style="margin-top:10px;color:var(--fg-2)">If a place opens for ' + esc(ev.title) + ', you get a message straight away.</p></div>', '<button class="btn btn--block" data-act="close-sheet">Done</button>');

    if (c.step === 'choose') {
      if (ev.kind === 'invite' && !c.unlocked) {
        var locked = Date.now() < c.lockedUntil;
        body = '<p style="color:var(--fg-2)">This evening is by invitation. Enter the code from your invitation to reply.</p>' + field('invite', 'Invitation code', c.code, { ph: 'For the demo: HAUS40', max: 12 }) +
          (locked ? '<div class="note note--stop">Too many tries. Please wait half a minute.</div>' : '');
        return shell(esc(ev.title), body, '<button class="btn btn--block" data-act="invite"' + (locked ? ' disabled' : '') + '>Check my code</button>', 1);
      }
      if (ev.kind === 'ticket') {
        body += ev.tickets.map(function (t) {
          var q = c.qty[t.id] || 0;
          if (t.soldOut) return '<div class="line is-out"><span><h3>' + esc(t.name) + '</h3><p>' + esc(t.note || '') + '</p><span class="amt">' + F.money(t.price) + '</span></span><span class="pill pill--stop">Sold out</span></div>';
          var can = k.units < 10 && (t.left == null || q < t.left) && k.seats + (t.seats || 1) <= left;
          var hint = !can && q > 0 ? (k.units >= 10 ? 'Ten per order is the most we can do here.' : t.left != null && q >= t.left ? 'Only ' + t.left + ' left at this price.' : 'That is every place left.') : (t.left != null && t.left <= 10 ? 'Only ' + t.left + ' left' : '');
          return '<div class="line"><span><h3>' + esc(t.name) + '</h3><p>' + esc(t.note || '') + '</p><span class="amt">' + F.money(t.price) + '<small>' + F.usd(t.price) + '</small></span></span>' + stepper('qty', t.id, q, can) + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
        }).join('');
      } else {
        if (ev.kind === 'reservation') {
          body += '<div class="block" style="margin-top:6px"><h2>Choose a sitting</h2><div class="opts">' + ev.slots.map(function (s) {
            return '<button class="opt' + (c.slot === s.id ? ' is-on' : '') + '" data-act="slot" data-id="' + s.id + '"' + (s.left === 0 ? ' disabled' : '') + ' aria-pressed="' + (c.slot === s.id) + '"><span><strong>' + esc(s.label) + ' · ' + esc(s.time) + '</strong><small>' + (s.left === 0 ? 'Full' : s.left + ' seats left') + '</small></span><span class="radio"></span></button>';
          }).join('') + '</div></div>';
        }
        var t1 = ev.tickets[0], gm = guestMax(c);
        body += '<div class="line" style="margin-top:8px"><span><h3>' + (ev.kind === 'reservation' ? 'Guests' : 'How many of you') + '</h3><p>' + esc(t1.name) + (t1.note ? ' · ' + esc(t1.note) : '') + '</p><span class="amt">' + (t1.price ? F.money(t1.price) + ' each<small>' + F.usd(t1.price) + '</small>' : 'Free') + '</span></span>' + stepper('guests', 'g', c.guests, c.guests < gm) + (c.guests >= gm ? '<span class="hint">That is the most for this ' + (ev.kind === 'reservation' ? 'sitting' : 'booking') + '.</span>' : '') + '</div>';
        if (ev.kind === 'reservation') body += field('notes', 'Dietary needs or a note for the kitchen', c.notes, { area: true, ph: 'Optional', max: 240 });
      }
      if (ev.addons.length) body += '<div class="block"><h2>Add to your evening</h2>' + ev.addons.map(function (a) {
        var q = c.addons[a.id] || 0; return '<div class="line"><span><h3>' + esc(a.name) + '</h3><span class="amt">' + F.money(a.price) + '</span></span>' + stepper('addons', a.id, q, k.lines.length > 0 && q < Math.max(1, k.seats)) + '</div>';
      }).join('') + '</div>';
      if (k.tix > 0) body += '<div class="promo"><input name="code" value="' + esc(c.code) + '" maxlength="16" placeholder="Promo code" aria-label="Promo code" autocomplete="off"' + (c.promo ? ' disabled' : '') + '><button class="btn btn--ghost btn--sm" data-act="promo"' + (c.promo ? ' disabled' : '') + '>Apply</button></div>' + (c.promoMsg ? '<p class="promo-msg ' + (c.promo ? 'ok' : 'bad') + '" role="status">' + esc(c.promoMsg) + '</p>' : '');
      if (k.lines.length) body += summary(k);
      foot = '<button class="btn btn--block" data-act="to-details"' + (k.lines.length ? '' : ' disabled') + '>' + (k.lines.length ? (k.total ? 'Continue · ' + F.money(k.total) : 'Continue · free') : ev.kind === 'reservation' ? 'Choose a sitting' : 'Choose your tickets') + '</button>';
      return shell(esc(ev.title), body, foot, 1);
    }

    if (c.step === 'details') {
      body = (profile() ? '' : '<div class="note note--plain">You are checking out as a guest. No account needed.</div>') +
        field('name', 'Full name', c.d.name, { ac: 'name', ph: 'As it should appear on the ticket' }) +
        field('phone', 'Mobile number', c.d.phone, { type: 'tel', mode: 'tel', ac: 'tel', ph: '024 000 0000', max: 16 }) +
        field('email', 'Email (optional)', c.d.email, { type: 'email', mode: 'email', ac: 'email', ph: 'For a copy of your ticket' }) +
        '<label class="check"><input type="checkbox" name="news"' + (c.d.news ? ' checked' : '') + '><i></i><span>Tell me about new evenings at the house. Optional, and you can stop at any time.</span></label>' + summary(k);
      foot = '<div class="row"><button class="btn btn--ghost" data-act="to-choose" aria-label="Back" style="padding:0 18px">' + ic('back', 'ic--sm') + '</button><button class="btn grow" data-act="to-pay">' + (k.total ? 'Continue to payment' : 'Confirm, free entry') + '</button></div>';
      return shell('Your details', body, foot, 2);
    }

    if (c.step === 'pay') {
      body = '<div class="seg"><button class="' + (c.method === 'momo' ? 'is-on' : '') + '" data-act="method" data-m="momo">Mobile Money</button><button class="' + (c.method === 'card' ? 'is-on' : '') + '" data-act="method" data-m="card">Card</button></div>';
      if (c.method === 'momo') body += '<div class="opts" style="margin-top:16px">' + ['MTN MoMo', 'Telecel Cash', 'AT Money'].map(function (n) { return '<button class="opt' + (c.network === n ? ' is-on' : '') + '" data-act="network" data-n="' + n + '" aria-pressed="' + (c.network === n) + '"><span><strong>' + n + '</strong></span><span class="radio"></span></button>'; }).join('') + '</div>' +
        field('momo', 'Mobile Money number', c.momo, { type: 'tel', mode: 'tel', ph: '024 000 0000', max: 16 }) + '<div class="note note--plain">You approve the payment on your own phone with your PIN. The app never sees it.</div>';
      else body += '<div class="note note--plain" style="margin-top:16px">Visa and Mastercard. You finish on Paystack’s secure page; card numbers never touch Bēsia Haus.</div>';
      body += summary(k);
      foot = '<div class="row"><button class="btn btn--ghost" data-act="to-details-back" aria-label="Back" style="padding:0 18px">' + ic('back', 'ic--sm') + '</button><button class="btn grow" data-act="pay">Pay ' + F.money(k.total) + '</button></div>';
      return shell('How to pay', body, foot, 3);
    }

    if (c.step === 'paying') return shell(k.total ? 'One moment' : 'Saving your place', '<div class="paying"><div class="ring"></div><div><h3 style="font-size:1.1rem;font-weight:600">' + (k.total ? (c.method === 'momo' ? 'Approve the prompt on your phone' : 'Contacting Paystack') : 'Adding you to the list') + '</h3><p class="small" style="margin-top:6px">Demonstration: no money moves.</p></div></div>', '');

    if (c.step === 'done') {
      var b = c.booking;
      return shell('', '<div class="done"><div class="done__tick">' + ic('check') + '</div><h2>You are in</h2><p style="margin-top:8px;color:var(--fg-2)">' + esc(ev.title) + '<br>' + F.when(ev) + '</p>' +
        '<div style="display:inline-grid;place-items:center;margin-top:18px;padding:14px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 1px rgb(18 22 28 / .08)">' + H.qrSvg(H.qrPayload(b), 150) + '</div>' +
        '<p class="num" style="margin-top:10px;font-weight:600;letter-spacing:.24em;font-size:.84rem">' + esc(b.ref) + '</p><p class="small" style="margin-top:10px">' + esc(linesText(b)) + ' · ' + F.money(b.total) + '</p></div>',
        '<div class="row"><button class="btn btn--ghost" data-act="close-sheet">Done</button><button class="btn grow" data-act="view-ticket" data-ref="' + esc(b.ref) + '">View my ticket</button></div>');
    }
    return '';
  }
  function summary(k) {
    return '<div class="sum">' + k.lines.concat(k.addons).map(function (l) { return '<div class="row"><span>' + l.qty + ' × ' + esc(l.name) + '</span><span class="num">' + F.money(l.qty * l.price) + '</span></div>'; }).join('') +
      (k.disc ? '<div class="row" style="color:#2F6B49"><span>Promo code</span><span class="num">less ' + F.money(k.disc) + '</span></div>' : '') +
      '<div class="row total"><span>Total</span><span class="num">' + F.money(k.total) + '<small>' + F.usd(k.total) + '</small></span></div></div>';
  }
  function readFields() {            // typed values go into state without redrawing, so the keyboard never drops
    if (!sheet || !cart) return; var c = cart;
    $$('input, textarea', sheet.el).forEach(function (i) {
      var n = i.name; if (!n) return;
      if (n === 'news') c.d.news = i.checked; else if (n === 'name' || n === 'phone' || n === 'email') c.d[n] = i.value; else if (n === 'code' || n === 'invite') c.code = i.value; else if (n === 'notes') c.notes = i.value; else if (n === 'momo') c.momo = i.value; else c[n] = i.value;
    });
  }
  function checkDetails(c) {
    var e = {}; c.d.name = clean(c.d.name, 60); c.d.phone = clean(c.d.phone, 16); c.d.email = clean(c.d.email, 80);
    if (c.d.name.length < 2) e.name = 'Please tell us your name.';
    if (!phoneOk(c.d.phone)) e.phone = 'Enter a Ghana mobile number, like 024 000 0000.';
    if (c.d.email && !emailOk(c.d.email)) e.email = 'That email does not look right.';
    c.errors = e; return !Object.keys(e).length;
  }
  /* Promo codes are made by the team in the management system and shared with the website. HAUS10 is the standing sample. */
  function promoFor(code) {
    var hit = null; try { hit = S.findPromo(code); } catch (err) { }
    if (!hit && code === 'HAUS10') hit = { code: 'HAUS10', kind: 'percent', value: 10 };
    if (!hit) return null;
    var value = Math.max(0, Number(hit.value) || 0);
    return value ? { code: String(hit.code), kind: hit.kind === 'percent' ? 'percent' : 'amount', value: value } : null;
  }
  function firstBad() { var f = sheet && $('.field.is-bad input, .field.is-bad textarea', sheet.el); if (f) f.focus(); }
  function finishBooking() {
    var c = cart; if (!c || c.busy) return; var k = calc(c), ev = c.ev;
    if (!k.lines.length || k.seats > H.spacesLeft(ev) || !H.isOpen(ev)) { c.step = 'choose'; refreshSheet(); toast('Availability changed. Please check your choice.'); return; }
    // A code the team has paused or removed since it was applied no longer counts: show the full price first.
    if (c.promo && !promoFor(c.promo.code)) { c.promo = false; c.promoMsg = 'That code has ended, so the full price applies.'; c.step = 'choose'; refreshSheet(); toast('That promo code has ended.'); return; }
    c.busy = true; c.step = 'paying'; refreshSheet();
    setTimeout(function () {
      if (cart !== c) return;         // the sheet was closed while "paying": nothing is recorded
      var slot = ev.slots ? ev.slots.filter(function (s) { return s.id === c.slot; })[0] : null;
      c.booking = S.addBooking({ eventId: ev.id, lines: k.lines, addons: k.addons, slot: c.slot, slotLabel: slot ? slot.time : null, total: k.total, name: c.d.name, phone: c.d.phone, email: c.d.email,
        pay: k.total ? c.method : 'free', network: k.total && c.method === 'momo' ? c.network : null, source: 'App', notes: clean(c.notes, 240), consent: !!c.d.news, promo: c.promo ? c.promo.code : null, discount: k.disc || 0 });
      if (c.promo && k.disc) { try { S.usePromo(c.promo.code); } catch (err) { } }
      c.step = 'done'; c.busy = false; refreshSheet(); confetti(); render(true);
      var title = ev.kind === 'reservation' ? 'Table reserved' : 'Ticket ready';
      setTimeout(function () { notify(title, ev.title + ', ' + F.dayShort(ev.start) + ' at ' + (slot ? slot.time : F.time(ev.start)) + '. Your QR is in Tickets.', 'ticket/' + c.booking.ref); }, 2400);
    }, k.total ? 2100 : 900);
  }
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = document.createElement('canvas'); cv.className = 'confetti'; overlay.appendChild(cv);
    var w = cv.width = app.clientWidth, h = cv.height = app.clientHeight, ctx = cv.getContext('2d'), cols = ['#E2BD80', '#F4EDE0', '#B4512F', '#E5A93C', '#E9C6B6'], ps = [], t0 = null;
    for (var i = 0; i < 90; i++) ps.push({ x: w / 2 + (Math.random() - 0.5) * 60, y: h * 0.42, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 13 - 4, s: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length] });
    (function frame(t) {
      if (!t0) t0 = t; var el = t - t0; ctx.clearRect(0, 0, w, h);
      ps.forEach(function (p) { p.vy += 0.34; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - el / 2300); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
      if (el < 2300) requestAnimationFrame(frame); else cv.remove();
    })(performance.now());
  }

  /* ============================================================ OTHER SHEETS */
  function simpleSheet(state, renderFn, label) { cart = state; openSheet(renderFn, label); }
  function emailSheet() {
    var c = cart; return shell(c.edit ? 'My details' : 'Continue with email', field('name', 'Full name', c.d.name, { ac: 'name' }) + field('email', 'Email', c.d.email, { type: 'email', mode: 'email', ac: 'email' }) + field('phone', 'Mobile number', c.d.phone, { type: 'tel', mode: 'tel', ac: 'tel', ph: '024 000 0000', max: 16 }) +
      (c.edit ? '' : '<div class="note note--plain">In the real app we email you a six digit code. No password to remember.</div>'), '<button class="btn btn--block" data-act="save-profile">' + (c.edit ? 'Save' : 'Create my account') + '</button>');
  }
  function beautySheet() {
    var c = cart, s = c.svc;
    if (c.step === 'done') return shell('', '<div class="done"><div class="done__tick">' + ic('check') + '</div><h2>Request sent</h2><p style="margin-top:10px;color:var(--fg-2)">Nothing is booked until the team confirms.' + (s.consult ? ' ' + esc(s.name) + ' starts with a consultation.' : '') + ' You will hear from us here and on WhatsApp.</p></div>', '<div class="row"><button class="btn btn--ghost" data-act="close-sheet">Done</button><button class="btn grow" data-act="see-requests">See my requests</button></div>');
    var body = (s.consult ? '<div class="note">This service starts with a consultation, so the team can look at your hair before anything is booked.</div>' : '') +
      '<div class="block" style="margin-top:16px"><h2>First time with this service</h2><div class="seg"><button class="' + (c.first ? 'is-on' : '') + '" data-act="bfirst" data-v="1">Yes</button><button class="' + (!c.first ? 'is-on' : '') + '" data-act="bfirst" data-v="0">No</button></div></div>' +
      field('date', 'Preferred day', c.date, { type: 'date', min: c.minDate }) +
      '<div class="block" style="margin-top:18px"><h2>Time of day</h2><div class="seg">' + ['Morning', 'Midday', 'Afternoon'].map(function (t) { return '<button class="' + (c.time === t ? 'is-on' : '') + '" data-act="btime" data-v="' + t + '">' + t + '</button>'; }).join('') + '</div></div>' +
      field('notes', s.id === 'lash' ? 'Any sensitivities we should know about' : 'Tell us about your hair', c.notes, { area: true, ph: 'Optional', max: 300 }) +
      field('name', 'Your name', c.d.name, { ac: 'name' }) + field('phone', 'Mobile number', c.d.phone, { type: 'tel', mode: 'tel', ac: 'tel', ph: '024 000 0000', max: 16 });
    return shell(esc(s.name), body, '<button class="btn btn--block" data-act="beauty-send">Send my request</button>');
  }
  function requestSheet() {
    var c = cart, b = c.b;
    if (b.request) return shell('Your request', '<div class="note">You asked: ' + esc(b.request.type) + '.' + (b.request.note ? ' "' + esc(b.request.note) + '"' : '') + '</div><p style="margin-top:14px;color:var(--fg-2)">The team has it. Nothing changes on your ticket until they reply.</p>', '<button class="btn btn--block" data-act="close-sheet">Close</button>');
    return shell('Change or cancel', '<p style="color:var(--fg-2)">Tell the team what you need. They reply within a working day and nothing changes until they do.</p><div class="opts" style="margin-top:16px">' + ['Move to another date', 'Pass my ticket to a friend', 'Cancel my booking'].map(function (t) { return '<button class="opt' + (c.type === t ? ' is-on' : '') + '" data-act="rtype" data-v="' + t + '" aria-pressed="' + (c.type === t) + '"><span><strong>' + t + '</strong></span><span class="radio"></span></button>'; }).join('') + '</div>' + field('notes', 'Anything we should know', c.notes, { area: true, ph: 'Optional', max: 240 }), '<button class="btn btn--block" data-act="request-send"' + (c.type ? '' : ' disabled') + '>Send to the team</button>');
  }
  function confirmSheet() { var c = cart; return shell(c.title, '<p style="color:var(--fg-2)">' + c.text + '</p>', '<div class="row"><button class="btn btn--ghost grow" data-act="close-sheet">Keep it</button><button class="btn grow" style="--b-bg:var(--stop)" data-act="' + c.yes + '">' + c.yesLabel + '</button></div>'); }

  /* ============================================================ ACTIONS */
  var acts = {
    back: function () { if (history.length > 1 && cur && DETAIL[cur.name]) history.back(); else go('home'); },
    social: function (t) { S.setProfile({ name: 'Akosua Mensah', phone: '0245550147', email: 'akosua@example.com', via: t.getAttribute('data-via'), prefs: ['table', 'wellness'], notif: Object.assign({}, DEFAULT_NOTIF) }); setGuest(false); go('home'); toast('Signed in with ' + t.getAttribute('data-via') + ' · demonstration'); },
    'email-signin': function () { simpleSheet({ kind: 'email', d: { name: '', email: '', phone: '' }, errors: {} }, emailSheet, 'Continue with email'); },
    'edit-profile': function () { var p = profile(); simpleSheet({ kind: 'email', edit: true, d: { name: p.name, email: p.email || '', phone: p.phone || '' }, errors: {} }, emailSheet, 'My details'); },
    'save-profile': function () {
      readFields(); var c = cart, e = {}; c.d.name = clean(c.d.name, 60); c.d.email = clean(c.d.email, 80); c.d.phone = clean(c.d.phone, 16);
      if (c.d.name.length < 2) e.name = 'Please tell us your name.'; if (!emailOk(c.d.email)) e.email = 'Enter your email address.'; if (!phoneOk(c.d.phone)) e.phone = 'Enter a Ghana mobile number, like 024 000 0000.';
      c.errors = e; if (Object.keys(e).length) { refreshSheet(); firstBad(); return; }
      var old = profile() || {}; S.setProfile({ name: c.d.name, email: c.d.email, phone: c.d.phone, via: old.via || 'email', prefs: old.prefs || [], notif: old.notif || Object.assign({}, DEFAULT_NOTIF) }); setGuest(false);
      var edit = c.edit; closeSheet(); if (edit) { render(true); toast('Details saved'); } else go('home');
    },
    guest: function () { setGuest(true); go('home'); },
    signout: function () { S.setProfile(null); setGuest(false); location.hash = ''; render(); },
    'delete': function () { simpleSheet({ kind: 'confirm', title: 'Delete my account', text: 'This removes your profile and preferences. Tickets you have already paid for stay valid and are sent to your email. Apple and Google both require every app to offer this.', yes: 'delete-yes', yesLabel: 'Delete' }, confirmSheet, 'Delete my account'); },
    'delete-yes': function () { closeSheet(true); S.setProfile(null); setGuest(false); lsSet(INBOX, null); location.hash = ''; render(); toast('Account deleted'); },
    reset: function () { simpleSheet({ kind: 'confirm', title: 'Reset the demonstration', text: 'This clears every booking, request and saved evening made on this device, here and in the management system.', yes: 'reset-yes', yesLabel: 'Reset' }, confirmSheet, 'Reset'); },
    'reset-yes': function () { closeSheet(true); S.reset(); setGuest(false); try { localStorage.removeItem(INBOX); } catch (e) { /* ignore */ } location.hash = ''; render(); toast('Demonstration reset'); },
    download: function () { toast('Your data file is emailed to you in the real app'); },
    wallet: function () { toast('Wallet passes arrive with the store apps'); },
    notif: function (t) { var p = profile(); if (!p) return; p.notif[t.getAttribute('data-key')] = t.checked; S.setProfile(p); if (t.getAttribute('data-key') === 'news') toast(t.checked ? 'You will hear Haus news' : 'No marketing messages'); },
    pref: function (t) { var p = profile(); if (!p) return; p.prefs = p.prefs || []; var id = t.getAttribute('data-id'), i = p.prefs.indexOf(id); if (i > -1) p.prefs.splice(i, 1); else p.prefs.push(id); S.setProfile(p); t.classList.toggle('is-on', i === -1); t.setAttribute('aria-pressed', i === -1); },
    save: function (t) { var on = S.toggleSaved(t.getAttribute('data-id')); $$('[data-act="save"][data-id="' + t.getAttribute('data-id') + '"]').forEach(function (b) { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }); toast(on ? 'Saved for later' : 'Removed from saved'); },
    share: function (t) {
      var ev = H.eventById(t.getAttribute('data-id')); if (!ev) return; var url = location.href.split('#')[0].replace(/app\/(index\.html)?(\?.*)?$/, '') + 'event.html?id=' + ev.id;
      if (navigator.share) navigator.share({ title: ev.title + ' · Bēsia Haus', text: ev.line, url: url }).catch(function () { /* cancelled */ });
      else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast('Could not copy the link'); });
      else toast('Sharing is not available here');
    },
    'share-ticket': function () { toast('In the real app this sends a transfer link'); },
    'wo-day': function (t) { woState.day = t.getAttribute('data-day') ? Number(t.getAttribute('data-day')) : null; render(true); },
    'wo-cat': function (t) { woState.cat = t.getAttribute('data-cat'); render(true); },
    'wo-clear': function () { woState.cat = 'all'; woState.day = null; render(true); },
    'tk-tab': function (t) { tkTab = t.getAttribute('data-tab'); render(true); },
    book: function (t) { var ev = H.eventById(t.getAttribute('data-id')); if (ev) startBooking(ev); },
    'close-sheet': function () { if (cart && cart.step === 'paying') return; closeSheet(); },
    step: function (t) {
      readFields(); var c = cart, key = t.getAttribute('data-key'), id = t.getAttribute('data-id'), d = Number(t.getAttribute('data-d'));
      if (key === 'guests') c.guests = Math.max(1, Math.min(guestMax(c), c.guests + d)); else c[key][id] = Math.max(0, (c[key][id] || 0) + d);
      var k = calc(c); c.ev.addons.forEach(function (a) { if ((c.addons[a.id] || 0) > Math.max(0, k.seats)) c.addons[a.id] = k.seats; });   // add-ons never outnumber guests
      if (!k.tix) { c.promo = false; c.promoMsg = null; }
      refreshSheet('[data-act="step"][data-key="' + key + '"][data-id="' + id + '"][data-d="' + d + '"]:not([disabled])');
    },
    slot: function (t) { readFields(); cart.slot = t.getAttribute('data-id'); cart.guests = Math.min(cart.guests, Math.max(1, guestMax(cart))); refreshSheet(); },
    promo: function () {
      readFields(); var c = cart, v = clean(c.code, 16).toUpperCase().replace(/[^A-Z0-9]/g, ''), hit = v ? promoFor(v) : null;
      if (!v) { c.promoMsg = 'Enter a code first.'; }
      else if (hit) { c.promo = hit; c.code = hit.code; c.promoMsg = (hit.kind === 'percent' ? hit.value + ' percent' : F.money(hit.value)) + ' off your tickets.'; }
      else { c.promoMsg = 'That code is not valid.'; }
      refreshSheet();
    },
    invite: function () {
      readFields(); var c = cart; if (Date.now() < c.lockedUntil) return;
      if (clean(c.code, 12).toUpperCase() === String(c.ev.inviteCode).toUpperCase()) { c.unlocked = true; c.code = ''; c.errors = {}; refreshSheet(); toast('Welcome. Your invitation is confirmed.'); return; }
      c.tries++; c.errors = { invite: 'That code does not match an invitation.' };
      if (c.tries >= 5) { c.tries = 0; c.lockedUntil = Date.now() + 30000; c.errors = {}; setTimeout(function () { if (cart === c) refreshSheet(); }, 30100); }
      refreshSheet();
    },
    'to-details': function () { readFields(); if (!calc(cart).lines.length) return; cart.errors = {}; cart.step = 'details'; refreshSheet(); },
    'to-choose': function () { readFields(); cart.errors = {}; cart.step = 'choose'; refreshSheet(); },
    'to-details-back': function () { readFields(); cart.step = 'details'; refreshSheet(); },
    'to-pay': function () { readFields(); var c = cart; if (!checkDetails(c)) { refreshSheet(); firstBad(); return; } if (!c.momo) c.momo = c.d.phone; if (calc(c).total === 0) finishBooking(); else { c.step = 'pay'; refreshSheet(); } },
    method: function (t) { readFields(); cart.method = t.getAttribute('data-m'); refreshSheet(); },
    network: function (t) { readFields(); cart.network = t.getAttribute('data-n'); refreshSheet(); },
    pay: function () { readFields(); var c = cart; c.errors = {}; if (c.method === 'momo' && !phoneOk(c.momo)) { c.errors.momo = 'Enter the Mobile Money number to charge.'; refreshSheet(); firstBad(); return; } finishBooking(); },
    'view-ticket': function (t) { var ref = t.getAttribute('data-ref'); closeSheet(true); go('ticket/' + ref); },
    'wl-join': function () { readFields(); var c = cart, e = {}; c.d.name = clean(c.d.name, 60); if (c.d.name.length < 2) e.name = 'Please tell us your name.'; if (!phoneOk(c.d.phone)) e.phone = 'Enter a Ghana mobile number, like 024 000 0000.'; c.errors = e; if (Object.keys(e).length) { refreshSheet(); firstBad(); return; } S.joinWaitlist(c.ev.id, { name: c.d.name, phone: clean(c.d.phone, 16) }); c.step = 'wl-done'; refreshSheet(); render(true); },
    beauty: function (t) {
      var s = H.beauty.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0]; if (!s) return; var p = profile() || {}, m = new Date(); m.setDate(m.getDate() + 1);
      simpleSheet({ kind: 'beauty', svc: s, step: 'form', first: true, date: '', minDate: m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0') + '-' + String(m.getDate()).padStart(2, '0'), time: 'Morning', notes: '', d: { name: p.name || '', phone: p.phone || '' }, errors: {} }, beautySheet, 'Request ' + s.name);
    },
    bfirst: function (t) { readFields(); cart.first = t.getAttribute('data-v') === '1'; refreshSheet(); },
    btime: function (t) { readFields(); cart.time = t.getAttribute('data-v'); refreshSheet(); },
    'beauty-send': function () {
      readFields(); var c = cart; if (c.busy) return; var e = {}, d = c.date ? new Date(c.date + 'T12:00:00') : null; c.d.name = clean(c.d.name, 60);
      if (!d || isNaN(d)) e.date = 'Choose the day you would like.'; else if (c.date < c.minDate) e.date = 'Please choose a day from tomorrow onwards.'; else if (d.getDay() === 0) e.date = 'The studio is closed on Sundays.';
      if (c.d.name.length < 2) e.name = 'Please tell us your name.'; if (!phoneOk(c.d.phone)) e.phone = 'Enter a Ghana mobile number, like 024 000 0000.';
      c.errors = e; if (Object.keys(e).length) { refreshSheet(); firstBad(); return; }
      c.busy = true; S.addBeautyRequest({ serviceId: c.svc.id, service: c.svc.name, date: c.date, dateText: F.full(d), time: c.time, name: c.d.name, phone: clean(c.d.phone, 16), notes: clean(c.notes, 300), firstTime: c.first, consult: c.svc.consult, source: 'App' });
      c.step = 'done'; refreshSheet();
    },
    'see-requests': function () { closeSheet(true); tkTab = 'upcoming'; go('tickets'); },
    request: function (t) { var b = S.bookings().filter(function (x) { return x.ref === t.getAttribute('data-ref'); })[0]; if (b) simpleSheet({ kind: 'request', b: b, type: null, notes: '', errors: {} }, requestSheet, 'Change or cancel'); },
    rtype: function (t) { readFields(); cart.type = t.getAttribute('data-v'); refreshSheet(); },
    'request-send': function () { readFields(); var c = cart; if (!c.type || c.busy) return; c.busy = true; S.updateBooking(c.b.ref, { request: { type: c.type, note: clean(c.notes, 240), at: Date.now() } }); closeSheet(); render(true); toast('Sent to the team'); }
  };
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act], [data-go]'); if (!t || !app.contains(t)) return;
    if (t.tagName === 'INPUT' && t.type === 'checkbox') return;        // switches are handled on change
    if (t.hasAttribute('data-go')) { if (sheet) closeSheet(true); go(t.getAttribute('data-go')); return; }
    var fn = acts[t.getAttribute('data-act')]; if (fn) fn(t, e);
  });
  document.addEventListener('change', function (e) { var t = e.target; if (t && t.getAttribute && t.getAttribute('data-act') === 'notif') acts.notif(t); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && sheet && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); var b = $('.sheet__foot .btn:not(.btn--ghost):not([disabled])', sheet.el) || $('[data-act="promo"]:not([disabled])', sheet.el); if (e.target.name === 'code') b = $('[data-act="promo"]', sheet.el); if (b) b.click(); } });

  /* ============================================================ LIVE */
  var told = {};
  function once(key) { if (told[key]) return false; told[key] = 1; return true; }
  S.on(function (msg, remote) {
    if (!remote) return;                                   // our own changes redraw themselves
    var w = msg && msg.what;
    if (msg && msg.key === 'reset') { location.hash = ''; render(); return; }
    if (w && w.type === 'booking-update') {
      var b = S.myBookings().filter(function (x) { return x.ref === w.ref; })[0], ev = b && H.eventById(b.eventId);
      if (b && ev) {
        if (b.checkedIn && once(w.ref + 'in')) notify('Welcome to the house', 'You are checked in for ' + ev.title + '. Enjoy the evening.', 'ticket/' + b.ref);
        if (b.status === 'Refunded' && once(w.ref + 'rf')) notify('Refund on its way', F.money(b.total) + ' for ' + ev.title + ' goes back to how you paid, within a few working days.', 'ticket/' + b.ref);
        if (b.status === 'Cancelled' && once(w.ref + 'cx')) notify('Booking cancelled', 'Your booking for ' + ev.title + ' was cancelled by the team.', 'ticket/' + b.ref);
      }
    }
    if (w && w.type === 'beauty-update') {
      var q = S.beautyRequests().filter(function (x) { return x.ref === w.ref; })[0];
      if (q && /Approved/.test(q.status) && once(w.ref + 'ok')) notify('Appointment approved', q.service + ' on ' + (q.dateText || 'your chosen day') + '. A link to pay your deposit is on its way.', 'tickets');
      if (q && /Declined/.test(q.status) && once(w.ref + 'no')) notify('About your request', 'The team could not fit ' + q.service + ' in on that day. Please try another.', 'tickets');
    }
    if (w && w.type === 'event') { var ne = H.eventById(w.id); if (ne && once('ev' + w.id)) notify('New at the house', ne.title + ', ' + F.when(ne) + '.', 'event/' + ne.id); }
    if (w && w.type === 'event-state' && (w.state === 'cancelled' || w.state === 'postponed')) {
      var se = H.eventById(w.id); if (se && S.myBookings().some(function (x) { return x.eventId === w.id && x.status === 'Paid'; }) && once(w.id + w.state)) notify(w.state === 'cancelled' ? 'Event cancelled' : 'Event postponed', se.title + '. ' + (w.state === 'cancelled' ? 'Your refund starts automatically.' : 'Your ticket stays valid for the new date.'), 'tickets');
    }
    if (sheet && cart && cart.kind === 'booking' && cart.step !== 'paying' && cart.step !== 'done') refreshSheet();
    render(true);
  });

  var offPill = null;
  function online() { if (navigator.onLine === false) { if (!offPill) { offPill = document.createElement('div'); offPill.className = 'offline'; offPill.setAttribute('role', 'status'); offPill.textContent = 'Offline · your tickets still open'; overlay.appendChild(offPill); } } else if (offPill) { offPill.remove(); offPill = null; } }
  window.addEventListener('online', online); window.addEventListener('offline', online);

  /* ============================================================ STAGE */
  var bare = /[?&]bare=1/.test(location.search); if (bare) document.body.classList.add('bare');
  function fit() {
    if (window.innerWidth <= 760 && !bare) { device.style.removeProperty('--fit'); return; }
    var s = Math.min(1, (window.innerHeight - (bare ? 8 : 36)) / 844, bare ? (window.innerWidth - 8) / 390 : 1); device.style.setProperty('--fit', s.toFixed(4));
  }
  window.addEventListener('resize', fit); fit();
  function clock() { var d = new Date(), c = $('#clock'); if (c) c.textContent = (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0'); }
  clock(); setInterval(clock, 20000);
  (function stageQr() {
    var box = $('#stage-qr'); if (!box || !/^https?:$/.test(location.protocol) || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
    $('#stage-qr-code').innerHTML = H.qrSvg(location.href.split(/[?#]/)[0], 132); box.hidden = false;
  })();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(function () { /* the app works without it */ });

  window.addEventListener('hashchange', function () { render(); });
  /* One shared store: a message sent from the team management system appears
     here at once, and anything the team publishes or changes redraws the
     screen the guest is on (never while a sheet or checkout is open). */
  var LIVE_SCREENS = { home: 1, 'whats-on': 1, inbox: 1, saved: 1 };
  H.store.on(function (msg, remote) {
    if (!remote || !msg) return;
    try {
      if (msg.key === INBOX && msg.what && msg.what.type === 'inbox') { showBanner(clean(msg.what.title, 80), clean(msg.what.body, 240), 'inbox'); }
      if (msg.key === INBOX || msg.key === 'haus.events.v1' || msg.key === 'haus.eventState.v1' || msg.key === 'haus.site.v1') {
        var name = (location.hash.replace(/^#\//, '').split('/')[0]) || 'home';
        if (LIVE_SCREENS[name] && !sheet) render(true);
      }
    } catch (err) { /* a live update must never break the app */ }
  });
  online(); render();
})();
