'use server';
import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import { angkatanTerbaru } from '@/lib/mock-data';
import { detectScheduleConflict } from '@/lib/services/conflict';
import { MAX_NO_HP } from '@/lib/constants';
import { jamKeMenit } from '@/lib/time';
import { prisma } from '@/lib/prisma';
import { catatLog } from '@/lib/db/log';
import { labelKelas } from '@/lib/db/helper';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { cariUserById } from '@/lib/db/user';
import {
  cabutKorma, tetapkanKorma, ubahNoHpKorma, type KormaConflict as DbKormaConflict,
} from '@/lib/db/korma';
import type { ConflictResult } from '@/types';

export type AdminResult = { ok: boolean; message: string; errors?: Record<string, string> };
const refresh = () => revalidatePath('/', 'layout');

// ---------- Ruangan ----------
type RoomInput = { id?: number; name: string; capacity: number; facilities: string[] };

async function cekRoom(i: RoomInput): Promise<AdminResult | null> {
  const errors: Record<string, string> = {};
  const name = typeof i.name === 'string' ? i.name.trim() : '';
  if (i.id !== undefined && (!Number.isInteger(i.id) || i.id < 1)) {
    errors.id = 'Ruangan tidak valid';
  }
  if (!name) errors.name = 'Nama ruangan wajib diisi';
  else {
    const daftarRuangan = await prisma.room.findMany({ select: { id: true, name: true } });
    for (const room of daftarRuangan) {
      if (room.name.toLowerCase() === name.toLowerCase() && room.id !== i.id) {
        errors.name = 'Nama ruangan sudah ada';
        break;
      }
    }
  }
  if (!Number.isFinite(i.capacity) || i.capacity < 1) errors.capacity = 'Kapasitas minimal 1';
  else if (!Number.isInteger(i.capacity)) errors.capacity = 'Kapasitas harus berupa bilangan bulat';
  if (!Array.isArray(i.facilities) || i.facilities.length === 0) {
    errors.facilities = 'Pilih minimal satu fasilitas';
  } else {
    for (const facility of i.facilities) {
      if (typeof facility !== 'string' || facility.trim() === '') {
        errors.facilities = 'Fasilitas tidak valid';
        break;
      }
    }
  }
  return Object.keys(errors).length ? { ok: false, message: 'Data belum valid', errors } : null;
}

export async function simpanRuanganAction(i: RoomInput): Promise<AdminResult> {
  const admin = await requireRole('ADMIN');
  const bad = await cekRoom(i);
  if (bad) return bad;
  const name = i.name.trim();
  // Lantai diturunkan dari nama: FMIPA 2.1 -> 2, LABKOM -> 0.
  const m = name.match(/^FMIPA\s+(\d)\./i);
  const floor = m ? Number(m[1]) : name.toUpperCase().startsWith('LAB') ? 0 : 1;

  try {
    await prisma.$transaction(async (tx) => {
      if (i.id !== undefined) {
        const room = await tx.room.findUnique({ where: { id: i.id } });
        if (room === null) {
          throw new Error('Ruangan tidak ditemukan');
        }
        await tx.room.update({
          where: { id: i.id },
          data: { name, floor, capacity: i.capacity, facilities: i.facilities },
        });
      } else {
        await tx.room.create({
          data: { name, floor, capacity: i.capacity, facilities: i.facilities },
        });
      }

      await catatLog(tx, {
        aksi: i.id === undefined ? 'RUANGAN_DITAMBAH' : 'RUANGAN_DIUBAH',
        detail: `Ruangan ${name} ${i.id === undefined ? 'ditambahkan' : 'diperbarui'}`,
        actorId: admin.id,
      });
    });
  } catch (error) {
    console.error('Gagal menyimpan ruangan:', error);
    if (error instanceof Error && error.message === 'Ruangan tidak ditemukan') {
      return { ok: false, message: error.message };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, message: 'Nama ruangan sudah ada', errors: { name: 'Nama ruangan sudah ada' } };
    }
    return { ok: false, message: 'Gagal menyimpan ruangan. Coba lagi.' };
  }

  refresh();
  return { ok: true, message: i.id ? 'Ruangan diperbarui' : 'Ruangan ditambahkan' };
}

