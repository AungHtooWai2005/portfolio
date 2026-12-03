// Aung Htoo Wai portfolio: topo hero, GPS scroll route, Dbug mini-quiz.
// No libraries. Everything draws on <canvas>.

const ACCENT = '#F2A93B';
const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Keep a canvas sized to its box at the screen's pixel density.
function fitCanvas(cv, ctx) {
  const P = window.devicePixelRatio || 1;
  const r = cv.getBoundingClientRect();
  const w = Math.round(r.width * P), h = Math.round(r.height * P);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  ctx.setTransform(P, 0, 0, P, 0, 0);
  return { W: r.width, H: r.height, rect: r };
}

/* ---------- 1. Topographic hero ----------
   A height map made of a few sine waves that drift over time.
   The cursor adds a gaussian "hill". Contour lines are traced with
   marching squares: for each grid cell, find where each level crosses
   the cell's edges and connect those points. */
(function topo() {
  const cv = document.getElementById('topo');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const mouse = { x: -1e5, y: -1e5 };
  const levels = [-2.4, -1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8, 2.4, 3.0];
  let t = 400;
  let visible = true;

  window.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });

  // Pause drawing when the hero is scrolled out of view (saves battery).
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(cv);

  function height(x, y, tt) {
    const s = 0.0055;
    const v = Math.sin(x * s + tt)
            + Math.sin(y * s * 1.3 - tt * 0.7)
            + Math.sin((x + y) * s * 0.6 + tt * 0.5)
            + Math.cos((x - y) * s * 0.9 - tt * 0.3);
    const dx = x - mouse.x, dy = y - mouse.y;
    return v + 2.2 * Math.exp(-(dx * dx + dy * dy) / (2 * 80 * 80));
  }

  function draw() {
    if (visible) {
      if (!REDUCE) t += 1;
      const { W, H } = fitCanvas(cv, ctx);
      const tt = t * 0.004, S = 12;
      const cols = Math.ceil(W / S) + 1, rows = Math.ceil(H / S) + 1;
      const g = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) g[j * cols + i] = height(i * S, j * S, tt);

      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      for (const L of levels) {
        const high = L >= 1.8;
        ctx.strokeStyle = high ? ACCENT : '#5F8A86';
        ctx.globalAlpha = high ? 0.55 : 0.28;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) {
          for (let i = 0; i < cols - 1; i++) {
            const a = g[j * cols + i], b = g[j * cols + i + 1];
            const c = g[(j + 1) * cols + i + 1], d = g[(j + 1) * cols + i];
            const px = i * S, py = j * S, p = [];
            const edge = (v1, v2, x1, y1, x2, y2) => {
              if ((v1 < L) !== (v2 < L)) {
                const u = (L - v1) / (v2 - v1);
                p.push(x1 + (x2 - x1) * u, y1 + (y2 - y1) * u);
              }
            };
            edge(a, b, px, py, px + S, py);
            edge(b, c, px + S, py, px + S, py + S);
            edge(c, d, px + S, py + S, px, py + S);
            edge(d, a, px, py + S, px, py);
            if (p.length >= 4) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); }
            if (p.length === 8) { ctx.moveTo(p[4], p[5]); ctx.lineTo(p[6], p[7]); }
          }
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(draw);
  }
  draw();
})();

/* ---------- 2. GPS route arrow ----------
   A dashed route runs down the right margin. Scroll progress picks a
   point on it; the arrow eases toward that point. Each section is a
   waypoint that lights up once the arrow passes it. */
(function route() {
  const cv = document.getElementById('route');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const sections = ['about', 'projects', 'experience', 'contact']
    .map((id) => document.getElementById(id)).filter(Boolean);
  let t = 0, shown = 0;

  function draw() {
    t += 1;
    const { W, H, rect } = fitCanvas(cv, ctx);
    ctx.clearRect(0, 0, W, H);

    const gutter = Math.max(0, (W - 1200) / 2) + 32;
    if (gutter >= 90) {
      const cx = W - gutter / 2, amp = Math.min(28, gutter * 0.2);
      const top = 40, bot = H - 60;
      const xAt = (y) => cx + Math.sin(y * 0.0045) * amp;

      const vh = window.innerHeight;
      const target = Math.min(1, Math.max(0, (vh * 0.5 - rect.top) / H));
      shown += (target - shown) * (REDUCE ? 1 : 0.12);
      const ay = top + (bot - top) * shown;

      // full route, dashed
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = '#2E474C';
      ctx.beginPath();
      for (let y = top; y <= bot; y += 6) y === top ? ctx.moveTo(xAt(y), y) : ctx.lineTo(xAt(y), y);
      ctx.stroke();
      ctx.setLineDash([]);

      // travelled part, solid
      ctx.strokeStyle = ACCENT; ctx.globalAlpha = 0.6; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let y = top; y <= ay; y += 4) y === top ? ctx.moveTo(xAt(y), y) : ctx.lineTo(xAt(y), y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // waypoints
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const el of sections) {
        const wy = Math.min(bot, Math.max(top, el.getBoundingClientRect().top - rect.top + 40));
        const passed = ay >= wy - 2;
        ctx.fillStyle = '#0E1A1F';
        ctx.strokeStyle = passed ? ACCENT : '#3A5257';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(xAt(wy), wy, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = passed ? ACCENT : '#6F8784';
        ctx.fillText(el.id, xAt(wy), wy + 20);
      }

      // arrow, pointing along the route
      const ang = Math.atan2(1, Math.cos(ay * 0.0045) * 0.0045 * amp);
      const pulse = REDUCE ? 0 : Math.sin(t * 0.08) * 3;
      ctx.fillStyle = ACCENT; ctx.globalAlpha = 0.18;
      ctx.beginPath(); ctx.arc(xAt(ay), ay, 15 + pulse, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(xAt(ay), ay); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-7, 7); ctx.lineTo(-3, 0); ctx.lineTo(-7, -7); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    requestAnimationFrame(draw);
  }
  draw();
})();

/* ---------- 3. Dbug mini-quiz ---------- */
(function quiz() {
  const opts = document.querySelectorAll('.opt');
  const feedback = document.getElementById('feedback');
  if (!opts.length || !feedback) return;
  opts.forEach((btn) => {
    btn.addEventListener('click', () => {
      opts.forEach((b) => {
        b.classList.remove('right', 'wrong');
        if (b.hasAttribute('data-correct')) b.classList.add('right');
      });
      if (btn.hasAttribute('data-correct')) {
        feedback.textContent = 'Nice. y = x copies the reference, not the list, so both names point to the same list.';
      } else {
        btn.classList.add('wrong');
        feedback.textContent = 'Not quite. y = x points to the same list, so appending to y changes x too.';
      }
    });
  });
})();
