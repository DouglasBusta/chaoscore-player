// LOOK APP universe (skin "neon"): the same space behind every page, red neon, a different view per section.
// WebGL through three.js, drawn in code (no images). Without WebGL the dark red background of the page stays.
// Presets: html[data-page] = busta-files | chaoscore | shop | bustacraft | account | legal.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const PRESETS = {
  // hue: galaxy core hue (0 = red), span: how far the arms drift in hue, cam: camera start, tilt: galaxy tilt
  "busta-files": { hue: .985, span: .07, arms: 3, tilt: -.42, cam: [-160, 150, 640], spin: .03, nebula: [.98, .03, .93, .0, .95], size: 1 },
  chaoscore:     { hue: .955, span: .10, arms: 2, tilt: -.9,  cam: [0, 60, 470],     spin: .05, nebula: [.93, .98, .9, .0, .96], size: .85 },
  shop:          { hue: .02,  span: .06, arms: 4, tilt: -.25, cam: [180, 230, 680],  spin: .025, nebula: [.03, .97, .06, .93, .0], size: 1.1 },
  bustacraft:    { hue: .97,  span: .12, arms: 3, tilt: -.35, cam: [0, 120, 620],    spin: .035, nebula: [.9, .98, .02, .94, .96], size: 1 },
  account:       { hue: .99,  span: .05, arms: 3, tilt: -.6,  cam: [0, 40, 1150],    spin: .02, nebula: [.98, .95, .02, .97, .93], size: .7 },
  legal:         { hue: .99,  span: .04, arms: 3, tilt: -1.1, cam: [0, 0, 1500],     spin: .012, nebula: [.98, .97, .99, .96, .0], size: .55 }
};
const preset = PRESETS[document.documentElement.dataset.page] || PRESETS["busta-files"];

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
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 5000);
  const [cx0, cy0, cz0] = preset.cam;
  camera.position.set(cx0, cy0, cz0);

  const sprite = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(.25, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const pointsOf = (count, place, colour, size, opacity) => {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), c = new THREE.Color();
    for (let i = 0; i < count; i++) { place(pos, i); colour(c, i); col.set([c.r, c.g, c.b], i * 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ size, map: sprite, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  };
  const wrap = (h) => ((h % 1) + 1) % 1;

  const small = window.innerWidth < 800;
  const count = Math.round((small ? 8000 : 20000) * preset.size);
  const step = (Math.PI * 2) / preset.arms;
  const galaxy = pointsOf(count, (p, i) => {
    const arm = i % preset.arms, t = Math.pow(Math.random(), .7), r = 30 + t * 520;
    const a = arm * step + t * 5.2 + (Math.random() - .5) * .55;
    p[i * 3] = Math.cos(a) * r + (Math.random() - .5) * 26;
    p[i * 3 + 1] = (Math.random() - .5) * (40 - t * 26);
    p[i * 3 + 2] = Math.sin(a) * r + (Math.random() - .5) * 26;
  }, (c, i) => {
    const t = Math.random();
    // white-hot core, neon red arms, a few pink/orange sparks
    c.setHSL(wrap(preset.hue + (Math.random() - .5) * preset.span * 2), .95, t < .08 ? .82 : .5 + Math.random() * .2);
  }, small ? 5 : 4, .9);
  galaxy.rotation.x = preset.tilt;
  scene.add(galaxy);

  const nebula = pointsOf(small ? 200 : 460, (p, i) => {
    const k = i % 5, nx = [-420, 380, -150, 260, 0][k], ny = [140, -120, -260, 260, -40][k], nz = [-500, -650, -380, -800, -900][k];
    p[i * 3] = nx + (Math.random() - .5) * 380; p[i * 3 + 1] = ny + (Math.random() - .5) * 230; p[i * 3 + 2] = nz + (Math.random() - .5) * 220;
  }, (c, i) => c.setHSL(preset.nebula[i % 5], .95, .42), 260, .045);
  scene.add(nebula);

  const stars = pointsOf(small ? 1400 : 3200, (p, i) => {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(900 + Math.random() * 1700);
    p.set([v.x, v.y, v.z], i * 3);
  }, (c) => c.setHSL(.98, .25, .78 + Math.random() * .22), 3, .9);
  scene.add(stars);

  let mx = 0, my = 0, scroll = 0, raf = null, lost = false, previous = performance.now();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  addEventListener("pointermove", (e) => { mx = e.clientX / Math.max(1, innerWidth) - .5; my = e.clientY / Math.max(1, innerHeight) - .5; }, { passive: true });
  const updateScroll = () => { scroll = Math.max(0, Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))); };
  addEventListener("scroll", updateScroll, { passive: true });

  const covered = () => document.documentElement.classList.contains("look-frame-open"); // another page is over this one
  const schedule = () => { if (raf === null && !document.hidden && !lost && !covered()) raf = requestAnimationFrame(frame); };
  addEventListener("look-frame-change", () => { previous = performance.now(); schedule(); });
  const suspend = () => { if (raf !== null) cancelAnimationFrame(raf); raf = null; };
  const resize = () => {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), ratio = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.5);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    updateScroll(); schedule();
  };
  function frame(now) {
    raf = null;
    if (document.hidden || lost) return;
    const dt = Math.max(0, Math.min(.05, (now - previous) / 1000));
    previous = now;
    if (!still) {
      galaxy.rotation.y += dt * preset.spin;
      stars.rotation.y += dt * .004;
      nebula.rotation.y -= dt * .006;
      // critically damped follow, frame-rate independent: smooth at 60 and 120 Hz alike
      const k = 1 - Math.exp(-dt * 2.4);
      camera.position.x += (cx0 + mx * 140 - camera.position.x) * k;
      camera.position.y += (cy0 - my * 90 - scroll * 160 - camera.position.y) * k;
    }
    camera.lookAt(0, -scroll * 120, 0);
    renderer.render(scene, camera);
    if (!still) schedule();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) suspend(); else { previous = performance.now(); schedule(); } });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; suspend(); });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; resize(); });
  addEventListener("resize", resize);
  resize();
  renderer.render(scene, camera);
  canvas.classList.add("on");
}
