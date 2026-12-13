import { expect, test } from '@playwright/test';

const desktop = (name: string) => name.startsWith('desktop');

test('theme toggle switches, persists and updates its label', async ({ page }, info) => {
  test.skip(!desktop(info.project.name), 'toggle lives in the desktop header');
  await page.goto('/');
  const html = page.locator('html');
  const toggle = page.locator('[data-theme-toggle]');
  const start = (await html.getAttribute('data-theme'))!;
  const next = start === 'dark' ? 'light' : 'dark';
  expect(start).toBe(info.project.name === 'desktop-light' ? 'light' : 'dark');

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', next);
  await expect(toggle).toHaveAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', next === 'dark' ? '#0B0C0E' : '#F4F5F6');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', next);
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe(next);
});

test('EN and ES go to the equivalent page', async ({ page }, info) => {
  test.skip(!desktop(info.project.name), 'switch lives in the desktop header');
  await page.goto('/');
  const group = page.getByRole('group', { name: 'Language' });
  await group.getByRole('link', { name: 'ES' }).click();
  await expect(page).toHaveURL(/\/es$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByRole('group', { name: 'Idioma' }).getByRole('link', { name: 'EN' }).click();
  await expect(page).toHaveURL(/:4321\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('mobile menu opens, Esc closes, focus returns, page does not scroll', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-dark', 'mobile only');
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Open menu' });
  const dialog = page.locator('#mobile-menu');
  await button.click();
  await expect(dialog).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');

  await button.click();
  await page.getByRole('button', { name: 'Close menu' }).click();
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  await dialog.getByRole('link', { name: 'About' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/#about$/);
});

test('mobile menu theme control writes or clears the preference', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-dark', 'mobile only');
  await page.goto('/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  const group = page.getByRole('group', { name: 'Theme' });
  await expect(group.getByRole('button', { name: 'system' })).toHaveAttribute('aria-pressed', 'true');

  await group.getByRole('button', { name: 'light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(group.getByRole('button', { name: 'light' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('light');

  await group.getByRole('button', { name: 'system' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
});

test('menu closes when the window grows to desktop', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-dark', 'mobile only');
  await page.goto('/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.setViewportSize({ width: 1280, height: 844 });
  await expect(page.locator('#mobile-menu')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

for (const width of [320, 390, 768, 1024, 1280, 1440]) {
  test(`no horizontal scroll at ${width}px`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-dark', 'width sweep runs once');
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/es', '/work/api-arena', '/es/work/api-arena']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

test('copy email writes to the clipboard and announces it', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop-dark', 'runs once');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Copy email address' });
  await button.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('serranotrenado.e@gmail.com');
  await expect(page.locator('#copy-status')).toHaveText('Email address copied');
  await expect(button).toHaveAttribute('data-state', 'copied');
  await expect(page.locator('#copy-status')).toHaveText('', { timeout: 3000 });
});

test('pulse is hidden with reduced motion', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-dark', 'runs once');
  await page.goto('/');
  expect(await page.locator('.pulse').evaluate((el) => getComputedStyle(el).display)).toBe('none');
});

test.describe('pipeline explorer', () => {
  const tabs = { happy: 'Happy path', consumer: 'A consumer fails', sandbox: 'The sandbox fails' } as const;
  // The server HTML already shows "Happy path" pressed; Astro drops the island's ssr attribute once React has hydrated.
  const hydrated = (page: import('@playwright/test').Page) => page.locator('astro-island:not([ssr])').waitFor({ state: 'attached' });

  test('each tab updates aria-pressed, the diagram and the URL', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-dark', 'runs once');
    await page.goto('/work/api-arena');
    const group = page.getByRole('group', { name: 'Scenario' });
    const diagram = page.locator('.px-h');
    await group.scrollIntoViewIfNeeded();
    await hydrated(page);
    await expect(group.getByRole('button', { name: tabs.happy })).toHaveAttribute('aria-pressed', 'true');
    await expect(diagram.locator('.px-hint')).toBeVisible();

    await group.getByRole('button', { name: tabs.consumer }).click();
    await expect(group.getByRole('button', { name: tabs.consumer })).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { name: tabs.happy })).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/\?scenario=consumer$/);
    await expect(diagram.locator('.px-node.is-fail')).toHaveText(/leaderboard throws/);
    await expect(diagram.locator('.px-node.is-dlt')).toBeVisible();
    await expect(page.locator('.px-narrative h3')).toHaveText('A consumer throws');

    await group.getByRole('button', { name: tabs.sandbox }).click();
    await expect(page).toHaveURL(/\?scenario=sandbox$/);
    await expect(diagram.locator('.px-node.is-fail')).toContainText('sandbox-service');
    await expect(diagram.locator('.px-node.is-fallback')).toBeVisible();
    await expect(page.locator('.px-narrative h3')).toHaveText('The sandbox fails');

    await group.getByRole('button', { name: tabs.happy }).click();
    await expect(page).toHaveURL(/\/work\/api-arena$/);
    await expect(diagram.locator('.px-node.is-fail')).toHaveCount(0);
  });

  test('loading with ?scenario=sandbox starts in that scenario', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-dark', 'runs once');
    await page.goto('/work/api-arena?scenario=sandbox');
    await page.locator('#flow-title').scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: tabs.sandbox })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.px-narrative h3')).toHaveText('The sandbox fails');
  });

  test('tabs work from the keyboard', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-dark', 'runs once');
    await page.goto('/work/api-arena');
    const happy = page.getByRole('button', { name: tabs.happy });
    await happy.scrollIntoViewIfNeeded();
    await hydrated(page);
    await expect(happy).toHaveAttribute('aria-pressed', 'true');
    await happy.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: tabs.consumer })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: tabs.consumer })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: tabs.sandbox })).toHaveAttribute('aria-pressed', 'true');
  });

  test('EN and ES switch keeps the case study page', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-dark', 'runs once');
    await page.goto('/work/api-arena');
    await page.getByRole('group', { name: 'Language' }).getByRole('link', { name: 'ES' }).click();
    await expect(page).toHaveURL(/\/es\/work\/api-arena$/);
    await page.getByRole('group', { name: 'Idioma' }).getByRole('link', { name: 'EN' }).click();
    await expect(page).toHaveURL(/:4321\/work\/api-arena$/);
  });
});

