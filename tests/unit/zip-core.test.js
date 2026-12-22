import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import ZipCore from '../../js/core/zip-core.js';

describe('crc32', () => {
  it('correspond à la valeur de référence', () => {
    expect(ZipCore.crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926);
    if (zlib.crc32) expect(ZipCore.crc32(new TextEncoder().encode('Été'))).toBe(zlib.crc32('Été'));
  });
});

describe('zip', () => {
  const files = [{ name: 'jour-01.gpx', text: '<gpx>é</gpx>' }, { name: 'jour-02.gpx', text: '' }];

  it('écrit les signatures, le nombre de fichiers et leur contenu', () => {
    const bytes = ZipCore.zip(files, new Date(2026, 6, 3, 12));
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034B50);
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054B50);
    expect(view.getUint16(bytes.length - 12, true)).toBe(2);
    expect(new TextDecoder().decode(bytes)).toContain('<gpx>é</gpx>');
  });

  it('produit une archive que unzip accepte', () => {
    let hasUnzip = true;
    try { execFileSync('unzip', ['-v'], { stdio: 'ignore' }); } catch { hasUnzip = false; }
    if (!hasUnzip) return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'petit-dev-zip-'));
    const file = path.join(dir, 'a.zip');
    fs.writeFileSync(file, ZipCore.zip(files));
    expect(execFileSync('unzip', ['-t', file]).toString()).toMatch(/No errors detected/);
    fs.rmSync(dir, { recursive: true });
  });
});
