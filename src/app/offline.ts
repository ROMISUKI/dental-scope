import type { Manifest } from '../anatomy/types';

/** Only the standalone build supplies this data; normal development keeps staged HTTP loading. */
export interface OfflineBundle {
  manifest: Manifest;
  models: Record<string, string>;
  documents: Record<string, string>;
  sourceCommit: string;
}

let embedded: OfflineBundle | null | undefined;
export function offlineBundle(): OfflineBundle | null {
  if (embedded === undefined) {
    const element = typeof document === 'undefined' ? null : document.getElementById('ds-offline-data');
    embedded = element ? JSON.parse(element.textContent) as OfflineBundle : null;
  }
  return embedded;
}

export function decodeModel(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
