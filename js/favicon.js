// The Adapted symbol as a favicon, in a page's own colour.
// colour: the symbol in a light browser tab; dark: the symbol when the browser is in dark mode.

const R = 40;
const pts = [0, 60, 120, 180, 240, 300].map((a) => {
  const t = (a * Math.PI) / 180;
  return [+(R * Math.sin(t)).toFixed(2), +(-R * Math.cos(t)).toFixed(2)];
});

export function faviconSVG(colour, dark = colour) {
  const spokes = pts.map(([x, y]) => `<line x2="${x}" y2="${y}"/>`).join('');
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="16"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-57 -57 114 114"><style>.m{fill:${colour}}.m line{stroke:${colour};stroke-width:8}@media (prefers-color-scheme:dark){.m{fill:${dark}}.m line{stroke:${dark}}}</style><g class="m">${spokes}${dots}<circle r="18"/></g></svg>`;
}

export function setFavicon(colour, dark = colour) {
  let link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (!link) {
    link = Object.assign(document.createElement('link'), { rel: 'icon', type: 'image/svg+xml' });
    document.head.prepend(link);
  }
  link.href = `data:image/svg+xml,${encodeURIComponent(faviconSVG(colour, dark))}`;
}