export async function hapusRuanganAction(id: number): Promise<AdminResult> {
  const admin = await requireRole('ADMIN');
  if (!Number.isInteger(id) || id < 1) return { ok: false, message: 'Ruangan tidak ditemukan' };
  const room = await prisma.room.findUnique({ where: { id: id } });
  if (room === null) return { ok: false, message: 'Ruangan tidak ditemukan' };

  const jumlahJadwal = await prisma.schedule.count({ where: { roomId: id } });
  if (jumlahJadwal > 0) return { ok: false, message: 'Ruangan masih dipakai jadwal kuliah' };

  const jumlahBooking = await prisma.booking.count({ where: { roomId: id } });
  if (jumlahBooking > 0) return { ok: false, message: 'Ruangan masih memiliki riwayat booking' };

  try {
    await prisma.$transaction(async (tx) => {
      await tx.room.delete({ where: { id: id } });
      await catatLog(tx, {
        aksi: 'RUANGAN_DIHAPUS',
        detail: `Ruangan ${room.name} dihapus`,
        actorId: admin.id,
      });
    });
  } catch (error) {
    console.error('Gagal menghapus ruangan:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return { ok: false, message: 'Ruangan masih digunakan data lain' };
    }
    return { ok: false, message: 'Gagal menghapus ruangan. Coba lagi.' };
  }

  refresh();
  return { ok: true, message: `${room.name} dihapus` };
}

// ---------- Korma ----------
// Sudah memakai database. Aturan "satu Korma aktif per kelas per semester" ada di lib/db/korma.ts.
export type KormaConflict = DbKormaConflict;
export type KormaResult = AdminResult & { conflict?: KormaConflict };

type KormaInput = { userId: number; kelasId: number; semester: string; noHp: string };

export async function tetapkanKormaAction(i: KormaInput): Promise<KormaResult> {
  const admin = await requireRole('ADMIN');
  const errors: Record<string, string> = {};
  const noHp = i.noHp.replace(/\s|-/g, '');

  const semester = await ambilSemesterAktif();
  const user = await cariUserById(i.userId);
  const kelas = await prisma.kelas.findUnique({ where: { id: i.kelasId } });

  if (user === null || user.role === 'ADMIN') {
    errors.userId = 'Pilih mahasiswa';
  }
  if (kelas === null) {
    errors.kelasId = 'Pilih kelas';
  }
  if (semester === null || i.semester !== semester.nama) {
    errors.semester = 'Semester tidak valid';
  }

  if (!/^\d+$/.test(noHp)) {
    errors.noHp = 'Nomor HP hanya berisi angka';
  } else if (noHp.length > MAX_NO_HP) {
    errors.noHp = `Nomor HP maksimal ${MAX_NO_HP} digit`;
  } else if (noHp.length < 8) {
    errors.noHp = 'Nomor HP terlalu pendek';
  }

  if (user !== null && kelas !== null && kelas.tipe === 'MKU' && user.angkatan !== angkatanTerbaru) {
    errors.kelasId = 'Kelas MKU hanya untuk angkatan terbaru';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, message: 'Data belum valid', errors };
  }

  const hasil = await tetapkanKorma({ userId: i.userId, kelasId: i.kelasId, noHp, adminId: admin.id });
  if (hasil.ok) {
    refresh();
  }
  return hasil;
}

export async function ubahNoHpKormaAction(id: number, noHpRaw: string): Promise<AdminResult> {
  const admin = await requireRole('ADMIN');
  const noHp = noHpRaw.replace(/\s|-/g, '');
  if (!/^\d{8,15}$/.test(noHp)) {
    return { ok: false, message: 'Nomor HP 8-15 digit angka', errors: { noHp: 'Nomor HP 8-15 digit angka' } };
  }

  const hasil = await ubahNoHpKorma(id, noHp, admin.id);
  if (hasil.ok) {
    refresh();
  }
  return hasil;
}

// Pencabutan hanya menandai tidak aktif. Baris dan akun mahasiswa tidak dihapus (riwayat tetap ada).
export async function cabutKormaAction(id: number): Promise<AdminResult> {
  const admin = await requireRole('ADMIN');
  const hasil = await cabutKorma(id, admin.id);
  if (hasil.ok) {
    refresh();
  }
  return hasil;
}

