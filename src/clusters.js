// Source counts refer to the cleaned working raster, even after vector edits.
export function clusterRows(palette, objects, sort = 'count') {
  const total = palette.reduce((sum, p) => sum + p.count, 0);
  const groups = new Map(palette.map(p => [p.cluster, {
    ...p, share: total ? 100 * p.count / total : 0, shapes: 0, vertices: 0
  }]));
  for (const shape of objects) {
    const row = groups.get(shape.cluster);
    if (!row || shape.type === 'text') continue;
    row.shapes++;
    for (const ring of shape.rings || []) row.vertices += ring.length;
  }
  return [...groups.values()].sort((a, b) => b[sort] - a[sort] || a.cluster - b.cluster);
}

export function clusterCsv(rows) {
  return ['cluster,source_color,pixels,percent,visible_shapes,polygon_vertices',
    ...rows.map(p => [p.cluster + 1, p.color, p.count, p.share.toFixed(4),
      p.shapes, p.vertices].join(','))].join('\r\n');
}
