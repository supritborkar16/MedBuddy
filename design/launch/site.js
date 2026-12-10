// MedBuddy launch site motion. Transforms and opacity only; one rAF loop; nothing runs under reduced motion.
(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('js');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => 1 - Math.pow(1 - t, 3);

  // nav: glass once scrolled, hides going down, returns going up
  const nav = document.querySelector('[data-nav]');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('is-scrolled', y > 20);
    nav.classList.toggle('is-hidden', y > 400 && y > lastY && !nav.contains(document.activeElement));
    lastY = y;
  }, { passive: true });

  // statement: one span per word
  const para = document.querySelector('[data-words]');
  const split = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(t => {
          if (!t) return;
          if (/^\s+$/.test(t)) frag.append(t);
          else { const s = document.createElement('span'); s.className = 'w'; s.textContent = t; frag.append(s); }
        });
        n.replaceWith(frag);
      } else split(n);
    });
  };
  if (para) split(para);
  const words = para ? [...para.querySelectorAll('.w')] : [];

  // footer word: index per letter
  document.querySelectorAll('.word span').forEach((s, i) => s.style.setProperty('--i', i));

  // reveals on headings, cards, rows (a section's parts, not every section fading)
  const revealSel = '.h2, .eyebrow:not(.rise), .pcard, .ticks li, .faq details, .numbers__grid > div, .alarm__h, .alarm__p, .foot__cta .btn';
  const reveals = [...document.querySelectorAll(revealSel)];
  const groups = new Map();
  reveals.forEach(el => {
    el.setAttribute('data-reveal', '');
    const p = el.parentElement; const n = groups.get(p) || 0; groups.set(p, n + 1);
    el.style.setProperty('--rd', n);
  });
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  reveals.forEach(el => still ? el.classList.add('in') : io.observe(el));

  // counters
  const fmt = new Intl.NumberFormat('en-US');
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    cio.unobserve(e.target);
    const el = e.target, to = +el.dataset.count;
    if (still || !to) { el.textContent = fmt.format(to); return; }
    const t0 = performance.now(), dur = 1800;
    const tick = t => { const k = ease(clamp((t - t0) / dur)); el.textContent = fmt.format(Math.round(to * k)); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }), { threshold: .6 });
  document.querySelectorAll('[data-count]').forEach(el => { el.textContent = still ? el.textContent : '0'; cio.observe(el); });

  // how it works: the step in the middle of the screen sets the pinned phone's screen
  const steps = [...document.querySelectorAll('.step')];
  const shots = [...document.querySelectorAll('.how__phone img')];
  const bar = document.querySelector('.how__bar');
  const sio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const i = +e.target.dataset.step;
    steps.forEach((s, j) => s.classList.toggle('is-on', j === i));
    shots.forEach((s, j) => s.classList.toggle('is-on', j === i));
    bar && bar.style.setProperty('--sp', (i + 1) / steps.length);
  }), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach(s => sio.observe(s));
  steps[0] && steps[0].classList.add('is-on');

  if (still) return;

  // hero: a light tilt toward the pointer
  const art = document.querySelector('[data-tilt]');
  if (art && matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', e => {
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      art.style.setProperty('--ry', (x * 10).toFixed(2) + 'deg');
      art.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
    }, { passive: true });
  }

  // scroll-linked parts, eased toward their target each frame so they glide
  const parts = [...document.querySelectorAll('[data-scroll]')].map(el => ({ el, kind: el.dataset.scroll, cur: 0, lit: -1 }));
  const target = (kind, r, vh) => {
    if (kind === 'collide') return clamp(-r.top / (r.height - vh));
    if (kind === 'words') return clamp((vh * .85 - r.top) / (r.height * .7));
    if (kind === 'word') return clamp((vh - r.top) / (r.height + vh * .15));
    return clamp((vh - r.top) / (vh * .9)); // rise
  };
  const frame = () => {
    const vh = innerHeight;
    for (const p of parts) {
      const r = p.el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      const t = target(p.kind, r, vh);
      p.cur += (t - p.cur) * .12;
      if (Math.abs(t - p.cur) < .0005) p.cur = t;
      const v = p.cur;
      if (p.kind === 'collide') {
        const k = ease(clamp(v / .6));
        const bump = clamp(1 - Math.abs(v - .62) / .1);
        p.el.style.setProperty('--p', v.toFixed(4));
        p.el.style.setProperty('--k', k.toFixed(4));
        p.el.style.setProperty('--bump', bump.toFixed(4));
      } else if (p.kind === 'words') {
        const lit = Math.round(v * words.length);
        if (lit !== p.lit) { words.forEach((w, i) => w.classList.toggle('on', i < lit)); p.lit = lit; }
      } else {
        p.el.style.setProperty('--p', ease(v).toFixed(4));
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})();

// alarm section: a synthesised alarm (and a vibration on Android) when it comes into view.
// Browsers allow sound and vibration only after the visitor has tapped, clicked or typed on the page,
// so the button always works and the auto-ring runs once per visit for a visitor who already has.
(() => {
  const sec = document.getElementById('alarm');
  const btn = document.querySelector('[data-alarm-play]');
  if (!sec || !btn) return;
  const label = btn.querySelector('[data-alarm-label]');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RING_MS = 3600, BEEP = [0, .16, .32, .48]; // four quick beeps, then a rest, three times
  let ctx, timer, auto = false, stopped = false;

  const beep = (t, f) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(.07, t + .01);
    g.gain.setValueAtTime(.07, t + .1);
    g.gain.linearRampToValueAtTime(0, t + .12);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .13);
  };
  const stop = () => {
    clearTimeout(timer); timer = 0;
    if (ctx) { ctx.close(); ctx = null; }
    navigator.vibrate && navigator.vibrate(0);
    sec.classList.remove('is-ringing');
    btn.setAttribute('aria-pressed', 'false'); label.textContent = 'Hear the alarm';
  };
  const ring = () => {
    stop();
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const t0 = ctx.currentTime + .05;
    for (let r = 0; r < 3; r++) BEEP.forEach(d => beep(t0 + r * 1.2 + d, 1046));
    navigator.vibrate && navigator.vibrate([120, 40, 120, 40, 120, 40, 120, 680, 120, 40, 120, 40, 120, 40, 120, 680, 120, 40, 120, 40, 120, 40, 120]);
    sec.classList.add('is-ringing');
    btn.setAttribute('aria-pressed', 'true'); label.textContent = 'Stop the alarm';
    timer = setTimeout(stop, RING_MS);
  };
  btn.addEventListener('click', () => { if (timer) { stop(); stopped = true; } else ring(); });

  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) { if (timer) stop(); return; }
    const active = navigator.userActivation ? navigator.userActivation.hasBeenActive : false;
    if (!auto && !stopped && !still && active) { auto = true; ring(); }
  }, { threshold: .5 }).observe(sec);
})();
