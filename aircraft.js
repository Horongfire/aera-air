/* The Aera widebody as the film shows it: white with a mint line, navy fin with
   the mint A, navy wing tips. Nose to +x, cabin floor at y = 0. The roof is
   built in slices so it can open from nose to tail. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NAVY = '#1d2b62', MINT = '#6fdcb4', WHITE = '#f3f4f5';
export const R = 2.95, CY = 1.4, X0 = -24, X1 = 19;
const XA = -42, XB = 27, YA = -1.8, YB = 4.6; // the livery sheet covers this side view

/* ---------- lofts ---------- */
// rows of points -> smooth quads
function loft(rows, close = false) {
  const pos = [], idx = [], w = rows[0].length;
  rows.forEach((r) => r.forEach((p) => pos.push(p[0], p[1], p[2])));
  for (let a = 0; a < rows.length - 1; a++) for (let j = 0; j < (close ? w : w - 1); j++) {
    const k = (j + 1) % w, p = a * w + j, q = a * w + k, r = (a + 1) * w + k, t = (a + 1) * w + j; idx.push(p, r, q, p, t, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// side-view UVs; the far side sits in the lower half of the sheet, drawn mirrored so its name reads right
export function sideUV(g, side) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const s = side ?? (p.getZ(i) >= 0 ? 1 : -1);
    const v = THREE.MathUtils.clamp((p.getY(i) - YA) / (YB - YA), 0.004, 0.996);
    uv[i * 2] = (p.getX(i) - XA) / (XB - XA); uv[i * 2 + 1] = s > 0 ? 0.5 + v / 2 : v / 2;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// a body of revolution with a moving axis, as two halves so each side carries its own livery
function body(x0, x1, n, f) {
  const half = (s) => loft(Array.from({ length: n + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / n, { r, y } = f(x);
    return Array.from({ length: 41 }, (_, j) => { const a = (j / 40) * Math.PI; return [x, y - r * Math.cos(a), s * r * Math.sin(a)]; });
  }));
  const a = sideUV(half(1), 1), b = sideUV(half(-1), -1);
  const ix = b.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  b.computeVertexNormals();
  return mergeGeometries([a, b]);
}
// a wing-like surface through sections { le: [x, y, z], c: chord, t: thickness }, thick along `up`
function foil(secs, up, camber = 0) {
  const N = 22, prof = [];
  for (let i = 0; i <= N; i++) { const x = (1 - Math.cos((i / N) * Math.PI)) / 2; prof.push([x, 1]); }
  for (let i = N - 1; i > 0; i--) { const x = (1 - Math.cos((i / N) * Math.PI)) / 2; prof.push([x, -1]); }
  const yt = (x, t) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const rows = secs.map(({ le, c, t }) => prof.map(([x, s]) => {
    const h = (s * yt(x, t) + camber * 4 * x * (1 - x) * 0.02) * c;
    return [le[0] - x * c, le[1] + up[1] * h, le[2] + up[2] * h];
  }));
  const g = loft(rows, true);
  const last = rows.length - 1, w = prof.length, cap = [];
  for (let i = 1; i < N; i++) { const a = last * w + i, b = last * w + i + 1, c2 = last * w + ((w - i) % w), d = last * w + ((w - i - 1) % w); cap.push(a, c2, b, b, c2, d); }
  g.setIndex([...g.index.array, ...cap]);
  return outward(g);
}
// faces must look out whichever way the sections were laid: check the signed volume
function outward(g) {
  const p = g.attributes.position, ix = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let v = 0;
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); v += a.dot(b.cross(c)); }
  if (v < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  g.computeVertexNormals(); return g;
}
const mirrorZ = (g) => { const m = g.clone().scale(1, 1, -1), ix = m.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } m.computeVertexNormals(); return m; };

/* ---------- paint ---------- */
function livery(lite, aniso) {
  const W = lite ? 4096 : 8192, c = document.createElement('canvas'), h = Math.round((W * (YB - YA)) / (XB - XA));
  c.width = W; c.height = h * 2;
  const g = c.getContext('2d'), k = W / (XB - XA);
  g.fillStyle = WHITE; g.fillRect(0, 0, c.width, c.height);
  const X = (x) => (x - XA) * k, Y = (y) => (YB - y) * k;
  for (const row of [0, 1]) {
    g.save(); g.translate(0, row * h);
    // panel lines, barely there
    g.strokeStyle = 'rgba(70,80,95,0.10)'; g.lineWidth = Math.max(1, 0.012 * k);
    for (let x = -38; x < 25; x += 3.18) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), h); g.stroke(); }
    for (const y of [-0.55, 2.35, 3.4]) { g.beginPath(); g.moveTo(X(-40), Y(y)); g.lineTo(X(22), Y(y)); g.stroke(); }
    // the mint line, tapering at both ends
    g.fillStyle = MINT; g.beginPath(); g.moveTo(X(-37), Y(0.72)); g.lineTo(X(-30), Y(0.6)); g.lineTo(X(22.5), Y(0.6)); g.lineTo(X(25), Y(0.5)); g.lineTo(X(22.5), Y(0.42)); g.lineTo(X(-30), Y(0.42)); g.closePath(); g.fill();
    // doors
    g.strokeStyle = 'rgba(48,58,76,0.62)'; g.lineWidth = 0.035 * k;
    for (const x of [20.3, 8.3, -12.2, -25.6]) { g.beginPath(); g.roundRect(X(x - 0.55), Y(2.05), 1.1 * k, 2.1 * k, 0.2 * k); g.stroke(); g.fillStyle = '#26303f'; g.beginPath(); g.ellipse(X(x), Y(1.5), 0.1 * k, 0.15 * k, 0, 0, 7); g.fill(); }
    // flight deck glass, running to the nose line so both sides meet in the middle
    g.fillStyle = '#10151d'; g.beginPath(); g.moveTo(X(22.05), Y(2.95)); g.lineTo(X(22.3), Y(2.18)); g.lineTo(X(23.4), Y(2.0)); g.lineTo(X(26.6), Y(1.92)); g.lineTo(X(26.6), Y(2.86)); g.lineTo(X(23.5), Y(2.98)); g.closePath(); g.fill();
    g.strokeStyle = WHITE; g.lineWidth = 0.07 * k; for (const [a, b] of [[22.98, 23.1], [23.95, 24.25]]) { g.beginPath(); g.moveTo(X(a), Y(3.05)); g.lineTo(X(b), Y(1.9)); g.stroke(); }
    // the name
    g.save(); g.translate(X(15.4), Y(1.8)); if (row) g.scale(-1, 1);
    g.fillStyle = NAVY; g.font = `800 ${2.25 * k}px Archivo, sans-serif`; g.textAlign = 'center'; g.fillText('AERA', 0, 0); g.restore();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
