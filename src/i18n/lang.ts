/** Interface languages. English is the default; Swedish, German, Spanish and Latin are full translations. */
export type Lang = 'en' | 'sv' | 'de' | 'es' | 'la' | 'zh';

// Legacy translations remain in the source for upstream regression tests; the offline UI exposes only these two.
export const LANGS: readonly Lang[] = ['en', 'sv', 'de', 'es', 'la', 'zh'];
export const UI_LANGS: readonly Lang[] = ['zh', 'en'];
export const DEFAULT_LANG: Lang = 'en';

/** Each language's name in its own language (for the switcher). */
export const LANG_NATIVE: Record<Lang, string> = { en: 'English', sv: 'Svenska', de: 'Deutsch', es: 'Español', la: 'Latina', zh: '中文' };

export const isLang = (v: unknown): v is Lang => (UI_LANGS as readonly unknown[]).includes(v);
