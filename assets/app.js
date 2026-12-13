// MyPublications: Cover Flow fan with momentum scrolling, scrubber, summary card and a zoom into the article. No network, no storage.
'use strict';
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const wrap = $('.wrap'), stage = $('#stage'), covers = $$('.cover'), papers = $$('.paper'), dots = $$('.dot');
  const pos = $('#pos'), prev = $('#prev'), next = $('#next');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const N = covers.length, LAST = N - 1;
  const ZOOM_MS = 620;                   // keep in sync with the .62s zoom transition and the white veil timing in style.css
  const TAU = 325;                       // ms: coasting velocity decays as exp(-t / TAU)
  const VMIN = .003;                     // papers/ms: below this the fan stops coasting and settles
  const VMAX = .06;
  const W = .012;                        // 1/ms: stiffness of the critically damped settle / bounce-back spring
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const step = () => covers[0].offsetWidth * .45;   // pixels of drag per paper
  const stretch = o => .55 * o / (1 + .55 * o / .7);  // rubber band: resists, never beyond .7 paper
  const rubber = x => x < 0 ? -stretch(-x) : x > LAST ? LAST + stretch(x - LAST) : x;

  let at = 0;                            // continuous position: 0 = newest paper, LAST = oldest
  let k = 0;                             // settled paper
  let lit = -1;                          // paper shown in the dots and the status line
  let raf = 0, suppress = false, pending = 0, wheelTimer = 0;

  function layout(p) {
    const w = covers[0].getBoundingClientRect().width, near = w * .6, far = w * .2;
    covers.forEach((c, i) => {
      const d = i - p, a = Math.abs(d), s = Math.sign(d), m = Math.min(a, 1);
      const x = s * (m * near + Math.max(a - 1, 0) * far);
      const rot = -s * m * 50, z = -m * w * .55 - Math.max(a - 1, 0) * 24;
      c.style.transform = 'translate3d(' + x + 'px,0,' + z + 'px) rotateY(' + rot + 'deg)';
      c.style.zIndex = String(100 - Math.round(a * 10));
      c.style.opacity = a > 4.5 ? '0' : '1';
      c.style.visibility = a > 5 ? 'hidden' : 'visible';
      c.classList.toggle('side', a > .5);
      c.tabIndex = i === clamp(Math.round(p), 0, LAST) ? 0 : -1;
    });
  }
  function paint(i) {                    // dots, status line and chevrons follow the nearest paper, live
    if (i === lit) return; lit = i;
    const c = covers[i];
    dots.forEach((d, n) => { d.classList.toggle('on', n === i); d.setAttribute('aria-current', n === i ? 'true' : 'false'); });
    pos.textContent = c.dataset.year + ' · ' + (i + 1) + ' of ' + N + (c.dataset.role ? ' · ★ ' + c.dataset.role : '');
    prev.disabled = i === 0; next.disabled = i === LAST;
  }
  const live = () => paint(clamp(Math.round(at), 0, LAST));
  const stopGlide = () => { cancelAnimationFrame(raf); raf = 0; clearTimeout(wheelTimer); };

  // settle on paper i: summary card, #<id> hash (Back from the article returns here) and CSS transitions for discrete moves
  function select(i, o = {}) {
    stopGlide();
    k = clamp(i, 0, LAST); at = k;
    if (o.instant) stage.classList.add('drag'); else stage.classList.remove('drag');
    layout(k); paint(k);
    papers.forEach((p, n) => { p.hidden = n !== k; });
    if (!o.keepHash) history.replaceState(null, '', '#' + papers[k].dataset.id);
    if (o.instant) { stage.offsetWidth; stage.classList.remove('drag'); }
  }
  const go = d => select(Math.round(at) + d);
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  dots.forEach((d, n) => d.addEventListener('click', () => select(n)));

  // momentum: coast with exponential velocity decay (v *= exp(-dt / TAU)), then settle on the nearest paper with a critically damped
  // spring; past either end the same spring pulls the fan back (rubber band). v in papers/ms, target = forced resting paper or null.
  function glide(v, target = null) {
    stopGlide();
    if (reduce.matches) { select(target == null ? Math.round(at) : target); return; }
    stage.classList.add('drag');         // no CSS transitions while the frames are driven here
    let last = performance.now(), tgt = target;
    const spring = (b, h) => { v += (-W * W * (at - b) - 2 * W * v) * h; at += v * h; };
    const frame = now => {
      let rem = clamp(now - last, 0, 50); last = now;
      while (rem > 0) {
        const h = Math.min(rem, 8); rem -= h;
        if (at < 0 || at > LAST) { tgt = at < 0 ? 0 : LAST; spring(tgt, h); }
        else if (tgt == null && Math.abs(v) > VMIN) { at += v * h; v *= Math.exp(-h / TAU); }
        else { if (tgt == null) tgt = clamp(Math.round(at), 0, LAST); spring(tgt, h); }
        at = clamp(at, -1, N);
      }
      if (tgt != null && Math.abs(at - tgt) < .001 && Math.abs(v) < .0004) { select(tgt); return; }
      layout(at); live();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  // the centred page glides to the middle of the viewport and scales up (GPU transform, its own aspect ratio, the 1440 px image stays crisp) while the
  // page behind recedes and a white veil fades in over it; once the screen is white the article opens in this tab and the veil stays up while it loads
  function open(c) {
    if (pending) return;
    history.replaceState(null, '', '#' + papers[k].dataset.id);
    const url = c.href, nav = () => { window.location.href = url; };
    if (reduce.matches) { nav(); return; }
    const r = c.getBoundingClientRect(), ov = document.createElement('div'), veil = document.createElement('div'), img = c.querySelector('img').cloneNode();
    ov.className = 'zoomov'; veil.className = 'zoomveil'; img.className = 'zoomimg'; img.alt = ''; img.removeAttribute('loading');
    img.style.left = r.left + 'px'; img.style.top = r.top + 'px'; img.style.width = r.width + 'px'; img.style.height = r.height + 'px';
    img.style.transform = 'translate3d(0,0,0) scale(1)';
    ov.append(img); document.body.append(ov, veil);
    const vw = ov.clientWidth, vh = ov.clientHeight;
    const s = clamp(Math.min(vw * .96 / r.width, vh * .96 / r.height), 1.75, 2);
    ov.offsetWidth;                      // commit the start frame
    img.style.transform = 'translate3d(' + (vw / 2 - r.left - r.width / 2).toFixed(1) + 'px,' + (vh / 2 - r.top - r.height / 2).toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')';
    veil.classList.add('go'); wrap.classList.add('zooming');
    pending = setTimeout(nav, ZOOM_MS);
  }
  // a page restored from the back/forward cache must not stay zoomed
  addEventListener('pageshow', () => {
    clearTimeout(pending); pending = 0;
    $$('.zoomov, .zoomveil').forEach(e => e.remove()); wrap.classList.remove('zooming');
  });
  covers.forEach((c, i) => {
    c.addEventListener('click', ev => {
      if (suppress) { ev.preventDefault(); suppress = false; return; }
      if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;   // modified clicks keep the browser's behaviour
      ev.preventDefault();
      if (i !== k) select(i); else open(c);   // a side page comes to the centre; the centred page opens its article
    });
    c.addEventListener('dragstart', ev => ev.preventDefault());
  });

  // swipe / drag: the fan follows the finger or mouse; on release it keeps the speed of the last ~100 ms and coasts
  let start = null;
  stage.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || ev.target.closest('.nav')) return;
    const caught = !!raf || Math.abs(at - Math.round(at)) > .001;   // touching mid-glide (or mid-wheel) catches the fan where it is
    stopGlide();
    if (caught) { stage.classList.add('drag'); suppress = true; setTimeout(() => { suppress = false; }, 350); }
    start = { x: ev.clientX, y: ev.clientY, at, idx: clamp(Math.round(at), 0, LAST), id: ev.pointerId, moved: false, caught, s: [{ t: ev.timeStamp, x: ev.clientX }] };
  });
  stage.addEventListener('pointermove', ev => {
    if (!start || ev.pointerId !== start.id) return;
    const dx = ev.clientX - start.x;
    if (!start.moved) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(ev.clientY - start.y)) return;
      start.moved = true; stage.classList.add('drag');
      try { stage.setPointerCapture(ev.pointerId); } catch {}
    }
    start.s.push({ t: ev.timeStamp, x: ev.clientX });
    while (start.s.length > 2 && ev.timeStamp - start.s[0].t > 100) start.s.shift();
    at = rubber(start.at - dx / step());
    layout(at); live();
  });
  const end = ev => {
    if (!start || ev.pointerId !== start.id) return;
    const st = start; start = null;
    if (!st.moved) { if (st.caught) glide(0); return; }
    const a = st.s[0], b = st.s[st.s.length - 1], dt = b.t - a.t, dx = ev.clientX - st.x;
    let v = dt > 0 && ev.timeStamp - b.t < 80 ? -((b.x - a.x) / dt) / step() : 0;   // papers/ms over the last ~100 ms; a held finger has none
    v = clamp(v, -VMAX, VMAX);
    let target = null;
    if (Math.abs(dx) > 30 && clamp(Math.round(at + v * TAU), 0, LAST) === st.idx) target = clamp(st.idx - Math.sign(dx), 0, LAST);   // a short flick still turns one page
    suppress = ev.type === 'pointerup'; setTimeout(() => { suppress = false; }, 350);
    glide(v, target);
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  // trackpad / shift+wheel: horizontal scrolling moves the fan continuously, then it settles once the input pauses
  stage.addEventListener('wheel', ev => {
    const dx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : (ev.shiftKey ? ev.deltaY : 0);
    if (!dx) return;
    ev.preventDefault();
    stopGlide(); stage.classList.add('drag');
    at = clamp(at + dx / step() * (at < 0 || at > LAST ? .4 : 1), -.7, LAST + .7);
    layout(at); live();
    wheelTimer = setTimeout(() => glide(0), 120);
  }, { passive: false });

  document.addEventListener('keydown', ev => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(-1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); go(1); }
  });

  // a viewport change (rotation, mobile address bar settling) repositions the covers at once, never with the .5s transition
  let resizeRaf = 0, wasReady = false;
  addEventListener('resize', () => {
    if (stage.classList.contains('ready')) wasReady = true;
    stage.classList.remove('ready');
    layout(at);
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => { resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0; if (wasReady) stage.classList.add('ready'); wasReady = false;
    }); });
  });
  const h = decodeURIComponent(location.hash.slice(1));
  const fromHash = papers.findIndex(p => p.dataset.id === h);
  select(fromHash > 0 ? fromHash : 0, { keepHash: fromHash < 0, instant: true });
  requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('ready')));   // cover transitions only once the settled fan has been painted
})();