test.describe('motion', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('sections reveal once they scroll into view', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-dark', 'runs once');
    await page.goto('/');
    const contact = page.locator('#contact');
    await expect(contact).not.toHaveClass(/is-in/);
    await contact.scrollIntoViewIfNeeded();
    await expect(contact).toHaveClass(/is-in/);
    await expect(contact).toHaveCSS('opacity', '1');
  });
});

test('reduced motion leaves everything static', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-dark', 'runs once');
  await page.goto('/');
  const state = await page.evaluate(() => ({
    rise: [...document.querySelectorAll('.rise, .node-lit')].every((e) => getComputedStyle(e).animationName === 'none'),
    reveal: [...document.querySelectorAll('[data-reveal]')].every((e) => getComputedStyle(e).opacity === '1'),
  }));
  expect(state).toEqual({ rise: true, reveal: true });
});

test.describe('language on arrival', () => {
  // Playwright sets navigator.webdriver, which the script treats like a crawler; real browsers do not.
  const asVisitor = async (browser: import('@playwright/test').Browser, locale: string) => {
    const context = await browser.newContext({ locale });
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    return context;
  };

  test('a Spanish browser lands on the Spanish page it asked for', async ({ browser }, info) => {
    test.skip(!desktop(info.project.name), 'one project is enough');
    const page = await (await asVisitor(browser, 'es-ES')).newPage();
    await page.goto('/work/api-arena');
    await expect(page).toHaveURL(/\/es\/work\/api-arena$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  });

  test('any other browser language lands in English', async ({ browser }, info) => {
    test.skip(!desktop(info.project.name), 'one project is enough');
    const page = await (await asVisitor(browser, 'fr-FR')).newPage();
    await page.goto('/es');
    await expect(page).toHaveURL(/:4321\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('a choice in the switch wins over the browser language', async ({ browser }, info) => {
    test.skip(!desktop(info.project.name), 'one project is enough');
    const page = await (await asVisitor(browser, 'es-ES')).newPage();
    await page.goto('/');
    await expect(page).toHaveURL(/\/es$/);
    await page.getByRole('group', { name: 'Idioma' }).getByRole('link', { name: 'EN' }).click();
    await expect(page).toHaveURL(/:4321\/$/);
    expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('en');
    const later = await page.context().newPage();
    await later.goto('/es');
    await expect(later).toHaveURL(/:4321\/$/);
  });

  test('crawlers keep each language on its own URL', async ({ browser }, info) => {
    test.skip(!desktop(info.project.name), 'one project is enough');
    const context = await browser.newContext({ locale: 'es-ES', userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' });
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const page = await context.newPage();
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/:4321\/$/);
  });
});
