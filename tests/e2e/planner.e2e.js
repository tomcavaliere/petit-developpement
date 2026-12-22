// Parcours E2E du planificateur : accueil, import d'un GPX, découpage, exports,
// et étanchéité des modes (Firebase n'est contacté que par le carnet partagé).
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test.use({ serviceWorkers: 'block' });

const FIREBASE = /firebase|gstatic\.com|googleapis\.com/;

test.beforeEach(async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204, body: '' }));
  await page.route(/overpass-api\.de|opencampingmap\.org|open-meteo\.com/, (route) => route.abort());
  await page.route(FIREBASE, (route) => route.abort());
});

/**
 * GPX d'environ `km` kilomètres vers l'ouest, sans altitude (cas Loire à vélo).
 * @param {number} km
 * @param {string} [name]
 */
function flatGpx(km, name = 'La Loire à vélo'){
  const pts = Array.from({ length: Math.round(km) + 1 }, (_, i) =>
    `<trkpt lat="${(47.4 + 0.01 * Math.sin(i / 9)).toFixed(5)}" lon="${(3 - i / 75.3).toFixed(5)}"/>`);
  const wpt = `<wpt lat="47.4" lon="${(3 - 78 / 75.3).toFixed(5)}"><name>Port-du-Milieu</name></wpt>`;
  return `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">${wpt}<trk><name>${name}</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}

/** @param {import('@playwright/test').Page} page */
async function importGpx(page, xml, filename = 'loire.gpx'){
  await page.goto('./#accueil');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importer un GPX' }).click();
  await (await chooser).setFiles({ name: filename, mimeType: 'application/gpx+xml', buffer: Buffer.from(xml) });
}

const days = (page) => page.locator('.day-list .day');

test('imports a flat GPX without elevation and splits it into days', async ({ page }) => {
  const backend = [];
  page.on('request', (req) => { if (FIREBASE.test(new URL(req.url()).hostname)) backend.push(req.url()); });

  await importGpx(page, flatGpx(300));
  await expect(page.locator('.plan h1')).toHaveText('La Loire à vélo');
  await expect(page.locator('.plan-text')).not.toContainText('montée');
  await expect(page.locator('.day-list')).toHaveClass(/\bno-ele\b/);
  const count = await days(page).count();
  expect(count).toBeGreaterThan(2);
  expect(count).toBeLessThanOrEqual(10);
  // Le repère du GPX nomme l'étape la plus proche.
  await expect(page.locator('.day-t', { hasText: 'Port-du-Milieu' }).first()).toBeVisible();
  expect(backend).toEqual([]);
});

test('an imported trip survives a reload and is listed on the home page', async ({ page }) => {
  await importGpx(page, flatGpx(200));
  await page.getByLabel('Nombre de jours').selectOption('4');
  await expect(days(page)).toHaveCount(4);

  await page.waitForTimeout(600); // enregistrement différé
  await page.goto('./');
  await expect(days(page)).toHaveCount(4);

  await page.getByRole('link', { name: /petit développement/ }).or(page.getByRole('button', { name: /petit développement/ })).first().click();
  await expect(page.locator('.trip-row')).toContainText('La Loire à vélo');
  await page.getByRole('button', { name: 'Supprimer La Loire à vélo' }).click();
  await page.locator('#confirmModal').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.locator('.trip-row')).toHaveCount(0);
});

test('a night moves with the buttons and with the keyboard on the ribbon', async ({ page }) => {
  await importGpx(page, flatGpx(200));
  await page.getByLabel('Nombre de jours').selectOption('4');
  const firstKm = days(page).first().locator('.day-km');
  const before = parseInt(await firstKm.textContent(), 10);

  await days(page).first().locator('.day-row').click();
  await page.getByRole('button', { name: 'Allonger la journée de 5 km' }).click();
  await expect(firstKm).toHaveText(new RegExp('^' + (before + 5)));

  const handle = page.getByRole('slider', { name: 'Nuit après le jour 1' });
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(firstKm).toHaveText(new RegExp('^' + (before + 4)));
  await expect(handle).toBeFocused();
});

test('dragging a night on the ribbon changes the two days around it', async ({ page }) => {
  await importGpx(page, flatGpx(200));
  await page.getByLabel('Nombre de jours').selectOption('3');
  const kms = page.locator('.day-km');
  const before = (await kms.allTextContents()).map((t) => parseInt(t, 10));

  const box = await page.getByRole('slider', { name: 'Nuit après le jour 1' }).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 8);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height - 8, { steps: 6 });
  await page.mouse.up();

  await expect.poll(async () => parseInt(await kms.first().textContent(), 10)).toBeGreaterThan(before[0] + 10);
  expect(parseInt(await kms.nth(2).textContent(), 10)).toBe(before[2]);
});

test('exports one GPX per day in a zip', async ({ page }) => {
  await importGpx(page, flatGpx(200));
  await page.getByLabel('Nombre de jours').selectOption('4');
  await expect(days(page)).toHaveCount(4);
  await page.locator('#tabInfo').click();
  const download = page.waitForEvent('download');
  await page.locator('#settingsBox').getByRole('button', { name: 'Un GPX par jour' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.zip$/);
  const zip = fs.readFileSync(await file.path());
  expect(zip.subarray(0, 2).toString()).toBe('PK');
  expect(zip.toString('latin1').match(/jour-\d\d-[^/]*?\.gpx/g).length).toBe(8); // en-tête local + répertoire
});

test('a long route starts without a plan and grows day by day', async ({ page }) => {
  await importGpx(page, flatGpx(2400, 'Grande traversée'));
  await expect(page.locator('.plan-text')).toContainText('Rien n\'est prévu');
  await expect(days(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Ajouter une journée', exact: true }).click();
  await page.locator('#manualStageKm').fill('82');
  await page.getByRole('button', { name: 'Surligner la journée' }).click();
  await expect(days(page)).toHaveCount(1);
  await expect(page.locator('.day-km')).toHaveText(/^82/);

  // Carnet d'un voyage local : ni publication, ni bravos, ni commentaires.
  await page.locator('#tabJournal').click();
  await page.locator('.j-ta').fill('Vent de face.');
  await expect(page.locator('.j-pub-btn, .j-bravos, .stage-comments')).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.reload();
  await page.locator('#tabJournal').click();
  await expect(page.locator('.j-ta')).toHaveValue('Vent de face.');
});

test('explains what is wrong with an unusable file', async ({ page }) => {
  await importGpx(page, 'pas du xml', 'notes.gpx');
  await expect(page.locator('#homeErr')).toBeVisible();
  await expect(page.locator('#homeErr')).not.toBeEmpty();
});

test('the header fits a 320 px wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#demo');
  const gpx = page.getByRole('button', { name: 'Télécharger un GPX par jour' });
  await expect(gpx).toBeVisible();
  const box = await gpx.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.height).toBeLessThan(50);
});
