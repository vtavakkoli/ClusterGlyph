import test from 'node:test';
import assert from 'node:assert/strict';
import { vectorizeImage, detectRoundShape } from '../src/vectorizer.js';
import { objectMarkup, pathForRings } from '../src/serializer.js';
import { editVertex, mergeShapes } from '../src/editor.js';
import { fontCatalog, recoverSpacing } from '../src/fonts.js';
import { normalizeOcrWords, createTextObjects, maskDetectedText } from '../src/ocr.js';

function image(width, height, pixel) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(pixel(i % width, Math.floor(i / width)), i * 4);
  return { data, width, height };
}
const white = [255, 255, 255, 255], black = [0, 0, 0, 255], clear = [0, 0, 0, 0];
const approx = (x, y, tolerance = 0.001) => assert.ok(Math.abs(x - y) < tolerance, x + ' ≈ ' + y);
const trace = { minArea: 1, simplify: 0, smoothContours: false, cleanEdges: false, detectGeometry: false };

test('recovers tilted ellipses from pixel contours, including nonuniform output scaling', () => {
  const raster = image(100, 100, (x, y) => ((x + y - 99) ** 2 / 3200 + (y - x) ** 2 / 512 <= 1) ? black : clear);
  const result = vectorizeImage(raster, { clusters: 1 });
  const ellipse = result.objects[0];
  assert.equal(ellipse.type, 'ellipse');
  approx(ellipse.rotation, 45);
  approx(ellipse.rx, 40, 0.5);
  approx(ellipse.ry, 16, 0.5);
  assert.match(result.svg, /rotate\(45 50 50\)/);
  const scaled = vectorizeImage(raster, { clusters: 1, originalWidth: 200 }).objects[0];
  assert.ok(scaled.rotation > 10 && scaled.rotation < 30);
  assert.equal(detectRoundShape(Array.from({ length: 10 }, (_, i) => [i, i])), null);
});

test('cubic fitting follows a smooth ring, refits after edits and leaves corners sharp', () => {
  const circle = Array.from({ length: 32 }, (_, i) => [50 + 25 * Math.cos(i * Math.PI / 16), 50 + 25 * Math.sin(i * Math.PI / 16)]);
  const path = () => pathForRings([circle], 3, 0, 0.5);
  const original = path();
  assert.match(original, /C/);
  assert.ok((original.match(/C/g) || []).length < 16);
  circle[5][1] += 5;
  assert.notEqual(path(), original);
  assert.doesNotMatch(pathForRings([[[0,0],[10,0],[10,10],[0,10]]], 2, 1, 1), /[CQ]/);
  const raster = image(80, 80, (x, y) => Math.hypot(x - 40, y - 40) <= 34 ? white : clear);
  assert.match(vectorizeImage(raster, { fitBezier: true, detectGeometry: false }).svg, /d="M[^"]*C/);
});

test('hierarchical merging recomputes weighted centroids and keeps palette references valid', () => {
  const raster = image(40, 5, x => {
    const v = x < 20 ? 100 : x < 25 ? 106 : x < 30 ? 112 : 220;
    return [v, v, v, 255];
  });
  const initial = vectorizeImage(raster, { ...trace, clusters: 4 });
  assert.equal(initial.palette.length, 4);
  const result = vectorizeImage(raster, { ...trace, clusters: 4, mergeThreshold: 6 });
  assert.equal(result.stats.colorMerges, 2);
  assert.equal(result.objects.length, 2);
  const group = result.palette.find(p => p.count === 150);
  assert.equal(group.color, '#676767');
  assert.equal(result.objects[0].cluster, group.cluster);
});

test('subpixel edge projection removes a blended fringe, preserving shared boundaries and source data', () => {
  const raster = image(9, 8, x => x < 4 ? black : x > 4 ? white : [64,64,64,255]);
  const result = vectorizeImage(raster, { ...trace, estimateEdges: true, clusters: 3 });
  assert.equal(result.stats.adjustedPixels, 8);
  assert.equal(result.palette.length, 2);
  assert.equal(raster.data[16], 64);
  for (const o of result.objects) assert.ok(o.rings[0].some(([x]) => x === 4.75));
  assert.equal(vectorizeImage(raster, { ...trace, clusters: 3 }).palette.length, 3);
  const alpha = image(8, 8, (_, y) => y < 4 ? black : y > 4 ? clear : [0,0,0,64]);
  const object = vectorizeImage(alpha, { ...trace, estimateEdges: true }).objects[0];
  assert.ok(object.rings[0].some(([, y]) => y === 4.25));
  assert.equal(object.opacity, 1);
});

