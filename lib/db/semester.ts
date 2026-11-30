import { prisma } from '@/lib/prisma';
import type { DB } from '@/lib/db/helper';

// Mengambil semester yang sedang aktif. Hasilnya null kalau belum ada (jalankan seed dulu).
// "db: DB = prisma" artinya: kalau tidak diberi db, pakai prisma biasa.
export async function ambilSemesterAktif(db: DB = prisma) {
  const semester = await db.semester.findFirst({ where: { isActive: true } });
  return semester;
}

// Tahun pertama pada nama semester: "Ganjil 2026 / 2027" -> 2026. Null kalau tidak ada angka tahun.
export function tahunAwalSemester(nama: string): number | null {
  const cocok = nama.match(/(\d{4})/);
  if (cocok === null) {
    return null;
  }
  return Number(cocok[1]);
}

// Angkatan terbaru = tahun awal semester aktif (semester 2026/2027 -> angkatan 2026).
// Dipakai untuk aturan "kelas MKU hanya untuk angkatan terbaru" dan batas NIM saat mendaftar.
export async function ambilAngkatanTerbaru(db: DB = prisma): Promise<number> {
  const semester = await ambilSemesterAktif(db);
  if (semester !== null) {
    const tahun = tahunAwalSemester(semester.nama);
    if (tahun !== null) {
      return tahun;
    }
  }
  return new Date().getFullYear();
}
