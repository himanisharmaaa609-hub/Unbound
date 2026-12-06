/* UNBOUND case studies: count-ups, chart draw-on, heatmap, crosshair tooltip, marquee, tilt.
   Everything degrades: without this file the page is complete and static. */
(function () {
  'use strict';
  var html = document.documentElement;
  html.classList.add('cs-js');
  var still = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]static=1/.test(location.search);
  if (still) html.classList.add('static');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var fmt = function (n, dec) { return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };

  /* ---------- count-ups ---------- */
  function countUp(el) {
    var to = parseFloat(el.getAttribute('data-cs-count'));
    var dec = +(el.getAttribute('data-cs-dec') || 0);
    var dur = +(el.getAttribute('data-cs-dur') || 1800);
    var prefix = el.getAttribute('data-cs-prefix') || '';
    var suffix = el.getAttribute('data-cs-suffix') || '';
    if (still || isNaN(to)) { el.textContent = prefix + fmt(to, dec) + suffix; return; }
    var t0 = null;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      el.textContent = prefix + fmt(to * ease(p), dec) + suffix;
      if (p < 1) requestAnimationFrame(step); else el.textContent = prefix + fmt(to, dec) + suffix;
    }
    requestAnimationFrame(step);
  }

  /* ---------- line lengths for draw-on ---------- */
  $$('.cs-chart .ln').forEach(function (p) {
    try { var len = Math.ceil(p.getTotalLength()); p.style.setProperty('--len', len); } catch (e) {}
  });

  /* ---------- reveal everything that needs an is-in ---------- */
  var watch = $$('.cs-chart, .cs-heat, .cs-table, .cs-reach, .cs-anim');
  var counters = $$('[data-cs-count]');
  if (still || !('IntersectionObserver' in window)) {
    watch.forEach(function (el) { el.classList.add('is-in'); });
    counters.forEach(countUp);
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
    watch.forEach(function (el) { io.observe(el); });
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        countUp(en.target);
        co.unobserve(en.target);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (el) { co.observe(el); });
  }

  /* ---------- crosshair tooltip on series charts ---------- */
  $$('.cs-chart[data-series]').forEach(function (box) {
    var data;
    try { data = JSON.parse(box.getAttribute('data-series')); } catch (e) { return; }
    var svg = $('svg', box); if (!svg) return;
    var vb = svg.viewBox.baseVal;
    var hit = document.createElement('div'); hit.className = 'cs-hit';
    var cross = document.createElement('div'); cross.className = 'cs-cross';
    var tip = document.createElement('div'); tip.className = 'cs-tip';
    box.appendChild(cross); box.appendChild(tip); box.appendChild(hit);
    var xs = data.x, n = xs.length;
    function move(ev) {
      var r = svg.getBoundingClientRect();
      var sx = (ev.clientX - r.left) / r.width * vb.width;
      var best = 0, bd = 1e9;
      for (var i = 0; i < n; i++) { var d = Math.abs(xs[i] - sx); if (d < bd) { bd = d; best = i; } }
      var px = r.left - box.getBoundingClientRect().left + xs[best] / vb.width * r.width;
      cross.style.left = px + 'px'; cross.style.top = (r.top - box.getBoundingClientRect().top) + 'px'; cross.style.height = r.height + 'px';
      tip.style.left = px + 'px';
      tip.style.top = (r.top - box.getBoundingClientRect().top + r.height * 0.42) + 'px';
      var rows = data.rows.map(function (row) {
        return '<div><i class="d' + (row.v ? ' v' : '') + '"></i>' + row.label + ' <b>' + fmt(row.values[best], row.dec || 0) + (row.suffix || '') + '</b></div>';
      }).join('');
      tip.innerHTML = '<small>' + data.labels[best] + '</small>' + rows;
      cross.style.opacity = 1; tip.style.opacity = 1;
      var tr = tip.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (tr.left < br.left + 8) tip.style.transform = 'translate(-8%,calc(-100% - 14px))';
      else if (tr.right > br.right - 8) tip.style.transform = 'translate(-92%,calc(-100% - 14px))';
      else tip.style.transform = '';
    }
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerleave', function () { cross.style.opacity = 0; tip.style.opacity = 0; });
  });

  /* ---------- marquee: duplicate the track once for a seamless loop ---------- */
  $$('.cs-mq-track').forEach(function (t) {
    t.innerHTML += t.innerHTML;
    var w = t.scrollWidth / 2;
    t.style.setProperty('--dur', Math.max(40, Math.round(w / 38)) + 's');
  });

  /* ---------- gentle tilt on screenshots (fine pointers only) ---------- */
  if (!still && window.matchMedia && window.matchMedia('(pointer:fine)').matches) {
    $$('.cs-shot').forEach(function (card) {
      card.addEventListener('pointermove', function (ev) {
        var r = card.getBoundingClientRect();
        var x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
        card.style.transform = 'perspective(1200px) rotateX(' + (-y * 4).toFixed(2) + 'deg) rotateY(' + (x * 5).toFixed(2) + 'deg) translateY(-2px)';
      });
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    });
  }

})();
