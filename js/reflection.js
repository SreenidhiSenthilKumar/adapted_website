// Reflection spread for each issue, redrawn from the book's final page as live SVG diagrams:
// a summary + comparison table, an exploded diagram with four numbered parts, and two small explainers.
// Hover / tap a part, a label or a table row to highlight it; each diagram has its own control.

/* ------------------------------------------------------------------ drawing helpers */
const f1 = (n) => (Math.round(n * 10) / 10).toString();
const pts = (a) => a.map((p) => `${f1(p[0])},${f1(p[1])}`).join(' ');
const iso = (ox, oy) => (x, y, z = 0) => [ox + (x - y) * 0.866, oy + (x + y) * 0.5 - z];
const poly = (a, cls = '', extra = '') => `<polygon points="${pts(a)}" class="${cls}" ${extra}/>`;
const line = (a, b, cls = 'ln') => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" class="${cls}"/>`;
const dot = (p, r = 3, cls = 'solid') => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" class="${cls}"/>`;
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
function arrow(a, b, cls = 'ln', h = 8) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const l = [b[0] - ux * h - uy * h * 0.42, b[1] - uy * h + ux * h * 0.42];
  const r = [b[0] - ux * h + uy * h * 0.42, b[1] - uy * h - ux * h * 0.42];
  return line(a, [b[0] - ux * h * 0.6, b[1] - uy * h * 0.6], cls) + poly([b, l, r], 'solid');
}
function face(a, fill) {
  let s = poly(a, 'bg');
  if (fill === 'solid') s += poly(a, 'solid');
  else if (fill && fill !== 'plain') s += poly(a, '', `fill="url(#rf-${fill})"`);
  return s + poly(a, 'ln');
}
// a box seen from above-front: top face plus the two visible sides
function slab(P, x, y, z, w, d, h, top = 'plain', side = 'hatch') {
  const T = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  const Fy = [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)];
  const Fx = [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)];
  return face(Fy, side) + face(Fx, side) + face(T, top);
}
const g = (n, body) => `<g data-part="${n}">${body}</g>`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const DEFS = `<svg class="rf-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <pattern id="rf-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r=".9" fill="currentColor"/></pattern>
  <pattern id="rf-fine" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="currentColor"/></pattern>
  <pattern id="rf-grid" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0H4M0 0V4" stroke="currentColor" stroke-width=".8"/></pattern>
  <pattern id="rf-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width=".8"/></pattern>
</defs></svg>`;

/* ------------------------------------------------------------------ main exploded diagrams */
// each draw(v) returns { svg, anchors: [[x,y] x4] } in a 1000 x 620 box; v is the control value 0..1

function drawAttach(v) {
  const e = 1 - v, P = iso(300, 250);
  const pz = 10 + 60 * e, fz = pz + 10 + 60 * e, top = fz + 4;
  const guides = [[50, 185], [270, 185], [270, 35]].map(([x, y]) => line(P(x, y, 10), P(x, y, pz), 'ln dash')).join('')
    + (e > 0.02 ? [[50, 185], [270, 185], [270, 35]].map(([x, y]) => line(P(x, y, pz + 10), P(x, y, fz), 'ln dash')).join('') : '');
  const tether = [P(150, 110, top), P(185, 110, top), P(185, 110, top + 115), P(150, 110, top + 115)];
  const svg = g(4, slab(P, 0, 0, 0, 320, 220, 10, 'plain', 'hatch')) + guides
    + g(3, slab(P, 50, 35, pz, 220, 150, 10, 'dots', 'hatch'))
    + g(2, slab(P, 50, 35, fz, 220, 150, 4, 'grid', 'solid'))
    + g(1, poly(tether, 'solid') + arrow(add(P(167, 110, top + 115), [0, -6]), add(P(167, 110, top + 115), [0, -48])));
  return { svg, anchors: [P(167, 110, top + 70), P(230, 185, fz + 2), P(200, 150, pz + 10), P(250, 200, 10)] };
}

function drawProtect(v) {
  const e = 1 - v, P = iso(300, 250);
  const bz = 16 + 55 * e, btop = bz + 5, sz = btop + 45 * e;
  const roots = [], scales = [];
  for (let r = 0; r < 8; r++) {
    const y = 34 + r * 18;
    for (let x = 64 + (r % 2) * 15; x <= 256; x += 30) {
      roots.push(dot(P(x, y + 3, btop), 2.2, 'bg ln'));
      const hw = 14, L = 40, z = sz;
      const rl = P(x - hw, y, z), rr = P(x + hw, y, z), tip = P(x, y + L, z);
      const c1 = P(x - hw, y + L * 0.7, z), c2 = P(x + hw, y + L * 0.7, z);
      scales.push(`<path d="M${pts([rl])} Q${pts([c1])} ${pts([tip])} Q${pts([c2])} ${pts([rr])} Z" class="bg ln"/>`
        + line(P(x, y + 4, z), P(x, y + L * 0.75, z), 'ln thin') + line(P(x - 5, y + 5, z), P(x - 3, y + L * 0.6, z), 'ln thin') + line(P(x + 5, y + 5, z), P(x + 3, y + L * 0.6, z), 'ln thin'));
    }
  }
  const guides = e > 0.02 ? [[50, 190], [270, 190], [270, 30]].map(([x, y]) => line(P(x, y, 16), P(x, y, bz), 'ln dash')).join('') : '';
  const svg = g(4, slab(P, 0, 0, 0, 320, 220, 16, 'dots', 'hatch')) + guides
    + g(3, slab(P, 50, 30, bz, 220, 160, 5, 'grid', 'solid'))
    + g(2, roots.join('')) + g(1, scales.join(''));
  return { svg, anchors: [P(232, 52, sz), P(198, 108, btop), P(200, 190, bz + 3), P(260, 210, 16)] };
}