// the fin: navy, with the mint A whose bar runs out like a wake
function finPaint(aniso) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  const n = g.createLinearGradient(0, 0, 0, 1024); n.addColorStop(0, '#1a2757'); n.addColorStop(1, '#22326e'); g.fillStyle = n; g.fillRect(0, 0, 1024, 1024);
  g.translate(520, 560); g.transform(1, 0, -0.12, 1, 0, 0); g.strokeStyle = g.fillStyle = MINT; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-190, 210); g.lineTo(-20, -230); g.lineTo(52, -230); g.lineTo(196, 210); g.lineTo(118, 210); g.lineTo(14, -140); g.lineTo(-112, 210); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-150, 92); g.bezierCurveTo(-40, 100, 40, 84, 96, 20); g.bezierCurveTo(130, -16, 178, -20, 214, -2); g.bezierCurveTo(196, 74, 110, 128, -10, 146); g.bezierCurveTo(-70, 154, -130, 150, -172, 146); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
function fanPaint() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256);
  g.fillStyle = '#0d1015'; g.beginPath(); g.arc(0, 0, 256, 0, 7); g.fill();
  for (let i = 0; i < 22; i++) { g.save(); g.rotate((i / 22) * Math.PI * 2); const l = g.createLinearGradient(-8, 0, 30, 0); l.addColorStop(0, '#5c6570'); l.addColorStop(1, '#171b21'); g.fillStyle = l; g.beginPath(); g.moveTo(-4, -60); g.quadraticCurveTo(40, -150, 6, -250); g.lineTo(40, -246); g.quadraticCurveTo(66, -150, 14, -58); g.fill(); g.restore(); }
  g.fillStyle = '#2a2f37'; g.beginPath(); g.arc(0, 0, 66, 0, 7); g.fill(); g.strokeStyle = '#e8eaec'; g.lineWidth = 9; g.beginPath(); for (let a = 0; a < 5; a += 0.1) g.lineTo(Math.cos(a) * a * 11, Math.sin(a) * a * 11); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- the aircraft ---------- */
