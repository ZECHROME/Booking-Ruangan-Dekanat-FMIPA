// Pernak-pernik kecil yang dipakai file-file di folder lib/db.
import type { Prisma } from '@prisma/client';
import type { Room } from '@/types';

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

export function ubahDataRuangan(ruangan: {
  id: number;
  name: string;
  floor: number;
  capacity: number;
  facilities: Prisma.JsonValue;
}): Room {
  // MySQL mengembalikan kolom JSON sebagai array. MariaDB (bawaan XAMPP) menyimpan JSON sebagai teks,
  // jadi nilainya bisa datang sebagai string '["Proyektor","AC"]'. Dua-duanya ditangani di sini.
  let daftarFasilitas: Prisma.JsonValue = ruangan.facilities;
  if (typeof daftarFasilitas === 'string') {
    try {
      daftarFasilitas = JSON.parse(daftarFasilitas) as Prisma.JsonValue;
    } catch {
      throw new Error(`Fasilitas ruangan ${ruangan.name} bukan JSON yang valid`);
    }
  }

  if (!Array.isArray(daftarFasilitas)) {
    throw new Error(`Fasilitas ruangan ${ruangan.name} bukan daftar`);
  }

  const facilities: string[] = [];
  for (const item of daftarFasilitas) {
    if (typeof item !== 'string') {
      throw new Error(`Fasilitas ruangan ${ruangan.name} harus berupa teks`);
    }
    facilities.push(item);
  }

  return {
    id: ruangan.id,
    name: ruangan.name,
    floor: ruangan.floor,
    capacity: ruangan.capacity,
    facilities: facilities,
  };
}
