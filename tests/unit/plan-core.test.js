import { describe, it, expect } from 'vitest';
import PlanCore from '../../js/core/plan-core.js';

// Itinéraire droit vers le nord : 1 point par km environ.
const line = (km, ele) => Array.from({ length: km + 1 }, (_, i) => [45 + i / 111.195, 5, ele ? ele(i) : null]);
const flat = PlanCore.buildRoute(line(300));
const loire = PlanCore.buildRoute(line(300, (i) => 90 - i * 0.28));
// 100 km de plat puis 100 km de montagnes russes (500 m tous les 10 km).
const alps = PlanCore.buildRoute(line(200, (i) => (i < 100 ? 200 : 200 + (i % 20 < 10 ? i % 10 : 10 - i % 10) * 50)));

describe('PlanCore.buildRoute', () => {
  it('mesure la distance et ignore l\'altitude absente', () => {
    expect(flat.km).toBeCloseTo(300, 0);
    expect(flat.ele).toBeNull();
    expect(flat.up).toBe(0);
  });
  it('ne compte pas les traversées dans la distance', () => {
    const r = PlanCore.buildRoute([[45, 5], [45.1, 5], [50, 5], [50.1, 5]], [2]);
    expect(r.km).toBeCloseTo(22.2, 0);
  });
  it('reprend les km déjà mesurés sur la trace complète', () => {
    expect(PlanCore.buildRoute([[45, 5, null, 0], [45.1, 5, null, 25]]).km).toBe(25);
  });
  it('filtre le bruit de GPS dans la montée', () => {
    const noisy = PlanCore.buildRoute(line(100, (i) => 100 + (i % 2) * 3));
    expect(noisy.up).toBe(0);
  });
});

describe('PlanCore.splitDays', () => {
  it('coupe un itinéraire plat en journées de même longueur', () => {
    const days = PlanCore.daysFromCuts(flat, PlanCore.splitDays(flat, 5), '2027-07-03');
    expect(days).toHaveLength(5);
    days.forEach((d) => expect(d.km).toBeGreaterThan(58));
    days.forEach((d) => expect(d.km).toBeLessThan(62));
    expect(days[4].date).toBe('2027-07-07');
  });
  it('raccourcit les journées qui montent', () => {
    const [a, b] = PlanCore.daysFromCuts(alps, PlanCore.splitDays(alps, 2));
    expect(a.km).toBeGreaterThan(b.km + 10);
    expect(Math.abs(a.hours - b.hours)).toBeLessThan(1);
  });
  it('borne le nombre de journées', () => {
    expect(PlanCore.splitDays(flat, 1)).toEqual([]);
    expect(PlanCore.splitDays(flat, 0)).toEqual([]);
    expect(PlanCore.splitDays(flat, 999)).toHaveLength(PlanCore.MAX_DAYS - 1);
  });
});

describe('PlanCore.suggestMode', () => {
  it('propose de planifier un voyage court et d\'avancer au fil de la route sinon', () => {
    expect(PlanCore.suggestMode(loire)).toBe('plan');
    expect(PlanCore.suggestMode({ km: 2978, up: 0 })).toBe('road');
  });
});

describe('PlanCore.moveCut', () => {
  const cuts = [{ km: 60, bed: { name: 'Camping' } }, { km: 120 }];
  it('déplace une nuit et oublie le couchage choisi', () => {
    expect(PlanCore.moveCut(cuts, 0, 70, 180)).toEqual([{ km: 70 }, { km: 120 }]);
    expect(cuts[0].km).toBe(60);
  });
  it('la garde entre ses voisines', () => {
    expect(PlanCore.moveCut(cuts, 0, 500, 180)[0].km).toBe(119);
    expect(PlanCore.moveCut(cuts, 1, 500, 180)[1].km).toBe(179);
    expect(PlanCore.moveCut(cuts, 0, -5, 180)[0].km).toBe(1);
  });
  it('garde le couchage si la nuit ne bouge pas', () => {
    expect(PlanCore.moveCut(cuts, 0, 60, 180)[0].bed.name).toBe('Camping');
  });
});

describe('PlanCore.ribbon', () => {
  it('reste un trait plat sans altitude et le long d\'un fleuve', () => {
    expect(PlanCore.ribbon(flat, 50).relief).toBe(0);
    expect(PlanCore.ribbon(loire, 50).pts.every((p) => p.h === 0)).toBe(true);
  });
  it('dessine le relief quand il existe', () => {
    const r = PlanCore.ribbon(alps, 200);
    expect(r.relief).toBeGreaterThan(0.5);
    expect(Math.max(...r.pts.map((p) => p.h))).toBeCloseTo(r.relief, 1);
  });
});

