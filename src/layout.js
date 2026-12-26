export function groupWords(words) {
  const lines = [];
  const byId = new Map();
  for (const word of [...words].sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0)) {
    const b = word.bbox;
    const h = b.y1 - b.y0;
    let line = byId.get(word.lineId);
    if (word.lineId == null) line = lines.find(({ anchor, left, right }) => {
      if (anchor.lineId != null || Math.abs((anchor.angle || 0) - (word.angle || 0)) > 5) return false;
      const a = anchor.bbox, ah = a.y1 - a.y0;
      return Math.abs(a.y1 - b.y1) <= 0.38 * Math.max(h, ah) &&
        Math.min(h, ah) >= Math.max(h, ah) / 2 && Math.max(b.x0 - right, left - b.x1) <= 4 * Math.max(h, ah);
    });
    if (!line) {
      line = { anchor: word, left: b.x0, right: b.x1, words: [] };
      if (word.lineId != null) byId.set(word.lineId, line);
      lines.push(line);
    }
    line.left = Math.min(line.left, b.x0);
    line.right = Math.max(line.right, b.x1);
    line.words.push(word);
  }
  return lines.map(line => line.words.sort((a, b) => a.bbox.x0 - b.bbox.x0));
}

// Deskew for OCR only. Keep the tracing raster in its original orientation.
export function recognitionFrame(canvas, image, angle) {
  if (!angle) return { canvas, image };
  const radians = angle * Math.PI / 180;
  const c = Math.cos(radians), s = Math.sin(radians);
  const aligned = document.createElement('canvas');
  const { width, height } = image;
  aligned.width = Math.ceil(Math.abs(width * c) + Math.abs(height * s) - 1e-8);
  aligned.height = Math.ceil(Math.abs(width * s) + Math.abs(height * c) - 1e-8);
  const ctx = aligned.getContext('2d');
  ctx.translate(aligned.width / 2, aligned.height / 2);
  ctx.rotate(-radians);
  ctx.drawImage(canvas, -width / 2, -height / 2);
  const transform = {
    angle,
    toSource(x, y) {
      const u = x - aligned.width / 2, v = y - aligned.height / 2;
      return [width / 2 + c * u - s * v, height / 2 + s * u + c * v];
    },
    toFrame(x, y) {
      const u = x - width / 2, v = y - height / 2;
      return [aligned.width / 2 + c * u + s * v, aligned.height / 2 - s * u + c * v];
    }
  };
  return { canvas: aligned, image: ctx.getImageData(0, 0, aligned.width, aligned.height), transform };
}
