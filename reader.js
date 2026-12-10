// ADAPTED — interactive reader for a single issue.
import { BOOKS } from './js/books-data.js';
import { renderFooter } from './js/footer.js?v=20261210b';
import { reflectionHTML, initReflection } from './js/reflection.js?v=20261209c';
import { playTitle } from './js/play.js?v=20261210b';
import { setFavicon } from './js/favicon.js?v=20261210b';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const params = new URLSearchParams(location.search);
// issues whose two colours are shown the other way round on their pages
const INVERT = ['conceal'];
const flip = (b) => (INVERT.includes(b.key) ? { ...b, colorA: b.colorB, colorB: b.colorA } : b);
const found = BOOKS.find((b) => b.key === params.get('issue')) || BOOKS[0];
const book = flip(found);
const idx = BOOKS.indexOf(found);
const next = flip(BOOKS[(idx + 1) % BOOKS.length]);

/* ---------------------------------------------------------------- theme */
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const root = document.documentElement.style;
document.body.dataset.issue = book.key;   // lets the styles tune a single issue (e.g. Attach's title spacing)
root.setProperty('--a', book.colorA);
root.setProperty('--b', book.colorB);
root.setProperty('--accent', lum(book.colorA) < lum(book.colorB) ? book.colorA : book.colorB);
document.title = `${book.name} | Adapted, Issue ${book.issue}`;

const START_PAGES = [9, 19, 29, 39, 49];
// the Reflection sits in the middle of the issue, after this many chapters (03 Adaptation)
const REFL_AFTER = 3;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------------------------------------------------------------- build */
const main = $('#book');
let html = '';

// Cover
html += `
<section class="cover" id="cover" aria-label="Cover">
  <div class="cover-text">
    <div class="cover-title">
      <h1 aria-label="${esc(book.name)}">${[...book.name].map((c) => `<span aria-hidden="true">${esc(c)}</span>`).join('')}</h1>
      <p class="cover-sub">${esc(book.subtitle)}</p>
    </div>
  </div>
</section>`;

// Nature concept: organism + adaptation, set like the book's page ("Fern Fronds ●  /  Coil and Deploy")
html += `
<section class="concept" aria-label="The adaptation">
  <p class="cp-line"><span class="cp-end">${esc(book.organism)}<span class="cp-dot" aria-hidden="true"></span></span><br />${esc(book.tagline)}</p>
</section>`;

