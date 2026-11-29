// ATURAN BISNIS booking. Halaman dan action hanya memanggil fungsi di sini.
import { prisma } from '@/lib/prisma';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { catatLog, catatRiwayat } from '@/lib/db/log';
import { kelasMilikKorma } from '@/lib/db/korma';
import { labelKelas } from '@/lib/db/helper';
import { cariBentrokRuangan, simpanBookingPengganti } from '@/lib/db/booking';
import { hariDariTanggal, tanggalHariIniWITA } from '@/lib/time';
import { MAX_ALASAN } from '@/lib/constants';
import { bolehPindah } from '@/lib/services/booking-state';
import type { BookingStatus, ConflictResult, User } from '@/types';

export type KormaItem = {
  key: string;
  kind: 'schedule' | 'booking';
  scheduleId?: number;
  bookingId?: number;
  judul: string;
  kelasLabel: string;
  roomName: string;
  startTime: number;
  endTime: number;
  status: BookingStatus;
};

export type Result = { ok: boolean; message: string };
const gagal = (message: string): Result => ({ ok: false, message });

// Daftar kelas yang dipegang Korma pada satu tanggal (jadwal kuliah + booking pengganti).
export async function getKormaItems(userId: number, tanggal: string): Promise<KormaItem[]> {
  const semester = await ambilSemesterAktif();
  if (semester === null) return [];
  const kelasIds = await kelasMilikKorma(userId);
  if (kelasIds.length === 0) return [];

  const hari = hariDariTanggal(tanggal);
  const items: KormaItem[] = [];
  const schedules = await prisma.schedule.findMany({
    where: { semesterId: semester.id, kelasId: { in: kelasIds }, hari },
    include: { course: true, kelas: true, room: true },
    orderBy: { startTime: 'asc' },
  });
  for (const s of schedules) {
    const ov = await prisma.booking.findFirst({ where: { scheduleId: s.id, tanggal } });
    items.push({
      key: `s-${s.id}`, kind: 'schedule', scheduleId: s.id,
      judul: s.course.nama,
      kelasLabel: labelKelas(s.kelas),
      roomName: s.room.name,
      startTime: s.startTime, endTime: s.endTime,
      status: ov?.status ?? 'SHADOW_BOOKED',
    });
  }
  const bookingPengganti = await prisma.booking.findMany({
    where: { semesterId: semester.id, scheduleId: null, kelasId: { in: kelasIds }, tanggal },
    include: { room: true, kelas: true },
    orderBy: { startTime: 'asc' },
  });
  for (const b of bookingPengganti) {
    items.push({
      key: `b-${b.id}`, kind: 'booking', bookingId: b.id,
      judul: b.reason ?? 'Booking ruang pengganti',
      kelasLabel: labelKelas(b.kelas),
      roomName: b.room.name,
      startTime: b.startTime, endTime: b.endTime, status: b.status,
    });
  }
  return items.sort((a, b) => a.startTime - b.startTime);
}

type Target = { scheduleId?: number; bookingId?: number };

