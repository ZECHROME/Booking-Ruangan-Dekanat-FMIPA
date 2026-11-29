// Semua urusan tabel users: cari, daftar, dan pembatasan login.
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/password';
import { catatLog } from '@/lib/db/log';

export const MAKS_GAGAL = 5; // gagal login berturut-turut sebelum dikunci
export const KUNCI_MENIT = 5; // lama dikunci (menit)

export async function cariUserByNim(nim: string) {
  const user = await prisma.user.findUnique({ where: { nim: nim } });
  return user;
}

export async function cariUserById(id: number) {
  const user = await prisma.user.findUnique({ where: { id: id } });
  return user;
}

export async function ambilAngkatanTerbaru(): Promise<number> {
  const mahasiswaTerbaru = await prisma.user.findFirst({
    where: { role: { not: 'ADMIN' } },
    orderBy: { angkatan: 'desc' },
    select: { angkatan: true },
  });

  if (mahasiswaTerbaru === null) {
    return new Date().getFullYear();
  }
  return mahasiswaTerbaru.angkatan;
}

// Mendaftarkan mahasiswa baru. Password di-hash di sini, jadi pemanggil cukup kirim password asli.
// Mengembalikan null kalau NIM ternyata sudah terdaftar.
export async function buatMahasiswa(data: {
  nim: string;
  nama: string;
  angkatan: number;
  kelasId: number;
  password: string;
}) {
  const passwordHash = await hashPassword(data.password);

  try {
    const user = await prisma.user.create({
      data: {
        nim: data.nim,
        nama: data.nama,
        angkatan: data.angkatan,
        kelasId: data.kelasId,
        passwordHash: passwordHash,
        role: 'MAHASISWA',
      },
    });
    await catatLog(prisma, {
      aksi: 'AKUN_DIDAFTARKAN',
      detail: `${user.nama} (${user.nim}) mendaftar`,
      actorId: user.id,
    });
    return user;
  } catch (error) {
    // P2002 = kode Prisma untuk "nilai unik sudah ada" (NIM kembar).
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return null;
    }
    throw error;
  }
}

// Daftar mahasiswa biasa (untuk dropdown "Tambah Korma").
export async function ambilDaftarMahasiswa() {
  const hasil = await prisma.user.findMany({
    where: { role: 'MAHASISWA' },
    select: { id: true, nim: true, nama: true, angkatan: true },
    orderBy: { nama: 'asc' },
  });
  return hasil;
}

// ---------------------------------------------------------------------
// Pembatasan login (5 kali gagal -> kunci 5 menit)
// ---------------------------------------------------------------------

// Berapa menit lagi akun masih terkunci? Mengembalikan 0 kalau tidak terkunci.
// Fungsi ini "murni" (tidak menyentuh database) jadi mudah dites.
export function sisaMenitTerkunci(user: { terkunciSampai: Date | null }): number {
  if (user.terkunciSampai === null) {
    return 0;
  }
  const sisaMs = user.terkunciSampai.getTime() - Date.now();
  if (sisaMs <= 0) {
    return 0;
  }
  return Math.ceil(sisaMs / 60000);
}

// Panggil saat password salah.
export async function catatLoginGagal(userId: number): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user === null) {
    return;
  }

  const hitunganBaru = user.gagalLoginCount + 1;

  if (hitunganBaru >= MAKS_GAGAL) {
    // Sudah 5 kali: kunci akun, hitungan kembali ke 0
    const sampai = new Date(Date.now() + KUNCI_MENIT * 60 * 1000);
    await prisma.user.update({
      where: { id: userId },
      data: { gagalLoginCount: 0, terkunciSampai: sampai },
    });
  } else {
    await prisma.user.update({
      where: { id: userId },
      data: { gagalLoginCount: hitunganBaru },
    });
  }
}

// Panggil saat login berhasil.
export async function resetLoginGagal(userId: number): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { gagalLoginCount: 0, terkunciSampai: null },
  });
}
