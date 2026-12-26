// Fit a closed, editable ring. Split at corners, then solve for the lengths
// of the two tangent handles by chord-length parameterized least squares.
const difference = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const length = a => Math.hypot(...a);
const unit = a => a.map(x => x / (length(a) || 1));
const offset = (p, v, t) => p.map((x, i) => x + v[i] * t);

export function fitBezierRing(ring, tolerance) {
  const n = ring.length;
  const point = i => ring[(i + n) % n];
  const corner = ring.map((p, i) => {
    const incoming = unit(difference(p, point(i - 1)));
    const outgoing = unit(difference(point(i + 1), p));
    return dot(incoming, outgoing) < 0.42;
  });
  const start = Math.max(0, corner.indexOf(true));
  const segments = [];
  function fit(i, j) {
    const a = point(i), b = point(j);
    const chord = length(difference(b, a));
    if (j === i + 1) {
      segments.push({ end: b });
      return;
    }
    const split = k => { fit(i, k); fit(k, j); };
    // Bound the solver's work and keep closed loops away from singular fits.
    if (j - i > 24 || chord < 1e-6) return split((i + j) >> 1);
    const left = unit(difference(point(i + 1), corner[i % n] ? a : point(i - 1)));
    const right = unit(difference(point(j - 1), corner[j % n] ? b : point(j + 1)));
    const distances = [0];
    for (let k = i + 1; k <= j; k++) distances.push(distances.at(-1) + length(difference(point(k), point(k - 1))));
    let aa = 0, ab = 0, bb = 0, ax = 0, bx = 0;
    const samples = [];
    for (let k = i + 1; k < j; k++) {
      const t = distances[k - i] / distances.at(-1), u = 1 - t;
      const l = left.map(v => v * 3 * u * u * t);
      const r = right.map(v => v * 3 * u * t * t);
      const base = offset(a, difference(b, a), t * t * (3 - 2 * t));
      const residual = difference(point(k), base);
      aa += dot(l, l); ab += dot(l, r); bb += dot(r, r);
      ax += dot(l, residual); bx += dot(r, residual);
      samples.push({ k, residual, l, r });
    }
    const det = aa * bb - ab * ab;
    const alpha = det > 1e-8 ? (ax * bb - bx * ab) / det : chord / 3;
    const beta = det > 1e-8 ? (bx * aa - ax * ab) / det : chord / 3;
    if (Math.min(alpha, beta) <= 0 || Math.max(alpha, beta) > chord * 0.75) return split((i + j) >> 1);
    let worst = tolerance, index = -1;
    for (const { k, residual, l, r } of samples) {
      const error = length(offset(offset(residual, l, -alpha), r, -beta));
      if (error > worst) { worst = error; index = k; }
    }
    if (index >= 0) return split(index);
    segments.push({ controls: [offset(a, left, alpha), offset(b, right, beta)], end: b });
  }
  let from = start;
  for (let i = start + 1; i <= start + n; i++) {
    if (corner[i % n] || i === start + n) { fit(from, i); from = i; }
  }
  return { start: point(start), segments };
}