function drawRegulate(v) {
  const e = 1 - v, P = iso(300, 262);
  const lz = 16 + 40 * e, ltop = lz + 10, dz = ltop + 52 + 110 * e;
  const domes = [];
  for (let y = 41; y <= 180; y += 22) for (let x = 61; x <= 260; x += 22) {
    const [cx, cy] = P(x, y, ltop), r = 9;
    domes.push(`<path d="M${f1(cx - r)} ${f1(cy)} A${r} ${r} 0 0 1 ${f1(cx + r)} ${f1(cy)} A${r} ${r * 0.5} 0 0 1 ${f1(cx - r)} ${f1(cy)} Z" class="bg ln"/>`);
  }
  const air = [[120, 70, 14], [150, 95, 24], [175, 85, 9], [135, 120, 30], [190, 120, 18], [160, 140, 8], [110, 100, 40], [205, 70, 34], [95, 150, 12], [225, 160, 26], [140, 60, 52], [180, 110, 60]]
    .map(([x, y, z]) => dot(P(x, y, ltop + z * (0.35 + e * 0.65)), 2.4, 'bg ln')).join('');
  const box = [[50, 30], [270, 30], [270, 190], [50, 190]];
  const guides = box.map(([x, y]) => line(P(x, y, ltop), P(x, y, dz - 30), 'ln dash')).join('')
    + `<polygon points="${pts(box.map(([x, y]) => P(x, y, dz - 30)))}" class="ln dash" fill="none"/>`;
  const [dx, dy] = P(160, 110, dz);
  const drop = `<circle cx="${f1(dx)}" cy="${f1(dy)}" r="46" class="bg ln"/><path d="M${f1(dx - 30)} ${f1(dy - 18)} Q${f1(dx - 24)} ${f1(dy - 34)} ${f1(dx - 8)} ${f1(dy - 38)}" class="ln"/>`;
  const svg = g(4, slab(P, 0, 0, 0, 320, 220, 16, 'plain', 'hatch'))
    + g(3, slab(P, 50, 30, lz, 220, 160, 10, 'plain', 'plain') + domes.join('')) + g(2, air)
    + (e > 0.02 ? guides : '') + g(1, drop);
  return { svg, anchors: [[dx + 46, dy], P(190, 120, ltop + 18 * (0.35 + e * 0.65)), P(160, 150, ltop), P(250, 205, 16)] };
}

function drawMove(v) {
  // v: 1 = tubercled edge, 0 = smooth edge
  const P = iso(250, 190), h = 14, tub = v > 0.5;
  const bump = (x) => (tub ? 15 * (1 - x / 520) * Math.pow(Math.abs(Math.sin(Math.PI * x / 38)), 0.7) : 0);
  const le = []; for (let x = 0; x <= 380; x += 3) le.push(P(x, -bump(x), h));
  const top = [...le, P(380, 120, h), P(0, 120, h)];
  const Fy = [P(0, 120, h), P(380, 120, h), P(380, 120, 0), P(0, 120, 0)];
  const Fx = [P(380, -bump(380), h), P(380, 120, h), P(380, 120, 0), P(380, -bump(380), 0)];
  let blade = face(Fy, 'hatch') + face(Fx, 'hatch') + poly(top, 'bg') + poly(top, '', 'fill="url(#rf-dots)"') + poly(top, 'ln');
  const edge = `<polyline points="${pts(le)}" class="ln thick" fill="none"/>`;
  let scallops = '', valleys = '';
  if (tub) for (let k = 0; k < 10; k++) {
    const xp = 38 * k + 19, xv = 38 * k;
    scallops += `<path d="M${pts([P(xp - 15, 6, h)])} Q${pts([P(xp, 44, h)])} ${pts([P(xp + 15, 6, h)])}" class="ln" fill="none"/>`;
    if (k) valleys += dot(P(xv, -bump(xv), h), 3.2);
  }
  const inflow = [40, 95, 150, 205, 260, 315, 365].map((x) => `<g class="rf-flow">${arrow(P(x, -125, h), P(x, -bump(x) - 6, h))}</g>`).join('');
  const out = tub
    ? [30, 110, 190, 270, 350].map((x) => arrow(P(x, 132, 0), P(x, 170, 0))).join('')
    : [40, 130, 220, 310].map((x) => { const [cx, cy] = P(x, 150, 0); return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="10" class="ln dash" fill="none"/><circle cx="${f1(cx + 18)}" cy="${f1(cy + 10)}" r="6" class="ln dash" fill="none"/>`; }).join('');
  const svg = blade + g(1, edge) + g(2, valleys) + g(3, scallops) + inflow + g(4, out);
  return { svg, anchors: [P(300, -bump(300), h), tub ? P(266, -bump(266), h) : P(266, 0, h), P(209, 30, h), P(190, 150, 0)] };
}

function drawConceal(v) {
  const e = 1 - v, P = iso(300, 268);
  const sz = 10 + 40 * e, stop = sz + 6, rz = stop + 30 * e, H = 78;
  let panels = '', gaps = '';
  const ys = [55, 79, 103, 127, 151, 175];
  ys.forEach((y, i) => {
    const q = [P(60, y, rz), P(230, y, rz), P(230, y, rz + H), P(60, y, rz + H)];
    let br = '';
    [16, 38, 60].forEach((z) => { br += line(P(60, y - 7, rz + z), P(60, y + 7, rz + z), 'ln thick') + line(P(230, y - 5, rz + z + 6), P(230, y + 5, rz + z + 6), 'ln'); });
    panels += poly(q, 'bg') + poly(q, 'ln') + br;
    if (i < ys.length - 1) gaps += line(P(60, y + 7, rz + 27), P(60, ys[i + 1] - 7, rz + 27), 'ln dash') + dot(P(60, (y + ys[i + 1]) / 2, rz + 27), 2.6);
  });
  const H0 = P(140, 55, rz + H);
  const light = [0, 1, 2].map((k) => arrow([H0[0] - 190 + k * 9, H0[1] - 150 - k * 3], [H0[0] - 4 + k * 3, H0[1] - 2], 'ln', 6)).join('')
    + arrow(H0, [H0[0] + 150, H0[1] - 135], 'ln thick', 12);
  const guides = e > 0.02 ? [[40, 190], [250, 190], [250, 40]].map(([x, y]) => line(P(x, y, 10), P(x, y, sz), 'ln dash')).join('') : '';
  const svg = g(4, slab(P, 0, 0, 0, 330, 230, 10, 'dots', 'hatch')) + guides
    + slab(P, 40, 40, sz, 210, 150, 6, 'plain', 'hatch') + g(2, panels) + g(3, gaps) + g(1, light);
  return { svg, anchors: [[H0[0] + 80, H0[1] - 72], P(230, 175, rz + 30), P(60, 115, rz + 27), P(250, 215, 10)] };
}

function drawGrow(v) {
  const P = iso(150, 330);
  const cube = [
    face([P(0, 120, 120), P(120, 120, 120), P(120, 120, 0), P(0, 120, 0)], 'hatch'),
    face([P(120, 0, 120), P(120, 120, 120), P(120, 120, 0), P(120, 0, 0)], 'plain'),
    face([P(0, 0, 120), P(120, 0, 120), P(120, 120, 120), P(0, 120, 120)], 'dots'),
  ].join('');
  const S = P(120, 60, 60), u = [0.866, -0.5], n = [0.5, 0.866];
  const ang = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
  const ring = (c, r, cls = 'bg ln') => `<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(r * 0.32)}" ry="${f1(r)}" transform="rotate(${f1(ang)} ${f1(c[0])} ${f1(c[1])})" class="${cls}"/>`;
  const spool = [30, 22, 14, 6].map((r) => ring(S, r)).join('');
  const C = add(S, u, 75);
  const strip = line(add(S, n, 30), add(C, n, 13)) + line(add(S, n, -30), add(C, n, -13)) + ring(C, 13);
  const len = 40 + 300 * v, E = add(C, u, len);
  let boom = poly([add(C, n, 9), add(E, n, 9), add(E, n, -9), add(C, n, -9)], 'bg') + line(add(C, n, 9), add(E, n, 9)) + line(add(C, n, -9), add(E, n, -9));
  for (let s = 38; s < len; s += 38) boom += `<path d="M${pts([add(add(C, u, s), n, 9)])} Q${pts([add(add(C, u, s + 9), [0, 0])])} ${pts([add(add(C, u, s), n, -9)])}" class="ln thin" fill="none"/>`;
  boom += ring(E, 9) + arrow(add(E, u, 14), add(E, u, 52));
  const svg = g(4, cube) + g(3, spool) + g(2, strip) + g(1, boom);
  return { svg, anchors: [add(C, u, len * 0.7), add(add(S, u, 40), n, -22), S, P(120, 100, 30)] };
}

/* ------------------------------------------------------------------ small explainers */
// each returns { html, init(el) }; svgs are 460 x 230

const range = (label, min, max, value, step = 1) => `<label class="rf-range"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"/></label>`;
const pills = (opts, on = 0) => `<div class="rf-pills" role="group">${opts.map((o, i) => `<button type="button" class="pill" data-i="${i}" aria-pressed="${i === on}">${o}</button>`).join('')}</div>`;
function bindPills(el, cb) {
  const bs = [...el.querySelectorAll('.rf-pills .pill')];
  bs.forEach((b) => b.addEventListener('click', () => { bs.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); cb(+b.dataset.i); }));
}
const svgBox = (id) => `<svg class="rf-s-svg" viewBox="0 0 460 230" role="img" aria-labelledby="${id}"></svg>`;

