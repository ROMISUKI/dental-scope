/** Actual installed Chrome/Edge, file://, network offline, real WebGL. No rendering or app-state stubs. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, expect as baseExpect } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { zh } from '../src/i18n/zh.ts';
import { PERMANENT_FDI, typeOf, archOf, sideOf } from '../src/anatomy/notation.ts';
import { toothNameIn } from '../src/i18n/anatomy.ts';
import { tourForManifest } from '../src/app/tour.ts';
import { Registry } from '../src/anatomy/registry.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artifact = resolve(process.argv[2] ?? join(root, 'dist-offline/Dental-Scope-ToothFairy3-32牙版.html'));
const bytes = readFileSync(artifact);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const output = join(root, 'qa-results', `offline-${sha256.slice(0, 12)}`);
mkdirSync(output, { recursive: true });
const report = { artifact, bytes: bytes.length, sha256, started: new Date().toISOString(), integrity: {}, browsers: [] };
const save = () => writeFileSync(join(output, 'verification.json'), JSON.stringify(report, null, 2));
const expect = baseExpect.configure({ timeout: 45_000 });

const html = bytes.toString('utf8');
const embedded = JSON.parse(/<script id="ds-offline-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
assert.equal(Object.keys(embedded.models).length, 35);
for (const [file, data] of Object.entries(embedded.models)) {
  assert.deepEqual(Buffer.from(data, 'base64'), readFileSync(join(root, 'public/models', file)), file);
}
assert.deepEqual(embedded.manifest, JSON.parse(readFileSync(join(root, 'public/models/manifest.json'), 'utf8')));
assert(!/<script\b[^>]*\bsrc=/.test(html), 'external script');
assert(!/<link\b[^>]*rel="(?:stylesheet|modulepreload|preload)"/.test(html), 'external stylesheet or preload');
assert(embedded.documents['about/'].includes('段小段'));
assert(embedded.documents['about/zh/'].includes('段小段'));
assert(html.indexOf('<meta charset="UTF-8"') < 1024, 'file encoding must be declared before the large embedded data');
const registry = new Registry(embedded.manifest);
const tour = tourForManifest(embedded.manifest);
const geometryReceipt = JSON.parse(readFileSync(join(root, 'references/toothfairy3-geometry-verification.json'), 'utf8'));
assert.equal(geometryReceipt.status, 'passed');
assert.equal(createHash('sha256').update(Buffer.from(embedded.models['core.glb'], 'base64')).digest('hex'), geometryReceipt.coreAssetSha256);
assert.deepEqual(embedded.manifest.replacement.completed, geometryReceipt.completed);
assert.deepEqual(embedded.manifest.replacement.pending, geometryReceipt.pending);
for (const receipt of geometryReceipt.receipts) {
  const data = Buffer.from(embedded.models[`teeth/tooth-${receipt.tooth}.glb`], 'base64');
  assert.equal(createHash('sha256').update(data).digest('hex'), receipt.assetSha256, 'Embedded tooth differs from the actual closed-solid/topology verified GLB');
}
let internalLinks = 0;
for (const text of Object.values(embedded.documents)) {
  assert(!/<script\b/.test(text), 'reading page has runtime script');
  assert(!/lang="(?:sv|de|es|la)"/.test(text), 'retired reading language');
  for (const [, href] of text.matchAll(/href="([^"]*)"/g)) {
    if (/^(?:https?:|mailto:|#)/.test(href)) continue;
    const path = new URL(href, 'https://offline.invalid/').pathname.replace(/^\//, '');
    const tooth = /^tooth\/(\d{2})(?:\/dissect)?\/?$/.exec(path);
    const structure = /^structure\/([a-z0-9-]+)\/?$/.exec(path);
    assert(!path || embedded.documents[path] || (tooth && registry.get(`tooth-${tooth[1]}`)) || (structure && registry.get(structure[1])), `unresolved embedded link: ${href}`);
    internalLinks++;
  }
}
report.integrity = { sourceCommit: embedded.sourceCommit, embeddedGlbsMatchBuildInputs: 35, manifestIdentical: true,
  replaced: geometryReceipt.completed, pending: geometryReceipt.pending, sourcePulpTopologyVerified: true,
  embeddedDocuments: Object.keys(embedded.documents).length, resolvedInternalReadingLinks: internalLinks };
save();

for (const channel of ['chrome', 'msedge']) {
  const result = { channel, steps: [], pageErrors: [], consoleErrors: [], externalRequests: [] };
  report.browsers.push(result);
  const browser = await chromium.launch({ channel, headless: true });
  result.version = browser.version();
  const context = await browser.newContext({ offline: true, reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  page.on('pageerror', error => result.pageErrors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') result.consoleErrors.push(message.text()); });
  page.on('request', request => { if (/^https?:/.test(request.url())) result.externalRequests.push(request.url()); });
  await page.addInitScript(() => {
    localStorage.setItem('ds.guide.seen.v1', 'seen');
    localStorage.setItem('ds.quiz.new.seen.v1', 'seen');
    localStorage.setItem('ds.railPeek', '1');
  });
  const run = async (name, action) => {
    const started = Date.now();
    const item = { name, status: 'running' };
    result.steps.push(item); save();
    try { item.details = await action(); item.status = 'passed'; }
    catch (error) { item.status = 'failed'; item.error = String(error); throw error; }
    finally { item.milliseconds = Date.now() - started; save(); console.log(`${channel}: ${item.status} ${name}`); }
  };
  const shot = async name => { await page.screenshot({ path: join(output, `${channel}-${name}.png`) }); };
  const reset = async () => { await page.locator('.ds-reset-all').click(); await expect(page.locator('.ds-detail-title')).toHaveCount(0); };
  const route = async path => { await page.evaluate(path => { location.hash = path; }, path); };
  const search = async (query, m) => {
    await page.locator('[data-tour="search"]:visible').first().click();
    const input = page.getByRole('combobox', { name: m.searchAnatomy, exact: true });
    await input.fill(query); await expect(page.locator('#ds-search-results [role="option"]').first()).toBeVisible();
    await input.press('Enter');
  };
  const scene = async fdi => page.evaluate(fdi => {
    // Read the real engine through React's context. Do not call actions or substitute state/rendering.
    const element = document.querySelector('.ds-app');
    let fiber = element?.[Object.keys(element).find(key => key.startsWith('__reactFiber$'))];
    let engine;
    while (fiber) { if (fiber.memoizedProps?.value?.engine) { engine = fiber.memoizedProps.value.engine; break; } fiber = fiber.return; }
    if (!engine?.renderer) return null;
    const layers = fdi ? engine.registry.manifest.teeth[String(fdi)].layers.map(layer => `${layer}-${fdi}`) : [];
    return {
      renderedTriangles: engine.renderer.info.render.triangles,
      renderCalls: engine.renderer.info.render.calls,
      loadedTeeth: [...engine.loadedTeeth], entries: engine.entries.size,
      camera: engine.rig.camera.position.toArray(),
      jaw: engine.jawCur, boardPhase: engine.phaseCur,
      layers: layers.map(key => {
        const entry = engine.entries.get(key), geometry = entry?.mesh.geometry;
        return { key, vertices: geometry?.attributes.position.count ?? 0, triangles: (geometry?.index?.count ?? 0) / 3,
          expectedTriangles: engine.registry.manifest.meshes[key]?.triangles, visible: entry?.mesh.visible, visual: entry?.visual,
          finite: !!geometry?.boundingBox && [...geometry.boundingBox.min.toArray(), ...geometry.boundingBox.max.toArray()].every(Number.isFinite) };
      }),
    };
  }, fdi);
  try {
    await run('file URL boots offline with real geometry', async () => {
      await page.goto(pathToFileURL(artifact).href);
      await expect(page.getByRole('heading', { name: 'Dental Scope', exact: true })).toBeVisible();
      await expect(page.locator('.ds-loading')).toHaveCount(0);
      await expect.poll(async () => (await scene())?.renderedTriangles ?? 0).toBeGreaterThan(1000);
       const data = await scene(); assert(data.entries > 100); await shot('chinese-overview'); return data;
    });
    for (const [lang, m] of [['zh', zh], ['en', en]]) {
      await run(`${lang}: language, search and history`, async () => {
        await page.locator(`.ds-lang [role="radio"][lang="${lang}"]`).click();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('.ds-lang [role="radio"]')).toHaveCount(2);
        await search(lang === 'zh' ? '牙齿42' : 'fdi 42', m);
        await expect(page.locator('.ds-detail-title')).toHaveText(toothNameIn(typeOf(42), archOf(42), sideOf(42), lang));
        await search(lang === 'zh' ? '牙齿36' : 'fdi 36', m);
        await expect(page).toHaveURL(/#\/tooth\/36\/$/);
        await page.goBack(); await expect(page).toHaveURL(/#\/tooth\/42\/$/);
        await page.goForward(); await expect(page).toHaveURL(/#\/tooth\/36\/$/);
        await expect(page.locator('.ds-detail-body')).toContainText(lang === 'zh' ? '神经支配' : 'Nerve supply');
      });
      await run(`${lang}: all 32 teeth, five dissection levels and source triangle counts`, async () => {
        const teeth = [];
        for (const fdi of PERMANENT_FDI) {
          await route(`/tooth/${fdi}/`);
          await expect(page.locator('.ds-detail-title')).toHaveText(toothNameIn(typeOf(fdi), archOf(fdi), sideOf(fdi), lang));
          const scanned = embedded.manifest.replacement.completed.includes(fdi);
          await expect(page.locator('[data-testid="tooth-source-note"]')).toContainText(lang === 'zh' ? scanned ? '已替换：ToothFairy3' : '未替换：' : scanned ? 'Replaced: paired ToothFairy3' : 'NOT REPLACED:');
          await page.getByRole('button', { name: m.exploreInside, exact: true }).click();
          await expect(page).toHaveURL(new RegExp(`#/tooth/${fdi}/dissect$`));
          for (let level = 0; level < 5; level++) {
            const button = page.locator(`[data-tour="dissect-${level}"]`);
            await button.click(); await expect(button).toHaveAttribute('aria-checked', 'true');
          }
          await expect.poll(async () => (await scene(fdi))?.loadedTeeth.includes(fdi)).toBe(true);
          const data = await scene(fdi);
          for (const layer of data.layers) {
            assert(layer.vertices > 0 && layer.finite, `${fdi}: ${layer.key}`);
            assert.equal(layer.triangles, layer.expectedTriangles, `${fdi}: verified build triangle count ${layer.key}`);
          }
          assert(data.layers.some(layer => layer.key.startsWith('canal-') && layer.visible), `${fdi}: no visible canal`);
          assert(data.renderedTriangles > 0, `${fdi}: no rendered triangles`);
          if (lang === 'zh') await shot(`tooth-${fdi}-canals`);
          teeth.push({ fdi, layerCount: data.layers.length, triangles: data.layers.reduce((sum, layer) => sum + layer.triangles, 0) });
          await page.locator('[data-tour="back-mouth"]').click();
        }
        return teeth;
      });
      await run(`${lang}: sections, tissue separation, surfaces, camera and visibility`, async () => {
        await route('/tooth/36/dissect');
        await expect(page.locator('[data-tour="dissect-0"]')).toBeVisible();
        await page.getByRole('slider', { name: m.separateLayers, exact: true }).fill('0.8');
        await expect(page.getByRole('slider', { name: m.separateLayers, exact: true })).toHaveValue('0.8');
        await page.getByRole('button', { name: m.section, exact: true }).click();
        const planes = page.getByRole('radiogroup', { name: m.sectionPlane, exact: true }).getByRole('radio');
        for (let i = 0; i < 4; i++) { await planes.nth(i).click(); await expect(planes.nth(i)).toHaveAttribute('aria-checked', 'true'); }
        await page.getByRole('slider', { name: m.sectionPosition, exact: true }).fill('0.25');
        await page.getByRole('button', { name: m.flipSection, exact: true }).click();
        await shot(`${lang}-section`);
        await page.getByRole('button', { name: m.section, exact: true }).click();
        await page.getByRole('button', { name: m.labels, exact: true }).click();
        await page.getByRole('button', { name: m.labels, exact: true }).click();
        await page.locator('[data-tour="back-mouth"]').click();
        await expect(page.locator('[data-tour="surface-features-toggle"]')).toBeDisabled();
        const surfaceViews = page.locator('[data-tour^="surface-view-"]');
        assert.equal(await surfaceViews.count(), 5);
        for (const view of await surfaceViews.all()) await view.click();
        for (const fdi of [18, 28, 33, 38, 48]) {
          await route(`/tooth/${fdi}/dissect`);
          await expect(page.getByTestId('tooth-source-note')).toContainText('F037');
          await page.getByRole('button', { name: m.section, exact: true }).click();
          await page.getByRole('slider', { name: m.sectionPosition, exact: true }).fill('0.44');
          await expect(page.getByRole('slider', { name: m.sectionPosition, exact: true })).toHaveValue('0.44');
          await shot(`${lang}-tooth-${fdi}-section`);
          await page.getByRole('button', { name: m.section, exact: true }).click();
        }
        await reset();
        const cameraButtons = page.locator('.ds-views:visible button');
        assert.equal(await cameraButtons.count(), 8);
        for (const button of await cameraButtons.all()) { await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true'); }
        await page.getByRole('button', { name: m.zoomIn, exact: true }).click();
        await page.getByRole('button', { name: m.zoomOut, exact: true }).click();
        await page.getByRole('button', { name: m.autoRotate, exact: true }).click();
        await expect(page.getByRole('button', { name: m.autoRotate, exact: true })).toHaveAttribute('aria-pressed', 'true');
        await reset();
        await page.getByRole('slider', { name: m.dissectAnatomy, exact: true }).fill('2');
        await expect.poll(async () => (await scene())?.boardPhase ?? 0).toBeGreaterThan(0.99);
        await shot(`${lang}-laid-out`); await reset();
      });
      await run(`${lang}: development, nerve/vessel/sinus presets and jaw movement`, async () => {
        for (const stage of ['infant', 'toddler', 'primary', 'early-mixed', 'incisor-transition', 'late-mixed', 'permanent']) {
          await page.locator(`[data-tour="development-${stage}"]`).click();
          await expect(page.locator(`[data-tour="development-${stage}"]`)).toHaveAttribute('aria-pressed', 'true');
          await expect(page.locator('.ds-development-panel h2')).not.toBeEmpty();
        }
        for (const box of await page.locator('.ds-development-tools input').all()) { await box.uncheck(); await box.check(); }
        await shot(`${lang}-development`);
        await page.locator('[data-tour="development-adult"]').click();
        for (const preset of ['vessels', 'sinuses', 'nerves']) {
          await page.locator(`[data-tour="preset-${preset}"]`).click();
          await expect(page.locator(`[data-tour="preset-${preset}"]`)).toHaveAttribute('aria-checked', 'true');
          assert((await scene()).renderedTriangles > 0);
        }
        await reset();
        await page.getByRole('button', { name: lang === 'zh' ? '下颌运动' : 'Jaw movement', exact: true }).click();
        const opening = page.locator('#jaw-opening'); await opening.fill('0.75');
        await expect.poll(async () => (await scene())?.jaw ?? 0).toBeGreaterThan(0.7);
        await shot(`${lang}-jaw`); await reset();
      });
      await run(`${lang}: quiz submit, reveal, shuffle and restore`, async () => {
        await page.getByRole('radio', { name: m.mode.quiz, exact: true }).click();
        await expect(page.locator('.ds-quiz')).toBeVisible();
        const prompt = await page.locator('.ds-quiz-prompt-name').textContent();
        await page.getByLabel(m.quizPickByPosition).selectOption({ index: 1 });
        await expect(page.locator('.ds-quiz-answer')).toHaveCount(0);
        await expect(page).toHaveURL(/#\/$/);
        await page.getByRole('button', { name: m.quizSubmit, exact: true }).click();
        await expect(page.locator('.ds-quiz-answer')).toContainText(prompt);
        await page.getByRole('button', { name: m.quizNext, exact: true }).click();
        await page.locator('.ds-quiz-tools button').filter({ hasText: m.quizShuffle }).click();
        await page.getByRole('button', { name: m.quizShowAnswer, exact: true }).click();
        await expect(page.locator('.ds-quiz-guide')).toHaveAttribute('data-state', 'revealed');
        await shot(`${lang}-quiz`);
        await page.getByRole('button', { name: m.quizExit, exact: true }).first().click();
        await expect(page.locator('.ds-quiz')).toHaveCount(0);
      });
      await run(`${lang}: all ${tour.length} guide steps with real WebGL`, async () => {
        await reset();
        await page.evaluate(() => {
          window.__qaTourSteps = [];
          window.__qaTourObserver = new MutationObserver(() => {
            const step = document.querySelector('.ds-tour-card')?.getAttribute('data-step');
            if (step && window.__qaTourSteps.at(-1) !== step) window.__qaTourSteps.push(step);
          });
          window.__qaTourObserver.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-step'] });
        });
        await page.getByRole('button', { name: lang === 'zh' ? '重播导览' : 'Replay guide', exact: true }).click();
        await page.locator('.ds-tour-card').getByRole('button', { name: m.pause, exact: true }).click();
        await page.locator('.ds-tour-card select').selectOption('welcome');
        await expect(page.locator('#ds-tour-body')).not.toHaveText(lang === 'zh' ? '正在准备演示…' : 'Preparing the demonstration…');
        await page.locator('.ds-tour-card').getByRole('button', { name: '2×', exact: true }).click();
        await page.locator('.ds-tour-card').getByRole('button', { name: lang === 'zh' ? '隐藏导览' : 'Hide guide', exact: true }).click();
        await expect(page.locator('.ds-tour-card')).toBeHidden();
        await page.getByRole('button', { name: lang === 'zh' ? '显示导览' : 'Show guide', exact: true }).click();
        await page.locator('.ds-tour-card').getByRole('button', { name: lang === 'zh' ? '继续' : 'Resume', exact: true }).click();
        await expect(page.locator('.ds-tour-card')).toHaveCount(0, { timeout: 180_000 });
        const seen = await page.evaluate(() => { window.__qaTourObserver.disconnect(); return window.__qaTourSteps; });
        // The final finish action intentionally closes the guide in the same React update;
        // assert its actual reset result, not a caption that should no longer exist.
        assert.deepEqual(seen.filter(step => step !== 'ready'), tour.filter(step => step.action !== 'finish').map(step => step.id));
        await expect(page.locator('.ds-detail-title')).toHaveCount(0);
        assert.equal((await scene()).boardPhase, 0);
        await shot(`${lang}-guide`);
        return { narratedSteps: seen, completion: 'ready action closes guide and resets real scene', renderingStubbed: false };
      });
      await run(`${lang}: embedded About, reading-page navigation, source and licence`, async () => {
        await route('/tooth/36/dissect');
        await expect(page.locator('[data-tour="dissect-0"]')).toBeVisible();
        await page.getByRole('button', { name: m.aboutAria, exact: true }).click();
        const about = page.getByRole('dialog', { name: m.aboutTitle, exact: true });
        await expect(about).toContainText('段小段');
        await about.getByRole('link', { name: m.aboutGuide, exact: true }).click();
        await expect(page.locator('.ds-document-dialog')).toBeVisible();
        const frame = page.frameLocator('.ds-document-dialog iframe');
        await expect(frame.locator('html')).toHaveAttribute('lang', lang);
        await expect(frame.locator('body')).toContainText('段小段');
        const reading = frame.locator('a[href*="teeth/36-mandibular-left-first-molar/"]');
        await reading.click();
        await expect(frame.getByRole('heading', { level: 1 })).toHaveText(toothNameIn(typeOf(36), archOf(36), sideOf(36), lang));
        await page.goBack(); await expect(frame.locator('body')).toContainText('段小段');
        await page.locator('.ds-document-bar button').click();
        await expect(page).toHaveURL(/#\/tooth\/36\/dissect$/);
        await page.getByRole('button', { name: m.aboutAria, exact: true }).click();
        await expect(about.locator('.ds-about-foot a[href="#/docs/licenses/"]')).toContainText('CC BY-NC-SA 4.0');
        await about.locator('.ds-about-foot a[href="#/docs/licenses/"]').click();
        await expect(page.frameLocator('.ds-document-dialog iframe').locator('body')).toContainText('MIT License');
        await expect(page.frameLocator('.ds-document-dialog iframe').locator('body')).toContainText('CC BY-NC-SA 4.0');
        await page.locator('.ds-document-bar button').click();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
      });
    }
    await run('preferences survive reload; narrow layout is operable', async () => {
      await page.locator('.ds-lang [lang="en"]').click();
      await page.getByRole('button', { name: en.toDark, exact: true }).click();
      await page.getByRole('radio', { name: 'UNI', exact: true }).first().click();
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.getByRole('radio', { name: 'UNI', exact: true }).first()).toHaveAttribute('aria-checked', 'true');
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('.ds-mobile-bar')).toBeVisible();
      await page.locator('[data-tour="search"]:visible').first().click();
      await page.getByRole('combobox', { name: en.searchAnatomy, exact: true }).fill('fdi 36');
      await page.getByRole('combobox', { name: en.searchAnatomy, exact: true }).press('Enter');
      await expect(page.getByRole('button', { name: en.exploreInside, exact: true })).toBeInViewport();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await shot('phone');
      await page.locator('.ds-lang-select:visible').selectOption('zh');
      await expect(page.locator('.ds-detail-title')).toHaveText('下颌左侧第一磨牙');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await shot('phone-chinese');
    });
    await run('zero startup/runtime network dependencies and no browser errors', async () => {
      assert.deepEqual(result.externalRequests, []);
      assert.deepEqual(result.pageErrors, []);
      assert.deepEqual(result.consoleErrors, []);
      const resources = await page.evaluate(() => performance.getEntriesByType('resource').filter(item => /^https?:/.test(item.name)).map(item => item.name));
      assert.deepEqual(resources, []);
    });
    result.status = 'passed';
  } catch (error) {
    result.status = 'failed'; result.error = String(error); await shot('failure');
  } finally { await browser.close(); save(); }
}
report.finished = new Date().toISOString(); save();
console.log(JSON.stringify({ artifact, sha256, report: join(output, 'verification.json'), browsers: report.browsers.map(({ channel, status, error }) => ({ channel, status, error })) }, null, 2));
if (report.browsers.some(result => result.status !== 'passed')) process.exitCode = 1;
