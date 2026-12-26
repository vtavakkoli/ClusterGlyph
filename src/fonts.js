// Family names only. No font files are uploaded, downloaded or embedded.
export const DEFAULT_FONTS = [
  'Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia',
  'Times New Roman', 'Courier New', 'DejaVu Sans', 'DejaVu Serif', 'Liberation Sans'
];

export function fontCatalog(input = '') {
  const names = input.split(',').map(name => name.trim())
    .filter(name => /^[\p{L}\p{N} ._-]{1,80}$/u.test(name));
  return names.length ? [...new Set(names)].slice(0, 24) : DEFAULT_FONTS;
}

const cols = 64, rows = 24;
let context;
function canvasContext() {
  if (!context && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = cols; canvas.height = rows;
    context = canvas.getContext('2d', { willReadFrequently: true });
  }
  return context;
}

export function defaultMeasure(text, family, size, weight) {
  const ctx = canvasContext();
  if (!ctx) return Array.from(text).length * size * 0.56;
  ctx.font = weight + ' ' + size + 'px "' + family + '"';
  return ctx.measureText(text).width;
}

// Compare normalized ink coverage, independently of the size and aspect
// ratio. Width/height is scored separately to distinguish condensed faces.
export function inkFingerprint(image, bbox, { background, foreground, transparent }) {
  const result = new Float32Array(cols * rows);
  const vector = foreground.map((v, i) => v - background[i]);
  const norm = vector.reduce((sum, v) => sum + v * v, 0);
  if (!transparent && norm < 900) return null;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const px = Math.floor(bbox.x0 + (x + 0.5) * (bbox.x1 - bbox.x0) / cols);
    const py = Math.floor(bbox.y0 + (y + 0.5) * (bbox.y1 - bbox.y0) / rows);
    const p = (py * image.width + px) * 4;
    const alpha = image.data[p + 3] / 255;
    const dot = vector.reduce((sum, v, i) => sum + v * (image.data[p + i] - background[i]), 0);
    result[y * cols + x] = transparent ? alpha : alpha * Math.min(1, Math.max(0, dot / norm));
  }
  return result;
}

export function fingerprintStyle(text, bbox, fonts, ink) {
  const ctx = canvasContext();
  if (!ctx || !ink) return null;
  const width = bbox.x1 - bbox.x0, height = bbox.y1 - bbox.y0;
  let best;
  for (const family of fonts) {
    // A missing face renders differently with two different fallbacks.
    const probe = 'Wi1m.0a';
    ctx.font = '32px "' + family + '", monospace';
    const mono = ctx.measureText(probe).width;
    ctx.font = '32px "' + family + '", serif';
    if (mono !== ctx.measureText(probe).width) continue;
    for (const weight of [400, 700]) {
      ctx.font = weight + ' 64px "' + family + '"';
      const m = ctx.measureText(text);
      const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (!(w > 0 && h > 0)) continue;
      ctx.clearRect(0, 0, cols, rows);
      ctx.save();
      ctx.scale(cols / w, rows / h);
      ctx.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
      ctx.restore();
      const rendered = ctx.getImageData(0, 0, cols, rows).data;
      let error = 0;
      for (let i = 0; i < ink.length; i++) error += (rendered[4 * i + 3] / 255 - ink[i]) ** 2;
      const score = error / ink.length + 0.18 * Math.abs(Math.log((w / h) / (width / height)));
      if (!best || score < best.score) {
        const scale = height / h;
        best = { family, weight, size: 64 * scale, score, left: m.actualBoundingBoxLeft * scale,
          ascent: m.actualBoundingBoxAscent * scale, inkWidth: w * scale };
      }
    }
  }
  return best;
}

export function recoverSpacing(word, style, measure = defaultMeasure) {
  const chars = Array.from(word.text);
  if (chars.length < 2) return { letterSpacing: 0 };
  const advance = text => measure(text, style.family, style.size, style.weight);
  const width = word.bbox.x1 - word.bbox.x0;
  const limit = style.size * 0.5;
  const letterSpacing = Math.min(limit, Math.max(-limit, (width - (style.inkWidth ?? advance(word.text))) / (chars.length - 1)));
  const symbols = word.symbols;
  if (symbols?.length !== chars.length || !symbols.every((s, i) => s.text === chars[i])) return { letterSpacing };
  // Residual per-pair adjustments after the font's natural kerning and tracking.
  const dx = [0];
  for (let i = 1; i < chars.length; i++) {
    const gap = symbols[i].bbox.x0 - symbols[i - 1].bbox.x0;
    if (!(gap > 0)) return { letterSpacing };
    const natural = advance(chars[i - 1] + chars[i]) - advance(chars[i]);
    dx.push(Math.min(limit, Math.max(-limit, gap - natural - letterSpacing)));
  }
  return { letterSpacing, dx };
}
