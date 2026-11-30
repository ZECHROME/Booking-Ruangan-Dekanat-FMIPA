import { Suspense } from 'react';
import { connection } from 'next/server';
import { AuthShell } from '@/components/auth/AuthShell';
import { DaftarForm } from '@/components/auth/DaftarForm';
import { ambilAngkatanTerbaru } from '@/lib/db/user';
import { prisma } from '@/lib/prisma';

export default function DaftarPage() {
  return (
    <AuthShell tagline="Buat akun mahasiswa untuk melihat jadwal dan ruang kuliah.">
      <Suspense fallback={<p className="text-sm text-zinc-400">Memuat daftar kelas...</p>}>
        <DaftarContent />
      </Suspense>
    </AuthShell>
  );
}

async function DaftarContent() {
  await connection();
  const [kelasList, angkatanTerbaru] = await Promise.all([
    prisma.kelas.findMany({ orderBy: [{ tipe: 'asc' }, { kode: 'asc' }] }),
    ambilAngkatanTerbaru(),
  ]);

  return <DaftarForm kelasList={kelasList} angkatanTerbaru={angkatanTerbaru} />;
}
