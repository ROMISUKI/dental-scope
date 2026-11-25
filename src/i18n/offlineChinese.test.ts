import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Registry } from '../anatomy/registry';
import type { Manifest } from '../anatomy/types';
import { CONTENT, resolveContent } from '../content/content';
import { UI_LANGS, isLang } from './lang';
import { interfaceText } from './interface';
import { explorationText } from './exploration';
import { buildIndex, normalise, search } from '../search/search';
import { decodeModel } from '../app/offline';

const registry = new Registry(JSON.parse(readFileSync('public/models/manifest.json', 'utf8')) as Manifest);
const index = buildIndex(registry);
const han = /\p{Script=Han}/u;

describe('offline Chinese edition', () => {
  it('offers exactly Chinese and English, and rejects retired preferences', () => {
    expect(UI_LANGS).toEqual(['zh', 'en']);
    for (const value of ['sv', 'de', 'es', 'la', null, '']) expect(isLang(value)).toBe(false);
    expect(isLang('zh')).toBe(true); expect(isLang('en')).toBe(true);
  });
  it('names every registry structure in Chinese, without undefined fragments or English fallback', () => {
    for (const structure of registry.byId.values()) {
      expect(structure.names.zh, structure.id).toMatch(han);
      expect(structure.names.zh, structure.id).not.toMatch(/undefined|null/);
    }
  });
  it('translates every resolved anatomy field, fact and guide row; preserves source URLs and related ids', () => {
    for (const [key, original] of Object.entries(CONTENT.en)) {
      if (key === '_meta') continue;
      const translated = CONTENT.zh[key];
      expect(Object.keys(translated).sort(), key).toEqual(Object.keys(original).sort());
      for (const field of ['summary', 'anatomy', 'function', 'clinical', 'location', 'roots', 'canals', 'eruption'] as const) {
        if (original[field]) expect(translated[field], `${key}.${field}`).toMatch(han);
      }
      expect(translated.sources, key).toEqual(original.sources);
      expect(translated.related, key).toEqual(original.related);
      for (const fact of translated.facts ?? []) { expect(fact.label).toMatch(han); expect(fact.value).toMatch(han); }
    }
    for (const tooth of registry.teeth()) {
      const guides = resolveContent(registry, tooth.id, 'zh').guides;
      expect(guides).toHaveLength(2);
      expect(guides.map(guide => guide.rows.length)).toEqual([4, 3]);
      for (const guide of guides) for (const row of guide.rows) { expect(row.label).toMatch(han); expect(row.value).toMatch(han); }
    }
  });
  it('keeps CJK search terms and finds Chinese names, everyday terms and explicit tooth numbers', () => {
    expect(normalise('下牙槽神经')).toBe('下牙槽神经');
    for (const [query, id] of [['牙齿42', 'tooth-42'], ['36号牙', 'tooth-36'], ['fdi 36', 'tooth-36']]) {
      expect(search(index, registry, query, 'fdi')[0]?.id, query).toBe(id);
    }
    for (const query of ['第一磨牙', '根管', '牙髓', '下牙槽神经', '智齿', '关节盘']) expect(search(index, registry, query, 'fdi').length, query).toBeGreaterThan(0);
  });
  it('does not index Chinese supplementary text through the Swedish tuple slot', () => {
    for (const text of [interfaceText('zh'), explorationText('zh')]) for (const value of Object.values(text)) expect(value).not.toBeUndefined();
    expect(interfaceText('zh').retry).toBe('重试'); expect(explorationText('zh').nerveGroups).toBe('神经分组');
  });
  it('decodes embedded binary without a fetch or a local server', () => {
    expect([...new Uint8Array(decodeModel('Z2xURgIAAAA='))]).toEqual([103, 108, 84, 70, 2, 0, 0, 0]);
  });
});
