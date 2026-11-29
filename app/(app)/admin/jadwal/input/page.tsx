import { JadwalForm } from '@/components/admin/JadwalForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { ubahDataRuangan } from '@/lib/db/helper';
import { requireRole } from '@/lib/auth';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { prisma } from '@/lib/prisma';

export default async function Page() {
  await requireRole('ADMIN');

  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return (
      <PageHeader
        eyebrow="Admin"
        title="Input Jadwal"
        description="Belum ada semester aktif. Jalankan 'npm run db:seed' terlebih dahulu."
      />
    );
  }

  const [courses, dosen, kelasList, dataRuangan, mahasiswaTerbaru] = await Promise.all([
    prisma.course.findMany({ orderBy: { nama: 'asc' } }),
    prisma.dosen.findMany({ orderBy: { nama: 'asc' } }),
    prisma.kelas.findMany({ orderBy: [{ tipe: 'asc' }, { kode: 'asc' }] }),
    prisma.room.findMany({ orderBy: { name: 'asc' } }),
    prisma.user.findFirst({
      where: { role: { not: 'ADMIN' } },
      orderBy: { angkatan: 'desc' },
      select: { angkatan: true },
    }),
  ]);
  const rooms = dataRuangan.map(ubahDataRuangan);
  const angkatanTerbaru = mahasiswaTerbaru?.angkatan ?? new Date().getFullYear();

  return (
    <>
      <PageHeader eyebrow="Admin" title="Input Jadwal" description={`Tambah jadwal untuk semester ${semester.nama}.`} />
      <JadwalForm
        awal={{
          courseId: null,
          kelasId: null,
          angkatan: angkatanTerbaru,
          roomId: null,
          dosenId: null,
          hari: 1,
          mulai: '08:00',
          selesai: '10:00',
        }}
        courses={courses}
        dosen={dosen}
        kelasList={kelasList}
        rooms={rooms}
        angkatanTerbaru={angkatanTerbaru}
        edit={false}
      />
    </>
  );
}
