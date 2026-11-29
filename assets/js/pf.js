/* Shared helpers: small utilities, spring physics, and a one-axis drag.
 *
 * The drag follows two phases. While a finger is down the element IS the finger: position is written
 * straight to transform, 1:1, with no easing. When it lifts, a spring seeded with the finger's release
 * velocity finishes the motion, so a flick keeps its speed and a half-drag can be caught and reversed.
 */
(function () {
  "use strict";

  var PF = (window.PF = window.PF || {});
  PF.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  PF.fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* ---------- Utilities ---------- */
  PF.u = {
    esc: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    icon: function (id, size) {
      return '<svg class="ico" width="' + (size || 18) + '" height="' + (size || 18) + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
    },
    chips: function (arr, cls) {
      return arr.map(function (x) { return '<span class="chip' + (cls ? " " + cls : "") + '">' + PF.u.esc(x) + "</span>"; }).join("");
    },
    statusChip: function (D, s) {
      return '<span class="status s-' + s.status + '">' + PF.u.esc(D.statusLabels[s.status]) + "</span>";
    }
  };

  /* ---------- Spring ----------
     Apple-style parameters: duration (how fast it arrives) and bounce (0 = no overshoot).
     Integrates in small fixed steps so it can start from any position and velocity (px and px per second). */
  PF.spring = function (o) {
    var to = o.to, x = o.from, v = o.velocity || 0;
    var duration = PF.reduce ? Math.min(o.duration || 0.5, 0.18) : (o.duration || 0.5);
    var bounce = PF.reduce ? 0 : Math.max(0, Math.min(0.5, o.bounce || 0));
    var w0 = (2 * Math.PI) / duration;
    var k = w0 * w0, c = 2 * (1 - bounce) * w0;
    var rest = o.rest == null ? 0.3 : o.rest, restV = o.restVelocity == null ? 6 : o.restVelocity;
    var raf = 0, last = 0, stopped = false;

    function frame(t) {
      if (stopped) return;
      if (!last) last = t;
      var dt = Math.min(0.034, (t - last) / 1000);
      last = t;
      var n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (var i = 0; i < n; i++) {
        v += (-k * (x - to) - c * v) * h;
        x += v * h;
      }
      if (Math.abs(x - to) < rest && Math.abs(v) < restV) {
        stopped = true;
        o.onUpdate(to, 0);
        if (o.onDone) o.onDone();
        return;
      }
      o.onUpdate(x, v);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return {
      stop: function () { stopped = true; cancelAnimationFrame(raf); },
      value: function () { return x; },
      velocity: function () { return v; }
    };
  };

  /* Resistance that grows with distance past an edge: things slow down before they stop. */
  PF.rubber = function (over, dim) {
    var c = 0.55;
    return (over * dim * c) / (dim + c * Math.abs(over));
  };

  /* One-axis drag with pointer capture.
     o.handle  element that starts the drag        o.ignore  selector for children that must not (buttons, links)
     o.axis()  "x" | "y"                            o.travel()  distance that fully dismisses, in px
     o.base()  current offset at pointer-down, so a moving element can be caught mid-flight
     o.onMove(offset, progress)                     o.onEnd({ dismiss, offset, velocity, travel }) */
  PF.drag = function (o) {
    var id = null, axis = "y", start = 0, base = 0, offset = 0, samples = [], active = false;
    var coord = function (e) { return axis === "x" ? e.clientX : e.clientY; };

    o.handle.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (o.ignore && e.target.closest(o.ignore)) return;
      axis = o.axis();
      base = o.base ? o.base() : 0;
      start = coord(e);
      offset = base;
      active = true;
      id = e.pointerId;
      samples = [{ p: start, t: e.timeStamp }];
      try { o.handle.setPointerCapture(id); } catch (err) { /* ignore */ }
    });

    o.handle.addEventListener("pointermove", function (e) {
      if (!active || e.pointerId !== id) return;
      var total = base + (coord(e) - start);
      var travel = o.travel();
      offset = total >= 0 ? total : -PF.rubber(-total, Math.min(travel, 260));
      samples.push({ p: coord(e), t: e.timeStamp });
      if (samples.length > 8) samples.shift();
      o.onMove(offset, Math.max(0, Math.min(1, offset / travel)));
    });

    var end = function (e) {
      if (!active || (e && e.pointerId !== id)) return;
      active = false;
      try { o.handle.releasePointerCapture(id); } catch (err) { /* ignore */ }
      var last = samples[samples.length - 1];
      var first = samples.filter(function (s) { return last.t - s.t <= 120; })[0] || samples[0];
      var v = last.t > first.t ? ((last.p - first.p) / (last.t - first.t)) * 1000 : 0;   // px per second along the axis
      var travel = o.travel();
      /* Far enough, or flicked hard enough. Pulling far and then flicking back the other way does not dismiss. */
      var dismiss = (offset > travel * 0.4 && v > -200) || v > 500;
      o.onEnd({ dismiss: dismiss, offset: offset, velocity: v, travel: travel });
    };
    o.handle.addEventListener("pointerup", end);
    o.handle.addEventListener("pointercancel", end);
  };
})();