const SMALL = {
  // ---------- ATTACH
  scales: () => {
    const items = [
      ['Toe pads', 'Each toe is lined underneath with soft, ridged pads.',
        '<rect x="31" y="44" width="18" height="40" class="solid"/>' + [[13, 24], [28, 12], [52, 12], [67, 24]].map(([x, y]) => `<line x1="40" y1="46" x2="${x}" y2="${y + 8}" class="ln" style="stroke-width:6px"/><ellipse cx="${x}" cy="${y}" rx="7" ry="9" class="bg ln"/><path d="M${x - 5} ${y - 3}h10M${x - 6} ${y + 1}h12M${x - 5} ${y + 5}h10" class="ln thin"/>`).join('')],
      ['Lamellae', 'Leaf-like ridges across each toe, about a millimetre apart.',
        '<rect x="0" y="0" width="80" height="36" fill="url(#rf-hatch)"/><path d="M0 40 Q10 32 20 40 T40 40 T60 40 T80 40 V50 Q70 58 60 50 T40 50 T20 50 T0 50Z" class="solid"/><rect x="0" y="54" width="80" height="26" fill="url(#rf-dots)"/>'],
      ['Setae', 'Each ridge carries hairs about 100 microns long, roughly 14,000 per square millimetre.',
        '<rect x="0" y="0" width="80" height="22" class="solid"/>' + Array.from({ length: 13 }, (_, i) => `<line x1="${4 + i * 6}" y1="22" x2="${4 + i * 6}" y2="80" class="ln thin"/>`).join('')],
      ['Spatulae', 'Each hair splits into hundreds of flat tips about 200 nanometres wide: billions per foot.',
        '<line x1="48" y1="30" x2="64" y2="4" class="ln" style="stroke-width:5px"/>' + Array.from({ length: 9 }, (_, i) => `<line x1="48" y1="30" x2="${16 + i * 7}" y2="58" class="ln thin"/>`).join('') + '<rect x="0" y="60" width="80" height="20" fill="url(#rf-dots)"/><line x1="0" y1="60" x2="80" y2="60" class="ln"/>'],
    ];
    const icon = (body, i) => `<svg viewBox="0 0 80 80" aria-hidden="true"><defs><clipPath id="rf-c${i}"><circle cx="40" cy="40" r="38"/></clipPath></defs><g clip-path="${i ? `url(#rf-c${i})` : ''}">${body}</g>${i ? '<circle cx="40" cy="40" r="38" class="ln" fill="none"/>' : ''}</svg>`;
    return {
      html: `<div class="rf-steps">${items.map(([t, , b], i) => `${i ? '<span class="rf-step-arrow" aria-hidden="true">····›</span>' : ''}<button type="button" class="rf-step" data-i="${i}" aria-pressed="${i === 3}">${icon(b, i)}<span>${t}</span></button>`).join('')}</div><p class="rf-read" aria-live="polite"></p>`,
      init(el) {
        const read = el.querySelector('.rf-read'), bs = [...el.querySelectorAll('.rf-step')];
        const set = (i) => { bs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); read.textContent = `${items[i][0]}: ${items[i][1]}`; };
        bs.forEach((b) => { b.addEventListener('click', () => set(+b.dataset.i)); b.addEventListener('mouseenter', () => set(+b.dataset.i)); });
        set(3);
      },
    };
  },
  grip: () => ({
    html: `${svgBox('rf-grip-t')}<p id="rf-grip-t" class="sr-only">Angle dial: below 30 degrees the toe grips, above it lets go.</p>${range('Toe angle', 0, 90, 18)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const C = [70, 212], R = 185, pt = (deg, r = R) => [C[0] + r * Math.cos(deg * Math.PI / 180), C[1] - r * Math.sin(deg * Math.PI / 180)];
      const sector = (a, b) => `M${pts([C])} L${pts([pt(a)])} A${R} ${R} 0 0 0 ${pts([pt(b)])} Z`;
      const draw = (a) => {
        const grip = a <= 30;
        let s = `<path d="${sector(30, 90)}" class="bg"/><path d="${sector(30, 90)}" fill="url(#rf-hatch)" opacity="${grip ? 0.55 : 1}"/><path d="${sector(30, 90)}" class="ln" fill="none"/>`;
        s += `<path d="${sector(0, 30)}" class="solid" opacity="${grip ? 1 : 0.3}"/>`;
        for (let d = 0; d <= 90; d += 5) s += line(pt(d), pt(d, R + (d % 15 ? 6 : 11)), 'ln thin');
        s += `<text x="${f1(pt(31, R + 22)[0])}" y="${f1(pt(31, R + 22)[1])}" class="rf-t">30°</text>`;
        s += `<text x="${f1(pt(62, R * 0.6)[0] - 26)}" y="${f1(pt(62, R * 0.6)[1])}" class="rf-t">Release</text><text x="${f1(pt(12, R * 0.62)[0])}" y="${f1(pt(12, R * 0.62)[1])}" class="rf-t inv">Grip</text>`;
        const tip = pt(a);
        s += line(C, tip, 'ln thick') + `<circle cx="${f1(tip[0])}" cy="${f1(tip[1])}" r="9" class="bg ln thick rf-handle"/>`;
        svg.innerHTML = s;
        read.textContent = grip ? `${a}°: the hairs lie at a shallow angle and grip.` : `${a}°: past 30°, the hairs peel away and the foot lets go.`;
      };
      const set = (a) => { a = Math.round(clamp(a, 0, 90)); inp.value = a; draw(a); };
      inp.addEventListener('input', () => set(+inp.value));
      let drag = false;
      const fromPointer = (ev) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); set(Math.atan2(C[1] - p.y, p.x - C[0]) * 180 / Math.PI); };
      svg.addEventListener('pointerdown', (ev) => { drag = true; svg.setPointerCapture(ev.pointerId); fromPointer(ev); });
      svg.addEventListener('pointermove', (ev) => drag && fromPointer(ev));
      svg.addEventListener('pointerup', () => { drag = false; });
      set(+inp.value);
    },
  }),

  // ---------- PROTECT
  overlap: () => ({
    html: `${svgBox('rf-ov-t')}<p id="rf-ov-t" class="sr-only">Rows of overlapping scales.</p>${range('Overlap', 20, 70, 58)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const draw = (ov) => {
        const W = 36, L = 62, sp = L * (1 - ov / 100);
        let s = '<rect x="0" y="0" width="460" height="230" fill="url(#rf-dots)"/>';
        for (let r = 3; r >= 0; r--) {
          const y = 18 + r * sp;
          for (let c = -1; c < 13; c++) {
            const x = 10 + c * W + (r % 2) * W / 2, hi = r === 1 && c === 6;
            s += `<path d="M${x} ${f1(y)} L${x + W} ${f1(y)} Q${x + W} ${f1(y + L * 0.6)} ${x + W / 2} ${f1(y + L)} Q${x} ${f1(y + L * 0.6)} ${x} ${f1(y)}Z" class="${hi ? 'solid' : 'bg ln'}"/>`;
            if (!hi) s += `<path d="M${x + W / 2} ${f1(y + 4)}V${f1(y + L * 0.7)}M${x + W / 2 - 7} ${f1(y + 5)}L${x + W / 2 - 4} ${f1(y + L * 0.5)}M${x + W / 2 + 7} ${f1(y + 5)}L${x + W / 2 + 4} ${f1(y + L * 0.5)}" class="ln thin"/>`;
          }
        }
        svg.innerHTML = s;
        read.textContent = sp <= L * 0.55 ? `${ov}% overlap: every seam is covered by the row above, so no skin is exposed.` : `${ov}% overlap: gaps open between the rows and the skin shows through.`;
      };
      inp.addEventListener('input', () => draw(+inp.value)); draw(+inp.value);
    },
  }),
  force: () => ({
    html: `${svgBox('rf-f-t')}<p id="rf-f-t" class="sr-only">A bite pressing on angled scales.</p>${range('Bite position', 70, 390, 230)}${pills(['With scales', 'Bare skin'])}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      let bare = false;
      const draw = () => {
        const bx = +inp.value, apex = [bx, 118];
        let s = '<rect x="10" y="182" width="440" height="14" fill="url(#rf-fine)"/><line x1="10" y1="182" x2="450" y2="182" class="ln"/>';
        s += `<polygon points="${pts([apex, [bx - 15, 62], [bx + 15, 62]])}" class="solid"/><text x="${bx + 24}" y="80" class="rf-t">Bite</text>`;
        if (bare) {
          s += arrow(apex, [bx, 178], 'ln thick', 12) + [0, 1, 2, 3, 4, 5].map((k) => { const a = Math.PI * (0.1 + k * 0.16); return line([bx + 8 * Math.cos(a), 184 + 8 * Math.sin(a) * 0.4], [bx + 22 * Math.cos(a), 184 + 22 * Math.sin(a) * 0.4], 'ln'); }).join('');
          read.textContent = 'Bare skin: the whole bite lands on one small spot.';
        } else {
          const plates = [];
          for (let i = 0; i < 10; i++) { const x0 = 4 + i * 46; plates.push([x0, x0 + 78]); s += poly([[x0, 176], [x0 + 78, 140], [x0 + 80, 145], [x0 + 3, 180]], 'bg') + poly([[x0, 176], [x0 + 78, 140], [x0 + 80, 145], [x0 + 3, 180]], 'ln'); }
          const hits = plates.map(([a, b]) => { const x = clamp(bx, a + 6, b - 6), y = 176 - (x - a) * 36 / 78; return { x, y, d: Math.abs((a + b) / 2 - bx) }; }).sort((p, q) => p.d - q.d).slice(0, 4);
          hits.forEach((h) => { s += line(apex, [h.x, h.y]) + dot([h.x, h.y], 3) + line([h.x, h.y], [h.x + (h.x - bx) * 0.6, 186], 'ln dash') + dot([h.x + (h.x - bx) * 0.6, 186], 2.4); });
          read.textContent = 'With scales: the bite is shared across four plates before it reaches the skin.';
        }
        svg.innerHTML = s;
      };
      inp.addEventListener('input', draw); bindPills(el, (i) => { bare = i === 1; draw(); }); draw();
    },
  }),

  // ---------- REGULATE
  contact: () => ({
    html: `${svgBox('rf-ca-t')}<p id="rf-ca-t" class="sr-only">A water drop on a surface; its contact angle changes the shape.</p>${range('Contact angle', 15, 170, 160)}${pills(['Glass 30°', 'Raincoat 90°', 'Lotus leaf 160°'], 2)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const A = Math.PI * 3600 / 2, base = 186, cx = 230;
      const width = (deg) => { const t = deg * Math.PI / 180, R = Math.sqrt(A / (t - Math.sin(t) * Math.cos(t))); return { R, a: R * Math.sin(t) }; };
      const draw = (deg) => {
        const { R, a } = width(deg), large = deg > 90 ? 1 : 0;
        let s = `<line x1="20" y1="${base}" x2="440" y2="${base}" class="ln"/>`;
        if (deg > 130) for (let x = 24; x < 440; x += 14) s += `<path d="M${x} ${base} a7 7 0 0 1 14 0" class="ln thin" fill="none"/>`;
        s += `<path d="M${f1(cx - a)} ${base} A${f1(R)} ${f1(R)} 0 ${large} 1 ${f1(cx + a)} ${base}Z" class="bg ln"/>`;
        s += `<text x="${f1(cx + Math.max(a, deg > 90 ? R : 30) + 10)}" y="${base - 12}" class="rf-t">${deg}°</text>`;
        svg.innerHTML = s;
        const rel = Math.round((2 * a) / (2 * width(30).a) * 100);
        read.textContent = `${deg}°: the drop touches ${rel}% as much surface as it would on glass.`;
      };
      const set = (d) => { inp.value = d; draw(d); };
      inp.addEventListener('input', () => draw(+inp.value)); bindPills(el, (i) => set([30, 90, 160][i])); draw(+inp.value);
    },
  }),
  clean: () => ({
    html: `${svgBox('rf-cl-t')}<p id="rf-cl-t" class="sr-only">A drop rolling down a tilted leaf, collecting dirt.</p>${range('Roll the drop', 0, 100, 0)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const a = [20, 70], b = [440, 196], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [u[1], -u[0]];
      const on = (s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
      const dirt = [0.38, 0.45, 0.5, 0.58, 0.63, 0.7, 0.76, 0.83, 0.88, 0.93];
      const draw = (t) => {
        const s = 0.14 + t * 0.8, r = 19, c = add(on(s), n, r);
        let o = `<polygon points="${pts([a, b, [b[0], b[1] + 12], [a[0], a[1] + 12]])}" fill="url(#rf-hatch)"/>` + line(a, b);
        o += `<text x="8" y="44" class="rf-t">Clean</text><text x="300" y="214" class="rf-t">Dirt</text>`;
        const kick = (i) => [((i * 37) % 17) - 8, ((i * 23) % 15) - 7];
        let got = 0, inside = '';
        dirt.forEach((d, i) => {
          if (d < s) { got++; const k = kick(i); inside += `<rect x="${f1(c[0] + k[0] - 2)}" y="${f1(c[1] + k[1] - 2)}" width="4" height="4" class="solid"/>`; }
          else { const p = add(on(d), n, 3); o += `<rect x="${f1(p[0] - 2.5)}" y="${f1(p[1] - 2.5)}" width="5" height="5" class="solid"/>`; }
        });
        const spin = (s * len) / r;
        o += `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${r}" class="bg ln"/>` + inside;
        o += `<path d="M${f1(c[0] + 12 * Math.cos(spin))} ${f1(c[1] + 12 * Math.sin(spin))} A12 12 0 0 1 ${f1(c[0] + 12 * Math.cos(spin + 1.2))} ${f1(c[1] + 12 * Math.sin(spin + 1.2))}" class="ln" fill="none"/>`;
        o += arrow(add(c, u, 30), add(c, u, 62), 'ln');
        svg.innerHTML = o;
        read.textContent = got ? `The drop has rolled up ${got} specks of dirt, leaving the leaf clean and dry behind it.` : 'Rolling, not sliding, so no wet trail is left behind. Drag to roll the drop.';
      };
      inp.addEventListener('input', () => draw(+inp.value / 100)); draw(0);
    },
  }),

  // ---------- MOVE
  stall: () => ({
    html: `${svgBox('rf-st-t')}<p id="rf-st-t" class="sr-only">Two blades tilted into the flow, one smooth, one with tubercles.</p>${range('Angle of attack', 0, 20, 10)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const foil = (ox, deg, limit, label, tub) => {
        const st = deg > limit;
        let s = `<line x1="${ox - 20}" y1="120" x2="${ox + 200}" y2="120" class="ln dash"/><g transform="translate(${ox} 120) rotate(${-deg})">`;
        s += `<path d="M0 0 C8 -13 50 -17 140 -2 C62 7 12 8 0 0Z" class="bg ln"/>`;
        if (tub) s += [0, 1, 2].map((k) => `<circle cx="3" cy="${-4 + k * 3}" r="1.6" class="solid"/>`).join('');
        if (!st) s += `<path d="M-40 -22 C10 -34 70 -30 160 -14" class="ln" fill="none"/><path d="M-40 -40 C20 -50 90 -44 170 -30" class="ln" fill="none"/>`;
        else s += `<path d="M-40 -22 C0 -30 20 -34 70 -52" class="ln" fill="none"/><path d="M-40 -40 C10 -48 40 -54 90 -70" class="ln" fill="none"/>` + [[70, -22, 9], [100, -14, 7], [126, -8, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" class="ln dash" fill="none"/>`).join('');
        s += `</g><text x="${ox}" y="212" class="rf-t">${label}</text><text x="${ox + 150}" y="112" class="rf-t">${deg}°</text>`;
        return { s, st };
      };
      const draw = (d) => {
        const a = foil(30, d, 12, 'Smooth edge', false), b = foil(260, d, 16, 'Tubercled edge', true);
        svg.innerHTML = a.s + b.s;
        read.textContent = `${d}°: smooth edge ${a.st ? 'stalls' : 'holds'} · tubercled edge ${b.st ? 'stalls' : 'holds'}.`;
      };
      inp.addEventListener('input', () => draw(+inp.value)); draw(+inp.value);
    },
  }),
  uses: () => {
    const items = [
      ['Wind turbines', 'Bumpy blades keep turning in gusty wind and give up power gradually instead of stalling all at once.',
        '<line x1="40" y1="44" x2="40" y2="94" class="ln"/><g class="rf-rot">' + [0, 120, 240].map((r) => `<path d="M40 40 q4 -14 0 -34 q-6 4 -3 10 q-4 6 0 12 q-4 6 3 12" class="bg ln" transform="rotate(${r} 40 40)"/>`).join('') + '<circle cx="40" cy="40" r="4" class="solid"/></g>'],
      ['Cooling fans', 'The same airflow with less noise, because the flow stays attached to each blade.',
        '<circle cx="40" cy="44" r="32" class="ln" fill="none"/><g class="rf-rot" style="transform-origin:40px 44px">' + [0, 72, 144, 216, 288].map((r) => `<path d="M40 44 q14 -8 10 -24 q-10 2 -10 24" class="bg ln" transform="rotate(${r} 40 44)"/>`).join('') + '<circle cx="40" cy="44" r="5" class="solid"/></g>'],
      ['Surf fins', 'A fin that holds a turn at steeper angles without the board suddenly sliding out.',
        '<path d="M10 90 Q40 60 52 10 Q62 50 76 90Z" class="bg ln"/>' + [[20, 80], [28, 68], [35, 56], [41, 44], [46, 32], [50, 20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" class="solid rf-pulse"/>`).join('') + '<line x1="4" y1="90" x2="80" y2="90" class="ln"/>'],
    ];
    return {
      html: `<div class="rf-steps rf-uses">${items.map(([t, , b], i) => `<button type="button" class="rf-step" data-i="${i}" aria-pressed="${i === 0}"><svg viewBox="0 0 80 96" aria-hidden="true">${b}</svg><span>${t}</span></button>`).join('')}</div><p class="rf-read" aria-live="polite"></p>`,
      init(el) {
        const read = el.querySelector('.rf-read'), bs = [...el.querySelectorAll('.rf-step')];
        const set = (i) => { bs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); read.textContent = `${items[i][0]}: ${items[i][1]}`; };
        bs.forEach((b) => { b.addEventListener('click', () => set(+b.dataset.i)); b.addEventListener('mouseenter', () => set(+b.dataset.i)); });
        set(0);
      },
    };
  },

  // ---------- CONCEAL
  interfere: () => ({
    html: `${svgBox('rf-in-t')}<p id="rf-in-t" class="sr-only">Two reflected light waves and their sum for a chosen wavelength.</p>${range('Wavelength (nm)', 380, 750, 450)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const wave = (y, amp, lam, ph) => { let d = ''; for (let x = 0; x <= 260; x += 3) d += `${x ? 'L' : 'M'}${f1(20 + x)} ${f1(y - amp * Math.sin((2 * Math.PI * x) / lam + ph))}`; return d; };
      const draw = (w) => {
        const N = 6, dl = (2 * Math.PI * 450) / w, Amp = Math.abs(Math.sin((N * dl) / 2) / (N * Math.sin(dl / 2))) || 1;
        const lam = (w / 450) * 52;
        let s = `<path d="${wave(42, 12, lam, 0)}" class="ln" fill="none"/><path d="${wave(84, 12, lam, dl)}" class="ln" fill="none"/>`;
        s += `<text x="292" y="70" class="rf-t">=</text><line x1="20" y1="112" x2="280" y2="112" class="ln dash"/>`;
        s += `<path d="${wave(168, 6 + 30 * Amp, lam, dl / 2)}" class="ln thick" fill="none"/>`;
        const name = w < 450 ? 'violet' : w < 495 ? 'blue' : w < 570 ? 'green' : w < 590 ? 'yellow' : w < 620 ? 'orange' : 'red';
        const word = name[0].toUpperCase() + name.slice(1);
        s += `<text x="330" y="112" class="rf-t rf-big">${word}</text><text x="330" y="140" class="rf-t">${Amp > 0.7 ? 'adds up' : Amp < 0.3 ? 'cancels' : 'partly cancels'}</text>`;
        svg.innerHTML = s;
        read.textContent = `${w} nm (${name}): the reflections ${Amp > 0.7 ? 'line up and add up: this is the color you see' : Amp < 0.3 ? 'cancel each other out' : 'partly cancel'}.`;
      };
      inp.addEventListener('input', () => draw(+inp.value)); draw(+inp.value);
    },
  }),
  responsive: () => ({
    html: `${svgBox('rf-rc-t')}<p id="rf-rc-t" class="sr-only">Ridge trees with air or vapor in the gaps.</p>${pills(['Air in the gaps', 'Vapor in the gaps'])}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), read = el.querySelector('.rf-read');
      const draw = (vapor) => {
        let s = vapor ? '<rect x="30" y="20" width="230" height="180" fill="url(#rf-fine)"/>' : '';
        [70, 145, 220].forEach((x) => { s += `<line x1="${x}" y1="200" x2="${x}" y2="24" class="ln" style="stroke-width:7px"/>`; [50, 85, 120, 155].forEach((y) => { s += `<path d="M${x} ${y + 12} L${x - 22} ${y}" class="ln" style="stroke-width:7px"/><path d="M${x} ${y + 26} L${x + 22} ${y + 14}" class="ln" style="stroke-width:7px"/>`; }); });
        s += '<line x1="20" y1="202" x2="270" y2="202" class="ln"/>';
        s += `<text x="320" y="118" class="rf-t rf-big">${vapor ? 'Green' : 'Blue'}</text>`;
        svg.innerHTML = s;
        read.textContent = vapor ? 'Vapor fills the gaps and changes their optical spacing: the wing shifts to green.' : 'Air in the gaps: the spacing reflects blue.';
      };
      bindPills(el, (i) => draw(i === 1)); draw(false);
    },
  }),

  // ---------- GROW
  frond: () => ({
    html: `${svgBox('rf-fr-t')}<p id="rf-fr-t" class="sr-only">A fern frond unrolling from base to tip.</p>${range('Unroll', 0, 100, 40)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const draw = (t) => {
        const N = 60, L = 200, ds = L / N, K = 4.4 * Math.PI * 3.6;
        let x = 230, y = 214, a = -Math.PI / 2, d = `M${x} ${y}`, leaves = '';
        for (let i = 1; i <= N; i++) {
          const s = i / N, k = K * Math.pow(s, 2.6) * smooth(t - 0.1, t + 0.12, s) / N;
          a += k; x += ds * Math.cos(a); y += ds * Math.sin(a); d += ` L${f1(x)} ${f1(y)}`;
          if (i % 4 === 0 && s < 0.92) {
            const ll = 34 * (1 - s) * (0.25 + 0.75 * (1 - smooth(t - 0.1, t + 0.12, s)));
            [1, -1].forEach((sg) => { const b = a + sg * 2.2; leaves += line([x, y], [x + ll * Math.cos(b), y + ll * Math.sin(b)], 'ln'); });
          }
        }
        svg.innerHTML = `<line x1="140" y1="216" x2="320" y2="216" class="ln"/><path d="${d}" class="ln thick" fill="none"/>${leaves}`;
        read.textContent = t < 0.15 ? 'Coiled: the fragile tip is wrapped safely inside.' : t < 0.85 ? 'Unfurling: the frond opens from the base upward, tip last.' : 'Open frond: fully unrolled, with no hinge anywhere.';
      };
      inp.addEventListener('input', () => draw(+inp.value / 100)); draw(+inp.value / 100);
    },
  }),
  hinge: () => ({
    html: `${svgBox('rf-hi-t')}<p id="rf-hi-t" class="sr-only">A hinge and a fern curve bending by the same amount.</p>${range('Bend', 0, 100, 60)}<p class="rf-read" aria-live="polite"></p>`,
    init(el) {
      const svg = el.querySelector('svg'), inp = el.querySelector('input'), read = el.querySelector('.rf-read');
      const draw = (t) => {
        const pin = [140, 150], a = (-110 * t * Math.PI) / 180, end = [pin[0] + 90 * Math.cos(a), pin[1] + 90 * Math.sin(a)];
        let s = line([30, 150], pin, 'ln thick') + line(pin, end, 'ln thick');
        s += `<circle cx="${pin[0]}" cy="${pin[1]}" r="${f1(6 + 18 * t)}" class="solid" opacity=".35"/><circle cx="${pin[0]}" cy="${pin[1]}" r="5" class="bg ln"/>`;
        s += `<text x="30" y="212" class="rf-t">Hinge: stress at one pin</text>`;
        let x = 270, y = 150, ang = 0, d = `M${x} ${y}`, dots = '';
        for (let i = 1; i <= 40; i++) { ang -= t * 0.058; x += 4 * Math.cos(ang); y += 4 * Math.sin(ang); d += ` L${f1(x)} ${f1(y)}`; if (i % 5 === 0) dots += dot([x, y], f1(1.5 + 2.2 * t)); }
        s += `<path d="${d}" class="ln thick" fill="none"/>${dots}<text x="262" y="212" class="rf-t">Fern curve: stress spread</text>`;
        svg.innerHTML = s;
        read.textContent = t < 0.05 ? 'Drag to bend both.' : `Bent by the same amount: the hinge piles all the stress onto one pin, while the curve spreads it evenly along its length.`;
      };
      inp.addEventListener('input', () => draw(+inp.value / 100)); draw(+inp.value / 100);
    },
  }),
};

/* ------------------------------------------------------------------ content (from the book's final pages) */
const R = {
  attach: {
    summary: 'Engineers at UMass Amherst and DARPA copied the toe’s mechanics, not its hairs: a stiff fabric for the tendon and soft rubber for the skin, layered in the same order, from load to surface.',
    head: ['Gecko', 'Geckskin'], rows: [['Body weight', 'Tether'], ['Tendon', 'Stiff fabric'], ['Skin', 'Rubber pad'], ['Setae', 'Draped contact']], rowPart: [1, 2, 3, 3],
    parts: [['Tether', 'Carries the load into the middle of the pad.'], ['Stiff fabric', 'Kevlar or carbon fibre. Spreads the weight evenly.'], ['Soft rubber pad', 'Drapes over the surface for close contact.'], ['Smooth surface', 'Glass, metal, painted walls.']],
    caption: 'Exploded view of a Geckskin pad. Under load, the layers press flat.',
    draw: drawAttach, control: { type: 'range', label: 'Apply load', value: 0 },
    small: [['Four scales of grip', 'The gecko’s grip, nested in four sizes.', 'scales'], ['Directional grip', 'Drag to grip; past 30 degrees, let go.', 'grip']],
  },
  protect: {
    summary: 'Engineers copied the pangolin’s geometry, not its keratin: small rigid scales for hardness, a flexible backing for movement, and each scale fixed at one end so the rows can slide.',
    head: ['Pangolin', 'Scale armor'], rows: [['Keratin scales', 'Rigid plates'], ['Scale roots', 'Rivets or stitches'], ['Skin', 'Flexible backing'], ['Overlapping rows', 'Imbricated grid']], rowPart: [1, 2, 3, 1],
    parts: [['Overlapping scales', 'Aluminium, titanium, polycarbonate or ceramic. They take the impact.'], ['Fixed at one end', 'Riveted, sewn or bonded at the root, so the scales can slide.'], ['Flexible backing', 'Kevlar mesh, neoprene or silicone. Lets the body move.'], ['Body', 'Soft and fully covered underneath.']],
    caption: 'Exploded view of synthetic scale armor. Each scale is fixed at one end only.',
    draw: drawProtect, control: { type: 'range', label: 'Assemble', value: 0 },
    small: [['The overlapping grid', 'Each scale covers more than half of the next.', 'overlap'], ['Distributing the force', 'A bite is spread across many scales.', 'force']],
  },
  regulate: {
    swap: true,
    summary: 'Engineers copied the lotus leaf’s geometry, not its chemistry: tiny bumps capped with wax crystals hold water up on a cushion of air, so it beads, rolls and carries dirt away.',
    head: ['Lotus leaf', 'Coating'], rows: [['Papillae', 'Micro-bumps'], ['Wax crystals', 'Nano-texture'], ['Trapped air', 'Air cushion'], ['Leaf surface', 'Paint, glass, fabric']], rowPart: [3, 3, 2, 4],
    parts: [['Water droplet', 'Pulled into a near-perfect sphere by its own surface tension.'], ['Trapped air', 'Fills the gaps between bumps: up to 99 in every 100 parts of the contact.'], ['Bumps and wax', 'Papillae 10 to 20 microns across, capped with wax crystals.'], ['Base surface', 'Leaf, paint, solar glass or fabric.']],
    caption: 'Exploded view of a lotus-effect surface. Water rests on air, not on the surface.',
    draw: drawRegulate, control: { type: 'range', label: 'Lower the drop', value: 0 },
    small: [['The contact angle', 'The rounder the drop, the less it touches.', 'contact'], ['Self-cleaning', 'A rolling drop picks up dirt as it goes.', 'clean']],
  },
  move: {
    summary: 'Engineers copied the humpback’s flipper edge, not its size: a row of bumps along the front of a blade spins the flow into vortices that keep it attached, so the blade holds on at steeper angles.',
    head: ['Humpback', 'Blade'], rows: [['Pectoral flipper', 'Turbine blade, fan, fin'], ['Tubercles', 'Leading-edge bumps'], ['Valleys', 'Scallops'], ['Vortices', 'Attached flow']], rowPart: [4, 1, 2, 3],
    parts: [['Tubercles', 'Bumps along the leading edge, largest near the root.'], ['Valleys', 'Water speeds up as it is squeezed between the bumps.'], ['Vortices', 'Spinning tubes of water roll over the surface.'], ['Attached flow', 'The flow hugs the blade long after a smooth edge would stall.']],
    caption: 'Tubercled blade, seen from above. The bumps spin the flow into vortices.',
    draw: drawMove, control: { type: 'toggle', options: ['Tubercled edge', 'Smooth edge'], values: [1, 0] },
    small: [['Stall delay', 'The bumps hold the flow on at steeper angles.', 'stall'], ['Where it is used', 'Less noise, no sudden stall.', 'uses']],
  },
  conceal: {
    summary: 'Engineers copied the Morpho wing’s geometry, not a pigment: layered ridges bounce light so only blue survives, a color that never fades and needs no dye or power.',
    head: ['Morpho wing', 'Structural color'], rows: [['Wing scales', 'Paint flakes, fibres'], ['Ridge trees', 'Layered films'], ['Air gaps', 'Tuned spacing'], ['Reflected blue', 'Fadeless color']], rowPart: [4, 2, 3, 1],
    parts: [['Light in, blue out', 'White sunlight enters; only blue is sent back.'], ['Ridge trees', 'Branches of clear chitin, nanometres apart.'], ['Air gaps', 'The spacing between branches decides the color.'], ['Wing', 'Covered in thousands of overlapping scales.']],
    caption: 'Exploded view of a single wing scale. Color from shape, not from dye.',
    draw: drawConceal, control: { type: 'range', label: 'Assemble', value: 0 },
    small: [['Interference', 'Reflections meet: only blue lines up.', 'interfere'], ['Responsive color', 'Fill the gaps and the color shifts.', 'responsive']],
  },
  grow: {
    summary: 'Engineers copied the fern’s coil, not its cells: a boom or sheet rolled tight onto a spool unrolls on its own stored energy, with no hinges to jam, rust or break.',
    head: ['Fern', 'Deployable'], rows: [['Fiddlehead', 'Spool-packed boom'], ['Uneven growth', 'Pre-curved strip'], ['Water pressure', 'Stored strain energy'], ['Open frond', 'Boom, sail, stent']], rowPart: [3, 2, 4, 1],
    parts: [['Rigid boom', 'Snaps into a long, stiff tube once it is free.'], ['Curling strip', 'Pre-curved, so it rolls itself closed as it leaves the spool.'], ['Spool', 'The boom is stored flat and rolled tight.'], ['Satellite', 'No motors or hinges: stored strain energy does the work.']],
    caption: 'A STEM boom unrolling from a satellite, like a fiddlehead opening.',
    draw: drawGrow, control: { type: 'range', label: 'Deploy the boom', value: 0.65 },
    small: [['Circinate vernation', 'The frond unrolls from base to tip.', 'frond'], ['No hinges', 'Nothing to jam, rust or break.', 'hinge']],
  },
};

/* ------------------------------------------------------------------ render + wire up */
const LY = [58, 188, 318, 448];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function reflectionHTML(book) {
  const c = R[book.key];
  if (!c) return '';
  const bg = c.swap ? book.colorB : book.colorA, fg = c.swap ? book.colorA : book.colorB;
  const ctl = c.control.type === 'range'
    ? range(c.control.label, 0, 100, Math.round(c.control.value * 100))
    : pills(c.control.options, 0);
  return `
<section class="reflection rf" id="reflection" aria-labelledby="rf-h" style="--rbg:${bg};--rfg:${fg}">
  ${DEFS}
  <h2 class="rf-title" id="rf-h">Reflection <span class="rf-dot" aria-hidden="true"></span></h2>
  <div class="rf-grid">
    <div class="rf-right">
      <p class="rf-sum">${esc(c.summary)}</p>
      <table class="rf-table">
        <thead><tr><th scope="col">${esc(c.head[0])}</th><th scope="col">${esc(c.head[1])}</th></tr></thead>
        <tbody>${c.rows.map((r, i) => `<tr tabindex="0" data-part="${c.rowPart[i]}"><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody>
      </table>
      <div class="rf-tabs" role="tablist" aria-label="More diagrams">${c.small.map(([t], i) => `<button type="button" class="pill rf-tab" role="tab" id="rf-tab-${i}" aria-controls="rf-panel-${i}" aria-selected="${i === 0}">${esc(t)}</button>`).join('')}</div>
      ${c.small.map(([t, sub, k], i) => `<figure class="rf-s" data-small="${k}" role="tabpanel" id="rf-panel-${i}" aria-labelledby="rf-tab-${i}"${i ? ' hidden' : ''}><p class="rf-sub">${esc(sub)}</p><div class="rf-s-body">${SMALL[k]().html}</div></figure>`).join('')}
    </div>
    <div class="rf-left">
      <div class="rf-ctl">${ctl}</div>
      <div class="rf-figwrap"><div class="rf-fig">
        <svg class="rf-svg" viewBox="0 40 1000 540" role="img" aria-label="${esc(c.caption)}"></svg>
        <p class="rf-cap">${esc(c.caption)}</p>
        <ol class="rf-labs">${c.parts.map(([t, d], i) => `<li style="top:${f1(((LY[i] - 40) / 540) * 100)}%"><button type="button" class="rf-lab" data-part="${i + 1}"><strong>${i + 1} ${esc(t)}</strong><span>${esc(d)}</span></button></li>`).join('')}</ol>
      </div></div>
    </div>
  </div>
</section>`;
}

export function initReflection(root, book) {
  const c = R[book.key];
  if (!root || !c) return;
  // small explainers
  root.querySelectorAll('.rf-s').forEach((fig) => {
    const s = SMALL[fig.dataset.small]();
    s.init(fig.querySelector('.rf-s-body'));
  });
  // tabs for the two small diagrams
  const tabs = [...root.querySelectorAll('.rf-tab')], panels = [...root.querySelectorAll('.rf-s')];
  tabs.forEach((t, i) => t.addEventListener('click', () => {
    tabs.forEach((x, k) => x.setAttribute('aria-selected', String(k === i)));
    panels.forEach((p, k) => { p.hidden = k !== i; });
  }));
  // main diagram
  const fig = root.querySelector('.rf-fig'), svg = root.querySelector('.rf-svg');
  let value = c.control.type === 'range' ? c.control.value : c.control.values[0];
  let active = 0, pinned = 0;
  const paint = () => {
    const { svg: body, anchors } = c.draw(value);
    const leads = anchors.map((p, i) => `<g data-part="${i + 1}" class="rf-lead">${line(p, [652, LY[i] + 16], 'ln thin')}${dot(p, 3.4)}</g>`).join('');
    svg.innerHTML = body + leads;
    mark();
  };
  const mark = () => {
    const n = active || pinned;
    root.classList.toggle('has-active', !!n);
    root.querySelectorAll('.rf-left [data-part], .rf-table [data-part]').forEach((el) => el.classList.toggle('is-on', +el.dataset.part === n));
  };
  const hover = (n) => { active = n; mark(); };
  // labels and table rows
  root.querySelectorAll('.rf-lab, .rf-table tr[data-part]').forEach((el) => {
    const n = +el.dataset.part;
    el.addEventListener('mouseenter', () => hover(n));
    el.addEventListener('mouseleave', () => hover(0));
    el.addEventListener('focus', () => hover(n));
    el.addEventListener('blur', () => hover(0));
    el.addEventListener('click', () => { pinned = pinned === n ? 0 : n; mark(); });
  });
  // parts in the drawing
  svg.addEventListener('pointerover', (e) => { const p = e.target.closest('[data-part]'); hover(p ? +p.dataset.part : 0); });
  svg.addEventListener('pointerleave', () => hover(0));
  svg.addEventListener('click', (e) => { const p = e.target.closest('[data-part]'); const n = p ? +p.dataset.part : 0; pinned = pinned === n ? 0 : n; mark(); });
  // control
  const ctl = root.querySelector('.rf-ctl');
  const inp = ctl.querySelector('input');
  if (inp) inp.addEventListener('input', () => { value = +inp.value / 100; paint(); });
  else bindPills(ctl, (i) => { value = c.control.values[i]; paint(); });
  paint();
}
