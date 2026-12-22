// Carnet partagé (#carnet) : le vrai chemin de code, avec une base en mémoire à
// la place de Firebase. Aucune requête ne part vers Google.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({ serviceWorkers: 'block' });

const TREE = {
  current: { lat: 45.75, lon: 4.85, kmTotal: 160, date: '2026-04-21', ts: 2 },
  stages: {
    '2026-04-20': { lat: 45.7, lon: 5.6, kmTotal: 82, kmDay: 82, published: true, ts: 1 },
    '2026-04-21': { lat: 45.75, lon: 4.85, kmTotal: 160, kmDay: 78, published: true, ts: 2 },
    '2026-04-22': { lat: 46, lon: 4.7, kmTotal: 200, kmDay: 40, ts: 3 }, // brouillon
  },
  journals: { '2026-04-20': 'Départ sous le soleil.\n\nPremier bivouac.', '2026-04-21': 'Lyon.', '2026-04-22': 'Secret.' },
  comments: { '2026-04-20': { c1: { name: 'Mamie', text: 'Bonne route', ts: 5 } } },
  commentReplies: { '2026-04-20': { c1: { text: 'Merci', ts: 6, authorName: 'Zoé' } } },
  bravos: { '2026-04-20': { a: true, b: true } },
};

const CONFIG = `window.TRIP_CONFIG={name:'Essai',gateTitle:'Carnet de voyage',gateText:'',riders:['Alex','Zoé'],
  route:'data/route.gpx',archived:true,firebase:{databaseURL:'memoire'}};`;
const GPX = '<gpx><trk><trkseg>' + Array.from({ length: 101 }, (_, i) =>
  `<trkpt lat="${(45.7 + i / 1000).toFixed(3)}" lon="${(5.9 - i / 40).toFixed(3)}"/>`).join('') + '</trkseg></trk></gpx>';

/**
 * @param {import('@playwright/test').Page} page
 * @param {{admin?: boolean}} [opts]
 */
async function openShared(page, { admin = false } = {}){
  const external = [];
  page.on('request', (req) => {
    if (/firebase|gstatic\.com|googleapis\.com/.test(new URL(req.url()).hostname)) external.push(req.url());
  });
  await page.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204, body: '' }));
  await page.route(/firebase-init\.js/, (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `window.FB_READY=new Promise(function(done){
      document.addEventListener('DOMContentLoaded',function(){
        MemoryBackend.install(${JSON.stringify(TREE)},{user:{uid:'u',email:'moi@example.org',displayName:''}});
        window._fbAuth.currentUser=${admin ? 'window._fbAuth.currentUser' : 'null'};
        done();
      });
    });`,
  }));
  await page.route(/trip-config\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: CONFIG }));
  await page.route(/data\/route\.gpx/, (route) => route.fulfill({ contentType: 'application/gpx+xml', body: GPX }));
  await page.addInitScript(() => localStorage.setItem('ev1-visitor-auth', '1'));
  await page.goto('./#carnet');
  return external;
}

test('a relative reads the published days and cannot write', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const external = await openShared(page);
  await expect(page.locator('#visitorGate')).not.toHaveClass(/\bvis\b/);
  await expect(page.locator('#tabStages')).toBeHidden();

  await page.locator('#tabJournal').click();
  const entries = page.locator('#journalList .journal-entry');
  await expect(entries).toHaveCount(2);
  await expect(page.locator('#journalList')).not.toContainText('Secret.');
  await expect(page.locator('.archive-note')).toBeVisible();

  const first = page.locator('.journal-entry[data-date="2026-04-20"]');
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator('.j-text p')).toHaveCount(2);
  await expect(first.locator('.comment-reply')).toContainText('Zoé');
  await expect(first.locator('.j-bravo-count').first()).toContainText('2');
  await expect(page.locator('#journalList textarea, .j-bravo-btn, .comment-send')).toHaveCount(0);

  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('ev1_visitor_id'))).toBeNull();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('its owner still manages days, drafts and comments', async ({ page }) => {
  await openShared(page, { admin: true });
  await expect(page.locator('#tabStages')).toBeVisible();
  await page.locator('#tabStages').click();
  await expect(page.locator('.day-list .day')).toHaveCount(3);
  // Voyage mené sans plan : rien à découper, l'itinéraire n'est pas modifiable.
  await expect(page.locator('#planMore button')).toHaveCount(0);

  await page.locator('#tabJournal').click();
  const draft = page.locator('.journal-entry[data-date="2026-04-22"]');
  await expect(draft.locator('.j-pub-badge')).toHaveText('Brouillon');
  await draft.locator('.j-pub-btn').click();
  await expect(draft.locator('.j-pub-badge')).toHaveText('Publié');
});

test('without Firebase settings the shared journal is not offered', async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204, body: '' }));
  await page.goto('./#carnet');
  await expect(page.getByRole('button', { name: 'Importer un GPX' })).toBeVisible();
  await expect(page.locator('#sharedLink')).toBeHidden();
});
