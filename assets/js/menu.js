/*
 * Gooey "ink" menu.
 * A resting blob sits behind the current page's link. On hover, three
 * spring-driven blobs travel to the hovered link; an SVG blur + alpha
 * threshold filter (#bhc-goo) melts them together. Respects
 * prefers-reduced-motion by jumping instead of animating.
 */
(function () {
  'use strict';

  var SPRINGS = [[170, 28, 1.1], [260, 30, 1], [420, 32, 0.9]]; // stiffness, damping, mass
  var PINCH = [0.4, 0.72, 0.28]; // how much each drop narrows mid-journey: tail, waist, head

  function init(row) {
    var ink = row.querySelector('.ink');
    var rest = row.querySelector('.ink-rest');
    var travel = row.querySelector('.ink-travel');
    var drops = Array.prototype.slice.call(row.querySelectorAll('.ink-drop'));
    var links = Array.prototype.slice.call(row.querySelectorAll('.menu-link, [data-ink-item]'));
    var sim = null, target = null, faded = true, raf = 0, restBox = null;
    // Stacked lists squeeze the ink through a narrow waist on the way between items.
    var squeeze = row.hasAttribute('data-ink-row');

    function box(el) {
      var tg = el && el.querySelector && el.querySelector('[data-ink-target]');
      if (tg) {
        var r = tg.getBoundingClientRect(), o = row.getBoundingClientRect();
        return { x: r.left - o.left + r.width / 2, w: r.width, y: r.top - o.top + r.height / 2, h: r.height };
      }
      return el ? { x: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth,
                    y: el.offsetTop + el.offsetHeight / 2, h: el.offsetHeight } : null;
    }

    function reduced() {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function measureRest() {
      if (ink) ink.style.width = row.scrollWidth + 'px';
      restBox = box(row.querySelector('[aria-current="page"]'));
      if (!rest) return;
      if (!restBox) { rest.style.opacity = '0'; return; }
      rest.style.width = restBox.w + 'px';
      rest.style.height = restBox.h + 'px';
      rest.style.transform = 'translate(' + (restBox.x - restBox.w / 2) + 'px, ' + (restBox.y - restBox.h / 2) + 'px)';
      rest.style.opacity = '1';
    }

    function paint() {
      for (var i = 0; i < drops.length; i++) {
        var el = drops[i], d = sim && sim[i];
        if (!el || !d) continue;
        var w = d.w, hh = d.h;
        if (squeeze && Math.abs(d.ty - d.sy) > 4) {
          var p = Math.max(0, Math.min(1, (d.y - d.sy) / (d.ty - d.sy)));
          var f = Math.sin(Math.PI * p);
          w = d.w * (1 - PINCH[i] * f);
          hh = d.h * (1 + 0.2 * f);
        }
        el.style.width = w + 'px';
        el.style.height = hh + 'px';
        el.style.transform = 'translate(' + (d.x - w / 2) + 'px, ' + (d.y - hh / 2) + 'px)';
      }
    }

    function tick(dt) {
      var t = target, moving = false, sub = 4, h = dt / sub;
      for (var i = 0; i < sim.length; i++) {
        var d = sim[i], k = SPRINGS[i][0], c = SPRINGS[i][1], m = SPRINGS[i][2];
        for (var n = 0; n < sub; n++) {
          d.vx += ((-k * (d.x - t.x) - c * d.vx) / m) * h;
          d.vw += ((-k * (d.w - t.w) - c * d.vw) / m) * h;
          d.vy += ((-k * (d.y - t.y) - c * d.vy) / m) * h;
          d.vh += ((-k * (d.h - t.h) - c * d.vh) / m) * h;
          d.x += d.vx * h; d.w += d.vw * h; d.y += d.vy * h; d.h += d.vh * h;
        }
        if (Math.abs(t.x - d.x) > 0.2 || Math.abs(d.vx) > 2 || Math.abs(t.y - d.y) > 0.2 || Math.abs(d.vy) > 2 || Math.abs(t.w - d.w) > 0.2 || Math.abs(t.h - d.h) > 0.2) moving = true;
      }
      return moving;
    }

    function run() {
      if (raf) return;
      var last = 0;
      var step = function (now) {
        raf = 0;
        var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
        last = now;
        var moving = tick(dt);
        paint();
        if (moving && !faded) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    function setHover(el) {
      links.forEach(function (l) { l.classList.toggle('is-hover', l === el); });
    }

    function hoverTo(el) {
      var t = box(el);
      if (!t) return;
      if (!sim || faded) {
        var from = restBox || t;
        sim = drops.map(function () { return { x: from.x, w: from.w, y: from.y, h: from.h, vx: 0, vw: 0, vy: 0, vh: 0 }; });
      }
      faded = false;
      target = t;
      sim.forEach(function (d) { d.sy = d.y; d.ty = t.y; });
      if (travel) travel.style.opacity = '1';
      setHover(el);
      if (reduced()) {
        sim.forEach(function (d) { d.x = t.x; d.w = t.w; d.y = t.y; d.h = t.h; d.vx = d.vw = d.vy = d.vh = 0; });
        paint();
        return;
      }
      run();
    }

    function leave() {
      faded = true;
      if (travel) travel.style.opacity = '0';
      setHover(null);
    }

    links.forEach(function (l) {
      l.addEventListener('mouseenter', function () { hoverTo(l); });
      l.addEventListener('focus', function () { hoverTo(l); });
      l.addEventListener('blur', function () { if (!row.contains(document.activeElement)) leave(); });
    });
    row.addEventListener('mouseleave', leave);

    measureRest();
    window.addEventListener('resize', measureRest);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureRest);
    if (window.ResizeObserver) new ResizeObserver(measureRest).observe(row);
  }

  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll('.menu-row, [data-ink-row]'), init);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
