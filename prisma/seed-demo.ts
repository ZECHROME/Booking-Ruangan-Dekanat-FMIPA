// DATA CONTOH untuk mencoba semua halaman (Korma, jadwal, booking, aktivitas).
// Jalankan SETELAH seed biasa:   npm run db:seed && npm run db:seed:demo
// Aman dijalankan berulang kali. HAPUS data ini (lewat Master di aplikasi / phpMyAdmin) sebelum dipakai sungguhan.
//
// Isinya meniru data pada dokumen desain: 8 Korma, 6 mata kuliah (4 sudah dijadwalkan, 2 belum),
// satu booking ruang pengganti, dan beberapa aktivitas terbaru. Password semua akun contoh: password123
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/password';
import { tanggalBerikutnya, tanggalHariIni } from '../lib/time';
import { catatLog, catatRiwayat } from '../lib/db/log';

const prisma = new PrismaClient();

async function cariKelas(tipe: 'REGULER' | 'MKU', kode: string) {
  const kelas = await prisma.kelas.findFirst({ where: { tipe: tipe, kode: kode } });
  if (kelas === null) {
    throw new Error(`Kelas ${tipe} ${kode} belum ada. Jalankan "npm run db:seed" dulu.`);
  }
  return kelas;
}

async function cariRuangan(nama: string) {
  const ruangan = await prisma.room.findUnique({ where: { name: nama } });
  if (ruangan === null) {
    throw new Error(`Ruangan ${nama} belum ada. Jalankan "npm run db:seed" dulu.`);
  }
  return ruangan;
}

async function cariMataKuliah(kode: string) {
  const course = await prisma.course.findUnique({ where: { kode: kode } });
  if (course === null) {
    throw new Error(`Mata kuliah ${kode} belum ada. Jalankan "npm run db:seed" dulu.`);
  }
  return course;
}

async function cariDosen(nama: string) {
  const dosen = await prisma.dosen.findFirst({ where: { nama: nama } });
  if (dosen === null) {
    throw new Error(`Dosen ${nama} belum ada. Jalankan "npm run db:seed" dulu.`);
  }
  return dosen;
}

