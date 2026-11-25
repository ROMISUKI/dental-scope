/** Read-only source snapshot for the offline translation audit. No external translation service. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { CONTENT } from '../src/content/content.ts';
import { toothGuide } from '../src/content/toothGuides.ts';

mkdirSync('work', { recursive: true });
const content = Object.fromEntries(Object.entries(CONTENT.en).filter(([key]) => key !== '_meta').map(([key, value]) => [key,
  Object.fromEntries(Object.entries(value).filter(([field]) => !['sources', 'related'].includes(field))),
]));
writeFileSync('work/english-content.json', JSON.stringify(content, null, 2));
writeFileSync('work/english-tooth-guides.json', JSON.stringify(Object.fromEntries(Object.keys(CONTENT.en)
  .filter(key => key.startsWith('tooth:')).map(key => [key, toothGuide(key, 'en')])), null, 2));
console.log({ entries: Object.keys(content).length, characters: JSON.stringify(content).length });
