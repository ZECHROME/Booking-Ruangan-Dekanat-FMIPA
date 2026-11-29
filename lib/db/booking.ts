// Booking ruang pengganti yang AMAN dari double-booking.
//
// Masalahnya: kalau dua Korma menekan tombol Book pada ruangan + jam yang sama di detik yang sama,
// keduanya bisa lolos cek bentrok lalu keduanya tersimpan. Solusinya "transaksi + kunci":
//   1. Mulai transaksi (semua langkah berhasil bersama, atau batal bersama)
//   2. KUNCI baris ruangan  -> Korma kedua harus menunggu sampai Korma pertama selesai
//   3. Cek bentrok (sekarang aman, karena tidak ada yang bisa menyela)
//   4. Simpan booking + riwayat + log
//   5. Selesai -> kunci dilepas -> Korma kedua lanjut, cek bentrok, dan MENDAPAT PENOLAKAN
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { overlap } from '@/lib/services/conflict';
import { hariDariTanggal, rentangJam } from '@/lib/time';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { catatLog, catatRiwayat } from '@/lib/db/log';
import { labelKelas } from '@/lib/db/helper';
import type { DB } from '@/lib/db/helper';

export type BookingInput = {
  roomId: number;
  tanggal: string; // 'YYYY-MM-DD'
  startTime: number; // menit sejak 00:00
  endTime: number;
  reason: string;
};
export type HasilBooking = { ok: boolean; message: string };

function gagal(pesan: string): HasilBooking {
  return { ok: false, message: pesan };
}

// ---------------------------------------------------------------------
// Cek bentrok ruangan. Mengembalikan teks pesan kalau bentrok, atau null kalau aman.
// Aturan: jadwal kuliah + booking pengganti menghalangi. Yang berstatus RELEASED tidak menghalangi.
// ---------------------------------------------------------------------
export async function cariBentrokRuangan(db: DB, input: BookingInput): Promise<string | null> {
  const hari = hariDariTanggal(input.tanggal);

  // A. Bentrok dengan jadwal kuliah mingguan di ruangan dan hari yang sama
  const daftarJadwal = await db.schedule.findMany({
    where: { roomId: input.roomId, hari: hari },
    include: { course: true, kelas: true },
  });

  for (const jadwal of daftarJadwal) {
    const bertabrakan = overlap(input.startTime, input.endTime, jadwal.startTime, jadwal.endTime);
    if (bertabrakan) {
      // Apakah slot jadwal ini sudah dilepas (RELEASED) pada tanggal tersebut?
      const override = await db.booking.findFirst({
        where: { scheduleId: jadwal.id, tanggal: input.tanggal },
      });

      let sudahDilepas = false;
      if (override !== null && override.status === 'RELEASED') {
        sudahDilepas = true;
      }

      if (sudahDilepas === false) {
        return `Bentrok dengan ${jadwal.course.nama} ${labelKelas(jadwal.kelas)} jam ${rentangJam(jadwal.startTime, jadwal.endTime)}`;
      }
    }
  }

  // B. Bentrok dengan booking ruang pengganti lain pada tanggal yang sama
  const daftarBooking = await db.booking.findMany({
    where: {
      roomId: input.roomId,
      tanggal: input.tanggal,
      scheduleId: null, // hanya booking pengganti
      status: { not: 'RELEASED' },
    },
    include: { kelas: true },
  });

  for (const booking of daftarBooking) {
    const bertabrakan = overlap(input.startTime, input.endTime, booking.startTime, booking.endTime);
    if (bertabrakan) {
      return `Bentrok dengan booking pengganti ${labelKelas(booking.kelas)} jam ${rentangJam(booking.startTime, booking.endTime)}`;
    }
  }

  return null;
}

// ---------------------------------------------------------------------
// Isi transaksi (dipisah supaya mudah dibaca dan dites)
// ---------------------------------------------------------------------
async function prosesBooking(
  tx: DB,
  user: { id: number; nama: string },
  input: BookingInput,
): Promise<HasilBooking> {
  // 1. KUNCI baris ruangan. Inilah kunci anti double-booking.
  const kunci = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM rooms WHERE id = ${input.roomId} FOR UPDATE`;
  if (kunci.length === 0) {
    return gagal('Ruangan tidak ditemukan');
  }
  const ruangan = await tx.room.findUnique({ where: { id: input.roomId } });
  if (ruangan === null) {
    return gagal('Ruangan tidak ditemukan');
  }

  // 2. Semester aktif
  const semester = await ambilSemesterAktif(tx);
  if (semester === null) {
    return gagal('Belum ada semester aktif');
  }

  // 3. Pastikan pemesan benar-benar Korma aktif (pakai kelas pertama yang dipegang)
  const penugasan = await tx.kormaAssignment.findFirst({
    where: { userId: user.id, semesterId: semester.id, isActive: true },
    orderBy: { id: 'asc' },
  });
  if (penugasan === null) {
    return gagal('Anda tidak memegang kelas aktif pada semester ini');
  }

  // 4. Cek bentrok (sekarang aman karena ruangan sedang dikunci)
  const pesanBentrok = await cariBentrokRuangan(tx, input);
  if (pesanBentrok !== null) {
    return gagal(pesanBentrok);
  }

  // 5. Simpan booking
  const alasan = input.reason.trim();
  const booking = await tx.booking.create({
    data: {
      scheduleId: null,
      roomId: input.roomId,
      kelasId: penugasan.kelasId,
      semesterId: semester.id,
      tanggal: input.tanggal,
      startTime: input.startTime,
      endTime: input.endTime,
      status: 'BOOKED',
      reason: alasan,
      bookedBy: user.id,
    },
  });

  // 6. Catat riwayat dan log (ikut dalam transaksi)
  await catatRiwayat(tx, {
    bookingId: booking.id,
    fromStatus: null,
    toStatus: 'BOOKED',
    actorId: user.id,
    note: alasan,
  });
  await catatLog(tx, {
    aksi: 'BOOKING_PENGGANTI',
    detail: `${user.nama} memesan ${ruangan.name} pada ${input.tanggal}`,
    actorId: user.id,
  });

  return { ok: true, message: 'Ruang pengganti berhasil dibooking' };
}

// ---------------------------------------------------------------------
// FUNGSI UTAMA yang dipanggil dari bookAction (Tahap 2)
// Format input (tanggal valid, jam mulai < jam selesai, alasan tidak kosong) sudah diperiksa
// oleh validasiBooking() di lib/services/booking.ts sebelum fungsi ini dipanggil.
// ---------------------------------------------------------------------
export async function simpanBookingPengganti(
  user: { id: number; nama: string },
  input: BookingInput,
): Promise<HasilBooking> {
  try {
    const hasil = await prisma.$transaction(
      async (tx) => {
        return await prosesBooking(tx, user, input);
      },
      // ReadCommitted: setiap SELECT melihat data terbaru yang sudah di-commit orang lain.
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    return hasil;
  } catch (error) {
    console.error('Gagal menyimpan booking:', error);
    return gagal('Terjadi kesalahan pada server. Coba lagi.');
  }
}
