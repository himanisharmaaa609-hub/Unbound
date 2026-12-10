/* UNBOUND Insights article page: reading progress, active contents entry, copy link. */
(() => {
  const bar = document.querySelector('[data-progress]');
  const body = document.querySelector('.bp-body');
  const links = [...document.querySelectorAll('[data-toc]')];
  const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);

  let ticking = false;
  const update = () => {
    ticking = false;
    if (bar && body) {
      const r = body.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
      bar.style.transform = `scaleX(${p})`;
    }
    if (heads.length) {
      let i = -1;
      for (let k = 0; k < heads.length; k++) if (heads[k].getBoundingClientRect().top < 140) i = k;
      links.forEach((a, k) => a.classList.toggle('is-on', k === i));
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const label = btn.querySelector('[data-copy-label]');
      try { await navigator.clipboard.writeText(btn.dataset.copy); } catch {
        const t = document.createElement('textarea'); t.value = btn.dataset.copy; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); } catch {} t.remove();
      }
      btn.classList.add('is-done'); if (label) label.textContent = 'Link copied';
      setTimeout(() => { btn.classList.remove('is-done'); if (label) label.textContent = 'Copy link'; }, 1800);
    });
  });

  // Data figures: animate in when scrolled into view; count numbers up once.
  const vizzes = [...document.querySelectorAll('[data-viz]')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const countUp = (el) => {
    const raw = el.dataset.count; const end = parseFloat(raw.replace(/,/g, ''));
    if (!isFinite(end) || reduce) return;
    const dec = (raw.split('.')[1] || '').length; const comma = raw.includes(','); const t0 = performance.now();
    const fmt = (n) => { const s = n.toFixed(dec); return comma ? Number(s).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s; };
    const step = (t) => { const p = Math.min(1, (t - t0) / 1300); el.textContent = fmt(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); else el.textContent = raw; };
    requestAnimationFrame(step);
  };
  if (vizzes.length) {
    if (!('IntersectionObserver' in window)) vizzes.forEach((v) => v.classList.add('is-in'));
    else {
      const io = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in'); e.target.querySelectorAll('[data-count]').forEach(countUp); io.unobserve(e.target);
      }), { threshold: 0.25 });
      vizzes.forEach((v) => io.observe(v));
    }
  }
})();
