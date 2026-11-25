/**
 * Educational content lookup. Content is data (JSON), separate from anatomy
 * and UI, so it can be replaced by verified sources without code changes.
 */
import type { Registry } from '../anatomy/registry.ts';
import type { Lang } from '../i18n/lang.ts';
import teeth from './en/teeth.json' with { type: 'json' };
import structures from './en/structures.json' with { type: 'json' };
import teethSv from './sv/teeth.json' with { type: 'json' };
import structuresSv from './sv/structures.json' with { type: 'json' };
import teethDe from './de/teeth.json' with { type: 'json' };
import structuresDe from './de/structures.json' with { type: 'json' };
import teethEs from './es/teeth.json' with { type: 'json' };
import structuresEs from './es/structures.json' with { type: 'json' };
import teethLa from './la/teeth.json' with { type: 'json' };
import structuresLa from './la/structures.json' with { type: 'json' };
import chineseEntries from './zh/entries.json' with { type: 'json' };
import { feedbackAnatomy } from './feedbackAnatomy.ts';
import { supportingAnatomy } from './supportingAnatomy.ts';
import { developmentAnatomy } from './developmentAnatomy.ts';
import { developmentContentKey } from '../anatomy/development.ts';
import { VESSEL_REFERENCES } from './vesselReferences.ts';
import { paranasalContent } from '../anatomy/paranasal.ts';
import { surfaceFeatureContent } from '../anatomy/surfaceFeatures.ts';
import { toothGuide, toothGuideSources, type ToothGuide } from './toothGuides.ts';

export type ContentStatus = 'placeholder' | 'draft' | 'reviewed';

interface RawEntry {
  anatomy?: string;
  summary?: string;
  function?: string;
  clinical?: string;
  location?: string;
  sources?: { title: string; url: string }[];
  facts?: { label: string; value: string }[];
  related?: string[];
  roots?: string;
  canals?: string;
  eruption?: string;
}

export interface ResolvedContent {
  key: string | null;
  summary?: string;
  function?: string;
  clinical?: string;
  location?: string;
  sources: { title: string; url: string }[];
  facts: { label: string; value: string }[];
  related: string[];
  /** Nerve supply and identification sections (permanent tooth types only). */
  guides: ToothGuide;
  status: ContentStatus;
}

const db = (t: unknown, s: unknown, lang: Exclude<Lang, 'zh'>): Record<string, RawEntry> => {
  const base = { ...(t as Record<string, RawEntry>), ...(s as Record<string, RawEntry>) };
  for (const [key, entry] of Object.entries(feedbackAnatomy(lang))) base[key] = { ...base[key], ...entry };
  for (const [key, entry] of Object.entries(supportingAnatomy(lang))) base[key] = { ...base[key], ...entry };
  Object.assign(base, developmentAnatomy(lang, base));
  Object.assign(base, surfaceFeatureContent(lang));
  for (const [key, entry] of Object.entries(paranasalContent(lang))) base[key] = { ...base[key], ...entry };
  for (const [key, source] of Object.entries(VESSEL_REFERENCES)) {
    const entry = base[key];
    if (entry && !entry.sources?.some(ref => ref.url === source.url)) entry.sources = [...entry.sources ?? [], source];
  }
  return base;
};
const english = db(teeth, structures, 'en');
function chineseContent(): Record<string, RawEntry> {
  const translations: Record<string, RawEntry> = chineseEntries;
  const out: Record<string, RawEntry> = {};
  for (const [key, entry] of Object.entries(english)) {
    if (key.startsWith('development')) continue; // same source generator, with Chinese-specific primary-tooth descriptions
    if (key === '_meta') { out[key] = entry; continue; }
    if (!translations[key]) throw new Error(`Missing Chinese anatomy entry: ${key}`);
    out[key] = { ...entry, ...translations[key] };
  }
  Object.assign(out, developmentAnatomy('zh', out));
  return out;
}
/** Content per interface language; every language has the same keys (checked by i18n.test.ts). */
export const CONTENT: Record<Lang, Record<string, RawEntry>> = {
  en: english,
  zh: chineseContent(),
  sv: db(teethSv, structuresSv, 'sv'),
  de: db(teethDe, structuresDe, 'de'),
  es: db(teethEs, structuresEs, 'es'),
  la: db(teethLa, structuresLa, 'la'),
};
const DB = CONTENT.en;

