// Run against a build made with PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_rendering_fixture.
// All remote traffic is intercepted. No real accounts, API calls or credentials are used.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createPreview } from './preview-server.mjs';
import site from '../src/app/core/config/site.config.json' with { type: 'json' };

const directory = resolve('dist/doctorchart-frontend/browser');
const screenshots = resolve(process.env.DOCTORCHART_BROWSER_EVIDENCE || 'test-results/public-session');
mkdirSync(screenshots, { recursive: true });
assert.ok(readdirSync(directory).some(name => name.endsWith('.js') && readFileSync(resolve(directory, name), 'utf8').includes('sb_publishable_rendering_fixture')), 'Build with the fixture public key before running this check.');
assert.match(readFileSync(resolve(directory, 'index.html'), 'utf8'), /<app-appointments-page[\s>]/, 'The appointment search must be prerendered at the root.');
assert.match(readFileSync(resolve(directory, 'professionals/index.html'), 'utf8'), /<app-landing[\s>]/, 'The professional presentation must remain prerendered.');
const server = createPreview({ directory, ...site });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const options = { headless: true };
if (process.env.PLAYWRIGHT_CHROME_CHANNEL) options.channel = process.env.PLAYWRIGHT_CHROME_CHANNEL;
if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) options.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
let browser;
const definition = { schemaVersion: 1, patientForm: { categories: [] }, encounterForm: { categories: [] }, modulesConfig: { MEDICATION_CATALOG: false, AI_ASSISTANT: false, GROWTH_CHARTS: false } };
const specialty = { id: 1, code: 'pediatrics', name: 'Fixture', version: 1 };
const setup = { id: 1, specialtyContextId: 1, version: 1, specialty, experience: { specialtyId: 1, specialtyVersion: 1, navigation: ['DASHBOARD', 'PATIENTS', 'WIZARD'], patientRecordTabs: ['SUMMARY', 'ENCOUNTERS'], patientRecordActions: [] }, onboardingCompleted: true, currentStepKey: 'completed', definition, draftDefinition: null };
const patientFixtures = [
  { id: 1, fullName: 'Recién nacido ficticio', birthDate: '2026-10-12', ageInMonths: 0, ageDisplay: '10 días', ageGroup: 'NEONATAL' },
  { id: 2, fullName: 'Lactante ficticio', birthDate: '2026-04-22', ageInMonths: 6, ageDisplay: '6 meses', ageGroup: 'INFANT' },
  { id: 3, fullName: 'Paciente ficticio de dos años', birthDate: '2024-07-11', ageInMonths: 27, ageDisplay: '2 años 3m', ageGroup: 'EARLY_CHILDHOOD' },
  { id: 4, fullName: 'Niño ficticio', birthDate: '2019-10-22', ageInMonths: 84, ageDisplay: '7 años', ageGroup: 'CHILD' },
  { id: 5, fullName: 'Adolescente ficticio', birthDate: '2011-10-22', ageInMonths: 180, ageDisplay: '15 años', ageGroup: 'ADOLESCENT' },
].map(patient => ({ ...patient, hasPendingVaccine: false }));
try {
  browser = await chromium.launch(options);
  for (const account of ['anonymous', 'doctor', 'admin', 'no-plan']) {
    for (const delay of [0, 200]) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === origin) return route.continue();
        if (url.origin !== 'https://api.bycode.com.ar') return route.abort();
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        let json = [];
        if (url.pathname.endsWith('/public/appointments/doctors')) json = { items: [], page: 0, size: 12, hasMore: false, specialties: [] };
        else if (url.pathname.endsWith('/workspace/contexts')) json = [{ id: 1, workspaceId: 1, version: 1, specialty, onboardingCompleted: true, ready: true, hasDraft: false }];
        else if (url.pathname.endsWith('/workspace')) json = setup;
        else if (url.pathname.endsWith('/workspace/preferences')) json = { version: 1, patientColumnsConfig: {}, quickNotes: null };
        else if (url.pathname.endsWith('/doctor/profile')) json = { id: 1, specialty, isSpecialtyLocked: true };
        else if (url.pathname.endsWith('/patients')) {
          const filter = url.searchParams.get('filter');
          const content = patientFixtures.filter(patient => !filter || filter === 'ALL' || patient.ageGroup === filter);
          json = { content, page: { totalElements: content.length, totalPages: content.length ? 1 : 0, size: 20, number: 0 } };
        }
        else if (/patients|encounters/.test(url.pathname)) json = { content: [], totalElements: 0, totalPages: 0 };
        await route.fulfill({ json });
      });
      if (account !== 'anonymous') await page.addInitScript(({ account }) => {
        // Seed once: reloading after sign-out must not recreate the fixture session.
        if (sessionStorage.getItem('doctorchart-session-fixture')) return;
        sessionStorage.setItem('doctorchart-session-fixture', 'seeded');
        const user = { id: 'rendering-fixture', aud: 'authenticated', created_at: '2026-01-01T00:00:00Z', app_metadata: { role: account === 'admin' ? 'SUPER_ADMIN' : 'COMPANY', app_modules: { doctorchart: { active: account === 'doctor', tier: 'BASIC', expires_at: '2099-01-01T00:00:00Z' } } }, user_metadata: {}, email: 'fixture@example.invalid' };
        localStorage.setItem('sb-api-auth-token', JSON.stringify({ access_token: 'fixture-token', refresh_token: 'fixture-refresh', expires_at: Math.floor(Date.now()/1000)+3600, expires_in: 3600, token_type: 'bearer', user }));
      }, { account });
      try {
        await page.goto(origin);
        await page.locator('app-appointments-page').waitFor();
        await page.getByRole('link', { name: 'Soy médico' }).click();
        await page.waitForURL('**/professionals');
        const entryPath = account === 'admin' ? '/admin/specialties' : '/dashboard';
        const entry = account === 'anonymous'
          ? page.locator('app-landing .header-actions button.login-trigger')
          : page.locator(`app-landing .header-actions a[href="${entryPath}"]`);
        await entry.waitFor();
        await page.waitForTimeout(500);
        assert.equal(new URL(page.url()).pathname, '/professionals', `${account}: restored session must keep the public home`);
        assert.equal(await page.locator('app-private-shell').count(), 0);
        await page.reload();
        await entry.waitFor();
        assert.equal(new URL(page.url()).pathname, '/professionals', `${account}: home reload must stay public`);
        if (account === 'anonymous') {
          await page.locator('app-landing').waitFor();
          await entry.click();
          await page.locator('app-landing #login-menu a[href="/login"]').click();
          await page.waitForURL('**/login');
          await page.locator('app-login-page').waitFor();
          assert.equal(await page.locator('app-landing').count(), 0);
          await page.goBack();
          await page.locator('app-landing').waitFor();
          assert.equal(await page.locator('app-landing').count(), 1);
        } else {
          assert.match(await entry.innerText(), /Entrar a la app/);
          await page.getByRole('button', {name:'Cerrar sesión', exact:true}).waitFor();
          for (const width of [1280, 390, 320]) {
            await page.setViewportSize({width, height:850});
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${account}: home overflow at ${width}`);
            for (const selector of ['.app-entry', '.logout-button']) {
              const box = await page.locator(selector).boundingBox();
              assert.ok(box && box.x >= 0 && box.x + box.width <= width, `${account}: ${selector} exceeds ${width}`);
            }
            if (account === 'doctor' && delay === 0) await page.screenshot({path:resolve(screenshots, `doctor-home-${width}.png`)});
          }
          await page.setViewportSize({width:1280,height:720});
          if (account === 'doctor' && delay === 0) {
            await page.screenshot({path: resolve(screenshots, 'doctor-home.png')});
          }
          await entry.click();
          const selector = account === 'doctor' ? 'app-dashboard' : account === 'admin' ? 'app-admin-specialties' : 'app-no-plan';
          await page.locator(selector).waitFor();
          // Observe beyond lazy loading and hydration cleanup, then test a direct CSR reload.
          await page.waitForTimeout(500);
          assert.equal(await page.locator('app-landing').count(), 0, `${account}: public home remained below private content`);
          assert.equal(await page.locator(selector).count(), 1);
          await page.reload();
          await page.locator(selector).waitFor();
          assert.equal(await page.locator('app-landing').count(), 0);
          await page.goto(origin + '/professionals');
          await entry.waitFor();
          assert.equal(new URL(page.url()).pathname, '/professionals');
          assert.equal(await page.locator('app-private-shell').count(), 0);
          await entry.click();
          await page.locator(selector).waitFor();
        }
        if (account === 'doctor') await verifyPediatricDirectory(page);
        if (account !== 'anonymous') {
          await page.goto(origin + '/professionals');
          await entry.waitFor();
          await page.getByRole('button', {name:'Cerrar sesión', exact:true}).click();
          await page.locator('app-landing .header-actions button.login-trigger').waitFor();
          assert.equal(new URL(page.url()).pathname, '/professionals');
          assert.equal(await page.locator('.logout-button').count(), 0);
          await page.reload();
          await page.locator('app-landing .header-actions button.login-trigger').waitFor();
          assert.equal(await page.locator('.logout-button').count(), 0);
        }
        assert.deepEqual(errors, [], `${account}: browser errors`);
        console.log(`PASS ${account}, API delay ${delay} ms`);
      } finally { await page.close(); }
    }
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

async function verifyPediatricDirectory(page) {
  await page.locator('app-sidebar a[href="/patients"]').first().click();
  await page.locator('app-patient-list').waitFor();
  await page.getByRole('button', { name: 'Primera infancia (1–4 años)', exact: true }).waitFor();
  const labels = ['Recién nacidos (0–27 días)', 'Lactantes (28 días–<1 año)', 'Primera infancia (1–4 años)', 'Niñez (5–9 años)', 'Adolescentes (10–19 años)'];
  const filters = ['NEONATAL', 'INFANT', 'EARLY_CHILDHOOD', 'CHILD', 'ADOLESCENT'];
  for (let i = 0; i < labels.length; i++) {
    const response = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/patients') && new URL(response.url()).searchParams.get('filter') === filters[i]);
    await page.getByRole('button', { name: labels[i], exact: true }).click();
    assert.equal((await response).status(), 200);
    const row = page.locator('app-patient-list :is(.patient-row, .mobile-patient-row):visible');
    await row.filter({ hasText: patientFixtures[i].fullName }).waitFor();
    assert.equal(await row.count(), 1, `${filters[i]} must display only its own category`);
    assert.equal(await page.getByText('Paciente ficticio de dos años', { exact: true }).filter({ visible: true }).count(), filters[i] === 'EARLY_CHILDHOOD' ? 1 : 0);
    assert.equal(await page.locator('app-patient-list [role="alert"]').count(), 0);
  }
  await page.getByRole('button', { name: labels[2], exact: true }).click();
  await page.getByText('Paciente ficticio de dos años', { exact: true }).filter({ visible: true }).waitFor();
  await page.reload();
  await page.getByText('Paciente ficticio de dos años', { exact: true }).filter({ visible: true }).waitFor();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    // Resizing starts the existing sidebar width animation; measure settled layout.
    await page.waitForFunction(expected => Math.abs(document.querySelector('.sidebar-container').getBoundingClientRect().width - expected) < 1, width <= 768 ? width : 240);
    for (const label of labels) {
      const box = await page.getByRole('button', { name: label, exact: true }).boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1, `${label} exceeds viewport ${width}`);
    }
  }
}
