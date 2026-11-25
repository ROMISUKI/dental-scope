/* global document */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const htmlPath = resolve(root, 'dist-offline/Dental-Scope-32牙柔光开髓一体版.html');
const outDir = resolve(root, 'qa-results/arch-beauty');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-stage canvas', { timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('.ds-loading'), { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);

  const skip = page.getByRole('button', { name: /跳过导览|Skip tour/ });
  if (await skip.isVisible().catch(() => false)) {
    await skip.click();
    await page.waitForTimeout(500);
  }

  // 1. Overview with gums & bone (check jaw fit)
  await page.screenshot({ path: resolve(outDir, 'arch-05-overview-gums.png') });
  console.log('Captured arch-05-overview-gums.png');

  // 2. Switch to "牙齿" preset (front view) + zoom in twice so we see full teeth clearly
  await page.locator('button', { hasText: /^牙齿$/ }).first().click();
  await page.waitForTimeout(900);
  const zoomIn = page.locator('button[aria-label="放大"], button[title="放大"]');
  if (await zoomIn.first().isVisible().catch(() => false)) {
    await zoomIn.first().click();
    await page.waitForTimeout(300);
    await zoomIn.first().click();
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: resolve(outDir, 'arch-01-front.png') });
  console.log('Captured arch-01-front.png');

  // 3. Left profile view (Curve of Spee & occlusion)
  await page.locator('button[title*="左侧"], button[aria-label*="左侧"]').first().click();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: resolve(outDir, 'arch-02-left-profile.png') });
  console.log('Captured arch-02-left-profile.png');

  // 4. Upper occlusal view (arch continuity & occlusal table)
  await page.locator('button[title*="上颌牙弓"], button[aria-label*="上颌牙弓"]').first().click();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: resolve(outDir, 'arch-03-occlusal-upper.png') });
  console.log('Captured arch-03-occlusal-upper.png');

  // 5. Lower occlusal view
  await page.locator('button[title*="下颌牙弓"], button[aria-label*="下颌牙弓"]').first().click();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: resolve(outDir, 'arch-04-occlusal-lower.png') });
  console.log('Captured arch-04-occlusal-lower.png');

  // 6. Practice -> Tooth Identification board (check porcelain smoothness on roots & crowns!)
  await page.getByRole('radio', { name: /练习|Practice/ }).click();
  await page.waitForTimeout(1400);
  await page.screenshot({ path: resolve(outDir, 'arch-06-quiz-board.png') });
  console.log('Captured arch-06-quiz-board.png');

  console.log('Console/Page errors:', errors.length);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