test('background tolerance is optional and border contact alone does not erase transparent art', () => {
  const raster = image(20, 20, (x, y) => x >= 5 && x < 15 && y < 10 ? [235,235,235,255] : white);
  const settings = { ...trace, clusters: 2, backgroundMode: 'transparent' };
  const exact = vectorizeImage(raster, { ...settings, backgroundTolerance: 0 });
  assert.match(exact.svg, /#ebebeb/);
  assert.doesNotMatch(vectorizeImage(raster, { ...settings, backgroundTolerance: 12 }).svg, /#ebebeb/);
  assert.match(vectorizeImage(raster, { ...settings, backgroundMode: 'original' }).svg, /#ffffff/);
  const touching = image(20, 20, (x, y) => x === 8 && y < 12 ? white : clear);
  assert.match(vectorizeImage(touching, settings).svg, /#ffffff/);
});

test('merging retains the first selected style, winding, holes and rotated primitive geometry', () => {
  const polygon = { type: 'polygon', id: 'a', fill: '#abcdef', rings: [
    [[0,0],[20,0],[20,20],[0,20]], [[2,2],[2,4],[4,4],[4,2]]
  ] };
  const ellipse = { type: 'ellipse', id: 'b', fill: '#123456', rx: 8, ry: 2, cx: 18, cy: 12, rotation: 90 };
  const [merged] = mergeShapes([polygon, ellipse], new Set(['b', 'a']));
  assert.equal(merged.rings.length, 3);
  assert.equal(merged.id, 'b');
  assert.equal(merged.fill, '#123456');
  assert.deepEqual(merged.rings[2][0], [18,20]);
  assert.match(objectMarkup(merged), /fill-rule="nonzero"/);
  for (const extra of [{ type: 'text' }, { isBackground: true }]) {
    const objects = [polygon, { ...ellipse, ...extra }];
    assert.equal(mergeShapes(objects, new Set(['a','b'])), objects);
  }
});

test('midpoint insertion handles the closing edge and deletion protects triangles', () => {
  const ring = [[0,0],[4,0],[4,4]];
  assert.equal(editVertex(ring, 1, 'delete'), false);
  assert.equal(editVertex(ring, 2, 'insert'), true);
  assert.deepEqual(ring[3], [2,2]);
  assert.equal(editVertex(ring, 3, 'delete'), true);
  assert.equal(editVertex(ring, 3, 'insert'), false);
});

test('word grouping uses OCR line IDs, projected baselines and escaped positioned spans', () => {
  const word = (text, x0, y0) => ({ text, confidence: 99, bbox: { x0, y0, x1: x0 + 14, y1: y0 + 10 } });
  const words = normalizeOcrWords({ blocks: [{ paragraphs: [{ lines: [
    { baseline: { x0: 2, y0: 13, x1: 42, y1: 17 }, words: [word('B&', 22, 5), word('A<', 2, 3)] },
    { words: [word('C', 40, 3)] }
  ] }] }] });
  const raster = image(60, 30, () => white);
  const lines = createTextObjects(words, raster, { originalWidth: 120, originalHeight: 60 });
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'A< B&');
  approx(lines[0].rotation, 5.7106);
  approx(lines[0].runs[1].y, 26);
  assert.match(objectMarkup(lines[0]), /rotate\(5.7106 4 26\).*A&lt;<\/tspan> <tspan.*B&amp;/);
  assert.equal(createTextObjects(words, raster, { groupLines: false }).length, 3);
  const flat = normalizeOcrWords({ words: [word('A', 2, 3), word('B', 22, 3), word('C', 2, 17)] });
  assert.equal(createTextObjects(flat, raster).length, 2);
});

test('catalog input is bounded and symbol gaps recover tracking and pair corrections', () => {
  assert.deepEqual(fontCatalog('Georgia,Georgia, DejaVu Sans, <bad>'), ['Georgia', 'DejaVu Sans']);
  assert.ok(fontCatalog('').length > 2);
  const word = { text: 'AVA', bbox: { x0: 0, x1: 34 },
    symbols: [0, 11, 24].map((x0, i) => ({ text: 'AVA'[i], bbox: { x0 } })) };
  const spacing = recoverSpacing(word, { family: 'Georgia', size: 20 }, text => text.length * 10);
  assert.deepEqual(spacing, { letterSpacing: 2, dx: [0,-1,1] });
  assert.match(objectMarkup({ type: 'text', ...spacing, text: word.text }), /letter-spacing="2" dx="0 -1 1"/);
});

test('rotated text masking maps to source pixels without changing the source or nearby artwork', () => {
  const transform = { angle: 90, toSource: (x, y) => [10 - y, x], toFrame: (x, y) => [y, 10 - x] };
  const aligned = image(20, 10, (x, y) => x >= 3 && x < 13 && y >= 2 && y < 5 ? black : clear);
  const source = image(10, 20, (x, y) => (x >= 5 && x < 8 && y >= 3 && y < 13) || x === 1 ? black : clear);
  const words = [{ text: 'Test', confidence: 90, bbox: { x0: 3, x1: 13, y0: 2, y1: 5 } }];
  const [line] = createTextObjects(words, aligned, { transform, source, originalWidth: 20, originalHeight: 40 });
  assert.equal(line.rotation, 90);
  assert.equal(line.y, 6);
  const masked = maskDetectedText(source, words, { transform, image: aligned });
  assert.equal(masked.data[4 * 56 + 3], 0);
  assert.equal(source.data[4 * 56 + 3], 255);
  assert.equal(masked.data[4 * 51 + 3], 255);
});

test('high ellipse tolerance keeps solid square and rectangular panels sharp', () => {
  for (const width of [12, 24]) {
    const raster = image(width, 12, () => white);
    const result = vectorizeImage(raster, { shapeTolerance: 0.16 });
    assert.equal(result.objects[0].type, 'polygon');
  }
});

test('sparse text keeps its ink color and differently tilted labels stay separate', () => {
  const raster = image(64, 24, (x, y) => x === 14 && y >= 5 && y < 15 ? black : white);
  const words = [{ text: 'I', angle: 0, bbox: { x0: 4, y0: 5, x1: 24, y1: 15 }, confidence: 99 },
    { text: 'A', angle: 30, bbox: { x0: 27, y0: 5, x1: 42, y1: 15 }, confidence: 99 }];
  const objects = createTextObjects(words, raster);
  assert.equal(objects.length, 2);
  assert.equal(objects[0].fill, '#080808');
  assert.equal(objects[1].rotation, 30);
});
