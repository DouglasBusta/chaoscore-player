// LOOK APP universe (skin "neon"): the same space behind every page, red neon, a different object per section.
// WebGL through three.js, all drawn in code (no images). Without WebGL the dark red background of the page stays.
//   busta-files  spiral galaxy with a black hole in the middle (shadow, photon ring, accretion disk, lensed arc)
//   chaoscore    "butterfly": bipolar nebula like NGC 6302, two lobes pinched by a dark dusty ring, hidden hot star
//   shop         double helix: a two-armed galaxy whose arms are each two strands twisting round each other
//   bustacraft   emission nebula: glowing gas clouds, dust filaments and young bright stars
//   account      ring galaxy (Hoag's object): round core, empty gap, perfect outer ring (login, register, tag pages)
//   legal        quiet elliptical galaxy far away
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const page = document.documentElement.dataset.page || "busta-files";
const KIND = { "busta-files": "spiral", chaoscore: "butterfly", shop: "helix", bustacraft: "nebula", account: "ring", legal: "elliptical" }[page] || "spiral";
const VIEW = { // camera start, how fast it turns, tilt of the object
  spiral:     { cam: [-120, 170, 600], spin: .03, tilt: -.5 },
  butterfly:  { cam: [0, 40, 640], spin: .02, tilt: .35 },
  helix:      { cam: [160, 260, 640], spin: .035, tilt: -.62 },
  nebula:     { cam: [0, 30, 560], spin: .008, tilt: 0 },
  ring:       { cam: [0, 220, 820], spin: .02, tilt: -.95 },
  elliptical: { cam: [0, 0, 1100], spin: .01, tilt: -.3 }
}[KIND];

let canvas = document.getElementById("look-universe");
if (!canvas) {
  canvas = document.createElement("canvas");
  canvas.id = "look-universe";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
}

let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" }); }
catch { renderer = null; }

