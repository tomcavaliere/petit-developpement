import { describe, it, expect } from 'vitest';
import GpxCore from '../../js/core/gpx-core.js';

const pt = (lat, lon, ele, tag = 'trkpt') => `<${tag} lat="${lat}" lon="${lon}">${ele === undefined ? '' : `<ele>${ele}</ele>`}</${tag}>`;
const gpx = (body) => `<?xml version="1.0"?><gpx version="1.1">${body}</gpx>`;

describe('GpxCore.parseRoute', () => {
  it('lit une trace avec altitude et son nom', () => {
    const r = GpxCore.parseRoute(gpx(`<trk><name>Loire &amp; mer</name><trkseg>${pt(47, 0, 80)}${pt(47.01, 0, 82)}</trkseg></trk>`));
    expect(r.ok).toBe(true);
    expect(r.name).toBe('Loire & mer');
    expect(r.pts[0]).toEqual([47, 0, 80, 0]);
    expect(r.pts[1][3]).toBeCloseTo(1.11, 2);
    expect(r.breaks).toEqual([]);
  });
  it('accepte un GPX sans altitude', () => {
    const r = GpxCore.parseRoute(gpx(`<trk><trkseg>${pt(47, 0)}${pt(47.01, 0)}</trkseg></trk>`));
    expect(r.pts[0]).toEqual([47, 0, null, 0]);
  });
  it('accepte lon avant lat et les points auto-fermants', () => {
    const r = GpxCore.parseRoute(gpx("<trk><trkseg><trkpt lon='1' lat='47'/><trkpt lon='1' lat='47.1'/></trkseg></trk>"));
    expect(r.pts.length).toBe(2);
    expect(r.pts[1][0]).toBe(47.1);
  });
  it('retombe sur une route (rte) quand il n\'y a pas de trace', () => {
    const r = GpxCore.parseRoute(gpx(`<rte><name>R</name>${pt(1, 1, 0, 'rtept')}${pt(1, 1.1, 0, 'rtept')}</rte>`));
    expect(r.ok).toBe(true);
    expect(r.name).toBe('R');
  });
  it('recoud les segments proches et coupe au-delà de 3 km', () => {
    const r = GpxCore.parseRoute(gpx(`<trk><trkseg>${pt(47, 0)}${pt(47.01, 0)}</trkseg><trkseg>${pt(47.011, 0)}${pt(47.02, 0)}</trkseg><trkseg>${pt(48, 0)}${pt(48.01, 0)}</trkseg></trk>`));
    expect(r.pts.length).toBe(6);
    expect(r.breaks).toEqual([4]);
  });
  it('garde les points nommés', () => {
    const r = GpxCore.parseRoute(gpx(`<wpt lat="47" lon="0"><name>Tours</name></wpt><trk><trkseg>${pt(47, 0)}${pt(47.1, 0)}</trkseg></trk>`));
    expect(r.places).toEqual([{ name: 'Tours', lat: 47, lon: 0 }]);
  });
  it('allège les très longues traces en gardant départ et arrivée', () => {
    const many = Array.from({ length: 20000 }, (_, i) => pt((40 + i / 10000).toFixed(4), 0)).join('');
    const r = GpxCore.parseRoute(gpx(`<trk><trkseg>${many}</trkseg></trk>`));
    expect(r.pts.length).toBeLessThanOrEqual(GpxCore.MAX_POINTS + 1);
    expect(r.pts[0][0]).toBe(40);
    expect(r.pts[r.pts.length - 1][3]).toBeCloseTo(222.4, 0);
    expect(r.pts[r.pts.length - 1][0]).toBeCloseTo(41.9999, 4);
  });
  it.each([null, '', '<kml/>'])('refuse un contenu qui n\'est pas un GPX (%s)', (v) => {
    expect(GpxCore.parseRoute(v).ok).toBe(false);
  });
  it('refuse un GPX sans trace et ignore les coordonnées impossibles', () => {
    expect(GpxCore.parseRoute(gpx('<wpt lat="1" lon="1"><name>x</name></wpt>')).ok).toBe(false);
    expect(GpxCore.parseRoute(gpx(`<trk><trkseg>${pt(999, 0)}${pt(47, 0)}</trkseg></trk>`)).ok).toBe(false);
  });
});

describe('GpxCore.toGpx', () => {
  it('produit un GPX relisible, coupures comprises, nom échappé', () => {
    const pts = [[47, 0, 10], [47.01, 0, 12], [48, 0, null], [48.01, 0, null]];
    const xml = GpxCore.toGpx('Jour 1 <A & B>', pts, [2]);
    const back = GpxCore.parseRoute(xml);
    expect(back.name).toBe('Jour 1 <A & B>');
    expect(back.pts.map((p) => p.slice(0, 3))).toEqual(pts);
    expect(back.breaks).toEqual([2]);
  });
});

describe('GpxCore.tripName', () => {
  it('préfère le nom du GPX, puis celui du fichier', () => {
    expect(GpxCore.tripName('Loire', 'x.gpx')).toBe('Loire');
    expect(GpxCore.tripName('', 'la-loire_a-velo.GPX')).toBe('la loire a velo');
    expect(GpxCore.tripName('', '')).toBe('Mon voyage');
  });
});
