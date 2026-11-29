import { Suspense } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { requireRole } from '@/lib/auth';
import { cardCls } from '@/lib/ui';

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat dashboard admin...</p>}>
      <AdminDashboard />
    </Suspense>
  );
}

async function AdminDashboard() {
  const user = await requireRole('ADMIN');

  return (
    <AppShell role={user.role} user={user}>
      <PageHeader
        eyebrow="Admin"
        title="Dashboard Admin"
        description="Pilih menu untuk mengelola data booking ruang."
      />
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/admin/ruangan" className={`${cardCls} p-5 transition-colors hover:border-zinc-600`}>
          <h2 className="font-medium text-zinc-100">Master Ruangan</h2>
          <p className="mt-2 text-sm text-zinc-400">Kelola ruangan dan fasilitasnya.</p>
        </Link>
        <Link href="/admin/korma" className={`${cardCls} p-5 transition-colors hover:border-zinc-600`}>
          <h2 className="font-medium text-zinc-100">Master Korma</h2>
          <p className="mt-2 text-sm text-zinc-400">Kelola penugasan Korma untuk kelas.</p>
        </Link>
        <Link href="/admin/jadwal" className={`${cardCls} p-5 transition-colors hover:border-zinc-600`}>
          <h2 className="font-medium text-zinc-100">Master Jadwal</h2>
          <p className="mt-2 text-sm text-zinc-400">Kelola jadwal perkuliahan.</p>
        </Link>
      </section>
    </AppShell>
  );
}
