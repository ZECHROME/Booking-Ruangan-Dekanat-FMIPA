// Mengisi data awal. Jalankan dengan:  npm run db:seed
// Aman dijalankan berulang kali (memakai upsert: kalau sudah ada, tidak dibuat dua kali).
//
// CATATAN TIM: Xean melengkapi file ini dengan 13 ruangan, mata kuliah, dosen.
// Di sini baru: semester, kelas, akun Admin, dan 3 mahasiswa contoh untuk mencoba Master Korma.
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/password';

const prisma = new PrismaClient();

async function main() {
  // ---------- Semester aktif ----------
  await prisma.semester.upsert({
    where: { nama: 'Ganjil 2026 / 2027' },
    update: { isActive: true },
    create: { nama: 'Ganjil 2026 / 2027', isActive: true },
  });

  // ---------- Kelas: Reguler A-G (id 1-7), MKU A-D (id 8-11) ----------
  const kodeReguler = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  for (const kode of kodeReguler) {
    await prisma.kelas.upsert({
      where: { tipe_kode: { tipe: 'REGULER', kode: kode } },
      update: {},
      create: { tipe: 'REGULER', kode: kode },
    });
  }
  const kodeMku = ['A', 'B', 'C', 'D'];
  for (const kode of kodeMku) {
    await prisma.kelas.upsert({
      where: { tipe_kode: { tipe: 'MKU', kode: kode } },
      update: {},
      create: { tipe: 'MKU', kode: kode },
    });
  }

  // ---------- Akun Admin ----------
  let passwordAdmin = process.env.SEED_ADMIN_PASSWORD;
  if (passwordAdmin === undefined || passwordAdmin === '') {
    passwordAdmin = 'password123';
  }
  await prisma.user.upsert({
    where: { nim: '0000000000' },
    update: {},
    create: {
      nim: '0000000000',
      nama: 'Admin',
      role: 'ADMIN',
      angkatan: 0,
      passwordHash: await hashPassword(passwordAdmin),
    },
  });

  // ---------- Mahasiswa contoh (HAPUS sebelum dipakai sungguhan) ----------
  const contoh = [
    { nim: '2608561105', nama: 'Xean Lambok', angkatan: 2026, kelasKode: 'B' },
    { nim: '2608561001', nama: 'Dewi Lestari', angkatan: 2026, kelasKode: 'A' },
    { nim: '2508561002', nama: 'Rangga Putra', angkatan: 2025, kelasKode: 'C' },
  ];
  for (const mhs of contoh) {
    const kelas = await prisma.kelas.findFirst({ where: { tipe: 'REGULER', kode: mhs.kelasKode } });
    if (kelas === null) {
      continue;
    }
    await prisma.user.upsert({
      where: { nim: mhs.nim },
      update: {},
      create: {
        nim: mhs.nim,
        nama: mhs.nama,
        angkatan: mhs.angkatan,
        kelasId: kelas.id,
        role: 'MAHASISWA',
        passwordHash: await hashPassword('password123'),
      },
    });
  }

  console.log('Seed selesai.');
}

main()
  .catch((error) => {
    console.error('Seed gagal:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
