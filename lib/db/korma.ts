// Semua urusan tabel korma_assignments (Master Korma).
// Aturan utama: SATU Korma aktif untuk setiap kelas pada satu semester.
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { catatLog } from '@/lib/db/log';
import { labelKelas, tanggalKeString } from '@/lib/db/helper';
import type { DB } from '@/lib/db/helper';

// Bentuknya sama dengan yang sudah dipakai KormaManager.tsx
export type KormaConflict = { nama: string; kelas: string; semester: string; sejak: string };
export type HasilKorma = { ok: boolean; message: string; conflict?: KormaConflict };
export type BarisKorma = { id: number; nama: string; kelas: string; noHp: string; matkul: string };

// Isi kolom korma_assignments.aktifKey. Kolom itu UNIQUE, jadi database sendiri menolak
// dua Korma aktif untuk kelas + semester yang sama (pengaman terakhir kalau kode salah).
export function kunciAktif(kelasId: number, semesterId: number): string {
  return `${kelasId}-${semesterId}`;
}

// ---------------------------------------------------------------------
// Daftar Korma aktif (untuk tabel Master Korma)
// ---------------------------------------------------------------------
export async function ambilDaftarKorma(): Promise<BarisKorma[]> {
  const hasil: BarisKorma[] = [];

  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return hasil;
  }

  const daftar = await prisma.kormaAssignment.findMany({
    where: { semesterId: semester.id, isActive: true },
    include: { user: true, kelas: true },
    orderBy: { id: 'asc' },
  });

  for (const item of daftar) {
    // Cari mata kuliah milik kelas ini
    const jadwal = await prisma.schedule.findMany({
      where: { kelasId: item.kelasId, semesterId: semester.id },
      include: { course: true },
    });

    let matkul = '-';
    if (jadwal.length > 0) {
      matkul = jadwal[0].course.nama;
      if (jadwal.length > 1) {
        matkul = matkul + ' +' + (jadwal.length - 1);
      }
    }

    hasil.push({
      id: item.id,
      nama: item.user.nama,
      kelas: labelKelas(item.kelas),
      noHp: item.noHp,
      matkul: matkul,
    });
  }

  return hasil;
}

// ---------------------------------------------------------------------
// Kelas apa saja yang dipegang seorang Korma pada semester aktif?
// Hasilnya daftar id kelas, contoh: [2, 5]
// ---------------------------------------------------------------------
export async function kelasMilikKorma(userId: number, db: DB = prisma): Promise<number[]> {
  const hasil: number[] = [];

  const semester = await ambilSemesterAktif(db);
  if (semester === null) {
    return hasil;
  }

  const daftar = await db.kormaAssignment.findMany({
    where: { userId: userId, semesterId: semester.id, isActive: true },
  });
  for (const item of daftar) {
    hasil.push(item.kelasId);
  }
  return hasil;
}

// Siapa Korma aktif sebuah kelas? (dipakai Timeline & Detail Jadwal untuk menampilkan nama + no HP)
export async function cariKormaByKelas(kelasId: number) {
  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return null;
  }
  const item = await prisma.kormaAssignment.findFirst({
    where: { kelasId: kelasId, semesterId: semester.id, isActive: true },
    include: { user: true },
  });
  return item;
}

