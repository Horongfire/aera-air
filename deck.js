/* From the film to the seats, on one page.
   The film's last frame is the aircraft over the coast. Under it waits the live
   3D aircraft, in the same pose through the same long lens. Scrolling on, the
   page flies through a cloud; behind it the photograph has become the model,
   the camera swings round to the front and the roof opens from the nose back.
   At the end of the page the seats are live. Scrolling up plays it backwards. */
(() => {
  const $ = (s) => document.querySelector(s);
  const stage = $('.film-stage'), cloud = $('.film-cloud'), body = document.body, root = document.documentElement;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  /* the film's last camera, solved from the last frame: position, yaw, pitch, roll,
     and the focal length in pixels of the 1280 x 720 picture */
  const SHOT = { pos: [-199.5, 36.2, 114.0], yaw: 2.1109, pitch: -0.1583, roll: -0.0207, f: 4614.9, w: 1280, h: 720 };

  let q = 0, near = false, mode = 'overview', loading = null, awake = false, lockY = 0;
  const locked = () => mode !== 'overview';

  function load() {
    loading ||= import('./site.js').then(() => new Promise((r) => { // the first pictures compile the shaders: draw them while nobody is looking
      awake = true; let n = 0; const f = () => (++n < 5 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f);
    })).then(() => { awake = false; root.classList.add('deck-ready'); }, (e) => { console.error(e); loading = null; });
    return loading;
  }

  window.deck = {
    roof: 0,
    // q: 0 at the film's last frame, 1 at the end of the page; left: screens of film still to go
    at(p, left) {
      if (left < 4 && !near) { near = true; load(); }
      if (p === q && !this.dirty) return;
      const ready = root.classList.contains('deck-ready');
      this.dirty = !ready; q = p;
      const veil = ss(0.02, 0.15, p) * (1 - ss(0.2, 0.36, p));
      cloud.style.opacity = veil.toFixed(3);
      cloud.style.transform = `translate3d(${lerp(12, -14, clamp(p / 0.36)).toFixed(2)}%, 0, 0) scale(${lerp(1.25, 1.7, clamp(p / 0.36)).toFixed(3)})`;
      const gone = ready ? ss(0.12, 0.2, p) : 0;
      stage.style.setProperty('--film', (1 - gone).toFixed(3));
      stage.classList.toggle('past', gone === 1 && veil === 0);
      this.roof = clamp((p - 0.5) / 0.36);
      body.classList.toggle('at-seats', p > 0.965 && ready);
      body.classList.toggle('leaving', p > 0.05);
    },
    asleep: () => !awake && q < 0.1 && !locked(),
    drive() { return { k: ss(0.2, 0.96, q), path }; },
    mode({ mode: m }) {
      const was = locked(); mode = m;
      if (locked() && !was) { lockY = scrollY; window.lenis?.stop(); }
      if (!locked() && was) window.lenis?.start();
      $('#venue').style.touchAction = locked() ? 'none' : 'pan-y'; // on the whole aircraft a vertical swipe scrolls the page
    },
  };
  // inside a cabin the wheel and the keys belong to the seats: the page stays put
  addEventListener('scroll', () => { if (locked() && Math.abs(scrollY - lockY) > 1) scrollTo({ top: lockY, behavior: 'instant' }); });

  /* ---------- the camera, from the film's shot to the open cabin ---------- */
  function path(k, end, cam) {
    const S = SHOT, W = innerWidth, H = innerHeight, V = cam.position.constructor;
    // the film is laid over the screen like a cover picture: the same lens for the same crop
    const cover = Math.max(W / S.w, H / S.h);
    const fov0 = (2 * Math.atan(H / cover / 2 / S.f) * 180) / Math.PI, fov1 = cam.aspect < 1 ? 56 : 42;
    const d = new V(Math.cos(S.pitch) * Math.sin(S.yaw), Math.sin(S.pitch), Math.cos(S.pitch) * Math.cos(S.yaw));
    const p0 = new V(...S.pos), t0 = p0.clone().addScaledVector(d, 232);
    // round the aircraft on an arc: angle, height angle and apparent size each move evenly
    const a = p0.clone().sub(t0), b = end.pos.clone().sub(end.target);
    const ra = a.length(), rb = b.length(), size = (r, f) => r * Math.tan((f * Math.PI) / 360);
    const az0 = Math.atan2(a.x, a.z); let az1 = Math.atan2(b.x, b.z); while (az1 < az0 - Math.PI) az1 += 2 * Math.PI; while (az1 > az0 + Math.PI) az1 -= 2 * Math.PI;
    const el0 = Math.asin(a.y / ra), el1 = Math.asin(b.y / rb);
    const kf = 1 - (1 - k) ** 2.2, fov = lerp(fov0, fov1, kf); // the long lens opens first
    const s = Math.exp(lerp(Math.log(size(ra, fov0)), Math.log(size(rb, fov1)), k)) * (1 + 0.12 * Math.sin(Math.PI * k));
    const r = s / Math.tan((fov * Math.PI) / 360), az = lerp(az0, az1, k), el = lerp(el0, el1, k);
    const target = t0.clone().lerp(end.target, k);
    cam.position.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(r).add(target);
    cam.up.set(0, 1, 0); cam.lookAt(target);
    cam.rotateZ(S.roll * (1 - k));
    return { fov, target };
  }

  /* ---------- the ways in: buttons, #seats, a quiet moment ---------- */
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-seats]')) { e.preventDefault(); load(); window.film.toEnd(); return; }
    // chapters and the wordmark leave the cabin first
    if (locked() && e.target.closest('[data-go], .brand')) window.venueDemo?.goUp(0);
  }, true);
  if (location.hash === '#seats') { near = true; load(); addEventListener('load', () => window.film.toEnd(true)); }
  addEventListener('load', () => {
    // build the aircraft early, in a pause of the scrolling
    let last = 0; addEventListener('scroll', () => { last = performance.now(); }, { passive: true });
    const t = setInterval(() => { if (loading) clearInterval(t); else if (performance.now() - last > 1600 && performance.now() > 5000) { clearInterval(t); load(); } }, 500);
  });
})();
