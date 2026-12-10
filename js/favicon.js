// The Adapted symbol as a favicon: a rounded square tile in one colour with the symbol on it
// in another, so it reads on light and dark browser tabs alike.
// fg: the symbol's colour; bg: the tile's colour.

const R = 40;
const pts = [0, 60, 120, 180, 240, 300].map((a) => {
  const t = (a * Math.PI) / 180;
  return [+(R * Math.sin(t)).toFixed(2), +(-R * Math.cos(t)).toFixed(2)];
});

export function faviconSVG(fg, bg) {
  const spokes = pts.map(([x, y]) => `<line x2="${x}" y2="${y}"/>`).join('');
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="16"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-64 -64 128 128"><rect x="-64" y="-64" width="128" height="128" rx="26" fill="${bg}"/><g transform="scale(.78)" fill="${fg}"><g stroke="${fg}" stroke-width="8">${spokes}</g>${dots}<circle r="18"/></g></svg>`;
}

export function setFavicon(fg, bg) {
  let link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (!link) {
    link = Object.assign(document.createElement('link'), { rel: 'icon', type: 'image/svg+xml' });
    document.head.prepend(link);
  }
  link.href = `data:image/svg+xml,${encodeURIComponent(faviconSVG(fg, bg))}`;
}
