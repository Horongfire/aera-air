/* Aera Air: a widebody above the clouds at sunset, Seoul to Los Angeles.
   The cabin floor is y = 0, the nose points to +x. The aircraft holds still,
   thin cloud streams past under it, and the sky is a photographic panorama.
   On the home page the flight film ends on this aircraft: deck.js carries the
   camera from the film's last frame to the cut-away cabin. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { venue } from './venue/engine.js';
import { aircraft, sideUV, R, CY, X0, X1 } from './aircraft.js';

const V3 = THREE.Vector3;
const SILL = 0.88;                             // top of the lower sidewall
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- a shell of the fuselage between two angles (0 = belly) ---------- */
function shell(x0, x1, a0, a1, segs = 40) {
  const pos = [], idx = [], nx = 2, n = segs;
  for (let i = 0; i < nx; i++) {
    const x = i ? x1 : x0;
    for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n; pos.push(x, CY - R * Math.cos(a), R * Math.sin(a)); }
  }
  for (let j = 0; j < n; j++) { const p = j, q = j + 1, r = n + 1 + j + 1, t = n + 1 + j; idx.push(p, r, q, p, t, r); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const angleAt = (y) => Math.acos((CY - y) / R);

/* ---------- the sky: a panorama with a lens of its own ----------
   The film's last shot is a long telephoto; a sky seen through that lens would
   be a blur, and it is infinitely far anyway, so it never goes below 34 degrees. */
const SUN_U = 404 / 1408; // where the sun sits across the picture
function sky(group, sun, tex) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, fog: false,
    uniforms: { t: { value: tex }, uGain: { value: 1.25 }, uTurn: { value: SUN_U - Math.atan2(sun.z, sun.x) / (Math.PI * 2) }, uTan: { value: new THREE.Vector2() } },
    vertexShader: `attribute vec2 ndc; uniform vec2 uTan; varying vec3 vD;
      void main(){ vD = (vec4(ndc * uTan, -1., 0.) * viewMatrix).xyz; gl_Position = vec4(ndc, 1., 1.); }`,
    fragmentShader: `uniform sampler2D t; uniform float uGain, uTurn; varying vec3 vD;
      void main(){ vec3 d = normalize(vD);
        vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + uTurn, 0.5 + asin(clamp(d.y, -1., 1.)) / 3.1415927);
        // the wrap would pick the smallest mip along one column: take the smoother of two derivatives
        vec2 w = vec2(fract(uv.x), uv.y), w2 = vec2(fract(uv.x + 0.5) - 0.5, uv.y);
        vec2 dx = abs(dFdx(w.x)) < abs(dFdx(w2.x)) ? dFdx(w) : dFdx(w2), dy = abs(dFdy(w.x)) < abs(dFdy(w2.x)) ? dFdy(w) : dFdy(w2);
        vec3 c = textureGrad(t, w, dx, dy).rgb; c = mix(vec3(dot(c, vec3(0.21, 0.72, 0.07))), c, 1.28); // the film tone curve greys a photograph a little
        gl_FragColor = vec4(max(c, 0.) * uGain, 1.0); }`,
  });
  // one triangle over the screen; its real position is nothing, so the contact-shadow pass, which swaps materials, does not see it
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setAttribute('ndc', new THREE.Float32BufferAttribute([-1, -1, 3, -1, -1, 3], 2));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -10;
  m.onBeforeRender = (r, sc, cam) => { const h = Math.max(Math.tan((cam.fov * Math.PI) / 360), 0.306); mat.uniforms.uTan.value.set(h * cam.aspect, h); mat.uniformsNeedUpdate = true; };
  group.add(m);
  return mat;
}

