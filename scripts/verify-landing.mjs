// Local browser regression. Appointment catalogue reads use fictional browser fixtures.
// Demo interactions must stay in the browser.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const base = process.env.LANDING_URL || 'http://127.0.0.1:4202';
const output = resolve('test-results/redesign');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHROME_CHANNEL || 'msedge' });
const errors = [];
let page;

async function assertNoOverflow(label) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label);
}

async function assertHeadingContrast(selector, surfaceSelector) {
  const ratio = await page.evaluate(([textSelector, backgroundSelector]) => {
    const foreground = getComputedStyle(document.querySelector(textSelector)).color;
    const background = getComputedStyle(document.querySelector(backgroundSelector)).backgroundColor;
    const luminance = (color) => {
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }, [selector, surfaceSelector]);
  assert.ok(ratio >= 3, selector + ': heading contrast ratio ' + ratio.toFixed(2));
}

async function expectActiveStep(step) {
  await page.waitForFunction((expected) => {
    const demo = document.querySelector('.tour-desktop app-clinical-demo');
    const active = document.querySelector('.tour-nav button[aria-pressed="true"]');
    return demo?.getAttribute('data-step') === String(expected)
      && Array.from(document.querySelectorAll('.tour-nav button')).indexOf(active) === expected;
  }, step);
}

try {
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/doctorchart/public/appointments/doctors?**', (route) => route.fulfill({
    json: { items: [], page: 0, hasMore: false, specialties: [{ code: 'general_medicine', name: 'Clínica médica' }] },
  }));
  await page.goto(new URL('/professionals', base).href);
  await page.locator('.hero app-clinical-demo').waitFor();
  await page.evaluate(() => document.fonts.ready);

  assert.match(await page.locator('h1').innerText(), /historia clínica/i);
  assert.equal(await page.locator('.tour-step').count(), 3);
  assert.equal(await page.locator('.tour-mobile app-clinical-demo').count(), 3);
  assert.equal(await page.locator('.hero-actions').getByRole('link', { name: 'Conocer planes' }).getAttribute('href'), '/pricing');
  assert.match(await page.locator('.hero-actions').getByRole('link', { name: /Ver DoctorChart por dentro/ }).getAttribute('href'), /#product-tour$/);
  await page.locator('.login-trigger').click();
  assert.equal(await page.getByRole('menuitem', { name: /como médico/ }).getAttribute('href'), '/login');
  assert.equal(await page.getByRole('menuitem', { name: /como secretaria/ }).getAttribute('href'), '/staff/login');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.header-actions .patient-entry').getAttribute('href'), '/appointments');

  for (const theme of ['light', 'dark']) {
    const dark = await page.locator('html').evaluate((element) => element.classList.contains('dark'));
    if (dark !== (theme === 'dark')) await page.getByRole('button', { name: /Activar modo/ }).click();
    for (const picture of await page.locator('.product-view img').all()) {
      await picture.scrollIntoViewIfNeeded();
      await picture.evaluate((img) => img.decode());
    }
    await assertHeadingContrast('.hero h1', '.hero');
    await assertHeadingContrast('.closing h2', '.closing');
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(() => { document.activeElement?.blur(); scrollTo({ top: 0, behavior: 'instant' }); });
      await assertNoOverflow(theme + ' ' + width + ': horizontal overflow');
      assert.ok(await page.locator('.hero-actions').getByRole('link', { name: /Ver DoctorChart por dentro/ }).isVisible());
      await page.screenshot({ path: output + '/professionals-' + theme + '-' + width + '.png', fullPage: true, animations: 'disabled' });
      await page.screenshot({ path: output + '/hero-' + theme + '-' + width + '.png', animations: 'disabled' });
      if (width === 390) {
        for (const demo of await page.locator('.tour-mobile app-clinical-demo').all()) assert.ok(await demo.isVisible());
        await page.locator('.hero').screenshot({ path: output + '/hero-mobile-complete-' + theme + '.png', animations: 'disabled' });
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('.hero-actions').getByRole('link', { name: /Ver DoctorChart por dentro/ }).click();
  await page.waitForFunction(() => {
    const section = document.querySelector('#product-tour');
    return section && Math.abs(section.getBoundingClientRect().top) < 250;
  });

  // The same scroll positions must select the same records in both directions.
  for (const step of [0, 1, 2, 1, 0]) {
    await page.locator('.tour-step').nth(step).evaluate((element) => {
      const top = scrollY + element.getBoundingClientRect().top - innerHeight * 0.3;
      scrollTo({ top, behavior: 'instant' });
    });
    await expectActiveStep(step);
  }
  await page.locator('.tour-nav button').nth(2).click();
  await expectActiveStep(2);
  await page.locator('.tour-nav button').nth(1).focus();
  await page.keyboard.press('Enter');
  await expectActiveStep(1);
  assert.ok(await page.locator('.tour-nav button').nth(1).evaluate((button) => getComputedStyle(button).outlineStyle !== 'none'));

  const demoRequests = [];
  const recordMutation = (request) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method())) demoRequests.push(request.url());
  };
  page.on('request', recordMutation);
  const hero = page.locator('.hero app-clinical-demo');
  await hero.getByRole('button', { name: 'Consulta', exact: true }).click();
  const field = hero.locator('textarea').first();
  await field.fill('Control de demostración.');
  assert.equal(await field.inputValue(), 'Control de demostración.');
  await hero.getByRole('button', { name: /Guardar en la demo/ }).click();
  await hero.getByRole('status').filter({ hasText: 'Consulta guardada' }).waitFor();
  await hero.getByRole('button', { name: 'Seguimiento', exact: true }).click();
  assert.match(await hero.locator('.demo-timeline').innerText(), /Control de demostración/);
  await page.locator('.tour-nav button').nth(2).click();
  await expectActiveStep(2);
  assert.match(await page.locator('.tour-desktop .demo-timeline').innerText(), /Control de demostración/);
  await page.setViewportSize({ width: 390, height: 1000 });
  assert.match(await page.locator('.tour-mobile .demo-timeline').innerText(), /Control de demostración/);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await hero.getByRole('button', { name: 'Antecedentes', exact: true }).click();
  page.off('request', recordMutation);
  assert.deepEqual(demoRequests, [], 'The demo must not send mutations');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.locator('.hero app-clinical-demo').waitFor();
  assert.ok(await page.locator('h1').isVisible());
  assert.ok(await page.locator('.hero-actions').getByRole('link', { name: /Ver DoctorChart por dentro/ }).isVisible());
  await page.locator('.tour-nav button').nth(2).click();
  await expectActiveStep(2);
  await page.locator('summary').first().focus();
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('details[open]').isVisible());

  for (const [path, selector] of [
    ['/login', '#login-email'],
    ['/staff/login', 'form'],
    ['/appointments', 'form[role="search"]'],
    ['/pricing', 'h1'],
  ]) {
    await page.goto(new URL(path, base).href);
    await page.locator(selector).first().waitFor();
    assert.equal(new URL(page.url()).pathname, path);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => localStorage.setItem('doctorchart_theme', value), theme);
      await page.reload();
      await page.locator(selector).first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        await assertNoOverflow(path + ': horizontal overflow at ' + width);
        await page.screenshot({ path: output + '/' + path.slice(1).replaceAll('/', '-') + '-' + theme + '-' + width + '.png', fullPage: true, animations: 'disabled' });
      }
    }
  }

  // Touch access to each stage is available independently of scroll animation.
  const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await touch.goto(new URL('/professionals', base).href);
  await touch.locator('.hero app-clinical-demo').getByRole('button', { name: 'Consulta', exact: true }).tap();
  await touch.locator('.hero app-clinical-demo textarea').first().waitFor();
  assert.ok(await touch.locator('.hero app-clinical-demo textarea').first().isVisible());
  await touch.close();
  assert.deepEqual(errors, []);
  console.log('Verified landing at 390/768/1440 px in both themes, bidirectional scroll, step click/keyboard/touch, editable local demo, reduced motion, FAQ, access and pricing routes. Screenshots:', output);
} catch (error) {
  if (page) await page.screenshot({ path: output + '/failure.png', fullPage: true });
  throw error;
} finally {
  await browser.close();
}
