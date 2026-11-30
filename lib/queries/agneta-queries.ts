// Query untuk halaman Admin Overview, Timeline Jadwal (/schedule), dan Cari Ruangan (/cari-ruangan).
// Dipakai oleh: app/(app)/admin/page.tsx, app/(app)/schedule/page.tsx, app/(app)/cari-ruangan/page.tsx
import { prisma } from '@/lib/prisma';
import { labelKelas, ubahDataRuangan } from '@/lib/db/helper';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { ambilRingkasanOverview } from '@/lib/db/overview';
import { hariDariTanggal, menitKeJam } from '@/lib/time';
import { TIMELINE_MULAI, TIMELINE_SELESAI } from '@/lib/constants';
import type { BookingStatus, Role, Room } from '@/types';

// ---------------------------------------------------------------------
// ADMIN OVERVIEW
// ---------------------------------------------------------------------
export type AktivitasTerbaru = {
  id: number;
  aksi: string;
  detail: string;
  createdAt: Date;
  actor: { nama: string; role: Role } | null;
};

export type AdminOverviewData = {
  ruanganTerpakaiHariIni: number;
  kormaAktif: number;
  aktivitasTerbaru: AktivitasTerbaru[];
};

export async function getAdminOverviewData(tanggal: string): Promise<AdminOverviewData> {
  const ringkasan = await ambilRingkasanOverview(tanggal);

  const data = await prisma.activityLog.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 10,
    include: { actor: { select: { nama: true, role: true } } },
  });

  const aktivitasTerbaru: AktivitasTerbaru[] = [];
  for (const item of data) {
    aktivitasTerbaru.push({
      id: item.id,
      aksi: item.aksi,
      detail: item.detail,
      createdAt: item.createdAt,
      actor: item.actor === null ? null : { nama: item.actor.nama, role: item.actor.role },
    });
  }

  return {
    ruanganTerpakaiHariIni: ringkasan.ruanganTerpakai,
    kormaAktif: ringkasan.kormaAktif,
    aktivitasTerbaru: aktivitasTerbaru,
  };
}

// ---------------------------------------------------------------------
// BLOK PEMAKAIAN RUANGAN (dasar untuk Timeline dan Cari Ruangan)
// ---------------------------------------------------------------------
export type BlokTimeline = {
  id: string; // 's-<scheduleId>' (jadwal kuliah) atau 'b-<bookingId>' (booking pengganti)
  roomId: number;
  namaRuangan: string;
  startTime: number;
  endTime: number;
  jamMulaiTeks: string;
  jamSelesaiTeks: string;
  status: BookingStatus;
  mataKuliah: string;
  kelasTipe: string;
  kelasKode: string;
  angkatan: number;
  detailKorma: { nama: string; noHp: string; alasan: string };
};

type FilterBlok = { kelasKode?: string; angkatan?: number };

