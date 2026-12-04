/* ==========================================================================
   BĒSIA HAUS · one source of truth (demonstration build)
   The website, the app and the management system all read this one file and one
   shared store, which is the point of the whole platform: publish once, it
   appears everywhere; book anywhere, the team sees it at once.

   In the demonstration the "database" is the browser's own storage, so a
   ticket bought in the app appears in the management system on the same device.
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
    usdRate: 12.5,            // sample rate, set by the team in the management system
    whatsapp: '233240787993',
    email: 'hello@besia.co'
  };

  /* Every page (website, /app/, /admin/) finds the shared photographs from
     wherever this file was loaded, so the same card works in all three. */
  var BASE = (function () {
    try { var src = document.currentScript && document.currentScript.src; if (src) return src.replace(/assets\/js\/haus-data\.js.*$/, ''); } catch (err) { /* fall through */ }
    return '';
  })();
  function asset(path) { return BASE + path; }
  /* img('ev-sound-bath') → full size · img('ev-sound-bath', true) → small */
  function img(name, small) {
    if (!name) name = 'hero-table';
    if (/^(data:|https?:|\/|\.)/.test(name) || name.indexOf('/') > -1) return name;
    return asset('assets/img/haus/' + name + (small ? '-sm' : '') + '.webp');
  }

  var CATEGORIES = [
    { id: 'programming', img: 'cat-programming', name: 'Haus Programming', short: 'Programming', colour: '#C79A5E', line: 'Talks, music nights, pop-ups and markets.' },
    { id: 'night-salon', img: 'studio-mirror-chair', name: 'Night Salon',      short: 'Night Salon', colour: '#8A2F5E', line: 'Bēsia Beauty, open late. Hair, lashes and treatments after dark.' },
    { id: 'wellness', img: 'cat-wellness', name: 'Haus Wellness',    short: 'Wellness',    colour: '#6E8A5B', line: 'Yoga, Pilates and sound baths.' },
    { id: 'table', img: 'cat-table', name: 'Haus Table',       short: 'Table',       colour: '#B4512F', line: 'Supper clubs and long lunches.' },
    { id: 'studio', img: 'cat-studio', name: 'Haus Studio',      short: 'Studio',      colour: '#3D4F8C', line: 'Workshops where you make something.' },
    { id: 'private', img: 'cat-private', name: 'Haus Private',     short: 'Private',     colour: '#5A4636', line: 'The house, hired for your own occasion.' },
    { id: 'beauty', img: 'studio-lounge', name: 'Bēsia Beauty',     short: 'Beauty',      colour: '#D9A08A', line: 'Hair, lashes and treatments, by appointment.' }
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
      id: 'night-salon-04', img: 'hero-salon', cat: 'night-salon', kind: 'ticket', no: 'No. 04', featured: true,
      title: 'Night Salon: The Late Chair', posterTitle: 'Night Salon: <b>The Late Chair</b>',
      line: 'Bēsia Beauty stays open late. Blow outs, lashes and treatments from six until eleven.',
      body: 'Night Salon is Bēsia Beauty after dark. The chairs stay open until eleven for everyone who cannot come by day: a blow out before dinner, a lash set after work, a treatment with a glass in your hand. Low light, a good playlist and the stylists you already know. Book a chair and arrive at the time that suits you.',
      start: nextDow(5, 0, 18, 0), end: nextDow(5, 0, 23, 0), room: 'Bēsia Beauty, the Salon Floor', host: 'The Bēsia Beauty team',
      capacity: 40, soldBase: 27, motif: 'moon',
      tickets: [
        { id: 'early', name: 'Six o\'clock chair', price: 280, note: 'The first ten chairs of the night', soldOut: true },
        { id: 'ga',    name: 'Express chair', price: 350, note: 'Wash and blow out, or a lash refill. About 45 minutes' },
        { id: 'vip',   name: 'Signature chair', price: 650, note: 'Treatment, style and a welcome drink. About 90 minutes', left: 6 },
        { id: 'group', name: 'Two chairs, side by side', price: 660, note: 'Two express chairs, booked together', seats: 2, left: 3 }
      ],
      addons: [{ id: 'serve', name: 'Scalp massage, 15 minutes', price: 80 }],
      includes: ['A reserved chair with a Bēsia stylist', 'Tea, water and something small to eat', 'Aftercare advice to take home'],
      policy: 'A chair can be moved to another Night Salon up to 24 hours before. Longer services, such as extensions, start with a consultation.'
    },
    {
      id: 'harmattan-supper', img: 'ev-harmattan-supper', cat: 'table', kind: 'reservation', no: 'Supper 12', featured: true,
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
      id: 'sound-bath', img: 'ev-sound-bath', cat: 'wellness', kind: 'ticket', no: 'Sundays',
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
      id: 'slow-flow', img: 'ev-slow-flow', cat: 'wellness', kind: 'ticket', no: 'Saturdays',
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
      id: 'mat-pilates', img: 'ev-mat-pilates', cat: 'wellness', kind: 'ticket', no: 'Wednesdays',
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
      id: 'clay-and-wine', img: 'ev-clay-and-wine', cat: 'studio', kind: 'ticket', no: 'Workshop',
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
      id: 'listening-room', img: 'ev-listening-room', cat: 'programming', kind: 'ticket', no: 'Vol. 07',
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
      id: 'makers-market', img: 'ev-makers-market', cat: 'programming', kind: 'rsvp', no: 'Pop up',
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
      id: 'in-conversation', img: 'ev-in-conversation', cat: 'programming', kind: 'invite', no: 'By invitation',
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
      id: 'slow-brunch', img: 'ev-slow-brunch', cat: 'table', kind: 'reservation', no: 'Sundays',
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
    { id: 'main', img: 'room-main', name: 'The Main Room',   seated: 60, standing: 120, uses: 'Music, talks, launches, dinners', line: 'The big room. A sound system, a bar along one wall and space for a hundred and twenty.', motif: 'arch' },
    { id: 'terrace', img: 'room-terrace', name: 'The Terrace',     seated: 30, standing: 50,  uses: 'Brunch, yoga, cocktails at dusk', line: 'Open air, string lights and the evening breeze. Mornings for yoga, dusk for cocktails.', motif: 'sun' },
    { id: 'dining', img: 'room-dining', name: 'The Dining Room', seated: 24, standing: 35,  uses: 'Supper clubs and private dinners', line: 'One long table, candlelight and a kitchen close by. Made for supper clubs.', motif: 'table' },
    { id: 'garden', img: 'room-garden', name: 'The Garden Room', seated: 18, standing: 25,  uses: 'Wellness, small workshops', line: 'Quiet, green and warm. Eighteen mats, or a workshop for a small group.', motif: 'rings' },
    { id: 'studio', img: 'room-studio', name: 'The Studio',      seated: 14, standing: 20,  uses: 'Making, shoots, classes', line: 'Good light, big tables and a sink. For making things, shoots and classes.', motif: 'steps' }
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

  /* ---------------------------------------------------------------- photo cards
     Every event, category and room wears a photograph. The sample build uses
     free licence photography (credits in assets/img/haus/CREDITS.txt) and the
     house's own studio photographs; the team replaces each one from the
     management system as their own pictures arrive. */
  var LIBRARY = [
    { id: 'hero-salon', label: 'Night Salon chair' }, { id: 'ev-night-salon-04', label: 'Music night' }, { id: 'cat-night-salon', label: 'Turntable' }, { id: 'mood-jazz', label: 'Live band' }, { id: 'hero-night', label: 'Friends at night' },
    { id: 'ev-harmattan-supper', label: 'Long table, candles' }, { id: 'hero-table', label: 'Long table, flowers' }, { id: 'cat-table', label: 'Supper club' }, { id: 'mood-plate', label: 'Plated course' },
    { id: 'hero-toast', label: 'Friends at dinner' }, { id: 'mood-friends', label: 'Laughing at the table' }, { id: 'mood-cheers', label: 'Cheers' }, { id: 'mood-glasses', label: 'Wine glasses' },
    { id: 'ev-slow-brunch', label: 'Brunch table' }, { id: 'mood-brunch', label: 'Brunch plates' }, { id: 'hero-bar', label: 'At the bar' }, { id: 'mood-cocktail', label: 'Cocktail' },
    { id: 'ev-sound-bath', label: 'Sound bath' }, { id: 'cat-wellness', label: 'Singing bowl' }, { id: 'ev-slow-flow', label: 'Yoga' }, { id: 'ev-mat-pilates', label: 'Pilates class' }, { id: 'hero-yoga', label: 'Sunrise session' },
    { id: 'ev-clay-and-wine', label: 'At the wheel' }, { id: 'mood-clay', label: 'Clay bowl' }, { id: 'cat-studio', label: 'Painting class' }, { id: 'mood-paint', label: 'Paint and flowers' },
    { id: 'ev-listening-room', label: 'Vinyl' }, { id: 'mood-vinyl', label: 'Record, close up' }, { id: 'ev-makers-market', label: 'Makers market' }, { id: 'mood-market', label: 'Market stall' },
    { id: 'ev-in-conversation', label: 'In conversation' }, { id: 'cat-programming', label: 'Gathering' }, { id: 'cat-private', label: 'Private party' }, { id: 'mood-host', label: 'The host' },
    { id: 'room-main', label: 'The Main Room' }, { id: 'room-terrace', label: 'The Terrace' }, { id: 'room-dining', label: 'The Dining Room' }, { id: 'room-garden', label: 'The Garden Room' }, { id: 'room-studio', label: 'The Studio' },
    { id: 'mood-courtyard', label: 'Courtyard at dusk' }, { id: 'mood-dusk', label: 'Table at dusk' },
    { id: 'studio-lounge', label: 'Bēsia lounge' }, { id: 'studio-logo-wall-2', label: 'Bēsia logo wall' }, { id: 'studio-mirror-chair', label: 'Bēsia mirror room' }, { id: 'studio-push-door', label: 'Bēsia front door' }
  ];
  /* The slides behind the home page. The team can reorder these in the management system. */
  var HERO = [
    { img: 'hero-table', kicker: 'Haus Table', line: 'One long table, twenty four seats.', cat: 'table' },
    { img: 'hero-salon', kicker: 'Night Salon', line: 'The salon chairs, open late.', cat: 'night-salon' },
    { img: 'hero-toast', kicker: 'Supper clubs', line: 'Eat with people you have not met yet.', cat: 'table' },
    { img: 'mood-courtyard', kicker: 'The Space', line: 'Five rooms, one front door.', cat: 'private' },
    { img: 'hero-night', kicker: 'Music nights', line: 'The house after dark.', cat: 'programming' },
    { img: 'hero-bar', kicker: 'The Terrace Bar', line: 'Open from seven, every evening.', cat: 'table' }
  ];
  function eventImg(ev, small) {
    if (!ev) return img('hero-table', small);
    if (ev.img) return img(ev.img, small);
    return img(catOf(ev.cat).img, small);
  }
  /* art(cat) is kept for older calls: it now returns the category photograph. */
  function art(cat) {
    return '<img class="poster__img" src="' + img(catOf(cat).img, true) + '" alt="" loading="lazy" decoding="async">';
  }
  /* poster(event, {bare, wide, tall, large, cls}) → HTML string for a photo card */
  function poster(ev, o) {
    o = o || {};
    var cat = catOf(ev.cat);
    var cls = 'poster' + (o.bare ? ' poster--bare' : '') + (o.wide ? ' poster--wide' : '') + (o.tall ? ' poster--tall' : '') + (o.cls ? ' ' + o.cls : '');
    return '<div class="' + cls + '" data-cat="' + cat.id + '">' +
      '<img class="poster__img" src="' + eventImg(ev, !(o.wide || o.large)) + '" alt="" loading="lazy" decoding="async">' +
      '<span class="poster__shade" aria-hidden="true"></span>' +
      '<div class="poster__top"><span class="poster__cat">' + cat.name + '</span>' + (ev.no ? '<span class="poster__no">' + ev.no + '</span>' : '') + '</div>' +
      '<div class="poster__bottom"><div class="poster__title">' + (ev.posterTitle || ev.title || '') + '</div>' +
      (ev.start ? '<div class="poster__date">' + fmt.dayShort(ev.start) + ' ' + fmt.dateShort(ev.start) + ' · ' + fmt.time(ev.start) + '</div>' : '') +
      '</div></div>';
  }

  /* ---------------------------------------------------------------- store */
  var KEYS = { bookings: 'haus.bookings.v1', enquiries: 'haus.enquiries.v1', saved: 'haus.saved.v1', profile: 'haus.profile.v1', waitlist: 'haus.waitlist.v1', beauty: 'haus.beauty.v1', events: 'haus.events.v1', eventState: 'haus.eventState.v1',
    site: 'haus.site.v1', promos: 'haus.promos.v1', inbox: 'haus.inbox.v1', activity: 'haus.activity.v1', guests: 'haus.guests.v1', subs: 'haus.subs.v1', campaigns: 'haus.campaigns.v1' };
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
      { ref: 'EN-SEED2', type: 'Brand partnership', name: 'Kojo Appiah', org: 'A drinks brand', when: 'First quarter', guests: 0, budget: 'Sponsorship', note: 'Would like to pour the welcome drinks at three Night Salon evenings.', status: 'Under review', at: Date.now() - 86400000, sample: true },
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
    /* Events the team publishes from the management system, and the state they set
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
    /* ---- one management system: what the team sets here shows on the website and in the app ---- */
    /* Website settings: the announcement bar, the featured event and the home page line. */
    site: function () {
      var d = { announce: { on: true, text: 'Night Salon is back this Friday. The salon stays open until eleven.', link: 'event.html?id=night-salon-04' }, featured: 'night-salon-04', heroLine: 'Supper clubs, wellness, music, workshops and private evenings, under one roof.', hero: HERO.map(function (h) { return h.img; }) };
      var v = read(KEYS.site, null); if (!v) return d;
      for (var k in d) if (v[k] === undefined) v[k] = d[k];
      return v;
    },
    setSite: function (patch) { var v = store.site(); for (var k in patch) v[k] = patch[k]; write(KEYS.site, v, { type: 'site' }); return v; },
    /* Promo codes, made in the management system and accepted at checkout on the website and in the app. */
    promos: function () { return read(KEYS.promos, [{ code: 'HAUSFRIEND', kind: 'percent', value: 10, note: 'Friends of the house', uses: 14, active: true, sample: true }, { code: 'FIRSTTABLE', kind: 'amount', value: 50, note: 'First supper club', uses: 6, active: true, sample: true }]); },
    savePromos: function (list) { write(KEYS.promos, list, { type: 'promo' }); },
    addPromo: function (p) { var all = store.promos().filter(function (x) { return x.code !== p.code; }); p.code = String(p.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16); p.uses = p.uses || 0; p.active = p.active !== false; if (!p.code) return null; all.unshift(p); store.savePromos(all); return p; },
    removePromo: function (code) { store.savePromos(store.promos().filter(function (x) { return x.code !== code; })); },
    /* findPromo('hausfriend') → the promo, or null. discount(promo, total) → amount taken off. */
    findPromo: function (code) { code = String(code || '').toUpperCase().trim(); var hit = store.promos().filter(function (x) { return x.active && x.code === code; })[0]; return hit || null; },
    discount: function (promo, total) { if (!promo) return 0; var off = promo.kind === 'percent' ? Math.round(total * Math.min(100, Math.max(0, Number(promo.value) || 0)) / 100) : Math.max(0, Number(promo.value) || 0); return Math.min(total, off); },
    usePromo: function (code) { store.savePromos(store.promos().map(function (x) { if (x.code === code) x.uses = (x.uses || 0) + 1; return x; })); },
    /* The app inbox. A message the team sends from the management system lands here at once. */
    inbox: function () { return read(KEYS.inbox, [{ t: Date.now() - 3600000, title: 'Welcome to the house', body: 'This is where ticket confirmations, reminders and waitlist news arrive.', route: 'whats-on', read: false }]); },
    pushInbox: function (m) { var list = store.inbox(); list.unshift({ t: Date.now(), title: String(m.title || '').slice(0, 80), body: String(m.body || '').slice(0, 240), route: m.route || 'inbox', read: false, from: m.from || 'team' }); write(KEYS.inbox, list.slice(0, 30), { type: 'inbox', title: m.title, body: m.body, route: m.route || 'inbox' }); },
    /* Messages the team has sent (push, WhatsApp, email), newest first. */
    campaigns: function () { return read(KEYS.campaigns, []); },
    addCampaign: function (c) { var all = store.campaigns(); c.id = ref('MSG'); c.at = Date.now(); all.unshift(c); write(KEYS.campaigns, all.slice(0, 40), { type: 'campaign', id: c.id }); return c; },
    /* Newsletter sign ups from the website. */
    subscribers: function () { return read(KEYS.subs, []); },
    addSubscriber: function (email, source) { email = String(email || '').trim().toLowerCase().slice(0, 120); if (!email) return; var all = store.subscribers(); if (all.some(function (x) { return x.email === email; })) return; all.unshift({ email: email, source: source || 'Website', at: Date.now() }); write(KEYS.subs, all.slice(0, 500), { type: 'subscriber' }); },
    /* Notes, tags and VIP marks the team keeps on a guest (keyed by phone or name). */
    guestNotes: function () { return read(KEYS.guests, {}); },
    setGuestNote: function (key, patch) { var m = store.guestNotes(); var g = m[key] || {}; for (var k in patch) g[k] = patch[k]; m[key] = g; write(KEYS.guests, m, { type: 'guest', key: key }); return g; },
    /* Who did what, newest first. */
    activity: function () { return read(KEYS.activity, []); },
    log: function (who, what) { var all = store.activity(); all.unshift({ who: String(who || 'Team').slice(0, 40), what: String(what || '').slice(0, 160), at: Date.now() }); write(KEYS.activity, all.slice(0, 80), { type: 'activity' }); },
    updateWaitlist: function (eventId, patch) { var w = store.waitlist().map(function (x) { if (x.eventId === eventId) { for (var k in patch) x[k] = patch[k]; } return x; }); write(KEYS.waitlist, w, { type: 'waitlist', eventId: eventId }); },
    leaveWaitlist: function (eventId) { write(KEYS.waitlist, store.waitlist().filter(function (x) { return x.eventId !== eventId; }), { type: 'waitlist', eventId: eventId }); },
    reset: function () { Object.keys(KEYS).forEach(function (k) { try { localStorage.removeItem(KEYS[k]); } catch (err) { /* ignore */ } }); fire({ key: 'reset' }, false); if (channel) { try { channel.postMessage({ key: 'reset' }); } catch (err) { /* ignore */ } } }
  };

  /* ---------------------------------------------------------------- queries */
  function eventById(id) { for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === id) return EVENTS[i]; return null; }
  function catOf(id) { for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i]; return CATEGORIES[0]; }
  /* Bring management system-published events into the one list (dates are stored as text). */
  function mergeCustom() {
    for (var i = EVENTS.length - 1; i >= 0; i--) if (EVENTS[i].custom) EVENTS.splice(i, 1);
    store.customEvents().forEach(function (raw) {
      var ev = JSON.parse(JSON.stringify(raw));
      ev.start = new Date(raw.start); ev.end = new Date(raw.end || raw.start);
      if (isNaN(ev.start)) return;                       // a broken record never reaches a page
      if (isNaN(ev.end)) ev.end = new Date(ev.start.getTime() + 2 * 3600000);
      ev.custom = true; ev.kind = ev.kind || 'ticket'; ev.tickets = ev.tickets && ev.tickets.length ? ev.tickets : [{ id: 'entry', name: 'General entry', price: Number(ev.price) || 0 }];
      ev.addons = ev.addons || []; ev.includes = ev.includes || []; ev.capacity = Number(ev.capacity) || 20; ev.soldBase = 0;
      ev.motif = ev.motif || 'arch'; ev.img = ev.img || catOf(ev.cat).img; ev.no = ev.no || 'New'; ev.line = ev.line || ''; ev.body = ev.body || ev.line; ev.policy = ev.policy || 'Refunds up to 48 hours before.';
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
    store.bookings().forEach(function (b) { if (b && b.eventId === ev.id && !b.sample && b.status !== 'Cancelled' && b.status !== 'Refunded') (b.lines || []).forEach(function (l) { var t = ev.tickets.filter(function (x) { return x.id === l.id; })[0]; n += l.qty * ((t && t.seats) || 1); }); });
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
    fmt: fmt, poster: poster, art: art, store: store, asset: asset, img: img, eventImg: eventImg, library: LIBRARY, hero: HERO,
    eventById: eventById, catOf: catOf, upcoming: upcoming, spacesLeft: spacesLeft, fromPrice: fromPrice, availability: availability, cta: cta, isOpen: isOpen,
    qrPayload: qrPayload, qrSvg: qrSvg
  };
})(window);
