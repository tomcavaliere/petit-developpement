import { describe, it, expect } from 'vitest';
import StagesCore from '../../js/core/stages-core.js';

const {
  formatStageDateLabel, computeRecapTotals, isValidStageDate, checkNewStageDate, kmBefore,
  collectStageStoragePaths, dayCount
} = StagesCore;

describe('formatStageDateLabel', () => {
  it('contient le jour abrégé et le mois abrégé en fr-FR', () => {
    const label = formatStageDateLabel('2026-04-20');
    expect(label).toContain('lun.');
    expect(label).toContain('avr.');
  });
});

describe('computeRecapTotals', () => {
  it('retourne pct=0 et avg=0 si kmDone=0 et nbDays=0', () => {
    expect(computeRecapTotals(0, 100, 0, 1000)).toEqual({ pct: 0, avgKmPerDay: 0 });
  });
  it('calcule pct et avgKmPerDay corrects', () => {
    expect(computeRecapTotals(500, 500, 10, 1000)).toEqual({ pct: 50, avgKmPerDay: 50 });
  });
  it('clamp pct à 100 si kmDone > totalKm', () => {
    expect(computeRecapTotals(1200, 0, 5, 1000)).toEqual({ pct: 100, avgKmPerDay: 240 });
  });
  it('arrondit pct (49.4 → 49)', () => {
    const r = computeRecapTotals(494, 0, 1, 1000);
    expect(r.pct).toBe(49);
  });
  it('protège la division par zéro (nbDays=0)', () => {
    const r = computeRecapTotals(500, 500, 0, 1000);
    expect(r.avgKmPerDay).toBe(0);
  });
});

describe('isValidStageDate', () => {
  it('accepte une vraie date ISO', () => {
    expect(isValidStageDate('2026-04-20')).toBe(true);
  });
  it('rejette une date impossible', () => {
    expect(isValidStageDate('2026-02-30')).toBe(false);
  });
});

describe('checkNewStageDate', () => {
  const now = new Date(2026, 3, 21, 12).getTime();
  it('refuse une date déjà enregistrée, future ou invalide', () => {
    expect(checkNewStageDate('2026-04-20', { '2026-04-20': {} }, now).ok).toBe(false);
    expect(checkNewStageDate('2026-04-22', {}, now).ok).toBe(false);
    expect(checkNewStageDate('2026-02-30', {}, now).ok).toBe(false);
  });
  it('accepte aujourd’hui et une date passée oubliée', () => {
    expect(checkNewStageDate('2026-04-21', null, now)).toEqual({ ok: true });
    expect(checkNewStageDate('2026-04-10', { '2026-04-20': {} }, now)).toEqual({ ok: true });
  });
});

describe('kmBefore', () => {
  const stages = { '2026-04-20': { kmTotal: 60 }, '2026-04-22': { kmTotal: 130.5 } };
  it('rend le kilomètre atteint la veille ou avant', () => {
    expect(kmBefore(stages, '2026-04-21')).toBe(60);
    expect(kmBefore(stages, '2026-04-30')).toBe(130.5);
  });
  it('rend 0 avant la première journée', () => {
    expect(kmBefore(stages, '2026-04-20')).toBe(0);
    expect(kmBefore(null, '2026-04-20')).toBe(0);
  });
});

describe('collectStageStoragePaths', () => {
  it('retourne les paths Storage des photos et vidéos', () => {
    const photos = {
      p1: { url: 'https://x/1.jpg', path: 'photos/2026-05-02/p1.jpg', ts: 1 },
      p2: { url: 'https://x/2.jpg', path: 'photos/2026-05-02/p2.jpg', ts: 2 }
    };
    const videos = { v1: 'https://firebasestorage.googleapis.com/v1' };
    expect(collectStageStoragePaths('2026-05-02', photos, videos)).toEqual([
      'photos/2026-05-02/p1.jpg',
      'photos/2026-05-02/p2.jpg',
      'videos/2026-05-02/v1'
    ]);
  });

  it('ignore les photos legacy base64 et les meta sans path', () => {
    const photos = {
      legacy: 'data:image/jpeg;base64,AAAA',
      noPath: { url: 'https://x/3.jpg', ts: 3 },
      emptyPath: { url: 'https://x/4.jpg', path: '', ts: 4 }
    };
    expect(collectStageStoragePaths('2026-05-02', photos, null)).toEqual([]);
  });

  it('tolère des arbres absents ou invalides', () => {
    expect(collectStageStoragePaths('2026-05-02', null, undefined)).toEqual([]);
    expect(collectStageStoragePaths('2026-05-02', 'x', 42)).toEqual([]);
  });
});

describe('dayCount', () => {
  it('compte les étapes quand elles sont chargées', () => {
    expect(dayCount({ a: {}, b: {}, c: {} }, { a: {} })).toBe(3);
  });
  it('repli sur les jours avec tracé GPX tant que les étapes sont inconnues', () => {
    expect(dayCount({}, { a: {}, b: {} })).toBe(2);
    expect(dayCount(null, { a: {} })).toBe(1);
  });
  it('0 sans étape ni tracé', () => {
    expect(dayCount(null, null)).toBe(0);
  });
});