const FACT_LABELS: Record<Lang, { roots: string; canals: string; eruption: string }> = {
  zh: { roots: '典型牙根', canals: '典型根管', eruption: '典型萌出年龄' },
  en: { roots: 'Typical roots', canals: 'Typical canals', eruption: 'Typical eruption' },
  sv: { roots: 'Typiska rötter', canals: 'Typiska kanaler', eruption: 'Typisk eruptionsålder' },
  de: { roots: 'Typische Wurzeln', canals: 'Typische Kanäle', eruption: 'Typischer Durchbruch' },
  es: { roots: 'Raíces típicas', canals: 'Conductos típicos', eruption: 'Erupción típica' },
  la: { roots: 'Radices typicae', canals: 'Canales typici', eruption: 'Eruptio typica' },
};
const STATUS: ContentStatus = 'draft';
const SCAN_NOTES: Record<Lang, string> = {
  zh: '本牙牙体包络与整段牙髓来自同例0.3毫米CBCT的配对标注。釉质、牙本质、牙骨质及牙周膜的独立边界没有实测标签，当前组织分层仅用于显示；髓室与根管的显示分界也为估计，不据此断定实际根管数。',
  en: 'This specimen uses paired tooth-envelope and complete-pulp labels from the same 0.3 mm CBCT. Separate enamel, dentin, cementum and periodontal-ligament boundaries are not measured labels; tissue layers and the chamber/canal display boundary are estimates, not evidence of individual canal counts.',
  sv: 'Detta exemplar använder parade etiketter för tandens ytterform och hela pulpan från samma CBCT med 0,3 mm upplösning. Separata gränser för emalj, dentin, cement och parodontalligament är inte uppmätta etiketter. Vävnadslager och visningsgränsen mellan pulpakammare och kanaler är uppskattningar, inte belägg för antalet kanaler.',
  de: 'Dieses Exemplar verwendet zugehörige Zahn- und vollständige Pulpa-Annotationen derselben CBCT-Aufnahme mit 0,3 mm Voxelgröße. Separate Grenzen von Schmelz, Dentin, Zement und Desmodont wurden nicht gemessen. Gewebeschichten und die Darstellungsgrenze zwischen Pulpakammer und Kanälen sind Schätzungen und belegen keine individuelle Kanalzahl.',
  es: 'Este ejemplar utiliza etiquetas emparejadas de la superficie dental y de toda la pulpa del mismo CBCT de 0,3 mm. Los límites independientes del esmalte, dentina, cemento y ligamento periodontal no son etiquetas medidas. Las capas y la división visual entre cámara y conductos son estimaciones, no una prueba del número de conductos.',
  la: 'Forma externa dentis et pulpa integra ex eadem imagine CBCT, cuius voxel est 0,3 mm, segmentatae sunt. Fines separati enameli, dentini, cementi et ligamenti periodontalis non mensi sunt. Strata et divisio visualis camerae pulpae a canalibus aestimationes sunt; numerus canalium individualium ex hac divisione non probatur.',
};

/** Candidate content keys for a structure id, most specific first. */
export function contentKeys(registry: Registry, id: string): string[] {
  const s = registry.get(id);
  const keys: string[] = [];
  if (s?.development) keys.push(developmentContentKey(s.development));
  if (s?.tooth) keys.push(`tooth:${s.tooth.type}:${s.tooth.arch}`);
  let k = id;
  if (s?.toothFdi !== undefined) {
    k = k.replace(/-\d{2}$/, '');
    if (k.startsWith('canal-')) keys.push('canal');
    if (k.startsWith('apical-foramen')) keys.push('apical-foramen');
    if (k.startsWith('pulp-horn')) keys.push('pulp-horn');
  }
  keys.push(k);
  // strip trailing qualifiers: -right/-left, -superficial, -upper, …
  let parts = k.split('-');
  while (parts.length > 1) {
    parts = parts.slice(0, -1);
    keys.push(parts.join('-'));
  }
  return keys;
}

export function resolveContent(registry: Registry, id: string, lang: Lang = 'en'): ResolvedContent {
  const key = contentKeys(registry, id).find((k) => DB[k]) ?? null;
  const raw = key ? (CONTENT[lang][key] ?? DB[key]) : undefined;
  const fl = FACT_LABELS[lang];
  const s = registry.get(id);
  const scanned = s?.toothFdi !== undefined && !!registry.manifest.teeth[String(s.toothFdi)].scan;
  const facts = [...(raw?.facts ?? [])];
  if (raw?.roots) facts.push({ label: fl.roots, value: raw.roots });
  if (raw?.canals) facts.push({ label: fl.canals, value: raw.canals });
  if (raw?.eruption) facts.push({ label: fl.eruption, value: raw.eruption });
  const related = ((key ? DB[key]?.related : undefined) ?? [])
    .map((r) => resolveRelated(registry, r, id))
    .filter((r): r is string => !!r && r !== id && r !== s?.parent);
  return {
    key,
    summary: raw?.summary ? `${raw.summary}${scanned ? ` ${SCAN_NOTES[lang]}` : ''}` : undefined,
    function: raw?.function,
    clinical: raw?.clinical,
    location: raw?.location,
    sources: [...(raw?.sources ?? []), ...(key ? toothGuideSources(key) : []),
      ...(scanned ? [
        { title: 'ToothFairy3 · paired CBCT labels', url: 'https://ditto.ing.unimore.it/toothfairy3/' },
        { title: 'Lumetti, Tan et al. 2026 · ToothFairy3', url: 'https://federicobolelli.it/media/publications/pdfs/2026MICCAI_TF3.pdf' },
      ] : [])],
    facts,
    related: [...new Set(related)],
    guides: (key ? toothGuide(key, lang) : undefined) ?? [],
    status: raw ? STATUS : 'placeholder',
  };
}

function resolveRelated(registry: Registry, key: string, fromId: string): string | undefined {
  const s = registry.get(fromId);
  const fdi = s?.toothFdi;
  const side = /-(left|right)$/.exec(fromId)?.[1];
  const candidates: string[] = [];
  if (fdi !== undefined) {
    candidates.push(`${key}-${fdi}`);
    if (key === 'pulp-horn') candidates.push(`pulp-horn-1-${fdi}`);
    if (key === 'apical-foramen' || key === 'apex') {
      const af = registry.descendants(`tooth-${fdi}`).find((d) => d.id.startsWith(key === 'apex' ? 'apex-' : 'apical-foramen-'));
      if (af) candidates.push(af.id);
    }
  }
  if (key === 'alveolar-bone') candidates.push(fdi !== undefined && fdi < 30 ? 'maxillary-alveolar-process' : 'mandibular-alveolar-process');
  if (side) candidates.push(`${key}-${side}`);
  candidates.push(key, `${key}-right`);
  return candidates.find((c) => registry.get(c));
}
