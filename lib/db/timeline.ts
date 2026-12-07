// Data untuk halaman Schedule (tampilan Timeline dan Cari Ruangan).
// Mengganti getBlocksForDate() dari lib/mock-data.ts. Bentuk hasilnya sama (tipe TimelineBlock).
//
// Satu blok = satu jadwal kuliah mingguan pada tanggal itu, ATAU satu booking ruang pengganti.
// Jadwal kuliah yang belum punya baris booking pada tanggal tersebut berstatus SHADOW_BOOKED.
import { prisma } from '@/lib/prisma';
import { hariDariTanggal } from '@/lib/time';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { labelKelas } from '@/lib/db/helper';
import type { DB } from '@/lib/db/helper';
import type { BookingStatus, TimelineBlock } from '@/types';

type InfoKorma = { nama: string; noHp: string; angkatan: number };

// Korma aktif semua kelas pada semester aktif, dikelompokkan per kelasId (satu query untuk semua).
async function petaKormaAktif(semesterId: number, db: DB): Promise<Map<number, InfoKorma>> {
  const peta = new Map<number, InfoKorma>();
  const daftar = await db.kormaAssignment.findMany({
    where: { semesterId: semesterId, isActive: true },
    include: { user: true },
  });
  for (const item of daftar) {
    peta.set(item.kelasId, { nama: item.user.nama, noHp: item.noHp, angkatan: item.user.angkatan });
  }
  return peta;
}

export async function ambilBlokTimeline(tanggal: string, db: DB = prisma): Promise<TimelineBlock[]> {
  const hasil: TimelineBlock[] = [];

  const semester = await ambilSemesterAktif(db);
  if (semester === null) {
    return hasil;
  }

  const hari = hariDariTanggal(tanggal);
  const korma = await petaKormaAktif(semester.id, db);

  // A. Jadwal kuliah mingguan pada hari tersebut (+ baris override status tanggal itu, kalau ada)
  const daftarJadwal = await db.schedule.findMany({
    where: { semesterId: semester.id, hari: hari },
    include: { course: true, kelas: true, bookings: { where: { tanggal: tanggal } } },
  });
  for (const jadwal of daftarJadwal) {
    const override = jadwal.bookings[0];
    let status: BookingStatus = 'SHADOW_BOOKED';
    if (override !== undefined) {
      status = override.status;
    }
    const infoKorma = korma.get(jadwal.kelasId);

    hasil.push({
      id: `s-${jadwal.id}`,
      roomId: jadwal.roomId,
      tanggal: tanggal,
      startTime: jadwal.startTime,
      endTime: jadwal.endTime,
      status: status,
      judul: jadwal.course.nama,
      kelasLabel: labelKelas(jadwal.kelas),
      angkatan: jadwal.angkatan,
      kormaNama: infoKorma === undefined ? '-' : infoKorma.nama,
      kormaNoHp: infoKorma === undefined ? '-' : infoKorma.noHp,
      sumber: 'JADWAL',
      scheduleId: jadwal.id,
      bookingId: override === undefined ? undefined : override.id,
    });
  }

  // B. Booking ruang pengganti pada tanggal tersebut
  const daftarBooking = await db.booking.findMany({
    where: { semesterId: semester.id, tanggal: tanggal, scheduleId: null },
    include: { kelas: true },
  });
  for (const booking of daftarBooking) {
    const infoKorma = korma.get(booking.kelasId);
    let judul = 'Booking ruang pengganti';
    if (booking.reason !== null && booking.reason !== '') {
      judul = booking.reason;
    }

    hasil.push({
      id: `b-${booking.id}`,
      roomId: booking.roomId,
      tanggal: tanggal,
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
      judul: judul,
      kelasLabel: labelKelas(booking.kelas),
      angkatan: infoKorma === undefined ? 0 : infoKorma.angkatan,
      kormaNama: infoKorma === undefined ? '-' : infoKorma.nama,
      kormaNoHp: infoKorma === undefined ? '-' : infoKorma.noHp,
      sumber: 'BOOKING',
      bookingId: booking.id,
    });
  }

  hasil.sort((a, b) => a.startTime - b.startTime);
  return hasil;
}
