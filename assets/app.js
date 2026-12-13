// MyPublications: Cover Flow fan, scrubber and summary card. The centred page zooms and opens its article in the same tab. No network, no storage.
'use strict';
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const stage = $('#stage'), covers = $$('.cover'), papers = $$('.paper'), dots = $$('.dot');
  const pos = $('#pos'), prev = $('#prev'), next = $('#next');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ZOOM_MS = 220;                   // keep in sync with the zoom animation in style.css
  let k = 0;                             // active paper
  let suppress = false;                  // swallow the click that ends a drag
  let leaving = 0;                       // pending same-tab navigation after the zoom

  function layout(at) {                  // at: fractional position (dragging) or k
    const w = covers[0].offsetWidth, near = w * .6, far = w * .2;
    covers.forEach((c, i) => {
      const d = i - at, a = Math.abs(d), s = Math.sign(d), m = Math.min(a, 1);
      const x = s * (m * near + Math.max(a - 1, 0) * far);
      const rot = -s * m * 50, z = -m * w * .55 - Math.max(a - 1, 0) * 24;
      c.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,' + z.toFixed(1) + 'px) rotateY(' + rot.toFixed(1) + 'deg)';
      c.style.zIndex = String(100 - Math.round(a * 10));
      c.style.opacity = a > 4.5 ? '0' : '1';
      c.style.visibility = a > 5 ? 'hidden' : 'visible';
      c.classList.toggle('side', a > .5);
      c.tabIndex = i === Math.round(at) ? 0 : -1;
    });
  }
  function select(i, opts = {}) {
    k = Math.max(0, Math.min(covers.length - 1, i));
    const c = covers[k];
    layout(k);
    papers.forEach((p, n) => { p.hidden = n !== k; });
    dots.forEach((d, n) => { d.classList.toggle('on', n === k); d.setAttribute('aria-current', n === k ? 'true' : 'false'); });
    pos.textContent = c.dataset.year + ' · ' + (k + 1) + ' of ' + covers.length + (c.dataset.role ? ' · ★ ' + c.dataset.role : '');
    prev.disabled = k === 0; next.disabled = k === covers.length - 1;
    if (!opts.keepHash) history.replaceState(null, '', '#' + papers[k].dataset.id);   // Back from the article returns to this paper
  }
  const go = d => select(k + d);
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  dots.forEach((d, n) => d.addEventListener('click', () => select(n)));

  // the centred page zooms in, then the article opens in this tab; Back returns to #<paper> in the fan
  function open(c) {
    if (leaving) return;
    history.replaceState(null, '', '#' + papers[k].dataset.id);
    const url = c.href, nav = () => { window.location.href = url; };
    if (reduce.matches) { nav(); return; }
    stage.classList.add('leaving'); c.classList.add('zoom');
    leaving = setTimeout(nav, ZOOM_MS);
  }
  // a page restored from the back/forward cache must not stay zoomed
  addEventListener('pageshow', () => {
    clearTimeout(leaving); leaving = 0;
    stage.classList.remove('leaving'); covers.forEach(c => c.classList.remove('zoom'));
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

  // swipe / drag: the fan follows the finger or mouse, then snaps to the nearest paper
  let start = null;
  stage.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || ev.target.closest('.nav')) return;
    start = { x: ev.clientX, y: ev.clientY, k, id: ev.pointerId, moved: false };
  });
  stage.addEventListener('pointermove', ev => {
    if (!start || ev.pointerId !== start.id) return;
    const dx = ev.clientX - start.x;
    if (!start.moved) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(ev.clientY - start.y)) return;
      start.moved = true; stage.classList.add('drag');
      try { stage.setPointerCapture(ev.pointerId); } catch {}
    }
    const step = covers[0].offsetWidth * .45;
    layout(Math.max(-.4, Math.min(covers.length - .6, start.k - dx / step)));
  });
  const end = ev => {
    if (!start || ev.pointerId !== start.id) return;
    if (start.moved) {
      const dx = ev.clientX - start.x, step = covers[0].offsetWidth * .45;
      let t = start.k - dx / step;
      t = Math.abs(dx) > 30 && Math.round(t) === start.k ? start.k - Math.sign(dx) : Math.round(t);   // a short flick still turns one page
      stage.classList.remove('drag'); suppress = ev.type === 'pointerup'; select(t);
      setTimeout(() => { suppress = false; }, 350);
    }
    start = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  // trackpad / shift+wheel: horizontal scrolling turns pages
  let acc = 0, wheelT = 0;
  stage.addEventListener('wheel', ev => {
    const dx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : (ev.shiftKey ? ev.deltaY : 0);
    if (!dx) return;
    ev.preventDefault();
    const now = performance.now(); if (now - wheelT > 260) acc = 0;
    acc += dx;
    if (Math.abs(acc) > 46) { go(Math.sign(acc)); acc = 0; wheelT = now; }
  }, { passive: false });

  document.addEventListener('keydown', ev => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(-1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); go(1); }
  });

  addEventListener('resize', () => layout(k));
  const h = decodeURIComponent(location.hash.slice(1));
  const fromHash = papers.findIndex(p => p.dataset.id === h);
  stage.classList.add('drag');
  select(fromHash > 0 ? fromHash : 0, { keepHash: fromHash < 0 });
  requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('drag')));
})();
