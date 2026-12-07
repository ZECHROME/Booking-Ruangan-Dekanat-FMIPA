// Memeriksa koneksi database dan menampilkan jumlah baris tiap tabel.
// Jalankan:  npm run db:cek
// Kalau berhasil, buka phpMyAdmin -> database booking_fmipa: angka-angkanya harus sama.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Menghubungi database...');
  await prisma.$queryRaw`SELECT 1`;
  console.log('Koneksi berhasil.\n');

  const hitungan: [string, number][] = [
    ['semester', await prisma.semester.count()],
    ['kelas', await prisma.kelas.count()],
    ['users', await prisma.user.count()],
    ['korma_assignments', await prisma.kormaAssignment.count()],
    ['rooms', await prisma.room.count()],
    ['courses', await prisma.course.count()],
    ['dosen', await prisma.dosen.count()],
    ['schedules', await prisma.schedule.count()],
    ['course_offerings', await prisma.courseOffering.count()],
    ['bookings', await prisma.booking.count()],
    ['booking_history', await prisma.bookingHistory.count()],
    ['activity_logs', await prisma.activityLog.count()],
  ];
  for (const [tabel, jumlah] of hitungan) {
    console.log(`${tabel.padEnd(20)} ${jumlah} baris`);
  }

  const semester = await prisma.semester.findFirst({ where: { isActive: true } });
  console.log(`\nSemester aktif: ${semester === null ? '(BELUM ADA - jalankan npm run db:seed)' : semester.nama}`);
  const jumlahRuangan = hitungan[4][1];
  if (jumlahRuangan !== 13) {
    console.log(`Peringatan: jumlah ruangan ${jumlahRuangan}, seharusnya 13 ruangan resmi.`);
  }
}

main()
  .catch((error) => {
    console.error('\nGagal:', error instanceof Error ? error.message : error);
    console.error('Periksa: (1) MySQL di XAMPP sudah Start, (2) DATABASE_URL di file .env, (3) sudah menjalankan "npm run db:setup".');
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