async function ambilBlokPemakaian(tanggal: string, filter: FilterBlok): Promise<BlokTimeline[]> {
  const hasil: BlokTimeline[] = [];

  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return hasil;
  }

  // Korma aktif per kelas (satu query untuk semua kelas)
  const daftarKorma = await prisma.kormaAssignment.findMany({
    where: { semesterId: semester.id, isActive: true },
    include: { user: { select: { nama: true, angkatan: true } } },
  });
  const petaKorma = new Map<number, { nama: string; noHp: string; angkatan: number }>();
  for (const korma of daftarKorma) {
    petaKorma.set(korma.kelasId, { nama: korma.user.nama, noHp: korma.noHp, angkatan: korma.user.angkatan });
  }

  // A. Jadwal kuliah mingguan pada hari itu (+ override status untuk tanggal itu, kalau ada)
  const daftarJadwal = await prisma.schedule.findMany({
    where: { semesterId: semester.id, hari: hariDariTanggal(tanggal) },
    include: {
      course: true,
      kelas: true,
      room: true,
      bookings: { where: { tanggal: tanggal } },
    },
  });

  for (const jadwal of daftarJadwal) {
    const override = jadwal.bookings[0];
    let status: BookingStatus = 'SHADOW_BOOKED';
    let alasan = '-';
    if (override !== undefined) {
      status = override.status;
      if (override.reason !== null && override.reason !== '') {
        alasan = override.reason;
      }
    }
    // Jadwal yang slotnya dilepas tidak menempati ruangan
    if (status === 'RELEASED') {
      continue;
    }
    if (filter.kelasKode !== undefined && jadwal.kelas.kode !== filter.kelasKode) {
      continue;
    }
    if (filter.angkatan !== undefined && jadwal.angkatan !== filter.angkatan) {
      continue;
    }

    const korma = petaKorma.get(jadwal.kelasId);
    hasil.push({
      id: `s-${jadwal.id}`,
      roomId: jadwal.roomId,
      namaRuangan: jadwal.room.name,
      startTime: jadwal.startTime,
      endTime: jadwal.endTime,
      jamMulaiTeks: menitKeJam(jadwal.startTime),
      jamSelesaiTeks: menitKeJam(jadwal.endTime),
      status: status,
      mataKuliah: jadwal.course.nama,
      kelasTipe: jadwal.kelas.tipe,
      kelasKode: jadwal.kelas.kode,
      angkatan: jadwal.angkatan,
      detailKorma: {
        nama: korma === undefined ? '-' : korma.nama,
        noHp: korma === undefined ? '-' : korma.noHp,
        alasan: alasan,
      },
    });
  }

  // B. Booking ruang pengganti pada tanggal itu
  const daftarBooking = await prisma.booking.findMany({
    where: {
      semesterId: semester.id,
      tanggal: tanggal,
      scheduleId: null,
      status: { not: 'RELEASED' },
    },
    include: { kelas: true, room: true },
  });

  for (const booking of daftarBooking) {
    if (filter.kelasKode !== undefined && booking.kelas.kode !== filter.kelasKode) {
      continue;
    }
    const korma = petaKorma.get(booking.kelasId);
    const angkatan = korma === undefined ? 0 : korma.angkatan;
    // Angkatan booking pengganti hanya diketahui dari Korma; kalau tidak diketahui, jangan disaring.
    if (filter.angkatan !== undefined && angkatan !== 0 && angkatan !== filter.angkatan) {
      continue;
    }

    hasil.push({
      id: `b-${booking.id}`,
      roomId: booking.roomId,
      namaRuangan: booking.room.name,
      startTime: booking.startTime,
      endTime: booking.endTime,
      jamMulaiTeks: menitKeJam(booking.startTime),
      jamSelesaiTeks: menitKeJam(booking.endTime),
      status: booking.status,
      mataKuliah: 'Booking ruang pengganti',
      kelasTipe: booking.kelas.tipe,
      kelasKode: booking.kelas.kode,
      angkatan: angkatan,
      detailKorma: {
        nama: korma === undefined ? '-' : korma.nama,
        noHp: korma === undefined ? '-' : korma.noHp,
        alasan: booking.reason !== null && booking.reason !== '' ? booking.reason : '-',
      },
    });
  }

  hasil.sort((a, b) => a.startTime - b.startTime);
  return hasil;
}

// ---------------------------------------------------------------------
// TIMELINE JADWAL
// ---------------------------------------------------------------------
export type FilterTimeline = {
  lantai?: number[];
  kelasKode?: string;
  angkatan?: number;
};

export type TimelineData = {
  ruangan: Room[];
  jadwalTimeline: BlokTimeline[];
};

