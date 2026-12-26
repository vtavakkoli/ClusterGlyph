export function editVertex(ring, index, mode) {
  if (!Number.isInteger(index) || index < 0 || index >= ring.length) return false;
  if (mode === 'delete' && ring.length > 3) {
    ring.splice(index, 1);
    return true;
  }
  if (mode === 'insert') {
    const next = ring[(index + 1) % ring.length];
    const midpoint = ring[index].map((v, i) => (v + next[i]) / 2);
    ring.splice(index + 1, 0, midpoint);
    return true;
  }
  return false;
}

function ringsFor(object) {
  // Contour tracing emits positive outer rings and negative holes. Preserve
  // those directions so overlapping shapes add instead of cutting each other.
  if (object.type === 'polygon') return object.rings;
  const rx = object.rx ?? object.r, ry = object.ry ?? object.r;
  const angle = (object.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const count = Math.max(24, Math.min(512, Math.ceil(Math.PI * Math.sqrt(2 * Math.max(rx, ry)))));
  return [Array.from({ length: count }, (_, i) => {
    const t = 2 * Math.PI * i / count;
    const x = rx * Math.cos(t), y = ry * Math.sin(t);
    return [object.cx + x * cos - y * sin, object.cy + x * sin + y * cos];
  })];
}

export function canMerge(objects) {
  return objects.length > 1 && objects.every(o => o.type !== 'text' && !!o.isBackground === !!objects[0].isBackground);
}

export function mergeShapes(objects, ids) {
  const selected = objects.filter(o => ids.has(o.id));
  if (!canMerge(selected)) return objects;
  const primary = selected.find(o => o.id === ids.values().next().value);
  const merged = {
    ...primary, type: 'polygon', rings: selected.flatMap(ringsFor), fillRule: 'nonzero',
    area: selected.reduce((sum, o) => sum + (o.area || 0), 0),
    rawPoints: selected.reduce((sum, o) => sum + (o.rawPoints || 0), 0)
  };
  for (const key of ['cx', 'cy', 'rx', 'ry', 'r', 'rotation', 'sourceBounds']) delete merged[key];
  return objects.filter(o => !ids.has(o.id) || o === primary).map(o => o === primary ? merged : o);
}
