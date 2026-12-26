// Look for a mixed pixel between two locally stable fills. Work before
// clustering so fringes don't compete with the fills for palette entries.
export function estimateEdges({ width, height, data }) {
  const pixels = data.slice();
  const dx = new Int8Array(width * height), dy = new Int8Array(width * height);
  let adjusted = 0;
  function stable(p, q) {
    for (let c = 0; c < 4; c++) if (Math.abs(data[p + c] - data[q + c]) > 8) return false;
    return true;
  }
  function refine(i, stride, shifts) {
    const p = i * 4, a = p - 4 * stride, b = p + 4 * stride;
    if (stable(a, p) || stable(b, p) || !stable(a, a - 4 * stride) || !stable(b, b + 4 * stride)) return false;
    let t;
    if (data[a + 3] < 8 || data[b + 3] < 8) {
      // Straight-alpha edge on transparency. Require the same ink color.
      const ink = data[a + 3] < 8 ? b : a;
      if (data[ink + 3] < 64 || data[p + 3] < 8) return false;
      for (let c = 0; c < 3; c++) if (Math.abs(data[p + c] - data[ink + c]) > 12) return false;
      t = (data[p + 3] - data[a + 3]) / (data[b + 3] - data[a + 3]);
    } else {
      if (Math.min(data[a + 3], data[b + 3], data[p + 3]) < 248) return false;
      let norm = 0, projection = 0;
      for (let c = 0; c < 3; c++) {
        const d = data[b + c] - data[a + c];
        norm += d * d;
        projection += d * (data[p + c] - data[a + c]);
      }
      if (norm < 48 ** 2) return false;
      t = projection / norm;
      for (let c = 0; c < 3; c++) {
        if (Math.abs(data[p + c] - data[a + c] - t * (data[b + c] - data[a + c])) > 9) return false;
      }
    }
    if (t <= 0.02 || t >= 0.98) return false;
    const source = t < 0.5 ? a : b;
    for (let c = 0; c < 4; c++) pixels[p + c] = data[source + c];
    // Offset from the nearest pixel boundary, indexed by its right/bottom cell.
    shifts[t < 0.5 ? i + stride : i] = Math.round(200 * (t < 0.5 ? -t : 1 - t));
    adjusted++;
    return true;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (x >= 2 && x + 2 < width && refine(i, 1, dx)) continue;
    if (y >= 2 && y + 2 < height) refine(i, width, dy);
  }
  // Both incident regions evaluate the same grid vertex, including at a bend.
  function vertex([x, y]) {
    const i = y * width + x;
    const horizontal = x > 0 && x < width ? [dx[i], dx[i - width]] : [];
    const vertical = y > 0 && y < height ? [x < width && dy[i], x > 0 && dy[i - 1]] : [];
    const shift = ([a, b]) => ((a || 0) + (b || 0)) / (a && b ? 400 : 200);
    return [x + shift(horizontal), y + shift(vertical)];
  }
  return { pixels, vertex, adjusted };
}
