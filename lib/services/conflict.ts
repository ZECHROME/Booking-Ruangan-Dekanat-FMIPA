import { prisma } from '@/lib/prisma';
import { labelKelas, type DB } from '@/lib/db/helper';
import { hariDariTanggal, rentangJam } from '@/lib/time';
import type { ConflictResult } from '@/types';

// 13:00-15:00 dan 15:00-17:00 tidak bentrok.
export const overlap = (aMulai: number, aSelesai: number, bMulai: number, bSelesai: number) =>
  aMulai < bSelesai && bMulai < aSelesai;

const OK: ConflictResult = { conflict: false, message: null };

export async function detectRoomConflict(
  q: {
    roomId: number;
    tanggal: string;
    startTime: number;
    endTime: number;
    excludeBookingId?: number;
  },
  db: DB = prisma,
): Promise<ConflictResult> {
  const hari = hariDariTanggal(q.tanggal);
  const jadwalList = await db.schedule.findMany({
    where: { roomId: q.roomId, hari: hari },
    include: {
      course: true,
      kelas: true,
      bookings: { where: { tanggal: q.tanggal } },
    },
  });

  for (const jadwal of jadwalList) {
    if (!overlap(q.startTime, q.endTime, jadwal.startTime, jadwal.endTime)) {
      continue;
    }

    const override = jadwal.bookings[0];
    if (override !== undefined && override.status === 'RELEASED') {
      continue;
    }

    return {
      conflict: true,
      message: `Bentrok dengan ${jadwal.course.nama} ${labelKelas(jadwal.kelas)} jam ${rentangJam(jadwal.startTime, jadwal.endTime)}`,
    };
  }

  const bookingList = await db.booking.findMany({
    where: {
      roomId: q.roomId,
      tanggal: q.tanggal,
      scheduleId: null,
      status: { not: 'RELEASED' },
      ...(q.excludeBookingId === undefined ? {} : { id: { not: q.excludeBookingId } }),
    },
    include: { kelas: true },
  });

  for (const booking of bookingList) {
    if (!overlap(q.startTime, q.endTime, booking.startTime, booking.endTime)) {
      continue;
    }

    return {
      conflict: true,
      message: `Bentrok dengan booking pengganti ${labelKelas(booking.kelas)} jam ${rentangJam(booking.startTime, booking.endTime)}`,
    };
  }

  return OK;
}

export async function detectScheduleConflict(
  q: {
    roomId: number;
    hari: number;
    startTime: number;
    endTime: number;
    kelasId: number;
    angkatan: number;
    semesterId: number;
    excludeScheduleId?: number;
  },
  db: DB = prisma,
): Promise<ConflictResult> {
  const jadwalList = await db.schedule.findMany({
    where: {
      semesterId: q.semesterId,
      hari: q.hari,
      ...(q.excludeScheduleId === undefined ? {} : { id: { not: q.excludeScheduleId } }),
    },
    include: { course: true, kelas: true, room: true },
  });

  for (const jadwal of jadwalList) {
    if (!overlap(q.startTime, q.endTime, jadwal.startTime, jadwal.endTime)) {
      continue;
    }

    if (jadwal.roomId === q.roomId) {
      return {
        conflict: true,
        message: `Bentrok dengan ${jadwal.course.nama} ${labelKelas(jadwal.kelas)} di ${jadwal.room.name} jam ${rentangJam(jadwal.startTime, jadwal.endTime)}`,
      };
    }

    if (jadwal.kelasId === q.kelasId && jadwal.angkatan === q.angkatan) {
      return {
        conflict: true,
        message: `Kelas ini sudah punya ${jadwal.course.nama} jam ${rentangJam(jadwal.startTime, jadwal.endTime)}`,
      };
    }
  }

  return OK;
}
