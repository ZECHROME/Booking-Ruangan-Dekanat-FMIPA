import { Suspense } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { RuanganManager } from '@/components/admin/RuanganManager';
import { requireRole } from '@/lib/auth';
import { ambilDaftarRuangan } from '@/lib/db/ruangan';

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat data ruangan...</p>}>
      <Konten />
    </Suspense>
  );
}

async function Konten() {
  await requireRole('ADMIN');
  const rooms = await ambilDaftarRuangan();

  return (
    <>
      <PageHeader eyebrow="Admin" title="Master Ruangan" description="Kelola data ruangan, kapasitas, dan fasilitas." />
      <RuanganManager rooms={rooms} />
    </>
  );
}
