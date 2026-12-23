// Parcours E2E du voyage d'exemple (#demo) : l'app tourne sans Firebase (arbre en
// mémoire), ce qui rend ces parcours déterministes et hors réseau applicatif.
import { test, expect } from '@playwright/test';

const DEMO_URL = './#demo';
const BACKEND_HOSTS = /firebase|gstatic\.com|googleapis\.com/;

/**
 * Coupe les appels tiers non essentiels (tuiles OSM, météo) : rendu stable,
 * aucun trafic réseau réel pendant les tests.
 * @param {import('@playwright/test').Page} page
 */
async function stubThirdParties(page){
  await page.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204, body: '' }));
  await page.route(/api\.open-meteo\.com/, (route) => route.abort());
}

/**
 * @param {import('@playwright/test').Page} page
 */
async function readAsVisitor(page){
  await page.locator('#demoAdminBtn').click();
  await expect(page.locator('#demoAdminBtn')).toHaveText('Revenir à mon voyage');
}

/**
 * @param {import('@playwright/test').Page} page
 */
async function openJournal(page){
  await page.locator('.tab[data-page="journal"]').click();
  await expect(page.locator('#journalList .journal-entry').first()).toBeVisible();
}

test.describe('demo mode (service worker bloqué, réseau intercepté)', () => {
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await stubThirdParties(page);
  });

  test('boots with the demo banner and the map, without any backend request', async ({ page }) => {
    const backendRequests = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (BACKEND_HOSTS.test(url.hostname)) backendRequests.push(req.url());
    });

    await page.goto(DEMO_URL);

    await expect(page.locator('#demoBanner')).toBeVisible();
    await expect(page.locator('#visitorGate')).not.toHaveClass(/\bvis\b/);
    await expect(page.locator('#map.leaflet-container')).toBeVisible();
    await expect(page.locator('#mapDays')).toHaveText(/^Jour [1-9]/);
    await openJournal(page);
    await expect(page.locator('#journalList .journal-entry')).not.toHaveCount(0);

    expect(backendRequests).toEqual([]);
  });

  test('open-meteo is contacted only when the weather is asked for', async ({ page }) => {
    const weatherRequests = [];
    page.on('request', (req) => {
      if (/api\.open-meteo\.com/.test(req.url())) weatherRequests.push(req.url());
    });

    await page.goto(DEMO_URL);
    const button = page.getByRole('button', { name: /^Voir la météo/ });
    await expect(button).toBeVisible();
    await openJournal(page);
    expect(weatherRequests).toEqual([]);

    await page.locator('#tabStages').click();
    const weather = page.waitForRequest(/api\.open-meteo\.com/);
    await button.click();
    await weather;
  });

  test('links to the privacy page from the map and a strip shown on every tab', async ({ page }) => {
    await page.goto(DEMO_URL);
    await expect(page.locator('.leaflet-control-attribution a[href="confidentialite.html"]')).toBeVisible();
    const strip = page.locator('.legal-strip a[href="confidentialite.html"]');
    await expect(strip).toBeVisible();

    await openJournal(page);
    await expect(strip).toBeVisible();
    await strip.click();
    await expect(page).toHaveURL(/\/confidentialite\.html$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Confidentialité et mentions légales' })).toBeVisible();

    await page.getByRole('link', { name: 'Voir un exemple' }).click();
    await expect(page.locator('#demoBanner')).toBeVisible();
  });

  test('lets a visitor post a comment', async ({ page }) => {
    await page.goto(DEMO_URL);
    await readAsVisitor(page);
    await openJournal(page);

    const entry = page.locator('#journalList .journal-entry').first();
    const text = 'Superbe étape, bravo ! ' + Date.now();
    await entry.locator('textarea[id^="ctxt-"]').fill(text);
    await entry.locator('.comment-send').click();

    await expect(entry.locator('.comment-card .comment-text', { hasText: text })).toBeVisible();
    await expect(entry.locator('textarea[id^="ctxt-"]')).toHaveValue('');
  });

  test('a demo bravo never stores a visitor identifier on the device', async ({ page }) => {
    await page.goto(DEMO_URL);
    await readAsVisitor(page);
    await openJournal(page);

    const date = await page.locator('#journalList .journal-entry')
      .filter({ has: page.locator('.j-bravo-btn:not([disabled])') })
      .first().getAttribute('data-date');
    const btn = page.locator(`#journalList .journal-entry[data-date="${date}"] .j-bravo-btn`);
    await btn.click();
    await expect(btn).toBeDisabled();

    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys).not.toContain('ev1_visitor_id');
  });

  test('the traveller can publish and unpublish a journal day', async ({ page }) => {
    await page.goto(DEMO_URL);

    await expect(page.locator('#tabStages')).toBeVisible();
    await expect(page.locator('#tabDepenses')).toBeVisible();

    await openJournal(page);
    const entry = page.locator('#journalList .journal-entry').first();
    const badge = entry.locator('.j-pub-badge');
    await expect(badge).toHaveText(/Publié/);

    await entry.locator('.j-pub-btn').click();
    await expect(badge).toHaveText('Brouillon');
    await entry.locator('.j-pub-btn').click();
    await expect(badge).toHaveText(/Publié/);
  });

  test('a visitor sees only the map and the journal', async ({ page }) => {
    await page.goto(DEMO_URL);
    await expect(page.locator('#page-stages')).toHaveClass(/\bactive\b/);

    await readAsVisitor(page);

    await expect(page.locator('#page-map')).toHaveClass(/\bactive\b/);
    await expect(page.locator('.tab.tab-admin-only:visible')).toHaveCount(0);
    await expect(page.locator('#mapAdminBar')).toBeHidden();
    await openJournal(page);
    await expect(page.locator('.j-ta')).toHaveCount(0);
  });

  test('the traveller sees who follows the trip', async ({ page }) => {
    await page.goto(DEMO_URL);
    await page.locator('#tabActivity').click();

    const cards = page.locator('#activitySummary .activity-card');
    await expect(cards).toHaveCount(4);
    await expect(cards.first().locator('.activity-num')).not.toHaveText('0');
    await expect(page.locator('#activityTimeline .activity-bar-item')).toHaveCount(7);
    await expect(page.locator('#activityList .activity-event').first()).toBeVisible();
  });

  test('archive mode hides every visitor write control', async ({ page }) => {
    await page.goto(DEMO_URL);
    await readAsVisitor(page);
    await openJournal(page);
    await expect(page.locator('.comment-send').first()).toBeVisible();

    // Le carnet partagé est archivé ; on bascule le drapeau dans l'exemple
    // pour vérifier le rendu lecture seule sans backend.
    await page.evaluate(() => {
      window.ARCHIVED = true;
      window.renderJournal();
    });

    await expect(page.locator('.archive-note')).toBeVisible();
    await expect(page.locator('.comment-send')).toHaveCount(0);
    await expect(page.locator('.j-bravo-btn')).toHaveCount(0);
    await expect(page.locator('textarea[id^="ctxt-"]')).toHaveCount(0);
  });

  test('archive gate asks only for the password, never for a name', async ({ page }) => {
    await page.goto(DEMO_URL);
    await page.evaluate(() => {
      window.ARCHIVED = true;
      window.showVisitorGate();
    });

    await expect(page.locator('#visitorGate')).toHaveClass(/\bvis\b/);
    await expect(page.locator('#visitorPwInput')).toBeVisible();
    await expect(page.locator('#visitorNameInput')).toBeHidden();
  });
});

