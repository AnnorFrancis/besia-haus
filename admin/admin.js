/* ==========================================================================
   BĒSIA HAUS · team dashboard (demonstration build)

   Everything on this page is read from the one shared store in
   assets/js/haus-data.js. Nothing is copied and kept: when the store changes
   (here, in another tab, or in the customer app beside it) the visible
   section is painted again from the store.

   Contents
     1. Helpers            pure functions, testable without a browser
     2. Data access        careful reads from HAUS.store
     3. State              what the person has chosen on screen
     4. Building blocks    paint, pills, tables, toasts, dialog, drawer
     5. Sections           one shell and one fill per section
     6. Actions            everything a click, change or submit can do
     7. Routing and roles
     8. Live updates
   ========================================================================== */
(function (global) {
  'use strict';

  /* ======================================================================
     1. HELPERS (pure: no page, no store)
     ====================================================================== */

  var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  /* The one escape used for every typed or stored string before it becomes HTML.
     Long dashes are swapped for a hyphen so the house style holds for any text. */
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[&<>"']/g, function (c) { return ESCAPES[c]; });
  }

  function num(value) { var n = Number(value); return isFinite(n) ? n : 0; }
  function arr(value) { return Array.isArray(value) ? value : []; }
  function isObj(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function toDate(value) {
    if (value == null || value === '') return null;
    var d = value instanceof Date ? value : new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  /* 2026-12-04, in local time. Used to compare and group days. */
  function dayKey(value) {
    var d = toDate(value);
    return d ? d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) : '';
  }

  /* "2 minutes ago" */
  function relativeTime(at, now) {
    var then = toDate(at);
    if (!then) return '';
    var seconds = Math.max(0, Math.floor(((now == null ? Date.now() : now) - then.getTime()) / 1000));
    if (seconds < 60) return 'Just now';
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) return plural(minutes, 'minute', 'minutes') + ' ago';
    var hours = Math.floor(minutes / 60);
    if (hours < 24) return plural(hours, 'hour', 'hours') + ' ago';
    var days = Math.floor(hours / 24);
    return days === 1 ? 'Yesterday' : days + ' days ago';
  }

  /* One CSV cell. Always quoted; quotes doubled. A cell that begins with
     = + - @ (or a tab or return) gets a leading single quote, so a spreadsheet
     shows it as text and never runs it as a formula. */
  function csvCell(value) {
    var text = String(value == null ? '' : value);
    if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function toCSV(rows) {
    return arr(rows).map(function (row) { return arr(row).map(csvCell).join(','); }).join('\r\n');
  }

  /* Which rooms a room name uses. "The Main Room and Terrace" uses two;
     "The Whole House" uses all of them. */
  function roomsFor(roomName, spaces) {
    var name = String(roomName || '').toLowerCase();
    if (name.indexOf('whole house') > -1) return arr(spaces).map(function (s) { return s.id; });
    return arr(spaces).filter(function (s) {
      return name.indexOf(String(s.name).replace(/^The /, '').toLowerCase()) > -1;
    }).map(function (s) { return s.id; });
  }

  /* Pairs of calendar items that use the same room at overlapping times.
     Items marked `off` (cancelled, postponed, archived) never clash. */
  function findClashes(items, spaces) {
    var list = arr(items).filter(function (i) { return i && !i.off && toDate(i.start) && toDate(i.end); });
    var found = [];
    for (var a = 0; a < list.length; a++) {
      for (var b = a + 1; b < list.length; b++) {
        var x = list[a], y = list[b];
        if (!(x.start < y.end && y.start < x.end)) continue;
        var roomsY = roomsFor(y.room, spaces);
        var shared = roomsFor(x.room, spaces).filter(function (id) { return roomsY.indexOf(id) > -1; });
        if (!shared.length) continue;
        var space = arr(spaces).filter(function (s) { return s.id === shared[0]; })[0];
        found.push({ a: x, b: y, room: space ? space.name : x.room });
      }
    }
    return found;
  }

  /* The door check. Reads the text inside a ticket's QR code
     (BESIAHAUS|<reference>|<event>|<count>) and gives one of five answers:
     welcome, already, wrong-event, void, unknown.
     tools: { titleOf(eventId), guestsOf(booking), timeOf(ms) } */
  function checkCode(text, eventId, bookingList, tools) {
    var t = tools || {};
    var unknown = { kind: 'unknown', tone: 'stop', title: 'Not a Bēsia Haus ticket', detail: 'Ask the guest to open their ticket in the app, or find them by name in the list below.' };
    var parts = String(text == null ? '' : text).trim().split('|');
    if (parts.length !== 4 || parts[0] !== 'BESIAHAUS' || !parts[1] || !/^\d{1,4}$/.test(parts[3])) return unknown;
    var b = arr(bookingList).filter(function (x) { return x && x.ref === parts[1]; })[0];
    if (!b || b.eventId !== parts[2]) return unknown;
    var count = arr(b.lines).reduce(function (n, l) { return n + num(l.qty); }, 0);
    if (count !== Number(parts[3])) return unknown;
    var who = b.name + ' · ' + b.ref;
    if (b.status === 'Refunded' || b.status === 'Cancelled') {
      return { kind: 'void', tone: 'stop', ref: b.ref, title: 'This ticket was ' + (b.status === 'Refunded' ? 'refunded' : 'cancelled'), detail: who };
    }
    if (b.eventId !== eventId) {
      return { kind: 'wrong-event', tone: 'stop', ref: b.ref, title: 'This ticket is for another event: ' + (t.titleOf ? t.titleOf(b.eventId) : b.eventId), detail: who };
    }
    if (b.checkedIn) {
      var time = b.checkedInAt && t.timeOf ? t.timeOf(b.checkedInAt) : '';
      return { kind: 'already', tone: 'warn', ref: b.ref, title: 'Already checked in' + (time ? ' at ' + time : ''), detail: who };
    }
    var guests = t.guestsOf ? t.guestsOf(b) : count;
    return { kind: 'welcome', tone: 'ok', ref: b.ref, guests: guests, title: 'Welcome, ' + b.name + ' · ' + plural(guests, 'guest', 'guests'), detail: b.ref };
  }

  /* One phone number, one customer. 024 555 0114 and +233 24 555 0114 match. */
  function phoneKey(phone, name) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.indexOf('233') === 0) digits = '0' + digits.slice(3);
    return digits ? 'p:' + digits : 'n:' + String(name || '').trim().toLowerCase();
  }
  /* Sample rows carry no consent answer, so they vary in a fixed way. */
  function consentOf(record) {
    if (typeof record.consent === 'boolean') return record.consent;
    if (!record.sample) return false;
    var sum = 0, ref = String(record.ref || '');
    for (var i = 0; i < ref.length; i++) sum += ref.charCodeAt(i);
    return sum % 3 !== 0;
  }
  /* Customers, built from bookings and beauty requests, newest first.
     catOfEvent(eventId) returns the category id of an event (or ''). */
  function groupCustomers(bookingList, beautyList, catOfEvent) {
    var byKey = {}, order = [];
    function person(record) {
      var key = phoneKey(record.phone, record.name);
      if (!byKey[key]) {
        byKey[key] = { key: key, name: '', phone: '', bookings: 0, requests: 0, spent: 0, lastSeen: 0, cats: {}, consent: false };
        order.push(key);
      }
      var c = byKey[key], at = num(record.at);
      if (at >= c.lastSeen) { c.lastSeen = at; c.name = String(record.name || c.name || 'Guest'); c.phone = String(record.phone || c.phone || ''); }
      if (consentOf(record)) c.consent = true;
      return c;
    }
    arr(bookingList).forEach(function (b) {
      if (!isObj(b)) return;
      var c = person(b), cat = catOfEvent ? catOfEvent(b.eventId) : '';
      c.bookings += 1;
      if (b.status !== 'Cancelled' && b.status !== 'Refunded') c.spent += num(b.total);
      if (cat) c.cats[cat] = (c.cats[cat] || 0) + 1;
    });
    arr(beautyList).forEach(function (r) {
      if (!isObj(r)) return;
      var c = person(r);
      c.requests += 1;
      c.cats.beauty = (c.cats.beauty || 0) + 1;
    });
    return order.map(function (key) {
      var c = byKey[key], best = '', most = 0;
      Object.keys(c.cats).forEach(function (cat) { if (c.cats[cat] > most) { most = c.cats[cat]; best = cat; } });
      c.favourite = best;
      return c;
    }).sort(function (a, b) { return b.lastSeen - a.lastSeen; });
  }

  /* Checks a draft event. Returns { field: 'what is wrong' }; empty means fine.
     draft: { title, cat, date 'YYYY-MM-DD', start 'HH:MM', end 'HH:MM', capacity, price, line } */
  function validateEvent(draft, todayKey, allowedCats) {
    var d = draft || {}, errors = {};
    var title = String(d.title || '').trim();
    if (title.length < 3 || title.length > 80) errors.title = 'Give the event a title of 3 to 80 characters.';
    if (allowedCats && allowedCats.indexOf(d.cat) === -1) errors.cat = 'Choose a category.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) || !toDate(d.date + 'T12:00:00')) errors.date = 'Choose a date.';
    else if (d.date < todayKey) errors.date = 'The date cannot be in the past.';
    var time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!time.test(String(d.start || ''))) errors.start = 'Choose a start time.';
    if (!time.test(String(d.end || ''))) errors.end = 'Choose an end time.';
    else if (!errors.start && d.end <= d.start) errors.end = 'The end time must be after the start time.';
    var whole = /^\d+$/;
    if (!whole.test(String(d.capacity).trim()) || Number(d.capacity) < 1 || Number(d.capacity) > 1000) errors.capacity = 'Capacity is a whole number from 1 to 1000.';
    if (!whole.test(String(d.price).trim()) || Number(d.price) > 100000) errors.price = 'Price is a whole number from 0 to 100000. Use 0 for a free event.';
    if (String(d.line || '').trim().length > 160) errors.line = 'Keep the summary to 160 characters.';
    return errors;
  }

  /* Exposed for the checks that run outside a browser. */
  global.HAUS_ADMIN = {
    esc: esc, csvCell: csvCell, toCSV: toCSV, relativeTime: relativeTime, dayKey: dayKey,
    roomsFor: roomsFor, findClashes: findClashes, checkCode: checkCode,
    groupCustomers: groupCustomers, validateEvent: validateEvent
  };

  var doc = global.document;
  if (!doc || !doc.getElementById) return;          // no page: helpers only

  var H = global.HAUS;
  var mount = doc.getElementById('section');
  if (!H || !H.store) {
    if (mount) mount.textContent = 'The house data could not be loaded. Check that the shared files sit beside this page, then reload.';
    return;
  }
  var S = H.store;
  var EMBED = /(^|[?&])embed=1(&|$)/.test(String(global.location.search || '').replace(/^\?/, ''));
  var REDUCED = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ======================================================================
     2. DATA ACCESS (a broken record is skipped, never shown, never fatal)
     ====================================================================== */

  function readList(name) {
    try { return arr(S[name]()).filter(isObj); } catch (err) { return []; }
  }

  function bookings() {
    return readList('bookings').filter(function (b) { return typeof b.ref === 'string' && b.ref; }).map(function (b) {
      var copy = Object.assign({}, b);
      copy.eventId = String(b.eventId || '');
      copy.name = String(b.name || 'Guest');
      copy.phone = String(b.phone || '');
      copy.status = String(b.status || 'Paid');
      copy.total = num(b.total);
      copy.at = num(b.at);
      copy.lines = arr(b.lines).filter(isObj).map(function (l) {
        return { id: String(l.id || ''), name: String(l.name || l.id || 'Ticket'), qty: Math.max(0, Math.round(num(l.qty))), price: num(l.price) };
      }).filter(function (l) { return l.qty > 0; });
      copy.addons = arr(b.addons).filter(isObj);
      return copy;
    }).sort(function (a, b) { return b.at - a.at; });
  }
  function bookingByRef(ref) { return bookings().filter(function (b) { return b.ref === ref; })[0] || null; }
  function enquiries() {
    return readList('enquiries').filter(function (e) { return typeof e.ref === 'string' && e.ref; })
      .sort(function (a, b) { return num(b.at) - num(a.at); });
  }
  function beautyRequests() {
    return readList('beautyRequests').filter(function (r) { return typeof r.ref === 'string' && r.ref; })
      .sort(function (a, b) { return num(b.at) - num(a.at); });
  }
  function waitlist() {
    return readList('waitlist').filter(function (w) { return typeof w.eventId === 'string'; });
  }

  function allEvents() {
    var list;
    try { list = H.upcoming(null, { all: true }); } catch (err) { list = H.events; }
    return arr(list).filter(function (ev) {
      return isObj(ev) && typeof ev.id === 'string' && typeof ev.title === 'string' && toDate(ev.start) && toDate(ev.end) && num(ev.capacity) > 0 && Array.isArray(ev.tickets);
    });
  }
  function eventOf(id) { return allEvents().filter(function (ev) { return ev.id === id; })[0] || null; }
  function titleOf(id) { var ev = eventOf(id); return ev ? ev.title : 'An event no longer listed'; }
  function catIdOf(eventId) { var ev = eventOf(eventId); return ev ? ev.cat : ''; }
  function evState(id) { try { return S.eventState(id); } catch (err) { return 'published'; } }
  function leftOf(ev) {
    try {
      var left = H.spacesLeft(ev);
      if (isFinite(left)) return Math.max(0, left);
    } catch (err) { /* the store holds a damaged record: count from the clean list instead */ }
    var taken = bookings().filter(function (b) { return b.eventId === ev.id && !b.sample && b.status !== 'Cancelled'; })
      .reduce(function (n, b) { return n + guestsOf(b); }, 0);
    return Math.max(0, num(ev.capacity) - num(ev.soldBase) - taken);
  }
  function soldOf(ev) { return Math.max(0, num(ev.capacity) - leftOf(ev)); }
  function guestsOf(b) {
    var ev = eventOf(b.eventId);
    return b.lines.reduce(function (n, l) {
      var ticket = ev ? ev.tickets.filter(function (t) { return t.id === l.id; })[0] : null;
      return n + l.qty * ((ticket && num(ticket.seats)) || 1);
    }, 0);
  }
  function isVoid(b) { return b.status === 'Refunded' || b.status === 'Cancelled'; }

  /* ---- words for stored values ---- */
  var PAY = { momo: 'Mobile money', card: 'Card', cash: 'Cash', free: 'Free', comp: 'Free' };
  function payLabel(b) { return b.total === 0 && !PAY[b.pay] ? 'Free' : (PAY[String(b.pay || '').toLowerCase()] || 'Not recorded'); }
  function sourceLabel(b) { return ['App', 'Website', 'Team'].indexOf(b.source) > -1 ? b.source : 'Not recorded'; }
  function fromText(b) { return b.source === 'Team' ? 'added by the team' : b.source === 'App' || b.source === 'Website' ? 'from the ' + b.source : 'source not recorded'; }
  function linesText(b) { return b.lines.map(function (l) { return l.qty + ' × ' + l.name; }).join(', ') || 'No tickets recorded'; }
  function money(n) { return H.fmt.money(num(n)); }
  function cash(n) { return num(n) === 0 ? 'GHS 0' : H.fmt.money(num(n)); }      // for sums, where zero is not "Free"
  function whenText(d) { return H.fmt.dayShort(d) + ' ' + H.fmt.dateShort(d) + ' · ' + H.fmt.time(d); }
  function stamp(ms) { var d = toDate(ms); return d ? whenText(d) : 'Not recorded'; }
  function catColour(catId) {
    var c = H.catOf(catId).colour;
    return /^#[0-9a-f]{6}$/i.test(c) ? c : '#C79A5E';
  }

  /* ---- calendar: public events plus three sample entries the public never sees ---- */
  function nextDow(dow, hh, mm) {
    var d = new Date(); d.setHours(hh, mm || 0, 0, 0);
    var diff = (dow - d.getDay() + 7) % 7; if (diff === 0) diff = 7;
    d.setDate(d.getDate() + diff);
    return d;
  }
  function onDay(date, hh, mm) { var d = new Date(date); d.setHours(hh, mm || 0, 0, 0); return d; }
  function calendarItems() {
    var items = allEvents().map(function (ev) {
      var st = evState(ev.id);
      return { id: ev.id, title: ev.title, short: ev.title, room: ev.room, start: ev.start, end: ev.end, cat: ev.cat, state: st, off: st !== 'published', internal: false };
    });
    var salon = eventOf('night-salon-04');
    var friday = salon ? salon.start : nextDow(5, 20, 0);
    var monday = nextDow(1, 0, 0), tuesday = nextDow(2, 9, 0);
    items.push(
      { id: 'hold-kente', title: 'Hold · Kente Collective dinner', short: 'the Kente Collective hold', room: 'The Main Room', start: onDay(friday, 18, 30), end: onDay(friday, 23, 0), cat: 'private', state: 'Tentatively held', internal: true },
      { id: 'production-day', title: 'Production day · house photography', short: 'the production day', room: 'The Studio', start: tuesday, end: onDay(tuesday, 17, 0), cat: 'studio', state: 'Production day', internal: true },
      { id: 'closed-maintenance', title: 'Closed · maintenance', short: 'the maintenance closure', room: 'The Whole House', start: monday, end: onDay(monday, 23, 59), cat: 'private', state: 'Blackout day', internal: true }
    );
    return items.sort(function (a, b) { return a.start - b.start; });
  }
  function itemsOn(items, key) {
    var from = toDate(key + 'T00:00:00'); if (!from) return [];
    var to = new Date(from); to.setDate(to.getDate() + 1);
    return items.filter(function (i) { return i.start < to && i.end > from; });
  }

  /* ======================================================================
     3. STATE (choices on screen; never a copy of the data)
     ====================================================================== */

  var SECTIONS = [
    { id: 'overview',  name: 'Overview',  line: 'Today at a glance.' },
    { id: 'bookings',  name: 'Bookings',  line: 'Every ticket and reservation, in one list.' },
    { id: 'calendar',  name: 'Calendar',  line: 'Everything in the house, on one calendar.' },
    { id: 'events',    name: 'Events',    line: 'Create once. It appears on the website and in the app.' },
    { id: 'enquiries', name: 'Enquiries', line: 'Hire, partner and proposal requests, step by step.' },
    { id: 'door',      name: 'Door',      line: 'Check guests in on the night.' },
    { id: 'customers', name: 'Customers', line: 'Everyone who has booked, and what they like.' },
    { id: 'partners',  name: 'Partners',  line: 'Who we work with, and on what terms.' },
    { id: 'money',     name: 'Money',     line: 'Sales, deposits and refunds. Not full accounts.' },
    { id: 'settings',  name: 'Settings',  line: 'House details, team and roles.' }
  ];
  var ALL_IDS = SECTIONS.map(function (s) { return s.id; });
  var ROLES = [
    { id: 'Owner',      person: 'Dana', can: ALL_IDS },
    { id: 'Manager',    person: 'Kofi', can: ALL_IDS.filter(function (id) { return id !== 'money' && id !== 'settings'; }) },
    { id: 'Door staff', person: 'Esi',  can: ['door'] }
  ];
  var MOTIFS = ['arch', 'sun', 'rings', 'moon', 'table', 'steps', 'vinyl', 'weave'];
  var EVENT_CATS = H.categories.filter(function (c) { return c.id !== 'beauty' && c.id !== 'private'; });
  var GLOW_MS = 2400, UNDO_MS = 10000;

  var now0 = new Date();
  var state = {
    role: 'Owner',
    route: '',
    params: {},
    bk: { q: '', event: '', status: '', source: '' },
    cal: { mode: 'month', cursor: new Date(now0.getFullYear(), now0.getMonth(), 1), day: dayKey(now0) },
    ev: { composing: false, motif: 'arch' },
    en: { tab: 'pipeline', step: H.statuses[0] },
    door: { event: '', q: '', result: null, undo: {} },
    cu: { segment: 'all' },
    extraCats: [],
    tiles: null
  };
  var recent = {};        // key → time it stops glowing
  var counted = {};       // tiles that have already counted up
  function roleNow() { return ROLES.filter(function (r) { return r.id === state.role; })[0] || ROLES[0]; }
  function isRecent(key) { return !!recent[key] && recent[key] > Date.now(); }
  function glow(key) {
    recent[key] = Date.now() + GLOW_MS;
    setTimeout(refreshSoon, GLOW_MS + 60);
  }

  /* ======================================================================
     4. BUILDING BLOCKS
     ====================================================================== */

  function $(id) { return doc.getElementById(id); }
  function qsa(selector, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(selector)); }

  /* ---- paint: put HTML in a region only when it changed; never under a typing cursor ---- */
  var painted = {};       // region id → the HTML last put there
  var waiting = {};       // region id → HTML held back while someone types inside it
  function isTyping(el) {
    if (!el || el.readOnly || el.disabled) return false;
    if (el.tagName === 'TEXTAREA') return true;
    return el.tagName === 'INPUT' && ['checkbox', 'radio', 'button', 'submit'].indexOf(el.type) === -1;
  }
  function byFocusKey(root, key) {
    return qsa('[data-focus]', root).filter(function (el) { return el.getAttribute('data-focus') === key; })[0] || null;
  }
  function paint(id, html) {
    var node = $(id);
    if (!node || painted[id] === html) return;
    var active = doc.activeElement, inside = !!active && node.contains(active);
    if (inside && isTyping(active)) { waiting[id] = html; return; }
    var key = inside ? active.getAttribute('data-focus') : null;
    node.innerHTML = html;
    painted[id] = html;
    delete waiting[id];
    if (key) { var again = byFocusKey(node, key); if (again) again.focus({ preventScroll: true }); }
  }
  doc.addEventListener('focusout', function () {
    setTimeout(function () { Object.keys(waiting).forEach(function (id) { paint(id, waiting[id]); }); }, 0);
  });
  /* One bad record must never blank the page: each region is built on its own. */
  function region(id, build) {
    var html;
    try { html = build(); } catch (err) { html = notice('This part could not be shown. The rest of the page is unaffected.'); }
    paint(id, html);
  }

  /* ---- small pieces of HTML ---- */
  function notice(text) { return '<p class="empty">' + esc(text) + '</p>'; }
  function pill(label, tone) { return '<span class="pill' + (tone ? ' pill--' + tone : '') + '">' + esc(label) + '</span>'; }
  function statusPill(status) {
    var tone = /cancel|declin/i.test(status) ? 'stop' : /refund|postpon|await|held|review|new/i.test(status) ? 'warn' : /paid|confirm|approv|publish|complet/i.test(status) ? 'ok' : '';
    return pill(status || 'Not recorded', tone);
  }
  function catDot(catId) { return '<i class="dot" style="--cat:' + catColour(catId) + '" aria-hidden="true"></i>'; }
  function capacityBar(ev) {
    var sold = soldOf(ev), pct = Math.min(100, Math.round(sold / num(ev.capacity) * 100));
    return '<span class="bar" style="--cat:' + catColour(ev.cat) + '" role="img" aria-label="' + sold + ' of ' + num(ev.capacity) + ' places taken"><span style="width:' + pct + '%"></span></span>';
  }
  function leftText(ev) { var left = leftOf(ev); return left ? plural(left, 'place', 'places') + ' left' : 'Full'; }
  function chip(act, value, label, on, extra) {
    return '<button type="button" class="chip" data-act="' + act + '" data-value="' + esc(value) + '" data-focus="' + act + ':' + esc(value) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (extra || '') + '<span>' + esc(label) + '</span></button>';
  }
  function btn(label, act, o) {
    o = o || {};
    var ref = o.ref == null ? '' : String(o.ref);
    return '<button type="button" class="btn btn--sm ' + (o.cls || 'btn--line') + '" data-act="' + act + '"' +
      (ref ? ' data-ref="' + esc(ref) + '"' : '') + (o.value ? ' data-value="' + esc(o.value) + '"' : '') +
      ' data-focus="' + act + ':' + esc(ref) + ':' + esc(o.value || '') + '"' + (o.disabled ? ' disabled' : '') + '>' + esc(label) + '</button>';
  }
  function cell(label, html, cls) { return '<td data-label="' + esc(label) + '"' + (cls ? ' class="' + cls + '"' : '') + '><div class="cell">' + html + '</div></td>'; }
  function table(caption, cols, rows) {
    return '<div class="table-wrap"><table class="table"><caption class="sr-only">' + esc(caption) + '</caption><thead><tr>' +
      cols.map(function (c) { return '<th scope="col"' + (c.cls ? ' class="' + c.cls + '"' : '') + '>' + esc(c.label) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function fact(label, html) { return '<div class="fact"><dt>' + esc(label) + '</dt><dd>' + html + '</dd></div>'; }
  function field(label, control, o) {
    o = o || {};
    return '<label class="field' + (o.wide ? ' field--wide' : '') + '"><span class="field-label">' + esc(label) + '</span>' + control +
      (o.error ? '<span class="field-error" data-error="' + o.error + '"></span>' : '') + '</label>';
  }
  function options(list, selected) {
    return list.map(function (o) {
      return '<option value="' + esc(o.value) + '"' + (o.value === selected ? ' selected' : '') + (o.disabled ? ' disabled' : '') + '>' + esc(o.label) + '</option>';
    }).join('');
  }
  function panel(title, body, o) {
    o = o || {};
    return '<section class="panel glass--light' + (o.cls ? ' ' + o.cls : '') + '"><header class="panel-head"><div><h2 class="h3">' + esc(title) + '</h2>' +
      (o.line ? '<p class="small">' + esc(o.line) + '</p>' : '') + '</div>' + (o.aside || '') + '</header>' + body + '</section>';
  }

  /* HAUS.poster puts its text straight into the page, so it only ever receives
     text that has been escaped here. Titles of built-in events are the house's
     own markup; anything published by a person is treated as plain text. */
  function poster(ev, o) {
    var safe = {
      cat: H.catOf(ev.cat).id,
      motif: MOTIFS.indexOf(ev.motif) > -1 ? ev.motif : 'arch',
      no: esc(ev.no || ''),
      title: esc(ev.title),
      posterTitle: ev.custom || !ev.posterTitle ? esc(ev.title) : ev.posterTitle,
      start: toDate(ev.start)
    };
    return H.poster(safe, o || {});
  }

  /* ---- toasts ---- */
  function toast(text, o) {
    o = o || {};
    var box = $('toasts'); if (!box) return;
    var node = doc.createElement('div');
    node.className = 'toast glass' + (o.tone ? ' toast--' + o.tone : '');
    if (o.title) { var t = doc.createElement('p'); t.className = 'toast-title'; t.textContent = o.title; node.appendChild(t); }
    var p = doc.createElement('p'); p.className = 'toast-text'; p.textContent = String(text).replace(/[\u2013\u2014]/g, '-'); node.appendChild(p);
    var x = doc.createElement('button'); x.type = 'button'; x.className = 'toast-x'; x.setAttribute('aria-label', 'Dismiss this message'); x.textContent = '×';
    var gone = false;
    function dismiss() {
      if (gone) return; gone = true;
      node.classList.add('is-leaving');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, REDUCED ? 0 : 320);
    }
    x.addEventListener('click', dismiss);
    node.appendChild(x);
    box.appendChild(node);
    while (box.children.length > 3) box.removeChild(box.firstElementChild);
    setTimeout(dismiss, 6000);
  }

  /* ---- layers: the dialog, the drawer and the phone menu share one focus trap ---- */
  var layers = [];        // open overlays, top one last
  function focusables(root) {
    return qsa('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter(function (el) { return el.getClientRects().length > 0; });
  }
  function pushLayer(node, close) {
    var back = doc.activeElement;
    layers.push({ node: node, close: close, back: back, backKey: back && back.getAttribute ? back.getAttribute('data-focus') : null });
  }
  function popLayer(node) {
    for (var i = layers.length - 1; i >= 0; i--) {
      if (layers[i].node !== node) continue;
      var layer = layers.splice(i, 1)[0];
      var target = layer.back && layer.back.isConnected ? layer.back : (layer.backKey ? byFocusKey(doc, layer.backKey) : null);
      if (!target || !target.focus || target.getClientRects().length === 0) target = $('page-title');
      if (target) target.focus({ preventScroll: true });
      return;
    }
  }
  doc.addEventListener('keydown', function (e) {
    var top = layers[layers.length - 1];
    if (!top) return;
    if (e.key === 'Escape') { e.preventDefault(); top.close(); return; }
    if (e.key !== 'Tab') return;
    var list = focusables(top.node);
    if (!list.length) { e.preventDefault(); return; }
    var first = list[0], last = list[list.length - 1], inside = top.node.contains(doc.activeElement);
    if (e.shiftKey && (!inside || doc.activeElement === first)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (!inside || doc.activeElement === last)) { e.preventDefault(); first.focus(); }
  });

  /* ---- dialog: our own, in place of the browser's boxes ----
     ask({ title, text, ok, cancel, danger, input: { label, required } })
     resolves to null when the person backs out; otherwise true, or the typed text. */
  var dialogDone = null, dialogInput = null;
  function ask(o) {
    return new Promise(function (resolve) {
      if (dialogDone) dialogDone(null);
      var wrap = $('dialog');
      $('dialog-title').textContent = o.title;
      $('dialog-text').textContent = o.text || '';
      $('dialog-ok').textContent = o.ok || 'Confirm';
      $('dialog-ok').classList.toggle('btn--danger', !!o.danger);
      $('dialog-cancel').textContent = o.cancel || 'Go back';
      $('dialog-error').textContent = '';
      dialogInput = o.input || null;
      $('dialog-field').hidden = !dialogInput;
      $('dialog-input').value = '';
      if (dialogInput) $('dialog-label').textContent = dialogInput.label;
      dialogDone = function (value) {
        dialogDone = null;
        wrap.classList.remove('is-open');
        wrap.setAttribute('aria-hidden', 'true');
        popLayer(wrap);
        resolve(value);
      };
      wrap.classList.add('is-open');
      wrap.setAttribute('aria-hidden', 'false');
      pushLayer(wrap, function () { if (dialogDone) dialogDone(null); });
      (dialogInput ? $('dialog-input') : o.danger ? $('dialog-cancel') : $('dialog-ok')).focus();
    });
  }
  function dialogAccept() {
    if (!dialogDone) return;
    if (!dialogInput) { dialogDone(true); return; }
    var value = $('dialog-input').value.trim();
    if (dialogInput.required && value.length < 3) { $('dialog-error').textContent = 'Please add a few words first.'; $('dialog-input').focus(); return; }
    dialogDone(value);
  }

  /* ---- drawer: right-hand panel on a laptop, bottom sheet on a phone ----
     openDrawer({ title, render, live }) · render() returns the body HTML.
     A live drawer is painted again whenever the store changes. */
  var drawer = null;
  function paintDrawer() { if (drawer) region('drawer-body', drawer.render); }
  function openDrawer(o) {
    if (drawer) closeDrawer();
    drawer = { render: o.render, live: o.live !== false };
    $('drawer-title').textContent = o.title;
    delete painted['drawer-body'];
    paintDrawer();
    $('drawer').classList.add('is-open');
    $('drawer').setAttribute('aria-hidden', 'false');
    $('scrim').classList.add('is-open');
    pushLayer($('drawer'), closeDrawer);
    $('drawer-body').scrollTop = 0;
    $('drawer-close').focus();
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer = null;
    $('drawer').classList.remove('is-open');
    $('drawer').setAttribute('aria-hidden', 'true');
    $('scrim').classList.remove('is-open');
    popLayer($('drawer'));
  }

  /* ---- phone menu ---- */
  var menuOpen = false;
  function openMenu() {
    if (menuOpen) return; menuOpen = true;
    $('sidebar').classList.add('is-open'); $('nav-scrim').classList.add('is-open');
    $('menu-button').setAttribute('aria-expanded', 'true');
    pushLayer($('sidebar'), closeMenu);
    var first = focusables($('sidebar'))[0]; if (first) first.focus();
  }
  function closeMenu() {
    if (!menuOpen) return; menuOpen = false;
    $('sidebar').classList.remove('is-open'); $('nav-scrim').classList.remove('is-open');
    $('menu-button').setAttribute('aria-expanded', 'false');
    popLayer($('sidebar'));
  }

  /* ======================================================================
     5. SECTIONS
     Each section has a shell (built once when you arrive: the frame, the
     search boxes, the forms) and a fill (run on arrival and on every change
     in the store: the lists and numbers). Fills never touch a form.
     ====================================================================== */

  var VIEWS = {};

  /* ------------------------------------------------------------ Overview */
  var TILES = [
    { key: 'today',     label: 'Bookings today' },
    { key: 'week',      label: 'Sales this week', money: true },
    { key: 'enquiries', label: 'Enquiries waiting' },
    { key: 'beauty',    label: 'Appointments to approve' },
    { key: 'waitlist',  label: 'On the waitlist' }
  ];
  function tileValues() {
    var list = bookings(), today = dayKey(new Date()), weekAgo = Date.now() - 7 * 864e5;
    return {
      today: list.filter(function (b) { return dayKey(b.at) === today && b.status !== 'Cancelled'; }).length,
      week: list.filter(function (b) { return b.at >= weekAgo && b.status !== 'Cancelled'; }).reduce(function (n, b) { return n + b.total; }, 0),
      enquiries: enquiries().filter(function (e) { return e.status === 'New enquiry' || e.status === 'Under review'; }).length,
      beauty: beautyRequests().filter(function (r) { return r.status === 'Awaiting approval'; }).length,
      waitlist: waitlist().length
    };
  }
  function tile(def, value, bumped) {
    return '<article class="tile glass--light' + (bumped ? ' is-bumped' : '') + '">' +
      '<p class="tile-num num" data-count="' + value + '" data-key="' + def.key + '"' + (def.money ? ' data-money="1"' : '') + '>' + esc(def.money ? cash(value) : value) + '</p>' +
      '<p class="label">' + esc(def.label) + '</p></article>';
  }
  function countUp(root) {
    qsa('[data-count]', root).forEach(function (el) {
      var key = state.route + ':' + el.getAttribute('data-key');
      if (counted[key]) return;
      counted[key] = true;
      var target = num(el.getAttribute('data-count')), isMoney = el.hasAttribute('data-money');
      if (REDUCED || target === 0 || !global.requestAnimationFrame) return;
      var began = null;
      function step(t) {
        if (!el.isConnected || num(el.getAttribute('data-count')) !== target) return;
        if (began == null) began = t;
        var k = Math.min(1, (t - began) / 800), value = Math.round(target * (1 - Math.pow(1 - k, 3)));
        el.textContent = isMoney ? cash(value) : String(value);
        if (k < 1) global.requestAnimationFrame(step);
      }
      el.textContent = isMoney ? cash(0) : '0';
      global.requestAnimationFrame(step);
    });
  }
  function feedItems() {
    var items = [];
    bookings().forEach(function (b) {
      items.push({ key: 'booking:' + b.ref, at: b.at, cat: catIdOf(b.eventId), title: b.name + ' booked ' + titleOf(b.eventId), line: linesText(b) + ' · ' + money(b.total) + ' · ' + fromText(b) });
    });
    enquiries().forEach(function (e) {
      items.push({ key: 'enquiry:' + e.ref, at: num(e.at), cat: 'private', title: (e.name || 'Someone') + ' sent an enquiry', line: [e.type || 'Enquiry', e.org].filter(Boolean).join(' · ') });
    });
    beautyRequests().forEach(function (r) {
      items.push({ key: 'beauty:' + r.ref, at: num(r.at), cat: 'beauty', title: (r.name || 'Someone') + ' asked for an appointment', line: [r.service || 'Bēsia Beauty', r.status].filter(Boolean).join(' · ') });
    });
    waitlist().forEach(function (w) {
      items.push({ key: 'waitlist:' + w.eventId + ':' + num(w.at), at: num(w.at), cat: catIdOf(w.eventId), title: (w.name || 'A guest') + ' joined the waitlist', line: titleOf(w.eventId) });
    });
    return items.filter(function (i) { return i.at > 0; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 8);
  }
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }
  VIEWS.overview = {
    shell: function () {
      return '<p class="greeting" id="ov-greeting"></p>' +
        '<div class="tiles" id="ov-tiles"></div>' +
        '<div class="split">' +
          panel('Coming up', '<div class="rows" id="ov-coming"></div>', { line: 'The next five events and how full they are.' }) +
          panel('Latest', '<ol class="feed" id="ov-latest"></ol>', { line: 'Bookings and requests, as they arrive.', aside: '<span class="live"><i aria-hidden="true"></i>Live</span>' }) +
        '</div>';
    },
    fill: function () {
      region('ov-greeting', function () { return esc(greeting() + ', ' + roleNow().person); });
      region('ov-tiles', function () {
        var values = tileValues(), before = state.tiles;
        state.tiles = values;
        return TILES.map(function (def) { return tile(def, values[def.key], !!before && before[def.key] !== values[def.key]); }).join('');
      });
      countUp($('ov-tiles'));
      region('ov-coming', function () {
        var now = new Date();
        var next = allEvents().filter(function (ev) { var st = evState(ev.id); return ev.end > now && st !== 'archived' && st !== 'cancelled'; }).slice(0, 5);
        if (!next.length) return notice('Nothing is coming up. Publish an event in Events and it appears here.');
        return next.map(function (ev) {
          return '<a class="row coming" href="#/events?event=' + encodeURIComponent(ev.id) + '" data-focus="coming:' + esc(ev.id) + '">' +
            '<span class="row-main"><span class="row-title">' + catDot(ev.cat) + esc(ev.title) + '</span>' +
            '<span class="small">' + esc(whenText(ev.start)) + ' · ' + esc(ev.room) + (evState(ev.id) === 'postponed' ? ' · Postponed' : '') + '</span></span>' +
            '<span class="row-side">' + capacityBar(ev) + '<span class="small num">' + soldOf(ev) + ' of ' + num(ev.capacity) + ' · ' + esc(leftText(ev)) + '</span></span></a>';
        }).join('');
      });
      region('ov-latest', function () {
        var items = feedItems();
        if (!items.length) return '<li class="empty">Nothing yet. The next booking or request appears here by itself.</li>';
        return items.map(function (i) {
          return '<li class="feed-item' + (isRecent(i.key) ? ' is-new' : '') + '">' + catDot(i.cat || 'programming') +
            '<div><p class="feed-title">' + esc(i.title) + '</p><p class="small">' + esc(i.line) + '</p></div>' +
            '<time class="small feed-time" data-rel="' + i.at + '">' + esc(relativeTime(i.at)) + '</time></li>';
        }).join('');
      });
    }
  };

  /* ------------------------------------------------------------ Bookings */
  var BOOKING_COLS = [
    { label: 'Reference' }, { label: 'Guest' }, { label: 'Event' }, { label: 'Tickets' }, { label: 'Total', cls: 'is-num' },
    { label: 'Paid by', cls: 'col-paid' }, { label: 'Source' }, { label: 'Status' }, { label: 'Arrived', cls: 'col-arrived' }
  ];
  function filteredBookings() {
    var f = state.bk, q = f.q.trim().toLowerCase();
    return bookings().filter(function (b) {
      if (f.event && b.eventId !== f.event) return false;
      if (f.status && b.status !== f.status) return false;
      if (f.source && b.source !== f.source) return false;
      return !q || [b.name, b.phone, b.ref].some(function (v) { return String(v).toLowerCase().indexOf(q) > -1; }) ||
        (q.replace(/\D/g, '').length > 2 && b.phone.replace(/\D/g, '').indexOf(q.replace(/\D/g, '')) > -1);
    });
  }
  function arrivedHtml(b) {
    if (isVoid(b)) return '<span class="small">Not expected</span>';
    return b.checkedIn ? pill('Arrived', 'ok') : '<span class="small">Not yet</span>';
  }
  function bookingRow(b) {
    return '<tr class="is-clickable' + (isRecent('booking:' + b.ref) ? ' is-new' : '') + '" data-act="bk-open" data-ref="' + esc(b.ref) + '">' +
      cell('Reference', '<button type="button" class="link num" data-act="bk-open" data-ref="' + esc(b.ref) + '" data-focus="bk-open:' + esc(b.ref) + '">' + esc(b.ref) + '</button>' + (b.sample ? '<span class="tag">Sample</span>' : '')) +
      cell('Guest', '<span class="strong">' + esc(b.name) + '</span><span class="small num">' + esc(b.phone) + '</span>') +
      cell('Event', '<span class="with-dot">' + catDot(catIdOf(b.eventId)) + '<span>' + esc(titleOf(b.eventId)) + '</span></span>') +
      cell('Tickets', esc(linesText(b))) +
      cell('Total', '<span class="num">' + esc(money(b.total)) + '</span>', 'is-num') +
      cell('Paid by', esc(payLabel(b)), 'col-paid') +
      cell('Source', esc(sourceLabel(b))) +
      cell('Status', statusPill(b.status)) +
      cell('Arrived', arrivedHtml(b), 'col-arrived') + '</tr>';
  }
  VIEWS.bookings = {
    shell: function () {
      return '<div class="toolbar">' +
          '<label class="search"><span class="sr-only">Search bookings</span><input type="search" id="bk-search" data-input="bk-search" placeholder="Search by name, phone or reference" autocomplete="off" value="' + esc(state.bk.q) + '"></label>' +
          '<div class="toolbar-actions"><button type="button" class="btn btn--sm btn--line" data-act="bk-export" id="bk-export">Export</button>' +
          '<button type="button" class="btn btn--sm" data-act="bk-new" id="bk-new">New booking</button></div>' +
        '</div>' +
        '<div class="filters glass--light">' +
          '<div class="filter"><span class="label">Event</span><div class="chips" id="bk-events"></div></div>' +
          '<div class="filter"><span class="label">Status</span><div class="chips" id="bk-status"></div></div>' +
          '<div class="filter"><span class="label">Source</span><div class="chips" id="bk-source"></div></div>' +
        '</div>' +
        '<section class="panel glass--light panel--list"><p class="small list-count" id="bk-count" role="status"></p><div id="bk-list"></div></section>';
    },
    fill: function () {
      var f = state.bk;
      region('bk-events', function () {
        return chip('bk-event', '', 'All events', !f.event) + allEvents().map(function (ev) { return chip('bk-event', ev.id, ev.title, f.event === ev.id, catDot(ev.cat)); }).join('');
      });
      region('bk-status', function () {
        return chip('bk-status', '', 'Any status', !f.status) + ['Paid', 'Refunded', 'Cancelled'].map(function (s) { return chip('bk-status', s, s, f.status === s); }).join('');
      });
      region('bk-source', function () {
        return chip('bk-source', '', 'Any source', !f.source) + ['App', 'Website', 'Team'].map(function (s) { return chip('bk-source', s, s, f.source === s); }).join('');
      });
      var rows = [];
      region('bk-list', function () {
        rows = filteredBookings();
        if (!rows.length) return notice(bookings().length ? 'No bookings match this search and these filters.' : 'No bookings yet. The first ticket sold appears here.');
        return table('Bookings', BOOKING_COLS, rows.map(bookingRow));
      });
      region('bk-count', function () {
        var sum = rows.filter(function (b) { return !isVoid(b); }).reduce(function (n, b) { return n + b.total; }, 0);
        return esc(plural(rows.length, 'booking', 'bookings') + ' · ' + cash(sum) + ' in sales');
      });
    }
  };

  function bookingDrawer(ref) {
    return function () {
      var b = bookingByRef(ref);
      if (!b) return notice('This booking is no longer in the list.');
      var ev = eventOf(b.eventId), code = H.qrPayload(b);
      var slot = ev && b.slot ? arr(ev.slots).filter(function (s) { return s.id === b.slot; })[0] : null;
      var addons = b.addons.map(function (a) { return (num(a.qty) > 1 ? num(a.qty) + ' × ' : '') + String(a.name || a.id || 'Extra'); }).join(', ');
      var blocked = isVoid(b) ? 'A ' + b.status.toLowerCase() + ' booking cannot be checked in. The guest needs a new ticket.' : '';
      return '<div class="detail">' +
        '<div class="pills">' + statusPill(b.status) + pill(sourceLabel(b), 'brass') + (b.sample ? pill('Sample') : '') + (b.checkedIn && !isVoid(b) ? pill('Arrived', 'ok') : '') + '</div>' +
        '<h3 class="h3">' + esc(titleOf(b.eventId)) + '</h3>' +
        (ev ? '<p class="small">' + esc(whenText(ev.start)) + ' · ' + esc(ev.room) + '</p>' : '') +
        '<dl class="facts">' +
          fact('Guest', esc(b.name)) + fact('Phone', '<span class="num">' + esc(b.phone || 'Not given') + '</span>') +
          (b.email ? fact('Email', esc(b.email)) : '') +
          fact('Tickets', esc(linesText(b))) +
          (addons ? fact('Extras', esc(addons)) : '') +
          (slot ? fact('Seating', esc(slot.label + ' · ' + slot.time)) : '') +
          fact('Guests', String(guestsOf(b))) +
          fact('Total', '<span class="num">' + esc(money(b.total)) + '</span>') + fact('Paid by', esc(payLabel(b))) +
          fact('Booked', esc(stamp(b.at))) +
          fact('Arrived', b.checkedIn ? esc('Yes · ' + stamp(b.checkedInAt)) : 'Not yet') +
          fact('Marketing consent', consentOf(b) ? 'Yes' : 'No') +
        '</dl>' +
        '<div class="ticket"><div class="ticket-qr">' + (H.qrSvg ? H.qrSvg(code, 132) : '') + '</div>' +
          '<div class="ticket-code"><label class="field"><span class="field-label">Ticket code</span><input type="text" id="bk-code" readonly value="' + esc(code) + '"></label>' +
          btn('Copy code', 'bk-copy', { ref: b.ref }) + '<p class="small">Paste it into Door to test a scan.</p></div></div>' +
        '<div class="actions">' +
          btn(b.checkedIn ? 'Checked in' : 'Check in', 'bk-checkin', { ref: b.ref, cls: '', disabled: !!blocked || b.checkedIn }) +
          btn('Refund', 'bk-refund', { ref: b.ref, disabled: isVoid(b) || b.total === 0 }) +
          btn('Cancel booking', 'bk-cancel', { ref: b.ref, cls: 'btn--line btn--danger-line', disabled: b.status === 'Cancelled' }) +
        '</div>' +
        (blocked ? '<p class="small reason">' + esc(blocked) + '</p>' : '') +
        '<p class="small">In the real build a refund is sent through Paystack, back to the card or wallet that paid.</p>' +
      '</div>';
    };
  }

  /* The form the team uses to add a booking by hand. */
  function bookableEvents() {
    var now = new Date();
    return allEvents().filter(function (ev) { return ev.end > now && evState(ev.id) === 'published'; });
  }
  function ticketsFor(ev) { return ev ? ev.tickets.filter(function (t) { return isObj(t) && !t.soldOut; }) : []; }
  function maxQty(ev, ticket) {
    if (!ev || !ticket) return 0;
    var bySeats = Math.floor(leftOf(ev) / (num(ticket.seats) || 1));
    return Math.max(0, Math.min(bySeats, ticket.left == null ? bySeats : num(ticket.left), 20));
  }
  function newBookingForm() {
    var events = bookableEvents();
    if (!events.length) return notice('There is no published event to book. Publish one in Events first.');
    return '<form class="form" data-form="nb-save" id="nb-form" novalidate>' +
      field('Event', '<select name="eventId" id="nb-event" data-change="nb-sync">' + options(events.map(function (ev) { return { value: ev.id, label: ev.title + ' · ' + H.fmt.dateShort(ev.start) }; }), events[0].id) + '</select>', { error: 'eventId' }) +
      field('Ticket type', '<select name="ticket" id="nb-ticket" data-change="nb-sync"></select>', { error: 'ticket' }) +
      field('Quantity', '<input type="number" name="qty" id="nb-qty" min="1" step="1" value="1" inputmode="numeric" data-input="nb-sync">', { error: 'qty' }) +
      '<p class="small" id="nb-left" role="status"></p>' +
      field('Guest name', '<input type="text" name="name" maxlength="80" autocomplete="off">', { error: 'name' }) +
      field('Phone', '<input type="tel" name="phone" maxlength="20" autocomplete="off" placeholder="024 000 0000">', { error: 'phone' }) +
      field('Paid by', '<select name="pay" data-change="nb-sync">' + options([{ value: 'cash', label: 'Cash' }, { value: 'momo', label: 'Mobile money' }, { value: 'card', label: 'Card' }, { value: 'free', label: 'Complimentary' }], 'cash') + '</select>') +
      '<p class="form-total"><span class="label">Total</span><span class="num" id="nb-total"></span></p>' +
      '<button type="submit" class="btn btn--block">Add booking</button>' +
      '<p class="small">It is saved as a Team booking and takes the places at once.</p>' +
    '</form>';
  }
  function syncNewBooking() {
    var form = $('nb-form'); if (!form) return;
    var ev = eventOf(form.elements.eventId.value), select = form.elements.ticket, chosen = select.value;
    var list = ticketsFor(ev);
    var open = list.filter(function (t) { return maxQty(ev, t) > 0; });
    var pick = open.some(function (t) { return t.id === chosen; }) ? chosen : (open[0] || list[0] || {}).id;
    select.innerHTML = options(list.map(function (t) { return { value: t.id, label: t.name + ' · ' + money(t.price) + (maxQty(ev, t) < 1 ? ' · full' : ''), disabled: maxQty(ev, t) < 1 }; }), pick);
    var ticket = list.filter(function (t) { return t.id === select.value; })[0];
    var max = maxQty(ev, ticket), qty = Math.round(num(form.elements.qty.value));
    form.elements.qty.max = String(Math.max(1, max));
    $('nb-left').textContent = !ev ? '' : max < 1 ? 'No places left for this ticket.' : plural(leftOf(ev), 'place', 'places') + ' left at this event. You can add up to ' + max + ' of this ticket.';
    var free = form.elements.pay.value === 'free';
    $('nb-total').textContent = ticket && qty > 0 ? (free ? 'Complimentary' : money(ticket.price * qty)) : '';
  }

  /* ------------------------------------------------------------ Calendar */
  var WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function mondayOf(date) { var d = new Date(date); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
  function calEntry(item, clashing) {
    return '<span class="cal-entry' + (clashing ? ' is-clash' : '') + (item.internal ? ' is-internal' : '') + (item.off ? ' is-off' : '') + '" style="--cat:' + catColour(item.cat) + '">' +
      '<span class="cal-entry-text">' + (clashing ? '<span class="sr-only">Clash. </span>' : '') + esc(H.fmt.time(item.start)) + ' ' + esc(item.title) + '</span></span>';
  }
  function clashPair(x) {
    var first = x.a.internal && !x.b.internal ? x.b : x.a, second = first === x.a ? x.b : x.a;
    var text = first.short + ' and ' + second.short + '.';
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  VIEWS.calendar = {
    shell: function () {
      return '<div class="cal-layout">' +
        '<section class="panel glass--light cal-main">' +
          '<div class="cal-bar"><div class="cal-nav">' +
            '<button type="button" class="icon-btn" data-act="cal-step" data-value="-1" aria-label="Earlier">‹</button>' +
            '<button type="button" class="icon-btn" data-act="cal-step" data-value="1" aria-label="Later">›</button>' +
            '<button type="button" class="btn btn--sm btn--line" data-act="cal-today">Today</button>' +
            '<h2 class="h3" id="cal-title" aria-live="polite"></h2></div>' +
            '<div class="seg" id="cal-mode" role="group" aria-label="Calendar view"></div></div>' +
          '<div id="cal-body"></div>' +
          '<p class="small cal-note">Entries with a dashed edge are sample holds the public never sees. Google Calendar sync: on in the real build (one way, house to Google).</p>' +
        '</section>' +
        '<div class="cal-side">' +
          panel('Clashes', '<div class="rows" id="cal-clashes"></div>', { line: 'Two things in one room at one time.' }) +
          '<section class="panel glass--light"><header class="panel-head"><div><h2 class="h3" id="cal-day-title"></h2><p class="small">Everything on the day you picked.</p></div></header><div class="rows" id="cal-day"></div></section>' +
        '</div></div>';
    },
    fill: function () {
      var c = state.cal, items = [], clashes = [], clashIds = {};
      try {
        items = calendarItems();
        clashes = findClashes(items, H.spaces);
        clashes.forEach(function (x) { clashIds[x.a.id] = true; clashIds[x.b.id] = true; });
      } catch (err) { items = []; }
      var today = dayKey(new Date());
      region('cal-mode', function () {
        return [['month', 'Month'], ['week', 'Week list']].map(function (m) {
          return '<button type="button" class="seg-btn" data-act="cal-mode" data-value="' + m[0] + '" data-focus="cal-mode:' + m[0] + '" aria-pressed="' + (c.mode === m[0]) + '">' + m[1] + '</button>';
        }).join('');
      });
      region('cal-title', function () {
        if (c.mode === 'month') return esc(H.fmt.month(c.cursor) + ' ' + c.cursor.getFullYear());
        return esc('Week of ' + H.fmt.date(mondayOf(toDate(c.day + 'T12:00:00'))));
      });
      region('cal-body', function () {
        var html = '', d, key, list, i;
        if (c.mode === 'month') {
          var first = mondayOf(c.cursor);
          for (i = 0; i < 42; i++) {
            d = new Date(first); d.setDate(first.getDate() + i); key = dayKey(d); list = itemsOn(items, key);
            html += '<button type="button" class="cal-cell' + (d.getMonth() !== c.cursor.getMonth() ? ' is-out' : '') + (key === today ? ' is-today' : '') + '"' +
              ' data-act="cal-day" data-value="' + key + '" data-focus="cal-day:' + key + '" aria-pressed="' + (key === c.day) + '"' +
              ' aria-label="' + esc(H.fmt.full(d) + ', ' + plural(list.length, 'item', 'items')) + '">' +
              '<span class="cal-date num">' + d.getDate() + '</span>' +
              list.slice(0, 3).map(function (it) { return calEntry(it, clashIds[it.id]); }).join('') +
              (list.length > 3 ? '<span class="cal-more small">and ' + (list.length - 3) + ' more</span>' : '') + '</button>';
          }
          return '<div class="cal-week" aria-hidden="true">' + WEEKDAYS.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="cal-grid">' + html + '</div>';
        }
        var monday = mondayOf(toDate(c.day + 'T12:00:00'));
        for (i = 0; i < 7; i++) {
          d = new Date(monday); d.setDate(monday.getDate() + i); key = dayKey(d); list = itemsOn(items, key);
          html += '<button type="button" class="week-day' + (key === today ? ' is-today' : '') + '" data-act="cal-day" data-value="' + key + '" data-focus="cal-day:' + key + '" aria-pressed="' + (key === c.day) + '">' +
            '<span class="week-date"><span class="label">' + esc(H.fmt.dayShort(d)) + '</span><span class="num">' + d.getDate() + '</span></span>' +
            '<span class="week-items">' + (list.map(function (it) { return calEntry(it, clashIds[it.id]); }).join('') || '<span class="small">Nothing planned</span>') + '</span></button>';
        }
        return '<div class="week-list">' + html + '</div>';
      });
      region('cal-clashes', function () {
        if (!clashes.length) return notice('No clashes. Every room has one thing at a time.');
        return clashes.map(function (x) {
          return '<div class="row clash"><span class="row-main"><span class="row-title">' + esc(x.room + ' is double booked on ' + H.fmt.full(x.a.start)) + '</span>' +
            '<span class="small">' + esc(clashPair(x)) + '</span></span>' +
            btn('Show day', 'cal-day', { value: dayKey(x.a.start), ref: x.a.id }) + '</div>';
        }).join('');
      });
      region('cal-day-title', function () { var d = toDate(c.day + 'T12:00:00'); return esc(d ? H.fmt.full(d) : 'Pick a day'); });
      region('cal-day', function () {
        var list = itemsOn(items, c.day);
        if (!list.length) return notice('Nothing in the house on this day.');
        return list.map(function (it) {
          return '<div class="row' + (clashIds[it.id] ? ' clash' : '') + '">' + catDot(it.cat) + '<span class="row-main"><span class="row-title">' + esc(it.title) + '</span>' +
            '<span class="small">' + esc(H.fmt.time(it.start) + ' to ' + H.fmt.time(it.end) + ' · ' + it.room) + '</span>' +
            '<span class="pills">' + (it.internal ? pill(it.state, 'brass') + pill('Sample · not public') : statusPill(it.state.charAt(0).toUpperCase() + it.state.slice(1))) + (clashIds[it.id] ? pill('Clash', 'stop') : '') + '</span></span>' +
            (it.internal ? '' : '<a class="btn btn--sm btn--line" href="#/events?event=' + encodeURIComponent(it.id) + '" data-focus="cal-open:' + esc(it.id) + '">Open</a>') + '</div>';
        }).join('');
      });
    }
  };

  /* -------------------------------------------------------------- Events */
  var STATE_WORDS = { published: 'Published', postponed: 'Postponed', cancelled: 'Cancelled', archived: 'Archived' };
  function eventRow(ev) {
    var st = evState(ev.id), actions = '';
    if (st === 'published') actions = btn('Postpone', 'ev-state', { ref: ev.id, value: 'postponed' }) + btn('Cancel', 'ev-state', { ref: ev.id, value: 'cancelled' }) + btn('Archive', 'ev-state', { ref: ev.id, value: 'archived' });
    else actions = btn('Publish again', 'ev-state', { ref: ev.id, value: 'published' }) + (st !== 'archived' ? btn('Archive', 'ev-state', { ref: ev.id, value: 'archived' }) : '');
    if (ev.custom) actions += btn('Delete', 'ev-delete', { ref: ev.id, cls: 'btn--line btn--danger-line' });
    return '<article class="event-row' + (state.params.event === ev.id ? ' is-picked' : '') + (isRecent('event:' + ev.id) ? ' is-new' : '') + '" id="event-' + esc(ev.id) + '">' +
      '<div class="thumb">' + poster(ev, { bare: true }) + '</div>' +
      '<div class="event-main"><p class="small with-dot">' + catDot(ev.cat) + '<span>' + esc(H.catOf(ev.cat).name) + (ev.custom ? ' · published by the team' : '') + '</span></p>' +
        '<h3 class="row-title">' + esc(ev.title) + '</h3>' +
        '<p class="small">' + esc(whenText(ev.start) + ' · ' + ev.room) + '</p>' +
        '<p class="event-cap">' + capacityBar(ev) + '<span class="small num">' + soldOf(ev) + ' of ' + num(ev.capacity) + ' · ' + esc(leftText(ev)) + '</span></p></div>' +
      '<div class="event-side">' + statusPill(STATE_WORDS[st] || 'Published') + '<div class="actions">' + actions + '</div></div></article>';
  }
  function composer() {
    var soon = new Date(); soon.setDate(soon.getDate() + 14);
    return '<section class="panel glass--light composer" aria-labelledby="ev-composer-title">' +
      '<form class="composer-form" data-form="ev-publish" id="ev-form" novalidate>' +
        '<header class="panel-head"><div><h2 class="h3" id="ev-composer-title">New event</h2><p class="small">Fill it in once. Publishing puts it on the website and in the app.</p></div>' +
          '<button type="button" class="btn btn--sm btn--line" data-act="ev-close">Close</button></header>' +
        '<div class="form-grid">' +
          field('Title', '<input type="text" name="title" maxlength="80" autocomplete="off" data-input="ev-draft">', { wide: true, error: 'title' }) +
          field('Category', '<select name="cat" data-change="ev-draft">' + options(EVENT_CATS.map(function (c) { return { value: c.id, label: c.name }; }), EVENT_CATS[0].id) + '</select>', { error: 'cat' }) +
          field('Room', '<select name="room" data-change="ev-draft">' + options(H.spaces.map(function (s) { return { value: s.name, label: s.name }; }), H.spaces[0].name) + '</select>') +
          '<fieldset class="field field--wide"><legend class="field-label">Artwork</legend><div class="motifs" id="ev-motifs"></div></fieldset>' +
          field('Date', '<input type="date" name="date" min="' + dayKey(new Date()) + '" value="' + dayKey(soon) + '" data-input="ev-draft">', { error: 'date' }) +
          '<div class="pair">' + field('Start time', '<input type="time" name="start" value="19:00" data-input="ev-draft">', { error: 'start' }) +
            field('End time', '<input type="time" name="end" value="22:00" data-input="ev-draft">', { error: 'end' }) + '</div>' +
          field('Capacity', '<input type="number" name="capacity" min="1" max="1000" step="1" value="40" inputmode="numeric">', { error: 'capacity' }) +
          field('Ticket price in GHS', '<input type="number" name="price" min="0" max="100000" step="1" value="150" inputmode="numeric">', { error: 'price' }) +
          field('One-line summary', '<input type="text" name="line" maxlength="160" autocomplete="off">', { wide: true, error: 'line' }) +
        '</div>' +
        '<p class="warning" id="ev-warning" role="status"></p>' +
        '<div class="composer-foot"><button type="submit" class="btn">Publish</button><p class="small">A price of 0 makes it a free event with replies instead of tickets.</p></div>' +
      '</form>' +
      '<aside class="composer-preview"><p class="label">Live preview</p><div class="preview-poster" id="ev-preview"></div>' +
        '<p class="small">This is how it will look on the website and in the app.</p></aside>' +
    '</section>';
  }
  function readDraft() {
    var form = $('ev-form'); if (!form) return null;
    var el = form.elements;
    return { title: el.title.value.trim(), cat: el.cat.value, room: el.room.value, motif: state.ev.motif, date: el.date.value, start: el.start.value, end: el.end.value, capacity: el.capacity.value, price: el.price.value, line: el.line.value.trim() };
  }
  function paintMotifs() {
    var draft = readDraft(), box = $('ev-motifs'); if (!draft || !box) return;
    var key = doc.activeElement && box.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-focus') : null;
    box.innerHTML = MOTIFS.map(function (m) {
      return '<button type="button" class="motif" data-act="ev-motif" data-value="' + m + '" data-focus="ev-motif:' + m + '" aria-pressed="' + (m === state.ev.motif) + '" aria-label="Artwork: ' + m + '">' +
        '<span class="motif-art">' + H.poster({ cat: H.catOf(draft.cat).id, motif: m, title: '', no: '' }, { bare: true }) + '</span><span class="motif-name">' + m + '</span></button>';
    }).join('');
    if (key) { var again = byFocusKey(box, key); if (again) again.focus({ preventScroll: true }); }
  }
  function previewDraft() {
    var draft = readDraft(); if (!draft) return;
    var start = toDate(draft.date + 'T' + draft.start + ':00'), end = toDate(draft.date + 'T' + draft.end + ':00');
    $('ev-preview').innerHTML = poster({ custom: true, cat: draft.cat, motif: draft.motif, no: 'New', title: draft.title || 'Your event title', start: start });
    var warning = '';
    if (start && end && end > start) {
      var taken = findClashes([{ id: '__draft', title: draft.title, room: draft.room, start: start, end: end }].concat(calendarItems()), H.spaces)
        .filter(function (x) { return x.a.id === '__draft' || x.b.id === '__draft'; })
        .map(function (x) { return x.a.id === '__draft' ? x.b.title : x.a.title; });
      if (taken.length) warning = draft.room + ' is already in use at that time: ' + taken.join(', ') + '. You can still publish.';
    }
    $('ev-warning').textContent = warning;
  }
  function showErrors(form, errors) {
    var first = null;
    qsa('[data-error]', form).forEach(function (slot) {
      var name = slot.getAttribute('data-error'), message = errors[name] || '', control = form.elements[name];
      slot.textContent = message;
      if (control && control.setAttribute) { if (message) control.setAttribute('aria-invalid', 'true'); else control.removeAttribute('aria-invalid'); }
      if (message && !first && control && control.focus) first = control;
    });
    if (first) first.focus();
    return Object.keys(errors).length === 0;
  }
  VIEWS.events = {
    shell: function () {
      return '<div class="toolbar"><p class="small" id="ev-count" role="status"></p>' +
        '<div class="toolbar-actions"><button type="button" class="btn btn--sm" data-act="ev-new" id="ev-new">New event</button></div></div>' +
        '<div id="ev-composer">' + (state.ev.composing ? composer() : '') + '</div>' +
        '<section class="panel glass--light panel--list"><div class="event-list" id="ev-list"></div></section>';
    },
    after: function () {
      if (state.ev.composing) { paintMotifs(); previewDraft(); }
      var picked = state.params.event ? $('event-' + state.params.event) : null;
      if (picked && picked.scrollIntoView) picked.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
    },
    fill: function () {
      var list = [];
      region('ev-list', function () {
        list = allEvents();
        return list.length ? list.map(eventRow).join('') : notice('No events yet. Choose New event to publish the first one.');
      });
      region('ev-count', function () {
        var live = list.filter(function (ev) { return evState(ev.id) === 'published'; }).length;
        return esc(plural(list.length, 'event', 'events') + ' · ' + live + ' on sale now');
      });
    }
  };

  /* ----------------------------------------------------------- Enquiries */
  function enquiryCard(e) {
    return '<article class="card' + (isRecent('enquiry:' + e.ref) ? ' is-new' : '') + '">' +
      '<div class="card-top">' + pill(e.type || 'Enquiry', 'brass') + (e.sample ? '<span class="tag">Sample</span>' : '') + '</div>' +
      '<h4 class="row-title">' + esc(e.name || 'No name given') + '</h4>' +
      (e.org ? '<p class="small">' + esc(e.org) + '</p>' : '') +
      '<dl class="facts facts--tight">' + fact('When', esc(e.when || 'Not said')) + fact('Guests', num(e.guests) ? String(num(e.guests)) : 'Not said') + fact('Budget', esc(e.budget || 'Not said')) + '</dl>' +
      (e.note ? '<p class="note">' + esc(e.note) + '</p>' : '') +
      '<div class="card-foot"><label class="move"><span class="label">Move to</span><select data-change="en-move" data-ref="' + esc(e.ref) + '" data-focus="en-move:' + esc(e.ref) + '">' +
        options(H.statuses.map(function (s) { return { value: s, label: s }; }), e.status) + '</select></label>' +
        '<button type="button" class="link" data-act="en-open" data-ref="' + esc(e.ref) + '" data-focus="en-open:' + esc(e.ref) + '">Read in full</button></div></article>';
  }
  function enquiryDrawer(ref) {
    return function () {
      var e = enquiries().filter(function (x) { return x.ref === ref; })[0];
      if (!e) return notice('This enquiry is no longer in the list.');
      var rooms = arr(e.rooms).map(function (id) { var s = H.spaces.filter(function (x) { return x.id === id; })[0]; return s ? s.name : String(id); }).join(', ');
      return '<div class="detail"><div class="pills">' + pill(e.type || 'Enquiry', 'brass') + statusPill(e.status) + (e.sample ? pill('Sample') : '') + '</div>' +
        '<h3 class="h3">' + esc(e.name || 'No name given') + '</h3>' + (e.org ? '<p class="small">' + esc(e.org) + '</p>' : '') +
        '<dl class="facts">' + fact('Reference', '<span class="num">' + esc(e.ref) + '</span>') + fact('Received', esc(stamp(e.at))) +
          fact('When', esc(e.when || 'Not said')) + fact('Guests', num(e.guests) ? String(num(e.guests)) : 'Not said') + fact('Budget', esc(e.budget || 'Not said')) +
          (e.phone ? fact('Phone', '<span class="num">' + esc(e.phone) + '</span>') : '') + (e.email ? fact('Email', esc(e.email)) : '') +
          (rooms ? fact('Rooms', esc(rooms)) : '') + (arr(e.tech).length ? fact('Technical', esc(arr(e.tech).join(', '))) : '') +
          (e.catering ? fact('Catering', esc(e.catering)) : '') + (e.link ? fact('Link', esc(e.link)) : '') + '</dl>' +
        '<h4 class="label">Their note</h4><p class="note note--full">' + esc(e.note || 'No note was left.') + '</p>' +
        '<label class="field"><span class="field-label">Move to</span><select data-change="en-move" data-ref="' + esc(e.ref) + '" data-focus="en-move-drawer:' + esc(e.ref) + '">' +
          options(H.statuses.map(function (s) { return { value: s, label: s }; }), e.status) + '</select></label>' +
        '<p class="small">Nothing is confirmed until it reaches Confirmed.</p></div>';
    };
  }
  function appointmentCard(r) {
    var day = toDate(r.date ? r.date + 'T12:00:00' : null), waiting = r.status === 'Awaiting approval';
    return '<article class="card' + (isRecent('beauty:' + r.ref) ? ' is-new' : '') + '">' +
      '<div class="card-top">' + statusPill(r.status || 'Awaiting approval') + (r.consult ? pill('Consultation first', 'brass') : '') + '</div>' +
      '<h4 class="row-title">' + esc(r.service || 'Bēsia Beauty appointment') + '</h4>' +
      '<dl class="facts facts--tight">' + fact('Preferred', esc((day ? H.fmt.full(day) : (r.date || 'No date given')) + (r.time ? ' · ' + r.time : ''))) +
        fact('Name', esc(r.name || 'Not given')) + fact('Phone', '<span class="num">' + esc(r.phone || 'Not given') + '</span>') +
        fact('First visit', r.firstTime ? 'Yes' : 'No') + '</dl>' +
      (r.notes ? '<p class="note note--full">' + esc(r.notes) + '</p>' : '') +
      (r.reason ? '<p class="small">Reason given: ' + esc(r.reason) + '</p>' : '') +
      (waiting ? '<div class="actions">' + btn('Approve', 'ap-approve', { ref: r.ref, cls: '' }) + btn('Decline', 'ap-decline', { ref: r.ref }) + '</div>' : '') + '</article>';
  }
  function enquiryPane() {
    if (state.en.tab === 'appointments') return '<div class="cards" id="en-appts"></div>';
    return '<p class="callout">Nothing is confirmed until it reaches Confirmed. The house is the only one who confirms a booking.</p>' +
      '<div class="step-pick" id="en-steps"></div>' +
      '<div class="board" id="en-board" tabindex="0" role="group" aria-label="Enquiry pipeline, scroll sideways for more steps"></div>';
  }
  VIEWS.enquiries = {
    shell: function () {
      return '<div class="seg" id="en-tabs" role="group" aria-label="Enquiries or appointments"></div><div id="en-pane">' + enquiryPane() + '</div>';
    },
    fill: function () {
      var en = state.en;
      region('en-tabs', function () {
        var waitingAppts = beautyRequests().filter(function (r) { return r.status === 'Awaiting approval'; }).length;
        return [['pipeline', 'Pipeline', enquiries().length], ['appointments', 'Appointments', waitingAppts]].map(function (t) {
          return '<button type="button" class="seg-btn" data-act="en-tab" data-value="' + t[0] + '" data-focus="en-tab:' + t[0] + '" aria-pressed="' + (en.tab === t[0]) + '">' + t[1] + '<span class="count num">' + t[2] + '</span></button>';
        }).join('');
      });
      if (en.tab === 'appointments') {
        region('en-appts', function () {
          var list = beautyRequests();
          return list.length ? list.map(appointmentCard).join('') : notice('No appointment requests yet. Send one from the app or the Beauty page to see it arrive here.');
        });
        return;
      }
      var all = enquiries();
      region('en-steps', function () {
        return '<label class="field"><span class="field-label">Step</span><select data-change="en-step" data-focus="en-step">' +
          options(H.statuses.map(function (s) { return { value: s, label: s + ' (' + all.filter(function (e) { return e.status === s; }).length + ')' }; }), en.step) + '</select></label>';
      });
      region('en-board', function () {
        return H.statuses.map(function (step) {
          var cards = all.filter(function (e) { return e.status === step; });
          return '<section class="col' + (step === en.step ? ' is-current' : '') + '" aria-label="' + esc(step) + '"><header class="col-head"><h3 class="label">' + esc(step) + '</h3><span class="count num">' + cards.length + '</span></header>' +
            (cards.length ? cards.map(enquiryCard).join('') : '<p class="empty empty--col">Nothing at this step.</p>') + '</section>';
        }).join('');
      });
    }
  };

  /* ---------------------------------------------------------------- Door */
  function doorEvents() {
    var now = new Date();
    return allEvents().filter(function (ev) { var st = evState(ev.id); return st !== 'archived' && st !== 'cancelled' && ev.end > now; });
  }
  function doorEvent() {
    var list = doorEvents();
    var chosen = list.filter(function (ev) { return ev.id === state.door.event; })[0] || list[0] || null;
    state.door.event = chosen ? chosen.id : '';
    return chosen;
  }
  function doorRow(b) {
    var undo = state.door.undo[b.ref] > Date.now(), action;
    if (isVoid(b)) action = '<span class="small">' + esc(b.status) + ', no entry</span>';
    else if (b.checkedIn && undo) action = btn('Undo', 'door-undo', { ref: b.ref });
    else if (b.checkedIn) action = pill('Arrived ' + (b.checkedInAt ? H.fmt.time(new Date(b.checkedInAt)) : ''), 'ok');
    else action = btn('Check in', 'door-in', { ref: b.ref, cls: '' });
    return '<tr class="' + (isRecent('booking:' + b.ref) ? 'is-new' : '') + (b.checkedIn && !isVoid(b) ? ' is-in' : '') + '">' +
      cell('Guest', '<span class="strong">' + esc(b.name) + '</span><span class="small num">' + esc(b.phone) + '</span>') +
      cell('Tickets', esc(linesText(b))) +
      cell('Guests', '<span class="num">' + guestsOf(b) + '</span>', 'is-num') +
      cell('Reference', '<span class="num">' + esc(b.ref) + '</span>') +
      cell('At the door', action, 'is-action') + '</tr>';
  }
  VIEWS.door = {
    shell: function () {
      return '<div class="door-top">' +
        '<section class="panel glass--light door-count"><div id="door-picker"></div><div id="door-counter"></div></section>' +
        '<section class="panel glass--light door-scan">' +
          '<form class="scan-form" data-form="door-code" novalidate><label class="field"><span class="field-label">Scan or paste a ticket code</span>' +
          '<input type="text" id="door-code" name="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="BESIAHAUS|reference|event|guests"></label>' +
          '<button type="submit" class="btn btn--sm">Check code</button></form>' +
          '<div id="door-result" role="status" aria-live="assertive"></div>' +
          '<p class="small">On the night this is the phone camera. Codes are signed, so a screenshot of someone else\'s ticket cannot be reused after the first scan.</p>' +
        '</section></div>' +
        '<section class="panel glass--light panel--list">' +
          '<div class="toolbar toolbar--in"><label class="search"><span class="sr-only">Find a guest</span><input type="search" id="door-search" data-input="door-search" placeholder="Find a guest by name, phone or reference" autocomplete="off" value="' + esc(state.door.q) + '"></label>' +
          '<p class="small list-count" id="door-list-count" role="status"></p></div>' +
          '<div id="door-list"></div></section>';
    },
    fill: function () {
      var ev = null, list = [];
      try { ev = doorEvent(); list = ev ? bookings().filter(function (b) { return b.eventId === ev.id; }) : []; } catch (err) { list = []; }
      region('door-picker', function () {
        var events = doorEvents();
        if (!events.length) return notice('No event is coming up.');
        return '<label class="field"><span class="field-label">Event</span><select data-change="door-event" data-focus="door-event">' +
          options(events.map(function (e) { return { value: e.id, label: e.title + ' · ' + H.fmt.dayShort(e.start) + ' ' + H.fmt.dateShort(e.start) }; }), state.door.event) + '</select></label>';
      });
      region('door-counter', function () {
        if (!ev) return '';
        var expected = list.filter(function (b) { return !isVoid(b); });
        var total = expected.reduce(function (n, b) { return n + guestsOf(b); }, 0);
        var arrived = expected.filter(function (b) { return b.checkedIn; }).reduce(function (n, b) { return n + guestsOf(b); }, 0);
        return '<p class="counter"><span class="counter-num num">' + arrived + '</span><span class="counter-of">of ' + total + ' arrived</span></p>' +
          '<span class="bar bar--lg" style="--cat:' + catColour(ev.cat) + '" role="img" aria-label="' + arrived + ' of ' + total + ' guests have arrived"><span style="width:' + (total ? Math.round(arrived / total * 100) : 0) + '%"></span></span>' +
          '<p class="small">' + esc(whenText(ev.start) + ' · ' + ev.room) + '. Guests on this list. The house has sold ' + soldOf(ev) + ' of ' + num(ev.capacity) + ' places; the demonstration holds the sample and live bookings only.</p>';
      });
      region('door-result', function () {
        var r = state.door.result;
        if (!r) return '';
        return '<div class="scan scan--' + r.tone + '"><p class="scan-title">' + esc(r.title) + '</p><p class="small">' + esc(r.detail || '') + '</p></div>';
      });
      var shown = [];
      region('door-list', function () {
        if (!ev) return notice('Choose an event to see its guest list.');
        var q = state.door.q.trim().toLowerCase();
        shown = list.filter(function (b) { return !q || [b.name, b.phone, b.ref].some(function (v) { return String(v).toLowerCase().indexOf(q) > -1; }); });
        if (!shown.length) return notice(list.length ? 'No guest matches that search.' : 'No one has booked this event yet. A booking made in the app appears here at once.');
        return table('Guest list', [{ label: 'Guest' }, { label: 'Tickets' }, { label: 'Guests', cls: 'is-num' }, { label: 'Reference' }, { label: 'At the door', cls: 'is-action' }], shown.map(doorRow));
      });
      region('door-list-count', function () { return ev ? esc(plural(shown.length, 'booking', 'bookings') + ' on the list') : ''; });
    }
  };

  /* ----------------------------------------------------------- Customers */
  var SEGMENTS = [
    { id: 'all',      label: 'All',               test: function () { return true; } },
    { id: 'wellness', label: 'Wellness regulars', test: function (c) { return c.favourite === 'wellness'; } },
    { id: 'table',    label: 'Table guests',      test: function (c) { return !!c.cats.table; } },
    { id: 'salon',    label: 'Night Salon',       test: function (c) { return !!c.cats['night-salon']; } },
    { id: 'beauty',   label: 'Beauty',            test: function (c) { return !!c.cats.beauty; } },
    { id: 'quiet',    label: 'No consent',        test: function (c) { return !c.consent; } }
  ];
  VIEWS.customers = {
    shell: function () {
      return '<div class="filters glass--light"><div class="filter"><span class="label">Group</span><div class="chips" id="cu-segments"></div></div></div>' +
        '<section class="panel glass--light panel--list"><p class="small list-count" id="cu-count" role="status"></p><div id="cu-list"></div></section>' +
        '<p class="small aside-line">Marketing messages only go to people who said yes.</p>';
    },
    fill: function () {
      var people = [];
      try { people = groupCustomers(bookings(), beautyRequests(), catIdOf); } catch (err) { people = []; }
      var segment = SEGMENTS.filter(function (s) { return s.id === state.cu.segment; })[0] || SEGMENTS[0];
      var shown = people.filter(segment.test);
      region('cu-segments', function () {
        return SEGMENTS.map(function (s) { return chip('cu-segment', s.id, s.label + ' (' + people.filter(s.test).length + ')', s.id === segment.id); }).join('');
      });
      region('cu-count', function () { return esc(plural(shown.length, 'customer', 'customers')); });
      region('cu-list', function () {
        if (!shown.length) return notice(people.length ? 'No one is in this group yet.' : 'No customers yet. The first booking creates the first customer.');
        return table('Customers', [{ label: 'Customer' }, { label: 'Bookings', cls: 'is-num' }, { label: 'Total spent', cls: 'is-num' }, { label: 'Last seen' }, { label: 'Favourite' }, { label: 'Marketing consent' }],
          shown.map(function (c) {
            var visits = c.bookings + (c.requests ? ' + ' + plural(c.requests, 'request', 'requests') : '');
            return '<tr>' + cell('Customer', '<span class="strong">' + esc(c.name) + '</span><span class="small num">' + esc(c.phone || 'No phone') + '</span>') +
              cell('Bookings', '<span class="num">' + esc(visits) + '</span>', 'is-num') +
              cell('Total spent', '<span class="num">' + esc(cash(c.spent)) + '</span>', 'is-num') +
              cell('Last seen', '<span data-rel="' + c.lastSeen + '">' + esc(relativeTime(c.lastSeen)) + '</span>') +
              cell('Favourite', c.favourite ? '<span class="with-dot">' + catDot(c.favourite) + '<span>' + esc(H.catOf(c.favourite).short) + '</span></span>' : '<span class="small">Not yet clear</span>') +
              cell('Marketing consent', c.consent ? pill('Yes', 'ok') : pill('No')) + '</tr>';
          }));
      });
    }
  };

  /* ------------------------------------------------------------ Partners */
  function inDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return H.fmt.date(d); }
  var PARTNERS = [
    { name: 'Araba Quaye',           kind: 'Chef',             model: 'Revenue share 70/30', last: 'The Long Table: Harmattan Supper', follow: 9,  status: 'Active' },
    { name: 'Low End Social',        kind: 'DJ collective',    model: 'Fixed hire',          last: 'Night Salon: Highlife, Rewired',   follow: 4,  status: 'Active' },
    { name: 'Selasi Adjei',          kind: 'Wellness teacher', model: 'Residency',           last: 'Sunday Sound Bath',                follow: 21, status: 'Active' },
    { name: 'Volta Botanical Drinks', kind: 'Brand sponsor',   model: 'In kind',             last: 'December Makers Market',           follow: 6,  status: 'Renewal due' },
    { name: 'Clay House Accra',      kind: 'Maker',            model: 'Co-produced',         last: 'Clay and Wine: Hand Building',     follow: 14, status: 'Active' },
    { name: 'Naa Dei',               kind: 'Facilitator',      model: 'Revenue share 70/30', last: 'No event yet',                     follow: 2,  status: 'In conversation' }
  ];
  var MODELS = [
    ['Fixed hire', 'The partner pays a set fee for the room and keeps the ticket income.'],
    ['Revenue share 70/30', 'Ticket income is split: seventy to the partner, thirty to the house. The split can be set per partner.'],
    ['Co-produced', 'The house and the partner share the costs and share what is left.'],
    ['Residency', 'A regular slot across a season, on terms agreed once.'],
    ['In kind', 'Product or services in place of money, valued and written down.']
  ];
  VIEWS.partners = {
    shell: function () {
      return '<div class="cards">' + PARTNERS.map(function (p) {
        return '<article class="card card--panel glass--light"><div class="card-top">' + pill(p.kind) + '<span class="tag">Sample</span></div>' +
          '<h3 class="row-title">' + esc(p.name) + '</h3><p>' + pill(p.model, 'brass') + '</p>' +
          '<dl class="facts facts--tight">' + fact('Last event', esc(p.last)) + fact('Next follow-up', esc(inDays(p.follow))) + fact('Status', statusPill(p.status)) + '</dl></article>';
      }).join('') + '</div>' +
      panel('Commercial models', '<dl class="models">' + MODELS.map(function (m) { return '<div class="model"><dt>' + pill(m[0], 'brass') + '</dt><dd>' + esc(m[1]) + '</dd></div>'; }).join('') + '</dl>', { line: 'Each partner is set to one of these. The terms can differ partner by partner.' }) +
      '<p class="small aside-line">Partners never sign in here. The house holds every booking.</p>';
    },
    fill: function () {}
  };

  /* --------------------------------------------------------------- Money */
  var FEE_RATE = 0.0195, OUTSTANDING_SAMPLE = 18500;
  VIEWS.money = {
    shell: function () {
      return '<div class="tiles tiles--four" id="mo-tiles"></div>' +
        '<div class="split">' + panel('Sales by category', '<div class="chart" id="mo-chart"></div>', { line: 'Paid bookings, this month.' }) +
          panel('Paystack fees', '<div id="mo-fee"></div>', { line: 'What card and mobile money payments cost.', aside: pill('Estimate', 'warn') }) + '</div>' +
        '<section class="panel glass--light panel--list"><header class="panel-head"><div><h2 class="h3">By event</h2><p class="small">Bookings held in this demonstration.</p></div></header><div id="mo-table"></div></section>';
    },
    fill: function () {
      var list = [], month = new Date().getMonth(), year = new Date().getFullYear();
      try { list = bookings(); } catch (err) { list = []; }
      var thisMonth = list.filter(function (b) { var d = new Date(b.at); return d.getMonth() === month && d.getFullYear() === year; });
      var paid = thisMonth.filter(function (b) { return b.status === 'Paid'; });
      var sales = paid.reduce(function (n, b) { return n + b.total; }, 0);
      var refunds = thisMonth.filter(function (b) { return b.status === 'Refunded'; }).reduce(function (n, b) { return n + b.total; }, 0);
      var orders = paid.filter(function (b) { return b.total > 0; }).length;
      region('mo-tiles', function () {
        var owed = enquiries().filter(function (e) { return e.status === 'Awaiting payment' || e.status === 'Awaiting agreement'; }).length;
        return [
          ['Sales this month', cash(sales), plural(paid.length, 'paid booking', 'paid bookings')],
          ['Refunds', cash(refunds), 'Sent back this month'],
          ['Outstanding balances', cash(OUTSTANDING_SAMPLE), 'Sample figure · ' + plural(owed, 'enquiry', 'enquiries') + ' awaiting payment or agreement'],
          ['Average order', cash(orders ? Math.round(sales / orders) : 0), 'Paid orders only']
        ].map(function (t) { return '<article class="tile glass--light"><p class="tile-num num">' + esc(t[1]) + '</p><p class="label">' + esc(t[0]) + '</p><p class="small">' + esc(t[2]) + '</p></article>'; }).join('');
      });
      region('mo-chart', function () {
        var byCat = {};
        paid.forEach(function (b) { var cat = catIdOf(b.eventId) || 'programming'; byCat[cat] = (byCat[cat] || 0) + b.total; });
        var max = Math.max.apply(null, EVENT_CATS.map(function (c) { return byCat[c.id] || 0; }).concat([1]));
        if (!sales) return notice('No paid bookings this month yet.');
        return EVENT_CATS.map(function (c) {
          var value = byCat[c.id] || 0;
          return '<div class="chart-row"><span class="chart-name">' + catDot(c.id) + esc(c.short) + '</span>' +
            '<span class="chart-track"><span class="chart-bar" style="--cat:' + catColour(c.id) + ';width:' + Math.max(value ? 2 : 0, Math.round(value / max * 100)) + '%"></span></span>' +
            '<span class="chart-value num">' + esc(cash(value)) + '</span></div>';
        }).join('');
      });
      region('mo-fee', function () {
        var fee = Math.round(sales * FEE_RATE);
        return '<p class="tile-num num">' + esc(cash(fee)) + '</p><p class="small">An estimate at 1.95 percent of ' + esc(cash(sales)) + ' in sales this month. The real figure comes from the Paystack statement.</p>';
      });
      region('mo-table', function () {
        var rows = allEvents().map(function (ev) {
          var mine = list.filter(function (b) { return b.eventId === ev.id && b.status !== 'Cancelled'; });
          if (!mine.length) return '';
          var gross = mine.reduce(function (n, b) { return n + b.total; }, 0);
          var back = mine.filter(function (b) { return b.status === 'Refunded'; }).reduce(function (n, b) { return n + b.total; }, 0);
          var tickets = mine.filter(function (b) { return b.status === 'Paid'; }).reduce(function (n, b) { return n + b.lines.reduce(function (m, l) { return m + l.qty; }, 0); }, 0);
          return '<tr>' + cell('Event', '<span class="with-dot">' + catDot(ev.cat) + '<span>' + esc(ev.title) + '</span></span>') +
            cell('Tickets sold', '<span class="num">' + tickets + '</span>', 'is-num') + cell('Gross', '<span class="num">' + esc(cash(gross)) + '</span>', 'is-num') +
            cell('Refunds', '<span class="num">' + esc(cash(back)) + '</span>', 'is-num') + cell('Net', '<span class="num strong">' + esc(cash(gross - back)) + '</span>', 'is-num') + '</tr>';
        }).filter(Boolean);
        if (!rows.length) return notice('No sales yet. The first paid booking appears here.');
        return table('Sales by event', [{ label: 'Event' }, { label: 'Tickets sold', cls: 'is-num' }, { label: 'Gross', cls: 'is-num' }, { label: 'Refunds', cls: 'is-num' }, { label: 'Net', cls: 'is-num' }], rows);
      });
    }
  };

  /* ------------------------------------------------------------ Settings */
  VIEWS.settings = {
    shell: function () {
      var c = H.config, w = String(c.whatsapp || '');
      var phone = w.length === 12 ? '+' + w.slice(0, 3) + ' ' + w.slice(3, 5) + ' ' + w.slice(5, 8) + ' ' + w.slice(8) : w;
      return '<div class="split">' +
        panel('House details', '<dl class="facts">' + fact('Name', esc(c.name)) + fact('Place', esc(c.place)) + fact('WhatsApp', '<span class="num">' + esc(phone) + '</span>') + fact('Email', esc(c.email)) +
          fact('USD display rate', '<span class="num">' + esc('1 USD = GHS ' + c.usdRate) + '</span>') + '</dl>', { line: 'Shown on the website and in the app.', aside: pill('Read only') }) +
        panel('Team and roles', table('Team and roles', [{ label: 'Role' }, { label: 'Person' }, { label: 'Can open' }], [
            '<tr>' + cell('Role', '<span class="strong">Owner</span>') + cell('Person', 'Dana') + cell('Can open', 'Everything') + '</tr>',
            '<tr>' + cell('Role', '<span class="strong">Manager</span>') + cell('Person', 'Kofi') + cell('Can open', 'Everything except Money and Settings') + '</tr>',
            '<tr>' + cell('Role', '<span class="strong">Door staff</span>') + cell('Person', 'Esi') + cell('Can open', 'Door only') + '</tr>'
          ]), { line: 'Try each one with the switch at the top of the page.', aside: pill('Sample people') }) +
      '</div><div class="split">' +
        panel('Categories', '<ul class="cat-list" id="se-cats"></ul>' +
          '<form class="inline-form" data-form="se-cat" novalidate><label class="field"><span class="field-label">Add category</span><input type="text" name="name" id="se-cat-name" maxlength="40" autocomplete="off" placeholder="For example, Haus Kids"></label>' +
          '<button type="submit" class="btn btn--sm btn--line">Add</button></form><p class="field-error" id="se-cat-error" role="alert"></p>' +
          '<p class="small">A category added here shows in this list for this session only. In the real build it is saved for everyone.</p>', { line: 'The kinds of evening the house runs.' }) +
        panel('Reset the demonstration', '<p>Clears every booking, enquiry, request and published event made during the presentation, and puts the samples back.</p>' +
          '<p><button type="button" class="btn btn--sm btn--line btn--danger-line" data-act="se-reset" id="se-reset">Reset the demonstration</button></p>', { line: 'Start clean before the next run through.' }) +
      '</div>';
    },
    fill: function () {
      region('se-cats', function () {
        return H.categories.map(function (c) { return '<li>' + catDot(c.id) + '<span class="strong">' + esc(c.name) + '</span><span class="small">' + esc(c.line) + '</span></li>'; }).join('') +
          state.extraCats.map(function (name) { return '<li><i class="dot" aria-hidden="true"></i><span class="strong">' + esc(name) + '</span><span class="small">Added in this session</span></li>'; }).join('');
      });
    }
  };

  /* ======================================================================
     6. ACTIONS (data-act on click, data-change, data-input, data-form)
     ====================================================================== */

  var busy = {};
  /* Runs a step that may wait for the dialog; a second click while it runs does nothing. */
  function once(key, el, work) {
    if (busy[key]) return;
    busy[key] = true;
    var focusKey = el ? el.getAttribute('data-focus') : null;
    if (el) el.disabled = true;
    Promise.resolve().then(work).catch(function () { toast('That did not go through. Please try again.', { tone: 'stop' }); }).then(function () {
      delete busy[key];
      if (el && el.isConnected) el.disabled = false;
      refreshNow();
      keepFocus(el, focusKey);
    });
  }
  /* After a repaint the button that was pressed may be a new element, or gone. */
  function keepFocus(el, focusKey) {
    var top = layers[layers.length - 1], active = doc.activeElement;
    if (active && active !== doc.body && (!top || top.node.contains(active))) return;
    var target = el && el.isConnected ? el : (focusKey ? byFocusKey(doc, focusKey) : null);
    if (!target || target.disabled || (top && !top.node.contains(target))) target = top ? focusables(top.node)[0] : $('page-title');
    if (target) target.focus({ preventScroll: true });
  }
  function checkIn(ref) { S.updateBooking(ref, { checkedIn: true, checkedInAt: Date.now() }); }
  function allowUndo(ref) {
    state.door.undo[ref] = Date.now() + UNDO_MS;
    setTimeout(refreshSoon, UNDO_MS + 60);
  }
  function setFilter(group, key) { return function (el) { state[group][key] = el.getAttribute('data-value') || ''; refreshNow(); }; }

  var ACTIONS = {
    /* shell */
    'menu': function () { if (menuOpen) closeMenu(); else openMenu(); },
    'menu-close': closeMenu,
    'drawer-close': closeDrawer,
    'dialog-cancel': function () { if (dialogDone) dialogDone(null); },
    'dialog-ok': dialogAccept,
    'role': function (el) { setRole(el.getAttribute('data-value')); },

    /* bookings */
    'bk-event': setFilter('bk', 'event'),
    'bk-status': setFilter('bk', 'status'),
    'bk-source': setFilter('bk', 'source'),
    'bk-open': function (el) {
      var ref = el.getAttribute('data-ref');
      openDrawer({ title: 'Booking ' + ref, render: bookingDrawer(ref) });
    },
    'bk-new': function () {
      openDrawer({ title: 'New booking', render: newBookingForm, live: false });
      syncNewBooking();
      var first = $('nb-event'); if (first) first.focus();
    },
    'bk-export': function () {
      var rows = filteredBookings();
      if (!rows.length) { toast('There is nothing to export for these filters.'); return; }
      var data = [['Reference', 'Guest', 'Phone', 'Email', 'Event', 'Tickets', 'Total (GHS)', 'Paid by', 'Source', 'Status', 'Arrived', 'Booked']].concat(rows.map(function (b) {
        return [b.ref, b.name, b.phone, b.email || '', titleOf(b.eventId), b.lines.map(function (l) { return l.qty + ' x ' + l.name; }).join('; '), b.total, payLabel(b), sourceLabel(b), b.status, b.checkedIn ? 'Yes' : 'No', new Date(b.at).toISOString()];
      }));
      try {
        var blob = new Blob(['﻿' + toCSV(data)], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob), a = doc.createElement('a');
        a.href = url; a.download = 'besia-haus-bookings-' + dayKey(new Date()) + '.csv';
        doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        toast(plural(rows.length, 'booking', 'bookings') + ' saved as a spreadsheet file.', { title: 'Exported' });
      } catch (err) { toast('The file could not be made in this browser.', { tone: 'stop' }); }
    },
    'bk-copy': function () {
      var input = $('bk-code'); if (!input) return;
      input.focus(); input.select();
      var done = function () { toast('Ticket code copied. Paste it into Door.'); };
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(input.value).then(done, function () { toast('Select the code and copy it by hand.'); });
      else { try { if (doc.execCommand('copy')) done(); } catch (err) { /* the code stays selected to copy by hand */ } }
    },
    'bk-checkin': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || isVoid(b) || b.checkedIn) return;
      checkIn(ref);
      refreshNow();
      keepFocus(null, 'bk-checkin:' + ref + ':');
      toast(b.name + ' is checked in.', { title: 'Arrived', tone: 'ok' });
    },
    'bk-refund': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || isVoid(b)) return;
      once('refund:' + ref, el, function () {
        return ask({ title: 'Refund this booking?', text: money(b.total) + ' goes back to ' + b.name + '. In the real build the refund is sent through Paystack.', ok: 'Refund', cancel: 'Keep the booking', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.updateBooking(ref, { status: 'Refunded', refundedAt: Date.now() });
          toast('Booking ' + ref + ' is marked as refunded.', { title: 'Refunded' });
        });
      });
    },
    'bk-cancel': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || b.status === 'Cancelled') return;
      once('cancel:' + ref, el, function () {
        return ask({ title: 'Cancel this booking?', text: 'The booking for ' + b.name + ' is cancelled and its ' + plural(guestsOf(b), 'place goes', 'places go') + ' back on sale.', ok: 'Cancel booking', cancel: 'Keep the booking', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.updateBooking(ref, { status: 'Cancelled', cancelledAt: Date.now() });
          toast('Booking ' + ref + ' is cancelled. The places are free again.', { title: 'Cancelled' });
        });
      });
    },

    /* calendar */
    'cal-step': function (el) {
      var by = Number(el.getAttribute('data-value')), c = state.cal;
      if (c.mode === 'month') c.cursor = new Date(c.cursor.getFullYear(), c.cursor.getMonth() + by, 1);
      else { var d = toDate(c.day + 'T12:00:00'); d.setDate(d.getDate() + by * 7); c.day = dayKey(d); c.cursor = new Date(d.getFullYear(), d.getMonth(), 1); }
      refreshNow();
    },
    'cal-today': function () { var d = new Date(); state.cal.day = dayKey(d); state.cal.cursor = new Date(d.getFullYear(), d.getMonth(), 1); refreshNow(); },
    'cal-mode': function (el) { state.cal.mode = el.getAttribute('data-value') === 'week' ? 'week' : 'month'; refreshNow(); },
    'cal-day': function (el) {
      var d = toDate(el.getAttribute('data-value') + 'T12:00:00'); if (!d) return;
      state.cal.day = dayKey(d); state.cal.cursor = new Date(d.getFullYear(), d.getMonth(), 1);
      refreshNow();
    },

    /* events */
    'ev-new': function () {
      if (state.ev.composing) { var t = $('ev-form'); if (t) t.elements.title.focus(); return; }
      state.ev.composing = true; state.ev.motif = 'arch';
      $('ev-composer').innerHTML = composer();
      paintMotifs(); previewDraft();
      $('ev-form').elements.title.focus();
    },
    'ev-close': function () { state.ev.composing = false; $('ev-composer').innerHTML = ''; var b = $('ev-new'); if (b) b.focus(); },
    'ev-motif': function (el) { state.ev.motif = el.getAttribute('data-value'); paintMotifs(); previewDraft(); },
    'ev-state': function (el) {
      var id = el.getAttribute('data-ref'), next = el.getAttribute('data-value'), ev = eventOf(id);
      if (!ev || !STATE_WORDS[next]) return;
      var words = {
        postponed: ['Postpone this event?', ev.title + ' stays listed as postponed and sales pause. In the real build every ticket holder is told at once.', 'Postpone'],
        cancelled: ['Cancel this event?', ev.title + ' comes off sale. In the real build every ticket holder is told and refunded.', 'Cancel event'],
        archived: ['Archive this event?', ev.title + ' leaves the website and the app. Its bookings are kept.', 'Archive'],
        published: ['Publish this event again?', ev.title + ' goes back on the website and in the app, on sale.', 'Publish again']
      }[next];
      once('state:' + id, el, function () {
        return ask({ title: words[0], text: words[1], ok: words[2], cancel: 'Leave it as it is', danger: next !== 'published' }).then(function (yes) {
          if (yes === null) return;
          S.setEventState(id, next);
          toast(ev.title + ' is now ' + STATE_WORDS[next].toLowerCase() + '.', { title: STATE_WORDS[next] });
        });
      });
    },
    'ev-delete': function (el) {
      var id = el.getAttribute('data-ref'), ev = eventOf(id);
      if (!ev || !ev.custom) return;
      var held = bookings().filter(function (b) { return b.eventId === id && !isVoid(b); }).length;
      once('delete:' + id, el, function () {
        return ask({ title: 'Delete this event?', text: ev.title + ' is removed from the website, the app and this list.' + (held ? ' It has ' + plural(held, 'booking', 'bookings') + ': cancel the event instead if guests need to be told.' : '') + ' This cannot be undone.', ok: 'Delete', cancel: 'Keep the event', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.removeEvent(id);
          toast(ev.title + ' was deleted.', { title: 'Deleted' });
        });
      });
    },

    /* enquiries */
    'en-tab': function (el) {
      state.en.tab = el.getAttribute('data-value') === 'appointments' ? 'appointments' : 'pipeline';
      $('en-pane').innerHTML = enquiryPane();
      ['en-appts', 'en-steps', 'en-board'].forEach(function (id) { delete painted[id]; });
      refreshNow();
    },
    'en-open': function (el) { openDrawer({ title: 'Enquiry', render: enquiryDrawer(el.getAttribute('data-ref')) }); },
    'ap-approve': function (el) {
      var ref = el.getAttribute('data-ref');
      once('approve:' + ref, el, function () {
        S.updateBeautyRequest(ref, { status: 'Approved · deposit link sent', decidedAt: Date.now() });
        toast('Approved. In the real build the guest now gets a deposit link.', { title: 'Appointment approved', tone: 'ok' });
      });
    },
    'ap-decline': function (el) {
      var ref = el.getAttribute('data-ref');
      once('decline:' + ref, el, function () {
        return ask({ title: 'Decline this request?', text: 'The guest is told kindly, with your reason.', ok: 'Decline', cancel: 'Go back', danger: true, input: { label: 'A short reason', required: true } }).then(function (reason) {
          if (reason === null) return;
          S.updateBeautyRequest(ref, { status: 'Declined', reason: String(reason).slice(0, 200), decidedAt: Date.now() });
          toast('The request was declined.', { title: 'Declined' });
        });
      });
    },

    /* door */
    'door-in': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || isVoid(b) || b.checkedIn) return;
      allowUndo(ref);
      checkIn(ref);
      refreshNow();
    },
    'door-undo': function (el) {
      var ref = el.getAttribute('data-ref');
      delete state.door.undo[ref];
      S.updateBooking(ref, { checkedIn: false, checkedInAt: null });
      refreshNow();
    },

    /* customers */
    'cu-segment': setFilter('cu', 'segment'),

    /* settings */
    'se-reset': function (el) {
      once('reset', el, function () {
        return ask({ title: 'Reset the demonstration?', text: 'Every booking, enquiry, request and published event from this presentation is cleared, here and in the app. The samples come back.', ok: 'Reset', cancel: 'Keep everything', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.reset();
          global.location.reload();
        });
      });
    }
  };

  var CHANGES = {
    'nb-sync': syncNewBooking,
    'ev-draft': function () { paintMotifs(); previewDraft(); },
    'en-step': function (el) { state.en.step = el.value; refreshNow(); },
    'en-move': function (el) {
      var ref = el.getAttribute('data-ref'), step = el.value;
      if (H.statuses.indexOf(step) === -1) return;
      state.en.step = step;                        // on a phone, follow the card to its new step
      glow('enquiry:' + ref);
      S.updateEnquiry(ref, { status: step });
      refreshNow();
      var moved = $('en-board') ? byFocusKey($('en-board'), 'en-move:' + ref) : null;
      if (moved && moved.scrollIntoView) moved.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      toast('Moved to ' + step + '.', { title: 'Enquiry updated' });
    },
    'door-event': function (el) { state.door.event = el.value; state.door.result = null; refreshNow(); }
  };

  var INPUTS = {
    'bk-search': function (el) { state.bk.q = el.value; refreshNow(); },
    'door-search': function (el) { state.door.q = el.value; refreshNow(); },
    'ev-draft': previewDraft,
    'nb-sync': syncNewBooking
  };

  var FORMS = {
    'nb-save': function (form) {
      var el = form.elements, ev = eventOf(el.eventId.value);
      var ticket = ticketsFor(ev).filter(function (t) { return t.id === el.ticket.value; })[0];
      var qty = Number(el.qty.value), name = el.name.value.trim(), phone = el.phone.value.trim(), max = maxQty(ev, ticket);
      var errors = {};
      if (!ev || evState(ev.id) !== 'published') errors.eventId = 'Choose an event that is on sale.';
      if (!ticket) errors.ticket = 'Choose a ticket type.';
      else if (max < 1) errors.ticket = 'There are no places left for this ticket.';
      else if (!/^\d+$/.test(el.qty.value.trim()) || qty < 1 || qty > max) errors.qty = 'Enter a whole number from 1 to ' + max + '.';
      if (name.length < 2 || name.length > 80) errors.name = 'Enter the guest\'s name.';
      var digits = phone.replace(/\D/g, '');
      if (!/^[+\d][\d\s]*$/.test(phone) || digits.length < 9 || digits.length > 13) errors.phone = 'Enter a phone number, digits only, for example 024 000 0000.';
      if (!showErrors(form, errors)) return;
      var submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      var free = el.pay.value === 'free';
      var saved = S.addBooking({
        eventId: ev.id, lines: [{ id: ticket.id, name: ticket.name, qty: qty, price: free ? 0 : num(ticket.price) }], addons: [], slot: null,
        total: free ? 0 : num(ticket.price) * qty, name: name, phone: phone, email: '', pay: el.pay.value, status: 'Paid', source: 'Team', consent: false
      });
      closeDrawer();
      toast(name + ' · ' + qty + ' × ' + ticket.name + ' · ' + money(saved.total), { title: 'Booking added', tone: 'ok' });
    },
    'ev-publish': function (form) {
      var draft = readDraft();
      var errors = validateEvent(draft, dayKey(new Date()), EVENT_CATS.map(function (c) { return c.id; }));
      if (!H.spaces.some(function (s) { return s.name === draft.room; })) draft.room = H.spaces[0].name;
      if (!showErrors(form, errors)) return;
      var submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      var price = Number(draft.price);
      var saved = S.addEvent({
        title: draft.title, posterTitle: esc(draft.title), cat: draft.cat, motif: MOTIFS.indexOf(draft.motif) > -1 ? draft.motif : 'arch',
        start: new Date(draft.date + 'T' + draft.start + ':00').toISOString(), end: new Date(draft.date + 'T' + draft.end + ':00').toISOString(),
        room: draft.room, capacity: Number(draft.capacity), price: price, line: draft.line, kind: price > 0 ? 'ticket' : 'rsvp'
      });
      state.ev.composing = false;
      $('ev-composer').innerHTML = '';
      if (saved && saved.id) { glow('event:' + saved.id); state.params = { event: saved.id }; }
      refreshNow();
      var row = saved && $('event-' + saved.id);
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
      toast('Published. It is live on the website and in the app now.', { title: draft.title, tone: 'ok' });
      var again = $('ev-new'); if (again) again.focus({ preventScroll: true });
    },
    'door-code': function (form) {
      var input = form.elements.code, ev = doorEvent();
      if (!input.value.trim()) { input.focus(); return; }
      var result = checkCode(input.value, ev ? ev.id : '', bookings(), { titleOf: titleOf, guestsOf: guestsOf, timeOf: function (ms) { return H.fmt.time(new Date(ms)); } });
      if (result.kind === 'welcome') { allowUndo(result.ref); checkIn(result.ref); }
      state.door.result = result;
      delete painted['door-result'];               // the same answer twice must still be read out
      input.value = '';
      refreshNow();
      input.focus();
    },
    'se-cat': function (form) {
      var input = form.elements.name, name = input.value.trim().replace(/\s+/g, ' ');
      var taken = H.categories.map(function (c) { return c.name; }).concat(state.extraCats).some(function (n) { return n.toLowerCase() === name.toLowerCase(); });
      $('se-cat-error').textContent = name.length < 3 ? 'Give the category a name of at least 3 characters.' : taken ? 'That category is already in the list.' : '';
      if (name.length < 3 || taken) { input.focus(); return; }
      state.extraCats.push(name);
      input.value = '';
      refreshNow();
      toast(name + ' was added for this session.', { title: 'Category added' });
    }
  };

  doc.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el || el.disabled) return;
    var act = ACTIONS[el.getAttribute('data-act')];
    if (!act) return;
    if (el.tagName === 'TR' && e.target.closest('button, a, select, input')) return;   // the control inside the row handles itself
    try { act(el, e); } catch (err) { toast('That did not go through. Please try again.', { tone: 'stop' }); }
  });
  doc.addEventListener('change', function (e) {
    var fn = e.target.getAttribute && CHANGES[e.target.getAttribute('data-change')];
    if (fn) { try { fn(e.target); } catch (err) { /* a bad value changes nothing */ } }
  });
  doc.addEventListener('input', function (e) {
    var fn = e.target.getAttribute && INPUTS[e.target.getAttribute('data-input')];
    if (fn) { try { fn(e.target); } catch (err) { /* keep typing */ } }
  });
  doc.addEventListener('submit', function (e) {
    var fn = e.target.getAttribute && FORMS[e.target.getAttribute('data-form')];
    e.preventDefault();
    if (fn) { try { fn(e.target); } catch (err) { toast('That could not be saved. Please check the form and try again.', { tone: 'stop' }); } }
  });
  $('dialog').addEventListener('mousedown', function (e) { if (e.target === $('dialog') && dialogDone) dialogDone(null); });
  if (global.matchMedia) {
    var wide = global.matchMedia('(min-width: 760px)');
    var onWide = function () { if (wide.matches && menuOpen) closeMenu(); };
    if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  }
  $('scrim').addEventListener('click', closeDrawer);
  $('nav-scrim').addEventListener('click', closeMenu);

  /* ======================================================================
     7. ROUTING AND ROLES
     ====================================================================== */

  function sectionOf(id) { return SECTIONS.filter(function (s) { return s.id === id; })[0] || null; }
  function parseHash() {
    var raw = String(global.location.hash || '').replace(/^#\/?/, ''), parts = raw.split('?'), params = {};
    (parts[1] || '').split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (kv[0]) { try { params[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); } catch (err) { /* skip a broken pair */ } }
    });
    return { id: parts[0].toLowerCase(), params: params };
  }
  function setHash(id) {
    var target = '#/' + id;
    if (global.location.hash === target) return;
    try { global.history.replaceState(null, '', target); } catch (err) { global.location.hash = target; }
  }

  function paintNav() {
    var can = roleNow().can;
    var links = SECTIONS.filter(function (s) { return can.indexOf(s.id) > -1; }).map(function (s) {
      return '<a class="nav-link" href="#/' + s.id + '"' + (s.id === state.route ? ' aria-current="page"' : '') + '><i class="macron" aria-hidden="true"></i><span>' + s.name + '</span></a>';
    }).join('');
    paint('nav', links);
    paint('tabs', links);
  }
  function paintRole() {
    var role = roleNow();
    $('who-chip').textContent = 'Demonstration · signed in as ' + role.person + ', ' + role.id;
    paint('role-switch', ROLES.map(function (r) {
      return '<button type="button" class="seg-btn" data-act="role" data-value="' + r.id + '" data-focus="role:' + r.id + '" aria-pressed="' + (r.id === role.id) + '">' + r.id + '</button>';
    }).join(''));
  }
  function setRole(id) {
    if (!ROLES.some(function (r) { return r.id === id; }) || id === state.role) return;
    state.role = id;
    if (drawer) closeDrawer();
    paintRole();
    if (roleNow().can.indexOf(state.route) === -1) { setHash(roleNow().can[0]); go(); }
    else { paintNav(); refreshNow(); }
    toast(id === 'Owner' ? 'The owner sees every section.' : id === 'Manager' ? 'A manager sees everything except Money and Settings.' : 'Door staff see the Door, and nothing else.', { title: 'Viewing as ' + id });
  }

  /* Show the section the address asks for, if this role may see it. */
  function go(first) {
    var asked = parseHash(), can = roleNow().can;
    var id = sectionOf(asked.id) && can.indexOf(asked.id) > -1 ? asked.id : can[0];
    if (id !== asked.id) setHash(id);
    var same = id === state.route;
    state.params = id === asked.id ? asked.params : {};
    state.route = id;
    if (menuOpen) closeMenu();
    if (same) { refreshNow(); if (VIEWS[id].after) VIEWS[id].after(); return; }
    if (drawer) closeDrawer();
    var section = sectionOf(id);
    $('page-title').textContent = section.name;
    $('page-line').textContent = section.line;
    doc.title = section.name + ' · Bēsia Haus team dashboard';
    doc.body.setAttribute('data-route', id);
    paintNav();
    painted = { nav: painted.nav, tabs: painted.tabs, 'role-switch': painted['role-switch'] };
    waiting = {};
    state.tiles = null;
    try { mount.innerHTML = VIEWS[id].shell(); } catch (err) { mount.innerHTML = notice('This section could not be shown. Choose another from the menu.'); }
    mount.classList.remove('is-entering'); void mount.offsetWidth; mount.classList.add('is-entering');
    refreshNow();
    if (VIEWS[id].after) { try { VIEWS[id].after(); } catch (err) { /* nothing to scroll to */ } }
    if (!first) { global.scrollTo(0, 0); $('page-title').focus({ preventScroll: true }); }
  }

  /* ======================================================================
     8. LIVE UPDATES
     ====================================================================== */

  var queued = false;
  function refreshNow() {
    var view = VIEWS[state.route];
    if (view) { try { view.fill(); } catch (err) { /* each region already guards itself */ } }
    if (drawer && drawer.live) paintDrawer();
  }
  function refreshSoon() {
    if (queued) return;
    queued = true;
    setTimeout(function () { queued = false; refreshNow(); }, 40);
  }

  /* What we have already seen, so a new arrival can be told apart. */
  var known = null;
  function snapshot() {
    var seen = {};
    bookings().forEach(function (b) { seen['booking:' + b.ref] = b; });
    enquiries().forEach(function (e) { seen['enquiry:' + e.ref] = e; });
    beautyRequests().forEach(function (r) { seen['beauty:' + r.ref] = r; });
    waitlist().forEach(function (w) { seen['waitlist:' + w.eventId + ':' + num(w.at)] = w; });
    return seen;
  }
  function announce(key, record) {
    var kind = key.split(':')[0];
    if (kind === 'booking') {
      toast(titleOf(record.eventId) + ' · ' + linesText(record) + ' · ' + money(record.total) + ' · ' + fromText(record), { title: 'New booking · ' + record.name, tone: 'new' });
    } else if (kind === 'enquiry') {
      toast([record.type || 'Enquiry', record.name, record.org].filter(Boolean).join(' · '), { title: 'New enquiry', tone: 'new' });
    } else if (kind === 'beauty') {
      toast([record.service || 'Bēsia Beauty', record.name, 'awaiting approval'].filter(Boolean).join(' · '), { title: 'New appointment request', tone: 'new' });
    } else {
      toast((record.name || 'A guest') + ' · ' + titleOf(record.eventId), { title: 'Joined the waitlist', tone: 'new' });
    }
  }
  function onStoreChange(msg, remote) {
    var seen;
    try { seen = snapshot(); } catch (err) { refreshSoon(); return; }
    if (!known || (msg && msg.key === 'reset')) { known = seen; refreshSoon(); return; }
    var fresh = Object.keys(seen).filter(function (key) { return !known[key]; });
    known = seen;
    fresh.forEach(function (key) { recent[key] = Date.now() + GLOW_MS; });
    if (fresh.length) setTimeout(refreshSoon, GLOW_MS + 60);
    if (remote) fresh.slice(0, 3).forEach(function (key) { try { announce(key, seen[key]); } catch (err) { /* a toast is never worth a crash */ } });
    refreshSoon();
  }
  S.on(onStoreChange);

  /* A safety net for browsers that do not pass messages between two windows
     opened straight from disk: look at the store once a second. */
  function signature() {
    try {
      var b = readList('bookings'), e = readList('enquiries'), r = readList('beautyRequests');
      return [b.length, b[0] && b[0].ref, b.filter(function (x) { return x.checkedIn; }).length, b.map(function (x) { return String(x.status).charAt(0); }).join(''),
        e.length, e.map(function (x) { return String(x.status).length; }).join(''), r.length, r.map(function (x) { return String(x.status).length; }).join(''),
        readList('waitlist').length, readList('customEvents').length, JSON.stringify(S.eventStates ? S.eventStates() : {})].join('|');
    } catch (err) { return ''; }
  }
  var lastSignature = signature();
  S.on(function () { lastSignature = signature(); });
  setInterval(function () {
    var current = signature();
    if (current === lastSignature) return;
    lastSignature = current;
    onStoreChange({ key: 'poll' }, true);
  }, 700);

  /* "2 minutes ago" keeps itself current. */
  setInterval(function () {
    qsa('[data-rel]').forEach(function (el) {
      var text = relativeTime(Number(el.getAttribute('data-rel')));
      if (el.textContent !== text) el.textContent = text;
    });
    if (state.route === 'overview') region('ov-greeting', function () { return esc(greeting() + ', ' + roleNow().person); });
  }, 30000);

  /* ---- start ---- */
  if (EMBED) { doc.documentElement.classList.add('is-embed'); setHash('overview'); }
  known = snapshot();
  paintRole();
  global.addEventListener('hashchange', function () { go(); });
  go(true);
})(typeof window !== 'undefined' ? window : globalThis);
