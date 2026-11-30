/* The page builds itself as you scroll.
 *
 * The idea comes from the Swarm site, where a page is assembled just ahead of the reader by named cursors. This is a
 * restrained, original take on it. The finished page is in the DOM from the start. Below the fold, headings are typed
 * in (a mask follows the caret, the text is never split or replaced), frames are drawn with a selection box and dropped
 * into place, and everything else rises. A crew of cursors, named after the stack, does the work.
 *
 * What makes it read as natural rather than staged:
 *  - The work happens in the visible lower third of the screen, not at its edge, and a cursor's label never sits on the
 *    text it is typing.
 *  - The crew lives in the page, not on the glass. Cursors, carets and selection boxes are positioned in document space,
 *    so while you scroll they stay glued to the text they are working on instead of trailing it by a frame.
 *  - Agents are present between jobs: a small flock arrives from the side when a stretch of the page starts building, waits
 *    in a loose line while you scroll, hops to the next thing when it comes into reach, and leaves once the page is done.
 *  - A heading of several lines is shared out: each agent types its own lines at the same time, like people editing one
 *    document, so the longer the text the more cursors you see and the sooner it is finished.
 *  - Neighbouring work is taken in turn, so labels never pile up.
 *  - Speed follows you. A gentle scroll gets the full show, a fast one gets a short fade, a jump gets nothing at all.
 *
 * It must never cost the reader anything:
 *  - Off for reduced motion, for print, and whenever the reader turns it off (footer switch, or the search palette).
 *  - Scrolling fast, jumping to a section or reloading mid-page completes everything at once. There is no blank page.
 *  - Only opacity, transform and a mask are used. Nothing is display:none or aria-hidden, so screen readers, find in
 *    page and keyboard focus still reach all of it, and focusing or pressing a held item completes it immediately.
 *  - Every item has a watchdog. Any error, or a run of very slow frames, completes the whole page and shuts this down.
 *  - The overlay is aria-hidden and pointer-events:none, so it can never block a click or a scroll.
 *
 * Layout is never touched, so nothing shifts while it runs.
 */
