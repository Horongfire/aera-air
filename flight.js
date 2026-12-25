/* Aera Air, the flight film: chapter buttons, and the departure board, the
   altitude and clock, and the route across the Pacific that ride on the film.
   The film itself lives in film.js. */
(() => {
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- chapter buttons travel through the film ---------- */
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (!go || !window.film) return;
    e.preventDefault();
    window.film.jump(go.dataset.go, 0.3);
  });

  /* ---------- altitude and clock, segment by segment ----------
     Seoul time until the cabin sleeps, Los Angeles time from the morning on. */
  const alt = $('#alt'), clock = $('#clock'), zone = $('#zone');
  const H = { terminal: [0, 0], board: [0, 0], takeoff: [0, 9000], cruise: [9000, 11900], night: [11900, 11900], suite: [11900, 12200], dawn: [12200, 11900], land: [11900, 300] };
  const T = { terminal: [18 * 60 + 40, 18 * 60 + 58], board: [18 * 60 + 58, 19 * 60 + 24], takeoff: [19 * 60 + 29, 19 * 60 + 46], cruise: [19 * 60 + 46, 21 * 60 + 10], night: [21 * 60 + 10, 24 * 60], suite: [24 * 60, 26 * 60 + 20], dawn: [6 * 60 + 5, 7 * 60 + 10], land: [13 * 60 + 38, 14 * 60 + 5] };
  const hm = (m) => `${Math.floor(m / 60) % 24}:${String(Math.round(m) % 60).padStart(2, '0')}`;
  function meter(s, t) {
    const h = Math.round(lerp(H[s.id][0], H[s.id][1], t) / 10) * 10;
    alt.textContent = `${h.toLocaleString('en-US')} m`;
    clock.textContent = hm(lerp(T[s.id][0], T[s.id][1], t));
    zone.textContent = s.id === 'land' || s.id === 'dawn' ? 'in Los Angeles' : 'in Seoul';
  }

  /* ---------- the route: drawn behind the aircraft from take-off to landing ---------- */
  const arc = $('#pathArc'), ink = $('#pathInk'), plane = $('#pathPlane'), lax = $('#pathLax');
  const L = arc.getTotalLength();
  ink.style.strokeDasharray = `${L}`;
  const plan = JSON.parse($('#filmPlan').textContent);
  let total = 0; const start = {}; plan.forEach((s) => { start[s.id] = total; total += s.len; });
  const from = start.takeoff, to = start.land + plan.find((s) => s.id === 'land').len;
  function route(pos) {
    const q = clamp((pos - from) / (to - from), 0, 1), len = q * L;
    ink.style.strokeDashoffset = `${L - len}`;
    const a = arc.getPointAtLength(Math.max(len, 0.01)), b = arc.getPointAtLength(Math.min(len + 1, L));
    plane.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI).toFixed(1)})`);
    lax.classList.toggle('reached', q >= 0.995);
  }

  /* ---------- the departure board ----------
     Each row is a fixed run of letter tiles. When the text changes, the
     tiles that change spin through random letters and settle one after
     another from the left, like a split-flap board. */
  const board = [...document.querySelectorAll('.board-row')];
  const W_ROW = 20, GLYPHS = 'ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789:';
  const reduceMo = matchMedia('(prefers-reduced-motion: reduce)');
  const tiles = board.map((row) => Array.from({ length: W_ROW }, () => { const t = document.createElement('span'); t.className = 'flap'; t.textContent = ' '; row.appendChild(t); return t; }));
  const shown = board.map(() => ' '.repeat(W_ROW)), timers = board.map(() => []);
  function flip(r, text) {
    text = text.toUpperCase().padEnd(W_ROW).slice(0, W_ROW);
    if (text === shown[r]) return;
    timers[r].forEach(clearInterval); timers[r] = [];
    shown[r] = text;
    tiles[r].forEach((t, i) => {
      const goal = text[i];
      if (reduceMo.matches || t.textContent === goal) { t.textContent = goal; t.classList.remove('spin'); return; }
      let n = 5 + Math.round(i * 1.1 + Math.random() * 3);
      t.classList.add('spin');
      const id = setInterval(() => {
        if (--n <= 0) { clearInterval(id); t.textContent = goal; t.classList.remove('spin'); return; }
        t.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }, 42);
      timers[r].push(id);
    });
  }
  // the second row follows the flight
  const status = (id) => ({ terminal: 'GATE 112  BOARDING', board: 'GATE 112  CLOSING', takeoff: 'DEPARTED  19:31', cruise: 'IN FLIGHT  PACIFIC', approach: 'ON APPROACH  LAX', night: 'CABIN LIGHTS DOWN', suite: 'CABIN LIGHTS DOWN', dawn: 'GOOD MORNING FRIDAY', land: 'LANDED LAX  14:05' })[id];
  let seg = 'terminal';
  setTimeout(() => { flip(0, '19:20  AE 17  LAX'); setTimeout(() => flip(1, status(seg)), 450); }, 600);

  route(0);
  if (window.film) window.film.on((pos, s, t) => {
    meter(s, t); route(pos);
    // the board settles on LANDED once the aircraft is on its approach
    const id = s.id !== 'land' ? s.id : t < 0.4 ? 'dawn' : t < 0.96 ? 'approach' : 'land';
    if (id !== seg) { seg = id; if (shown[1].trim()) flip(1, status(seg)); }
  });
})();