if (renderer) {
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 6000);
  const [cx0, cy0, cz0] = VIEW.cam;
  camera.position.set(cx0, cy0, cz0);
  const small = window.innerWidth < 800;
  const light = document.documentElement.classList.contains("look-light"); // phones, tablets, the app
  const N = (desk) => Math.round(small ? desk * .42 : desk);
  const R = Math.random;
  const gauss = () => (R() + R() + R() + R() - 2) / 2;
  const wrap = (h) => ((h % 1) + 1) % 1;

  const blob = (stops) => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`));
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  };
  const sprite = blob([[0, 1], [.25, .55], [1, 0]]);
  const soft = blob([[0, .9], [.5, .25], [1, 0]]); // very soft, for gas
  const points = (count, place, colour, size, opacity, map = sprite) => {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), c = new THREE.Color(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < count; i++) { place(p, i); pos.set([p.x, p.y, p.z], i * 3); c.setRGB(1, 1, 1); colour(c, i, p); col.set([c.r, c.g, c.b], i * 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ size, map, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  };
  const glow = (color, opacity, sx, sy = sx) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(sx, sy, 1);
    return s;
  };
  const darkMat = () => new THREE.MeshBasicMaterial({ color: 0x000000, depthWrite: true });

  const object = new THREE.Group();
  object.rotation.x = VIEW.tilt;
  scene.add(object);
  const billboards = []; // groups that always face the camera (black hole shadow, photon ring, lensed arc)
  const spinners = [];   // [object3d, speed] turning on their own

  /* ------------------------------------------------------------------ spiral + black hole */
  function spiral() {
    const arms = 4, step = Math.PI * 2 / arms;
    const g = points(N(19000), (p, i) => {
      const t = Math.pow(R(), .75), r = 70 + t * 520, a = (i % arms) * step + t * 5.6 + gauss() * .32;
      p.set(Math.cos(a) * r + gauss() * 22, gauss() * (34 - t * 24), Math.sin(a) * r + gauss() * 22);
    }, (c, i, p) => c.setHSL(wrap(.985 + gauss() * .05), .95, Math.hypot(p.x, p.z) < 140 ? .68 : .48 + R() * .22), small ? 5 : 4, .9);
    object.add(g); spinners.push([g, .03]);
    const bulge = points(N(1800), (p) => { const v = new THREE.Vector3().randomDirection().multiplyScalar(70 + Math.pow(R(), 2) * 110); p.set(v.x, v.y * .45, v.z); },
      (c) => c.setHSL(.03, .9, .6), 6, .5);
    object.add(bulge);
    blackHole(object, 1.5);
  }
  function blackHole(parent, s) {
    // accretion disk: white-hot inside, orange, deep red outside; inner rings turn faster (Kepler)
    const inner = 15 * s, outer = 64 * s;
    [[N(2600), inner, inner + 14 * s, .45], [N(2600), inner + 12 * s, outer, .16]].forEach(([count, r0, r1, speed]) => {
      const d = points(count, (p) => { const r = r0 + Math.pow(R(), 1.6) * (r1 - r0), a = R() * Math.PI * 2; p.set(Math.cos(a) * r, gauss() * 1.2 * s, Math.sin(a) * r); },
        (c, i, p) => { const k = (Math.hypot(p.x, p.z) - inner) / (outer - inner); c.setHSL(.1 - k * .11, 1, .9 - k * .45); }, small ? 3.4 : 2.8, .95);
      parent.add(d); spinners.push([d, speed]);
    });
    // doppler beaming: the side of the disk coming towards us looks brighter
    const beam = glow(0xffb070, .5, 80 * s, 24 * s);
    beam.position.set(-36 * s, 0, 10 * s);
    parent.add(beam);
    // facing the camera: black shadow, thin photon ring, the far side of the disk bent over and under the hole
    const bb = new THREE.Group();
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(12.5 * s, 48), darkMat());
    shadow.renderOrder = -1;
    bb.add(shadow);
    bb.add(new THREE.Mesh(new THREE.RingGeometry(12.6 * s, 13.9 * s, 72), new THREE.MeshBasicMaterial({ color: 0xffe2c0, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false })));
    bb.add(points(N(1600), (p) => {
      const a = R() * Math.PI * 2, r = 14.5 * s + Math.pow(R(), 1.8) * 15 * s;
      p.set(Math.cos(a) * r, Math.sin(a) * r * (Math.sin(a) > 0 ? 1.08 : .78), 0);
    }, (c, i, p) => { const top = p.y > 0 ? 1 : .55, k = (Math.hypot(p.x, p.y) - 14.5 * s) / (15 * s); c.setHSL(.09 - k * .08, 1, (.82 - k * .4) * top); }, small ? 2.6 : 2.2, .9));
    bb.add(glow(0xff4040, .3, 150 * s));
    parent.add(bb); billboards.push(bb);
  }

  /* ------------------------------------------------------------------ butterfly (bipolar nebula, NGC 6302) */
  function butterfly() {
    const L = 430;
    const lobeW = (u) => Math.sin(Math.PI * Math.pow(u, .62)) * 175 + 6; // pinched at the waist, round wings
    object.add(points(N(17000), (p, i) => {
      const side = i % 2 ? 1 : -1, u = Math.pow(R(), .8), w = lobeW(u);
      const shell = R() < .7 ? .82 + R() * .18 : R(); // most gas on the surface of each lobe
      const a = R() * Math.PI * 2;
      p.set(side * (14 + u * L), Math.cos(a) * w * shell * 1.08, Math.sin(a) * w * shell * .7);
    }, (c, i, p) => {
      const u = Math.abs(p.x) / L, edge = Math.hypot(p.y, p.z / .7) / 190;
      if (R() < .07 && edge > .6) c.setHSL(.7, .8, .62); // a few violet-blue edges
      else c.setHSL(wrap(.07 - u * .1 + gauss() * .02), .95, .78 - u * .4); // hot near the star, red wings
    }, small ? 4.6 : 3.8, .85));
    for (let k = 0; k < 18; k++) {
      const side = k % 2 ? 1 : -1, u = .2 + (k >> 1) / 9 * .7, w = lobeW(u);
      const g = glow(new THREE.Color().setHSL(wrap(.99 + u * .05), .95, .45), .14, w * 1.6, w * 1.2);
      g.position.set(side * u * L, gauss() * 20, 0);
      object.add(g);
    }
    object.add(points(N(2400), (p, i) => { // filaments shot out of the centre
      const k = i % 24, a = k / 24 * Math.PI * 2, side = k % 2 ? 1 : -1, t = R();
      p.set(side * t * L * .95, Math.cos(a) * t * 150 + gauss() * 4, Math.sin(a) * t * 90 + gauss() * 4);
    }, (c) => c.setHSL(.02, 1, .6), 2.4, .7));
    object.add(glow(0xffe2c4, .9, 90)); // the hot star, mostly hidden by the dust ring
    const torus = new THREE.Mesh(new THREE.TorusGeometry(34, 15, 16, 48), darkMat());
    torus.rotation.y = Math.PI / 2; torus.renderOrder = -1;
    object.add(torus);
  }

  /* ------------------------------------------------------------------ double helix galaxy */
  function helix() {
    const g = points(N(19000), (p, i) => {
      const arm = i % 2, strand = (i >> 1) % 2, t = Math.pow(R(), .8);
      const r = 40 + t * 540, a = arm * Math.PI + t * 4.8;
      const phase = t * 38 + strand * Math.PI, amp = 10 + t * 26; // two strands twisting round each arm
      const off = Math.cos(phase) * amp;
      p.set(Math.cos(a) * (r + off) + gauss() * 14, Math.sin(phase) * amp + gauss() * 8, Math.sin(a) * (r + off) + gauss() * 14);
    }, (c, i) => c.setHSL((i >> 1) % 2 ? .955 : .01, .95, .5 + R() * .2), small ? 4.6 : 3.6, .9);
    object.add(g); spinners.push([g, .035]);
    const disc = points(N(6000), (p) => { const r = Math.pow(R(), .7) * 560, a = R() * Math.PI * 2; p.set(Math.cos(a) * r, gauss() * 14, Math.sin(a) * r); },
      (c) => c.setHSL(.98, .8, .3 + R() * .15), 3, .5);
    object.add(disc); spinners.push([disc, .035]);
    const bar = points(N(2600), (p) => p.set(gauss() * 70, gauss() * 12, gauss() * 18), (c) => c.setHSL(.04, .9, .7), 4.5, .7);
    object.add(bar); spinners.push([bar, .035]);
  }

  /* ------------------------------------------------------------------ emission nebula */
  function nebula() {
    const blobs = [[-260, 80, -120, 230, .985], [180, -40, -60, 260, .93], [40, 180, -260, 200, .02], [-60, -170, -40, 180, .955], [320, 170, -300, 170, .5]];
    const gas = new THREE.Group();
    blobs.forEach((b) => {
      const col = new THREE.Color().setHSL(b[4], b[4] === .5 ? .6 : .95, b[4] === .5 ? .35 : .45);
      for (let k = 0; k < 7; k++) {
        const g = glow(col, .16, b[3] * (1.1 + R() * .9), b[3] * (.8 + R() * .6));
        g.position.set(b[0] + gauss() * b[3] * .6, b[1] + gauss() * b[3] * .35, b[2] + gauss() * b[3] * .3);
        gas.add(g);
      }
    });
    object.add(gas); spinners.push([gas, .006]);
    object.add(points(N(9000), (p, i) => { // thin glowing filaments
      const k = i % 9, t = R() * 2 - 1, a = k * .7;
      p.set(Math.cos(a) * t * 420 + Math.sin(t * 6 + k) * 40 + gauss() * 10, Math.sin(a) * t * 260 + Math.cos(t * 5 + k) * 50 + gauss() * 10, gauss() * 120 - 80);
    }, (c, i) => c.setHSL(wrap(.97 + (i % 9) * .012), .95, .55), small ? 2.6 : 2.2, .55));
    object.add(points(N(160), (p) => p.set(gauss() * 380, gauss() * 220, gauss() * 120), () => {}, 4, .9)); // young white stars
  }

  /* ------------------------------------------------------------------ ring galaxy */
  function ring() {
    object.add(points(N(5000), (p) => { const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.pow(R(), 1.8) * 120); p.set(v.x, v.y * .8, v.z); },
      (c, i, p) => c.setHSL(.05, .85, Math.max(.2, .8 - p.length() / 300)), 4, .8));
    const ringPts = points(N(12000), (p) => { const a = R() * Math.PI * 2, r = 330 + gauss() * 34; p.set(Math.cos(a) * r, gauss() * 10, Math.sin(a) * r); },
      (c) => c.setHSL(wrap(.975 + gauss() * .04), .95, .52 + R() * .15), small ? 4.4 : 3.4, .9);
    object.add(ringPts); spinners.push([ringPts, .02]);
  }

  /* ------------------------------------------------------------------ elliptical */
  function elliptical() {
    object.add(points(N(14000), (p) => { const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.pow(R(), 1.6) * 420); p.set(v.x * 1.3, v.y * .7, v.z); },
      (c, i, p) => c.setHSL(.99, .7, Math.max(.25, .85 - p.length() / 800)), small ? 4.4 : 3.8, .9));
    object.add(glow(0xff8a8a, .35, 520, 300));
  }

  ({ spiral, butterfly, helix, nebula, ring, elliptical })[KIND]();

  const stars = points(small ? 1400 : 3200, (p) => p.copy(new THREE.Vector3().randomDirection().multiplyScalar(1100 + R() * 1800)),
    (c) => c.setHSL(.98, .25, .78 + R() * .22), 3, .9);
  scene.add(stars);

  let mx = 0, my = 0, scroll = 0, raf = null, lost = false, previous = performance.now();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // computers: the mouse moves the sky; phones: the gyroscope (tilt the phone and the universe follows)
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mx = e.clientX / Math.max(1, innerWidth) - .5; my = e.clientY / Math.max(1, innerHeight) - .5; } }, { passive: true });
  let tilt0 = null;
  const onTilt = (e) => {
    if (e.beta == null || e.gamma == null) return;
    const landscape = Math.abs(screen.orientation?.angle ?? window.orientation ?? 0) === 90;
    const x = landscape ? e.beta : e.gamma, y = landscape ? -e.gamma : e.beta;
    if (!tilt0) tilt0 = { x, y };                       // the way the phone is held at first is "straight"
    tilt0.x += (x - tilt0.x) * .004; tilt0.y += (y - tilt0.y) * .004;   // and slowly re-centres if you change grip
    mx = Math.max(-.5, Math.min(.5, (x - tilt0.x) / 50));
    my = Math.max(-.5, Math.min(.5, (y - tilt0.y) / 50));
    schedule();
  };
  const startTilt = () => addEventListener("deviceorientation", onTilt, { passive: true });
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
    // iPhone: Safari asks once, and only after a tap on the page
    const ask = () => { DeviceOrientationEvent.requestPermission().then((r) => { if (r === "granted") startTilt(); }).catch(() => {}); };
    addEventListener("touchend", ask, { once: true, passive: true });
  } else if (typeof DeviceOrientationEvent !== "undefined") startTilt();
  const updateScroll = () => { scroll = Math.max(0, Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))); };
  // the sky follows the page while it scrolls (on phones too): scrolling wakes the loop up
  addEventListener("scroll", () => { updateScroll(); schedule(); }, { passive: true });

  const covered = () => document.documentElement.classList.contains("look-frame-open"); // another page is over this one
  const schedule = () => { if (raf === null && !document.hidden && !lost && !covered()) raf = requestAnimationFrame(frame); };
  addEventListener("look-frame-change", () => { previous = performance.now(); schedule(); });
  const suspend = () => { if (raf !== null) cancelAnimationFrame(raf); raf = null; };
  // sharpness: phones get their real pixels (up to 2x), computers up to 1.5x; if frames get slow the quality
  // steps down by itself (and back up when there is room), so the page never stutters
  const maxRatio = Math.min(devicePixelRatio || 1, light || small ? 2 : 1.5);
  const steps = [maxRatio, maxRatio * .8, maxRatio * .65, Math.max(1, maxRatio * .5)].filter((v, i, a) => i === 0 || v < a[i - 1] - .05);
  let quality = 0, slow = 0, fast = 0;
  // the canvas is as tall as the screen without the address bar: on iPhone the bar coming and going changes
  // innerHeight at every scroll, and resizing the drawing buffer each time made the sky flicker and cost a frame
  let tallest = 0, lastW = 0;
  const resize = () => {
    const w = Math.max(1, innerWidth);
    if (w !== lastW) { tallest = 0; lastW = w; }
    tallest = Math.max(tallest, innerHeight);   // grows once when the bar hides, then stays
    const h = Math.max(1, Math.round(light ? tallest : innerHeight)), ratio = steps[quality];
    canvas.style.height = h + "px";
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    updateScroll(); schedule();
  };
  const tune = (ms) => {
    if (ms > (light ? 40 : 24)) { fast = 0; if (++slow > 20 && quality < steps.length - 1) { quality++; slow = 0; resize(); } }
    else if (ms < (light ? 24 : 14)) { slow = 0; if (++fast > 240 && quality > 0) { quality--; fast = 0; resize(); } }
  };
  const turned = KIND === "butterfly" || KIND === "nebula" || KIND === "elliptical";
  const draw = () => {
    camera.lookAt(0, -scroll * 120, 0);
    for (const b of billboards) b.quaternion.copy(object.quaternion).invert().multiply(camera.quaternion);
    renderer.render(scene, camera);
  };
  let lastDraw = 0, baseY = 0, lastBase = 0;
  function frame(now) {
    raf = null;
    if (document.hidden || lost) return;
    if (light && now - lastDraw < 30) { schedule(); return; } // phones: about 30 fps
    if (lastDraw && !still && now - lastDraw < 1000) tune(now - lastDraw);
    lastDraw = now;
    const dt = Math.max(0, Math.min(.05, (now - previous) / 1000));
    previous = now;
    if (!still) {
      if (turned) object.rotation.y += dt * VIEW.spin;
      for (const [o, speed] of spinners) o.rotation.y += dt * speed;
      stars.rotation.y += dt * .004;
      const k = 1 - Math.exp(-dt * 2.4); // damped follow, smooth at 60 and 120 Hz alike
      camera.position.x += (cx0 + mx * 140 - camera.position.x) * k;
      camera.position.y += (cy0 - my * 90 - camera.position.y + baseY) * k;
    }
    // scroll moves the camera at once (no lag): the sky slides with the page under the finger
    camera.position.y += (baseY = -scroll * 160) - lastBase; lastBase = baseY;
    draw();
    if (!still) schedule();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) suspend(); else { previous = performance.now(); lastDraw = 0; schedule(); } });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; suspend(); });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; resize(); });
  addEventListener("resize", resize);
  if (location.search.includes("skydebug")) window.__sky = { camera, get quality() { return steps[quality]; }, get frames() { return lastDraw; }, get scroll() { return scroll; }, get base() { return baseY; } }; // test hook
  resize();
  draw();
  canvas.classList.add("on");
}
