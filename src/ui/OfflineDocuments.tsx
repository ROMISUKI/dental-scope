import { useEffect, useRef, useState } from 'react';
import { offlineBundle } from '../app/offline';
import { actions } from '../state/store';
import { isLang, useT } from '../i18n';
import { IconClose } from './icons';

const currentHash = () => location.hash;

/** Original text-first pages, embedded in the same file. Internal links never leave it. */
export function OfflineDocuments() {
  const [hash, setHash] = useState(currentHash);
  const previousScene = useRef('#/');
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const m = useT();
  const parts = hash.replace(/^#\/docs\//, '').split('#');
  const anchor = parts[1];
  const key = decodeURI(parts[0]);
  const html = hash.startsWith('#/docs/') ? offlineBundle()?.documents[key] : undefined;

  useEffect(() => {
    const update = () => setHash(currentHash());
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    window.addEventListener('ds:navigation', update);
    return () => { window.removeEventListener('hashchange', update); window.removeEventListener('popstate', update); window.removeEventListener('ds:navigation', update); };
  }, []);
  useEffect(() => {
    if (html) {
      actions.openAbout(false);
      actions.openControls(false);
      const lang = /<html lang="(en|zh)"/.exec(html)?.[1];
      if (isLang(lang) && key !== 'sources/' && key !== 'licenses/') actions.setLang(lang);
      if (!dialog.current?.open) dialog.current?.showModal();
      if (anchor) frame.current?.contentDocument?.getElementById(decodeURIComponent(anchor))?.scrollIntoView();
    } else {
      previousScene.current = hash || '#/';
      dialog.current?.close();
    }
  }, [html, hash, anchor, key]);

  const close = () => { if (location.hash.startsWith('#/docs/')) location.hash = previousScene.current; };
  const connectLinks = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.addEventListener('click', (event) => {
      const link = (event.target as Element).closest('a');
      if (!link) return;
      const href = link.getAttribute('href') ?? '';
      if (/^https?:\/\//i.test(href)) { link.target = '_blank'; link.rel = 'noopener noreferrer'; return; }
      event.preventDefault();
      if (href.startsWith('#')) { doc.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView(); return; }
      const url = new URL(href, 'https://offline.invalid/');
      const lang = url.searchParams.get('lang');
      if (isLang(lang)) actions.setLang(lang);
      const path = decodeURI(url.pathname.replace(/^\//, ''));
      if (offlineBundle()?.documents[path]) location.hash = `/docs/${path}${url.hash}`;
      else location.hash = url.pathname;
    });
    if (anchor) doc.getElementById(decodeURIComponent(anchor))?.scrollIntoView();
  };

  if (!offlineBundle()) return null;
  return <dialog ref={dialog} className="ds-document-dialog ds-panel" onCancel={(e) => { e.preventDefault(); close(); }} aria-label={m.aboutGuide}>
    <div className="ds-document-bar"><strong>Dental Scope</strong><button type="button" className="ds-icon-btn" onClick={close} aria-label={m.close}><IconClose /></button></div>
    {html && <iframe ref={frame} key={key} srcDoc={html} title={m.aboutGuide} onLoad={connectLinks} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" />}
  </dialog>;
}
