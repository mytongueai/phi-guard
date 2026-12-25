// A tiny pixel canvas that writes SVG. One unit is one pixel; neighbors of one color become one path.
import { createRequire } from 'node:module';
const { letters, COLORS, KIND_COLOR, TOOTH, TOOTH_COLOR } = createRequire(import.meta.url)('../pixels.js');
export { COLORS, KIND_COLOR };
const TOKEN = /\[\[(Patient|phone|ssn|date|id|text)-\d+(?:\.\d+)?\]\]/g;

export class Layer {
  constructor() { this.paths = []; }
  rect(x, y, w, h, c) { const k = COLORS[c] || c, d = `M${x} ${y}h${w}v${h}h-${w}z`, last = this.paths[this.paths.length - 1]; if (last && last[0] === k) last[1] += d; else this.paths.push([k, d]); return this; }
  text(s, x, y, c, k = 1) { letters(s, (px, py) => this.rect(x + px * k, y + py * k, k, k, c)); return this; }
  sprite(rows, colors, x, y, k = 1) { rows.forEach((row, py) => { for (let px = 0; px < row.length; ) { let n = 1; while (row[px + n] === row[px]) n++; if (colors[row[px]]) this.rect(x + px * k, y + py * k, n * k, k, colors[row[px]]); px += n; } }); return this; }
  tooth(x, y, k = 1) { return this.sprite(TOOTH, TOOTH_COLOR, x, y, k); }
  // A box with its corners knocked off, the way old screens drew them.
  box(x, y, w, h, c, edge) { if (edge) this.box(x, y, w, h, edge); const i = edge ? 1 : 0; return this.rect(x + i + 1, y + i, w - 2 * i - 2, h - 2 * i, c).rect(x + i, y + i + 1, 1, h - 2 * i - 2, c).rect(x + w - i - 1, y + i + 1, 1, h - 2 * i - 2, c); }
  svg() { return this.paths.map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join(''); }
}
// Breaks a line into words, keeping each stand-in whole, and says where each piece stands.
export function layout(text, width) {
  const out = []; let x = 0, y = 0;
  for (const w of text.split(' ')) { if (x && x + w.length > width) { x = 0; y++; } let at = 0; for (const t of w.matchAll(TOKEN)) { if (t.index > at) out.push({ s: w.slice(at, t.index), x: x + at, y }); out.push({ s: t[0], kind: t[1], x: x + t.index, y }); at = t.index + t[0].length; } if (at < w.length) out.push({ s: w.slice(at), x: x + at, y }); x += w.length + 1; }
  return { parts: out, lines: y + 1 };
}
// Where every character of a line stands once it is wrapped.
export function places(text, width) { const out = []; let x = 0, y = 0; for (const w of text.split(' ')) { if (x && x + w.length > width) { x = 0; y++; } for (let i = 0; i < w.length; i++) out.push([x + i, y]); out.push(null); x += w.length + 1; } return out; }
export const chip = (layer, s, kind, x, y) => layer.box(x - 1, y - 2, s.length * 6 + 1, 11, KIND_COLOR[kind]).text(s, x, y, 'ink');
export function say(layer, text, x, y, width, c = 'bone', step = 13) { const l = layout(text, width); for (const p of l.parts) p.kind ? chip(layer, p.s, p.kind, x + p.x * 6, y + p.y * step) : layer.text(p.s, x + p.x * 6, y + p.y * step, c); return l.lines * step; }
export const page = (w, h, title, body, css = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 3}" height="${h * 3}" shape-rendering="crispEdges" role="img" aria-label="${title}"><title>${title}</title>${css ? `<style>${css}</style>` : ''}${body}</svg>\n`;
export { letters };
