/* Antponette · the 3D coin (three.js r169, local). Lazy: imported only when the token section comes near the viewport.
   Front = the cat in profile, back = the cat facing you, reeded gold edge. Drag to turn (inertia), idle drift otherwise.
   Quality: DPR up to 2, drops to 1 if the first 90 frames average over 24 ms. ?q=off keeps the still image. */
import * as THREE from '/vendor/three.module.min.js';

export function mountCoin(box) {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'off' || box.dataset.mounted) return;
  box.dataset.mounted = '1';
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return; }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dpr = Math.min(2, devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  box.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 50); cam.position.set(0, 0, 5.5);

  // environment: a soft studio made of a few emissive panels (no HDR file needed)
  const pm = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const panel = (w, h, c, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m); };
  env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x0b0907, side: THREE.BackSide })));
  panel(10, 6, 0xfff0d0, -6, 4, 4, .9);       // warm window, upper left
  panel(6, 10, 0x8fe3bf, 7, 0, -2, -1.2);     // faint jade rim
  panel(14, 3, 0xffe2a8, 0, 8, 0, 0, Math.PI / 2);
  panel(8, 8, 0x3a2c1a, 0, -7, 2, 0, -Math.PI / 2);
  scene.environment = pm.fromScene(env, .03).texture;

  const loader = new THREE.TextureLoader();
  const tex = (url) => { const t = loader.load(url, () => { ready++; if (ready === 2) start(); }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  let ready = 0;
  const front = tex(box.dataset.front), back = tex(box.dataset.back);
  // reeded edge: vertical stripes as a bump map
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 8;
  const cx = cv.getContext('2d'); for (let i = 0; i < 512; i += 4) { cx.fillStyle = i % 8 ? '#333' : '#ddd'; cx.fillRect(i, 0, 4, 8); }
  const reed = new THREE.CanvasTexture(cv); reed.wrapS = reed.wrapT = THREE.RepeatWrapping; reed.repeat.set(6, 1);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a948, metalness: 1, roughness: .32, bumpMap: reed, bumpScale: 1.4 });
  const faceMat = (map) => new THREE.MeshStandardMaterial({ map, metalness: .42, roughness: .42, color: 0xffffff });
  const geo = new THREE.CylinderGeometry(1, 1, .11, 160, 1, false);
  geo.rotateX(Math.PI / 2);   // caps face ±z
  // cap UVs straight from positions (the cylinder's own cap UVs come out turned 90° after rotateX):
  // front cap (+z) reads upright as seen from the front; back cap (−z) is mirrored so it reads upright from behind
  const coin = new THREE.Mesh(geo, [gold, faceMat(front), faceMat(back)]);
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (const g of geo.groups) {
    if (g.materialIndex === 0) continue;
    const mirror = g.materialIndex === 2 ? -1 : 1;
    for (let i = g.start; i < g.start + g.count; i++) { const k = geo.index.getX(i); uv.setXY(k, mirror * pos.getX(k) * .5 + .5, pos.getY(k) * .5 + .5); }
  }
  uv.needsUpdate = true;
  const grp = new THREE.Group(); grp.add(coin); scene.add(grp);
  const key = new THREE.DirectionalLight(0xfff1d6, 2.2); key.position.set(-3, 3, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fe3bf, .9); rim.position.set(4, -1, -3); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, .25));

  function size() { const r = box.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); const s = Math.min(1, r.width / 520) * 1.0; grp.scale.setScalar(Math.max(.72, s)); }
  size(); new ResizeObserver(size).observe(box);

  // interaction
  let rx = .12, ry = -.42, vx = 0, vy = 0, drag = false, lx = 0, ly = 0, idleT = 0, visible = false, running = false;
  box.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; vy = dx * .012; vx = dy * .008; ry += vy; rx += vx; idleT = 0; });
  const up = () => { drag = false; }; box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);

  const clock = new THREE.Clock(); let frames = 0, slow = 0;
  function frame() {
    if (!visible) { running = false; return; }
    running = true;
    const dt = Math.min(.05, clock.getDelta());
    idleT += dt;
    if (!drag) {
      vy *= Math.pow(.04, dt); vx *= Math.pow(.04, dt); ry += vy; rx += vx;
      if (idleT > 1.2 && !reduce) { ry += dt * .55; rx += (Math.sin(clock.elapsedTime * .7) * .14 - rx) * Math.min(1, dt * 1.5); }
    }
    rx = Math.max(-.9, Math.min(.9, rx));
    grp.rotation.set(rx, ry, 0);
    grp.position.y = reduce ? 0 : Math.sin(clock.elapsedTime * 1.1) * .03;
    renderer.render(scene, cam);
    if (frames < 90) { frames++; slow += dt; if (frames === 90 && slow / 90 > .024 && dpr > 1) { dpr = 1; renderer.setPixelRatio(1); size(); } }
    requestAnimationFrame(frame);
  }
  function start() {
    box.classList.add('is-3d');
    new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && !running) { clock.getDelta(); requestAnimationFrame(frame); } }).observe(box);
  }
}
