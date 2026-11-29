import { notFound } from 'next/navigation';
import { JadwalForm } from '@/components/admin/JadwalForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { ubahDataRuangan } from '@/lib/db/helper';
import { requireRole } from '@/lib/auth';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { menitKeJam } from '@/lib/time';
import { prisma } from '@/lib/prisma';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('ADMIN');
  const { id } = await params;
  const scheduleId = Number(id);
  if (!Number.isInteger(scheduleId) || scheduleId < 1) notFound();

  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return (
      <PageHeader
        eyebrow="Admin"
        title="Ubah Jadwal"
        description="Belum ada semester aktif. Jalankan 'npm run db:seed' terlebih dahulu."
      />
    );
  }

  const schedule = await prisma.schedule.findFirst({
    where: { id: scheduleId, semesterId: semester.id },
    include: { offering: true },
  });
  if (schedule === null) notFound();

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
  const angkatanTerbaru = mahasiswaTerbaru?.angkatan ?? schedule.angkatan;

  return (
    <>
      <PageHeader eyebrow="Admin" title="Ubah Jadwal" description={`Edit jadwal semester ${semester.nama}.`} />
      <JadwalForm
        awal={{
          offeringId: schedule.offering?.id,
          courseId: schedule.courseId,
          kelasId: schedule.kelasId,
          angkatan: schedule.angkatan,
          roomId: schedule.roomId,
          dosenId: schedule.dosenId,
          hari: schedule.hari,
          mulai: menitKeJam(schedule.startTime),
          selesai: menitKeJam(schedule.endTime),
        }}
        courses={courses}
        dosen={dosen}
        kelasList={kelasList}
        rooms={rooms}
        angkatanTerbaru={angkatanTerbaru}
        edit={true}
      />
    </>
  );
}