// ---------- Jadwal ----------
export type JadwalInput = {
  offeringId?: number;
  courseId: number;
  kelasId: number;
  angkatan: number;
  roomId: number;
  dosenId: number;
  hari: number;
  mulai: string;
  selesai: string;
};

function formatJamValid(jam: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(jam)) return false;
  const [jamAngka, menit] = jam.split(':').map(Number);
  return jamAngka >= 0 && jamAngka < 24 && menit >= 0 && menit < 60;
}

async function cekJadwal(i: JadwalInput) {
  const errors: Record<string, string> = {};

  const [course, kelas, room, dosen, semester, mahasiswaTerbaru] = await Promise.all([
    Number.isInteger(i.courseId) && i.courseId > 0
      ? prisma.course.findUnique({ where: { id: i.courseId } })
      : null,
    Number.isInteger(i.kelasId) && i.kelasId > 0
      ? prisma.kelas.findUnique({ where: { id: i.kelasId } })
      : null,
    Number.isInteger(i.roomId) && i.roomId > 0
      ? prisma.room.findUnique({ where: { id: i.roomId } })
      : null,
    Number.isInteger(i.dosenId) && i.dosenId > 0
      ? prisma.dosen.findUnique({ where: { id: i.dosenId } })
      : null,
    ambilSemesterAktif(),
    prisma.user.findFirst({
      where: { role: { not: 'ADMIN' } },
      orderBy: { angkatan: 'desc' },
      select: { angkatan: true },
    }),
  ]);

  if (course === null) errors.courseId = 'Pilih mata kuliah';
  if (kelas === null) errors.kelasId = 'Pilih kelas';
  if (room === null) errors.roomId = 'Pilih ruangan';
  if (dosen === null) errors.dosenId = 'Pilih dosen';
  if (semester === null) errors.semester = 'Belum ada semester aktif';
  if (!(i.hari >= 1 && i.hari <= 6)) errors.hari = 'Pilih hari';
  if (
    !formatJamValid(i.mulai)
    || !formatJamValid(i.selesai)
    || jamKeMenit(i.mulai) >= jamKeMenit(i.selesai)
  ) {
    errors.selesai = 'Jam selesai harus setelah jam mulai';
  }
  const angkatanTerbaru = mahasiswaTerbaru?.angkatan ?? new Date().getFullYear();
  if (kelas?.tipe === 'MKU' && i.angkatan !== angkatanTerbaru) errors.kelasId = 'Kelas MKU hanya untuk angkatan terbaru';
  if (!Number.isInteger(i.angkatan) || i.angkatan < 2000) errors.angkatan = 'Pilih angkatan yang valid';
  return { errors, semester };
}

export async function cekBentrokJadwalAction(i: JadwalInput): Promise<ConflictResult> {
  await requireRole('ADMIN');
  const validation = await cekJadwal(i);
  if (Object.keys(validation.errors).length > 0 || validation.semester === null) {
    return { conflict: true, message: 'Data jadwal belum valid' };
  }

  const off = i.offeringId === undefined
    ? await prisma.courseOffering.findUnique({
      where: { courseId_kelasId_angkatan: { courseId: i.courseId, kelasId: i.kelasId, angkatan: i.angkatan } },
    })
    : await prisma.courseOffering.findUnique({ where: { id: i.offeringId } });
  if (i.offeringId !== undefined && off === null) {
    return { conflict: true, message: 'Mata kuliah yang dipilih tidak ditemukan' };
  }
  if (off !== null && (off.courseId !== i.courseId || off.kelasId !== i.kelasId || off.angkatan !== i.angkatan)) {
    const offeringTujuan = await prisma.courseOffering.findUnique({
      where: { courseId_kelasId_angkatan: { courseId: i.courseId, kelasId: i.kelasId, angkatan: i.angkatan } },
    });
    if (offeringTujuan !== null && offeringTujuan.id !== off.id) {
      return { conflict: true, message: 'Mata kuliah ini sudah tercatat untuk kelas dan angkatan tersebut' };
    }
  }

  return detectScheduleConflict({
    roomId: i.roomId, hari: i.hari, startTime: jamKeMenit(i.mulai), endTime: jamKeMenit(i.selesai),
    kelasId: i.kelasId, angkatan: i.angkatan, semesterId: validation.semester.id,
    excludeScheduleId: off?.scheduleId ?? undefined,
  });
}

