// Data jadwal kuliah untuk Dashboard Mahasiswa, Detail Jadwal, dan panel progres Master Jadwal.
import { prisma } from '@/lib/prisma';
import { hariDariTanggal, hitungStatusJam } from '@/lib/time';
import type { StatusJam } from '@/lib/time';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { cariKormaByKelas } from '@/lib/db/korma';
import { labelKelas } from '@/lib/db/helper';
import type { DB } from '@/lib/db/helper';
import type { BookingStatus } from '@/types';

// ---------------------------------------------------------------------
// Dashboard Mahasiswa: jadwal kuliah kelas + angkatan mahasiswa pada satu tanggal
// ---------------------------------------------------------------------
export type JadwalHariIni = {
  scheduleId: number;
  judul: string;
  kode: string;
  kelasLabel: string;
  roomName: string;
  startTime: number;
  endTime: number;
  statusJam: StatusJam; // SELESAI / BERLANGSUNG / TERJADWAL (dihitung di server)
  statusBooking: BookingStatus; // status Shadow Booked / Confirmed / Released pada tanggal itu
};

export async function ambilJadwalHariIni(
  kelasId: number,
  angkatan: number,
  tanggal: string,
  menitSekarang: number,
  db: DB = prisma,
): Promise<JadwalHariIni[]> {
  const hasil: JadwalHariIni[] = [];

  const semester = await ambilSemesterAktif(db);
  if (semester === null) {
    return hasil;
  }

  const daftar = await db.schedule.findMany({
    where: { semesterId: semester.id, kelasId: kelasId, angkatan: angkatan, hari: hariDariTanggal(tanggal) },
    include: { course: true, kelas: true, room: true, bookings: { where: { tanggal: tanggal } } },
    orderBy: { startTime: 'asc' },
  });

  for (const jadwal of daftar) {
    const override = jadwal.bookings[0];
    let statusBooking: BookingStatus = 'SHADOW_BOOKED';
    if (override !== undefined) {
      statusBooking = override.status;
    }
    hasil.push({
      scheduleId: jadwal.id,
      judul: jadwal.course.nama,
      kode: jadwal.course.kode,
      kelasLabel: labelKelas(jadwal.kelas),
      roomName: jadwal.room.name,
      startTime: jadwal.startTime,
      endTime: jadwal.endTime,
      statusJam: hitungStatusJam(jadwal.startTime, jadwal.endTime, menitSekarang),
      statusBooking: statusBooking,
    });
  }
  return hasil;
}

// ---------------------------------------------------------------------
// Detail Jadwal (read-only) + kontak Korma kelasnya
// ---------------------------------------------------------------------
export type DetailJadwal = {
  scheduleId: number;
  judul: string;
  kode: string;
  sks: number;
  kelasLabel: string;
  angkatan: number;
  roomName: string;
  dosenNama: string;
  hari: number;
  startTime: number;
  endTime: number;
  korma: { nama: string; noHp: string } | null;
  statusBooking: BookingStatus;
};

export async function ambilDetailJadwal(scheduleId: number, tanggal: string): Promise<DetailJadwal | null> {
  const jadwal = await prisma.schedule.findUnique({
    where: { id: scheduleId },
    include: {
      course: true,
      kelas: true,
      room: true,
      dosen: true,
      bookings: { where: { tanggal: tanggal } },
    },
  });
  if (jadwal === null) {
    return null;
  }

  const korma = await cariKormaByKelas(jadwal.kelasId);
  const override = jadwal.bookings[0];
  let statusBooking: BookingStatus = 'SHADOW_BOOKED';
  if (override !== undefined) {
    statusBooking = override.status;
  }

  return {
    scheduleId: jadwal.id,
    judul: jadwal.course.nama,
    kode: jadwal.course.kode,
    sks: jadwal.course.sks,
    kelasLabel: labelKelas(jadwal.kelas),
    angkatan: jadwal.angkatan,
    roomName: jadwal.room.name,
    dosenNama: jadwal.dosen.nama,
    hari: jadwal.hari,
    startTime: jadwal.startTime,
    endTime: jadwal.endTime,
    korma: korma === null ? null : { nama: korma.user.nama, noHp: korma.noHp },
    statusBooking: statusBooking,
  };
}

// ---------------------------------------------------------------------
// Master Jadwal: progres input jadwal. "Offering" = mata kuliah yang ditawarkan ke satu kelas.
// scheduleId kosong = jadwalnya belum diinput Admin.
// ---------------------------------------------------------------------
export type BarisOffering = {
  offeringId: number;
  judul: string;
  kode: string;
  sks: number;
  kelasLabel: string;
  angkatan: number;
  scheduleId: number | null;
  hari: number | null;
  startTime: number | null;
  endTime: number | null;
  roomName: string | null;
};

export type ProgressJadwal = {
  total: number;
  sudahDijadwalkan: number;
  belumDijadwalkan: number;
  daftar: BarisOffering[];
};

export async function ambilProgressJadwal(db: DB = prisma): Promise<ProgressJadwal> {
  const data = await db.courseOffering.findMany({
    include: { course: true, kelas: true, schedule: { include: { room: true } } },
    orderBy: [{ angkatan: 'desc' }, { kelasId: 'asc' }, { courseId: 'asc' }],
  });

  const daftar: BarisOffering[] = [];
  let sudah = 0;
  for (const item of data) {
    const jadwal = item.schedule;
    if (jadwal !== null) {
      sudah = sudah + 1;
    }
    daftar.push({
      offeringId: item.id,
      judul: item.course.nama,
      kode: item.course.kode,
      sks: item.course.sks,
      kelasLabel: labelKelas(item.kelas),
      angkatan: item.angkatan,
      scheduleId: item.scheduleId,
      hari: jadwal === null ? null : jadwal.hari,
      startTime: jadwal === null ? null : jadwal.startTime,
      endTime: jadwal === null ? null : jadwal.endTime,
      roomName: jadwal === null ? null : jadwal.room.name,
    });
  }

  return {
    total: daftar.length,
    sudahDijadwalkan: sudah,
    belumDijadwalkan: daftar.length - sudah,
    daftar: daftar,
  };
}
