/* global document */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const htmlPath = resolve(root, 'dist-offline/Dental-Scope-32牙柔光开髓一体版.html');
const outDir = resolve(root, 'qa-results/verify-screenshots');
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
  await page.waitForTimeout(1200);

  // Skip guided tour cleanly
  const skipTour = page.getByRole('button', { name: /跳过导览|Skip tour/ });
  if (await skipTour.isVisible().catch(() => false)) {
    await skipTour.click();
    await page.waitForTimeout(600);
  }

  // 1. Switch to "牙齿" preset to inspect all 32 smooth teeth clearly!
  await page.locator('button', { hasText: /^牙齿$/ }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: resolve(outDir, '01-explore-32-teeth.png') });
  console.log('Captured 01-explore-32-teeth.png');

  // 2. Search tooth 17 (formerly super rough 8k voxel mesh, now smooth F025 28k!) + check "进入该牙开髓练习" button
  await page.locator('.ds-search-trigger').click();
  await page.locator('[data-tour="search-input"]').fill('17');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: resolve(outDir, '02-explore-tooth-17-detail.png') });
  console.log('Captured 02-explore-tooth-17-detail.png');

  // 3. Search tooth 38 (smoothed wisdom tooth) and dissect inside
  await page.locator('.ds-search-trigger').click();
  await page.locator('[data-tour="search-input"]').fill('38');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  const exploreInside = page.locator('[data-tour="explore-inside"]');
  if (await exploreInside.isVisible().catch(() => false)) {
    await exploreInside.click();
    await page.waitForTimeout(1400);
  }
  await page.screenshot({ path: resolve(outDir, '03-explore-wisdom-38-smooth.png') });
  console.log('Captured 03-explore-wisdom-38-smooth.png');

  // 4. Enter Practice mode -> Tooth Identification
  await page.getByRole('radio', { name: /练习|Practice/ }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: resolve(outDir, '04-practice-identify.png') });
  console.log('Captured 04-practice-identify.png');

  // 5. Switch to Access Cavity Practice ("开髓教学与练习")
  await page.getByRole('tab', { name: /开髓教学与练习|Access Cavity/ }).click();
  await page.waitForFunction(() => !document.querySelector('.endo-overlay-msg'), { timeout: 30000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: resolve(outDir, '05-practice-endo-draw.png') });
  console.log('Captured 05-practice-endo-draw.png');

  // 6. Draw a closed circle on the crown & submit -> compare & rating
  const svg = page.locator('.endo-practice-overlay');
  const box = await svg.boundingBox();
  if (box) {
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    const r = Math.min(box.width, box.height) * 0.14;
    await page.mouse.move(cx + r, cy);
    await page.mouse.down();
    for (let i = 1; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      await page.mouse.move(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85);
    }
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  await page.getByRole('button', { name: '提交并开始示范对比' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: '对比评级' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '06-practice-endo-compare.png') });
  console.log('Captured 06-practice-endo-compare.png');

  // 7. Switch to Teach mode ("教学演示"), pick mirrored right tooth 16, jump to mid-drilling & enable sectioning
  await page.getByRole('radio', { name: '教学演示' }).click();
  await page.waitForTimeout(500);
  await page.locator('.endo-tooth-btn', { hasText: '16' }).click();
  await page.waitForFunction(() => !document.querySelector('.endo-overlay-msg'), { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.locator('.endo-quick-phases button').nth(1).click();
  await page.waitForTimeout(500);
  await page.getByLabel('开启剖切').check();
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(outDir, '07-practice-endo-teach-16-section.png') });
  console.log('Captured 07-practice-endo-teach-16-section.png');

  console.log('Console/Page errors:', errors.length);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