(function () {
  "use strict";

  var PF = (window.PF = window.PF || {});
  var doc = document;
  var KEY = "akj-build";

  /* ---------- Tuning ---------- */
  /* Ten names, six colours: an agent wears the colour of the section it prefers (colour = index % 6 + 1). Which ten are on
     stage rotates, so a long scroll meets different names. How many can be on stage at once depends on the screen (sizeUp). */
  var NAMES = ["LangGraph", "Laravel", "Gemini", "Socket.IO", "Redis", "MySQL", "n8n", "MCP", "Vue", "Queues"];
  var SECTION_COLOR = { systems: 1, how: 2, skills: 3, experience: 4, resume: 5, contact: 6 };
  var MAX_LINES = 8;        // lines the typing mask can follow; longer text rises instead
  var FAST = 1900;          // px/s: scrolling faster than this just shows everything
  var ENTER = 0.9;          // work on a block starts once its top passes this fraction of the viewport height
  var LOUNGE = 0.8;         // where idle agents wait, as a fraction of the viewport height
  var LEAD = [80, 420];     // px below the entry line where agents are sent ahead, growing with scroll speed
  var STALE = 1800;         // ms a queued job may wait before it is completed instead of animated
  var START_DELAY = 900;    // ms after load, so the hero entrance plays alone
  var STAY = 2000;          // ms an idle crew waits for more work before leaving (shorter on a phone, where it would sit over text)
  var SPACE = 34;           // px of vertical room an agent needs around its work, so labels never pile up
  var ROOM_X = 240;         // ...unless the other agent is at least this far to the side
  var MAX_ACCEL = 90000;    // px/s²: an agent never accelerates harder than this, so it never jerks
  var MAX_SPEED = 3400;     // px/s: nor faster than this, so a long trip is a glide, not a blur

  var B = (PF.build = {
    available: false,
    on: function () { return enabled; },
    /* A summary for tests and debugging */
    state: function () {
      return {
        enabled: enabled, pending: pending.length, queued: queue.length, running: running.length,
        cursors: crew.filter(function (c) { return c && c.mode !== "away"; }).length,
        working: busyAgents(), cap: maxCrew,
        cursorStates: crew.map(function (c) { return c ? c.mode : "-"; })
      };
    },
    /* Tests may set these to arrays: every cursor's position per frame, and the life of each item (queued, launched, ...) */
    trace: null,
    events: null
  });
  function note(what, u, agent) {
    if (B.events) B.events.push({ t: now(), what: what, id: u.el.id || (u.el.textContent || "").trim().slice(0, 24), kind: u.kind, agent: agent });
  }

  var units = [], pending = [], queue = [], running = [], crew = [];
  var enabled = false, overlay = null, raf = 0, last = 0, slow = 0, startAt = 0, first = true, lastFlock = 0;
  var vy = 0, lastY = 0, lastScrollAt = 0, lastWork = 0, vw = 0, vh = 0, sy = 0, sx = 0, sw = null;
  var maxCrew = 3, typists = 2, flockSize = 2, stay = STAY, lounge = LOUNGE, loungeFrom = 0.2, loungeTo = 0.8;

  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var now = function () { return window.performance && performance.now ? performance.now() : Date.now(); };
  var drop = function (arr, x) { var i = arr.indexOf(x); if (i > -1) arr.splice(i, 1); };
  var tempo = function () { return clamp(1 + Math.abs(vy) / 1800, 1, 1.7); };
  var still = function () { return Math.abs(vy) < 40; };
  var hue = function (i) { return (i % 6) + 1; };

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
  /* quick: the element is on screen and was held back, so it fades in briefly instead of popping */
  function finishNow(u, quick) {
    if (u.state === "done") return;
    note(u.state === "pending" || u.state === "queued" ? "skipped" : "done", u);
    var held = u.state === "pending" || u.state === "queued";
    u.state = "done";
    clearTimeout(u.timer);
    drop(pending, u);
    drop(queue, u);
    for (var i = running.length - 1; i >= 0; i--) {
      if (running[i].u === u) { var rec = running[i]; running.splice(i, 1); rec.job.stop(); release_(rec); }
    }
    var el = u.el, fade = held && quick && u.kind !== "type";
    /* An item that never started should not animate to its natural look, and a running one must not be interrupted */
    if (held) el.classList.add(fade ? "b-quick" : "b-snap");
    el.classList.remove("b-hide", "b-go");
    el.removeAttribute("data-b");
    el.style.removeProperty("--bd");
    for (var n = 0; n < MAX_LINES; n++) {
      el.style.removeProperty("--x" + n); el.style.removeProperty("--t" + n); el.style.removeProperty("--h" + n);
    }
    if (u.kind === "type") $$(".hl", el).forEach(function (h) { h.classList.add("on"); });
    if (held) {
      if (fade) setTimeout(function () { el.classList.remove("b-quick"); }, 300);
      else requestAnimationFrame(function () { el.classList.remove("b-snap"); });
    }
    if (u.after) u.after(el);
    delete el._b;
  }
  /* Every agent of a job goes back to waiting (an agent already sent elsewhere is left alone) */
  function release_(rec) { rec.curs.forEach(function (c) { park(c, rec.job); }); }

  /* ---------- Scheduling ---------- */
  /* Blocks that need an agent are noticed a little before they arrive, so someone is already on the way. Blocks that just
     rise wait until they are actually coming in, because an entrance nobody sees is no entrance. */
  function release(fast) {
    var lead = clamp(Math.abs(vy) * 0.6, LEAD[0], LEAD[1]);
    var lineJob = vh * ENTER + lead, lineRise = vh * ENTER + 24, due = [], quiet = 0, i, u, r;
    for (i = 0; i < pending.length; i++) {
      u = pending[i];
      r = u.el.getBoundingClientRect();
      if (r.top > (u.kind === "rise" ? lineRise : lineJob)) { if (++quiet > 6) break; continue; }
      quiet = 0;
      due.push({ u: u, behind: r.bottom < -40 });
    }
    /* Reloading part way down the page: what is on screen is shown at once, only what is below it is built */
    var restored = first && sy > 8, k = 0, t = now();
    first = false;
    due.forEach(function (d) {
      drop(pending, d.u);
      if (fast || restored || d.behind) finishNow(d.u, !restored && !d.behind);
      else if (d.u.kind === "rise") startRise(d.u, k++);
      else { d.u.state = "queued"; d.u.queuedAt = t; queue.push(d.u); note("queued", d.u); }
    });
  }

  function startRise(u, k) {
    var delay = Math.min(k, 5) * 60;
    u.state = "run";
    u.el.style.setProperty("--bd", delay + "ms");
    u.el.classList.add("b-go");
    u.el.classList.remove("b-hide");
    u.timer = setTimeout(function () { finishNow(u); }, 560 + delay + 140);
  }

  /* Agents take work in turn where it would crowd: nothing starts within SPACE of another agent's work, unless that is well
     off to the side. Order matters too. An item that has to wait keeps its place, so a later item beside it cannot jump the
     queue and leave a headline blank while the text around it is already written. */
  function crowds(f, g) { return Math.abs(f.y - g.y) < SPACE && Math.abs(f.x - g.x) < ROOM_X; }
  function roomFor(f, waiting) {
    var i, j, fs;
    for (i = 0; i < running.length; i++) {
      fs = running[i].job.focus();
      for (j = 0; j < fs.length; j++) if (crowds(f, fs[j])) return false;
    }
    for (i = 0; i < waiting.length; i++) if (crowds(f, waiting[i])) return false;
    return true;
  }

  function pump(t) {
    var waiting = [], i, u, r, f, res;
    /* A stretch of the page is about to be built: a small flock arrives together, so it never starts with one lone cursor */
    if (queue.length && stageCount() < flockSize && now() - lastFlock > 2500) flock();
    for (i = 0; i < queue.length; i++) {
      u = queue[i]; r = u.el.getBoundingClientRect();
      /* Waited too long, or already risen into the upper part of the screen unbuilt: show it now rather than leave a hole */
      if (t - u.queuedAt > STALE || r.bottom < -40 || r.top < vh * 0.28) { queue.splice(i--, 1); finishNow(u, r.bottom > 0); continue; }
      f = { x: r.left + 6, y: r.top + 24 };
      if (!roomFor(f, waiting)) { waiting.push(f); continue; }
      /* While something is waiting beside a busy agent, keep one agent free for it */
      if (busyAgents() >= maxCrew - (waiting.length ? 1 : 0)) break;
      res = launch(u, r, Math.min(queue.length - 1, 1));
      if (res === null) break;                       // every agent is busy
      queue.splice(i--, 1);
    }
  }

  /* true: started. false: could not be measured, so it rises instead. null: no agent free. */
  function launch(u, r, reserve) {
    if (!canTake()) return null;
    var lines = null, want = 1;
    if (u.kind === "type") {
      lines = measure(u.el);
      if (!lines.length || lines.length > MAX_LINES) { startRise(u, 0); return false; }
      want = Math.min(lines.length, typists);            // a text of several lines gets several agents
    }
    var cs = takeAgents(u, r, want, reserve);
    if (!cs.length) return null;
    var job = u.kind === "type" ? typeJob(u, cs, lines) : placeJob(u, cs[0]);
    if (!job) { cs.forEach(function (c) { park(c); }); startRise(u, 0); return false; }
    u.state = "run"; note("launched", u);
    job.agents.forEach(function (c) { c.mode = "go"; c.page = true; c.cx = c.x; c.cy = c.y; c.owner = job; });
    running.push({ u: u, curs: job.agents, job: job, t0: now() });
    u.timer = setTimeout(function () { finishNow(u); }, 6000);    // the watchdog
    lastWork = now();
    return true;
  }

  /* A job frees its agents as soon as its own work is done. An element that is still easing in on its own keeps its
     hold on the page for a moment longer, so the entrance is never cut short. */
  function endJob(rec) {
    var u = rec.u, wait = rec.job.settle || 0;
    drop(running, rec);
    rec.job.stop();
    release_(rec);
    if (!wait) { finishNow(u); return; }
    u.state = "settling";
    clearTimeout(u.timer);
    u.timer = setTimeout(function () { finishNow(u); }, wait);
  }

  /* ---------- The crew ---------- */
  function ensureOverlay() {
    if (!overlay) {
      overlay = doc.createElement("div");
      overlay.id = "sw";
      overlay.setAttribute("aria-hidden", "true");
      doc.body.appendChild(overlay);
    }
    /* The overlay is as tall as the page so its contents scroll with the text, on the compositor, with no lag */
    overlay.style.height = "0px";
    var h = Math.max(doc.documentElement.scrollHeight, doc.body ? doc.body.scrollHeight : 0);
    overlay.style.height = h + "px";
  }

  function agentFor(i) {
    if (crew[i]) return crew[i];
    ensureOverlay();
    var el = doc.createElement("div");
    el.className = "sw-cur";
    el.setAttribute("data-a", i);
    el.style.setProperty("--c", "var(--sq" + hue(i) + ")");
    el.innerHTML = '<svg viewBox="0 0 16 21" width="16" height="21" focusable="false"><path d="M1.2 1.2v15.6l4.2-3.9 2.7 6.5 2.7-1.1-2.7-6.4h5.6L1.2 1.2z"/></svg><span class="nm">' + NAMES[i] + "</span>";
    overlay.appendChild(el);
    crew[i] = { i: i, el: el, mode: "away", page: false, owner: null, used: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, cx: 0, cy: 0, soft: 0, dur: 0.6, seed: Math.random() * 6.28, timer: 0, flip: false, up: false };
    return crew[i];
  }

  var onStage = function (c) { return c && (c.mode === "idle" || c.mode === "go" || c.mode === "work"); };
  var working = function (c) { return c && (c.mode === "go" || c.mode === "work"); };
  function stageCount() { var n = 0; crew.forEach(function (c) { if (onStage(c)) n++; }); return n; }
  function busyAgents() { var n = 0; crew.forEach(function (c) { if (working(c)) n++; }); return n; }
  /* Someone is waiting on stage, or there is room for another to arrive */
  function canTake() {
    var i;
    for (i = 0; i < crew.length; i++) if (crew[i] && crew[i].mode === "idle") return true;
    return busyAgents() < maxCrew;
  }

  /* Idle agents wait in a loose line across the lower third, each in its own slot (the slots alternate a little in height),
     drifting a little like a hand on a mouse */
  function slotOf(c) {
    var k = 0, i;
    for (i = 0; i < crew.length; i++) if (crew[i] && crew[i] !== c && crew[i].i < c.i && onStage(crew[i])) k++;
    return Math.min(k, maxCrew - 1);
  }
  function loungeX(c, slot) {
    return vw * (maxCrew < 2 ? 0.5 : loungeFrom + (loungeTo - loungeFrom) * slot / (maxCrew - 1));
  }

  /* An agent arrives from the right edge, somewhere in the lower half of the screen. k staggers a flock. */
  function summon(c, k) {
    k = k || 0;
    clearTimeout(c.timer);
    c.x = vw + 34 + k * 56;
    c.y = sy + vh * (0.5 + ((k * 0.13 + Math.random() * 0.14) % 0.3));
    c.vx = c.vy = 0;
    c.mode = "idle"; c.page = false; c.owner = null; c.used = now();
    c.el.classList.add("on");
    draw(c);
  }

  /* An agent that is not on stage, one that wears the wanted colour first, and the one that has rested longest */
  function freshAgent(color) {
    var pick = -1, i, c, pass;
    for (pass = 0; pass < 2 && pick < 0; pass++) {
      for (i = 0; i < NAMES.length; i++) {
        c = crew[i];
        if (c && c.mode !== "away") continue;
        if (pass === 0 && color && hue(i) !== color) continue;
        if (pick < 0 || (c ? c.used : 0) < (crew[pick] ? crew[pick].used : 0)) pick = i;
      }
    }
    return pick < 0 ? null : agentFor(pick);
  }

  /* An idle agent near the target if there is one, otherwise a new arrival, otherwise nobody is free yet */
  function takeAgent(u, r) {
    var best = null, bestScore = -1e9, i, c, score;
    for (i = 0; i < crew.length; i++) {
      c = crew[i];
      if (!c || c.mode !== "idle") continue;
      score = (hue(i) === u.color ? 50 : 0) - Math.abs(c.y - (sy + r.top)) * 0.05;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (!best) {
      if (busyAgents() >= maxCrew) return null;
      best = freshAgent(u.color);
      if (!best) return null;
      summon(best);
    }
    best.mode = "go";                                      // taken: nobody else may pick it
    return best;
  }
  /* The first agent is always found if anyone is free. More join only from what other waiting work does not need. */
  function takeAgents(u, r, n, reserve) {
    var out = [], c;
    while (out.length < n) {
      if (out.length >= 1 && maxCrew - busyAgents() - reserve < 1) break;
      c = takeAgent(u, r);
      if (!c) break;
      out.push(c);
    }
    return out;
  }

  /* A flock arrives together when a stretch of the page is about to build */
  function flock() {
    var have = stageCount(), color = queue.length ? queue[0].color : 0, k = 0, c;
    lastFlock = now();
    while (have < flockSize && have < maxCrew) {
      c = freshAgent(have === 0 ? color : 0);
      if (!c) break;
      summon(c, k++);
      have++;
    }
  }

  /* Back to waiting. The agent stays on stage for a while in case more is coming. owner: only if it still belongs to this job */
  function park(c, owner) {
    if (!c || (owner && c.owner !== owner)) return;
    c.owner = null; c.mode = "idle"; c.page = false; c.noflip = false; c.soft = 0; c.held = false;
    c.el.classList.remove("press", "typing");
    c.el.style.removeProperty("--ly");
    c.el.style.removeProperty("--lx");
    c.used = lastWork = now();
  }

  /* No more work: the agent slips off the right edge */
  function leave(c) {
    clearTimeout(c.timer);
    c.mode = "exit"; c.page = false;
    c.tx = vw + 80; c.ty = c.y + 70; c.dur = 0.62;
    c.timer = setTimeout(function () {
      c.el.classList.remove("on");
      c.timer = setTimeout(function () { c.mode = "away"; }, 260);
    }, 480);
  }

  function aim(c, x, y, dur) {
    /* Targets are kept inside the visible band, so an agent can wait at the edge for something still coming in. Several
       agents waiting for the same text would all stand on the same spot, so each one waits a step above the last. */
    var floor = sy + vh - 50, held = y > floor, rank = 0, i;
    if (held) for (i = 0; i < crew.length; i++) if (crew[i] && crew[i] !== c && crew[i].i < c.i && crew[i].held) rank++;
    c.held = held;
    c.tx = clamp(x, 14, vw - 14);
    c.ty = clamp(y, sy + 30, floor - rank * 30);
    c.dur = dur;
  }
  /* Close enough and slowing: work starts as the agent lands rather than a beat after */
  function arrived(c) {
    var dx = c.tx - c.x, dy = c.ty - c.y;
    return dx * dx + dy * dy < 1300 && c.vx * c.vx + c.vy * c.vy < 144400;
  }
  /* A hair under critical damping: a soft settle that can follow a moving target. While travelling the vertical axis is a
     touch slower than the horizontal, which bends the path into a gentle arc instead of a ruler line. */
  function spring(c, dt, t) {
    var go = c.mode === "go" || c.soft > t, gx = c.tx, gy = c.ty;
    if (go) {
      /* A soft launch: the spring chases a point that itself eases toward the real target, so a trip starts gently
         (no instant kick) and ends gently, like a hand moving a mouse. */
      var a = 1 - Math.exp(-dt / Math.max(0.05, c.dur * 0.22));
      c.cx += (c.tx - c.cx) * a; c.cy += (c.ty - c.cy) * a;
      gx = c.cx; gy = c.cy;
    } else { c.cx = c.x; c.cy = c.y; }
    var wx = (2 * Math.PI) / c.dur, wy = (2 * Math.PI) / (go ? c.dur * 1.14 : c.dur);
    var kx = wx * wx, dx = 2 * 0.82 * wx, ky = wy * wy, dy = 2 * 0.82 * wy;
    var n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, s, ax, ay, am;
    for (s = 0; s < n; s++) {
      ax = -kx * (c.x - gx) - dx * c.vx;
      ay = -ky * (c.y - gy) - dy * c.vy;
      /* However suddenly the target moves, the agent never accelerates harder than a hand plausibly could */
      am = Math.sqrt(ax * ax + ay * ay);
      if (am > MAX_ACCEL) { ax *= MAX_ACCEL / am; ay *= MAX_ACCEL / am; }
      c.vx += ax * h; c.vy += ay * h;
      am = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
      if (am > MAX_SPEED) { c.vx *= MAX_SPEED / am; c.vy *= MAX_SPEED / am; }
      c.x += c.vx * h; c.y += c.vy * h;
    }
  }
  /* How long a trip takes, fixed when it starts: a long way is not a faster way */
  function trip(c, x, y) { return clamp(0.4 + Math.hypot(x - c.x, y - c.y) * 0.00032, 0.5, 0.95); }
  function draw(c) {
    c.el.style.transform = "translate3d(" + c.x.toFixed(1) + "px," + c.y.toFixed(1) + "px,0)";
    /* The label stays on screen: it swaps sides near the right edge and goes above the arrow near the bottom */
    var f = !c.noflip && c.x > vw - 190, up = !c.noflip && c.y - sy > vh - 66, wait = c.mode === "idle";
    if (f !== c.flip) { c.flip = f; c.el.classList.toggle("flip", f); }
    if (up !== c.up) { c.up = up; c.el.classList.toggle("up", up); }
    if (wait !== c.wait) { c.wait = wait; c.el.classList.toggle("idle", wait); }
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

  /* One block of text, typed by one agent or by several: the lines are dealt out in runs, so each agent has its own stretch
     of the text and they all type at once, at the same speed. */
  function typeJob(u, cs, lines) {
    var el = u.el, total = 0, J;
    lines.forEach(function (l, i) {
      l.from = total; total += l.w; l.cur = "";
      el.style.setProperty("--t" + i, (l.y - 4).toFixed(1) + "px");
      el.style.setProperty("--h" + i, (l.h + 8).toFixed(1) + "px");
    });
    var chars = (el.textContent || "").replace(/\s+/g, " ").trim().length;
    var pace = tempo(), dur = clamp(0.16 + chars * 0.019, 0.3, 1.1) / pace, speed = total / dur, budgeted = false, hl = false;
    var n = Math.min(cs.length, lines.length), per = Math.ceil(lines.length / n), workers = [], used = [], i, j, idx;

    function worker(c, run) {
      var caret = doc.createElement("i");
      caret.className = "sw-caret";
      caret.setAttribute("data-a", c.i);
      caret.style.setProperty("--c", "var(--sq" + hue(c.i) + ")");
      return { c: c, run: run, k: 0, t: 0, d: 0, phase: 0, fd: 0, caret: caret };
    }
    for (i = 0; i < cs.length; i++) {
      idx = [];
      for (j = i * per; j < Math.min(lines.length, (i + 1) * per); j++) idx.push(j);
      if (!idx.length) { park(cs[i]); continue; }       // more agents than runs: this one is not needed
      used.push(cs[i]);
      workers.push(worker(cs[i], idx));
    }

    /* The element's corner in document space */
    function origin() { var r = el.getBoundingClientRect(); return { x: r.left + sx, y: r.top + sy, top: r.top }; }
    var lineOf = function (w) { return lines[w.run[Math.min(w.k, w.run.length - 1)]]; };
    var lineDur = function (l) { return clamp(l.w / speed, 0.22, 1.2); };

    function reveal(i, e) {
      var l = lines[i], x = e >= 1 ? "calc(100% + 20px)" : e > 0 ? (l.x + e * l.w).toFixed(1) + "px" : "0px";
      if (x !== l.cur) { el.style.setProperty("--x" + i, x); l.cur = x; }
    }
    /* The caret sits on the text and the arrow points at it from just below. The name label rides beside the caret, level with
       the line and over text that is not written yet, so it never covers the lines under it. Near the right edge it moves
       below the line instead of flipping across what has been typed. */
    function place(w, o, e) {
      var c = w.c, l = lineOf(w), cx = l.x + e * l.w;
      w.caret.style.height = (l.h * 0.84).toFixed(1) + "px";
      w.caret.style.transform = "translate3d(" + (o.x + cx).toFixed(1) + "px," + (o.y + l.y + l.h * 0.08).toFixed(1) + "px,0)";
      var tx = o.x + cx + 3, ty = o.y + l.y + l.h + 3;
      /* Tight while the caret creeps along a line, and a slow swoop for the long hop back to the start of the next one */
      var hop = Math.hypot(tx - c.tx, ty - c.ty) > 120, tn = now();
      if (hop) c.soft = tn + 360;
      aim(c, tx, ty, hop ? 0.3 : c.soft > tn ? 0.26 : 0.15);
      var right = o.x + cx > vw - 230, st = c.el.style;
      if (right) { st.setProperty("--lx", "calc(-100% - 22px)"); st.setProperty("--ly", "0px"); }
      else { st.setProperty("--lx", (tx - c.x + 8).toFixed(1) + "px"); st.setProperty("--ly", (-(l.h / 2 + 15)).toFixed(1) + "px"); }
      c.noflip = true;
      c.el.classList.add("typing");
    }
    function finish(w) {
      w.phase = 3;
      if (w.caret.parentNode) w.caret.parentNode.removeChild(w.caret);
      park(w.c, J);                                     // this agent is free as soon as its own stretch is written
    }

    function step(w, o, dt) {
      var c = w.c, l = lineOf(w);
      if (w.phase === 0) {                              // go to the start of its first line
        var gx = o.x + l.x + 3, gy = o.y + l.y + l.h + 3;
        if (!w.fd) w.fd = trip(c, gx, gy);
        aim(c, gx, gy, w.fd);
        w.t += dt;
        if ((arrived(c) && (o.top < vh * ENTER || still())) || w.t > 1.5) {
          w.phase = 1; w.t = 0;
          c.mode = "work"; note("typing", u, c.i);
          if (!budgeted) {                              // finish before the text has climbed past the upper part of the screen
            budgeted = true;
            dur = Math.min(dur, clamp((o.top - vh * 0.3) / Math.max(Math.abs(vy), 160), 0.3, 4));
            speed = total / dur;
          }
          w.d = lineDur(l);
          ensureOverlay(); overlay.appendChild(w.caret);
          place(w, o, 0);
        }
        return;
      }
      if (w.phase === 1) {                              // type: quick in the middle, soft at both ends
        w.t += dt;
        var p = clamp(w.t / w.d, 0, 1), e = 0.5 * p + 0.5 * p * p * (3 - 2 * p);
        reveal(w.run[w.k], e);
        place(w, o, e);
        if (p >= 1) {
          if (w.k < w.run.length - 1) { w.k++; w.t = 0; w.d = lineDur(lineOf(w)); }
          else { w.phase = 2; w.t = 0; }
        }
        return;
      }
      place(w, o, 1);                                   // a beat with the caret at the end, then the agent moves on
      w.t += dt;
      if (w.t > 0.18) finish(w);
    }

    J = {
      agents: used,
      focus: function () {
        var r = el.getBoundingClientRect(), out = [];
        workers.forEach(function (w) { if (w.phase < 3) { var l = lineOf(w); out.push({ x: r.left + l.x, y: r.top + l.y + l.h }); } });
        return out;
      },
      update: function (dt) {
        var o = origin();
        workers.forEach(function (w) { if (w.phase < 3) step(w, o, dt); });
        if (!hl && workers.every(function (w) { return w.phase >= 2; })) {
          hl = true;
          $$(".hl", el).forEach(function (h) { h.classList.add("on"); });     // the highlighter sweeps in behind the key words
        }
        return workers.every(function (w) { return w.phase === 3; });
      },
      stop: function () { workers.forEach(function (w) { if (w.caret.parentNode) w.caret.parentNode.removeChild(w.caret); }); }
    };
    return J;
  }

  /* ---------- Drawing a frame ---------- */
  /* The box grows by width and height, but everything inside it is placed with transforms, so no element in the
     overlay ever changes its layout position and nothing registers as a layout shift. */
  var HANDLES = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];

  function makeBox(c) {
    ensureOverlay();
    var el = doc.createElement("div");
    el.className = "sw-box";
    el.style.setProperty("--c", "var(--sq" + hue(c.i) + ")");
    el.innerHTML = '<s class="g gx"></s><s class="g gy"></s>' + HANDLES.map(function () { return '<i class="h"></i>'; }).join("") + '<b class="dim"></b>';
    overlay.appendChild(el);
    return { el: el, handles: $$(".h", el), dim: el.lastChild, text: "" };
  }

  function placeJob(u, c) {
    var el = u.el, box = makeBox(c), phase = 0, t = 0, pace = tempo(), gone = false, fd = 0;

    /* The layout rectangle in document space, ignoring the small scale an item carries before it lands */
    function geo() {
      var r = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      var top = r.top + r.height / 2 - h / 2;
      return { l: r.left + r.width / 2 - w / 2 + sx, t: top + sy, w: w, h: h, top: top };
    }
    function put(g, e) {
      var w = g.w * e, h = g.h * e, s = Math.round(w) + " × " + Math.round(h);
      /* A frame taller than the screen shows its size badge at the visible edge, where it can be read */
      var by = Math.min(h + 12, Math.max(26, sy + vh - 56 - g.t));
      box.el.style.transform = "translate3d(" + g.l.toFixed(1) + "px," + g.t.toFixed(1) + "px,0)";
      box.el.style.width = w.toFixed(1) + "px";
      box.el.style.height = h.toFixed(1) + "px";
      box.handles.forEach(function (n, i) {
        n.style.transform = "translate3d(" + (HANDLES[i][0] * w).toFixed(1) + "px," + (HANDLES[i][1] * h).toFixed(1) + "px,0)";
      });
      box.dim.style.transform = "translate3d(" + (w / 2).toFixed(1) + "px," + by.toFixed(1) + "px,0) translateX(-50%)";
      if (s !== box.text) { box.dim.textContent = s; box.text = s; }
    }
    function land() {
      el.classList.add("b-go");
      el.classList.remove("b-hide");
      if (u.after) u.after(el);
    }

    return {
      agents: [c],
      settle: 340,                                          // the entrance transition outlasts the job by about this much
      focus: function () { var g = geo(); return [{ x: g.l - sx, y: g.top + 3 }]; },
      update: function (dt) {
        var g = geo();
        if (phase === 0) {                                  // go to the top left corner
          if (!fd) fd = trip(c, g.l + 3, g.t + 3);
          aim(c, g.l + 3, g.t + 3, fd);
          t += dt;
          if ((arrived(c) && (g.top < vh * ENTER || still())) || t > 1.5) {
            phase = 1; t = 0;
            c.mode = "work"; note("typing", u, c.i);
            put(g, 0);
            box.el.classList.add("on");
            c.el.classList.add("press");
          }
          return false;
        }
        if (phase === 1) {                                  // press and drag out to the opposite corner
          t += dt;
          var span = clamp(0.4 + g.h / 1600, 0.44, 0.72) / pace;
          var p = clamp(t / span, 0, 1), e = 1 - Math.pow(1 - p, 3);
          put(g, e);
          aim(c, g.l + g.w * e, g.t + g.h * e, 0.2);
          if (p >= 1) { phase = 2; t = 0; c.el.classList.remove("press"); land(); }
          return false;
        }
        put(g, 1);                                          // hold the frame while the screen lands, then let go
        aim(c, g.l + g.w - 6, g.t + g.h - 6, 0.3);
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

    sy = window.pageYOffset || 0; sx = window.pageXOffset || 0;
    var jump = Math.abs(sy - lastY) > vh * 1.1;
    /* A mouse wheel notch lands as one big step in one frame, so speed is smoothed over ~180 ms instead of read per frame.
       Otherwise a gentle read would look like a fling and skip the show. */
    vy += ((sy - lastY) / Math.max(dt, 0.001) - vy) * (1 - Math.exp(-dt / 0.18));
    lastY = sy;

    if (t >= startAt || sy > 8) { release(jump || Math.abs(vy) > FAST); pump(t); }
    var i, rec, r;
    for (i = running.length - 1; i >= 0; i--) {
      rec = running[i];
      if (!rec) continue;
      /* A block that has risen well up the screen with its work unfinished is completed rather than left half done */
      r = rec.u.el.getBoundingClientRect();
      if (r.bottom < 0 || (r.top < vh * 0.12 && t - rec.t0 > 500)) { finishNow(rec.u, true); continue; }
      if (rec.job.update(dt)) endJob(rec);
    }
    if (running.length || queue.length) lastWork = t;

    /* Waiting agents hover in the lower third; with nothing left to do they leave together, one after another */
    var idle = 0;
    crew.forEach(function (c) {
      if (!c || c.mode === "away") return;
      if (c.mode === "idle") {
        var tt = t * 0.001, slot = slotOf(c);
        c.tx = loungeX(c, slot) + 22 * Math.sin(tt * 0.65 + c.seed);
        c.ty = sy + vh * (lounge + (slot % 2 ? 0.05 : -0.03)) + 13 * Math.sin(tt * 0.9 + c.seed * 1.7);
        c.dur = 0.75;
        idle++;
      }
    });
    if (idle && !running.length && !queue.length && t - lastWork > stay) {
      var gap = 0;
      crew.forEach(function (c) { if (c && c.mode === "idle") { var cc = c; setTimeout(function () { if (cc.mode === "idle" && enabled) leave(cc); }, gap); gap += 140; } });
      lastWork = t - stay + 400 + gap;                      // do not schedule the same departures again next frame
    }
    crew.forEach(function (c) {
      if (!c || c.mode === "away") return;
      spring(c, dt, t);
      draw(c);
      if (B.trace) B.trace.push({ t: t, i: c.i, mode: c.mode, x: c.x, y: c.y - sy, yd: c.y, tx: c.tx, ty: c.ty - sy });
    });
  }

  function busy(t) {
    if (running.length || queue.length || t - lastScrollAt < 240) return true;
    return crew.some(function (c) { return c && c.mode !== "away"; });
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
  /* How big a crew the screen can hold: six on a desktop, four on a tablet, three on a phone (where two share a text) */
  function sizeUp() {
    vw = window.innerWidth; vh = window.innerHeight;
    var small = vw <= 560, mid = !small && vw < 1100;
    maxCrew = small ? 3 : mid ? 4 : 6;
    typists = small ? 2 : 3;
    flockSize = small ? 2 : mid ? 3 : 4;
    stay = small ? 1100 : STAY;
    lounge = small ? 0.88 : LOUNGE;
    loungeFrom = small ? 0.2 : 0.12; loungeTo = small ? 0.8 : 0.88;
  }
  function onResize() {
    sizeUp();
    if (overlay) ensureOverlay();
    wake();
  }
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
      sizeUp();
      sy = lastY = window.pageYOffset || 0; sx = window.pageXOffset || 0;
      vy = 0; last = 0; slow = 0; first = true; lastWork = now(); lastFlock = 0;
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
    crew.forEach(function (c) { if (c) clearTimeout(c.timer); });
    crew = [];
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
