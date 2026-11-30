import { Suspense } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { requireRole } from '@/lib/auth';
import { ambilSemesterAktif } from '@/lib/db/semester';
import { prisma } from '@/lib/prisma';
import { menitKeJam } from '@/lib/time';
import { btnPrimary, cardCls } from '@/lib/ui';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat data jadwal...</p>}>
      <Konten />
    </Suspense>
  );
}

async function Konten() {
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

  const jadwal = await prisma.schedule.findMany({
    where: { semesterId: semester.id },
    include: { course: true, kelas: true, room: true, dosen: true },
    orderBy: [{ hari: 'asc' }, { startTime: 'asc' }],
  });

  return (
    <>
      <PageHeader eyebrow="Admin" title="Master Jadwal" description={`Daftar jadwal semester ${semester.nama}.`} />
      <div className="mb-4 flex justify-end">
        <Link href="/admin/jadwal/input" className={btnPrimary}>Input Jadwal</Link>
      </div>
      <div className={`${cardCls} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-zinc-400">
            <tr>
              <th className="p-3">Hari</th>
              <th className="p-3">Jam</th>
              <th className="p-3">Mata Kuliah</th>
              <th className="p-3">Kelas</th>
              <th className="p-3">Ruangan</th>
              <th className="p-3">Dosen</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {jadwal.length === 0 && (
              <tr><td colSpan={7} className="p-6 text-center text-zinc-400">Belum ada jadwal.</td></tr>
            )}
            {jadwal.map((j) => (
              <tr key={j.id} className="border-t border-zinc-800">
                <td className="p-3">{HARI[j.hari]}</td>
                <td className="p-3">{menitKeJam(j.startTime)}–{menitKeJam(j.endTime)}</td>
                <td className="p-3">{j.course.nama}</td>
                <td className="p-3">{j.kelas.kode}</td>
                <td className="p-3">{j.room.name}</td>
                <td className="p-3">{j.dosen.nama}</td>
                <td className="p-3 text-right">
                  <Link href={`/admin/jadwal/${j.id}`} className="text-zinc-300 underline">Ubah</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
