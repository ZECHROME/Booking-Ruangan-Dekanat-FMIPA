import { prisma } from '@/lib/prisma';
import type { DB } from '@/lib/db/helper';

// Mengambil semester yang sedang aktif. Hasilnya null kalau belum ada (jalankan seed dulu).
// "db: DB = prisma" artinya: kalau tidak diberi db, pakai prisma biasa.
export async function ambilSemesterAktif(db: DB = prisma) {
  const semester = await db.semester.findFirst({ where: { isActive: true } });
  return semester;
}