async function pindahStatus(
  user: User,
  target: Target,
  tanggal: string,
  statusTujuan: BookingStatus,
  reason?: string,
): Promise<Result> {
  try {
    return await prisma.$transaction(async (tx) => {
      const semester = await ambilSemesterAktif(tx);
      if (semester === null) return gagal('Belum ada semester aktif');
      const kelasIds = await kelasMilikKorma(user.id, tx);

      let statusSaatIni: BookingStatus;
      let bookingId: number | undefined;
      let dataBooking:
        | { roomId: number; kelasId: number; startTime: number; endTime: number }
        | undefined;

      if (target.scheduleId !== undefined) {
        const schedule = await tx.schedule.findFirst({
          where: { id: target.scheduleId, semesterId: semester.id },
        });
        if (schedule === null) return gagal('Jadwal tidak ditemukan');
        if (!kelasIds.includes(schedule.kelasId)) return gagal('Kelas ini bukan tanggung jawab Anda');

        const booking = await tx.booking.findFirst({
          where: { scheduleId: schedule.id, tanggal },
        });
        statusSaatIni = booking?.status ?? 'SHADOW_BOOKED';
        bookingId = booking?.id;
        dataBooking = {
          roomId: schedule.roomId,
          kelasId: schedule.kelasId,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
        };
      } else {
        if (target.bookingId === undefined) return gagal('Booking tidak ditemukan');
        const booking = await tx.booking.findUnique({ where: { id: target.bookingId } });
        if (booking === null) return gagal('Booking tidak ditemukan');
        if (booking.semesterId !== semester.id || !kelasIds.includes(booking.kelasId)) {
          return gagal('Booking ini bukan milik kelas Anda');
        }
        statusSaatIni = booking.status;
        bookingId = booking.id;
        dataBooking = {
          roomId: booking.roomId,
          kelasId: booking.kelasId,
          startTime: booking.startTime,
          endTime: booking.endTime,
        };
      }

      if (!bolehPindah(statusSaatIni, statusTujuan)) {
        return gagal(`Status ${statusSaatIni} tidak dapat diubah menjadi ${statusTujuan}`);
      }

      let booking;
      if (bookingId !== undefined) {
        booking = await tx.booking.update({
          where: { id: bookingId },
          data: { status: statusTujuan, reason: reason ?? undefined },
        });
      } else {
        booking = await tx.booking.create({
          data: {
            scheduleId: target.scheduleId,
            roomId: dataBooking!.roomId,
            kelasId: dataBooking!.kelasId,
            semesterId: semester.id,
            tanggal,
            startTime: dataBooking!.startTime,
            endTime: dataBooking!.endTime,
            status: statusTujuan,
            reason,
            bookedBy: user.id,
          },
        });
      }

      await catatRiwayat(tx, {
        bookingId: booking.id,
        fromStatus: statusSaatIni,
        toStatus: statusTujuan,
        actorId: user.id,
        note: reason ?? null,
      });
      await catatLog(tx, {
        aksi: statusTujuan === 'CONFIRMED' ? 'KELAS_DIKONFIRMASI' : 'SLOT_DILEPAS',
        detail: statusTujuan === 'CONFIRMED'
          ? `${user.nama} mengonfirmasi kelas berjalan`
          : `${user.nama} melepas slot. Alasan: ${reason ?? ''}`,
        actorId: user.id,
      });
      return { ok: true, message: '' };
    });
  } catch (error) {
    console.error('Gagal mengubah status booking:', error);
    return gagal('Terjadi kesalahan pada server. Coba lagi.');
  }
}

export async function konfirmasiKelas(user: User, t: Target, tanggal: string): Promise<Result> {
  return pindahStatus(user, t, tanggal, 'CONFIRMED');
}

export async function lepasSlot(user: User, t: Target, alasan: string, tanggal: string): Promise<Result> {
  if (!alasan.trim()) return gagal('Alasan wajib dipilih');
  if (alasan.length > MAX_ALASAN) return gagal(`Alasan maksimal ${MAX_ALASAN} karakter`);
  return pindahStatus(user, t, tanggal, 'RELEASED', alasan);
}

export type BookInput = { roomId: number; tanggal: string; startTime: number; endTime: number; reason: string };

export function validasiBooking(input: BookInput): string | null {
  // Keberadaan ruangan diperiksa di dalam transaksi database (lib/db/booking.ts).
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tanggal)) return 'Tanggal tidak valid';
  if (input.tanggal < tanggalHariIniWITA()) return 'Tanggal tidak boleh sebelum hari ini';
  if (!(input.startTime < input.endTime)) return 'Jam selesai harus setelah jam mulai';
  if (!input.reason.trim()) return 'Alasan pemesanan wajib diisi';
  if (input.reason.length > MAX_ALASAN) return `Alasan maksimal ${MAX_ALASAN} karakter`;
  return null;
}

export async function cekBentrokBooking(input: Omit<BookInput, 'reason'>): Promise<ConflictResult> {
  const pesan = await cariBentrokRuangan(prisma, { ...input, reason: '' });
  return { conflict: pesan !== null, message: pesan };
}

// Format input diperiksa di sini, lalu penyimpanan + cek bentrok + kunci anti double-booking
// dilakukan di dalam transaksi database (lib/db/booking.ts).
export async function bookRuangPengganti(user: User, input: BookInput): Promise<Result> {
  const err = validasiBooking(input);
  if (err) {
    return gagal(err);
  }
  return await simpanBookingPengganti({ id: user.id, nama: user.nama }, input);
}