export async function getTimelineData(tanggal: string, filter: FilterTimeline = {}): Promise<TimelineData> {
  const dataRuangan = await prisma.room.findMany({ orderBy: { name: 'asc' } });
  let ruangan: Room[] = [];
  for (const item of dataRuangan) {
    ruangan.push(ubahDataRuangan(item));
  }
  if (filter.lantai !== undefined && filter.lantai.length > 0) {
    const daftarLantai = filter.lantai;
    ruangan = ruangan.filter((r) => daftarLantai.includes(r.floor));
  }

  const semuaBlok = await ambilBlokPemakaian(tanggal, {
    kelasKode: filter.kelasKode,
    angkatan: filter.angkatan,
  });
  const idRuangan = new Set<number>();
  for (const r of ruangan) {
    idRuangan.add(r.id);
  }
  const jadwalTimeline = semuaBlok.filter((b) => idRuangan.has(b.roomId));

  return { ruangan: ruangan, jadwalTimeline: jadwalTimeline };
}

// ---------------------------------------------------------------------
// CARI RUANGAN
// ---------------------------------------------------------------------
export type FilterCariRuangan = {
  kataKunci?: string;
  daftarLantai?: number[];
  kapasitasMin?: number;
  fasilitasWajib?: string[];
};

export type RuanganTersedia = Room & {
  isKosong: boolean; // true kalau masih ada jam kosong pada jam operasional
  teksTersedia: string;
};

// Gabungkan blok yang bertumpuk, lalu hitung celah di antara blok dalam jam operasional.
function hitungJamKosong(blok: { startTime: number; endTime: number }[]): { mulai: number; selesai: number }[] {
  const urut = [...blok].sort((a, b) => a.startTime - b.startTime);
  const celah: { mulai: number; selesai: number }[] = [];
  let kursor = TIMELINE_MULAI;

  for (const item of urut) {
    if (item.startTime > kursor) {
      celah.push({ mulai: kursor, selesai: Math.min(item.startTime, TIMELINE_SELESAI) });
    }
    if (item.endTime > kursor) {
      kursor = item.endTime;
    }
    if (kursor >= TIMELINE_SELESAI) {
      break;
    }
  }
  if (kursor < TIMELINE_SELESAI) {
    celah.push({ mulai: kursor, selesai: TIMELINE_SELESAI });
  }
  return celah;
}

export async function getCariRuanganData(
  tanggal: string,
  filter: FilterCariRuangan = {},
): Promise<RuanganTersedia[]> {
  const dataRuangan = await prisma.room.findMany({ orderBy: { name: 'asc' } });
  const semuaBlok = await ambilBlokPemakaian(tanggal, {});

  const kataKunci = (filter.kataKunci ?? '').trim().toLowerCase();
  const hasil: RuanganTersedia[] = [];

  for (const item of dataRuangan) {
    const ruangan = ubahDataRuangan(item);

    if (kataKunci !== '' && !ruangan.name.toLowerCase().includes(kataKunci)) {
      continue;
    }
    if (filter.daftarLantai !== undefined && filter.daftarLantai.length > 0 && !filter.daftarLantai.includes(ruangan.floor)) {
      continue;
    }
    if (filter.kapasitasMin !== undefined && !Number.isNaN(filter.kapasitasMin) && ruangan.capacity < filter.kapasitasMin) {
      continue;
    }
    if (filter.fasilitasWajib !== undefined) {
      let lengkap = true;
      for (const fasilitas of filter.fasilitasWajib) {
        if (!ruangan.facilities.includes(fasilitas)) {
          lengkap = false;
          break;
        }
      }
      if (!lengkap) {
        continue;
      }
    }

    const blokRuangan = semuaBlok.filter((b) => b.roomId === ruangan.id);
    const celah = hitungJamKosong(blokRuangan);
    const isKosong = celah.length > 0;

    let teksTersedia = `Terisi penuh ${menitKeJam(TIMELINE_MULAI)}-${menitKeJam(TIMELINE_SELESAI)}`;
    if (isKosong) {
      const potongan: string[] = [];
      for (const c of celah) {
        potongan.push(`${menitKeJam(c.mulai)}-${menitKeJam(c.selesai)}`);
      }
      teksTersedia = 'Kosong: ' + potongan.join(', ');
    }

    hasil.push({ ...ruangan, isKosong: isKosong, teksTersedia: teksTersedia });
  }

  return hasil;
}