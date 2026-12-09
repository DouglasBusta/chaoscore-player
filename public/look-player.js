/*
  LOOK APP floating player: ONE player for the whole site.

  - Lives in the top page only. Pages opened while music plays are shown in a full-screen frame (#look-frame)
    over the page that owns the player, so the audio never stops and the player is never doubled.
    Back button closes the frame; the address bar follows the page in the frame.
  - Mini player: floating card, drag it anywhere; drag it UP (or tap the cover) = full screen
    (cover, progress, volume, credits with Instagram links, queue). Drag the full screen down to close it.
  - Remembers track, position, volume and where the card was (localStorage "look-player").
    On a page loaded from scratch the mini player comes back paused where it stopped.
  - Counts a play after 30 s really listened (Supabase rpc record_chaoscore_play), as before.

  API (also from frames: window.top.LookPlayer)
    LookPlayer.playIndex(i)  .toggle()  .next()  .prev()  .expand()  .collapse()  .refreshCover()
    LookPlayer.subscribe(fn) -> unsubscribe     fn(state) on every change; state = { index, playing, time, duration }
*/
(function () {
  "use strict";
  if (window.LookPlayer || window.__lookPlayerBooting) return;
  window.__lookPlayerBooting = true;

  var framed = false;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }

  var KEY = "look-player";
  var ALBUM_PAGES = ["/chaoscore/player", "/chaoscore-player.html", "/__open/chaoscore-player.html"];
  var clean = function (p) { return (p || "/").replace(/\/+$/, "") || "/"; };
  var isAlbumPath = function (p) { return ALBUM_PAGES.indexOf(clean(p)) >= 0; };
  var store = {
    get: function () { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } },
    set: function (v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  };

  /* ------------------------------------------------------------ inside a frame: no player, just good manners */
  if (framed) {
    document.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      var a = event.target.closest && event.target.closest("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var url;
      try { url = new URL(a.href, location.href); } catch (e) { return; }
      if (!/^https?:$/.test(url.protocol)) return;
      var top = null;
      try { top = window.top.LookPlayer; } catch (e) {}
      if (url.origin !== location.origin) { // other sites refuse to live in a frame: new tab
        event.preventDefault();
        window.open(url.href, "_blank", "noopener");
        return;
      }
      if (top && (clean(url.pathname) === clean(top.ownPath) || (top.ownsAlbum && isAlbumPath(url.pathname)))) { // that page is the one under this frame
        event.preventDefault();
        top.closeFrame();
      }
    }, true);
    window.__lookPlayerBooting = false;
    return;
  }

  var album = window.CHAOSCORE_ALBUM;
  var tracks = window.CHAOSCORE_TRACKS;
  var saved = store.get() || {};
  var onAlbum = isAlbumPath(location.pathname) && !!document.getElementById("tracks");
  var recent = saved.ts && Date.now() - saved.ts < 1000 * 60 * 60 * 24 * 3;
  // The player belongs to #chaoscore tag owners only. It turns on when the album page has checked the tag
  // (the page sends "look-chaos-verified"), then it follows the person around the site for this tab only.
  var ON = "look-player-on";
  var turnedOn = false;
  try { turnedOn = sessionStorage.getItem(ON) === "1"; } catch (e) {}
  var localOpen = /^\/__open\//.test(location.pathname); // local test page without the login check
  if (!onAlbum && !(turnedOn && typeof saved.index === "number")) { window.__lookPlayerBooting = false; return; }

  function needTracks(done) {
    if (window.CHAOSCORE_TRACKS && window.CHAOSCORE_ALBUM) { album = window.CHAOSCORE_ALBUM; tracks = window.CHAOSCORE_TRACKS; done(); return; }
    var s = document.createElement("script");
    s.src = "/chaoscore-v2/chaoscore-tracks.js?v=5";
    s.onload = function () { album = window.CHAOSCORE_ALBUM; tracks = window.CHAOSCORE_TRACKS; if (tracks) done(); };
    document.head.appendChild(s);
  }

  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5.5" width="2.4" height="13" rx="1"/><path d="M19 6.4v11.2a.9.9 0 0 1-1.4.75L9.4 12.75a.9.9 0 0 1 0-1.5l8.2-5.6A.9.9 0 0 1 19 6.4z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="16.6" y="5.5" width="2.4" height="13" rx="1"/><path d="M5 6.4v11.2a.9.9 0 0 0 1.4.75l8.2-5.6a.9.9 0 0 0 0-1.5l-8.2-5.6A.9.9 0 0 0 5 6.4z"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.3 8.8a1 1 0 0 1 1.4 0L12 14.1l5.3-5.3a1 1 0 1 1 1.4 1.4l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.4z"/></svg>',
    expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.7 15.2a1 1 0 0 1-1.4 0L12 9.9l-5.3 5.3a1 1 0 0 1-1.4-1.4l6-6a1 1 0 0 1 1.4 0l6 6a1 1 0 0 1 0 1.4z"/></svg>',
    vol0: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z"/></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z"/><path d="M15.2 8.4a5 5 0 0 1 0 7.2M17.8 5.8a8.6 8.6 0 0 1 0 12.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="3.9" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="17.2" cy="6.8" r="1.2"/></svg>'
  };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var igUrl = function (h) { return "https://www.instagram.com/" + encodeURIComponent(h) + "/"; };
  var igTag = function (p) { return p.ig ? '<a class="lp-ig" href="' + igUrl(p.ig) + '" target="_blank" rel="noopener noreferrer">' + ICON.ig + "@" + esc(p.ig) + "</a>" : ""; };
  var fmt = function (s) { if (!isFinite(s) || s < 0) s = 0; var m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ":" + (r < 10 ? "0" : "") + r; };
  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function boot() {
    if (!document.querySelector('link[href^="/look-player.css"]')) {
      var css = document.createElement("link");
      css.rel = "stylesheet"; css.href = "/look-player.css?v=10";
      document.head.appendChild(css);
    }
    var audio = new Audio();
    audio.preload = "metadata";
    audio.id = "look-player-audio";
    var state = { index: 0, expanded: false };
    var listeners = [];
    var started = false; // true once the user played something in this page: then links open in the frame
    var frameEl = null; // #look-frame while another page is shown over this one

    /* ---------------------------------------------------------------- markup */
    var root = document.createElement("div");
    root.id = "look-player";
    root.className = "look-no-glass";
    root.innerHTML =
      '<div class="lp-mini" role="region" aria-label="Player #chaoscore">' +
        '<span class="lp-grip" aria-hidden="true"></span>' +
        '<button class="lp-cover-btn" type="button" data-lp="expand" aria-label="Apri il player a schermo intero"><img class="lp-cover" data-lp-cover alt=""></button>' +
        '<button class="lp-meta" type="button" data-lp="expand"><span class="lp-title" data-lp-title></span><span class="lp-artist" data-lp-artist></span></button>' +
        '<div class="lp-ctrl">' +
          '<button type="button" data-lp="prev" aria-label="Precedente">' + ICON.prev + "</button>" +
          '<button type="button" class="lp-play" data-lp="toggle" aria-label="Play">' + ICON.play + "</button>" +
          '<button type="button" data-lp="next" aria-label="Successiva">' + ICON.next + "</button>" +
          '<button type="button" class="lp-up" data-lp="expand" aria-label="Schermo intero">' + ICON.expand + "</button>" +
        "</div>" +
        '<div class="lp-bar"><i data-lp-fill></i></div>' +
      "</div>" +
      '<section class="lp-full" aria-label="Player a schermo intero" aria-hidden="true">' +
        '<div class="lp-bg"><img data-lp-cover alt=""></div>' +
        '<div class="lp-scroll">' +
          '<header class="lp-head"><button type="button" data-lp="collapse" aria-label="Riduci il player">' + ICON.down + '</button>' +
            '<div><small>IN RIPRODUZIONE DA</small><b data-lp-album></b></div>' +
            '<button type="button" class="lp-size" data-lp="size" aria-label="Ingrandisci o riduci">' + ICON.expand + '</button><span class="lp-grip" aria-hidden="true"></span></header>' +
          '<div class="lp-main"><div class="lp-art"><img class="lp-big-cover" data-lp-cover alt=""></div><div class="lp-now">' +
          '<div class="lp-info"><div><h2 data-lp-title></h2><p data-lp-artists></p></div></div>' +
          '<div class="lp-seek" data-lp-seek><div class="lp-track"><i data-lp-fill></i><b data-lp-knob></b></div>' +
            '<div class="lp-times"><span data-lp-now>0:00</span><span data-lp-dur>0:00</span></div></div>' +
          '<div class="lp-big-ctrl">' +
            '<button type="button" data-lp="prev" aria-label="Precedente">' + ICON.prev + "</button>" +
            '<button type="button" class="lp-play big" data-lp="toggle" aria-label="Play">' + ICON.play + "</button>" +
            '<button type="button" data-lp="next" aria-label="Successiva">' + ICON.next + "</button>" +
          "</div>" +
          '<div class="lp-vol"><button type="button" data-lp="mute" aria-label="Muto">' + ICON.vol0 + '</button>' +
            '<input type="range" min="0" max="1" step="0.01" data-lp-volume aria-label="Volume">' + '<span aria-hidden="true">' + ICON.vol + "</span></div></div></div><div class=\"lp-side\">" +
          '<div class="lp-card"><h3>Riconoscimenti</h3><div data-lp-credits></div></div>' +
          '<div class="lp-card"><h3>Prossime tracce</h3><ol class="lp-queue" data-lp-queue></ol></div>' +
          '<a class="lp-album-link" data-lp-albumlink href="/chaoscore/player">Apri l\'album #chaoscore</a>' +
        "</div></div>" +
      "</section>";
    root.appendChild(audio);
    document.body.appendChild(root);
    document.body.classList.add("look-player-on");

    var mini = root.querySelector(".lp-mini");
    var full = root.querySelector(".lp-full");
    var all = function (sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };

    /* ---------------------------------------------------------------- state */
    function track() { return tracks[state.index] || tracks[0]; }
    function cover() {
      var c = null;
      try { c = localStorage.getItem("chaoscore-selected-cover"); } catch (e) {}
      return c || album.cover;
    }
    function snapshot() { return { index: state.index, playing: !audio.paused, time: audio.currentTime || 0, duration: audio.duration || 0, started: started }; }
    function emit() { var s = snapshot(); listeners.slice().forEach(function (fn) { try { fn(s); } catch (e) {} }); }
    var lastSave = 0;
    function save(force) {
      var now = Date.now();
      if (!force && now - lastSave < 1500) return;
      lastSave = now;
      store.set({ index: state.index, time: audio.currentTime || 0, volume: audio.volume, muted: audio.muted, ts: now });
    }

    function renderTrack() {
      var t = track(), c = cover();
      all("[data-lp-cover]").forEach(function (img) { if (img.getAttribute("src") !== c) img.setAttribute("src", c); });
      all("[data-lp-title]").forEach(function (el) { el.textContent = t.title; });
      all("[data-lp-artist]").forEach(function (el) { el.textContent = t.artists.join(", "); });
      all("[data-lp-album]").forEach(function (el) { el.textContent = album.title; });
      var artistsIg = { "Douglas Busta": "douglasbusta_uzi", "39Redboy": "39redboy", "Gador": "ohmygador", "Deffy": "dd_deffy" };
      root.querySelector("[data-lp-artists]").innerHTML = t.artists.map(function (n) {
        return artistsIg[n] ? '<a href="' + igUrl(artistsIg[n]) + '" target="_blank" rel="noopener noreferrer">' + esc(n) + "</a>" : esc(n);
      }).join(", ");
      var people = [], byName = {};
      t.credits.forEach(function (c) {
        c.people.forEach(function (p) {
          if (!byName[p.name]) { byName[p.name] = { p: p, roles: [] }; people.push(byName[p.name]); }
          byName[p.name].roles.push(c.role);
        });
      });
      var rows = people.map(function (e) { return '<div class="lp-credit"><div><b>' + esc(e.p.name) + "</b><span>" + esc(e.roles.join(" · ")) + "</span></div>" + igTag(e.p) + "</div>"; });
      rows.push('<div class="lp-credit"><div><b>' + esc(album.coverBy.name) + "</b><span>Copertina</span></div>" + igTag(album.coverBy) + "</div>");
      rows.push('<div class="lp-credit"><div><b>' + esc(album.label.name) + "</b><span>Etichetta</span></div>" + igTag(album.label) + "</div>");
      root.querySelector("[data-lp-credits]").innerHTML = rows.join("");
      var q = [];
      for (var i = 1; i < tracks.length && q.length < 5; i++) {
        var k = (state.index + i) % tracks.length;
        q.push('<li><button type="button" data-lp-queue-index="' + k + '"><span>' + (k + 1) + "</span><b>" + esc(tracks[k].title) + "</b><small>" + esc(tracks[k].artists.join(", ")) + "</small></button></li>");
      }
      root.querySelector("[data-lp-queue]").innerHTML = q.join("");
      root.querySelector("[data-lp-albumlink]").setAttribute("href", album.page);
      if ("mediaSession" in navigator && window.MediaMetadata) {
        try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artists.join(", "), album: album.title, artwork: [{ src: new URL(c, location.href).href, sizes: "512x512" }] }); } catch (e) {}
      }
    }
    function renderPlay() {
      var playing = !audio.paused;
      all(".lp-play").forEach(function (b) { b.innerHTML = playing ? ICON.pause : ICON.play; b.setAttribute("aria-label", playing ? "Pausa" : "Play"); });
      root.classList.toggle("is-playing", playing);
      if ("mediaSession" in navigator) try { navigator.mediaSession.playbackState = playing ? "playing" : "paused"; } catch (e) {}
    }
    var seeking = false;
    function renderTime() {
      var d = audio.duration || 0, t = seeking ? seekTo : audio.currentTime || 0, p = d ? Math.min(1, t / d) : 0;
      all("[data-lp-fill]").forEach(function (el) { el.style.transform = "scaleX(" + p + ")"; });
      var knob = root.querySelector("[data-lp-knob]"); knob.style.left = (p * 100) + "%";
      var now = fmt(t), dur = fmt(d);
      var a = root.querySelector("[data-lp-now]"), b = root.querySelector("[data-lp-dur]");
      if (a.textContent !== now) a.textContent = now;
      if (b.textContent !== dur) b.textContent = dur;
    }
    function renderVolume() {
      var v = root.querySelector("[data-lp-volume]");
      if (document.activeElement !== v) v.value = audio.muted ? 0 : audio.volume;
      v.style.setProperty("--v", (audio.muted ? 0 : audio.volume) * 100 + "%");
    }
    var frame = 0;
    function loop() {
      frame = 0;
      renderTime();
      if (!audio.paused && !document.hidden) frame = requestAnimationFrame(loop);
    }
    function kick() { if (!frame) frame = requestAnimationFrame(loop); }

    /* ---------------------------------------------------------------- playback */
    function load(index, time) {
      state.index = (index + tracks.length) % tracks.length;
      var src = track().src;
      if (audio.getAttribute("src") !== src) { audio.setAttribute("src", src); audio.load(); }
      if (time) {
        var go = function () { try { audio.currentTime = time; } catch (e) {} audio.removeEventListener("loadedmetadata", go); renderTime(); };
        if (audio.readyState >= 1) go(); else audio.addEventListener("loadedmetadata", go);
      }
      counter.reset();
      renderTrack(); renderTime(); emit(); save(true);
    }
    function play() {
      started = true;
      var p = audio.play();
      if (p && p.catch) p.catch(function () { renderPlay(); });
    }
    var api = {
      ownsAlbum: onAlbum,
      ownPath: location.pathname,
      state: state,
      tracks: tracks,
      playIndex: function (i) { if (i === state.index && audio.getAttribute("src")) { api.toggle(); return; } load(i, 0); play(); },
      toggle: function () { if (audio.paused) play(); else audio.pause(); },
      play: play,
      pause: function () { audio.pause(); },
      next: function () { load(state.index + 1, 0); play(); },
      prev: function () { if ((audio.currentTime || 0) > 3) { audio.currentTime = 0; return; } load(state.index - 1, 0); play(); },
      expand: function () { setExpanded(true); },
      collapse: function () { setExpanded(false); },
      refreshCover: function () { renderTrack(); },
      subscribe: function (fn) { listeners.push(fn); try { fn(snapshot()); } catch (e) {} return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
      openFrame: function (url) { openFrame(url); },
      closeFrame: function () { closeFrame(); }
    };
    window.LookPlayer = api;

    audio.addEventListener("play", function () { renderPlay(); kick(); emit(); });
    audio.addEventListener("pause", function () { renderPlay(); emit(); save(true); });
    audio.addEventListener("timeupdate", function () { if (audio.paused) renderTime(); counter.tick(); save(false); });
    audio.addEventListener("loadedmetadata", function () { renderTime(); emit(); });
    audio.addEventListener("volumechange", function () { renderVolume(); save(true); });
    audio.addEventListener("ended", function () {
      if (state.index < tracks.length - 1) api.next();
      else { load(0, 0); emit(); } // end of the album: back to track 1, paused
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) kick(); });
    addEventListener("pagehide", function () { save(true); });

    if ("mediaSession" in navigator) {
      var ms = navigator.mediaSession;
      try {
        ms.setActionHandler("play", play);
        ms.setActionHandler("pause", function () { audio.pause(); });
        ms.setActionHandler("previoustrack", api.prev);
        ms.setActionHandler("nexttrack", api.next);
        ms.setActionHandler("seekto", function (d) { audio.currentTime = d.seekTime; });
      } catch (e) {}
    }

    /* ---------------------------------------------------------------- play counter (30 s really listened) */
    var counter = (function () {
      var counted = false, listened = 0, last = 0, sending = false, client = null;
      function supa() {
        if (client) return Promise.resolve(client);
        if (window.lookSupabase) { client = window.lookSupabase; return Promise.resolve(client); }
        var make = function () {
          client = window.supabase.createClient("https://giixvsfwsguudrvvbmkj.supabase.co", "sb_publishable_Ae2dmdo-KYyNxcVntZg_2Q_xkWq5Bzm",
            { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
          return client;
        };
        if (window.supabase && window.supabase.createClient) return Promise.resolve(make());
        return new Promise(function (resolve, reject) {
          var s = document.createElement("script");
          s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
          s.onload = function () { resolve(make()); };
          s.onerror = reject;
          document.head.appendChild(s);
        });
      }
      function send() {
        if (counted || sending) return;
        sending = true;
        var id = state.index + 1;
        supa().then(function (c) { return c.rpc("record_chaoscore_play", { p_track_id: id }); })
          .then(function (r) { if (r && r.data === true) { counted = true; window.dispatchEvent(new CustomEvent("look-player-counted", { detail: id })); } })
          .catch(function () {})
          .then(function () { sending = false; });
      }
      return {
        reset: function () { counted = false; listened = 0; last = audio.currentTime || 0; },
        tick: function () {
          var now = audio.currentTime || 0;
          if (audio.paused || audio.seeking || counted) { last = now; return; }
          var d = now - last;
          if (d > 0 && d <= 2.5) listened += d;
          last = now;
          if (listened >= 30) send();
        }
      };
    })();
    audio.addEventListener("seeked", function () { counter.reset(); });

    /* ---------------------------------------------------------------- buttons */
    root.addEventListener("click", function (event) {
      var q = event.target.closest("[data-lp-queue-index]");
      if (q) { api.playIndex(+q.getAttribute("data-lp-queue-index")); return; }
      var b = event.target.closest("[data-lp]");
      if (!b || dragMoved) return;
      var what = b.getAttribute("data-lp");
      if (what === "toggle") api.toggle();
      else if (what === "next") api.next();
      else if (what === "prev") api.prev();
      else if (what === "expand") setExpanded(true);
      else if (what === "collapse") setExpanded(false);
      else if (what === "mute") audio.muted = !audio.muted;
      else if (what === "size") resize(size === "big" ? "mid" : "big");
    });
    root.querySelector("[data-lp-volume]").addEventListener("input", function (e) {
      audio.volume = +e.target.value; audio.muted = +e.target.value === 0; renderVolume();
    });

    /* seek bar of the full screen: drag the knob or tap anywhere */
    var seekTo = 0;
    var seekEl = root.querySelector("[data-lp-seek] .lp-track");
    function seekAt(x) { var r = seekEl.getBoundingClientRect(); seekTo = Math.max(0, Math.min(1, (x - r.left) / r.width)) * (audio.duration || 0); renderTime(); }
    seekEl.parentNode.addEventListener("pointerdown", function (e) {
      if (!audio.duration) return;
      e.preventDefault(); e.stopPropagation();
      seeking = true; seekEl.parentNode.classList.add("on");
      try { seekEl.parentNode.setPointerCapture(e.pointerId); } catch (x) {}
      seekAt(e.clientX);
      var move = function (m) { seekAt(m.clientX); };
      var up = function () {
        seeking = false; seekEl.parentNode.classList.remove("on");
        audio.currentTime = seekTo; renderTime();
        seekEl.parentNode.removeEventListener("pointermove", move);
        seekEl.parentNode.removeEventListener("pointerup", up);
        seekEl.parentNode.removeEventListener("pointercancel", up);
      };
      seekEl.parentNode.addEventListener("pointermove", move);
      seekEl.parentNode.addEventListener("pointerup", up);
      seekEl.parentNode.addEventListener("pointercancel", up);
    });

    /* ---------------------------------------------------------------- mini card: at the bottom, slides left/right; pull it up = it inflates */
    var dragMoved = false;
    var M = 12;
    var probe = document.createElement("div");
    probe.style.cssText = "position:fixed;left:0;bottom:0;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none";
    root.appendChild(probe);
    function phone() { return innerWidth < 760; }
    function dockSpace() { return phone() ? 66 + (probe.offsetHeight || 0) : (probe.offsetHeight || 0); } // phones have the bottom bar
    function miniY() { return innerHeight - mini.offsetHeight - dockSpace() - 12; }
    var miniX = null; // only for this page: on another page the card is back in the middle
    function clampX(x) { return Math.max(M, Math.min(innerWidth - mini.offsetWidth - M, x)); }
    function miniRect() {
      var x = clampX(miniX == null ? (innerWidth - mini.offsetWidth) / 2 : miniX);
      return { x: x, y: miniY(), w: mini.offsetWidth, h: mini.offsetHeight };
    }
    function place(animate) {
      var r = miniRect();
      mini.classList.toggle("lp-glide", !!animate && !reduced);
      mini.style.transform = "translate3d(" + r.x + "px," + r.y + "px,0)";
      var space = (innerHeight - r.y + 10) + "px";
      document.documentElement.style.setProperty("--look-player-space", space);
      var docs = [document];
      try { if (frameEl && frameEl.contentDocument) docs.push(frameEl.contentDocument); } catch (e) {}
      docs.forEach(function (d) { // keep the Instagram pill clear of the mini player
        var pill = d.querySelector("[data-look-instagram-follow]");
        if (pill) { pill.style.transition = "bottom .4s cubic-bezier(.2,.9,.2,1)"; pill.style.bottom = space; }
      });
      if (prog === 0) setRect(r, 0);
    }

    /* the big player is ONE box that grows from the mini card to its target (phone: almost the whole page,
       computer: the lower part of the screen, or the whole page with the size button) */
    var size = "mid"; // computer only: "mid" | "big"
    var prog = 0, from = null, to = null; // 0 = mini, 1 = open
    var scroller = full.querySelector(".lp-scroll");
    function target() {
      var W = innerWidth, H = innerHeight, safe = probe.offsetHeight || 0;
      if (phone()) return { x: 8, y: Math.max(8, H * .035), w: W - 16, h: H - Math.max(8, H * .035) - 8 - safe, kind: "phone" };
      if (size === "big") return { x: 24, y: 24, w: W - 48, h: H - 48, kind: "big" };
      var w = Math.min(1080, W - 48), h = Math.min(450, Math.max(330, H * .56));
      return { x: (W - w) / 2, y: H - h - 20, w: w, h: h, kind: "mid" };
    }
    function lerp(a, b, t) { return a + (b - a) * t; }
    // The box is laid out ONCE (big enough for both the mini card and the open player) and only its
    // clip-path moves while it inflates: no page layout per frame, so it stays smooth on phones and in the app.
    var boxKey = "";
    function setRect(r, p) {
      var t = to || target(), m = from || miniRect();
      var U = { x: Math.min(t.x, m.x, r.x), y: Math.min(t.y, m.y, r.y) };
      U.r = Math.max(t.x + t.w, m.x + m.w, r.x + r.w); U.b = Math.max(t.y + t.h, m.y + m.h, r.y + r.h);
      var key = [U.x, U.y, U.r, U.b, t.x, t.y].join(",");
      if (key !== boxKey) {
        boxKey = key;
        full.style.left = U.x + "px"; full.style.top = U.y + "px";
        full.style.width = (U.r - U.x) + "px"; full.style.height = (U.b - U.y) + "px";
        scroller.style.left = (t.x - U.x) + "px"; scroller.style.top = (t.y - U.y) + "px";
      }
      var rad = (20 + Math.max(0, Math.min(1, p)) * 8).toFixed(1);
      full.style.clipPath = full.style.webkitClipPath = "inset(" + (r.y - U.y).toFixed(1) + "px " + (U.r - r.x - r.w).toFixed(1) + "px " +
        (U.b - r.y - r.h).toFixed(1) + "px " + (r.x - U.x).toFixed(1) + "px round " + rad + "px)";
      root.style.setProperty("--lp-p", Math.max(0, Math.min(1, p)).toFixed(3));
    }
    function apply(p) {
      prog = p;
      var a = from || miniRect(), b = to || target();
      setRect({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) }, p);
      root.classList.toggle("is-growing", p > 0.001);
    }
    function layoutFor(t) {
      root.classList.remove("size-phone", "size-mid", "size-big");
      root.classList.add("size-" + t.kind);
      scroller.style.width = t.w + "px"; scroller.style.height = t.h + "px";
      root.style.setProperty("--lp-h", t.h + "px");
    }
    var springRaf = 0;
    function spring(goal, v0, done) { // damped spring on the progress: a little bounce, like something inflating
      cancelAnimationFrame(springRaf);
      if (reduced) { apply(goal); if (done) done(); return; }
      var x = prog, v = v0 || 0, last = performance.now();
      var k = goal === 1 ? 210 : 260, c = goal === 1 ? 20 : 28;
      var step = function (now) {
        var dt = Math.min(.032, (now - last) / 1000); last = now;
        var steps = 4;
        for (var i = 0; i < steps; i++) { var acc = -k * (x - goal) - c * v; v += acc * dt / steps; x += v * dt / steps; }
        if (goal === 0 && x < 0) { x = 0; v = 0; }
        apply(x);
        if (Math.abs(x - goal) < .0015 && Math.abs(v) < .01) { apply(goal); if (done) done(); return; }
        springRaf = requestAnimationFrame(step);
      };
      springRaf = requestAnimationFrame(step);
    }
    function begin() { // freeze the start and end boxes of this gesture
      var t = target();
      from = miniRect(); to = t;
      layoutFor(t);
      full.setAttribute("aria-hidden", "false");
    }
    function openPlayer(v0) {
      if (prog === 0 && !root.classList.contains("is-growing")) begin();
      state.expanded = true;
      root.classList.add("is-open");
      document.documentElement.classList.add("look-player-full");
      document.documentElement.classList.toggle("look-player-phone", phone());
      renderVolume(); renderTime();
      spring(1, v0);
    }
    function closePlayer(v0) {
      state.expanded = false;
      root.classList.remove("is-open");
      document.documentElement.classList.remove("look-player-full");
      from = miniRect();
      spring(0, v0, function () { root.classList.remove("is-growing"); full.setAttribute("aria-hidden", "true"); scroller.scrollTop = 0; });
    }
    function setExpanded(on) { if (on) openPlayer(0); else closePlayer(0); }
    function resize(newSize) { // computer: lower part <-> whole page, from where it is now
      var cur = { x: full.offsetLeft, y: full.offsetTop, w: full.offsetWidth, h: full.offsetHeight };
      size = newSize;
      root.classList.toggle("is-big", size === "big");
      var t = target();
      layoutFor(t);
      from = cur; to = t; prog = 0;
      spring(1, 0, function () { from = miniRect(); });
    }

    /* the mini card hangs like a real object: it swings while you carry it, you can lift it a little,
       you can throw it sideways and gravity drops it back to its place at the bottom with a small bounce */
    var body = { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, held: false, tx: 0, ty: 0, raf: 0, t: 0 };
    function bodyStep(now) {
      body.raf = 0;
      var dt = body.t ? Math.min(.033, (now - body.t) / 1000) : .016; body.t = now;
      var base = miniRect(), ax;
      if (body.held) { // follow the finger with a soft spring
        ax = (body.tx - body.x) * 420 - body.vx * 34;
        body.vy = (body.ty - body.y) / Math.max(dt, .001) * .5; body.y += (body.ty - body.y) * .5;
      } else { // free: friction sideways, gravity down to the resting line, bouncy floor
        ax = -body.vx * 2.6;
        body.vy += 2600 * dt;
        body.y += body.vy * dt;
        if (body.y > base.y) { body.y = base.y; body.vy = Math.abs(body.vy) > 120 ? -body.vy * .38 : 0; }
      }
      body.vx += ax * dt; body.x += body.vx * dt;
      var lo = M, hi = innerWidth - mini.offsetWidth - M;
      if (!body.held && (body.x < lo || body.x > hi)) { body.x = Math.max(lo, Math.min(hi, body.x)); body.vx = -body.vx * .45; }
      // pendulum: sideways acceleration tips the card, a spring brings it straight again
      body.va += (-ax * .045 - body.vx * .25 - body.a * 95 - body.va * 6) * dt; // degrees: pushed by acceleration, spring + air bring it back
      body.a += body.va * dt;
      body.a = Math.max(-14, Math.min(14, body.a));
      mini.style.transform = "translate3d(" + body.x.toFixed(1) + "px," + body.y.toFixed(1) + "px,0) rotate(" + body.a.toFixed(2) + "deg)";
      var still = !body.held && Math.abs(body.vx) < 4 && Math.abs(body.vy) < 4 && Math.abs(body.y - base.y) < .5 && Math.abs(body.a) < .05 && Math.abs(body.va) < .05;
      if (still) { miniX = body.x; mini.classList.remove("lp-dragging"); body.t = 0; place(false); return; }
      body.raf = requestAnimationFrame(bodyStep);
    }

    mini.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || e.target.closest(".lp-ctrl button")) return;
      var start = { x: e.clientX, y: e.clientY };
      var base = miniRect();
      var last = { y: e.clientY, t: performance.now() }, vy = 0;
      var mode = null; // "side" or "up"
      dragMoved = false;
      var move = function (m) {
        var dx = m.clientX - start.x, dy = m.clientY - start.y;
        if (!mode) {
          if (Math.hypot(dx, dy) < 7) return;
          mode = dy < 0 && Math.abs(dy) > Math.abs(dx) * .8 ? "up" : "side";
          dragMoved = true;
          try { mini.setPointerCapture(e.pointerId); } catch (x) {}
          if (mode === "up") { cancelAnimationFrame(springRaf); size = "mid"; root.classList.remove("is-big"); begin(); root.classList.add("is-pulling"); }
          else {
            mini.classList.add("lp-dragging");
            cancelAnimationFrame(body.raf); body.raf = 0;
            var r0 = mini.getBoundingClientRect();
            if (!body.t) { body.x = base.x; body.y = base.y; body.vx = body.vy = body.a = body.va = 0; }
            body.held = true; body.grab = { x: start.x - base.x, y: start.y - base.y };
          }
        }
        var now = performance.now();
        vy = (m.clientY - last.y) / Math.max(1, now - last.t); last = { y: m.clientY, t: now };
        if (mode === "side") {
          body.tx = Math.max(M - 30, Math.min(innerWidth - mini.offsetWidth - M + 30, m.clientX - body.grab.x));
          body.ty = base.y + Math.max(-90, Math.min(8, dy)) * .6; // it can be lifted a little, it is heavy
          if (!body.raf) body.raf = requestAnimationFrame(bodyStep);
        } else {
          // computer: past the middle size the drag keeps going up to the whole page
          if (!phone()) {
            var midTop = (size === "mid" ? to.y : null);
            if (size === "mid" && m.clientY < midTop - 30) { size = "big"; root.classList.add("is-big"); to = target(); layoutFor(to); }
            else if (size === "big" && m.clientY > 90) { size = "mid"; root.classList.remove("is-big"); to = target(); layoutFor(to); }
          }
          var travel = Math.max(120, base.y - to.y);
          apply(Math.max(0, Math.min(1.04, -dy / travel)));
        }
      };
      var end = function (u) {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        mini.classList.remove("lp-dragging");
        root.classList.remove("is-pulling");
        if (!mode) return;
        if (mode === "side") { body.held = false; if (!body.raf) body.raf = requestAnimationFrame(bodyStep); } // thrown: gravity does the rest
        else {
          var travel = Math.max(120, base.y - to.y), v = -vy * 1000 / travel; // progress per second
          if (prog > .28 || v > 1.6) openPlayer(Math.max(0, v)); else closePlayer(Math.min(0, v));
        }
        setTimeout(function () { dragMoved = false; }, 0);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    });
    addEventListener("resize", function () {
      place(false);
      if (state.expanded) { var t = target(); layoutFor(t); to = t; from = miniRect(); apply(1); }
    });

    /* open player: drag the header (or the cover) down and it deflates back into the mini card */
    (function () {
      var zones = [full.querySelector(".lp-head"), full.querySelector(".lp-art")];
      zones.forEach(function (zone) {
        zone.addEventListener("pointerdown", function (e) {
          if (e.button !== 0 || e.target.closest("button,a,input") || scroller.scrollTop > 4 || !state.expanded) return;
          var y0 = e.clientY, last = { y: y0, t: performance.now() }, vy = 0, moved = false;
          from = miniRect(); to = target();
          var travel = Math.max(120, from.y - to.y);
          var move = function (m) {
            var dy = m.clientY - y0;
            if (!moved && Math.abs(dy) < 6) return;
            if (!moved) { moved = true; cancelAnimationFrame(springRaf); root.classList.add("is-pulling"); try { zone.setPointerCapture(e.pointerId); } catch (x) {} }
            var now = performance.now(); vy = (m.clientY - last.y) / Math.max(1, now - last.t); last = { y: m.clientY, t: now };
            if (!phone() && (size === "mid" && dy < 0 || size === "big")) { // computer: resize between middle and whole page
              root.classList.remove("is-pulling");
              return;
            }
            apply(Math.max(0, Math.min(1, 1 - Math.max(0, dy) / travel)));
          };
          var end = function () {
            window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
            root.classList.remove("is-pulling");
            if (!moved) return;
            if (!phone()) {
              var dyEnd = last.y - y0;
              if (size === "mid" && dyEnd < -40) { resize("big"); return; }
              if (size === "big") { if (dyEnd > 60) resize("mid"); return; }
            }
            var v = -vy * 1000 / travel;
            if (prog < .72 || v < -1.6) closePlayer(Math.min(0, v)); else openPlayer(Math.max(0, v));
          };
          window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
        });
      });
    })();
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && state.expanded) closePlayer(0);
      if (e.key === " " && state.expanded && !e.target.closest("input,textarea,button")) { e.preventDefault(); api.toggle(); }
    });

    /* ---------------------------------------------------------------- site pages in a frame while the music plays */
    var ownUrl = location.href, ownTitle = document.title;
    function openFrame(url) {
      if (!frameEl) {
        frameEl = document.createElement("iframe");
        frameEl.id = "look-frame";
        frameEl.name = "look-frame";
        frameEl.title = "LOOK APP";
        frameEl.addEventListener("load", function () {
          var w;
          try { w = frameEl.contentWindow; if (!w.location.href || w.location.href === "about:blank") return; } catch (e) { return; }
          if (onAlbum && isAlbumPath(w.location.pathname)) { closeFrame(); return; }
          try { history.replaceState({ lookFrame: true }, "", w.location.pathname + w.location.search + w.location.hash); } catch (e) {}
          try { document.title = w.document.title || ownTitle; } catch (e) {}
          document.documentElement.classList.add("look-frame-ready");
          place(false);
        });
      }
      if (!frameEl.isConnected) {
        history.pushState({ lookFrame: true }, "", url);
        frameEl.src = url;
        document.body.appendChild(frameEl);
      } else {
        try { frameEl.contentWindow.location.assign(url); } catch (e) { frameEl.src = url; }
      }
      document.documentElement.classList.add("look-frame-open");
      window.dispatchEvent(new Event("look-frame-change"));
      setExpanded(false);
    }
    function closeFrame() {
      if (!frameEl || !frameEl.isConnected) return;
      document.documentElement.classList.remove("look-frame-open", "look-frame-ready");
      frameEl.remove();
      frameEl = null;
      document.title = ownTitle;
      window.dispatchEvent(new Event("look-frame-change"));
      if (history.state && history.state.lookFrame) history.back();
      else try { history.replaceState(null, "", ownUrl); } catch (e) {}
    }
    addEventListener("popstate", function (e) {
      if (frameEl && frameEl.isConnected && !(e.state && e.state.lookFrame)) {
        document.documentElement.classList.remove("look-frame-open", "look-frame-ready");
        frameEl.remove(); frameEl = null; document.title = ownTitle;
        window.dispatchEvent(new Event("look-frame-change"));
      }
    });
    document.addEventListener("click", function (event) {
      if (!started || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var a = event.target.closest && event.target.closest("a[href]");
      if (!a || root.contains(a) && !a.hasAttribute("data-lp-albumlink")) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;
      var url;
      try { url = new URL(a.href, location.href); } catch (e) { return; }
      if (url.origin !== location.origin || /^\/api\//.test(url.pathname) || /\.(zip|pkg|exe|dmg|gz|flac|mp3|wav|pdf|png|jpe?g)$/i.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search && url.hash) return; // same page anchor
      if (onAlbum && isAlbumPath(url.pathname)) { event.preventDefault(); closeFrame(); return; }
      event.preventDefault();
      openFrame(url.pathname + url.search + url.hash);
    }, true);

    /* ---------------------------------------------------------------- start */
    if (typeof saved.volume === "number") audio.volume = Math.max(0, Math.min(1, saved.volume));
    if (saved.muted) audio.muted = true;
    var startIndex = typeof saved.index === "number" && saved.index < tracks.length ? saved.index : 0;
    load(startIndex, recent ? saved.time || 0 : 0);
    renderPlay(); renderVolume();
    // show the card only once its stylesheet is in: measured without it, the card is huge and lands at the top
    var styled = function () { return getComputedStyle(mini).position === "fixed" && mini.offsetHeight > 0 && mini.offsetHeight < 120; };
    (function show() {
      if (!styled()) { setTimeout(show, 50); return; }
      place(false); root.classList.add("is-in"); // not in rAF: a hidden tab would leave the card in the corner
      requestAnimationFrame(function () { place(false); });
    })();
    var replace = function () { if (prog === 0 && styled()) place(false); };
    if (window.ResizeObserver) new ResizeObserver(replace).observe(mini);
    if (window.visualViewport) visualViewport.addEventListener("resize", replace); // phone address bar coming and going
    addEventListener("pageshow", replace);
    addEventListener("focus", replace);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) replace(); });
    setInterval(function () { // safety net: if anything moved the card off its place at the bottom, put it back
      if (prog !== 0 || mini.classList.contains("lp-dragging") || body.raf || !styled()) return;
      var r = mini.getBoundingClientRect(), want = miniRect();
      if (Math.abs(r.top - want.y) > 2) place(false);
    }, 1000);
    addEventListener("orientationchange", function () { setTimeout(replace, 300); });
    window.__lookPlayerBooting = false;
    window.dispatchEvent(new CustomEvent("look-player-ready"));
  }

  var go = function () {
    if (onAlbum && !window.__lookChaosVerified && !localOpen) { // wait for the tag check of the album page
      window.addEventListener("look-chaos-verified", go, { once: true });
      return;
    }
    try { sessionStorage.setItem(ON, "1"); } catch (e) {}
    needTracks(boot);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go, { once: true });
  else go();
})();
