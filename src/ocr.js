import { loadTesseract } from './ocr-loader.js';

import { DEFAULT_FONTS, defaultMeasure, fingerprintStyle, inkFingerprint, recoverSpacing } from './fonts.js';
import { groupWords, recognitionFrame } from './layout.js';
export { fontCatalog } from './fonts.js';
export { recognitionFrame };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function boxOf(word) {
  const b = word?.bbox || word?.boundingBox || {};
  const x0 = Number(b.x0 ?? b.left ?? 0);
  const y0 = Number(b.y0 ?? b.top ?? 0);
  const x1 = Number(b.x1 ?? b.right ?? x0);
  const y1 = Number(b.y1 ?? b.bottom ?? y0);
  return { x0, y0, x1, y1 };
}

function flattenWords(data) {
  const lines = data?.lines?.length ? data.lines : (data?.blocks || [])
    .flatMap(block => block.paragraphs || []).flatMap(p => p.lines || []);
  const words = lines.flatMap((line, lineId) => (line.words || []).map(word =>
    ({ ...word, lineId, baseline: line.baseline || word.baseline })));
  return words.length ? words : data?.words || [];
}

export function normalizeOcrWords(data, minConfidence = 55) {
  return flattenWords(data)
    .map(word => {
      const text = String(word?.text || '').trim();
      const confidence = Number(word?.confidence ?? word?.conf ?? 0);
      const bbox = boxOf(word);
      const baseline = word.baseline || word.line?.baseline;
      const slope = baseline && baseline.x1 > baseline.x0 ? (baseline.y1 - baseline.y0) / (baseline.x1 - baseline.x0) : 0;
      const angle = Number(word.angle ?? (Math.atan(slope) * 180 / Math.PI)) || 0;
      const symbols = word.symbols?.map(symbol => ({ text: symbol.text, bbox: boxOf(symbol) }));
      return { text, confidence, bbox, symbols, angle, baseline, lineId: word.lineId };
    })
    .filter(word => word.text && word.confidence >= minConfidence && word.bbox.x1 - word.bbox.x0 >= 2 && word.bbox.y1 - word.bbox.y0 >= 2);
}

