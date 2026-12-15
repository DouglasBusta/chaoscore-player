/*
  LOOK APP fast page switch (like an app): the next page is fetched before the finger leaves the screen.

  - Chrome / Android: Speculation Rules. Links are prerendered as soon as a finger or the mouse is on them
    (the page is already drawn when the tap ends) and the bottom bar pages are fetched when the phone is idle.
  - Safari / iPhone (no Speculation Rules): the page is fetched on touchstart / mouse hover and the bottom bar
    pages when idle; Vercel keeps pages fresh for 60 s (vercel.json), so the tap uses the copy already here.
  - Between pages the old page stays on screen until the new one is ready, then a quick fade
    (cross-document View Transitions, see look-theme.css).
  Not for: other sites, /api, downloads, the pages that change data (payment, password, tag claim).
*/
(function () {
  "use strict";
  if (window.__lookFastNav) return;
  window.__lookFastNav = true;

  var SKIP = /^\/(api|auth\/callback|reset-password|shop\/pay|shop\/success|shop\/cancel|claim)/;
  var FILES = /\.(zip|pkg|exe|dmg|gz|flac|mp3|wav|pdf|png|jpe?g|webp|mp4|mov)$/i;
  var done = {};

  function target(a) {
    if (!a || !a.href || a.hasAttribute("download") || (a.target && a.target !== "_self")) return null;
    var url;
    try { url = new URL(a.href, location.href); } catch (e) { return null; }
    if (url.origin !== location.origin || SKIP.test(url.pathname) || FILES.test(url.pathname)) return null;
    if (url.pathname === location.pathname && url.search === location.search) return null; // same page
    return url.pathname + url.search;
  }

  // Chrome / Edge / Android
  var speculation = window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules");
  if (speculation) {
    var not = [{ not: { href_matches: "/api/*" } }, { not: { href_matches: "/shop/pay*" } }, { not: { href_matches: "/claim*" } },
               { not: { href_matches: "/reset-password*" } }, { not: { selector_matches: "[download], [target=_blank]" } }];
    var rules = {
      prerender: [{ source: "document", where: { and: [{ href_matches: "/*" }].concat(not) }, eagerness: "moderate" }],
      prefetch: [{ source: "document", where: { and: [{ selector_matches: "#look-dock a, #look-home, .look-dock-menu a" }].concat(not) }, eagerness: "eager" }]
    };
    var s = document.createElement("script");
    s.type = "speculationrules";
    s.textContent = JSON.stringify(rules);
    document.head.appendChild(s);
    return;
  }

  // Safari and the rest: warm the HTTP cache
  function warm(path) {
    if (!path || done[path]) return;
    done[path] = 1;
    try {
      var l = document.createElement("link"); // browsers that know rel=prefetch use their own queue
      l.rel = "prefetch"; l.href = path; l.as = "document";
      document.head.appendChild(l);
    } catch (e) {}
    try { fetch(path, { credentials: "same-origin", priority: "high" }).catch(function () {}); } catch (e) {}
  }
  var pick = function (e) { var a = e.target && e.target.closest && e.target.closest("a[href]"); var p = target(a); if (p) warm(p); };
  document.addEventListener("touchstart", pick, { passive: true, capture: true });
  document.addEventListener("pointerdown", pick, { passive: true, capture: true });
  document.addEventListener("mouseover", function (e) { // hover on a computer: wait a moment, so passing over links costs nothing
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    var p = target(a);
    if (!p || done[p]) return;
    var t = setTimeout(function () { warm(p); }, 65);
    a.addEventListener("mouseleave", function () { clearTimeout(t); }, { once: true });
  }, { passive: true });

  // the bottom bar pages (Home, Shop, Player): fetched when the phone has nothing else to do
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1500); };
  addEventListener("load", function () {
    idle(function () {
      document.querySelectorAll("#look-dock a[href], #look-home[href], .look-dock-menu a[href]").forEach(function (a) { warm(target(a)); });
    });
  }, { once: true });
})();
