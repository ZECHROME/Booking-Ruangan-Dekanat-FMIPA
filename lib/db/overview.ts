// Data untuk halaman Overview Admin: angka ringkasan dan "Aktivitas Terbaru".
import { prisma } from '@/lib/prisma';
import { hariDariTanggal, jamWITA } from '@/lib/time';
import { ambilSemesterAktif } from '@/lib/db/semester';
import type { ActivityLog } from '@/types';

export type RingkasanOverview = {
  ruanganTerpakai: number; // ruangan yang dipakai pada tanggal itu
  kormaAktif: number;
};

// Ruangan terpakai = ruangan yang punya jadwal kuliah (belum RELEASED) atau booking pengganti pada tanggal itu.
export async function ambilRingkasanOverview(tanggal: string): Promise<RingkasanOverview> {
  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return { ruanganTerpakai: 0, kormaAktif: 0 };
  }

  const terpakai = new Set<number>();

  const daftarJadwal = await prisma.schedule.findMany({
    where: { semesterId: semester.id, hari: hariDariTanggal(tanggal) },
    include: { bookings: { where: { tanggal: tanggal } } },
  });
  for (const jadwal of daftarJadwal) {
    const override = jadwal.bookings[0];
    if (override !== undefined && override.status === 'RELEASED') {
      continue;
    }
    terpakai.add(jadwal.roomId);
  }

  const daftarBooking = await prisma.booking.findMany({
    where: { semesterId: semester.id, tanggal: tanggal, scheduleId: null, status: { not: 'RELEASED' } },
    select: { roomId: true },
  });
  for (const booking of daftarBooking) {
    terpakai.add(booking.roomId);
  }

  const kormaAktif = await prisma.kormaAssignment.count({
    where: { semesterId: semester.id, isActive: true },
  });

  return { ruanganTerpakai: terpakai.size, kormaAktif: kormaAktif };
}

// 10 aktivitas terakhir (batas sesuai dokumen desain bagian 6.1). `waktu` berupa jam WITA 'HH:MM'.
export async function ambilAktivitasTerbaru(batas: number = 10): Promise<ActivityLog[]> {
  const data = await prisma.activityLog.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: batas,
  });

  const hasil: ActivityLog[] = [];
  for (const item of data) {
    hasil.push({ id: item.id, aksi: item.aksi, detail: item.detail, waktu: jamWITA(item.createdAt) });
  }
  return hasil;
}