function rgbHex(rgb) {
  return `#${rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
}

function colorDistanceSq(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function quantKey(r, g, b) { return `${r >> 4},${g >> 4},${b >> 4}`; }
function binCenter(key) { return key.split(',').map(v => Number(v) * 16 + 7.5); }

function pixelAt(imageData, x, y) {
  const p = (y * imageData.width + x) * 4;
  return [imageData.data[p], imageData.data[p + 1], imageData.data[p + 2], imageData.data[p + 3]];
}

function dominantColor(samples) {
  if (!samples.length) return [255, 255, 255];
  const bins = new Map();
  for (const [r, g, b, a = 255] of samples) {
    if (a < 16) continue;
    const key = quantKey(r, g, b);
    bins.set(key, (bins.get(key) || 0) + 1);
  }
  let best = null, count = -1;
  for (const [key, n] of bins) {
    if (n > count) { best = key; count = n; }
  }
  return best ? binCenter(best) : [255, 255, 255];
}

export function estimateWordColors(imageData, bbox) {
  const { width, height } = imageData;
  const x0 = clamp(Math.floor(bbox.x0), 0, width - 1);
  const y0 = clamp(Math.floor(bbox.y0), 0, height - 1);
  const x1 = clamp(Math.ceil(bbox.x1), x0 + 1, width);
  const y1 = clamp(Math.ceil(bbox.y1), y0 + 1, height);
  const border = [];
  const pixels = [];

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const px = pixelAt(imageData, x, y);
      pixels.push(px);
      if (x <= x0 + 1 || x >= x1 - 2 || y <= y0 + 1 || y >= y1 - 2) border.push(px);
    }
  }

  // OCR boxes often touch the ink. Prefer the one-pixel exterior when available.
  const around = [];
  for (let x = x0; x < x1; x++) {
    if (y0 > 0) around.push(pixelAt(imageData, x, y0 - 1));
    if (y1 < height) around.push(pixelAt(imageData, x, y1));
  }
  for (let y = y0; y < y1; y++) {
    if (x0 > 0) around.push(pixelAt(imageData, x0 - 1, y));
    if (x1 < width) around.push(pixelAt(imageData, x1, y));
  }
  const samples = around.length ? around : border;
  const transparent = samples.filter(p => p[3] < 16).length > samples.length / 2;
  const background = dominantColor(samples);
  const ranked = pixels
    .filter(px => px[3] >= 16)
    .map(px => ({ px, d: colorDistanceSq(px, background) }))
    .sort((a, b) => b.d - a.d);
  const take = Math.max(1, Math.round(ranked.length * 0.28));
  // On fine lettering the background may occupy over 90% of a word box.
  const ink = ranked.slice(0, take).filter(v => v.d >= 900);
  const foreground = transparent ? dominantColor(pixels)
    : ink.length ? dominantColor(ink.map(v => v.px)) : background;
  const threshold = Math.max(900, colorDistanceSq(background, foreground) * 0.18);
  const foregroundCount = ranked.filter(v => v.d >= threshold).length;
  const inkRatio = ranked.length ? foregroundCount / ranked.length : 0;

  return {
    transparent,
    foreground,
    background,
    fill: rgbHex(foreground),
    backgroundFill: rgbHex(background),
    inkRatio
  };
}

export function fitTextStyle(text, bbox, { fonts = DEFAULT_FONTS, measureText = defaultMeasure, inkRatio = 0.18 } = {}) {
  const targetWidth = Math.max(2, bbox.x1 - bbox.x0);
  const targetHeight = Math.max(2, bbox.y1 - bbox.y0);
  const weight = inkRatio > 0.31 ? 700 : inkRatio > 0.24 ? 600 : 400;
  let best = null;

  for (const family of fonts) {
    const probe = Math.max(8, targetHeight);
    const measured = Math.max(1, measureText(text, family, probe, weight));
    const widthSize = probe * targetWidth / measured;
    const size = clamp(Math.min(widthSize, targetHeight * 1.18), targetHeight * 0.72, targetHeight * 1.24);
    const fittedWidth = measureText(text, family, size, weight);
    const widthError = Math.abs(fittedWidth - targetWidth) / targetWidth;
    const heightPenalty = Math.abs(size - targetHeight) / targetHeight * 0.15;
    const score = widthError + heightPenalty;
    if (!best || score < best.score) best = { family, size, weight, score };
  }

  return best || { family: 'Arial', size: targetHeight, weight, score: 1 };
}

export function createTextObjects(words, imageData, {
  originalWidth = imageData.width, originalHeight = imageData.height,
  source = imageData, transform, groupLines = true, measureText, fonts = DEFAULT_FONTS
} = {}) {
  const sx = originalWidth / source.width, sy = originalHeight / source.height;
  const lines = groupLines ? groupWords(words) : words.map(word => [word]);
  return lines.map((line, index) => {
    const first = line[0], tilt = first.angle || 0;
    const radians = tilt * Math.PI / 180;
    const runs = line.map(word => {
      const colors = estimateWordColors(imageData, word.bbox);
      const style = (!measureText && fingerprintStyle(word.text, word.bbox, fonts,
        inkFingerprint(imageData, word.bbox, colors))) ||
        fitTextStyle(word.text, word.bbox, { fonts, measureText, inkRatio: colors.inkRatio });
      const { letterSpacing, dx } = recoverSpacing(word, style, measureText);
      const x = word.bbox.x0 + (style.left || 0);
      const baseline = word.baseline;
      const y = Math.abs(tilt) < 80 && Number.isFinite(baseline?.y0) && Number.isFinite(baseline?.x0)
        ? baseline.y0 + (x - baseline.x0) * Math.tan(radians)
        : style.ascent ? word.bbox.y0 + style.ascent : word.bbox.y1 - Math.max(0.5, style.size * 0.06);
      return {
        text: word.text, x, y, fontFamily: style.family, fontSize: style.size * sy,
        fontWeight: style.weight, fill: colors.fill, letterSpacing: letterSpacing * sx,
        dx: dx?.map(d => d * sx)
      };
    });
    const { x, y } = runs[0];
    const [px, py] = transform ? transform.toSource(x, y) : [x, y];
    // Runs are in the line's local frame. Apply a single SVG rotation so
    // positions, spacing and the editor's angle override share one pivot.
    for (const run of runs) {
      const u = run.x - x, v = run.y - y;
      run.x = (px + u * Math.cos(radians) + v * Math.sin(radians)) * sx;
      run.y = (py - u * Math.sin(radians) + v * Math.cos(radians)) * sy;
    }
    return {
      ...runs[0], id: `text-${String(index + 1).padStart(3, '0')}`, cluster: -1, type: 'text',
      text: line.map(w => w.text).join(' '), runs: runs.length > 1 ? runs : undefined,
      rotation: (transform?.angle || 0) + tilt, opacity: 1,
      confidence: line.reduce((sum, w) => sum + w.confidence, 0) / line.length,
      sourceBounds: [Math.min(...line.map(w => w.bbox.x0)), Math.min(...line.map(w => w.bbox.y0)),
        Math.max(...line.map(w => w.bbox.x1)), Math.max(...line.map(w => w.bbox.y1))]
    };
  });
}

export function maskDetectedText(imageData, words, { image = imageData, transform } = {}) {
  const { width, height, data } = imageData;
  const out = new Uint8ClampedArray(data);
  for (const word of words) {
    const { foreground, background, transparent } = estimateWordColors(image, word.bbox);
    const { x0, x1, y0, y1 } = word.bbox;
    const corners = [[x0,y0], [x0,y1], [x1,y0], [x1,y1]].map(p => transform ? transform.toSource(...p) : p);
    const left = Math.max(0, Math.floor(Math.min(...corners.map(p => p[0]))) - 1);
    const right = Math.min(width, Math.ceil(Math.max(...corners.map(p => p[0]))) + 1);
    const top = Math.max(0, Math.floor(Math.min(...corners.map(p => p[1]))) - 1);
    const bottom = Math.min(height, Math.ceil(Math.max(...corners.map(p => p[1]))) + 1);
    const separation = Math.max(1200, colorDistanceSq(background, foreground));
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      if (transform) {
        const [u, v] = transform.toFrame(x + 0.5, y + 0.5);
        if (u < x0 - 1 || v < y0 - 1 || u > x1 + 1 || v > y1 + 1) continue;
      }
      const p = (y * width + x) * 4;
      if (out[p + 3] < 16) continue;
      const rgb = [out[p], out[p + 1], out[p + 2]];
      const db = colorDistanceSq(rgb, background), df = colorDistanceSq(rgb, foreground);
      if (transparent && df < 2400) out[p + 3] = 0;
      else if (!transparent && db > separation * 0.08 && df <= db * 1.35) {
        for (let c = 0; c < 3; c++) out[p + c] = Math.round(background[c]);
      }
    }
  }
  return { width, height, data: out };
}

export async function recognizeText(source, { language = 'eng', minConfidence = 55, onProgress = () => {} } = {}) {
  onProgress(0, 'Loading experimental text detection');
  const Tesseract = await loadTesseract();
  const result = await Tesseract.recognize(source, language, {
    logger: message => onProgress(clamp(Number(message?.progress ?? 0), 0, 1), String(message?.status || 'Recognizing text'))
  });
  const words = normalizeOcrWords(result?.data || {}, minConfidence);
  return { words, data: result?.data || {} };
}

export { DEFAULT_FONTS };