describe('PlanCore lieux', () => {
  const places = PlanCore.projectPlaces(flat, [
    { name: 'Loin', lat: 45.5, lon: 6 }, { name: 'Blois', lat: 46, lon: 5.01, rank: 2 }, { name: 'Départ', lat: 45, lon: 5 },
  ]);
  it('projette les lieux proches et écarte les autres', () => {
    expect(places.map((p) => p.name)).toEqual(['Départ', 'Blois']);
    expect(places[1].km).toBeCloseTo(111, 0);
  });
  it('nomme un point, sinon rend une chaîne vide', () => {
    expect(PlanCore.placeAt(places, 113)).toBe('Blois');
    expect(PlanCore.placeAt(places, 200.4)).toBe('');
    expect(PlanCore.placeAt(null, 0)).toBe('');
  });
  it('n\'écrit que des étiquettes qui tiennent, les grandes villes d\'abord', () => {
    const l = PlanCore.ribbonLabels([{ name: 'Village', km: 50, rank: 0 }, { name: 'Tours', km: 52, rank: 2 }, { name: 'Bord', km: 0, rank: 2 }], 100, 400);
    expect(l.map((x) => x.name)).toEqual(['Tours']);
  });
});

describe('PlanCore.placesQuery', () => {
  it('cherche les villes le long de la route et les villages autour des nuits', () => {
    const q = PlanCore.placesQuery(flat, [100, 200]);
    expect(q.match(/city\|town/g)).toHaveLength(8);
    expect(q.match(/place=village/g)).toHaveLength(4);
  });
});

describe('PlanCore.rideFrom', () => {
  it('surligne le tronçon roulé à la suite du précédent', () => {
    const r = PlanCore.rideFrom(flat, 60, 50, 1);
    expect(r.stage.kmTotal).toBe(110);
    expect(r.stage.kmDay).toBe(50);
    expect(r.track.coords[0][0]).toBeCloseTo(45 + 60 / 111.195, 1);
  });
  it('s\'arrête à l\'arrivée', () => {
    expect(PlanCore.rideFrom(flat, 290, 50, 1).stage.kmDay).toBeCloseTo(10, 0);
  });
});

describe('PlanCore formats', () => {
  it('écrit les heures et les nombres', () => {
    expect(PlanCore.formatHours(7.34)).toBe('7 h 20');
    expect(PlanCore.formatHours(5)).toBe('5 h');
    expect(PlanCore.formatHours(6.99)).toBe('7 h');
    expect(PlanCore.formatHours(0.4)).toBe('20 min');
    expect(PlanCore.formatInt(18130)).toBe('18\u00a0130');
  });
  it('fait tourner les cinq encres', () => {
    expect(PlanCore.inkOf(1)).toBe('rose');
    expect(PlanCore.inkOf(6)).toBe('rose');
    expect(PlanCore.inkOf(5)).toBe('violet');
  });
  it('décale une date sans dépendre du fuseau', () => {
    expect(PlanCore.addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(PlanCore.addDays('2027-12-31', 1)).toBe('2028-01-01');
  });
});

describe('settleCut', () => {
  const flat = PlanCore.buildRoute(Array.from({ length: 101 }, (_, i) => [47, i * 0.013, null]));
  it('déplace simplement la nuit si la suivante est encore devant', () => {
    expect(PlanCore.settleCut(flat, [{ km: 30 }, { km: 60 }], 0, 40)).toEqual([{ km: 40 }, { km: 60 }]);
  });
  it('répartit la suite quand la journée a dépassé la nuit suivante', () => {
    const cuts = PlanCore.settleCut(flat, [{ km: 20 }, { km: 40 }, { km: 60 }], 0, 50);
    expect(cuts).toHaveLength(3);
    expect(cuts[0].km).toBe(50);
    expect(cuts[1].km).toBeGreaterThan(50);
    expect(cuts[2].km).toBeGreaterThan(cuts[1].km);
  });
});

describe('repos', () => {
  const flat = PlanCore.buildRoute(Array.from({ length: 101 }, (_, i) => [47, i * 0.013, null]));
  it('décale les dates et survit au déplacement de la nuit', () => {
    const cuts = PlanCore.moveCut([{ km: 30, rest: true }, { km: 60 }], 0, 35, flat.km);
    expect(cuts[0]).toEqual({ km: 35, rest: true });
    expect(PlanCore.daysFromCuts(flat, cuts, '2026-12-30').map((d) => d.date)).toEqual(['2026-12-30', '2027-01-01', '2027-01-02']);
  });

  describe('snapCuts', () => {
    const route = { km: 300 };
    it('cale une nuit sur la ville voisine', () => {
      expect(PlanCore.snapCuts(route, [{ km: 100 }, { km: 200 }], [{ name: 'A', km: 104 }, { name: 'B', km: 230 }]))
        .toEqual([{ km: 104 }, { km: 200 }]);
    });
    it('laisse une nuit nommée et supporte l\'absence de villes', () => {
      const cuts = [{ km: 100, name: 'Chez Lou' }];
      expect(PlanCore.snapCuts(route, cuts, [{ name: 'A', km: 104 }])).toEqual(cuts);
      expect(PlanCore.snapCuts(route, cuts)).toEqual(cuts);
    });
  });

  it('ribbonLabels écarte les noms des poignées', () => {
    const [l] = PlanCore.ribbonLabels([{ name: 'Tours', km: 50 }], 100, 1000, [500]);
    expect(l.x - l.half).toBeGreaterThan(510);
    expect(PlanCore.ribbonLabels([{ name: 'Tours', km: 50 }], 100, 1000)[0].x).toBe(500);
  });
});
