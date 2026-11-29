import assert from 'node:assert/strict';
import test from 'node:test';
import { angkatanDariNim, daftarSchema } from '../lib/validators/auth';

test('angkatanDariNim mengambil dua digit pertama sebagai angkatan', () => {
  assert.equal(angkatanDariNim('2608561105'), 2026);
});

test('daftarSchema menerima data valid dan menolak NIM atau konfirmasi yang salah', () => {
  const valid = {
    nama: 'Zia',
    nim: '2608561105',
    kelasId: '2',
    password: 'rahasia123',
    konfirmasi: 'rahasia123',
  };
  assert.equal(daftarSchema.safeParse(valid).success, true);
  assert.equal(daftarSchema.safeParse({ ...valid, nim: '123' }).success, false);
  assert.equal(daftarSchema.safeParse({ ...valid, konfirmasi: 'berbeda123' }).success, false);
});
