// Playful cover titles: each issue's title behaves like its organism when you hover over it.
//   attach   (gecko)     letters stick to the pointer, stretch after it, then snap back when pulled too far
//   protect  (pangolin)  letters lift like armour scales as the pointer runs across them
//   regulate (lotus)     the pointer sheds water beads that roll off the letters
//   move     (whale)     the pointer's sweep pushes the letters; they glide and turn, then drift back
//   conceal  (butterfly) letters near the pointer flip over like wings and vanish into the page colour
//   grow     (fern)      hovering the title coils it up and lets it unfurl again
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function split(h1) {
  const text = h1.textContent;
  h1.setAttribute('aria-label', text);
  h1.innerHTML = [...text].map((ch) => `<span class="tp-l" aria-hidden="true">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
  return [...h1.querySelectorAll('.tp-l')];
}
// where each letter sits when untouched (ignores the letters' own transforms)
function bases(h1, letters) {
  const r = h1.getBoundingClientRect();
  return letters.map((l) => ({ x: r.left + l.offsetLeft + l.offsetWidth / 2, y: r.top + l.offsetTop + l.offsetHeight / 2, w: l.offsetWidth, h: l.offsetHeight }));
}
const fontSize = (h1) => parseFloat(getComputedStyle(h1).fontSize);

// shared pointer tracking + a frame loop that only runs while the cover is on screen
function track(cover, onFrame) {
  const p = { x: 0, y: 0, vx: 0, vy: 0, in: false };
  cover.addEventListener('pointermove', (e) => {
    p.vx = p.in ? e.clientX - p.x : 0; p.vy = p.in ? e.clientY - p.y : 0;
    p.x = e.clientX; p.y = e.clientY; p.in = true;
  });
  cover.addEventListener('pointerleave', () => { p.in = false; });
  let on = false, raf = 0;
  const frame = () => { if (!on) { raf = 0; return; } onFrame(p); p.vx *= 0.5; p.vy *= 0.5; raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([en]) => { on = en.isIntersecting; if (on && !raf) raf = requestAnimationFrame(frame); }).observe(cover);
  return p;
}

export function playTitle(cover, key) {
  const h1 = cover?.querySelector('h1');
  if (!h1 || reduce) return;
  cover.classList.add('tp', `tp--${key}`);
  ({ attach, protect, regulate, move, conceal, grow }[key])?.(cover, h1);
}

/* ---------------------------------------------------------------- attach: gecko */
function attach(cover, h1) {
  const letters = split(h1);
  const s = letters.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, stuck: false }));
  // touch a letter and its toe pads grip the pointer (checked on every move, so a quick pass still catches)
  cover.addEventListener('pointermove', (e) => {
    bases(h1, letters).forEach((c, i) => { if (Math.abs(e.clientX - c.x) < c.w * 0.45 && Math.abs(e.clientY - c.y) < c.h * 0.45) s[i].stuck = true; });
  });
  track(cover, (p) => {
    const b = bases(h1, letters), fs = fontSize(h1);
    letters.forEach((l, i) => {
      const q = s[i], dx = p.x - b[i].x, dy = p.y - b[i].y, d = Math.hypot(dx, dy);
      // pull too far and it lets go
      if (q.stuck && (!p.in || d > fs * 0.95)) q.stuck = false;
      const tx = q.stuck ? dx * 0.6 : 0, ty = q.stuck ? dy * 0.6 : 0;
      const k = q.stuck ? 0.25 : 0.12, damp = q.stuck ? 0.6 : 0.82;   // springy snap back when released
      q.vx = (q.vx + (tx - q.x) * k) * damp; q.vy = (q.vy + (ty - q.y) * k) * damp;
      q.x += q.vx; q.y += q.vy;
      if (Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.vx) + Math.abs(q.vy) < 0.05) { l.style.transform = ''; return; }
      // stretch along the pull, like a toe peeling off
      const stretch = 1 + Math.min(0.25, (Math.hypot(q.x, q.y) / fs) * 0.3), ang = Math.atan2(q.y, q.x);
      l.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) rotate(${ang}rad) scaleX(${stretch.toFixed(3)}) rotate(${-ang}rad)`;
    });
  });
}

/* ---------------------------------------------------------------- protect: pangolin */
function protect(cover, h1) {
  const letters = split(h1);
  const lift = letters.map(() => 0);
  track(cover, (p) => {
    const b = bases(h1, letters), fs = fontSize(h1);
    letters.forEach((l, i) => {
      // overlapping scales flex up as the pointer passes along the body, and settle flat again behind it
      const near = p.in && Math.abs(p.y - b[i].y) < fs * 0.9 ? Math.exp(-(((p.x - b[i].x) / (fs * 0.55)) ** 2)) : 0;
      lift[i] += (near - lift[i]) * 0.14;
      const h = lift[i];
      // each letter pivots on its base and tips forward and sideways, like a plate of armour lifting off the body
      const side = b[i].x < p.x ? -1 : 1;
      l.style.transform = h < 0.002 ? '' : `perspective(${(fs * 2.2).toFixed(0)}px) translateY(${(-h * fs * 0.1).toFixed(1)}px) rotateX(${(-h * 48).toFixed(1)}deg) rotate(${(side * h * 16).toFixed(1)}deg) scale(${(1 + h * 0.12).toFixed(3)})`;
    });
  });
}

