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
import type { BookingStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { overlap } from '@/lib/services/conflict';
import { bolehPindah } from '@/lib/services/booking-state';
import { kelasMilikKorma } from '@/lib/db/korma';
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

// =====================================================================
// DASHBOARD KORMA + PERUBAHAN STATUS (Konfirmasi Jalan / Lepas Slot)
// =====================================================================

// Satu baris di Dashboard Korma: jadwal kuliah ATAU booking ruang pengganti.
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

// Menunjuk jadwal kuliah (scheduleId) atau booking pengganti (bookingId).
export type TargetStatus = { scheduleId?: number; bookingId?: number };

// Daftar kelas yang dipegang Korma pada satu tanggal (jadwal kuliah + booking pengganti).
// Jadwal yang belum punya baris booking dianggap SHADOW_BOOKED.
export async function ambilItemKorma(userId: number, tanggal: string, db: DB = prisma): Promise<KormaItem[]> {
  const hasil: KormaItem[] = [];

  const semester = await ambilSemesterAktif(db);
  if (semester === null) {
    return hasil;
  }
  const daftarKelas = await kelasMilikKorma(userId, db);
  if (daftarKelas.length === 0) {
    return hasil;
  }

  const hari = hariDariTanggal(tanggal);

  const daftarJadwal = await db.schedule.findMany({
    where: { kelasId: { in: daftarKelas }, hari: hari, semesterId: semester.id },
    include: { course: true, kelas: true, room: true, bookings: { where: { tanggal: tanggal } } },
  });
  for (const jadwal of daftarJadwal) {
    const override = jadwal.bookings[0];
    let status: BookingStatus = 'SHADOW_BOOKED';
    if (override !== undefined) {
      status = override.status;
    }
    hasil.push({
      key: `s-${jadwal.id}`,
      kind: 'schedule',
      scheduleId: jadwal.id,
      judul: jadwal.course.nama,
      kelasLabel: labelKelas(jadwal.kelas),
      roomName: jadwal.room.name,
      startTime: jadwal.startTime,
      endTime: jadwal.endTime,
      status: status,
    });
  }

  const daftarBooking = await db.booking.findMany({
    where: { scheduleId: null, kelasId: { in: daftarKelas }, tanggal: tanggal, semesterId: semester.id },
    include: { kelas: true, room: true },
  });
  for (const booking of daftarBooking) {
    let judul = 'Booking ruang pengganti';
    if (booking.reason !== null && booking.reason !== '') {
      judul = booking.reason;
    }
    hasil.push({
      key: `b-${booking.id}`,
      kind: 'booking',
      bookingId: booking.id,
      judul: judul,
      kelasLabel: labelKelas(booking.kelas),
      roomName: booking.room.name,
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
    });
  }

  hasil.sort((a, b) => a.startTime - b.startTime);
  return hasil;
}

// Isi transaksi perubahan status.
async function prosesUbahStatus(
  tx: DB,
  user: { id: number; nama: string },
  target: TargetStatus,
  tanggal: string,
  ke: BookingStatus,
  alasan: string | null,
): Promise<HasilBooking> {
  const daftarKelas = await kelasMilikKorma(user.id, tx);

  let bookingId: number;
  let dari: BookingStatus;

  if (target.scheduleId !== undefined) {
    // ---- Target: JADWAL KULIAH. Status disimpan sebagai baris "override" per tanggal. ----
    // Kunci baris jadwal supaya dua klik bersamaan tidak membuat dua baris override.
    const kunci = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM schedules WHERE id = ${target.scheduleId} FOR UPDATE`;
    if (kunci.length === 0) {
      return gagal('Jadwal tidak ditemukan');
    }
    const jadwal = await tx.schedule.findUnique({ where: { id: target.scheduleId } });
    if (jadwal === null) {
      return gagal('Jadwal tidak ditemukan');
    }
    if (daftarKelas.includes(jadwal.kelasId) === false) {
      return gagal('Kelas ini bukan tanggung jawab Anda');
    }
    if (jadwal.hari !== hariDariTanggal(tanggal)) {
      return gagal('Jadwal ini tidak berlangsung pada tanggal tersebut');
    }

    const override = await tx.booking.findFirst({ where: { scheduleId: jadwal.id, tanggal: tanggal } });
    dari = 'SHADOW_BOOKED';
    if (override !== null) {
      dari = override.status;
    }

    const pesanTolak = cekTransisi(dari, ke);
    if (pesanTolak !== null) {
      return gagal(pesanTolak);
    }

    if (override !== null) {
      await tx.booking.update({
        where: { id: override.id },
        data: { status: ke, reason: alasan === null ? override.reason : alasan },
      });
      bookingId = override.id;
    } else {
      const baru = await tx.booking.create({
        data: {
          scheduleId: jadwal.id,
          roomId: jadwal.roomId,
          kelasId: jadwal.kelasId,
          semesterId: jadwal.semesterId,
          tanggal: tanggal,
          startTime: jadwal.startTime,
          endTime: jadwal.endTime,
          status: ke,
          reason: alasan,
          bookedBy: user.id,
        },
      });
      bookingId = baru.id;
    }
  } else if (target.bookingId !== undefined) {
    // ---- Target: BOOKING RUANG PENGGANTI ----
    const kunci = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM bookings WHERE id = ${target.bookingId} FOR UPDATE`;
    if (kunci.length === 0) {
      return gagal('Booking tidak ditemukan');
    }
    const booking = await tx.booking.findUnique({ where: { id: target.bookingId } });
    if (booking === null) {
      return gagal('Booking tidak ditemukan');
    }
    if (daftarKelas.includes(booking.kelasId) === false) {
      return gagal('Booking ini bukan milik kelas Anda');
    }

    dari = booking.status;
    const pesanTolak = cekTransisi(dari, ke);
    if (pesanTolak !== null) {
      return gagal(pesanTolak);
    }

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: ke, reason: alasan === null ? booking.reason : alasan },
    });
    bookingId = booking.id;
  } else {
    return gagal('Kelas yang dipilih tidak valid');
  }

  await catatRiwayat(tx, { bookingId: bookingId, fromStatus: dari, toStatus: ke, actorId: user.id, note: alasan });

  if (ke === 'CONFIRMED') {
    await catatLog(tx, {
      aksi: 'KELAS_DIKONFIRMASI',
      detail: `${user.nama} mengonfirmasi kelas berjalan`,
      actorId: user.id,
    });
  } else {
    await catatLog(tx, {
      aksi: 'SLOT_DILEPAS',
      detail: `${user.nama} melepas slot. Alasan: ${alasan ?? '-'}`,
      actorId: user.id,
    });
  }

  return { ok: true, message: '' };
}

