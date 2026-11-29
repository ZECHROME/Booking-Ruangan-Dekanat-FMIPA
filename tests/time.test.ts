import assert from 'node:assert/strict';
import test from 'node:test';
import { hariDariTanggal, hitungStatusJam, tanggalHariIniWITA } from '../lib/time';

test('hariDariTanggal menghitung hari dari tanggal kalender', () => {
  assert.equal(hariDariTanggal('2026-11-30'), 1);
});

test('hitungStatusJam membedakan jadwal selesai, berlangsung, dan terjadwal', () => {
  assert.equal(hitungStatusJam(480, 540, 540), 'SELESAI');
  assert.equal(hitungStatusJam(480, 540, 500), 'BERLANGSUNG');
  assert.equal(hitungStatusJam(480, 540, 479), 'TERJADWAL');
});

test('tanggalHariIniWITA memakai tanggal lokal WITA', () => {
  const tanggalUTC = new Date('2026-11-30T16:30:00.000Z');
  assert.equal(tanggalHariIniWITA(tanggalUTC), '2026-12-01');
});
