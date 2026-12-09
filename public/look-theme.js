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

  var DEFAULT_SKIN = "neon";
  var XMAS = { from: [12, 1], to: [1, 6] }; // [month, day], both included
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

  window.__lookTheme = { skin: skin, season: season, page: page, maxOff: MAX_OFF };
  if (skin === "classic" && season === "off") return;

  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "/look-theme.css?v=2";
  document.head.appendChild(css);

  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  var glassTimer = 0;
  function glassSoon() {
    if (glassTimer) return;
    glassTimer = setTimeout(function () { glassTimer = 0; glassify(); }, 120);
  }

  function startUniverse() {
    if (skin !== "neon" || framed) return;
    var s = document.createElement("script");
    s.type = "module";
    s.src = "/look-universe.js?v=2";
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
        "<span class=\"look-xmas-actions\">" +
          "<a class=\"look-xmas-btn\" href=\"" + (onPlugins ? "#plugins" : "/bustacraft/#plugins") + "\">Vedi gli sconti</a>" +
          "<a class=\"look-xmas-btn gift\" href=\"" + (onPlugins ? "#regalo" : "/bustacraft/#regalo") + "\">Prendi il regalo</a>" +
        "</span>" +
        "<button class=\"look-xmas-close\" type=\"button\" aria-label=\"Chiudi il banner\"></button>" +
      "</div>";
    document.body.insertBefore(b, document.body.firstChild);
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
      ratio = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth; h = innerHeight;
      c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      var want = Math.round(Math.min(140, w * h / 11000));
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

  function ready() {
    document.body.classList.add("look-theme-ready");
    startUniverse();
    banner();
    snow();
    glassify();
    if (skin === "neon" && window.MutationObserver) {
      new MutationObserver(glassSoon).observe(document.body, { childList: true, subtree: true });
      addEventListener("load", glassSoon);
      addEventListener("resize", function () { glassSoon(); });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready, { once: true });
  else ready();
})();
