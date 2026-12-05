/* Studently Drafting-Ruler Scrollbar & Kinetic Section Rail
   Reverse-engineered from getartcraft.com's 7-system ruler architecture:
   1. 1:1 document-height tick ruler (1% minor, 5% labeled major) + nav-to-bottom drift
   2. Studently Madder playhead needle + 3-digit rolling odometer
   3. Quadratic velocity-reactive tick stretching
   4. 150ms hover-intent full-page minimap zoom + viewport bracket + ghost line + drag scrubber
   5. Per-letter quadratic Bézier arc section-heading flight (bottom queue -> vertical rail -> active top heading -> top pile)
   6. Proximity yield fading tick labels around vertical rail words
   7. Gamma-feathered frosted glass rail backdrop & adaptive contrast pools
   Zero external dependencies; runs only on desktop fine-pointer viewports with motion enabled. */
(() => {
  'use strict';

  const SECTIONS = [
    { id: 'hero',      label: 'STUDENTLY',     isHero: true },
    { id: 'map',       label: 'CAMPUS MAP' },
    { id: 'specs',     label: 'UTILITY SPECS' },
    { id: 'walk-pass', label: 'DISTRICTS' },
    { id: 'landlords', label: 'LANDLORDS' },
    { id: 'tools',     label: 'TUITION TOOL' },
    { id: 'faq',       label: 'FAQ' },
    { id: 'contact',   label: 'EXPLORE' }
  ];

  // Tuned constants (from ArtCraft's rulerLayout / rulerMotion / rulerLook, calibrated for Studently's 72px header)
  const CFG = {
    navH: 72,
    edgePad: 14,
    railW: 60,
    minorPct: 1,
    labelPct: 5,
    thresholdPct: 14,
    headingPx: 24,
    ridingPx: 14,
    queuePx: 11,
    topPad: 22,
    currentGap: 20,
    queueSlot: 17,
    queuePad: 24,
    textPad: 6,
    flipZone: 200,
    detachZone: 240,
    stagger: 0.16,
    arc: 28,
    jumpDur: 1.05,
    snapDelay: 420,
    snapDur: 0.65,
    introDur: 0.85,
    introStagger: 0.008,
    velRadius: 180,
    velMax: 0.65,
    zoomInDelay: 150,
    zoomOutDelay: 150,
    zoomLerp: 10,
    dragLerp: 0.18,
    minorAlpha: 0.38,
    majorAlpha: 0.8,
    labelAlpha: 0.54,
    minorLen: 10,
    majorLen: 20,
    ghostAlpha: 0.95,
    ghostThick: 3,
    queueAlpha: 0.38,
    yieldPad: 24,
    needleFadePct: 2.5,
    bracketAlpha: 0.11,
    mapAlpha: 0.88,
    poolAlpha: 0.95,
    frostSolid: 42,
    frostGamma: 2.2,
    poolPad: 56
  };

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

  function rulerMap(vh) {
    const base = CFG.navH + CFG.edgePad;
    const span = Math.max(1, vh - CFG.navH - 2 * CFG.edgePad);
    return {
      base,
      span,
      drift: p => base - p * (CFG.navH + 2 * CFG.edgePad)
    };
  }

  function makeFrostMask(solidPct, gamma) {
    const stops = [`black ${solidPct.toFixed(0)}%`];
    for (let i = 1; i < 8; i++) {
      const f = i / 8;
      const a = Math.pow(1 - f, gamma);
      const p = solidPct + f * (100 - solidPct);
      stops.push(`rgba(0,0,0,${a.toFixed(3)}) ${p.toFixed(1)}%`);
    }
    stops.push('transparent 100%');
    return `linear-gradient(to left, ${stops.join(', ')})`;
  }

  function makePoolMask(yPos) {
    return `radial-gradient(100% 100% at 100% ${yPos}, black 38%, rgba(0,0,0,0.82) 56%, rgba(0,0,0,0.48) 72%, rgba(0,0,0,0.2) 86%, rgba(0,0,0,0.05) 94%, transparent 97%)`;
  }

  function measureLabels(labels) {
    const probe = document.createElement('div');
    probe.className = 'sr-measure';
    document.body.appendChild(probe);
    const out = {};
    for (const label of labels) {
      probe.textContent = '';
      const spans = label.split('').map(ch => {
        const sp = document.createElement('span');
        sp.textContent = ch;
        probe.appendChild(sp);
        return sp;
      });
      const adv = spans.map(sp => sp.getBoundingClientRect().width / 100);
      const cum = [];
      let total = 0;
      for (const w of adv) {
        cum.push(total);
        total += w;
      }
      out[label] = { adv, cum, total };
    }
    probe.remove();
    return out;
  }

  // Activation gate: desktop fine pointer + wide enough gutter + reduced motion off
  const mqDesktop = window.matchMedia('(pointer: fine) and (hover: hover) and (min-width: 1180px)');
  const mqMotion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  let cleanup = null;

  function syncMode() {
    const active = !isMobileUA && mqDesktop.matches && mqMotion.matches;
    if (active && !cleanup) {
      cleanup = mountRuler();
    } else if (!active && cleanup) {
      cleanup();
      cleanup = null;
    }
  }

  function mountRuler() {
    const html = document.documentElement;
    html.dataset.ruler = 'on';
    html.style.setProperty('--ruler-rail', `${CFG.railW}px`);

    const root = document.createElement('div');
    root.className = 'sr-root';

    // 1. Contrast pools behind top stack & bottom queue
    const poolsWrap = document.createElement('div');
    poolsWrap.className = 'sr-pools';
    poolsWrap.setAttribute('aria-hidden', 'true');

    const topPool = document.createElement('div');
    topPool.className = 'sr-pool sr-pool--top';
    topPool.style.maskImage = makePoolMask('0%');
    topPool.style.webkitMaskImage = makePoolMask('0%');

    const botPool = document.createElement('div');
    botPool.className = 'sr-pool sr-pool--bot';
    botPool.style.maskImage = makePoolMask('100%');
    botPool.style.webkitMaskImage = makePoolMask('100%');

    poolsWrap.append(topPool, botPool);

    // 2. Main 60px right-edge scrollbar rail
    const rail = document.createElement('div');
    rail.className = 'sr-rail';
    rail.setAttribute('role', 'scrollbar');
    rail.setAttribute('aria-controls', 'top');
    rail.setAttribute('aria-orientation', 'vertical');
    rail.setAttribute('aria-valuemin', '0');
    rail.setAttribute('aria-valuemax', '100');
    rail.setAttribute('aria-valuenow', '0');
    rail.setAttribute('aria-label', 'Page scroll position and campus section ruler');
    rail.style.width = `${CFG.railW}px`;

    const frost = document.createElement('div');
    frost.className = 'sr-frost';
    frost.setAttribute('aria-hidden', 'true');
    const fMask = makeFrostMask(CFG.frostSolid, CFG.frostGamma);
    frost.style.maskImage = fMask;
    frost.style.webkitMaskImage = fMask;

    const track = document.createElement('div');
    track.className = 'sr-track';
    track.setAttribute('aria-hidden', 'true');

    // Viewport bracket (visible in hover-zoom minimap)
    const bracket = document.createElement('div');
    bracket.className = 'sr-bracket';
    bracket.setAttribute('aria-hidden', 'true');
    bracket.innerHTML = `<div class="sr-bracket__fill" style="opacity:${CFG.bracketAlpha}"></div><span class="sr-bracket__edge sr-bracket__edge--t"></span><span class="sr-bracket__edge sr-bracket__edge--b"></span>`;

    // Accent playhead needle + 3-digit rolling odometer
    const needle = document.createElement('div');
    needle.className = 'sr-needle';
    needle.setAttribute('aria-hidden', 'true');

    const needleBar = document.createElement('span');
    needleBar.className = 'sr-needle__bar';

    const readout = document.createElement('span');
    readout.className = 'sr-readout';
    const digitsWrap = document.createElement('span');
    digitsWrap.className = 'ruler-digits';

    const digitCols = [0, 1, 2].map(() => {
      const col = document.createElement('span');
      col.className = 'ruler-digit-col';
      for (let d = 0; d <= 9; d++) {
        const sp = document.createElement('span');
        sp.textContent = String(d);
        col.appendChild(sp);
      }
      digitsWrap.appendChild(col);
      return col;
    });
    const pctMark = document.createElement('span');
    pctMark.className = 'sr-readout__pct';
    pctMark.textContent = '%';
    readout.append(digitsWrap, pctMark);
    needle.append(needleBar, readout);

    rail.append(frost, track, bracket, needle);

    // 3. Hover ghost line
    const ghost = document.createElement('div');
    ghost.className = 'sr-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.width = `${CFG.railW}px`;
    const ghostBar = document.createElement('div');
    ghostBar.className = 'sr-ghost__bar';
    ghostBar.style.height = `${CFG.ghostThick}px`;
    ghostBar.style.top = `${-CFG.ghostThick / 2}px`;
    ghost.appendChild(ghostBar);

    // 4. Floating per-letter section heading overlay
    const labelsLayer = document.createElement('div');
    labelsLayer.className = 'sr-labels';

    root.append(poolsWrap, rail, ghost, labelsLayer);
    document.body.appendChild(root);

    // State
    const geom = { docH: 0, vh: 0, vw: 0 };
    let sections = [];
    let metrics = null;
    let ticks = [];
    let tickRows = [];
    let tickBars = [];
    let tickNums = [];
    let secNodes = [];
    let hoverSmooth = new Float32Array(0);
    let flashUntil = new Float32Array(0);
    let hoveredIdx = -1;

    const zoom = { target: 0, p: 0, dragging: false, intent: false, timer: 0, wrote: false };
    const state = {
      lastY: window.scrollY,
      vel: 0,
      prevPct: -1,
      prevDigits: [-1, -1, -1],
      readoutAbove: false,
      ghostActive: false,
      ghostY: 0,
      dragStartY: 0,
      dragMoved: 0,
      dragTargetY: window.scrollY,
      snapSince: null,
      snapping: false,
      armed: true,
      jumping: false,
      introStart: performance.now(),
      introDone: false
    };

    // Custom smooth-scroll animation (cancels cleanly on user wheel/touch/key)
    let scrollAnim = null;
    function cancelScrollAnim() {
      scrollAnim = null;
      state.jumping = false;
      state.snapping = false;
    }
    function smoothScrollTo(targetY, durationSec, easingFn, onDone) {
      const startY = window.scrollY;
      const maxScroll = Math.max(1, geom.docH - geom.vh);
      const endY = Math.max(0, Math.min(maxScroll, targetY));
      if (Math.abs(endY - startY) < 1 || durationSec <= 0.02) {
        window.scrollTo(0, endY);
        onDone && onDone();
        return;
      }
      scrollAnim = {
        startY,
        endY,
        startT: performance.now(),
        durMs: durationSec * 1000,
        ease: easingFn || easeOutExpo,
        onDone
      };
    }

    function buildTicks() {
      track.textContent = '';
      ticks = [];
      tickRows = [];
      tickBars = [];
      tickNums = [];
      if (!geom.docH) return;
      track.style.height = `${geom.docH}px`;

      const frag = document.createDocumentFragment();
      for (let pct = 0; pct <= 100 + 1e-6; pct += CFG.minorPct) {
        const p = Math.round(pct * 100) / 100;
        const major = Math.abs(p % CFG.labelPct) < 1e-6;
        const alpha = major ? CFG.majorAlpha : CFG.minorAlpha;
        const docY = (p / 100) * geom.docH;

        const row = document.createElement('div');
        row.className = 'sr-tick-row';
        row.style.top = `${docY}px`;

        const bar = document.createElement('span');
        bar.className = 'sr-tick-bar';
        bar.style.width = `${major ? CFG.majorLen : CFG.minorLen}px`;
        bar.style.opacity = state.introDone ? String(alpha) : '0';
        bar.style.transform = state.introDone ? 'scaleX(1)' : 'scaleX(0)';
        row.appendChild(bar);

        let num = null;
        if (major) {
          num = document.createElement('span');
          num.className = 'sr-tick-num';
          num.style.right = `${CFG.majorLen + 5}px`;
          num.style.opacity = String(CFG.labelAlpha);
          num.textContent = String(Math.round(p));
          row.appendChild(num);
        }

        frag.appendChild(row);
        ticks.push({ pct: p, docY, major, alpha });
        tickRows.push(row);
        tickBars.push(bar);
        tickNums.push(num);
      }
      track.appendChild(frag);
    }

    function buildSectionsDOM() {
      labelsLayer.textContent = '';
      secNodes = [];
      hoverSmooth = new Float32Array(sections.length);
      flashUntil = new Float32Array(sections.length);

      const frag = document.createDocumentFragment();
      sections.forEach((sec, idx) => {
        const hit = document.createElement('a');
        hit.href = `#${sec.id}`;
        hit.className = 'sr-hit';
        hit.setAttribute('aria-label', `Jump to ${sec.label}`);
        hit.addEventListener('click', ev => {
          ev.preventDefault();
          ev.stopPropagation();
          flashUntil[idx] = performance.now() + 350;
          state.armed = false;
          state.jumping = true;
          const el = document.getElementById(sec.id);
          const target = sec.isHero ? 0 : el ? el.getBoundingClientRect().top + window.scrollY : sec.anchor;
          const dist = Math.abs(target - window.scrollY);
          const dur = CFG.jumpDur * (0.4 + 0.6 * Math.min(1, dist / (2.5 * Math.max(1, geom.vh))));
          smoothScrollTo(target, dur, easeOutExpo, () => { state.jumping = false; });
        });
        hit.addEventListener('pointerenter', () => { hoveredIdx = idx; });
        hit.addEventListener('pointerleave', () => { if (hoveredIdx === idx) hoveredIdx = -1; });
        frag.appendChild(hit);

        const letters = sec.label.split('').map(ch => {
          const sp = document.createElement('span');
          sp.className = 'sr-letter';
          sp.setAttribute('aria-hidden', 'true');
          sp.style.fontSize = `${CFG.headingPx}px`;
          sp.textContent = ch;
          frag.appendChild(sp);
          return sp;
        });

        secNodes.push({ hit, letters });
      });
      labelsLayer.appendChild(frag);
    }

    function measureGeometry() {
      const next = {
        docH: document.documentElement.scrollHeight,
        vh: window.innerHeight,
        vw: window.innerWidth
      };
      const changed = next.docH !== geom.docH || next.vh !== geom.vh || next.vw !== geom.vw;
      geom.docH = next.docH;
      geom.vh = next.vh;
      geom.vw = next.vw;

      const list = [];
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        list.push({
          id: s.id,
          label: s.label,
          isHero: !!s.isHero,
          anchor: r.top + window.scrollY,
          bottom: r.bottom + window.scrollY
        });
      }
      const sameList = list.length === sections.length && list.every((s, i) => s.id === sections[i].id);
      sections = list;
      if (!sameList) {
        buildSectionsDOM();
      }
      if (changed) {
        buildTicks();
        updatePoolSizes();
      }
    }

    function updatePoolSizes() {
      if (!metrics || !sections.length) return;
      let maxW = 190;
      for (const s of sections) {
        const m = metrics[s.label];
        if (m) maxW = Math.max(maxW, m.total * CFG.headingPx);
      }
      const poolW = Math.round(maxW + CFG.railW + CFG.textPad + CFG.poolPad);
      const topH = Math.round(CFG.navH + CFG.topPad + Math.max(0, sections.length - 1) * CFG.queueSlot + CFG.currentGap + CFG.headingPx + CFG.poolPad);
      const botH = Math.round(CFG.queuePad + sections.length * CFG.queueSlot + CFG.poolPad);
      topPool.style.width = `${poolW}px`;
      topPool.style.height = `${topH}px`;
      botPool.style.width = `${poolW}px`;
      botPool.style.height = `${botH}px`;
    }

    function refreshMetrics() {
      metrics = measureLabels(SECTIONS.map(s => s.label));
      updatePoolSizes();
    }

    // Hover-intent zoom + click jump + drag scrub
    let lastZoomWant = false;
    function scheduleZoom(want) {
      if (want === lastZoomWant && (zoom.intent === want || zoom.timer)) return;
      lastZoomWant = want;
      window.clearTimeout(zoom.timer);
      zoom.timer = window.setTimeout(() => {
        zoom.timer = 0;
        zoom.intent = want;
      }, want ? CFG.zoomInDelay : CFG.zoomOutDelay);
    }

    function endDrag(ev) {
      if (!zoom.dragging) return;
      zoom.dragging = false;
      const r = rail.getBoundingClientRect();
      const inside = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      if (!inside) {
        state.ghostActive = false;
        scheduleZoom(false);
      }
    }

    rail.addEventListener('pointerenter', () => scheduleZoom(true));
    rail.addEventListener('pointerleave', () => {
      state.ghostActive = false;
      if (!zoom.dragging) scheduleZoom(false);
    });
    const onGlobalPointerMove = ev => {
      if (!geom.vw || !geom.vh) return;
      const onRail = ev.clientX >= geom.vw - CFG.railW && ev.clientY >= CFG.navH;
      if (onRail) {
        scheduleZoom(true);
        const m = rulerMap(geom.vh);
        const y = Math.max(m.base, Math.min(m.base + m.span, ev.clientY));
        state.ghostActive = true;
        state.ghostY = y;
      } else if (!zoom.dragging) {
        if (state.ghostActive) state.ghostActive = false;
        scheduleZoom(false);
      }
    };
    window.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
    rail.addEventListener('pointermove', ev => {
      const m = rulerMap(geom.vh);
      const y = Math.max(m.base, Math.min(m.base + m.span, ev.clientY));
      const frac = clamp01((y - m.base) / m.span);
      state.ghostActive = true;
      state.ghostY = y;
      if (zoom.dragging) {
        state.dragMoved = Math.max(state.dragMoved, Math.abs(ev.clientY - state.dragStartY));
        state.dragTargetY = frac * Math.max(1, geom.docH - geom.vh);
      }
    });
    rail.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      cancelScrollAnim();
      state.dragStartY = ev.clientY;
      state.dragMoved = 0;
      const m = rulerMap(geom.vh);
      const y = Math.max(m.base, Math.min(m.base + m.span, ev.clientY));
      state.dragTargetY = clamp01((y - m.base) / m.span) * Math.max(1, geom.docH - geom.vh);
      zoom.dragging = true;
      state.armed = true;
      try { rail.setPointerCapture(ev.pointerId); } catch {}
    });
    rail.addEventListener('pointerup', endDrag);
    rail.addEventListener('pointercancel', endDrag);
    rail.addEventListener('click', ev => {
      if (state.dragMoved > 4) return;
      const m = rulerMap(geom.vh);
      const targetY = clamp01((ev.clientY - m.base) / m.span) * Math.max(1, geom.docH - geom.vh);
      const dist = Math.abs(targetY - window.scrollY);
      const dur = CFG.jumpDur * (0.4 + 0.6 * Math.min(1, dist / (2.5 * Math.max(1, geom.vh))));
      state.armed = false;
      state.jumping = true;
      smoothScrollTo(targetY, dur, easeOutExpo, () => { state.jumping = false; });
      ghostBar.animate([{ opacity: 1 }, { opacity: CFG.ghostAlpha }], { duration: 420, easing: 'ease-out' });
    });

    const onUserInput = () => {
      state.armed = true;
      if (scrollAnim) cancelScrollAnim();
    };
    window.addEventListener('wheel', onUserInput, { passive: true });
    window.addEventListener('touchmove', onUserInput, { passive: true });
    window.addEventListener('keydown', onUserInput);

    // Geometry observers
    measureGeometry();
    const ro = new ResizeObserver(() => measureGeometry());
    ro.observe(document.body);
    window.addEventListener('resize', measureGeometry);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { refreshMetrics(); measureGeometry(); }).catch(refreshMetrics);
    } else {
      refreshMetrics();
    }

    // Core 60fps animation tick (ArtCraft physics + Bézier arc flight)
    let rafId = 0;
    let lastT = performance.now();
    const occupancySpans = [];

    function frame(now) {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min((now - lastT) / 1000, 0.1) || 0.016;
      lastT = now;

      // Drive smooth jump or drag scrubber
      if (zoom.dragging) {
        const cur = window.scrollY;
        const alpha = 1 - Math.pow(1 - CFG.dragLerp, dt * 60);
        const next = cur + (state.dragTargetY - cur) * alpha;
        if (Math.abs(state.dragTargetY - cur) > 0.4) window.scrollTo(0, next);
      } else if (scrollAnim) {
        const p = clamp01((now - scrollAnim.startT) / scrollAnim.durMs);
        const eased = scrollAnim.ease(p);
        window.scrollTo(0, scrollAnim.startY + (scrollAnim.endY - scrollAnim.startY) * eased);
        if (p >= 1) {
          const cb = scrollAnim.onDone;
          scrollAnim = null;
          cb && cb();
        }
      }

      const { docH, vh, vw } = geom;
      if (!vh || !docH) return;

      const sy = window.scrollY;
      const maxS = Math.max(1, docH - vh);
      const prog = clamp01(sy / maxS);
      const instVel = (sy - state.lastY) / dt;
      state.lastY = sy;
      state.vel += (instVel - state.vel) * (1 - Math.exp(-6 * dt));

      const map = rulerMap(vh);
      const drift = map.drift(prog);

      // 1. Scroll 1:1 tick ruler track
      track.style.transform = `translate3d(0, ${(-sy + drift).toFixed(2)}px, 0)`;

      // 2. Playhead needle + 3-digit odometer
      const needleY = map.base + prog * map.span;
      const needleAlpha = clamp01(prog / Math.max(0.001, CFG.needleFadePct / 100));
      needle.style.transform = `translate3d(0, ${needleY.toFixed(2)}px, 0)`;
      needle.style.opacity = needleAlpha.toFixed(3);

      const flipAbove = needleY > vh - 26;
      if (flipAbove !== state.readoutAbove) {
        state.readoutAbove = flipAbove;
        readout.style.top = flipAbove ? '-15px' : '5px';
      }

      const pctInt = Math.round(prog * 100);
      if (pctInt !== state.prevPct) {
        state.prevPct = pctInt;
        rail.setAttribute('aria-valuenow', String(pctInt));
        const str = String(pctInt).padStart(3, '0');
        for (let i = 0; i < 3; i++) {
          const d = str.charCodeAt(i) - 48;
          if (d !== state.prevDigits[i]) {
            state.prevDigits[i] = d;
            digitCols[i].style.transform = `translateY(${-d}em)`;
          }
        }
      }

      // 3. Hover-intent full-page minimap zoom damping
      zoom.target = (zoom.intent || zoom.dragging) ? 1 : 0;
      zoom.p += (zoom.target - zoom.p) * (1 - Math.exp(-CFG.zoomLerp * dt));
      if (zoom.target === 0 && zoom.p < 0.0005) zoom.p = 0;
      if (zoom.target === 1 && zoom.p > 0.9995) zoom.p = 1;
      const zp = zoom.p;

      // Viewport bracket
      bracket.style.transform = `translate3d(0, ${(map.base + (sy / docH) * map.span).toFixed(2)}px, 0)`;
      bracket.style.height = `${((vh / docH) * map.span).toFixed(2)}px`;
      bracket.style.opacity = zp.toFixed(3);

      // Ghost preview bar
      if (state.ghostActive) {
        ghost.style.transform = `translate3d(0, ${state.ghostY.toFixed(2)}px, 0)`;
        ghost.style.opacity = (CFG.ghostAlpha * (0.25 + 0.75 * zp)).toFixed(3);
      } else {
        ghost.style.opacity = '0';
      }

      // 4. Per-letter Bézier section heading animation + occupancy tracking
      occupancySpans.length = 0;
      if (metrics && sections.length) {
        const thresholdY = (CFG.thresholdPct / 100) * vh;
        const topBaseY = CFG.navH + CFG.topPad;
        const queueBaseY = vh - CFG.queuePad;
        const D = CFG.headingPx;
        const rideScale = CFG.ridingPx / D;
        const queueScale = CFG.queuePx / D;
        const railCenterX = vw - CFG.railW / 2;
        const H = easeInOutCubic(zp);

        const secStates = sections.map((sec, i) => {
          const m = metrics[sec.label];
          const rideLen = (m ? m.total : 0) * D * rideScale;
          const vY = sec.anchor - sy + drift;
          let flipP = 0;
          let detachP = 0;
          let scrollFlip = null;

          if (i === 0) {
            // Hero heading fades gently into top slot once scrolling begins (stays calm at scrollY=0)
            flipP = clamp01(sy / 140);
            detachP = 1;
          } else {
            flipP = clamp01((thresholdY + CFG.flipZone - vY) / CFG.flipZone);
            if (sec.anchor - maxS > thresholdY) {
              const start = Math.min(sec.bottom - vh, maxS - 24);
              const span = Math.max(24, maxS - start);
              flipP = Math.max(flipP, clamp01((sy - start) / span));
              scrollFlip = { start, end: maxS };
            }
          }
          return { v: vY, rideLen, flipP, scrollFlip, detachP, yq: queueBaseY };
        });

        let queueIdx = 0;
        for (let i = sections.length - 1; i >= 1; i--) {
          const st = secStates[i];
          st.yq = queueBaseY - CFG.queueSlot * queueIdx;
          st.detachP = clamp01((st.yq + CFG.detachZone - (st.v + st.rideLen)) / CFG.detachZone);
          queueIdx += 1 - st.detachP;
        }

        let flippedCount = 0;
        let flippingSum = 0;
        let topPoolOp = 0;
        let botPoolOp = 0;
        for (let i = 0; i < secStates.length; i++) {
          const st = secStates[i];
          if (st.flipP >= 1) flippedCount++;
          else if (st.flipP > 0) flippingSum += st.flipP;
          if (st.flipP > topPoolOp) topPoolOp = st.flipP;
          if (i > 0) {
            const qVis = 1 - st.detachP;
            if (qVis > botPoolOp) botPoolOp = qVis;
          }
        }
        // Keep contrast pools invisible on initial hero load until scroll begins or zoom opens
        const topVis = Math.max(topPoolOp, zp * 0.7);
        const botVis = Math.max(botPoolOp * clamp01(prog / 0.02 + zp), 0);
        topPool.style.opacity = (CFG.poolAlpha * topVis).toFixed(3);
        botPool.style.opacity = (CFG.poolAlpha * botVis).toFixed(3);

        const horizPos = (m, ci, y, scale, alpha) => {
          const cx = (m.cum[ci] + m.adv[ci] / 2) * D * scale;
          const xFromRight = CFG.railW + CFG.textPad + (m.total * D * scale - cx);
          return { x: vw - xFromRight, y, rot: 0, scale, alpha };
        };
        const ridePos = (m, ci, topY) => ({
          x: railCenterX,
          y: topY + (m.total - m.cum[ci] - m.adv[ci] / 2) * D * rideScale,
          rot: -90,
          scale: rideScale,
          alpha: CFG.queueAlpha
        });

        const showQueueAtRest = clamp01(prog / 0.015 + zp);

        for (let i = 0; i < sections.length; i++) {
          const sec = sections[i];
          const m = metrics[sec.label];
          const node = secNodes[i];
          if (!m || !node) continue;

          const st = secStates[i];
          const N = m.adv.length;
          let t = 1;
          let rev = false;
          let fromFn, toFn;

          if (i === 0) {
            const compress = flippedCount > 1 ? 1 : flippingSum;
            const yTop = topBaseY + CFG.currentGap * (1 - compress);
            const sc = 1 - (1 - queueScale) * compress;
            const al = (1 - (1 - CFG.queueAlpha) * compress) * Math.max(st.flipP, zp);
            fromFn = toFn = ci => horizPos(m, ci, yTop, sc, al);
          } else if (st.flipP > 0) {
            t = st.flipP;
            rev = true;
            fromFn = ci => ridePos(m, ci, st.v);
            if (st.flipP >= 1) {
              const compress = i === flippedCount - 1 ? flippingSum : 1;
              const yTop = topBaseY + i * CFG.queueSlot + CFG.currentGap * (1 - compress);
              const sc = 1 - (1 - queueScale) * compress;
              const al = 1 - (1 - CFG.queueAlpha) * compress;
              toFn = ci => horizPos(m, ci, yTop, sc, al);
            } else {
              toFn = ci => horizPos(m, ci, topBaseY + i * CFG.queueSlot + CFG.currentGap, 1, 1);
            }
          } else if (st.detachP < 1) {
            t = st.detachP;
            rev = true;
            const startRideY = st.yq - st.rideLen;
            fromFn = ci => horizPos(m, ci, st.yq, queueScale, CFG.queueAlpha * showQueueAtRest);
            toFn = ci => ridePos(m, ci, startRideY);
          } else {
            t = 1;
            fromFn = toFn = ci => ridePos(m, ci, st.v);
          }

          const totalSpan = 1 + (N - 1) * CFG.stagger;
          const mapY = map.base + (sec.isHero ? 0 : sec.anchor / docH) * map.span;
          const hov = (hoverSmooth[i] += ((hoveredIdx === i ? 1 : 0) - hoverSmooth[i]) * (1 - Math.exp(-dt / 0.08)));
          const flash = clamp01((flashUntil[i] - now) / 350);

          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxAlpha = 0;

          for (let ci = 0; ci < N; ci++) {
            const el = node.letters[ci];
            if (!el) continue;
            const order = rev ? N - 1 - ci : ci;
            const lp = clamp01(t * totalSpan - order * CFG.stagger);
            const e = easeInOutCubic(lp);

            const A = fromFn(ci);
            const B = toFn(ci);
            // Quadratic Bézier bowing inward (-arc on right edge)
            const ctrlX = (A.x + B.x) / 2 - CFG.arc;
            const ctrlY = (A.y + B.y) / 2;
            const inv = 1 - e;

            let x = inv * inv * A.x + 2 * inv * e * ctrlX + e * e * B.x;
            let y = inv * inv * A.y + 2 * inv * e * ctrlY + e * e * B.y;
            let rot = A.rot + (B.rot - A.rot) * e;
            let sc = A.scale + (B.scale - A.scale) * e;
            let al = A.alpha + (B.alpha - A.alpha) * e;

            // Morph into full-page minimap table-of-contents when zoomed
            if (H > 0) {
              const Z = horizPos(m, ci, mapY, queueScale, CFG.mapAlpha);
              x += (Z.x - x) * H;
              y += (Z.y - y) * H;
              rot *= (1 - H);
              sc += (Z.scale - sc) * H;
              al += (Z.alpha - al) * H;
            }

            el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate(-50%, -50%) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;

            const visAlpha = clamp01(al + (1 - al) * hov * (al > 0.02 ? 1 : 0));
            el.style.opacity = visAlpha < 0.01 ? '0' : '1';
            if (visAlpha >= 0.01) {
              const baseCol = visAlpha >= 0.99
                ? 'var(--ruler-ink)'
                : `color-mix(in srgb, var(--ruler-ink) ${(100 * visAlpha).toFixed(1)}%, var(--ruler-bg))`;
              el.style.color = flash > 0.01
                ? `color-mix(in srgb, var(--sk-red) ${(85 * flash).toFixed(0)}%, ${baseCol})`
                : (hov > 0.05 && visAlpha > 0.05)
                  ? `color-mix(in srgb, var(--sk-red) ${(75 * hov).toFixed(0)}%, ${baseCol})`
                  : baseCol;
            }
            if (al > maxAlpha) maxAlpha = al;

            const halfW = (m.adv[ci] * D * sc) / 2 + 2;
            const halfH = (D * sc) / 2 + 2;
            const vert = Math.abs(rot) > 45;
            const rx = vert ? halfH : halfW;
            const ry = vert ? halfW : halfH;
            if (x - rx < minX) minX = x - rx;
            if (x + rx > maxX) maxX = x + rx;
            if (y - ry < minY) minY = y - ry;
            if (y + ry > maxY) maxY = y + ry;
          }

          const ridingStrength = i === 0 ? 0 : st.detachP * (1 - st.flipP);
          if (ridingStrength > 0.02) {
            occupancySpans.push({ top: st.v, bottom: st.v + st.rideLen, k: ridingStrength });
          }

          if (node.hit && Number.isFinite(minX)) {
            const boxH = Math.max(24, maxY - minY + 8);
            const midY = (minY + maxY) / 2;
            node.hit.style.left = `${(minX - 4).toFixed(1)}px`;
            node.hit.style.top = `${(midY - boxH / 2).toFixed(1)}px`;
            node.hit.style.width = `${Math.max(24, maxX - minX + 8).toFixed(1)}px`;
            node.hit.style.height = `${boxH.toFixed(1)}px`;
            node.hit.style.pointerEvents = maxAlpha > 0.05 ? 'auto' : 'none';
          }
        }

        // Auto-resolve half-done section flips if scroll settles mid-arc
        const halfIdx = secStates.findIndex((st, idx) => idx > 0 && st.flipP > 0.04 && st.flipP < 0.96);
        if (state.snapping) {
          if (halfIdx < 0) state.snapping = false;
        } else if (halfIdx >= 0 && state.armed && !state.jumping && Math.abs(state.vel) < 28 && !zoom.dragging && zp < 0.25) {
          if (state.snapSince === null) state.snapSince = now;
          else if (now - state.snapSince > CFG.snapDelay) {
            const st = secStates[halfIdx];
            const sec = sections[halfIdx];
            let targetY;
            if (st.scrollFlip) {
              targetY = st.flipP >= 0.5 ? st.scrollFlip.end + 4 : st.scrollFlip.start - 4;
            } else {
              const aimV = st.flipP >= 0.5 ? thresholdY - 4 : thresholdY + CFG.flipZone + 4;
              targetY = sec.anchor + drift - aimV;
            }
            state.snapping = true;
            state.armed = false;
            state.snapSince = null;
            smoothScrollTo(targetY, CFG.snapDur, easeInOutCubic, () => { state.snapping = false; });
          }
        } else {
          state.snapSince = null;
        }
      }

      // 5. Intro cascade OR Velocity-reactive ticks + zoom compression + proximity yield
      if (ticks.length) {
        if (!state.introDone) {
          const elapsed = (now - state.introStart) / 1000;
          let allDone = true;
          for (let i = 0; i < ticks.length; i++) {
            const tStart = i * CFG.introStagger;
            const p = clamp01((elapsed - tStart) / CFG.introDur);
            if (p < 1) allDone = false;
            const e = easeOutCubic(p);
            tickBars[i].style.transform = `scaleX(${e.toFixed(4)})`;
            tickBars[i].style.opacity = (ticks[i].alpha * e).toFixed(3);
          }
          if (allDone) state.introDone = true;
        } else {
          const needleDocY = prog * docH;
          const vNorm = clamp01(Math.abs(state.vel) / 3000);
          const doZoom = zp > 0 || zoom.wrote;

          for (let i = 0; i < ticks.length; i++) {
            const tk = ticks[i];
            const docScreenY = tk.docY - sy + drift;
            const mapScreenY = map.base + (tk.pct / 100) * map.span;

            if (doZoom) {
              tickRows[i].style.transform = zp > 0
                ? `translate3d(0, ${(zp * (mapScreenY - docScreenY)).toFixed(2)}px, 0)`
                : '';
            }

            const num = tickNums[i];
            if (num) {
              const curY = docScreenY + zp * (mapScreenY - docScreenY);
              let yieldMul = 1;
              if (CFG.yieldPad > 0 && zp < 1) {
                for (let k = 0; k < occupancySpans.length; k++) {
                  const sp = occupancySpans[k];
                  const dist = curY < sp.top ? sp.top - curY : curY > sp.bottom ? curY - sp.bottom : 0;
                  if (dist < CFG.yieldPad) {
                    const yv = 1 - sp.k * (1 - dist / CFG.yieldPad);
                    if (yv < yieldMul) yieldMul = yv;
                  }
                }
              }
              // Also yield cleanly around the live playhead odometer readout
              const needleDist = Math.abs(curY - needleY);
              const needleYield = needleAlpha > 0.05 && needleDist < 18 ? clamp01((needleDist - 6) / 12) : 1;
              num.style.opacity = (CFG.labelAlpha * (1 - (1 - yieldMul) * (1 - zp)) * needleYield).toFixed(3);
            }

            const bar = tickBars[i];
            const dDoc = Math.abs(tk.docY - needleDocY);
            if (dDoc < CFG.velRadius && CFG.velRadius > 0 && vNorm > 0.005) {
              const fall = 1 - dDoc / CFG.velRadius;
              const boost = vNorm * fall * fall;
              bar.style.transform = `scaleX(${(1 + CFG.velMax * boost).toFixed(3)})`;
              bar.style.opacity = Math.min(1, tk.alpha + 0.6 * boost).toFixed(3);
              bar.style.backgroundColor = boost > 0.12
                ? `color-mix(in srgb, var(--sk-red) ${(85 * Math.min(1, boost * 1.4)).toFixed(0)}%, var(--ruler-ink))`
                : '';
            } else {
              bar.style.transform = 'scaleX(1)';
              bar.style.opacity = String(tk.alpha);
              if (bar.style.backgroundColor) bar.style.backgroundColor = '';
            }
          }
          zoom.wrote = zp > 0;
        }
      }
    }

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(zoom.timer);
      ro.disconnect();
      window.removeEventListener('resize', measureGeometry);
      window.removeEventListener('wheel', onUserInput);
      window.removeEventListener('touchmove', onUserInput);
      window.removeEventListener('keydown', onUserInput);
      window.removeEventListener('pointermove', onGlobalPointerMove);
      root.remove();
      delete html.dataset.ruler;
      html.style.removeProperty('--ruler-rail');
    };
  }

  syncMode();
  mqDesktop.addEventListener('change', syncMode);
  mqMotion.addEventListener('change', syncMode);
})();
