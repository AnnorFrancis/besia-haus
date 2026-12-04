/* ==========================================================================
   BĒSIA HAUS · one source of truth (demonstration build)
   The website, the app and the dashboard all read this one file and one
   shared store, which is the point of the whole platform: publish once, it
   appears everywhere; book anywhere, the team sees it at once.

   In the demonstration the "database" is the browser's own storage, so a
   ticket bought in the app appears in the dashboard on the same device.
   In the real build this file becomes the API client for the database and
   nothing else on the page changes.

   All events, hosts, prices and people here are SAMPLES for the presentation.
   ========================================================================== */
(function (global) {
  'use strict';

  var CONFIG = {
    name: 'Bēsia Haus',
    place: 'Cantonments, Accra',
    currency: 'GHS',
    usdRate: 12.5,            // sample rate, set by the team in the dashboard
    whatsapp: '233240787993',
    email: 'hello@besia.co'
  };

  var CATEGORIES = [
    { id: 'programming', name: 'Haus Programming', short: 'Programming', colour: '#C79A5E', line: 'Talks, listening sessions, pop-ups and markets.' },
    { id: 'night-salon', name: 'Night Salon',      short: 'Night Salon', colour: '#8A2F5E', line: 'Music, DJs and late conversation.' },
    { id: 'wellness',    name: 'Haus Wellness',    short: 'Wellness',    colour: '#6E8A5B', line: 'Yoga, Pilates and sound baths.' },
    { id: 'table',       name: 'Haus Table',       short: 'Table',       colour: '#B4512F', line: 'Supper clubs and long lunches.' },
    { id: 'studio',      name: 'Haus Studio',      short: 'Studio',      colour: '#3D4F8C', line: 'Workshops where you make something.' },
    { id: 'private',     name: 'Haus Private',     short: 'Private',     colour: '#5A4636', line: 'The house, hired for your own occasion.' },
    { id: 'beauty',      name: 'Bēsia Beauty',     short: 'Beauty',      colour: '#D9A08A', line: 'Hair, lashes and treatments, by appointment.' }
  ];

  /* ---- dates: always in the near future, so the demo never looks stale ---- */
  function at(dayOffset, hh, mm) {
    var d = new Date(); d.setHours(hh, mm || 0, 0, 0); d.setDate(d.getDate() + dayOffset); return d;
  }
  function nextDow(dow, weeks, hh, mm) {           // dow: 0 Sunday … 6 Saturday
    var d = new Date(); var diff = (dow - d.getDay() + 7) % 7; if (diff === 0) diff = 7;
    return at(diff + 7 * (weeks || 0), hh, mm);
  }

  var EVENTS = [
    {
      id: 'night-salon-04', cat: 'night-salon', kind: 'ticket', no: 'No. 04', featured: true,
      title: 'Night Salon: Highlife, Rewired', posterTitle: 'Highlife, <b>Rewired</b>',
      line: 'Four selectors rework the highlife songbook for a small room. Doors at eight.',
      body: 'Night Salon is the house after dark: one room, one sound system, a hundred guests. This edition hands the highlife songbook to four selectors and asks them to take it somewhere new. Come early, the terrace bar opens at seven.',
      start: nextDow(5, 0, 20, 0), end: nextDow(5, 0, 23, 59), room: 'The Main Room and Terrace', host: 'Bēsia Haus with guest selectors',
      capacity: 120, soldBase: 83, motif: 'moon',
      tickets: [
        { id: 'early', name: 'Early bird', price: 120, note: 'First fifty guests', soldOut: true },
        { id: 'ga',    name: 'General entry', price: 180, note: 'Entry from 8pm' },
        { id: 'vip',   name: 'Salon lounge', price: 450, note: 'Reserved seating, welcome serve, host', left: 8 },
        { id: 'group', name: 'Table of four', price: 640, note: 'Four entries, one reserved table', seats: 4, left: 3 }
      ],
      addons: [{ id: 'serve', name: 'Welcome cocktail', price: 60 }],
      includes: ['Entry to both rooms', 'Cloakroom', 'Card and mobile money bar'],
      policy: 'Tickets can be transferred to a friend up to two hours before doors. Refunds only if the house cancels or moves the date.'
    },
    {
      id: 'harmattan-supper', cat: 'table', kind: 'reservation', no: 'Supper 12', featured: true,
      title: 'The Long Table: Harmattan Supper', posterTitle: 'The Long Table: <b>Harmattan Supper</b>',
      line: 'Six courses for the dry season, served at one table of twenty four.',
      body: 'One long table, twenty four seats and a menu written for harmattan: smoke, citrus, millet and slow fire. You sit with people you have not met yet. Dietary needs are taken when you reserve and the kitchen plans around them.',
      start: nextDow(6, 0, 18, 30), end: nextDow(6, 0, 22, 30), room: 'The Dining Room', host: 'Guest chef, announced one week before',
      capacity: 48, soldBase: 31, motif: 'table',
      slots: [{ id: 's1', label: 'First seating', time: '6:30 pm', left: 7 }, { id: 's2', label: 'Second seating', time: '8:45 pm', left: 10 }],
      tickets: [{ id: 'seat', name: 'Seat at the table', price: 650, note: 'Six courses and a welcome drink' }],
      addons: [{ id: 'pairing', name: 'Wine pairing', price: 280 }, { id: 'zero', name: 'Zero proof pairing', price: 160 }],
      includes: ['Six courses', 'Welcome drink', 'Still and sparkling water'],
      policy: 'A seat is yours once paid. Change or cancel requests go to the team up to 72 hours before; later than that a seat can be passed to a friend.'
    },
    {
      id: 'sound-bath', cat: 'wellness', kind: 'ticket', no: 'Sundays',
      title: 'Sunday Sound Bath', posterTitle: 'Sunday <b>Sound Bath</b>',
      line: 'Seventy five minutes of bowls, gongs and stillness. Eighteen mats only.',
      body: 'A slow close to the week. Lie down, get warm, and let seventy five minutes of crystal bowls and gongs do the work. Mats, bolsters and blankets are laid out for you. Arrive ten minutes early; the door closes when the first bowl sounds.',
      start: nextDow(0, 0, 17, 0), end: nextDow(0, 0, 18, 15), room: 'The Garden Room', host: 'Resident sound practitioner',
      capacity: 18, soldBase: 14, motif: 'rings',
      tickets: [{ id: 'mat', name: 'One mat', price: 200, note: 'Mat, bolster and blanket provided' }, { id: 'pair', name: 'Two mats, side by side', price: 360, seats: 2, note: 'Come with someone' }],
      addons: [{ id: 'tea', name: 'Herbal tea after', price: 35 }],
      includes: ['Mat, bolster and blanket', 'Filtered water'],
      policy: 'Places are limited. Cancel up to 24 hours before for a credit on your account.'
    },
    {
      id: 'slow-flow', cat: 'wellness', kind: 'ticket', no: 'Saturdays',
      title: 'Slow Flow Yoga on the Terrace', posterTitle: 'Slow Flow <b>on the Terrace</b>',
      line: 'An unhurried hour of yoga before the city wakes. All levels.',
      body: 'Sixty minutes of slow, steady movement on the terrace while the morning is still cool. Suitable for every level. Mats are provided, coffee is not far away.',
      start: nextDow(6, 0, 7, 30), end: nextDow(6, 0, 8, 30), room: 'The Terrace', host: 'Resident yoga teacher',
      capacity: 16, soldBase: 9, motif: 'sun',
      tickets: [{ id: 'class', name: 'One class', price: 120 }, { id: 'pass', name: 'Five class pass', price: 500, note: 'Use within eight weeks' }],
      addons: [], includes: ['Mat provided', 'Changing room'],
      policy: 'Cancel up to 12 hours before for a credit on your account.'
    },
    {
      id: 'mat-pilates', cat: 'wellness', kind: 'ticket', no: 'Wednesdays',
      title: 'Mat Pilates, Small Group', posterTitle: 'Mat Pilates, <b>Small Group</b>',
      line: 'Ten places, close attention. This week is full: join the waitlist.',
      body: 'A precise, small group class with hands on correction. Ten places only, which is why it fills. Join the waitlist and the app tells you the moment a place opens, with thirty minutes to claim it.',
      start: nextDow(3, 0, 18, 30), end: nextDow(3, 0, 19, 30), room: 'The Garden Room', host: 'Resident Pilates teacher',
      capacity: 10, soldBase: 10, motif: 'steps',
      tickets: [{ id: 'class', name: 'One class', price: 150 }],
      addons: [], includes: ['Mat and props provided'],
      policy: 'Cancel up to 12 hours before so the next person on the waitlist can take your place.'
    },
    {
      id: 'clay-and-wine', cat: 'studio', kind: 'ticket', no: 'Workshop',
      title: 'Clay and Wine: Hand Building', posterTitle: 'Clay and Wine: <b>Hand Building</b>',
      line: 'Make two pieces by hand, glass in reach. Fired and ready in two weeks.',
      body: 'Three hours at the bench with a ceramicist. You will pinch, coil and slab your way to two finished pieces, with a glass of something good beside you. We fire and glaze them and tell you when to collect.',
      start: nextDow(4, 0, 18, 0), end: nextDow(4, 0, 21, 0), room: 'The Studio', host: 'Guest ceramicist',
      capacity: 14, soldBase: 8, motif: 'arch',
      tickets: [{ id: 'bench', name: 'One place at the bench', price: 380, note: 'Materials and firing included' }, { id: 'duo', name: 'Bench for two', price: 700, seats: 2 }],
      addons: [{ id: 'apron', name: 'Haus apron to keep', price: 150 }],
      includes: ['All materials', 'Firing and glazing', 'Two glasses of wine'],
      policy: 'Places can be passed to a friend at any time. Refunds up to five days before.'
    },
    {
      id: 'listening-room', cat: 'programming', kind: 'ticket', no: 'Vol. 07',
      title: 'The Listening Room: Vinyl Sunday', posterTitle: 'The Listening Room: <b>Vinyl Sunday</b>',
      line: 'One album, start to finish, on a proper system. Phones away.',
      body: 'An album played in full, in the dark, on a system that deserves it. A short introduction, forty minutes of listening, then the bar and the conversation. This volume is announced at the door.',
      start: nextDow(0, 1, 16, 0), end: nextDow(0, 1, 18, 30), room: 'The Main Room', host: 'Bēsia Haus',
      capacity: 40, soldBase: 17, motif: 'vinyl',
      tickets: [{ id: 'seat', name: 'One seat', price: 100 }],
      addons: [], includes: ['Reserved seat', 'One drink'],
      policy: 'Refunds up to 48 hours before.'
    },
    {
      id: 'makers-market', cat: 'programming', kind: 'rsvp', no: 'Pop up',
      title: 'December Makers Market', posterTitle: 'December <b>Makers Market</b>',
      line: 'Twenty independent makers, one afternoon, free to enter.',
      body: 'Ceramics, cloth, scent, print and things to eat, from twenty independent makers chosen by the house. Entry is free; tell us you are coming so we can plan the door.',
      start: nextDow(6, 1, 11, 0), end: nextDow(6, 1, 17, 0), room: 'The Whole House', host: 'Bēsia Haus with twenty makers',
      capacity: 300, soldBase: 142, motif: 'weave',
      tickets: [{ id: 'rsvp', name: 'Free entry', price: 0, note: 'One name per guest' }],
      addons: [], includes: ['Free entry', 'Card and mobile money accepted by all makers'],
      policy: 'Free entry. Your name is on the door list.'
    },
    {
      id: 'in-conversation', cat: 'programming', kind: 'invite', no: 'By invitation',
      title: 'In Conversation: Women Building Accra', posterTitle: 'In Conversation: <b>Women Building Accra</b>',
      line: 'An evening for forty invited guests. Enter your invitation code to reply.',
      body: 'Three founders, one moderator and forty invited guests. This evening is by invitation; if you have received a code, enter it to reply and choose your seat.',
      start: nextDow(2, 1, 18, 30), end: nextDow(2, 1, 21, 0), room: 'The Main Room', host: 'Bēsia Haus',
      capacity: 40, soldBase: 22, motif: 'sun', inviteCode: 'HAUS40',
      tickets: [{ id: 'guest', name: 'Invited guest', price: 0, note: 'With your code' }],
      addons: [], includes: ['Reserved seat', 'Supper bites and drinks'],
      policy: 'Invitations are personal and cannot be passed on.'
    },
    {
      id: 'slow-brunch', cat: 'table', kind: 'reservation', no: 'Sundays',
      title: 'Slow Sunday Brunch', posterTitle: 'Slow Sunday <b>Brunch</b>',
      line: 'A set brunch on the terrace. Three sittings, tables of two to six.',
      body: 'A short set menu, good coffee, records playing. Choose a sitting and tell us how many of you there are; the terrace takes care of the rest.',
      start: nextDow(0, 0, 11, 0), end: nextDow(0, 0, 15, 30), room: 'The Terrace', host: 'The Haus kitchen',
      capacity: 60, soldBase: 33, motif: 'sun',
      slots: [{ id: 'b1', label: 'Early', time: '11:00 am', left: 6 }, { id: 'b2', label: 'Midday', time: '12:30 pm', left: 2 }, { id: 'b3', label: 'Late', time: '2:00 pm', left: 12 }],
      tickets: [{ id: 'cover', name: 'Brunch, per guest', price: 320, note: 'Set menu and one drink' }],
      addons: [{ id: 'bubbles', name: 'Bottomless bubbles', price: 250 }],
      includes: ['Three course set brunch', 'Coffee or juice'],
      policy: 'Change or cancel requests go to the team up to 24 hours before your sitting.'
    }
  ];

  /* Beauty is appointment only: a request the team approves, never an instant booking. */
  var BEAUTY = [
    { id: 'fusion', name: 'Fusion extensions', from: 680, mins: 240, consult: true, line: 'KTips and microlinks. A consultation always comes first.' },
    { id: 'treat',  name: 'Hair treatments', from: 350, mins: 90, consult: false, line: 'Nanoplasty, hair botox and scalp care.' },
    { id: 'lash',   name: 'Lashes and brows', from: 180, mins: 75, consult: false, line: 'Classic, hybrid and volume sets, brow shaping.' },
    { id: 'style',  name: 'Cut and style', from: 250, mins: 90, consult: false, line: 'Cuts, silk press and occasion styling.' }
  ];

  var SPACES = [
    { id: 'main',    name: 'The Main Room',   seated: 60, standing: 120, uses: 'Music, talks, launches, dinners', motif: 'arch' },
    { id: 'terrace', name: 'The Terrace',     seated: 30, standing: 50,  uses: 'Brunch, yoga, cocktails at dusk', motif: 'sun' },
    { id: 'dining',  name: 'The Dining Room', seated: 24, standing: 35,  uses: 'Supper clubs and private dinners', motif: 'table' },
    { id: 'garden',  name: 'The Garden Room', seated: 18, standing: 25,  uses: 'Wellness, small workshops', motif: 'rings' },
    { id: 'studio',  name: 'The Studio',      seated: 14, standing: 20,  uses: 'Making, shoots, classes', motif: 'steps' }
  ];

  /* The eight steps every hire and partner booking moves through. */
  var STATUSES = ['New enquiry', 'Under review', 'Tentatively held', 'Awaiting agreement', 'Awaiting payment', 'Confirmed', 'Completed', 'Cancelled'];

  /* ---------------------------------------------------------------- format */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var fmt = {
    money: function (n) { return n === 0 ? 'Free' : 'GHS ' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }); },
    usd: function (n) { return n === 0 ? '' : 'about USD ' + Math.round(n / CONFIG.usdRate).toLocaleString('en-US'); },
    time: function (d) { var h = d.getHours(), m = d.getMinutes(), ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (m ? ':' + String(m).padStart(2, '0') : '') + ' ' + ap; },
    day: function (d) { return DAYS[d.getDay()]; },
    dayShort: function (d) { return DAYS[d.getDay()].slice(0, 3); },
    date: function (d) { return d.getDate() + ' ' + MONTHS[d.getMonth()]; },
    dateShort: function (d) { return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); },
    full: function (d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; },
    when: function (ev) { return fmt.dayShort(ev.start) + ' ' + fmt.dateShort(ev.start) + ' · ' + fmt.time(ev.start); },
    month: function (d) { return MONTHS[d.getMonth()]; },
    relative: function (d) {
      var a = new Date(); a.setHours(0, 0, 0, 0); var b = new Date(d); b.setHours(0, 0, 0, 0);
      var n = Math.round((b - a) / 864e5);
      return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? 'This ' + DAYS[d.getDay()] : 'In ' + n + ' days';
    }
  };

  /* ---------------------------------------------------------------- posters */
  var MOTIFS = {
    arch: '<path d="M60 500V250a140 140 0 0 1 280 0v250" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"/><path d="M100 500V255a100 100 0 0 1 200 0v245" fill="AC" opacity=".9"/><path d="M140 500V262a60 60 0 0 1 120 0v238" fill="BG"/>',
    sun: '<circle cx="200" cy="330" r="150" fill="AC" opacity=".92"/><g stroke="currentColor" stroke-width="1.5" opacity=".45"><path d="M0 330h400M0 362h400M0 394h400M0 426h400M0 458h400"/></g><rect y="330" width="400" height="170" fill="BG" opacity=".78"/>',
    rings: '<g fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="200" cy="250" r="40" opacity=".9"/><circle cx="200" cy="250" r="80" opacity=".7"/><circle cx="200" cy="250" r="120" opacity=".5"/><circle cx="200" cy="250" r="160" opacity=".35"/><circle cx="200" cy="250" r="200" opacity=".22"/><circle cx="200" cy="250" r="240" opacity=".12"/></g><circle cx="200" cy="250" r="16" fill="AC"/>',
    moon: '<circle cx="250" cy="200" r="120" fill="AC"/><circle cx="205" cy="170" r="112" fill="BG"/><g fill="currentColor" opacity=".7"><circle cx="70" cy="110" r="2.5"/><circle cx="130" cy="330" r="2"/><circle cx="330" cy="380" r="2.5"/><circle cx="60" cy="420" r="1.8"/><circle cx="345" cy="70" r="2"/></g><path d="M0 440h400" stroke="currentColor" stroke-width="1.5" opacity=".35"/>',
    table: '<ellipse cx="200" cy="255" rx="70" ry="190" fill="AC" opacity=".95"/><g fill="BG"><circle cx="200" cy="120" r="24"/><circle cx="200" cy="190" r="24"/><circle cx="200" cy="260" r="24"/><circle cx="200" cy="330" r="24"/><circle cx="200" cy="400" r="24"/></g><g fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"><circle cx="100" cy="150" r="14"/><circle cx="100" cy="255" r="14"/><circle cx="100" cy="360" r="14"/><circle cx="300" cy="150" r="14"/><circle cx="300" cy="255" r="14"/><circle cx="300" cy="360" r="14"/></g>',
    steps: '<g fill="AC"><rect x="40" y="380" width="80" height="120" opacity=".5"/><rect x="120" y="300" width="80" height="200" opacity=".65"/><rect x="200" y="220" width="80" height="280" opacity=".8"/><rect x="280" y="140" width="80" height="360" opacity=".95"/></g><circle cx="110" cy="150" r="46" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".6"/>',
    vinyl: '<circle cx="200" cy="260" r="170" fill="AC" opacity=".95"/><g fill="none" stroke="BG" stroke-width="1.5" opacity=".55"><circle cx="200" cy="260" r="150"/><circle cx="200" cy="260" r="130"/><circle cx="200" cy="260" r="110"/><circle cx="200" cy="260" r="90"/></g><circle cx="200" cy="260" r="58" fill="BG"/><circle cx="200" cy="260" r="7" fill="AC"/>',
    weave: '<g fill="AC"><rect x="40" y="90" width="60" height="60"/><rect x="170" y="90" width="60" height="60" opacity=".6"/><rect x="300" y="90" width="60" height="60"/><rect x="105" y="155" width="60" height="60" opacity=".6"/><rect x="235" y="155" width="60" height="60"/><rect x="40" y="220" width="60" height="60" opacity=".8"/><rect x="170" y="220" width="60" height="60"/><rect x="300" y="220" width="60" height="60" opacity=".6"/><rect x="105" y="285" width="60" height="60"/><rect x="235" y="285" width="60" height="60" opacity=".6"/></g><g stroke="currentColor" stroke-width="1.5" opacity=".4"><path d="M40 370h320M40 386h320M40 402h320"/></g>'
  };
  var CAT_COLOURS = {
    'programming': ['#1A2028', '#E2BD80'], 'night-salon': ['#40182F', '#E5A93C'], 'wellness': ['#C8D0BC', '#2E3A26'],
    'table': ['#B4512F', '#F5D6A6'], 'studio': ['#232F54', '#E9C6B6'], 'private': ['#261D17', '#C79A5E'], 'beauty': ['#E9C6B6', '#7B3424']
  };
  function art(cat, motif) {
    var c = CAT_COLOURS[cat] || CAT_COLOURS.programming;
    var inner = (MOTIFS[motif] || MOTIFS.arch).replace(/AC/g, c[1]).replace(/BG/g, c[0]);
    return '<svg class="poster__art" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + inner + '</svg>';
  }
  /* poster(event, {bare, wide, tall, cls}) → HTML string */
  function poster(ev, o) {
    o = o || {};
    var cat = catOf(ev.cat);
    var cls = 'poster' + (o.bare ? ' poster--bare' : '') + (o.wide ? ' poster--wide' : '') + (o.tall ? ' poster--tall' : '') + (o.cls ? ' ' + o.cls : '');
    return '<div class="' + cls + '" data-cat="' + ev.cat + '">' + art(ev.cat, ev.motif) +
      '<div class="poster__top"><span class="poster__cat">' + cat.name + '</span><span class="poster__no">' + (ev.no || '') + '</span></div>' +
      '<div class="poster__bottom"><div class="poster__title">' + (ev.posterTitle || ev.title) + '</div>' +
      (ev.start ? '<div class="poster__date">' + fmt.dayShort(ev.start) + ' ' + fmt.dateShort(ev.start) + ' · ' + fmt.time(ev.start) + '</div>' : '') +
      '</div></div>';
  }

  /* ---------------------------------------------------------------- store */
  var KEYS = { bookings: 'haus.bookings.v1', enquiries: 'haus.enquiries.v1', saved: 'haus.saved.v1', profile: 'haus.profile.v1', waitlist: 'haus.waitlist.v1', beauty: 'haus.beauty.v1', events: 'haus.events.v1', eventState: 'haus.eventState.v1' };
  var listeners = [];
  var channel = null;
  try { channel = new BroadcastChannel('haus'); channel.onmessage = function (e) { fire(e.data, true); }; } catch (err) { channel = null; }
  global.addEventListener('storage', function (e) { if (e.key && e.key.indexOf('haus.') === 0) fire({ key: e.key }, true); });
  function fire(msg, remote) { listeners.forEach(function (fn) { try { fn(msg || {}, !!remote); } catch (err) { /* a listener must never break the store */ } }); }
  function read(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (err) { return fallback; } }
  function write(key, value, what) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* private mode: keep going in memory */ }
    var msg = { key: key, what: what || null };
    if (channel) { try { channel.postMessage(msg); } catch (err) { /* ignore */ } }
    fire(msg, false);
  }
  function ref(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 6).toUpperCase() + String(Date.now()).slice(-3); }

  function seedBookings() {
    var names = [['Ama Owusu', '024 555 0114'], ['Kwesi Mensah', '020 555 0162'], ['Efua Boateng', '054 555 0190'], ['Nii Lartey', '027 555 0133'], ['Abena Sarpong', '055 555 0171'], ['Yaw Darko', '024 555 0108']];
    var picks = [['night-salon-04', 'ga', 2, 'momo'], ['harmattan-supper', 'seat', 2, 'card'], ['sound-bath', 'mat', 1, 'momo'], ['night-salon-04', 'vip', 2, 'card'], ['clay-and-wine', 'bench', 1, 'momo'], ['slow-flow', 'class', 1, 'momo']];
    return picks.map(function (p, i) {
      var ev = eventById(p[0]); var t = ev.tickets.filter(function (x) { return x.id === p[1]; })[0];
      return { ref: 'BH-SEED' + (i + 1), eventId: p[0], lines: [{ id: t.id, name: t.name, qty: p[2], price: t.price }], addons: [], slot: ev.slots ? ev.slots[0].id : null,
        total: t.price * p[2], name: names[i][0], phone: names[i][1], email: '', pay: p[3], status: 'Paid', source: i % 2 ? 'Website' : 'App', checkedIn: false,
        at: Date.now() - (i + 1) * 5400000, sample: true };
    });
  }
  function seedEnquiries() {
    return [
      { ref: 'EN-SEED1', type: 'Private hire', name: 'Adwoa Asante', org: 'Kente Collective', when: 'A Friday in January', guests: 60, budget: 'GHS 25,000 to 40,000', note: 'Brand dinner for sixty, needs sound and a plated menu.', status: 'Tentatively held', at: Date.now() - 86400000 * 2, sample: true },
      { ref: 'EN-SEED2', type: 'Brand partnership', name: 'Kojo Appiah', org: 'A drinks brand', when: 'First quarter', guests: 0, budget: 'Sponsorship', note: 'Would like to sponsor three Night Salon editions.', status: 'Under review', at: Date.now() - 86400000, sample: true },
      { ref: 'EN-SEED3', type: 'Programming proposal', name: 'Naa Dei', org: 'Independent facilitator', when: 'Monthly', guests: 14, budget: 'Revenue share', note: 'A monthly natural dye workshop in the Studio.', status: 'New enquiry', at: Date.now() - 3600000 * 5, sample: true }
    ];
  }

  var store = {
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    bookings: function () { var b = read(KEYS.bookings, null); if (!b) { b = seedBookings(); try { localStorage.setItem(KEYS.bookings, JSON.stringify(b)); } catch (err) { /* ignore */ } } return b; },
    myBookings: function () { return store.bookings().filter(function (b) { return !b.sample; }); },
    addBooking: function (b) {
      var all = store.bookings(); b.ref = b.ref || ref('BH'); b.at = Date.now(); b.status = b.status || 'Paid'; b.checkedIn = false;
      all.unshift(b); write(KEYS.bookings, all, { type: 'booking', ref: b.ref }); return b;
    },
    updateBooking: function (refId, patch) {
      var all = store.bookings().map(function (b) { if (b.ref === refId) { for (var k in patch) b[k] = patch[k]; } return b; });
      write(KEYS.bookings, all, { type: 'booking-update', ref: refId });
    },
    enquiries: function () { var e = read(KEYS.enquiries, null); if (!e) { e = seedEnquiries(); try { localStorage.setItem(KEYS.enquiries, JSON.stringify(e)); } catch (err) { /* ignore */ } } return e; },
    addEnquiry: function (e) { var all = store.enquiries(); e.ref = ref('EN'); e.at = Date.now(); e.status = 'New enquiry'; all.unshift(e); write(KEYS.enquiries, all, { type: 'enquiry', ref: e.ref }); return e; },
    updateEnquiry: function (refId, patch) {
      var all = store.enquiries().map(function (e) { if (e.ref === refId) { for (var k in patch) e[k] = patch[k]; } return e; });
      write(KEYS.enquiries, all, { type: 'enquiry-update', ref: refId });
    },
    beautyRequests: function () { return read(KEYS.beauty, []); },
    addBeautyRequest: function (r) { var all = store.beautyRequests(); r.ref = ref('BB'); r.at = Date.now(); r.status = 'Awaiting approval'; all.unshift(r); write(KEYS.beauty, all, { type: 'beauty', ref: r.ref }); return r; },
    updateBeautyRequest: function (refId, patch) {
      var all = store.beautyRequests().map(function (r) { if (r.ref === refId) { for (var k in patch) r[k] = patch[k]; } return r; });
      write(KEYS.beauty, all, { type: 'beauty-update', ref: refId });
    },
    /* Events the team publishes from the dashboard, and the state they set
       (postponed, cancelled, archived). Both reach the website and app at once. */
    customEvents: function () { return read(KEYS.events, []); },
    addEvent: function (ev) {
      var all = store.customEvents(); ev.id = ev.id || ('ev-' + Date.now().toString(36)); ev.custom = true;
      all.push(ev); write(KEYS.events, all, { type: 'event', id: ev.id }); mergeCustom(); return eventById(ev.id);
    },
    removeEvent: function (id) { write(KEYS.events, store.customEvents().filter(function (e) { return e.id !== id; }), { type: 'event-remove', id: id }); mergeCustom(); },
    eventStates: function () { return read(KEYS.eventState, {}); },
    eventState: function (id) { return store.eventStates()[id] || 'published'; },
    setEventState: function (id, state) { var m = store.eventStates(); if (state === 'published') delete m[id]; else m[id] = state; write(KEYS.eventState, m, { type: 'event-state', id: id, state: state }); },
    saved: function () { return read(KEYS.saved, []); },
    isSaved: function (id) { return store.saved().indexOf(id) > -1; },
    toggleSaved: function (id) { var s = store.saved(); var i = s.indexOf(id); if (i > -1) s.splice(i, 1); else s.push(id); write(KEYS.saved, s, { type: 'saved' }); return i === -1; },
    waitlist: function () { return read(KEYS.waitlist, []); },
    joinWaitlist: function (id, who) { var w = store.waitlist(); if (!w.some(function (x) { return x.eventId === id; })) { w.push({ eventId: id, name: (who && who.name) || 'Guest', at: Date.now() }); write(KEYS.waitlist, w, { type: 'waitlist', eventId: id }); } },
    onWaitlist: function (id) { return store.waitlist().some(function (x) { return x.eventId === id; }); },
    profile: function () { return read(KEYS.profile, null); },
    setProfile: function (p) { write(KEYS.profile, p, { type: 'profile' }); },
    reset: function () { Object.keys(KEYS).forEach(function (k) { try { localStorage.removeItem(KEYS[k]); } catch (err) { /* ignore */ } }); fire({ key: 'reset' }, false); if (channel) { try { channel.postMessage({ key: 'reset' }); } catch (err) { /* ignore */ } } }
  };

  /* ---------------------------------------------------------------- queries */
  function eventById(id) { for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === id) return EVENTS[i]; return null; }
  function catOf(id) { for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i]; return CATEGORIES[0]; }
  /* Bring dashboard-published events into the one list (dates are stored as text). */
  function mergeCustom() {
    for (var i = EVENTS.length - 1; i >= 0; i--) if (EVENTS[i].custom) EVENTS.splice(i, 1);
    store.customEvents().forEach(function (raw) {
      var ev = JSON.parse(JSON.stringify(raw));
      ev.start = new Date(raw.start); ev.end = new Date(raw.end || raw.start);
      if (isNaN(ev.start)) return;                       // a broken record never reaches a page
      if (isNaN(ev.end)) ev.end = new Date(ev.start.getTime() + 2 * 3600000);
      ev.custom = true; ev.kind = ev.kind || 'ticket'; ev.tickets = ev.tickets && ev.tickets.length ? ev.tickets : [{ id: 'entry', name: 'General entry', price: Number(ev.price) || 0 }];
      ev.addons = ev.addons || []; ev.includes = ev.includes || []; ev.capacity = Number(ev.capacity) || 20; ev.soldBase = 0;
      ev.motif = ev.motif || 'arch'; ev.no = ev.no || 'New'; ev.line = ev.line || ''; ev.body = ev.body || ev.line; ev.policy = ev.policy || 'Refunds up to 48 hours before.';
      ev.room = ev.room || 'The Main Room'; ev.host = ev.host || 'Bēsia Haus';
      EVENTS.push(ev);
    });
  }
  /* upcoming(cat, {all:true}) · archived events never show to the public. */
  function upcoming(cat, o) {
    return EVENTS.filter(function (e) { return (!cat || cat === 'all' || e.cat === cat) && ((o && o.all) || store.eventState(e.id) !== 'archived'); }).sort(function (a, b) { return a.start - b.start; });
  }
  function soldLive(ev) {
    var n = 0;
    store.bookings().forEach(function (b) { if (b.eventId === ev.id && !b.sample && b.status !== 'Cancelled') b.lines.forEach(function (l) { var t = ev.tickets.filter(function (x) { return x.id === l.id; })[0]; n += l.qty * ((t && t.seats) || 1); }); });
    return n;
  }
  function spacesLeft(ev) { return Math.max(0, ev.capacity - ev.soldBase - soldLive(ev)); }
  function fromPrice(ev) { var open = ev.tickets.filter(function (t) { return !t.soldOut; }); var p = Math.min.apply(null, (open.length ? open : ev.tickets).map(function (t) { return t.price; })); return p; }
  function availability(ev) {
    var left = spacesLeft(ev), st = store.eventState(ev.id);
    if (st === 'cancelled') return { text: 'Cancelled', tone: 'stop', closed: true };
    if (st === 'postponed') return { text: 'Postponed · new date soon', tone: 'warn', closed: true };
    if (ev.kind === 'invite') return { text: 'By invitation', tone: 'brass' };
    if (left === 0) return { text: 'Full · join the waitlist', tone: 'stop' };
    if (left <= 8) return { text: 'Only ' + left + ' left', tone: 'warn' };
    return { text: left + ' places left', tone: 'ok' };
  }
  function isOpen(ev) { var st = store.eventState(ev.id); return st !== 'cancelled' && st !== 'postponed' && st !== 'archived'; }
  function cta(ev) {
    if (!isOpen(ev)) return 'Not on sale';
    if (ev.kind === 'invite') return 'Enter invitation code';
    if (spacesLeft(ev) === 0) return 'Join the waitlist';
    if (ev.kind === 'reservation') return 'Reserve a seat';
    if (ev.kind === 'rsvp') return 'Reply, free entry';
    return 'Get tickets';
  }
  /* What goes inside the QR on a ticket. In the real build this is a signed
     token checked by the server at the door, so a screenshot of someone
     else's reference is not enough to copy a ticket. */
  function qrPayload(b) { return 'BESIAHAUS|' + b.ref + '|' + b.eventId + '|' + b.lines.reduce(function (n, l) { return n + l.qty; }, 0); }
  function qrSvg(text, size) {
    if (!global.qrcode) return '';
    var q = global.qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), cell = size / n, d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c * cell).toFixed(2) + ' ' + (r * cell).toFixed(2) + 'h' + cell.toFixed(2) + 'v' + cell.toFixed(2) + 'h-' + cell.toFixed(2) + 'z';
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="Ticket code"><path d="' + d + '" fill="currentColor"/></svg>';
  }

  mergeCustom();
  store.on(function (msg, remote) { if (remote && msg && (msg.key === KEYS.events || msg.key === 'reset')) mergeCustom(); });

  global.HAUS = {
    config: CONFIG, categories: CATEGORIES, events: EVENTS, beauty: BEAUTY, spaces: SPACES, statuses: STATUSES,
    fmt: fmt, poster: poster, art: art, store: store,
    eventById: eventById, catOf: catOf, upcoming: upcoming, spacesLeft: spacesLeft, fromPrice: fromPrice, availability: availability, cta: cta, isOpen: isOpen,
    qrPayload: qrPayload, qrSvg: qrSvg
  };
})(window);
