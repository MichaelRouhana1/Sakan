/* Studently Take 4 — 3D Beirut Map + Authentic Pin Cards + Zoom-into-Phone Dive
   Scroll choreography built on the reverse-engineered Shutter Roll engine
   (REA ev_5064c03eee1e6b2bc7ccef30f006bf7a9b674b9ec944e48e59dade0f96570722)
   with Studently's real map pin & popup card anatomy from frontend/lib/studentlyMapbox.web.ts. */
(() => {
  'use strict';

  const IMG_BASE = 'assets/img/';
  const imgUrl = name => IMG_BASE + name;
  const EMAIL = 'hello@studently.lb';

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

  // Center zoom-target pin card (its room photo dives straight into the phone screen)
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

  // Realistic iPhone 16 Pro showcase chapters (Frame 0 uses the real native iOS screenshot
  // of Bliss Street Studio so the map pin's room photo folds directly into the iOS hero gallery)
  const STOCKS = [
    {
      a: 'EVERY', b: 'DETAIL', label: 'Listing Overview',
      pic: 'ios-bliss-detail.jpg', nativeBar: true,
      alt: 'Studently iOS listing view for Bliss Street Studio in Hamra, 4 minutes from AUB Main Gate, $480 per month',
      note: 'Hamra · 4 min walk to AUB Main Gate.',
      bg: 'radial-gradient(115% 88% at 22% 24%, #25262e 0%, #15161b 48%, #0c0d10 100%)',
      ink: '#f9fafb', nav: 'dark'
    },
    {
      a: '24/7', b: 'POWER', label: 'Utilities & Power',
      pic: 'ios-bliss-utilities.png', nativeBar: false,
      alt: 'Studently utilities breakdown showing 24/7 generator, state and well water, 100 Mbps fiber, and elevator included',
      note: 'EDL, 10A generator, water, and UPS Wi-Fi included.',
      bg: 'radial-gradient(115% 88% at 26% 28%, #4a1a20 0%, #2a1014 48%, #14080a 100%)',
      ink: '#fdf2f3', nav: 'dark'
    },
    {
      a: 'UNIT', b: 'SPECS', label: 'Unit Specs',
      pic: 'ios-bliss-specs.png', nativeBar: false,
      alt: 'Studently unit specifications card showing 38 square meter studio on floor 3 with $480 deposit',
      note: '38 m² studio, floor 3, exact deposit in USD.',
      bg: 'radial-gradient(115% 88% at 36% 24%, #f8f9fb 0%, #eaedf2 55%, #dce1e9 100%)',
      ink: '#141519', nav: 'light'
    },
    {
      a: 'HOUSE', b: 'RULES', label: 'Amenities & Rules',
      pic: 'ios-bliss-amenities.png', nativeBar: false,
      alt: 'Studently amenities checklist and house rules including AC, study desk, balcony, and solar water heater',
      note: 'AC, study desk, balcony, and clear house rules.',
      bg: 'radial-gradient(115% 88% at 24% 28%, #2c2824 0%, #1b1916 50%, #100f0d 100%)',
      ink: '#f6f4ef', nav: 'dark'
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

  const TL = {
    screens: 10.4,
    diveFrom: 0.15,
    diveTo: 2.2,
    photoTo: 2.6,
    foldTo: 3.6,
    stockLen: 1,
    stocks: 4,
    ejectFrom: 8.4,
    ejectTo: 9.4
  };

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smoothstep = v => {
    const t = clamp01(v);
    return t * t * (3 - 2 * t);
  };

  function evalTimeline(s) {
    const dive = smoothstep(clamp01((s - TL.diveFrom) / (TL.diveTo - TL.diveFrom)));
    const fold = smoothstep((s - TL.photoTo) / (TL.foldTo - TL.photoTo));
    const idx = Math.floor((s - TL.foldTo) / TL.stockLen);
    const stock = idx < 0 ? -1 : Math.min(TL.stocks - 1, idx);
    const eject = clamp01((s - TL.ejectFrom) / (TL.ejectTo - TL.ejectFrom));
    return { dive, fold, stock, eject };
  }

  function expZoom(t, maxScale) {
    const e = 1 - Math.pow(1 - t, 1.6);
    return Math.exp(Math.log(maxScale) * e);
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

  function makeQrCells() {
    let s = 41;
    const rand = () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
    const cells = [];
    const inFinder = (x, y, ox, oy) => {
      const dx = x - ox, dy = y - oy;
      return dx < 0 || dy < 0 || dx > 2 || dy > 2 ? null : true;
    };
    for (let y = 0; y < 11; y++) {
      for (let x = 0; x < 11; x++) {
        const finder = inFinder(x, y, 0, 0) ?? inFinder(x, y, 8, 0) ?? inFinder(x, y, 0, 8);
        const sep = (x === 3 && y < 4) || (y === 3 && x < 4) || (x === 7 && y < 4) ||
                    (y === 3 && x > 6) || (x === 3 && y > 6) || (y === 7 && x < 4);
        const on = finder !== null ? true : sep ? false : rand() > 0.48;
        cells.push({ x, y, on, delay: Math.round(rand() * 700) });
      }
    }
    return cells;
  }

  const QR_CELLS = makeQrCells();

  function polaroidHTML(file, { frame = '', eager = false, look = '' } = {}) {
    const fStyle = look && look !== 'none' ? ` style="filter:${look}"` : '';
    return `<div class="sr-print"><div class="sr-print-in ${frame}"><img src="${imgUrl(file)}" alt="" draggable="false" loading="${eager ? 'eager' : 'lazy'}" decoding="async"${fStyle}></div></div>`;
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
            <div class="sk-card__media"${isTarget ? ' id="sk-target-media"' : ''}>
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
          <a href="#sr-albums">Listings</a>
          <a href="#sr-roll">Landlords</a>
        </nav>
        <a class="sr-say" href="#sr-films" id="sk-nav-cta">Browse map</a>
      </header>

      <section class="sr-reel" id="sr-top" style="height:calc(var(--h) * ${TL.screens})">
        <div class="sr-stage" style="height:${H_EXPR}">
          <div class="sr-films-bg">
            ${STOCKS.map((st, i) => `<div class="sr-film-bg${i === 0 ? ' sr-is' : ''}" style="background:${st.bg}"></div>`).join('')}
          </div>

          <div class="sr-table" style="opacity:calc(1 - var(--fold, 0) * 4)">
            <div class="sr-layer" id="sr-layer-main">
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

            <div class="sk-map-scrim" id="sk-map-scrim" aria-hidden="true"></div>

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

          <div class="sr-flash" id="sr-flash"></div>

          <div class="sr-bleed" id="sr-bleed">
            <img src="${imgUrl(TARGET_CARD.img)}" alt="" draggable="false">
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
                    <div class="sk-app-slide${i === 0 ? ' sr-is' : ''}${st.nativeBar ? ' sk-slide--native' : ' sk-slide--web'}">
                      <img src="${imgUrl(st.pic)}" alt="${i === 0 ? st.alt : ''}" draggable="false">
                    </div>`).join('')}
                </div>
                <span class="sk-phone-glare" aria-hidden="true"></span>
                <span class="sk-home-bar" aria-hidden="true"></span>
              </div>
            </div>

            <div class="sr-picker">
              <button type="button" id="sr-prev" aria-label="Previous screen">${CHEV_L_SVG}</button>
              <span id="sr-picker-label"><b>Screen</b> ${STOCKS[0].label}</span>
              <button type="button" id="sr-next" aria-label="Next screen">${CHEV_R_SVG}</button>
            </div>
          </div>
        </div>
      </section>

      <section class="sr-night" id="sr-albums" style="margin-top:calc(var(--h) * -1)">
        <div class="sr-rim" style="clip-path:${RIM_CLIP}"></div>
        <div class="sr-torn" style="clip-path:${TORN_CLIP}"></div>
        <img class="sr-lights" src="${imgUrl('lights.webp')}" alt="" draggable="false" loading="lazy">

        <div class="sr-eject" id="sr-eject">
          ${polaroidHTML(TARGET_CARD.img, { frame: 'sr-cream', eager: true })}
        </div>

        <div class="sr-block sr-one" style="min-height:${H_EXPR}">
          <div class="sr-copy">
            <h2 class="sr-big" data-scrub="" aria-label="One scan. Whole crew.">
              <span>ONE SCAN.</span>
              <span>WHOLE CREW.</span>
            </h2>
            <p class="sr-para" data-reveal="">Kedhareswer made albums you join with one scan. Start one for the party, the trip or the whole summer; friends point their phone at the code and start shooting. No download, no excuses.</p>
            <div class="sr-cta" data-reveal="">
              <span>Built for Client 1, Client 2 and Client 3</span>
              <a class="sr-btn sr-btn-sm" href="mailto:${EMAIL}">Get in touch</a>
            </div>
          </div>

          <div class="sr-cluster">
            <div class="sr-pc1-slot">
              <div class="sr-pc1-static">
                ${polaroidHTML(TARGET_CARD.img, { frame: 'sr-cream' })}
              </div>
            </div>

            <div data-float="0.2" class="sr-code" data-reveal="">
              <div class="sr-code-grid">
                ${QR_CELLS.map(c => `<i class="${c.on ? 'sr-c-on' : ''}" style="transition-delay:${c.delay}ms"></i>`).join('')}
              </div>
              <span class="sr-stamp">ROLL 2611</span>
            </div>

            <div data-float="0.45" class="sr-pc sr-pc2" data-reveal="">
              ${polaroidHTML('party-4.webp', { frame: 'sr-cream' })}
            </div>

            <div data-float="0.3" class="sr-mini" data-reveal="">
              <div class="sr-album">
                <img src="${imgUrl('party-6.webp')}" alt="A crowd cheering under string lights" draggable="false" loading="lazy">
                <div class="sr-album-body">
                  <b>Roll 01</b>
                  <small>36 shots · 14 friends</small>
                  <div class="sr-album-row">
                    <img src="${imgUrl('party-2.webp')}" alt="" loading="lazy">
                    <img src="${imgUrl('party-5.webp')}" alt="" loading="lazy">
                    <img src="${imgUrl('party-3.webp')}" alt="" loading="lazy">
                  </div>
                  <span class="sr-album-btn">Open roll</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="sr-block sr-two" id="sr-roll" style="min-height:${H_EXPR}">
          <div class="sr-two-copy">
            <h2 class="sr-big sr-extrude" data-scrub="" aria-label="Title the roll">
              <span>TITLE THE</span>
              <span>ROLL</span>
            </h2>
            <p class="sr-para" data-reveal="">Give every roll a name and decide how long it stays open. Kedhareswer kept setup to three taps, so the party never waits on the app.</p>
          </div>

          <div class="sr-form-phone" data-reveal="">
            <div class="sr-form">
              <div class="sr-form-top">
                <span>‹</span>
                <small>Step 1 of 3</small>
                <span></span>
              </div>
              <div class="sr-progress"><i></i></div>
              <b>What's the roll called?</b>
              <div class="sr-field">Saturday on the roof</div>
              <div class="sr-field sr-dim">Who's invited?</div>
              <div class="sr-row"><span>Opens</span><em>Sat, 7 pm</em><u>Change</u></div>
              <div class="sr-row"><span>Develops</span><em>Sun, 9 am</em><u>Change</u></div>
              <small class="sr-label">Cover</small>
              <div class="sr-covers">
                <img src="${imgUrl('party-5.webp')}" alt="" loading="lazy">
                <img src="${imgUrl('party-2.webp')}" alt="" loading="lazy">
                <img src="${imgUrl('party-6.webp')}" alt="" loading="lazy">
              </div>
              <span class="sr-next">Continue</span>
            </div>
          </div>

          <div class="sr-stack" aria-hidden="true">
            <div data-float="0.35" class="sr-ghost sr-lit" style="left:6%;top:2%;width:40%;--r:-5deg">${polaroidHTML('party-5.webp', { frame: 'sr-cream' })}</div>
            <div data-float="0.6"  class="sr-ghost sr-lit" style="left:56%;top:12%;width:34%;--r:6deg">${polaroidHTML('party-3.webp', { frame: 'sr-cream' })}</div>
            <div data-float="0.5"  class="sr-ghost sr-lit" style="left:2%;top:50%;width:46%;--r:4deg">${polaroidHTML('snap-1.webp',  { frame: 'sr-cream' })}</div>
            <div data-float="0.8"  class="sr-ghost sr-lit" style="left:58%;top:58%;width:32%;--r:-7deg">${polaroidHTML('snap-4.webp',  { frame: 'sr-cream' })}</div>
          </div>
        </div>

        <footer class="sr-foot">
          <p class="sr-foot-big">Want an app that feels like film?</p>
          <a class="sr-mail" href="mailto:${EMAIL}">${EMAIL}</a>
          <div class="sr-foot-row">
            <span>Studently Lebanon</span>
            <span>Take 4 · Map Dive</span>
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
  const layerMain = document.getElementById('sr-layer-main');
  const scrimEl = document.getElementById('sk-map-scrim');
  const targetSlot = document.getElementById('sk-target-slot');
  const targetEl = document.getElementById('sr-target');
  const targetCardEl = targetEl.querySelector('.sk-card');
  const targetClipEl = targetEl.querySelector('.sk-card__clip');
  const targetBodyEl = targetEl.querySelector('.sk-card__body');
  const targetCaretEl = targetEl.querySelector('.sk-card__caret');
  const targetMarkerEl = targetEl.querySelector('.sk-teardrop, .sk-feat-marker');
  const targetMediaEl = document.getElementById('sk-target-media');
  const heroCopy = document.getElementById('sr-hero-copy');
  const cardWrap = document.getElementById('sr-card-wrap');
  const flashEl = document.getElementById('sr-flash');
  const bleedEl = document.getElementById('sr-bleed');
  const filmsEl = document.getElementById('sr-films');
  const phoneEl = document.getElementById('sr-phone');
  const shotEl = document.getElementById('sr-shot');
  const ruleEl = document.getElementById('sr-rule');
  const pickerLabel = document.getElementById('sr-picker-label');
  const mapSwitchEl = root.querySelector('.sk-map-switch');
  const nightEl = document.getElementById('sr-albums');
  const ejectEl = document.getElementById('sr-eject');

  const filmBgs = [...root.querySelectorAll('.sr-film-bg')];
  const wordEls = [...root.querySelectorAll('.sr-words')];
  const noteEls = [...root.querySelectorAll('.sr-note')];
  const frameSlides = [...root.querySelectorAll('.sk-app-slide')];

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
    const top = window.scrollY + reel.getBoundingClientRect().top + (TL.foldTo + 0.35) * h;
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
      const img = slide.querySelector('img');
      if (img) img.alt = i === activeIdx ? STOCKS[i].alt : '';
    });

    phoneEl.dataset.nativeBar = active.nativeBar ? 'true' : 'false';
    ruleEl.style.color = active.ink;
    pickerLabel.innerHTML = '<b>Screen</b> ' + active.label;
  }

  function jumpStock(delta) {
    const targetIdx = Math.max(0, Math.min(STOCKS.length - 1, Math.max(0, currentStock) + delta));
    const h = stage.clientHeight;
    const top = window.scrollY + reel.getBoundingClientRect().top + (TL.foldTo + targetIdx * TL.stockLen + 0.35) * h;
    window.scrollTo({ top, behavior: 'smooth' });
  }
  document.getElementById('sr-prev').addEventListener('click', () => jumpStock(-1));
  document.getElementById('sr-next').addEventListener('click', () => jumpStock(1));

  // Core scroll + pointer choreography loop
  let rafId = 0;
  let ptrX = 0, ptrY = 0;
  let smX = 0, smY = 0;
  let prevStock = -2;
  let smoothS = NaN;

  // Measure resting ratio of .sk-card__media inside #sk-target-slot so zoom pivot locks onto the photo center
  let mediaMetrics = { centerOffsetY: -44, baseW: 230, baseH: 144 };
  function measureTargetMedia() {
    const slotW = targetSlot.offsetWidth || 230;
    const slotH = targetSlot.offsetHeight || 260;
    const mW = targetMediaEl.offsetWidth || slotW;
    const mH = targetMediaEl.offsetHeight || mW * 0.625;
    // Media sits at top of the unit; slot's own center is slotH / 2
    mediaMetrics = {
      centerOffsetY: (mH / 2) - (slotH / 2),
      baseW: mW,
      baseH: mH
    };
  }
  measureTargetMedia();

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

    const s = smoothS;
    const { dive, fold, stock, eject } = evalTimeline(s);

    // Subtle depth parallax on map pins while resting on the map
    smX += (ptrX - smX) * 0.08;
    smY += (ptrY - smY) * 0.08;
    if (!reducedMotion) {
      for (const el of depthEls) {
        const d = Number(el.dataset.depth) * (1 - dive);
        el.style.translate = (smX * d * 18).toFixed(2) + 'px ' + (smY * d * 12).toFixed(2) + 'px';
      }
    }

    // Zoom pivot locked to the center pin card's room photo center
    const targetY = W <= 720 ? 39.5 : TARGET_CARD.y;
    const tx = (TARGET_CARD.x / 100) * W;
    const ty = (targetY / 100) * H + mediaMetrics.centerOffsetY;
    const maxScale = Math.max(1.4, (H * 1.18) / Math.max(80, mediaMetrics.baseH), (W * 1.08) / Math.max(120, mediaMetrics.baseW));
    const scale = expZoom(dive, maxScale);

    // Move photo center smoothly from (tx, ty) to screen center (W/2, H/2)
    const cx = tx + (W / 2 - tx) * dive;
    const cy = ty + (H / 2 - ty) * dive;

    // 1. Exponential zoom on 3D Beirut map + surrounding pin cards
    layerMain.style.transform =
      `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) scale(${scale.toFixed(4)}) translate(${(-tx).toFixed(1)}px,${(-ty).toFixed(1)}px)`;
    layerMain.style.filter = dive > 0.02 ? `blur(${(Math.min(1, dive * 1.55) * 3.4).toFixed(2)}px)` : 'none';
    scrimEl.style.opacity = String(1 - clamp01(dive * 2.2));

    // 2. Center pin card tracks (cx, cy) cleanly and scales around its photo center
    targetSlot.style.left = cx.toFixed(1) + 'px';
    targetSlot.style.top = (cy - mediaMetrics.centerOffsetY).toFixed(1) + 'px';
    targetEl.style.transformOrigin = `50% ${(targetSlot.offsetHeight / 2 + mediaMetrics.centerOffsetY).toFixed(1)}px`;
    targetEl.style.transform = `scale(${scale.toFixed(4)})`;

    // Fade away the white card shell, clip background, body, caret, shadow & teardrop pin cleanly during the dive
    const chromeFade = 1 - clamp01((dive - 0.1) / 0.26);
    targetBodyEl.style.opacity = chromeFade.toFixed(3);
    targetCaretEl.style.opacity = chromeFade.toFixed(3);
    if (targetMarkerEl) targetMarkerEl.style.opacity = chromeFade.toFixed(3);
    targetCardEl.style.backgroundColor = chromeFade > 0.02 ? `rgba(255,255,255,${chromeFade.toFixed(3)})` : 'transparent';
    targetClipEl.style.backgroundColor = chromeFade > 0.02 ? `rgba(255,255,255,${chromeFade.toFixed(3)})` : 'transparent';
    targetClipEl.style.borderRadius = `${(13 * chromeFade).toFixed(1)}px`;
    targetCardEl.style.borderColor = chromeFade > 0.02 ? `rgba(217,221,227,${(0.92 * chromeFade).toFixed(3)})` : 'transparent';
    targetCardEl.style.boxShadow = chromeFade > 0.02
      ? `0 18px 34px -10px rgba(15,23,42,${(0.24 * chromeFade).toFixed(3)})`
      : 'none';
    targetSlot.style.visibility = dive > 0.92 ? 'hidden' : 'visible';

    // 3. Hero headline & glass intro card exit
    const hOut = clamp01(dive * 2.4);
    heroCopy.style.transform = `translate(${(-hOut * 22).toFixed(2)}vw,${(hOut * 26).toFixed(2)}vh) scale(${(1 + hOut * 0.55).toFixed(3)})`;
    heroCopy.style.opacity = String(1 - clamp01(dive * 2.8));
    heroCopy.style.filter = hOut > 0.01 ? `blur(${(hOut * 10).toFixed(1)}px)` : 'none';

    const cOut = clamp01(dive * 3);
    cardWrap.style.opacity = String(1 - cOut);
    cardWrap.style.transform = `translateY(${(cOut * 40).toFixed(1)}px)`;
    cardWrap.style.visibility = dive > 0.34 ? 'hidden' : 'visible';

    if (mapSwitchEl) {
      const swAlpha = 1 - clamp01((dive - 0.05) * 2.4);
      mapSwitchEl.style.opacity = swAlpha.toFixed(3);
      mapSwitchEl.style.pointerEvents = swAlpha > 0.08 ? 'auto' : 'none';
    }

    flashEl.style.opacity = String(Math.max(0, 1 - Math.abs(s - TL.diveTo) / 0.25) * 0.14);

    // 4. Precision handoff from center pin card's room photo -> full-bleed -> iPhone 16 Pro iOS hero
    const shotAlpha = clamp01((fold - 0.86) / 0.14);
    const bleedVisible = dive > 0.78 && shotAlpha < 1;
    bleedEl.style.visibility = bleedVisible ? 'visible' : 'hidden';
    bleedEl.style.opacity = String(clamp01((dive - 0.78) / 0.1) * (1 - shotAlpha));

    const curW = mediaMetrics.baseW * scale;
    const curH = mediaMetrics.baseH * scale;
    const photoP = smoothstep((s - TL.diveTo) / (TL.photoTo - TL.diveTo));

    const shotRect = shotEl.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();

    let bx = cx + (W / 2 - cx) * photoP;
    let by = cy + (H / 2 - cy) * photoP;
    let bw = curW + (W - curW) * photoP;
    let bh = curH + (H - curH) * photoP;

    const targetBx = shotRect.left - stageRect.left + shotRect.width / 2;
    const targetBy = shotRect.top - stageRect.top + shotRect.height / 2;

    bx += (targetBx - bx) * fold;
    by += (targetBy - by) * fold;
    bw += (shotRect.width - bw) * smoothstep(fold * 1.3);
    bh += (shotRect.height - bh) * fold;

    const rTop = (fold * H * (W <= 767 ? 0.036 : 0.046)).toFixed(1);
    bleedEl.style.left = (bx - bw / 2).toFixed(1) + 'px';
    bleedEl.style.top = (by - bh / 2).toFixed(1) + 'px';
    bleedEl.style.width = bw.toFixed(1) + 'px';
    bleedEl.style.height = bh.toFixed(1) + 'px';
    bleedEl.style.transform = 'none';
    bleedEl.style.borderRadius = `${rTop}px ${rTop}px 0px 0px`;

    phoneEl.style.opacity = String(smoothstep((fold - 0.42) / 0.56));
    phoneEl.style.setProperty('--shot', shotAlpha.toFixed(3));
    root.style.setProperty('--fold', fold.toFixed(3));

    if (stock !== prevStock) {
      prevStock = stock;
      applyStock(stock);
    }

    // 5. Eject polaroid into lower night section (kept intact for next customization step)
    const pc1Slot = nightEl.querySelector('.sr-pc1-slot');
    if (pc1Slot) {
      const ej = smoothstep(eject);
      const nr = nightEl.getBoundingClientRect();
      const sr = pc1Slot.getBoundingClientRect();
      const startX = shotRect.left + shotRect.width / 2 - nr.left;
      const startY = shotRect.top + shotRect.height * 0.55 - nr.top;
      const endX = sr.left + sr.width / 2 - nr.left;
      const endY = sr.top + sr.height / 2 - nr.top;
      const startW = shotRect.width * 0.92;
      const endW = sr.width;
      const curW2 = startW + (endW - startW) * ej;

      ejectEl.style.width = curW2.toFixed(1) + 'px';
      ejectEl.style.opacity = eject > 0 ? String(clamp01(eject * 6)) : '0';
      ejectEl.style.transform =
        `translate(${(startX + (endX - startX) * ej - curW2 / 2).toFixed(1)}px,${(startY + (endY - startY) * ej - curW2 * 0.62).toFixed(1)}px) rotate(${(-5 * ej + 4 * Math.sin(Math.PI * ej)).toFixed(2)}deg)`;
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
  window.addEventListener('resize', () => { measureTargetMedia(); schedule(); });
  window.addEventListener('pointermove', e => {
    ptrX = e.clientX / window.innerWidth - 0.5;
    ptrY = e.clientY / window.innerHeight - 0.5;
    schedule();
  }, { passive: true });

  new ResizeObserver(() => { measureTargetMedia(); schedule(); }).observe(stage);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { measureTargetMedia(); schedule(); });
  }
  schedule();
})();
