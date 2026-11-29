import { RuanganManager } from '@/components/admin/RuanganManager';
import { PageHeader } from '@/components/layout/PageHeader';
import { ubahDataRuangan } from '@/lib/db/helper';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export default async function Page() {
  await requireRole('ADMIN');

  const dataRuangan = await prisma.room.findMany({ orderBy: { name: 'asc' } });
  const rooms = dataRuangan.map(ubahDataRuangan);

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Master Ruangan"
        description="Kelola inventaris ruang perkuliahan dan fasilitasnya."
      />
      <RuanganManager rooms={rooms} />
    </>
  );
}
