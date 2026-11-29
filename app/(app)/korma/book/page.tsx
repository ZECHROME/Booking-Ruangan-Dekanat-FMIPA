import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { BookForm } from '@/components/korma/BookForm';
import { requireRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { kelasMilikKorma } from '@/lib/db/korma';
import { labelKelas, ubahDataRuangan } from '@/lib/db/helper';
import { tanggalHariIniWITA } from '@/lib/time';

export const instant = false;

export default async function KormaBookPage() {
  const user = await requireRole('KORMA');
  const kelasIds = await kelasMilikKorma(user.id);
  const kelas = kelasIds.length > 0
    ? await prisma.kelas.findFirst({ where: { id: { in: kelasIds } }, orderBy: { id: 'asc' } })
    : null;

  const daftarRuangan = await prisma.room.findMany({
    orderBy: [{ floor: 'asc' }, { name: 'asc' }],
  });

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Korma"
        title="Book Ruang Pengganti"
        description="Pilih ruangan dan waktu, lalu periksa bentrok sebelum menyimpan."
      />
      <BookForm
        rooms={daftarRuangan.map(ubahDataRuangan)}
        defaultTanggal={tanggalHariIniWITA()}
        kelasLabel={kelas ? labelKelas(kelas) : null}
      />
    </AppShell>
  );
}