// ---------------------------------------------------------------------
// Tetapkan Korma baru
// Dibungkus transaksi + kunci baris kelas, supaya kalau dua Admin menekan tombol
// pada saat yang sama, hanya SATU yang berhasil.
// Input (nomor HP, MKU hanya angkatan terbaru) diharapkan sudah divalidasi di action.
// ---------------------------------------------------------------------
export async function tetapkanKorma(input: {
  userId: number;
  kelasId: number;
  noHp: string;
  adminId: number;
}): Promise<HasilKorma> {
  try {
    const hasil = await prisma.$transaction(async (tx) => {
      // 1. Kunci baris kelas. Admin lain yang memilih kelas sama harus menunggu sampai kita selesai.
      const kunci = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM kelas WHERE id = ${input.kelasId} FOR UPDATE`;
      if (kunci.length === 0) {
        return { ok: false, message: 'Kelas tidak ditemukan' } as HasilKorma;
      }
      const kelas = await tx.kelas.findUnique({ where: { id: input.kelasId } });
      if (kelas === null) {
        return { ok: false, message: 'Kelas tidak ditemukan' } as HasilKorma;
      }

      // 2. Semester aktif
      const semester = await ambilSemesterAktif(tx);
      if (semester === null) {
        return { ok: false, message: 'Belum ada semester aktif' } as HasilKorma;
      }

      // 3. Mahasiswa yang dipilih harus ada dan bukan Admin
      const user = await tx.user.findUnique({ where: { id: input.userId } });
      if (user === null || user.role === 'ADMIN') {
        return { ok: false, message: 'Mahasiswa tidak ditemukan' } as HasilKorma;
      }

      // 4. ATURAN: satu Korma aktif per kelas per semester
      const sudahAda = await tx.kormaAssignment.findFirst({
        where: { kelasId: kelas.id, semesterId: semester.id, isActive: true },
        include: { user: true },
      });
      if (sudahAda !== null) {
        return {
          ok: false,
          message: 'Gagal assign Korma',
          conflict: {
            nama: sudahAda.user.nama,
            kelas: labelKelas(kelas),
            semester: semester.nama,
            sejak: tanggalKeString(sudahAda.assignedAt),
          },
        } as HasilKorma;
      }

      // 5. Aman -> simpan penugasan dan naikkan role menjadi KORMA
      await tx.kormaAssignment.create({
        data: {
          userId: user.id,
          kelasId: kelas.id,
          semesterId: semester.id,
          noHp: input.noHp,
          isActive: true,
          aktifKey: kunciAktif(kelas.id, semester.id),
        },
      });
      await tx.user.update({ where: { id: user.id }, data: { role: 'KORMA' } });

      await catatLog(tx, {
        aksi: 'KORMA_DITETAPKAN',
        detail: `${user.nama} ditetapkan sebagai Korma. ${labelKelas(kelas)} - ${semester.nama}`,
        actorId: input.adminId,
      });

      return {
        ok: true,
        message: `${user.nama} ditetapkan sebagai Korma ${labelKelas(kelas)}`,
      } as HasilKorma;
    });

    return hasil;
  } catch (error) {
    // P2002 = nilai unik kembar: database menolak Korma kedua pada kelas + semester yang sama.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, message: 'Kelas ini sudah memiliki Korma aktif pada semester ini' };
    }
    console.error('Gagal menetapkan Korma:', error);
    return { ok: false, message: 'Terjadi kesalahan pada server. Coba lagi.' };
  }
}

// ---------------------------------------------------------------------
// Cabut role Korma. Baris TIDAK dihapus, hanya ditandai tidak aktif.
// ---------------------------------------------------------------------
export async function cabutKorma(assignmentId: number, adminId: number): Promise<HasilKorma> {
  try {
    const hasil = await prisma.$transaction(async (tx) => {
      const item = await tx.kormaAssignment.findFirst({
        where: { id: assignmentId, isActive: true },
        include: { user: true, kelas: true },
      });
      if (item === null) {
        return { ok: false, message: 'Penugasan tidak ditemukan' } as HasilKorma;
      }

      // Tandai tidak aktif + isi tanggal pencabutan
      await tx.kormaAssignment.update({
        where: { id: item.id },
        // aktifKey dikosongkan supaya kelas ini bisa diberi Korma baru (NULL boleh banyak).
        data: { isActive: false, revokedAt: new Date(), aktifKey: null },
      });

      // Kalau mahasiswa ini tidak memegang kelas lain lagi, role kembali jadi MAHASISWA
      const sisaPenugasan = await tx.kormaAssignment.count({
        where: { userId: item.userId, isActive: true },
      });
      if (sisaPenugasan === 0) {
        await tx.user.update({ where: { id: item.userId }, data: { role: 'MAHASISWA' } });
      }

      await catatLog(tx, {
        aksi: 'KORMA_DICABUT',
        detail: `Role Korma ${item.user.nama} dicabut. ${labelKelas(item.kelas)}`,
        actorId: adminId,
      });

      return { ok: true, message: 'Role Korma dicabut. Riwayat tetap tersimpan.' } as HasilKorma;
    });

    return hasil;
  } catch (error) {
    console.error('Gagal mencabut Korma:', error);
    return { ok: false, message: 'Terjadi kesalahan pada server. Coba lagi.' };
  }
}

// ---------------------------------------------------------------------
// Ubah nomor HP Korma
// ---------------------------------------------------------------------
export async function ubahNoHpKorma(
  assignmentId: number,
  noHp: string,
  adminId: number,
): Promise<HasilKorma> {
  const item = await prisma.kormaAssignment.findFirst({
    where: { id: assignmentId, isActive: true },
    include: { user: true },
  });
  if (item === null) {
    return { ok: false, message: 'Penugasan tidak ditemukan' };
  }

  await prisma.kormaAssignment.update({ where: { id: item.id }, data: { noHp: noHp } });
  await catatLog(prisma, {
    aksi: 'KORMA_DIUBAH',
    detail: `Nomor HP Korma ${item.user.nama} diperbarui`,
    actorId: adminId,
  });
  return { ok: true, message: 'Nomor HP diperbarui' };
}
