// Mencatat riwayat booking dan log aktivitas.
// Parameter pertama "db" supaya bisa dipanggil DI DALAM transaksi
// (kalau transaksi gagal, catatannya ikut dibatalkan, jadi data tetap konsisten).
import type { BookingStatus } from '@prisma/client';
import type { DB } from '@/lib/db/helper';

// Catatan di halaman "Aktivitas Terbaru" Admin.
export async function catatLog(
  db: DB,
  data: { aksi: string; detail: string; actorId: number | null },
): Promise<void> {
  await db.activityLog.create({
    data: {
      aksi: data.aksi,
      detail: data.detail,
      actorId: data.actorId,
    },
  });
}

// Catatan setiap perpindahan status booking.
// fromStatus = null artinya booking baru dibuat.
export async function catatRiwayat(
  db: DB,
  data: {
    bookingId: number;
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    actorId: number;
    note: string | null;
  },
): Promise<void> {
  await db.bookingHistory.create({
    data: {
      bookingId: data.bookingId,
      fromStatus: data.fromStatus,
      toStatus: data.toStatus,
      actorId: data.actorId,
      note: data.note,
    },
  });
}
