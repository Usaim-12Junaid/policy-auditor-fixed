import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.env.POLICYOS_TEST_URL || 'http://127.0.0.1:5173';
const out = join(tmpdir(), 'policyos-redesign-checks');
await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [], checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); };
const page = await browser.newPage();
page.on('pageerror', e => errors.push(e.message));
async function clickText(text, selector = 'button') { const handle = await page.waitForFunction((text, selector) => [...document.querySelectorAll(selector)].find(el => el.textContent.trim().includes(text)), {}, text, selector); await handle.asElement().click(); }
async function waitTitle(text) { await page.waitForFunction(text => document.querySelector('#main-content h1')?.textContent === text, {}, text); await new Promise(r => setTimeout(r, 200)); }
async function noOverflow(label) { check(`${label}: no horizontal page overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
try {
  await page.setViewport({ width: 1440, height: 1050, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);
  page.on('request', async request => {
    if (request.url().endsWith('/api/v1/auth/me')) {
      await new Promise(resolve => setTimeout(resolve, 500));
      await request.respond({ status: 401, contentType: 'application/json', body: '{}' });
    } else await request.continue();
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-loader .loader-shield');
  check('The startup loader replaces the sign-in form and workspace chrome', !(await page.$('.access-form, .sidebar, .topbar')));
  await page.waitForSelector('.access-form');
  check('Browser title shows ComplianceOS', (await page.title()).startsWith('ComplianceOS'));
  check('Login includes a secure email form', !!await page.$('input[name="email"]'));
  await page.type('input[name="password"]', 'preview-check');
  await page.click('button[aria-label="Show password"]');
  check('Password visibility control works', await page.$eval('input[name="password"]', e => e.type) === 'text');
  await clickText('Explore sample workspace');
  await waitTitle('From policy to proof.');
  await page.click('a[aria-label="Open my profile"]');
  await waitTitle('My profile');
  check('Sample profile is reachable from the account menu', await page.$eval('.profile-page', profile => profile.textContent.includes('Demo viewer') && !profile.textContent.includes('Verify session')));
  await page.evaluate(() => { location.hash = '/dashboard'; });
  await waitTitle('Compliance overview');
  check('Desktop sidebar has no close button', !await page.$('.sidebar-close'));
  check('Preview clearly labelled', await page.$eval('.preview-banner', e => e.textContent.includes('Sample workspace')));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.workspace-loader');
  check('Reload hides the sidebar and top bar', !(await page.$('.sidebar, .topbar')));
  check('The loader covers the viewport', await page.$eval('.workspace-loader', loader => {
    const bounds = loader.getBoundingClientRect();
    return bounds.left === 0 && bounds.top === 0 && bounds.width === innerWidth && bounds.height === innerHeight;
  }));
  await waitTitle('Compliance overview');
  await page.click('button[aria-label="Refresh workspace"]');
  await page.waitForSelector('.workspace-loader');
  check('Toolbar refresh hides the entire workspace', !!(await page.$('.app-shell[hidden]')));
  await page.waitForSelector('.workspace-loader', { hidden: true });
  await waitTitle('Compliance overview');
  check('Dashboard shows four real data visualizations', (await page.$$('.trend-chart svg,.donut-wrap svg,.framework-bar-row')).length >= 6);
  await page.screenshot({ path: join(out, 'dashboard-desktop.png'), fullPage: true });
  await page.click('.activity-list > button');
  await page.waitForSelector('.audit-evidence');
  check('Recent audit opens its evidence directly', !!await page.$('[role="dialog"]'));
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = '/dashboard'; });
  await waitTitle('Compliance overview');
  await page.click('.posture-frameworks button');
  await waitTitle('Policy library');
  check('Framework shortcut opens the built-in controls tab', await page.$eval('.tabs button.active', e => e.textContent.includes('Built-in')));
  const routes = [['showcase', 'From policy to proof.'], ['dashboard', 'Compliance overview'], ['policies', 'Policy library'], ['scans', 'Configuration scans'], ['targets', 'Machine targets'], ['risk', 'Risk & findings'], ['frameworks', 'Compliance frameworks'], ['audits', 'Audit history'], ['profile', 'My profile']];
  for (const [route, title] of routes) {
    await page.evaluate(route => { location.hash = `/${route}`; }, route);
    await waitTitle(title);
    await noOverflow(`Desktop ${route}`);
    check(`${route}: has purposeful page content`, (await page.$$('.panel,.framework-card,.defense-hero')).length > 0);
    await page.screenshot({ path: join(out, `${route}-desktop.png`), fullPage: true });
  }
  await page.evaluate(() => { location.hash = '/showcase'; }); await waitTitle('From policy to proof.');
  await clickText('Working proof'); await clickText('Evaluate evidence');
  check('Local proof calculates insecure results', await page.$eval('.proof-score-grid', e => e.textContent.includes('33Passed') && e.textContent.includes('10Failed')));
  await clickText('Corrected configuration'); await clickText('Evaluate evidence');
  check('Corrected evidence passes all 43 controls', await page.$eval('.proof-score-grid', e => e.textContent.includes('43Passed') && e.textContent.includes('0Failed')));
  await clickText('Evidence & impact');
  check('Before/after comparison uses real local evaluations', await page.$eval('.comparison-caption', e => e.textContent.includes('+23 percentage points')));
  await clickText('Working proof'); await clickText('Missing evidence'); await clickText('Evaluate evidence');
  check('Missing evidence stays unverified', await page.$eval('.proof-score-grid', e => e.textContent.includes('40Unverified') && e.textContent.includes('3Failed')));
  await clickText('Show presenter notes');
  check('Roman Urdu presenter notes are available', await page.$eval('.presenter-notes', e => e.textContent.includes('ROMAN URDU')));
  await page.evaluate(() => { location.hash = '/policies'; }); await waitTitle('Policy library');
  await page.type('input[aria-label="Search policies"]', 'zzzz-no-policy');
  await page.waitForSelector('.empty-state');
  check('Policy empty state gives useful next action', await page.$eval('.empty-state', e => e.textContent.includes('Clear filters')));
  await clickText('Clear filters');
  await page.click('.table-title'); await page.waitForSelector('[role="dialog"]');
  check('Policy inspection shows source', !!await page.$('.policy-source .code-block'));
  await page.waitForFunction(() => {
    const backdrop = document.querySelector('.modal-backdrop');
    const rect = backdrop?.getBoundingClientRect();
    return backdrop?.parentElement === document.body &&
      rect.left === 0 && rect.top === 0 && rect.width === innerWidth && rect.height === innerHeight;
  });
  check('Policy dialog backdrop covers the viewport outside the workspace root', await page.$eval('#root', root => root.inert));
  await page.setViewport({ width: 390, height: 435, deviceScaleFactor: 1 });
  await page.waitForFunction(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const rect = dialog.getBoundingClientRect();
    const body = dialog.querySelector('.modal-body');
    return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
      body.scrollHeight > body.clientHeight;
  });
  check('Policy actions and close button stay visible when content scrolls', await page.$eval('[role="dialog"]', dialog => {
    const body = dialog.querySelector('.modal-body');
    body.scrollTop = body.scrollHeight;
    const close = dialog.querySelector('[aria-label="Close dialog"]').getBoundingClientRect();
    const footer = dialog.querySelector('.modal-footer').getBoundingClientRect();
    return body.scrollTop > 0 && close.top >= 0 && close.bottom <= innerHeight &&
      footer.top >= 0 && footer.bottom <= innerHeight;
  }));
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', { hidden: true });
  check('Escape closes the dialog and unlocks the workspace', await page.$eval('#root', root => !root.inert));
  await page.setViewport({ width: 1440, height: 1050, deviceScaleFactor: 1 });
  await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control');
  await page.waitForSelector('.search-field.large input');
  await page.type('.search-field.large input', 'production-api');
  await page.waitForSelector('.search-results button'); await page.click('.search-results button'); await waitTitle('Machine targets');
  check('Workspace search navigates and filters', (await page.$$('.target-card')).length === 1);
  await page.click('.target-card input[type="checkbox"]');
  check('Target selection updates planned evaluations', await page.$eval('.audit-scope', e => e.textContent.includes('43')));
  check('Live audit launch disabled in preview', await page.$eval('.target-layout .full-width', e => e.disabled));
  await page.evaluate(() => { location.hash = '/scans'; }); await waitTitle('Configuration scans');
  await clickText('Run sample evaluation'); await page.waitForSelector('.scan-results');
  check('Sample scan is calculated locally', await page.$eval('.scan-results h2', e => e.textContent.includes('Local scan results')));
  await page.select('select[aria-label="Scan result status"]', 'Fail');
  check('Finding status filter works', (await page.$$('.scan-finding')).length === 10);
  await page.evaluate(() => { location.hash = '/audits'; }); await waitTitle('Audit history');
  await page.click('.table-title'); await page.waitForSelector('.evidence-item');
  await page.click('.evidence-item summary');
  check('Audit evidence expands', !!await page.$('.evidence-item[open] pre'));
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = '/frameworks'; }); await waitTitle('Compliance frameworks');
  await page.click('.framework-card-link'); await page.waitForSelector('.framework-modal-list');
  check('Framework mapping drill-down works', (await page.$$('.framework-modal-list>div')).length > 0);
  await page.keyboard.press('Escape');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  check('Reduced-motion preference is respected', await page.$eval('.page-enter', e => getComputedStyle(e).animationName) === 'none');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  for (const [route, title] of routes) {
    await page.evaluate(route => { location.hash = `/${route}`; }, route); await waitTitle(title);
    await noOverflow(`Mobile ${route}`);
    await page.screenshot({ path: join(out, `${route}-mobile.png`), fullPage: true });
  }
  await page.click('button[aria-label="Open navigation"]');
  check('Mobile navigation opens', !!await page.$('.sidebar.is-open'));
  check('Close button is vertically aligned with the brand', await page.$eval('.sidebar-header', header => {
    const brand = header.querySelector('.brand').getBoundingClientRect();
    const close = header.querySelector('.sidebar-close').getBoundingClientRect();
    return Math.abs(brand.top + brand.height / 2 - close.top - close.height / 2) <= 1 && close.left >= brand.right;
  }));
  await page.click('.sidebar-close');
  await page.waitForSelector('.sidebar.is-open', { hidden: true });
  check('Close button closes the mobile drawer and restores focus', await page.$eval('.mobile-menu', button => (
    button.getAttribute('aria-expanded') === 'false' && document.activeElement === button
  )));
  await page.click('button[aria-label="Open navigation"]');
  await page.click('.sidebar a[href="#/dashboard"]'); await waitTitle('Compliance overview');
  check('Mobile navigation closes after selection', !await page.$('.sidebar.is-open'));
  await page.setViewport({ width: 768, height: 1024 }); await noOverflow('Tablet dashboard');
  check('No uncaught browser exceptions', errors.length === 0);
  const report = { checks, errors, screenshotDirectory: out };
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ passed: checks.length, errors, screenshots: out }, null, 2));
} finally { await browser.close(); }
