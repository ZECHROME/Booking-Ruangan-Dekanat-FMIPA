// Mengisi data awal. Jalankan dengan:  npm run db:seed
// Aman dijalankan berulang kali (memakai upsert: kalau sudah ada, tidak dibuat dua kali).
//
// Data awal ruangan, mata kuliah, dan dosen dipakai untuk menguji Master Jadwal.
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

  // ---------- Ruangan: 13 ruangan resmi (dokumen desain bagian 4.1.4) ----------
  // FMIPA 1.1-1.4, 2.1-2.4, 3.1-3.3, LABKOM 1-2. Angka kapasitas bisa diubah Admin lewat Master Ruangan.
  const fasilitasKelas = ['Proyektor', 'Papan tulis', 'AC'];
  const fasilitasLab = ['PC', 'Proyektor', 'AC'];
  const daftarRuangan = [
    { name: 'FMIPA 1.1', floor: 1, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 1.2', floor: 1, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 1.3', floor: 1, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 1.4', floor: 1, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 2.1', floor: 2, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 2.2', floor: 2, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 2.3', floor: 2, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 2.4', floor: 2, capacity: 26, facilities: fasilitasKelas },
    { name: 'FMIPA 3.1', floor: 3, capacity: 60, facilities: fasilitasKelas },
    { name: 'FMIPA 3.2', floor: 3, capacity: 60, facilities: fasilitasKelas },
    { name: 'FMIPA 3.3', floor: 3, capacity: 60, facilities: fasilitasKelas },
    { name: 'LABKOM 1', floor: 0, capacity: 60, facilities: fasilitasLab },
    { name: 'LABKOM 2', floor: 0, capacity: 60, facilities: fasilitasLab },
  ];
  for (const ruangan of daftarRuangan) {
    await prisma.room.upsert({
      where: { name: ruangan.name },
      update: {
        floor: ruangan.floor,
        capacity: ruangan.capacity,
        facilities: ruangan.facilities,
      },
      create: ruangan,
    });
  }

  // Nama ruangan versi lama ('FMIPA 3.4', 'LAB KOMPUTER') dibersihkan kalau belum dipakai data lain,
  // supaya jumlahnya tetap 13. Kalau sudah dipakai jadwal / booking, dibiarkan (Admin yang memutuskan).
  const ruanganLama = ['FMIPA 3.4', 'LAB KOMPUTER'];
  for (const nama of ruanganLama) {
    const lama = await prisma.room.findUnique({ where: { name: nama } });
    if (lama === null) {
      continue;
    }
    const jumlahJadwal = await prisma.schedule.count({ where: { roomId: lama.id } });
    const jumlahBooking = await prisma.booking.count({ where: { roomId: lama.id } });
    if (jumlahJadwal === 0 && jumlahBooking === 0) {
      await prisma.room.delete({ where: { id: lama.id } });
    } else {
      console.log(`Ruangan lama "${nama}" masih dipakai data lain, tidak dihapus.`);
    }
  }

  // ---------- Mata kuliah ----------
  const daftarMataKuliah = [
    { kode: 'IF101', nama: 'Algoritma dan Pemrograman I', sks: 3 },
    { kode: 'IF102', nama: 'Matematika Diskrit', sks: 3 },
    { kode: 'IF103', nama: 'Kalkulus I', sks: 3 },
    { kode: 'IF104', nama: 'Pengantar Teknologi Informasi', sks: 2 },
    { kode: 'IF201', nama: 'Struktur Data', sks: 3 },
    { kode: 'IF202', nama: 'Basis Data', sks: 3 },
    { kode: 'IF203', nama: 'Sistem Operasi', sks: 3 },
    { kode: 'IF204', nama: 'Jaringan Komputer', sks: 3 },
    { kode: 'IF205', nama: 'Rekayasa Perangkat Lunak', sks: 3 },
  ];
  for (const mataKuliah of daftarMataKuliah) {
    await prisma.course.upsert({
      where: { kode: mataKuliah.kode },
      update: { nama: mataKuliah.nama, sks: mataKuliah.sks },
      create: mataKuliah,
    });
  }

  // ---------- Dosen ----------
  const daftarDosen = [
    'Andi Pratama, S.Kom., M.Kom.',
    'Budi Santoso, S.Si., M.Sc.',
    'Citra Lestari, S.Kom., M.Kom.',
    'Dedi Kurniawan, S.Si., M.Si.',
    'Eka Putri, S.Kom., M.T.',
    'Fajar Nugraha, S.Kom., M.Kom.',
    'Gita Permata, S.Si., M.Sc.',
    'Hendra Wijaya, S.Kom., M.T.',
    'Indah Maharani, S.Kom., M.Kom.',
  ];
  for (const nama of daftarDosen) {
    const dosen = await prisma.dosen.findFirst({ where: { nama: nama } });
    if (dosen === null) {
      await prisma.dosen.create({ data: { nama: nama } });
    }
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

  // ---------- Penjaga "satu Korma aktif per kelas per semester" ----------
  // Penugasan aktif yang dibuat sebelum kolom aktifKey ada diberi kunci. Aman dijalankan berulang.
  const penugasanAktif = await prisma.kormaAssignment.findMany({ where: { isActive: true, aktifKey: null } });
  for (const item of penugasanAktif) {
    await prisma.kormaAssignment.update({
      where: { id: item.id },
      data: { aktifKey: `${item.kelasId}-${item.semesterId}` },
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
