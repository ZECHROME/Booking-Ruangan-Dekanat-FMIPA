import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { requireRole } from '@/lib/auth';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { labelKelas } from '@/lib/db/helper';
import { NAMA_HARI, rentangJam } from '@/lib/time';
import { btnPrimary, cardCls } from '@/lib/ui';
import { prisma } from '@/lib/prisma';

export default async function Page() {
  await requireRole('ADMIN');

  const semester = await ambilSemesterAktif();
  if (semester === null) {
    return (
      <PageHeader
        eyebrow="Admin"
        title="Master Jadwal"
        description="Belum ada semester aktif. Jalankan 'npm run db:seed' terlebih dahulu."
      />
    );
  }

  const schedules = await prisma.schedule.findMany({
    where: { semesterId: semester.id },
    include: { course: true, kelas: true, room: true, dosen: true },
    orderBy: [{ hari: 'asc' }, { startTime: 'asc' }],
  });

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Master Jadwal"
        description={`Jadwal kuliah semester ${semester.nama}.`}
        action={<Link href="/admin/jadwal/input" className={btnPrimary}>Input Jadwal</Link>}
      />
      <section className={`${cardCls} overflow-x-auto p-5`}>
        {schedules.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            Belum ada jadwal kuliah. Tekan Input Jadwal untuk menambahkan jadwal.
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-500">
                <th className="py-2 pr-4 font-medium">Hari / Jam</th>
                <th className="py-2 pr-4 font-medium">Mata kuliah</th>
                <th className="py-2 pr-4 font-medium">Kelas</th>
                <th className="py-2 pr-4 font-medium">Ruangan</th>
                <th className="py-2 pr-4 font-medium">Dosen</th>
                <th className="py-2 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((schedule) => (
                <tr key={schedule.id} className="border-b border-zinc-900">
                  <td className="py-3 pr-4 text-zinc-300">
                    {NAMA_HARI[schedule.hari]}<br />
                    <span className="text-xs text-zinc-500">{rentangJam(schedule.startTime, schedule.endTime)}</span>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="font-medium">{schedule.course.nama}</span><br />
                    <span className="text-xs text-zinc-500">{schedule.course.kode} · {schedule.course.sks} SKS</span>
                  </td>
                  <td className="py-3 pr-4 text-zinc-400">{labelKelas(schedule.kelas)} · {schedule.angkatan}</td>
                  <td className="py-3 pr-4 text-zinc-400">{schedule.room.name}</td>
                  <td className="py-3 pr-4 text-zinc-400">{schedule.dosen.nama}</td>
                  <td className="py-3 text-right">
                    <Link href={`/admin/jadwal/${schedule.id}`} className="text-xs text-zinc-300 hover:underline">
                      Ubah
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