/* ---------- thin cloud streaming past under the aircraft ---------- */
function wisps(group, uniforms) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uTime: uniforms.uTime, uH: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uH; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      void main(){
        vec2 p = vW.xz * vec2(0.0065, 0.0105) + vec2(uTime * 0.11 + uH, uH);
        float d = smoothstep(0.5, 0.86, fbm(p));
        float fade = 1. - smoothstep(120., 420., length(vW.xz));
        gl_FragColor = vec4(mix(vec3(0.93, 0.80, 0.78), vec3(1.05, 0.98, 0.94), d), d * fade * 0.42);
      }`,
  });
  for (const [y, k] of [[-34, 0], [-62, 5.3]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), mat.clone()); m.material.uniforms = { uTime: uniforms.uTime, uH: { value: k } }; m.position.y = y; m.renderOrder = -5; group.add(m);
  }
}

/* ---------- the window band between the sill and the bins ----------
   Each bay is a ring of quads between the window outline (a superellipse)
   and the bay's rectangle, bent onto the cabin wall at a given radius. */
const PITCH = 0.53, WY = 1.16, WA = 0.14, WB = 0.2, TOP = 1.92, RI = R - 0.16;
const bend = (x, y, rad, s) => [x, y, s * Math.sqrt(Math.max(rad * rad - (CY - y) ** 2, 0))];
function windowBand() {
  const angles = [];
  const c = Math.atan2(TOP - WY, PITCH / 2), c2 = Math.atan2(SILL - WY, PITCH / 2); // the bay's corners
  for (let i = 0; i < 48; i++) angles.push((i / 48) * Math.PI * 2 - Math.PI);
  angles.push(c, Math.PI - c, c2, -Math.PI - c2);
  angles.sort((a, b) => a - b);
  const oval = (t, k = 1) => { const cx = Math.cos(t), sy = Math.sin(t); const r = (Math.abs(cx / (WA * k)) ** 3 + Math.abs(sy / (WB * k)) ** 3) ** (-1 / 3); return [cx * r, sy * r]; };
  const box = (t) => { const cx = Math.cos(t), sy = Math.sin(t); const tx = Math.abs(cx) > 1e-6 ? (PITCH / 2) / Math.abs(cx) : 1e9; const ty = sy > 0 ? (TOP - WY) / sy : sy < 0 ? (SILL - WY) / sy : 1e9; const r = Math.min(tx, ty); return [cx * r, sy * r]; };
  const parts = { skin: [], wall: [], reveal: [], shade: [], glass: [], ledges: [] };
  const n = angles.length, K = 4;
  const grid = (out, rows, close) => { // rows of points -> quads
    const pos = [], idx = []; const w = rows[0].length;
    rows.forEach((r) => r.forEach((p) => pos.push(...p)));
    for (let a = 0; a < rows.length - 1; a++) for (let j = 0; j < (close ? w : w - 1); j++) {
      const j2 = (j + 1) % w, p = a * w + j, q = a * w + j2, r = (a + 1) * w + j2, t = (a + 1) * w + j; idx.push(p, q, r, p, r, t);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); out.push(g);
  };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = X0 + 0.4 + PITCH / 2; x < X1 - 0.3; x += PITCH) {
    for (const s of [-1, 1]) {
      const ring = () => angles.map((t) => ({ o: oval(t), b: box(t) }));
      const wallRows = [], skinRows = [];
      const rg = ring();
      for (let i = 0; i <= K; i++) {
        const f = i / K;
        wallRows.push(rg.map(({ o, b }) => bend(x + o[0] + (b[0] - o[0]) * f, WY + o[1] + (b[1] - o[1]) * f, RI, s)));
        skinRows.push(rg.map(({ o, b }) => { const k = 0.82; return bend(x + o[0] * k + (b[0] - o[0] * k) * f, WY + o[1] * k + (b[1] - o[1] * k) * f, R, s); }));
      }
      grid(parts.wall, wallRows, true); grid(parts.skin, skinRows, true);
      // the reveal narrows from the cabin side to the outer pane
      const rev = [];
      for (let i = 0; i <= 3; i++) { const f = i / 3, rad = RI + (R - 0.02 - RI) * f, k = 1 - 0.18 * f; rev.push(angles.map((t) => { const o = oval(t, k); return bend(x + o[0], WY + o[1], rad, s); })); }
      grid(parts.reveal, rev, true);
      const pane = (rad, k, clampY) => { const pts = angles.map((t) => { const o = oval(t, k); return [o[0], Math.max(o[1], clampY ?? -9)]; }); const pos = [...bend(x, WY + (clampY != null ? (clampY + WB * k) / 2 : 0), rad, s)], idx = []; pts.forEach((p) => pos.push(...bend(x + p[0], WY + p[1], rad, s))); for (let j = 0; j < n; j++) idx.push(0, 1 + j, 1 + ((j + 1) % n)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
      parts.glass.push(pane(R - 0.03, 0.83));
      const r = rnd(); // a few shades are pulled part way down
      if (r < 0.3) parts.shade.push(pane(RI + 0.05, 0.93, WB * 0.93 - (0.25 + r * 1.6) * WB));
    }
  }
  for (const s of [-1, 1]) {
    // sill ledge (armrest shelf) and the strip that closes the band under the bins
    const zS = bend(0, SILL, RI, 1)[2], zL = bend(0, SILL, R * 0.985, 1)[2];
    parts.ledges.push(new THREE.BoxGeometry(X1 - X0 - 0.7, 0.04, zL - zS + 0.06).translate((X0 + X1) / 2, SILL - 0.02, s * ((zS + zL) / 2 - 0.03)));
    const zT = bend(0, TOP, RI, 1)[2], zR = bend(0, TOP, R, 1)[2];
    parts.ledges.push(new THREE.BoxGeometry(X1 - X0 - 0.7, 0.03, zR - zT).translate((X0 + X1) / 2, TOP, s * (zT + zR) / 2));
  }
  const out = {};
  for (const k in parts) out[k] = mergeGeometries(parts[k].map((g) => g.index ? g.toNonIndexed() : g).map((g) => { g.deleteAttribute('uv'); return g; }));
  return out;
}

function build(ctx) {
  const { group, out, P, M, scene, lite } = ctx;
  const uniforms = { uTime: { value: 0 } };
  const skyMat = sky(group, SUN, skyTex); wisps(group, uniforms);
  scene.fog = null; scene.background = null;
  { // the same sky lights the paint
    const env = skyTex.clone(); env.mapping = THREE.EquirectangularReflectionMapping; env.repeat.x = 1; env.offset.x = 0; env.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(ctx.renderer); scene.environment = pm.fromEquirectangular(env).texture; pm.dispose();
    // three reads an equirect picture with +x at its middle; turn it so the sun lines up
    scene.environmentRotation.y = (0.5 - SUN_U) * Math.PI * 2 + Math.atan2(SUN.z, SUN.x);
  }

  const white = new THREE.MeshStandardMaterial({ color: '#f1f2f4', roughness: 0.32, metalness: 0.2, side: THREE.DoubleSide });
  const liner = new THREE.MeshStandardMaterial({ color: '#a9a7a3', roughness: 0.8, side: THREE.DoubleSide });
  const carpet = new THREE.MeshStandardMaterial({ color: '#2f3848', roughness: 0.95 });
  const wall = new THREE.MeshStandardMaterial({ color: '#d4d0c8', roughness: 0.7, side: THREE.DoubleSide });
  const reveal = new THREE.MeshStandardMaterial({ color: '#d9d6cf', emissive: '#b8b4ad', emissiveIntensity: 0.55, roughness: 0.55, side: THREE.DoubleSide }); // lit by the sky outside
  const shadeMat = new THREE.MeshStandardMaterial({ color: '#efece6', emissive: '#e8c9b0', emissiveIntensity: 0.45, roughness: 0.85, side: THREE.DoubleSide }); // sun through the blind
  const glass = new THREE.MeshPhysicalMaterial({ color: '#d8e4ff', roughness: 0.05, transmission: 0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  const bin = new THREE.MeshStandardMaterial({ color: '#dedbd4', roughness: 0.6 });
  const seam = new THREE.MeshBasicMaterial({ color: '#8d8a84' });
  const upper = new THREE.Group(); group.add(upper);
  const add = (geo, mat, parent = group) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

  // lower fuselage up to the window sill, always drawn
  const aS = angleAt(SILL);
  add(shell(X0, X1, -aS, aS, 48).scale(1, 1, 0.985).translate(0, 0.03, 0), liner);
  add(new THREE.BoxGeometry(X1 - X0, 0.06, 2 * Math.sqrt(R * R - CY * CY) - 0.1).translate((X0 + X1) / 2, -0.03, 0), carpet);
  // window band: an inset sidewall with real oval windows, a deep reveal and shades
  const W = windowBand();
  add(W.skin, white, upper);
  add(W.wall, wall, upper);
  add(W.reveal, reveal, upper).receiveShadow = false;
  add(W.shade, shadeMat, upper).receiveShadow = false;
  add(W.glass, glass, upper);
  add(W.ledges, wall, upper);
  add(shell(X0, X1, angleAt(TOP) - 0.01, 2 * Math.PI - angleAt(TOP) + 0.01, 48), white, upper);
  for (const s of [-1, 1]) {
    // overhead bins reach the sidewall; a thin door line and the reading-light strip under them
    add(new THREE.BoxGeometry(X1 - X0 - 2, 0.52, 1.02).translate((X0 + X1) / 2, 2.17, s * 2.24), bin, upper);
    add(new THREE.BoxGeometry(X1 - X0 - 2, 0.012, 0.012).translate((X0 + X1) / 2, 2.05, s * 1.725), seam, upper);
    add(new THREE.BoxGeometry(X1 - X0 - 2, 0.02, 0.05).translate((X0 + X1) / 2, 1.9, s * 1.78), new THREE.MeshBasicMaterial({ color: new THREE.Color('#a9b8ff').multiplyScalar(1.3), toneMapped: false }), upper);
  }
  add(new THREE.BoxGeometry(X1 - X0 - 2, 0.02, 0.5).translate((X0 + X1) / 2, 2.62, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color('#c7b8ff').multiplyScalar(1.1), toneMapped: false }), upper);
  // galleys and class dividers
  for (const x of [15.8, 8.3, 1.2, -12.2]) add(new THREE.BoxGeometry(0.08, 1.8, 3.2).translate(x, 0.9, 0), liner);

  const jet = aircraft({ group, lite, renderer: ctx.renderer, roofParts: { skin: W.skin, glass: W.glass, top: angleAt(TOP) - 0.01 } });
  // the lower fuselage wears the same livery, one half per side so each name reads right
  for (const [a, b, s] of [[0, aS, 1], [-aS, 0, -1]]) add(sideUV(shell(X0, X1, a, b, 30), s), jet.paint);

  /* cabins */
  const cabins = [
    { code: 'B', label: 'Business', zone: 'lie-flat, 1-2-1', price: 3400, x: 14.6, rows: 4, first: 1, cols: 4, gaps: [1, 3], step: 1.0, gap: 0.62, pitch: 1.9, kind: 'recliner', letters: ['A', 'D', 'G', 'K'] },
    { code: 'P', label: 'Premium economy', zone: '2-3-2 seats', price: 1450, x: 7.6, rows: 7, first: 20, cols: 7, gaps: [2, 5], step: 0.52, gap: 0.5, pitch: 0.97, kind: 'airline', letters: ['A', 'B', 'D', 'E', 'F', 'H', 'K'] },
    { code: 'E1', label: 'Economy, front', zone: '3-3-3 seats', price: 820, x: 0.6, rows: 16, first: 30, cols: 9, gaps: [3, 6], step: 0.47, gap: 0.46, pitch: 0.81, kind: 'airline', letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K'] },
    { code: 'E2', label: 'Economy, back', zone: '3-3-3 seats', price: 760, x: -13.0, rows: 12, first: 46, cols: 9, gaps: [3, 6], step: 0.47, gap: 0.46, pitch: 0.81, kind: 'airline', letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K'] },
  ];
  cabins.forEach((c) => {
    const sec = P.block(out, { code: c.code, zone: c.zone, price: c.price, origin: new V3(c.x, 0.02, 0), yaw: Math.PI / 2, rows: c.rows, cols: c.cols, pitch: c.pitch, step: c.step, gaps: c.gaps, gap: c.gap, rowName: (r) => String(c.first + r) });
    sec.kind = c.kind; sec.label = c.label; sec.letters = c.letters;
    const mid = c.x - ((c.rows - 1) * c.pitch) / 2;
    sec.view = { pos: new V3(mid - 5, 15, -11), target: new V3(mid, 0, 0) };
  });

  // a warm cabin fill so the cut-away reads from above
  const cabinFill = new THREE.AmbientLight('#f3ecff', 0); group.add(cabinFill); // indirect bounce off the white cabin, only inside
  [-16, -2, 12].forEach((x) => { const l = new THREE.PointLight('#e9e2ff', 18, 14, 1.5); l.position.set(x, 2.4, 0); group.add(l); });

  let inside = false;
  ctx.tick((dt, now, { camera }) => {
    uniforms.uTime.value = reduce ? 0 : now / 1000;
    const p = camera.position, r = Math.hypot(p.y - CY, p.z);
    upper.visible = p.x > X0 && p.x < X1 && r < R;
    const gate = window.deck?.roof ?? 1; // closed while the film hands over, open once you choose
    jet.roof.visible = !upper.visible;
    if (jet.setOpen(gate) || upper.visible !== inside) { inside = upper.visible; ctx.key.shadow.needsUpdate = true; }
    jet.fans.forEach((f, i) => { f.rotation.x += dt * (i ? 9 : -9); });
    skyMat.uniforms.uGain.value = upper.visible ? 1.6 : 1.45;
    // inside, the sky only comes in through the windows
    ctx.hemi.intensity = upper.visible ? 0.55 : 0.4; cabinFill.intensity = upper.visible ? 0.75 : 0; scene.environmentIntensity = upper.visible ? 0.35 : 1.15;
  });
  void lite;
}

const letter = (s) => s.section.letters[s.num - 1];
const kindOf = (s) => { const n = s.section.letters.length, i = s.num - 1; if (i === 0 || i === n - 1) return 'window'; const g = s.section.code === 'B' ? [0, 3] : s.section.code === 'P' ? [1, 2, 4, 5] : [2, 3, 5, 6]; return g.includes(i) || s.section.code === 'B' ? 'aisle' : 'middle'; };

const SUN = new V3(0.62, 0.16, 0.78).normalize();
const small = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700;
const [skyTex] = await Promise.all([
  new THREE.TextureLoader().loadAsync(small ? 'assets/sky-m.webp' : 'assets/sky.webp'),
  document.fonts.load('800 92px Archivo').catch(() => {}),
]);
skyTex.colorSpace = THREE.SRGBColorSpace; skyTex.wrapS = THREE.RepeatWrapping; skyTex.anisotropy = 4;
window.venueDemo = venue({
  build,
  seatName: (s) => `Seat ${s.rowName}${letter(s)}, ${kindOf(s)}`,
  ticketSeat: (s) => `${s.rowName}${letter(s)}`,
  priceOf: (s, sec) => sec.price + (kindOf(s) === 'window' ? 40 : 0),
  focusFor: (s) => new V3(s.pos.x + 2.0, 1.08, s.pos.z + Math.sign(s.pos.z || 1) * 1.5), // forward and out, along the window row
  eyeHeight: 1.24, seatLens: 62, eyeShift: (s) => new V3(0, 0, kindOf(s) === 'window' ? -Math.sign(s.pos.z) * 0.16 : 0), upholstery: true, trimColor: '#b4b5ba',
  tint: (s) => (s.section.code === 'B' ? '#6b5442' : null),
  sky: '#c88a78', fog: 0,
  accent: '#7fe3b8', seatColor: '#34466a', takenColor: '#3b3d44', concrete: '#e4e2de', roofColor: '#3a3d44',
  keyPos: new V3(110, 58, 138), key: 3.1, keyColor: '#ffd8b0', hemi: 0.4, hemiSky: '#b9c4ff', hemiGround: '#e0a080', env: 1.15, bloom: 0.3,
  vignette: 0.5, radius: 60, maxDistance: 260, maxPolar: 2.2, nearRange: 30,
  overview: { pos: new V3(42, 40, 56), target: new V3(-2, 0, 0) },
  near: 25, far: 130, exposureNear: 0.78, exposureFar: 0.85,
  sectionWord: 'Cabin', freeWord: 'Mint',
  code: 'AE',
  pageScroll: !!window.deck, asleep: () => !!window.deck?.asleep(), drive: () => window.deck?.drive(), onMode: (m) => window.deck?.mode(m),
});
