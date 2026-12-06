// Shared site footer: tagline, a link column and a full-width ADAPTED wordmark.
// Each page gives the footer its own colour pair; hovering (or tabbing to) a link
// switches the footer to that link's pair, and it returns to the page's pair afterwards.

const DEFAULT = { bg: '#1d1d1d', fg: '#ffffff' };
// colour pair shown while a link is hovered
const SITE = [
  { label: 'HOME', href: 'index.html', bg: '#5D1C3E', fg: '#B4F8B6' },
  { label: 'STORE', href: 'store.html', bg: '#98EDF6', fg: '#F36145' },
  { label: 'ABOUT', href: 'about.html', bg: '#F2F278', fg: '#F0579F' },
];

function apply(el, pair) {
  el.style.setProperty('--fbg', pair.bg);
  el.style.setProperty('--ffg', pair.fg);
}
function fitWordmark(el) {
  const box = el.querySelector('.sf-mark');
  const word = box?.querySelector('span');
  if (!word) return;
  word.style.fontSize = '100px';
  const w = word.getBoundingClientRect().width;
  if (w) word.style.fontSize = `${(100 * box.clientWidth) / w}px`;
}

// pagePair: { bg, fg } — the footer's colours on this page
export function renderFooter(el, pagePair = DEFAULT) {
  if (!el) return;
  const link = (l) => `<li><a href="${l.href}" data-bg="${l.bg}" data-fg="${l.fg}">${l.label}</a></li>`;
  el.innerHTML = `
    <div class="sf-top">
      <p class="sf-tag">From nature, to object.</p>
      <nav class="sf-cols" aria-label="Footer">
        <ul>${SITE.map(link).join('')}</ul>
      </nav>
    </div>
    <div class="sf-mark" aria-hidden="true"><span>ADAPTED</span></div>`;

  apply(el, pagePair);
  const reset = () => apply(el, pagePair);
  el.querySelectorAll('.sf-cols a').forEach((a) => {
    const pair = { bg: a.dataset.bg, fg: a.dataset.fg };
    a.addEventListener('mouseenter', () => apply(el, pair));
    a.addEventListener('focus', () => apply(el, pair));
    a.addEventListener('mouseleave', reset);
    a.addEventListener('blur', reset);
  });

  fitWordmark(el);
  document.fonts?.ready.then(() => fitWordmark(el));
  addEventListener('resize', () => fitWordmark(el));
}
