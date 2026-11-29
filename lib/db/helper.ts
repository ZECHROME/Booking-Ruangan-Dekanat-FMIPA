// Pernak-pernik kecil yang dipakai file-file di folder lib/db.
import type { Prisma } from '@prisma/client';

// "db" boleh berupa prisma biasa ATAU "tx" (koneksi di dalam transaksi).
// Dengan begitu satu fungsi bisa dipakai di dua situasi.
export type DB = Prisma.TransactionClient;

// Mengubah data kelas menjadi teks: { tipe: 'REGULER', kode: 'A' } -> "Reguler A"
export function labelKelas(kelas: { tipe: string; kode: string }): string {
  if (kelas.tipe === 'REGULER') {
    return 'Reguler ' + kelas.kode;
  } else {
    return 'MKU ' + kelas.kode;
  }
}

// Mengubah tanggal (Date) menjadi teks 'YYYY-MM-DD'
export function tanggalKeString(tanggal: Date): string {
  return tanggal.toISOString().slice(0, 10);
}
