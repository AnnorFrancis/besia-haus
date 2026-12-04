/* ==========================================================================
   BĒSIA HAUS · team management system (demonstration build)

   Everything on this page is read from the one shared store in
   assets/js/haus-data.js. Nothing is copied and kept: when the store changes
   (here, in another tab, or in the customer app beside it) the visible
   section is painted again from the store.

   Contents
     1. Helpers            pure functions, testable without a browser
     2. Data access        careful reads from HAUS.store
     3. State              what the person has chosen on screen
     4. Building blocks    paint, pills, tables, toasts, dialog, drawer
     5. Sections           one shell and one fill per section, plus the charts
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
    var taken = bookings().filter(function (b) { return b.eventId === ev.id && !b.sample && !isVoid(b); })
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
  /* The category colours, lifted so they read on the dark ground. */
  var CAT_TONES = { programming: '#E2BD80', 'night-salon': '#C77BA6', wellness: '#A9BF93', table: '#DB7B55', studio: '#8E9FE0', private: '#B9A08A', beauty: '#E9B7A3' };
  function catColour(catId) { return CAT_TONES[H.catOf(catId).id] || '#E2BD80'; }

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


  /* ---- the newer parts of the store, read with the same care ---- */
  function isPhotoName(name) { return typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/i.test(name); }
  /* A photograph is only ever named from the house library, never a free address. */
  function photoUrl(name, small) { return H.img(isPhotoName(name) ? name : 'hero-table', !!small); }
  function photo(name, small) { return esc(photoUrl(name, small)); }
  function eventPhotoName(ev) { return ev && isPhotoName(ev.img) ? ev.img : H.catOf(ev ? ev.cat : '').img; }
  function eventPhoto(ev, small) { return photo(eventPhotoName(ev), small); }

  function siteNow() {
    var v = null;
    try { v = S.site(); } catch (err) { v = null; }
    if (!isObj(v)) v = {};
    var a = isObj(v.announce) ? v.announce : {};
    return {
      announce: { on: !!a.on, text: String(a.text || ''), link: String(a.link || '') },
      featured: String(v.featured || ''), heroLine: String(v.heroLine || ''), hero: arr(v.hero).filter(isPhotoName)
    };
  }
  function promos() {
    return readList('promos').filter(function (p) { return typeof p.code === 'string' && p.code; }).map(function (p) {
      return { code: String(p.code), kind: p.kind === 'amount' ? 'amount' : 'percent', value: num(p.value), note: String(p.note || ''),
        uses: Math.max(0, Math.round(num(p.uses))), active: p.active !== false, sample: !!p.sample };
    });
  }
  function promoText(p) { return p.kind === 'amount' ? cash(p.value) + ' off' : p.value + ' percent off'; }
  function promoCode(b) { return typeof b.promo === 'string' ? b.promo : isObj(b.promo) ? String(b.promo.code || '') : ''; }
  function campaigns() { return readList('campaigns').filter(function (c) { return num(c.at) > 0; }); }
  function subscribers() { return readList('subscribers').filter(function (s) { return typeof s.email === 'string' && s.email; }); }
  function activity() { return readList('activity').filter(function (a) { return num(a.at) > 0; }); }
  function guestNotes() { try { var m = S.guestNotes(); return isObj(m) ? m : {}; } catch (err) { return {}; } }
  /* Every action the team takes is written to the shared activity log. */
  function log(what) { try { S.log(roleNow().person, what); } catch (err) { /* the log is never worth a failed action */ } }
  function ticketCount(b) { return b.lines.reduce(function (n, l) { return n + l.qty; }, 0); }
  function sum(list, pick) { return list.reduce(function (n, x) { return n + num(pick(x)); }, 0); }

  /* Two sample guests wait for the class that is full, so the waitlist is never an empty room. */
  var SAMPLE_WAIT = [
    { eventId: 'mat-pilates', name: 'Akosua Frimpong', at: Date.now() - 3 * 3600000, sample: true },
    { eventId: 'mat-pilates', name: 'Kwabena Osei', at: Date.now() - 26 * 3600000, sample: true }
  ];
  function waitingFor(eventId) {
    return waitlist().filter(function (w) { return w.eventId === eventId; }).concat(SAMPLE_WAIT.filter(function (w) { return w.eventId === eventId; }));
  }
  function waitingAll() {
    return waitlist().concat(SAMPLE_WAIT.filter(function (w) { return !!eventOf(w.eventId); }));
  }

  /* The demonstration only holds the bookings made during it, so earlier days
     carry a fixed sample figure. It is the same on every visit, and every
     chart that uses it says so. Live bookings are added on top. */
  var DOW_SALES = [5200, 1800, 2400, 2900, 4100, 9800, 8600];     // Sunday to Saturday
  function sampleDay(daysAgo) {
    var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - daysAgo);
    var sales = Math.max(600, DOW_SALES[d.getDay()] + ((d.getDate() * 37) % 11 - 5) * 140);
    return { date: d, key: dayKey(d), sales: sales, tickets: Math.round(sales / 210) };
  }
  function salesByDay(days) {
    var live = {}, count = {}, out = [];
    bookings().forEach(function (b) {
      if (isVoid(b)) return;
      var k = dayKey(b.at);
      live[k] = (live[k] || 0) + b.total; count[k] = (count[k] || 0) + ticketCount(b);
    });
    for (var i = days - 1; i >= 0; i--) {
      var s = sampleDay(i);
      out.push({ date: s.date, key: s.key, today: i === 0, live: live[s.key] || 0,
        sales: (i === 0 ? 0 : s.sales) + (live[s.key] || 0), tickets: (i === 0 ? 0 : s.tickets) + (count[s.key] || 0) });
    }
    return out;
  }

  /* ======================================================================
     3. STATE (choices on screen; never a copy of the data)
     ====================================================================== */

  var SECTIONS = [
    { id: 'overview',  group: 'Tonight',   name: 'Overview',  line: 'The house right now: tonight, the numbers and what needs you.' },
    { id: 'bookings',  group: 'Tonight',   name: 'Bookings',  line: 'Every ticket and reservation, in one list.' },
    { id: 'door',      group: 'Tonight',   name: 'Door',      line: 'Check guests in on the night.' },
    { id: 'calendar',  group: 'Tonight',   name: 'Calendar',  line: 'Everything in the house, on one calendar.' },
    { id: 'events',    group: 'Programme', name: 'Events',    line: 'Create once. It appears on the website and in the app.' },
    { id: 'enquiries', group: 'Programme', name: 'Enquiries', line: 'Hire, partner and proposal requests, step by step.' },
    { id: 'partners',  group: 'Programme', name: 'Partners',  line: 'Who we work with, and on what terms.' },
    { id: 'guests',    group: 'Guests',    name: 'Guests',    line: 'The guest book: who comes, what they like and how to reach them.' },
    { id: 'messages',  group: 'Guests',    name: 'Messages',  line: 'Write once and send it to the right guests.' },
    { id: 'website',   group: 'The house', name: 'Website',   line: 'What the public website shows, set from here.' },
    { id: 'money',     group: 'The house', name: 'Money',     line: 'Sales, fees, refunds and payouts. Not full accounts.' },
    { id: 'insights',  group: 'The house', name: 'Insights',  line: 'What sells, when, and to whom.' },
    { id: 'team',      group: 'The house', name: 'Team',      line: 'Who can open what, and who did what.' },
    { id: 'settings',  group: 'The house', name: 'Settings',  line: 'House details and categories.' }
  ];
  var ALL_IDS = SECTIONS.map(function (s) { return s.id; });
  var ROLES = [
    { id: 'Owner',      person: 'Dana', can: ALL_IDS, sees: 'Everything' },
    { id: 'Manager',    person: 'Kofi', can: ALL_IDS.filter(function (id) { return id !== 'money' && id !== 'settings'; }), sees: 'Everything except Money and Settings' },
    { id: 'Door staff', person: 'Esi',  can: ['door'], sees: 'Door only' }
  ];
  var DOCK = ['overview', 'bookings', 'events', 'door'];          // the bottom bar on a phone
  var EVENT_CATS = H.categories.filter(function (c) { return c.id !== 'beauty' && c.id !== 'private'; });
  var GLOW_MS = 2400, UNDO_MS = 10000;

  var now0 = new Date();
  var state = {
    role: 'Owner',
    route: '',
    params: {},
    bk: { q: '', event: '', status: '', source: '' },
    cal: { mode: 'month', cursor: new Date(now0.getFullYear(), now0.getMonth(), 1), day: dayKey(now0) },
    ev: { tab: 'events', composing: false, editing: null, seed: null, img: '', imgPicked: false },
    en: { tab: 'pipeline', step: H.statuses[0] },
    door: { event: '', q: '', result: null, undo: {} },
    gu: { segment: 'all', q: '' },
    msg: { audience: 'all', channel: 'app', title: '', body: '' },
    extraCats: [],
    tiles: null
  };
  var recent = {};        // key → time it stops glowing
  var counted = {};       // numbers that have already counted up
  function roleNow() { return ROLES.filter(function (r) { return r.id === state.role; })[0] || ROLES[0]; }
  function can(id) { return roleNow().can.indexOf(id) > -1; }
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
    return '<section class="panel' + (o.cls ? ' ' + o.cls : '') + '"><header class="panel-head"><div><h2 class="panel-title">' + esc(title) + '</h2>' +
      (o.line ? '<p class="small">' + esc(o.line) + '</p>' : '') + '</div>' + (o.aside || '') + '</header>' + body + '</section>';
  }

  /* HAUS.poster puts its text straight into the page, so it only ever receives
     text that has been escaped here and a photograph named from the library.
     Titles of built-in events are the house's own markup; anything published
     by a person is treated as plain text. */
  function poster(ev, o) {
    var safe = {
      cat: H.catOf(ev.cat).id,
      img: eventPhotoName(ev),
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


  /* ---- charts: drawn here as inline SVG and plain HTML, no library ----
     Shapes are SVG; every number and name is ordinary text, so it stays
     readable at any size. */
  var TONE = { brass: '#E2BD80', clay: '#DB7B55', sage: '#A9BF93', plum: '#C77BA6', indigo: '#8E9FE0', blush: '#E9B7A3' };

  function sparkline(values, tone) {
    var v = arr(values).map(num);
    if (v.length < 2) v = [0, 0];
    var max = Math.max.apply(null, v.concat([1])), step = 100 / (v.length - 1);
    var pts = v.map(function (y, i) { return (i * step).toFixed(1) + ',' + (29 - y / max * 25).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" style="--tone:' + tone + '">' +
      '<polygon class="spark-fill" points="0,32 ' + pts + ' 100,32"/><polyline class="spark-line" pathLength="1" points="' + pts + '"/></svg>';
  }

  /* days: [{ date, sales, today }] oldest first */
  function areaChart(days) {
    var n = days.length, max = Math.max.apply(null, days.map(function (d) { return d.sales; }).concat([1])), peak = 0;
    days.forEach(function (d, i) { if (d.sales > days[peak].sales) peak = i; });
    var xy = days.map(function (d, i) { return { x: n > 1 ? i / (n - 1) * 100 : 50, y: 100 - d.sales / max * 82 }; });
    var line = xy.map(function (p) { return p.x.toFixed(2) + ',' + p.y.toFixed(2); }).join(' ');
    var dots = days.map(function (d, i) {
      var name = d.today ? 'Today' : H.fmt.dayShort(d.date) + ' ' + H.fmt.dateShort(d.date), shown = d.today || i === peak;
      return '<span class="area-dot' + (d.today ? ' is-today' : '') + (shown ? ' is-shown' : '') + (xy[i].x < 12 ? ' is-left' : xy[i].x > 88 ? ' is-right' : '') + '" style="left:' + xy[i].x.toFixed(2) + '%;top:' + xy[i].y.toFixed(2) + '%">' +
        '<span class="area-tip"><span class="area-tip-day">' + esc(name) + '</span><span class="num">' + esc(cash(d.sales)) + '</span></span></span>';
    }).join('');
    var axis = days.map(function (d, i) {
      if ((n - 1 - i) % 2) return '';
      return '<span class="' + (d.today ? 'is-today' : (n - 1 - i) % 4 ? 'is-alt' : '') + '" style="left:' + xy[i].x.toFixed(2) + '%">' + esc(d.today ? 'Today' : H.fmt.dayShort(d.date) + ' ' + d.date.getDate()) + '</span>';
    }).join('');
    return '<div class="area" role="img" aria-label="' + esc('Sales for the last ' + n + ' days. The best day was ' + H.fmt.full(days[peak].date) + ' at ' + cash(days[peak].sales) + '. Today so far: ' + cash(days[n - 1].sales) + '.') + '">' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="area-fade" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#E2BD80" stop-opacity="0.45"/><stop offset="1" stop-color="#E2BD80" stop-opacity="0"/></linearGradient></defs>' +
        '<polygon class="area-fill" fill="url(#area-fade)" points="0,100 ' + line + ' 100,100"/><polyline class="area-line" pathLength="1" points="' + line + '"/></svg>' +
      dots + '</div><div class="area-axis" aria-hidden="true">' + axis + '</div>';
  }

  /* segments: [{ label, value, tone }] · centre: { big, small } */
  function ringChart(segments, centre) {
    var live = segments.filter(function (s) { return s.value > 0; }), total = sum(live, function (s) { return s.value; }), at = 0;
    var arcs = live.map(function (s) {
      var pct = s.value / total * 100, dash = Math.max(0.6, pct - (live.length > 1 ? 1 : 0));
      var html = '<circle class="ring-arc" cx="21" cy="21" r="15.9155" pathLength="100" stroke="' + s.tone + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (100 - dash).toFixed(2) + '" stroke-dashoffset="' + (-at).toFixed(2) + '"/>';
      at += pct;
      return html;
    }).join('');
    return '<div class="ring-wrap"><div class="ring" role="img" aria-label="' + esc(live.map(function (s) { return s.label + ' ' + Math.round(s.value / total * 100) + ' percent'; }).join(', ')) + '">' +
        '<svg viewBox="0 0 42 42" aria-hidden="true"><circle class="ring-track" cx="21" cy="21" r="15.9155"/>' + arcs + '</svg>' +
        '<div class="ring-centre"><span class="ring-num num">' + esc(centre.big) + '</span><span class="ring-sub">' + esc(centre.small) + '</span></div></div>' +
      legend(live.map(function (s) { return { label: s.label, tone: s.tone, text: (s.text || cash(s.value)) + ' · ' + Math.round(s.value / total * 100) + '%' }; })) + '</div>';
  }
  function legend(items) {
    return '<ul class="legend">' + items.map(function (i) {
      return '<li><i class="dot" style="--cat:' + i.tone + '" aria-hidden="true"></i><span class="legend-name">' + esc(i.label) + '</span><span class="legend-val num">' + esc(i.text) + '</span></li>';
    }).join('') + '</ul>';
  }
  /* rows: [{ label, value, max, text, tone }] */
  function barRows(rows) {
    var top = Math.max.apply(null, rows.map(function (r) { return r.max == null ? r.value : r.max; }).concat([1]));
    return '<div class="bars">' + rows.map(function (r) {
      var pct = Math.min(100, Math.round(r.value / (r.max == null ? top : r.max || 1) * 100));
      return '<div class="bars-row"><span class="bars-name">' + esc(r.label) + '</span>' +
        '<span class="bars-track"><span class="bars-fill" style="--tone:' + r.tone + ';width:' + Math.max(r.value > 0 ? 2 : 0, pct) + '%"></span></span>' +
        '<span class="bars-val num">' + esc(r.text) + '</span></div>';
    }).join('') + '</div>';
  }
  /* parts: [{ label, value, tone, text }] */
  function splitBar(parts) {
    var live = parts.filter(function (p) { return p.value > 0; }), total = sum(live, function (p) { return p.value; });
    return '<div class="splitbar" role="img" aria-label="' + esc(live.map(function (p) { return p.label + ' ' + Math.round(p.value / total * 100) + ' percent'; }).join(', ')) + '">' +
      live.map(function (p) { return '<span class="splitbar-seg" style="--tone:' + p.tone + ';flex-grow:' + p.value + '"><span class="num">' + Math.round(p.value / total * 100) + '%</span></span>'; }).join('') + '</div>' +
      legend(parts.map(function (p) { return { label: p.label, tone: p.tone, text: p.text }; }));
  }
  function liveDot(text) { return '<span class="live"><i aria-hidden="true"></i>' + esc(text || 'Live') + '</span>'; }

  /* Sales split three ways, from the bookings held here. */
  function salesBy(pick, list) {
    var out = {};
    (list || bookings()).forEach(function (b) { if (!isVoid(b)) { var k = pick(b); out[k] = (out[k] || 0) + b.total; } });
    return out;
  }
  function categorySegments() {
    var by = salesBy(function (b) { return catIdOf(b.eventId) || 'programming'; });
    return H.categories.map(function (c) { return { label: c.short, value: by[c.id] || 0, tone: catColour(c.id) }; });
  }
  function channelParts() {
    var by = salesBy(function (b) { return sourceLabel(b); }), n = {};
    bookings().forEach(function (b) { if (!isVoid(b)) n[sourceLabel(b)] = (n[sourceLabel(b)] || 0) + 1; });
    return [['Website', TONE.brass], ['App', TONE.plum], ['Team', TONE.sage]].map(function (c) {
      return { label: c[0], value: by[c[0]] || 0, tone: c[1], text: cash(by[c[0]] || 0) + ' · ' + plural(n[c[0]] || 0, 'booking', 'bookings') };
    });
  }

  /* ======================================================================
     5. SECTIONS
     Each section has a shell (built once when you arrive: the frame, the
     search boxes, the forms) and a fill (run on arrival and on every change
     in the store: the lists and numbers). Fills never touch a form.
     A section may also have enter(params), run before the shell is built,
     and after(), run once the section is on the page.
     ====================================================================== */

  var VIEWS = {};

  /* ------------------------------------------------------------ Overview */
  function heroEvent() {
    var now = new Date();
    return allEvents().filter(function (ev) { var st = evState(ev.id); return ev.end > now && st !== 'archived' && st !== 'cancelled'; })[0] || null;
  }
  function heroHtml() {
    var ev = heroEvent(), now = new Date();
    if (!ev) {
      return '<article class="hero-card hero-card--empty"><div class="hero-body"><p class="hero-kicker"><span>The house is quiet</span></p><h2 class="hero-title">Nothing is coming up</h2>' +
        '<p class="hero-meta">Publish an event and it opens here, on the website and in the app.</p>' +
        (can('events') ? '<div class="hero-actions"><a class="btn" href="#/events" data-focus="hero-event">Go to Events</a></div>' : '') + '</div></article>';
    }
    var sold = soldOf(ev), cap = num(ev.capacity), left = leftOf(ev), pct = Math.min(100, Math.round(sold / cap * 100));
    var onNow = ev.start <= now, today = dayKey(ev.start) === dayKey(now);
    var kicker = onNow ? 'On now at the house' : today ? (ev.start.getHours() >= 16 ? 'Tonight at the house' : 'Today at the house') : 'Next at the house · ' + H.fmt.relative(ev.start);
    return '<article class="hero-card">' +
      '<img class="hero-img" src="' + eventPhoto(ev, false) + '" alt="">' +
      '<span class="hero-shade" aria-hidden="true"></span>' +
      '<div class="hero-body">' +
        '<p class="hero-kicker">' + liveDot('Live') + '<span>' + esc(kicker) + '</span></p>' +
        '<h2 class="hero-title">' + esc(ev.title) + '</h2>' +
        '<p class="hero-meta">' + esc(whenText(ev.start) + ' · ' + ev.room) + (evState(ev.id) === 'postponed' ? ' · Postponed' : '') + '</p>' +
        '<div class="hero-stats"><p class="hero-count"><span class="hero-num num">' + sold + '</span><span class="hero-of">of ' + cap + ' places sold</span></p>' +
          '<span class="bar bar--hero" role="img" aria-label="' + sold + ' of ' + cap + ' places sold"><span style="width:' + pct + '%"></span></span>' +
          '<p class="hero-left">' + esc((left ? plural(left, 'place', 'places') + ' left' : 'Full') + ' · ' + pct + '% full') + '</p></div>' +
        '<div class="hero-actions">' +
          (can('door') ? '<a class="btn" href="#/door?event=' + encodeURIComponent(ev.id) + '" data-focus="hero-door">Door mode</a>' : '') +
          (can('events') ? '<a class="btn btn--glass" href="#/events?event=' + encodeURIComponent(ev.id) + '" data-focus="hero-event">Open the event</a>' : '') +
        '</div></div></article>';
  }

  function hourly() {
    var now = Date.now(), out = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], run = 0;
    bookings().forEach(function (b) { var h = Math.floor((now - b.at) / 3600000); if (!isVoid(b) && h >= 0 && h < 12) out[11 - h] += b.total; });
    return out.map(function (v) { run += v; return run; });
  }
  function lastDays(list, days) {
    var out = [], d, i, key;
    for (i = days - 1; i >= 0; i--) {
      d = new Date(); d.setDate(d.getDate() - i); key = dayKey(d);
      out.push(list.filter(function (x) { return dayKey(x.at) === key; }).length);
    }
    return out;
  }
  function kpiValues() {
    var week = salesByDay(7), today = week[week.length - 1], onSale = bookableEvents();
    var fills = onSale.map(function (ev) { return soldOf(ev) / num(ev.capacity); });
    var todayCount = bookings().filter(function (b) { return dayKey(b.at) === today.key && !isVoid(b); }).length;
    var waitingEnq = enquiries().filter(function (e) { return e.status === 'New enquiry' || e.status === 'Under review'; });
    var beauty = beautyRequests().filter(function (r) { return r.status === 'Awaiting approval'; }).length;
    var waiting = waitingAll(), full = onSale.filter(function (ev) { return leftOf(ev) === 0; }).length;
    return [
      { key: 'today', label: 'Sales today', value: today.sales, money: true, sub: plural(todayCount, 'booking', 'bookings') + ' so far', spark: hourly(), tone: TONE.brass },
      { key: 'week', label: 'Sales this week', value: sum(week, function (d) { return d.sales; }), money: true, sub: 'Seven days, with sample history', spark: week.map(function (d) { return d.sales; }), tone: TONE.clay },
      { key: 'tickets', label: 'Tickets sold', value: sum(onSale, soldOf), sub: 'Across ' + plural(onSale.length, 'event', 'events') + ' on sale', spark: week.map(function (d) { return d.tickets; }), tone: TONE.sage },
      { key: 'fill', label: 'Average fill', value: fills.length ? Math.round(sum(fills, function (f) { return f; }) / fills.length * 100) : 0, suffix: '%', sub: plural(full, 'event is', 'events are') + ' full', spark: fills.slice().sort(), tone: TONE.plum },
      { key: 'enquiries', label: 'Enquiries waiting', value: waitingEnq.length, sub: plural(beauty, 'beauty request', 'beauty requests') + ' waiting too', spark: lastDays(enquiries(), 7), tone: TONE.indigo },
      { key: 'waitlist', label: 'People on waitlists', value: waiting.length, sub: plural(waiting.filter(function (w) { return !w.sample; }).length, 'live guest', 'live guests') + ', the rest are samples', spark: lastDays(waiting, 7), tone: TONE.blush }
    ];
  }
  /* k: { key, label, value | text, money, suffix, sub, spark, tone } */
  function kpiTile(k, bumped) {
    var number = k.text != null ? '<p class="kpi-num">' + esc(k.text) + '</p>' :
      '<p class="kpi-num num" data-count="' + k.value + '" data-key="' + k.key + '"' + (k.money ? ' data-money="1"' : '') + (k.suffix ? ' data-suffix="' + k.suffix + '"' : '') + '>' + esc(k.money ? cash(k.value) : k.value + (k.suffix || '')) + '</p>';
    return '<article class="kpi' + (bumped ? ' is-bumped' : '') + '" style="--tone:' + k.tone + '">' +
      '<p class="kpi-label">' + esc(k.label) + '</p>' + number + '<p class="kpi-sub">' + esc(k.sub) + '</p>' +
      (k.spark ? '<div class="kpi-spark">' + sparkline(k.spark, k.tone) + '</div>' : '') + '</article>';
  }
  function countUp(root) {
    qsa('[data-count]', root).forEach(function (el) {
      var key = state.route + ':' + el.getAttribute('data-key');
      if (counted[key]) return;
      counted[key] = true;
      var target = num(el.getAttribute('data-count')), isMoney = el.hasAttribute('data-money'), suffix = el.getAttribute('data-suffix') || '';
      if (REDUCED || target === 0 || !global.requestAnimationFrame) return;
      var began = null;
      function show(value) { el.textContent = isMoney ? cash(value) : value + suffix; }
      function step(t) {
        if (!el.isConnected || num(el.getAttribute('data-count')) !== target) return;
        if (began == null) began = t;
        var k = Math.min(1, (t - began) / 900);
        show(Math.round(target * (1 - Math.pow(1 - k, 3))));
        if (k < 1) global.requestAnimationFrame(step);
      }
      show(0);
      global.requestAnimationFrame(step);
    });
  }

  function alerts() {
    var list = [], now = new Date();
    bookableEvents().forEach(function (ev) {
      var left = leftOf(ev), waiting = waitingFor(ev.id).length;
      if (left === 0) list.push({ tone: 'stop', title: ev.title + ' is full', line: waiting ? plural(waiting, 'guest is', 'guests are') + ' on the waitlist. Offer a place when one opens.' : 'No one is on the waitlist yet.', href: '#/events?tab=waitlists&event=' + encodeURIComponent(ev.id), cta: 'Open the waitlist', needs: 'events' });
      else if (left <= 5 && ev.start - now < 7 * 864e5) list.push({ tone: 'warn', title: ev.title + ' is nearly full', line: plural(left, 'place', 'places') + ' left. A message to guests could fill it.', href: '#/messages?event=' + encodeURIComponent(ev.id), cta: 'Write a message', needs: 'messages' });
    });
    var fresh = enquiries().filter(function (e) { return e.status === 'New enquiry'; });
    if (fresh.length) list.push({ tone: 'warn', title: plural(fresh.length, 'enquiry has', 'enquiries have') + ' not been answered', line: 'The oldest arrived ' + relativeTime(Math.min.apply(null, fresh.map(function (e) { return num(e.at); }))).toLowerCase() + '.', href: '#/enquiries', cta: 'Open enquiries', needs: 'enquiries' });
    var beauty = beautyRequests().filter(function (r) { return r.status === 'Awaiting approval'; });
    if (beauty.length) list.push({ tone: 'warn', title: plural(beauty.length, 'beauty request is', 'beauty requests are') + ' waiting', line: 'Approve or decline so the guest is not left wondering.', href: '#/enquiries?tab=appointments', cta: 'Open appointments', needs: 'enquiries' });
    try {
      findClashes(calendarItems(), H.spaces).slice(0, 1).forEach(function (x) {
        list.push({ tone: 'stop', title: x.room + ' is double booked', line: H.fmt.full(x.a.start) + ': ' + clashPair(x), href: '#/calendar', cta: 'Open the calendar', needs: 'calendar' });
      });
    } catch (err) { /* the calendar shows its own notice */ }
    return list.filter(function (a) { return can(a.needs); }).slice(0, 5);
  }
  function feedItems() {
    var items = [];
    bookings().forEach(function (b) {
      items.push({ key: 'booking:' + b.ref, at: b.at, tone: catColour(catIdOf(b.eventId)), title: b.name + ' booked ' + titleOf(b.eventId), line: linesText(b) + ' · ' + money(b.total) + ' · ' + fromText(b) });
    });
    enquiries().forEach(function (e) {
      items.push({ key: 'enquiry:' + e.ref, at: num(e.at), tone: catColour('private'), title: (e.name || 'Someone') + ' sent an enquiry', line: [e.type || 'Enquiry', e.org].filter(Boolean).join(' · ') });
    });
    beautyRequests().forEach(function (r) {
      items.push({ key: 'beauty:' + r.ref, at: num(r.at), tone: catColour('beauty'), title: (r.name || 'Someone') + ' asked for an appointment', line: [r.service || 'Bēsia Beauty', r.status].filter(Boolean).join(' · ') });
    });
    waitlist().forEach(function (w) {
      items.push({ key: 'waitlist:' + w.eventId + ':' + num(w.at), at: num(w.at), tone: catColour(catIdOf(w.eventId)), title: (w.name || 'A guest') + ' joined the waitlist', line: titleOf(w.eventId) });
    });
    subscribers().forEach(function (s) {
      items.push({ key: 'sub:' + s.email, at: num(s.at), tone: TONE.brass, title: 'New newsletter sign up', line: s.email + ' · from the ' + String(s.source || 'Website') });
    });
    activity().forEach(function (a) {
      items.push({ key: 'act:' + a.at, at: num(a.at), tone: '#F4EDE0', title: String(a.what || ''), line: 'By ' + String(a.who || 'the team') });
    });
    return items.filter(function (i) { return i.at > 0; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 9);
  }
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }
  VIEWS.overview = {
    shell: function () {
      return '<div id="ov-hero"></div>' +
        '<div class="kpis" id="ov-kpis"></div>' +
        '<div class="grid grid--2-1">' +
          panel('Sales, last 14 days', '<div id="ov-sales"></div><p class="chart-note">Earlier days are sample figures. Today is live and grows as bookings arrive.</p>', { line: 'Paid bookings from the website, the app and the team.', aside: liveDot('Live') }) +
          panel('Sales by category', '<div id="ov-ring"></div>', { line: 'The bookings held in this demonstration.' }) +
        '</div>' +
        '<div class="grid grid--3">' +
          panel('Website and App', '<div id="ov-split"></div>', { line: 'Where bookings come from.' }) +
          panel('Needs attention', '<div class="rows" id="ov-alerts"></div>', { line: 'The few things worth your time.' }) +
          panel('Live activity', '<ol class="feed" id="ov-latest"></ol>', { line: 'Bookings, requests and what the team did.', aside: liveDot('Live') }) +
        '</div>' +
        panel('Coming up', '<div class="strip" id="ov-coming"></div>', { line: 'The next events and how full they are.' });
    },
    fill: function () {
      $('page-line').textContent = greeting() + ', ' + roleNow().person + '. Here is the house right now.';
      region('ov-hero', heroHtml);
      region('ov-kpis', function () {
        var list = kpiValues(), before = state.tiles, values = {};
        list.forEach(function (k) { values[k.key] = k.value; });
        state.tiles = values;
        return list.map(function (k) { return kpiTile(k, !!before && before[k.key] !== k.value); }).join('');
      });
      countUp($('ov-kpis'));
      region('ov-sales', function () { return areaChart(salesByDay(14)); });
      region('ov-ring', function () {
        var segs = categorySegments(), total = sum(segs, function (s) { return s.value; });
        if (!total) return notice('No paid bookings yet. The first one draws this chart.');
        return ringChart(segs, { big: cash(total), small: 'in bookings' });
      });
      region('ov-split', function () {
        var parts = channelParts();
        if (!sum(parts, function (p) { return p.value; })) return notice('No paid bookings yet.');
        return splitBar(parts) + '<p class="chart-note">Book on the website or in the app and this moves at once.</p>';
      });
      region('ov-alerts', function () {
        var list = alerts();
        if (!list.length) return notice('Nothing needs you right now. Enjoy the quiet.');
        return list.map(function (a, i) {
          return '<a class="alert alert--' + a.tone + '" href="' + esc(a.href) + '" data-focus="alert:' + i + '"><span class="alert-mark" aria-hidden="true"></span>' +
            '<span class="alert-main"><span class="alert-title">' + esc(a.title) + '</span><span class="alert-line">' + esc(a.line) + '</span></span>' +
            '<span class="alert-cta">' + esc(a.cta) + '</span></a>';
        }).join('');
      });
      region('ov-latest', function () {
        var items = feedItems();
        if (!items.length) return '<li class="empty">Nothing yet. The next booking or request appears here by itself.</li>';
        return items.map(function (i) {
          return '<li class="feed-item' + (isRecent(i.key) ? ' is-new' : '') + '"><i class="dot" style="--cat:' + i.tone + '" aria-hidden="true"></i>' +
            '<div class="feed-main"><p class="feed-title">' + esc(i.title) + '</p><p class="feed-line">' + esc(i.line) + '</p></div>' +
            '<time class="feed-time" data-rel="' + i.at + '">' + esc(relativeTime(i.at)) + '</time></li>';
        }).join('');
      });
      region('ov-coming', function () {
        var now = new Date();
        var next = allEvents().filter(function (ev) { var st = evState(ev.id); return ev.end > now && st !== 'archived' && st !== 'cancelled'; }).slice(1, 7);
        if (!next.length) return notice('Nothing else is coming up. Publish an event in Events and it appears here.');
        return next.map(function (ev) {
          var inner = '<span class="mini-photo"><img src="' + eventPhoto(ev, true) + '" alt="" loading="lazy" decoding="async"><span class="mini-when">' + esc(H.fmt.relative(ev.start)) + '</span></span>' +
            '<span class="mini-body"><span class="mini-title">' + esc(ev.title) + '</span><span class="mini-meta">' + esc(whenText(ev.start)) + (evState(ev.id) === 'postponed' ? ' · Postponed' : '') + '</span>' +
            capacityBar(ev) + '<span class="mini-meta num">' + soldOf(ev) + ' of ' + num(ev.capacity) + ' · ' + esc(leftText(ev)) + '</span></span>';
          return can('events') ? '<a class="mini" href="#/events?event=' + encodeURIComponent(ev.id) + '" data-focus="coming:' + esc(ev.id) + '">' + inner + '</a>' : '<div class="mini">' + inner + '</div>';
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
      cell('Total', '<span class="num">' + esc(money(b.total)) + '</span>' + (promoCode(b) ? '<span class="small num">' + esc(promoCode(b)) + (num(b.discount) ? ' · ' + esc(cash(b.discount)) + ' off' : '') + '</span>' : ''), 'is-num') +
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
        '<div class="filters">' +
          '<div class="filter"><span class="label">Event</span><div class="chips" id="bk-events"></div></div>' +
          '<div class="filter"><span class="label">Status</span><div class="chips" id="bk-status"></div></div>' +
          '<div class="filter"><span class="label">Source</span><div class="chips" id="bk-source"></div></div>' +
        '</div>' +
        '<section class="panel panel--list"><p class="small list-count" id="bk-count" role="status"></p><div id="bk-list"></div></section>';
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


  /* What happened to one booking, oldest first, read from the booking itself. */
  function bookingTimeline(b) {
    var items = [{ at: b.at, text: 'Booked ' + fromText(b) + ' · ' + money(b.total) }];
    if (promoCode(b)) items.push({ at: b.at + 1, text: 'Promo code ' + promoCode(b) + ' applied' + (num(b.discount) ? ' · ' + cash(b.discount) + ' off' : '') });
    if (num(b.renamedAt)) items.push({ at: num(b.renamedAt), text: 'Name on the ticket changed' + (b.renamedFrom ? ' from ' + b.renamedFrom : '') });
    arr(b.notes).filter(isObj).forEach(function (n) { items.push({ at: num(n.at), text: 'Note by ' + String(n.who || 'the team') + ': ' + String(n.text || '') }); });
    arr(b.resent).forEach(function (t) { items.push({ at: num(t), text: 'Ticket sent again to the app inbox' }); });
    if (b.checkedIn && num(b.checkedInAt)) items.push({ at: num(b.checkedInAt), text: 'Checked in at the door' });
    if (num(b.refundedAt)) items.push({ at: num(b.refundedAt), text: 'Refunded · the places went back on sale' });
    if (num(b.cancelledAt)) items.push({ at: num(b.cancelledAt), text: 'Cancelled · the places went back on sale' });
    return items.filter(function (i) { return i.at > 0; }).sort(function (x, y) { return x.at - y.at; });
  }
  function bookingDrawer(ref) {
    return function () {
      var b = bookingByRef(ref);
      if (!b) return notice('This booking is no longer in the list.');
      var ev = eventOf(b.eventId), code = H.qrPayload(b);
      var slot = ev && b.slot ? arr(ev.slots).filter(function (s) { return s.id === b.slot; })[0] : null;
      var addons = b.addons.map(function (a) { return (num(a.qty) > 1 ? num(a.qty) + ' × ' : '') + String(a.name || a.id || 'Extra'); }).join(', ');
      var blocked = isVoid(b) ? 'A ' + b.status.toLowerCase() + ' booking cannot be checked in. The guest needs a new ticket.' : '';
      var r = esc(b.ref);
      return '<div class="detail">' +
        (ev ? '<div class="detail-photo"><img src="' + eventPhoto(ev, true) + '" alt="" loading="lazy"></div>' : '') +
        '<div class="pills">' + statusPill(b.status) + pill(sourceLabel(b), 'brass') + (b.sample ? pill('Sample') : '') + (b.checkedIn && !isVoid(b) ? pill('Arrived', 'ok') : '') + '</div>' +
        '<h3 class="detail-title">' + esc(titleOf(b.eventId)) + '</h3>' +
        (ev ? '<p class="small">' + esc(whenText(ev.start)) + ' · ' + esc(ev.room) + '</p>' : '') +
        '<dl class="facts">' +
          fact('Guest', esc(b.name)) + fact('Phone', '<span class="num">' + esc(b.phone || 'Not given') + '</span>') +
          (b.email ? fact('Email', esc(b.email)) : '') +
          fact('Tickets', esc(linesText(b))) +
          (addons ? fact('Extras', esc(addons)) : '') +
          (slot ? fact('Seating', esc(slot.label + ' · ' + slot.time)) : '') +
          fact('Guests', String(guestsOf(b))) +
          fact('Total', '<span class="num">' + esc(money(b.total)) + '</span>') +
          (promoCode(b) ? fact('Promo code', '<span class="num">' + esc(promoCode(b)) + '</span>') : '') +
          (num(b.discount) ? fact('Discount', '<span class="num">' + esc(cash(b.discount)) + ' off</span>') : '') +
          fact('Paid by', esc(payLabel(b))) +
          fact('Booked', esc(stamp(b.at))) +
          fact('Arrived', b.checkedIn ? esc('Yes · ' + stamp(b.checkedInAt)) : 'Not yet') +
          fact('Marketing consent', consentOf(b) ? 'Yes' : 'No') +
        '</dl>' +
        '<div class="actions">' +
          btn(b.checkedIn ? 'Checked in' : 'Check in', 'bk-checkin', { ref: b.ref, cls: '', disabled: !!blocked || b.checkedIn }) +
          btn('Resend ticket', 'bk-resend', { ref: b.ref, disabled: isVoid(b) }) +
          btn('Refund', 'bk-refund', { ref: b.ref, disabled: isVoid(b) || b.total === 0 }) +
          btn('Cancel booking', 'bk-cancel', { ref: b.ref, cls: 'btn--line btn--danger-line', disabled: isVoid(b) }) +
        '</div>' +
        (blocked ? '<p class="small reason">' + esc(blocked) + '</p>' : '') +
        '<form class="inline-form" data-form="bk-rename" data-ref="' + r + '" novalidate><label class="field"><span class="field-label">Name on the ticket</span>' +
          '<input type="text" name="name" maxlength="80" autocomplete="off" data-focus="bk-name:' + r + '" value="' + esc(b.name) + '"></label>' +
          '<button type="submit" class="btn btn--sm btn--line" data-focus="bk-name-save:' + r + '">Save name</button></form>' +
        '<form class="inline-form" data-form="bk-note" data-ref="' + r + '" novalidate><label class="field"><span class="field-label">Add a note for the team</span>' +
          '<input type="text" name="note" maxlength="200" autocomplete="off" data-focus="bk-note:' + r + '" placeholder="For example, arriving late"></label>' +
          '<button type="submit" class="btn btn--sm btn--line" data-focus="bk-note-save:' + r + '">Add note</button></form>' +
        '<p class="field-error" id="bk-form-error" role="alert"></p>' +
        '<h4 class="label">Timeline</h4><ol class="timeline">' + bookingTimeline(b).map(function (i) {
          return '<li><span class="timeline-text">' + esc(i.text) + '</span><span class="timeline-when">' + esc(stamp(i.at)) + '</span></li>';
        }).join('') + '</ol>' +
        '<div class="ticket"><div class="ticket-qr">' + (H.qrSvg ? H.qrSvg(code, 132) : '') + '</div>' +
          '<div class="ticket-code"><label class="field"><span class="field-label">Ticket code</span><input type="text" id="bk-code" readonly value="' + esc(code) + '"></label>' +
          btn('Copy code', 'bk-copy', { ref: b.ref }) + '<p class="small">Paste it into Door to test a scan.</p></div></div>' +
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
        '<section class="panel cal-main">' +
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
          '<section class="panel"><header class="panel-head"><div><h2 class="h3" id="cal-day-title"></h2><p class="small">Everything on the day you picked.</p></div></header><div class="rows" id="cal-day"></div></section>' +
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
  var EV_TABS = [['events', 'Events'], ['waitlists', 'Waitlists'], ['promos', 'Promo codes']];

  function eventCard(ev) {
    var st = evState(ev.id), actions = (ev.custom ? btn('Edit', 'ev-edit', { ref: ev.id }) : '') + btn('Duplicate', 'ev-dup', { ref: ev.id });
    if (st === 'published') actions += btn('Postpone', 'ev-state', { ref: ev.id, value: 'postponed' }) + btn('Cancel', 'ev-state', { ref: ev.id, value: 'cancelled' }) + btn('Archive', 'ev-state', { ref: ev.id, value: 'archived' });
    else actions += btn('Publish again', 'ev-state', { ref: ev.id, value: 'published', cls: '' }) + (st !== 'archived' ? btn('Archive', 'ev-state', { ref: ev.id, value: 'archived' }) : '');
    if (ev.custom) actions += btn('Delete', 'ev-delete', { ref: ev.id, cls: 'btn--line btn--danger-line' });
    return '<article class="ecard' + (state.params.event === ev.id ? ' is-picked' : '') + (isRecent('event:' + ev.id) ? ' is-new' : '') + (st !== 'published' ? ' is-off' : '') + '" id="event-' + esc(ev.id) + '">' +
      '<div class="ecard-photo"><img src="' + eventPhoto(ev, true) + '" alt="" loading="lazy" decoding="async"><span class="ecard-shade" aria-hidden="true"></span>' +
        '<span class="ecard-cat">' + catDot(ev.cat) + esc(H.catOf(ev.cat).name) + '</span><span class="ecard-state">' + statusPill(STATE_WORDS[st] || 'Published') + '</span>' +
        '<span class="ecard-when">' + esc(whenText(ev.start)) + '</span></div>' +
      '<div class="ecard-body"><h3 class="ecard-title">' + esc(ev.title) + '</h3>' +
        '<p class="small">' + esc(ev.room) + (ev.custom ? ' · published by the team' : '') + '</p>' +
        '<div class="ecard-cap">' + capacityBar(ev) + '<span class="small num">' + soldOf(ev) + ' of ' + num(ev.capacity) + ' · ' + esc(leftText(ev)) + '</span></div>' +
        '<div class="actions actions--tight">' + actions + '</div></div></article>';
  }

  /* The photograph picker, used by the event composer and by the website slides. */
  function photoPicker(act, chosen) {
    var on = Array.isArray(chosen) ? chosen : [chosen];
    return arr(H.library).filter(function (p) { return isObj(p) && isPhotoName(p.id); }).map(function (p) {
      return '<button type="button" class="photo-pick" data-act="' + act + '" data-value="' + esc(p.id) + '" data-focus="' + act + ':' + esc(p.id) + '" aria-pressed="' + (on.indexOf(p.id) > -1) + '">' +
        '<img src="' + photo(p.id, true) + '" alt="" loading="lazy" decoding="async"><span class="photo-name">' + esc(p.label) + '</span></button>';
    }).join('');
  }
  function photoLabel(id) {
    var hit = arr(H.library).filter(function (p) { return isObj(p) && p.id === id; })[0];
    return hit ? String(hit.label) : 'Photograph';
  }

  function composer(seed) {
    var soon = new Date(); soon.setDate(soon.getDate() + 14);
    var s = seed || {};
    var cat = EVENT_CATS.some(function (c) { return c.id === s.cat; }) ? s.cat : EVENT_CATS[0].id;
    var room = H.spaces.some(function (x) { return x.name === s.room; }) ? s.room : H.spaces[0].name;
    return '<section class="panel composer" aria-labelledby="ev-composer-title">' +
      '<form class="composer-form" data-form="ev-publish" id="ev-form" novalidate>' +
        '<header class="panel-head"><div><h2 class="panel-title" id="ev-composer-title">' + (state.ev.editing ? 'Edit event' : 'New event') + '</h2><p class="small">Fill it in once. Publishing puts it on the website and in the app.</p></div>' +
          '<button type="button" class="btn btn--sm btn--line" data-act="ev-close">Close</button></header>' +
        '<div class="form-grid">' +
          field('Title', '<input type="text" name="title" maxlength="80" autocomplete="off" data-input="ev-draft" value="' + esc(s.title || '') + '">', { wide: true, error: 'title' }) +
          field('Category', '<select name="cat" data-change="ev-draft">' + options(EVENT_CATS.map(function (c) { return { value: c.id, label: c.name }; }), cat) + '</select>', { error: 'cat' }) +
          field('Room', '<select name="room" data-change="ev-draft">' + options(H.spaces.map(function (x) { return { value: x.name, label: x.name }; }), room) + '</select>') +
          '<fieldset class="field field--wide"><legend class="field-label">Photograph</legend><div class="photos" id="ev-photos"></div>' +
            '<p class="small">Chosen from the house library. The team adds its own pictures as they arrive.</p></fieldset>' +
          field('Date', '<input type="date" name="date" min="' + dayKey(new Date()) + '" value="' + esc(s.date || dayKey(soon)) + '" data-input="ev-draft">', { error: 'date' }) +
          '<div class="pair">' + field('Start time', '<input type="time" name="start" value="' + esc(s.start || '19:00') + '" data-input="ev-draft">', { error: 'start' }) +
            field('End time', '<input type="time" name="end" value="' + esc(s.end || '22:00') + '" data-input="ev-draft">', { error: 'end' }) + '</div>' +
          field('Capacity', '<input type="number" name="capacity" min="1" max="1000" step="1" value="' + esc(s.capacity == null ? 40 : s.capacity) + '" inputmode="numeric">', { error: 'capacity' }) +
          field('Ticket price in GHS', '<input type="number" name="price" min="0" max="100000" step="1" value="' + esc(s.price == null ? 150 : s.price) + '" inputmode="numeric">', { error: 'price' }) +
          field('One-line summary', '<input type="text" name="line" maxlength="160" autocomplete="off" value="' + esc(s.line || '') + '">', { wide: true, error: 'line' }) +
        '</div>' +
        '<p class="warning" id="ev-warning" role="status"></p>' +
        '<div class="composer-foot"><button type="submit" class="btn">' + (state.ev.editing ? 'Save changes' : 'Publish') + '</button><p class="small">A price of 0 makes it a free event with replies instead of tickets.</p></div>' +
      '</form>' +
      '<aside class="composer-preview"><p class="label">Live preview</p><div class="preview-poster" id="ev-preview"></div>' +
        '<p class="small">This is how it will look on the website and in the app.</p></aside>' +
    '</section>';
  }
  function seedFrom(ev, copy) {
    var start = new Date(ev.start), hhmm = function (d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
    if (copy) start.setDate(start.getDate() + 7);
    if (start < new Date()) { start = new Date(); start.setDate(start.getDate() + 7); }
    return { title: (copy ? ev.title + ' (copy)' : ev.title).slice(0, 80), cat: ev.cat, room: ev.room, date: dayKey(start), start: hhmm(ev.start), end: hhmm(ev.end),
      capacity: num(ev.capacity), price: num((ev.tickets[0] || {}).price), line: String(ev.line || '').slice(0, 160) };
  }
  function openComposer(seed, img, editing) {
    state.ev.composing = true; state.ev.seed = seed || null; state.ev.editing = editing || null;
    state.ev.img = isPhotoName(img) ? img : ''; state.ev.imgPicked = !!state.ev.img;
    var slot = $('ev-composer'); if (!slot) return;
    slot.innerHTML = composer(seed);
    syncPhoto(); paintPhotos(); previewDraft();
    $('ev-form').elements.title.focus();
    if (slot.scrollIntoView) slot.scrollIntoView({ block: 'start', behavior: REDUCED ? 'auto' : 'smooth' });
  }
  function readDraft() {
    var form = $('ev-form'); if (!form) return null;
    var el = form.elements;
    return { title: el.title.value.trim(), cat: el.cat.value, room: el.room.value, img: state.ev.img, date: el.date.value, start: el.start.value, end: el.end.value, capacity: el.capacity.value, price: el.price.value, line: el.line.value.trim() };
  }
  /* A new category brings its own photograph, until the person picks one by hand. */
  function syncPhoto() {
    var draft = readDraft(); if (!draft) return;
    if (!state.ev.imgPicked || !isPhotoName(state.ev.img)) { state.ev.img = H.catOf(draft.cat).img; state.ev.imgPicked = false; paintPhotos(); }
  }
  function paintPhotos() {
    var box = $('ev-photos'); if (!box) return;
    var key = doc.activeElement && box.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-focus') : null;
    box.innerHTML = photoPicker('ev-photo', state.ev.img);
    if (key) { var again = byFocusKey(box, key); if (again) again.focus({ preventScroll: true }); }
  }
  function previewDraft() {
    var draft = readDraft(); if (!draft) return;
    var start = toDate(draft.date + 'T' + draft.start + ':00'), end = toDate(draft.date + 'T' + draft.end + ':00');
    $('ev-preview').innerHTML = poster({ custom: true, cat: draft.cat, img: draft.img, no: state.ev.editing ? '' : 'New', title: draft.title || 'Your event title', start: start }, { large: true });
    var warning = '';
    if (start && end && end > start) {
      var taken = findClashes([{ id: '__draft', title: draft.title, room: draft.room, start: start, end: end }].concat(calendarItems().filter(function (i) { return i.id !== state.ev.editing; })), H.spaces)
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

  function waitCard(ev) {
    var people = waitingFor(ev.id), left = leftOf(ev);
    return '<article class="card card--panel wait-card' + (state.params.event === ev.id ? ' is-picked' : '') + '" id="wait-' + esc(ev.id) + '">' +
      '<div class="wait-head"><img class="thumb-img" src="' + eventPhoto(ev, true) + '" alt="" loading="lazy" decoding="async"><div><h3 class="row-title">' + esc(ev.title) + '</h3>' +
        '<p class="small">' + esc(whenText(ev.start) + ' · ' + (left ? plural(left, 'place is', 'places are') + ' free now' : 'Full')) + '</p></div></div>' +
      (people.length ? '<ul class="wait-list">' + people.map(function (w, i) {
        var offered = num(w.offered) > 0;
        return '<li class="wait-row' + (isRecent('waitlist:' + w.eventId + ':' + num(w.at)) ? ' is-new' : '') + '"><div class="wait-who"><span class="strong">' + esc(w.name || 'Guest') + (w.sample ? ' <span class="tag">Sample</span>' : '') + '</span>' +
          '<span class="small">Joined the list · <span data-rel="' + num(w.at) + '">' + esc(relativeTime(w.at)) + '</span></span>' +
          (offered ? '<span class="small">' + pill('Place offered', 'ok') + ' <span data-rel="' + num(w.offered) + '">' + esc(relativeTime(w.offered)) + '</span></span>' : '') + '</div>' +
          '<div class="actions">' + btn(offered ? 'Offer again' : 'Offer the place', 'wl-offer', { ref: ev.id, value: w.sample ? 'sample:' + i : 'live', cls: offered ? 'btn--line' : '' }) +
          (w.sample ? '' : btn('Remove', 'wl-remove', { ref: ev.id })) + '</div></li>';
      }).join('') + '</ul>' : notice('No one is waiting yet. A guest who joins the waitlist on the website or in the app appears here at once.')) +
      '</article>';
  }
  function promoPane() {
    return '<div class="grid grid--1-2 grid--promo">' +
      panel('New code', '<form class="form" data-form="promo-add" id="promo-form" novalidate>' +
        field('Code', '<input type="text" name="code" maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="For example, SALON20">', { error: 'code' }) +
        '<div class="pair">' + field('Kind', '<select name="kind">' + options([{ value: 'percent', label: 'Percent off' }, { value: 'amount', label: 'Amount off in GHS' }], 'percent') + '</select>') +
          field('Value', '<input type="number" name="amount" min="1" step="1" value="10" inputmode="numeric">', { error: 'amount' }) + '</div>' +
        field('Note for the team', '<input type="text" name="note" maxlength="80" autocomplete="off" placeholder="Who is it for?">') +
        '<button type="submit" class="btn btn--block">Create code</button>' +
        '<p class="small">A code works at checkout on the website and in the app as soon as it is created.</p></form>', { line: 'Letters and numbers, 3 to 16 characters.' }) +
      panel('Codes', '<div id="promo-list"></div>', { line: 'Switch a code off to stop it without losing its history.' }) + '</div>';
  }
  function eventsPane() {
    if (state.ev.tab === 'waitlists') return '<div class="cards cards--wide" id="ev-wait"></div>';
    if (state.ev.tab === 'promos') return promoPane();
    return '<div class="toolbar"><p class="small" id="ev-count" role="status"></p>' +
      '<div class="toolbar-actions"><button type="button" class="btn btn--sm" data-act="ev-new" id="ev-new">New event</button></div></div>' +
      '<div id="ev-composer">' + (state.ev.composing ? composer(state.ev.seed) : '') + '</div>' +
      '<div class="ecards" id="ev-list"></div>';
  }
  VIEWS.events = {
    enter: function (p) {
      if (EV_TABS.some(function (t) { return t[0] === p.tab; })) state.ev.tab = p.tab;
      else if (p.event) state.ev.tab = 'events';
    },
    shell: function () {
      return '<div class="seg seg--tabs" id="ev-tabs" role="group" aria-label="Events, waitlists or promo codes"></div><div id="ev-pane">' + eventsPane() + '</div>';
    },
    after: function () {
      if (state.ev.tab === 'events' && state.ev.composing) { syncPhoto(); paintPhotos(); previewDraft(); }
      var picked = state.params.event ? $((state.ev.tab === 'waitlists' ? 'wait-' : 'event-') + state.params.event) : null;
      if (picked && picked.scrollIntoView) picked.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
    },
    fill: function () {
      var tab = state.ev.tab, now = new Date();
      region('ev-tabs', function () {
        var counts = { events: allEvents().length, waitlists: waitingAll().length, promos: promos().filter(function (p) { return p.active; }).length };
        return EV_TABS.map(function (t) {
          return '<button type="button" class="seg-btn" data-act="ev-tab" data-value="' + t[0] + '" data-focus="ev-tab:' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + '<span class="count num">' + counts[t[0]] + '</span></button>';
        }).join('');
      });
      if (tab === 'waitlists') {
        region('ev-wait', function () {
          var list = allEvents().filter(function (ev) { return ev.end > now && evState(ev.id) === 'published' && (leftOf(ev) === 0 || waitingFor(ev.id).length); });
          return list.length ? list.map(waitCard).join('') : notice('No event is full and no one is waiting. When a class fills, its waitlist opens here.');
        });
        return;
      }
      if (tab === 'promos') {
        region('promo-list', function () {
          var list = promos();
          if (!list.length) return notice('No promo codes yet. Create the first one beside this list.');
          return table('Promo codes', [{ label: 'Code' }, { label: 'Offer' }, { label: 'Note' }, { label: 'Uses', cls: 'is-num' }, { label: 'Status' }, { label: 'Change', cls: 'is-action' }], list.map(function (p) {
            return '<tr' + (isRecent('promo:' + p.code) ? ' class="is-new"' : '') + '>' + cell('Code', '<span class="strong num">' + esc(p.code) + '</span>' + (p.sample ? '<span class="tag">Sample</span>' : '')) +
              cell('Offer', esc(promoText(p))) + cell('Note', esc(p.note || 'No note')) +
              cell('Uses', '<span class="num">' + p.uses + '</span>', 'is-num') +
              cell('Status', p.active ? pill('Active', 'ok') : pill('Switched off')) +
              cell('Change', '<div class="actions actions--tight">' + btn(p.active ? 'Switch off' : 'Switch on', 'promo-toggle', { ref: p.code }) + btn('Delete', 'promo-delete', { ref: p.code, cls: 'btn--line btn--danger-line' }) + '</div>', 'is-action') + '</tr>';
          }));
        });
        return;
      }
      var list = [];
      region('ev-list', function () {
        list = allEvents();
        return list.length ? list.map(eventCard).join('') : notice('No events yet. Choose New event to publish the first one.');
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
    enter: function (p) { if (p.tab === 'appointments' || p.tab === 'pipeline') state.en.tab = p.tab; },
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
    enter: function (p) { if (p.event && eventOf(p.event)) { state.door.event = p.event; state.door.result = null; } },
    shell: function () {
      return '<div class="door-top">' +
        '<section class="panel door-count"><div id="door-picker"></div><div id="door-counter"></div></section>' +
        '<section class="panel door-scan">' +
          '<form class="scan-form" data-form="door-code" novalidate><label class="field"><span class="field-label">Scan or paste a ticket code</span>' +
          '<input type="text" id="door-code" name="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="BESIAHAUS|reference|event|guests"></label>' +
          '<button type="submit" class="btn btn--sm">Check code</button></form>' +
          '<div id="door-result" role="status" aria-live="assertive"></div>' +
          '<p class="small">On the night this is the phone camera. Codes are signed, so a screenshot of someone else\'s ticket cannot be reused after the first scan.</p>' +
        '</section></div>' +
        '<section class="panel panel--list">' +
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
        return '<div class="door-photo"><img src="' + eventPhoto(ev, false) + '" alt=""><span class="door-photo-name">' + esc(ev.title) + '</span></div><p class="counter"><span class="counter-num num">' + arrived + '</span><span class="counter-of">of ' + total + ' arrived</span></p>' +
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


  /* -------------------------------------------------------------- Guests */
  var BIG_SPEND = 800;
  var SEGMENTS = [
    { id: 'all',      label: 'Everyone',        test: function () { return true; } },
    { id: 'regulars', label: 'Regulars',        test: function (g) { return g.bookings >= 2; } },
    { id: 'big',      label: 'Big spenders',    test: function (g) { return g.spent >= BIG_SPEND; } },
    { id: 'first',    label: 'First timers',    test: function (g) { return g.bookings === 1; } },
    { id: 'vip',      label: 'VIP',             test: function (g) { return g.vip; } },
    { id: 'news',     label: 'Newsletter only', test: function (g) { return g.newsletter; } }
  ];
  /* One profile per guest: bookings and beauty requests grouped by phone, the
     team's own notes laid on top, then people who only joined the newsletter. */
  function guestBook() {
    var list = bookings(), notes = guestNotes(), extra = {}, emails = {}, people;
    try { people = groupCustomers(list, beautyRequests(), catIdOf); } catch (err) { people = []; }
    list.forEach(function (b) {
      var k = phoneKey(b.phone, b.name), x = extra[k] || (extra[k] = { sources: {}, email: '', refs: [] });
      x.sources[sourceLabel(b)] = (x.sources[sourceLabel(b)] || 0) + 1;
      if (b.email) x.email = String(b.email).toLowerCase();
      x.refs.push(b.ref);
    });
    function teamNote(g) {
      var n = isObj(notes[g.key]) ? notes[g.key] : {};
      g.vip = !!n.vip; g.note = String(n.note || '');
      g.tags = arr(n.tags).filter(function (t) { return typeof t === 'string' && t; }).slice(0, 8);
      return g;
    }
    people.forEach(function (g) {
      var x = extra[g.key] || { sources: {}, email: '', refs: [] }, best = '', most = 0;
      Object.keys(x.sources).forEach(function (s) { if (x.sources[s] > most) { most = x.sources[s]; best = s; } });
      g.via = best || 'Not recorded'; g.email = x.email; g.refs = x.refs; g.newsletter = false;
      if (g.email) emails[g.email] = true;
      teamNote(g);
    });
    subscribers().forEach(function (s) {
      var email = String(s.email).toLowerCase();
      if (emails[email]) return;
      emails[email] = true;
      people.push(teamNote({ key: 'e:' + email, name: email, phone: '', email: email, bookings: 0, requests: 0, spent: 0, lastSeen: num(s.at), cats: {}, favourite: '', consent: true, via: String(s.source || 'Website'), refs: [], newsletter: true }));
    });
    return people;
  }
  function initials(name) {
    var parts = String(name || '?').replace(/@.*$/, '').trim().split(/[\s.]+/).filter(Boolean);
    return ((parts[0] || '?').charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '')).toUpperCase();
  }
  function guestPills(g) {
    return (g.vip ? pill('VIP', 'brass') : '') + (g.bookings >= 2 ? pill('Regular', 'ok') : '') + (g.newsletter ? pill('Newsletter') : '') +
      (g.favourite ? '<span class="pill">' + catDot(g.favourite) + esc(H.catOf(g.favourite).short) + '</span>' : '') +
      (g.bookings ? pill('Books by ' + g.via) : '') + g.tags.map(function (t) { return pill(t, 'brass'); }).join('');
  }
  function guestCard(g) {
    var k = esc(g.key);
    return '<article class="guest' + (g.vip ? ' is-vip' : '') + '">' +
      '<header class="guest-head"><span class="avatar" aria-hidden="true">' + esc(initials(g.name)) + '</span>' +
        '<div class="guest-id"><h3 class="guest-name">' + esc(g.name) + '</h3><p class="small num">' + esc(g.phone || g.email || 'No contact kept') + '</p></div>' +
        '<button type="button" class="star" data-act="gu-vip" data-ref="' + k + '" data-focus="gu-star:' + k + '" aria-pressed="' + g.vip + '" aria-label="' + esc((g.vip ? 'Remove the VIP mark from ' : 'Mark as VIP: ') + g.name) + '">★</button></header>' +
      '<dl class="guest-stats"><div><dt>Visits</dt><dd class="num">' + g.bookings + '</dd></div><div><dt>Spent</dt><dd class="num">' + esc(cash(g.spent)) + '</dd></div>' +
        '<div><dt>Last seen</dt><dd><span data-rel="' + g.lastSeen + '">' + esc(relativeTime(g.lastSeen)) + '</span></dd></div></dl>' +
      '<div class="pills">' + guestPills(g) + '</div>' +
      (g.note ? '<p class="note">' + esc(g.note) + '</p>' : '') +
      '<button type="button" class="link" data-act="gu-open" data-ref="' + k + '" data-focus="gu-open:' + k + '">Open profile</button></article>';
  }
  function guestDrawer(key) {
    return function () {
      var g = guestBook().filter(function (x) { return x.key === key; })[0];
      if (!g) return notice('This guest is no longer in the book.');
      var k = esc(g.key), list = bookings().filter(function (b) { return g.refs.indexOf(b.ref) > -1; });
      return '<div class="detail">' +
        '<header class="guest-head"><span class="avatar avatar--lg" aria-hidden="true">' + esc(initials(g.name)) + '</span>' +
          '<div class="guest-id"><h3 class="detail-title">' + esc(g.name) + '</h3><p class="small num">' + esc([g.phone, g.email].filter(Boolean).join(' · ') || 'No contact kept') + '</p></div></header>' +
        '<div class="pills">' + guestPills(g) + '</div>' +
        '<dl class="facts">' + fact('Visits', g.bookings + (g.requests ? ' and ' + plural(g.requests, 'beauty request', 'beauty requests') : '')) +
          fact('Total spent', '<span class="num">' + esc(cash(g.spent)) + '</span>') + fact('Last seen', esc(stamp(g.lastSeen))) +
          fact('Favourite', g.favourite ? esc(H.catOf(g.favourite).name) : 'Not yet clear') + fact('Books through', esc(g.bookings ? g.via : 'Has not booked yet')) +
          fact('Marketing consent', g.consent ? 'Yes' : 'No') + '</dl>' +
        '<div class="actions">' + btn(g.vip ? 'Remove the VIP mark' : 'Mark as VIP', 'gu-vip', { ref: g.key, cls: g.vip ? 'btn--line' : '' }) + '</div>' +
        '<form class="form" data-form="gu-save" data-ref="' + k + '" novalidate>' +
          field('Tags, separated by commas', '<input type="text" name="tags" maxlength="120" autocomplete="off" data-focus="gu-tags:' + k + '" value="' + esc(g.tags.join(', ')) + '" placeholder="For example, vegetarian, press, birthday in March">') +
          field('Note for the team', '<textarea name="note" rows="3" maxlength="300" data-focus="gu-note:' + k + '">' + esc(g.note) + '</textarea>') +
          '<button type="submit" class="btn btn--sm" data-focus="gu-save:' + k + '">Save tags and note</button></form>' +
        '<h4 class="label">Bookings</h4>' +
        (list.length ? '<div class="rows">' + list.map(function (b) {
          return '<button type="button" class="row row--btn" data-act="bk-open" data-ref="' + esc(b.ref) + '" data-focus="gu-bk:' + esc(b.ref) + '"><span class="row-main"><span class="row-title">' + esc(titleOf(b.eventId)) + '</span>' +
            '<span class="small">' + esc(stamp(b.at) + ' · ' + linesText(b)) + '</span></span><span class="row-side">' + statusPill(b.status) + '<span class="num">' + esc(money(b.total)) + '</span></span></button>';
        }).join('') + '</div>' : notice('No bookings yet. This person joined the newsletter only.')) +
      '</div>';
    };
  }
  function shownGuests() {
    var segment = SEGMENTS.filter(function (s) { return s.id === state.gu.segment; })[0] || SEGMENTS[0], q = state.gu.q.trim().toLowerCase();
    return guestBook().filter(segment.test).filter(function (g) {
      return !q || [g.name, g.phone, g.email, g.note].concat(g.tags).some(function (v) { return String(v || '').toLowerCase().indexOf(q) > -1; });
    });
  }
  VIEWS.guests = {
    enter: function (p) { if (SEGMENTS.some(function (s) { return s.id === p.segment; })) state.gu.segment = p.segment; },
    shell: function () {
      return '<div class="toolbar"><label class="search"><span class="sr-only">Search guests</span><input type="search" id="gu-search" data-input="gu-search" placeholder="Search by name, phone, email or tag" autocomplete="off" value="' + esc(state.gu.q) + '"></label>' +
          '<div class="toolbar-actions"><button type="button" class="btn btn--sm btn--line" data-act="gu-export">Export</button><span id="gu-message"></span></div></div>' +
        '<div class="filters"><div class="filter"><span class="label">Segment</span><div class="chips" id="gu-segments"></div></div></div>' +
        '<p class="small list-count" id="gu-count" role="status"></p>' +
        '<div class="guests" id="gu-list"></div>' +
        '<p class="small aside-line">Marketing messages only go to people who said yes. Notes and tags are for the team and are never shown to guests.</p>';
    },
    fill: function () {
      var all = [], shown = [];
      try { all = guestBook(); shown = shownGuests(); } catch (err) { all = []; shown = []; }
      var current = SEGMENTS.filter(function (s) { return s.id === state.gu.segment; })[0] || SEGMENTS[0];
      region('gu-segments', function () {
        return SEGMENTS.map(function (s) { return chip('gu-segment', s.id, s.label + ' (' + all.filter(s.test).length + ')', s.id === current.id); }).join('');
      });
      region('gu-message', function () {
        return can('messages') ? '<a class="btn btn--sm" href="#/messages?segment=' + current.id + '" data-focus="gu-message">Message ' + (current.id === 'all' ? 'everyone' : 'this segment') + '</a>' : '';
      });
      region('gu-count', function () { return esc(plural(shown.length, 'guest', 'guests') + ' · ' + current.label + (current.id === 'big' ? ' · ' + cash(BIG_SPEND) + ' or more' : current.id === 'regulars' ? ' · two or more bookings' : '')); });
      region('gu-list', function () {
        if (!shown.length) return notice(!all.length ? 'No guests yet. The first booking opens the book.' : state.gu.q ? 'No guest matches that search.' : 'No one is in this segment yet.');
        return shown.map(guestCard).join('');
      });
    }
  };

  /* ------------------------------------------------------------ Messages */
  var CHANNELS = [['app', 'App notification'], ['whatsapp', 'WhatsApp'], ['email', 'Email']];
  var TEMPLATES = [
    { id: 'doors',  label: 'Doors open soon',      title: 'Doors open at eight',        body: 'We are almost ready for you. Doors open at eight and the terrace bar from seven. Have your ticket open in the app when you arrive.' },
    { id: 'few',    label: 'A few places left',    title: 'A few places left',          body: 'There are only a few places left for this one. If you were thinking about it, now is the time.' },
    { id: 'thanks', label: 'Thank you for coming', title: 'Thank you for coming',       body: 'Thank you for spending the evening with us. Tell us how it was, and look out for the next date.' },
    { id: 'new',    label: 'New this week',        title: 'New at the house this week', body: 'A new date has just gone on sale. Open the programme to see it before the places go.' },
    { id: 'place',  label: 'A place has opened',   title: 'A place has opened',         body: 'A place is free for the event you are waiting for. It is held for you for 30 minutes.' }
  ];
  /* Who a message reaches. value: all · segment:<id> · event:<id> · wait:<id> */
  function audienceOf(value) {
    var v = String(value || 'all'), kind = v.split(':')[0], id = v.slice(kind.length + 1);
    if (kind === 'segment') {
      var seg = SEGMENTS.filter(function (s) { return s.id === id; })[0];
      if (seg) return { value: v, label: seg.label, size: guestBook().filter(seg.test).length };
    }
    if (kind === 'event' && eventOf(id)) {
      var seen = {};
      bookings().forEach(function (b) { if (b.eventId === id && !isVoid(b)) seen[phoneKey(b.phone, b.name)] = true; });
      return { value: v, label: 'Guests of ' + titleOf(id), size: Object.keys(seen).length };
    }
    if (kind === 'wait' && eventOf(id)) return { value: v, label: 'The waitlist of ' + titleOf(id), size: waitingFor(id).length };
    return { value: 'all', label: 'Everyone in the guest book', size: guestBook().length };
  }
  function audienceSelect(selected) {
    function opt(value, label) { return '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    var events = allEvents().filter(function (ev) { return evState(ev.id) !== 'archived'; });
    var waits = events.filter(function (ev) { return leftOf(ev) === 0 || waitingFor(ev.id).length; });
    return '<select name="audience" id="msg-audience" data-change="msg-draft">' + opt('all', 'Everyone in the guest book') +
      '<optgroup label="A segment">' + SEGMENTS.slice(1).map(function (s) { return opt('segment:' + s.id, s.label); }).join('') + '</optgroup>' +
      (events.length ? '<optgroup label="Guests of one event">' + events.map(function (ev) { return opt('event:' + ev.id, ev.title); }).join('') + '</optgroup>' : '') +
      (waits.length ? '<optgroup label="The waitlist of one event">' + waits.map(function (ev) { return opt('wait:' + ev.id, ev.title); }).join('') + '</optgroup>' : '') + '</select>';
  }
  function messagePreview(m) {
    var title = m.title || 'Your title', body = m.body || 'Your message appears here as you type.', time = H.fmt.time(new Date());
    var from = '<span class="avatar avatar--sm" aria-hidden="true">BH</span><span class="pv-name">Bēsia Haus</span>';
    if (m.channel === 'whatsapp') {
      return '<div class="pv pv--wa"><p class="pv-bar">' + from + '</p><div class="pv-bubble"><p class="pv-title">' + esc(title) + '</p><p class="pv-text">' + esc(body) + '</p><span class="pv-time num">' + esc(time) + '</span></div>' +
        '<p class="pv-sample">Sample · nothing is sent</p></div>';
    }
    if (m.channel === 'email') {
      return '<div class="pv pv--mail"><p class="pv-bar">' + from + '</p><div class="pv-letter"><p class="pv-from">From ' + esc(H.config.email) + '</p><p class="pv-title">' + esc(title) + '</p><p class="pv-text">' + esc(body) + '</p><p class="pv-text">See you at the house.</p></div>' +
        '<p class="pv-sample">Sample · nothing is sent</p></div>';
    }
    return '<div class="pv pv--app"><p class="pv-clock num">' + esc(time) + '</p><div class="pv-push"><p class="pv-bar">' + from + '<span class="pv-time">now</span></p><p class="pv-title">' + esc(title) + '</p><p class="pv-text">' + esc(body) + '</p></div></div>';
  }
  VIEWS.messages = {
    enter: function (p) {
      if (SEGMENTS.some(function (s) { return s.id === p.segment; })) state.msg.audience = 'segment:' + p.segment;
      else if (p.event && eventOf(p.event)) state.msg.audience = 'event:' + p.event;
      else if (p.wait && eventOf(p.wait)) state.msg.audience = 'wait:' + p.wait;
    },
    shell: function () {
      var m = state.msg;
      return '<div class="grid grid--2-1">' +
        '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Write a message</h2><p class="small">Choose who, choose how, then send.</p></div></header>' +
          '<form class="form" data-form="msg-send" id="msg-form" novalidate>' +
            field('Who is it for?', audienceSelect(audienceOf(m.audience).value)) +
            '<p class="msg-size" id="msg-size" role="status"></p>' +
            '<fieldset class="field"><legend class="field-label">How should it arrive?</legend><div class="seg" id="msg-channels" role="group" aria-label="Channel"></div></fieldset>' +
            '<fieldset class="field"><legend class="field-label">Start from a ready made message</legend><div class="chips">' +
              TEMPLATES.map(function (t) { return '<button type="button" class="chip" data-act="msg-template" data-value="' + t.id + '">' + esc(t.label) + '</button>'; }).join('') + '</div></fieldset>' +
            field('Title', '<input type="text" name="title" maxlength="80" autocomplete="off" data-input="msg-draft" value="' + esc(m.title) + '">', { error: 'title' }) +
            field('Message', '<textarea name="body" rows="4" maxlength="240" data-input="msg-draft">' + esc(m.body) + '</textarea>', { error: 'body' }) +
            '<p class="small" id="msg-left" role="status"></p>' +
            '<div class="composer-foot"><button type="submit" class="btn" id="msg-send">Send message</button><p class="small" id="msg-note"></p></div>' +
          '</form></section>' +
        '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Preview</h2><p class="small">What the guest sees.</p></div></header>' +
          '<div class="phone"><div class="phone-screen" id="msg-preview"></div></div></section>' +
      '</div>' +
      panel('Sent', '<div class="rows" id="msg-history"></div>', { line: 'Every message, who it went to and when.' });
    },
    fill: function () {
      var m = state.msg, aud = audienceOf(m.audience);
      region('msg-channels', function () {
        return CHANNELS.map(function (c) {
          return '<button type="button" class="seg-btn" data-act="msg-channel" data-value="' + c[0] + '" data-focus="msg-channel:' + c[0] + '" aria-pressed="' + (m.channel === c[0]) + '">' + c[1] + '</button>';
        }).join('');
      });
      region('msg-size', function () {
        return aud.size ? 'This reaches <strong class="num">' + aud.size + '</strong> ' + (aud.size === 1 ? 'guest' : 'guests') + ': ' + esc(aud.label) + '.' : 'No one is in this audience yet. Choose another.';
      });
      region('msg-left', function () { return esc((240 - m.body.length) + ' characters left'); });
      region('msg-note', function () { return esc(m.channel === 'app' ? 'It lands in the app inbox at once, with a banner.' : 'Sample channel: the message is recorded here and nothing is sent.'); });
      region('msg-preview', function () { return messagePreview(m); });
      region('msg-history', function () {
        var list = campaigns();
        if (!list.length) return notice('Nothing sent yet. Your first message appears here.');
        return list.map(function (c) {
          var ch = CHANNELS.filter(function (x) { return x[0] === c.channel; })[0];
          return '<div class="row' + (isRecent('msg:' + c.id) ? ' is-new' : '') + '"><span class="row-main"><span class="row-title">' + esc(c.title || 'No title') + '</span><span class="small">' + esc(String(c.body || '')) + '</span>' +
            '<span class="pills">' + pill(ch ? ch[1] : 'Message', 'brass') + pill(String(c.audience || 'Everyone')) + pill(plural(num(c.size), 'guest', 'guests')) +
            (c.sample ? pill('Sample, nothing was sent', 'warn') : pill('Delivered to the app', 'ok')) + '</span></span>' +
            '<span class="row-side"><span class="small" data-rel="' + num(c.at) + '">' + esc(relativeTime(c.at)) + '</span><span class="small">By ' + esc(String(c.by || 'the team')) + '</span></span></div>';
        }).join('');
      });
    }
  };

  /* ------------------------------------------------------------- Website */
  var SITE_PAGES = [['', 'No link'], ['whats-on.html', 'The programme page'], ['space.html', 'The Space page'], ['beauty.html', 'The Beauty page'], ['partners.html', 'The Partners page']];
  function linkChoices(current) {
    var list = SITE_PAGES.map(function (p) { return { value: p[0], label: p[1] }; })
      .concat(bookableEvents().map(function (ev) { return { value: 'event.html?id=' + ev.id, label: 'Event: ' + ev.title }; }));
    if (current && !list.some(function (o) { return o.value === current; })) list.push({ value: current, label: 'The link saved now' });
    return list;
  }
  function reloadPreview() {
    var frame = $('web-frame'); if (!frame) return;
    try { frame.contentWindow.location.reload(); } catch (err) { frame.src = frame.getAttribute('src'); }
  }
  /* Every website control saves through here: store, log, toast, then the preview. */
  function saveSite(patch, what) {
    S.setSite(patch);
    log(what);
    toast('The website shows it now.', { title: 'Saved', tone: 'ok' });
    setTimeout(reloadPreview, 300);
  }
  VIEWS.website = {
    shell: function () {
      var site = siteNow();
      return '<div class="grid grid--web">' +
        '<div class="stack">' +
          '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Announcement bar</h2><p class="small">The thin bar across the top of every page.</p></div><span id="web-announce-state"></span></header>' +
            '<form class="form" data-form="web-announce" novalidate>' +
              '<label class="switch"><input type="checkbox" name="on"' + (site.announce.on ? ' checked' : '') + '><span class="switch-track" aria-hidden="true"></span><span class="switch-text">Show the announcement bar</span></label>' +
              field('What it says', '<input type="text" name="text" maxlength="120" autocomplete="off" value="' + esc(site.announce.text) + '">', { error: 'text' }) +
              field('Where it leads', '<select name="link">' + options(linkChoices(site.announce.link), site.announce.link) + '</select>') +
              '<button type="submit" class="btn btn--sm">Save announcement</button></form></section>' +
          '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Featured event</h2><p class="small">The event the home page leads with.</p></div></header><div id="web-featured"></div></section>' +
          '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Home page line</h2><p class="small">The sentence under the name of the house.</p></div></header>' +
            '<form class="form" data-form="web-line" novalidate>' + field('The line', '<textarea name="line" rows="3" maxlength="160">' + esc(site.heroLine) + '</textarea>', { error: 'line' }) +
            '<button type="submit" class="btn btn--sm">Save line</button></form></section>' +
          '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Home page slides</h2><p class="small">The photographs behind the home page, in this order.</p></div></header>' +
            '<ol class="slides" id="web-slides"></ol><p class="label">Add or remove a photograph</p><div class="photos" id="web-library"></div></section>' +
        '</div>' +
        '<div class="stack stack--sticky">' +
          '<section class="panel"><header class="panel-head"><div><h2 class="panel-title">Live preview</h2><p class="small">The real website, showing what you just saved.</p></div>' +
            '<div class="actions actions--tight"><button type="button" class="btn btn--sm btn--line" data-act="web-reload">Reload</button><a class="btn btn--sm btn--line" href="../index.html" target="_blank" rel="noopener">Open</a></div></header>' +
            '<div class="browser"><div class="browser-bar" aria-hidden="true"><i></i><i></i><i></i><span>Bēsia Haus website</span></div>' +
            '<iframe class="browser-frame" id="web-frame" src="../index.html" title="Live preview of the website" loading="lazy"></iframe></div></section>' +
          panel('Newsletter', '<div id="web-subs"></div>', { line: 'People who joined the list on the website.', aside: '<button type="button" class="btn btn--sm btn--line" data-act="web-export">Export</button>' }) +
        '</div></div>';
    },
    fill: function () {
      var site = siteNow();
      region('web-announce-state', function () { return site.announce.on ? pill('Showing now', 'ok') : pill('Hidden'); });
      region('web-featured', function () {
        var events = bookableEvents(), ev = eventOf(site.featured);
        if (!events.length && !ev) return notice('No event is on sale to feature.');
        var list = (ev ? [] : [{ value: '', label: 'Choose an event' }]).concat(events.map(function (e) { return { value: e.id, label: e.title + ' · ' + H.fmt.dateShort(e.start) }; }));
        if (ev && !events.some(function (e) { return e.id === ev.id; })) list.push({ value: ev.id, label: ev.title + ' · not on sale' });
        return '<div class="featured">' + (ev ? '<img class="thumb-img thumb-img--lg" src="' + eventPhoto(ev, true) + '" alt="" loading="lazy">' : '') +
          '<label class="field"><span class="field-label">Event</span><select data-change="web-featured" data-focus="web-featured">' + options(list, ev ? ev.id : '') + '</select></label></div>';
      });
      region('web-slides', function () {
        var hero = site.hero;
        if (!hero.length) return '<li class="empty">No slides chosen. Add a photograph below.</li>';
        return hero.map(function (id, i) {
          return '<li class="slide"><img class="thumb-img" src="' + photo(id, true) + '" alt="" loading="lazy"><span class="slide-name"><span class="strong">' + esc(photoLabel(id)) + '</span><span class="small">Slide ' + (i + 1) + (i === 0 ? ' · shown first' : '') + '</span></span>' +
            '<span class="actions actions--tight">' + btn('Up', 'web-slide-up', { ref: id, disabled: i === 0 }) + btn('Down', 'web-slide-down', { ref: id, disabled: i === hero.length - 1 }) +
            btn('Remove', 'web-slide-remove', { ref: id, cls: 'btn--line btn--danger-line', disabled: hero.length < 2 }) + '</span></li>';
        }).join('');
      });
      region('web-library', function () { return photoPicker('web-slide-add', site.hero); });
      region('web-subs', function () {
        var list = subscribers();
        if (!list.length) return notice('No sign ups yet. When someone joins the list on the website, they appear here at once.');
        return '<p class="big-num num">' + list.length + '</p><p class="small">' + (list.length === 1 ? 'person is' : 'people are') + ' on the list.</p><ul class="subs">' + list.slice(0, 8).map(function (s) {
          return '<li' + (isRecent('sub:' + s.email) ? ' class="is-new"' : '') + '><span class="strong">' + esc(s.email) + '</span><span class="small">' + esc(String(s.source || 'Website')) + ' · <span data-rel="' + num(s.at) + '">' + esc(relativeTime(s.at)) + '</span></span></li>';
        }).join('') + '</ul>' + (list.length > 8 ? '<p class="small">And ' + (list.length - 8) + ' more in the export.</p>' : '');
      });
    }
  };

  /* ------------------------------------------------------------ Partners */
  function inDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return H.fmt.date(d); }
  var PARTNERS = [
    { name: 'Araba Quaye',           kind: 'Chef',             model: 'Revenue share 70/30', last: 'The Long Table: Harmattan Supper', follow: 9,  status: 'Active' },
    { name: 'Low End Social',        kind: 'DJ collective',    model: 'Fixed hire',          last: 'The Listening Room: Vinyl Sunday', follow: 4,  status: 'Active' },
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
        return '<article class="card card--panel"><div class="card-top">' + pill(p.kind) + '<span class="tag">Sample</span></div>' +
          '<h3 class="row-title">' + esc(p.name) + '</h3><p>' + pill(p.model, 'brass') + '</p>' +
          '<dl class="facts facts--tight">' + fact('Last event', esc(p.last)) + fact('Next follow-up', esc(inDays(p.follow))) + fact('Status', statusPill(p.status)) + '</dl></article>';
      }).join('') + '</div>' +
      panel('Commercial models', '<dl class="models">' + MODELS.map(function (m) { return '<div class="model"><dt>' + pill(m[0], 'brass') + '</dt><dd>' + esc(m[1]) + '</dd></div>'; }).join('') + '</dl>', { line: 'Each partner is set to one of these. The terms can differ partner by partner.' }) +
      '<p class="small aside-line">Partners never sign in here. The house holds every booking.</p>';
    },
    fill: function () {}
  };


  /* --------------------------------------------------------------- Money */
  var FEE_RATE = 0.0195;
  /* Sample partner terms, matched to the Partners section. */
  var SPLITS = {
    'harmattan-supper': { partner: 'Araba Quaye',      model: 'Revenue share 70/30', share: 0.7 },
    'listening-room':   { partner: 'Low End Social',   model: 'Fixed hire',          fixed: 1200 },
    'sound-bath':       { partner: 'Selasi Adjei',     model: 'Residency',           share: 0.5 },
    'clay-and-wine':    { partner: 'Clay House Accra', model: 'Co-produced',         share: 0.5 }
  };
  function moneyRows() {
    var list = bookings();
    return allEvents().map(function (ev) {
      var mine = list.filter(function (b) { return b.eventId === ev.id && b.status !== 'Cancelled'; });
      if (!mine.length) return null;
      var gross = sum(mine, function (b) { return b.total; });
      var refunds = sum(mine.filter(function (b) { return b.status === 'Refunded'; }), function (b) { return b.total; });
      var fee = Math.round(gross * FEE_RATE), left = Math.max(0, gross - refunds - fee), split = SPLITS[ev.id] || null;
      var partner = !split ? 0 : split.fixed != null ? left : Math.round(left * split.share);
      return { ev: ev, tickets: sum(mine.filter(function (b) { return b.status === 'Paid'; }), ticketCount), gross: gross, refunds: refunds, fee: fee, split: split,
        partner: partner, house: split && split.fixed != null ? split.fixed : left - partner };
    }).filter(Boolean);
  }
  function moneyTotals() {
    var list = bookings().filter(function (b) { return b.status !== 'Cancelled'; });
    var gross = sum(list, function (b) { return b.total; }), refunds = sum(list.filter(function (b) { return b.status === 'Refunded'; }), function (b) { return b.total; });
    var fee = Math.round(gross * FEE_RATE);
    return { gross: gross, refunds: refunds, fee: fee, net: Math.max(0, gross - refunds - fee), count: list.length,
      discounts: sum(list, function (b) { return b.discount; }), coded: list.filter(function (b) { return !!promoCode(b); }).length };
  }
  function payouts() {
    var monday = mondayOf(new Date()), today = new Date(), out = [], k, i, d, total;
    today.setHours(12, 0, 0, 0);
    var next = new Date(monday); next.setDate(next.getDate() + 7);
    out.push({ date: next, amount: Math.round(sum(salesByDay(7), function (x) { return x.live; }) * (1 - FEE_RATE)), due: true });
    for (k = 0; k < 3; k++) {
      d = new Date(monday); d.setDate(d.getDate() - 7 * k); d.setHours(12, 0, 0, 0);
      var ago = Math.round((today - d) / 864e5);
      total = 0;
      for (i = 1; i <= 7; i++) total += sampleDay(ago + i).sales;
      out.push({ date: d, amount: Math.round(total * (1 - FEE_RATE)), due: false });
    }
    return out;
  }
  VIEWS.money = {
    shell: function () {
      return '<div class="kpis kpis--four" id="mo-tiles"></div>' +
        '<section class="panel panel--list"><header class="panel-head"><div><h2 class="panel-title">By event, with the partner split</h2><p class="small">Bookings held in this demonstration. Partner terms are samples.</p></div>' +
          '<button type="button" class="btn btn--sm btn--line" data-act="mo-export">Export</button></header><div id="mo-table"></div></section>' +
        '<div class="grid grid--2">' +
          panel('Payouts', '<div class="rows" id="mo-payouts"></div>', { line: 'Paystack pays the house every Monday.', aside: pill('Sample history', 'warn') }) +
          panel('Promo codes and discounts', '<div id="mo-promos"></div>', { line: 'What the codes have cost so far.' }) +
        '</div>' +
        '<p class="small aside-line">Fees are an estimate at 1.95 percent of sales. The real figures come from the Paystack statement.</p>';
    },
    fill: function () {
      region('mo-tiles', function () {
        var t = moneyTotals();
        return [
          { key: 'gross', label: 'Gross sales', value: t.gross, money: true, sub: plural(t.count, 'booking', 'bookings') + ' held here', tone: TONE.brass },
          { key: 'fee', label: 'Paystack fees', value: t.fee, money: true, sub: 'Estimate at 1.95 percent', tone: TONE.indigo },
          { key: 'refunds', label: 'Refunds', value: t.refunds, money: true, sub: 'Sent back to guests', tone: TONE.clay },
          { key: 'net', label: 'Net to share', value: t.net, money: true, sub: 'After fees and refunds', tone: TONE.sage }
        ].map(function (k) { return kpiTile(k, false); }).join('');
      });
      countUp($('mo-tiles'));
      region('mo-table', function () {
        var rows = moneyRows();
        if (!rows.length) return notice('No sales yet. The first paid booking appears here.');
        return table('Sales by event with the partner split', [{ label: 'Event' }, { label: 'Tickets', cls: 'is-num' }, { label: 'Gross', cls: 'is-num' }, { label: 'Refunds', cls: 'is-num' }, { label: 'Fees', cls: 'is-num' }, { label: 'Partner' }, { label: 'Partner share', cls: 'is-num' }, { label: 'House share', cls: 'is-num' }],
          rows.map(function (r) {
            return '<tr>' + cell('Event', '<span class="with-dot">' + catDot(r.ev.cat) + '<span>' + esc(r.ev.title) + '</span></span>') +
              cell('Tickets', '<span class="num">' + r.tickets + '</span>', 'is-num') + cell('Gross', '<span class="num">' + esc(cash(r.gross)) + '</span>', 'is-num') +
              cell('Refunds', '<span class="num">' + esc(cash(r.refunds)) + '</span>', 'is-num') + cell('Fees', '<span class="num">' + esc(cash(r.fee)) + '</span>', 'is-num') +
              cell('Partner', r.split ? '<span class="strong">' + esc(r.split.partner) + '</span><span class="small">' + esc(r.split.model) + ' · sample</span>' : '<span class="small">House event</span>') +
              cell('Partner share', '<span class="num">' + esc(cash(r.partner)) + '</span>', 'is-num') +
              cell('House share', '<span class="num strong">' + esc(cash(r.house)) + '</span>' + (r.split && r.split.fixed != null ? '<span class="small">Hire fee</span>' : ''), 'is-num') + '</tr>';
          }));
      });
      region('mo-payouts', function () {
        return payouts().map(function (p) {
          return '<div class="row"><span class="row-main"><span class="row-title">' + esc(H.fmt.full(p.date)) + '</span><span class="small">' + esc(p.due ? 'Builds as bookings arrive this week' : 'Paid to the house account · sample') + '</span></span>' +
            '<span class="row-side"><span class="num strong">' + esc(cash(p.amount)) + '</span>' + (p.due ? pill('Due', 'warn') : pill('Paid', 'ok')) + '</span></div>';
        }).join('');
      });
      region('mo-promos', function () {
        var t = moneyTotals(), list = promos();
        return '<p class="big-num num">' + esc(cash(t.discounts)) + '</p><p class="small">given away across ' + esc(plural(t.coded, 'booking', 'bookings')) + ' with a code.</p>' +
          (list.length ? barRows(list.map(function (p) { return { label: p.code, value: p.uses, text: plural(p.uses, 'use', 'uses') + (p.active ? '' : ' · off'), tone: p.active ? TONE.brass : '#6B7280' }; })) : notice('No promo codes yet.')) +
          (can('events') ? '<p><a class="link" href="#/events?tab=promos" data-focus="mo-promos-link">Manage promo codes</a></p>' : '');
      });
    }
  };

  /* ------------------------------------------------------------ Insights */
  var WEEK_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  VIEWS.insights = {
    shell: function () {
      return '<div class="kpis kpis--four" id="in-tiles"></div>' +
        '<div class="grid grid--2">' +
          panel('Sales by category', '<div id="in-cat"></div>', { line: 'The bookings held in this demonstration.' }) +
          panel('Sales by weekday', '<div id="in-dow"></div><p class="chart-note">Four weeks of sample history, with live bookings on top.</p>', { line: 'The days that carry the house.' }) +
          panel('Fill rate by event', '<div id="in-fill"></div>', { line: 'Places sold against capacity, for events on sale.' }) +
          panel('Where bookings come from', '<div id="in-channel"></div>', { line: 'The website, the app and the team.' }) +
        '</div>' +
        panel('Top events', '<div class="strip" id="in-top"></div>', { line: 'Ranked by places sold.' });
    },
    fill: function () {
      var month = salesByDay(28), byDow = [0, 0, 0, 0, 0, 0, 0];
      month.forEach(function (d) { byDow[(d.date.getDay() + 6) % 7] += d.sales; });
      var best = byDow.indexOf(Math.max.apply(null, byDow));
      region('in-tiles', function () {
        var guests = guestBook().filter(function (g) { return g.bookings > 0; }), repeat = guests.filter(function (g) { return g.bookings >= 2; }).length;
        var paid = bookings().filter(function (b) { return !isVoid(b) && b.total > 0; });
        return [
          { key: 'repeat', label: 'Repeat guest rate', value: guests.length ? Math.round(repeat / guests.length * 100) : 0, suffix: '%', sub: repeat + ' of ' + plural(guests.length, 'guest', 'guests') + ' came back', tone: TONE.plum },
          { key: 'order', label: 'Average order', value: paid.length ? Math.round(sum(paid, function (b) { return b.total; }) / paid.length) : 0, money: true, sub: 'Paid bookings only', tone: TONE.brass },
          { key: 'best', label: 'Best day', text: WEEK_NAMES[best], sub: cash(byDow[best]) + ' in four weeks', tone: TONE.clay },
          { key: 'book', label: 'Guests in the book', value: guests.length, sub: plural(subscribers().length, 'newsletter sign up', 'newsletter sign ups'), tone: TONE.sage }
        ].map(function (k) { return kpiTile(k, false); }).join('');
      });
      countUp($('in-tiles'));
      region('in-cat', function () {
        var segs = categorySegments().filter(function (s) { return s.value > 0; });
        if (!segs.length) return notice('No paid bookings yet.');
        return barRows(segs.sort(function (a, b) { return b.value - a.value; }).map(function (s) { return { label: s.label, value: s.value, text: cash(s.value), tone: s.tone }; }));
      });
      region('in-dow', function () {
        return barRows(WEEK_NAMES.map(function (name, i) { return { label: name, value: byDow[i], text: cash(byDow[i]), tone: i === best ? TONE.brass : TONE.indigo }; }));
      });
      region('in-fill', function () {
        var list = bookableEvents();
        if (!list.length) return notice('No event is on sale.');
        return barRows(list.map(function (ev) {
          var sold = soldOf(ev), cap = num(ev.capacity), pct = Math.round(sold / cap * 100);
          return { label: ev.title, value: pct, max: 100, text: pct + '% · ' + sold + ' of ' + cap, tone: catColour(ev.cat) };
        }));
      });
      region('in-channel', function () {
        var parts = channelParts();
        if (!sum(parts, function (p) { return p.value; })) return notice('No paid bookings yet.');
        return splitBar(parts);
      });
      region('in-top', function () {
        var list = bookableEvents().slice().sort(function (a, b) { return soldOf(b) - soldOf(a); }).slice(0, 6);
        if (!list.length) return notice('No event is on sale.');
        return list.map(function (ev, i) {
          return '<div class="mini"><span class="mini-photo"><img src="' + eventPhoto(ev, true) + '" alt="" loading="lazy" decoding="async"><span class="mini-when num">No. ' + (i + 1) + '</span></span>' +
            '<span class="mini-body"><span class="mini-title">' + esc(ev.title) + '</span>' + capacityBar(ev) + '<span class="mini-meta num">' + soldOf(ev) + ' of ' + num(ev.capacity) + ' sold · from ' + esc(money(H.fromPrice(ev))) + '</span></span></div>';
        }).join('');
      });
    }
  };

  /* ---------------------------------------------------------------- Team */
  VIEWS.team = {
    shell: function () {
      return '<div class="cards" id="tm-roles"></div>' +
        panel('Activity log', '<ol class="feed" id="tm-log"></ol>', { line: 'Every change made from this management system, newest first.', aside: liveDot('Live') });
    },
    fill: function () {
      region('tm-roles', function () {
        return ROLES.map(function (r) {
          var names = r.can.map(function (id) { var s = sectionOf(id); return s ? s.name : id; }).join(', ');
          return '<article class="card card--panel' + (r.id === state.role ? ' is-current' : '') + '"><div class="card-top">' + pill(r.id, 'brass') + '<span class="tag">Sample person</span></div>' +
            '<header class="guest-head"><span class="avatar" aria-hidden="true">' + esc(initials(r.person)) + '</span><div class="guest-id"><h3 class="guest-name">' + esc(r.person) + '</h3><p class="small">' + esc(r.sees) + '</p></div></header>' +
            '<p class="small">' + esc(plural(r.can.length, 'section', 'sections') + ': ' + names) + '</p>' +
            (r.id === state.role ? '<p>' + pill('You are viewing as ' + r.id, 'ok') + '</p>' : '<div class="actions">' + btn('View as ' + r.id, 'role', { value: r.id }) + '</div>') + '</article>';
        }).join('');
      });
      region('tm-log', function () {
        var list = activity();
        if (!list.length) return '<li class="empty">Nothing yet. Refund a booking, make a promo code or change the website, and it is written here.</li>';
        return list.map(function (a) {
          return '<li class="feed-item"><i class="dot" style="--cat:' + TONE.brass + '" aria-hidden="true"></i><div class="feed-main"><p class="feed-title">' + esc(String(a.what || '')) + '</p>' +
            '<p class="feed-line">By ' + esc(String(a.who || 'the team')) + ' · ' + esc(stamp(a.at)) + '</p></div><time class="feed-time" data-rel="' + num(a.at) + '">' + esc(relativeTime(a.at)) + '</time></li>';
        }).join('');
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
  /* A form inside the drawer was saved: let the drawer repaint, then put the cursor back. */
  function afterDrawerForm(focusKey) {
    if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
    delete waiting['drawer-body'];
    refreshNow();
    var back = byFocusKey($('drawer-body'), focusKey);
    if (back) back.focus({ preventScroll: true });
  }
  /* Saves rows as a spreadsheet file the person can open in Excel or Sheets. */
  function saveCSV(name, rows, what) {
    try {
      var blob = new Blob([String.fromCharCode(0xFEFF) + toCSV(rows)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = url; a.download = 'besia-haus-' + name + '-' + dayKey(new Date()) + '.csv';
      doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      log('Exported ' + what);
      toast(what.charAt(0).toUpperCase() + what.slice(1) + ' saved as a spreadsheet file.', { title: 'Exported' });
    } catch (err) { toast('The file could not be made in this browser.', { tone: 'stop' }); }
  }
  function moveSlide(id, by) {
    var hero = siteNow().hero.slice(), i = hero.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= hero.length) return;
    hero.splice(i, 1); hero.splice(j, 0, id);
    saveSite({ hero: hero }, 'Changed the order of the home page slides');
  }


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
      var data = [['Reference', 'Guest', 'Phone', 'Email', 'Event', 'Tickets', 'Total (GHS)', 'Paid by', 'Source', 'Status', 'Arrived', 'Promo code', 'Discount (GHS)', 'Booked']].concat(rows.map(function (b) {
        return [b.ref, b.name, b.phone, b.email || '', titleOf(b.eventId), b.lines.map(function (l) { return l.qty + ' x ' + l.name; }).join('; '), b.total, payLabel(b), sourceLabel(b), b.status, b.checkedIn ? 'Yes' : 'No', promoCode(b), num(b.discount), new Date(b.at).toISOString()];
      }));
      try {
        var blob = new Blob(['﻿' + toCSV(data)], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob), a = doc.createElement('a');
        a.href = url; a.download = 'besia-haus-bookings-' + dayKey(new Date()) + '.csv';
        doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        log('Exported ' + plural(rows.length, 'booking', 'bookings'));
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
      log('Checked in ' + b.name + ' for ' + titleOf(b.eventId));
      refreshNow();
      keepFocus(null, 'bk-checkin:' + ref + ':');
      toast(b.name + ' is checked in.', { title: 'Arrived', tone: 'ok' });
    },
    'bk-resend': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || isVoid(b)) return;
      once('resend:' + ref, el, function () {
        S.pushInbox({ title: 'Your ticket for ' + titleOf(b.eventId), body: 'Hello ' + b.name + ', here is your ticket again. Your reference is ' + b.ref + '. Show the code at the door.', route: 'tickets' });
        S.updateBooking(ref, { resent: arr(b.resent).concat([Date.now()]).slice(-10) });
        log('Sent the ticket again to ' + b.name + ' (' + ref + ')');
        toast('The ticket is in the app inbox now.', { title: 'Ticket sent again', tone: 'ok' });
      });
    },
    'bk-refund': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || isVoid(b)) return;
      once('refund:' + ref, el, function () {
        return ask({ title: 'Refund this booking?', text: money(b.total) + ' goes back to ' + b.name + ' and the ' + plural(guestsOf(b), 'place goes', 'places go') + ' back on sale. In the real build the refund is sent through Paystack.', ok: 'Refund', cancel: 'Keep the booking', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.updateBooking(ref, { status: 'Refunded', refundedAt: Date.now() });
          log('Refunded ' + money(b.total) + ' to ' + b.name + ' (' + ref + ')');
          toast('Booking ' + ref + ' is refunded. The places are free again.', { title: 'Refunded' });
        });
      });
    },
    'bk-cancel': function (el) {
      var ref = el.getAttribute('data-ref'), b = bookingByRef(ref);
      if (!b || isVoid(b)) return;
      once('cancel:' + ref, el, function () {
        return ask({ title: 'Cancel this booking?', text: 'The booking for ' + b.name + ' is cancelled and its ' + plural(guestsOf(b), 'place goes', 'places go') + ' back on sale.', ok: 'Cancel booking', cancel: 'Keep the booking', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.updateBooking(ref, { status: 'Cancelled', cancelledAt: Date.now() });
          log('Cancelled the booking for ' + b.name + ' (' + ref + ')');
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
    'ev-tab': function (el) {
      var tab = el.getAttribute('data-value');
      if (tab === state.ev.tab || !EV_TABS.some(function (t) { return t[0] === tab; })) return;
      state.ev.tab = tab; state.ev.composing = false; state.ev.editing = null; state.ev.seed = null; state.params = {};
      $('ev-pane').innerHTML = eventsPane();
      ['ev-wait', 'promo-list', 'ev-list', 'ev-count'].forEach(function (id) { delete painted[id]; });
      refreshNow();
    },
    'ev-new': function () {
      if (state.ev.composing && !state.ev.editing) { var t = $('ev-form'); if (t) t.elements.title.focus(); return; }
      openComposer(null, '', null);
    },
    'ev-edit': function (el) {
      var ev = eventOf(el.getAttribute('data-ref'));
      if (ev && ev.custom) openComposer(seedFrom(ev, false), eventPhotoName(ev), ev.id);
    },
    'ev-dup': function (el) {
      var ev = eventOf(el.getAttribute('data-ref'));
      if (!ev) return;
      openComposer(seedFrom(ev, true), eventPhotoName(ev), null);
      toast('A copy is open at the top. Check the date, then publish.', { title: 'Duplicated' });
    },
    'ev-close': function () {
      state.ev.composing = false; state.ev.editing = null; state.ev.seed = null;
      $('ev-composer').innerHTML = '';
      var b = $('ev-new'); if (b) b.focus();
    },
    'ev-photo': function (el) {
      var id = el.getAttribute('data-value');
      if (!isPhotoName(id)) return;
      state.ev.img = id; state.ev.imgPicked = true;
      paintPhotos(); previewDraft();
    },
    'wl-offer': function (el) {
      var id = el.getAttribute('data-ref'), ev = eventOf(id), who = el.getAttribute('data-value') || '';
      if (!ev) return;
      if (who.indexOf('sample') === 0) { toast('This is a sample guest, so nothing was sent. A live guest gets the offer in the app at once.', { title: 'Sample' }); return; }
      once('offer:' + id, el, function () {
        S.pushInbox({ title: 'A place has opened', body: 'A place is free at ' + ev.title + '. It is held for you for 30 minutes. Open the event to claim it.', route: 'whats-on' });
        S.updateWaitlist(id, { offered: Date.now() });
        log('Offered a waitlist place at ' + ev.title);
        toast('The guest has the offer in the app now. The place is held for 30 minutes.', { title: 'Place offered', tone: 'ok' });
      });
    },
    'wl-remove': function (el) {
      var id = el.getAttribute('data-ref'), ev = eventOf(id);
      if (!ev) return;
      once('unwait:' + id, el, function () {
        return ask({ title: 'Remove from the waitlist?', text: 'The guest leaves the waitlist for ' + ev.title + '. They can join again from the app.', ok: 'Remove', cancel: 'Keep them on the list', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.leaveWaitlist(id);
          log('Removed a guest from the waitlist for ' + ev.title);
          toast('Removed from the waitlist.', { title: 'Waitlist' });
        });
      });
    },
    'promo-toggle': function (el) {
      var code = el.getAttribute('data-ref'), hit = promos().filter(function (p) { return p.code === code; })[0];
      if (!hit) return;
      once('promo:' + code, el, function () {
        S.savePromos(readList('promos').map(function (p) { if (p.code === code) p.active = !hit.active; return p; }));
        log((hit.active ? 'Switched off' : 'Switched on') + ' the promo code ' + code);
        toast(hit.active ? code + ' no longer works at checkout.' : code + ' works at checkout again.', { title: hit.active ? 'Code switched off' : 'Code switched on' });
      });
    },
    'promo-delete': function (el) {
      var code = el.getAttribute('data-ref');
      if (!promos().some(function (p) { return p.code === code; })) return;
      once('promo:' + code, el, function () {
        return ask({ title: 'Delete this code?', text: code + ' stops working at once and its count of uses is lost. Switch it off instead to keep the history.', ok: 'Delete', cancel: 'Keep the code', danger: true }).then(function (yes) {
          if (yes === null) return;
          S.removePromo(code);
          log('Deleted the promo code ' + code);
          toast(code + ' was deleted.', { title: 'Deleted' });
        });
      });
    },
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
          log(STATE_WORDS[next] + ': ' + ev.title);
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
          log('Deleted the event ' + ev.title);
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
        log('Approved a beauty appointment (' + ref + ')');
        toast('Approved. In the real build the guest now gets a deposit link.', { title: 'Appointment approved', tone: 'ok' });
      });
    },
    'ap-decline': function (el) {
      var ref = el.getAttribute('data-ref');
      once('decline:' + ref, el, function () {
        return ask({ title: 'Decline this request?', text: 'The guest is told kindly, with your reason.', ok: 'Decline', cancel: 'Go back', danger: true, input: { label: 'A short reason', required: true } }).then(function (reason) {
          if (reason === null) return;
          S.updateBeautyRequest(ref, { status: 'Declined', reason: String(reason).slice(0, 200), decidedAt: Date.now() });
          log('Declined a beauty appointment (' + ref + ')');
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

    /* guests */
    'gu-segment': setFilter('gu', 'segment'),
    'gu-open': function (el) { openDrawer({ title: 'Guest profile', render: guestDrawer(el.getAttribute('data-ref')) }); },
    'gu-vip': function (el) {
      var key = el.getAttribute('data-ref'), g = guestBook().filter(function (x) { return x.key === key; })[0];
      if (!g) return;
      S.setGuestNote(key, { vip: !g.vip });
      log(g.vip ? 'Removed the VIP mark from ' + g.name : 'Marked ' + g.name + ' as VIP');
      refreshNow();
      keepFocus(el, el.getAttribute('data-focus'));
      toast(g.vip ? g.name + ' is no longer marked as VIP.' : g.name + ' is now marked as VIP.', { title: 'Guest book' });
    },
    'gu-export': function () {
      var list = shownGuests();
      if (!list.length) { toast('There is no one to export in this view.'); return; }
      saveCSV('guests', [['Name', 'Phone', 'Email', 'Visits', 'Total spent (GHS)', 'Last seen', 'Favourite', 'Books through', 'VIP', 'Tags', 'Marketing consent']].concat(list.map(function (g) {
        return [g.name, g.phone, g.email, g.bookings, g.spent, g.lastSeen ? new Date(g.lastSeen).toISOString() : '', g.favourite ? H.catOf(g.favourite).short : '', g.via, g.vip ? 'Yes' : 'No', g.tags.join('; '), g.consent ? 'Yes' : 'No'];
      })), plural(list.length, 'guest', 'guests'));
    },

    /* messages */
    'msg-channel': function (el) {
      var c = el.getAttribute('data-value');
      if (!CHANNELS.some(function (x) { return x[0] === c; })) return;
      state.msg.channel = c;
      refreshNow();
    },
    'msg-template': function (el) {
      var id = el.getAttribute('data-value'), t = TEMPLATES.filter(function (x) { return x.id === id; })[0], form = $('msg-form');
      if (!t || !form) return;
      form.elements.title.value = t.title; form.elements.body.value = t.body;
      state.msg.title = t.title; state.msg.body = t.body;
      refreshNow();
      form.elements.body.focus();
    },

    /* website */
    'web-reload': reloadPreview,
    'web-slide-up': function (el) { moveSlide(el.getAttribute('data-ref'), -1); },
    'web-slide-down': function (el) { moveSlide(el.getAttribute('data-ref'), 1); },
    'web-slide-remove': function (el) {
      var id = el.getAttribute('data-ref'), hero = siteNow().hero;
      if (hero.length < 2 || hero.indexOf(id) === -1) return;
      saveSite({ hero: hero.filter(function (x) { return x !== id; }) }, 'Removed a home page slide: ' + photoLabel(id));
    },
    'web-slide-add': function (el) {
      var id = el.getAttribute('data-value'), hero = siteNow().hero;
      if (!isPhotoName(id)) return;
      if (hero.indexOf(id) > -1) {
        if (hero.length < 2) { toast('Keep at least one slide on the home page.'); return; }
        saveSite({ hero: hero.filter(function (x) { return x !== id; }) }, 'Removed a home page slide: ' + photoLabel(id));
        return;
      }
      if (hero.length >= 8) { toast('The home page takes eight slides at most. Remove one first.'); return; }
      saveSite({ hero: hero.concat([id]) }, 'Added a home page slide: ' + photoLabel(id));
    },
    'web-export': function () {
      var list = subscribers();
      if (!list.length) { toast('No one has joined the list yet, so there is nothing to export.'); return; }
      saveCSV('newsletter', [['Email', 'Source', 'Joined']].concat(list.map(function (s) { return [s.email, String(s.source || 'Website'), num(s.at) ? new Date(num(s.at)).toISOString() : '']; })), plural(list.length, 'newsletter sign up', 'newsletter sign ups'));
    },

    /* money */
    'mo-export': function () {
      var rows = moneyRows();
      if (!rows.length) { toast('There are no sales to export yet.'); return; }
      saveCSV('money', [['Event', 'Tickets', 'Gross (GHS)', 'Refunds (GHS)', 'Fees (GHS)', 'Partner', 'Model', 'Partner share (GHS)', 'House share (GHS)']].concat(rows.map(function (r) {
        return [r.ev.title, r.tickets, r.gross, r.refunds, r.fee, r.split ? r.split.partner : 'House event', r.split ? r.split.model : '', r.partner, r.house];
      })), 'the money report');
    },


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
    'msg-draft': function (el) { state.msg.audience = audienceOf(el.value).value; refreshNow(); },
    'web-featured': function (el) {
      var ev = eventOf(el.value);
      if (ev) saveSite({ featured: ev.id }, 'Featured ' + ev.title + ' on the website');
    },
    'nb-sync': syncNewBooking,
    'ev-draft': function () { syncPhoto(); previewDraft(); },
    'en-step': function (el) { state.en.step = el.value; refreshNow(); },
    'en-move': function (el) {
      var ref = el.getAttribute('data-ref'), step = el.value;
      if (H.statuses.indexOf(step) === -1) return;
      state.en.step = step;                        // on a phone, follow the card to its new step
      glow('enquiry:' + ref);
      S.updateEnquiry(ref, { status: step });
      log('Moved an enquiry to ' + step + ' (' + ref + ')');
      refreshNow();
      var moved = $('en-board') ? byFocusKey($('en-board'), 'en-move:' + ref) : null;
      if (moved && moved.scrollIntoView) moved.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      toast('Moved to ' + step + '.', { title: 'Enquiry updated' });
    },
    'door-event': function (el) { state.door.event = el.value; state.door.result = null; refreshNow(); }
  };

  var INPUTS = {
    'gu-search': function (el) { state.gu.q = el.value; refreshNow(); },
    'msg-draft': function () {
      var form = $('msg-form'); if (!form) return;
      state.msg.title = form.elements.title.value; state.msg.body = form.elements.body.value;
      refreshNow();
    },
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
      log('Added a booking for ' + name + ' (' + saved.ref + ')');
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
      var price = Number(draft.price), old = state.ev.editing ? eventOf(state.ev.editing) : null;
      var record = {
        title: draft.title, posterTitle: esc(draft.title), cat: draft.cat, img: isPhotoName(draft.img) ? draft.img : H.catOf(draft.cat).img,
        start: new Date(draft.date + 'T' + draft.start + ':00').toISOString(), end: new Date(draft.date + 'T' + draft.end + ':00').toISOString(),
        room: draft.room, capacity: Number(draft.capacity), price: price, line: draft.line, kind: price > 0 ? 'ticket' : 'rsvp'
      };
      if (old && old.custom) { record.id = old.id; S.removeEvent(old.id); }
      var saved = S.addEvent(record);
      log((old ? 'Edited the event ' : 'Published the event ') + draft.title);
      state.ev.composing = false; state.ev.editing = null; state.ev.seed = null;
      $('ev-composer').innerHTML = '';
      if (saved && saved.id) { glow('event:' + saved.id); state.params = { event: saved.id }; }
      refreshNow();
      var card = saved && $('event-' + saved.id);
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
      toast(old ? 'Saved. The website and the app show the change now.' : 'Published. It is live on the website and in the app now.', { title: draft.title, tone: 'ok' });
      var again = $('ev-new'); if (again) again.focus({ preventScroll: true });
    },
    'bk-rename': function (form) {
      var ref = form.getAttribute('data-ref'), b = bookingByRef(ref), name = form.elements.name.value.trim().replace(/\s+/g, ' ');
      if (!b) return;
      if (name.length < 2 || name.length > 80) { $('bk-form-error').textContent = 'Enter the name for the ticket, 2 to 80 characters.'; form.elements.name.focus(); return; }
      if (name === b.name) { toast('That is already the name on the ticket.'); return; }
      S.updateBooking(ref, { name: name, renamedFrom: b.name, renamedAt: Date.now() });
      log('Changed the name on ' + ref + ' from ' + b.name + ' to ' + name);
      afterDrawerForm('bk-name-save:' + ref);
      toast('The ticket now says ' + name + '.', { title: 'Name changed', tone: 'ok' });
    },
    'bk-note': function (form) {
      var ref = form.getAttribute('data-ref'), b = bookingByRef(ref), text = form.elements.note.value.trim();
      if (!b) return;
      if (text.length < 2) { $('bk-form-error').textContent = 'Write the note first.'; form.elements.note.focus(); return; }
      S.updateBooking(ref, { notes: arr(b.notes).filter(isObj).concat([{ text: text.slice(0, 200), at: Date.now(), who: roleNow().person }]).slice(-20) });
      log('Added a note to booking ' + ref);
      form.elements.note.value = '';
      afterDrawerForm('bk-note:' + ref);
      toast('The note is on the timeline.', { title: 'Note added' });
    },
    'gu-save': function (form) {
      var key = form.getAttribute('data-ref'), g = guestBook().filter(function (x) { return x.key === key; })[0];
      if (!g) return;
      var tags = form.elements.tags.value.split(',').map(function (t) { return t.trim().replace(/\s+/g, ' ').slice(0, 24); }).filter(Boolean)
        .filter(function (t, i, all) { return all.indexOf(t) === i; }).slice(0, 8);
      S.setGuestNote(key, { tags: tags, note: form.elements.note.value.trim().slice(0, 300) });
      log('Updated the notes on ' + g.name);
      afterDrawerForm('gu-save:' + key);
      toast('Saved to the profile of ' + g.name + '.', { title: 'Guest book', tone: 'ok' });
    },
    'msg-send': function (form) {
      var m = state.msg, el = form.elements, title = el.title.value.trim(), body = el.body.value.trim(), aud = audienceOf(el.audience.value), errors = {};
      if (title.length < 3) errors.title = 'Give the message a title of at least 3 characters.';
      if (body.length < 5) errors.body = 'Write the message first.';
      if (!showErrors(form, errors)) return;
      if (!aud.size) { toast('No one is in this audience yet. Choose another.', { tone: 'stop' }); return; }
      var submit = $('msg-send');
      if (submit.disabled) return;
      submit.disabled = true;
      setTimeout(function () { if (submit.isConnected) submit.disabled = false; }, 1200);
      var channel = CHANNELS.some(function (c) { return c[0] === m.channel; }) ? m.channel : 'app';
      if (channel === 'app') S.pushInbox({ title: title, body: body, route: 'inbox' });
      var saved = S.addCampaign({ channel: channel, audience: aud.label, size: aud.size, title: title.slice(0, 80), body: body.slice(0, 240), sample: channel !== 'app', by: roleNow().person });
      if (saved && saved.id) glow('msg:' + saved.id);
      log('Sent a message to ' + aud.label + ' (' + plural(aud.size, 'guest', 'guests') + ')');
      m.title = ''; m.body = ''; el.title.value = ''; el.body.value = '';
      refreshNow();
      toast(channel === 'app' ? 'It is in the app inbox now. Open the app to see the banner.' : 'Recorded as a sample. Nothing was sent.', { title: channel === 'app' ? 'Message sent' : 'Sample message recorded', tone: 'ok' });
    },
    'promo-add': function (form) {
      var el = form.elements, code = el.code.value.toUpperCase().replace(/\s+/g, ''), kind = el.kind.value === 'amount' ? 'amount' : 'percent', value = Number(el.amount.value), errors = {};
      if (!/^[A-Z0-9]{3,16}$/.test(code)) errors.code = 'Use 3 to 16 letters and numbers, with no spaces.';
      else if (promos().some(function (p) { return p.code === code; })) errors.code = 'That code already exists. Switch it on in the list, or choose another.';
      if (!/^\d+$/.test(el.amount.value.trim()) || value < 1 || value > (kind === 'percent' ? 100 : 100000)) errors.amount = kind === 'percent' ? 'Enter a whole number from 1 to 100.' : 'Enter a whole number of cedis from 1 to 100000.';
      if (!showErrors(form, errors)) return;
      var saved = S.addPromo({ code: code, kind: kind, value: value, note: el.note.value.trim().slice(0, 80) });
      if (!saved) { toast('That code could not be saved. Please try another.', { tone: 'stop' }); return; }
      glow('promo:' + code);
      log('Created the promo code ' + code + ' (' + promoText({ kind: kind, value: value }) + ')');
      form.reset();
      refreshNow();
      el.code.focus();
      toast(code + ' works at checkout now, on the website and in the app.', { title: 'Promo code created', tone: 'ok' });
    },
    'web-announce': function (form) {
      var el = form.elements, on = !!el.on.checked, text = el.text.value.trim().replace(/\s+/g, ' ').slice(0, 120), link = el.link.value, errors = {};
      if (on && text.length < 3) errors.text = 'Write what the bar should say, or switch it off.';
      if (!linkChoices(siteNow().announce.link).some(function (o) { return o.value === link; })) link = '';
      if (!showErrors(form, errors)) return;
      saveSite({ announce: { on: on, text: text, link: link } }, on ? 'Changed the website announcement to: ' + text.slice(0, 80) : 'Switched the website announcement off');
    },
    'web-line': function (form) {
      var line = form.elements.line.value.trim().replace(/\s+/g, ' '), errors = {};
      if (line.length < 10 || line.length > 160) errors.line = 'Write a line of 10 to 160 characters.';
      if (!showErrors(form, errors)) return;
      saveSite({ heroLine: line }, 'Changed the home page line');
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
  /* A wide screen has the side menu. A phone, a tablet and the embedded view
     have the bottom bar, with the full menu behind More. */
  var compactQuery = global.matchMedia ? global.matchMedia('(max-width: 999px)') : null;
  function setCompact() {
    var on = EMBED || !!(compactQuery && compactQuery.matches);
    doc.documentElement.classList.toggle('is-compact', on);
    if (!on && menuOpen) closeMenu();
  }
  if (compactQuery) {
    if (compactQuery.addEventListener) compactQuery.addEventListener('change', setCompact); else if (compactQuery.addListener) compactQuery.addListener(setCompact);
  }
  $('scrim').addEventListener('click', closeDrawer);
  $('nav-scrim').addEventListener('click', closeMenu);

  /* ======================================================================
     7. ROUTING AND ROLES
     ====================================================================== */

  var ICONS = {
    overview: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    bookings: '<path d="M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.6a1.9 1.9 0 0 0 0 3.8v1.6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.6a1.9 1.9 0 0 0 0-3.8z"/><path d="M14.5 7v10" stroke-dasharray="1.6 2.2"/>',
    door: '<path d="M6.5 20.5v-15a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15"/><path d="M4 20.5h16"/><circle cx="14.2" cy="12.4" r="0.9" fill="currentColor"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.4"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    events: '<path d="M12 3.4l2.5 5.3 5.8.7-4.3 4 1.2 5.7L12 16.3l-5.2 2.8L8 13.4l-4.3-4 5.8-.7z"/>',
    enquiries: '<rect x="3.5" y="6" width="17" height="12.5" rx="2.2"/><path d="M4.2 7.2l7.8 6 7.8-6"/>',
    partners: '<circle cx="8.5" cy="9" r="3"/><circle cx="16.2" cy="10" r="2.4"/><path d="M3.5 19c.5-3 2.4-4.6 5-4.6s4.5 1.6 5 4.6M14.8 14.6c2.6-.4 4.8.9 5.6 3.9"/>',
    guests: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c.8-3.8 3.5-5.8 7.2-5.8s6.4 2 7.2 5.8"/>',
    messages: '<path d="M4 6.2a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2h-6.4L7.4 20v-3.4H6a2 2 0 0 1-2-2z"/>',
    website: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5S9.4 5.9 12 3.5z"/>',
    money: '<rect x="3" y="6.5" width="18" height="11" rx="2.2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.4 9.8v4.4M17.6 9.8v4.4"/>',
    insights: '<path d="M4 20.5h16M7 17v-5M12 17V6.5M17 17V9"/>',
    team: '<path d="M12 3.2l7 2.6v5.4c0 4.4-2.8 7.9-7 9.6-4.2-1.7-7-5.2-7-9.6V5.8z"/><path d="M9 12l2.2 2.2 4-4.2"/>',
    settings: '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>'
  };
  function icon(id) { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[id] || ICONS.overview) + '</svg>'; }

  function sectionOf(id) { return SECTIONS.filter(function (s) { return s.id === id; })[0] || null; }
  var ALIASES = { customers: 'guests' };            // an older address still opens the right section
  function parseHash() {
    var raw = String(global.location.hash || '').replace(/^#\/?/, ''), parts = raw.split('?'), params = {};
    (parts[1] || '').split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (kv[0]) { try { params[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); } catch (err) { /* skip a broken pair */ } }
    });
    var id = parts[0].toLowerCase();
    return { id: ALIASES[id] || id, params: params };
  }
  function setHash(id) {
    var target = '#/' + id;
    if (global.location.hash === target) return;
    try { global.history.replaceState(null, '', target); } catch (err) { global.location.hash = target; }
  }

  function navLink(s, cls, badges) {
    var n = badges[s.id] || 0;
    return '<a class="' + cls + '" href="#/' + s.id + '"' + (s.id === state.route ? ' aria-current="page"' : '') + ' data-focus="' + cls + ':' + s.id + '">' + icon(s.id) +
      '<span class="nav-text">' + s.name + '</span>' + (n ? '<span class="badge num"><span class="sr-only">Waiting: </span>' + n + '</span>' : '') + '</a>';
  }
  function paintNav() {
    var badges = {}, group = '', html = '';
    try {
      badges.enquiries = enquiries().filter(function (e) { return e.status === 'New enquiry'; }).length + beautyRequests().filter(function (r) { return r.status === 'Awaiting approval'; }).length;
    } catch (err) { badges = {}; }
    var open = SECTIONS.filter(function (s) { return can(s.id); });
    open.forEach(function (s) {
      if (s.group !== group) { group = s.group; html += '<p class="nav-group">' + group + '</p>'; }
      html += navLink(s, 'nav-link', badges);
    });
    paint('nav', html);
    var docked = DOCK.filter(can);
    paint('dock-links', docked.map(function (id) { return navLink(sectionOf(id), 'dock-link', badges); }).join(''));
    var more = $('menu-button');
    if (more) {
      more.hidden = open.length <= docked.length;
      if (docked.indexOf(state.route) === -1) more.setAttribute('aria-current', 'page'); else more.removeAttribute('aria-current');
    }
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
    if (!can(state.route)) { setHash(roleNow().can[0]); go(); }
    else { paintNav(); refreshNow(); }
    toast(id === 'Owner' ? 'The owner sees every section.' : id === 'Manager' ? 'A manager sees everything except Money and Settings.' : 'Door staff see the Door, and nothing else.', { title: 'Viewing as ' + id });
  }

  /* Show the section the address asks for, if this role may see it. */
  function go(first) {
    var asked = parseHash();
    var id = sectionOf(asked.id) && can(asked.id) ? asked.id : roleNow().can[0];
    if (id !== asked.id) setHash(id);
    var params = id === asked.id ? asked.params : {};
    var same = id === state.route && !Object.keys(params).length;
    state.params = params;
    state.route = id;
    if (menuOpen) closeMenu();
    if (same) { refreshNow(); if (VIEWS[id].after) VIEWS[id].after(); return; }
    if (drawer) closeDrawer();
    var section = sectionOf(id), view = VIEWS[id];
    $('page-title').textContent = section.name;
    $('page-line').textContent = section.line;
    doc.title = section.name + ' · Bēsia Haus team management system';
    doc.body.setAttribute('data-route', id);
    painted = { 'role-switch': painted['role-switch'] };
    waiting = {};
    state.tiles = null;
    Object.keys(counted).forEach(function (key) { if (key.indexOf(id + ':') === 0) delete counted[key]; });
    if (view.enter) { try { view.enter(params); } catch (err) { /* a bad address opens the plain section */ } }
    try { mount.innerHTML = view.shell(); } catch (err) { mount.innerHTML = notice('This section could not be shown. Choose another from the menu.'); }
    mount.classList.remove('is-entering'); void mount.offsetWidth; mount.classList.add('is-entering');
    refreshNow();
    if (view.after) { try { view.after(); } catch (err) { /* nothing to scroll to */ } }
    if (!first) { global.scrollTo(0, 0); $('page-title').focus({ preventScroll: true }); }
  }

  /* ======================================================================
     8. LIVE UPDATES
     ====================================================================== */

  /* The photograph of the next event sits, blurred, behind the whole page. */
  var auraNow = '';
  function setAura() {
    var el = $('aura'); if (!el) return;
    var name = 'mood-dusk';
    try { var ev = heroEvent(); if (ev) name = eventPhotoName(ev); } catch (err) { /* keep the house photograph */ }
    if (name === auraNow) return;
    auraNow = name;
    el.style.backgroundImage = 'url("' + photoUrl(name, true) + '")';
  }

  var queued = false;
  function refreshNow() {
    var view = VIEWS[state.route];
    if (view) { try { view.fill(); } catch (err) { /* each region already guards itself */ } }
    if (drawer && drawer.live) paintDrawer();
    try { paintNav(); setAura(); } catch (err) { /* the menu keeps its last state */ }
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
    subscribers().forEach(function (s) { seen['sub:' + s.email] = s; });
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
    } else if (kind === 'sub') {
      toast(record.email + ' joined the list on the website.', { title: 'New newsletter sign up', tone: 'new' });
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
     opened straight from disk: look at the store a little more than once a second. */
  function signature() {
    try {
      var b = readList('bookings'), e = readList('enquiries'), r = readList('beautyRequests');
      return [b.length, b[0] && b[0].ref, b.filter(function (x) { return x.checkedIn; }).length, b.map(function (x) { return String(x.status).charAt(0) + String(x.name).length; }).join(''),
        e.length, e.map(function (x) { return String(x.status).length; }).join(''), r.length, r.map(function (x) { return String(x.status).length; }).join(''),
        JSON.stringify(readList('waitlist')), readList('customEvents').length, JSON.stringify(S.eventStates ? S.eventStates() : {}),
        JSON.stringify(siteNow()), JSON.stringify(readList('promos')), readList('campaigns').length, readList('subscribers').length, readList('activity').length, JSON.stringify(guestNotes())].join('|');
    } catch (err) { return ''; }
  }
  var lastSignature = signature();
  S.on(function () { lastSignature = signature(); });
  setInterval(function () {
    var current = signature();
    if (current === lastSignature) return;
    lastSignature = current;
    onStoreChange({ key: 'poll' }, true);
  }, 800);

  /* "2 minutes ago" keeps itself current. */
  setInterval(function () {
    qsa('[data-rel]').forEach(function (el) {
      var text = relativeTime(Number(el.getAttribute('data-rel')));
      if (el.textContent !== text) el.textContent = text;
    });
  }, 30000);

  /* ---- start ---- */
  if (EMBED) { doc.documentElement.classList.add('is-embed'); setHash('overview'); }
  setCompact();
  known = snapshot();
  paintRole();
  global.addEventListener('hashchange', function () { go(); });
  go(true);
})(typeof window !== 'undefined' ? window : globalThis);