test.describe('PWA', () => {
  test('service worker installs under the GitHub Pages sub-path and serves the demo offline', async ({ page, context }) => {
    await page.goto(DEMO_URL);
    await expect(page.locator('#demoBanner')).toBeVisible();

    // `ready` se résout dès que le worker passe « activating », avant la fin de
    // son handler `activate` : sur une machine lente (CI), attendre « activated ».
    await expect.poll(() => page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return reg.active && reg.active.state;
    })).toBe('activated');
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(new URL(scope).pathname).toBe('/petit-developpement/');

    // Critères d'installation évalués par Chromium lui-même (manifest, icônes, SW).
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);

    await context.setOffline(true);
    await page.reload();

    await expect(page.locator('#demoBanner')).toBeVisible();
    await expect(page.locator('#map.leaflet-container')).toBeVisible();
    await openJournal(page);

    // La page de confidentialité est précachée : lisible hors-ligne.
    await page.goto('./confidentialite.html');
    await expect(page.getByRole('heading', { level: 1, name: 'Confidentialité et mentions légales' })).toBeVisible();
  });
});

test.describe('journal day strip', () => {
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await stubThirdParties(page);
    await page.goto(DEMO_URL);
  });

  test('jumps to an older day that was not rendered yet, and steps from there', async ({ page }) => {
    await openJournal(page);
    const strip = page.locator('#dayStrip');
    const latest = strip.locator('.ds-day:not(.ahead)').last();
    await expect(latest).toHaveAttribute('aria-current', 'true');
    await expect(latest).toBeInViewport({ ratio: 1 });
    const first = strip.locator('.ds-day').first();
    await expect(first).toHaveText('1');
    await first.click();
    await expect(first).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#journalList .journal-entry').last().locator('.j-title')).toBeInViewport();
    await expect(strip).toBeInViewport();

    await strip.getByRole('button', { name: 'Journée suivante' }).click();
    await expect(strip.locator('.ds-day').nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#journalList .journal-entry').nth(-2).locator('.j-title')).toBeInViewport();
  });

  test('shows the days still to ride, faded and out of reach', async ({ page }) => {
    await openJournal(page);
    const strip = page.locator('#dayStrip');
    await expect(strip.locator('.ds-day')).toHaveCount(10);
    const ahead = strip.locator('.ds-day.ahead').first();
    await expect(ahead).toHaveAccessibleName(/à venir$/);
    await ahead.click({ force: true });
    await expect(page.locator('.toast')).toContainText('pas encore roulé');
    await expect(ahead).not.toHaveAttribute('aria-current', 'true');
  });

  test('opens the day from the bottom profile on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openJournal(page);
    const segments = page.locator('#ribbon .rb-day');
    // Dans le bas du segment : le centre de sa boîte peut tomber au-dessus du relief.
    const clickSegment = async (segment) => {
      const box = await segment.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8);
    };
    await clickSegment(segments.first());
    await expect(page.locator('#dayStrip .ds-day').first()).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#journalList .journal-entry').last().locator('.j-title')).toBeInViewport();
    await clickSegment(segments.last());
    await expect(page.locator('.toast')).toContainText('pas encore roulé');
  });

  test('flags unread days for a reader, not for the author', async ({ page }) => {
    await openJournal(page);
    await expect(page.locator('.j-new')).toHaveCount(0);

    await page.locator('#demoAdminBtn').click();
    await openJournal(page);
    await expect(page.locator('#journalList .j-new')).toHaveCount(2);
    const unread = page.locator('#dayStrip .ds-day.unseen');
    // La journée en tête de page est lue au bout de deux secondes, l'autre attend.
    await expect(unread).toHaveCount(1, { timeout: 8000 });
    await expect(page.locator('#journalList .j-new')).toHaveCount(2);

    await unread.click();
    await expect(unread).toHaveCount(0, { timeout: 8000 });
    expect(await page.evaluate(() => localStorage.getItem('ev1-journal-seen'))).toBeNull();
  });
});

test.describe('panel width', () => {
  test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });

  test('is dragged or set from the keyboard, and remembered', async ({ page }) => {
    await stubThirdParties(page);
    await page.goto(DEMO_URL);
    const bar = page.getByRole('separator', { name: /Largeur/ });
    const width = () => page.locator('#page-map').evaluate((el) => Math.round(el.getBoundingClientRect().left));
    expect(await width()).toBe(576);

    const box = await bar.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(700, 400, { steps: 5 });
    await page.mouse.up();
    expect(await width()).toBe(700);

    await page.reload();
    await expect.poll(width).toBe(700);
    await bar.press('ArrowLeft');
    expect(await width()).toBe(676);
    await bar.press('End');
    expect(await width()).toBe(860);
    await bar.dblclick();
    expect(await width()).toBe(576);
  });

  test('has no handle on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await stubThirdParties(page);
    await page.goto(DEMO_URL);
    await expect(page.locator('#splitter')).toBeHidden();
  });
});
