/* Portfolio behavior. Content comes from data.js; nothing here needs editing for text changes.
 * Helpers, springs and the drag live in pf.js, and the Systems rows in files.js. */
(function () {
  "use strict";

  var D = window.PORTFOLIO, P = D.person, PF = window.PF, U = PF.u;
  var root = document.documentElement;
  var reduce = PF.reduce, fine = PF.fine;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = U.esc, icon = U.icon, chips = U.chips;
  var statusChip = function (s) { return U.statusChip(D, s); };

  var byId = {};
  D.systems.forEach(function (s) { byId[s.id] = s; });

  var hdr = $("#hdr"), drawer = $("#drawer"), scrim = $("#scrim"), pal = $("#pal"), lb = $("#lb");

  /* Lock page scroll while any overlay is open */
  function syncLock() {
    document.body.style.overflow = (!drawer.hidden || !pal.hidden || !lb.hidden) ? "hidden" : "";
  }

  /* ---------- Theme ---------- */
  var themeBtn = $("#themeBtn"), themeIcon = $("#themeIcon");
  function currentTheme() {
    var t = root.getAttribute("data-theme");
    if (t) return t;
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  function paintTheme() {
    var t = currentTheme();
    themeIcon.setAttribute("href", t === "dark" ? "#i-sun" : "#i-moon");
    themeBtn.setAttribute("aria-label", "Switch to " + (t === "dark" ? "light" : "dark") + " theme");
    var m = $('meta[name="theme-color"]');
    if (m) m.setAttribute("content", t === "dark" ? "#0A111E" : "#ECEFF3");
  }
  themeBtn.addEventListener("click", function () {
    var next = currentTheme() === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("akj-theme", next); } catch (e) { /* ignore */ }
    paintTheme();
  });
  paintTheme();

  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
  $("#kbd").textContent = isMac ? "⌘ K" : "Ctrl K";

  /* ---------- Hero: portrait and folder stack ---------- */
  if (P.portrait) {
    var fig = $("#portrait");
    var img = new Image();
    img.alt = "Portrait of " + P.name;
    img.decoding = "async";
    img.onload = function () {
      fig.insertBefore(img, fig.firstChild);
      fig.classList.add("has-img");
      if (P.portraitFlip) fig.classList.add("flip");
    };
    img.src = P.portrait;
  }

  var stack = $("#stack");
  D.stack.forEach(function (it, i) {
    var s = byId[it.id];
    if (!s) return;
    var front = i === D.stack.length - 1;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "folder c" + s.color;
    b.style.setProperty("--i", i);
    b.setAttribute("data-id", s.id);
    /* The accessible name starts with the visible label, then says which file it opens */
    b.setAttribute("aria-label", it.label + ", file " + s.file + ": " + s.title);
    /* The spaces between the spans matter: without them the visible text runs together when it is read */
    b.innerHTML = '<span class="face"><span class="tab">' + esc(it.label) + "</span> " +
      (front ? '<span class="f-no">FILE ' + esc(s.file) + '</span> <span class="f-title">' + esc(s.title) + "</span>" : "") + "</span>";
    stack.appendChild(b);
  });

  /* Scale the fixed-size stage down to narrow columns */
  var wrap = $("#stageWrap");
  function fit() { wrap.style.setProperty("--sc", Math.min(1, wrap.clientWidth / 600).toFixed(3)); }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(wrap);
  window.addEventListener("resize", fit);
  fit();

  /* Pointer tilt: eased, fine pointers only, off for reduced motion */
  if (fine && !reduce) {
    var stage = $("#stage");
    var rx = 0, ry = 0, tx = 0, ty = 0, raf = 0;
    var loop = function () {
      rx += (tx - rx) * 0.08;
      ry += (ty - ry) * 0.08;
      stack.style.setProperty("--rx", rx.toFixed(2) + "deg");
      stack.style.setProperty("--ry", ry.toFixed(2) + "deg");
      raf = (Math.abs(tx - rx) > 0.01 || Math.abs(ty - ry) > 0.01) ? requestAnimationFrame(loop) : 0;
    };
    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      ty = ((e.clientX - r.left) / r.width - 0.5) * 10;
      tx = -((e.clientY - r.top) / r.height - 0.5) * 8;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    stage.addEventListener("pointerleave", function () {
      tx = 0; ty = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    });
  }

  /* Peek: hover a folder to see the real screen inside it, like a context preview */
  var peek = $("#peek"), peekImg = $("#peekImg"), peekTitle = $("#peekTitle"), peekMeta = $("#peekMeta"), peekTimer = 0;
  function showPeek(f) {
    var s = f && byId[f.getAttribute("data-id")];
    var sh = s && s.peek && s.shots.filter(function (x) { return x.id === s.peek; })[0];
    clearTimeout(peekTimer);
    if (!sh) { peek.classList.remove("on"); return; }
    peekTimer = setTimeout(function () {
      peekImg.src = sh.src;
      peekTitle.textContent = s.title;
      peekMeta.textContent = "File " + s.file + " · " + D.statusLabels[s.status] + (sh.concept ? " · Concept render" : "");
      peek.classList.add("on");
    }, peek.classList.contains("on") ? 40 : 160);
  }
  function hidePeek() { clearTimeout(peekTimer); peek.classList.remove("on"); }
  if (fine) {
    stack.addEventListener("pointerover", function (e) { showPeek(e.target.closest(".folder")); });
    stack.addEventListener("pointerleave", hidePeek);
  }
  stack.addEventListener("focusin", function (e) { showPeek(e.target.closest(".folder")); });
  stack.addEventListener("focusout", hidePeek);

  /* ---------- Proof strip, system rows, ledger ---------- */
  $("#proof").innerHTML = D.proof.map(function (p, i) {
    return '<button class="proof-item" type="button" data-id="' + esc(p.id) + '" data-reveal style="--d:' + i + '">' +
      '<span class="mono">' + esc(p.kicker) + "</span><b>" + esc(p.big) + '</b><span class="p-sub">' + esc(p.sub) + "</span>" +
      '<span class="p-go" aria-hidden="true">' + icon("i-ur", 16) + "</span></button>";
  }).join("");

  PF.renderFiles(D, $("#files"));

  var ledgerEl = $("#ledger");
  D.systems.filter(function (s) { return !s.featured; }).forEach(function (s) {
    var li = document.createElement("li");
    li.innerHTML = '<button class="led" type="button" data-id="' + esc(s.id) + '"><b>' + esc(s.title) + "</b><span>" +
      esc(D.statusLabels[s.status]) + " · " + esc(s.kind) + "</span></button>";
    ledgerEl.appendChild(li);
  });

  /* ---------- How I work: tabs ---------- */
  var dossier = $("#dossier");
  dossier.innerHTML =
    '<ul class="d-list" role="tablist" aria-label="How I work" aria-orientation="vertical">' +
    D.principles.map(function (p, i) {
      return '<li role="presentation"><button class="d-tab" role="tab" id="dt' + i + '" aria-controls="dp" aria-selected="' + (i === 0) +
        '" tabindex="' + (i === 0 ? 0 : -1) + '" data-i="' + i + '"><i>0' + (i + 1) + "</i><span>" + esc(p.h) + "</span></button></li>";
    }).join("") + "</ul>" +
    '<div class="d-panel" id="dp" role="tabpanel" aria-labelledby="dt0" tabindex="0"></div>';
  var dpanel = $("#dp");
  function showPrinciple(i, focus) {
    $$(".d-tab", dossier).forEach(function (t, n) {
      t.setAttribute("aria-selected", n === i);
      t.tabIndex = n === i ? 0 : -1;
      if (n === i && focus) t.focus();
    });
    var p = D.principles[i];
    dpanel.setAttribute("aria-labelledby", "dt" + i);
    dpanel.innerHTML = '<div class="swap"><p class="mono">Habit 0' + (i + 1) + " of 0" + D.principles.length + "</p><h3>" + esc(p.h) + "</h3><p>" + esc(p.p) + "</p></div>";
  }
  showPrinciple(0, false);
  dossier.addEventListener("click", function (e) {
    var t = e.target.closest(".d-tab");
    if (t) showPrinciple(+t.getAttribute("data-i"), false);
  });
  dossier.addEventListener("keydown", function (e) {
    var t = e.target.closest(".d-tab");
    if (!t) return;
    var n = D.principles.length, i = +t.getAttribute("data-i"), next = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (i + 1) % n;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (i + n - 1) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next !== null) { e.preventDefault(); showPrinciple(next, true); }
  });

  /* ---------- Skills, experience, contact ---------- */
  $("#skillGrid").innerHTML = D.skills.map(function (g, i) {
    return '<article class="skill" data-reveal style="--d:' + (i % 3) + '"><h3>' + esc(g.h) + '</h3><div class="chips">' +
      chips(g.prod, "prod") + chips(g.proj, "proj") + "</div></article>";
  }).join("");

  $("#timeline").innerHTML = D.experience.map(function (j, i) {
    return '<li class="job c' + j.color + '" data-reveal style="--d:' + i + '">' +
      '<div class="when mono"><b><i class="sq"></i>' + esc(j.when) + "</b><span>" + esc(j.where) + "</span></div>" +
      "<div><h3>" + esc(j.role) + '</h3><p class="org">' + esc(j.org) + "</p>" +
      (j.points.length ? "<ul>" + j.points.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>" : "") +
      "</div></li>";
  }).join("");

  var contactRows = [
    { ic: "i-mail", label: "Email", value: P.email, href: "mailto:" + P.email, copy: true },
    { ic: "i-in", label: "LinkedIn", value: "abhishikt-kevin-john", href: P.linkedin, ext: true },
    { ic: "i-gh", label: "GitHub", value: "github.com/Abhishikt07", href: P.github, ext: true },
    { ic: "i-pin", label: "Location", value: P.location }
  ];
  $("#contactRows").innerHTML = contactRows.map(function (r) {
    var inner = '<span class="mono">' + esc(r.label) + "</span><b>" + esc(r.value) + "</b>";
    var meta = r.href
      ? '<a class="meta" href="' + esc(r.href) + '"' + (r.ext ? ' target="_blank" rel="noopener"' : "") + ">" + inner + "</a>"
      : '<div class="meta">' + inner + "</div>";
    return '<li class="row"><span class="tile">' + icon(r.ic, 20) + "</span>" + meta +
      (r.copy ? '<button class="btn btn-glass btn-icon" type="button" data-copy="' + esc(r.value) + '" aria-label="Copy email address">' + icon("i-copy") + "</button>" : "") + "</li>";
  }).join("");

  function copyText(text, btn) {
    var reset = function () { btn.innerHTML = icon("i-copy"); btn.setAttribute("aria-label", "Copy email address"); };
    var done = function () {
      btn.innerHTML = icon("i-check");
      btn.setAttribute("aria-label", "Copied");
      setTimeout(reset, 1800);
    };
    var fallback = function () {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy]");
    if (b) copyText(b.getAttribute("data-copy"), b);
  });

  /* ---------- Drawer: a sheet you can drag ---------- */
  var dBody = $("#dBody"), dKind = $("#dKind"), dHead = $("#dHead");
  var lastFocus = null, closeTimer = 0, dSpring = null;
  var mqSheet = window.matchMedia("(max-width: 700px)");   // a bottom sheet on phones, a side panel elsewhere

  var dAxis = function () { return mqSheet.matches ? "y" : "x"; };
  var dTravel = function () { return dAxis() === "y" ? drawer.offsetHeight : drawer.offsetWidth; };
  function dApply(off) {
    drawer.style.transform = dAxis() === "y" ? "translate3d(0," + off + "px,0)" : "translate3d(" + off + "px,0,0)";
    scrim.style.opacity = String(1 - Math.max(0, Math.min(1, off / dTravel())));
  }
  function dLive() {
    var t = getComputedStyle(drawer).transform;
    if (!t || t === "none") return 0;
    var m = new DOMMatrixReadOnly(t);
    return dAxis() === "y" ? m.m42 : m.m41;
  }
  function dReset() {
    drawer.classList.remove("dragging");
    drawer.style.transform = "";
    scrim.style.opacity = "";
  }

  function drawerHTML(s) {
    var html = '<h2 class="d-title" id="dTitle">' + esc(s.title) + "</h2><div>" + statusChip(s) + "</div>" +
      '<p class="d-sum">' + esc(s.summary) + "</p>" +
      '<dl class="facts">' +
        "<div><dt>Problem</dt><dd>" + esc(s.problem) + "</dd></div>" +
        "<div><dt>Approach</dt><dd>" + esc(s.approach) + "</dd></div>" +
        "<div><dt>My part</dt><dd>" + esc(s.part) + "</dd></div>" +
        '<div class="out"><dt>Outcome</dt><dd>' + esc(s.outcome) + "</dd></div>" +
      "</dl>";
    if (s.shots && s.shots.length) {
      /* Wide screens span the row, so list them after the narrow ones and the grid never leaves a gap */
      var ordered = s.shots.filter(function (x) { return x.w / x.h <= 1.8; }).concat(s.shots.filter(function (x) { return x.w / x.h > 1.8; }));
      html += '<h3 class="d-h">Screens</h3><div class="d-shots">' + ordered.map(function (sh) {
        var ratio = sh.w / sh.h;
        return '<figure class="d-shot' + (ratio > 1.8 ? " wide" : "") + '"><button class="shot" type="button" data-shot="' + esc(s.id) + ":" + esc(sh.id) + '" aria-label="Enlarge: ' + esc(sh.alt) + '">' +
          '<img src="' + esc(sh.src) + '" width="' + sh.w + '" height="' + sh.h + '" style="aspect-ratio:' + Math.max(ratio, 0.8).toFixed(3) + '" alt="" loading="lazy" decoding="async"></button>' +
          "<figcaption>" + esc(sh.caption) + "</figcaption></figure>";
      }).join("") + "</div>";
    }
    if (s.diagram && PF.diagramHTML) {
      html += '<h3 class="d-h">How tenants stay isolated</h3><div class="stagebox stage-diagram c' + s.color + '"><span class="tag">Diagram</span>' + PF.diagramHTML() + "</div>";
    }
    if (s.flow && s.flow.length) {
      html += '<h3 class="d-h">How it fits together</h3><ol class="flow">' + s.flow.map(function (f, i) {
        return '<li><span class="node">' + esc(f) + "</span>" + (i < s.flow.length - 1 ? '<span class="arrow" aria-hidden="true">→</span>' : "") + "</li>";
      }).join("") + "</ol>";
    }
    (s.details || []).forEach(function (d) {
      html += '<h3 class="d-h">' + esc(d.h) + '</h3><ul class="plain">' + d.items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>";
    });
    html += '<h3 class="d-h">Stack</h3><div class="chips">' + chips(s.stack) + "</div>";
    return html;
  }

  function openDrawer(id, from) {
    var s = byId[id];
    if (!s) return;
    if (dSpring) { dSpring.stop(); dSpring = null; }
    clearTimeout(closeTimer);
    dReset();
    lastFocus = from || document.activeElement;
    dKind.textContent = "File " + s.file + " · " + s.kind;
    dBody.innerHTML = drawerHTML(s);
    if (PF.settleDiagram) PF.settleDiagram(dBody);
    dBody.scrollTop = 0;
    drawer.hidden = false; scrim.hidden = false;
    void drawer.offsetWidth;
    drawer.classList.add("on"); scrim.classList.add("on");
    syncLock();
    setTimeout(function () { $("#dClose").focus({ preventScroll: true }); }, 60);
  }

  function finishClose() {
    /* No transition for this step: the drawer is already off screen, we are only tidying state */
    drawer.classList.add("no-anim");
    drawer.classList.remove("on", "dragging");
    scrim.classList.remove("on");
    drawer.style.transform = ""; scrim.style.opacity = "";
    drawer.hidden = true; scrim.hidden = true;
    syncLock();
    requestAnimationFrame(function () { requestAnimationFrame(function () { drawer.classList.remove("no-anim"); }); });
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function closeDrawer() {
    if (drawer.hidden) return;
    if (drawer.classList.contains("dragging")) {
      /* Already under physics control: carry on from where it is */
      var from = dLive();
      if (dSpring) dSpring.stop();
      dSpring = PF.spring({ from: from, to: dTravel(), velocity: 0, duration: 0.4, bounce: 0, onUpdate: dApply, onDone: finishClose });
      return;
    }
    drawer.classList.remove("on"); scrim.classList.remove("on");
    closeTimer = setTimeout(finishClose, reduce ? 220 : 560);
  }

  /* Track 1:1 while the finger is down, then hand the release velocity to a spring.
     Dismiss on distance or on a flick. A moving drawer can be caught and dragged back. */
  PF.drag({
    handle: dHead,
    ignore: "button, a",
    axis: dAxis,
    travel: dTravel,
    base: function () {
      if (dSpring) { dSpring.stop(); dSpring = null; }
      clearTimeout(closeTimer);
      var live = dLive();
      drawer.classList.add("on", "dragging");
      scrim.classList.add("on");
      dApply(live);
      return Math.max(0, live);
    },
    onMove: function (off) { dApply(off); },
    onEnd: function (r) {
      if (r.dismiss) {
        dSpring = PF.spring({ from: r.offset, to: r.travel, velocity: Math.max(0, r.velocity), duration: 0.42, bounce: 0, onUpdate: dApply, onDone: finishClose });
      } else {
        /* A drag applies force, so a little bounce on the way back reads as physical */
        dSpring = PF.spring({ from: r.offset, to: 0, velocity: r.velocity, duration: 0.5, bounce: 0.18, onUpdate: dApply, onDone: dReset });
      }
    }
  });

  $("#dClose").addEventListener("click", closeDrawer);
  scrim.addEventListener("click", closeDrawer);
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-id]");
    if (t && t.matches(".folder, .link-btn, .led, .proof-item")) { hidePeek(); openDrawer(t.getAttribute("data-id"), t); }
  });

  /* ---------- Lightbox: a screen zooms out of its frame ---------- */
  var lbFig = $("#lbFig"), lbImg = $("#lbImg"), lbCap = $("#lbCap"), lbScrim = $("#lbScrim");
  var lbShots = [], lbIdx = 0, lbOpenIdx = 0, lbFrom = null, lbSpring = null, lbTimer = 0;

  /* A frame can zoom into the lightbox only if it shows the whole image. A cropped thumbnail would stretch mid-morph. */
  var vtTarget = function (btn) {
    if (!btn) return null;
    var rep = btn.querySelector(".replay");
    if (rep) return rep;
    var im = btn.querySelector("img");
    if (!im || !im.naturalWidth || !im.clientHeight) return null;
    return Math.abs(im.clientWidth / im.clientHeight - im.naturalWidth / im.naturalHeight) < 0.04 ? im : null;
  };
  function lbFill() {
    var sh = lbShots[lbIdx];
    lbImg.src = sh.src; lbImg.alt = sh.alt; lbCap.textContent = sh.caption || "";
    var many = lbShots.length > 1;
    $("#lbPrev").hidden = !many; $("#lbNext").hidden = !many;
  }
  function lbReset() {
    if (lbSpring) { lbSpring.stop(); lbSpring = null; }
    lbFig.style.transform = ""; lbScrim.style.opacity = "";
  }
  function openShot(key, fromEl) {
    var parts = key.split(":"), s = byId[parts[0]];
    if (!s || !s.shots || !s.shots.length) return;
    clearTimeout(lbTimer); lbReset();
    lbShots = s.shots;
    lbIdx = Math.max(0, lbShots.map(function (x) { return x.id; }).indexOf(parts[1]));
    lbOpenIdx = lbIdx; lbFrom = fromEl || null;
    var el = vtTarget(fromEl);
    var show = function () {
      lbFill();
      lb.hidden = false; void lb.offsetWidth; lb.classList.add("on");
      syncLock();
      $("#lbClose").focus({ preventScroll: true });
    };
    if (document.startViewTransition && !reduce && el) {
      var clear = function () { el.style.viewTransitionName = ""; lbImg.style.viewTransitionName = ""; lb.style.transition = ""; };
      el.style.viewTransitionName = "shot";
      lb.style.transition = "none";
      var t = document.startViewTransition(function () {
        el.style.viewTransitionName = ""; lbImg.style.viewTransitionName = "shot";
        show();
        return lbImg.decode ? lbImg.decode().catch(function () { /* ignore */ }) : undefined;
      });
      t.finished.then(clear, clear);
    } else {
      show();
    }
  }
  function closeShot(viaGesture) {
    if (lb.hidden) return;
    var el = vtTarget(lbFrom);
    var finish = function () {
      lb.classList.remove("on"); lb.hidden = true; lbReset(); syncLock();
      if (lbFrom && lbFrom.focus) lbFrom.focus({ preventScroll: true });
    };
    if (!viaGesture && document.startViewTransition && !reduce && el && lbIdx === lbOpenIdx && root.contains(el)) {
      var clear = function () { el.style.viewTransitionName = ""; lbImg.style.viewTransitionName = ""; lb.style.transition = ""; };
      lbImg.style.viewTransitionName = "shot";
      lb.style.transition = "none";
      var t = document.startViewTransition(function () {
        lbImg.style.viewTransitionName = ""; el.style.viewTransitionName = "shot";
        finish();
      });
      t.finished.then(clear, clear);
    } else if (viaGesture) {
      finish();
    } else {
      lb.classList.remove("on");
      lbTimer = setTimeout(finish, reduce ? 120 : 240);
    }
  }
  function lbStep(dir) {
    if (lbShots.length < 2) return;
    lbIdx = (lbIdx + dir + lbShots.length) % lbShots.length;
    lbFill();
    lbImg.classList.remove("swap"); void lbImg.offsetWidth; lbImg.classList.add("swap");
  }
  $("#lbClose").addEventListener("click", function () { closeShot(); });
  $("#lbPrev").addEventListener("click", function () { lbStep(-1); });
  $("#lbNext").addEventListener("click", function () { lbStep(1); });
  lbScrim.addEventListener("click", function () { closeShot(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".shot[data-shot]");
    if (b) openShot(b.getAttribute("data-shot"), b);
  });

  /* Drag the image up or down to dismiss it, like a photo in iOS */
  (function () {
    var id = null, startY = 0, off = 0, active = false, samples = [];
    var look = function (y) {
      lbFig.style.transform = "translate3d(0," + y + "px,0) scale(" + (1 - Math.min(Math.abs(y) / 900, 0.12)).toFixed(3) + ")";
      lbScrim.style.opacity = String(1 - Math.min(Math.abs(y) / 320, 1));
    };
    lbFig.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (lbSpring) { off = lbSpring.value(); lbSpring.stop(); lbSpring = null; } else off = 0;
      active = true; id = e.pointerId; startY = e.clientY - off;
      samples = [{ p: e.clientY, t: e.timeStamp }];
      try { lbFig.setPointerCapture(id); } catch (err) { /* ignore */ }
    });
    lbFig.addEventListener("pointermove", function (e) {
      if (!active || e.pointerId !== id) return;
      off = e.clientY - startY;
      samples.push({ p: e.clientY, t: e.timeStamp });
      if (samples.length > 8) samples.shift();
      look(off);
    });
    var end = function (e) {
      if (!active || (e && e.pointerId !== id)) return;
      active = false;
      try { lbFig.releasePointerCapture(id); } catch (err) { /* ignore */ }
      var last = samples[samples.length - 1];
      var first = samples.filter(function (s) { return last.t - s.t <= 120; })[0] || samples[0];
      var v = last.t > first.t ? ((last.p - first.p) / (last.t - first.t)) * 1000 : 0;
      if (Math.abs(off) > 110 || Math.abs(v) > 600) {
        var dir = Math.abs(v) > 600 ? (v > 0 ? 1 : -1) : (off > 0 ? 1 : -1);
        lbSpring = PF.spring({ from: off, to: dir * window.innerHeight, velocity: v, duration: 0.4, bounce: 0, onUpdate: look, onDone: function () { closeShot(true); } });
      } else {
        lbSpring = PF.spring({ from: off, to: 0, velocity: v, duration: 0.5, bounce: 0.18, onUpdate: look, onDone: lbReset });
      }
    };
    lbFig.addEventListener("pointerup", end);
    lbFig.addEventListener("pointercancel", end);
  })();

  /* ---------- Command palette ---------- */
  var pq = $("#pq"), plist = $("#plist");
  var palItems = [], palSel = 0, palLast = null, palTimer = 0;
  var sectionList = [["Systems", "systems", 1], ["How I work", "how", 2], ["Skills", "skills", 3], ["Experience", "experience", 4], ["Résumé", "resume", 5], ["Contact", "contact", 6]];
  var mascot = null;
  var palAll = sectionList.map(function (s) {
    return { label: s[0], kind: "Section", color: s[2], hay: (s[0] + " section").toLowerCase(), go: function () { goTo(s[1]); } };
  }).concat(D.systems.map(function (s) {
    return { label: s.title, kind: "File " + s.file, color: s.color, hay: (s.title + " " + s.kind + " " + s.stack.join(" ")).toLowerCase(), go: function () { openDrawer(s.id, palLast); } };
  })).concat([{
    label: "Show the assistant", kind: "Action", color: 6, hay: "show the assistant mascot character tips help",
    go: function () { if (mascot) mascot.restore(); }
  }]).concat(reduce ? [] : [{
    /* The page builds itself as you scroll; this is the reader's off switch (the same one sits in the footer) */
    get label() { return PF.build && PF.build.on() ? "Turn scroll animation off" : "Turn scroll animation on"; },
    kind: "Action", color: 3, hay: "scroll animation motion typing cursors build reduce off on toggle",
    go: function () { if (PF.build) PF.build.toggle(); }
  }]);

  function goTo(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
  function renderPal() {
    var q = pq.value.trim().toLowerCase();
    palItems = palAll.filter(function (i) { return !q || i.hay.indexOf(q) > -1; });
    palSel = 0;
    plist.innerHTML = palItems.length ? palItems.map(function (it, i) {
      return '<li class="pi" role="option" id="po' + i + '" aria-selected="' + (i === 0) + '" data-i="' + i + '"><i class="sq c' + it.color +
        '"></i><span class="t">' + esc(it.label) + '</span><span class="k">' + esc(it.kind) + "</span></li>";
    }).join("") : '<li class="pal-empty" role="option" aria-disabled="true">No matches</li>';
    if (palItems.length) pq.setAttribute("aria-activedescendant", "po0");
    else pq.removeAttribute("aria-activedescendant");
  }
  function movePal(n) {
    if (!palItems.length) return;
    palSel = (palSel + n + palItems.length) % palItems.length;
    $$(".pi", plist).forEach(function (el, i) { el.setAttribute("aria-selected", i === palSel); });
    var cur = $("#po" + palSel);
    pq.setAttribute("aria-activedescendant", "po" + palSel);
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }
  function openPal() {
    clearTimeout(palTimer);
    palLast = document.activeElement;
    pal.hidden = false;
    pq.value = "";
    renderPal();
    void pal.offsetWidth;
    pal.classList.add("on");
    syncLock();
    pq.focus();
  }
  function closePal(restore) {
    if (pal.hidden) return;
    pal.classList.remove("on");
    palTimer = setTimeout(function () { pal.hidden = true; syncLock(); }, 220);
    if (restore !== false && palLast && palLast.focus) palLast.focus();
  }
  function runPal(i) {
    var it = palItems[i];
    if (!it) return;
    closePal(false);
    setTimeout(it.go, 60);
  }
  $("#searchBtn").addEventListener("click", openPal);
  pq.addEventListener("input", renderPal);
  plist.addEventListener("click", function (e) {
    var li = e.target.closest(".pi");
    if (li) runPal(+li.getAttribute("data-i"));
  });
  plist.addEventListener("pointermove", function (e) {
    var li = e.target.closest(".pi");
    if (!li) return;
    var i = +li.getAttribute("data-i");
    if (i !== palSel) { palSel = i; $$(".pi", plist).forEach(function (el, n) { el.setAttribute("aria-selected", n === i); }); }
  });
  pal.addEventListener("click", function (e) { if (e.target === pal) closePal(); });

  /* Keep Tab inside whichever overlay is open */
  function trap(container, e) {
    var f = $$('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])', container).filter(function (n) { return n.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  document.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (pal.hidden) openPal(); else closePal();
      return;
    }
    if (e.key === "Escape") {
      if (!pal.hidden) closePal();
      else if (!lb.hidden) closeShot();
      else if (!drawer.hidden) closeDrawer();
      return;
    }
    if (!pal.hidden) {
      if (e.key === "ArrowDown") { e.preventDefault(); movePal(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); movePal(-1); }
      else if (e.key === "Enter" && e.target === pq) { e.preventDefault(); runPal(palSel); }
      else if (e.key === "Tab") trap($(".pal-box"), e);
    } else if (!lb.hidden) {
      if (e.key === "ArrowLeft") lbStep(-1);
      else if (e.key === "ArrowRight") lbStep(1);
      else if (e.key === "Tab") trap(lb, e);
    } else if (!drawer.hidden && e.key === "Tab") {
      trap(drawer, e);
    }
  });

  /* ---------- The page builds itself as you scroll ---------- */
  /* It takes over the elements it builds (and drops their plain reveal), so it runs before the reveal below. If it is off,
     unavailable or fails, nothing is registered and the plain reveal handles every element as before. */
  if (PF.build) PF.build.init();

  /* ---------- Reveal on scroll ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add("in");
        io.unobserve(el);
        /* After the entrance finishes, drop the reveal hook so hover transitions are not delayed by it */
        setTimeout(function () { el.removeAttribute("data-reveal"); }, 1400);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    $$("[data-reveal]").forEach(function (n) { io.observe(n); });
  } else {
    $$("[data-reveal]").forEach(function (n) { n.classList.add("in"); });
  }

  /* ---------- Scroll: header weight, hero depth, and the active section ---------- */
  var secIds = ["systems", "how", "skills", "experience", "resume", "contact"];
  var secEls = secIds.map(function (id) { return document.getElementById(id); });
  var navLinks = $$(".tabs a, .mnav a");
  var wordEl = $("#word"), portraitEl = $("#portrait");
  var active = null, ticking = false, lastY = 0;
  var mnav = $(".mnav");

  function setActive(id) {
    navLinks.forEach(function (a) {
      var on = a.getAttribute("href") === "#" + id;
      a.setAttribute("aria-current", on ? "true" : "false");
      var nav = a.closest(".mnav");
      if (on && nav && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({ left: Math.max(0, a.offsetLeft - 24), behavior: reduce ? "auto" : "smooth" });
      }
    });
    /* Back at the top nothing is active, so the chip row returns to its start instead of staying scrolled */
    if (!id && mnav && mnav.scrollLeft > 0) mnav.scrollTo({ left: 0, behavior: reduce ? "auto" : "smooth" });
  }
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.pageYOffset || 0;
      hdr.classList.toggle("is-scrolled", y > 8);
      /* The chip row steps out of the way while reading down and returns as soon as you scroll up.
         It stays put while a chip has keyboard focus, and always shows near the top. */
      if (mnav) {
        if (y <= 260) { mnav.classList.remove("is-hidden"); lastY = y; }
        else if (Math.abs(y - lastY) > 8) {
          mnav.classList.toggle("is-hidden", y > lastY && !mnav.contains(document.activeElement));
          lastY = y;
        }
      }
      /* The big word and the photo drift at different speeds as the page moves, for depth */
      if (!reduce && y < 1100) {
        wordEl.style.transform = "translate3d(0," + (y * 0.1).toFixed(1) + "px,0)";
        portraitEl.style.transform = "translate3d(0," + (y * 0.035).toFixed(1) + "px,0)";
      }
      var line = window.innerHeight * 0.4, cur = null;
      secEls.forEach(function (s) {
        var r = s.getBoundingClientRect();
        if (r.top <= line && r.bottom > line) cur = s.id;
      });
      if (cur !== active) { active = cur; setActive(cur); if (mascot) mascot.section(cur); }
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mascot: a small helper that comments on the section in view ---------- */
  var M = D.mascot;
  if (M && M.poses && $("#mascot")) {
    var dock = $("#mascot"), mImg = $("#mImg"), mBubble = $("#mBubble"), mText = $("#mText"), mCta = $("#mCta");
    var curPose = "idle", bubbleTimer = 0, sectionTimer = 0, lastSection = "__init__", dismissed = false, shown = false;
    /* On a phone the bubble covers real content, so keep it short and never open it over the first screen */
    var small = window.matchMedia("(max-width: 560px)").matches;
    try { dismissed = localStorage.getItem("akj-mascot") === "off"; } catch (e) { /* ignore */ }

    Object.keys(M.poses).forEach(function (k) { var pre = new Image(); pre.src = M.poses[k]; });

    var setPose = function (name, hop) {
      if (!M.poses[name]) return;
      curPose = name;
      mImg.src = M.poses[name];
      if (hop && !reduce) { mImg.classList.remove("pop"); void mImg.offsetWidth; mImg.classList.add("pop"); }
    };
    var hideBubble = function () { clearTimeout(bubbleTimer); mBubble.classList.remove("on"); };
    var showBubble = function (ms) {
      mBubble.classList.add("on");
      clearTimeout(bubbleTimer);
      if (ms) bubbleTimer = setTimeout(hideBubble, ms);
    };
    var copyEmail = function (btn) {
      var done = function () {
        btn.textContent = "Copied";
        setPose("cheer", true);
        setTimeout(function () { btn.textContent = "Copy my email"; setPose("idle", false); }, 1800);
      };
      var fallback = function () {
        var ta = document.createElement("textarea");
        ta.value = P.email; ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(P.email).then(done, fallback);
      else fallback();
    };
    var renderTip = function (t) {
      mText.textContent = t.text;
      mCta.textContent = "";
      if (!t.cta) return;
      var c = t.cta, el;
      if (c.href) {
        el = document.createElement("a");
        el.href = c.href;
        if (c.download) el.setAttribute("download", "");
      } else {
        el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", function () {
          if (c.go) goTo(c.go);
          else if (c.open) openDrawer(c.open, el);
          else if (c.copy) copyEmail(el);
        });
      }
      el.className = "m-cta";
      el.textContent = c.label;
      mCta.appendChild(el);
    };
    var tip = function (id, ms) {
      var t = M.tips[id];
      if (!t || dismissed || !shown) return;
      renderTip(t);
      setPose(t.pose || "idle", true);
      showBubble(ms == null ? 7000 : ms);
    };
    var reveal = function () {
      shown = true;
      dock.hidden = false;
      void dock.offsetWidth;
      dock.classList.add("on");
    };
    var dismiss = function () {
      dismissed = true; shown = false;
      hideBubble();
      dock.classList.remove("on");
      setTimeout(function () { if (dismissed) dock.hidden = true; }, reduce ? 50 : 520);
      try { localStorage.setItem("akj-mascot", "off"); } catch (e) { /* ignore */ }
    };
    var restore = function () {
      dismissed = false;
      try { localStorage.removeItem("akj-mascot"); } catch (e) { /* ignore */ }
      reveal();
      tip(active || "top", 7000);
    };

    $("#mChar").addEventListener("click", function () {
      if (mBubble.classList.contains("on")) { hideBubble(); return; }
      tip(active || "top", 8000);
    });
    $("#mClose").addEventListener("click", dismiss);
    /* Keep the bubble up while someone is reading it */
    dock.addEventListener("pointerenter", function () { clearTimeout(bubbleTimer); });
    dock.addEventListener("pointerleave", function () { if (mBubble.classList.contains("on")) bubbleTimer = setTimeout(hideBubble, 2500); });
    dock.addEventListener("focusin", function () { clearTimeout(bubbleTimer); });

    /* A blink now and then, only while idle, and never with reduced motion */
    if (!reduce) {
      var blink = function () {
        if (shown && curPose === "idle" && !document.hidden) {
          setPose("blink", false);
          setTimeout(function () { if (curPose === "blink") setPose("idle", false); }, 150);
        }
        setTimeout(blink, 3500 + Math.random() * 3500);
      };
      setTimeout(blink, 4000);
    }

    mascot = {
      restore: restore,
      section: function (id) {
        var key = id || "top";
        if (key === lastSection) return;
        lastSection = key;
        clearTimeout(sectionTimer);
        /* Scrolling back to the top of a phone would open the bubble over the buttons it points at */
        if (small && key === "top") { hideBubble(); return; }
        /* Wait until the section has settled, and stay quiet while an overlay is open */
        sectionTimer = setTimeout(function () {
          if (document.hidden || !drawer.hidden || !pal.hidden || !lb.hidden) return;
          tip(key, small ? 4200 : 6500);
        }, 700);
      }
    };

    setPose("idle", false);
    if (!dismissed) {
      var start = function () {
        setTimeout(function () {
          reveal();
          lastSection = active || "top";
          if (!small || active) tip(active || "top", 8000);
        }, 1400);
      };
      if (document.readyState === "complete") start(); else window.addEventListener("load", start);
    }
  }

  root.classList.add("ready");
})();
