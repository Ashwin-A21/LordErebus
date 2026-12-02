/* Lord Erebus — giveaway proofs carousel and full-size viewer */
(function () {
  'use strict';
  const buttons = [...document.querySelectorAll('[data-proof]')];

  function open(i) {
    const el = document.createElement('div');
    el.className = 'gviewer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Giveaway proof');
    el.innerHTML = `<div class="frame"><img alt=""><div class="meta"><span data-name></span><span data-count></span></div></div>
      <button class="icon-btn nav prev" type="button" data-d="-1" aria-label="Previous">‹</button>
      <button class="icon-btn nav next" type="button" data-d="1" aria-label="Next">›</button>
      <button class="btn sm ghost close" type="button" data-close>Close</button>`;
    const show = () => {
      const thumb = buttons[i].querySelector('img'), img = el.querySelector('img');
      img.src = thumb.src; img.alt = thumb.alt;
      el.querySelector('[data-name]').textContent = buttons[i].closest('figure').querySelector('b').textContent;
      el.querySelector('[data-count]').textContent = (i + 1) + ' / ' + buttons.length;
    };
    const step = d => { i = (i + d + buttons.length) % buttons.length; show(); };
    const close = () => { el.remove(); removeEventListener('keydown', onKey); buttons[i].focus({ preventScroll: true }); };
    const onKey = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    el.addEventListener('click', e => {
      if (e.target.dataset.d) return step(Number(e.target.dataset.d));
      if (e.target === el || e.target.hasAttribute('data-close')) close();
    });
    let sx = null;
    el.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); sx = null; });
    addEventListener('keydown', onKey);
    show(); document.body.appendChild(el); el.querySelector('[data-close]').focus();
  }

  /* ---------------- carousel ---------------- */
  const root = document.getElementById('proofCarousel'), track = document.getElementById('proofTrack');
  const slides = [...track.children], dots = document.getElementById('proofDots');
  let at = 0, seen = false, hold = false, last = Date.now();

  const offset = i => slides[i].offsetLeft - (track.clientWidth - slides[i].offsetWidth) / 2;
  function mark(i) {
    at = i;
    slides.forEach((s, n) => s.classList.toggle('active', n === i));
    [...dots.children].forEach((d, n) => d.setAttribute('aria-current', String(n === i)));
  }
  function go(i) {
    const n = (i + slides.length) % slides.length;
    last = Date.now();
    mark(n);
    track.scrollTo({ left: offset(n), behavior: 'smooth' });
  }

  slides.forEach((s, i) => {
    const d = document.createElement('button');
    d.type = 'button'; d.setAttribute('aria-label', 'Show slide ' + (i + 1));
    d.addEventListener('click', () => go(i));
    dots.appendChild(d);
  });
  track.style.position = 'relative';
  buttons.forEach((b, i) => b.addEventListener('click', () => (i === at ? open(i) : go(i))));
  document.getElementById('proofPrev').addEventListener('click', () => go(at - 1));
  document.getElementById('proofNext').addEventListener('click', () => go(at + 1));

  // Follow swipes once the scroll settles.
  let settle;
  track.addEventListener('scroll', () => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const mid = track.scrollLeft + track.clientWidth / 2;
      const dist = s => Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid);
      mark(slides.reduce((best, s, i) => (dist(s) < dist(slides[best]) ? i : best), 0));
      last = Date.now();
    }, 90);
  }, { passive: true });
  addEventListener('resize', () => { track.scrollLeft = offset(at); }, { passive: true });

  // Slow autoplay, only while visible and untouched.
  root.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold = true; });
  root.addEventListener('pointerleave', () => { hold = false; last = Date.now(); });
  root.addEventListener('touchstart', () => { hold = true; }, { passive: true });
  root.addEventListener('touchend', () => { hold = false; last = Date.now(); }, { passive: true });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = Date.now(); }, { threshold: 0.5 }).observe(track);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => {
      const busy = hold || !seen || document.hidden || document.querySelector('.gviewer') || root.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
      if (!busy && Date.now() - last >= 4500) go(at + 1);
    }, 500);
  }
  mark(0);
})();
