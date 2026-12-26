import test from 'node:test';
import assert from 'node:assert/strict';
import { clusterRows, clusterCsv } from '../src/clusters.js';

test('coverage survives vector edits, ranking follows visible shapes and excludes OCR', () => {
  const palette = [{ cluster: 7, color: '#ffffff', count: 15 }, { cluster: 2, color: '#000000', count: 5 }];
  const objects = [{ cluster: 2, rings: [[1, 2, 3], [4, 5, 6]] }, { cluster: 7, type: 'text' }];
  const rows = clusterRows(palette, objects);
  assert.deepEqual(rows.map(p => p.share), [75, 25]);
  assert.equal(rows[0].shapes, 0);
  assert.equal(clusterRows(palette, objects, 'vertices')[0].cluster, 2);
  assert.match(clusterCsv(rows), /3,#000000,5,25.0000,1,6/);
  assert.deepEqual(clusterRows([], []), []);
});
