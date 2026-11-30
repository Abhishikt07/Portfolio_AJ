/* The Systems section: one row per system, with its real screens staged in layers.
 *
 * Motion here is there to explain, not decorate:
 *  - the chat card is replayed bubble by bubble, sliced from the real screenshot
 *  - a small pipeline under each stage lights up in order
 *  - the CRM has no screenshot yet, so a diagram shows tenants staying isolated
 *  - layers drift with the pointer to give the stage depth
 */
(function () {
  "use strict";

  var PF = window.PF, U = PF.u, esc = U.esc;

  function pct(n, d) { return ((n / d) * 100).toFixed(3) + "%"; }
  function shotOf(s, id) { return s.shots.filter(function (x) { return x.id === id; })[0]; }

  function shotBtn(s, sh) {
    return '<button class="shot" type="button" data-shot="' + esc(s.id) + ":" + esc(sh.id) + '" aria-label="Enlarge: ' + esc(sh.alt) + '">' +
      '<img src="' + esc(sh.src) + '" width="' + sh.w + '" height="' + sh.h + '" alt="" loading="lazy" decoding="async"></button>';
  }

  function layer(cls, depth, rot, inner, tag) {
    return '<div class="layer ' + cls + '" data-depth="' + depth + '" data-r="' + rot + '">' +
      (tag ? '<span class="tag">' + esc(tag) + "</span>" : "") + inner + "</div>";
  }

  /* The real chat card, cut into its bubbles, arriving one at a time like Messages. */
  function replayHTML(s) {
    var rp = s.replay, W = rp.w, H = rp.h, pad = 3;
    var sh = shotOf(s, "chat");
    var html = '<button class="shot replay-shot" type="button" data-shot="' + esc(s.id) + ':chat" aria-label="Enlarge: ' + esc(sh.alt) + '">' +
      '<span class="replay" style="aspect-ratio:' + W + "/" + H + ";border-radius:" + ((rp.radius / W) * 100).toFixed(2) + "% / " + ((rp.radius / H) * 100).toFixed(2) + '%">';
    rp.parts.forEach(function (p) {
      if (p.typing) {
        /* --at is unitless (the stylesheet multiplies it by 1s); --dur carries its own unit */
        html += '<span class="typing" style="left:' + pct(p.x, W) + ";top:" + pct(p.y, H) + ";width:" + pct(78, W) + ";height:" + pct(44, H) +
          ";--at:" + p.at + ";--dur:" + p.dur + 's"><i></i><i></i><i></i></span>';
        return;
      }
      var x = Math.max(0, p.x - pad), y = Math.max(0, p.y - pad);
      var w = Math.min(W - x, p.w + pad * 2), h = Math.min(H - y, p.h + pad * 2);
      html += '<span class="slice ' + p.side + '" style="left:' + pct(x, W) + ";top:" + pct(y, H) + ";width:" + pct(w, W) + ";height:" + pct(h, H) +
        ";--at:" + p.at + '"><img src="' + esc(rp.src) + '" alt="" decoding="async" style="width:' + ((W / w) * 100).toFixed(3) +
        "%;left:-" + ((x / w) * 100).toFixed(3) + "%;top:-" + ((y / h) * 100).toFixed(3) + '%"></span>';
    });
    return html + "</span></button>";
  }

  /* Legacy data flows through a sync queue into tenant lanes that never cross.
     Packets are drawn before the nodes, so they slip out from behind them instead of over their text. */
  function diagramHTML() {
    var path = function (y) { return "M170 262 L314 262 C340 262 336 " + y + " 358 " + y + " L430 " + y; };
    var A = path(162), B = path(362);
    var dot = function (p, begin, tenant) {
      return '<circle class="packet ' + tenant + '" r="5" opacity="0"><animateMotion dur="3.4s" begin="' + begin + 's" repeatCount="indefinite" path="' + p + '"/>' +
        '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.1;.88;1" dur="3.4s" begin="' + begin + 's" repeatCount="indefinite"/></circle>';
    };
    var bars = function (y, tenant) {
      return [124, 100, 112, 76].map(function (w, i) {
        return '<rect class="rec ' + tenant + '" x="378" y="' + (y + i * 22) + '" width="' + w + '" height="11" rx="5.5"/>';
      }).join("");
    };
    return '<svg class="diagram" viewBox="0 0 560 490" role="img" aria-label="Data from the legacy CRM moves through a sync queue into the modular CRM, where each tenant stays in its own isolated lane">' +
      '<rect class="shell" x="342" y="22" width="196" height="444" rx="30"/>' +
      '<text class="t1" x="440" y="56">Modular CRM</text>' +
      '<rect class="lane" x="358" y="82" width="164" height="160" rx="20"/><text class="t2 lane-t" x="378" y="110">Tenant A</text>' + bars(128, "a") +
      '<line class="divider" x1="364" x2="516" y1="262" y2="262"/>' +
      '<rect class="pill" x="394" y="250" width="92" height="24" rx="12"/><text class="t2" x="440" y="266">Isolated</text>' +
      '<rect class="lane" x="358" y="282" width="164" height="160" rx="20"/><text class="t2 lane-t" x="378" y="310">Tenant B</text>' + bars(328, "b") +
      '<path class="wire" d="M170 262 H196"/><path class="wire" d="M314 262 C340 262 336 162 358 162"/><path class="wire" d="M314 262 C340 262 336 362 358 362"/>' +
      dot(A, 0, "a") + dot(A, 1.15, "a") + dot(A, 2.3, "a") + dot(B, 0.55, "b") + dot(B, 1.7, "b") + dot(B, 2.85, "b") +
      '<g class="node legacy"><rect x="22" y="220" width="148" height="84" rx="22"/><text class="t1" x="96" y="258">Legacy CRM</text><text class="t2" x="96" y="281">Tightly coupled</text></g>' +
      '<g class="node"><rect x="196" y="220" width="118" height="84" rx="22"/><text class="t1" x="255" y="258">Sync queue</text><text class="t2" x="255" y="281">Both in sync</text></g>' +
      "</svg>";
  }

  /* A stepper, like the booking page's own: dots on a line, a label under each, lit in order. */
  function trackHTML(flow) {
    return '<ol class="track" style="--n:' + flow.length + '" aria-label="How it fits together">' + flow.map(function (f, i) {
      return '<li style="--i:' + i + '"><span class="dot" aria-hidden="true"></span>' +
        (i < flow.length - 1 ? '<span class="bar" aria-hidden="true"></span>' : "") + '<span class="n">' + esc(f) + "</span></li>";
    }).join("") + "</ol>";
  }

  var stages = {
    agent: function (s) {
      return '<div class="stagebox stage-agent c' + s.color + '">' +
        layer("l1", 9, -1.4, s.replay ? replayHTML(s) : shotBtn(s, shotOf(s, "chat"))) +
        layer("l2", 24, 1.6, shotBtn(s, shotOf(s, "subagents")), "BuzyTeam Brain · sub-agents") +
        (s.replay ? '<button class="replay-btn" type="button">' + U.icon("i-replay", 14) + "<span>Replay</span></button>" : "") +
        "</div>";
    },
    scheduler: function (s) {
      return '<div class="stagebox stage-scheduler c' + s.color + '">' +
        layer("l1", 14, -0.8, shotBtn(s, shotOf(s, "concept")), "Concept render · booking page") + "</div>";
    },
    support: function (s) {
      return '<div class="stagebox stage-support c' + s.color + '">' +
        layer("l1", 10, -2.6, shotBtn(s, shotOf(s, "sidebar")), "Agent routing") +
        layer("l2", 22, 0, shotBtn(s, shotOf(s, "widget")), "Visitor widget") +
        layer("l3", 34, 1.6, shotBtn(s, shotOf(s, "convo")), "AI answer to escalation") + "</div>";
    },
    crm: function (s) {
      /* A concept render, labelled as one. The tenant-isolation diagram lives in the file panel. */
      return '<div class="stagebox stage-crm c' + s.color + '">' +
        layer("l1", 12, 0.6, shotBtn(s, shotOf(s, "concept")), "Concept render · tenant console") + "</div>";
    }
  };

  function textHTML(D, s) {
    return '<div class="file-text">' +
      '<div class="file-top"><span class="mono"><i class="sq c' + s.color + '"></i>File ' + esc(s.file) + " · " + esc(s.kind) + "</span>" + U.statusChip(D, s) + "</div>" +
      "<h3>" + esc(s.title) + "</h3>" +
      '<p class="file-sum">' + esc(s.summary) + "</p>" +
      '<dl class="facts">' +
        "<div><dt>Problem</dt><dd>" + esc(s.problem) + "</dd></div>" +
        "<div><dt>Approach</dt><dd>" + esc(s.approach) + "</dd></div>" +
        "<div><dt>My part</dt><dd>" + esc(s.part) + "</dd></div>" +
        '<div class="out"><dt>Outcome</dt><dd>' + esc(s.outcome) + "</dd></div>" +
      "</dl>" +
      '<div class="chips">' + U.chips(s.stack) + "</div>" +
      '<button class="link-btn" type="button" data-id="' + esc(s.id) + '"><span>Read the file</span>' + U.icon("i-ur") + "</button>" +
    "</div>";
  }

  /* Layers drift with the pointer. Transform is written straight to each layer, never through a CSS variable. */
  function setupParallax(box) {
    var layers = Array.prototype.map.call(box.querySelectorAll(".layer"), function (el) {
      return { el: el, d: +el.getAttribute("data-depth") || 0, r: +el.getAttribute("data-r") || 0 };
    });
    var apply = function (x, y) {
      layers.forEach(function (l) {
        l.el.style.transform = "translate3d(" + (x * l.d).toFixed(2) + "px," + (y * l.d * 0.8).toFixed(2) + "px,0) rotate(" + l.r + "deg)";
      });
    };
    apply(0, 0);
    if (!PF.fine || PF.reduce || !layers.length) return;
    var cx = 0, cy = 0, tx = 0, ty = 0, raf = 0;
    var loop = function () {
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      apply(cx, cy);
      raf = (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002) ? requestAnimationFrame(loop) : 0;
    };
    box.addEventListener("pointermove", function (e) {
      var r = box.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    box.addEventListener("pointerleave", function () {
      tx = 0; ty = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    });
  }

  PF.renderFiles = function (D, mount) {
    D.systems.filter(function (s) { return s.featured; }).forEach(function (s, i) {
      var media = stages[s.stage] ? stages[s.stage](s) : "";
      var track = s.flow && s.flow.length ? trackHTML(s.flow) : "";
      var art = document.createElement("article");
      art.className = "file c" + s.color;
      art.setAttribute("data-side", i % 2 ? "left" : "right");
      art.setAttribute("data-reveal", "");
      art.innerHTML = textHTML(D, s) + '<div class="file-media">' + media + track + "</div>";
      mount.appendChild(art);
    });

    /* Pipelines and the chat replay start when they are mostly in view. While the page builder is still holding a screen
       back (it is drawn in as you scroll) they wait, and the builder starts them the moment the screen lands. */
    var startOne = function (el) { el.classList.add(el.classList.contains("track") ? "on" : "run"); };
    PF.startStage = function (scope) {
      if (scope.matches && scope.matches(".track, .replay")) startOne(scope);
      Array.prototype.forEach.call(scope.querySelectorAll(".track, .replay"), startOne);
    };
    var inView = "IntersectionObserver" in window && !PF.reduce;
    var io = inView ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting || en.target.closest(".b-hide")) return;
        startOne(en.target);
        io.unobserve(en.target);
      });
    }, { threshold: 0.55 }) : null;
    Array.prototype.forEach.call(mount.querySelectorAll(".track, .replay"), function (el) {
      if (io) io.observe(el); else startOne(el);
    });

    mount.addEventListener("click", function (e) {
      var b = e.target.closest(".replay-btn");
      if (!b) return;
      var rp = b.closest(".stagebox").querySelector(".replay");
      rp.classList.remove("run");
      void rp.offsetWidth;
      rp.classList.add("run");
    });

    Array.prototype.forEach.call(mount.querySelectorAll(".stagebox"), setupParallax);
  };

  /* The tenant-isolation diagram is shown in the CRM file panel. With reduced motion it is frozen mid-flow. */
  PF.diagramHTML = diagramHTML;
  PF.settleDiagram = function (root) {
    var svg = root.querySelector(".diagram");
    if (svg && PF.reduce && svg.pauseAnimations) { svg.setCurrentTime(1.6); svg.pauseAnimations(); }
  };
  /* The packets are SMIL animations, which run on the main thread and repaint the panel every frame. They are held still
     while the panel slides in and whenever it is closed, so opening a file stays light. Reduced motion keeps them frozen. */
  PF.holdDiagram = function (root, hold) {
    var svg = root && root.querySelector(".diagram");
    if (!svg || !svg.pauseAnimations) return;
    if (hold) svg.pauseAnimations();
    else if (!PF.reduce) svg.unpauseAnimations();
  };
})();