async function main() {
  const semester = await prisma.semester.findFirst({ where: { isActive: true } });
  if (semester === null) {
    throw new Error('Belum ada semester aktif. Jalankan "npm run db:seed" dulu.');
  }
  const admin = await prisma.user.findUnique({ where: { nim: '0000000000' } });
  if (admin === null) {
    throw new Error('Akun Admin belum ada. Jalankan "npm run db:seed" dulu.');
  }
  const passwordHash = await hashPassword('password123');

  // ---------- Mata kuliah tambahan (MKU) ----------
  await prisma.course.upsert({
    where: { kode: 'MKU1102' },
    update: {},
    create: { kode: 'MKU1102', nama: 'Pendidikan Pancasila', sks: 2 },
  });

  // ---------- 8 Korma contoh (mahasiswa yang dipromosikan Admin) ----------
  const daftarKorma = [
    { nim: '2508561101', nama: 'Aditya Pratama', angkatan: 2025, tipe: 'REGULER', kode: 'A', noHp: '081200000101' },
    { nim: '2508561102', nama: 'Rizky Aditya', angkatan: 2025, tipe: 'REGULER', kode: 'B', noHp: '081200000102' },
    { nim: '2508561103', nama: 'Fajar Ramadhan', angkatan: 2025, tipe: 'REGULER', kode: 'C', noHp: '081200000103' },
    { nim: '2508561104', nama: 'Intan Permata', angkatan: 2025, tipe: 'REGULER', kode: 'D', noHp: '081200000104' },
    { nim: '2508561105', nama: 'Rizky Saputra', angkatan: 2025, tipe: 'REGULER', kode: 'E', noHp: '081200000105' },
    { nim: '2508561106', nama: 'Dina Maharani', angkatan: 2025, tipe: 'REGULER', kode: 'F', noHp: '081200000106' },
    { nim: '2508561107', nama: 'Bagas Wicaksono', angkatan: 2025, tipe: 'REGULER', kode: 'G', noHp: '081200000107' },
    { nim: '2608561108', nama: 'Aulia Zahra', angkatan: 2026, tipe: 'MKU', kode: 'A', noHp: '081200000108' },
  ] as const;

  for (const item of daftarKorma) {
    const kelas = await cariKelas(item.tipe, item.kode);

    const user = await prisma.user.upsert({
      where: { nim: item.nim },
      update: { role: 'KORMA' },
      create: {
        nim: item.nim,
        nama: item.nama,
        angkatan: item.angkatan,
        kelasId: kelas.id,
        role: 'KORMA',
        passwordHash: passwordHash,
      },
    });

    const sudahAda = await prisma.kormaAssignment.findFirst({
      where: { kelasId: kelas.id, semesterId: semester.id, isActive: true },
    });
    if (sudahAda === null) {
      await prisma.kormaAssignment.create({
        data: {
          userId: user.id,
          kelasId: kelas.id,
          semesterId: semester.id,
          noHp: item.noHp,
          isActive: true,
          aktifKey: `${kelas.id}-${semester.id}`,
        },
      });
      await catatLog(prisma, {
        aksi: 'KORMA_DITETAPKAN',
        detail: `${user.nama} ditetapkan sebagai Korma. ${item.tipe === 'REGULER' ? 'Reguler' : 'MKU'} ${item.kode} - ${semester.nama}`,
        actorId: admin.id,
      });
    }
  }

  // ---------- Mata kuliah per kelas (offering) + jadwal ----------
  // hari: 1 = Senin ... 6 = Sabtu. Jam dalam menit sejak 00:00 (13:00 = 780).
  const daftarJadwal = [
    { kode: 'IF202', dosen: 'Citra Lestari, S.Kom., M.Kom.', tipe: 'REGULER', kelas: 'A', angkatan: 2026, ruang: 'FMIPA 2.1', hari: 1, mulai: 780, selesai: 900 },
    { kode: 'IF101', dosen: 'Andi Pratama, S.Kom., M.Kom.', tipe: 'REGULER', kelas: 'B', angkatan: 2026, ruang: 'LABKOM 1', hari: 1, mulai: 480, selesai: 600 },
    { kode: 'IF102', dosen: 'Budi Santoso, S.Si., M.Sc.', tipe: 'REGULER', kelas: 'C', angkatan: 2025, ruang: 'FMIPA 1.2', hari: 2, mulai: 540, selesai: 660 },
    { kode: 'MKU1102', dosen: 'Dedi Kurniawan, S.Si., M.Si.', tipe: 'MKU', kelas: 'A', angkatan: 2026, ruang: 'FMIPA 3.1', hari: 3, mulai: 600, selesai: 720 },
  ] as const;

  for (const item of daftarJadwal) {
    const course = await cariMataKuliah(item.kode);
    const kelas = await cariKelas(item.tipe, item.kelas);
    const ruangan = await cariRuangan(item.ruang);
    const dosen = await cariDosen(item.dosen);

    const offering = await prisma.courseOffering.findUnique({
      where: { courseId_kelasId_angkatan: { courseId: course.id, kelasId: kelas.id, angkatan: item.angkatan } },
    });
    if (offering !== null && offering.scheduleId !== null) {
      continue; // sudah ada, lewati
    }

    const jadwal = await prisma.schedule.create({
      data: {
        courseId: course.id,
        kelasId: kelas.id,
        roomId: ruangan.id,
        dosenId: dosen.id,
        semesterId: semester.id,
        hari: item.hari,
        startTime: item.mulai,
        endTime: item.selesai,
        angkatan: item.angkatan,
      },
    });

    if (offering === null) {
      await prisma.courseOffering.create({
        data: { courseId: course.id, kelasId: kelas.id, angkatan: item.angkatan, scheduleId: jadwal.id },
      });
    } else {
      await prisma.courseOffering.update({ where: { id: offering.id }, data: { scheduleId: jadwal.id } });
    }
  }

  // Dua mata kuliah yang BELUM dijadwalkan (muncul di panel progres Master Jadwal)
  const belumDijadwalkan = [
    { kode: 'IF204', tipe: 'REGULER', kelas: 'D', angkatan: 2025 },
    { kode: 'IF203', tipe: 'REGULER', kelas: 'E', angkatan: 2025 },
  ] as const;
  for (const item of belumDijadwalkan) {
    const course = await cariMataKuliah(item.kode);
    const kelas = await cariKelas(item.tipe, item.kelas);
    await prisma.courseOffering.upsert({
      where: { courseId_kelasId_angkatan: { courseId: course.id, kelasId: kelas.id, angkatan: item.angkatan } },
      update: {},
      create: { courseId: course.id, kelasId: kelas.id, angkatan: item.angkatan },
    });
  }

  // ---------- Satu booking ruang pengganti (Reguler B) pada hari Senin terdekat ----------
  const kelasB = await cariKelas('REGULER', 'B');
  const kormaB = await prisma.user.findUnique({ where: { nim: '2508561102' } });
  const ruangPengganti = await cariRuangan('FMIPA 2.2');
  if (kormaB !== null) {
    const tanggal = tanggalBerikutnya(1, tanggalHariIni());
    const sudahAda = await prisma.booking.findFirst({
      where: { scheduleId: null, roomId: ruangPengganti.id, tanggal: tanggal, startTime: 780 },
    });
    if (sudahAda === null) {
      const alasan = 'Pengganti pertemuan Basis Data Reguler B yang tertunda';
      const booking = await prisma.booking.create({
        data: {
          scheduleId: null,
          roomId: ruangPengganti.id,
          kelasId: kelasB.id,
          semesterId: semester.id,
          tanggal: tanggal,
          startTime: 780,
          endTime: 880,
          status: 'BOOKED',
          reason: alasan,
          bookedBy: kormaB.id,
        },
      });
      await catatRiwayat(prisma, {
        bookingId: booking.id, fromStatus: null, toStatus: 'BOOKED', actorId: kormaB.id, note: alasan,
      });
      await catatLog(prisma, {
        aksi: 'BOOKING_PENGGANTI',
        detail: `${kormaB.nama} memesan ${ruangPengganti.name} pada ${tanggal}`,
        actorId: kormaB.id,
      });
    }
  }

  console.log('Seed demo selesai. Semua akun contoh memakai password: password123');
}

main()
  .catch((error) => {
    console.error('Seed demo gagal:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