// Chapters
let factCount = 0;
const allNotes = [];
book.sections.forEach((sec, si) => {
  const notes = Object.fromEntries((sec.notes || []).map((n) => [n.n, n.text]));
  (sec.notes || []).forEach((n) => allNotes.push(n));
  html += `<section class="chapter" id="ch-${si + 1}" data-title="${esc(sec.title)}" data-start="${START_PAGES[si] || 0}" aria-labelledby="ch-h-${si + 1}">
    <div class="divider">
      <div class="d-card"><span class="num" aria-hidden="true">${sec.num}</span><h2 id="ch-h-${si + 1}">${esc(sec.title)}</h2></div>
    </div>
    <div class="ch-body">`;
  const blocks = sec.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t === 'h') {
      // keep the dot glued to the last word so it always sits on the title's last line
      const words = String(b.text).trim().split(/\s+/), last = words.pop();
      html += `<h3 class="sub" id="s-${si + 1}-${i}">${words.length ? esc(words.join(' ')) + ' ' : ''}<span class="sub-end">${esc(last)}<span class="dot" aria-hidden="true"></span></span></h3>`;
    } else if (b.t === 'p') {
      const refs = [];
      const body = b.html.replace(/<sup>(\d+)<\/sup>/g, (_, n) => { refs.push(+n); return `<button type="button" class="fn-ref" data-n="${n}" aria-expanded="false" aria-controls="sn-${n}" aria-label="Footnote ${n}">${n}</button>`; });
      if (refs.length) {
        html += `<div class="para-row"><p>${body}</p><div class="notes">${refs.map((n) => `<aside class="sidenote" id="sn-${n}"><span class="sn-n">${n}</span><span class="sn-t">${esc(notes[n] || '')}</span></aside>`).join('')}</div></div>`;
      } else html += `<p>${body}</p>`;
    } else if (b.t === 'fact') {
      factCount++;
      const words = esc(b.text);
      html += `<aside class="fact" aria-label="Did you know?"><blockquote>${words}</blockquote></aside>`;
    } else if (b.t === 'img' && b.full) {
      // full-bleed photo spreads are not shown on the site
    } else if (b.t === 'img') {
      const all = [b.src, ...(b.extra || [])];
      const cap = b.cap ? esc(b.cap) : '';
      html += `<figure class="fig"><div class="fig-media ${all.length > 1 ? 'pair' : ''}">${all.map((s) => `<img src="${s}" alt="${cap || 'Photograph from ' + esc(book.name)}" loading="lazy" data-cap="${cap}">`).join('')}</div>${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
    } else if (b.t === 'cap') {
      html += `<p class="cap">${esc(b.text)}</p>`;
    }
  }
  html += `</div></section>`;
  // Reflection: the book's final-page diagrams, interactive (js/reflection.js)
  if (si + 1 === REFL_AFTER) html += reflectionHTML(book);
});


// References
html += `
<section class="refs" aria-labelledby="refs-h">
  <h2 id="refs-h">References</h2>
  <ol>${allNotes.map((n) => `<li id="ref-${n.n}"><span class="rn">${n.n}</span><span>${esc(n.text)}</span></li>`).join('')}</ol>
</section>`;

// Next issue
html += `
<a class="next" href="read.html?issue=${next.key}" style="--na:${next.colorA};--nb:${next.colorB}">
  <div class="nx-a"><strong>${esc(next.name)}</strong></div>
  <div class="nx-b"><span class="nx-go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg></span><p class="nx-line"><span class="nx-end">${esc(next.organism)}<span class="nx-dot" aria-hidden="true"></span></span><br />${esc(next.tagline)}</p></div>
</a>
<footer class="site-foot"></footer>`;

main.innerHTML = html;
initReflection($('#reflection'), book);
playTitle($('#cover'), book.key);   // the cover title behaves like this issue's organism
renderFooter($('.site-foot'), { bg: book.colorA, fg: book.colorB });   // this issue's colours
{  // header symbol in this issue's darker colour (it sits on the white header)
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
  const [dark, light] = lum(book.colorA) < lum(book.colorB) ? [book.colorA, book.colorB] : [book.colorB, book.colorA];
  $('.site-logo').style.setProperty('--lbg', dark);
  setFavicon(dark, light);   // tab icon: the symbol in the darker colour on a tile of the lighter one
}

// chapter nav (the Reflection has no tab of its own)
$('.r-chapters').innerHTML = book.sections.map((s, i) => `<a href="#ch-${i + 1}" data-i="${i}"><span>${s.num}</span>${esc(s.title)}</a>`).join('');

/* ---------------------------------------------------------------- footnotes */
main.addEventListener('click', (e) => {
  const ref = e.target.closest('.fn-ref');
  if (!ref) return;
  const sn = document.getElementById('sn-' + ref.dataset.n);
  if (!sn) return;
  const narrow = window.matchMedia('(max-width: 980px)').matches;
  if (narrow) {
    const open = !sn.classList.contains('open');
    sn.classList.toggle('open', open);
    ref.setAttribute('aria-expanded', String(open));
  } else {
    sn.classList.add('flash');
    ref.setAttribute('aria-expanded', 'true');
    setTimeout(() => { sn.classList.remove('flash'); ref.setAttribute('aria-expanded', 'false'); }, 1600);
  }
});
main.addEventListener('mouseover', (e) => { const r = e.target.closest('.fn-ref'); if (r) document.getElementById('sn-' + r.dataset.n)?.classList.add('flash'); });
main.addEventListener('mouseout', (e) => { const r = e.target.closest('.fn-ref'); if (r && r.getAttribute('aria-expanded') !== 'true') document.getElementById('sn-' + r.dataset.n)?.classList.remove('flash'); });


/* ---------------------------------------------------------------- lightbox */
const lb = $('.lightbox');
let lastFocus = null;
main.addEventListener('click', (e) => {
  const img = e.target.closest('.fig img');
  if (!img) return;
  lastFocus = document.activeElement;
  $('img', lb).src = img.src; $('img', lb).alt = img.alt;
  $('p', lb).textContent = img.dataset.cap || '';
  lb.classList.add('open');
  $('button', lb).focus();
});
const closeLb = () => { lb.classList.remove('open'); lastFocus?.focus?.(); };
lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('button')) closeLb(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lb.classList.contains('open')) closeLb(); });

/* ---------------------------------------------------------------- nav state */
const chapters = $$('.chapter');
const navLinks = $$('.r-chapters a');
const progress = $('.r-progress');
// section cards slide up like a layer: each chapter sits above what came before it, and the
// page before it is held in place (its bottom pinned to the bottom of the screen) while the card covers it
[...$('#book').children].forEach((el, i) => { el.style.zIndex = i + 1; });
const stops = $$('.chapter, #reflection');   // chapters + Reflection, in page order
const layers = stops.map((ch) => ({ ch, prev: ch.previousElementSibling }));
function layerTick(y, vh) {
  for (const { ch, prev } of layers) {
    const top = ch.offsetTop - y;                      // where the card's top edge is on screen
    const hold = Math.min(vh, Math.max(0, vh - top));  // how far to hold the previous page back
    if (prev) prev.style.transform = hold ? `translate3d(0, ${hold}px, 0)` : '';
  }
}
function onScroll() {
  const y = window.scrollY, vh = window.innerHeight;
  if (!reduceMotion) layerTick(y, vh);
  const max = document.documentElement.scrollHeight - vh;
  progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  // which chapter
  let cur = null;
  stops.forEach((c) => { if (c.offsetTop - vh * 0.4 <= y) cur = c; });
  const key = cur ? (cur.id === 'reflection' ? String(REFL_AFTER - 1) : String(chapters.indexOf(cur))) : '';
  navLinks.forEach((a) => a.classList.toggle('on', a.dataset.i === key));
}
let ticking = false;
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { onScroll(); ticking = false; }); } }, { passive: true });
window.addEventListener('resize', onScroll);
onScroll();

// keyboard: [ and ] jump between chapters
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea')) return;
  if (e.key !== ']' && e.key !== '[') return;
  const targets = stops;
  const y = window.scrollY + 130;
  const i = targets.findIndex((t) => t.offsetTop > y + 5);
  const goto = e.key === ']' ? targets[i === -1 ? targets.length - 1 : i] : targets[Math.max(0, (i === -1 ? targets.length : i) - 2)];
  goto?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
});