// Aturan perpindahan status ada di lib/services/booking-state.ts (satu tempat).
function cekTransisi(dari: BookingStatus, ke: BookingStatus): string | null {
  if (ke === 'CONFIRMED' && dari !== 'SHADOW_BOOKED') {
    return 'Konfirmasi hanya untuk kelas berstatus Shadow Booked';
  }
  if (bolehPindah(dari, ke) === false) {
    return `Status ${dari} tidak dapat diubah menjadi ${ke}`;
  }
  return null;
}

// FUNGSI UTAMA untuk "Konfirmasi Jalan" (ke = CONFIRMED) dan "Lepas Slot" (ke = RELEASED).
// Dibungkus transaksi: status, riwayat, dan log tersimpan bersama atau batal bersama.
export async function ubahStatusKelas(
  user: { id: number; nama: string },
  target: TargetStatus,
  tanggal: string,
  ke: BookingStatus,
  alasan: string | null,
): Promise<HasilBooking> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return gagal('Tanggal tidak valid');
  }

  try {
    const hasil = await prisma.$transaction(
      async (tx) => {
        return await prosesUbahStatus(tx, user, target, tanggal, ke, alasan);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    return hasil;
  } catch (error) {
    console.error('Gagal mengubah status booking:', error);
    return gagal('Terjadi kesalahan pada server. Coba lagi.');
  }
}
