import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Registry } from './registry';
import type { Manifest } from './types';
import { PERMANENT_FDI } from './notation';
import { resolveContent } from '../content/content';
import { replacementLabel, toothSourceNotes } from '../content/toothfairy3';
import { LANGS } from '../i18n/lang';
import { tourForManifest } from '../app/tour';
import { resolveMesh } from '../state/visibility';
import { initialState } from '../state/store';

const manifest = JSON.parse(readFileSync('public/models/manifest.json', 'utf8')) as Manifest;
const registry = new Registry(manifest);
const baseline = JSON.parse(readFileSync('references/source-baseline.json', 'utf8')) as { files: Record<string, string> };
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

const f037Teeth = [18, 28, 33, 43, 38, 48];
const f025Teeth = [14, 24, 15, 25, 17, 27, 34, 44, 35, 45, 37, 47];
const expectedCase = (fdi: number) => f037Teeth.includes(fdi) ? 'F037' : f025Teeth.includes(fdi) ? 'F025' : 'F011';

describe('complete smooth ToothFairy3 replacement edition', () => {
  it('accounts for all 32 teeth across F011, F025 and F037', () => {
    const edition = manifest.replacement!;
    expect(edition.status).toBe('complete');
    expect(edition.completed.length).toBe(32);
    expect(edition.pending).toEqual([]);
    expect([...edition.completed].sort()).toEqual([...PERMANENT_FDI].sort());
    expect(edition.case).toBe('F011, F025, F037');
  });

  it('replaces every tooth asset relative to the original schematic baseline', () => {
    for (const fdi of manifest.replacement!.completed) {
      const file = `public/models/teeth/tooth-${fdi}.glb`;
      expect(hash(readFileSync(file))).not.toBe(baseline.files[file]);
    }
  });

  it('uses matched labels and one complete canal system, without invented canal counts', () => {
    for (const fdi of manifest.replacement!.completed) {
      const tooth = manifest.teeth[String(fdi)];
      expect(tooth.scan?.case).toBe(expectedCase(fdi));
      expect(tooth.scan?.toothLabel).toBe(fdi);
      expect(tooth.scan?.pulpLabel).toBe(fdi + 100);
      expect(tooth.scan?.spacingMM.every(v => Math.abs(v - 0.3) < 1e-6)).toBe(true);
      expect(tooth.scan?.registration).toBe('uniform-similarity-to-original-atlas');
      expect(tooth.scan?.uniformScale).toBeGreaterThan(0);
      expect(tooth.scan?.tissueBoundaries).toBe('estimated');
      expect(tooth.roots).toEqual([]);
      expect(tooth.layers!.filter(layer => layer.startsWith('canal-'))).toEqual(['canal-system']);
      expect(registry.require(`canal-system-${fdi}`).parent).toBe(`root-canals-${fdi}`);
      expect(registry.require(`canal-system-${fdi}`).provenance).toBe('derived');
    }
  });

  it('does not retain false original cusps, pulp horns or foramina on scans', () => {
    for (const fdi of manifest.replacement!.completed) {
      expect(manifest.teeth[String(fdi)].surfaceFeatures).toEqual([]);
      expect(Object.keys(manifest.teeth[String(fdi)].landmarks!)).toEqual(['cervical-line']);
      expect(registry.descendants(`tooth-${fdi}`).some(s => s.surfaceFeature || s.id.startsWith('apical-foramen-') || s.id.startsWith('pulp-horn-'))).toBe(false);
    }
  });

  it('preserves unrelated context and neurovascular assets byte-for-byte', () => {
    for (const path of ['public/models/context.glb', 'public/models/neurovascular.glb']) expect(hash(readFileSync(path))).toBe(baseline.files[path]);
  });

  it('provides substantial sourced draft descriptions in every supported anatomy language', () => {
    for (const fdi of manifest.replacement!.completed) for (const layer of manifest.teeth[String(fdi)].layers!) for (const lang of LANGS) {
      const content = resolveContent(registry, `${layer}-${fdi}`, lang);
      expect(content.summary!.length).toBeGreaterThan(50);
      expect(content.sources.some(s => s.url.includes('toothfairy3'))).toBe(true);
      expect(content.status).toBe('draft');
    }
  });

  it('makes source/pending status and estimated boundaries explicit in both visible languages', () => {
    for (const lang of ['zh', 'en'] as const) {
      expect(replacementLabel(manifest, lang)).toContain(`${manifest.replacement!.completed.length}/32`);
      expect(toothSourceNotes(manifest, lang).join(' ')).toContain('CC BY-NC-SA 4.0');
      for (const fdi of manifest.replacement!.completed) expect(toothSourceNotes(manifest, lang, fdi)[0]).toContain(`ToothFairy3 ${expectedCase(fdi)}`);
    }
  });

  it('shows real paired pulp at the root-canal level and keeps all five dissection states operational', () => {
    for (const fdi of manifest.replacement!.completed) for (let level = 0; level < 5; level++) {
      const state = { ...initialState, dissectFdi: fdi, dissectLevel: level, isolateId: `tooth-${fdi}` };
      const context = { registry, state, loadedTeeth: new Set([fdi]) };
      expect(resolveMesh(`canal-system-${fdi}`, context)).toBe('on');
      expect(resolveMesh(`pulp-chamber-${fdi}`, context)).toBe('on');
      expect(resolveMesh(`tooth-${fdi}`, context)).toBe('off');
      expect(resolveMesh(`enamel-${fdi}`, context)).toBe(level < 2 ? 'on' : 'off');
    }
  });

  it('keeps the camera and interior guide without targeting absent landmarks', () => {
    const tour = tourForManifest(manifest), tooth = tour.find(step => step.loadTooth)!.loadTooth!;
    expect(manifest.teeth[String(tooth)].scan).toBeDefined();
    expect(tour).toHaveLength(21);
    expect(tour.find(step => step.id === 'surface-angle')!.target).toBe('surface-view-facial');
    expect(tour.find(step => step.id === 'canals')!.target).toBe('dissect-4');
    expect(tour.some(step => step.id === 'surface-feature')).toBe(false);
  });
});
