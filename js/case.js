/* UNBOUND case studies v2: hero word reveal + odometer, evidence stack, chapter rail,
   interactive timeline (drag / autoplay, synced calendar + readout), count-ups,
   lightbox, drag gallery, marquee. Without this file the page is complete and static. */
(function () {
  'use strict';
  var html = document.documentElement;
  html.classList.add('cs-js');
  var still = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]static=1/.test(location.search);
  if (still) html.classList.add('static');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var fmt = function (n, dec) { return Number(n).toLocaleString('en-US', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }); };
  var canIO = 'IntersectionObserver' in window;

  /* ---------- count-ups ---------- */
  function countUp(el) {
    var to = parseFloat(el.getAttribute('data-cs-count')), from = parseFloat(el.getAttribute('data-cs-from') || 0);
    var dec = +(el.getAttribute('data-cs-dec') || 0), dur = +(el.getAttribute('data-cs-dur') || 1800);
    var prefix = el.getAttribute('data-cs-prefix') || '', suffix = el.getAttribute('data-cs-suffix') || '';
    if (still || isNaN(to)) { el.textContent = prefix + fmt(to, dec) + suffix; return; }
    var t0 = null;
    (function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      el.textContent = prefix + fmt(from + (to - from) * ease(p), dec) + suffix;
      if (p < 1) requestAnimationFrame(step); else el.textContent = prefix + fmt(to, dec) + suffix;
    })(performance.now());
  }

  /* ---------- hero: split words, reveal, odometer ---------- */
  var hero = $('.cs-hero');
  if (hero) {
    $$('.cs-h1 [data-split]', hero).forEach(function (node) {
      var words = node.textContent.trim().split(/\s+/);
      node.textContent = '';
      words.forEach(function (w, i) {
        var m = document.createElement('span'); m.className = 'w';
        var s = document.createElement('span'); s.textContent = w; s.style.setProperty('--i', i);
        m.appendChild(s); node.appendChild(m); node.appendChild(document.createTextNode(' '));
      });
    });
    var odo = $('.cs-h1 .odo', hero);
    requestAnimationFrame(function () {
      hero.classList.add('is-in');
      if (odo) setTimeout(function () { countUp(odo); }, still ? 0 : 500);
    });
  }

  /* ---------- reveal + count-up observers ---------- */
  var watch = $$('.cs-ledger, .cs-cal, .cs-table, .cs-kpis, .cs-anim');
  var counters = $$('[data-cs-count]:not(.odo)');
  if (still || !canIO) {
    watch.forEach(function (el) { el.classList.add('is-in'); });
    counters.forEach(countUp);
  } else {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
    watch.forEach(function (el) { io.observe(el); });
    var co = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { countUp(e.target); co.unobserve(e.target); } }); }, { threshold: 0.6 });
    counters.forEach(function (el) { co.observe(el); });
  }

  /* ---------- chapter rail ---------- */
  var rail = $('.cs-rail');
  if (rail && canIO) {
    var links = $$('a', rail), map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var secs = Object.keys(map).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { links.forEach(function (a) { a.classList.remove('is-active'); }); map[e.target.id].classList.add('is-active'); } });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    secs.forEach(function (s) { ro.observe(s); });
  }

  /* ---------- interactive timeline ---------- */
  var tl = $('.cs-tl');
  var dataEl = $('#cs-data');
  if (tl && dataEl) {
    var D; try { D = JSON.parse(dataEl.textContent); } catch (e) { D = null; }
    if (D) {
      var days = D.daily, N = days.length, xs = D.x, startIdx = D.startIdx;
      var posts = D.posts.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
      var svg = $('svg', tl), ph = $('.ph', svg), phLine = $('line', ph), phDot = $('circle', ph), phBox = $('rect', ph), phTxt = $('text', ph), cover = $('.cover', svg);
      var vb = svg.viewBox.baseVal;
      var out = {
        date: $('[data-tl=date]', tl), tag: $('[data-tl=tag]', tl), clicks: $('[data-tl=clicks]', tl), impr: $('[data-tl=impr]', tl),
        avg: $('[data-tl=avg]', tl), cum: $('[data-tl=cum]', tl), posts: $('[data-tl=posts]', tl), latest: $('[data-tl=latest]', tl), latestDate: $('[data-tl=latestdate]', tl),
      };
      var cal = $('.cs-cal'), cells = cal ? $$('.cs-heat i[data-d]', cal) : [];
      var cur = -1, playing = null;
      function dayLabel(d) { var t = new Date(d + 'T00:00:00Z'); return t.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]; }
      function setIdx(i, soft) {
        i = Math.max(0, Math.min(N - 1, Math.round(i)));
        if (i === cur) return; cur = i;
        var d = days[i], x = xs[i];
        phLine.setAttribute('x1', x); phLine.setAttribute('x2', x);
        phDot.setAttribute('cx', x); phDot.setAttribute('cy', D.yc[i]);
        var label = dayLabel(d.d), w = label.length * 7 + 18, bx = Math.min(vb.width - w - 2, Math.max(2, x - w / 2));
        phBox.setAttribute('x', bx); phBox.setAttribute('width', w); phTxt.setAttribute('x', bx + 9); phTxt.textContent = label;
        cover.setAttribute('x', x); cover.setAttribute('width', Math.max(0, vb.width - x));
        var sum7 = 0, n7 = 0; for (var k = Math.max(0, i - 6); k <= i; k++) { sum7 += days[k].c; n7++; }
        var cum = 0; for (var c = startIdx; c <= i; c++) cum += days[c].c;
        var live = posts.filter(function (p) { return p.d <= d.d; });
        out.date.textContent = label + ' 2026';
        out.tag.textContent = i < startIdx ? 'Before UNBOUND' : 'Week ' + (Math.floor((i - startIdx) / 7) + 1) + ' with UNBOUND';
        out.tag.classList.toggle('on', i >= startIdx);
        out.clicks.textContent = fmt(d.c); out.clicks.classList.toggle('hot', d.c >= 30);
        out.impr.textContent = fmt(d.i);
        out.avg.textContent = fmt(sum7 / n7, 1);
        out.cum.textContent = i < startIdx ? '0' : fmt(cum);
        out.posts.textContent = fmt(live.length);
        if (live.length) { out.latest.textContent = live[live.length - 1].t; out.latestDate.textContent = 'Latest article · ' + dayLabel(live[live.length - 1].d); }
        else { out.latest.textContent = 'No articles yet.'; out.latestDate.textContent = 'Articles live'; }
        cells.forEach(function (cell) { var cd = cell.getAttribute('data-d'); cell.classList.toggle('future', cd > d.d); cell.classList.toggle('now', cd === d.d); });
      }
      function idxFromEvent(ev) {
        var r = svg.getBoundingClientRect();
        var sx = (ev.clientX - r.left) / r.width * vb.width;
        var best = 0, bd = 1e9;
        for (var i = 0; i < N; i++) { var dd = Math.abs(xs[i] - sx); if (dd < bd) { bd = dd; best = i; } }
        return best;
      }
      function stop() { if (playing) { cancelAnimationFrame(playing); playing = null; } }
      function play(ms) {
        stop(); var t0 = performance.now();
        (function frame(ts) { var p = Math.min(1, (ts - t0) / ms); setIdx(ease(p) * (N - 1)); if (p < 1) playing = requestAnimationFrame(frame); else playing = null; })(t0);
      }
      // Mouse scrubs on press. Touch scrubs only after a clear horizontal swipe, so vertical scrolling over the chart never moves the playhead.
      var chart = $('.cs-tl-chart', tl), down = false, armed = false, sx = 0, sy = 0;
      chart.addEventListener('pointerdown', function (ev) {
        down = true; sx = ev.clientX; sy = ev.clientY; armed = ev.pointerType === 'mouse';
        if (armed) { stop(); try { chart.setPointerCapture(ev.pointerId); } catch (e) {} setIdx(idxFromEvent(ev)); }
      });
      chart.addEventListener('pointermove', function (ev) {
        if (!down) return;
        if (!armed) {
          var dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { armed = true; stop(); try { chart.setPointerCapture(ev.pointerId); } catch (e) {} } else return;
        }
        setIdx(idxFromEvent(ev));
      });
      ['pointerup', 'pointercancel'].forEach(function (t) { chart.addEventListener(t, function () { down = false; armed = false; }); });
      chart.setAttribute('tabindex', '0');
      chart.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowRight') { stop(); setIdx(cur + 1); ev.preventDefault(); } if (ev.key === 'ArrowLeft') { stop(); setIdx(cur - 1); ev.preventDefault(); } });
      var replay = $('[data-tl=replay]', tl);
      if (replay) replay.addEventListener('click', function () { setIdx(0); play(7000); });
      setIdx(N - 1);
      if (!still && canIO) {
        var played = false;
        new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && !played) { played = true; setIdx(0); setTimeout(function () { play(7000); }, 350); } }); }, { threshold: 0.45 }).observe(tl);
      }
    }
  }

  /* ---------- growth diagram: pillars, staircase, synced count-ups ---------- */
  $$('[data-grow]').forEach(function (g) {
    var counts = $$('[data-grow-count]', g), timers = [], raf = [];
    function setFinal() { counts.forEach(function (c) { c.textContent = fmt(+c.getAttribute('data-grow-count')); }); }
    function stop() { timers.forEach(clearTimeout); raf.forEach(cancelAnimationFrame); timers = []; raf = []; }
    function play() {
      stop(); g.classList.remove('is-on'); counts.forEach(function (c) { c.textContent = '0'; });
      void g.offsetWidth; g.classList.add('is-on');
      counts.forEach(function (c) {
        var to = +c.getAttribute('data-grow-count'), delay = +(c.getAttribute('data-grow-delay') || 0), dur = +(c.getAttribute('data-grow-dur') || 1000);
        timers.push(setTimeout(function () {
          var t0 = performance.now();
          (function tick(now) { var k = Math.min(1, (now - t0) / dur); c.textContent = fmt(Math.round(to * ease(k))); if (k < 1) raf.push(requestAnimationFrame(tick)); })(t0);
        }, delay));
      });
    }
    if (still || !canIO) { g.classList.add('is-on'); setFinal(); return; }
    counts.forEach(function (c) { c.textContent = '0'; });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); play(); } }); }, { threshold: 0.28 });
    io.observe(g);
    var rp = $('[data-grow-replay]', g); if (rp) rp.addEventListener('click', play);
  });

  /* ---------- lightbox ---------- */
  var lb = $('.cs-lb');
  if (lb) {
    var lbImg = $('img', lb), lbTitle = $('.top b', lb), lbMeta = $('.top .mono', lb), lbCap = $('figcaption', lb);
    function openLb(a) {
      lbImg.src = a.getAttribute('data-full') || a.getAttribute('href'); lbImg.alt = a.getAttribute('data-alt') || '';
      lbTitle.textContent = a.getAttribute('data-title') || ''; lbMeta.textContent = a.getAttribute('data-meta') || ''; lbCap.textContent = a.getAttribute('data-caption') || '';
      lb.classList.add('open'); document.body.style.overflow = 'hidden'; $('button', lb).focus();
    }
    function closeLb() { lb.classList.remove('open'); document.body.style.overflow = ''; }
    $$('[data-full]').forEach(function (a) { a.addEventListener('click', function (ev) { ev.preventDefault(); openLb(a); }); });
    lb.addEventListener('click', function (ev) { if (ev.target === lb || ev.target.closest('button')) closeLb(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && lb.classList.contains('open')) closeLb(); });
  }

  /* ---------- drag gallery ---------- */
  $$('.cs-gal').forEach(function (g) {
    var isDown = false, sx = 0, sl = 0, moved = false;
    g.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; isDown = true; moved = false; sx = e.clientX; sl = g.scrollLeft; g.classList.add('dragging'); });
    g.addEventListener('pointermove', function (e) { if (!isDown) return; var dx = e.clientX - sx; if (Math.abs(dx) > 4) moved = true; g.scrollLeft = sl - dx; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { g.addEventListener(t, function () { isDown = false; g.classList.remove('dragging'); }); });
    g.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
  });

  /* ---------- marquee ---------- */
  $$('.cs-mq-track').forEach(function (t) { t.innerHTML += t.innerHTML; t.style.setProperty('--dur', Math.max(50, Math.round(t.scrollWidth / 2 / 34)) + 's'); });

  /* ---------- evidence stack: pointer parallax (fine pointers) ---------- */
  if (!still && window.matchMedia && window.matchMedia('(pointer:fine)').matches) {
    $$('.cs-stack').forEach(function (st) {
      st.addEventListener('pointermove', function (ev) {
        var r = st.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
        $$('.cs-stack-card', st).forEach(function (c, i) { c.style.setProperty('--y', (y * 10 * (i + 1)).toFixed(1) + 'px'); });
        st.style.setProperty('--px', x);
      });
      st.addEventListener('pointerleave', function () { $$('.cs-stack-card', st).forEach(function (c) { c.style.removeProperty('--y'); }); });
    });
  }
})();
