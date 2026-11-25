import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { EndoCatalog } from './types';
import { decodeTooth, mirrorEndoModel } from './format';
import { evaluateOutline, referenceOutline } from './outline';
import { STAGES, progressForStage, stateAt } from './motion';

const catalog = JSON.parse(readFileSync('public/endo/catalog.json', 'utf8')) as EndoCatalog;
const leftTeeth = ['21', '22', '23', '24', '25', '26', '27', '31', '32', '33', '34', '35', '36', '37'];

describe('integrated Access Cavity (Endo) module', () => {
  it('ships all 28 permanent non-wisdom teeth with valid motion trajectories', () => {
    expect(catalog.teeth).toHaveLength(28);
    for (const tooth of catalog.teeth) {
      expect(tooth.id.endsWith('8')).toBe(false);
      for (const p of [0, 0.2, 0.45, 0.72, 0.9, 1]) {
        const s = stateAt(p, tooth.plan);
        expect(s.stage).toBeGreaterThanOrEqual(0);
        expect(s.stage).toBeLessThanOrEqual(STAGES);
        expect(s.position.every(Number.isFinite)).toBe(true);
        expect(s.direction.every(Number.isFinite)).toBe(true);
      }
      expect(progressForStage(0, tooth.plan)).toBe(0);
      expect(progressForStage(STAGES, tooth.plan)).toBe(1);
    }
  });

  it('decodes all 14 compact endo-3 models cleanly across all 17 stages and mirrors right teeth', () => {
    for (const id of leftTeeth) {
      const gz = readFileSync(`public/endo/tooth-${id}.endo.gz`);
      const raw = gunzipSync(gz);
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      const decoded = decodeTooth(ab);
      expect(decoded.format).toBe('endo-3');
      expect(decoded.id).toBe(id);
      expect(decoded.stages).toHaveLength(17);
      for (const g of decoded.geometries) {
        expect(g.indices.length).toBe(g.triangles * 3);
        expect(g.positions.length).toBeGreaterThan(0);
        const maxVert = g.positions.length / 3;
        for (let i = 0; i < Math.min(300, g.indices.length); i++) {
          expect(g.indices[i]).toBeLessThan(maxVert);
        }
      }
    }
    // Verify mirroring tooth 26 -> 16
    const gz26 = readFileSync('public/endo/tooth-26.endo.gz');
    const raw26 = gunzipSync(gz26);
    const d26 = decodeTooth(raw26.buffer.slice(raw26.byteOffset, raw26.byteOffset + raw26.byteLength));
    const m16 = mirrorEndoModel(d26, '16', catalog.teeth.find((t) => t.id === '16'));
    expect(m16.id).toBe('16');
    expect(m16.geometries.length).toBe(d26.geometries.length);
  });

  it('rates outline accuracy cleanly with v1.5.20 evaluator', () => {
    const t36 = catalog.teeth.find((t) => t.id === '36')!;
    const ref = referenceOutline(t36.plan);

    const exact = evaluateOutline(ref, ref);
    expect(exact.code).toBe('excellent');
    expect(exact.metrics.iou).toBeGreaterThan(0.95);

    const empty = evaluateOutline([], ref);
    expect(empty.code).toBe('fail');
    expect(empty.valid).toBe(false);

    const shifted = ref.map(([x, y]): [number, number] => [x + 12, y + 12]);
    const miss = evaluateOutline(shifted, ref);
    expect(miss.code).toBe('fail');
    expect(miss.metrics.outsideRatio).toBeGreaterThanOrEqual(0.99);
  });
});