export function aircraft({ group, roofParts, lite, renderer }) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const paint = new THREE.MeshPhysicalMaterial({ map: livery(lite, aniso), roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
  const plain = new THREE.MeshPhysicalMaterial({ color: WHITE, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const metal = new THREE.MeshStandardMaterial({ color: '#b9c0c9', roughness: 0.42, metalness: 0.35 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.14, metalness: 1 });
  const navy = new THREE.MeshPhysicalMaterial({ color: NAVY, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: '#23272d', roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide });
  const add = (g, m, parent = group) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };

  // nose and tail cone
  add(body(X1, 26.6, 26, (x) => { const t = Math.min((x - X1) / 7.6, 1); return { r: Math.max(R * (1 - t ** 2.2) ** 0.56, 0.001), y: CY - 0.95 * t * t }; }), paint);
  add(body(-41, X0, 26, (x) => { const t = (X0 - x) / 17, r = R - (R - 0.3) * t ** 1.55; return { r, y: CY + (R - r) * 0.52 }; }), paint);
  add(new THREE.CircleGeometry(0.27, 20).rotateY(-Math.PI / 2).translate(-41.01, CY + (R - 0.3) * 0.52, 0), dark);
  const wall = new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.75, side: THREE.DoubleSide });
  for (const x of [X0 + 0.02, X1 - 0.02]) add(new THREE.CircleGeometry(R - 0.03, 48).rotateY(Math.PI / 2).translate(x, CY, 0), wall);

  // fin with its fillet, tailplane
  const fin = foil([{ le: [-26.5, 4.15, 0], c: 12.6, t: 0.02 }, { le: [-29.6, 4.75, 0], c: 9.8, t: 0.06 }, { le: [-31.6, 5.9, 0], c: 8.1, t: 0.095 }, { le: [-37.2, 12.6, 0], c: 3.6, t: 0.09 }], [0, 0, 1]);
  { const p = fin.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + 41.5) / 10.5; uv[i * 2] = u; uv[i * 2 + 1] = (p.getY(i) - 3.4) / 10.5; } fin.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const fp = finPaint(aniso);
  const finMat = new THREE.MeshPhysicalMaterial({ map: fp, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
  // on the far side the mark is flipped back about its own middle, so the A never reads in a mirror
  finMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSideZ;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvSideZ = position.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSideZ;').replace('#include <map_fragment>', 'vec2 fuv = vMapUv; if (vSideZ < 0.) fuv.x = 1.0 - fuv.x + 0.02; diffuseColor *= texture2D(map, clamp(fuv, 0.002, 0.998));');
  };
  add(fin, finMat);
  const stab = foil([{ le: [-33.8, 2.9, 0.4], c: 5.9, t: 0.09 }, { le: [-39.3, 3.6, 9.7], c: 2.3, t: 0.09 }], [0, 1, 0]);
  add(stab, metal); add(mirrorZ(stab), metal);

  // wings, winglets, fairing
  const wing = foil([{ le: [4.6, -1.05, 1.9], c: 13.2, t: 0.095 }, { le: [3.0, -0.92, 3.4], c: 11.4, t: 0.11 }, { le: [-1.2, -0.35, 9.6], c: 7.7, t: 0.105 }, { le: [-7.8, 0.35, 20], c: 4.9, t: 0.1 }, { le: [-13.0, 0.9, 28.4], c: 2.9, t: 0.1 }], [0, 1, 0], 0.8);
  const tip = foil([{ le: [-13.0, 0.9, 28.4], c: 2.9, t: 0.1 }, { le: [-13.9, 1.15, 29.3], c: 2.4, t: 0.1 }, { le: [-14.5, 1.75, 29.8], c: 1.95, t: 0.09 }, { le: [-15.3, 3.2, 30.15], c: 1.1, t: 0.09 }], [0, 0.75, -0.66]);
  add(wing, metal); add(mirrorZ(wing), metal); add(tip, navy); add(mirrorZ(tip), navy);
  add(new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(10.5, 1.42, 3.3).translate(-2.2, -0.62, 0), plain);
  // flap tracks under the wing
  for (const s of [1, -1]) for (const [x, y, z, l] of [[-7.7, -0.95, 6.4, 3.4], [-9.2, -0.45, 13.4, 2.9], [-11, 0.05, 19.2, 2.3]]) add(new THREE.SphereGeometry(1, 16, 10).scale(l / 2, 0.24, 0.17).translate(x, y, s * z), metal);

  // engines
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), 48).rotateZ(-Math.PI / 2);
  const cowl = lathe([[-2.4, 1.22], [-1.2, 1.45], [0.4, 1.64], [1.8, 1.68], [2.7, 1.6], [3.05, 1.52]]);
  const lip = lathe([[3.05, 1.52], [3.28, 1.45], [3.36, 1.38], [3.3, 1.31], [3.0, 1.26]]);
  const duct = lathe([[3.0, 1.26], [2.2, 1.27], [1.9, 1.28]]);
  const core = lathe([[-2.3, 1.0], [-3.1, 0.82], [-3.9, 0.62]]), plug = lathe([[-3.4, 0.5], [-4.1, 0.36], [-5.0, 0.03]]);
  const fan = new THREE.CircleGeometry(1.28, 48).rotateY(Math.PI / 2).translate(2.0, 0, 0), spinner = lathe([[2.0, 0.34], [2.35, 0.24], [2.62, 0.02]]);
  const back = new THREE.CircleGeometry(1.2, 32).rotateY(-Math.PI / 2).translate(-2.35, 0, 0);
  const fanMat = new THREE.MeshStandardMaterial({ map: fanPaint(), roughness: 0.4, metalness: 0.4 });
  const cowlMat = plain.clone(); cowlMat.side = THREE.DoubleSide;
  const pylon = foil([{ le: [1.6, -0.95, 0], c: 6.6, t: 0.06 }, { le: [0.4, 0.55, 0], c: 6.4, t: 0.055 }], [0, 0, 1]);
  const fans = [];
  for (const s of [1, -1]) {
    const e = new THREE.Group(); e.position.set(0.2, -2.55, s * 9.4); e.rotation.y = s * 0.02; group.add(e);
    add(cowl, cowlMat, e); add(lip, chrome, e); add(duct, dark, e); add(core, dark, e); add(plug, dark, e); add(back, dark, e); fans.push(add(fan, fanMat, e)); add(spinner, dark, e);
    const p = add(pylon, plain, e); p.position.set(-0.6, 1.5, 0);
  }

  /* the roof over the seats, in slices along the cabin */
  const roof = new THREE.Group(); group.add(roof);
  const SL = 0.53, count = Math.ceil((X1 - X0) / SL), slices = Array.from({ length: count }, () => new THREE.Group());
  const glass = new THREE.MeshPhysicalMaterial({ color: '#18202c', roughness: 0.12, clearcoat: 1, side: THREE.DoubleSide });
  const cut = (geo, mat, uv) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, nrm = g.attributes.normal.array;
    const bins = Array.from({ length: count }, () => ({ p: [], n: [] }));
    for (let i = 0; i < p.length; i += 9) {
      const b = bins[THREE.MathUtils.clamp(Math.floor((X1 - (p[i] + p[i + 3] + p[i + 6]) / 3) / SL), 0, count - 1)];
      for (let j = 0; j < 9; j++) { b.p.push(p[i + j]); b.n.push(nrm[i + j]); }
    }
    bins.forEach((b, i) => {
      if (!b.p.length) return;
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      if (uv) sideUV(q);
      add(q, mat, slices[i]);
    });
  };
  // the crown, one ring of faces per slice
  const a0 = roofParts.top, half = (s) => loft(Array.from({ length: count + 1 }, (_, i) => { const x = Math.max(X1 - i * SL, X0); return Array.from({ length: 25 }, (_, j) => { const a = a0 + ((Math.PI - a0) * j) / 24; return [x, CY - R * Math.cos(a), s * R * Math.sin(a)]; }); }));
  const crown = (s) => { const g = half(s); if (s > 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); } return g; };
  cut(crown(1), paint, true); cut(crown(-1), paint, true);
  cut(roofParts.skin, paint, true); cut(roofParts.glass, glass, false);
  slices.forEach((s) => roof.add(s));

  let open = -1;
  return {
    paint, roof, fans,
    // 0 closed, 1 open: slices leave from the nose back to the tail; true when it changed
    setOpen(o) { const n = Math.round(THREE.MathUtils.clamp(o, 0, 1) * count); if (n === open) return false; open = n; slices.forEach((s, i) => { s.visible = i >= n; }); return true; },
  };
}
