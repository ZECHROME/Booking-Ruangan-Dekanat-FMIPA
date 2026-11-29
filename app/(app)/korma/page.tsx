import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { KormaClassList } from '@/components/korma/KormaClassList';
import { requireRole } from '@/lib/auth';
import { getKormaItems } from '@/lib/services/booking';
import { formatTanggalID, tanggalHariIniWITA } from '@/lib/time';
import { btnPrimary, cardCls } from '@/lib/ui';

export const instant = false;

export default async function KormaDashboardPage() {
  const user = await requireRole('KORMA');
  const tanggal = tanggalHariIniWITA();
  const items = await getKormaItems(user.id, tanggal);

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Korma"
        title="Dashboard Korma"
        description={formatTanggalID(tanggal)}
        action={
          <Link href="/korma/book" className={btnPrimary}>
            Book Ruang Pengganti
          </Link>
        }
      />
      {items.length === 0 ? (
        <section className={`${cardCls} p-6 text-sm text-zinc-400`}>
          Tidak ada jadwal atau booking pengganti untuk kelas yang Anda pegang hari ini.
        </section>
      ) : (
        <KormaClassList items={items} />
      )}
    </AppShell>
  );
}
