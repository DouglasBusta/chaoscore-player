// The BustaCraft universe for the web: a slowly turning galaxy of points, nebula glow and drifting stars,
// with the camera following the mouse a little (as in the plugins). WebGL through three.js; without WebGL the
// dark space background of the page stays.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const canvas = document.getElementById("universe");
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" }); }
catch { renderer = null; }

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setClearColor(0x030b1a, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 4000);
  camera.position.set(0, 120, 620);

  // Soft round point sprite drawn in code (no image files).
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

  // Spiral galaxy: three arms, cyan core fading to violet and magenta.
  const small = window.innerWidth < 800;
  const galaxy = pointsOf(small ? 9000 : 22000, (p, i) => {
    const arm = i % 3, t = Math.pow(Math.random(), .7), r = 30 + t * 520;
    const a = arm * 2.094 + t * 5.2 + (Math.random() - .5) * .55;
    p[i * 3] = Math.cos(a) * r + (Math.random() - .5) * 26;
    p[i * 3 + 1] = (Math.random() - .5) * (40 - t * 26);
    p[i * 3 + 2] = Math.sin(a) * r + (Math.random() - .5) * 26;
  }, (c, i) => c.setHSL(.53 + Math.random() * .3 * (i % 3 === 2 ? 1.4 : 1), .85, .55 + Math.random() * .25), small ? 5 : 4, .85);
  galaxy.rotation.x = -.35;
  scene.add(galaxy);

  // Nebula glow: big faint points in clusters.
  const nebula = pointsOf(small ? 220 : 500, (p, i) => {
    const k = i % 5, cx = [-420, 380, -150, 260, 0][k], cy = [140, -120, -260, 260, -40][k], cz = [-500, -650, -380, -800, -900][k];
    p[i * 3] = cx + (Math.random() - .5) * 360; p[i * 3 + 1] = cy + (Math.random() - .5) * 220; p[i * 3 + 2] = cz + (Math.random() - .5) * 200;
  }, (c, i) => c.setHSL([.78, .55, .92, .62, .7][i % 5], .9, .45), 160, .07);
  scene.add(nebula);

  // Background stars.
  const stars = pointsOf(small ? 1500 : 3500, (p, i) => {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(900 + Math.random() * 1600);
    p.set([v.x, v.y, v.z], i * 3);
  }, (c) => c.setHSL(.6, .2, .75 + Math.random() * .25), 3, .9);
  scene.add(stars);

  let mx = 0, my = 0, scroll = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
  addEventListener("scroll", () => { scroll = scrollY / Math.max(1, document.body.scrollHeight - innerHeight); }, { passive: true });
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener("resize", resize); resize();

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = performance.now(), running = true;
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) { last = performance.now(); requestAnimationFrame(frame); } });
  function frame(now) {
    if (!running) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!still) { galaxy.rotation.y += dt * .035; stars.rotation.y += dt * .004; }
    camera.position.x += (mx * 140 - camera.position.x) * .04;
    camera.position.y += (120 - my * 90 - scroll * 160 - camera.position.y) * .04;
    camera.lookAt(0, -scroll * 120, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
