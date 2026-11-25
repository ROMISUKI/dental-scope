import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { Registry } from './src/anatomy/registry.ts';
import type { Manifest } from './src/anatomy/types.ts';
import { descriptionGaps } from './src/content/descriptionCoverage.ts';
import { triangleBudgetGaps } from './src/anatomy/triangleBudgets.ts';
import { aboutHtml } from './src/app/about.ts';
import { guideHtml, GUIDE_PAGES } from './src/app/guide.ts';
import source from './offline-source.json' with { type: 'json' };
import { replacementLabel, toothSourceNotes } from './src/content/toothfairy3.ts';

const jsonForHtml = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

function standalone(): Plugin {
  return {
    name: 'dental-scope-standalone',
    enforce: 'post',
    transformIndexHtml(html) {
      const icon = `data:image/svg+xml;base64,${readFileSync('public/favicon.svg').toString('base64')}`;
      return html.replace('<html lang="en">', '<html lang="zh">').replace(/<!-- seo:[^>]*-->/, '<title>Dental Scope · 32牙柔光精修 + 开髓练习一体版</title>')
        .replace(/<link\b[^>]*>/g, (tag) => tag.includes('rel="icon"') || tag.includes('rel="preload"') ? '' : tag)
        .replace('</head>', `<link rel="icon" href="${icon}"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'; font-src data:; img-src data: blob:; object-src 'none'; base-uri 'none'"></head>`);
    },
    generateBundle(_options, bundle) {
      const manifest = JSON.parse(readFileSync('public/models/manifest.json', 'utf8')) as Manifest;
      const gaps = descriptionGaps(new Registry(manifest));
      if (gaps.length) throw new Error(`Missing anatomy descriptions:\n${gaps.join('\n')}`);
      const heavy = triangleBudgetGaps(manifest);
      if (heavy.length) throw new Error(`Tooth triangle budgets:\n${heavy.join('\n')}`);
      const modelRoot = resolve('public/models');
      const models = Object.fromEntries(readdirSync(modelRoot, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith('.glb'))
        .map(entry => {
          const path = resolve(entry.parentPath, entry.name);
          return [relative(modelRoot, path).replaceAll('\\', '/'), readFileSync(path).toString('base64')];
        }));
      const cleanPage = (html: string) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<link\b[^>]*>/g, '')
        .replace(/<p class="langs"[^>]*>[\s\S]*?<\/p>/, (tag) => tag.replace(/<a\b[^>]*lang="(?:sv|de|es|la)"[^>]*>[^<]*<\/a>\s*·?\s*/g, '').replace(/·\s*<\/p>/, '</p>'));
      const documents: Record<string, string> = {};
      for (const lang of ['en', 'zh'] as const) {
        const pages = GUIDE_PAGES.filter(page => page.lang === lang);
        const label = lang === 'zh' ? '全部牙齿与结构阅读页' : 'All tooth and anatomy reading pages';
        const directory = `<section><h2>${label}</h2><ul>${pages.map(page => `<li><a href="/${page.path}">${page.subject.names[lang]}</a></li>`).join('')}</ul></section><p>Offline Chinese / English adaptation · 离线中英双语适配 / 署名：段小段 · <a href="/licenses/">Licences / 许可</a> · <a href="/sources/">Sources / 来源</a></p>`;
        documents[`about/${lang === 'en' ? '' : 'zh/'}`] = cleanPage(aboutHtml('', '/', '', lang)).replace('</main>', () => `${directory}</main>`);
      }
      for (const page of GUIDE_PAGES.filter(page => page.lang === 'en' || page.lang === 'zh')) documents[page.path] = cleanPage(guideHtml(page, '', '/'));
      const esc = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
      const textPage = (title: string, text: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)}</title><style>body{max-width:900px;margin:24px auto;padding:16px;font:16px/1.6 system-ui}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>${esc(title)}</h1><pre>${esc(text)}</pre></html>`;
      documents['sources/'] = textPage('解剖来源 / Anatomy sources', readFileSync('TOOTHFAIRY3-LICENSE.md', 'utf8') + '\n\n' + readFileSync('docs/sources.md', 'utf8') + '\n\n' + readFileSync('docs/assets.md', 'utf8'));
      for (const [path, html] of Object.entries(documents)) {
        const lang = path.includes('/zh/') ? 'zh' : 'en';
        const fdi = /(?:^|\/)teeth\/(\d{2})-/.exec(path)?.[1];
        const notes = toothSourceNotes(manifest, lang, fdi ? Number(fdi) : undefined);
        const notice = `<section style="border:1px solid #a89d88;padding:12px;margin:16px 0;font:14px/1.5 system-ui"><strong>${esc(replacementLabel(manifest, lang) ?? '')}</strong>${notes.map(note => `<p>${esc(note)}</p>`).join('')}</section>`;
        documents[path] = html.replace(/(<main\b[^>]*>)/, `$1${notice}`);
      }
      const thirdParty = [
        ['React', 'node_modules/react/LICENSE'], ['React DOM', 'node_modules/react-dom/LICENSE'],
        ['Scheduler', 'node_modules/scheduler/LICENSE'], ['Three.js', 'node_modules/three/LICENSE'],
        ['three-mesh-bvh', 'node_modules/three-mesh-bvh/LICENSE'], ['Zustand', 'node_modules/zustand/LICENSE'],
        ['Meshoptimizer decoder (bundled by Three.js)', 'node_modules/meshoptimizer/LICENSE.md'],
        ['Inter Tight', 'node_modules/@fontsource/inter-tight/LICENSE'], ['JetBrains Mono', 'node_modules/@fontsource/jetbrains-mono/LICENSE'],
        ['Source Serif 4', 'node_modules/@fontsource-variable/source-serif-4/LICENSE'],
      ].map(([name, path]) => `${name}\n\n${readFileSync(path, 'utf8')}`).join('\n\n----------------------------------------\n\n');
      documents['licenses/'] = textPage('许可 / Licences', readFileSync('TOOTHFAIRY3-LICENSE.md', 'utf8') + '\n\n' + readFileSync('LICENSE', 'utf8') + '\n\n' + readFileSync('CREDITS.md', 'utf8') + '\n\n' + thirdParty);
      const endoRoot = resolve('public/endo');
      const endoCatalog = JSON.parse(readFileSync(resolve(endoRoot, 'catalog.json'), 'utf8')) as unknown;
      const endoModels = Object.fromEntries(
        readdirSync(endoRoot, { withFileTypes: true })
          .filter(entry => entry.isFile() && entry.name.endsWith('.endo.gz'))
          .map(entry => {
            const tid = entry.name.replace(/^tooth-/, '').replace(/\.endo\.gz$/, '');
            return [tid, readFileSync(resolve(endoRoot, entry.name)).toString('base64')];
          }),
      );
      const endoNotices = readFileSync(resolve(endoRoot, 'notices.txt'), 'utf8');
      const endoData = { catalog: endoCatalog, models: endoModels, notices: endoNotices };
      const data = { manifest, models, documents, sourceCommit: source.commit };
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset' || typeof html.source !== 'string') throw new Error('Missing HTML entry');
      const scripts: string[] = [];
      let output = html.source.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (_tag, path: string) => {
        const js = bundle[path.replace(/^\.\//, '').replace(/^\//, '')];
        if (!js || js.type !== 'chunk') throw new Error(`Unbundled script: ${path}`);
        scripts.push(`<script>${js.code.replace(/<\/script/gi, '<\\/script')}</script>`);
        return '';
      }).replace(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/g, (_tag, path: string) => {
        const css = bundle[path.replace(/^\.\//, '').replace(/^\//, '')];
        if (!css || css.type !== 'asset') throw new Error(`Unbundled CSS: ${path}`);
        const text = typeof css.source === 'string' ? css.source : Buffer.from(css.source).toString('utf8');
        return `<style>${text}</style>`;
      });
      // Put data before the classic IIFE so file:// needs neither module imports nor fetch.
      output = output.replace('<div id="root"></div>', () => `<div id="root"></div><script id="ds-offline-data" type="application/json">${jsonForHtml(data)}</script><script id="ds-endo-data" type="application/json">${jsonForHtml(endoData)}</script>`);
      output = output.replace('</body>', () => `${scripts.join('\n')}</body>`);
      if (/<script\b[^>]*\bsrc=|<link\b[^>]*rel="(?:stylesheet|modulepreload)"/.test(output)) throw new Error('External runtime dependency in standalone HTML');
      for (const key of Object.keys(bundle)) delete bundle[key];
      this.emitFile({ type: 'asset', fileName: 'Dental-Scope-32牙柔光开髓一体版.html', source: output });
    },
  };
}

export default defineConfig({
  base: './', publicDir: false,
  plugins: [react(), standalone()],
  build: {
    outDir: 'dist-offline', target: 'es2022', assetsInlineLimit: 100_000_000,
    modulePreload: false, reportCompressedSize: false,
    rollupOptions: { output: { format: 'iife' } },
  },
});
