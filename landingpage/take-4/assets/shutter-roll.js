/* Studently Take 4 — 3D Beirut Map + Authentic Pin Cards + Phone Showcase
   Scroll choreography built on the reverse-engineered Shutter Roll engine
   (REA ev_5064c03eee1e6b2bc7ccef30f006bf7a9b674b9ec944e48e59dade0f96570722)
   with Studently's real map pin & popup card anatomy from frontend/lib/studentlyMapbox.web.ts. */
(() => {
  'use strict';

  const IMG_BASE = 'assets/img/';
  const imgUrl = name => IMG_BASE + name;
  const EMAIL = 'hello@studently.lb';
  // Use email outside local previews until the public waitlist is deployed.
  const waitlist = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:3000' : '';
  const studentLink = waitlist ? waitlist + '/' : `mailto:${EMAIL}?subject=Student%20waiting%20list`;
  const landlordLink = waitlist ? waitlist + '/landlords' : `mailto:${EMAIL}?subject=Landlord%20waiting%20list`;

  const BOLT_SVG = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.4 1.5 3.6 9.1h4.1l-1.1 5.4 5.8-7.6H8.3l1.1-5.4Z"/></svg>`;
  const SCHOOL_SVG = `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3Zm-6.82 9.48V16.5C5.18 18.43 8.24 20 12 20s6.82-1.57 6.82-3.5v-4.02L12 16.2l-6.82-3.72Z"/></svg>`;
  const CROWN_SVG = `<svg viewBox="0 0 22 16" width="100%" height="100%" fill="none" aria-hidden="true"><path d="M2.6 5.4 L7.2 8.7 L11 2.4 L14.8 8.7 L19.4 5.4 L17.6 12.6 L4.4 12.6 Z" fill="#F6BA24"/><path d="M2.6 5.4 L7.2 8.7 L6.2 12.6 L4.4 12.6 Z" fill="#FFE885"/><path d="M11 2.4 L7.2 8.7 L11 12.6 Z" fill="#FFF09C"/><path d="M11 2.4 L14.8 8.7 L11 12.6 Z" fill="#E3970C"/><path d="M19.4 5.4 L14.8 8.7 L15.8 12.6 L17.6 12.6 Z" fill="#D48204"/><path d="M2.6 5.4 L7.2 8.7 L11 2.4 L14.8 8.7 L19.4 5.4 L17.6 12.6 L4.4 12.6 Z" stroke="#9C5A00" stroke-width="0.9" stroke-linejoin="round"/><rect x="4.1" y="12.1" width="13.8" height="2.4" rx="1.1" fill="#EAA20E" stroke="#9C5A00" stroke-width="0.85"/><circle cx="2.3" cy="4.7" r="1.55" fill="#FFE885" stroke="#9C5A00" stroke-width="0.8"/><circle cx="11" cy="1.95" r="1.7" fill="#FFF2A6" stroke="#9C5A00" stroke-width="0.8"/><circle cx="19.7" cy="4.7" r="1.55" fill="#FFC938" stroke="#9C5A00" stroke-width="0.8"/></svg>`;
  const CHEV_L_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8 10 12.5"/></svg>`;
  const CHEV_R_SVG = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>`;
  const IOS_STATUS_SVGS = `
    <svg class="sk-ios-sig" viewBox="0 0 18 12" fill="currentColor" aria-hidden="true">
      <rect x="0.5" y="7.5" width="3" height="4" rx="0.9"/>
      <rect x="5" y="5.5" width="3" height="6" rx="0.9"/>
      <rect x="9.5" y="3" width="3" height="8.5" rx="0.9"/>
      <rect x="14" y="0.5" width="3" height="11" rx="0.9"/>
    </svg>
    <svg class="sk-ios-wifi" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
      <path d="M1.5 4.2a9.8 9.8 0 0 1 13 0"/>
      <path d="M4.2 7a6 6 0 0 1 7.6 0"/>
      <circle cx="8" cy="10.2" r="1.15" fill="currentColor" stroke="none"/>
    </svg>
    <span class="sk-ios-batt"><span>37</span></span>`;

  // 4 surrounding open Studently pin cards (anchored cleanly around the 3D Beirut map)
  const SURROUNDING_CARDS = [
    {
      id: 'monot', img: 'achrafieh-private-room.jpg',
      title: 'Monot Private Room', sub: 'Achrafieh · 5 min to USJ',
      price: '$340', power: 'EDL + 10A', featured: false,
      x: 15.5, y: 40.5, w: 12.4, d: 0.55, hideSm: true
    },
    {
      id: 'sadat', img: 'monot-dorm-bed.jpg',
      title: 'Sadat Twin Dorm Bed', sub: 'Hamra · 5 min to LAU',
      price: '$220', power: 'Solar + 5A', featured: false,
      x: 33.5, y: 31.0, w: 12.0, d: 0.42, hideSm: true
    },
    {
      id: 'badaro', img: 'badaro-balcony-flat.jpg',
      title: 'Badaro Sunlit Flat', sub: 'Badaro · 7 min to USJ',
      price: '$520', power: '24/7 · 10A', featured: true,
      x: 78.5, y: 36.0, w: 12.6, d: 0.50, hideSm: true
    },
    {
      id: 'jbeil', img: 'jbeil-campus-walk.jpg',
      title: 'Byblos Campus Studio', sub: 'Jbeil · 6 min to LAU',
      price: '$410', power: 'Well + 10A', featured: false,
      x: 84.5, y: 63.5, w: 12.0, d: 0.65, hideSm: true
    }
  ];

  // The center map pin and all three phone screens share the same bedroom photo.
  const TARGET_CARD = {
    id: 'bliss',
    img: 'hamra-sunny-studio.jpg',
    title: 'Bliss Street Studio',
    sub: 'Hamra · 4 min to AUB',
    price: '$480',
    power: '24/7 · 10A',
    x: 49.5,
    y: 44.5,
    w: 15.4
  };

  // 2 compact Studently map pins (Campus pin + Featured gold-crown gem price pin)
  const COMPACT_PINS = [
    { kind: 'campus', label: 'USJ Huvelin', x: 64.0, y: 29.0, d: 0.35 },
    { kind: 'featured', price: '$290', x: 25.5, y: 56.5, d: 0.48 }
  ];

  // Realistic iPhone 16 Pro showcase chapters (Frame 0 is the native map screenshot,
  // which already includes its own status bar, so nativeBar stays true)
  const STOCKS = [
    {
      a: 'FIND', b: 'IT', label: 'FIND IT',
      pic: 'find-it-display.png', nativeBar: true,
      alt: 'Studently map showing a featured studio 320 m from AUB',
      note: 'Every dorm near your uni, with the walk to campus.',
      bg: 'radial-gradient(115% 88% at 24% 22%, #f7f1e6 0%, #ede3d2 52%, #e0d2b8 100%)',
      ink: '#24180b', nav: 'light'
    },
    {
      a: 'CHECK', b: 'IT', label: 'CHECK IT',
      pic: 'check-it-display.png', nativeBar: true,
      alt: 'Studently listing view for Bliss Street Studio in Hamra, 4 minutes from AUB Main Gate, $480 per month',
      note: 'EDL hours, generator amps and UPS Wi-Fi on every listing, before you visit.',
      bg: 'radial-gradient(115% 88% at 22% 24%, #25262e 0%, #15161b 48%, #0c0d10 100%)',
      ink: '#f9fafb', nav: 'dark'
    },
    {
      a: 'RESERVE', b: 'IT', label: 'RESERVE IT',
      pic: 'reserve-it-display.png', nativeBar: true,
      alt: 'WhatsApp message preview for Bliss Street Studio in Hamra, $480 per month',
      note: 'Reserve it straight with the landlord on WhatsApp, no agent and no booking fee.',
      bg: 'radial-gradient(115% 88% at 36% 24%, #f8f9fb 0%, #eaedf2 55%, #dce1e9 100%)',
      ink: '#141519', nav: 'light'
    }
  ];

  const DIGITS = [
    '011101000110001100011000101110',
    '001000110000100001000010001110',
    '011101000100011001100110011111',
    '111100000101110000010000111110',
    '001100101010010111110001000010',
    '111111000011110000010000111110',
    '011101000011110100011000101110',
    '111110000100010001000100001000',
    '011101000101110100011000101110',
    '011101000110001011110000101110'
  ];

  // Hold each landed photo for a stretch of scroll in either direction.
  // Navigation targets the middle so the next wheel tick stays on that screen.
  const hold = 0.8;
  const nextFlight = ({ landed }) => {
    const from = landed + hold;
    return { from, lifted: from + 0.35, over: from + 0.85, landed: from + 1.3 };
  };
  const toMap = { from: 0, lifted: 0.5, over: 1.85, landed: 3.6 };
  const toDetail = nextFlight(toMap);
  const toReserve = nextFlight(toDetail);
  const stops = [toMap, toDetail, toReserve].map(({ landed }) => landed + hold / 2);
  const ejectFrom = toReserve.landed + hold;
  const TL = {
    screens: ejectFrom + 2,
    heroFrom: 0.15,
    phoneAt: 0.95,
    ejectFrom,
    ejectTo: ejectFrom + 1
  };

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smoothstep = v => {
    const t = clamp01(v);
    return t * t * (3 - 2 * t);
  };

  function evalTimeline(s, rawS) {
    const hero = smoothstep((s - TL.heroFrom) / (TL.phoneAt - TL.heroFrom));
    // The print follows the reel directly, independent of the other layers' smoothing.
    const flight = rawS > toReserve.from ? toReserve : rawS > toDetail.from ? toDetail : toMap;
    const lift = clamp01((rawS - flight.from) / (flight.lifted - flight.from));
    const travel = clamp01((rawS - flight.lifted) / (flight.over - flight.lifted));
    const landing = clamp01((rawS - flight.over) / (flight.landed - flight.over));
    const drop = smoothstep(landing / 0.9);
    const blend = smoothstep((landing - 0.9) / 0.1);
    const stock = flight === toReserve ? (travel < 0.5 ? 1 : 2)
      : flight === toDetail ? (travel < 0.5 ? 0 : 1)
      : s < TL.phoneAt ? -1 : 0;
    const eject = clamp01((s - TL.ejectFrom) / (TL.ejectTo - TL.ejectFrom));
    return { hero, lift, travel, drop, blend, flight, stock, eject };
  }

  function makeTornPolygon(seed) {
    let s = seed;
    const rand = () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
    const pts = [];
    let y = 50;
    for (let x = 0; x <= 100; x += 0.5) {
      y += (rand() - 0.5) * 16 + (50 - y) * 0.12;
      const py = Math.max(8, Math.min(92, y + (rand() > 0.93 ? rand() * 18 : 0)));
      pts.push(x.toFixed(2) + '% ' + py.toFixed(1) + '%');
    }
    return 'polygon(0% 100%,' + pts.join(',') + ',100% 100%)';
  }

  const TORN_CLIP = makeTornPolygon(7);
  const RIM_CLIP = TORN_CLIP.replace(/ (\d+(\.\d+)?)%/g, (_, n) => ' ' + Math.max(0, Number(n) - 9).toFixed(1) + '%');

  function polaroidHTML(file, { frame = '', eager = false, look = '' } = {}) {
    const fStyle = look && look !== 'none' ? ` style="filter:${look}"` : '';
    // The FIND IT frame receives the actual center-pin image when it lifts.
    const shadow = file ? '' : '<span class="sr-print-shadow"></span>';
    const content = file
      ? `<img src="${imgUrl(file)}" alt="" draggable="false" loading="${eager ? 'eager' : 'lazy'}" decoding="async"${fStyle}>`
      : '<div class="sr-print-crop"></div>';
    return `<div class="sr-print">${shadow}<div class="sr-print-in ${frame}">${content}</div></div>`;
  }

  function studentlyPinCardHTML(card, { isTarget = false } = {}) {
    const markerHtml = card.featured
      ? `<div class="sk-feat-marker" aria-hidden="true">
           <span class="sk-feat-ring"></span>
           <img class="sk-feat-gem" src="${imgUrl('featured-pin-gem.png')}" alt="" draggable="false">
         </div>`
      : `<div class="sk-teardrop${isTarget ? ' sk-teardrop--selected' : ''}" aria-hidden="true">
           <div class="sk-teardrop__head"><span class="sk-teardrop__cutout"></span></div>
           <div class="sk-teardrop__tip"></div>
         </div>`;

    return `
      <div class="sk-pin-unit${isTarget ? ' sk-pin-unit--target' : ''}">
        <div class="sk-card${card.featured ? ' sk-card--featured' : ''}">
          <div class="sk-card__clip">
            <div class="sk-card__media">
              <img src="${imgUrl(card.img)}" alt="${card.title}" draggable="false" loading="${isTarget ? 'eager' : 'lazy'}" decoding="async">
              ${card.featured ? `<span class="sk-card__badge">Featured</span>` : ''}
            </div>
            <div class="sk-card__body">
              <div class="sk-card__title">${card.title}</div>
              <div class="sk-card__sub">${card.sub}</div>
              <div class="sk-card__foot">
                <span class="sk-card__price">${card.price}<span class="u">/mo</span></span>
                <span class="sk-card__power">${BOLT_SVG}${card.power}</span>
              </div>
            </div>
          </div>
          <span class="sk-card__caret" aria-hidden="true"></span>
        </div>
        ${markerHtml}
      </div>
    `;
  }

  function compactPinHTML(pin) {
    if (pin.kind === 'campus') {
      return `
        <div class="sk-campus-stack">
          <span class="sk-campus-label">${pin.label}</span>
          <div class="sk-campus-pin" aria-hidden="true">
            <div class="sk-campus-ring">${SCHOOL_SVG}</div>
            <div class="sk-campus-stem"></div>
            <div class="sk-campus-base"></div>
          </div>
        </div>
      `;
    }
    return `
      <div class="sk-feat-pin">
        <div class="sk-feat-tag">
          <span class="sk-feat-crown">${CROWN_SVG}</span>
          <span class="sk-feat-pill">${pin.price}</span>
        </div>
        <div class="sk-feat-marker" aria-hidden="true">
          <span class="sk-feat-ring"></span>
          <img class="sk-feat-gem" src="${imgUrl('featured-pin-gem.png')}" alt="" draggable="false">
        </div>
      </div>
    `;
  }

  function titleWord(w) {
    return w.charAt(0) + w.slice(1).toLowerCase();
  }

  const params = new URLSearchParams(window.location.search);
  const initialMap = params.get('map') === 'mapbox' ? 'mapbox' : 'generated';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const H_EXPR = '100svh';

  const mount = document.getElementById('root');
  mount.innerHTML = `
    <div class="sr-root" data-phase="${reducedMotion ? 'open' : 'wind'}" data-nav="dark" data-map="${initialMap}" style="--h:${H_EXPR}">
      ${reducedMotion ? '' : `
      <div class="sr-loader" role="status" aria-label="Loading">
        <div class="sr-loader-in">
          <div class="sr-matrix" aria-hidden="true">
            <div class="sr-digit" data-d="0"></div>
            <div class="sr-digit" data-d="1"></div>
          </div>
          <p class="sr-loader-label">Loading Beirut map</p>
        </div>
      </div>`}

      <header class="sr-nav">
        <a class="sr-logo" href="#sr-top" aria-label="Studently, back to top">
          <img src="assets/brand/studently-knockout-white.svg" alt="" width="22" height="22">
          <span>Studently</span>
        </a>
        <div class="sk-map-switch" role="group" aria-label="Switch 3D Beirut map backdrop">
          <button type="button" data-map-opt="generated" aria-pressed="${initialMap === 'generated'}">Clean 3D 4K</button>
          <button type="button" data-map-opt="mapbox" aria-pressed="${initialMap === 'mapbox'}">Mapbox POIs</button>
        </div>
        <nav class="sr-links" aria-label="Sections">
          <a href="#sr-films">Map</a>
          <a href="#sr-albums">Campus</a>
          <a href="#sr-roll">Landlords</a>
        </nav>
        <a class="sr-say" href="#sr-films" id="sk-nav-cta">Browse map</a>
      </header>

      <section class="sr-reel" id="sr-top" style="height:calc(var(--h) * ${TL.screens})">
        <div class="sr-stage" style="height:${H_EXPR}">
          <div class="sr-films-bg">
            ${STOCKS.map((st, i) => `<div class="sr-film-bg${i === 0 ? ' sr-is' : ''}" style="background:${st.bg}"></div>`).join('')}
          </div>

          <div class="sr-table">
            <div class="sr-layer">
              <img class="sr-felt sr-felt--generated" src="${imgUrl('beirut-3d-generated.jpg')}" alt="3D daylight architectural map of Beirut looking out to the Mediterranean Sea" draggable="false">
              <img class="sr-felt sr-felt--mapbox" src="${imgUrl('beirut-3d-mapbox.jpg')}" alt="Mapbox 3D daylight map of Beirut skyline and neighborhoods" draggable="false">
              ${SURROUNDING_CARDS.map((card, i) => `
                <div class="sk-pin-wrap${card.hideSm ? ' sk-pin-hide-sm' : ''}" data-depth="${card.d}" style="left:${card.x}%;top:${card.y}%;width:clamp(148px,calc(var(--u) * ${card.w}),200px);--i:${i}">
                  ${studentlyPinCardHTML(card)}
                </div>`).join('')}
              ${COMPACT_PINS.map((pin, i) => `
                <div class="sk-pin-wrap sk-compact-${pin.kind}" data-depth="${pin.d}" style="left:${pin.x}%;top:${pin.y}%;--i:${i + 5}">
                  ${compactPinHTML(pin)}
                </div>`).join('')}
            </div>

            <div class="sk-map-scrim" aria-hidden="true"></div>

            <div class="sr-layer sr-near" id="sr-layer-near">
              <div class="sk-target-slot" id="sk-target-slot" style="left:${TARGET_CARD.x}%;top:${TARGET_CARD.y}%;width:clamp(186px,calc(var(--u) * ${TARGET_CARD.w}),244px)">
                <div class="sk-target-inner" id="sr-target">
                  ${studentlyPinCardHTML(TARGET_CARD, { isTarget: true })}
                </div>
              </div>
            </div>
          </div>

          <div class="sr-hero-copy" id="sr-hero-copy">
            <h1 class="sr-headline" aria-label="Pin. Check. Move in.">
              <span>PIN. CHECK.</span>
              <span>MOVE IN.</span>
            </h1>
          </div>

          <div class="sr-card-wrap" id="sr-card-wrap">
            <div class="sr-card">
              <p>Studently maps rooms, dorm beds, studios and flats near every Lebanese university. Check walking time, EDL hours, generator amps and Wi-Fi UPS on every pin, then message the landlord directly on WhatsApp.</p>
              <a class="sr-btn" href="#sr-films" id="sk-hero-cta">Explore Beirut map</a>
            </div>
          </div>

          <div class="sr-films" id="sr-films" data-on="0">
            ${STOCKS.map((st, i) => `
              <div class="sr-words" data-wi="${i}" style="color:${st.ink}" aria-hidden="true">
                <span class="sr-w sr-wl"><span>${st.a}</span></span>
                <span class="sr-w sr-wr"><span>${st.b}</span></span>
              </div>`).join('')}

            ${STOCKS.map((st, i) => `
              <p class="sr-note" data-ni="${i}" style="color:${st.ink}">${st.note}</p>`).join('')}

            <p class="sr-rule" id="sr-rule" style="color:${STOCKS[0].ink}">Studently's rule: every real cost, utility, and walk time upfront. One tap to WhatsApp the landlord.</p>

            <div class="sr-phone sk-iphone" id="sr-phone" data-native-bar="true">
              <span class="sk-hw-btn sk-hw-action" aria-hidden="true"></span>
              <span class="sk-hw-btn sk-hw-vol-up" aria-hidden="true"></span>
              <span class="sk-hw-btn sk-hw-vol-dn" aria-hidden="true"></span>
              <span class="sk-hw-btn sk-hw-power" aria-hidden="true"></span>
              <span class="sk-antenna sk-ant-tl" aria-hidden="true"></span>
              <span class="sk-antenna sk-ant-tr" aria-hidden="true"></span>
              <span class="sk-antenna sk-ant-bl" aria-hidden="true"></span>
              <span class="sk-antenna sk-ant-br" aria-hidden="true"></span>
              <div class="sr-screen sk-iphone-screen">
                <div class="sk-ios-bar" id="sk-ios-bar" aria-hidden="true">
                  <span class="sk-ios-time">5:50</span>
                  <span class="sk-ios-icons">${IOS_STATUS_SVGS}</span>
                </div>
                <div class="sr-notch sk-dynamic-island" aria-hidden="true">
                  <span class="sk-island-lens"></span>
                </div>
                <div class="sr-shot sk-hero-anchor" id="sr-shot" aria-hidden="true"></div>
                <div class="sr-frames sk-app-frames">
                  ${STOCKS.map((st, i) => `
                    <div class="sk-app-slide${i === 0 ? ' sr-is' : ''}${st.nativeBar ? ' sk-slide--native' : ' sk-slide--web'}" aria-hidden="${i !== 0}">
                      <canvas role="img" aria-label="${st.alt}"></canvas>
                    </div>`).join('')}
                </div>
                <span class="sk-phone-glare" aria-hidden="true"></span>
              </div>
            </div>

            <div class="sr-find-print" aria-hidden="true">
              ${polaroidHTML(null, { frame: 'sr-cream' })}
            </div>

            <div class="sr-picker">
              <button type="button" id="sr-prev" aria-label="Previous screen">${CHEV_L_SVG}</button>
              <div class="sr-picker-center">
                <span id="sr-picker-label"><b>Screen</b> ${STOCKS[0].label}</span>
                <div class="sr-steps">${STOCKS.map(st => `<button type="button" aria-label="Go to ${st.label}"></button>`).join('')}</div>
              </div>
              <button type="button" id="sr-next" aria-label="Next screen">${CHEV_R_SVG}</button>
            </div>
          </div>
        </div>
      </section>

      <section class="sr-night" id="sr-albums" style="margin-top:calc(var(--h) * -1)">
        <div class="sr-night-bg" aria-hidden="true"></div>
        <div class="sr-rim" style="clip-path:${RIM_CLIP}"></div>
        <div class="sr-torn" style="clip-path:${TORN_CLIP}"></div>

        <div class="sr-eject" id="sr-eject" aria-hidden="true">
          ${polaroidHTML('campus-calendar.png', { frame: 'sr-cream', eager: true })}
        </div>

        <div class="sr-block sr-one" style="min-height:${H_EXPR}">
          <div class="sr-copy">
            <h2 class="sr-big" data-scrub="" aria-label="After class. Student perks.">
              <span>AFTER CLASS.</span>
              <span>STUDENT PERKS.</span>
            </h2>
            <p class="sr-para" data-reveal="">Campus is the other side of Studently. Student discounts at cafés and restaurants, the tuition calculator, and the academic calendar, in the same account.</p>
            <div class="sr-cta" data-reveal="">
              <a class="sr-btn sr-btn-sm" href="${studentLink}">Join the student waiting list</a>
            </div>
          </div>

          <div class="sr-cluster">
            <div class="sr-pc1-slot" aria-hidden="true">
              <div class="sr-pc1-static">
                ${polaroidHTML('campus-calendar.png', { frame: 'sr-cream' })}
              </div>
            </div>
            <div data-float="0.45" class="sr-pc2" data-reveal="">
              ${polaroidHTML('campus-tuition.png', { frame: 'sr-cream' })}
            </div>
            <div data-float="0.3" class="sr-device sr-mini" data-reveal="">
              <img src="${imgUrl('campus-benefits.png')}" width="1080" height="2400" alt="Studently Campus student benefits, including Falafel Abou Andre and NokNok offers" loading="lazy" draggable="false">
            </div>
          </div>
        </div>

        <div class="sr-block sr-two" id="sr-roll" style="min-height:${H_EXPR}">
          <div class="sr-two-copy">
            <h2 class="sr-big sr-extrude" data-scrub="" aria-label="List it. Reach students.">
              <span>LIST IT.</span>
              <span>REACH STUDENTS.</span>
            </h2>
            <p class="sr-para" data-reveal="">Landlords post the dorm, and students contact them on WhatsApp.</p>
            <div class="sr-cta" data-reveal="">
              <a class="sr-btn sr-btn-sm" href="${landlordLink}">Join the landlord waiting list</a>
            </div>
          </div>

          <div class="sr-device sr-form-phone" data-reveal="">
            <img src="${imgUrl('hosting-review.png')}" width="375" height="900" alt="Studently hosting screen for reviewing and publishing a rental listing" loading="lazy" draggable="false">
          </div>
        </div>

        <footer class="sr-foot">
          <h2 class="sr-foot-big">GET ON THE WAITING LIST.</h2>
          <div class="sr-foot-actions">
            <a class="sr-btn sr-btn-sm" href="${studentLink}">Join the student waiting list</a>
            <a class="sr-landlord-link" href="${landlordLink}">I'm a landlord</a>
          </div>
          <a class="sr-mail" href="mailto:${EMAIL}">${EMAIL}</a>
          <div class="sr-foot-row">
            <span>Studently Lebanon</span>
            <span>© 2026</span>
          </div>
        </footer>
      </section>
    </div>
  `;

  // Refs
  const root = mount.querySelector('.sr-root');
  const reel = document.getElementById('sr-top');
  const stage = root.querySelector('.sr-stage');
  const tableEl = root.querySelector('.sr-table');
  const heroCopy = document.getElementById('sr-hero-copy');
  const cardWrap = document.getElementById('sr-card-wrap');
  const findPrint = root.querySelector('.sr-find-print');
  const findPaper = findPrint.querySelector('.sr-print-in');
  const findShadow = findPrint.querySelector('.sr-print-shadow');
  const findCrop = findPrint.querySelector('.sr-print-crop');
  const heroMedia = document.querySelector('#sr-target .sk-card__media');
  const findPhoto = heroMedia.querySelector('img');
  const screenEl = root.querySelector('.sk-iphone-screen');
  const filmsEl = document.getElementById('sr-films');
  const phoneEl = document.getElementById('sr-phone');
  const shotEl = document.getElementById('sr-shot');
  const ruleEl = document.getElementById('sr-rule');
  const pickerLabel = document.getElementById('sr-picker-label');
  const steps = [...root.querySelectorAll('.sr-steps button')];
  const mapSwitchEl = root.querySelector('.sk-map-switch');
  const nightEl = document.getElementById('sr-albums');
  const pc1Slot = nightEl.querySelector('.sr-pc1-slot');
  const ejectEl = document.getElementById('sr-eject');

  const filmBgs = [...root.querySelectorAll('.sr-film-bg')];
  const wordEls = [...root.querySelectorAll('.sr-words')];
  const noteEls = [...root.querySelectorAll('.sr-note')];
  const frameSlides = [...root.querySelectorAll('.sk-app-slide')];

  // Use the same centered cover crop for the screen pixels and the moving photo.
  function screenCrop({ width, height }) {
    const px = Math.max(width / 1179, height / 2556);
    const cropTop = (2556 * px - height) / 2;
    return { px, cropTop, sx: (1179 - width / px) / 2, sy: cropTop / px,
      sw: width / px, sh: height / px };
  }

  const screens = frameSlides.map((slide, index) => {
    const canvas = slide.querySelector('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    const image = new Image();
    image.onload = () => drawScreens();
    image.src = 'assets/mock-screens/' + STOCKS[index].pic;
    return { canvas, context, image };
  });

  // Keep one resize in flight. A new size supersedes any queued work.
  const pending = new Set();
  let rendering = false;
  let resampler;
  if (window.Worker && window.OffscreenCanvas && window.createImageBitmap) {
    try {
      resampler = new Worker('assets/phone-resample.js');
      resampler.onerror = stopResampler;
      resampler.onmessage = ({ data: { index, pixels } }) => {
        const screen = screens[index];
        if (!pending.has(index) && pixels.width === screen.canvas.width &&
            pixels.height === screen.canvas.height) {
          screen.context.putImageData(pixels, 0, 0);
        }
        rendering = false;
        renderNext();
      };
    } catch { stopResampler(); }
  }

  function stopResampler() {
    resampler?.terminate();
    resampler = null;
    pending.clear();
  }

  async function renderNext() {
    if (!resampler || rendering || !pending.size) return;
    const index = pending.values().next().value;
    pending.delete(index);
    rendering = true;
    const { image, canvas: { width, height }, crop } = screens[index];
    try {
      const bitmap = await createImageBitmap(image);
      resampler.postMessage({ index, bitmap, width, height, crop }, [bitmap]);
    } catch { stopResampler(); }
  }

  function drawScreens() {
    const rect = screenEl.getBoundingClientRect();
    const width = Math.round(rect.width * window.devicePixelRatio);
    const height = Math.round(rect.height * window.devicePixelRatio);
    if (!width || !height) return;
    const crop = screenCrop(rect);
    screens.forEach((screen, index) => {
      const { canvas, context, image } = screen;
      if (!image.complete || !image.naturalWidth) return;
      if (canvas.width === width && canvas.height === height &&
          screen.crop?.sw === crop.sw && screen.crop.sh === crop.sh) return;
      screen.crop = crop;
      canvas.width = width;
      canvas.height = height;
      // Paint immediately during resize and on browsers without worker support.
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
      if (resampler && width < crop.sw) pending.add(index);
      else pending.delete(index);
    });
    renderNext();
  }

  let pixelRatio;
  let resolutionQuery;
  function watchPixelRatio() {
    if (pixelRatio === window.devicePixelRatio) return;
    pixelRatio = window.devicePixelRatio;
    resolutionQuery?.removeEventListener('change', watchPixelRatio);
    resolutionQuery = matchMedia(`(resolution: ${pixelRatio}dppx)`);
    resolutionQuery.addEventListener('change', watchPixelRatio);
    drawScreens();
  }
  watchPixelRatio();
  // Some display switches change DPR without a resize or media-query event.
  window.setInterval(() => {
    if (!document.hidden) watchPixelRatio();
  }, 500);

  // Live Dual-Map Toggle (Generated 3D Beirut <-> Mapbox Beirut)
  const mapButtons = [...root.querySelectorAll('[data-map-opt]')];
  mapButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.mapOpt;
      root.dataset.map = next;
      mapButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    });
  });

  // Smooth jump from hero/nav CTAs straight into the phone stage
  function scrollToPhoneStage(ev) {
    ev.preventDefault();
    const h = stage.clientHeight;
    const top = window.scrollY + reel.getBoundingClientRect().top + stops[0] * h;
    window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
  }
  document.getElementById('sk-hero-cta').addEventListener('click', scrollToPhoneStage);
  document.getElementById('sk-nav-cta').addEventListener('click', scrollToPhoneStage);

  // Preloader dot-matrix wind 01 -> 36 + fade -> slit -> open
  const loaderEl = root.querySelector('.sr-loader');
  if (loaderEl && !reducedMotion) {
    const d0 = loaderEl.querySelector('[data-d="0"]');
    const d1 = loaderEl.querySelector('[data-d="1"]');
    const dots0 = Array.from({ length: 30 }, () => { const i = document.createElement('i'); i.className = 'sr-dot'; d0.appendChild(i); return i; });
    const dots1 = Array.from({ length: 30 }, () => { const i = document.createElement('i'); i.className = 'sr-dot'; d1.appendChild(i); return i; });

    function drawCounter(val) {
      const s = String(Math.max(0, Math.min(99, val))).padStart(2, '0');
      const m0 = DIGITS[Number(s[0])];
      const m1 = DIGITS[Number(s[1])];
      for (let i = 0; i < 30; i++) {
        dots0[i].className = m0[i] === '1' ? 'sr-dot sr-on' : 'sr-dot';
        dots1[i].className = m1[i] === '1' ? 'sr-dot sr-on' : 'sr-dot';
      }
    }

    drawCounter(1);
    const t0 = performance.now();
    let lastCount = 1;
    function windFrame(now) {
      const p = Math.min(1, (now - t0) / 1000);
      const val = 1 + Math.round(35 * (1 - Math.pow(1 - p, 1.8)));
      if (val !== lastCount) { lastCount = val; drawCounter(val); }
      if (p < 1) requestAnimationFrame(windFrame);
    }
    requestAnimationFrame(windFrame);

    setTimeout(() => { root.dataset.phase = 'fade'; }, 1250);
    setTimeout(() => { root.dataset.phase = 'slit'; }, 1420);
    setTimeout(() => { root.dataset.phase = 'open'; loaderEl.remove(); }, 1760);
  }

  // Stock state updater
  let currentStock = -1;
  function applyStock(nextStock) {
    currentStock = nextStock;
    const activeIdx = Math.max(0, nextStock);
    const active = STOCKS[activeIdx];

    root.dataset.nav = nextStock >= 0 ? active.nav : 'dark';
    filmsEl.dataset.on = nextStock >= 0 ? '1' : '0';

    filmBgs.forEach((el, i) => el.classList.toggle('sr-is', i === activeIdx));
    wordEls.forEach((el, i) => {
      el.classList.toggle('sr-is', i === nextStock);
      el.classList.toggle('sr-gone', i < nextStock);
      el.setAttribute('aria-hidden', String(i !== nextStock));
    });
    noteEls.forEach((el, i) => el.classList.toggle('sr-is', i === nextStock));
    frameSlides.forEach((slide, i) => {
      slide.classList.toggle('sr-is', i === activeIdx);
      slide.setAttribute('aria-hidden', String(i !== activeIdx));
    });

    phoneEl.dataset.nativeBar = active.nativeBar ? 'true' : 'false';
    ruleEl.style.color = active.ink;
    pickerLabel.innerHTML = '<b>Screen</b> ' + active.label;
    steps.forEach((step, i) => step.setAttribute('aria-current', i === activeIdx ? 'step' : 'false'));
  }

  function jumpStock(index) {
    const targetIdx = Math.max(0, Math.min(STOCKS.length - 1, index));
    const h = stage.clientHeight;
    const stop = stops[targetIdx];
    const top = window.scrollY + reel.getBoundingClientRect().top + stop * h;
    window.scrollTo({ top, behavior: 'smooth' });
  }
  document.getElementById('sr-prev').addEventListener('click', () => jumpStock(currentStock - 1));
  document.getElementById('sr-next').addEventListener('click', () => jumpStock(currentStock + 1));
  steps.forEach((step, i) => step.addEventListener('click', () => jumpStock(i)));

  // Core scroll + pointer choreography loop
  let rafId = 0;
  let ptrX = 0, ptrY = 0;
  let smX = 0, smY = 0;
  let prevStock = -2;
  let smoothS = NaN;

  const lerp = (a, b, t) => a + (b - a) * t;

  // The frame tracks only the photo. The screenshot supplies the listing details.
  function shapePrint({ source, base, paperHeight, size, target }, lift, drop) {
    const through = (start, middle, end) => lerp(lerp(start, middle, lift), end, drop);
    const sx = through(source.width, size, target.width) / base;
    const sy = through(source.height, size, target.height) / paperHeight;
    const top = through(source.radius, 0, target.radius);
    const corners = scale => `${top / scale}px ${top / scale}px 0 0`;

    findPaper.style.clipPath = `inset(0 round ${corners(sx)} / ${corners(sy)})`;
    // The detail gallery crops from the top, the WhatsApp photo from the center.
    const zoom = through(source.cropScale ?? 1, 1, target.cropScale ?? 1);
    const offset = through(source.offset ?? 0, 0, target.offset ?? 0);
    findPhoto.style.transform = `translate(-50%,${offset}%) scale(${zoom * sy / sx},${zoom})`;
    findShadow.style.transform = `scale(${through(0.55, 1, 0.74)})`;
    return ` scale(${sx},${sy})`;
  }

  function flyPolaroid(el, progress, geometry, travel = 0, drop = 0) {
    const { origin, end, source, target, shot } = geometry;
    let x, y, width, angle;
    let scale = '';

    if (target) {
      const { base, paperHeight, side, high } = geometry;
      width = base;
      x = lerp(source.x + side * progress, end.x, travel);
      y = lerp(lerp(source.y, high, progress), end.y, travel);
      x = lerp(x, target.x, drop);
      y = lerp(y, target.y, drop) - paperHeight / 2;
      angle = -5 * progress * (1 - drop);
      scale = shapePrint(geometry, progress, drop);
    } else {
      const t = smoothstep(progress);
      width = lerp(shot.width * 0.92, end.width, t);
      x = lerp(shot.left + shot.width / 2, end.x, t) - origin.left;
      y = lerp(shot.top + shot.height * 0.55, end.y, t) - origin.top - width * 0.62;
      angle = -5 * t + 4 * Math.sin(Math.PI * t);
      el.style.opacity = String(clamp01(progress * 6));
      el.style.width = width.toFixed(1) + 'px';
    }

    el.style.transform = `translate(${(x - width / 2).toFixed(1)}px,${y.toFixed(1)}px) rotate(${angle.toFixed(2)}deg)${scale}`;
  }

  // Each slide uses cover. Each destination is reused as
  // the source of the next flight, in coordinates relative to the sticky stage.
  function measurePrint(flight) {
    const screen = screenEl.getBoundingClientRect();
    const origin = stage.getBoundingClientRect();
    const center = screen.left - origin.left + screen.width / 2;
    const top = screen.top - origin.top;
    const { px, cropTop } = screenCrop(screen);
    const imageTop = top - cropTop;
    // Preserve fractional photo edges from the half-size Lanczos resize.
    const mapPhoto = {
      x: center, y: imageTop + 1868 * px,
      width: 1008 * px, height: 630 * px, radius: 39.5 * px
    };
    const paper = getComputedStyle(findPaper);
    const base = parseFloat(paper.width);
    const paperHeight = parseFloat(paper.height);
    // On narrow screens CHECK sits above the phone, leaving less room to overshoot.
    const stacked = origin.width < 768;
    const size = flight === toMap ? base : flight === toReserve ? screen.width * 1.12
      : screen.width * (stacked ? 0.9 : 0.96);
    const side = Math.min(size * (flight === toMap ? 0.3 : 0.15), Math.max(0, (origin.width - size * 1.16) / 2));
    const geometry = { base, paperHeight, size, side };
    if (flight !== toMap) {
      // The details sheet covers the last 72px of the gallery.
      const detailHeight = 1053 * px - cropTop;
      const detailPhoto = {
        x: center, y: top + detailHeight / 2, width: screen.width, height: detailHeight,
        radius: parseFloat(getComputedStyle(screenEl).borderTopLeftRadius),
        cropScale: 1125 * px / detailHeight, offset: -100 * cropTop / detailHeight
      };
      if (flight === toReserve) {
        // The WhatsApp photo spans [74, 1105) × [408, 923.5).
        const cropScale = (1031 / 515.5) / (1376 / 768);
        const target = {
          x: center, y: imageTop + 665.75 * px, width: 1031 * px, height: 515.5 * px,
          radius: 22.75 * px, cropScale, offset: (1 - cropScale) * 50
        };
        return {
          ...geometry, source: detailPhoto, target,
          high: top + screen.height * 0.38,
          end: { x: center, y: top + screen.height * 0.32 }
        };
      }
      return {
        ...geometry, source: mapPhoto, target: detailPhoto,
        high: top + screen.height * 0.46,
        end: { x: center, y: detailPhoto.y - detailPhoto.height * (stacked ? 0.035 : 0.2) }
      };
    }
    const media = heroMedia.getBoundingClientRect();
    return {
      ...geometry, target: mapPhoto,
      high: Math.max(paperHeight / 2 + 64, origin.height * 0.25),
      end: { x: center, y: top + screen.height * 0.49 - base * 0.62 + paperHeight / 2 },
      source: {
        x: media.left - origin.left + media.width / 2,
        y: media.top - origin.top + media.height / 2,
        width: media.width, height: media.height,
        radius: parseFloat(getComputedStyle(heroMedia.parentElement).borderTopLeftRadius)
      }
    };
  }

  const revealEls = [...root.querySelectorAll('[data-reveal]')];
  const depthEls = [...root.querySelectorAll('[data-depth]')];
  const floatEls = [...root.querySelectorAll('[data-float]')];
  const scrubEls = [...root.querySelectorAll('[data-scrub]')];

  function tick() {
    rafId = 0;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const U = Math.max(W, H * 1.2) / 100;
    root.style.setProperty('--u', U.toFixed(3) + 'px');

    const rawS = -reel.getBoundingClientRect().top / H;
    smoothS = (!isFinite(smoothS) || reducedMotion || Math.abs(rawS - smoothS) > 3)
      ? rawS
      : smoothS + (rawS - smoothS) * 0.16;
    if (Math.abs(rawS - smoothS) < 4e-4) smoothS = rawS;

    const { hero, lift, travel, drop, blend, flight, stock, eject } = evalTimeline(smoothS, rawS);
    const intro = lift > 0 && blend < 1 ? measurePrint(flight) : null;

    // Subtle depth parallax on map pins while resting on the map
    smX += (ptrX - smX) * 0.08;
    smY += (ptrY - smY) * 0.08;
    if (!reducedMotion) {
      for (const el of depthEls) {
        const d = Number(el.dataset.depth) * (1 - hero);
        el.style.translate = (smX * d * 18).toFixed(2) + 'px ' + (smY * d * 12).toFixed(2) + 'px';
      }
    }

    // Fade the hero directly into the stationary phone.
    tableEl.style.opacity = String(1 - hero);
    const exit = clamp01(hero * 1.6);
    heroCopy.style.opacity = cardWrap.style.opacity = mapSwitchEl.style.opacity = String(1 - exit);
    heroCopy.style.transform = `translateY(${exit * 40}px)`;
    cardWrap.style.transform = heroCopy.style.transform;
    if (cardWrap.inert !== (exit === 1)) cardWrap.inert = mapSwitchEl.inert = exit === 1;
    phoneEl.style.opacity = String(smoothstep((hero - 0.35) / 0.65));

    if (intro && flight !== toMap) {
      root.dataset.phoneFlight = flight === toDetail ? 'check' : 'reserve';
      root.toggleAttribute('data-sliding', travel > 0 && travel < 1);
      root.style.setProperty('--slide-progress', travel);
    } else if (root.hasAttribute('data-phone-flight')) {
      delete root.dataset.phoneFlight;
      root.removeAttribute('data-sliding');
      root.style.removeProperty('--slide-progress');
    }
    if (stock !== prevStock) {
      prevStock = stock;
      applyStock(stock);
    }

    // Move the same image between the pin and sticky frame, never a second copy.
    if (lift > 0 && findPhoto.parentElement === heroMedia) {
      findCrop.append(findPhoto);
    } else if (lift === 0 && findPhoto.parentElement === findCrop) {
      findPhoto.style.removeProperty('transform');
      heroMedia.append(findPhoto);
    }
    findPrint.style.opacity = blend > 0 ? String(1 - blend) : '';
    if (intro) flyPolaroid(findPrint, lift, intro, travel, drop);

    if (eject > 0 && pc1Slot) {
      const slot = pc1Slot.getBoundingClientRect();
      flyPolaroid(ejectEl, eject, {
        shot: shotEl.getBoundingClientRect(),
        origin: nightEl.getBoundingClientRect(),
        end: { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2, width: slot.width }
      });
    } else {
      ejectEl.style.opacity = '0';
    }

    const vh = window.innerHeight;
    for (const el of scrubEls) {
      const p = reducedMotion ? 0 : clamp01((el.getBoundingClientRect().top - vh * 0.5) / (vh * 0.4));
      el.style.filter = p > 0.01 ? `blur(${(p * 18).toFixed(1)}px)` : 'none';
      el.style.opacity = String(1 - p * 0.55);
      el.style.transform = `translateX(${(-p * 5).toFixed(2)}vw) scale(${(1 + p * 0.06).toFixed(3)})`;
    }
    for (const el of revealEls) {
      if (!el.classList.contains('sr-in') && el.getBoundingClientRect().top < vh * 0.82) {
        el.classList.add('sr-in');
      }
    }
    if (!reducedMotion) {
      for (const el of floatEls) {
        const r = el.getBoundingClientRect();
        const mult = Number(el.dataset.float);
        el.style.translate = '0 ' + ((r.top + r.height / 2 - vh / 2) * -mult * 0.25).toFixed(1) + 'px';
      }
    }

    if (Math.abs(ptrX - smX) > 0.002 || Math.abs(ptrY - smY) > 0.002 || smoothS !== rawS) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function schedule() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('pointermove', e => {
    ptrX = e.clientX / window.innerWidth - 0.5;
    ptrY = e.clientY / window.innerHeight - 0.5;
    schedule();
  }, { passive: true });

  const resizeObserver = new ResizeObserver(entries => {
    if (entries.some(entry => entry.target === screenEl)) drawScreens();
    schedule();
  });
  resizeObserver.observe(stage);
  resizeObserver.observe(heroMedia);
  resizeObserver.observe(screenEl);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(schedule);
  }
  schedule();
})();