export async function simpanJadwalAction(i: JadwalInput): Promise<AdminResult> {
  const admin = await requireRole('ADMIN');
  const validation = await cekJadwal(i);
  const errors = validation.errors;
  if (Object.keys(errors).length) return { ok: false, message: 'Data belum valid', errors };
  if (validation.semester === null) return { ok: false, message: 'Belum ada semester aktif' };

  const off = i.offeringId === undefined
    ? await prisma.courseOffering.findUnique({
      where: { courseId_kelasId_angkatan: { courseId: i.courseId, kelasId: i.kelasId, angkatan: i.angkatan } },
    })
    : await prisma.courseOffering.findUnique({ where: { id: i.offeringId } });
  if (i.offeringId !== undefined && off === null) {
    return { ok: false, message: 'Mata kuliah yang dipilih tidak ditemukan' };
  }
  if (
    off !== null
    && (off.courseId !== i.courseId || off.kelasId !== i.kelasId || off.angkatan !== i.angkatan)
  ) {
    const offeringTujuan = await prisma.courseOffering.findUnique({
      where: { courseId_kelasId_angkatan: { courseId: i.courseId, kelasId: i.kelasId, angkatan: i.angkatan } },
    });
    if (offeringTujuan !== null && offeringTujuan.id !== off.id) {
      return { ok: false, message: 'Mata kuliah ini sudah tercatat untuk kelas dan angkatan tersebut' };
    }
  }

  const conflict = await detectScheduleConflict({
    roomId: i.roomId, hari: i.hari, startTime: jamKeMenit(i.mulai), endTime: jamKeMenit(i.selesai),
    kelasId: i.kelasId, angkatan: i.angkatan, semesterId: validation.semester.id,
    excludeScheduleId: off?.scheduleId ?? undefined,
  });
  if (conflict.conflict) return { ok: false, message: conflict.message ?? 'Bentrok jadwal' };

  const semesterId = validation.semester.id;
  try {
    await prisma.$transaction(async (tx) => {
      const data = {
        courseId: i.courseId,
        kelasId: i.kelasId,
        roomId: i.roomId,
        dosenId: i.dosenId,
        semesterId: semesterId,
        hari: i.hari,
        startTime: jamKeMenit(i.mulai),
        endTime: jamKeMenit(i.selesai),
        angkatan: i.angkatan,
      };

      let scheduleId: number;
      if (off !== null && off.scheduleId !== null) {
        const schedule = await tx.schedule.update({ where: { id: off.scheduleId }, data: data });
        scheduleId = schedule.id;
      } else {
        const schedule = await tx.schedule.create({ data: data });
        scheduleId = schedule.id;
      }

      if (off !== null) {
        await tx.courseOffering.update({
          where: { id: off.id },
          data: {
            courseId: i.courseId,
            kelasId: i.kelasId,
            angkatan: i.angkatan,
            scheduleId: scheduleId,
          },
        });
      } else {
        await tx.courseOffering.create({
          data: {
            courseId: i.courseId,
            kelasId: i.kelasId,
            angkatan: i.angkatan,
            scheduleId: scheduleId,
          },
        });
      }

      const course = await tx.course.findUnique({ where: { id: i.courseId } });
      const kelas = await tx.kelas.findUnique({ where: { id: i.kelasId } });
      const room = await tx.room.findUnique({ where: { id: i.roomId } });
      if (course === null || kelas === null || room === null) {
        throw new Error('Data jadwal tidak ditemukan');
      }

      await catatLog(tx, {
        aksi: 'JADWAL_DIPERBARUI',
        detail: `Jadwal ${course.nama} ${labelKelas(kelas)} - ${room.name} disimpan`,
        actorId: admin.id,
      });
    });
  } catch (error) {
    console.error('Gagal menyimpan jadwal:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, message: 'Mata kuliah ini sudah memiliki jadwal untuk kelas dan angkatan tersebut' };
    }
    return { ok: false, message: 'Gagal menyimpan jadwal. Coba lagi.' };
  }

  refresh();
  return { ok: true, message: 'Jadwal berhasil disimpan' };
}

