import { Suspense } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { KormaManager } from '@/components/admin/KormaManager';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ambilAngkatanTerbaru, ambilSemesterAktif } from '@/lib/db/semester';
import { ambilDaftarKorma } from '@/lib/db/korma';
import { ambilDaftarMahasiswa } from '@/lib/db/user';

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat data Korma...</p>}>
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
        title="Kelola Role"
        description="Belum ada semester aktif. Jalankan 'npm run db:seed' terlebih dahulu."
      />
    );
  }

  const rows = await ambilDaftarKorma();
  const mahasiswa = await ambilDaftarMahasiswa();
  const kelasList = await prisma.kelas.findMany({ orderBy: { id: 'asc' } });
  const angkatanTerbaru = await ambilAngkatanTerbaru();

  return (
    <>
      <PageHeader eyebrow="Admin" title="Kelola Role" description="Kelola akses Korma dan hindari dua penanggung jawab dalam satu kelas." />
      <KormaManager rows={rows} mahasiswa={mahasiswa} kelasList={kelasList} semester={semester.nama} angkatanTerbaru={angkatanTerbaru} />
    </>
  );
}