/* ---------------------------------------------------------------- regulate: lotus */
function regulate(cover, h1) {
  const letters = split(h1);
  const cv = document.createElement('canvas');
  cv.className = 'tp-canvas';
  cover.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, rects = [], beads = [], running = false, last = null;
  function size() {
    const r = cover.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the tops of the letters are the leaf surface the beads land on
    rects = letters.filter((l) => l.textContent.trim()).map((l) => { const b = l.getBoundingClientRect(); return { x0: b.left - r.left, x1: b.right - r.left, y: b.top - r.top + b.height * 0.1 }; });
  }
  size(); addEventListener('resize', size); document.fonts?.ready.then(size);
  function drop(x, y) {
    if (beads.length > 140) beads.shift();
    beads.push({ x, y, vx: (Math.random() - 0.5) * 0.6, vy: 0, r: 4 + Math.random() * 9, on: null });
    if (!running) { running = true; requestAnimationFrame(step); }
  }
  function step() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = getComputedStyle(cover).color;
    for (const b of beads) {
      if (b.on) {
        // water can't wet the leaf: the bead rolls off the edge, gathering speed
        b.vx += Math.sign(b.vx || 1) * 0.18; b.x += b.vx;
        if (b.x < b.on.x0 - b.r * 0.5 || b.x > b.on.x1 + b.r * 0.5) b.on = null;
      } else {
        b.vy += 0.45; b.x += b.vx; const py = b.y; b.y += b.vy;
        for (const r of rects) {
          if (b.x > r.x0 && b.x < r.x1 && py + b.r <= r.y && b.y + b.r >= r.y) {
            b.y = r.y - b.r; b.vy = 0; b.on = r;
            if (Math.abs(b.vx) < 0.3) b.vx = (b.x < (r.x0 + r.x1) / 2 ? -1 : 1) * 0.5;
            break;
          }
        }
      }
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();   // solid dot
    }
    beads = beads.filter((b) => b.y - b.r < H);
    if (beads.length) requestAnimationFrame(step); else { running = false; ctx.clearRect(0, 0, W, H); }
  }
  cover.addEventListener('pointermove', (e) => {
    const r = cover.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (!last || Math.hypot(x - last.x, y - last.y) > 26) { drop(x, y); last = { x, y }; }
  });
}

/* ---------------------------------------------------------------- move: whale */
function move(cover, h1) {
  const letters = split(h1);
  const s = letters.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
  track(cover, (p) => {
    const b = bases(h1, letters), fs = fontSize(h1);
    letters.forEach((l, i) => {
      const q = s[i];
      // the pointer's sweep is a current: nearby letters are carried along with it
      if (p.in) {
        const f = Math.exp(-((Math.hypot(p.x - b[i].x, p.y - b[i].y) / (fs * 0.7)) ** 2));
        q.vx += p.vx * 0.09 * f; q.vy += p.vy * 0.09 * f;
      }
      // long glide, then a gentle drift home
      q.vx = (q.vx - q.x * 0.008) * 0.955; q.vy = (q.vy - q.y * 0.008) * 0.955;
      const lim = fs * 0.8;
      q.x = Math.max(-lim, Math.min(lim, q.x + q.vx)); q.y = Math.max(-lim, Math.min(lim, q.y + q.vy));
      // turn into the direction of travel, like a flipper banking
      const turn = Math.max(-28, Math.min(28, q.vx * 1.6 + q.vy * 0.6));
      l.style.transform = Math.abs(q.x) + Math.abs(q.y) + Math.abs(turn) < 0.05 ? '' : `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg)`;
    });
  });
}

/* ---------------------------------------------------------------- conceal: butterfly */
function conceal(cover, h1) {
  const letters = split(h1);
  track(cover, (p) => {
    const b = bases(h1, letters), fs = fontSize(h1);
    letters.forEach((l, i) => {
      const d = p.in ? Math.hypot(p.x - b[i].x, (p.y - b[i].y) * 1.3) : Infinity;
      // a letter folds its wings shut when the pointer comes near, showing only its camouflaged underside
      if (d < fs * 0.55) l.classList.add('is-hid');
      else if (d > fs * 0.85) l.classList.remove('is-hid');
    });
  });
}

/* ---------------------------------------------------------------- grow: fern */
function grow(cover, h1) {
  const letters = split(h1);
  let busy = false, armed = true;
  function unfurl() {
    busy = true;
    // the frond unrolls from its base: the coil sits at the tip (the last letter) and opens left to right
    const n = letters.length, b = bases(h1, letters), tip = b[n - 1], fs = fontSize(h1);
    letters.forEach((l, i) => {
      const k = n - 1 - i;                                // turns still wrapped around this letter
      const a = k * 0.95 + 0.6, r = fs * 0.06 * (1 + k * 0.55);
      const dx = tip.x + Math.cos(a) * r - b[i].x, dy = tip.y + Math.sin(a) * r - b[i].y;
      l.animate([
        { transform: `translate(${dx}px, ${dy}px) rotate(${-(k * 70 + 90)}deg) scale(.12)` },
        { transform: 'none' },
      ], { duration: 900, delay: i * 85, easing: 'cubic-bezier(.25,.9,.25,1)', fill: 'backwards' });
    });
    setTimeout(() => (busy = false), n * 85 + 900);
  }
  // hovering the word itself sets it off; it re-arms once the pointer has moved off the word
  cover.addEventListener('pointermove', (e) => {
    const b = bases(h1, letters), fs = fontSize(h1), first = b[0], lastL = b[b.length - 1];
    const over = e.clientX > first.x - first.w / 2 && e.clientX < lastL.x + lastL.w / 2 && Math.abs(e.clientY - first.y) < fs * 0.5;
    if (over && armed && !busy) { armed = false; unfurl(); }
    if (!over) armed = true;
  });
}
