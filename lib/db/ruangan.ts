// Pengambil data ruangan untuk Timeline, Cari Ruangan, dan form booking.
// Mengganti `rooms` / getRoom() dari lib/mock-data.ts. Bentuk hasilnya sama (tipe Room di types/index.ts).
import { prisma } from '@/lib/prisma';
import { ubahDataRuangan } from '@/lib/db/helper';
import type { DB } from '@/lib/db/helper';
import type { Room } from '@/types';

// Semua ruangan, urut nama (FMIPA 1.1, 1.2, ..., LABKOM 1, LABKOM 2).
export async function ambilDaftarRuangan(db: DB = prisma): Promise<Room[]> {
  const data = await db.room.findMany({ orderBy: { name: 'asc' } });
  const hasil: Room[] = [];
  for (const ruangan of data) {
    hasil.push(ubahDataRuangan(ruangan));
  }
  return hasil;
}

// Satu ruangan, atau null kalau id tidak ada.
export async function cariRuangan(id: number, db: DB = prisma): Promise<Room | null> {
  const ruangan = await db.room.findUnique({ where: { id: id } });
  if (ruangan === null) {
    return null;
  }
  return ubahDataRuangan(ruangan);
}
