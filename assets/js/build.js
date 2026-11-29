/* The page builds itself as you scroll.
 *
 * The idea comes from the Swarm site, where a page is assembled just ahead of the reader by named cursors.
 * This is a restrained, original take on it. The finished page is in the DOM from the start. Below the fold,
 * headings are typed in (a mask follows the caret, the text is never split or replaced), frames are drawn with
 * a selection box and dropped into place, and everything else rises. Six cursors, named after the stack, do the work.
 *
 * It must never cost the reader anything:
 *  - Off for reduced motion, for print, and whenever the reader turns it off (footer switch, or the search palette).
 *  - Scrolling fast, jumping to a section or reloading mid-page completes everything at once. There is no blank page.
 *  - Only opacity, transform and a mask are used. Nothing is display:none or aria-hidden, so screen readers, find in
 *    page and keyboard focus still reach all of it, and focusing or pressing a held item completes it immediately.
 *  - Every item has a watchdog. Any error, or a run of very slow frames, completes the whole page and shuts this down.
 *  - The cursors are aria-hidden and pointer-events:none, so they can never block a click or a scroll.
 *
 * Layout is never touched, so nothing shifts while it runs.
 */
(function () {
  "use strict";

  var PF = (window.PF = window.PF || {});
  var doc = document;
  var KEY = "akj-build";

  /* ---------- Tuning ---------- */
  var NAMES = ["LangGraph", "Laravel", "Gemini", "Socket.IO", "Redis", "MySQL"];   // cursor n works for section colour n
  var SECTION_COLOR = { systems: 1, how: 2, skills: 3, experience: 4, resume: 5, contact: 6 };
  var MAX_LINES = 8;        // lines the typing mask can follow; longer text rises instead
  var FAST = 1900;          // px/s: scrolling faster than this just shows everything
  var LEAD = [70, 300];     // px below the fold where work starts, growing with scroll speed
  var STALE = 1800;         // ms a queued job may wait before it is completed instead of animated
  var START_DELAY = 900;    // ms after load, so the hero entrance plays alone
  var LINGER = 650;         // ms a cursor stays on stage after its job

  var B = (PF.build = {
    available: false,
    on: function () { return enabled; },
    /* A summary for tests and debugging */
    state: function () {
      return {
        enabled: enabled, pending: pending.length, queued: queue.length, running: running.length,
        cursors: cursors.filter(function (c) { return c && c.state !== "hidden"; }).length,
        cursorStates: cursors.map(function (c) { return c ? c.state : "-"; })
      };
    }
  });

  var units = [], pending = [], queue = [], running = [], cursors = [];
  var enabled = false, overlay = null, raf = 0, last = 0, slow = 0, startAt = 0;
  var vy = 0, lastY = 0, lastScrollAt = 0, vw = 0, vh = 0, maxRun = 3, sw = null;

  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var now = function () { return window.performance && performance.now ? performance.now() : Date.now(); };
  var drop = function (arr, x) { var i = arr.indexOf(x); if (i > -1) arr.splice(i, 1); };
  var tempo = function () { return clamp(1 + Math.abs(vy) / 1800, 1, 1.7); };

  var maskOK = !!(window.CSS && CSS.supports &&
    (CSS.supports("mask-image", "linear-gradient(#000,#000)") || CSS.supports("-webkit-mask-image", "linear-gradient(#000,#000)")));

  function systemAllows() {
    if (PF.reduce) return false;
    var mq = window.matchMedia && window.matchMedia("(prefers-reduced-motion: no-preference)");
    return !!(mq && mq.matches);
  }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(on) {
    try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch (e) { /* ignore */ }
  }

  /* ---------- What gets built, and how ---------- */
  function colorOf(el) {
    var f = el.closest(".file"), m = f && /\bc([1-6])\b/.exec(f.className);
    if (m) return +m[1];
    var s = el.closest(".sec");
    return (s && SECTION_COLOR[s.id]) || 1;
  }

  function register(el, kind, after) {
    if (!el || el.hasAttribute("data-b")) return;
    if (kind === "type" && !maskOK) kind = "rise";
    var u = { el: el, kind: kind, color: colorOf(el), state: "pending", timer: 0, queuedAt: 0, after: after || null, y: 0 };
    el._b = u;
    el.removeAttribute("data-reveal");          // the page builder owns this element now, so the plain reveal skips it
    el.setAttribute("data-b", kind);
    el.classList.add("b-hide");
    units.push(u);
  }

  function plan(belowOnly) {
    var seen = window.innerHeight;
    function add(sel, kind, after) {
      $$(sel).forEach(function (el) {
        if (belowOnly && el.getBoundingClientRect().top < seen) return;    // already on screen or behind: leave it as it is
        register(el, kind, after);
      });
    }
    var start = function (el) { if (PF.startStage) PF.startStage(el); };
    var S = ["#systems", "#how", "#skills", "#experience", "#contact"];
    var each = function (list, tail) { return list.map(function (s) { return s + " " + tail; }).join(","); };

    /* Section headers are typed: the label, the heading, then the line under it */
    add(each(S, ".eyebrow"), "type");
    add(each(S, ".sec-head h2"), "type");
    add(each(["#systems", "#how", "#skills", "#contact"], ".sec-head .lede"), "type");

    /* Each system row: its title is typed, its screens are drawn and dropped in, the rest rises */
    add(".file .file-text h3", "type");
    add(".file .stagebox", "place", start);
    add(".file .file-top, .file .file-sum, .file .facts > div, .file .chips, .file .link-btn", "rise");
    add(".file .track", "rise", start);
    add("#systems .ledger", "rise");

    /* Frames that hold a whole block are drawn the same way */
    add("#how .dossier, #resume .band, #contact .ask", "place");

    /* Lists and cards rise as they arrive */
    add("#skills .legend, #skills .skill, #experience .job, #contact .rows .row", "rise");

    /* Containers whose children are built individually must not also fade in as one block */
    $$(".file, .contact-grid").forEach(function (el) { el.removeAttribute("data-reveal"); });

    units.forEach(function (u) { u.y = u.el.getBoundingClientRect().top + (window.pageYOffset || 0); });
    pending = units.slice().sort(function (a, b) { return a.y - b.y; });
  }

  /* ---------- Finishing: the one place an element returns to its plain, natural state ---------- */
  function finishNow(u) {
    if (u.state === "done") return;
    var held = u.state === "pending" || u.state === "queued";
    u.state = "done";
    clearTimeout(u.timer);
    drop(pending, u);
    drop(queue, u);
    for (var i = running.length - 1; i >= 0; i--) {
      if (running[i].u === u) { var rec = running[i]; running.splice(i, 1); rec.job.stop(); free(rec.cur); }
    }
    var el = u.el;
    /* An item that never started should not animate to its natural look, and a running one must not be interrupted */
    if (held) el.classList.add("b-snap");
    el.classList.remove("b-hide", "b-go");
    el.removeAttribute("data-b");
    el.style.removeProperty("--bd");
    for (var n = 0; n < MAX_LINES; n++) {
      el.style.removeProperty("--x" + n); el.style.removeProperty("--t" + n); el.style.removeProperty("--h" + n);
    }
    if (u.kind === "type") $$(".hl", el).forEach(function (h) { h.classList.add("on"); });
    if (held) requestAnimationFrame(function () { el.classList.remove("b-snap"); });
    if (u.after) u.after(el);
    delete el._b;
  }

  /* ---------- Scheduling ---------- */
  function release(fast) {
    var lead = clamp(Math.abs(vy) * 0.4, LEAD[0], LEAD[1]), line = vh + lead, due = [], quiet = 0, i, u, r;
    for (i = 0; i < pending.length; i++) {
      u = pending[i];
      r = u.el.getBoundingClientRect();
      if (r.top > line) { if (++quiet > 6) break; continue; }
      quiet = 0;
      due.push({ u: u, behind: r.bottom < -40 });
    }
    var k = 0, t = now();
    due.forEach(function (d) {
      drop(pending, d.u);
      if (fast || d.behind) finishNow(d.u);
      else if (d.u.kind === "rise") startRise(d.u, k++);
      else { d.u.state = "queued"; d.u.queuedAt = t; queue.push(d.u); }
    });
  }

  function startRise(u, k) {
    var delay = Math.min(k, 6) * 70;
    u.state = "run";
    u.el.style.setProperty("--bd", delay + "ms");
    u.el.classList.add("b-go");
    u.el.classList.remove("b-hide");
    u.timer = setTimeout(function () { finishNow(u); }, 560 + delay + 140);
  }

  function pump(t) {
    while (queue.length && running.length < maxRun) {
      var u = queue[0], r = u.el.getBoundingClientRect();
      if (t - u.queuedAt > STALE || r.bottom < -40) { queue.shift(); finishNow(u); continue; }
      if (!launch(u, r)) break;
      queue.shift();
    }
  }

  function launch(u, r) {
    var cur = takeCursor(u.color, r);
    if (!cur) return false;
    var job = u.kind === "type" ? typeJob(u, cur) : placeJob(u, cur);
    if (!job) { free(cur); startRise(u, 0); return true; }       // could not be measured: let it rise instead
    u.state = "run";
    running.push({ u: u, cur: cur, job: job });
    u.timer = setTimeout(function () { finishNow(u); }, 6000);    // the watchdog
    return true;
  }

  /* A job frees its slot as soon as its own work is done. An element that is still easing in on its own keeps its
     hold on the page for a moment longer, so the entrance is never cut short. */
  function endJob(rec) {
    var u = rec.u, wait = rec.job.settle || 0;
    drop(running, rec);
    rec.job.stop();
    free(rec.cur);
    if (!wait) { finishNow(u); return; }
    u.state = "settling";
    clearTimeout(u.timer);
    u.timer = setTimeout(function () { finishNow(u); }, wait);
  }

  /* ---------- The overlay and its cursors ---------- */
  function ensureOverlay() {
    if (overlay) return;
    overlay = doc.createElement("div");
    overlay.id = "sw";
    overlay.setAttribute("aria-hidden", "true");
    doc.body.appendChild(overlay);
  }

  function cursorFor(i) {
    if (cursors[i]) return cursors[i];
    ensureOverlay();
    var el = doc.createElement("div");
    el.className = "sw-cur";
    el.style.setProperty("--c", "var(--sq" + (i + 1) + ")");
    el.innerHTML = '<svg viewBox="0 0 16 21" width="16" height="21" focusable="false"><path d="M1.2 1.2v15.6l4.2-3.9 2.7 6.5 2.7-1.1-2.7-6.4h5.6L1.2 1.2z"/></svg><span class="nm">' + NAMES[i] + "</span>";
    overlay.appendChild(el);
    cursors[i] = { i: i, el: el, state: "hidden", x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, dur: 0.5, timer: 0, flip: false };
    return cursors[i];
  }

  /* The preferred colour if it is free, then a cursor already on stage, then any other */
  function takeCursor(pref, r) {
    var best = -1, bestScore = -1, i, c, score;
    for (i = 0; i < NAMES.length; i++) {
      c = cursors[i];
      if (c && c.state !== "linger" && c.state !== "hidden") continue;     // busy, or already leaving
      score = (i === pref - 1 ? 2 : 0) + (c && c.state === "linger" ? 1 : 0);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) return null;
    c = cursorFor(best);
    clearTimeout(c.timer);
    if (c.state === "hidden") {
      /* New arrivals rise into view from below the fold, close to where they will work */
      c.x = clamp(r.left + r.width * 0.5 + (Math.random() - 0.5) * 360, 24, vw - 24);
      c.y = vh + 36;
      c.vx = c.vy = 0;
      c.tx = c.x; c.ty = vh - 40;
      draw(c);
      c.el.classList.add("on");
    }
    c.state = "busy";
    return c;
  }

  /* When its job ends a cursor lingers for a moment, then slips off the right edge */
  function free(c) {
    c.state = "linger";
    c.el.classList.remove("press");
    clearTimeout(c.timer);
    c.timer = setTimeout(function () {
      c.state = "leaving";
      c.tx = vw + 90; c.ty = clamp(c.y + 80, 30, vh - 30); c.dur = 0.6;
      wake();
      c.timer = setTimeout(function () {
        c.el.classList.remove("on");
        c.timer = setTimeout(function () { c.state = "hidden"; }, 240);
      }, 420);
    }, LINGER);
  }

  function aim(c, x, y, dur) {
    c.tx = clamp(x, 12, vw - 12);
    c.ty = clamp(y, 24, vh - 24);
    c.dur = dur;
  }
  /* Close enough and slowing: work starts as the cursor lands rather than a beat after */
  function arrived(c) {
    var dx = c.tx - c.x, dy = c.ty - c.y;
    return dx * dx + dy * dy < 1600 && c.vx * c.vx + c.vy * c.vy < 144400;
  }
  /* A hair under critical damping: it lands with a soft settle, and it can follow a target that is itself scrolling */
  function spring(c, dt) {
    var w0 = (2 * Math.PI) / c.dur, k = w0 * w0, d = 2 * 0.82 * w0;
    var n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, s;
    for (s = 0; s < n; s++) {
      c.vx += (-k * (c.x - c.tx) - d * c.vx) * h; c.x += c.vx * h;
      c.vy += (-k * (c.y - c.ty) - d * c.vy) * h; c.y += c.vy * h;
    }
  }
  function draw(c) {
    c.el.style.transform = "translate3d(" + c.x.toFixed(1) + "px," + c.y.toFixed(1) + "px,0)";
    var f = c.x > vw - 150;
    if (f !== c.flip) { c.flip = f; c.el.classList.toggle("flip", f); }
  }

  /* ---------- Typing ---------- */
  /* One rectangle per line of text, relative to the element, so the mask and the caret can follow the text exactly */
  function measure(el) {
    var rg = doc.createRange();
    rg.selectNodeContents(el);
    var base = el.getBoundingClientRect(), lines = [];
    Array.prototype.forEach.call(rg.getClientRects(), function (q) {
      if (q.width < 1 || q.height < 4) return;
      var mid = (q.top + q.bottom) / 2, L = null, j;
      for (j = 0; j < lines.length; j++) {
        if (Math.abs(lines[j].mid - mid) < Math.min(q.height, lines[j].h) * 0.45) { L = lines[j]; break; }
      }
      if (!L) { lines.push({ mid: mid, l: q.left, r: q.right, t: q.top, b: q.bottom, h: q.height }); return; }
      L.l = Math.min(L.l, q.left); L.r = Math.max(L.r, q.right); L.t = Math.min(L.t, q.top); L.b = Math.max(L.b, q.bottom);
    });
    lines.sort(function (a, b) { return a.t - b.t; });
    return lines.map(function (L) { return { x: L.l - base.left, w: L.r - L.l, y: L.t - base.top, h: L.b - L.t }; });
  }

  function typeJob(u, c) {
    var el = u.el, lines = measure(el), total = 0;
    if (!lines.length || lines.length > MAX_LINES) return null;
    lines.forEach(function (l, i) {
      l.from = total; total += l.w; l.cur = "";
      el.style.setProperty("--t" + i, (l.y - 4).toFixed(1) + "px");
      el.style.setProperty("--h" + i, (l.h + 8).toFixed(1) + "px");
    });
    var chars = (el.textContent || "").replace(/\s+/g, " ").trim().length;
    var pace = tempo(), dur = clamp(0.16 + chars * 0.019, 0.3, 1.1) / pace;
    var caret = doc.createElement("i");
    caret.className = "sw-caret";
    caret.style.setProperty("--c", "var(--sq" + (c.i + 1) + ")");
    var phase = 0, t = 0;

    function setReveal(L) {
      var k = 0;
      lines.forEach(function (l, i) {
        var x = L >= l.from + l.w ? "calc(100% + 20px)" : L > l.from ? (l.x + (L - l.from)).toFixed(1) + "px" : "0px";
        if (x !== l.cur) { el.style.setProperty("--x" + i, x); l.cur = x; }
        if (L >= l.from) k = i;
      });
      return k;
    }
    function place(r, L) {
      var k = 0, i;
      for (i = 0; i < lines.length; i++) if (L >= lines[i].from) k = i;
      var l = lines[k], cx = l.x + clamp(L - l.from, 0, l.w);
      caret.style.height = (l.h * 0.84).toFixed(1) + "px";
      caret.style.transform = "translate3d(" + (r.left + cx).toFixed(1) + "px," + (r.top + l.y + l.h * 0.08).toFixed(1) + "px,0)";
      aim(c, r.left + cx + 7, r.top + l.y + l.h * 0.62, 0.24);
    }

    return {
      update: function (dt) {
        var r = el.getBoundingClientRect(), l0 = lines[0];
        if (phase === 0) {                                  // fly to the start of the text
          aim(c, r.left + l0.x + 6, r.top + l0.y + l0.h * 0.62, 0.45);
          t += dt;
          if ((arrived(c) && r.top < vh - 24) || t > 1.4) {
            phase = 1; t = 0;
            ensureOverlay(); overlay.appendChild(caret);
            place(r, 0);
          }
          return false;
        }
        if (phase === 1) {                                  // type: a little uneven, quick in the middle, soft at the end
          t += dt;
          var p = clamp(t / dur, 0, 1), e = 0.5 * p + 0.5 * p * p * (3 - 2 * p), L = e * total;
          setReveal(L);
          place(r, L);
          if (p >= 1) {
            phase = 2; t = 0;
            $$(".hl", el).forEach(function (h) { h.classList.add("on"); });     // the highlighter sweeps in behind the key words
          }
          return false;
        }
        place(r, total);                                    // a beat with the caret at the end, then the cursor moves on
        t += dt;
        return t > 0.18;
      },
      stop: function () { if (caret.parentNode) caret.parentNode.removeChild(caret); }
    };
  }

  /* ---------- Drawing a frame ---------- */
  /* The box grows by width and height, but everything inside it is placed with transforms, so no element in the
     overlay ever changes its layout position and nothing registers as a layout shift. */
  var HANDLES = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];

  function makeBox(c) {
    ensureOverlay();
    var el = doc.createElement("div");
    el.className = "sw-box";
    el.style.setProperty("--c", "var(--sq" + (c.i + 1) + ")");
    el.innerHTML = '<s class="g gx"></s><s class="g gy"></s>' + HANDLES.map(function () { return '<i class="h"></i>'; }).join("") + '<b class="dim"></b>';
    overlay.appendChild(el);
    return { el: el, handles: $$(".h", el), dim: el.lastChild, text: "" };
  }

  function placeJob(u, c) {
    var el = u.el, box = makeBox(c), phase = 0, t = 0, pace = tempo(), gone = false;

    /* The layout rectangle, ignoring the small scale an item carries before it lands */
    function geo() {
      var r = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      return { l: r.left + r.width / 2 - w / 2, t: r.top + r.height / 2 - h / 2, w: w, h: h };
    }
    function put(g, e) {
      var w = g.w * e, h = g.h * e, s = Math.round(w) + " × " + Math.round(h);
      box.el.style.transform = "translate3d(" + g.l.toFixed(1) + "px," + g.t.toFixed(1) + "px,0)";
      box.el.style.width = w.toFixed(1) + "px";
      box.el.style.height = h.toFixed(1) + "px";
      box.handles.forEach(function (n, i) {
        n.style.transform = "translate3d(" + (HANDLES[i][0] * w).toFixed(1) + "px," + (HANDLES[i][1] * h).toFixed(1) + "px,0)";
      });
      box.dim.style.transform = "translate3d(" + (w / 2).toFixed(1) + "px," + (h + 12).toFixed(1) + "px,0) translateX(-50%)";
      if (s !== box.text) { box.dim.textContent = s; box.text = s; }
    }
    function land() {
      el.classList.add("b-go");
      el.classList.remove("b-hide");
      if (u.after) u.after(el);
    }

    return {
      settle: 340,                                          // the entrance transition outlasts the job by about this much
      update: function (dt) {
        var g = geo();
        if (phase === 0) {                                  // fly to the top left corner
          aim(c, g.l + 2, g.t + 2, 0.45);
          t += dt;
          if ((arrived(c) && g.t < vh - 24) || t > 1.4) {
            phase = 1; t = 0;
            put(g, 0);
            box.el.classList.add("on");
            c.el.classList.add("press");
          }
          return false;
        }
        if (phase === 1) {                                  // press and drag out to the opposite corner
          t += dt;
          var p = clamp(t / (0.55 / pace), 0, 1), e = 1 - Math.pow(1 - p, 3);
          put(g, e);
          aim(c, g.l + g.w * e, g.t + g.h * e, 0.2);
          if (p >= 1) { phase = 2; t = 0; c.el.classList.remove("press"); land(); }
          return false;
        }
        put(g, 1);                                          // hold the frame while the screen lands, then let go
        aim(c, g.l + g.w - 4, g.t + g.h - 4, 0.3);
        t += dt;
        return t > 0.3;
      },
      stop: function () {
        c.el.classList.remove("press");
        if (gone) return;
        gone = true;
        box.el.classList.remove("on");                      // the frame fades on its own and is removed afterwards
        setTimeout(function () { if (box.el.parentNode) box.el.parentNode.removeChild(box.el); }, 260);
      }
    };
  }

  /* ---------- The loop ---------- */
  function step(t) {
    var dt = last ? (t - last) / 1000 : 0.016;
    last = t;
    if (dt > 1) dt = 0.016;                                 // the tab was in the background; not a slow frame
    else if (dt > 0.1) { if (++slow > 4) { shutdown("slow"); return; } }
    else if (slow > 0) slow -= 0.25;
    dt = Math.min(dt, 0.034);

    var y = window.pageYOffset || 0, jump = Math.abs(y - lastY) > vh * 1.1;
    /* A mouse wheel notch lands as one big step in one frame, so speed is smoothed over ~180 ms instead of read per frame.
       Otherwise a gentle read would look like a fling and skip the show. */
    vy += ((y - lastY) / Math.max(dt, 0.001) - vy) * (1 - Math.exp(-dt / 0.18));
    lastY = y;

    if (t >= startAt) { release(jump || Math.abs(vy) > FAST); pump(t); }
    for (var i = running.length - 1; i >= 0; i--) {
      if (running[i] && running[i].job.update(dt)) endJob(running[i]);
    }
    cursors.forEach(function (c) {
      if (!c || c.state === "hidden") return;
      spring(c, dt);
      draw(c);
    });
  }

  function busy(t) {
    if (running.length || queue.length || t - lastScrollAt < 240) return true;
    return cursors.some(function (c) { return c && c.state !== "hidden"; });
  }

  function loop(t) {
    raf = 0;
    if (!enabled) return;
    try { step(t); } catch (err) { shutdown("error"); return; }
    if (!enabled) return;
    if (busy(t)) raf = requestAnimationFrame(loop);
    else { last = 0; vy = 0; }
  }

  function wake() { if (enabled && !raf) raf = requestAnimationFrame(loop); }

  /* ---------- Events ---------- */
  function onScroll() { lastScrollAt = now(); wake(); }
  function onResize() { vw = window.innerWidth; vh = window.innerHeight; maxRun = vw <= 560 ? 2 : 3; wake(); }
  /* Focusing or pressing something that is still being built completes it first, so focus is never on something unseen */
  function grab(e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-b]") : null;
    if (el && el._b) finishNow(el._b);
  }
  function listen(on) {
    var f = on ? "addEventListener" : "removeEventListener";
    window[f]("scroll", onScroll, { passive: true });
    window[f]("resize", onResize);
    doc[f]("focusin", grab, true);
    doc[f]("pointerdown", grab, true);
  }

  /* ---------- Start, stop, switch ---------- */
  function start(belowOnly) {
    try {
      vw = window.innerWidth; vh = window.innerHeight;
      maxRun = vw <= 560 ? 2 : 3;
      lastY = window.pageYOffset || 0; vy = 0; last = 0; slow = 0;
      startAt = now() + (belowOnly ? 0 : START_DELAY);
      plan(belowOnly);
      enabled = true;
      listen(true);
      setTimeout(wake, belowOnly ? 0 : START_DELAY + 30);
    } catch (err) {
      shutdown("init");
    }
  }

  function shutdown() {
    enabled = false;
    listen(false);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    units.slice().forEach(function (u) {
      try { finishNow(u); } catch (e) {
        u.el.classList.remove("b-hide", "b-go");
        u.el.removeAttribute("data-b");
      }
    });
    units = []; pending = []; queue = []; running = [];
    cursors.forEach(function (c) { if (c) clearTimeout(c.timer); });
    cursors = [];
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    paint();
  }

  function paint() {
    if (!sw) return;
    sw.hidden = !B.available;
    sw.setAttribute("aria-checked", String(enabled));
  }

  B.toggle = function () {
    if (!B.available) return;
    if (enabled) { store(false); shutdown("user"); }
    else { store(true); start(true); }
    paint();
  };

  B.init = function () {
    if (!systemAllows()) return;                            // reduced motion: nothing is registered and the switch stays hidden
    B.available = true;
    sw = doc.getElementById("buildSw");
    if (sw) sw.addEventListener("click", B.toggle);
    var mq = window.matchMedia("(prefers-reduced-motion: no-preference)");
    var onChange = function () { if (!systemAllows()) { B.available = false; shutdown("reduce"); } };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
    if (stored() === "off") { paint(); return; }
    start(false);
    paint();
  };
})();
