import { describe, it, expect } from 'vitest';
import PlanCore from '../../js/core/plan-core.js';
import DaysCore from '../../js/core/days-core.js';

// Ligne droite plein est, un point par kilomètre.
const LON_KM = 1 / (111.195 * Math.cos(47 * Math.PI / 180));
const route = PlanCore.buildRoute(Array.from({ length: 101 }, (_, i) => [47, i * LON_KM, null]));
const places = [{ name: 'Orléans', km: 0, rank: 2 }, { name: 'Blois', km: 40, rank: 2 }, { name: 'Tours', km: 100, rank: 2 }];
const trip = (plan) => ({ places, plan });
const build = (ctx) => DaysCore.build(PlanCore, { route, stages: {}, tracks: {}, ...ctx });
const track = (from, to) => ({ coords: route.pts.slice(from, to + 1), kmDay: to - from, elevGain: 12 });

describe('build — voyage planifié', () => {
  const plan = { mode: 'plan', start: '2026-07-03', cuts: [{ km: 40 }, { km: 70 }] };

  it('nomme les journées par leurs villes et laisse vide une ville inconnue', () => {
    const days = build({ trip: trip(plan) });
    expect(days.map((d) => [d.n, d.date, d.km])).toEqual([[1, '2026-07-03', 40], [2, '2026-07-04', 30], [3, '2026-07-05', 30]]);
    expect(DaysCore.routeLabel(days[0])).toBe('Orléans – Blois');
    expect(DaysCore.routeLabel(days[1])).toBe('Depuis Blois');
    expect(DaysCore.routeLabel({ start: '', end: 'Gien' })).toBe('Jusqu\'à Gien');
    expect(DaysCore.routeLabel({ start: '', end: '' })).toBe('');
    expect(days.map((d) => d.cut)).toEqual([0, 1, -1]);
    expect(days.every((d) => !d.ridden)).toBe(true);
  });

  it('le nom de nuit saisi à la main prime', () => {
    const days = build({ trip: trip({ ...plan, cuts: [{ km: 40, name: 'Chez Paul' }, { km: 70 }] }) });
    expect(days[0].end).toBe('Chez Paul');
    expect(days[1].start).toBe('Chez Paul');
  });

  it('un repos décale les dates suivantes', () => {
    const days = build({ trip: trip({ ...plan, cuts: [{ km: 40, rest: true }, { km: 70 }] }) });
    expect(days.map((d) => d.date)).toEqual(['2026-07-03', '2026-07-05', '2026-07-06']);
  });

  it('remplace le prévu par le réel et fait repartir la suite de l’arrivée', () => {
    const days = build({ trip: trip(plan), tracks: { '2026-07-03': track(0, 50) } });
    expect(days[0]).toMatchObject({ ridden: true, km: 50, up: 12 });
    expect(days[0].to).toBeCloseTo(50, 0);
    expect(days[1].from).toBeCloseTo(50, 0);
    expect(days[1].km).toBeCloseTo(20, 0);
  });
});

describe('build — au fil de la route', () => {
  const plan = { mode: 'road', cuts: [] };

  it('ne montre rien avant la première journée', () => {
    expect(build({ trip: trip(plan) })).toEqual([]);
  });

  it('enchaîne les journées roulées, avec ou sans trace', () => {
    const stages = {
      '2026-04-20': { lat: 47, lon: 40 * LON_KM, kmDay: 41 },
      '2026-04-22': { lat: 47, lon: 60 * LON_KM, kmDay: 20 }
    };
    const days = build({ trip: trip(plan), stages, tracks: { '2026-04-20': track(0, 40) } });
    expect(days.map((d) => d.n)).toEqual([1, 2]);
    expect(days[1].coords).toBeNull();
    expect(days[1].from).toBeCloseTo(40, 0);
    expect(days[1].to).toBeCloseTo(60, 0);
    expect(DaysCore.totals(days, route.km)).toMatchObject({ ridden: 2, km: 60, left: 40, avg: 30 });
  });

  it('se contente des traces tant que les étapes ne sont pas chargées', () => {
    expect(build({ trip: trip(plan), tracks: { '2026-04-20': track(0, 40) } })).toHaveLength(1);
  });

  it('sur un aller-retour, place le retour au bon kilomètre', () => {
    const there = Array.from({ length: 51 }, (_, i) => [47, i * LON_KM, null]);
    const loop = PlanCore.buildRoute(there.concat(there.slice(0, 50).reverse()));
    const back = { coords: [[47, 50 * LON_KM], [47, 20 * LON_KM]], kmDay: 30 };
    const days = DaysCore.build(PlanCore, { route: loop, trip: trip(plan), stages: {},
      tracks: { '2026-04-20': { coords: [[47, 0], [47, 50 * LON_KM]], kmDay: 50 }, '2026-04-21': back } });
    expect(days[1].to).toBeCloseTo(80, 0);
  });
});
