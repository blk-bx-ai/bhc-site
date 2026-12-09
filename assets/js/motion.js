/*
 * Scroll and hover micro-interactions. Everything is skipped when the
 * visitor prefers reduced motion; the page then shows its final state.
 */
(function () {
  'use strict';
function bhcMotion(doc, opts) {
  opts = opts || {};
  var win = doc.defaultView || window;
  var html = doc.documentElement;
  var stops = [];
  var reduce = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduce || !('IntersectionObserver' in win)) { html.classList.remove('motion'); return function () {}; }
  html.classList.add('motion');

  function onceVisible(el, threshold, fn) {
    var io = new win.IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(); } });
    }, { threshold: threshold });
    io.observe(el);
    stops.push(function () { io.disconnect(); });
  }

  /* 1. Headline mask reveals: lines rise out of a clipped window. */
  function sweep(h) {
    Array.prototype.forEach.call(h.querySelectorAll('.hl'), function (x) { x.setAttribute('data-in', ''); });
  }
  function splitLines(h) {
    var walker = doc.createTreeWalker(h, 4, null), texts = [], n, words = [];
    while ((n = walker.nextNode())) texts.push(n);
    texts.forEach(function (t) {
      var frag = doc.createDocumentFragment();
      t.textContent.split(/(\s+)/).forEach(function (p) {
        if (!p) return;
        if (/\S/.test(p)) { var s = doc.createElement('span'); s.textContent = p; frag.appendChild(s); words.push(s); }
        else frag.appendChild(doc.createTextNode(p));
      });
      t.parentNode.replaceChild(frag, t);
    });
    if (!words.length) return 0;
    var lines = [], cur = null, top = null;
    words.forEach(function (w) {
      var y = Math.round(w.getBoundingClientRect().top);
      if (top === null || Math.abs(y - top) > 3) { cur = []; lines.push(cur); top = y; }
      cur.push(w);
    });
    var out = doc.createDocumentFragment();
    lines.forEach(function (ws, i) {
      var line = doc.createElement('span');
      line.className = 'rv-line';
      line.style.transitionDelay = (i * 90) + 'ms';
      ws.forEach(function (w, j) {
        var chain = [], a = w.parentNode, p = line;
        while (a && a !== h) { chain.unshift(a); a = a.parentNode; }
        chain.forEach(function (c) { var k = c.cloneNode(false); k.removeAttribute('id'); p.appendChild(k); p = k; });
        p.appendChild(doc.createTextNode(w.textContent));
        if (j < ws.length - 1) line.appendChild(doc.createTextNode(' '));
      });
      out.appendChild(line);
    });
    h.innerHTML = '';
    h.appendChild(out);
    return lines.length;
  }
  function reveal(h) {
    if (opts.splitLines) {
      var orig = h.innerHTML;
      var count = splitLines(h);
      if (count > 0) {
        h.setAttribute('data-rv', 'lines');
        void h.offsetWidth;
        win.requestAnimationFrame(function () { h.setAttribute('data-in', ''); });
        var t = win.setTimeout(function () { h.innerHTML = orig; h.setAttribute('data-rv', ''); win.requestAnimationFrame(function () { sweep(h); }); }, 660 + (count - 1) * 90);
        stops.push(function () { win.clearTimeout(t); });
        return;
      }
    }
    h.setAttribute('data-in', '');
    var t2 = win.setTimeout(function () { sweep(h); }, 620);
    stops.push(function () { win.clearTimeout(t2); });
  }
  Array.prototype.forEach.call(doc.querySelectorAll('main h1, main h2'), function (h) {
    if (h.hasAttribute('data-rv')) return;
    h.setAttribute('data-rv', '');
    onceVisible(h.parentElement || h, 0.01, function () { reveal(h); });
  });

  /* 2. 80% stat: counter and ring draw together, once. */
  Array.prototype.forEach.call(doc.querySelectorAll('[data-stat]'), function (sec) {
    var num = sec.querySelector('[data-count]'), ring = sec.querySelector('[data-ring]');
    if (!num) return;
    var target = parseFloat(num.getAttribute('data-target') || '80'), raf = 0;
    num.setAttribute('data-count', '0');
    if (ring) ring.style.strokeDashoffset = '100';
    onceVisible(sec, 0.35, function () {
      var t0 = null, dur = 2000;
      function step(ts) {
        if (t0 === null) t0 = ts;
        var t = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        num.setAttribute('data-count', String(Math.round(target * e)));
        if (ring) ring.style.strokeDashoffset = String(100 - target * e);
        if (t < 1) raf = win.requestAnimationFrame(step);
      }
      raf = win.requestAnimationFrame(step);
    });
    stops.push(function () { if (raf) win.cancelAnimationFrame(raf); });
  });

  /* 3. Hairline dividers draw left to right as each row arrives. */
  Array.prototype.forEach.call(doc.querySelectorAll('.step-row'), function (r) {
    onceVisible(r, 0.4, function () { r.setAttribute('data-in', ''); });
  });

  /* 4. Magnetic primary buttons (mouse and trackpad only). */
  if (win.matchMedia && win.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    Array.prototype.forEach.call(doc.querySelectorAll('.btn-cream'), function (b) {
      if (b.classList.contains('mnav-cta')) return;
      function move(e) {
        var r = b.getBoundingClientRect();
        var dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
        var dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
        b.setAttribute('data-mag', 'on');
        b.style.setProperty('--mx', (dx * 5).toFixed(2) + 'px');
        b.style.setProperty('--my', (dy * 4).toFixed(2) + 'px');
      }
      function leave() {
        b.setAttribute('data-mag', 'off');
        b.style.setProperty('--mx', '0px');
        b.style.setProperty('--my', '0px');
      }
      b.addEventListener('pointermove', move);
      b.addEventListener('pointerleave', leave);
      stops.push(function () { b.removeEventListener('pointermove', move); b.removeEventListener('pointerleave', leave); });
    });
  }

  return function () { stops.forEach(function (f) { f(); }); stops = []; };
}

  function boot() { bhcMotion(document, { splitLines: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
