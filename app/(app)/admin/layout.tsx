import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { requireRole } from '@/lib/auth';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Memuat area admin...</p>}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: ReactNode }) {
  const user = await requireRole('ADMIN');

  return (
    <AppShell role={user.role} user={user}>
      {children}
    </AppShell>
  );
}
