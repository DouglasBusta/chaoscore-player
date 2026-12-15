/*
  LOOK APP theme switch, loaded in the <head> of every page of lookapp.org.

  Skins
    "neon"    (default) the whole site on the same red neon universe, see look-theme.css + look-universe.js
    "classic" the look the site had until 09/12/2026 (also kept as git tag skin-classica-2026-12-09)
  Try one:  ?skin=classic  /  ?skin=neon   (remembered in this browser; ?skin=default forgets it)
  To change the default for everybody: DEFAULT_SKIN below.

  Season layer
    "xmas" from 1 December to 6 January: snow, Christmas lights, discounts banner, free Voiceless Demo.
    Try it any day with ?season=xmas, switch it off with ?season=off.
*/
(function () {
  "use strict";
  if (window.__lookTheme) return;

  var NEON_UNTIL = new Date(2027, 0, 8, 0, 0, 0); // 8 January 2027 at midnight: the classic look comes back by itself
  var DEFAULT_SKIN = new Date() < NEON_UNTIL ? "neon" : "classic";
  var XMAS = { from: [12, 1], to: [1, 7] }; // [month, day], both included: discounts end on 8 January at 00:00
  var MAX_OFF = "-55%"; // biggest BustaCraft discount (KickBuster 14,99 -> 6,70); keep in line with api/_lib/bustacraft.js

  var root = document.documentElement;
  var query = new URLSearchParams(location.search);
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  };

  var skin = query.get("skin");
  if (skin === "default") { store.set("look-skin", null); skin = null; }
  else if (skin === "neon" || skin === "classic") store.set("look-skin", skin);
  else skin = null;
  skin = skin || store.get("look-skin") || DEFAULT_SKIN;
  if (skin !== "neon" && skin !== "classic") skin = DEFAULT_SKIN;

  var season = query.get("season");
  if (season !== "xmas" && season !== "off") {
    var d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate();
    var from = XMAS.from[0] * 100 + XMAS.from[1], to = XMAS.to[0] * 100 + XMAS.to[1];
    season = (md >= from || md <= to) ? "xmas" : "off";
  }

  var path = location.pathname.replace(/\/+$/, "") || "/";
  var page =
    /^\/bustacraft/.test(path) ? "bustacraft" :
    /^\/chaoscore|^\/__open\/chaoscore/.test(path) ? "chaoscore" :
    /^\/shop/.test(path) ? "shop" :
    /^\/(auth|account|claim|reset-password)/.test(path) ? "account" :
    /^\/(terms|privacy|legal)/.test(path) ? "legal" : "busta-files";

  var framed = false;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (framed && window.name === "look-frame") framed = false; // a site page shown over the floating player: a normal page

  root.dataset.skin = skin;
  root.dataset.page = page;
  root.dataset.season = season;
  if (framed) root.dataset.framed = "1";

  var now0 = new Date();
  var saleEnd = new Date(now0.getMonth() === 0 ? now0.getFullYear() : now0.getFullYear() + 1, 0, 8, 0, 0, 0); // next 8 January 00:00
  window.__lookTheme = { skin: skin, season: season, page: page, maxOff: MAX_OFF, saleEnd: saleEnd };
  // both skins get the same rules (Home button, bottom bar on phones, player); only the look changes

  // dark from the very first frame: the stylesheet arrives a moment later and the page would flash white
  if (skin === "neon") { root.style.backgroundColor = "#070107"; root.style.colorScheme = "dark"; }

  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "/look-theme.css?v=10";
  document.head.appendChild(css);
  // next page fetched before the finger leaves the screen (see look-fast-nav.js)
  var fast = document.createElement("script");
  fast.src = "/look-fast-nav.js?v=1";
  fast.async = true;
  document.head.appendChild(fast);

  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // phones, tablets and the LOOK APP app: lighter effects (no blur on boxes, lighter snow, fewer recalcs) so taps stay instant
  var light = (window.matchMedia && matchMedia("(pointer: coarse)").matches) || /LOOKAPP|wv\)/i.test(navigator.userAgent);
  if (light) root.classList.add("look-light");
  window.__lookTheme.light = light;

  /* ---------------------------------------------------------------- neon: universe + glass panels */
  function glassify() {
    if (skin !== "neon") return;
    var all = document.body.querySelectorAll("main, section, article, aside, header, form, div, dialog, nav");
    var minArea = Math.min(52000, innerWidth * 120);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.__lookChecked || el.closest("#look-xmas-banner, .look-no-glass, #chaos-current-player, #look-app-global-view")) continue;
      var r = el.getBoundingClientRect();
      if (r.width * r.height < minArea && el.tagName !== "DIALOG") continue;
      var cs = getComputedStyle(el);
      if (cs.position === "fixed" && r.width >= innerWidth - 2 && r.height >= innerHeight - 2 && !el.classList.contains("look-auth-gate")) { el.__lookChecked = true; continue; }
      var bg = cs.backgroundColor.match(/[\d.]+/g) || [0, 0, 0, 0];
      var alpha = bg.length > 3 ? +bg[3] : 1;
      var lum = (+bg[0] * .3 + +bg[1] * .59 + +bg[2] * .11) / 255;
      var img = cs.backgroundImage;
      var gradientOnly = img === "none" || (img.indexOf("url(") < 0 && img.indexOf("gradient") >= 0);
      var dark = (alpha > .35 && lum < .2) || (alpha <= .35 && img !== "none" && gradientOnly);
      el.__lookChecked = true;
      if (!dark || !gradientOnly) continue;
      el.classList.add(el.parentElement && el.parentElement.closest(".look-glass") ? "look-glass-inner" : "look-glass");
    }
  }

  // boxes with text on a background that is almost see-through (<= 30%): the universe made them hard to read
  function solidify() {
    if (skin !== "neon") return;
    var all = document.body.querySelectorAll("section, article, aside, div, a, form, li");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.__lookSolid || el.closest("#look-xmas-banner, #look-player, #look-hats, .look-no-glass")) continue;
      var r = el.getBoundingClientRect();
      if (r.width * r.height < 9000 || r.width < 120) continue;
      var bg = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []);
      if (bg.length < 4 || +bg[3] <= 0 || +bg[3] > .3) continue;
      if (!(el.innerText || "").trim()) continue;
      el.__lookSolid = true;
      el.classList.add(+bg[0] > 100 && +bg[1] < 60 ? "look-solid-red" : "look-solid");
    }
  }

  var glassTimer = 0;
  function glassSoon() {
    if (glassTimer) return;
    glassTimer = setTimeout(function () { glassTimer = 0; glassify(); solidify(); }, 120);
  }

  function startUniverse() {
    if (skin !== "neon" || framed) return;
    var s = document.createElement("script");
    s.type = "module";
    s.src = "/look-universe.js?v=5";
    document.head.appendChild(s);
  }

  /* ---------------------------------------------------------------- xmas: banner, lights, snow */
  function banner() {
    if (season !== "xmas" || framed || document.getElementById("look-xmas-banner")) return;
    var closed = false;
    try { closed = sessionStorage.getItem("look-xmas-banner") === "closed"; } catch (e) {}
    if (closed) return;
    var b = document.createElement("div");
    b.id = "look-xmas-banner";
    b.setAttribute("role", "region");
    b.setAttribute("aria-label", "Sconti di Natale");
    var lights = "";
    for (var i = 0; i < 36; i++) lights += "<i style=\"--n:" + i + "\"></i>";
    var onPlugins = page === "bustacraft";
    b.innerHTML =
      "<div class=\"look-xmas-lights\" aria-hidden=\"true\">" + lights + "</div>" +
      "<div class=\"look-xmas-row\">" +
        "<span class=\"look-xmas-tag\">SALDI DI NATALE</span>" +
        "<span class=\"look-xmas-text\">Sconti delle vacanze di Natale su tutti i plugin BustaCraft: <b>fino al " + MAX_OFF + "</b>" +
        "<span class=\"look-xmas-sep\"> · </span><span class=\"look-xmas-gift\">Regalo di Natale: <b>Voiceless Demo GRATIS!</b></span></span>" +
        "<span class=\"look-xmas-count\" aria-label=\"Tempo alla fine degli sconti\"><small>Finiscono tra</small><b data-cd=\"d\">0</b><i>g</i><b data-cd=\"h\">00</b><i>h</i><b data-cd=\"m\">00</b><i>m</i><b data-cd=\"s\">00</b><i>s</i></span>" +
        "<span class=\"look-xmas-actions\">" +
          "<a class=\"look-xmas-btn\" href=\"" + (onPlugins ? "#plugins" : "/bustacraft/#plugins") + "\">Vedi gli sconti</a>" +
          "<a class=\"look-xmas-btn gift\" href=\"" + (onPlugins ? "#regalo" : "/bustacraft/#regalo") + "\">Prendi il regalo</a>" +
        "</span>" +
        "<button class=\"look-xmas-close\" type=\"button\" aria-label=\"Chiudi il banner\"></button>" +
      "</div>";
    document.body.insertBefore(b, document.body.firstChild);
    var cd = {}; ["d", "h", "m", "s"].forEach(function (k) { cd[k] = b.querySelector("[data-cd=" + k + "]"); });
    var two = function (n) { return (n < 10 ? "0" : "") + n; };
    (function tick() {
      var left = Math.max(0, saleEnd - Date.now()), sec = Math.floor(left / 1000);
      var v = { d: Math.floor(sec / 86400), h: two(Math.floor(sec / 3600) % 24), m: two(Math.floor(sec / 60) % 60), s: two(sec % 60) };
      for (var k in v) if (cd[k].textContent !== String(v[k])) { cd[k].textContent = v[k]; cd[k].classList.remove("flip"); void cd[k].offsetWidth; cd[k].classList.add("flip"); }
      if (left <= 0) { location.reload(); return; } // 8 January 00:00: discounts and Christmas look go away
      setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    })();
    b.querySelector(".look-xmas-close").addEventListener("click", function () {
      try { sessionStorage.setItem("look-xmas-banner", "closed"); } catch (e) {}
      b.classList.add("bye");
      setTimeout(function () { b.remove(); offset(); }, 260);
    });
    // fixed buttons at the top of some pages move down while the banner is visible
    var ticking = false;
    function offset() {
      ticking = false;
      var h = b.isConnected ? Math.max(0, b.offsetHeight - scrollY) : 0;
      root.style.setProperty("--look-banner-offset", h + "px");
    }
    addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(offset); } }, { passive: true });
    addEventListener("resize", offset);
    offset();
  }

  function snow() {
    if (season !== "xmas" || framed || reduced) return;
    var c = document.createElement("canvas");
    c.id = "look-snow";
    c.setAttribute("aria-hidden", "true");
    document.body.appendChild(c);
    var g = c.getContext("2d");
    var flakes = [], w = 0, h = 0, ratio = 1, raf = 0, last = performance.now();
    function size() {
      ratio = light ? 1 : Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth; h = innerHeight;
      c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      var want = Math.round(Math.min(light ? 45 : 140, w * h / (light ? 16000 : 11000)));
      while (flakes.length < want) flakes.push(flake(true));
      flakes.length = want;
    }
    function flake(anywhere) {
      var z = Math.random();
      return { x: Math.random() * w, y: anywhere ? Math.random() * h : -10, r: .7 + z * 2.1, v: 18 + z * 46, s: Math.random() * 6.28, a: .35 + z * .5 };
    }
    function frame(now) {
      raf = 0;
      var dt = Math.min(.05, (now - last) / 1000); last = now;
      g.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.s += dt * .9;
        f.y += f.v * dt;
        f.x += Math.sin(f.s) * 14 * dt;
        if (f.y > h + 6) { flakes[i] = flake(false); continue; }
        g.globalAlpha = f.a;
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.2832); g.fillStyle = "#fff"; g.fill();
      }
      if (!document.hidden && !root.classList.contains("look-frame-open")) raf = requestAnimationFrame(frame);
    }
    addEventListener("look-frame-change", function () { if (!raf && !root.classList.contains("look-frame-open")) { last = performance.now(); raf = requestAnimationFrame(frame); } });
    document.addEventListener("visibilitychange", function () { if (!document.hidden && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } });
    addEventListener("resize", size);
    size();
    raf = requestAnimationFrame(frame);
  }


  /* ---------------------------------------------------------------- xmas: Santa hats on the corners of the boxes */
  var HAT = '<svg viewBox="0 0 64 58" aria-hidden="true"><defs><linearGradient id="lhR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4d6d"/><stop offset=".55" stop-color="#e3123b"/><stop offset="1" stop-color="#9e0a28"/></linearGradient></defs>' +
    '<path d="M7 44C12 24 27 7 47 7c8 0 12 6 9 13-6-4-14-1-16 7l-2 17z" fill="url(#lhR)"/>' +
    '<path d="M22 22c8-9 17-13 25-13" stroke="#fff" stroke-opacity=".28" stroke-width="3" fill="none" stroke-linecap="round"/>' +
    '<rect x="3" y="39" width="42" height="13" rx="6.5" fill="#fff8f2"/><rect x="3" y="39" width="42" height="5" rx="2.5" fill="#fff" opacity=".8"/>' +
    '<circle cx="55" cy="21" r="7" fill="#fff8f2"/><circle cx="53" cy="19" r="2.5" fill="#fff"/></svg>';
  function hats() {
    if (season !== "xmas" || framed) return;
    var layer = document.getElementById("look-hats");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "look-hats";
      layer.setAttribute("aria-hidden", "true");
      document.body.appendChild(layer);
    }
    var sel = ".look-glass, .look-solid, .look-solid-red, .hero-plate, [data-page=bustacraft] .window, [data-page=bustacraft] .card, [data-page=bustacraft] .detail";
    var sx = scrollX, sy = scrollY, W = document.documentElement.clientWidth;
    var boxes = Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (el) {
      if (el.closest("#look-xmas-banner, #look-player, dialog, #look-hats, header, nav, .topbar, #look-dock, .look-auth-gate, #look-home")) return false;
      if (/^(HEADER|NAV|INPUT|BUTTON)$/.test(el.tagName)) return false;
      var a = el.parentElement && el.parentElement.closest(sel);
      if (a) return false; // only the outer box gets a hat
      var r = el.getBoundingClientRect();
      if (r.width < 160 || r.height < 70 || r.top + sy < 90) return false; // never on the bar at the top of the site
      for (var n = el; n && n !== document.body; n = n.parentElement) {
        var cs = getComputedStyle(n);
        if (cs.position === "fixed" || cs.position === "sticky" || cs.visibility === "hidden" || cs.display === "none") return false;
      }
      return true;
    }).slice(0, 40);
    // where the words are: a hat must not cover text, buttons or pictures
    var busy = [];
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: function (t) {
      return t.nodeValue.trim() && t.parentElement && !t.parentElement.closest("#look-hats, #look-player, #look-xmas-banner, script, style, #look-dock") ? 1 : 2;
    } });
    var range = document.createRange(), t;
    while ((t = walker.nextNode()) && busy.length < 3000) {
      range.selectNodeContents(t);
      var rs = range.getClientRects();
      for (var j = 0; j < rs.length; j++) if (rs[j].width && rs[j].height) busy.push({ l: rs[j].left + sx, t: rs[j].top + sy, r: rs[j].right + sx, b: rs[j].bottom + sy });
    }
    Array.prototype.forEach.call(document.querySelectorAll("img, button, input, select, .key, svg"), function (el) {
      if (el.closest("#look-hats, #look-player, #look-xmas-banner, #look-dock")) return;
      var r = el.getBoundingClientRect(); if (r.width && r.height) busy.push({ l: r.left + sx, t: r.top + sy, r: r.right + sx, b: r.bottom + sy });
    });
    // fixed and sticky bars (top bar of the site): hats stay out of their zone at the top of the page
    var placed = [];
    var hits = function (q) {
      for (var i = 0; i < busy.length; i++) { var o = busy[i]; if (q.l < o.r && q.r > o.l && q.t < o.b && q.b > o.t) return true; }
      for (var k = 0; k < placed.length; k++) { var h = placed[k]; if (q.l < h.r && q.r > h.l && q.t < h.b && q.b > h.t) return true; }
      return false;
    };
    var html = "";
    boxes.forEach(function (el, i) {
      var r = el.getBoundingClientRect();
      var big = Math.max(32, Math.min(54, r.width * .085));
      // biggest hat that fits on a corner without covering words: try both corners, then shrink a bit and retry
      for (var size = big; size >= 20; size -= 3) {
        var h = size * .9; // the drawing is 64 x 58
        var tries = [{ x: r.left + sx - size * .12, side: "" }, { x: r.right + sx - size * .88, side: " r" }];
        for (var k = 0; k < tries.length; k++) {
          var x = tries[k].x, y = r.top + sy - h * .74; // brim resting on the top edge
          var q = { l: x + 3, t: y + 3, r: x + size - 3, b: y + h - 2 };
          if (x < 4 || x + size > W - 4) continue; // never cut by the edge of the screen
          if (hits(q)) continue;
          placed.push(q);
          html += '<i class="look-hat' + tries[k].side + '" style="left:' + x.toFixed(1) + "px;top:" + y.toFixed(1) + "px;width:" + size.toFixed(1) + "px;--k:" + (.7 + (i % 5) * .12).toFixed(2) + '">' + HAT + "</i>";
          return;
        }
      }
    });
    // bars that stay at the top while scrolling must pass over the hats
    Array.prototype.forEach.call(document.body.querySelectorAll("header, nav, .topbar, [class*=topbar], [class*=header]"), function (bar) {
      if (bar.closest("#look-player, #look-dock, #look-xmas-banner")) return;
      var cs = getComputedStyle(bar);
      if ((cs.position === "sticky" || cs.position === "fixed") && (cs.zIndex === "auto" || +cs.zIndex < 60)) bar.style.zIndex = "60";
    });
    if (layer.__html !== html) { layer.innerHTML = html; layer.__html = html; }
  }
  // physics: scrolling pushes the hats, a damped spring brings them back (they lag, swing past and settle)
  var sway = { a: 0, v: 0, last: 0, raf: 0, t: 0 };
  function swayStep(now) {
    sway.raf = 0;
    var dt = sway.t ? Math.min(.05, (now - sway.t) / 1000) : .016; sway.t = now;
    var dy = scrollY - sway.last; sway.last = scrollY;
    sway.v += -dy * .9;                         // the page moves, the hat stays behind for a moment
    sway.v += (-60 * sway.a - 5 * sway.v) * dt; // spring + air
    sway.a = Math.max(-18, Math.min(18, sway.a + sway.v * dt));
    var layer = document.getElementById("look-hats");
    if (layer) layer.style.setProperty("--sway", sway.a.toFixed(2) + "deg");
    if (Math.abs(sway.a) > .05 || Math.abs(sway.v) > .05 || dy) sway.raf = requestAnimationFrame(swayStep);
    else sway.t = 0;
  }
  function swayStart() { if (!sway.raf && !reduced && season === "xmas") { if (!sway.t) sway.last = scrollY; sway.raf = requestAnimationFrame(swayStep); } }
  addEventListener("scroll", swayStart, { passive: true });

  var hatTimer = 0;
  function hatsSoon() { clearTimeout(hatTimer); hatTimer = setTimeout(hats, light ? 700 : 160); }

  /* ---------------------------------------------------------------- Home button on every page (replaces "Back to Busta Files") */
  var HOME_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.2 12 4l8.5 7.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 10v9.2h4.4v-5.4h3.2v5.4H18V10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
  function homeButton() {
    if (framed || path === "/") return;
    if (document.getElementById("look-home")) return;
    var nav = document.querySelector("[data-page=bustacraft] .topbar nav");
    var a = document.createElement("a");
    a.id = "look-home";
    a.href = "/";
    a.setAttribute("aria-label", "Home di LOOK APP");
    a.innerHTML = HOME_ICON + "<span>Home</span>";
    if (nav) { a.className = "key small look-home-key"; nav.insertBefore(a, nav.firstChild); return; }
    a.className = "look-home-pill";
    document.body.appendChild(a);
  }

  /* ---------------------------------------------------------------- phone: bottom bar like an app (Player · Home · Shop) */
  var DOCK = {
    player: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 3.4a8.6 8.6 0 0 1 8.6 8.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".45"/></svg>',
    shop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 10V7a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    merch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4 4 6.5 5.6 10 7.5 9v11h9V9l1.9 1L20 6.5 16 4a4 4 0 0 1-8 0z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    nerd: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="15.5" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 9.6V8M15.5 9.6V8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  function dock() {
    if (framed || document.getElementById("look-dock")) return;
    var here = page === "chaoscore" ? "player" : (page === "shop" || page === "bustacraft") ? "shop" : path === "/" ? "home" : "";
    var d = document.createElement("nav");
    d.id = "look-dock";
    d.className = "look-no-glass";
    d.setAttribute("aria-label", "Pagine di LOOK APP");
    d.innerHTML =
      '<div class="look-dock-menu" role="menu" aria-label="Scegli lo shop">' +
        '<a role="menuitem" href="/shop">' + DOCK.merch + '<span><b>Shop merch</b><small>Tag NFC, sticker, bundle</small></span></a>' +
        '<a role="menuitem" href="/bustacraft/">' + DOCK.nerd + '<span><b>Shop per nerds</b><small>Plugin BustaCraft</small></span></a>' +
      "</div>" +
      '<button type="button" data-dock="player"' + (here === "player" ? ' class="on"' : "") + ">" + DOCK.player + "<span>Player</span></button>" +
      '<a href="/" data-dock="home"' + (here === "home" ? ' class="on"' : "") + ">" + HOME_ICON + "<span>Home</span></a>" +
      '<button type="button" data-dock="shop" aria-haspopup="true" aria-expanded="false"' + (here === "shop" ? ' class="on"' : "") + ">" + DOCK.shop + "<span>Shop</span></button>";
    document.body.appendChild(d);
    root.classList.add("look-dock-on");
    var shopBtn = d.querySelector("[data-dock=shop]");
    function setMenu(on) { d.classList.toggle("menu-open", on); shopBtn.setAttribute("aria-expanded", on ? "true" : "false"); }
    shopBtn.addEventListener("click", function (e) { e.stopPropagation(); setMenu(!d.classList.contains("menu-open")); });
    document.addEventListener("click", function (e) { if (!d.contains(e.target)) setMenu(false); });
    d.querySelector("[data-dock=player]").addEventListener("click", function () {
      var lp = null;
      try { lp = (window.top && window.top.LookPlayer) || window.LookPlayer; } catch (e) { lp = window.LookPlayer; }
      if (lp) lp.expand(); else location.href = "/chaoscore/player";
    });
  }

  function ready() {
    document.body.classList.add("look-theme-ready");
    startUniverse();
    banner();
    snow();
    glassify();
    solidify();
    homeButton();
    dock();
    if (season === "xmas" && !framed) {
      setTimeout(hats, 250);
      [900, 1800, 3200].forEach(function (t) { setTimeout(hats, t); }); // boxes that slide in at load
      document.addEventListener("animationend", hatsSoon, true);
      document.addEventListener("transitionend", function (e) { if (!e.target.closest || !e.target.closest("#look-hats, #look-player")) hatsSoon(); }, true);
      addEventListener("load", hatsSoon);
      addEventListener("resize", hatsSoon);
      if (window.ResizeObserver) new ResizeObserver(hatsSoon).observe(document.body);
      if (window.MutationObserver) new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) if (!list[i].target.closest || !list[i].target.closest("#look-hats, #look-player, #look-snow")) { hatsSoon(); return; }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
    }
    if (skin === "neon" && window.MutationObserver) {
      new MutationObserver(glassSoon).observe(document.body, { childList: true, subtree: true });
      addEventListener("load", glassSoon);
      addEventListener("resize", function () { glassSoon(); });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready, { once: true });
  else ready();
})();
